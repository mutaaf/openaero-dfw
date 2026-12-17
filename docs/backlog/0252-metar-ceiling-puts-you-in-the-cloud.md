---
id: 0252
title: A live METAR broken or overcast layer puts you in the cloud (grey-out through the layer), on every mission, not only the scripted low-IFR one
status: shipped
priority: P1
size: M
lens: authenticity
created: 2026-12-16
pr: 404
---

## Why
Pillar 3 says today's METAR drives visibility, ceiling and the visuals. It drives the sky dome's
cloud layers, but those are flat planes you see through edge-on (src/lowIfr.js says so itself), so
on a real day reporting OVC008 the player descends from the spawn to the runway with a clear view
under and above the "deck". Only the scripted `kdfw_35c_low_ifr` mission (0092) fogs the camera
while it is in the layer: `main.js` calls `ifrLib.cloudFog` only inside `if (sim.dh)`. A real
overcast ceiling is the thing that makes an ILS an ILS: you see nothing until the break-out.
Definition of a ceiling: the lowest BROKEN or OVERCAST layer (14 CFR 1.1,
https://www.ecfr.gov/current/title-14/part-1/section-1.1; reported in the METAR as BKN/OVC with
the base in hundreds of feet AGL). Seen on 2026-12-16: the default final at KDFW is always clear of
it, because nothing in the camera reacts to the layer.

## What
Generalise `lowIfr.js cloudFog` into a pure `layerFog(camHatFt, layers)` (the cloud's own module,
not boot): for the lowest layer in the flown field's METAR with coverage >= 0.75 (BKN/OVC, the
`cloudLayers` shape `metar.js` already parses; `sim.wx.cloudLayers`), the fog density ramps from
the report's visibility to the in-cloud ~120 m value over the layer's bottom 60 ft and holds
through its top (assume a 1,000 ft thick layer: a game choice, said in a code comment; no tops are
reported). `main.js` sets `scene.fog.density` from it every frame for any flight with such a layer
(one number a frame, no allocation), and the low-IFR mission keeps its own scripted values (its
tests must not move). Height is AGL of the field flown to (`sim.activeEnd.thrY`) for approaches,
the camera's height above the terrain otherwise. FEW/SCT never fog. The sky dome's plane keeps
drawing as before. Kid and Learner are not exempt (it is weather, not a cue). A line on the start
screen's weather ribbon already shows the ceiling; do not add UI.

## Acceptance criteria
- [x] Pure unit card (`tests/unit/lowIfr.test.js` or a new `layerFog.test.js`): no layer or FEW/SCT
      gives the visibility's fog at every height; OVC008 gives the visibility's fog above the
      layer's top, the in-cloud density from 60 ft above the base up through the layer, and a
      monotone ramp between; BKN counts, SCT does not; the scripted low-IFR values are unchanged
      (the existing cards still pass).
- [x] e2e (`?debug` hook or a stubbed `/api/metar` with `OVC008` at KDFW): at the 4 NM final's spawn
      inside the layer the scene's fog density is the in-cloud value; after descending below the base
      it is back to the visibility's (the break-out). With `FEW250` it stays at the visibility's the whole way.
- [x] 390x844 and 1280x720 screenshots in the PR show the grey-out and the break-out; the HUD stays
      readable (the canvas HUD is not fogged).
- [x] No per-frame allocation; frame-time probe within budget.

## Test plan
Unit card for `layerFog`; a Playwright spec with a stubbed METAR (tests/e2e/fixtures.js pattern)
reading the debug snapshot's fog density at two heights; screenshots both sizes.

## Out of scope
Cloud tops, icing, turbulence in cloud, rain (0196), layered fog inside the dome shader, any
change to the low-IFR mission's DH logic.
