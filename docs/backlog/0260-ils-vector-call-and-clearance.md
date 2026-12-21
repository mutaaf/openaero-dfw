---
id: 0260
title: The ILS mission speaks like ATC: a vector, "maintain until established", then "cleared ILS" shows on the coach
status: proposed
priority: P2
size: S
lens: authenticity
created: 2026-12-21
pr:
---

## Why
A student pilot learns the vector-to-final exchange as much as the stick work. FAA-H-8083-16B ch. 4 (p. 4-54,
https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/instrument_procedures_handbook/FAA-H-8083-16B_Chapter_4.pdf)
gives the model call: "four miles from LIMAA, turn right heading three four zero, maintain two thousand until established
on the localizer, cleared ILS runway three six approach." The game's coach already gives the PAPI and glideslope lines;
it never says what the real controller says, so the ILS lessons feel like a video game, not an approach.

## What
After 0222 lands (it creates the vector mission), add a short coach script: the vector call at start, the "cleared ILS"
line once the localizer is within one dot, and a "report established" nudge. Text only, `src/coachLines.js` or wherever
the coach lines live; the Builder reads the file first. Dependent on 0222, so it stays `proposed` until that ships.

## Acceptance criteria
- [ ] The three lines appear once each, in order, on the 0222 mission only, with runway and heading filled in from the mission.
- [ ] No line on Kid-level missions already flying an ILS auto-guide.
- [ ] Captions (the 0044-era caption system) carry the same text.

## Test plan
Unit test on the line builder (heading words, runway words); an e2e starts the 0222 mission and reads the coach text sequence.

## Out of scope
Speech synthesis, real ATC audio, other airports' fix names.
