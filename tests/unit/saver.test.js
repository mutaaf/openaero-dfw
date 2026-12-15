import { describe, it, expect } from 'vitest';
import {
  PREFS_KEY, AUTO_TEXT, drawThisFrame, saverRatio, saveDataAsked, loadSaverPref, saveSaverPref, saverAtBoot, createSaver,
} from '../../src/saver.js';
import { PREFS_KEY as BOOT_KEY, savePrefs, loadPrefs } from '../../src/prefs.js';
import { createResScale, stepResScale, resetResScale, RES_GRACE_MS } from '../../src/resScale.js';

// Ticket 0238: the battery saver. Every second display frame drawn, the drawing buffer capped at one device pixel
// per CSS pixel, on by itself when the browser sends Save-Data, a stored choice winning over that.
const mem = (init = {}) => {
  const m = new Map(Object.entries(init));
  const s = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
  return () => s;
};
const fakeRenderer = () => ({ ratio: 2, setPixelRatio(r) { this.ratio = r; }, info: { render: { frame: 0 } } });
const SAVE = { connection: { saveData: true } };

describe('battery saver (0238)', () => {
  // Display frames at `hz` for `seconds`, through skip() as main.js calls it: how many are drawn.
  const drawnAt = (s, hz, seconds = 2) => { let n = 0; for (let i = 1; i <= hz * seconds; i++) if (!s.skip(i * 1000 / hz)) n++; return n; };
  const onSaver = () => createSaver(fakeRenderer(), createResScale(2), mem({ [PREFS_KEY]: JSON.stringify({ v: 1, saver: true }) }), {}, null);

  it('caps the drawn frames near 30 a second at any refresh: every second frame at 60 Hz, every fourth at 120 Hz', () => {
    expect(drawnAt(onSaver(), 60)).toBe(60);
    expect(drawnAt(onSaver(), 120)).toBe(60);
    expect(drawnAt(onSaver(), 90)).toBe(60);
    const at144 = drawnAt(onSaver(), 144);
    expect(at144).toBeGreaterThanOrEqual(56);
    expect(at144).toBeLessThanOrEqual(64);
    // 60 Hz: strictly alternating, not bursts
    const s = onSaver(), seq = [];
    for (let i = 1; i <= 20; i++) seq.push(!s.skip(i * 1000 / 60));
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
  });

  it('never skips a frame on a device already under ~45 fps (that would push a slow frame past the 0.25 s cap)', () => {
    for (const hz of [40, 30, 20, 4]) expect(drawnAt(onSaver(), hz)).toBe(hz * 2);
    expect(drawThisFrame(16.7, 16.7, false)).toBe(true); // off: every frame
    // A frame that comes late (jank at 60 Hz) is drawn, and the cadence carries on from it
    const s = onSaver();
    expect(s.skip(1000)).toBe(false);
    expect(s.skip(1016.7)).toBe(true);
    expect(s.skip(1066.7)).toBe(false); // 50 ms late frame
    expect(s.skip(1083.3)).toBe(true);
    expect(s.skip(1100)).toBe(false);
  });

  it('caps the pixel ratio at 1 when on and leaves resScale\'s rung alone when off', () => {
    expect(saverRatio(2, true)).toBe(1);
    expect(saverRatio(1.5, true)).toBe(1);
    expect(saverRatio(0.75, true)).toBe(0.75); // a zoomed-out screen keeps its own
    expect(saverRatio(2, false)).toBe(2);
  });

  it('Save-Data turns it on only when the browser says exactly true; a stored choice wins', () => {
    expect(saveDataAsked(SAVE)).toBe(true);
    for (const nav of [undefined, null, {}, { connection: null }, { connection: { saveData: false } }, { connection: { saveData: 'true' } }]) expect(saveDataAsked(nav)).toBe(false);
    const throwing = { get connection() { throw new Error('blocked'); } };
    expect(saveDataAsked(throwing)).toBe(false);
    expect(saverAtBoot(null, SAVE)).toEqual({ on: true, auto: true });
    expect(saverAtBoot(null, {})).toEqual({ on: false, auto: false });
    expect(saverAtBoot(false, SAVE)).toEqual({ on: false, auto: false }); // the stored OFF wins over Save-Data
    expect(saverAtBoot(true, {})).toEqual({ on: true, auto: false });
  });

  it('is stored in openaero_prefs_v1 as `saver`, keeping the rest, and prefs.js savePrefs keeps it', () => {
    expect(PREFS_KEY).toBe(BOOT_KEY);
    const st = mem();
    expect(loadSaverPref(st)).toBe(null);
    savePrefs(st, { sound: false, camera: 2, mission: 'kads_16_final', tilt: true }, 5);
    saveSaverPref(st, false, 6);
    expect(JSON.parse(st().getItem(PREFS_KEY))).toEqual({ v: 1, sound: false, camera: 2, mission: 'kads_16_final', tilt: true, saver: false, at: 6 });
    savePrefs(st, { sound: true, camera: 1, mission: 'kads_16_final', tilt: false }, 7); // Fly's own save
    expect(loadSaverPref(st)).toBe(false);
    expect(loadPrefs(st, ['kads_16_final'], 6)).toEqual({ sound: true, camera: 1, mission: 'kads_16_final', tilt: false });
    saveSaverPref(st, true);
    expect(loadSaverPref(st)).toBe(true);
  });

  it('never throws on junk, another version or blocked storage', () => {
    for (const raw of ['{oops', 'null', '42', JSON.stringify({ v: 2, saver: true }), JSON.stringify({ v: 1, saver: 'yes' })]) {
      expect(loadSaverPref(mem({ [PREFS_KEY]: raw }))).toBe(null);
    }
    const denied = () => { throw new Error('SecurityError'); };
    expect(loadSaverPref(denied)).toBe(null);
    expect(() => saveSaverPref(denied, true)).not.toThrow();
    const st = mem({ [PREFS_KEY]: 'junk' });
    saveSaverPref(st, true, 1);
    expect(JSON.parse(st().getItem(PREFS_KEY))).toEqual({ v: 1, saver: true, at: 1 });
  });

  it('skip() halves the drawn frames at 60 Hz, and the skipped frame\'s time lands in the next drawn one (no speed-up)', () => {
    const r = fakeRenderer(), res = createResScale(2);
    const s = createSaver(r, res, mem({ [PREFS_KEY]: JSON.stringify({ v: 1, saver: true }) }), {}, null);
    expect(s.on).toBe(true);
    expect(r.ratio).toBe(1); // applied at creation
    // main.js renderLoop: a skipped frame returns before lastTime moves, so dt = time since the last drawn frame
    let last = 0, simT = 0, drawn = 0;
    for (let i = 1; i <= 600; i++) {
      const t = i * 1000 / 60;
      if (s.skip(t)) continue;
      simT += t - last; last = t; drawn++;
    }
    expect(drawn).toBe(300);
    expect(simT).toBeCloseTo(last, 6); // the sim is exactly at the last drawn frame's time: nothing lost, nothing doubled
    expect(10_000 - simT).toBeLessThanOrEqual(1000 / 60 + 1e-6); // at most the one skipped frame behind the wall clock
  });

  it('holds resScale still while on (a 33 ms frame is the cap, not load) and gives it back its grace second when off', () => {
    const r = fakeRenderer(), res = createResScale(2);
    const st = mem({ [PREFS_KEY]: JSON.stringify({ v: 1, saver: true }) });
    const s = createSaver(r, res, st, {}, null);
    for (let i = 0; i < 1200; i++) {
      if (s.skip(i * 1000 / 60)) continue;
      stepResScale(res, 33.3);
      if (i === 500) resetResScale(res); // a pause or a menu on the way
    }
    expect(res.ratio).toBe(2); // not stepped down to the floor
    expect(r.ratio).toBe(1);
    expect(s.state.skipped).toBe(600);
  });

  it('the toggle switches it, stores it, restores resScale\'s ratio, and says why (Options opened) when Save-Data switched it on', () => {
    const els = {};
    let opened = false;
    const el = (id) => (els[id] ??= { id, textContent: '', attrs: {}, cls: new Set(['hidden']), listeners: {},
      setAttribute(k, v) { this.attrs[k] = v; }, classList: { replace: (a, b) => { els[id].cls.delete(a); els[id].cls.add(b); }, toggle: (c, on) => (on ? els[id].cls.add(c) : els[id].cls.delete(c)) },
      addEventListener(e, f) { (this.listeners[e] ??= []).push(f); },
      closest: () => ({ setAttribute: (k) => { if (k === 'open') opened = true; } }) });
    const doc = { getElementById: el };
    const r = fakeRenderer(), res = createResScale(2), st = mem();
    const s = createSaver(r, res, st, SAVE, doc);
    expect(s.on).toBe(true);
    expect(opened).toBe(true);
    expect(els.saverPicker.cls.has('flex')).toBe(true);
    expect(els.btnSaver.textContent).toBe('Battery saver: ON');
    expect(els.btnSaver.attrs['aria-pressed']).toBe('true');
    expect(els.txtSaverWhy.textContent).toBe(AUTO_TEXT);
    expect(AUTO_TEXT).toMatch(/browser asked to save data/);
    expect(AUTO_TEXT).toMatch(/skips the extra-sharp ground on final; other downloads stay the same/); // honest: only 0249's deep tiles are cut
    expect(AUTO_TEXT).not.toMatch(/\d+ ?%|hours?|minutes?/); // never claims a measured saving
    expect(loadSaverPref(st)).toBe(null); // nothing stored until the player chooses
    res.graceMs = Infinity;
    els.btnSaver.listeners.click[0]();
    expect(s.on).toBe(false);
    expect(r.ratio).toBe(2);
    expect(res.graceMs).toBe(RES_GRACE_MS);
    expect(els.btnSaver.textContent).toBe('Battery saver: OFF');
    expect(els.txtSaverWhy.textContent).toBe('');
    expect(loadSaverPref(st)).toBe(false);
    expect(s.skip(0)).toBe(false);
    expect(s.skip(16.7)).toBe(false); // off: every frame
  });

  it('a player who chose: Options stays as it was (nothing opened)', () => {
    let opened = false;
    const el = () => ({ textContent: '', setAttribute() {}, classList: { replace() {}, toggle() {} }, addEventListener() {}, closest: () => ({ setAttribute: () => { opened = true; } }) });
    createSaver(fakeRenderer(), createResScale(2), mem({ [PREFS_KEY]: JSON.stringify({ v: 1, saver: true }) }), SAVE, { getElementById: el });
    expect(opened).toBe(false);
  });
});
