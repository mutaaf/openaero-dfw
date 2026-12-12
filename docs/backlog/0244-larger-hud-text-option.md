---
id: 0244
title: A larger-text setting for the coach, toasts and start screen, for kids, tablets and players with low vision
status: ready
priority: P2
size: M
lens: accessibility
created: 2026-12-12
pr:
---

## Why
Accessibility floor (invariant 7) covers motion, keyboard and contrast but not size: the HUD's smallest labels are 10-12 px (index.html uses `text-[10px]` and `text-xs` in options and status lines), and the game's audience is a kid on an iPad and a pilot on a phone. WCAG 2.2 SC 1.4.4 asks that text can be resized up to 200% without loss of function (https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html), and the Game Accessibility Guidelines list "allow the font size to be adjusted" as a basic provision (https://gameaccessibilityguidelines.com/allow-the-font-size-to-be-adjusted/). Browser zoom does not help: the game is an installed fullscreen app that disables zoom while playing.

## What
Add an Options toggle "Text size: Normal · Large" (Large = ×1.25 on the coach line, toasts, GPWS captions (0117), the results card text, the start screen's body and the options labels; NOT the speed and altitude tapes or the attitude ladder, which are laid out in `src/hudLayout.js` by pinned numbers and must never overlap or cover the horizon, pillar 1). Implement with one CSS custom property on `<html>` (`--ui-scale`) read by those elements' font sizes, so no layout JS changes. Remember it as `openaero_textsize_v1 = { v: 1, large, at }` (add the key to AGENTS.md invariant 6 and follow the usual rules: tolerate storage that throws, anything but `large: true` is Normal). Default Normal; a first paint inline script (like the `fresh` class) sets the property before boot so nothing jumps. On a 390x844 phone the large coach line may wrap to two lines but must stay clear of the speed tape's top (the 0130 rule).

## Acceptance criteria
- [ ] Options has the toggle (keyboard reachable, ≥ 44 px target, states announced); its state survives a reload and a throwing localStorage leaves Normal
- [ ] With Large on, the coach line, toast and results card text compute to ≥ 1.25x their Normal font size (e2e reads `getComputedStyle`)
- [ ] With Large on at 390x844 portrait, 844x390 landscape and 1280x720, no HUD element's rect intersects another and the horizon band stays clear (extend the existing layout specs in tests/e2e/deviceLayout.spec.js and devices.spec.js by one pass with Large on)
- [ ] The tapes, ladder and `hudLayout.js` numbers are unchanged (their unit card still passes)
- [ ] Boot JS budget unchanged (CSS and a few lines in the options chunk; if the entry grows, trim as 0242 does)

## Test plan
Unit test for the stored-record reader (junk, missing, `large: true`); e2e (desktop and phone projects) toggling Large and asserting the computed sizes and the no-overlap passes above; screenshot of the coach line at 390x844 with Large.

## Out of scope
A free-form size slider, scaling the instrument tapes, translating text, dyslexia fonts (no fonts from CDNs, invariant 3).
