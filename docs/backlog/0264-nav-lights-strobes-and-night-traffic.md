---
id: 0264
title: Navigation lights and an anticollision strobe on every airplane at night, and the ambient 737 flies after dark with them
status: ready
priority: P1
size: M
lens: authenticity
created: 2026-12-17
pr:
---

## Why
After dark the field is lit (edge, approach, beacon 0251) but the airplanes are black shapes: the
Wing Tip and chase views show an unlit wing, and the ambient final traffic (traffic.js) is switched
off whenever `uNight > 0.5` because it has "no lights yet" (src/traffic.js header). A night final
into DFW with a lit 737 on the parallel runway is the picture every pilot knows. The colours and
the flash rate are law, so they can be checked: red on the left wing tip, green on the right, white
at the tail (14 CFR 25.1385-25.1397), and a red or white anticollision light flashing 40-100 times
a minute for transport airplanes (14 CFR 25.1401 and FAA AC 43-217: https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_43-217.pdf; https://www.ecfr.gov/current/title-14/chapter-I/subchapter-C/part-25/subpart-F/subject-group-ECFR0cb7970b9d1fd5f/section-25.1401 ).
Part 23 airplanes (the Cessna) carry the same colours (14 CFR 23.2530, https://www.law.cornell.edu/cfr/text/14/23.2530); Part 23 gives no flash rate, so the Cessna reuses the 60 a minute.

## What
A small `aircraftLights.js` (pure layout + flash state, tested) used by aircraftModel.js's airframe
roots and by traffic.js's twin-jet copy: three Points sprites per airframe (left red, right green,
tail white at the real positions from spec wing span / length) and one strobe (white, 2 short
flashes ~1.4 s apart is the airliner pattern, but the cited rule only fixes 40-100 per minute:
use 60 a minute, a named constant, <= 3 Hz so the 0246 flash audit still holds). Steady under
reduced motion (the strobe too, 0246's rule). On when the sun is below -0.8° (14 CFR 91.209: sunset
to sunrise) or the player's own METAR visibility is under 3 SM. Drop the night exclusion in
traffic.js `isDark`, keeping the none-after-dark rule only for a device that is struggling.
Own aircraft: lights show in outside views and the replay, not from the cockpit camera.

## Acceptance criteria
- [ ] Unit card: lamp positions mirror about the centreline, left is red and right is green,
      the tail lamp white; strobe period within 0.6-1.5 s (40-100/min); on/off by sun elevation
      and visibility exactly at the stated thresholds.
- [ ] Night final at KDFW 35C in the default chase view: a screenshot crop around the traffic jet
      shows a red, a green and a white pixel cluster (classified by brightest pixel at the peak,
      LESSONS 2026-12-16: no white core on a coloured lamp).
- [ ] By day nothing is drawn; reduced motion: strobe steady; no per-frame allocation.
- [ ] Works at 390x844 touch and 1280x720; no frame-time regression; boot JS unchanged (lazy chunk).

## Test plan
tests/unit/aircraftLights.test.js (layout, timing, thresholds); e2e night spec that freezes the
view first (pause the sim inside the page), projects the lamps and classifies pixels; traffic.test.js
still lands every KDFW end.

## Out of scope
Taxi lights, wing-inspection lights, logo lights, beam shapes, the F-16's formation lights.
