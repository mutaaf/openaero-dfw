---
id: 0256
title: The 737 and the F-16 draw a contrail only where the Schmidt-Appleman threshold says it forms
status: ready
priority: P2
size: M
lens: authenticity
created: 2026-12-17
pr:
---

## Why
Climb a 737 through 30,000 ft over Dallas and the sky behind it stays empty; every pilot and every
kid knows the white line that should follow. It is also a rule that can be checked, not a decoration:
a contrail forms when the ambient temperature is below the Schmidt-Appleman threshold, about -40 °C
at cruise pressure for a jet engine (propulsion efficiency ~0.4), colder when the air is dry
(https://openap.dev/contrail.html , https://contrailresearch.org/learn/how-contrails-form ). The
game already has the ISA atmosphere (0038) and the METAR temperature, so the threshold is a pure
function of what the sim knows.

## What
`contrail.js` (lazy chunk after boot): `contrailForms(tempC, pressureHpa, rhFraction, eta)` pure,
the SAC mixing-line test with the standard constants cited in openap's page; a trail of ~40
fading billboards behind the engines of jets only (the C172 has none), shed at the sim clock's
rate, opacity by the persistence rule (ice-supersaturated -> long, else sublimates in ~20 s; the
game uses a fixed 60% RH assumption, said in the card). Not under 1,000 ft AGL, off in the replay,
off behind the menu, none when the saver (0238) is on. A line in the controls sheet is not needed.

## Acceptance criteria
- [ ] Unit card: standard day at FL300 (-44 °C, 300 hPa) forms, FL200 (-25 °C) does not; a +15 °C
      hot day moves the threshold altitude up by the lapse; dry air raises the temperature needed.
- [ ] Flight check: the F-16 at 40,000 ft and the 737 at 35,000 ft in the harness report a trail
      length > 0 and at 10,000 ft exactly 0.
- [ ] One draw call, no per-frame allocation; hidden with the saver on and under reduced motion
      (a static short trail instead of animation).
- [ ] No console output; works at 390x844 and 1280x720.

## Test plan
tests/unit/contrail.test.js (threshold table, persistence); tests/flight card for the trail length
at altitude; e2e screenshot of the 737 climb mission above 30,000 ft (check pixels behind the tail
are lighter than the sky).

## Out of scope
Contrail cirrus, radiative effects, persistent-contrail forecasting, propeller aircraft.
