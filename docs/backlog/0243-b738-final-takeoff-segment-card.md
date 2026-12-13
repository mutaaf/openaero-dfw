---
id: 0243
title: 737 final-takeoff-segment card: one engine out, clean, max continuous thrust, climbs at least 1.2% (14 CFR 25.121(c))
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-13
pr:
---

## Why
After the second segment the engine-out takeoff path ends in the final segment: the airplane is clean
(en route configuration) and the one good engine is at maximum continuous thrust. 14 CFR 25.121(c)
requires a steady gradient of at least 1.2% for a two-engine airplane at the final takeoff climb
speed, at the weight at the end of the takeoff path. Source (read 2026-12-13):
https://www.law.cornell.edu/cfr/text/14/25.121. This is where the game's one-engine 737 is thrust-limited
the most, and no card guards it; a drag or thrust edit could quietly make an engine-out departure
unflyable. 0241 (drift-down) is the cruise-altitude cousin and stays blocked on its own source.

## What
A test-only card in `tests/flight/b738.test.js` beside `secondSegment()`: flaps 0, gear up, one engine
out, thrust at the model's maximum continuous setting (find it in `src/aircraft.js`/the engine model;
if none exists, use the largest throttle the game's engine-out Pilot would hold and say so), speed
1.25 x the model's clean stall speed (the standard final-segment speed; 25.107(g) puts VFTO at no
less than 1.18 VSR, so assert the card's speed meets that and say which the card flew), mass 60 t (a
mid-flight end-of-takeoff weight, stated in the card), at 1,500 ft above the field, settled 10 s,
gross gradient averaged over 20 s. Unmet: `it.fails` KNOWN GAP with a ticket, never a tuned constant.

## Acceptance criteria
- [ ] A card asserts gradient >= 1.2%, or a KNOWN GAP accepted by `scripts/check-gaps.mjs`
- [ ] Its conditions are asserted: flaps 0, gear up, one engine, speed within 2 kt, thrust setting named
- [ ] Measured gradient, speed and thrust fraction printed in the log
- [ ] The comment cites 25.121(c) and the URL above; it states the thrust and mass choices as the card's

## Test plan
`npx vitest run tests/flight/b738.test.js`; `node scripts/check-gaps.mjs`.

## Out of scope
Changing engine constants, the second segment (0168), the approach climb (0242).
