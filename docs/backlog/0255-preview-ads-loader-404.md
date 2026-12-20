---
id: 0255
title: A local `npm run preview` / `dev` boot answers the Marquee ads loader, so its console has no red 404
status: shipped
priority: P2
size: S
lens: tech-health
created: 2026-12-19
pr: 419
---

## Why
0254 made `/openaero/api/*` quiet in a local boot, but the console still shows
`Failed to load resource: 404` for `http://localhost:4173/ads/v1/ads.js`: the loader is same-origin in
production (`../ads/v1/ads.js`, the separate `mutaafaziz.com/ads` Worker, AGENTS.md invariant 3) and does not exist on a
local server. Found by the Scout's 2026-12-19 run (`npm run build && npm run preview`, Chromium at 1280x720 and 390x844,
Fly on `kdfw_35c_final`: the 404 was the only non-driver console line). 0254's acceptance says a local boot's console
has "no errors"; every Scout, Builder and Validator run still has to write "the one 404" in its notes. The e2e
fixtures already serve an empty loader (tests/e2e/fixtures.js), so only a hand-run server is noisy.

## What
In `vite.config.js`'s existing dev/preview-only plugin (the one 0254 added; never in the build output) answer
`<base>../ads/v1/ads.js`, i.e. `/ads/v1/ads.js`, with an empty `application/javascript` body (the same
no-op fixtures.js serves). `src/ads.js` already treats a missing or blocked loader as a no-op, so nothing else changes.
Do not touch `src/ads.js`, `src/worker/` or any workflow.

## Acceptance criteria
- [x] `npm run build && npm run preview`, open the page, press Fly: the console has no 404 and no errors from our code
      (WebGL driver messages excepted).
- [x] No ad is shown or requested anywhere by the stub (empty body: the rewarded button stays hidden).
- [x] `dist/` contains no stub; `src/worker/` and the workflows are untouched.
- [x] e2e fixtures still win over the server's answer.

## Test plan
Extend 0254's unit card for the plugin (or its e2e capture) so a request for `/ads/v1/ads.js` returns 200 with a JS content type
and an empty body; a Playwright run against preview that records `response.status() >= 400` and asserts none.

## Out of scope
Any change to how ads load in production; faking ad fill locally.
