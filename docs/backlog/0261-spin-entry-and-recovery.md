---
id: 0261
title: "A held, cross-controlled stall can drop into a spin, and PARE gets you out"
status: proposed
priority: P2
size: L
lens: authenticity
created: 2026-12-20
pr:
---

## Why
`src/pitchBreak.js` says plainly that spins, sideslip and the rotary derivatives are outside the model: a Pilot who
holds full back stick and full rudder just stalls and mushes. The FAA Airplane Flying Handbook (FAA-H-8083-3C, spin
chapter: entry, incipient, developed, recovery) teaches the PARE recovery (power idle, ailerons neutral, full opposite
rudder, elevator forward; the manufacturer's procedure first); the cross-control stall (0258) is the usual real path in.
Secondary read: https://skybrary.aero/articles/spin-recovery (PARE from NACA work, 1930s).

## What
Held until a source is read in full: the aerodynamics of autorotation (rotary-balance yaw and roll moment vs. alpha
and rotation rate for a light single, from NASA spin-tunnel / Langley reports on typical general-aviation configurations,
the report pitchBreak.js already cites is the place to start) so an incipient spin starts only past the stall with
sustained rudder and aileron cross-control, never from a coordinated or Kid/Learner-assisted stall. Then a "Spin
recovery" drill teaching PARE, graded on turns to recover and altitude lost.

## Acceptance criteria
- [ ] The rotation rate and altitude loss per turn of the incipient spin are cited, and a flight card compares them.
- [ ] Coordinated stall recoveries and every existing card are unchanged.
- [ ] PARE (rudder before elevator) recovers within the cited turns; the wrong order takes longer.

## Test plan
tests/flight/spin.test.js (cards with a cited source, known gaps as `it.fails` with this ticket tag).

## Out of scope
Flat spins, inverted spins, spin entry on Kid or Learner, the 737 and F-16.
