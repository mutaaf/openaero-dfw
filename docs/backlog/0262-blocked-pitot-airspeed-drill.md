---
id: 0262
title: "Blocked pitot drill: the airspeed tape freezes, cross-check with pitch and power"
status: ready
priority: P2
size: M
lens: content
created: 2026-12-27
pr:
---

## Why
A blocked pitot tube is a real accident cause (Birgenair 301, Aeroperú 603 were static or pitot blockages) and a
standard instrument-failure lesson: with the ram opening blocked and the drain hole open, the airspeed reads
zero-ish; with both blocked it behaves like an altimeter (rises in a climb, falls in a descent). The FAA says
fly pitch and power from the known attitude-and-power table, not the dead needle. PHAK ch. 8 "Pitot-Static Systems"
and "Blocked Pitot Tube" (https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak/); AFH ch. 17
"Emergency Descents / Instrument failure". It teaches the sim's own pitch-and-power truth and uses no new data.

## What
A Cessna mission (Learner/Pilot only, never Kid): at 2,500 ft AGL on a left base to KDFW-area GA field, the
airspeed tape (and the IAS in the coach/HUD) goes dead after a few seconds: the drain-open case first (reads
falling to 0 over ~10 s) with a toast "Airspeed unreliable", then the coach reads pitch and power: "Pitch +3°,
power 2,000 RPM, that holds 80 kt". The player lands on pitch, power, the PAPI and the vertical speed; the grade
adds "flew without the airspeed". Touches missions.js, the HUD airspeed tape (a `pitotBlocked` flag, tape shows
dashes), coach table. Physics unchanged; only the displayed IAS is affected.

## Acceptance criteria
- [ ] With the flag the tape shows dashes and the IAS readout is hidden everywhere (HUD, results, stall horn still sounds off real alpha).
- [ ] The coach's pitch/power line values equal the airplane's actual trim at that condition (unit test against the flight model within 3 kt).
- [ ] Kid and the other missions never show the failure.
- [ ] Reduce Motion: no flashing; the toast is read via the existing live region.
- [ ] Works at 390x844 and 1280x720.

## Test plan
Unit: the pitch/power table vs the headless flight model. E2E: start the mission, wait 15 s, assert the tape's text is dashes and the coach line exists.

## Out of scope
Static port blockage (altimeter and VSI freezing), icing causes, a general failures menu.
