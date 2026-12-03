---
id: 0235
title: Runway distance-remaining signs beside the runway, readable on the rollout
status: shipped
priority: P2
size: M
lens: authenticity
created: 2026-11-30
pr: 364
---

## Why
The rollout's grade and the Kid brake call say "you stopped with 300 m to spare" but the world shows no such number.
Real long runways carry distance-remaining signs beside the runway, a white numeral on a black sign (the thousands of feet
left), which a pilot reads on the rollout and on a rejected takeoff; the 737 RTO drill (0107) and the landing roll cards
are exactly where a player wants one. AC 150/5345-44H lists the L-858B runway distance remaining sign as a white legend on
a black background (https://www.faa.gov/documentLibrary/media/advisory_circular/150-5345-44H/150_5345_44h.pdf; the
current edition is 44L, https://www.faa.gov/airports/resources/advisory_circulars/index.cfm/go/document.current/documentnumber/150_5345-44).

## Source (Builder, 2026-12-03; was the Blocker)
Read in full: FAA AC 150/5340-18H, Standards for Airport Sign Systems (2024-09-30; cancels 18G), chapter 2, pp. 2-1 to 2-3
(https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC-150-5340-18H-Airport-Signs.pdf):
- 2.2.1: along the side(s) of the runway, white numeral on black, distance remaining in increments of 1,000 ft.
- 2.3.1: preferred method, double-faced signs on one side, the left as viewed from the most often used direction. On a
  runway that is not a whole number of thousands, add half the excess to each sign's distance from each end (6,500 ft:
  the last sign each way 1,250 ft from the end); ±50 ft tolerance, never closer than 1,000 ft to the end.
- 2.1: install on runways with frequent turbojet operations. 2.4: lit whenever the edge lights are.
- Table 2-1, size 4: 48 in panel, 40 in legend, at most 60 in tall installed, near side 50-75 ft from the pavement edge.
The most-used direction is not surveyed per field: the left of the le (first-listed) end is used. KADS 16/34 is 7,198 ft,
not 3,000 ft (published 7,203; 7,198 between the surveyed ends, which the layout uses): the unit card tests KADS and a synthetic 3,000 ft runway.

## What
Per runway end, at each 1,000 ft of remaining length (rounded as the standard says), a sign on the left of the landing
direction: a small unlit (day) / lit (night) quad with the numeral from a CanvasTexture atlas (one texture, no new fonts,
one InstancedMesh). Faces the landing direction. Nothing in flight: it is scenery, no ads, no logic. Touches
src/world/ (or runwayLights.js's chunk), tests/unit for the layout.

## Acceptance criteria
- [ ] Source and page for the spacing/offset cited in the module header
- [ ] Unit test of the layout (numeral, along-track position, side) for KDFW 35C and a 3,000 ft runway (KADS)
- [ ] Visible from the cockpit view at 60 kt on the rollout at 390x844 and 1280x720 (screenshots in the PR), lit at night
- [ ] One draw call, no boot-chunk growth (lazy), perf probe within budget

## Test plan
tests/unit layout card; e2e smoke unchanged; one rollout screenshot day and night.

## Shipped (Builder, 2026-12-03)
- Side: the AC's preferred method puts all signs on one side, the left of the most-used direction; unsurveyed here, so the
  left of the le end (on KDFW 35C's takeoff they stand on the right). Not the "left of each landing direction" above.
- One draw call (one merged mesh, not an InstancedMesh), lazy in runwayLights.js's chunk; boot unchanged but for hash noise.
- Unlit material: the legend reads the same by day and night; not switched with the edge lights (AC 2.4).
- Phone, honestly: at 390x844 portrait the sign is ~3-10 px at 100 m and sits by the altitude tape, so it is not readable
  until nearly abeam. That box stays unticked; a player-facing cue (coach/card line, "1,000 to go" callout) is a later ticket.

## Out of scope
Taxiway and hold-short signs, mandatory instruction signs, any speech/callout ("1,000 remaining": a later ticket).
