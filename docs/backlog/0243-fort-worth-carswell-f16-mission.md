---
id: 0243
title: Fly the F-16 home: a Carswell (NAS Fort Worth JRB) final, the Lockheed Martin runway
status: ready
priority: P2
size: M
lens: content
created: 2026-12-11
pr:
---

## Why
The F-16 has flight cards but no mission anywhere (`grep f16 src/missions.js` is empty): the only way to fly it is
to pick it as the aircraft. The Fighting Falcon is a Fort Worth airplane, built at Air Force Plant 4 beside
Carswell Field, and NAS Fort Worth JRB (KNFW) is not in `src/airports.js`. It is the real runway for the
game's thesis ("fly the real DFW"): 17/35, concrete, about 12,000 x 200 ft, field elevation about 650 ft (AirNav,
https://airnav.com/airport/KNFW; sources agree to within 40 ft on length).

## What
Add KNFW with runway 17/35 from OurAirports `runways.csv` (the source `src/airports.js` already cites; a
fetch at ticket time, not a runtime call), surveyed ends and elevation, PAPI per the existing rule. Add one mission
`knfw_35_f16_final` (F-16, 5 NM final at 153 KIAS, the game's F-16 approach speed per 0155) with a plain blurb, and a
second `knfw_17_f16_final` if the pattern for paired ends already exists. Keep the Kid/Learner/Pilot assist rules as
for any final. Note on the airport entry that Carswell is a joint-use military field: say "NAS Fort Worth JRB (Carswell)".

## Acceptance criteria
- [ ] KNFW appears in the start screen's airport groups with its runway length and heading from the data
- [ ] The F-16 mission loads at 5 NM lined up and Kid lands it (follows the 0101/0158 kid-final card pattern; the 0158 crosswind gap stays out of scope)
- [ ] `tests/unit/airports` checks (threshold elevation, runway bearing vs magnetic, PAPI present) pass for KNFW
- [ ] Credits line names OurAirports for KNFW

## Test plan
Airports unit tests extended; mission-list e2e asserts the new entry; a headless flight card flies the F-16 final
and checks touchdown on the runway.

## Out of scope
Military ATC phraseology, restricted airspace, F-35s, Air Force Plant 4's buildings.
