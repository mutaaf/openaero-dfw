---
id: 0238
title: Fort Worth landmark tour: fly the downtown skyline and the Stockyards, not just Dallas
status: ready
priority: P2
size: M
lens: content
created: 2026-11-30
pr:
---

## Why
The DFW vision is "the real Dallas-Fort Worth". `src/landmarks.js` holds Dallas's skyline and AT&T Stadium, so the
Tours group flies Dallas only; Fort Worth (Meacham, Alliance) players have nothing to look at. A short tour is cheap
content that uses the existing tour machinery and the photoreal tiles where the operator's key is set.

## What
Add 3-4 Fort Worth landmarks to `landmarks.js` (candidates: downtown's tallest tower Burnett Plaza, the Fort Worth
Stockyards, Sundance Square / Bass Performance Hall, the Will Rogers Memorial Center) and a tour mission for each
that spawns a few km south, heading at it, exactly as the Dallas tours do. The Builder reads each landmark's
latitude, longitude and height from a cited source (Wikipedia infobox, SkyscraperPage, or the City of Fort Worth)
and quotes it in the entry's `source` field; any landmark whose position cannot be sourced is left out, not
guessed. Marker and label reuse what the Dallas towers use. Deep link `?mission=` ids follow the existing naming.

## Acceptance criteria
- [ ] Each new landmark has a sourced lat, lon, height and `source` string, and a unit test checks them against landmarks.js's bounds (inside the metroplex box, plausible height)
- [ ] Each tour appears in the mission picker under Tours and loads by deep link
- [ ] The spawn is on a heading that faces the landmark and clear of terrain (test)
- [ ] Works at 390x844 touch and 1280x720
- [ ] No frame-time regression

## Test plan
Extend the landmarks and missions unit tests (positions, ids unique, every tour's spawn faces its landmark). One e2e
that loads a Fort Worth tour by deep link and reads the mission name.

## Out of scope
Models for the buildings (the photoreal tiles draw them where available), new airports.
