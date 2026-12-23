---
id: 0163
title: The F-16 flies its final on-speed, 13° AoA, as its HUD bracket asks
status: proposed
priority: P1
size: M
lens: authenticity
created: 2026-11-06
pr:
---

## Why
Found by 0155's card (`tests/flight/f16.test.js`, "F-16C on-speed approach vs the HUD AoA bracket").
The F-16 flies a final by angle of attack: with the gear down its HUD bracket reads 11° at the top,
13° in the middle (on-speed) and 15° at the bottom (NASA/TM-2014-218514 §4.2 p. 19, quoting
T.O. GR1F-16CJ-1). On the game's own final (main.js: Vref + 5 = 153 KIAS, flapsIndex 2, gear down,
12 t) the model flies at ~6.1°, under the bracket. A pilot who knows the jet sees the nose far too
low, and any future AoA bracket on the HUD would read "fast" on every final.

The cause is the generic flap rule: the F-16 has no `flapCl` table, so aero.js `flapDeltaCl` gives
+0.28 CL per notch (+0.56 at notch 2), which carries about half the weight. The real jet has no flap
lever; its flaperons droop when the gear goes down. At notch 0 the same final is ~14.8°, at notch 1
~10.4°.

## What
Give the F-16 a cited gear-down flaperon lift increment instead of the notch rule, and/or a
cited approach speed, so the game's final sits in the bracket. Candidate sources, not yet read
for this: TP-1538's flaperon/flap data, if legible (docs/LESSONS.md 0153: its Table III OCR is
unreadable); the references of NASA/TM-2014-218514. Stevens & Lewis's F-16 model has no
trailing-edge flap term, so it can't supply one. If no open ΔCL is found, record the gap; never
fit one to hit 13°. Check the
Kid/Learner final guides, the coach's speed calls and the takeoff cards still pass.

## Acceptance criteria
- [ ] 0155's `it.fails` card promoted to `it`: α 11-15° on the game's final
- [ ] The flaperon increment's source cited in `src/aircraft.js`
- [ ] Every other F-16 card (lift at 20°, roll on approach, turns) passes unchanged

## Test plan
The 0155 card; the full `tests/flight/f16.test.js`; tests/flight/kidFinal.test.js.

## Out of scope
An AoA bracket or indexer on the HUD; carrier approaches.

## Source search (Builder, 2026-11-11)
NASA TP-1538 (ntrs 19800005879, read as text) has the trailing-edge flap only in Fig. 47: δtef 20° with the
leading-edge flap retracted, as a deep-stall pitching-moment increment (about -0.018 Cm at α 55-60°), no lift
increment. A web search for an F-16 flaperon/TEF ΔCL in NASA reports found none. Still unblocked only by a new source.
Builder, 2026-11-13: one more search (NASA NTRS / AIAA for an F-16 flaperon or trailing-edge-flap lift increment,
landing configuration) found only generic fighter flap studies (NASA TP-2250, spanwise blowing on a generic model)
and CR-3053 (forebody strakes). Still no source. For a future run: the game's final needs only ΔCL ≈ 0 to 0.27 at
gear-down to sit in the bracket (notch 0 gives ~14.8°, the bracket's 15° edge), so any cited figure in that range closes it.
Builder, 2026-11-13 (second run): two more searches (an F-16/YF-16 low-speed wind-tunnel report with a trailing-edge
flap or flaperon lift increment in the landing configuration, NTRS and the open web) found nothing F-16-specific: only
generic flap studies (NASA TN D-2552, TM-4671, TM-4542 is supersonic) and a prediction method (NASA 20150006019,
"Semi-Empirical Prediction of Aircraft Low-Speed Aerodynamic Characteristics", DATCOM-style flap effectiveness).
**Back to proposed** after three runs without a source, so the Builder stops spending runs on it. A route the
Scout/operator could approve instead: a DATCOM-style estimate (thin-airfoil flap effectiveness × the flapped-area ratio)
from cited F-16 geometry. aerospaceweb.org lists the flaperons at 62.64 ft² (both) on the 300 ft² wing; still needed, each
from a source: the flaperons' span stations and chord ratio, and the gear-down droop (commonly said to be 20°). A rough
look with typical inputs (cf/c ~0.22, flapped area ~55%, CLα 3.6) gives ΔCL ~0.3, right at the ~0.27 edge above, so the
estimate's inputs decide the card; it is not a sure close. Decide whether a computed (not measured) increment is
acceptable before re-promoting.

## Back to proposed (Builder, 2026-12-23)
The 2026-11-13 note asks for a decision on whether a computed (DATCOM-style) flaperon increment is acceptable before re-promoting, and the estimate's inputs (span stations, chord ratio, droop) each still need a source. No decision is recorded. Per the 2026-12-03 lesson, a re-promotion with an open hold goes back to proposed with no build. To promote it again, add a "Way forward chosen" section or commit the source.
