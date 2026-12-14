---
id: 0246
title: The Cessna's speed tape shows the POH's white, green and yellow arcs, not only the stall and limit bands
status: ready
priority: P1
size: M
lens: authenticity
created: 2026-12-14
pr:
---

## Why
Every real Skyhawk's airspeed indicator is colour coded (14 CFR 23.1545): a white arc for the flap operating
range, a green arc for normal operation, a yellow arc for smooth air only and a red line at VNE. A pilot glances
at those colours before the number; a kid learns "stay in the green". Our tape (hudLayout.js, 0127/0128) shows a
red low-speed band below the stall and an amber band above the placard limit, but no green or white arc, so the
Cessna's speed tape is less informative than its real counterpart. The C172S POH Section 2 (Figure 2-2) gives
white 40-85 KIAS, green 48-129 KIAS (VS1 to VNO), yellow 129-163 KIAS and the red line at VNE 163 (already
`vneKts` in `aircraft.js`). Search results agree on these figures (one 172R edition starts the green arc at 44, so
check the numbers against the POH our other cards already cite before coding); see
https://www.manualslib.com/manual/1447153/Cessna-172r.html?page=47 and 14 CFR 23.1545.

## What
Add the arcs as thin coloured strips on the inside edge of the speed tape for the Cessna only (jets keep today's
bands). Data on the aircraft spec (`speedArcs: [{from, to, colour}]` in KIAS in `src/aircraft.js`, one comment
citing the POH figure); drawn by the existing tape code in `src/hudLayout.js` / `src/main.js` (strip width 4 px,
clear of the readout box, never over the numbers); colours are not the only cue: the strip ends have small ticks
at VS1/VNO/VNE, so it reads for colour-blind pilots (pairs with 0089). Honour the Larger HUD text option (0244).

## Acceptance criteria
- [ ] A pure function returns the arc rectangles for a given tape span and IAS; a unit test pins the pixel
      positions at 2 px/kt for white 40-85, green 48-129, yellow 129-163
- [ ] The existing low-speed red band and limit band still draw and do not overlap an arc's number text
- [ ] The 737 and F-16 tapes are unchanged (screenshot compare or unit assertion that `speedArcs` is undefined)
- [ ] At 390x844 and 1280x720 the strip is visible and the tape numbers stay readable
- [ ] No per-frame allocation (reuse arrays); e2e perf probe within budget; `npm run check:fast` green

## Test plan
Unit test for the arc geometry (`tests/unit/`); one e2e assertion that the Cessna tape draws the strip (canvas
pixel probe or exported layout) and the 737 does not.

## Out of scope
Vfe-by-flap animation, the airspeed numerals, any change to the flight model.
