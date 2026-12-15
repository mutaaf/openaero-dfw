---
id: 0248
title: When WebGL cannot start, say so on the start screen instead of flying a blank scene
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-12-15
pr: 395
---

## Why
Invariant 1 says it must boot on every current browser. Scout run 2026-12-15, Chromium launched with
`--disable-webgl --disable-3d-apis` (what a blocklisted GPU, a locked-down school Chromebook or an
enterprise policy looks like): the start screen opens, Fly is tappable, and then the flight is the HUD
chrome (tapes, stick, throttle) over a flat dark navy page with no horizon, no ground and no message. The
console shows `THREE.WebGLRenderer: Error creating WebGL context` and an uncaught
`TypeError: Cannot read properties of undefined (reading 'setSize')`. A kid on such a device sees a broken
game and no reason. `src/main.js` catches the renderer failure (`console.error('Three.js renderer init
failure')`) and carries on with `renderer` undefined; only a context *lost later* has a UI (0034, `#gfxLost`).

## What
- main.js: when the `new THREE.WebGLRenderer` try/catch fails, set a `gfx.unsupported` flag, guard every
  `renderer.` use that runs at boot (the `setSize` that throws), and show a start-screen notice (reuse
  `#gfxLost`'s panel or a sibling in index.html) in plain words: "This browser could not start 3D graphics.
  Try Chrome, Safari or Firefox, turn on hardware acceleration, or reopen the page." Fly stays disabled
  (`disabled`, `aria-disabled`, and a visible reason) so the player never reaches the blank flight.
- Never throws, no new host, no analytics. Words in en only, as every other string.

## Acceptance criteria
- [ ] With WebGL blocked (Playwright `launch({ args: ['--disable-webgl', '--disable-3d-apis'] })`), the start
      screen shows the notice, Fly is disabled, and there is no `pageerror`.
- [ ] With WebGL available nothing changes: the existing smoke and e2e specs pass unchanged.
- [ ] The notice is readable at 390x844 and 1280x720 (contrast >= 4.5:1, no overlap with the credits line) and
      announced (`role="status"` / `aria-live="polite"`).
- [ ] Boot JS budget holds (inline the check; no new `import()`, see the 2026-12-13 lesson on boot bytes).

## Test plan
New e2e `tests/e2e/noWebgl.spec.js`: its own launch args, asserts the notice text, Fly disabled, zero
`pageerror`. Existing `gfxLost` spec stays green.

## Out of scope
A 2D fallback renderer; WebGL1 support; telling the player which GPU flag to change.
