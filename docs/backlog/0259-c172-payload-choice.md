---
id: 0259
title: "Load the Cessna: one pilot or four aboard changes the stall speed, climb and takeoff roll, as the POH says"
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-12-20
pr:
---

## Why
The Cessna always flies at one weight (`massKg` 1,150 in `src/aircraft.js`). A real pilot's first lesson in performance
is that weight moves everything: the stall speed rises with the square root of the weight (FAA Pilot's Handbook of
Aeronautical Knowledge, FAA-H-8083-25B, ch. 11 "Aircraft Performance"; https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak),
and the 172S POH (Sec. 5, https://www.befa.org/wp-content/uploads/2019/12/POH-Cessna-172S.pdf) prints its tables at a
stated weight. A kid flies solo and light; a pilot who picks "four aboard, full fuel" should feel a heavier, slower-
climbing, longer-rolling airplane. The game already has fuel burn (0162) and the cards to check the result.

## What
A "Load" choice on the start screen for the Cessna (Light: pilot + half fuel; Normal: today's weight; Full: four
aboard, full tanks, at or under the POH's 2,550 lb max ramp weight), remembered in prefs (0022). The chosen mass feeds
`src/aircraft.js` / the sim's mass through one small pure helper `src/payload.js` (mass from the three stated loads);
nothing else in the flight model changes (the lift, thrust and drag laws already take the mass). The HUD/briefing shows
the gross weight in lb. Kid always flies Normal. Never changes the 737 or F-16.

## Acceptance criteria
- [ ] Light, Normal and Full give a gross weight in lb that is cited (empty weight + stated occupants and fuel) and
      never exceeds 2,550 lb.
- [ ] Headless: the 1g stall speed at Full is within 2% of Normal's times sqrt(W_full / W_normal).
- [ ] Headless: the Full takeoff ground roll to rotate is longer than Normal's, and the sea-level climb rate lower, by
      amounts the POH's weight corrections allow (cite the POH note or PHAK rule used).
- [ ] Existing C172 cards (at the POH's own 2,550 lb basis) still pass unchanged.
- [ ] Works at 390x844 touch and 1280x720.

## Test plan
tests/unit/payload.test.js (masses, the 2,550 lb cap, prefs round trip); a new card in tests/flight/c172.test.js for
the stall-speed scaling and the longer roll. e2e: the Load choice shows and sticks.

## Out of scope
Centre-of-gravity limits and a W&B envelope; passengers visible in the cockpit; fuel quantity at start (0162 owns it).
