---
id: 0242
title: A HUD size setting (Normal / Large / Largest) for players who cannot read the tapes
status: ready
priority: P1
size: M
lens: accessibility
created: 2026-12-11
pr:
---

## Why
`hudScale()` (0218) enlarges the HUD automatically on tablets, but a player on a phone, a laptop or a
big monitor cannot ask for bigger tapes, however poor their eyesight. Small text is among the most common
complaints from players with low vision. The Game Accessibility Guidelines list "Allow the font size to be
adjusted" as an Advanced item and a readable default size as Intermediate
(https://gameaccessibilityguidelines.com/?p=3102); Xbox's text-display guideline asks the same (XAG 101,
https://learn.microsoft.com/gaming/accessibility/guidelines); WCAG 2.2 SC 1.4.4 asks that text resize to 200%.
Played headless at 390x844 and 844x390 (2026-12-11) the tapes read 12 px monospace on a phone.

## What
A three-step "HUD size" control in the start screen's settings, next to Ghost and Battery saver: Normal (today),
Large (x1.25), Largest (x1.5). It multiplies `hudScale(w, h, touch)` in `src/hudLayout.js` by a factor and clamps the
result so the layout still fits (never so large that the tapes overlap the horizon box or each other: reuse 0044's
overlap probe to cap it per viewport, falling back to the largest step that fits). Stored in the prefs record as
`hud` (`src/prefs.js`, validated on its own like `tilt`, no version bump). Normal is byte-for-byte today's
geometry, so 0130/0136/0137/0217/0218 stay exact.

## Acceptance criteria
- [ ] `hudScale` unchanged at Normal on every device in `tests/e2e/devices.js`
- [ ] At Large and Largest on 390x844, 360x640 and 844x390, no HUD piece overlaps another and the horizon stays in view (0044's probe)
- [ ] The choice survives a reload; a junk stored value reads Normal
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse (the control is a labelled radio group, keyboard reachable)

## Test plan
Unit: the pure clamp function and the prefs field (bad value, missing field, round trip). E2E: set Largest on the
phone and desktop projects, start a flight, run the overlap probe, screenshot-free assertions only.

## Out of scope
DOM chrome text (the browser's own zoom covers it); a font choice; the coach caption size.
