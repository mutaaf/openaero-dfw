---
id: 0256
title: Displaced thresholds wear their white arrows, so you can see the pavement you must not land on
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-12-18
pr:
---

## Why
`buildRunways` in `src/main.js` draws the piano keys and a threshold bar at the displaced landing
threshold, but nothing marks the pavement before it, so on KDAL 13R, KADS 16, KDFW 13L, KAFW 34L
(and 13L/34 once 0255 lands) it looks like ordinary runway that happens to have a bar across it. A
pilot who knows the airport expects the arrows. AIM 2-3-3 (Runway Markings,
https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_3.html): "A ten feet wide
white threshold bar is located across the width of the runway at the displaced threshold. White arrows
are located along the centerline in the area between the beginning of the runway and displaced
threshold. White arrowheads are located across the width of the runway just prior to the threshold bar."

## What
For every runway end with `displacedM > 0`, add to the marks mesh: arrows along the centreline
from the pavement end to the threshold, pointing towards the threshold, and arrowheads across the
runway width just before the 10 ft threshold bar. Take the arrow shape and spacing from FAA AC
150/5340-1M (the displaced threshold marking figure; faa.gov PDFs download in the Builder's sandbox
when the Scout's fetch tool is refused, see LESSONS 2026-12-03). Draw into the existing `marks` list
(one mesh, no new draw call). Make the threshold bar 10 ft (3.05 m) as the AIM says: it is 3 m today,
so confirm and leave it. The centreline dashes through the displaced section are not drawn on the
runway's own markings, so skip them there.

## Acceptance criteria
- [ ] Ends with a displaced threshold show arrows and arrowheads; ends without one are pixel-identical to main
- [ ] Spacing and shape cited to the AC figure in a code comment
- [ ] Visible in a 1 NM final screenshot at 390x844 and 1280x720, no z-fighting (GROUND_OFFSET.marking)
- [ ] No frame-time regression (the e2e perf probe)

## Test plan
Unit test on the quad list for one displaced end (arrow count, all inside the runway, none past the
threshold) and one plain end (unchanged). A screenshot spec on KADS 16 final.

## Out of scope
Blast pads and stopways (chevrons); taxiway markings; unlit displaced-area lights.
