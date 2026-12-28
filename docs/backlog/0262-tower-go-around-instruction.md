---
id: 0262
title: "Tower says \"go around\": a jet crossing the runway on short final"
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-12-28
pr:
---

## Why
Real pilots practise the go-around that is ordered, not self-initiated: the tower sees the runway
occupied and says "go around". The game has a go-around drill (`goAround.js`), a landing clearance
(spoken and captioned) and ambient traffic, but every go-around is the player's own call. Reference:
FAA JO 7110.65 (Air Traffic Control), tower chapter on runway separation and "go around"
instructions (https://www.faa.gov/air_traffic/publications/atpubs/atc_html/); the Builder cites the
exact paragraph after reading it, and AIM 5-4-21 for the pilot's side (https://www.faa.gov/air_traffic/publications/atpubs/aim_html/).

## What
A 737 mission on a 3 NM final to KDFW 35C where, at ~300 ft AGL, the tower's spoken and captioned
"go around" is triggered and a static ground vehicle or jet is shown on the runway (reuse
`traffic.js` drawing, no new asset). Completing = full power, positive rate to 500 ft AGL within the
existing go-around state machine; landing anyway caps D. Kid gets the same callout and its guide
flies the missed approach.

## Acceptance criteria
- [ ] The instruction fires once, at a fixed height, spoken and captioned like the landing clearance
- [ ] Complete go-around grades through `goAround.js`; landing anyway is capped D with the reason named
- [ ] Speech stays silent in e2e (fixtures stub it); works at 390x844 and 1280x720

## Test plan
Flight card flying the instruction and the climb-out; e2e starts the mission and asserts the caption.

## Out of scope
Real ATC phraseology beyond one call, other runways, a runway incursion model.
