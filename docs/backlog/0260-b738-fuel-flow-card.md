---
id: 0260
title: "The 737 burns fuel at the engine's certified rates: takeoff, climb-out, approach and idle, from the ICAO databank"
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-12-20
pr:
---

## Why
Operator focus: grow tests/flight with 737 cards that cite data. The Cessna has fuel (0162); the 737 has none, so its
engines never cost anything and a fuel gauge would be a lie. The ICAO Aircraft Engine Emissions Databank
(https://www.easa.europa.eu/en/domains/environment/icao-aircraft-engine-emissions-databank, measured per ICAO Annex 16
Vol. II) publishes the CFM56-7B26 fuel flow at four certification points: 100% (takeoff), 85% (climb-out), 30% (approach)
and 7% (idle) of rated thrust (rated output ~117 kN). A secondary copy of the row (Hong Kong EIA appendix 5.3.1-2,
https://www.epd.gov.hk/eia/register/report/eiareport/eia_2232014/html/Appendix%205.3.1-2%20(a+b).pdf) reads 1.221, 0.999,
0.338 and 0.113 (kg/s per engine, column labels cut off in the extract: the Builder must confirm the mapping and units in
the databank's own spreadsheet before using any number). EASA warns not to compare engines' efficiency from this data;
using it to pin one engine's flow at four thrust settings is its stated use.

## What
Pure `src/fuel737.js` (like `src/fuel.js`): fuel flow per engine as a piecewise-linear function of thrust fraction through
the four databank points, total mass burned integrated each tick, shown as a "FUEL kg" readout (Pilot level only) and
fed into the mass. No fuel state on Kid/Learner. Starting load is a stated round figure, cited as a loading choice.

## Acceptance criteria
- [ ] The four databank points are cited in the source with the spreadsheet's row, and the unit card reproduces each
      within 1% at its thrust setting.
- [ ] Headless: a 30 s takeoff-power ground roll burns within 5% of 2 x flow(100%) x 30 s.
- [ ] Idle descent flow is far below cruise flow; total burn never goes negative; empty tanks stop both engines
      through the existing engine-failed path.
- [ ] Existing B738 cards pass (mass changes only on Pilot and is within the card's tolerance, or the card's basis mass is stated).
- [ ] If the databank row cannot be read in full, write that in a Builder note and send the ticket back to `proposed`.

## Test plan
tests/unit/fuel737.test.js (the four points, interpolation, monotonic); a card in tests/flight/b738.test.js (takeoff-roll burn).

## Out of scope
Cruise fuel-flow tuning (no databank point), fuel-balance faults, range predictions.
