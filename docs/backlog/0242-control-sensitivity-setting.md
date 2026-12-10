---
id: 0242
title: Control sensitivity: an Options setting that scales the touch stick, gamepad stick and tilt response (Low / Normal / High)
status: ready
priority: P1
size: M
lens: accessibility
created: 2026-12-10
pr:
---

## Why
Seen reading the input path while playing the build on a 390x844 touch screen and with the gamepad code: the
touch stick maps its travel to the surface linearly (`stickFromPoint`, src/input.js), the gamepad has one fixed
deadzone and expo (`DEADZONE` 0.12, `EXPO` 0.35, src/gamepad.js), and 0231's tilt has one gain. A kid, a player
with a tremor, and a pilot who wants a lively raw airplane all get the same response, and the only fix on offer
is the assist level, which changes the airplane, not the controls. "Allow the sensitivity of controls to be
adjusted" is a Basic-tier item of the Game Accessibility Guidelines (Motor: https://gameaccessibilityguidelines.com/),
and Xbox Accessibility Guideline 107 asks for per-input tuning of at least +/-50% of the default
(https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107). The vision is a dial
from forgiving to raw on any device (pillar 1); this is the device end of that dial.

## What
A three-step "Control feel" row in Options, next to Left-handed (index.html, src/handPrefs.js's pattern for
storage): Gentle (x0.6), Normal (x1, today's response, the default) and Quick (x1.4). It scales the pitch and
roll demand from the touch stick, the gamepad's shaped stick and the tilt input before `combineTargets`
(src/input.js), clamped to full deflection; keyboard is untouched (it is already a rate). Persist it with
the other options (try/catch storage, like `loadLeftHanded`). Pure scaling function in src/input.js with a unit
card; wire it in main.js. Do not touch boot size more than a few hundred bytes (docs/LESSONS.md 2026-12-02:
boot sits at 200.98 of 201 kB): put the row's code in an existing lazy chunk if the budget check fails.

## Acceptance criteria
- [ ] Options shows a Control feel row (Gentle / Normal / Quick) with `aria-pressed`, 44 px targets, at 390x844 and 1280x720
- [ ] Normal gives byte-identical targets to today for every input (unit card over stick, pad, tilt samples)
- [ ] Gentle halves-and-a-bit (x0.6) and Quick x1.4 the commanded pitch and roll, clamped to [-1, 1]; throttle, rudder and trim unchanged
- [ ] The choice survives a reload and a blocked localStorage does not throw
- [ ] `node scripts/check-budget.mjs` still passes

## Test plan
Unit card in tests/unit (scale function: Normal identity, Gentle/Quick factors, clamp, NaN-safe). One e2e on the
phone project: tap Quick, drag the stick a fixed distance, read the commanded roll from `openaeroDebug()` and
assert it is 1.4x the Normal run; reload and see the choice kept.

## Out of scope
Per-axis tuning, rebinding (0171 shipped it), a sensitivity curve editor, keyboard repeat rate.
