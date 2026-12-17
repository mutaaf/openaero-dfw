---
id: 0254
title: `npm run preview` and `dev` answer /openaero/api/* like the edge Worker's empty case, so a local boot has a clean console
status: shipped
priority: P2
size: S
lens: tech-health
created: 2026-12-16
pr: 408
---

## Why
Invariant 1 says zero console errors at boot, and the e2e suite proves it with route stubs. But
anyone who runs the built game (`npm run preview`, or `dev`) sees a red `404` for `api/config` and
a `SyntaxError: Unexpected token '<', "<!DOCTYPE "... is not valid JSON` warning from
`fetchWeather`, because the static server answers `api/metar` with the HTML page (status 200).
Every Scout and Builder run since the first has had to write "preview-only /api 404" in its notes
to say the noise is not a bug (docs/LESSONS.md, 2026-12-15, 2026-12-16), which hides a real one
the day it appears. `src/worker/` is frozen, so the stub lives in the Vite config, not the Worker.

## What
A small Vite plugin in `vite.config.js` (dev and preview servers only, never in the build output)
that answers `<base>api/config` with `{}` (no photoreal key: `photoreal.js` already treats that
as off) and `<base>api/metar` with `{ "metars": [] }` and `content-type: application/json`, so the
game falls back to labelled scenario weather and says so. Also make `fetchWeather` and
photoreal's config read check the response's content type before `.json()`, treating anything but
JSON as "no data" without a console warning (a real misroute in production then degrades quietly
but still labels the weather "scenario", never "live").

## Acceptance criteria
- [ ] `npm run build && npm run preview`, open the page, start a flight: the console has no errors
      and no warnings from our code (WebGL driver messages excepted).
- [ ] The weather ribbon still reads SCENARIO (not LIVE) there; nothing claims live weather.
- [ ] The built `dist/` contains no stub; `src/worker/` and the workflows are untouched.
- [ ] e2e fixtures still work (their route stubs win over the dev server's).

## Test plan
A unit card for the content-type check (HTML 200, JSON, network error all end in "no data"
without throwing or warning); a Playwright run against preview capturing console messages and
asserting none from our code.

## Out of scope
Serving real METARs locally, changing the Worker, any new host.
