---
id: 0256
title: "KADS soft-field landing lesson: hold it off in ground effect on power, nose wheel up, no brakes"
status: ready
priority: P1
size: M
lens: content
created: 2026-12-19
pr:
---

## Why
The Drills group teaches the short-field landing (0181), the no-flap landing (0210), the wing-low crosswind landing (0188)
and the soft-field *takeoff* (0182), but not the soft-field *landing*, the other half of ACS PA.IX.B/PA.IX.A pairs a
student pilot meets on the same day. It is also the one landing where the game's usual instincts are wrong: it asks for
power through the touchdown, a long hold-off 1-2 ft up, the nose wheel kept off after the mains touch, and no brakes.
The soft surface already exists in the game (0182's `sim.surfaceMu = SURFACE_MU`, gear.js rolls every tyre at it).

Source, read in full by the Scout (2026-12-19): FAA Airplane Flying Handbook FAA-H-8083-3C ch. 9, "Soft-Field Approach and
Landing" (pp. 9-22 to 9-24; the chapter's second half is at
https://www.faasafety.gov/files/events/SO/SO15/2024/SO15134233/ApproachesAndLandings10_afh_ch9b.pdf, 23 pages, readable
with `pdftotext -layout`). It says: touch down "as smoothly as possible and at the slowest possible landing speed"; power
"is used throughout the level-off and touchdown", the airplane flown "1 to 2 feet off the surface in ground effect" while the airspeed
dissipates; flaps are "recommended whenever practical" and are not retracted on the roll; the short-field final-approach
speed "is equally appropriate" (higher "may result in excessive float"); touchdown "in a nose-high pitch attitude", and "after
the main wheels touch the surface, the pilot should hold sufficient back-elevator pressure to keep the nose-wheel off the
surface", then "gently lower the nose-wheel ... a slight addition of power usually aids"; "the use of brakes on a soft field is
not needed and should be avoided". Common errors it lists: excessive descent rate and airspeed on final. AOPA's technique
note agrees: https://www.aopa.org/news-and-media/all-news/2017/november/flight-training-magazine/technique-soft-field-landing

## What
A lazy chunk `src/softLanding.js` (loaded by name through `src/drills.js`, so boot gains no `import()`), mission
`kads_16_soft_landing` ("KADS Soft-Field Landing (Cessna)", Drills group, `softLanding: true`): the C172 on a 2 NM final to
KADS 16, flaps 30 (POH Section 4 normal landing flaps are the game's 20°: use the short-field lesson's FULL_FLAPS only if the
Builder's note justifies it; the AFH only says "whenever practical"), 61-65 KIAS via the short-field coach's target, the
runway made soft like 0182 (`surfaceMu`, said in the blurb as a game surface). The coach (through coach.js `s.ds`, as
softField.js does): power kept through the level-off, "hold it off, 1-2 feet", "keep the nose up after the wheels touch", "now
lower the nose, a little power", and "no brakes". Graded at the stop (< 3 kt or 60 s, as shortField.js): touchdown speed
against the stall (lower is better), the time the nose wheel stays up after the first main contact (must reach the roll's
slow end; a nose-wheel-first contact or a drop above a stated sink caps C), brakes used (any application above a stated
pressure caps B; Kid's brakes are not its own), the sink at touchdown (landing.js bands), centreline. Kid: its guide lands
softly and holds the nose off; its card scores the touchdown and the nose wheel.

## Acceptance criteria
- [ ] The mission appears in Drills, flies at 390x844 touch and 1280x720 keyboard, and its first coach prompts are
      spoken/drawn with the card's source line citing AFH ch. 9 pp. 9-22 to 9-24 in the file header.
- [ ] A flight card pilot (tests/flight/softLanding.test.js, both models if the file has both): the AFH technique (power on,
      1-2 ft hold-off, back stick after contact, no brakes) grades S or A; a nose-first touchdown or heavy braking caps C/B;
      an approach 15 kt fast floats and is named; the numbers the grader uses are printed by the card.
- [ ] Nothing under `src/` outside the new chunk, `drills.js`, `missions.js`, `coach.js` word table and `main.js`'s one
      loader line changes behaviour for other missions; the boot chunk stays inside its budget (check `npm run check:fast`).
- [ ] The results card's "Next time" tip is the lesson's own, not the generic landing tip.
- [ ] If the flight model cannot hold the nose off on soft μ (gear.js), the card says what it cannot show, as 0182 did
      for nose-wheel bogging; no number is tuned to pass.

## Test plan
tests/unit/softLanding.test.js for the grader's pure parts (caps, nose-up time, brake rule); tests/flight/softLanding.test.js
as above; e2e softLanding(.mobile).spec.js: the mission loads with no console errors, the coach's first word shows, the
card appears after a Kid landing.

## Out of scope
A rough-field (rutted, not soft) variant; damage or nose-over; any new surface art; the other airframes.
