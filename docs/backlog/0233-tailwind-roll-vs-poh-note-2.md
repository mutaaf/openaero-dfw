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

## Builder findings (2026-12-22, not shipped; back to proposed)
Sources read (all open, read as text):
- **What note 2's wind is.** The 172S NAV III POH (172SPHBUS-00, CAP reprint named in 0157), Section 5 sample problem
  p. 5-4/5-5: "Wind component along runway 12 Knot Head Wind", corrected with the chart note ("12 Knots / 9 Knots × 10%
  = 13% Decrease"), applied alike to the ground roll and the 50 ft total, takeoff and landing. So the wind is the
  reported runway component (the 10 m wind the sim's METAR gives), not the wind at the wheels. The log law near the
  ground is then the same for the real airplane and the game; it is not a reason to change weather.js.
- **Whether it is factored.** 14 CFR 23.1587(a)(5) (1-1-10 edition, Amdt 23-50, 61 FR 5194, 1996) requires landing
  distance data to show "the effect ... of runway slope and 50 percent of the headwind component and 150 percent of the
  tailwind component". But the 172S is not certificated to it: FAA TCDS 3A12 (Rev. 74, Model 172S certification basis)
  is Part 23 of 1 Feb 1965 as amended by 23-1 through 23-6, and 23.1587 is not in its list of later-amendment
  exceptions. The 1965 § 23.1587 (29 FR 17955, 18 Dec 1964) asks for takeoff and landing distances only above
  6,000 lb, with altitude and temperature effects and no wind. So no regulation binds the 172S chart's wind note:
  it is Cessna's own, and no source read says whether Cessna factored it.

Arithmetic with the game's own numbers (calm touchdown 51 kt over the ground; log law 0.69 at the 1.65 m CG; roll ∝ GS²):
| Note 2 | Unfactored (reported wind) | 50% head / 150% tail of reported wind | Note says |
|---|---|---|---|
| 9 kt head | (51 − 6.2)² / 51² = −23% | (51 − 3.1)² / 51² = −12% | −10% |
| 10 kt tail | (51 + 6.9)² / 51² = ×1.29 (game measured ×1.33) | (51 + 10.4)² / 51² = ×1.45 | ×1.5 |

Both halves of the note sit within ~3% of the 50/150 convention and far from the unfactored physics (the headwind side
by 2×). That strongly suggests the note is factored, but it is an inference, not a citable statement, so the card was
not retargeted (doing so on an inference would be tuning the test to the model).

**Decision for the Scout or operator:** either (a) accept the 50/150 reading on this evidence and retarget the card to
"the game's roll × the factored ratio within 15% of note 2" (or "inside note 2, both directions"), citing 23.1587(a)(5)
as the convention and the table above, or (b) keep hunting for a Cessna statement (an older 172 POH Section 5 preface,
a Cessna flight-test report, or an FAA/Cessna letter) before promoting.
