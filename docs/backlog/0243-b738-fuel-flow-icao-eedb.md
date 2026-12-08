---
id: 0243
title: The 737 burns fuel at the ICAO databank rate: a card per phase (takeoff, climb, approach, idle)
status: proposed
priority: P2
size: M
lens: authenticity
created: 2026-12-08
pr:
---

## Why
The Cessna's fuel burn is pinned to its POH (0162); the 737 has no fuel model, so "physics you
can check" stops at thrust. The ICAO Aircraft Engine Emissions Databank publishes certified fuel
flow for each engine at four LTO power settings (7% idle, 30% approach, 85% climb-out, 100%
takeoff), per engine, in kg/s. The 737-800's CFM56-7B26 is listed there, so a card can fly the
model at each setting and compare the thrust-specific fuel consumption. Source (EASA hosts the
spreadsheet): https://www.easa.europa.eu/en/domains/environment/icao-aircraft-engine-emissions-databank

## Why it is proposed
The sandbox cannot confirm the exact CFM56-7B26 rows, and `src/fuel.js` is Cessna-only. The
Builder promotes it by first adding the four fuel-flow numbers (with the sheet's UID and
retrieval date) to this ticket from the databank. Scout: promote once that section exists.

## What
Pure `src/fuel.js` 737 branch (lazy chunk, Pilot only) integrating fuel flow from N1/thrust,
and a `tests/flight/b738.test.js` card per LTO setting within 10% of the databank value.

## Acceptance criteria
- [ ] Four cards (idle, approach, climb-out, takeoff) within 10% of the cited values.
- [ ] Pilot-only readout in kg; Kid and Learner unchanged; boot bytes unchanged.

## Test plan
Flight cards above plus a unit card for the pure fuel-flow function.

## Out of scope
Cruise fuel (the databank has none), the F-16, a fuel-out engine quit for the 737.
