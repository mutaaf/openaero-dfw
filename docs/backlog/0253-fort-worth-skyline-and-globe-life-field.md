---
id: 0253
title: Fort Worth skyline tour and Globe Life Field: two more landmarks you can recognise, at true coordinates
status: shipped
priority: P2
size: M
lens: content
created: 2026-12-16
pr: 407
---

## Why
`src/landmarks.js` holds seven landmarks, all Dallas or AT&T Stadium, and the tours are the same
two. The vision is "recognise the place": Fort Worth's downtown sits 2 NM from Meacham (KFTW, a
mission we ship) and the Rangers' Globe Life Field stands beside AT&T Stadium in Arlington, but
neither shows in the stand-in layer, so a Meacham or Alliance flight has no tall thing to look at.
Coordinates and heights come from the cited pages' infoboxes, as 0010 did:
https://en.wikipedia.org/wiki/Burnett_Plaza,
https://en.wikipedia.org/wiki/Bank_of_America_Tower_(Fort_Worth),
https://en.wikipedia.org/wiki/Globe_Life_Field.

## What
Add to `LANDMARKS` (same shape, `source` the page): `burnettPlaza`, `bankOfAmericaTowerFw`,
`globeLifeField`, with the infobox's coordinates and the roof height above ground. The Builder
copies the numbers from each page and, if a page gives no coordinate or height, leaves that
landmark out and says so in the PR (never a guess). main.js builds each as the existing box
stand-ins do (a plain prism to height, the stadium a low wide slab; `landmarks.push`). Add one
tour mission `fortworth_skyline` ("Downtown Fort Worth Skyline Tour": north-bound a few km south,
like `downtown_skyline`, speed and altitude chosen so the towers pass off the wing) to
`src/missions.js` in the tours group; `kind: 'tour'` so the groupMissions card test still holds.
Credit in `public/CREDITS.md` only if a source needs it (Wikipedia text is not copied, only facts).

## Acceptance criteria
- [ ] Unit card in `tests/unit/landmarks.test.js`: each new landmark has a source URL, a lat/lon
      inside the DFW metroplex box and a positive height; its sim position round-trips through geo.js.
- [ ] `tests/unit/missions.test.js` still passes (groups order, tours last, every key once); the new
      tour spawns heading at the towers from a point south of them.
- [ ] Screenshot (1280x720 and 390x844) of the new tour from the start: the towers stand on the
      imagery's buildings (compare with the Esri tiles), no z-fighting, frame time within budget.
- [ ] Photoreal on: the stand-ins are hidden as the existing ones are (main.js's photoreal swap).

## Test plan
The unit cards above; the existing e2e mission-picker spec updated for the extra card; one
screenshot pair in the PR body.

## Out of scope
Detailed building models, signage, a Fort Worth Stockyards or Sundance Square layer, moving
parts, any host other than the allowed ones.

## Builder notes (2026-12-17)
- Burnett Plaza: the page's `{{Coord|32.7505|N|97.3345|W}}` (the infobox `coordinates` field is blank; the
  coordinate sits at the foot of the page) and its only height, 567 ft. Bank of America Tower (Fort Worth):
  `{{coord|32.7561|-97.3306}}` and the infobox's 546.75 ft.
- Globe Life Field is **left out**: its page gives coordinates but no building height. The infobox's `elevation` 278 ft is
  neither the site's elevation (the DEM reads ~568 ft MSL there) nor labelled a height, so it is ambiguous, not a source.
- Checked against Esri z17: Burnett Plaza's point lands on the slab beside Burnett Park; the Bank of America
  Tower's four-decimal point falls in its shadow within ~50 m of the pinwheel roof. Not moved: the page's
  numbers are used as given.
- Every tour (Dallas, AT&T, this one) descends (~500-1,900 fpm) and speeds up from its spawn (the 737 at 0.62
  throttle): an existing tour trait, not this ticket's. Left for the Scout.
- Validation panel: the label is "Downtown Fort Worth Towers Tour" (two stand-ins are not a skyline; the key stays
  `fortworth_skyline`), the blurb says "ahead and to your left" (on an upright phone's ~42° view the towers leave
  the screen long before they are abeam the wing), and the spawn is 600 m up (the Dallas tour's height above ground).
