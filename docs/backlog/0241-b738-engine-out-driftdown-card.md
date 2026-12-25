---
id: 0241
title: 737 one engine out at max continuous thrust drifts down to a cited level-off altitude (find the Boeing table first)
status: dropped
priority: P2
size: M
lens: authenticity
created: 2026-12-02
pr:
---

## Why
Every 737 card so far flies two engines (cruise, ceiling, climb, descent) or an engine out in the first
minutes after takeoff (0168's second segment). Nothing checks the en-route case: one engine failed at
cruise, the jet drifts down to the altitude where one engine's max continuous thrust holds level. It is the
single-engine ceiling that every transport pilot learns, and the model's thrust lapse (0116) is already
cited, so the answer is checkable. A first web search (2026-12-02) found only forum figures (PPRuNe: "about FL240 upwards at ~60 t",
low reliability) and Boeing's engine-out airport document (https://www.boeing.com/resources/boeingdotcom/commercial/airports/faqs/oei.pdf),
unread. No official level-off table is in hand, so this stays `proposed` until the Builder or Scout finds one.

## What
Find a primary number: the 737-800's one-engine-inoperative level-off (net or gross) altitude at a stated
weight and ISA, from Boeing (the OEI document above, an FCOM/QRH "Engine Inoperative" performance table, an ACAP) or an
EASA/regulator document. If one is read in full, add a card to tests/flight/b738.test.js (65 t, ISA, one
engine at max continuous thrust, drifting down from FL350 at the table's speed; the level-off within the table's tolerance),
and, if it misses, an `it.fails` gap with its own ticket. If no primary figure exists, drop this ticket with that reason.

## Acceptance criteria
- [ ] A cited figure (document, page) is written in the card's comment, read in full
- [ ] The card passes, or is a KNOWN GAP accepted by `scripts/check-gaps.mjs`
- [ ] `npm run check:fast` is green

## Test plan
The new card in tests/flight/b738.test.js, flown headless with the engine-out switch the `rto`/second-segment cards already use.

## Out of scope
Fuel burn, oxygen, terrain clearance rules, a drift-down mission.

## Dropped (Scout, 2026-12-25)
A second search found only PPRuNe/Scribd forum figures, an AeroSafety World article that gives the concept (gross vs net level-off, 1.1/1.4/1.6% margins) and no number, and Boeing's OEI FAQ, which says only the manufacturer or operator can run the analysis. No primary 737-800 level-off table is public, so no card can be cited. Reopen only with a primary table in hand.
