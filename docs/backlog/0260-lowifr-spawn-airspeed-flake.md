---
id: 0260
title: The low-ceiling ILS spec's spawn-airspeed check stops failing on a slow runner
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-12-22
pr: 429
---

## Why
Main's push CI on 98ce1fe (run 51040673376, 2026-12-22) went red with one e2e failure, twice (attempt and retry):
`tests/e2e/lowIfr.spec.js:37`, `expect(Math.abs(s.iasKts - s.trimKts)).toBeLessThan(4)`, received 4.31 and then
5.20. The same tree, dispatched again (run 51053933415), passed 100%. So the check is a timing coin-flip, not a
regression: it reads `openaeroDebug()` right after Start on CI's SwiftShader runner, where frames run long
and the airspeed has already drifted a knot or two off the trim speed by the first read. A flake that sinks main
costs a Builder or Scout run to diagnose (preflight step 4 makes "main is red" the only job), and the 30 min job limit
leaves no slack for a rerun (LESSONS 2026-12-03, 2026-12-19).

The check has one job (the spawn is flown in the scripted 350/12 wind, not the live 180/5 tailwind; a wrong wind
would show a ~17 kt shear), so a bound well under 17 kt still proves it.

## What
`tests/e2e/lowIfr.spec.js` only, unless the investigation finds the game really does bleed more than 2 kt in its
first frames (then say so in the PR and fix that with a unit test). First read the run's trace/`error-context.md` or
reproduce under `--cpu-throttling`/`CI=1` with 3 workers. Prefer, in order: (1) read the airspeed at a fixed *sim*
time after Start (pause, or poll `openaeroDebug().simTime`), not at an arbitrary wall-clock frame; (2) compare against
the wind it should have been flown in (`hudWind`, IAS vs groundspeed), which is what the check means; (3) only
then widen the bound, to no more than 8 kt, with the 17 kt shear figure as the reason. Never `test.skip`/`fixme`.

## Acceptance criteria
- [ ] The assertion no longer depends on which frame it lands on: it passes with the game rendering at 0.25 s a frame (throttle a local run) and at 1/60 s
- [ ] It still fails if the spawn is flown in the live 180/5 wind (prove it once locally by pointing the mission at the live wind, then revert)
- [ ] 10 consecutive runs of the spec under `CI=1` with 3 workers are green (state the count in the PR)
- [ ] No other spec or gate changed

## Test plan
The spec itself, 10x, plus the mutation above.

## Out of scope
The 30 min CI limit (`ci.yml` is frozen: the operator's call), any other spec's flakiness.
