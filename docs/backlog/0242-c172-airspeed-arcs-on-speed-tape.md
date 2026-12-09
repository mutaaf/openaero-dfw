---
id: 0242
title: Cessna speed tape wears the airspeed indicator's white, green and yellow arcs and red line
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-09
pr:
---

## Why
A real Skyhawk's airspeed indicator is colour-coded (14 CFR 23.1545): white arc = flap
operating range, green arc = normal operating range, yellow arc = caution (smooth air
only), red line = never exceed. A pilot glances at the colour, not the number. Our speed
tape has a red/amber stall band (0128) and an orange flap-placard strip (0127), but no
arcs, so the Cessna's most-taught instrument reads like a plain number ladder. The
repo's own POH figures (`src/aircraft.js` C172: `stallCleanKts` 48, `vneKts` 163,
`vfeKtsByFlapDeg` 110/85) already hold the arc ends; the white arc starts at flaps-down
stall (40 KIAS, 0040) and the green arc ends at VNO (129 KIAS). Inspired by the 172S POH
Section 2 "Airspeed Indicator Markings" (Fig. 2-2); a 172R excerpt at
https://www.manualslib.com/manual/1447153/Cessna-172r.html?page=47 shows the same layout
(different numbers, so the Builder must take the 172S ones from the POH the repo already
cites, not from that page).

## What
- `src/aircraft.js`: add `speedArcs` to the C172 spec: `{ whiteKts: [40, 85], greenKts: [48, 129], yellowKts: [129, 163], redLineKts: 163 }`. Cross-check each end against the C172 numbers already in that file, and cite POH Section 2 in the comment. No F-16 or 737 arcs (the 737 keeps the 0127/0128 bands).
- `src/hudLayout.js`: a pure `arcSegments(cy, arcs, iasKts, out)` like `speedLimitBand`, 2 px per kt over the tape span, each segment clamped to the visible span and omitted when off it.
- `src/main.js` (HUD tape drawing near `drawSpeedLimit`): draw a 3 px wide strip down the tape's inner edge (the side away from the readout box and the 0127 orange strip), white and green side by side (white outer half, green inner half, the way the real dial stacks them), yellow, and a 2 px red line at 163. Hidden on the ground and on Kid like the stall band.
- Colour-blind and contrast safe: white/green/yellow are told apart by position and width, and the strip works with `prefers-contrast` (0192), as the stall band does.

## Acceptance criteria
- [ ] On the Cessna at 100 KIAS, the tape shows a green strip across 100 KIAS and a yellow strip starting 29 kt above it (2 px/kt: 58 px up)
- [ ] The white strip spans 40-85 and the green 48-129 (they overlap 48-85 side by side); the red line sits at 163
- [ ] Not drawn for the 737 or F-16; not drawn on the ground; Kid hides it
- [ ] No overlap with the readout box, the orange placard strip or the stall band at 390x844 and 1280x720 (screenshot at 60 and 140 KIAS)
- [ ] `arcSegments` clamps to the tape span: a unit test at IAS 20 (white starts above bottom), 100, and 170 (red line below span)
- [ ] The boot chunk stays under its size budget (`npm run build`'s size check); lazy-load the drawing if it does not

## Test plan
Unit: `tests/unit/hudLayout.test.js` for `arcSegments` (ends, clamping, 2 px/kt). Unit: each C172 `speedArcs` end equals the matching spec number (`stallCleanKts`, `vneKts`, the `vfeKtsByFlapDeg` 85 and the flaps-30 stall) so the arcs cannot drift from the physics. E2e: one `?debug` spec reading the tape's drawn segments for the Cessna on final.

## Out of scope
Arcs for other aircraft, a moving arc with weight or flaps, a full round-dial instrument.
