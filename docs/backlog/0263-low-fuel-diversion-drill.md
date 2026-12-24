---
id: 0263
title: Low-fuel diversion drill: the tank reads 40 minutes, pick the nearest airport and land with the reserve
status: ready
priority: P2
size: M
lens: content
created: 2026-12-24
pr:
---

## Why
The Cessna now burns fuel (0162, `src/fuel.js`: FUEL readout, a 45 minute reserve, an empty tank stops the engine) but no mission asks the player
to manage it, so the model is unused outside long flights. A diversion is the real skill that fuel teaches: with the reserve running out,
choose the closest suitable airport and get there. 14 CFR 91.151 sets the day-VFR reserve of 30 minutes (45 at night); the game's
`RESERVE_MIN` is the number to use. See https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91/subpart-B/subject-group-ECFRd43c9ef4cbd5a5d/section-91.151
and the FAA Airplane Flying Handbook ch. 9, "Emergency Approaches and Landings".

## What
A new drill `fuel_divert_c172` in `src/missions.js` (kind `drill`, Cessna, Pilot and Learner): spawn at 3,500 ft AGL, 12 NM north-west of DFW's reference, cruising at 70% power,
fuel set to about 6.5 gal (~40 min at cruise, `fuelFlowGph`). The brief says the destination is 30 NM away and the tank will not make it with the reserve; the map
(`radar`/moving map) highlights the airports within range with the minutes needed. The player chooses one (any of the six airports in `airports.js`) and lands there on any runway;
the engine never quits unless the tank runs dry (then the existing dead-stick coach takes over). Grade on the card: landed with reserve, landed on the reserve, landed dry (engine out), plus the usual landing grade.
Pure helper `divertOptions(posXZ, groundSpeed, fuelGal)` returns each airport's distance, minutes and whether it is reachable, tested alone.

## Acceptance criteria
- [ ] `divertOptions` unit test: reachable/unreachable flags follow distance / groundspeed against fuel at the cruise flow, for three positions
- [ ] The mission's start fuel is as stated (6.5 gal +/- 0.2) on spawn at Pilot and Learner; Kid hides the drill
- [ ] Landing anywhere with fuel above `RESERVE_GAL` shows "reserve kept"; a flameout shows the dead-stick card path already built (0036) and the "ran dry" verdict
- [ ] Works at 390x844 touch and 1280x720; the FUEL readout stays visible on both; no new hosts

## Test plan
Unit for `divertOptions` and the verdict; e2e loads `?mission=fuel_divert_c172` and checks the debug state (fuelGal, position) and that the card appears after a scripted landing.

## Out of scope
Fuel planning screens, weather-driven diversions, the 737 or F-16, a new route UI.
