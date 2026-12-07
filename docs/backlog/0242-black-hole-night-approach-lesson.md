---
id: 0242
title: Night approach lesson at Addison: a narrow runway and a dark approach make you feel high, so trust the PAPI
status: ready
priority: P1
size: M
lens: content
created: 2026-12-07
pr:
---

## Why
Every night mission today is easy to read: the runway is lit and KDFW's 150 ft runway shows its width. Real pilots are
taught that a visual approach at night to a narrow runway (Addison is 100 ft wide, `airports.js` KADS `widthFt: 100`)
or over unlit ground toward a lit runway (a "black hole" approach, no horizon) makes them feel HIGH, so they descend
and fly low. The cure the books give is the glidepath guidance: the PAPI, which the sim already draws at every end.
Nothing in the game teaches this, and it is a lesson a player can feel for themselves: the PAPI reads RED RED while
the eye says "too high". Sources: FAA Pilot Safety Brochure "Spatial Disorientation: Visual Illusions"
(https://www.faa.gov/pilots/safety/pilotsafetybrochures/SpatialD.pdf), SKYbrary "Visual Illusions"
(https://www.skybrary.aero/articles/visual-illusions). The Scout read only a search summary of both, so the Builder
reads them before writing the briefing words, and writes in the card only what they say.

## What
New Cessna mission `night_narrow_final` (menu entry under KADS, with the other lessons): runway 16 at Addison, Night,
5 NM final over the dark ground north of the field, a 3° path. The coach (`src/coach.js`) says, before the player is
below 1,000 ft AGL, the one idea ("this runway is narrow and the ground is dark: your eye will say you are high; the
PAPI is the truth, keep two white, two red"), then reads the PAPI as the existing final coach does. Graded like the
other lessons (`src/landing.js` grade + a lesson verdict in a new tiny `src/blackHole.js`): PASS when the path stays
within ±0.5° of the PAPI's 3° glidepath from 500 ft AGL to the flare (never below the 3-red-1-white band), and the
touchdown is in the zone; the one-thing-to-fix line says "you flew low: the narrow runway fools the eye" when it dips
below path. Pure state machine in `blackHole.js`, no new rendering.

## Acceptance criteria
- [ ] Mission in the picker under KADS with a one-line blurb; deep link `?mission=night_narrow_final` loads it
- [ ] Unit test: `blackHole.js` verdict is PASS for a track on 3° from 500 ft to touchdown, and "low" for one that sinks
      to 2.3° below 300 ft AGL (inputs are plain arrays of height and range)
- [ ] The coach text names the illusion before 1,000 ft AGL and is captioned (0155 captions path)
- [ ] The results card's one-thing-to-fix line is the low-approach line when it flew low
- [ ] Works at 390x844 touch and 1280x720 keyboard; boot JS stays within budget (`blackHole.js` is lazy)
- [ ] Credits line (CREDITS.md) is untouched: the lesson text cites no copied wording

## Test plan
Unit test for `blackHole.js`; e2e loads `?mission=night_narrow_final`, asserts the briefing text and that the mission
is listed under KADS at both viewports. A flight card is not needed: no physics changes.

## Out of scope
New lighting, a runway-width illusion rendered on purpose (the geometry is already true), other airports, a "water"
black hole (no water at Addison's approach).
