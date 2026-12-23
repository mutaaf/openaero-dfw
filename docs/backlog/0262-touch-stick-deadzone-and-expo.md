---
id: 0262
title: The on-screen stick gets the gamepad's centre feel (small deadzone, gentle expo), tested
status: ready
priority: P1
size: S
lens: player-feel
created: 2026-12-23
pr:
---

## Why
`stickFromPoint` (src/input.js) maps the finger linearly across the whole pad: a 3 mm wobble of a
thumb resting on a phone is a visible bank change, which makes a stable final hard for the very
first-timer the game is for (invariant: flyable on any device). The gamepad path already does
better: gamepad.js applies `DEADZONE = 0.12` and `EXPO = 0.35`, so the centre is calm and the
edges full. The touch stick, the mouse-dragged pad and the iPad stick have neither. Found by reading
bindStick in src/main.js while playing the 4 NM final on a 390x844 phone.

## What
A pure `touchCurve(v)` in src/input.js: a 0.06 deadzone (finger resting on the knob's centre ring)
rescaled so the output still reaches 1 at the edge, then expo 0.25 (v*(1-e) + e*v^3 style, the same
form gamepad.js uses, imported so the two never drift). `stickFromPoint` stays the geometry;
bindStick passes through the curve. Kid and Learner unchanged beyond this (their assists shape
the result after). Pilot gets the same curve; no setting this ticket (a sensitivity option would be
its own).

## Acceptance criteria
- [ ] Unit card: curve(0)=0, curve(±0.06)=0, curve(±1)=±1, monotonic, odd-symmetric, curve(0.3) is
      below 0.3 and above 0.
- [ ] e2e (touch, 390x844): a 4 px finger offset leaves `sim.stick` at 0 (?debug hook), a drag to the
      rim reads 1.
- [ ] The existing touch e2e specs and the flight cards still pass (they drive sim.stick directly).
- [ ] Mouse-dragged virtual pad on desktop uses the same curve.

## Test plan
tests/unit/input.test.js (curve properties), e2e touch spec asserting deadzone and full scale.

## Out of scope
A user-facing sensitivity slider, the throttle track, tilt steering (0231), gamepad changes.
