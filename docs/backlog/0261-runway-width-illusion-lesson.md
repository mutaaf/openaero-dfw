---
id: 0261
title: Runway-width illusion lesson (trust the PAPI, not the picture)
status: ready
priority: P2
size: M
lens: content
created: 2026-12-23
pr:
---

## Why
A narrow runway looks farther away, so a pilot feels high and flies too low; a wide one does the opposite and invites
a too-high approach (FAA spatial-disorientation brochure, "aerial perspective illusions":
https://www.faa.gov/pilots/safety/pilotsafetybrochures/SpatialD.pdf; SKYbrary Runway Visual Perspective:
https://skybrary.aero/articles/runway-visual-perspective). The game has 100 ft to 200 ft wide runways (airports.js widthFt) and a
real PAPI on each, so it can teach this with real numbers, and nothing else in the catalogue does.

## What
A drill-group mission pair flown on the C172 at day, 3 NM final, on the widest and the narrowest paved runway the game has
(read `widthFt` from airports.js, do not hard-code the choice: pick min and max at module load). A lazy chunk
`src/widthIllusion.js` (same pattern as shortField.js: coach words through s.ds, card through drillCard) coaches "the runway
looks narrow/wide: it will pull you low/high; believe the PAPI", then grades the mean height error against the 3° path from
2 NM to 0.5 NM (approachGeometry) and names which way the player drifted. Add its entry to AGENTS.md's system map.

## Acceptance criteria
- [ ] Both missions appear in the Drills group, spawn on a 3 NM final on the PAPI path.
- [ ] The card shows the mean and worst height error in ft against the 3° path and says high / low / on it.
- [ ] A hands-off Kid run grades A; a flight cards pilot holding the path by picture alone (3° path scaled by the width ratio) is named low or high.
- [ ] Works at 390x844 touch and 1280x720.
- [ ] No per-frame allocation; chunk is lazy (boot budget test unchanged).

## Test plan
tests/unit/widthIllusion.test.js (error math, wording choice); tests/flight/widthIllusion.test.js (Kid on the path = A,
offset path = named); e2e widthIllusion.spec.js (mission loads, card appears, no console error).

## Out of scope
Simulating the optical illusion itself (the imagery is true to scale); sloping runways.
