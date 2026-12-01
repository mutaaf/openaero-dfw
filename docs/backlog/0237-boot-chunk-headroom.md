---
id: 0237
title: Boot JS is at 200.9 of 201 kB: move 4+ kB (gzip) of main.js into lazy chunks so features can land again
status: ready
priority: P1
size: M
lens: tech-health
created: 2026-12-01
pr:
---

## Why
`node scripts/check-budget.mjs` on main (2026-12-01) says `boot JS 200.88 kB gz, budget 201 kB: ok`: about 120 bytes
of headroom. Any Builder ticket that touches the boot chunk (a menu toggle, a HUD line, a new mission row) now fails
the budget or forces a drive-by extraction mid-feature, The same situation
was fixed once before (the "6 bytes of headroom" ticket); it needs a standing reserve so the
`ready` queue is buildable. `src/main.js` is 4,118 lines and statically imports `aircraft.js` (11.5 kB gz alone),
`assists.js` (8.9), `missions.js` (8.4), `hudLayout.js` (5.7) and `coach.js` (4.3); several of these are only needed
after Fly or when a panel opens.

## What
Find 4 kB gz or more (target boot ≤ 197 kB gz, leaving ≥ 4 kB) that the start screen does not need and move it behind
dynamic `import()`s, in the order that costs the least behaviour: panels/menus that open on a tap (controls sheet,
mission picker detail, results card helpers, debug screen), the coach's text tables until the first coach tick, the
F-16 and 737 spec data behind the aircraft picker if the Cessna is the default. Follow `docs/LESSONS.md`'s
lazy-chunk rules (the `runwayLights.js` chunk precedent): a failed chunk load must not break Fly, no new network host.
Never raise the budget in `scripts/check-budget.mjs`: the new headroom is the point, so leave it at 201 kB and
report the new boot size in the PR.

## Acceptance criteria
- [ ] `node scripts/check-budget.mjs` reports boot JS ≤ 197 kB gz (budget unchanged at 201)
- [ ] Start screen boots with zero console errors at 390x844 and 1280x720 (e2e smoke unchanged)
- [ ] No gameplay behaviour change: the full e2e suite passes with no test edited except import paths
- [ ] First Fly on a cold cache still starts within the existing e2e timeouts (no new waits added)
- [ ] The PR body lists each moved module with its gz size before and after

## Test plan
`npm run check:fast` (budget + unit + build) and the CI e2e suite; the PR shows `check-budget` output before and after.

## Out of scope
Rewriting main.js into modules for style; changing the budget; removing features.
