---
id: 0244
title: Jets leave a contrail in cold cruise air (ambient below -40 C), none for the Cessna or low down
status: ready
priority: P2
size: M
lens: content
created: 2026-12-13
pr:
---

## Why
At 35,000 ft the sky is empty of the one thing every player has seen from the ground: a white trail
behind a jet. The Schmidt-Appleman criterion says a contrail forms when the ambient air is colder than
a threshold that depends on pressure, humidity and engine efficiency; -40 C is the commonly quoted
typical value (NASA NTRS 20240011983,
https://ntrs.nasa.gov/api/citations/20240011983/downloads/SeasonalityPaperFormatted_110424.pdf;
Copernicus ACP 23, 2251, https://acp.copernicus.org/articles/23/2251/2023/). The cue also tells a
player the air up there is cold and thin, and makes a passing 737 or F-16 (own and traffic) readable at
distance. It is a visual, not a forecast: persistence needs ice-supersaturated air, which the game does
not model, so trails here are short and fade.

## What
A lazy chunk `src/contrail.js` (the boot entry is at its size limit, so nothing in `main.js` but a
dynamic import gated on the condition). While the player's aircraft is a jet (737, F-16) and the static air
temperature from the game's ISA/METAR model is below -40 C (about 27,800 ft on a standard day),
emit a soft ribbon from each engine: a ring buffer of ~60 camera-facing billboard quads or a single
instanced strip, spacing by distance flown, alpha fading over about 20 s, widening slowly, white lit by
the sun colour. No trail with the engines at idle on the ground, below the threshold, or for the
Cessna. Respect `prefers-reduced-motion` (a static short trail) and Battery saver (0238: fewer quads).
Pure, unit-testable gate: `contrailActive({ jet, tempC })`.

## Acceptance criteria
- [ ] `contrailActive` is true for a jet at -41 C and false at -39 C, for the Cessna at any temperature,
      and on the ground
- [ ] An e2e at 1280x720 and 390x844 flies a 737 spawn at FL350: the trail object has live quads; a
      Cessna at 2,000 ft has none; no console errors
- [ ] A screenshot at FL350 shows the trail behind the aircraft in the chase view
- [ ] The boot entry size is unchanged (`node scripts/check-budget.mjs`); frame time within the perf probe

## Test plan
Unit test for the gate and the ring-buffer fade; one e2e (`tests/e2e/contrail.spec.js`) using a high
jet mission and `openaeroDebug()`.

## Out of scope
Persistent or spreading contrails, humidity or cirrus modelling, wake vortices,
traffic aircraft trails (a follow-up if this lands well).
