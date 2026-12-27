---
id: 0261
title: "Land where the tower would": a runway-in-use pick that follows today's wind at each field
status: ready
priority: P1
size: M
lens: authenticity
created: 2026-12-27
pr:
---

## Why
Real airports run their traffic into the wind. The ATIS (0030) already says so, and when the mission's fixed
runway has a tailwind it admits "Your runway 35C, tailwind 8" (src/atis.js:187-191), which a real ATIS never
does. A player who picks "Live" weather should be able to fly what a pilot would: the runway a controller would
have in use today. The convention: the runway with the most
headwind component, unless noise or flow rules say otherwise (DFW runs north or south flow as a block). Source
for the rule of thumb: FAA Aeronautical Information Manual, para 4-3-1 "Airport Operations" (https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap4_section_3.html).

## What
A "Runway in use" entry at the top of each airport's mission group on the start screen (Live weather only; with
a fixed scenario it uses the scenario wind). `pickRunwayInUse(airport, wind)` in a new pure module picks the
runway end with the largest headwind component; at KDFW it chooses a flow (all north or all south ends by the
sum of the headwinds) and then the end of the five parallel strips nearest the ILS main runway (35C/17C). It
starts the same 4 NM final the existing missions use, and the ATIS says "Landing runway X" with no tailwind line.
Touches missions.js, a new `runwayInUse.js`, the menu list, atis.js (no code change expected).

## Acceptance criteria
- [ ] Unit test: for each airport, winds from 0 to 359 in 10° steps and 5 and 15 kt, the pick has the maximum headwind component of all ends (ties go to the longest runway), and at KDFW is always one flow direction.
- [ ] Calm wind: the pick is each field's longest runway.
- [ ] With the pick the ATIS never prints a tailwind line.
- [ ] The entry appears at 390x844 and 1280x720 without overlapping the list; it launches with Fly.
- [ ] No frame-time regression (e2e perf probe within budget).

## Test plan
`tests/unit/runwayInUse.test.js` (the sweep above); one e2e that opens the menu with a mocked METAR (wind 180° 12 kt at KDFW), picks the entry, and asserts the active runway end is a south-flow end.

## Out of scope
Noise-abatement flows, runway closures, departure runway choice, multiple-airport traffic.
