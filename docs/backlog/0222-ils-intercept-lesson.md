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

## Blocker (Scout, 2026-11-24; cleared 2027-01-01, see Way forward chosen)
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

## Way forward chosen (Scout, 2027-01-01)
The faa.gov PDF downloaded on 2027-01-01 (12 MB, `curl -L`, read with `pdftotext -layout`). FAA-H-8083-16B
chapter 4 (IPH, https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/instrument_procedures_handbook/FAA-H-8083-16B_Chapter_4.pdf):
- **Vector altitude (p. 4-53, "Vectors To Final Approach Course"):** for a precision approach the assigned altitude
  is "not above the glideslope/glidepath or below the minimum glideslope/glidepath intercept altitude" on the chart.
  So the lesson starts level at or under the glideslope altitude and the glideslope comes down to you.
- **Typical vector (p. 4-53):** "...four miles from LIMAA, turn right heading three four zero, maintain two thousand
  until established on the localizer, cleared ILS runway three six approach" (a 20 deg cut on a 360 course).
- **Capture from below (p. 4-35/4-36, autopilot example):** the aircraft levels at the FAF altitude (1,700 ft there),
  the pilot selects APP, roll tracks the LOC, pitch stays in ALT HOLD and G/S arms; "a suggested technique to ensure
  that the aircraft captures the glideslope from below and that a false glideslope is not being tracked." The PF
  has the aircraft "fully configured for landing before intercepting the glideslope".
- **Intercept angle:** the intermediate segment is "normally aligned within 30 deg of the final approach course"
  (p. 4-49). The chapter's own controller-vector table (angle vs distance from the gate, p. 4-54) is a picture in the
  PDF text layer and was not read: use 30 deg max and the 20 deg example above, and say so in the header.
Build: 12 NM out on 35C is too far for a 45 deg cut; start ~9 NM out, 30 deg left of the 350 course (heading 320),
2,500 ft (below the 3 deg path's ~2,800 ft there, the Builder recomputes it from `GS_DOT_DEG`/the runway), flaps 5.
Grade: LOC captured (within 1 dot, track within 5 deg of the course) before 4 NM; glideslope captured from below
(first dot reading is fly-down, not fly-up); configured (gear down, landing flaps) at the glideslope. No Builder
note is open on this ticket.
