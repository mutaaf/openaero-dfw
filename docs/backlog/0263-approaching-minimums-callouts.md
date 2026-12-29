---
id: 0263
title: "Approaching minimums" and "Minimums" callouts on the ILS missions
status: ready
priority: P2
size: S
lens: authenticity
created: 2026-12-29
pr:
---

## Why
Pillar 4 asks for voice GPWS callouts "with the real cadence". The game calls the altitudes down to
the flare but never the decision height: on a real ILS the pilot hears "approaching minimums" and then
"minimums" and must decide land or go around, which is the heart of a CAT I approach and exactly the
moment the go-around drill (0047) teaches. Source: the EGPWS Mode 6 callout tables in Honeywell's pilot
guide (https://skybrary.aero/sites/default/files/bookshelf/3365.pdf): "approaching minimums" a margin above
the set decision altitude and "minimums" at it; the sources disagree on the margin (80 or 100 ft), so
the Builder reads the table and records the number as the game's choice. CAT I decision height is 200 ft
above the touchdown zone (14 CFR 91.175, https://www.ecfr.gov/current/title-14/part-91/section-91.175).

## What
On the 737 ILS missions (the ones with the ILS needles) at DFW, a pure `minimumsCall` state machine
(next to the 2,500 / 1,000 / 500 radio calls in `src/audio.js`, captions in `src/captions.js`) says
"Approaching minimums" then "Minimums" once each per approach at DH 200 ft RA above the runway (RA
used, a simplification, stated). Silent on the Cessna, the F-16, Kid and Learner, in the replay, drills,
after a go-around call and when the gear is up. The results card has no new text.

## Acceptance criteria
- [ ] A 737 ILS final calls each phrase once, in order, at the heights the module header states
- [ ] A go-around above the minimums, or an approach re-flown after a reset, re-arms it; no repeat in one descent
- [ ] Caption shown; silent with sound off; not on the listed exclusions
- [ ] Existing radio-altitude calls unchanged (their e2e still passes)

## Test plan
`tests/unit/minimumsCall.test.js` for the state machine (descent through both heights, bounce above, re-arm
after a climb above DH + margin + 100 ft, exclusions); extend the callouts e2e with one assertion.

## Out of scope
RNAV/LPV minima, a setting for the player's own DH, CAT II/III, other callouts.
