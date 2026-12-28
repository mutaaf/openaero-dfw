---
id: 0261
title: "Touch-and-go laps at Addison: land, reconfigure on the roll, take off again, count the laps"
status: ready
priority: P1
size: M
lens: content
created: 2026-12-28
pr:
---

## Why
The game teaches one landing at a time. Real pattern practice is the loop: land, clean up while rolling, power up,
lift off, fly the pattern again. It is the commonest hour in a student's logbook, and the one skill nothing in the
Drills group trains: the takeoff-configuration steps on a moving roll (flaps up, trim reset, full power, rotate) and
the discipline of a stable pattern the second and third time. Today after a pattern landing (0048) the player gets a
results card and must restart the mission.

Sources (cited, not copied): the FAA Pilot/Controller Glossary defines a touch-and-go as an operation that "lands and
departs on a runway without stopping or exiting the runway"; Boldmethod's guide says the key is to reconfigure for
takeoff while rolling (https://www.boldmethod.com/learn-to-fly/maneuvers/touch-and-go-landing-how-to-fly/); AOPA Flight
Training, "A different kind of landing" (https://www.aopa.org/news-and-media/all-news/2008/august/flight-training-magazine/a-different-kind-of-landing)
adds: retrim for takeoff, then full power once the airplane is in takeoff configuration. The AFH (FAA-H-8083-3C ch. 8-9)
has no touch-and-go procedure of its own (Scout search 2026-12-28), so the ticket cites the two secondary sources
and the pattern geometry already cited in `src/pattern.js`.

## What
Extend the KADS pattern mission (`src/pattern.js`, `src/missions.js` key `pattern_kads_16`) with an opt-in "laps" mode:
a second mission `pattern_kads_16_laps` ("KADS Touch-and-Go Laps (Cessna)", Drills group). After the first touchdown
that is not a bounce or crash, the sim does not end the flight: the coach says "Flaps up, trim, full power"
in that order as each is done (reuse `takeoffCoach.js` prompts for rotate), the player lifts off, and the coach resumes
the crosswind/downwind legs (existing pattern states). Three laps, then the results card for the lap set: per-lap
grade, with the worst lap capping nothing but shown. Touchdown stays graded by `landing.js` per lap. Pure state
machine in `pattern.js`; no new asset, host or network call.

## Acceptance criteria
- [ ] The mission is listed in the Drills group with a blurb saying three laps, and starts as `pattern_kads_16` does.
- [ ] After a clean touchdown the flight continues (no results card) until lap 3; the HUD/coach shows "Lap 2 of 3".
- [ ] Taking off with flaps still at landing setting is coached ("flaps up") and noted on that lap's line, not graded as a crash.
- [ ] A bounce or crash ends the set with the existing card; the best-grade store keys the laps mission separately.
- [ ] Works at 390x844 touch and 1280x720 keyboard; the coach never covers the horizon (existing layout rules).
- [ ] `npm run check` passes; boot JS budget unchanged (logic loads lazily with the other drills).

## Test plan
`tests/unit/pattern.test.js`: lap counter advances on touchdown, stops at 3, resets on crash. `tests/flight/pattern.test.js`:
the headless Kid guide flies one lap, rolls out, takes off and reaches pattern altitude again within the existing bound.
One e2e spec (`tests/e2e/patternLaps.spec.js`, short, warp 4x): start the mission, force a landing through the debug
hook, assert "Lap 2 of 3" is shown and the results card is hidden.

## Out of scope
Stop-and-go, full-stop taxi-back, other airports, ATC sequencing (0145 covers the landing clearance only).
