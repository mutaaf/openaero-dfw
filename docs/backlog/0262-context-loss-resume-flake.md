---
id: 0262
title: "Deflake contextLoss.spec: #btnGfxResume stayed hidden after the first restore"
status: ready
priority: P1
size: S
lens: tech-health
created: 2026-12-28
pr:
---

## Why
LESSONS 2026-12-22 (Builder, #429): on CI one run ended at 475 e2e done with a single failure,
`contextLoss.spec.js:69` ("a phone backgrounded then losing the GPU twice: RESUME FLIGHT (Space) flies again"):
`#btnGfxResume` stayed hidden after the first restore, then passed on retry. A flaky spec is how main goes red and how
agents burn 30 minute CI runs (the 30 min limit already makes every retry expensive), and the lesson named it as a
second candidate ticket that was never filed. It may also be a real race in the product: the restore handler and the
visibilitychange handler both write the overlay, so a restore arriving while the page is hidden could leave the button
hidden for a real player on a phone.

## What
Reproduce first: run the spec 30 times in a loop at `CI=1` with 2 workers and a 4x CPU throttle
(`PWDEBUG` off) and record the failure rate. Read the context-lost/restored handlers in `src/main.js` and the overlay
code for the ordering between `webglcontextrestored`, `visibilitychange` and the `data-held` state. If it is a test
race (the spec reads the button before the restore event has been delivered), wait on the condition (`expect.poll` or the
`#gfxLost` data attribute), not a sleep. If it is a product race, fix the ordering in `src/` and add a unit test for the
state function. Do not weaken any assertion.

## Acceptance criteria
- [ ] The PR states the measured failure rate before (N of 30) and after (0 of 30 on the same machine).
- [ ] If `src/` changed, a unit test pins the overlay state for the sequence hidden -> restore -> visible -> restore.
- [ ] No assertion is removed or loosened; no new `waitForTimeout`.
- [ ] `npm run check` passes.

## Test plan
`tests/e2e/contextLoss.spec.js` looped 30x; plus the unit test above if the product code changed.

## Out of scope
The 30 minute CI limit (frozen `ci.yml`), other flaky specs.
