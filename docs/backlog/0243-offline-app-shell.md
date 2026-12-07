---
id: 0243
title: The game starts with no signal: a small service worker caches the app shell after the first visit
status: ready
priority: P2
size: M
lens: performance
created: 2026-12-07
pr:
---

## Why
The target players are kids on phones and tablets: in a car, a plane, a waiting room. Today a flight needs the network
for the page itself every cold start, and a flaky connection can leave a start screen with a blank sim. The game is
already honest offline for weather (scenario METAR, 0004) and imagery (0236); the page and its assets are all
same-origin and hashed, so caching them is the one missing piece. 0086 (Add to Home Screen) left this out on purpose
("no service worker"); this ticket is that follow-up. Reference: web.dev "Service workers: the lifecycle" and Workbox
"Caching strategies" (https://developer.chrome.com/docs/workbox/caching-strategies-overview). The Builder reads the
lifecycle page and writes the worker by hand (no new runtime dependency, no CDN).

## What
A same-origin `public/sw.js` (scope `/openaero/`) registered from `main.js` only after the first flight has started
(never at boot: the boot chunk is at its budget; registration is one dynamic call in a lazy chunk or an idle-time
inline). Strategy:
- the HTML page: network first, fall back to the cached copy (a deploy is picked up the next load, never stale-pinned);
- hashed files under `/openaero/assets/` and the baked JSON/models/sky/airspace folders: cache first, filled as they
  load, capped (drop the oldest beyond ~60 MB) and keyed by the build hash so an old build is purged on activate;
- NEVER cached and never touched: `/openaero/api/` (METAR, config), `server.arcgisonline.com`, `tile.googleapis.com`
  and anything cross-origin (the Google Map Tiles policy forbids caching Google content; invariant 3);
- no `skipWaiting` mid-flight: a new worker takes over on the next full load.

## Acceptance criteria
- [ ] Playwright: load the menu, start a flight, go offline (`context.setOffline(true)`), reload: the menu appears and a
      flight starts with no console error other than the expected failed network calls (METAR/imagery fall back to the
      honest scenario/no-imagery states already shipped)
- [ ] A second build served to the same browser replaces the cache (test with two `dist` hashes); the old files are gone
- [ ] No request to `tile.googleapis.com`, `/api/` or any cross-origin host is ever answered from the worker's cache
- [ ] Boot JS gz size unchanged (`npm run check:fast` budget check); the worker file is not in the boot chunk
- [ ] Registration is skipped (and says nothing in the console) where `serviceWorker` is missing, in Playwright's
      default projects, and under `?debug` pages that already stub the network

## Test plan
New e2e spec `tests/e2e/offline.spec.js` for the offline reload and for the purge; a unit test for the cache-key and
eviction helper if it is split out. Add a LESSONS row if CI needs the SW disabled in any other spec.

## Out of scope
Offline imagery tiles or terrain beyond what the page already loaded, background sync, install prompts, push.
