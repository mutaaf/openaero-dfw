---
id: 0243
title: Runway edge lights turn yellow for the last 2,000 ft (or half the runway) of the roll
status: ready
priority: P2
size: S
lens: authenticity
created: 2026-12-09
pr:
---

## Why
FAA AIM 2-1-4: "runway edge lights are white, except on instrument runways yellow replaces
white on the last 2,000 feet or half the runway length, whichever is less, [as] a caution
zone for landings" (https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_1.html;
AC 150/5340-30 repeats it). A pilot landing at night reads "yellow edge lights" as "the
runway is nearly gone", as they read the red/white centreline (0234). Our edge lights are
all warm white (`LIGHT.edge` in `src/runwayLights.js`), so the one cue that tells a night
pilot how much runway is left on the *sides* is missing.

## What
- `src/runwayLights.js`: edge lights are bi-colour like the centreline: a light in either end's last `min(2000 ft, length/2)` is yellow for a pilot rolling towards that end and white for one coming the other way. Add a pure `edgeKind(toEndM, lengthM)` beside `centrelineKind` (white, else yellow), and place those lights as two directional points the way 0234 places the centreline's (`dirX/dirZ` shine back at the pilot), a light both directions see white stays one omnidirectional point.
- Add `LIGHT.edgeYellow` (a warm yellow like `[1, 0.78, 0.15]`), appended to the end of `LIGHT`/the colour table so existing kind numbers and `kind > 1.5` tests keep working; check the shader's day/night branch (`~line 217`) treats it like an edge light, not like a threshold light.
- Scope: every runway this module lights today gets approach lights on every end, which already treats each as an instrument runway; do the same here and say so in a comment (the published list of which runway has an instrument approach is not in `src/airports.js`).

## Acceptance criteria
- [ ] KDFW 35C (13,400 ft): edge lights within 2,000 ft of each end are yellow for a pilot rolling towards that end; the middle 9,400 ft are white
- [ ] A 3,000 ft runway: the yellow zone is the last 1,500 ft (half), not 2,000
- [ ] The two directions agree: for each runway, a light's yellow count equals 2 × the lights in the zone, and the light counts of the other kinds do not change
- [ ] At night on a 4 NM final the approach sees white edges all the way to the threshold (no yellow ahead of you on your own landing zone)
- [ ] No frame-time regression: the point count grows by at most one per edge light in the zones, under 1,500 in total across all runways

## Test plan
Unit: `tests/unit/runwayLights.test.js`: `edgeKind` at 0, 1999, 2001, and 1,499/1,501 ft on a 3,000 ft runway; the layout test counts edge points per kind and direction for KDFW 35C and a short runway. E2e: one night screenshot spec on the 35C rollout hook already used by 0234, asserting the yellow zone is projected ahead of the aircraft (see the 2026-12-03 lesson on projecting with the render camera, not trusting a screenshot's lag).

## Out of scope
REIL, taxiway edge lights (blue), runway centreline for short runways, which runways have an instrument approach (a data change).
