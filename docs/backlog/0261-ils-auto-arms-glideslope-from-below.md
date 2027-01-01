---
id: 0261
title: "ILS AUTO arms the glideslope only from below: no diving to catch it from above"
status: ready
priority: P2
size: S
lens: authenticity
created: 2027-01-01
pr:
---

## Why
The FAA Instrument Procedures Handbook (FAA-H-8083-16B ch. 4, p. 4-35/4-36,
https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/instrument_procedures_handbook/FAA-H-8083-16B_Chapter_4.pdf)
teaches that the autopilot's approach mode stays in altitude hold with the glideslope armed, so the aircraft
"captures the glideslope from below and ... a false glideslope is not being tracked". The game's `ILS AUTO` button
should behave the same way and say so, because 0222 (the intercept lesson) grades exactly this.

## What
First read `src/autopilot.js` and `main.js` (`glidepathGammaDeg`, the ILS AUTO coupling) and write in a Builder
note what ILS AUTO does today when pressed above the path. If it already holds altitude until the path comes up to the
aircraft, mark this ticket `shipped` with the test that proves it. If not: above the path it holds the current
altitude (LOC tracked), the HUD/coach says "Glideslope armed" and, at the dot-zero crossing from below, it captures
and says "Glideslope captured". Below the path it does the same. Touches `src/autopilot.js`, `src/main.js`, the coach line
table. No new model, no new host.

## Acceptance criteria
- [ ] Pressed 1.5 dots above the path on the 737 final, the autopilot keeps altitude (within 50 ft) until the path
      reaches it, then tracks the path (within 1 dot) to 500 ft
- [ ] The coach says armed, then captured, once each; Kid's guide behaves the same
- [ ] Stabilized-approach e2e and tests/flight/apGlideslope.test.js unchanged and green
- [ ] Works at 390x844 touch and 1280x720 keyboard

## Test plan
tests/flight/apGlideslope.test.js (or a sibling): a 737 spawned 1.5 dots high at 8 NM, ILS AUTO on, flown headless:
altitude held, then captured. e2e: the two coach lines appear in order with no console error.

## Out of scope
Localizer intercept geometry (0222), VNAV, a false-glideslope failure (a "false GS" at 6 deg).
