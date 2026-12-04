---
id: 0242
title: Tours count the landmarks you actually flew past, with a "3 of 4" caption and a card line
status: ready
priority: P2
size: M
lens: content
created: 2026-12-04
pr:
---

## Why
The two Tours (Downtown Skyline, AT&T Stadium) spawn the player pointed at one landmark and then end like any
free flight: nothing says whether you got there. The game already has true-coordinate landmarks
(`src/landmarks.js`: Bank of America Plaza, Reunion Tower, Renaissance, Comerica and JPMorgan Chase towers,
the Margaret Hunt Hill Bridge, AT&T Stadium, each with a cited source). A tour that names each landmark as
you pass it and ends with "4 of 5, you missed the bridge" gives a kid a goal and a place to point at, with no
new assets, hosts or physics. Design reference: tours in flight games work by named checkpoints, not scored
grades; keep it a count, not a leaderboard.

## What
In `src/missions.js` give `kind: 'tour'` missions an ordered `stops` list of landmark keys (existing keys only).
A new small module (`src/tourStops.js`, pure, unit-testable) takes the aircraft position each frame and marks a
stop "passed" when the airplane is within 600 m horizontally of the landmark and below 2,500 ft AGL; it shows the
landmark's `name` through the existing caption/coach channel once ("Reunion Tower"), and the results/end state
reports "N of M landmarks". Add a third stop to the Skyline tour (Margaret Hunt Hill Bridge) and a ballpark-side
stop is NOT added (no new coordinates). No score, no new storage beyond the existing per-mission best (best =
most stops).

## Acceptance criteria
- [ ] `tests/unit/tourStops.test.js`: a path through three landmarks marks exactly those three, in any order;
      600 m is inclusive; above 2,500 ft AGL does not count
- [ ] Skyline tour lists at least three existing landmark keys; a bad key fails the unit suite
- [ ] The caption names each stop once, at 390x844 without covering the horizon (follow the 0137 warning-stack rule)
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; no console errors; no frame-time regression

## Test plan
Unit test above; an e2e that starts `downtown_skyline` with the debug hook placing the aircraft over a landmark and
asserts the caption and the "1 of 3" count.

## Out of scope
New landmarks, new aircraft, routes between airports, leaderboards.
