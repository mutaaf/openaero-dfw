---
id: 0262
title: Load the Cessna: one pilot or four people changes its weight, stall speed and climb, as the handbook says
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-12-24
pr:
---

## Why
The game's Cessna is always at 1,150 kg (about 2,535 lb), one weight for every flight. Real pilots load the airplane: a light solo flight
stalls slower, rotates earlier and climbs better than a full cabin, and the FAA teaches it as a rule: stall speed rises with the square
root of the weight ratio (Pilot's Handbook of Aeronautical Knowledge ch. 5 "Aerodynamics of Flight" and ch. 11 "Weight and Balance",
https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak). The POH's tables (Sec. 5) are written for 2,550 lb, so a
heavier or lighter load is a lever the player can feel and a test can check: Vs scales as sqrt(W / 2550 lb), climb rate falls as weight rises.

## What
Add a Load choice for the Cessna (start screen, with the other three steps folded into "more"; Pilot and Learner only): Solo (pilot, 170 lb), Two (340 lb),
Full (four, 680 lb, within the 172S's useful load of about 880 lb with full fuel after fuel weight; clamp so the airplane never exceeds the 2,550 lb maximum from POH Sec. 2),
default Two. The body mass is empty weight + load + fuel (`src/fuel.js` already tracks gallons; 6 lb per gal), set from `aircraft.js`'s `massKg` at spawn.
Every physics card that spawns the Cessna stays at the 2,550 lb the POH tables use, so `tests/flight/` does not move: the card helpers pass the load explicitly.
Show the weight on the briefing line (lb), and the results card of a landing says "Solo load: Vref 4 kt lower".

## Acceptance criteria
- [ ] A unit test: stall speed at Solo, Two and Full follows sqrt(W/2550 lb) within 2% (flaps up, power off), using the existing stall harness
- [ ] A flight card: Full-load climb rate at Vy is below Solo's, and the 2,550 lb case still matches POH Fig. 5-7 inside today's tolerance (no existing card changes value)
- [ ] The default (Two) leaves every existing `tests/flight/` and e2e result unchanged, or the PR lists each card that moved and why
- [ ] The choice is remembered (`prefs.js`), readable at 390x844, and absent for the 737 and F-16

## Test plan
`tests/flight/c172Load.test.js` (new), `tests/unit/loadWeight.test.js` for the mass bookkeeping; one e2e that picks Solo and reads `openaeroDebug().massKg`.

## Out of scope
Centre-of-gravity moves (weight and balance envelope), baggage, the 737 payload, the F-16 stores.
