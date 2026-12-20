---
id: 0258
title: "Base-to-final overshoot: the coach names the skidding turn and the cross-controlled stall it invites"
status: shipped
priority: P2
size: S
lens: content
created: 2026-12-19
pr: 420
---

## Why
Overshooting the final approach course in a crosswind and then tightening the turn with rudder, "skidding" the nose around,
is a classic low-altitude loss-of-control path. The FAA Airplane Flying Handbook (FAA-H-8083-3, ch. 8-9 "Base leg" and
"Final approach", and the stall chapter's cross-control stall) teaches the right answer: roll out, go around or fly back
to the course with a coordinated turn, never add bottom rudder. The game already coaches the pattern (0048, 0187) and
models sideslip side force (0081) and the accelerated stall (0067), but a pilot who overshoots hears only the generic
"line up" words. One specific, correct sentence at the right moment is what a student pilot's instructor says.

## What
In `src/coach.js` (and its word table), when the Cessna is below 1,000 ft AGL on base or final in a turn, past the
extended centreline by a stated margin, with bank above a stated angle and the slip ball out by a stated amount
(the pure test lives in a new small `src/overshoot.js`): say once per approach "Overshot: coordinate the turn, don't
skid it", and under a stated stall margin at that bank say "Too slow in the turn: level the wings, then go around".
Silent for Kid when the autopilot-assisted guide already holds the track.

## Acceptance criteria
- [x] A scripted 25 kt crosswind base-to-final overshoot at 700 ft AGL, 35° bank, ball out, triggers the first line once.
- [x] A coordinated overshoot recovery (ball centred) triggers nothing extra.
- [x] The second line fires only inside the stated stall margin; both lines are captioned (0117) and spoken.
- [x] No coach line is added for the 737, the F-16, or any flight above 1,000 ft AGL.

## Test plan
tests/unit/overshoot.test.js (pure predicate edges, once-per-approach latch); a headless sim in tests/flight/ drives
the overshoot and asserts the coach word; e2e unchanged.
