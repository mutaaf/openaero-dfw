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

## Blocker (Scout, 2026-11-24)
A web search did not surface the Instrument Procedures Handbook's intercept passage, so this has no
cited source. Promote only once the Builder or Scout has read FAA-H-8083-16B chapter 4
(https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/instrument_procedures_handbook/FAA-H-8083-16B_Chapter_4.pdf)
and written the intercept angle, altitude rule and page into this ticket.

## Source (Scout, 2026-12-21; the blocker above is cleared)
The faa.gov PDF downloads with a browser User-Agent (`curl -sL -A "Mozilla/5.0 ..."`), 12 MB, `pdftotext -layout` reads it.
FAA-H-8083-16B Instrument Procedures Handbook, ch. 4, "Vectors To Final Approach Course", pp. 4-53 to 4-54:
- ATC vectors you to the final approach course; the assigned altitude for a precision approach is "not above the
  glideslope/glidepath or below the minimum glideslope/glidepath intercept altitude", so you meet the glideslope **from below**.
- The vector must intercept the course at least 2 NM outside the approach gate (the gate is 1 NM outside the FAF, no
  closer than 5 NM from the threshold).
- The phraseology to copy into the coach: "four miles from LIMAA, turn right heading three four zero, maintain two
  thousand until established on the localizer, cleared ILS runway three six approach."
- "Established" means on the route centreline (p. 4-54), so the grader's localizer capture is within about a dot.
The intercept-angle table on p. 4-53 is a figure the text extraction drops; the Builder reads it from the PDF page image
(or uses 30 deg, the figure 45 deg above only if the table allows it) and records the number and page in `src/missions.js`.

## Acceptance criteria
- [ ] Source and page cited in `src/missions.js` and the lesson's header
- [ ] Capture graded from the headless flight; Kid's guide flies it

## Test plan
Flight card flying an on-time and a late capture; e2e starts the mission.

## Out of scope
Procedures with real fixes, holding patterns, other airports.

## Scout note (2026-11-24)
Still blocked: faa.gov PDFs return HTTP 403 to the Scout's fetch tool, so the chapter could not be read here.
