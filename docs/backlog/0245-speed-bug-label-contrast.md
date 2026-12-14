---
id: 0245
title: The speed bug's "SPD nnn" label is readable over any imagery (plate or outline, 4.5:1)
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-14
pr: 390
---

## Why
AGENTS.md invariant 7: text meets 4.5:1 contrast on HUD backgrounds. The magenta `SPD 155`
label under the airspeed tape (main.js `drawSpeedBug`, `fillText` at `y + 106`, 11px bold
monospace, `#e879f9`) is drawn straight onto the canvas with no plate. On the 390x844 KDFW 35C
final (Scout screenshot, 2026-12-14) it sits over tan and white-roof imagery below the tape's
translucent backing and is hard to read; the tape is the one place a first-timer is told the
speed to fly ("SPD" is the coach's target, `coachKts()`).

## What
Give the label a backing it can't lose: a rounded plate in the tape's own backing colour
(or a dark stroke under the fill, whichever fits the hot path without allocation) sized from
`measureText` once per label width, same position. Colour unchanged so the bug and its label still match.
Touches `src/main.js` (the one function) and, if a pure helper is wanted, `src/hudLayout.js`.

## Acceptance criteria
- [x] The label's pixels over a white-roof, a dark-water and a tan-field background all measure
      ≥ 4.5:1 (WCAG relative luminance) against the plate/outline, computed in a unit test from the
      colours chosen, and by one pixel-sampled e2e on a real frame.
- [x] Same label text, same anchor, same bug colour; no overlap with the tape, EICAS or coach at
      390x844 touch, 1280x720, and the HUD Large option (0244).
- [x] No per-frame allocation added (reuse the context; no new arrays/strings per frame beyond
      the template string already there).

## Test plan
Unit: contrast ratio of label colour on the plate colour ≥ 4.5. e2e (`?mission=` KDFW 35C final,
`openaeroDebug`): sample the canvas rect under the label at 390x844 and assert the plate colour,
independent of the imagery behind it.

## Out of scope
Restyling the tape, other HUD text (audit them in a separate ticket if this finds more).
