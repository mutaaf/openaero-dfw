---
id: 0262
title: GPWS "Bank angle, bank angle" when a Pilot-level jet banks past the real thresholds
status: ready
priority: P2
size: S
lens: authenticity
created: 2026-12-29
pr:
---

## Why
The voice GPWS has "sink rate", "pull up", "too low" and the retard call, but no Mode 6 bank angle
alert, one of the most familiar calls in a real airliner and the one a player rolling a 737 over at
low height should hear. Source: Honeywell MK V/VII EGPWS pilot guide (Mode 6): the advisory
"BANK ANGLE, BANK ANGLE" at 35, 40 and 45 degrees of bank above 150 ft radio altitude for air
transport aircraft; it is repeated only when the roll angle grows another 20% over the last call, and the bank
must fall below 30 before it re-arms. Excerpts:
https://skybrary.aero/sites/default/files/bookshelf/3365.pdf and
https://antena.fe.uni-lj.si/literatura/Razno/Avionika/radar/EGPWS.pdf . The sources disagree on the
basic limits below 130 ft; read the guide first and write the chosen rule (and any simplification) into
the module header and the results card's footnote.

## What
A pure `bankAngleCall(state, bankDeg, raFt, dt)` beside the other GPWS state machines (audio.js / captions.js
callout path): fires "Bank angle, bank angle" once per threshold crossing as above, only on the 737 and F-16,
Pilot assist only, not in the replay, not on the ground, not in drills where a steep bank is the task
(steep turns, turns around a point, upset). Caption through `captions.js` like the other calls.

## Acceptance criteria
- [ ] 737 banked 36° at 1,000 ft RA says it once; 41° again; the same bank held does not repeat
- [ ] After the bank drops under 30° and returns past 35°, it calls again
- [ ] Silent under 150 ft RA unless the module header states the basic limits, on Kid/Learner, in the replay
      and in the steep-turn / upset / around-point drills
- [ ] Caption appears; nothing speaks when sound is off

## Test plan
`tests/unit/bankAngleCall.test.js` for the state machine (thresholds, 20% rule, re-arm, drill/assist
gates); no new flight card needed (it reads state only).

## Out of scope
Other Mode 6 calls, the Cessna (no GPWS), changing any assist cap.
