---
id: 0240
title: On a phone's first visit the recommended first flight is fully visible on the start screen, not pushed below Today's flight
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-02
pr: 361
---

## Why
Seen playing the build at 390x844 (headless Chromium, first visit, empty storage): the start screen stacks
the three choices, the When? row, the How-to-fly box, a player-guide link and then 0237's "Today's flight"
card, so the "Recommended first flight" card is cut off at the bottom edge by the Fly bar with only its
first line showing. Fly is already armed with that mission, so a kid can tap Fly, but a first-timer cannot
see what they are about to fly or that a recommendation exists. The vision is a first-timer on a stabilized
final in 30 seconds; the screen should show them the flight, not a link to the player guide.
The first screenful on a phone matters most (pillar 1, "flyable on any device").

## What
On a touch-only portrait screen (`(hover: none) and (pointer: coarse)` and width < 500), when no personal
best is stored, fold the "How to fly" box and the player-guide link into one collapsed line and let
Today's flight (src/dailyRow.js, which holds its space from first paint: keep that) shrink to its title row (the
`btnDailyChip` pattern) until tapped, so the recommended first-flight card is wholly inside the viewport above
the Fly bar. Desktop and returning players keep today's layout. Touches index.html classes, src/dailyRow.js,
the start-screen CSS. Do not move the list under a tap after first paint (docs/LESSONS.md, 2026-12-02 row on 0237).

## Acceptance criteria
- [ ] At 390x844, empty storage, the "Recommended first flight" card's whole box is inside the viewport and clear of the Fly bar
- [ ] At 360x640 (smallest phone) its title and first line are visible
- [ ] Today's flight is still reachable in one tap, and flies as before
- [ ] Desktop 1280x720 and a returning player (a stored best) see the current layout
- [ ] Nothing moves under the finger after first paint (the row keeps its height; no layout shift in the e2e)

## Test plan
New e2e in tests/e2e (phone project): load with clean storage, assert the recommended card's `boundingBox()`
bottom is above the Fly bar's top; same at 360x640 for the first line; a second test with a stored best
asserts the old layout; the existing Today's-flight spec still passes.

## Out of scope
Reordering the mission list, redesigning Today's flight, tablet layouts.
