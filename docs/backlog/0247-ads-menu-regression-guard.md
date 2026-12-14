---
id: 0247
title: Guard the no-ads-in-flight rule with a pure check on every ad slot name
status: ready
priority: P2
size: S
lens: tech-health
created: 2026-12-14
pr:
---

## Why
AGENTS.md invariant 3 allows ads only in menu slots (`title`, `postflight`, `livery`), never in flight, none on
Kid. `tests/e2e/ads.spec.js` proves no call fires in flight, but a new slot name added in `src/ads.js` would pass
silently if the e2e only drives today's slots. A tiny unit test over the slot table makes a fourth slot, or a slot
not marked menu-context, fail the gate before an operator sees it.

## What
`SLOTS` is already exported from `src/ads.js` (`title`, `postflight`, `livery`) but no unit test imports it. Add one that
fails if the set differs from the three allowed names or if Kid does not suppress all (`adsAllowed`).

## Acceptance criteria
- [ ] No behaviour change; `SLOTS` and `adsAllowed` are imported as they are
- [ ] A unit test asserts the exact allowed slot names and that each value is one of the three menu names
- [ ] A unit test asserts Kid and a stored clean view suppress every slot
- [ ] Boot JS budget unchanged (the module stays in its lazy chunk)

## Test plan
`tests/unit/ads.test.js` (new or extended) over the exported table and the suppress predicate.

## Out of scope
Any new ad slot, network or wording; changing e2e fixtures.
