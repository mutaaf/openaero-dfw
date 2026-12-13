---
id: 0244
title: A Larger HUD text option for the tapes, readouts and coach (low vision, a phone at arm's length)
status: shipped
priority: P2
size: M
lens: accessibility
created: 2026-12-13
pr: 387
---

## Why
The canvas HUD scales up on an iPad (0218) and fits 360 px phones (0217), and prefers-contrast is honoured
(0173-era pass), but a player who cannot read 11-13 px tape digits has no way to enlarge them: at 390x844 the
speed and altitude tapes and the readouts are small. WCAG 2.2 SC 1.4.4 (Resize Text,
https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) asks that text can be enlarged 200% without loss
of function; a game HUD cannot honour browser zoom while the page must not zoom (invariant 5), so it needs
its own control.

## What
An Options row "HUD text: Normal / Large" on the start screen. Large scales the HUD canvas text and the
HTML top bar, wind box and coach card by ~1.25-1.3 (the tape widths and hudLayout.js's rects scale with it,
so nothing overlaps and the horizon band stays clear). Stored beside the clean view in
`openaero_view_v1 = { v: 1, clean, at }` (src/viewPrefs.js) as an added `big` field that older records read as
false; keep every other field on write; storage that throws is tolerated. Reuse the existing HUD scale seam
the iPad scaling uses (0218) instead of a second one.

## Acceptance criteria
- [ ] Options shows HUD text Normal/Large; the choice persists across a reload and an old stored record still loads
- [ ] At 390x844 portrait with Large on, the tapes, top bar, wind box, coach card and touch controls do not overlap each other or the horizon band (hudLayout.js unit card plus a screenshot)
- [ ] Large never pushes a ≥44 px touch target off-screen or under the safe-area insets, and the page still does not scroll
- [ ] At 1280x720 Large is readable and the existing ghost chip and PAPI readout stay in place
- [ ] No frame-time regression (e2e perf probe within budget); boot JS budget respected

## Test plan
Unit: viewPrefs round-trips `big`, ignores junk, keeps `clean`. Unit: hudLayout rects at scale 1.0 vs 1.3
for 360x640, 390x844 and 1180x820 (no pairwise overlap). e2e: toggle Large at 390x844, reload, assert the
class/scale is back and the HUD elements' bounding boxes do not intersect.

## Out of scope
Scaling the start screen's own text (it already follows the browser's layout), screen-reader support, a
colour-blind palette (0089 shipped).
