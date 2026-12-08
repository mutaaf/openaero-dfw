---
id: 0242
title: Fly into Denton, McKinney and Dallas Executive: three more real DFW-area fields
status: ready
priority: P2
size: M
lens: content
created: 2026-12-08
pr:
---

## Why
Pillar 2 asks for real airports flown the same way as KDFW, and today the metroplex stops at six
fields (KDFW, KDAL, KADS, KAFW, KFTW, KGKY). A Dallas pilot or kid flies out of one of the
others: Denton Enterprise (KDTO, north), McKinney National (KTKI, north-east) and Dallas
Executive (KRBD, south). Each is a long runway on the same imagery and terrain the sim already
draws, so the cost is data, not new systems, and each gives a new place to try the 3° final,
the PAPI and the METAR weather. Source: OurAirports runways.csv (public domain, already the
repo's runway source, see the header of `src/airports.js`) and the FAA airport record
(https://www.airnav.com/airport/KDTO, /KTKI, /KRBD) to cross-check lengths and elevations.

## What
- `src/airports.js`: add `AIRPORT_NAMES` and `RUNWAY_DATA` rows for the three fields' paved
  runways, from OurAirports ends (displaced thresholds from the FAA record where the CSV has
  none, noted in the header like KAFW). Expected shapes to verify, not trust: KDTO 18L/36R
  about 7,000 ft, KTKI 18/36 about 7,000 ft, KRBD 13/31 about 6,450 ft.
- `src/missions.js`: one 4 NM final per new field's main runway, in the same list and menu
  group style as the other fields; `src/metar.js` station list gets the three ICAOs only if
  the edge Worker's allow-list already accepts them (never edit `src/worker/`, frozen): if it
  does not, the mission falls back to the existing offline wind and says so, and the ticket
  notes the gap for the operator.
- Terrain tiles and imagery need no change (same hosts); runway markings, PAPI and lights come
  from the existing generators.

## Acceptance criteria
- [ ] Each new runway end has a surveyed lat/lon, elevation, true heading within 0.5° of
      its end-to-end line, and a length within 100 ft of the FAA record (unit card).
- [ ] The menu lists the three fields with a 4 NM final each; each loads at 390x844 and
      1280x720 with the airplane on a 3° path (PAPI on glideslope) and no console errors.
- [ ] `docs/backlog` check, `scripts/check-gaps.mjs` and the existing airport/mission unit
      suites pass unchanged (counts that assert "six airports" are updated, not loosened).
- [ ] Boot JS stays under its budget (data goes in the lazy chunk if boot has no headroom).
- [ ] Credits (`public/CREDITS.md`) still name OurAirports and the FAA record.

## Test plan
`tests/unit/airports.test.js`: counts, headings, lengths, elevations against FAA numbers in
comments. `tests/e2e/`: extend the mission-picker spec to load each new final and assert the
PAPI reads on glideslope.

## Out of scope
New terminals or buildings, ATIS for the new fields, any new network host, the Worker.
