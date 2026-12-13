---
id: 0243
title: Boot JS sits at 200.98 of 201 kB: move 3 kB or more out of the entry so a feature stops tripping the budget
status: shipped
priority: P1
size: M
lens: tech-health
created: 2026-12-13
pr: 386
---

## Why
`node scripts/check-budget.mjs` on main prints 200.98 kB gz against the 201 kB budget (AGENTS.md § 5).
With 0.02 kB of room, almost every feature PR spends its first CI run squeezing bytes, and docs/LESSONS.md
records hashed asset names alone tipping it over (2026-12-02: a CSS-only edit moved the entry 200.99 to 201.00).
That is wasted Builder cycles, and the first-second promise on a phone is the reason the budget exists.
Headroom is cheaper than repeated trims.

## What
Keeper-style, no behaviour change. Find at least 3 kB gz (the entry `assets/index-*.js` is 178.5 kB gz;
the rest is three, Vector3, Euler, BufferAttribute) that is not needed to paint the first screen and move
it to a lazy chunk fetched after boot, the way coach drills and results.js already are. Candidates to
measure with a bundle visualizer (`npx vite-bundle-visualizer` or rollup's `--visualize`, not committed):
HUD drawing for modes not on the first screen, mission blurb tables, unused three.js exports pulled in by
one import, text for drills that load their own words. Keep every export's behaviour; keep the existing
e2e specs unchanged.

## Acceptance criteria
- [x] `node scripts/check-budget.mjs` reports boot JS ≤ 197.9 kB gz (3 kB of headroom) with the budget line in AGENTS.md left at 201
- [x] The PR body lists what moved and its size, and the first-paint e2e perf probe is not slower
- [x] No spec, flight card or unit test is edited to pass; `npm run check` green
- [x] Lazy chunks load after boot without a visible pop (first flight at 390x844 and 1280x720 screenshotted)

## Test plan
The existing budget script and e2e smoke/perf probe are the proof; add a unit test only if a moved
module gets a new loader seam.

## Out of scope
Raising the 201 kB budget (operator), CI timeout or sharding (frozen `ci.yml`), swapping three.js.
