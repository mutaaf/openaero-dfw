---
id: 0238
title: Calm view: a menu switch that stills shake, flashes and pulses without touching the phone's settings
status: ready
priority: P2
size: S
lens: accessibility
created: 2026-12-01
pr:
---

## Why
Stillness today follows only the OS flag: `main.js:238` reads `prefers-reduced-motion` once at boot into a constant,
and buffet shake, windshear and turbulence, touchdown puffs, light pulsing and haptics read it. A kid on a shared
iPad, or a parent whose OS flag is off, cannot get a calmer ride from inside the game, and the flag cannot change
mid-flight. Simulator sickness research finds a steady, earth-fixed horizon is what reduces visually induced motion
sickness, and that camera shake and head bob make the horizon move independently of the controls
(https://doi.org/10.3390/aerospace11020139 ; practical advice: https://flyawaysimulation.com/ask/answers/reduce-motion-sickness-flight-simulators/).
WCAG 2.3.3 (Animation from Interactions) asks for a way to disable motion animation.

## What
A "Calm view" switch in the menu (next to the clean-view switch), default OFF, stored in `openaero_prefs_v1` as
`calm: true` (absent = off; the key keeps `v: 1`, an unknown field is ignored by older code, `savePrefs` keeps it).
Turn `reducedMotion` in `main.js` into one live getter (`osReduced || calm`) read where the modules now take the
constant (runwayLights, touchdownFeel, precip, skyDome, ghost, gamepad, haptics) so toggling mid-flight takes effect
at once; the camera shake from buffet/turbulence/windshear is zeroed (rumble sound stays, as the OS flag does today).
The HUD, physics and grades do not change: Calm view is cosmetic and must not alter a score.

## Acceptance criteria
- [ ] Menu has a labelled switch (≥44 px target, keyboard reachable, aria-pressed) at 390x844 and 1280x720
- [ ] With it on, camera shake amplitude is 0 under a forced turbulence/buffet test and the OS flag's other effects
      (no puffs, still lights) match `prefers-reduced-motion: reduce`; toggled mid-flight it applies within a frame
- [ ] Stored as `calm` in `openaero_prefs_v1`, survives reload, tolerates throwing storage; AGENTS.md invariant 6's
      key list is updated in the same PR
- [ ] Two identical scripted landings, Calm on and off, give the same grade and score
- [ ] Boot JS stays within budget (do 0237 first if there is no headroom: put the switch's code in a lazy chunk if
      it does not fit)

## Test plan
tests/unit/prefs.test.js (the field round-trips, bad values fall back to off); tests/e2e/ one spec: toggle in the
menu, assert the shake offset is 0 under `?debug` turbulence and a reload keeps it.

## Out of scope
A separate steady-horizon overlay; reducing render quality; changing the OS flag's behaviour.
