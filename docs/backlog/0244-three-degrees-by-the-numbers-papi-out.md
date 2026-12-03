---
id: 0244
title: PAPI out: fly the 3° by the numbers (about 300 feet per mile) lesson
status: ready
priority: P2
size: M
lens: content
created: 2026-12-03
pr:
---

## Why
Every approach in the game is flown by eye on the PAPI and the velocity vector. A real pilot
with the PAPI out (or at a field that has none) falls back on arithmetic: a 3° path loses
tan 3° x 6,076 ft = about 318 ft per nautical mile, and the working rule is "300 feet per mile":
at 3 NM from the threshold you want about 900 ft above the field, at 2 NM about 600, at 1 NM
about 300. The rounded 300 sits a little under 3° (about 2.8°), so it errs on the safe side.
FAA Order 8260.3B uses 318 ft/NM as 3.0°. It is a skill that teaches what the glidepath is,
and it is a genuinely different drill from the PAPI lessons: the game never asks the player to
read an altitude against a distance. Sources: https://laartcc.org/stm/300-per-mile-rule (says
the rule is rule-of-thumb, not in FAA publications) and
https://en.wikipedia.org/wiki/Rule_of_three_(aeronautics) ; the 318 figure is the geometry and
is in FAA Order 8260.3B (https://www.faa.gov/documentLibrary/media/Order/8260_3B-CHG21.pdf).
Do not present 300 ft/NM as an FAA rule in the coach text: call it "the pilot's rule of thumb".

## What
A mission on a KDFW or KDAL runway end with the PAPI dark (`runwayLights.js` already builds the
PAPI per end; add a per-mission "out" flag) starting 5 NM out at a deliberately wrong height
(about 400 ft high). The HUD shows the distance to the threshold (the hud already has ground
distance for the landing coach; if it is not on the main HUD, add a single `DME 3.2 NM` line
reusing the same value) and the coach says, in order: the target altitude for this distance
("3 miles: 900 above the field, you are 1,300"), then the correction (rate of descent to
regain the path: ground speed in knots x 5 = fpm for a 3° path, a standard rule). Grade the
altitude error at 3, 2 and 1 NM against 318 ft/NM x distance + threshold elevation; the results
line shows the three errors. Touches `src/missions.js`, a small `src/threeDegrees.js` coach
table (the pattern of `noFlap.js`/`shortField.js`), `runwayLights.js` (the flag) and results text.

## Acceptance criteria
- [ ] The mission starts with the PAPI dark for that runway end only (unit test on the lights group; other ends keep theirs) and the coach never mentions the PAPI.
- [ ] The target altitude at distance d is `thresholdElevFt + 318.4 * d` (unit test at 1, 2, 3 NM); the coach text names the rule as a rule of thumb.
- [ ] A scripted approach flown to the target altitudes scores a pass; one that stays 400 ft high at 1 NM fails as "high" (tests/flight, headless).
- [ ] Works at 390x844 touch and 1280x720; the new HUD distance line does not overlap the speed or altitude tapes at 390x844 and never hides the horizon (hudLayout test); boot JS unchanged.
- [ ] Not on Kid's first-flight path.

## Test plan
tests/unit: target altitude formula, the coach's ordered lines, the PAPI-out flag per end.
tests/flight: two scripted approaches (on the numbers, 400 ft high). tests/e2e: pick the
mission at both viewports, check the dark PAPI and the distance line, no overlap.

## Out of scope
A localizer-only or step-down non-precision approach, DME arcs, a VNAV or vertical-path
indicator, instruments for the 737 or F-16.
