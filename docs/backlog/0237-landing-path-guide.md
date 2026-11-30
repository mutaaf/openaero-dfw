---
id: 0237
title: Landing path guide: a chain of faint gates along the 3° path for Kid and Learner
status: ready
priority: P1
size: M
lens: player-feel
created: 2026-11-30
pr:
---

## Why
Landing is the hardest thing a new player does. Microsoft Flight Simulator ships a "landing path guide" as an assist
for exactly this (https://en.wikipedia.org/wiki/Microsoft_Flight_Simulator_(2020_video_game), assist options), and
player reports name the landing as the hurdle where beginners quit
(https://www.thrustmaster.com/en-us/news/getting-started-how-to-land-on-microsoft-flight-simulator-2024/). Today the
game shows a PAPI, a velocity vector and coach words, but nothing in the world marks where the airplane should be. A
line of gates you fly through teaches the shape of a stabilized final without a word. No 3D path guide exists in
`src/` (the 3° path is only used by the PAPI, the coach and the ILS).

## What
For Kid and Learner on a mission with a runway target (finals, flare, pattern, short-field), draw 12-16 faint
translucent rectangles (or rings) along the 3° path from 4 NM (or the spawn) down to the touchdown zone, aligned
to the runway heading, each 60 m wide and 30 m tall, the nearest ahead brightening as you approach and a gate you
fly through turning green. Pilot assist level and the Fly missions without a runway get none. Reuse the lights
chunk's lazy load (runwayLights.js) so boot JS does not grow; materials are plain MeshBasicMaterial, depthWrite
off, one InstancedMesh. A toggle in Options ("Path guide") remembers its choice (prefs.js), default on for Kid and
Learner.

## Acceptance criteria
- [ ] On the KDFW 35C 4 NM final at Learner, a unit test places the gates on the 3° line (height = distance × tan 3° ± 0.5 m) over the runway's true threshold
- [ ] A gate flown through is marked passed (test on a fake track)
- [ ] Pilot level and takeoff missions show none; the Options toggle turns it off and the choice is kept
- [ ] Gates fade out within 150 m of the camera so they never fill the windscreen
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; boot JS stays within budget (AGENTS.md invariant)
- [ ] No frame-time regression (e2e perf probe within budget)

## Test plan
Unit: gate placement and pass detection (new `tests/pathGuide.test.js`). E2E (desktop and phone): load the 4 NM
final at Learner, assert the guide's debug state lists the gates and the first is ahead; at Pilot it is empty.
First-timer panel: check on the default camera that the gates read as a path, not clutter.

## Out of scope
Curved (ILS/RNAV) paths, taxi guides, a guide for the pattern's legs.
