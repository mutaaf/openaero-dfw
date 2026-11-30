---
id: 0235
title: Briefing shows a small airport diagram: runways, the active end, wind and where you start
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-11-29
pr:
---

## Why
Someone who flies for real expects to see the airport the way a chart shows it: the runways drawn to scale, the
active end marked, the wind arrow, you on the final or the roll. Today the briefing is text (0114's
`RWY 35C: 13,400 × 150 ft · 358°M`). A one-glance plan view makes parallel and crossing runways (KDFW's 17/35 and
13/31 sets, KDAL's 13/31 pair) legible to a kid and checkable to a pilot, with data the game already holds. Reference
for what a chart diagram shows (runway numbers, scale, north arrow): FAA Aeronautical Chart User's Guide, airport
diagrams, https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/aero_guide/

## What
New pure `src/airportDiagram.js`: `diagramPaths(airport, activeEndId, wind, spawn)` returns screen-space rects and
labels from the runway end coordinates in `airports.js` (OurAirports, already cited); a `<svg>` in the briefing
(menu, step 3) drawn from it. North up, one scale bar (1 NM or 1,000 ft chosen by size), the active end highlighted,
the wind arrow from the mission's scenario or METAR (`atis.js`), a dot for the spawn on final missions. Inline SVG, no
new host, no image. Hidden for missions with no airport.

## Acceptance criteria
- [ ] KDFW 35C: seven runways drawn at their true relative bearings (within 1°) and lengths (within 1%); 35C highlighted.
- [ ] KDAL 31R, KADS 16, KAFW 34L, KFTW 16, KGKY 34 each draw and highlight their end.
- [ ] The wind arrow points the way the wind blows from the mission's wind (METAR or scenario), same as the HUD wind box.
- [ ] Fits the menu at 390x844 without pushing Fly below the fold (0125's rule) and at 1280x720.
- [ ] Has a text alternative (`role="img"` + aria-label naming the runways and the active end).
- [ ] No new network call; boot JS unchanged (lives with the menu chunk or is under 1 kB).

## Test plan
Unit: `diagramPaths` bearings and lengths for each airport above against `airports.js`; wind arrow angle table.
e2e: the SVG appears for a KDFW mission, its aria-label names the active end, and the Fly button stays in view at
390x844.

## Out of scope
Taxiways, ILS/PAPI symbols, live traffic, a zoomable map (0003/0197 own the map).
