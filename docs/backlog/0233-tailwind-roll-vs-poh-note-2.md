---
id: 0233
title: "Tailwind landing roll: x1.33 of calm against Fig. 5-11 note 2's x1.5 (find out which wind note 2 means)"
status: proposed
priority: P2
size: S
lens: authenticity
created: 2026-11-29
pr:
---

## Why
The tailwind lesson (0232) flies the short-field technique into Addison 16 with a scenario 10 kt from behind. Its roll
is ~704 ft against the calm day's 527 (x1.33), the touchdown groundspeed squared (59 vs 51 kt). The Cessna 172S
POH Fig. 5-11 note 2 says "increase distances by 10% for each 2 knots" of tailwind: x1.5, 862 ft at sea level ISA. The
game is 18% short of it (`tests/flight/tailwind.test.js`, the KNOWN GAP (0233) card). Two candidate reasons, neither
yet sourced:
- the log law (weather.js `surfaceWindFactor`) leaves 6.9 kt of the reported 10 m wind at the CG height the sim reads it at (1.65 m; ~6 kt at the wheels); with the full 10 kt
  the energy ratio is x1.43;
- note 2's factor may carry a certification margin (the transport rules, 14 CFR 25.125(f), count at least 150% of a
  tailwind component; whether the 1998 172S POH's note does the same needs its certification basis, CAR 3 / Part 23).

## What
Find a citable statement of what note 2's wind is and whether it is factored. If it is factored, retarget the card to the
unfactored physics (and say so in shortField.js); if it is the wind at the airplane, revisit the log law near the ground.

## Acceptance criteria
- [ ] A cited source for the factor's meaning, quoted in `src/shortField.js`
- [ ] The KNOWN GAP (0233) card passes, or is retargeted with that source

## Test plan
tests/flight/tailwind.test.js.

## Out of scope
The headwind half of note 2 (-10% per 9 kt).
