---
id: 0243
title: Airport beacons: the white-and-green rotating light over each field at night, so you can find the airport from 10 miles out
status: ready
priority: P2
size: S
lens: authenticity
created: 2026-12-12
pr:
---

## Why
A real pilot flying toward a town at night looks for the airport beacon first: for a civil land airport it is a light flashing alternating white and green (FAA AIM § 2-1-10, "Airport/Heliport Beacons", https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_1.html; the colour code is also summarised at https://en.wikipedia.org/wiki/Aerodrome_beacon). The game already draws runway edge, centreline, approach and city lights (0011, 0055, 0234) but nothing says "the field is over there" before the runway lights resolve, and the Night missions (0060) start close in. This is the one cue a night VFR pilot uses to find a field and costs one sprite per airport. It also gives the Dusk and Night free-flight tours a landmark that is not the skyline.

## What
For each airport in `src/airports.js`, at night and dusk only (reuse `nightUniforms.uNight` from `src/nightGround.js`: beacons run dusk to dawn, plus IFR, but keep it to the sky's night factor), draw a beacon: a point sprite on a short mast near the airport reference point, alternating white and green with a sweep (one flash of each per rotation, about 4 s per rotation: the AIM's 12-30 flashes per minute is for the lamp, check the exact figure and the colour order in § 2-1-10 and cite the line in a code comment). Add it in `src/runwayLights.js` (one more draw call, or one instanced point set) so it shares the flash timer; under `prefers-reduced-motion` it holds steady white (flash off, like the approach flashers). Visible from at least 15 NM at night (the sprite's minimum pixel size, as runway lights do). There is no survey point for the real tower beacon in OurAirports, so mark it at the airport reference point and say so in the code comment; do NOT claim it is where the real beacon stands. No military fields are in the game, so only the civil code.

## Acceptance criteria
- [ ] At Night over each of the six airports a white/green beacon is drawn (unit test on the layout: one per airport, at its reference point and field elevation plus the mast height)
- [ ] During the day (uNight 0) it is not visible (a unit assertion on the uniform path, and a screenshot at Noon)
- [ ] The colour alternates white, green on a ~4 s cycle in the sim's clock (pausing pauses it); reduced motion shows steady white
- [ ] Screenshot at 390x844 and 1280x720 from a 10 NM final at Night shows it, not hiding the runway lights and not hiding the HUD horizon
- [ ] No frame-time regression (perf probe) and boot JS budget unchanged (put the code in the lighting chunk that already loads, not boot)

## Test plan
Unit test in tests/unit for the beacon layout and its colour at times t = 0, 2, 4 s; e2e at Night with `?debug` reading the beacon's projected position and uniform; a Noon screenshot asserting no beacon pixels.

## Out of scope
Tower-top models, military beacons, beacon operation by weather (IFR day), taxiway lights, any claim about real beacon coordinates.
