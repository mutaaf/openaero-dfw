---
id: 0256
title: C172 short-field landing distance at altitude and on a hot day matches POH Fig. 5-11 (8,000 ft and 40 C, not only sea level)
status: ready
priority: P1
size: M
lens: authenticity
created: 2026-12-17
pr:
---

## Why
The landing cards fly one point: sea level, 15 C (1,335 ft total, ~575 ft roll). The game puts you on a
density-altitude day at DFW and the hot-day takeoff lesson (0226) exists, but the landing side of the
POH's table has never been checked: the airplane lands faster over the ground in thin air, so the roll
and the air distance grow. `shortFieldLanding` in `tests/flight/harness.js` fixes the field at sea level
(it only takes `isaDevC`), so no card can ask.

Source, read in full (172S POH, https://www.befa.org/wp-content/uploads/2019/12/POH-Cessna-172S.pdf,
p. 5-23, Figure 5-11, 2,550 lb, flaps 30, power off, max braking, paved level dry, zero wind, 61 KIAS at
50 ft). Ground roll / total over a 50 ft obstacle, ft:

| Press alt | 0 C | 10 C | 20 C | 30 C | 40 C |
|---|---|---|---|---|---|
| S.L. | 545 / 1290 | 565 / 1320 | 585 / 1350 | 605 / 1380 | 625 / 1415 |
| 4,000 | 630 / 1425 | 655 / 1460 | 675 / 1495 | 700 / 1535 | 725 / 1570 |
| 8,000 | 735 / 1585 | 760 / 1630 | 790 / 1670 | 815 / 1715 | 840 / 1755 |

So 8,000 ft at 40 C is +54% roll and +36% total against sea level at 0 C.

## What
1. Harness: give `shortFieldLanding` a `fieldFt` (pressure altitude of the runway) alongside `isaDevC`,
   placing the body at `fieldFt + 50 ft` and setting the ground at that elevation the way
   `shortFieldTakeoff` / `hotTakeoff.test.js` do (`isaDeviationC`), with 61 KIAS at 50 ft as the chart says.
2. Cards in `tests/flight/c172.test.js` (both models): 4,000 ft at 20 C (675 / 1495) and 8,000 ft at 40 C
   (840 / 1755), roll and total each within +-15% (the sea-level cards' band); plus a ratio card: the
   8,000 ft / 40 C total is 1.36x the sea-level / 0 C total (Fig. 5-11), +-0.08.
3. A miss is a tagged `it.fails('KNOWN GAP (0256): ...')` with measured numbers and a follow-up ticket.

## Acceptance criteria
- [ ] `shortFieldLanding` accepts a field elevation; existing sea-level cards unchanged and still green
- [ ] Three cards (4,000 ft/20 C, 8,000 ft/40 C, the ratio) cite Fig. 5-11, p. 5-23
- [ ] Measured values written beside each card, both flight models
- [ ] No loosened band anywhere; a gap is tagged and ticketed
- [ ] `npm run check:fast` green

## Test plan
`tests/flight/harness.js` (new option), `tests/flight/c172.test.js` (cards). Paste measured roll and total
for each case into the PR body.

## Out of scope
Grass and flaps-up landings (note 3 and note 4 of Fig. 5-11; `softField.test.js` and `noFlap.test.js`
already cover those). Tuning ground friction or the aero to fit.
