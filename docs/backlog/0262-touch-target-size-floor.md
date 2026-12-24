---
id: 0262
title: Every touch control is at least 24x24 CSS px: an e2e audit on phone and iPad
status: ready
priority: P2
size: S
lens: accessibility
created: 2026-12-24
pr:
---

## Why
The control focus asks for a game that works on iPhone, iPad and Android. Fat-finger misses on a small
button (Skip on the coach card, close boxes, menu chips) are the commonest touch complaint, and the
checks so far only look at a few named buttons (0001's 44 px throttle and stick, 0125's results buttons).
WCAG 2.2 SC 2.5.8 sets a 24x24 CSS px floor for pointer targets (spacing exception aside):
https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html. Nothing audits all of them, so a
later HUD change can shrink one silently.

## What
A phone-project e2e that walks the menu, the flight view (after Fly) and the results card, collects every
visible `button`, `a[href]`, `input`, `[role=button]` and `select`, and asserts each box is >= 24x24 CSS px.
Fix the offenders the audit finds in `src/styles.css` (padding/min-size, not a redesign). Inline links in
running text are exempt per the SC's "inline" exception; list any other exemption in the spec with a reason.
Touches `tests/e2e/` and `src/styles.css`/`index.html` only.

## Acceptance criteria
- [ ] The audit runs at 390x844, 844x390 and 820x1180 (iPad) and fails on any undersized visible target
- [ ] Each fix keeps its layout intact (no overlap with the coach card, speed tape or touch deck: existing layout specs stay green)
- [ ] The spec names each exempt element and why; no blanket skip
- [ ] No frame-time regression

## Test plan
`tests/e2e/targetSize.mobile.spec.js` (phone project) with the three viewports; run it first against main
to list offenders, then fix them.

## Out of scope
A 44 px floor everywhere (SC 2.5.5, AAA), a redesign of the menu, desktop mouse targets.
