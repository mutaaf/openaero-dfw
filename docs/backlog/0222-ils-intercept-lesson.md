---
id: 0222
title: ILS intercept lesson: capture the localizer, then the glideslope from below
status: ready
priority: P1
size: M
lens: content
created: 2026-11-24
pr:
---

## Why
Every ILS mission starts lined up. The real skill is intercepting: roll out on a vector, capture
the localizer, hold altitude until the glideslope comes down to you (from below), then descend.
The HUD bars already read in dots (shipped), so the game has what the lesson needs.

## What
A 737 mission starting ~12 NM out on a 45 deg intercept heading at the glideslope intercept
altitude for DFW 35C, graded on a stable localizer capture and glideslope captured from below.

## Source (Scout, 2026-12-26: FAA-H-8083-16B chapter 4 read in full text, pdftotext)
Fetched from https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/instrument_procedures_handbook/FAA-H-8083-16B_Chapter_4.pdf
(the 403 of 2026-11-24 is gone; send a browser-like User-Agent if it returns). What the lesson teaches, with pages:
- p. 4-36 (autopilot ILS technique): level at the FAF altitude, configure, select approach mode; "Selecting APP once the aircraft
  has leveled at the FAF altitude is a suggested technique to ensure that the aircraft captures the glideslope from below and that
  a false glideslope is not being tracked." Fully configured for landing before the glideslope intercept.
- p. 4-35 (briefing): know the charted glideslope intercept altitude so a false glideslope is not followed inadvertently.
- p. 4-53 (vectors): the controller's altitude is "not above the glideslope/glidepath or below the minimum glideslope/glidepath
  intercept altitude" on the chart; sample clearance "four miles from LIMAA, turn right heading three four zero, maintain two
  thousand until established on the localizer, cleared ILS runway three six approach"; the approach gate sits 1 NM outside the FAF
  and no closer than 5 NM from the threshold.
The handbook's intercept-angle table is a picture the text extraction did not carry: the Builder uses a 30 deg intercept (a design
choice, stated in the mission text) and does not quote a table. Hold the intercept altitude (the glideslope's altitude at the
capture point, from `ils.js`) until the glideslope bar centres from above.

## Acceptance criteria
- [ ] FAA-H-8083-16B pp. 4-36 and 4-53 cited in `src/missions.js` and the lesson's header; the 30 deg intercept stated as a design choice
- [ ] Capture graded from the headless flight; Kid's guide flies it

## Test plan
Flight card flying an on-time and a late capture; e2e starts the mission.

## Out of scope
Procedures with real fixes, holding patterns, other airports.

