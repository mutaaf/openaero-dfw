---
id: 0261
title: "Pattern work: three touch-and-goes at Addison, one grade each"
status: ready
priority: P1
size: M
lens: content
created: 2026-12-28
pr:
---

## Why
Every landing mission ends at a results card and FLY AGAIN, so the loop that real student pilots
fly (circuit after circuit, each one better) is missing: a player who lands well has to go back to
the menu to try again. Repeating the pattern is how the skill sticks, and the game already has the
parts: the pattern legs (`pattern.js`), the landing grade, the go-around chunk and the bounce
tracker. Source for the manoeuvre: FAA-H-8083-3C, Airplane Flying Handbook, Approaches and
Landings chapter (https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/airplane_handbook)
and AC 90-66C for the circuit (https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_90-66C.pdf).
Builder: read the handbook's touch-and-go passage and quote its page in the card; if it gives no
rule, grade only with the existing landing grade (no invented technique caps).

## What
A mission `pattern_three_kads` (Addison 16, Cessna, Pilot/Learner/Kid): after each touchdown that
rolls out above 40 KIAS the card is skipped, a small "Touch-and-go 1 of 3: B" toast shows the grade,
the player adds power, climbs and flies the pattern again (existing pattern coach). After the third
landing the normal results card shows all three grades side by side and the best counts as the
personal best. New chunk next to `pattern.js`; no change to the landing grade itself.

## Acceptance criteria
- [ ] The mission appears in the Drills group and starts on the downwind leg
- [ ] A landing with ground speed > 40 kt after the first and second touchdowns shows a toast, not the card, and the sim keeps running
- [ ] The third landing shows the card with the three grades; `openaero_best` stores the best only, same key shape
- [ ] No ad call fires (ads.spec still green); works at 390x844 touch and 1280x720 keyboard

## Test plan
Unit card for the counter and the roll-speed rule; e2e `patternWork.spec.js` flies the debug final three times (Kid) and asserts the toast twice and the card once.

## Out of scope
Full-stop taxi-back, other airports, a Pilot-level pattern autopilot.
