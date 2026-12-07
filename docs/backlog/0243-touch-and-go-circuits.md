---
id: 0243
title: Touch-and-go circuits at Addison: land, reconfigure, climb out and go round again
status: ready
priority: P2
size: M
lens: content
created: 2026-12-07
pr:
---

## Why
The pattern mission ends at the first landing. Most flight training is repeated circuits: land, flaps up, full
power, rotate, climb to 1,000 ft AGL and fly the pattern again, five or ten times in a lesson. It is the replay
loop the game lacks: each circuit is a fresh grade, and the player feels themselves getting smoother. A touch-and-go
is a normal training manoeuvre (FAA AFH ch. 8, Approaches and Landings, and ch. 7 on the traffic pattern:
https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook; pattern altitude and
legs in AC 90-66C https://www.faa.gov/regulations_policies/advisory_circulars). Read the chapter and cite it.

## What
- Extend `pattern_kads_16` with a `circuits: n` option (default 3): after a graded touchdown while the wheels are
  on the runway and speed is above 40 kt, throttle above 90% restarts the lesson instead of ending it; the coach
  says "Flaps up, full power, rotate at 55 kt" (Cessna rotation speed from the POH card in `src/aircraft.js`).
- `src/pattern.js` gains `circuitCount(state)`; the HUD shows "Circuit 2 of 3" in the coach line.
- Each circuit keeps its own landing grade; the results card shows the three as a row and the best of the three
  is the mission's personal best. Stopping (brakes, throttle idle) ends the lesson as today.

## Acceptance criteria
- [ ] Unit test: the circuit counter advances only on a touchdown followed by full power above 40 kt, not on a
      bounce or a full stop; three circuits end the mission with three grades.
- [ ] The "Circuit n of N" text and the climb-out coach line show at 390x844 and 1280x720 without hiding the
      horizon or overlapping the speed tape.
- [ ] Personal best uses the best circuit; the existing single-landing flow is unchanged when `circuits` is 1.
- [ ] No frame-time regression, no new hosts.

## Test plan
Unit test for `circuitCount`; e2e flies a scripted touchdown and go with the debug hooks and asserts circuit 2
begins and the first grade is kept.

## Out of scope
Full-stop-taxi-back, other airports, other aircraft, ATC calls.
