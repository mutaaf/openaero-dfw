---
id: 0263
title: Cloud shadows drift over the imagery under today's METAR sky
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-12-27
pr:
---

## Why
Satellite imagery is a still photo with its own baked-in sun, so the ground looks painted on. Soft cloud shadows
sliding across it are the cheapest cue for height and speed over the ground (the way every GA flight sim, e.g.
FlightGear's and X-Plane's, gets depth over flat ground) and they show today's METAR: a scattered deck casts
patchy shadows, clear skies none, overcast a uniform dim. The game already draws METAR clouds drifting with the
wind (0055) and a ground light tint, so the shadow reuses both.

## What
A shadow pass for the terrain material only: a tiling 512 px greyscale value-noise texture (generated once in a
canvas, no new asset or host) sampled in world XZ, scrolled by the METAR wind, and multiplied onto the ground tint
by `cover` (FEW 0.2, SCT 0.4, BKN 0.65, OVC dims uniformly) and only by day (sun elevation above 8°). No shadow in cloud
or at night. Touches the terrain material setup in terrainLod.js (a small onBeforeCompile or an extra multiply map),
weather/clouds state, quality gate (off under battery saver 0238 and when `resScale` is already at its floor).

## Acceptance criteria
- [ ] Clear sky: ground pixels identical to today (a pixel diff of a fixed view under 0.5%).
- [ ] BKN sky: a measurable luminance variance across a ground region that moves with the wind direction over 10 s (screenshot test or a pure function test of the noise sampler).
- [ ] Off at night and in battery saver; Reduce Motion freezes the scroll.
- [ ] Frame time within 5% on the e2e perf probe at 390x844.

## Test plan
Unit: the sampler is periodic, bounded in [0,1], and `cover` maps correctly from METAR codes. E2E: two screenshots 10 s apart under a mocked BKN METAR differ in the shadow band, and the clear-sky screenshot matches baseline.

## Out of scope
Real shadows from the 3D cloud sprites, volumetric clouds, shadows on the aircraft or on the photoreal 3D tiles.
