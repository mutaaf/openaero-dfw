---
id: 0249
title: The 737's overspeed warning also trips at MMO (Mach 0.82), where VMO no longer limits it
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-15
pr:
---

## Why
Above roughly FL260 the 737-800's limiting speed is a Mach number, not 340 KIAS: MMO is 0.82 (EASA TCDS
IM.A.120, already cited in `src/aircraft.js` near the wave-drag comment). `overspeedStep` compares IAS to
VMO only, so a jet pushed past Mach 0.82 at FL350 (IAS ~265 kt) never warns, while the wave-drag model
(drag rise past ~0.82, 0113/0129) already punishes it. A pilot reading the overspeed tape would learn the
wrong limit. 0127 listed "MMO and Mach-based limits" as out of scope; this is that follow-up.

## What
Add `mmo: 0.82` to the 737 spec. Add a pure `machLimitExceeded(spec, mach)` to `src/aero.js` (null spec
value: never) and let `main.js` raise the same overspeed latch when IAS is past the limit OR Mach is past
MMO, with the same 3-unit re-arm idea expressed in Mach (0.01). The IAS tape's red band and the amber
flash follow the existing latch; the caption reads the same "overspeed". Kid has none, the Cessna and
F-16 have no `mmo`.

## Acceptance criteria
- [ ] 737 at FL350 and Mach 0.83 (IAS ~270 kt, under VMO): the warning latches once; at Mach 0.80 it does not.
- [ ] Riding Mach 0.82 in turbulence does not re-fire: it re-arms only below 0.81.
- [ ] The existing VMO/flaps warning cases are unchanged.
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; no console error; boot JS budget unchanged.

## Test plan
`tests/unit/speedLimit.test.js`: `machLimitExceeded` and the latch with Mach in and out of the band.
`tests/flight/b738.test.js`: a card that accelerates level at FL350 past Mach 0.82 and asserts one latch
(the model's own wave drag keeps it from running away, per the 0113 cards).

## Out of scope
Structural consequences, Mach tuck, a barber-pole drawn on a Mach readout; gear limits (0248).
