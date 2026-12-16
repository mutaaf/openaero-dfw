---
id: 0247
title: Each runway end gets the approach lighting it really has (ALSF-2, MALSR, REIL or none), not ALSF-2/MALSR by size
status: shipped
priority: P2
size: M
lens: authenticity
created: 2026-12-14
pr: 400
---

## Why
`src/runwayLights.js` puts an approach light system on every end: ALSF-2-style on the big airline
runways, MALSR elsewhere. Real fields differ: search results for KDFW disagree even on 36L (Globalair
lists MALSR, iFlightPlanner ALSF2), most GA ends have REILs or nothing, and the vision says "recognise
the place". A pilot who knows Addison 15 has no 2,400 ft flasher chain will see through it.
Sources seen (none read in full): https://www.airnav.com/airport/KDFW,
https://www.globalair.com/airport/apt.runway.aspx?aptcode=dfw, FAA AC 150/5340-30H (REIL: two
flashing lights, ~40 ft from the runway edge, in line with the threshold lights),
https://www.faa.gov/documentLibrary/media/Advisory_Circular/150-5340-30H.pdf.

## What
Add `approachLights: 'ALSF2' | 'MALSR' | 'MALS' | 'ODALS' | 'REIL' | 'none'` per runway end in
`src/airports.js` from one primary source (FAA NASR/5010 record or the Chart Supplement, per end),
cited by `end.src`; `runwayLights.js` builds the matching pattern (ALSF-2 2,400 ft; MALSR 1,400 ft;
REIL two strobes at the threshold; none = threshold bars only).

## Acceptance criteria
- [ ] Every one of the 30+ ends has a value with the source and effective date in a comment.
- [ ] A unit card pins each end's type; lights count per type matches the pattern lengths.
- [ ] e2e: a 4 NM final to a `none` end shows no approach-light instances.
- [ ] Night approach missions (0060) still readable from 10 NM (0068's card passes).

## Test plan
tests/unit/airports + runwayLights cards; e2e night final to KADS 15 vs KDFW 17C.

## Source cleared (2026-12-16, Scout)
`https://www.airnav.com/airport/<ICAO>` is fetchable from the sandbox (`curl -A "Mozilla/5.0"`) for
KDFW, KDAL, KAFW, KADS, KGKY and KFTW and says "effective 26 November 2026" (the FAA 5010 record).
Each runway's two ends sit in a side-by-side table ("RUNWAY 17C | RUNWAY 35C") with an `Approach
lights:` row (e.g. `ALSF2: standard 2,400 foot ...`, `MALSR: 1,400 foot ...`) and a `Runway end
identifier lights:` row; an end with no approach lights has no such row. A flat text dump
interleaves the two columns, so read each column against its heading (parse the HTML table cells, or
read by eye) and check one end per airport by hand. Seen at a first read: KDFW has both ALSF2 and MALSR
ends (not ALSF-2 on all big ends), KAFW and KFTW each have an end with no approach lights, KADS 34 and
KGKY 34 have MALSR with REIL. The Builder writes the table into the comment with the effective date.

## Out of scope
Taxiway lighting; PAPI/VASI types (0131 owns the PAPI).
