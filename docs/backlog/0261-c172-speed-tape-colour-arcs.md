---
id: 0261
title: The Cessna's speed tape shows the POH's white, green, yellow and red arcs
status: ready
priority: P1
size: M
lens: authenticity
created: 2026-12-29
pr:
---

## Why
A real 172's airspeed indicator is a colour map of the airplane's envelope: white arc (flap
operating range), green (normal), yellow (caution, smooth air only), red line (VNE). The game's tape
shows only the IAS box, the SPD bug and (0128) the red low-speed band, so a first-timer on a phone
cannot see "you are in the yellow, ease off" and a pilot misses the marking they know by heart. The
numbers are already in the repo (`placards.test.js`, `aircraft.js` `vneKts`, `vfeKtsByFlapDeg`).
Reference: 14 CFR 23.2 (airspeed indicator markings, via the POH Section 2 table) and FAA-H-8083-3C ch. 1
(the arcs' meaning): https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook

## What
In `src/gateVerdict.js` (where the tape's trim bug and low-speed band already draw) add thin arcs along
the speed tape's inner edge for the `c172` only: white Vs0 to VFE (40-85 KIAS), green Vs1 to VNO
(48-129), yellow VNO to VNE (129-163), a red line at VNE (163), taken from `aircraft.js` fields (add
`vs0Kts`, `vs1Kts`, `vnoKts` with the POH Section 2 page cited in the comment; do not hard-code them in
the HUD). The 737 and F-16 get none (their tapes use bugs and bands). Colours pass 3:1 against the
tape background and are not the only cue: the yellow and red end caps carry a tick pattern (WCAG 1.4.1).
Pilot and Learner only; Kid keeps the cleaner tape. No per-frame allocation (reuse the rect and paint
path); geometry from a pure `arcRects(spec, pxPerKt, iasKts)` in `hudLayout.js`.

## Acceptance criteria
- [ ] On a Cessna final at 1280x720 and 390x844 the tape shows white, green and yellow arcs ending at the
      numbers above and a red line at 163; none on 737, F-16 or Kid
- [ ] Arcs do not overlap the IAS box, SPD bug, trim bug or the low-speed band, and stay inside the tape
- [ ] Values come from `aircraft.js`; the unit test pins them to the POH Section 2 numbers
- [ ] No frame-time regression, no new allocation per frame

## Test plan
`tests/unit/speedArcs.test.js` for `arcRects` (clipping at the tape ends, order, spec-driven values);
e2e samples tape pixels at known IAS positions for each colour (as `spdLabel.spec.js` samples its plate).

## Out of scope
Flap-dependent arcs, a V-speed card, other aircraft's arcs, changing physics.
