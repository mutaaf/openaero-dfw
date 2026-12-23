---
id: 0263
title: Rejected landing drill (go around from the flare, after a balloon)
status: ready
priority: P2
size: M
lens: content
created: 2026-12-23
pr:
---

## Why
The existing go-around drill (goAround.js) starts at a 500 ft gate. The harder, more common real case is a balloon or bounce
in the flare: full power, pitch to the climb attitude, flaps up a notch, then climb (FAA-H-8083-3C ch. 9 "Balked Landing";
ACS lists delayed recognition of the need to go around as a key risk; SKYbrary: https://skybrary.aero/articles/rejected-landings).
landing.js already drops a landing as a go-around past 50 ft, so the sim knows when it happens but never teaches it.

## What
New mission `kads_16_rejected_landing`: the C172 spawns 20 ft over Addison 16's threshold at 65 KIAS, flaps 30 and, once the
player starts flying, the sim applies a sudden 8 kt lift gust (a balloon) and the coach says "Go around". New lazy chunk
reusing goAround.js's state machine where it can: graded on the time to full power, the pitch held ≤ 10° until Vy-ish speed,
flaps stepped up, positive rate at 200 ft AGL; landing anyway caps D. Kid gets a hands-off recovery.

## Acceptance criteria
- [ ] Mission in the Drills group; the balloon cue fires once, 1 s after the player starts flying.
- [ ] Grade names reaction time, pitch and the flap step; a stall or settling back on the runway fails (D).
- [ ] Kid completes it hands-off.
- [ ] 390x844 and 1280x720 pass; no console errors.

## Test plan
tests/flight/rejectedLanding.test.js (POH-style recovery = A/B; no power change = D; Kid = pass); unit test for the grade;
e2e spec loads the mission and shows the card.

## Out of scope
The 737 and F-16; instrument missed approaches.
