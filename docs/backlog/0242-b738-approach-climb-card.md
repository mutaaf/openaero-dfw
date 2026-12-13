---
id: 0242
title: 737 approach-climb card: one engine out, flaps 15, gear up, at go-around thrust climbs at least 2.1% (14 CFR 25.121(d))
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-13
pr:
---

## Why
`tests/flight/b738.test.js` checks the second segment (25.121(b), 0168), the all-engines landing climb
(25.119, 0182) and takeoff thrust spool, but no card checks the one-engine-out go-around, the climb a
crew needs when an engine fails on the approach. 14 CFR 25.121(d) sets it for two-engine airplanes: a
steady gradient of at least 2.1%, critical engine inoperative, remaining engine at go-around thrust,
landing gear retracted, in the configuration of the normal all-engines landing procedure (stall speed
not over 110% of the landing configuration's), at the maximum landing weight, at a climb speed set for
normal landing procedures and not over 1.4 VSR. Source (read 2026-12-13):
https://www.law.cornell.edu/cfr/text/14/25.121 (same text at eCFR).

## What
A test-only card in `tests/flight/b738.test.js`, built like `secondSegment()`: reuse its helpers
(`fly`, `pilot`, the engine-out switch) with flaps 15, gear up, one engine failed, takeoff (go-around)
thrust, speed Vref(30) + 5 kt (the game's go-around speed; assert it is at most 1.4 VSR of flaps 15),
mass at the model's MLW (66,361 kg), held 20 s after a 10 s settle, gross gradient from the
velocity vector. If the model misses 2.1%, file it as a KNOWN GAP (`it.fails`, ticket id, measured
value) and never tune a constant to pass. If it fails because the engine-out lever does not drive
go-around thrust, say so in the ticket and stop.

## Acceptance criteria
- [ ] A card asserts gradient >= 2.1% (or a `it.fails` KNOWN GAP naming a live backlog ticket, which
      `scripts/check-gaps.mjs` accepts)
- [ ] It asserts its own conditions: gear up, one engine, flaps 15, speed within 2 kt of target, mass MLW
- [ ] The measured gradient and speed are printed in the test log, as the second-segment card does
- [ ] No change to `src/` unless the card finds a bug, and then in a separate PR

## Test plan
`npx vitest run tests/flight/b738.test.js`; `node scripts/check-gaps.mjs`.

## Out of scope
The all-engines go-around (0182), the final takeoff segment (0243), the Mach/altitude cards.
