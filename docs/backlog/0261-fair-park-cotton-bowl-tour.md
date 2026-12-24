---
id: 0261
title: Fair Park tour: fly past the Cotton Bowl and the Texas Star Ferris wheel
status: ready
priority: P2
size: S
lens: content
created: 2026-12-24
pr:
---

## Why
The three tours cover downtown Dallas, AT&T Stadium and downtown Fort Worth. East of downtown, Fair Park
(home of the Cotton Bowl stadium and the Texas Star Ferris wheel, the State Fair of Texas grounds) is the
most recognisable thing left on the Dallas side of the imagery, and a kid can spot a Ferris wheel from the
air. It is one more reason to open the menu, reusing the tour machinery of 0010 and 0253.

## What
Add Fair Park landmarks to `src/landmarks.js` at their true coordinates and a `kind: 'tour'` mission in
`src/missions.js` that spawns a few km south, heading at them, like `downtown_skyline`.
- Coordinates and heights come from the Wikipedia pages (Cotton Bowl (stadium), Texas Star, Fair Park). Read
  each page's `{{Coord}}` in the raw source (`index.php?title=<page>&action=raw`): the infobox field can be
  blank (LESSONS 2026-12-17). Cross-check a coordinate against the Esri imagery in the preview.
- A landmark with no sourced height is left out, not guessed (as 0253 did for Globe Life Field).
- Stand-in meshes in `main.js` sized to the sourced height (a ring for the wheel, a bowl for the stadium).
- Add the key to the tour group and the deep link list (`?mission=`).

## Acceptance criteria
- [ ] Every landmark has `lat`, `lon`, `heightM`, `source` (a Wikipedia URL) in `landmarks.js`, checked by the existing landmark unit test
- [ ] The mission appears under Tours at 390x844 and 1280x720 and starts with the stadium ahead of the nose
- [ ] The stand-in meshes sit on the buildings in the imagery (screenshot at 1,500 ft shows no visible offset)
- [ ] No new host, no frame-time regression (e2e perf probe within budget), boot JS within budget

## Test plan
Extend the landmark unit test (coordinates inside the metroplex bounds, sources present, heights positive);
an e2e starts `?mission=<key>` and asserts the sim spawns south of the landmark heading north.

## Out of scope
Photoreal tiles tuning, other fairground buildings, Big Tex.
