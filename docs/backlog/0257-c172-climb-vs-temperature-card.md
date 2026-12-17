---
id: 0257
title: C172 climb rate falls with temperature as Fig. 5-6 says: 855 fpm at -20 C to 645 at 40 C at sea level, 465 to 285 at 8,000 ft
status: ready
priority: P2
size: S
lens: authenticity
created: 2026-12-17
pr:
---

## Why
The climb cards all fly ISA. Density altitude is the lesson the game already teaches (0226 hot-day takeoff,
a DA readout), and the POH gives the temperature effect on climb directly. 0226's note says the model's
hot climb is "less sensitive to temperature" than the POH's; a card on the chart itself makes that
measurable on its own instead of a side note in another test.

Source, read in full (172S POH, https://www.befa.org/wp-content/uploads/2019/12/POH-Cessna-172S.pdf,
p. 5-17, Figure 5-6, 2,550 lb, flaps up, full throttle), rate of climb fpm:

| Press alt (ft) | Climb KIAS | -20 C | 0 C | 20 C | 40 C |
|---|---|---|---|---|---|
| S.L. | 74 | 855 | 785 | 710 | 645 |
| 4,000 | 73 | 685 | 620 | 555 | 495 |
| 8,000 | 72 | 465 | 405 | 345 | 285 |

Fig. 5-7 note 3 adds: time, fuel and distance to climb rise 10% for each 10 C above standard.

## What
In `tests/flight/c172.test.js` (using `rocFpm` and the `isaDevC` the 10,000 ft card and `hotTakeoff.test.js`
set, `isaDeviationC`): cards at sea level and 8,000 ft for the -20 C and 40 C columns, each within +-15%,
plus a spread card: the 40 C rate is 0.75x (sea level) and 0.61x (8,000 ft) of the -20 C rate, +-0.08.
Misses are tagged `it.fails('KNOWN GAP (0257): ...')` with measured numbers and a follow-up ticket; no band
is loosened.

## Acceptance criteria
- [ ] Four rate cards and two spread cards, each citing Fig. 5-6 p. 5-17
- [ ] Both flight models run; measured values written beside each card
- [ ] Existing ISA climb cards unchanged
- [ ] `npm run check:fast` green

## Test plan
`tests/flight/c172.test.js` only. Paste the measured table (model vs POH) into the PR body.

## Out of scope
Changing the engine lapse (engine.js, 0099) to fit; file the gap instead.
