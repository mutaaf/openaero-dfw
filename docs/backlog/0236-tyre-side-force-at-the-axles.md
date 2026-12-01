---
id: 0236
title: Tyre side force acts at each wheel's axle, not at the CG, so the mains' moment holds the nose to the track
status: ready
priority: P1
size: M
lens: authenticity
created: 2026-12-01
pr:
---

## Why
Every airplane on the runway in this game is steered by a single lump: `flightModel.js` (lines ~173-185) applies the
tyres' side force at the CG (`sideX`, `sideZ`, no moment). A real airplane's main wheels sit behind the CG, so their
cornering force turns the nose towards the direction of travel (weathervaning, why a taildragger is hard and a
tricycle is easy); here nothing on the ground holds the nose to the track except the nose wheel's steering model and
the fin. 0158's Builder (2026-11-14) measured the cost: a castering nose wheel took a passing F-16 crosswind rollout
from 5.7 m to 1,375 m off the line, and the F-16 Kid/Learner crosswind cards (0158) cannot be fixed without this.
It is the one physics gap behind a pile of ground-handling tickets (0158, 0172) and "every object that moves moves by
its own physics" (AGENTS.md pillar 0).

## What
In `src/gear.js` (and its single consumer in `flightModel.js`), compute each strut's lateral tyre force from that
wheel's own sideslip (lateral velocity at the axle = body sideways velocity + yaw rate × arm, over the forward speed,
with the existing low-speed blend so a stopped airplane does not chatter), saturate it at μ × that wheel's load, and
apply it at the axle's position so it contributes a yaw moment about the CG. Replaces the CG-lumped `sideX/sideZ`
term; keep the existing total side-force cap behaviour as the sum of the wheels'. Strut positions already exist
(wheelbase and track in `src/aircraft.js` for all three airframes). Do NOT change any aircraft number to make a card
pass: if a ground card moves, report the before/after in the PR body and fix the model, not the card.

## Acceptance criteria
- [ ] Unit test (tests/unit): a main tyre aft of the CG with a +5 m/s sideslip yields a yaw moment that turns the nose
      toward the velocity (restoring sign), a nose tyre ahead of the CG yields the opposite sign, and a stopped
      airplane yields ~0 side force (no chatter)
- [ ] The existing ground cards pass unchanged: tests/flight/groundSteer, kidFinal (0100/0150 rollouts), xwTakeoff,
      wingLow, c172 0106 parked cards, and the 30 fps rollout card
- [ ] Flight card: with the nose wheel steering disabled (castered) and the pedals neutral, the 737 and the Cessna in
      a 10 kt crosswind rollout hold the nose within 10° of the track for 20 s (the mains' moment does the work)
- [ ] The KNOWN GAP (0158) cards are NOT flipped here (that stays in 0158); their measured numbers are logged in the PR
- [ ] No per-frame allocation in the hot path; perf probe within budget; boot JS budget kept (this is
      `flightModel.js`/`gear.js`: they are already in the boot chunk, so write compactly)

## Test plan
tests/unit/gear.test.js (the moment signs, the stopped case); tests/flight/groundSteer.test.js (castered-nose card);
run the whole tests/flight directory and list every number that moved.

## Out of scope
The F-16 nose-wheel schedule (0158 follows once this lands); differential braking; tyre relaxation length; rough-field
side loads.
