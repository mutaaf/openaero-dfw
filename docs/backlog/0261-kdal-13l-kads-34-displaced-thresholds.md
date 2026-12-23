---
id: 0261
title: Dallas Love 13L and Addison 34 land past their real displaced thresholds (399 ft and 772 ft)
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-23
pr:
---

## Why
`src/airports.js` gives KDAL 13R its 490 ft displaced threshold and KADS 16 its 979 ft, but
KDAL 13L and KADS 34 are `displacedFt: 0`. The FAA airport record (Form 5010, read from
https://www.airnav.com/airport/KDAL and https://www.airnav.com/airport/KADS, effective 26 Nov 2026)
says 13L has a 399 ft displaced threshold (LDA 7,352 of 7,752 ft) and Addison's 34 has 772 ft
(LDA 6,431 of 7,203 ft; 16's 979 ft gives LDA 6,224). So today the game lets a pilot land on
pavement that is closed to landings in real life, and the PAPI, REIL, threshold bar, piano keys,
approach lights, distance signs and landing grade all sit 399 ft or 772 ft too early. Found by the
Builder's 0247 run (docs/LESSONS.md, 2026-12-16) and left for the Scout to ticket.

## What
Set `displacedFt: 399` on KDAL 13L and `displacedFt: 772` on KADS 34 in `src/airports.js` (cite the
5010 in the header comment, as the other ends do). Everything keyed on `displacedM` follows: check
`src/main.js` buildRunways, `runwayLights.js`, `runwaySigns.js`, `drills.js` and the KADS/KDAL
missions (`src/missions.js`, `deadStick.js`, `power180.js`, `noFlap.js`, `shortField.js`, `rto.js`)
for any spawn that assumed the pavement end is the threshold, and re-derive it from the threshold.
Read the 5010 cells per runway end (the two-column table flattens badly; see LESSONS 2026-12-16).

## Acceptance criteria
- [ ] `runwayEndById('KDAL 13L').displacedM` is 399 ft in metres and `KADS 34` is 772 ft; every other end is unchanged
- [ ] The threshold bar, piano keys, PAPI and REILs of both ends sit at the displaced threshold
- [ ] Every mission and drill at KADS 34 and KDAL 13L still starts where its text says (e.g. "4 NM final" is 4 NM from the new threshold) and its existing test passes
- [ ] The results card's touchdown distance counts from the displaced threshold on both ends (0088's picture draws the pavement before it)
- [ ] Source cited in `src/airports.js`

## Test plan
`tests/unit` airports/runway tests: the two values and that all other ends are unchanged; the
runway-lights and runway-signs unit tests re-run; e2e night/missions specs that name KADS 34.

## Out of scope
Arrows on the displaced pavement (a later ticket); declared distances beyond LDA.
