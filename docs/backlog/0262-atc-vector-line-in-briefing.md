---
id: 0262
title: "Tower-style clearance line on the ILS missions, in the IPH's own phraseology"
status: proposed
priority: P2
size: S
lens: content
created: 2027-01-01
pr:
---

## Why
The FAA's IPH (FAA-H-8083-16B ch. 4, p. 4-53) gives the standard vector-and-clearance line: "...four miles from
LIMAA, turn right heading three four zero, maintain two thousand until established on the localizer, cleared ILS
runway three six approach." Once 0222 ships, its mission can open with that line, spoken by the existing tower
voice (0145/0013), so a kid hears what a pilot hears and learns the three parts: heading, altitude to hold,
clearance. Proposed until 0222 has merged (the mission it decorates).

## What
A pure `clearanceLine({ heading, altFt, rwy, fixName })` in `src/atc.js` (or the existing tower module), spoken and
captioned at the start of `kdfw_35c_ils_intercept`. Numbers are read digit by digit ("three four zero").

## Acceptance criteria
- [ ] Unit test: heading 320, 2,500 ft, runway 35C yields the phrase with digit-by-digit numbers
- [ ] Caption shows at 390x844 and 1280x720 without covering the attitude/horizon (0130/0137)
- [ ] Muted/voice-off: caption only, no console error

## Test plan
tests/unit/clearanceLine.test.js; an e2e that starts the mission and reads the caption.

## Out of scope
Real ATC dialogue, readback recognition, other airports.
