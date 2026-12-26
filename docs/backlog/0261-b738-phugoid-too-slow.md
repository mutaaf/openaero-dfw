---
id: 0261
title: 737-800 phugoid period is 1.9-2.0x Lanchester's, too slow for a jet
status: proposed
priority: P2
size: M
lens: authenticity
created: 2026-12-26
pr:
---

## Why
Validator card `tests/flight/b738Phugoid.test.js` (Lanchester T = pi*sqrt(2)*V/g; Etkin & Reid,
Dynamics of Flight, phugoid approximation: the period is nearly independent of drag). Flown 10 kt
fast, stick neutral, 3,000 m, clean, trim and power untouched, measured 2026-12-26 with
flightModel.js: 220 KIAS 96.0 s vs 51.3 s (1.87x); 250 KIAS 112.5 s vs 58.3 s (1.93x); 280 KIAS
130.0 s vs 65.3 s (1.99x). Theory puts a stick-fixed jet at 1.0-1.4x, so the 737 bobs about half
as fast as it should in speed/height exchange, which makes pitch-for-speed feel sluggish and
slow to settle. (The C172S passes at 1.0-1.6x, ticket 0102.)

## What
Find why the 737's pitch stiffness / lift-curve slope gives a long phugoid (compare the C172's
`pitchAuthority` fix in 0102), then correct it without moving the existing 737 cards.

## Acceptance criteria
- [ ] The three `KNOWN GAP (0261)` cards promoted from `it.fails` to `it` and passing
- [ ] No other tests/flight card regresses

## Test plan
`npm test -- tests/flight/b738Phugoid.test.js` and the full flight suite.

## Out of scope
Phugoid damping (not asserted).
