---
id: 0243
title: Aircraft lights at dusk and night: red/green/white position lights and a strobe on the traffic jet and on your own aircraft
status: ready
priority: P1
size: M
lens: authenticity
created: 2026-12-03
pr:
---

## Why
At Dusk and Night the one other aircraft in the sky (the parallel-final 737 of 0080, and the
wake-turbulence jet of 0115) is a dark shape you can only find by its silhouette against the
sky, and the player's own aircraft has no lights a chase camera can see. Real aircraft light up
the night: 14 CFR 91.209 requires lighted position lights from sunset to sunrise (red on the
left wingtip, green on the right, white at the tail) and lighted anti-collision lights, and a
pilot's first cue to "traffic at 2 o'clock" after dark is a flashing white strobe, not a hull.
0076 shipped the landing light and left "strobes and nav-light colours" for a separate ticket
(this one). Sources: https://www.rotatepilot.com/regulations/14-cfr-91-209 and
https://www.faraim.org/faa/far/cfr/title-14/part-91/section-91.209/index.html . Read the
current eCFR text of 91.209 and 14 CFR 25.1385-25.1401 (the airliner light layout) before
fixing the colours, flash rate and the arcs; the exact flash rate is not in 91.209.

## What
In `src/aircraftModel.js` (or the small module that decorates the cached glTF clones), add
tiny additive-blend sprite or `PointsMaterial` lights at each aircraft's wingtips and tail
(per-aircraft offsets in `src/aircraft.js`, beside `spec.landingLight`): red left, green right,
white tail, and one white strobe that flashes about once a second (a double flash is fine).
Visible only when the sun is below the horizon (reuse the same sun-elevation test as 0076) and
never in daylight. Applies to traffic (`src/traffic.js`) and the player's aircraft in the chase
view. Steady nav lights; the strobe is a flash, so under `prefers-reduced-motion` it is steady
at half intensity (the invariant 7 floor). Lazy: ride an existing chunk, no boot growth.

## Acceptance criteria
- [ ] At the Night preset on the 4 NM final the traffic jet shows a red and a green point and a flashing white one; at Day none is visible (unit test on the light group's `visible`, plus an e2e pixel probe: a region around the jet is measurably brighter at Night with the lights than with them hidden).
- [ ] Left is red and right is green as seen from behind the aircraft (unit test on the sign of the local x offset).
- [ ] The strobe's on-time fraction over 10 s is between 5% and 20% (it flashes, it is not steady), and under reduced motion it never goes dark (unit test).
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; boot JS budget unchanged (`npm run check:budget`); no per-frame allocation (reuse the light group); perf probe within budget.

## Test plan
tests/unit: light offsets per aircraft (left red/right green), strobe duty cycle, sun gating.
tests/e2e `night.spec.js`: Night preset on the default final, sample pixels around the traffic jet
with the lights on and hidden (set the threshold between the two measured values, per
docs/LESSONS.md on light tests); Day control shows no difference.

## Out of scope
Taxi and runway-turnoff lights, a rotating beacon, light cones on the ground from the player's
strobe, lights on the F-16 formation (none flies), photoreal-tiles lighting.
