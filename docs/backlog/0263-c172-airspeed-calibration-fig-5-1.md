---
id: 0263
title: "C172 indicated vs calibrated airspeed: a pure KIAS to KCAS table from POH Fig. 5-1, pinned by a flight card"
status: ready
priority: P2
size: S
lens: authenticity
created: 2026-12-25
pr:
---

## Why
Every Cessna V-speed in the 172S POH is printed in KIAS, but the game's airspeed is calibrated (flightModel.js
IAS = TAS·sqrt(sigma), no position error) and the flight cards already carry the conversion by hand ("stalls clean near
53 KCAS = 48 KIAS", tests/flight/c172.test.js:74). A pilot who reads 60 KIAS on a real flaps-30 final is flying 63 KCAS; the
game has no table for this, so each card and the speed bug re-derive it. POH Section 5, Fig. 5-1 "Airspeed Calibration,
Normal Static Source" (p. 5-9) is a clean numeric table (read with `pdftotext -layout` from
https://www.befa.org/wp-content/uploads/2019/12/POH-Cessna-172S.pdf, Rev. 7/8/98):

| Flaps | KIAS | KCAS |
|---|---|---|
| UP | 50 60 70 80 90 100 110 120 130 140 150 160 | 56 62 70 78 87 97 107 117 127 137 147 157 |
| 10° | 40 50 60 70 80 90 100 110 | 51 57 63 71 80 89 99 109 |
| 30° | 40 50 60 70 80 85 | 50 56 63 72 81 86 |

(Figure 5-1 sheet 2 gives the alternate static source; out of scope.)

## What
Add `src/airspeedCal.js`: `c172KcasFromKias(kias, flapsDeg)` and `c172KiasFromKcas(kcas, flapsDeg)`, piecewise-linear
over the table above (flaps 20 uses the flaps-10 row, as aero.js already interpolates flaps 20 between 10 and 30;
clamp outside the table, never extrapolate). No change to what the HUD shows in this ticket: it is the checked data the
next ticket (showing KIAS on the Cessna's tape and speed bug) will use. Re-express the three stall cards in
tests/flight/c172.test.js with the module instead of hand-written KCAS constants.

## Acceptance criteria
- [ ] Every one of the 26 table points round-trips exactly (KIAS to KCAS and back) in a unit test
- [ ] Flaps 20 and in-between speeds interpolate; a speed outside the row clamps to its end value
- [ ] The existing stall cards (48/42/40 KIAS from Fig. 5-3) are expressed as `c172KcasFromKias(...)` and still pass unchanged
- [ ] No runtime change: `npm run check` is green and the boot JS budget is untouched (the module is imported only by tests)

## Test plan
tests/unit/airspeedCal.test.js: the 26 points, interpolation, clamping, round-trip. tests/flight/c172.test.js: stall cards use it.

## Out of scope
Showing KIAS in the HUD or speed bug, the alternate static source, the 737 and F-16, altitude (position error is a function of AoA, not density).
