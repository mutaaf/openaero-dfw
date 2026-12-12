---
id: 0242
title: Boot JS is back to 0.02 kB of headroom (200.98 of 201 kB): move 3 kB of boot code into lazy chunks before the next feature trips the gate
status: ready
priority: P1
size: M
lens: tech-health
created: 2026-12-12
pr:
---

## Why
`node scripts/check-budget.mjs` on main today: `boot JS 200.98 kB gz, budget 201 kB`. Two earlier tickets (0084, 0105) did this same job and the headroom has been spent again; docs/LESSONS.md (2026-12-02) records a CSS-only edit tipping the entry over on hashed asset names alone, and the Builder is already trimming class strings to land features. Every ready ticket from here pays a tax for it, and a red `check` on a budget hair is the most avoidable kind of red main. Boot speed is also the vision's "opens in a second" on a phone.

## What
Find 3 kB gzipped (target ≤ 198 kB) of code that is not needed for the first playable frame and load it lazily, behavior unchanged. Measure first: gzip each candidate's bytes by building with and without it (`node scripts/check-budget.mjs` prints the per-script sizes; `src/main.js` is 4,117 lines and its entry chunk is 178.5 kB of the 201). Candidates in the order to try: the landing-grade and results glue in `src/main.js` (§ Landing grade, ~1213) that only runs after a touchdown; the autopilot tutor glue (§ ~1501) that only runs while the autopilot flies; HUD drawing for readouts only a mission shows (drawFlareCue, drawTakeoffCall, drawSpeedLimit) if they are not on the hot path; anything the start screen draws that waits for a tap. Follow the existing lazy-chunk pattern (a pure module imported with `import()` when its mission or event arrives, prefetched after boot). Do NOT touch the hot per-frame path's allocations (invariant 4), and do not raise the budget in AGENTS.md: that line is the operator's gate.

## Acceptance criteria
- [ ] `node scripts/check-budget.mjs` reports boot JS ≤ 198 kB gz with the budget line in AGENTS.md unchanged
- [ ] No behavior change: the full e2e suite passes with no spec edited except to wait for a newly lazy module where it already waits for its siblings
- [ ] The moved code is reached by its trigger (a landing's card, the autopilot tutor) within the same frame budget: no frame over 50 ms in the e2e perf probe at the moment the chunk loads (prefetch it after boot, as results.js is)
- [ ] LESSONS.md gets one row with what moved and how many bytes it paid

## Test plan
`npm run check:fast` (budget step) before and after, numbers in the PR body; the existing landing, coach and autopilot-tutor e2e specs prove the lazy paths; add a unit or e2e assertion only if a moved module gained a new export the entry must not import statically.

## Out of scope
Raising the budget, three.js tree-shaking, new features, any change to results.js or the other already-lazy chunks.
