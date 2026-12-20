---
id: 0245
title: F-16 corner speed card: below ~395 KEAS a full pull is AoA-limited, above it g-limited
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-14
pr:
---

## Why
The operator's focus is "grow tests/flight with cited data". The F-16 cards already prove a full pull at
450 KCAS reaches ~9 g and at 150 kt is AoA-limited (α ≤ 26°), but nothing pins the speed where the two limits
meet: the instantaneous corner speed. It is derivable from two numbers already cited in `f16.test.js`: NASA
TP-1538's CL at the 25° AoA limit and the USAF 9 g limit. At 12 t, 300 ft², sea-level density
n = ½ρV²·S·CL/W, so V(9 g) = √(2·9·W/(ρ·S·CL(25°))), about 395 KEAS for CL ≈ 1.5. A pilot checks this
against the "corner velocity" of any fighter-performance text; a model whose corner sits at 300 or 600 kt is wrong
in a way a pilot feels in a turning fight.

## What
Add one `describe` to `tests/flight/f16.test.js` (no engine change unless it fails; if it fails, file the gap
with `it.fails` and a ticket per the gate). Compute the corner EAS in the test from the cited CL table and
the 9 g limit (not a hard-coded 395), then fly full back stick at 0.75× and 1.25× that EAS, 15,000 ft:
- at 0.75× corner: held load factor is AoA-limited, within ±12% of 9·(0.75)² ≈ 5.1 g and α at the limit (≤ 26°);
- at 1.25× corner: g-limited, 8–9.5 g, α clearly under the limit.
Source for the concept: any fighter-performance text defines corner speed as the intersection of the
structural g limit and the CLmax (AoA) limit, e.g. https://en.wikipedia.org/wiki/Corner_speed ; the data stay
the existing NASA TP-1538 CL and USAF fact-sheet 9 g.

## Acceptance criteria
- [ ] A card computes the corner EAS from TP-1538's CL at 25° and 9 g and asserts it is 360-430 KEAS at 12 t
- [ ] Full pull at 0.75× corner settles within ±12% of the √ law g and at α ≥ 22°
- [ ] Full pull at 1.25× corner is 8-9.5 g with α < 22°
- [ ] `npm run check:fast` green; no existing card is edited to pass

## Test plan
`tests/flight/f16.test.js` only: the two runs above through the existing harness helpers. If the model misses,
the run files a ticket and marks the card `it.fails('KNOWN GAP (<id>): ...')` so `check-gaps` tracks it.

## Out of scope
Sustained (thrust-limited) corner, turn-rate plots, any HUD change.
