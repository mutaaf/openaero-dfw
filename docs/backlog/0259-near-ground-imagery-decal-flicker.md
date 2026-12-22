---
id: 0259
title: No green/asphalt flicker on the ground just ahead of the chase camera (runway decal vs z18 imagery)
status: shipped
priority: P2
size: S
lens: tech-health
created: 2026-12-22
pr: 427
---

## Why
LESSONS 2026-12-16 measured it and left it unticketed: with the idling Cessna in the 12 m chase view, the
bottom eighth of the screen (the ground a few metres ahead of the camera) flips between imagery green and
runway asphalt when the camera moves ~0.01 mm (0-1175 sampled pixels differing between two frames of the
same stick). `tests/e2e/surfaces.spec.js` works around it by skipping that strip. A pilot sitting on the
ramp or rolling out sees the runway shimmer at their feet: the most visible spot on the screen is the one
that is not stable. The cause is depth precision: `src/main.js` `GROUND_OFFSET` (base +8, runway -2, marking
-4) uses polygonOffset *units*, which are a fixed number of depth-buffer steps, so near the camera and over a
large near/far ratio the 10-unit gap between imagery and decal is a sub-millimetre of depth.

## What
Make the decal win the near ground deterministically, in `src/main.js` (ground materials) and, only if
needed, the camera near plane / `logarithmicDepthBuffer` choice. Try in order, keep the cheapest that holds:
1. a larger unit gap plus a non-zero `polygonOffsetFactor` slope term for the decal;
2. a render order (`renderOrder`) with `depthTest` kept but the imagery drawn first and the decal's depth test
   `LessEqualDepth` against an imagery depth pushed back;
3. a camera near-plane increase while the chase camera is close to the ground.
Do not touch the Google photoreal path or `src/worker/`. Record the measured before/after in the PR.

## Acceptance criteria
- [x] With the Cessna on 35C idle, brakes on, 12 m chase, two frames 1 s apart with the world settled differ
      in at most 5 sampled pixels in the bottom eighth (before: up to 1175).
- [x] `surfaces.spec.js` no longer needs to skip the bottom eighth: its diff covers the full frame and the
      still pair stays under its existing floor.
- [x] No new z-fighting of runway markings vs runway surface at 1,000 ft, 5 NM final and 390x844 (screenshots
      compared by eye in the PR, markings still drawn over the asphalt).
- [x] No frame-time regression (e2e perf probe within budget); no new allocations per frame.

## Test plan
e2e: extend `tests/e2e/surfaces.spec.js` (or a small new spec) to count differing pixels in the bottom eighth
between two settled frames (wait for `terrain.pending === 0` and unchanged triangles, per the lesson) with
`--workers=3 --repeat-each=3` stability; remove the workaround comment once it holds.

## Out of scope
Photoreal 3D tiles, shadows (0190), runway markings design.

## Builder note (2026-12-22)
The cause was not depth precision. `ground.heightAt` blends neighbouring runways' pad planes (35L's
pad reaches 35C; crossing runways average), so the one flat quad per runway sat up to 0.94 m under
the draped imagery on 35C and 1.26 m over it where 13L crosses the 17s; no polygon offset can win
that. The idle pair alone was already still (0 bottom-eighth pixels in 6 pairs); the flicker came
with the spec's stick changes, which nudge the airplane. Fix: `src/runwayMesh.js` cuts every runway
quad into the coarsest grid (down to 20 m cells) with each corner on `heightAt` that stays within 5 mm of it
(unit-tested; the z18 imagery chord is within ~1.5 cm, so the polygon offset now wins over centimetres); the polygon
offsets and near plane are unchanged. Measured with surfaces.spec at full frame: still-pair bottom
eighth 0-101 before, 0 in 9 of 9 runs after.
