---
id: 0259
title: Every touch control and menu button is at least 24x24 CSS px with clear spacing (WCAG 2.5.8), and the primary ones 44 px
status: ready
priority: P1
size: S
lens: accessibility
created: 2026-12-21
pr:
---

## Why
The game is played with thumbs on 360-430 px phones and on iPads, and the HUD keeps gaining small controls (panels,
trim, skip, credits, assist chips, mission cards). WCAG 2.2 SC 2.5.8 Target Size (Minimum) asks for at least 24x24 CSS px
or enough spacing (https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html); Apple's HIG and Material
recommend 44 pt / 48 dp for primary targets. Nothing in `tests/e2e` measures this today (accessibility.spec.js checks
focus order and animation, controls.mobile.spec.js measures two panels), so a new button can quietly ship at 16 px.

## What
An e2e spec that visits the start screen, the in-flight HUD, the controls sheet, the pause menu and the results card at
390x844 touch, collects every visible `button, a[href], [role=button], input, select, summary, [tabindex="0"]`, and checks its
bounding box. Fix whatever it finds in `src/styles.css` (padding or `min-height`, no layout rewrite). The in-flight stick,
throttle and gear/flaps/brakes buttons must be at least 44 px on the short side.

## Acceptance criteria
- [ ] No visible interactive element is under 24x24 px, except inline links inside a sentence (WCAG's own exception) and
      an element whose 24 px circle around its centre touches no other target.
- [ ] In-flight touch controls and the Fly / Menu / Skip buttons are at least 44 px on the short side at 390x844.
- [ ] The spec lists each offender by id/class and size in its failure message.
- [ ] No frame-time regression; screenshots of the menu and HUD change only by padding.

## Test plan
tests/e2e/targetSize.mobile.spec.js (390x844, hasTouch) walking the five states above, asserting the sizes and printing the
offenders; the existing contrast, controls and coach specs still pass.

## Out of scope
Redesigning the HUD, keyboard focus order (already tested), the 1280x720 mouse layout.
