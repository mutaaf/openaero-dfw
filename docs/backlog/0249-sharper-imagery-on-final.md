---
id: 0249
title: Sharper satellite imagery on short final and the runway (z17-18 near the aircraft, same host, capped tile budget)
status: shipped
priority: P2
size: M
lens: authenticity
created: 2026-12-15
pr: 396
---

## Why
Pillar 5 asks for "sharper imagery near the aircraft". `src/main.js` caps the streamed Esri imagery at
zoom 16 on desktop and 15 on phones (`maxZoom: window.innerWidth < 700 ? 15 : 16`): ~2 m/px (desktop) and
~4 m/px (phone) under the airplane. Scout run 2026-12-15, 390x844 on the 4 NM ILS final: the ground under
the nose is visibly soft, and the last 200 ft of every landing (the moment the game is graded on) is flown
over the blurriest ground of the flight. The same Esri World Imagery service this game already uses serves
real imagery deeper at the airports: tiles z17, z18 and z19 over KDFW Terminal C all returned HTTP 200 with
real, sharp imagery (z19 is ~0.30 m/px, https://doc.arcgis.com/en/data-appliance/latest/imagery-elevation/world-imagery.htm).
No new host: `server.arcgisonline.com` is already allowed.

## What
- `tileTree.js`/`terrainLod.js`: allow a deeper `maxZoom` (17, then 18 if the budget holds) only for tiles
  within a small radius of the aircraft (say 1.5 km, a function of AGL) and only below ~1,500 ft AGL, so the
  tile count and texture memory stay bounded. Keep the existing LRU cap (`terrainLod.js`) and add a hard
  limit on deep tiles in flight at once.
- Phones: try z16 near the aircraft first; keep 15 beyond. A device that `resScale.js` has stepped down, or
  the battery saver (0238), keeps today's caps.
- Failed deep tiles fall back to their z16 ancestor (the existing ancestor fallback), counted in `stats.failed`
  as now, so 0236's honest-imagery verdict is unchanged.
- `public/CREDITS.md` / the Esri credit line unchanged (same source); check the Esri attribution stays visible.

## Acceptance criteria
- [ ] A unit card on `selectTiles`: from a camera 100 m AGL over a threshold, leaves reach the new zoom within
      the radius and stay at the old cap outside it and above the AGL gate.
- [ ] Deep tiles in memory never exceed the stated cap during a 4 NM final replayed in the e2e imagery spec
      (`stats` asserted), and no request goes to any host but `server.arcgisonline.com`.
- [ ] Screenshot pair (before/after) at 390x844 on 35C at 200 ft AGL attached to the PR; the runway markings
      are visibly crisper.
- [ ] No frame-time regression: the e2e perf probe is within its existing budget on desktop and phone.
- [ ] Boot JS budget unchanged (constants only, no new chunk).

## Test plan
tests/unit tileTree card; extend `tests/e2e/imagery.spec.js` (tiles stubbed) with the deep-tile cap and the
host assertion; `tests/e2e/perf.spec.js` as is.

## Out of scope
Photoreal 3D tiles (Google); sharpening or upsampling the existing tiles; any other imagery host; higher
zoom away from the aircraft.
