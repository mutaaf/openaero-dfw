---
id: 0238
title: Battery saver option: 30 fps cap and a lower pixel ratio, on by default under Save-Data
status: shipped
priority: P1
size: M
lens: performance
created: 2026-12-02
pr: 357
---

## Why
The people this has to impress are holding a phone, and a phone running a WebGL scene at 60 fps over satellite
tiles gets hot and drains in minutes; a throttled phone then drops frames anyway. `src/resScale.js` already lowers
the drawing buffer when frames run long, but there is no way for the player to say "spend less": no frame cap and no
respect for the browser's own signals. Two real signals exist: the `Save-Data` client hint, exposed to scripts as
`navigator.connection.saveData` (Chromium on Android; https://developer.mozilla.org/en-US/docs/Web/API/NetworkInformation/saveData),
and the player's own choice. Halving the frame rate halves the GPU work and tile decoding per second; 30 fps is a
standard "battery saver" mode in mobile games. Flight stays correct because the physics steps on its own clock.

## What
- Options gets "Battery saver" ON/OFF (`#batteryPicker`, same pattern as the Ghost and Vibrate toggles), stored in
  `openaero_prefs_v1` as `saver` (absent = follow Save-Data: on when `navigator.connection?.saveData === true`,
  else off; feature-detected, never throws).
- On: the render loop draws every second display frame (the sim keeps stepping at its fixed rate, no physics change;
  `src/main.js` loop, a tiny pure `drawThisFrame(frameNo, saver)` in `src/resScale.js`), and `resScale`'s ceiling is
  capped at 1.0 (never above one device pixel per CSS pixel); tile prefetch radius and shadow map are untouched.
- A one-line toast on first auto-enable ("Battery saver is on because your browser asked to save data. Change it in
  Options."). Honest labels: never say it saves a measured amount.
- Frame pacing: with the cap on, dt fed to the camera smoothing must still be real elapsed time (no 2x speed-up).

## Acceptance criteria
- [ ] With saver on, the number of `renderer.render` calls over 2 s of wall time is within 45-55% of saver off (e2e
      probe through the existing `?debug` counters; under `simWarp` assert on sim-clock-independent frame counts per
      `docs/LESSONS.md` 2026-11-26).
- [ ] A landing flown headless with saver on produces the same grade as off (physics unchanged; unit card).
- [ ] Saver off by default on desktop; a stubbed `navigator.connection.saveData = true` turns it on at boot and the
      stored explicit OFF wins over it.
- [ ] Works at 390x844 touch and 1280x720; no console errors; the toggle is keyboard reachable.
- [ ] Boot JS within budget.

## Test plan
tests/unit/resScale.test.js (drawThisFrame cadence, ceiling cap), prefs round-trip with `saver`, e2e options toggle
and Save-Data stub (`page.addInitScript`).

## Out of scope
Dropping imagery quality or tiles (a separate ticket if the numbers justify it), measuring battery, a thermal API.

## As shipped (PR #357)
- The cap is by time, not a frame counter: at most ~30 drawn frames a second at any refresh (every second frame at 60 Hz,
  every fourth at 120 Hz), and none skipped on a device already under ~45 fps (`src/saver.js` drawThisFrame).
- "No physics change" is precise as: the integration sub-steps each 30 fps frame 3 x 1/90 s instead of 3 x 1/180 s
  (≤ 1/60 s either way); tests/flight/kidFinal.test.js lands the same at both (calm and a steady wind). In turbulence the
  per-frame gust draw differs, so a seed's grade matches as a spread, not flight by flight.
- No toast on the auto-enable: at Fly it overwrote the takeoff's density-altitude toast and covered the tapes (validation
  panel). Instead the start screen opens Options on the toggle and its reason.
- The `drawThisFrame(frameNo, saver)` the ticket put in resScale.js lives in saver.js (a boot module's export imported by a
  lazy chunk grows boot).
