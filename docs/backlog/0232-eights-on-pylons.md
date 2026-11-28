---
id: 0232
title: Eights on pylons: fly the pivotal altitude, graded on how still the pylon holds in the window
status: ready
priority: P2
size: M
lens: content
created: 2026-11-28
pr:
---

## Why
The ground-reference set (turns around a point 0211, S-turns, rectangular course 0223) stops one step short of its
capstone. Eights on pylons is the Commercial Pilot ground-reference manoeuvre: fly a figure eight about two
pylons, holding the *pivotal altitude* so the pylon stays fixed on the wing, and the one number that makes it work
is physics anyone can check: pivotal altitude (ft above the pylon) = groundspeed (kt)² / 11.3. It changes with
every change of groundspeed, so in a wind the player has to climb and descend round the eight; the lesson shows
wind in the altitude, not only the ground track. Sources: studentpilot.com, "Eights on Pylons: Pivotal Altitude and
How to Fly Them" https://studentpilot.com/learn-to-fly/flight-maneuvers/eights-on-pylons/ (Hp = Vg²/11.3 kt, /15 mph,
plus the pylon's elevation); the Commercial ACS (FAA-S-ACS-7B) Area V Task E as summarised at
https://zeekinaround.com/commercial/performance-maneuvers-and-ground-reference-maneuvers/eights-on-pylons ("establish
the correct bank angle ... not to exceed 40°", no altitude tolerance: the pylon is the standard); Wikipedia "Eights on
pylons" https://en.wikipedia.org/wiki/Eights_on_pylons (same altitude for 60° near and 30° far bank; Commercial
requirement). The Builder confirms the ACS wording against FAA-H-8083-3C ch. 7 / FAA-S-ACS-7B if the PDF opens (faa.gov
returns 403 to the Scout's fetch tool) and writes any difference into the ticket and the card.

## What
A Cessna mission in the scenario wind (12 kt, as 0211/0223) over the open fields north-west of Alliance: two lit poles
a few wingspans apart on a line across the wind, entry on the downwind between them at the pivotal altitude for the
groundspeed. Follow aroundPoint.js / rectCourse.js: a new lazy `eights.js` (no boot growth), reuse `makeMarker`,
`lessonWx`, `letterGrade`, the results-card track plot. A HUD chip "PIVOT 1,020 ft" shows Hp for the current
groundspeed (so the player can chase it); the coach calls "pylon moving forward: climb / moving back: descend".
Grade the pylon's drift along the wing line (the angle between the wing and the pylon's line of sight, ± few degrees,
sampled while turning), the bank never over 40°, and no slip or skid. Kid: a guide that holds the altitude and asks
only for the bank.

## Acceptance criteria
- [ ] `pivotalAltitudeFt(gsKt)` returns gs²/11.3 (unit test: 100 kt → 885 ft, 80 kt → 566 ft)
- [ ] The HUD chip equals that function at the current groundspeed and updates through the turn
- [ ] A scripted pilot that flies the pivotal altitude and the right bank scores an A or B; one that holds a fixed
      altitude and bank in the 12 kt wind scores no better than a C (flight test, four wind directions)
- [ ] Bank over 40° is called and costs the grade; the card states the 40° limit and cites its source
- [ ] The results card plots the figure eight and the altitude trace with the pivotal altitude beside it
- [ ] Works at 390x844 and 1280x720; lazy chunk, boot JS unchanged; listed in the mission picker's drills

## Test plan
Unit: the formula and the grade bands. tests/flight: two scripted pilots (pivotal vs fixed altitude) in a 12 kt wind
from four directions. e2e: mission starts, chip shows, card renders at both viewports.

## Out of scope
The 737 and F-16, a live-METAR wind (a scenario wind as 0211), lazy eights and chandelles, pylon spacing from a
chart (the game's own is stated on the card).
