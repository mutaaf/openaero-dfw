---
id: 0245
title: Eights on pylons: hold the pylon on the wingtip at the pivotal altitude, graded on how far it slips
status: ready
priority: P2
size: M
lens: content
created: 2026-12-05
pr:
---

## Why
Turns around a point (0211), S-turns (0224) and the rectangular course (0223) taught wind drift with one
reference. Eights on pylons is the commercial-pilot step: fly a figure eight around two ground points at the
pivotal altitude, where the pylon stays fixed against the wingtip, so the player *sees* the altitude/groundspeed
link (pivotal altitude in ft is about groundspeed in kt squared / 11.3). It is a ground-reference lesson with
a checkable physical answer, and the game's real satellite ground makes the pylons visible. Source: FAA Airplane
Flying Handbook (FAA-H-8083-3C) ch. 7 "Ground Reference Maneuvers", pp. 7-14 to 7-18 (index at
https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/airplane_handbook/21_afh_index.pdf,
chapter at .../08_afh_ch7.pdf); background https://en.wikipedia.org/wiki/Eights_on_pylons. The Builder reads the
chapter for the entry, the bank and the pivotal-altitude formula before coding; do not trust this paragraph over it.

## What
A Cessna mission near Alliance (reuse the aroundPoint.js scaffolding and its lit poles): two poles ~0.6 NM
apart, a 10-12 kt scenario wind (labelled SCENARIO WX, as 0211 does). The HUD shows the pivotal altitude for the
current groundspeed (`gs² / 11.3` ft AGL) and an up/down cue; the grade is the pylon's slip: the angle between the
wingtip line of sight and the pole, sampled through each turn (spread bands are the game's, say so on the card).
Lazy drill module like src/aroundPoint.js; missions.js row; results card text. Cessna only.

## Acceptance criteria
- [ ] Two poles are drawn at the stated coordinates; the HUD pivotal altitude equals gs²/11.3 within 1 ft.
- [ ] A scripted pilot that flies the pivotal altitude and changes it with groundspeed grades A/B; one that holds
      a fixed 1,000 ft grades D (the pole slips ahead then behind) (tests/flight).
- [ ] Works at 390x844 and 1280x720; the pole stays visible from the cockpit camera (AFH 7-7: keep the reference
      in view), lazy chunk, boot budget unchanged.

## Test plan
tests/flight: the two pilots over a 12 kt wind from four directions. e2e: the mission starts, the cue and the card
render at both viewports.

## Out of scope
Steep spiral (0246), the 737 and F-16, a live-METAR wind.
