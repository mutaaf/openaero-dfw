---
id: 0248
title: Gear-extended speed limits join the overspeed warning (737 VLE/VLO; Cessna's fixed gear has none)
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-15
pr:
---

## Why
0127 warns past VMO/VNE and the flaps' placards (`speedLimitKts` in `src/aero.js`) but left the gear's
limits out of scope. A 737 pilot who drops the gear at 300 kt hears nothing, and the airplane keeps flying.
Real jets publish a landing-gear operating speed (VLO) and an extended speed (VLE) in the AFM limitations
section. The 737-800's are in the EASA type-certificate data sheet (IM.A.120, already cited in
`src/aircraft.js` for MMO): https://www.easa.europa.eu/en/document-library/type-certificates (search
"737 IM.A.120"). The Builder must read the figures there (commonly quoted: VLE 270 KIAS / M0.82,
VLO extension 270 KIAS, retraction 235 KIAS) and write the page into the aircraft.js comment; if the
datasheet does not give them, send this back to `proposed` with a note instead of using forum numbers.

## What
Add `vleKts` (and, if the datasheet separates them, `vloKts`) to the 737 in `src/aircraft.js`. Change
`speedLimitKts(spec, flapDeg, gearDown)` to return the lowest of VMO, the flaps' placard and, with the
gear down or in transit, VLE. `main.js` passes the gear state; nothing else about the warning changes
(latch, caption, voice, 2 Hz flash, Kid has none). Cessna fixed gear and the F-16 are untouched.

## Acceptance criteria
- [ ] 737, gear down, 280 KIAS: `speedLimitKts` returns VLE (< VMO); the same speed gear up returns VMO.
- [ ] Gear in transit counts as down (the limit applies while the legs are moving).
- [ ] Existing `tests/unit/speedLimit.test.js` cases pass unchanged (flaps/VMO behaviour intact).
- [ ] The source and page are named in the `src/aircraft.js` comment.
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; no console error; boot JS budget unchanged.

## Test plan
`tests/unit/speedLimit.test.js`: new cases for gear down, up and in transit, and the min with a flaps limit.
`tests/flight/b738.test.js`: one card that extends the gear at 300 KIAS and asserts the warning latches once.

## Out of scope
Structural damage or a gear failure; F-16 gear limit; Mach-based limits (0249).
