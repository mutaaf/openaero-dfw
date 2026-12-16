---
id: 0250
title: The imagery credit line is legible over any ground (a plate like the SPD label) and never sits under a control
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-16
pr: 398
---

## Why
AGENTS.md invariant 3 says attribution "must stay visible", and invariant 7 asks for 4.5:1 text
contrast. In flight the credit line ("Satellite imagery © Esri, Maxar, Earthstar Geographics ·
Elevation: USGS 3DEP via AWS Terrain Tiles") is small grey text with no plate at the bottom of the
screen. Screenshots of a 4 NM final this run: at 1280x720 it sits on tan farmland and the
words are barely separable from the ground (it runs under the key-hint bar's edge); at 390x844 it
is two lines drawn behind the stick and the GEAR/ILS buttons' column, partly cut by the stick's
disc, over bright pavement. 0216 fixed the wrap, not the contrast or the overlap. 0245 already
put the SPD label on a navy plate for exactly this reason (>= 4.5:1 over white imagery).

## What
Give `#creditsFree` (and the photoreal credit line, same container) a dark translucent plate
(`rgba(2,6,23,.72)` or the SPD plate's colour) with light text, sized so the measured contrast
against the worst case (white imagery under the plate) is >= 4.5:1, and move it clear of the touch
deck and the key-hint bar: on a touch screen above the controls' tops (or inside the safe area
between them), on desktop below the hint bar or beside it. Links stay as they are. `src/styles.css`
and, if a position needs the deck's height, the existing `--touch-deck-h` style custom property.

## Acceptance criteria
- [ ] At 390x844 touch, 360x640, 844x390 and 1280x720, the credit's bounding box does not
      intersect any control's box (stick, throttle, GEAR/FLAPS/BRAKES/ILS buttons, key-hint bar).
- [ ] Sampled text pixel vs plate pixel contrast >= 4.5:1 with a white and a black imagery frame
      behind (as e2e `spdLabel.spec.js` samples its plate).
- [ ] The Esri and elevation credit text and links are unchanged, and the photoreal credit
      (Google logo + providers) obeys the same plate without covering the 16-19 px logo's clear space.
- [ ] The landing replay still shows the credits (existing rule).

## Test plan
New e2e `credits.spec.js` (desktop and mobile project): box-intersection against the controls above,
pixel contrast against both backdrops; the existing attribution specs stay green.

## Out of scope
Changing which credits are shown; the imagery-unavailable wording (0236).
