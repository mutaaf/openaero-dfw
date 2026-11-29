---
id: 0234
title: Options: HUD and menu text size (Normal / Large / Larger), kept on this device
status: ready
priority: P1
size: M
lens: accessibility
created: 2026-11-29
pr:
---

## Why
The HUD scales up on a tablet (0218, `hudScale`) but a player on a phone, or anyone with low vision, cannot make it
bigger: the tapes, wind box and coach text stay at the size we chose. WCAG 2.2 SC 1.4.4 (Resize Text) expects text to
reach 200% without loss of function, and SC 1.4.12 (Text Spacing) expects layouts that survive larger type; this is
the game's equivalent of the browser zoom a canvas HUD ignores. Source:
https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html
It also serves the operator's focus: a readable game on iPhone, iPad and Android.

## What
Add `textScale` to `openaero_prefs_v1` (`prefs.js`: absent = 1, savePrefs keeps it) with three steps in Options:
Normal 1, Large 1.25, Larger 1.5. `hudLayout.js` multiplies `hudScale(w, h, touch)` by it, clamped so the tapes
and the coach card still fit the viewport (the clamp is the pure function's job and is unit tested). Menu and
overlay text (`index.html` CSS) follows through one CSS variable on `:root` set from the pref. Nothing moves on the
default: Normal must draw exactly as today.

## Acceptance criteria
- [ ] Normal draws the HUD at the same virtual scale as `main` (the `hudScale` table in `hudLayout` unit tests is unchanged).
- [ ] Larger at 390x844 (portrait) and 844x390 (landscape): the speed and altitude tapes, the PAPI chip and the coach
      card are fully inside the viewport and do not cover the horizon band the 0044 probe protects (portrait).
- [ ] Larger at 1280x720: nothing overlaps the Menu button or the pause chip.
- [ ] The choice survives a reload and is read by the Kid/Learner/Pilot presets without being reset by them.
- [ ] Boot JS stays under its budget (`scripts/check-size`/PERF.md number), no per-frame allocation added.

## Test plan
Unit: `hudScale` x `textScale` table (1, 1.25, 1.5) over 360, 375, 390, 430, 844x390, 768x1024, 1280x720: monotone,
capped so the tapes fit. e2e (`devices.spec.js` or a new `textSize.spec.js`): set the pref, assert the tape boxes'
bounding rects sit inside the viewport and the horizon band is clear in portrait, at the three step sizes.

## Out of scope
Browser-level zoom handling, text spacing overrides (1.4.12), a font choice, per-element sizes.
