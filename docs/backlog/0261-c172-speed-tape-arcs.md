---
id: 0261
title: Cessna speed tape wears its airspeed-indicator arcs (white, green, yellow) from the POH
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-26
pr:
---

## Why
The speed tape already draws the red stall band (0128) and the orange limit strip (0127), but a pilot who knows the 172
reads the colour arcs first: green is "fly here", yellow is "smooth air only", white is "flaps out". A kid learns
the same code the real dial teaches. The Cessna 172S POH Section 2, "Airspeed Indicator Markings" (read in full 2026-12-26,
https://www.befa.org/wp-content/uploads/2019/12/POH-Cessna-172S.pdf, p. 2-5) gives the numbers: white arc 40-85 KIAS (full flap
range), green arc 48-129 (normal range, upper end VNO), yellow arc 129-163 (caution, smooth air only), red line 163 (VNE).
Today the tape shows VNE as the top of the orange strip only; VNO (129) appears nowhere in the game.

## What
Add `arcs` to the `c172` spec in `src/aircraft.js` (`{ white: [40, 85], green: [48, 129], yellow: [129, 163] }`, KIAS, with the
POH page in the comment) and draw them as thin coloured bars down the inner edge of the speed tape in the tape code
(`src/hudLayout.js` helper for the pixel span, drawn where 0127/0128 draw), clipped to the visible tape. Beside the stall
band, not over it: the arcs are an edge strip about 4 px wide, the band keeps the tape body. Hidden on the ground, for Kid,
and for any airframe without `arcs` (737, F-16: their data is not a published arc set). The 737's and F-16's tapes are
unchanged. Colours pass the colour-blind rule of 0089: each arc also differs by position (white lowest, green wide
middle, yellow top), and the prefers-contrast mode (0192) thickens them.

## Acceptance criteria
- [ ] A pure helper (unit-tested) maps an arc range and the tape's visible window to a pixel span, null when off screen.
- [ ] At 100 KIAS on the Cessna the tape shows green across 48-129 and white 40-85 beside it; at 140 KIAS a yellow bar is
      visible; the red line / orange strip at 163 is unchanged.
- [ ] No arcs on the 737 or the F-16, on the ground, or for Kid; the stall band and the IAS box are unchanged.
- [ ] Legible at 390x844 touch and 1280x720 (screenshot at both); under prefers-contrast the bars are thicker.
- [ ] Boot JS budget unchanged (`npm run check:fast`).

## Test plan
tests/unit: the span helper (inside, straddling, off-window) and `c172.arcs` against the POH numbers (a literal table so a
typo shows). e2e: Cessna flight at 100 and 140 KIAS has the arc elements (or canvas pixels) in the expected places; 737 has none.

## Out of scope
Arcs for the 737 or F-16, a round-dial instrument, flap-dependent Vs0 (the arcs are the placard values, fixed).
