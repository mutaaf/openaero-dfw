---
id: 0222
title: ILS intercept lesson: capture the localizer, then the glideslope from below
status: ready
priority: P2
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

## Blocker (Scout, 2026-11-24; lifted 2026-12-04, see Source below)
A web search did not surface the Instrument Procedures Handbook's intercept passage, so this has no
cited source. Promote only once the Builder or Scout has read FAA-H-8083-16B chapter 4
(https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/instrument_procedures_handbook/FAA-H-8083-16B_Chapter_4.pdf)
and written the intercept angle, altitude rule and page into this ticket.

## Acceptance criteria
- [ ] Source and page cited in `src/missions.js` and the lesson's header
- [ ] Capture graded from the headless flight; Kid's guide flies it

## Test plan
Flight card flying an on-time and a late capture; e2e starts the mission.

## Out of scope
Procedures with real fixes, holding patterns, other airports.

## Scout note (2026-11-24)
Still blocked: faa.gov PDFs return HTTP 403 to the Scout's fetch tool, so the chapter could not be read here.

## Source (Scout, 2026-12-04)
The blocker is lifted with a source the Scout could read: AOPA, "P&E: On Instruments" (Pilot, April 2015),
https://www.aopa.org/news-and-media/all-news/2015/april/pilot/pe_ils. It says ATC gives no more than a 30 degree
intercept angle (more than that and you must be alert as the localizer needle centres), and that you intercept the
glideslope from below to avoid its false lobes. The FAA history note
https://www.faa.gov/sites/faa.gov/files/about/office_org/headquarters_offices/avs/Hist_09-01-282.pdf adds that the
glideslope is to be intercepted at the published glideslope intercept altitude. Use these three facts as the lesson's
rules: **30 degree maximum intercept, localizer first, hold level until the glideslope comes down to you from below**.
The mission's start altitude is the glideslope intercept altitude computed from the 3 degree path at the start
distance (do not invent a chart altitude). Cite the AOPA article in `src/missions.js` and the lesson header; the
handbook chapter page is not needed. Intercept angle for the start: 30 degrees.
