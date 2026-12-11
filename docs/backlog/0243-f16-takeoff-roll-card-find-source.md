---
id: 0243
title: F-16 takeoff roll and lift-off speed card (find the primary chart first)
status: proposed
priority: P2
size: M
lens: authenticity
created: 2026-12-11
pr:
---

## Why
`tests/flight/f16.test.js` says there is no takeoff card because 0155's search found only forum figures. The
F-16 is the only airplane with no takeoff-roll check at all (the C172 and 737 each have several), and the
operator's focus asks for 737 and F-16 cards with cited data. Leads from a 2026-12-11 search, none read in full:
- DTIC AD1115042 (https://apps.dtic.mil/sti/pdfs/AD1115042.pdf): snippet shows "Ground Roll Distance" and
  "Airspeed at Mainwheel Liftoff" entries; unconfirmed that it is the F-16 or a stated weight/thrust.
- AFMAN 11-2F-16 Vol 3 para 3.6.6 (afterburner takeoff rule when the military-power roll exceeds half the
  runway): the chart's method, not its numbers.
- NASA NTRS 19740022318 (https://ntrs.nasa.gov/api/citations/19740022318/downloads/19740022318.pdf), unread.

## What
Read those (or any primary DTIC/NASA/USAF source) in full. If one gives a ground roll or lift-off speed at a
stated weight, altitude and thrust, add a card to `tests/flight/f16.test.js` flown headless (afterburner, clean or
the stated stores, 12 t, sea level ISA) within the source's tolerance, or an `it.fails` KNOWN GAP with its own
ticket if the model misses. If none exists, drop this ticket with that reason.

## Acceptance criteria
- [ ] A document and page are quoted in the card's comment, read in full (not a snippet)
- [ ] The card passes, or is a KNOWN GAP accepted by `scripts/check-gaps.mjs`
- [ ] `npm run check:fast` is green

## Test plan
The new card, run by `npm run check:fast` (tests/flight).

## Out of scope
A takeoff mission, drag chute, carrier launch, external stores.
