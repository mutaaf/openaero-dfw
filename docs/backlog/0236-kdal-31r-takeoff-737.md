---
id: 0236
title: Love Field takeoff mission: the 737 off 31R, a shorter runway than DFW's
status: ready
priority: P2
size: S
lens: content
created: 2026-11-29
pr:
---

## Why
Every takeoff drill sits at KDFW (13,400 ft) or KADS (Cessna). Love Field's 31R is about 8,800 ft, so the same
737 needs a bigger share of the runway, which is the lesson a real crew feels at a shorter field, and it puts the
downtown skyline in the windscreen on the climb-out. The approach missions already exist (`kdal_31r_final`,
`kdal_31r_dusk`); the departure is the missing half. Runway data is already in `airports.js` (OurAirports).

## What
One new `kind: 'takeoff'` mission in `src/missions.js`: `kdal_31r_takeoff` (`airport: 'KDAL'`, `rwy: '31R'`,
`aircraft: 'b738'`), reusing the existing takeoff spawn, callouts (0035) and takeoff coach (0093, 0173 is separate).
No new systems. Blurb names the runway length from the data (not a typed number). Grade as the KDFW roll does.

## Acceptance criteria
- [ ] The mission appears in the picker under KDAL and spawns on the 31R threshold, brakes held, heading within 1° of the end.
- [ ] A coached full-power roll lifts off before the runway end with the callouts at 80 kt, V1, Vr.
- [ ] The blurb's runway length comes from `airports.js` (a unit test fails if they disagree).
- [ ] Works at 390x844 touch and 1280x720 keyboard.

## Test plan
Unit: mission table lists `kdal_31r_takeoff`; its spawn equals the 31R end. e2e (`takeoff.spec.js` pattern): load via
the deep link, run the coach bot, assert liftoff before the end and the callouts.

## Out of scope
Wright Amendment history, noise abatement, a taxi-out, a departure procedure.
