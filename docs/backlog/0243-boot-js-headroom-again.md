---
id: 0243
title: Boot JS is back at 200.98 of 201 kB: move 6 kB gz of fly-only code out of the first chunk
status: ready
priority: P1
size: M
lens: tech-health
created: 2026-12-10
pr:
---

## Why
`node scripts/check-budget.mjs` on a fresh build of main (96805fa) reads boot JS 200.98 kB gzipped against the
201 kB budget (AGENTS.md invariant). 0084 and 0105 each bought headroom and later features spent it; the last
three Builder runs had to trim bytes or hide code in lazy chunks to land a one-line change, and a CSS-only
edit once tipped it over on hashed names alone (docs/LESSONS.md, 2026-12-02). Every new feature on the
start screen or in the sim loop is now blocked until something leaves the first chunk. A first-visit phone on a
slow link pays for these bytes before it sees the start screen.

A source-map breakdown of the built entry chunk (`vite build --sourcemap`, minified bytes by source, this run):
src/main.js 93.5k, three's WebGLRenderer family ~150k together, src/missions.js 16.7k, src/airports.js 5.3k,
src/flightModel.js 5.0k, src/coach.js 4.4k, src/assists.js 4.4k. main.js is a 224 kB source file, the largest
single owner of boot bytes, and much of it only runs once Fly is pressed.

## What
Measure first, as 0105's lesson says (rank by source, do not trim literals): repeat the source-map breakdown
into the scratchpad, then move whole feature blocks that are not needed to paint the start screen or to start the
first frame of a flight out of the boot chunk behind a dynamic `import()` that starts on the first user gesture
or idle callback (the lazy-chunk pattern runwayLights.js, buffet.js and fuel.js already use). Candidates to
check, not to assume: mission-lesson text and builders in missions.js that only a chosen mission uses,
replay/ghost/results code that runs after touchdown, the drill modules main.js imports statically. Target
at least 6 kB gz under the budget (boot <= 195 kB). No behaviour change; no new host; no weakening of the
budget in AGENTS.md.

## Acceptance criteria
- [ ] `node scripts/check-budget.mjs` reports boot JS <= 195.0 kB gz
- [ ] The measured breakdown (before and after, top 5 sources) is in the PR body
- [ ] Start screen paints and Fly starts a flight with the same first-frame timing (e2e perf probe within budget; no flight starts later than before by more than one animation frame)
- [ ] The full e2e suite passes with nothing skipped; a lazy chunk that fails to load degrades to a message, not a blank screen
- [ ] A docs/LESSONS.md row says which blocks left and what remains the largest

## Test plan
`npm run build && node scripts/check-budget.mjs`, `npm test`, the existing e2e specs for the moved features
(they must pass untouched), and the perf probe.

## Out of scope
Replacing three.js, tree-shaking three's renderer (0084 already found it is one module), raising the budget.
