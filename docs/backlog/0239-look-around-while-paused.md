---
id: 0239
title: Pause lets you look around (verify first: orbit drag, wheel zoom and the free camera work with the sim stopped)
status: ready
priority: P2
size: S
lens: player-feel
created: 2026-11-30
pr:
---

## Why
Microsoft Flight Simulator's "active pause" lets players explore the surroundings while the sim is stopped
(https://en.wikipedia.org/wiki/Microsoft_Flight_Simulator_(2020_video_game)). A paused frame in OpenAero is the
natural moment to enjoy the imagery or study a PAPI and a runway, and the results card pauses the flight behind it
(main.js `resultsPaused`). The Scout did not verify whether the orbit camera (main.js, canvas dragging) responds while
`sim.paused`; if it does not, the player stares at a frozen frame.

## What
First check: pause (menu or P), drag and pinch/wheel on the canvas, and read the camera state in `?debug`. If the orbit
camera already works paused, mark the ticket `shipped` with a test that pins it. If not, let the orbit, zoom and
camera-cycle inputs move the camera while paused (render continues; the physics and the coach stay stopped) and snap
back to the player's camera on resume.

## Acceptance criteria
- [ ] While paused, a drag on the canvas changes the orbit yaw/pitch and a wheel changes zoom (e2e reads the debug camera state)
- [ ] The physics state (position, velocity) is identical before and after the look-around (e2e)
- [ ] On resume the camera returns to the pre-pause view, not the dragged one
- [ ] No input leaks into the controls (stick, throttle) while paused
- [ ] Works at 390x844 touch (one-finger drag, pinch) and 1280x720 mouse

## Test plan
E2E in the style of the existing pause specs: pause, drag, assert the camera moved and `sim.pos` did not, resume,
assert the camera returned. Phone variant with touch drag.

## Out of scope
Free-fly camera that leaves the aircraft, photo mode, saving screenshots.
