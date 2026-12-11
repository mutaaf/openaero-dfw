---
id: 0242
title: A text-size setting (100 / 125 / 150%) for the HUD and menus, remembered
status: ready
priority: P2
size: M
lens: accessibility
created: 2026-12-11
pr:
---

## Why
The HUD and menus use small monospace text (the phone tapes, the coach, the results card). Phones honour the
system font size only partly inside a canvas game, and 0218 scales the HUD for iPad but nothing lets a player
who needs bigger text ask for it. WCAG 2.2 SC 1.4.4 (Resize Text) asks that text can be enlarged to 200% without
loss of content or function
(https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html); the failure to avoid is clipped or overlapping
text in fixed-height boxes (the test is "nothing clipped, all controls still reachable"). The game already has
a settings row (Vibrate, Battery saver, handedness) and a prefs store (0022), so a third size step is cheap.

## What
A "Text size" segmented control in the menu's settings (Normal / Large / Larger = 1x / 1.25x / 1.5x), stored in the
existing prefs record, applied as a CSS custom property on `:root` (e.g. `--ui-scale`) that multiplies the HUD
and menu font sizes (not the 3D view). The HUD layout code (`hudLayout.js`) must still place the tapes, coach and
warning stack without overlap at 360x640, 390x844 and 1280x720 at 1.5x: where it does not fit, stack or drop
the lowest-priority readout (the same priority order 0217 used) rather than clip. Honour `prefers-reduced-data`
etc. untouched. No new network, no new dependency; stay under the boot JS budget (lazy where possible).

## Acceptance criteria
- [ ] The setting persists across reloads and defaults to Normal; an unknown stored value falls back to Normal.
- [ ] At Larger (1.5x) at 390x844 and 1280x720 no HUD element overlaps another and none is clipped (e2e asserts
      bounding boxes on the speed tape, altitude tape, coach line, warning stack, results card buttons).
- [ ] The results card's buttons stay in view at Larger on a 360x640 phone (0125's rule).
- [ ] Menu text at Larger does not push Fly off screen; the menu scrolls instead.
- [ ] Boot JS budget unchanged or within `scripts/` limits.

## Test plan
Unit test for the prefs read/write and the scale-to-CSS mapping; Playwright e2e at the two viewports setting each
size and checking no overlap/clipping between the named elements (reuse the overlap helper the 0217 e2e uses).

## Out of scope
Scaling the 3D scene, a dyslexia font, per-element sizes, system font-size detection.
