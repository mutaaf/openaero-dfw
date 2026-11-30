---
id: 0234
title: Runway centreline lights change colour towards the far end, and the touchdown zone gets its light bars
status: shipped
priority: P2
size: S
lens: authenticity
created: 2026-11-30
pr: 349
---

## Why
At night (and in the low-IFR mission) the long runways show a flat row of white centreline lights, the same for the whole
length. On a real precision runway the centreline tells a pilot how much runway is left without a number: white, then
alternating red and white over the last 3,000 ft, then all red over the last 1,000 ft; and the touchdown zone has its own
bars of white light. Both are what a pilot at KDFW 35C or 17C would recognise on rollout, and both are an answer to "where
do I put it down / how much is left" that costs the HUD nothing. Today `layoutRunwayLights` (src/runwayLights.js) puts one
omnidirectional white `LIGHT.centre` point every 50 ft on any runway over 2,300 ft, and no touchdown-zone lights at all.

Sources (FAA; the AC 150/5340-4 series is superseded, so the Builder confirms the figures in the current
AC 150/5340-30 or AIM before citing them in the code header):
- AIM 2-1-5 "In-runway lighting": centreline lights white, "alternating with red for the next 2,000 feet" and "all
  centerline lights are red" for the last 1,000 feet; touchdown zone lights are two rows of transverse white bars, steady,
  from 100 ft past the threshold to 3,000 ft (or the runway midpoint if shorter).
  https://www.faa.gov/Air_traffic/publications/atpubs/aim_html/chap2_section_1.html
- AC 150/5340-4C (earlier text of the same layout): alternate red and white "from the 3,000-foot to the 1,000-foot
  points" and all red for the last 1,000 ft; the touchdown-zone bars at 100 ft intervals from the threshold, the length
  halved for runways under 6,000 ft. https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_150_5340-4C.pdf

## What
In `layoutRunwayLights` (pure, already unit-tested):
- Centreline: seen from each landing direction, a light is white until 3,000 ft from the far end, then alternating
  red/white to 1,000 ft, then red. The lights are two-way in real life, so emit them directional per end (the existing
  `dirX/dirZ` and `kind`), colour by distance to the end the viewer is rolling towards. Add a `LIGHT.centreRed` kind (or a
  colour field) and its `COLOURS` entry (the end bar's red).
- Touchdown zone: on runways with an instrument approach and the centreline (the same `len > 2300` rule), per landing end,
  a pair of white bars (3 lights each, either side of the centreline, ~1.5 m apart as the approach lights' k * 1.05 m)
  every 100 ft from 100 ft past the threshold to min(3,000 ft, half the runway), facing the approach.
- Keep it one Points draw call, no per-frame allocation. Count the points before and after (KDFW has seven runways) and say
  in the PR what the increase is; if it pushes the lights' buffer past what the perf probe (docs/PERF.md) allows, thin the
  centreline's red/white to what the eye can see (the 50 ft spacing is kept white only).

## Acceptance criteria
- [ ] Unit test: for KDFW 35C, lights within 1,000 ft of the far end are red, from 3,000 to 1,000 ft alternate, and the rest
      white, for each landing direction; a 6,000 ft runway halves nothing it should not (centreline rule is the far-end distance).
- [ ] Unit test: touchdown-zone bars start 100 ft past the threshold, repeat every 100 ft, stop at 3,000 ft (or half the
      runway on a short one) and exist on both ends of every runway that has the centreline.
- [ ] A night screenshot on the rollout of 35C shows the colour change (attach to the PR; at 390x844 and 1280x720).
- [ ] No console errors; e2e smoke, night and low-IFR specs unchanged; perf probe within budget.
- [ ] `public/CREDITS.md` untouched (no new asset); the header comment of runwayLights.js cites AIM 2-1-5.

## Test plan
tests/unit/runwayLights.test.js gets the two cards above; the existing night e2e (0060) still passes; one screenshot.

## Out of scope
Taxiway lights, runway guard lights, stopbars, signs (see 0235), and any change to the approach light system.
