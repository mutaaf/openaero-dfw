---
id: 0246
title: Steep spiral: three descending turns around a point, bank never past 60°, wind-corrected
status: proposed
priority: P2
size: M
lens: content
created: 2026-12-05
pr:
---

## Why
The Cessna lessons now cover the pattern, power-off 180 (0159) and turns around a point, but not the
maneuver that ties them together: a steep spiral is a constant-radius gliding turn around a ground point, used to
lose altitude over a field, and the wind makes the bank change all the way round. AFH (FAA-H-8083-3C) describes
it as a gliding turn around a point whose radius is chosen so the steepest bank does not exceed 60° (the Builder
verifies the current figure in the chapter, since search results quoted an older edition; chapter 9 of the 3B
edition: https://www.atsb.gov.au/sites/default/files/2024-03/FAA-H-8083-3B%20Chapter%209.pdf and the 3C index
https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/21_afh_index.pdf).
It reuses the turns-around-a-point machinery, so it is cheap and teaches the same wind lesson at a steeper bank.

## What
A Cessna mission starting at ~4,000 ft AGL over a field with a lit pole, engine at idle, flaps up, at the best-glide
speed (the Cessna's POH value, as emergencyDescent.js uses), a scenario wind. Fly three full turns around the pole
down to ~1,500 ft AGL. Grade radius spread, bank ≤ 60°, glide speed ±10 kt, and the roll-out heading. New lazy drill
module beside src/aroundPoint.js; missions.js; results text. Held until 0245 or 0211's shared helper is factored if
the Builder finds a duplicate-code cost; promote when there is room.

## Acceptance criteria
- [ ] A scripted wind-compensating glider pilot grades A/B; a constant-bank one grades D (tests/flight).
- [ ] Bank over 60° is called out and costs the grade; stall (power-off, steep) is graded as in 0159.
- [ ] Works at 390x844 and 1280x720; lazy chunk, boot budget unchanged.

## Test plan
tests/flight with the same four winds as aroundPoint; e2e: starts and card renders at both viewports.

## Out of scope
Engine-failure scenarios (0104), other aircraft, live METAR wind.
