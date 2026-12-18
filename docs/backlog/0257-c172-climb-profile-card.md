---
id: 0257
title: C172 climb profile card: rate of climb at 4,000, 6,000 and 8,000 ft, and the time and distance from 2,000 to 8,000 ft
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-12-18
pr:
---

## Why
`tests/flight/c172.test.js` pins the climb at two points (sea level 729 fpm, 10,000 ft 315 fpm) and the
service ceiling, but nothing between. A rate curve with the right ends can still be wrong in the middle
(0099 and 0242 both moved the top end), and a student plans a climb from the middle: the POH's own worked
example is "2,000 to 8,000 ft requires 2.2 gallons ... 15 nautical miles" (Section 5, Fuel Required,
p. 5-6). A card on the whole profile catches a bent curve the two points cannot.

Source, read in full from the 172S POH (https://www.befa.org/wp-content/uploads/2019/12/POH-Cessna-172S.pdf,
p. 5-18, Figure 5-7, standard temperature, 2,550 lb, flaps up, full throttle, mixture leaned above 3,000 ft):

| Press alt ft | Climb KIAS | ROC fpm | Time from SL min | Fuel gal | Dist NM |
|---|---|---|---|---|---|
| S.L. | 74 | 730 | 0 | 0.0 | 0 |
| 2,000 | 73 | 655 | 3 | 0.8 | 4 |
| 4,000 | 73 | 600 | 6 | 1.5 | 8 |
| 6,000 | 73 | 505 | 10 | 2.2 | 13 |
| 8,000 | 72 | 410 | 14 | 3.0 | 19 |
| 10,000 | 72 | 315 | 20 | 3.9 | 27 |

(Fig. 5-6 gives 685/575/465 fpm at 4,000/6,000/8,000 ft at -20 C, 620/515/405 at 0 C: ISA at 4,000 ft is
7 C, at 8,000 ft -1 C, so the two charts agree within about 5%.)

## What
Tests only (no model change unless a card fails, then see Out of scope):
1. In `tests/flight/c172.test.js`, add cards flown with the existing `rocFpm(altM, kts)` helper at the
   chart's climb speed (73 KIAS at 4,000 and 6,000 ft, 72 KIAS at 8,000 ft), ISA: 600, 505 and 410 fpm,
   each within +-12% (the 10,000 ft card uses +-15%).
2. A climb-profile card: fly the climb from 2,000 to 8,000 ft at 73 KIAS, full throttle, ISA, flaps up,
   with the existing `fly`/`speedHoldPilot`; assert time within +-15% of 11 min (14 - 3, Fig. 5-7) and
   distance (TAS integral, zero wind) within +-15% of 15 NM (19 - 4, and the POH text's 15 NM).
   Run on both flight models like the sibling cards.
3. Any card that misses its band lands as `it.fails('KNOWN GAP (0257): ...')` with a measured number,
   and a new ticket is filed for the fix (`scripts/check-gaps.mjs` requires the tag).

## Acceptance criteria
- [ ] Three rate-of-climb cards (4,000, 6,000, 8,000 ft) cite Fig. 5-6/5-7 in a comment with page 5-18
- [ ] A 2,000 to 8,000 ft climb-profile card asserts ~11 min and ~15 NM, both models
- [ ] The measured values are written next to each card (as the 0242 card does)
- [ ] `npm run check:fast` green; no existing card changed or loosened
- [ ] Any miss is a tagged `it.fails` gap with its own ticket, never a loosened band

## Test plan
`tests/flight/c172.test.js`: the cards above. Run `npx vitest run tests/flight/c172.test.js` and paste the
measured numbers into the PR body.

## Out of scope
Fixing the climb curve if a card misses (file a ticket; 0157 already holds the Vx/Vy shape question). Fuel
used (0162 covers the burn).
