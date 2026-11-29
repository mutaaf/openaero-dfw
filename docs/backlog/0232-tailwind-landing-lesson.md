---
id: 0232
title: Tailwind landing lesson at Addison: the same final, a longer float and roll, and the call to go around
status: shipped
priority: P2
size: M
lens: content
created: 2026-11-29
pr: 343
---

## Why
The runway you land on is rarely the one the wind favours. A 10 kt tailwind adds about 20%
to the groundspeed at touchdown and the Cessna POH's landing-distance note 2 says as much:
"increase distances by 10% for each 2 knots tailwind", held at 10 kt, the chart's end
(`shortField.js` already encodes it as `pohRollFt`'s tailwind factor). Nothing in the game
lets a player feel that, or learn that the right answer is sometimes to go around, or land
the other way. FAA-H-8083-3C ch. 9 (Approaches and Landings) covers the tailwind landing and
its longer float and roll: https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook

## What
- A mission `kads_16_tailwind` (Drills group, `tailwind: true`) in `missions.js`: the C172 on a
  3 NM final to KADS 16 in a scenario 8-10 kt tailwind (not the METAR; the scenario wind
  pattern of aroundPoint.js), flaps 30 as the short-field lesson, graded at the stop.
- The wind box and coach say "tailwind: it will float and roll long"; the coach adds "go
  around" when below 500 ft the touchdown point would pass the first third.
- Card: the touchdown zone's full marks stretched by `shortField.js`'s tailwind factor, the
  roll against `pohRollFt` with the tailwind, and a tip saying how much longer than a calm day.
- Reuse the shortField chunk (a flag, not a new chunk) unless the diff is clearer apart.

## Acceptance criteria
- [ ] The mission appears in the Drills group and loads without the METAR wind
- [ ] A flown flight card (`tests/flight/tailwind.test.js`): the same final lands past the calm-day point and rolls longer, within 15% of `pohRollFt` with the tailwind
- [ ] The coach says go around when the touchdown would pass 1,000 ft, and a go-around completes
- [ ] Kid finishes it hands-off without a crash
- [ ] Works at 390x844 touch and 1280x720 keyboard

## Test plan
Unit: the stretched zone and the roll reference for 0, 6, 10 kt tailwind. Flight card as above.
e2e: pick the mission, fly it with the debug autopilot, assert the card names the tailwind.

## Out of scope
Landing the other way automatically, the 737, METAR-driven tailwind selection.
