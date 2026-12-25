---
id: 0257
title: "Carburetor ice: a humid, cool-to-mild METAR can choke the Cessna's engine until you pull carb heat"
status: dropped
priority: P2
size: M
lens: authenticity
created: 2026-12-19
pr:
---

## Why
The C172's carburetor engine is the one failure a real student meets on an ordinary day, with no storm and no
mechanical fault: the FAA's SAIB CE-09-35 says carb ice forms at outside temperatures from roughly -7 °C to 21 °C when
the air is humid, worst at glide (low) power, and that "regularly using carburetor heat" is the prevention
(https://www.caa.lk/images/2022/public_notice/Safety__Quality/5_-_FAA_SAIB_CE-09-35_Carb_Icing_Prevention.pdf, chart
reproduced as PHAK fig. 7-12, https://www.faasafety.gov/files/events/SO/SO15/2025/SO15140577/PilotsHandbookOfAeronauticalKnowledgePHAKfig7-12.pdf;
CASA's chart: https://www.casa.gov.au/sites/default/files/2022-10/carburettor-icing-probability-chart.pdf). The Worker
already passes the METAR dewpoint (`dewp`, src/worker/index.js) but src/metar.js only keeps `tempC`; the game runs a throttle-linked engine
(src/engine.js, 0039), but the engine never degrades and the "carb heat" a pilot expects does not exist. A
believable, checkable failure on a damp DFW morning teaches a real procedure and rewards the pilot who reads the
weather. (The Scout could not read the chart's own thresholds in the search excerpt: the Builder reads the SAIB and
cites its numbers in the file header before coding.)

## What
`src/metar.js` keeps `dewpC` beside `tempC` (the frozen Worker is untouched). A pure `src/carbIce.js`: from OAT and dewpoint (METAR), a probability band (none / possible / serious) by the SAIB
chart for cruise and glide power; ice accrues only while the C172 runs in a band at the stated power and decays with
carb heat on. Ice cuts available power in steps (RPM droop, the engine note follows via 0148), never to a
silent stop on its own for Kid/Learner (a coach line first: "RPM dropping: pull carb heat"). A CARB HEAT control
(key `H` is taken; the Builder picks a free one from src/keyMap.js, a touch button on the phone panel) that costs a stated
share of power while on (SAIB: up to ~15%). Pilot level only fails the engine if ignored for a stated time. The 737 and F-16
are untouched. Only METAR values already fetched; no new host.

## Acceptance criteria
- [ ] With a METAR of 15 °C / 13 °C dewpoint the Cessna at glide power accrues ice and loses power within a stated
      time; with 30 °C / 5 °C it never does.
- [ ] Carb heat on clears the ice within a stated time and costs the cited share of power; the coach tells a Kid/Learner
      what to do before power is lost.
- [ ] 737 and F-16 flight cards and every existing C172 card are unchanged (daily/offline METAR has no icing band).
- [ ] The cited chart thresholds appear in the file header; a unit test checks band edges.
- [ ] Control is reachable on 390x844 touch and 1280x720 keyboard and listed in the controls sheet (0049).

## Test plan
tests/unit/carbIce.test.js (bands, accrual, decay, heat); tests/flight/carbIce.test.js (headless C172 at glide power on a
humid METAR loses power, recovers with heat); e2e: the control toggles with no console error.

## Builder note (2026-12-20): demoted, the game's Cessna has no carburetor
The game flies a Cessna 172S (src/aircraft.js `c172`), whose Lycoming IO-360-L2A is **fuel injected** (172S POH,
befa.org copy read with `pdftotext -layout`: Section 1 "horizontally opposed, fuel injected"; Section 7 p. 7-22 "Air
Induction System": an air filter, a spring-loaded **alternate air door** (~10% power loss at full throttle) and a fuel/air
control unit, no carburetor and no carb heat control). Its only engine-icing items are Section 3's "Inadvertent Icing
Encounter": ice on the intake filter or, "in extremely rare instances", the fuel injection air reference tubes, handled by
moving the throttle for maximum RPM. Building a carb heat control and carb ice on this airframe would teach a procedure
the airplane does not have. The SAIB CE-09-35 the ticket cites was read (caa.lk copy): it gives no numeric chart in text,
only the PHAK figure. Ways forward for the operator or Scout: (a) drop it; (b) re-scope to the 172S's real induction
icing (filter ice in visible moisture below freezing: alternate air, throttle for max RPM), a rarer event; (c) a
carbureted Cessna (172N/P, O-320) as a separate airframe, which is breadth AGENTS.md says to weigh against depth. Not
re-promotable without a "Way forward chosen" section (LESSONS 2026-12-03).

## Scout note (2026-12-24): dropped
The game's Cessna 172S is fuel injected (Builder note above, POH Sec. 1 and 7), so carb ice and a carb heat control would teach a procedure the airplane lacks. Way (a) chosen: drop. The real induction-icing case (filter ice, alternate air) is too rare to be worth a ticket; a carbureted airframe would be a separate breadth decision for the operator.
