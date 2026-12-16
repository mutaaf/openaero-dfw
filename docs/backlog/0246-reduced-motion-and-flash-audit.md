---
id: 0246
title: Flashing lights and screen effects obey prefers-reduced-motion and the WCAG 3-flashes rule
status: shipped
priority: P2
size: S
lens: accessibility
created: 2026-12-14
pr: 391
---

## Why
The approach-light flashers race to the threshold "twice a second" (src/runwayLights.js header)
and other effects may blink (the audit finds them). Invariant 7 asks that `prefers-reduced-motion` is
respected for shake and flashes. WCAG 2.3.1 (Three Flashes or Below Threshold,
https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) allows at most
three flashes in any one second over a large area; a sequenced flasher chain is small and
probably within it, but nothing in the repo proves that, and nothing says what reduced motion does to
the flashers (touchdownFeel.js already drops its puffs; the lights have no such path).

## What
1. Audit every source of flashing or sudden full-screen change in `src/` (flashers, GPWS/stall
   banner blink, touchdown flash, lightning if any, ghost fade) and list each with its rate and
   screen share in a short table in the ticket's Builder note.
2. Under `prefers-reduced-motion: reduce`, show the flasher chain as steady lights (no sequencing
   blink); keep the runway readable. Any HUD banner blink > 3 Hz becomes steady.
3. A unit test holds each blinker's rate ≤ 3 Hz.

## Acceptance criteria
- [x] No element on the page blinks faster than 3 Hz (unit card over the constants).
- [x] With reduced motion on, the flasher lights render steady (e2e reads the light shader time
      uniform or the debug snapshot), and the first-seconds coach still reads.
- [x] Reduced motion off: lights unchanged (a pixel/uniform check).
- [x] Works at 390x844 touch and 1280x720.

## Test plan
Unit: rate constants. e2e with `page.emulateMedia({ reducedMotion: 'reduce' })` on a 4 NM final at night.

## Out of scope
New effects; sound.

## Builder note (2026-12-14): the audit
Every source of flashing or sudden change in `src/`, `index.html` and `styles.css`. A WCAG flash is a
pair of opposing luminance changes, so a blink at f Hz is f flashes a second.

| Source | Rate | Screen share | Reduced motion | Held by |
|---|---|---|---|---|
| Approach-light sequenced flashers (runwayLights.js) | 2 Hz per lamp (`FLASHER_HZ`; FAA: twice a second) | a few px points per lamp, a thin line at 4 NM | steady at 0.7 (`uFlash` 0, `api.flash`) | flashRates.test.js, flashers(.mobile).spec.js |
| Airport beacon (runwayLights.js, 0251) | 27 flashes a minute, 0.45 Hz, white and green in turn (`BEACON_FPM`; AIM 2-1-9: 24-30) | one point per field | steady at 0.7, colour still alternates every 2.2 s (`uFlash` 0) | flashRates.test.js, runwayLights.test.js |
| Overspeed IAS box amber (main.js drawTape) | 2 Hz (`OVERSPEED_FLASH_MS` 250 on / 250 off) | one 44x22 px box (1.25x with Large text) | steady amber | flashRates.test.js |
| Star twinkle (skyDome.js) | 1.0-2.7 Hz sinusoid, ±35% (`TWINKLE_RAD_S`) | single points | off (`uTwinkle` 0) | flashRates.test.js |
| Thunderstorm lightning (precip.js) | one 0.7 s rise-and-decay every 8-25 s | full-screen haze, 45% to white at peak | none (no flashes) | flashRates.test.js, precip.test.js |
| CSS `animate-pulse` (alert banners, live dots) | Tailwind's 2 s opacity pulse, 0.5 Hz | banners | `animation: none` (styles.css) | flashRates.test.js, accessibility.spec.js |
| Stall and master warning banners (main.js) | **were** toggled every physics step on bare thresholds (IAS < stall-warning speed, RA < 450 ft and sink > 1,400 fpm): a gusty reading could flicker them far past 3 Hz. Now held 0.5 s once up (`BANNER_HOLD_S`, aero.js `bannerShown`): ≤ 2 Hz | a wide banner | CSS pulse stops; the hold is the same | flashRates.test.js |
| Buffet cue (buffet.js) | camera shake by AoA, no blink | whole view | no shake; a steady amber edge by intensity | buffet.spec.js |
| Touchdown puffs (touchdownFeel.js) | once per touchdown | small | none | touchdownFeel.spec.js |
| Ghost of the best landing (ghost.js) | a fade, no blink | the airplane's size | reads the media query | ghost.js |
| Haptics / gamepad rumble | not visual | - | alert pulses skipped | haptics, gamepadRumble specs |

The banners' only blink of their own is the CSS pulse (0.5 Hz); the flicker above was found by the physics panel and fixed here. The
prop disc spins at 30-110 rad/s by design (a blur, not a luminance flash). Nothing else blinks.

Finding: every effect but the banners' threshold flicker already met the rule (the flashers' `uFlash` 0 under reduced motion dates from 0011's lights); this ticket names each rate as a constant the effect itself uses and adds the cards that hold them.

Limit (pre-existing, not changed here): main.js reads `prefers-reduced-motion` once at load, so the flashers, twinkle, lightning and buffet follow a mid-session change of the OS setting only after a reload (the CSS rule follows it live).

e2e: `flashers.mobile.spec.js` (390x844 touch, reduce: steady, coach reads); `night.spec.js`'s 35C night ILS test (1280x720, no preference: sequenced).
