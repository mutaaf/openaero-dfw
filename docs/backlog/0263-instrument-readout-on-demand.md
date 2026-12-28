---
id: 0263
title: "Instrument readout on demand: one key or button announces speed, height, heading and climb to a screen reader"
status: ready
priority: P2
size: S
lens: accessibility
created: 2026-12-28
pr:
---

## Why
0007 shipped the accessibility floor but left "screen-reader narration of flight instruments" out of scope. Today the
coach, toast and graphics notices are polite live regions, but the speed, altitude, heading and vertical speed live in a
canvas/HUD a screen reader never reads, and a blind or low-vision player cannot ask "how fast am I?". A continuous live
region would be unusable (it would chatter ten times a second), so the standard answer is an on-demand readout: WCAG 2.2
SC 4.1.3 Status Messages (https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) says status that appears
without focus must be programmatically exposed, and the GPWS-style approach of speaking short, rounded values is
already the game's voice (`audio.callout`).

## What
A key (default `I`, through `keyMap.js` so 0171's rebinding covers it) and a menu button "Read instruments" that write one
short sentence into a visually hidden `role="status"` `aria-live="polite"` element (and, when sound is on, speak it
the way callouts are spoken): "Airspeed 92 knots, 1,400 feet above the ground, climbing 500 feet a minute, heading 160,
gear down, flaps 20." Values rounded to the nearest 5 kt, 10 ft under 200 ft AGL else 50 ft, 10 degrees, and the
units follow the HUD's. Pure formatter `readout(sim)` in a small module, unit tested. No continuous announcements.

## Acceptance criteria
- [ ] Pressing `I` (and the menu button) updates the hidden live region with a sentence containing speed, height, heading,
      vertical speed, gear and flaps; pressing it twice in a second does not queue duplicates.
- [ ] The element is off-screen visually but present in the accessibility tree (not `display:none`).
- [ ] The key is listed in the controls sheet (0049) and rebindable (0171).
- [ ] Unit test pins rounding and the "climbing / descending / level" wording; works at 390x844 and 1280x720.
- [ ] Boot JS budget unchanged (the formatter is a few lines; put it in an existing chunk or lazy-load it).

## Test plan
`tests/unit/readout.test.js` for the formatter (several sim states, gear/flaps/airborne vs on the ground);
`tests/e2e/readout.spec.js`: press `I` after Fly, assert the live region's text matches /Airspeed \d+ knots/ and that the
element has non-zero size offscreen (accessibility tree check via `getByRole('status')`).

## Out of scope
Continuous narration, braille output, translating the game's text, screen-reader-flyable controls.
