---
id: 0261
title: Touch-and-go: after a pattern landing, KEEP ROLLING coaches the takeoff and the next circuit
status: ready
priority: P1
size: M
lens: player-feel
created: 2026-12-24
pr:
---

## Why
Pattern work is how pilots actually learn to land: fly the circuit, touch down, add power and go again, ten times in an hour.
The game has the circuit (0048, 0187) and a KEEP ROLLING button on the results card (`btnKeepRolling` in `main.js`, `resumeFromResults`),
but after it the player is alone on the runway: no "flaps up, full power", no rotate call, no coaching of the next downwind, so the
loop that makes a landing fun to repeat never closes. Neither the FAA Airplane Flying Handbook nor the ACS spells out a
touch-and-go sequence (https://en.wikipedia.org/wiki/Touch-and-go_landing; instructors' common order, e.g.
https://www.boldmethod.com/learn-to-fly/maneuvers/touch-and-go-landing-how-to-fly/ : let the nose settle, flaps up, trim to takeoff, then full power, so the order
is the Cessna POH's (Sec. 4 normal takeoff: flaps up for a normal takeoff, rotate at 55 KIAS). Say in the PR that the order is POH plus instructor practice, not an FAA-mandated list.

## What
Only for the two pattern missions (`pattern_kads_16`, `pattern_entry_kads`, `pattern: true` in `src/missions.js`), Cessna, Pilot and Learner:
- The results card's KEEP ROLLING button reads TOUCH AND GO for them when the landing was a clean touchdown (not a bounce, not a crash).
- After it, the coach (`src/coach.js`, text in `pattern.js`'s `PT_TEXT` style, captions already supported) says in order: "flaps up", "full power", "rotate at 55", "positive rate, gear stays down" (fixed gear: skip the gear line), and at the pattern altitude hands back to the existing downwind/base/final coaching for the next circuit.
- Each circuit's landing is graded and its card shown as today; the best grade per mission still counts. A counter "Circuit 2" shows on the card header.
Kid: unchanged (the plane flies the circuit already; no touch-and-go).

## Acceptance criteria
- [ ] After a graded landing on `pattern_kads_16`, the button says TOUCH AND GO; pressing it frees the airplane, the coach speaks the four lines at the right moments (flaps still down, then after flaps up, then at 55 KIAS), then returns to downwind coaching once the climb passes ~500 ft AGL
- [ ] A second landing is graded and gets its own card, "Circuit 2"; the stored best is the better of the two
- [ ] A bounced or crashed landing keeps the current button text and behaviour
- [ ] Works at 390x844 touch and 1280x720 keyboard; no new network hosts; boot JS budget unchanged (the new text lives in a lazy chunk)

## Test plan
Unit: the sequencer in a new pure helper (state, speed, flaps -> which line, once each). e2e: scripted Learner circuit via `openaeroDebug`, press the button, assert the coach lines and `circuit === 2` on the next card.

## Out of scope
Stop-and-go, a runway-occupied traffic model, other airports' patterns, Kid.
