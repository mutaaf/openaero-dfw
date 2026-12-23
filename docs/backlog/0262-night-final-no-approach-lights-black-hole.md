---
id: 0262
title: Night final with no approach lights ("black hole") lesson at Alliance 34L
status: ready
priority: P2
size: M
lens: content
created: 2026-12-23
pr:
---

## Why
Over dark ground to a lit runway with no horizon, pilots feel high and fly a low, curved approach (FAA
https://www.faa.gov/pilots/safety/pilotsafetybrochures/SpatialD.pdf: "Black-Hole Approach Illusion"). The game already says
KAFW 34L has no approach lights at night (missions.js `kafw_34l_final` blurb) and has a night sky, PAPI and a path plot on the
results card (0227), so a mission that flies exactly this is cheap and teaches a real hazard.

## What
Add mission `kafw_34l_night` (final, KAFW 34L, distNm 5, `sun: 'Night'`, `blackHole: true`). While flying it, the landing
coach (coach.js, lazy chunk) adds one line from 3 NM to 1 NM when the CG is more than 0.5° under the 3° path: "Dark ground
fools you low: believe the PAPI". The results card (landing only) adds a row: the lowest the path angle got in the last 3 NM
(from the replay buffer's profilePoints, 0227) and "held the path" / "dipped under it". Not graded in the letter, a note only.
Check airports.js for 34L's real lighting before wording anything.

## Acceptance criteria
- [ ] Mission listed under KAFW, spawns at night with the PAPI visible.
- [ ] The coach line shows once per flight and only when under the path by > 0.5° inside 3 NM; never on the path.
- [ ] The results row shows the minimum path angle and the verdict; hidden on other missions.
- [ ] Works at 390x844 touch and 1280x720; no console errors.

## Test plan
tests/unit coach card (line fires / not); e2e `blackHole.spec.js` loads the mission and checks the card row via
?debug final hook.

## Out of scope
Changing runway lights or the night sky; a visual-illusion shader.
