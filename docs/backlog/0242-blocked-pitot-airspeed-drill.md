---
id: 0242
title: Blocked pitot drill: the airspeed tape freezes, fly pitch and power to a safe landing
status: ready
priority: P2
size: M
lens: content
created: 2026-12-07
pr:
---

## Why
Every mission so far hands the player a working speed tape. A real pilot trains for the day the airspeed
indicator lies. A pitot tube blocked by ice or a bug and a still-open drain hole makes the indicator read toward
zero; a blocked ram port with the drain closed makes it behave as an altimeter (the reading rises in a climb and
falls in a descent). The cure the FAA teaches is to fly by attitude and power with numbers the pilot already
knows, and to cross-check GPS ground speed and the stall horn. It makes the "fly pitch + power" idea concrete for
a kid and rewards a pilot who knows their numbers. Sources: FAA Pilot's Handbook of Aeronautical Knowledge ch. 8
(pitot-static system and blockage) https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/phak and
Airplane Flying Handbook ch. 17 (system malfunctions)
https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook. Read the chapter text and
cite page numbers before coding.

## What
- New drill `pitot_blocked_kads` (KADS, Cessna 172S, 2,000 ft AGL on a 3 NM final to 16, flaps up): at a fixed
  point the IAS number on the tape freezes at its value and shows a red "IAS UNRELIABLE" flag; the physics keep
  flying on true airspeed.
- A pure `pitotFault(state, t)` in a new `src/pitotFault.js` (frozen indicated speed, ram-blocked altimeter-like
  mode as the second variant) feeds the HUD tape only; `aero.js` never sees it.
- The coach says "Fly pitch and power: about 70 kt on final: nose where it was, power for the descent" and the
  ground-speed row stays honest. Landing graded as usual (0012), with a row "Speed by feel".
- Cessna approach numbers come from the existing POH-cited card values in `src/aircraft.js`, not new ones.

## Acceptance criteria
- [ ] Unit test: the frozen tape holds its value across a 20 kt true-speed change; the altimeter-like variant
      rises on a climb and falls on a descent; the flight model's true airspeed is unchanged by the fault.
- [ ] The red flag is visible and does not overlap the coach at 390x844 touch and 1280x720 keyboard.
- [ ] The mission is in the picker with a blurb and its own personal best; Kid level still lands it (assist
      holds attitude and power).
- [ ] No frame-time regression, no new hosts, boot chunk within budget (lazy-load the module).

## Test plan
Unit test for `pitotFault`; e2e loads `?mission=pitot_blocked_kads`, advances past the fault point and asserts the
flag shows and the tape value stopped moving while true speed changed.

## Out of scope
Static-port blockage, vacuum or electrical failures, a failure chosen at random.
