import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { FLASHER_HZ, BEACON_FPM, createRunwayLights } from '../../src/runwayLights.js';
import { TWINKLE_RAD_S } from '../../src/skyDome.js';
import { OVERSPEED_FLASH_MS, BANNER_HOLD_S, bannerLastOn, bannerShown } from '../../src/aero.js';
import { nextFlashGapS, flashLevel, FLASH_S } from '../../src/precip.js';

// Ticket 0246: nothing on the page blinks faster than WCAG 2.3.1's three flashes in any one second
// (https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html: a flash is a
// pair of opposing luminance changes, so a blink at f Hz is f flashes a second), and the flashing
// lights go steady under prefers-reduced-motion (invariant 7). Each effect's rate is a constant the
// effect itself uses, so this card reads what the player sees.
const WCAG_MAX_HZ = 3;
const root = new URL('../../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

describe('flash rates stay at or under 3 Hz (0246)', () => {
  it('the approach lights\' sequenced flashers fire twice a second (FAA: 2 per second), and the shader uses that rate', () => {
    expect(FLASHER_HZ).toBeLessThanOrEqual(WCAG_MAX_HZ);
    expect(FLASHER_HZ).toBe(2);
    const src = read('src/runwayLights.js');
    expect(src).toContain('fract(uTime * ${FLASHER_HZ.toFixed(1)})');
    // uFlash 0 (reduced motion) leaves a constant 0.7: no pulse term reaches the lamp.
    expect(src).toContain('float a = mix(0.7, pulse, uFlash);');
  });

  it('the airport beacon (0251) flashes 27 times a minute (0.45 Hz; AIM 2-1-9: 24-30), and holds 0.7 under reduced motion', () => {
    expect(BEACON_FPM / 60).toBeLessThanOrEqual(WCAG_MAX_HZ);
    const src = read('src/runwayLights.js');
    expect(src).toContain('float k = uBeaconT * ${(BEACON_FPM / 60).toFixed(4)};');
    // uFlash 0: the level is a constant 0.7 (the colour still alternates white/green, every 2.2 s).
    expect(src.match(/float a = mix\(0\.7, pulse, uFlash\);/g)).toHaveLength(2);
  });

  it('the IAS box\'s overspeed flash is 2 Hz, and main.js draws it from the constant', () => {
    const hz = 1000 / (2 * OVERSPEED_FLASH_MS);
    expect(hz).toBeLessThanOrEqual(WCAG_MAX_HZ);
    expect(read('src/main.js')).toContain('performance.now() / OVERSPEED_FLASH_MS | 0) % 2');
  });

  it('star twinkle tops out under 3 Hz, from the constant in the shader', () => {
    expect(TWINKLE_RAD_S[1] / (2 * Math.PI)).toBeLessThanOrEqual(WCAG_MAX_HZ);
    expect(TWINKLE_RAD_S[0]).toBeLessThan(TWINKLE_RAD_S[1]);
    expect(read('src/skyDome.js')).toContain('sin(uTime * (${TWINKLE_RAD_S[0].toFixed(1)} + seed * ${(TWINKLE_RAD_S[1] - TWINKLE_RAD_S[0]).toFixed(1)})');
  });

  it('lightning is one rise-and-decay at least 8 s apart (far under 3 a second)', () => {
    expect(nextFlashGapS(0)).toBeGreaterThanOrEqual(8);
    expect(nextFlashGapS(0.999)).toBeLessThanOrEqual(25);
    // One flash: rises to its peak once, then only falls (no flicker inside it).
    let peak = 0, falling = false;
    for (let t = 0; t <= FLASH_S + 0.01; t += 0.005) {
      const l = flashLevel(t);
      if (falling) expect(l).toBeLessThanOrEqual(peak + 1e-9);
      else if (l < peak) falling = true;
      peak = falling ? l : Math.max(peak, l);
    }
    expect(falling).toBe(true);
  });

  it('the page\'s only CSS animation is Tailwind\'s 2 s pulse (0.5 Hz), and reduced motion stops every animation', () => {
    const html = read('index.html');
    const anims = new Set(html.match(/\banimate-[a-z-]+/g));
    expect([...anims]).toEqual(['animate-pulse']);
    expect(read('tailwind.config.js')).not.toMatch(/animation\s*:|keyframes\s*:/);
    const css = read('src/styles.css');
    expect(css).not.toMatch(/@keyframes/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{\s*animation: none !important;/);
  });
});

describe('reduced motion: the flashers burn steady (0246)', () => {
  const lights = (reducedMotion) => createRunwayLights({ runways: [], endById: () => null, heightAt: () => 0, reducedMotion });
  it('steady with reduced motion, sequenced without', () => {
    expect(lights(true).flash).toBe(0);
    expect(lights(false).flash).toBe(1);
  });
});

describe('warning banners cannot flicker (0246, the physics panel)', () => {
  it('a condition toggling every physics step holds the banner up: at most one on/off per BANNER_HOLD_S', () => {
    expect(1 / (2 * BANNER_HOLD_S)).toBeLessThanOrEqual(WCAG_MAX_HZ);
    let last = -1, shown = false, changes = 0;
    const dt = 1 / 180;
    for (let k = 0; k * dt < 10; k++) {
      const t = k * dt;
      // A stall-warning speed riding the line in gusts: on and off on alternate steps for 3 s, then
      // a burst of single-step blips 0.2 s apart, then clear.
      const on = t < 3 ? k % 2 === 0 : t < 6 ? (k % 36 === 0) : false;
      last = bannerLastOn(on, last, t);
      const s = bannerShown(last, t);
      if (s !== shown) { changes++; shown = s; }
    }
    // Steady through the chatter and the blips (0.2 s gaps < 0.5 s hold), then one drop: 2 changes in 10 s.
    expect(changes).toBe(2);
    expect(shown).toBe(false);
  });

  it('shows at once, drops BANNER_HOLD_S after the condition clears, and a later flight starts clear', () => {
    expect(bannerShown(bannerLastOn(true, -1, 0), 0)).toBe(true);
    expect(bannerShown(2, 2 + BANNER_HOLD_S - 0.01)).toBe(true);
    expect(bannerShown(2, 2 + BANNER_HOLD_S)).toBe(false);
    expect(bannerShown(-1, 0)).toBe(false); // a fresh flight (main.js resets the times to -1)
    expect(bannerShown(40, 0.1)).toBe(false); // sim time restarted under an old time
  });

  it('main.js drives both banners through the hold', () => {
    const src = read('src/main.js');
    expect(src).toContain("classList.toggle('hidden', !bannerShown(sim.stallOnT, sim.simTime))");
    expect(src).toContain("banner.classList.toggle('hidden', !bannerShown(sim.alertOnT, sim.simTime))");
  });
});
