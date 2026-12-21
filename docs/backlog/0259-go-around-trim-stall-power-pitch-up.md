---
id: 0259
title: "Go-around on approach trim: full power pitches the Cessna's nose up, and the coach says push and retrim"
status: ready
priority: P1
size: M
lens: authenticity
created: 2026-12-21
pr:
---

## Why
The classic go-around trap in a Cessna is the elevator-trim stall: trimmed for a slow, nose-high
approach, the pilot adds full power and the nose rises hard, the speed decays and the wing stalls
low. The FAA's own flying handbook demonstrates it, and every instructor teaches "push, then
retrim". Our go-around drill (0047) and balked-landing card (flight card in tests/flight) never
meet it: `grep -i trim src/goAround.js` finds nothing, and `src/flightModel.js` has no
power-to-pitch coupling to find. The drill therefore teaches "add power, pull up", the opposite
of the real habit. Sources: Flying Magazine
https://www.flyingmag.com/technique-tip-week-trim-use-go-around/ ; Boldmethod
https://www.boldmethod.com/learn-to-fly/maneuvers/how-you-can-prevent-an-elevator-trim-stall/ ;
AFH ch. 9 "Go-Arounds (Rejected Landings)" in
https://www.faasafety.gov/files/events/SO/SO15/2022/SO15112841/Chapter9ApproachesAndLandings.pdf
(read the passage and quote its wording in the card before writing any number: the secondary
sources give no figure).

## What
Step 1, measure (no code change): fly the harness C172 (tests/flight/harness.js) trimmed hands-off
on a 65 KIAS, flaps 30 final, then full throttle with the stick free, and record the pitch rate,
the pitch gained in 3 s, and the speed lost. Write the numbers in this ticket.
Step 2: if the nose stays put (expected: no thrust-line or slipstream pitching moment exists), add a small
power pitching moment to the Cessna (spec field in `src/aircraft.js`, term in `src/flightModel.js`, in the
air only, ∝ thrust / dynamic pressure at the horizontal tail, sized so a stick-free full-power
application from approach trim climbs the nose several degrees in a few seconds, as the AFH
demonstration describes: state the size and its source in the spec). If no source gives a number, land
it as an `it.fails` card with a ticket tag (scripts/check-gaps.mjs) rather than inventing one.
Step 3: the go-around drill's coach (`src/goAround.js`, words through coach.js DRILL_TEXT) says
"Push the nose down and trim" when the pitch passes the drill's climb attitude with the nose still rising and the
speed falling, Pilot level only (Learner and Kid's assists already hold pitch). Grade: a stall or
speed under the flaps-30 stall during the climb-out caps D, as today; add one results-card line
naming the cause ("nose rose with power: push, then retrim").

## Acceptance criteria
- [ ] The measured stick-free full-power pitch-up is recorded in this ticket and pinned by a flight card with its source named (or an `it.fails` gap card with this ticket's id).
- [ ] A scripted pilot who pulls on adding power in the go-around drill does worse than one who pushes and retrims (flight card, both ways).
- [ ] Existing C172 cards (tests/flight/c172.test.js balked-landing climb, takeoff, Vx/Vy) still pass unchanged, with no tolerance loosened.
- [ ] Learner and Kid go-arounds still complete (kidFinal and goAround cards green).
- [ ] The coach line shows at 390x844 without overlapping the HUD.
- [ ] Boot JS budget unchanged (drill chunk only).

## Test plan
tests/flight/goAroundTrim.test.js (new): stick-free power step from approach trim, pilot scripts both ways. tests/unit for the coach
condition. Existing e2e goAround spec still passes.

## Out of scope
A full propwash/P-factor model (0200); trim wheel animation; the 737 and F-16.
