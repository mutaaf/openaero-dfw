---
id: 0246
title: Flashing lights and screen effects obey prefers-reduced-motion and the WCAG 3-flashes rule
status: ready
priority: P2
size: S
lens: accessibility
created: 2026-12-14
pr:
---

## Why
The approach-light flashers race to the threshold "twice a second" (src/runwayLights.js header)
and other effects may blink (the audit finds them). Invariant 7 asks that `prefers-reduced-motion` is
respected for shake and flashes. WCAG 2.3.1 (Three Flashes or Below Threshold,
https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) allows at most
three flashes in any one second over a large area; a sequenced flasher chain is small and
probably within it, but nothing in the repo proves that, and nothing says what reduced motion does to
the flashers (touchdownFeel.js already drops its puffs; the lights have no such path).

## What
1. Audit every source of flashing or sudden full-screen change in `src/` (flashers, GPWS/stall
   banner blink, touchdown flash, lightning if any, ghost fade) and list each with its rate and
   screen share in a short table in the ticket's Builder note.
2. Under `prefers-reduced-motion: reduce`, show the flasher chain as steady lights (no sequencing
   blink); keep the runway readable. Any HUD banner blink > 3 Hz becomes steady.
3. A unit test holds each blinker's rate ≤ 3 Hz.

## Acceptance criteria
- [ ] No element on the page blinks faster than 3 Hz (unit card over the constants).
- [ ] With reduced motion on, the flasher lights render steady (e2e reads the light shader time
      uniform or the debug snapshot), and the first-seconds coach still reads.
- [ ] Reduced motion off: lights unchanged (a pixel/uniform check).
- [ ] Works at 390x844 touch and 1280x720.

## Test plan
Unit: rate constants. e2e with `page.emulateMedia({ reducedMotion: 'reduce' })` on a 4 NM final at night.

## Out of scope
New effects; sound.
