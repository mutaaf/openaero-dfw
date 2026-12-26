---
id: 0262
title: Cessna engine card: static full-throttle rpm in the POH's 2300-2400 band, and never past the 2700 rpm redline
status: ready
priority: P1
size: S
lens: authenticity
created: 2026-12-26
pr:
---

## Why
Every power claim for the Cessna is checked at cruise (Fig. 5-8 rows, 0162), but the engine's two published limits are not.
The 172S POH Section 2, "Powerplant Limitations" (read in full 2026-12-26, https://www.befa.org/wp-content/uploads/2019/12/POH-Cessna-172S.pdf,
p. 2-5): "Maximum Engine Speed: 2700 RPM" and the note "The static RPM range at full throttle is 2300 - 2400 RPM" (the
pre-takeoff run-up check every student makes, brakes held). The model's rpm is derived from the prop table (prop76.xml's Cp(J)
against the IO-360 torque, `engineRpm` in src/engineSound.js); nothing yet says that derivation lands in the real band where the
airplane sits still, or stays under the redline in a dive. A student who watches the tach on the ground at full power should
see a number a real 172 would show.

## What
A flight card in tests/flight/c172.test.js (new `describe`, ticket 0262): (1) at sea level, ISA, aircraft stationary
(`tasKts` 0), full throttle, `engineRpm(1, 0, 1, true)` is within 2300-2400 rpm; (2) the same at DFW's 600 ft and on a hot day
(density altitude 3,000 ft) stays in the band widened by the POH's own note only if the POH says so (it does not: report the
number, assert 2300-2400 at sea level only); (3) a full-throttle 10-second dive from cruise (nose down 15 deg, no power
limit) never reports more than 2700 rpm ×1.02 (the redline plus a 2% allowance for the gauge). If any card misses, mark it
`it.fails('KNOWN GAP (<new ticket>): ...')` with its own ticket (`scripts/check-gaps.mjs` rule) rather than tuning the prop
table without a source; if the miss shows the prop table itself is off, the fix is a separate ticket against 0162's Fig. 5-8
rows, which must stay green. No change to src/ unless a card proves a gap and a cited fix exists.

## Acceptance criteria
- [ ] The two POH figures (2700 max, 2300-2400 static) and page 2-5 are in the card's comment.
- [ ] The static card passes, or is a KNOWN GAP with a ticket accepted by `node scripts/check-gaps.mjs`.
- [ ] The redline card passes, or is a KNOWN GAP likewise.
- [ ] Existing Fig. 5-8 cards (0162) are unchanged and green.
- [ ] `npm run check:fast` is green.

## Test plan
The new cards in tests/flight/c172.test.js, flown or evaluated headless with the existing harness (`airAt`, `engineRpm`, `makeBody`).

## Out of scope
Changing the prop or engine model, the tachometer HUD, oil temperature and pressure limits, magneto and mixture checks.
