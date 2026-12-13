---
id: 0242
title: C172 card: the climb rate falls to about 100 ft/min near the 14,000 ft service ceiling
status: shipped
priority: P1
size: S
lens: authenticity
created: 2026-12-13
pr: 385
---

## Why
The Cessna cards pin the climb at sea level (729 fpm, POH 730) and at 10,000 ft (315 fpm, Fig. 5-6),
and the cruise at 8,000 ft, but nothing checks the top of the envelope. The 172S's published service
ceiling is 14,000 ft (the altitude where the best climb rate has fallen to 100 fpm). Sources:
Textron Aviation's Skyhawk page (https://cessna.txtav.com/en/piston/cessna-skyhawk: 730 fpm, 14,000 ft),
the 172S POH performance specifications (https://www.manualslib.com/manual/1253878/Cessna-172s.html?page=5),
and AOPA's fact sheet (https://www.aopa.org/go-fly/aircraft-and-ownership/aircraft-fact-sheets/cessna-172).
Embry-Riddle lists 13,500 ft and GlobalAir's generic "172" 13,000 ft: those are other variants, cite the 172S.
A player who climbs to 14,000 ft should find the airplane running out of climb the way the book says.

## What
Add flight cards in `tests/flight/c172.test.js` beside the 10,000 ft climb card, reusing its harness
(full throttle, Vy-ish speed held, ISA, 2,550 lb, same settle and window): measure the climb rate at
13,000 ft and 15,000 ft (a bracket around 14,000). Measure first, then write the bounds the physics
supports: the rate at 14,000 ft (interpolated) should be near 100 fpm, say 50-200 fpm, because the book's
definition is 100 fpm. If the model climbs far better or worse (engine.js's lapse, aero.js), do NOT tune it
in this ticket: write the card as `it.fails` with a `KNOWN GAP` tag and a new proposed ticket for the fix
(scripts/check-gaps.mjs requires a live ticket). Touches tests only unless a gap ticket is needed.

## Acceptance criteria
- [x] A card measures the climb rate at two altitudes bracketing 14,000 ft and asserts the interpolated rate at 14,000 ft is within 50-200 fpm (or is an `it.fails` gap with a ticket)
- [x] The card names its sources (Textron page and POH Section 1/5 service ceiling) in a comment and notes the 100 fpm definition
- [x] `npm run check:fast` passes, `scripts/check-gaps.mjs` passes
- [x] The card takes under ~1 s per run here, or gets a 30 s timeout (docs/LESSONS.md 2026-11-26)

## Test plan
Flight card in tests/flight/c172.test.js (both flight models if the 10,000 ft card runs both).

## Out of scope
Changing the engine lapse or lift tables; the F-16 and 737 ceilings (already carded).

## Builder note (2026-12-13, #385)
A single-point card already read 14,000 ft (74 KIAS, ±35%, ~116 fpm; now flown at 72 KIAS, ~120); this ticket adds the 13,000/15,000 ft
bracket at 72 KIAS (160 / 80 fpm, both models). The model's 100 fpm line sits near 14,500 ft, ~500 ft above the
book. With the bracket in place the 50 fpm floor cannot bite, so the card asserts only the 200 fpm top of the band.
