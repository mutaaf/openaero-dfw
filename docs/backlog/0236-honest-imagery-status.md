---
id: 0236
title: Say so when the satellite imagery did not load, instead of crediting imagery that is not there
status: shipped
priority: P1
size: S
lens: authenticity
created: 2026-12-01
pr: 355
---

## Why
When the Esri tiles cannot be fetched (offline, a blocked network, a captive wifi, a tile
outage) `src/terrainLod.js` already draws the affected tiles plain dark green (the
`stats.failed` branch, `0x233827`) so there is no hole. But nothing tells the player: the
footer keeps crediting "Satellite imagery © Esri, Maxar, Earthstar Geographics" over a
ground that has none, and `stats.failed` is read by nobody. Scout run 2026-12-01 saw it at
1280x720: a flat dark polygon fills the foreground on final, with the credit line claiming
imagery. The vision says never claim something is real unless it is, and a first-timer on a
bad connection should hear "no imagery" rather than think the game is broken.

## What
- `src/terrainLod.js` already counts `stats.loaded` and `stats.failed`. Expose them (they
  are on the returned stats object) and have `src/main.js`'s credit/status code (near line
  3846, where photoreal attributions are set) treat imagery as unavailable when, after the
  first 5 s of flight, `failed > 0 && loaded === 0` (or failed > 3× loaded), and clear
  that state again once a tile loads.
- While unavailable: swap `#creditsFree`'s imagery credit for "Satellite imagery
  unavailable: showing terrain only" (keep the elevation credit, since terrain tiles are a
  different host), and show one polite toast, once per page, "No satellite imagery on this
  connection: the terrain is plain. Flying still works." in plain words on Kid/learner.
- Make the plain fallback read as terrain, not a void: shade it by the height-based tint
  the tile already multiplies in (no new assets, no new hosts).
- No new network calls, no new hosts.

## Acceptance criteria
- [ ] With imagery requests blocked (Playwright `route` abort on the Esri host), after 5 s
      the credit line no longer says "Satellite imagery ©", and a toast appears once.
- [ ] With imagery working, the credit line and toast are unchanged (existing credits spec).
- [ ] When a tile loads after a failure the credit returns to the imagery text.
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; the toast does not cover the
      horizon at 390x844.
- [ ] No frame-time regression (perf probe within budget).

## Test plan
Unit test for the pure "imagery unavailable" decision (loaded/failed/elapsed in, boolean
out, with the hysteresis). One e2e spec that aborts the imagery host and asserts the
credit text and the single toast; the existing credits assertions stay green.

## Out of scope
Retrying failed tiles, a service worker or any offline imagery cache, other imagery
providers, the Google photoreal path (its own attribution logic).
