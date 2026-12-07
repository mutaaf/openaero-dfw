---
id: 0244
title: Runway incursion drill: a vehicle is on the runway at 200 ft, so go around
status: ready
priority: P2
size: M
lens: content
created: 2026-12-07
pr:
---

## Why
The go-around drill (0047) always starts from the game's own bad approach (fast, high). The most common real reason to
go around is outside the cockpit: someone is on the runway. Real pilots are drilled that a landing is only safe when
the runway is clear, and a "land anyway" is exactly what the game should not reward. A kid sees the truck, feels the
"oh no", and learns the answer (full power, climb) by doing it. Reference: FAA runway safety material
(https://www.faa.gov/airports/runway_safety) and SKYbrary "Runway Incursion"
(https://skybrary.aero/articles/runway-incursion); neither was read in full by the Scout: the ticket needs no number from
them, only the idea.

## What
New mission `runway_incursion` (KDFW 35C, Learner/Pilot, the Cessna and the 737 both, a stable 4 NM final). At 300 ft AGL
(a pure trigger in a new `src/incursion.js`) a service truck (a plain box mesh in the existing instanced-prop style used
by `runwaySigns.js`, no model file, no Rapier) appears on the runway about 1,500 ft past the threshold and the tower
calls, spoken and captioned like 0155/0149: "Go around, vehicle on the runway." The goAround machinery (`goAround.js`
state, coach steps) is reused: success is a climb through 500 ft AGL with a positive rate after the call. Landing
anyway (touchdown with the truck present) caps the grade at D with "should have gone around", as 0047 does.
No collision model: the truck simply is there; a touchdown on it is the failing verdict.

## Acceptance criteria
- [ ] Mission listed under KDFW with a one-line blurb; `?mission=runway_incursion` loads it
- [ ] Unit test: `incursion.js` fires once at ≤300 ft AGL, never before, and `incursionVerdict` is "went around" only for a
      positive-rate climb through 500 ft AGL after the call, "landed anyway" for a touchdown while the truck is present
- [ ] The call is captioned and spoken (voice off: captions only); the truck is visible on the runway in a screenshot at
      390x844 and 1280x720, not hidden by the PAPI or runway lights
- [ ] Kid assist level flies the hands-off go-around on its own (assist power-up) or the mission is Learner and Pilot
      only and says so in the picker: pick one and test it
- [ ] Boot JS within budget (lazy chunk); no frame-time regression in the perf probe

## Test plan
Unit test for `incursion.js`; e2e loads the mission, steps to 300 ft AGL, asserts the call text and the truck mesh is in
the scene, applies full throttle, asserts the results card says go-around complete. A second case lands and asserts D.

## Out of scope
Taxiing vehicles, a moving truck, radio phraseology beyond one call, other airports.
