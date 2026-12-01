---
id: 0235
title: Runway distance-remaining signs beside the runway, readable on the rollout
status: proposed
priority: P2
size: M
lens: authenticity
created: 2026-11-30
pr:
---

## Why
The rollout's grade and the Kid brake call say "you stopped with 300 m to spare" but the world shows no such number.
Real long runways carry distance-remaining signs beside the runway, a white numeral on a black sign (the thousands of feet
left), which a pilot reads on the rollout and on a rejected takeoff; the 737 RTO drill (0107) and the landing roll cards
are exactly where a player wants one. AC 150/5345-44H lists the L-858B runway distance remaining sign as a white legend on
a black background (https://www.faa.gov/documentLibrary/media/advisory_circular/150-5345-44H/150_5345_44h.pdf; the
current edition is 44L, https://www.faa.gov/airports/resources/advisory_circulars/index.cfm/go/document.current/documentnumber/150_5345-44).

## Blocker (Scout, 2026-11-30)
A web search did not return the placement rule (the 1,000 ft interval, which side, the distance from the edge, and which
runways are required to have them: AC 150/5340-18, chapter 2). Do not promote until the Builder or Scout has read that
chapter and written the spacing, the offset from the runway edge and the page into this ticket. Whether KDFW's signs follow
the standard is unchecked; say "standard layout", not "KDFW's signs", unless a survey says so.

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

## Out of scope
Taxiway and hold-short signs, mandatory instruction signs, any speech/callout ("1,000 remaining": a later ticket).

## Scout note (2026-12-01)
Second search, still no primary read (faa.gov and the AOPA-hosted AC 150/5340-18C PDF are 403 or unreadable binary to
the fetch tool). A search summary of 18E/18H, NOT verified against the PDF, says: signs go along the side(s) of the
runway in 1,000 ft steps, white numeral on black; when the length is not a multiple of 1,000 ft the end signs move
outward by half the excess (6,500 ft: first sign 1,250 ft from each end); one side only → the left as seen from the
most-used direction; offset by sign size (about 10-20 ft up to 35-60 ft from the edge, a table in chapter 6). Do not
build from this summary: read the chapter (§2, §6 table, §8) first, then promote.
