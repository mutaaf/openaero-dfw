---
id: 0251
title: Each lighted airport shows its rotating beacon at night (white and green, 24-30 flashes a minute)
status: shipped
priority: P2
size: S
lens: authenticity
created: 2026-12-16
pr: 402
---

## Why
A pilot flying at night finds an airport first by its beacon, long before the runway lights are
visible, and the vision says "recognise the place and the procedures". AIM 2-1-9: a lighted land
airport's beacon alternates white and green, 24 to 30 total flashes per minute (a green-only
display is used only with the white-and-green one). Secondary summaries read this run:
https://www.angleofattack.com/aim/chapter-2/2-1-9/ and
https://en.wikipedia.org/wiki/Aerodrome_beacon; the Builder should read the primary text at
https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap2_section_2.html before coding. It
costs one extra light per field and gives a night visual approach from 10+ NM something to aim at.
Our 0011 runway lights start drawing about 19 NM out but show nothing that says "airport" from the
air except the dense rows.

## What
In `src/runwayLights.js`'s chunk (the layout is pure, tested), one beacon light per airport
(KDFW, KDAL, KAFW, KADS, KGKY, KFTW) on a mast at a fixed point near the field centre (the position
is an approximation: the cards say so; no survey is claimed, and it is not a tower claim), alternating
white and green at 27 flashes a minute (period 2.22 s: white then green, each flash ~0.5 s of the
cycle), on at night or under the IFR-weather rule the lights already use (AIM 2-1-9: operated dusk
to dawn and in IFR weather; reuse `uNight` and the visibility gate already in `update`). Drawn as
one extra point sprite pair in the existing single Points draw; no new draw call, no per-frame
allocation. Reduced motion (invariant 7): hold a steady white and green alternation under 3 Hz
(already 0.9 Hz here), no change needed, but add it to 0246's flash table.

## Acceptance criteria
- [ ] Unit card: the flash period gives 24-30 flashes a minute, alternates white/green, and is
      a pure function of the sim clock.
- [ ] Six beacons exist (one per airport), each within the airport's boundary box.
- [ ] e2e at night over KDFW: ?debug count of beacon instances is 1 for the flown field and is
      visible in a screenshot from 10 NM as a coloured point.
- [ ] By day in VFR nothing is drawn; HUD/boot JS budget unchanged (it lives in the lazy chunk).
- [ ] Blink rate <= 3 Hz (0246's rule) listed in its constants table.

## Test plan
tests/unit/runwayLights.test.js (period, colours, positions), e2e night spec extended.

## Out of scope
Obstruction lights on towers and the stadium (their lighting standard, AC 70/7460-1M, was not
read this run); a rotating mesh, tower models.
