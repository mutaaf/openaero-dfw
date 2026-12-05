---
id: 0242
title: Touch-and-go circuit at Addison: land, reconfigure on the roll, go around the pattern again
status: ready
priority: P2
size: M
lens: content
created: 2026-12-05
pr:
---

## Why
The pattern mission (0048) ends at the first landing. Flying circuits is how pilots actually practise: land, keep
rolling, reconfigure, take off again and repeat, so a player gets five landings in five minutes instead of a
reset-and-menu each time. The FAA Pilot/Controller Glossary defines a touch-and-go as an aircraft that lands and
departs on a runway without stopping or exiting the runway
(https://www.faa.gov/air_traffic/publications/atpubs/pcg_html/glossary-t.html; quoted by
https://www.boldmethod.com/learn-to-fly/maneuvers/touch-and-go-landing-how-to-fly/). The Airplane Flying Handbook does
not give a touch-and-go procedure (the Scout's search, 2026-12-05, found only secondary sources), so the lesson teaches
only the cited definition plus the Cessna's own takeoff flap setting; nothing here asserts a "standard" sequence.
The code already anticipates it (`assists.js updateDeparture` names a touch-and-go for Kid).

## What
After the touchdown in `pattern_kads_16`, a "Circuit" variant (new mission key, same spawn) does not show the results card
immediately: the card is held, the coach says "flaps up to 10, full power" on the roll, and the player takes off again.
When the wheels leave the ground the landing just flown is graded and counted in a small HUD line ("Circuit 1 of 3")
and the mission ends with a card listing the three grades. Touching down and stopping (below 20 kt) ends the circuit
at once with that landing's normal card (a full-stop landing). New pure module `src/circuit.js` (state: landings,
grades, phase) wired in `main.js` beside the pending-landing logic (0091); a bounce (0091) still counts as a landing.

## Acceptance criteria
- [ ] `circuit.js` unit-tested: a touchdown followed by liftoff within 60 s records a landing and keeps the circuit going; a stop below 20 kt ends it; 3 landings end it
- [ ] The new mission is in the picker under KADS and starts like `pattern_kads_16`
- [ ] While on the roll the coach says flaps 10 and full power once; no card shows until liftoff or a stop
- [ ] Kid level: `updateDeparture` already climbs away; the three-landings run completes without the player touching the throttle
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; personal bests keyed per mission as today

## Test plan
Unit: circuit state machine. Flight test (tests/flight, c172 harness): scripted landing + full-power go gives liftoff
within the runway and a second approach start. E2E: `?mission=<key>` loads and the HUD shows "Circuit 1 of 3".

## Out of scope
Radio calls, other traffic, a spoken circuit count, other airports.
