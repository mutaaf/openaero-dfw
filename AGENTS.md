# AGENTS.md — Operating manual for OpenAero DFW

Everything an agent (or human) needs to work on this game. Read it fully before changing
anything. `CLAUDE.md` points here.

## 1 · Product vision

OpenAero DFW is a browser flight simulator set over the real Dallas-Fort Worth metroplex:
real satellite imagery draped on the real terrain underneath (a photoreal 3D city when
the Google tiles key is configured), real airports at their real elevations, real weather
overhead, and a 6-DOF flight model that feels believable. It opens in a second, needs no
install or account, and runs on a laptop, a phone, or with a gamepad.

It must be **approachable for a kid and rewarding for a pilot**, and the people it has
to impress are holding an iPhone, an iPad or an Android phone. Ramp-up is a dial, not a
fork: assist levels take a first-timer from a forgiving, coached flight to the raw
airplane, over the same physics. And it must be **accurate in a way anyone can check**:
the flight model is flown headless against published performance data on every change,
and the gaps are written down, not hidden. A first-timer
should be on a stabilized final to DFW within 30 seconds and land it, guided by a coach,
the PAPI and the velocity vector, then see a grade that makes them want one more go.
Someone who flies for real should recognise the place and the procedures: runway
thresholds and headings you can check against a chart, a 3° glidepath, believable
V-speeds, today's METAR pushing the aircraft around, GPWS callouts with the real cadence.

### The 10x pillars (north star; the Scout steers here, in roughly this order)

0. **Physics you can check.** Every flight-model claim has a flight test card in
   `tests/flight/` against a cited source (POH, manufacturer airport-planning data, FAA
   and NASA references). Known gaps are `it.fails` cards with a ticket; closing one is
   progress you can measure (`scripts/check-gaps.mjs` fails the gate on a gap card with
   no ticket tag, or whose ticket is missing, shipped or dropped). Every object that moves in the world (aircraft, gear,
   control surfaces, ground vehicles, traffic, windsocks) moves by its own physics, not
   by keyframes.

1. **Flyable on any device.** Touch (on-screen stick + throttle, multi-touch, ≥44px
   targets, no page scroll), gamepad, keyboard, mouse. The HUD never overlaps itself at
   390x844 and never hides the horizon.
2. **Airport fidelity.** Every runway at KDFW (7), KDAL, KAFW, KADS, KGKY and KFTW from
   real survey data (OurAirports / FAA), drawn flush with the imagery and visible from a
   10 NM final: markings, edge and approach lights, a PAPI per runway end. Landmarks at
   their true coordinates. Approach guidance (ILS/PAPI/HUD) works for whichever runway
   you are flying to, not just 35C.
3. **Real weather.** Today's METAR for the field you are flying to (served same-origin by
   this repo's edge Worker) drives wind, gusts, visibility, ceiling and altimeter in both
   the physics and the visuals. Honest labels: "live" only when it is; a clear offline
   fallback.
4. **A game worth replaying.** Every landing is graded (touchdown rate, centreline,
   touchdown zone, flare) with a results card and a per-mission personal best. A
   first-30-seconds coach. Voice GPWS callouts. Missions that teach something real.
5. **A world that looks right.** Sun position from the actual time in Dallas (day, dusk,
   night with runway and city lights), better sky and haze, sharper imagery near the
   aircraft, and a current three.js underneath.

**Package the best; don't rebuild what exists.** Prefer a maintained, permissively
licensed open-source library or asset over writing our own (flight dynamics, rigid-body
physics, atmosphere, glTF models, compression). Bundle it from npm or vendor it (never a
runtime CDN), lazy-load anything heavy after boot (WASM, models, textures), avoid
multithreaded WASM builds (COOP/COEP would break the cross-origin imagery), and check
the license first: MIT/BSD/Apache/Zlib/CC0/CC-BY are fine; LGPL only as a separately
loaded, replaceable module with its notice; GPL code or data needs the operator (open a
`proposal/` PR). Credit every third-party asset in `public/CREDITS.md` and on screen
where its license asks.

Prefer depth over breadth: making the DFW world truer and the flying feel better beats
adding aircraft or modes. Never claim something is "live" or "real" unless it is.

## 2 · Live

- Production: https://mutaafaziz.com/openaero/ (served by the `openaero-dfw` Cloudflare
  Worker on the route `mutaafaziz.com/openaero*`; the rest of mutaafaziz.com is a different
  project and repo — never touch it from here).
- Every PR gets a Cloudflare preview URL (posted on the PR by Workers Builds).
- Deploy = merge to `main`. Rollback = revert the PR (or `npx wrangler rollback` by the operator).

## 3 · Invariants (breaking any of these fails review)

1. **It must boot.** The page renders a playable first screen with zero console errors on
   current Chrome, Safari, and Firefox, desktop and phone. The e2e smoke test guards this.
2. **Base path.** The app is served under `/openaero/`. Vite `base` and `build.outDir`
   (`dist/openaero/`) encode this. Never use root-absolute URLs (`/foo.png`); import
   assets or use `import.meta.env.BASE_URL`.
3. **Allowed runtime hosts.** Browser: own origin + `server.arcgisonline.com` (Esri World
   Imagery tiles) + `tile.googleapis.com` (Google Photorealistic 3D Tiles; only on
   https://mutaafaziz.com, only with the operator's key from /openaero/api/config, only
   after the player starts flying), nothing else. Attribution must stay visible: Esri +
   elevation credits on the free terrain; the Google Maps logo (16–19 px, clear space) +
   the on-screen tiles' data providers in one line under photoreal. Google content is
   never stored, proxied or cached by us (Map Tiles policy: "you must not pre-fetch,
   index, store, or cache any Content"); the browser HTTP cache only. The Google session
   is one per page, never persisted. Edge (`src/worker/`): `aviationweather.gov` only.
   Adding any other host needs the operator: open a `proposal/` PR.
   No analytics, ads, trackers, fonts or scripts from CDNs. Everything else is bundled.
   **One exception, the operator's decision of 2026-10-30 ("split by audience"):** the same-origin
   Marquee loader `../ads/v1/ads.js` (mutaafaziz.com/ads, a separate Worker and repo; app id
   `openaero`, audience kids) is allowed, wired by `src/ads.js` (a lazy chunk). Its slots are all
   menu context (`title` banner on the start screen, `postflight` interstitial on FLY AGAIN,
   `livery` rewarded): Google ads appear only there, tagged child-directed by Marquee, which may
   then load Google's ad script (`pagead2.googlesyndication.com` and its frames) from a menu, never
   at boot and never in flight. **No ad, ad request or ad call in flight** (start screen or results
   card on screen, the sim paused for any break, audio with it). The rewarded ad is opt-in only (a
   button that says it is an ad, hidden when the slot has no fill). Kid shows no ads at all, nor
   does a clean view the player chose (stored). The post-flight break skips a visit's first FLY
   AGAIN and is capped (`BREAK_GAP_MS`). A missing or blocked loader is a no-op; nothing waits on an
   ad. e2e serves an empty loader (tests/e2e/fixtures.js); tests/e2e/ads.spec.js proves no call
   fires in flight. Any other ad network, tracker or analytics still needs a `proposal/` PR.
4. **Frame budget.** The render loop must hold 60fps on a mid-range laptop and stay
   playable on a recent phone. No per-frame allocations in hot paths (reuse vectors and
   arrays), no layout thrash from the HUD.
5. **Mobile.** Touch controls work at 390x844 and on every touch-only screen, whatever its
   width (an iPad held sideways is 1180 px: layout follows `(hover: none) and (pointer:
   coarse)`, not just the breakpoint), touch targets ≥44px, no page scroll or zoom while
   playing, safe-area insets respected.
6. **Save data compatibility.** `localStorage['openaero_best'] = { v: 1, missions: {
   <missionKey>: { score, grade, at } } }` (personal bests, `src/landing.js`). New keys are
   prefixed `openaero_` and carry a `v`; bump `v` only with a migration on read; never throw
   away a player's data; tolerate storage that throws (private mode). Photoreal keeps only
   our own bookkeeping: `openaero_g3dt_usage_v1` (lifetime root/reuse counts) and
   `openaero_g3dt_block_v1` (quota/forbidden back-off, no key, no Google content). The
   first-flight coach remembers `openaero_coach_v1 = { v: 1, seen, at }` (`src/coachPrefs.js`);
   the autopilot tutor `openaero_tutor_v1 = { v: 1, on, at }` (`src/apTutor.js`); the assist
   level `openaero_assist_v1 = { v: 1, level, at }` (`src/assists.js`); the clean view
   `openaero_view_v1 = { v: 1, clean, big, at }` (`src/viewPrefs.js`; `big` 0244, HUD text Large, absent = Normal; each save keeps the other field); sound, camera, the last mission flown and phone tilt steering
  `openaero_prefs_v1 = { v: 1, sound, camera, mission, tilt, ghost, saver, at }` (`src/prefs.js`, 0022; `tilt` 0231: off unless stored `true`; `ghost` 0230,
   written by src/ghost.js and kept by savePrefs: absent = on, off for Kid; `saver` 0238, the battery saver, written by src/saver.js and kept by
   savePrefs (it keeps every field another module stored): absent = follow the browser's Save-Data, a stored `true`/`false` wins); haptics
   `openaero_haptics_v1 = { v: 1, on, at }` (`src/haptics.js`); the player's keys
   `openaero_keys_v1 = { v: 1, map, labels, at }` (`src/keyMap.js`, 0171; anything invalid falls back
   to the default keys); the touch hand `openaero_hand_v1 = { v: 1, left, at }` (`src/handPrefs.js`, 0221;
   anything but `left: true` is right-handed); the best landing's final approach
   `openaero_besttrack_v1 = { v: 1, tracks: { <missionKey>: { v: 1, dt, pts, at, end } } }` (`src/bestTrack.js`, 0229; `end` the runway end's id, 0230, absent on older records:
   written only on a new personal best, the same keys as `openaero_best`, at most 40). Today's flight (0237) keeps one record, the best grade at each assist level for one Dallas date,
   `openaero_daily_v1 = { v: 1, key, grades: { <level>: grade }, at }` (`src/daily.js`; `key` the date `YYYY-MM-DD`; another date's record is replaced). Kid and Learner keep
   their personal bests under `<missionKey>@kid` / `@learner` in `openaero_best`; Pilot keeps
   the plain mission key.
7. **Accessibility floor.** Respect `prefers-reduced-motion` for screen shake/flashes;
   every control has a keyboard path; text meets 4.5:1 contrast on HUD backgrounds.

## 4 · System map

```
index.html          markup: viewport canvases, HUD panels, onboarding modal (Tailwind classes)
                    + the installable app (0086): public/manifest.webmanifest (fullscreen,
                    relative start_url/scope, no service worker), icons in public/icons/ drawn by
                    scripts/build-icons.mjs from assets-src/icons/icon.svg; viewport-fit=cover, so
                    every edge element keeps clear of env(safe-area-inset-*)
src/main.js         renderer + scene build, 6-DOF integrator, camera, HUD/radar drawing,
                    scenarios, UI event wiring, render loop. Still large (ported glue):
                    the Keeper carves it into modules, no behavior change per PR.
src/constants.js    units, KDFW origin, field elevation
src/aircraft.js     aircraft database (mass, wing, lift/drag, thrust, V-speeds, damping)
src/airports.js     real runways (OurAirports; KAFW's ends from the FAA record, 0124, end.src) for KDFW/KDAL/KADS/KAFW/KFTW/KGKY, runway-end
                    thresholds, approachGeometry, selectActiveRunway, approach/takeoff spawns; papiWhite (0131: the one
                    PAPI reading for the HUD, coach and 3D lamps, aero.js papiWhiteLights at AC 150/5340-30J's G ±10'/±30'); runwayFactsText
                    (0114): the start screen's chart line (ident, length x width, °M, threshold ft MSL); end.als (0247): each end's
                    approach lighting (ALSF2/MALSR/MALS/REIL/none) from its FAA 5010 record, which runwayLights.js lays out
src/missions.js     mission catalogue (approaches by runway end, tours by spawn, a blurb each;
                    groupMissions() builds the start-screen picker, ticket 0029) + the dynamic
                    crosswind_today mission (weather.js pickCrosswindRunway, live METARs only)
                    + night/dusk missions (0060): `sun` (a TIME_MODES preset) flies for that mission's run;
                    missionSun keeps the player's When? choice and gives it back on the next mission without one
src/landmarks.js    Dallas-Fort Worth landmarks at true lat/lon (cited) + real heights, via geo.js;
                    DOWNTOWN_DALLAS (map dot, skyline tour), ATT_STADIUM; DOWNTOWN_FORT_WORTH (0253: Burnett Plaza and
                    the Bank of America Tower, plain prisms; the fortworth_skyline tour passes them off the left wing)
src/gamepad.js      Gamepad API mapping (deadzone/expo, edges) + per-frame poll; a lazy chunk fetched once a pad shows up in
                    main.js updateGamepad's getGamepads (0161: also a pad pressed before boot's listener), PAD_CLICKS names the button each pad button presses.
                    Rumble (0228): pollGamepad(sim, hapticsOn) plays the pad's vibrationActuator 'dual-rumble' (Chromium; feature-detected elsewhere,
                    never throws, a rejecting pad left alone 5 s, one reused params object): touchdownRumble (pure) at main.js touchdownBuzz's
                    sim.tdT, 120-250 ms scaled by the sink 0.8 at 600 fpm, full only past it (a crash; Kid capped at 0.6); feelRumble (pure) every 100 ms, the stall buffet
                    (buffet.js writes sim.buffetK) on the heavy motor from 0, the ground roll on the light one (∝ gs², full at 60 kt piston /
                    120 kt jet, ±20% per pulse, Kid ×0.6, none under 0.03, stopped or on a belly slide). Turning Vibrate on answers with one pulse;
                    the connect toast says the pad rumbles. The haptics setting (openaero_haptics_v1) switches it; silent behind the start screen or
                    results card, paused, in the replay and under reduced motion. A pad that can rumble shows the Vibrate toggle on any screen.
                    tests/unit/gamepadRumble.test.js, e2e gamepadRumble.spec.js
src/landing.js      landing grade (rate, centreline, zone, flare, speed → S/A/B/C/D/CRASH) +
                    versioned personal bests + the bounce tracker (0091: wheels > 2 ft for 0.3 s
                    after a contact; the card waits for 1 s on the wheels; 1 bounce caps C, 2+ D,
                    a re-contact past 600 fpm or 10° bank is a CRASH; wheels past 50 ft drop the
                    landing as a go-around; Kid holds the flare through a bounce)
src/results.js      the results card (lazy chunk, prefetched after boot, retried at the card); the
                    flight pauses behind it, in the air and on the rollout (0106); its runway strip
                    (0088, src/touchdownStrip.js, in the same chunk) draws gradeLanding's `touchdown`
                    (along/across, runway length/width, the end's displaced pavement): the aiming point at
                    airports.js AIM_POINT_M, the green band at landing.js ZONE_FULL_M (the zone's full marks)
                    The card is a flex column (0125): the grade and the button row stay put, #resultsBody
                    (reason, tip, gate, strip, factors) scrolls if the screen is short (Safari sideways ~340 px)
                    A landing's card (main.js finishLanding passes replayBuf) draws the approach from the side under the strip
                    (0227, #profilePlot, trackPlot.js profilePoints/profileSvg/profileSummary): the replay buffer's samples (no new
                    recording; PROFILE_STRIDE pinned to replay.js REPLAY_STRIDE) from the touchdown back while inside
                    selectActiveRunway's 15° cone and closing, x to the aim point, the CG's height above the threshold (the height
                    approachGeometry's 3° path is flown by), the dashed 3° path and a ±0.5° band (shaded, "close to it": wider than the PAPI's two-and-two ±10', never called on slope); runs
                    outside it ≥ 1 s of sample time (judged before the threshold only: past it a flare rises out of the narrowing band)
                    are named in the aria-label (three, then counted) with the height off the path at the threshold. Hidden under 5 s of
                    final (PROFILE_MIN_S), for a track starting under 300 m before the threshold (a land-ahead after takeoff), off the
                    runway, on a lesson with its own track plot, and on the non-landing cards (drillCard, the go-around)
src/daily.js        Today's flight (0237, pure, in the results chunk): dailyKey = the Dallas date (America/Chicago);
                    dailyPick = DAILY_POOL's slot for that day in a per-cycle FNV-1a-seeded shuffle (every final once per
                    cycle, never the day before's, one mission per runway end), the time of day FNV-1a of the date; openaero_daily_v1 keeps the day's
                    best grade per assist level (results.js dailyGraded: only what Fly started as today's mission at today's When?,
                    still so at the card, landed on its runway). src/dailyRow.js (same chunk, mounted by boot's results fetch)
                    fills #btnDaily (its space held from first paint) and the ★ Today chip by Fly, and flies it by clicking the
                    mission card, When? (lent: the next mission picked by hand gives the player's back) and Fly.
                    First visit on a phone (0240): index.html's inline first-paint script sets the root class `fresh` when no best is
                    stored and no flight remembered (bestGrades' test, or openaero_prefs_v1's mission: Fly writes it, a crash too);
                    dailyRow.js returning() is the same test and drops it as the start screen reopens after a flight;
                    tests/unit/freshClass.test.js holds them together. styles.css, touch-only portrait < 500 px: How to fly + the
                    guide share a row, #btnDaily is one line (title, the mission's name shortened, the time of day whole, ›); under
                    700 px tall the tagline, sky line, density altitude and runway facts wait too, so the recommended card is on the
                    first screen (e2e firstScreen.mobile.spec.js)
src/bestTrack.js    the best landing's track (0229, in the results chunk; the ghost's data, 0230): results.js saveBestLanding on a
                    new personal best (landing.js recordBest returns its key) packs the replay buffer's last 30 s up to the
                    touchdown (packTrack: the touchdown sample and a second apart back from it, interpolated; runway metres
                    x across, y above the threshold, z past it, rounded to 1 m; < 1.5 kB) into openaero_besttrack_v1. Not a
                    crash, a lesson with its own track plot, a landing off the runway or under 5 s; prune to 40 keys
                    (oldest at); never throws. Records the runway end's id (`end`, 0230). tests/unit/bestTrack.test.js, e2e landing.spec.js
src/ghost.js        the ghost of your best landing (0230, a lazy chunk fetched after boot; shares bestTrack.js with results.js): on a
                    'final' mission whose best key (assistBestKey's, inlined) has a track for that runway end, a see-through low-poly
                    airplane (one merged geometry, one draw call, MeshBasicMaterial, no shadow) flies the track on the sim's clock from
                    when you reach its first point's distance; taking over past it (the sim flies behind the start screen) joins it
                    where it was at your distance (timeAtAlong); a mission spawning past it (distNm) or past its touchdown gets none.
                    It fades out within 25 m of you (fadeOpacity: beside or under you it filled the windscreen), so it is seen once
                    ahead; landed first, it waits on its touchdown point. crosswind_today's best is crosswind_today:<end id>.
                    The HUD chip "vs GHOST" (your height over its height at your distance, 5 ft steps: Pilot ±N ft, Learner N ABOVE /
                    BELOW, Kid ABOVE IT / BELOW IT / WITH IT; height only, not who is ahead) sits over
                    the speed tape's top (ghostChipRect, hudLayout.js's numbers pinned by a unit card), left out under the phone's top
                    bar (sideways under ~380 px tall). Hidden behind the start screen and results card, paused, in the replay
                    (main.js tiltLive + !replaying) and from your touchdown; reduced motion: no airplane, the track as static dots.
                    Options: Ghost ON/OFF (#ghostPicker; "none yet" with no track), openaero_prefs_v1.ghost. main.js calls update,
                    drawHud, reset (loadScenario) and debug (?debug snapshot's ghost). tests/unit/ghost.test.js, e2e ghost.spec.js
src/coach.js        landing coach on every final (0073): gear, flaps, speed, centreline, PAPI,
                    sink, flare/de-crab, then the rollout (pure state machine); a lazy chunk fetched at boot (0243),
                    main.js's coachLib?.stepCoach / coachText. Its boot half (the seen flag, createCoach, BOUNCE_HIGH_FT) is
                    src/coachPrefs.js, re-exported here for the drills and tests (tests/unit/lazyBoot.test.js)
src/overshoot.js    base-to-final overshoot (0258, in coach.js's chunk): stepCoach puts overshootStep's line over every final's and
                    drill's words (rank 3/4). The Cessna only, by hand (not Kid, not the autopilot), 100-1,000 ft AGL, within 3 NM of
                    the active end, 100 ft past its extended centreline and banked ≥ 15° back towards it: the nose 3° into the turn
                    (sim.betaDeg; the model's rudder side force cancels most of CYβ's, so a computed ball would hardly move) held 1 s
                    says "Overshot: ease off the rudder, don't skid" once per flight (coach.os, createCoach's); the IAS under the
                    bank's stall Vs/√cos φ + 5 kt (sim.stallKts) says "Too slow: lower the nose, roll level, go around" each time (no engine: no go-around).
                    Each shows ≥ 4 s. AFH ch. 8 (base, final) and ch. 5 (cross-control stall); the numbers are the game's.
                    Cards: tests/flight/overshoot.test.js (25 kt west wind, left traffic: skid once, coordinated none, slowed)
src/drills.js       the drills' chunk loaders by name (0243): main.js loadDrill(mission, lib, 'shortField', arm) fetches this
                    one lazy chunk, then the drill's, so the boot chunk holds one import() for ~24 drills
                    e2e specs import `test` from tests/e2e/fixtures.js (speech stubbed: silent)
src/takeoffCoach.js the takeoff mission's coach (0093, lazy chunk loaded with the mission, behind the coach
                    checkbox; not on the RTO/engine-failure drills): full power, brakes off, centreline, rotate
                    at Vr to ROTATE_PITCH_DEG (737 8°, FCTM; F-16 10°, the -1's 8-12° as quoted second-hand;
                    Cessna 7°, unpublished), "ease the nose" 1° short of tailStrikeDeg under 10 ft (the 737's 11°,
                    the Cessna's tail on static struts 13.7°), "slow" under 1.13 Vs, positive rate gear up, climb at
                    the speed the takeoff trim flies at the flaps set (climbKts; the F-16 an attitude); over at 1,000 ft. Feeds coach.js as s.ds/s.dsGround, adds its
                    words/ranks; a prompt that left can't return for 4 s. Cards: tests/flight/takeoffCoach.test.js
src/assists.js      assist levels Kid · Learner · Pilot (ticket 0042): shapes the pilot's
                    input before stepFlightModel (physics untouched): bank/pitch/AoA
                    envelope, auto-trim (the pitch hold damps only the pitch rate past a coordinated turn's (g/V)·tan φ·sin φ, 0161),
                    auto-coordination; Kid adds hands-off line-up,
                    no-dive floor, auto-flare (sink profile per airframe: spec.kidFlarePerS, the 737's quicker, 0101) and its de-crab
                    (0100: under 2.5 m, not climbing away, rudder lines the nose up with the track: driftDeg, yawRateRight; on the mains
                    with the nose wheel up, noseWheelDown false, the rudder turns it to the runway hold's heading; kidFinalGuide's line-up
                    banks low over the whole runway); kidFinalGuide is Kid's hands-off final (the
                    3° path, past the threshold only low over the first third, ≤ 2°, 0098;
                    flight cards in tests/flight/kidFinal.test.js); main.js adds Kid's autothrottle, gear/flaps
                    and soft landing. On the runway Kid and Learner hold its centreline with the
                    pedals (groundSteerRudder, 0110); at landing speeds shapeControls asks 5°/s more per degree (up to 1°), so the
                    rudder surface helps (0150: the nose tyre's grip can't hold a 737 against 20 kt alone; no yaw-rate damping,
                    it chattered through the nose wheel; Learner gets Kid's rudder on the mains too; the F-16 in 25 kt is 0158). Pilot never calls in (pure, flown headless in tests).
                    A first visit (nothing stored) flies Learner; a stored level wins (0059)
src/goAround.js     go-around drill (0047, lazy chunk loaded with the mission): pure state
                    machine (unstabilized gate → positive rate through 500 ft = complete,
                    landing anyway = capped D), the go-around grade; coach.js has its prompts
                    and in the missed approach the flap lever comes up a notch
src/stallDrill.js   stall recovery drill (0087, lazy chunk like goAround.js): the C172 at 4,500
                    ft over Grapevine Lake; pure state machine (armed → stalled → unstalled →
                    complete/failed), the grade (reaction, height vs POH 230 ft, bank, secondary
                    stall; held stick capped D, even when an assist unstalls it; secondary C; no
                    recovery without power; only a slow, idle stall counts) and drillAssist
                    (Kid/Learner stall protection off until the stall); coach.js picks its
                    prompts, their words are STALL_TEXT here. Every drill chunk adds its words
                    to coach.js DRILL_TEXT when it loads (0036: off the boot budget)
src/powerOnStall.js power-on (departure) stall (0191, lazy chunk; main.js loads both stall drills through it, the
                    idle one as its `idle` re-export): the C172 at 4,500 ft over Grapevine Lake, flaps 10 at 60 KIAS
                    (mission.flaps on the drill spawn); stallDrill.js's calls with the ACS's standards (FAA-S-ACS-6C
                    VII.C: ≥ 65% rated power (throttle 0.8 × engine.js's lapse at ~5,000 ft) or it stays armed, heading
                    ±10° from where the power came in, done above 1,500 ft AGL, Vx less 5 kt to complete; no height factor,
                    the ACS sets none); the nose never below 10° after it, or pushed past −10°, caps B. While it flies
                    again the flap lever steps up a notch (main.js moveFlapLever, as in a go-around).
                    drillAssist lifts Kid's/Learner's pitch cap (assists.js s.pitchUpMaxDeg) and Kid's guide raises
                    the nose to 20° at full power until the stall; its coach is powerOnPrompt through s.ds.
                    Cards: tests/flight/powerOnStall.test.js (flightModel.js has no left yaw at power: gap 0194)
src/deadStick.js    dead-stick challenge (0036, lazy chunk): the C172 3,500 ft AGL abeam
                    Addison with sim.engineFailed (flightModel.js no power whatever the
                    throttle, JSBSim fuel off; HUD "ENG OUT"/"THR OUT"; no autopilot, no
                    stabilized gate, idle/retard/bounce-power calls or engine tone). Its coach
                    (best glide 68 KIAS; glide on, "turn left now" for a 1 NM final, low/high
                    against the glide ratio by flaps and wind, POH Fig. 3-1) feeds coach.js as
                    s.ds; Kid's hands-off guide flies the same pattern at best glide (no dive
                    floor, autothrottle or auto flaps). The touchdown is graded on Addison
                    wherever it is (made the runway 30%; missed = D with the distance and why:
                    short, long or beside); ?debug openaeroDebugDeadStick puts it on a final
src/power180.js     power-off 180 (0189, lazy chunk, loaded in deadStick.js's place: the same calls,
                    sim.deadStick.spot): the C172 on a left downwind for Addison 16, 0.5 NM out, 1,000 ft
                    AGL, abeam the spot (the 1,000 ft aiming point, AIM_POINT_M), held there until the
                    first live frame (p180Step), then engine out. Coach: glide on until the way round
                    (base + final, flaps 20 on its last 600 m, the wind per leg) is within TURN_FT,
                    then a 90° base closing on the centreline; flaps 20/30 when they still reach. Kid's
                    guide flies it and sets Kid's flaps. Card: the spot 50% (ACS −0/+200 ft full marks),
                    the touchdown 50% (landing.js without its zone); short ≤ C, a stall above 50 ft ≤ D,
                    off 16's pavement the dead-stick's miss card. Flown in tests/flight/power180.test.js
src/pattern.js      traffic pattern (0048, lazy chunk): the C172 on a left downwind for Addison 16 at
                    1,000 ft AGL (AC 90-66C), 0.75 NM out. patternLeg names the leg around any runway
                    end (upwind, crosswind, downwind, base, final; left or right traffic), the turn
                    to start (base with the threshold 45° behind the wing, final a 20° turn's radius
                    out) and the height (1,000 ft, then ~4.2° down from abeam the numbers). Its
                    pt* words reach coach.js through s.ds (the landing coach takes the final);
                    Kid's guide flies the legs, and past the threshold the 3° path to the aim point
                    Joining (0187, pattern_entry_kads, mission.entry): entryLeg names inbound /
                    entry45 / downwind (joined) / base / final / inside (passing) around the join
                    point (the downwind line abeam the runway's midpoint, AC 90-66C §11.3);
                    entryTarget's pte* words, kidGuide's 45° line, then the circuit's. main.js runs
                    entryStep every frame, menu open or not (sim.pattern.ent; the angle is the last
                    straight track outside the line) and entryResult on the landing (the mission's
                    airframe only): straight in or never joined caps C; angle off 45° ±20°, joined
                    abeam beyond the pavement, height off 1,000 ±100 ft, through the entry above or
                    below it, crossed inside first, or outside 70-100 KIAS caps B, each named
src/engineOut.js    engine failure after takeoff (0104, lazy chunk): the C172 on all of Addison 16,
                    the engine quits at the mission's engineOutFt (300 or 700 ft). turnbackHeightFt
                    (reaction, a turn of 180° + twice the cut back from 2R beside, sink 1 + k(n²−1),
                    the glide back downwind, less the climb's spare speed) decides "you can turn
                    back" / "land ahead"; flight cards fly the window (tests/flight/engineOut.test.js).
                    Graded on Addison (deadStick.js's miss grader): ahead in a field ≤ B, a turn back
                    below the height or a stall ≤ D with what the turn cost; Kid glides ahead
src/rto.js          rejected takeoff drill (0107, lazy chunk): the 737 on DFW 35C, an engine fire
                    warning at 75-110 kt (below V1) on the roll; the engine keeps its thrust until the
                    levers close. Pure state machine (armed → fire → stopped / overrun / off / rotated),
                    the grade (reaction to idle, stop vs a 2.5 s + 14 ft/s² reference, centreline; D
                    capped for an overrun, off the side or a takeoff), the coach's steps (ranks join
                    coach.js RANK); the HUD banner says ENGINE FIRE — IDLE, BRAKES; Kid gets idle +
                    autobrake MAX. Flight cards: tests/flight/rto.test.js (25.109 accelerate-stop)
src/windshear.js    microburst windshear drill (0112, lazy chunk): the 737 on a 3 NM final to DFW 35C;
                    at 600 ft the shear (shearAt: +15 kt headwind, 35 kt of it lost in 15 s to a 20 kt
                    tailwind, a 1,500 fpm downdraft in the core fading out below 400 ft, 46 s) is added to
                    the METAR's air in main.js updateWind (addShearWind, windVec.y down). State machine
                    (final → shear → warning at 7 s → clear / failed), WINDSHEAR banner + callout, the AP
                    and its tutor stay off in the warning, no stabilized gate; graded on reaction to full
                    power, the pull-up to 15°, the nose held up (a dive below the attitude at full power, or
                    a nose held low, caps C), height lost, stick shaker; the ground is a CRASH. Kid: power
                    held through the outflow, then full power and 15° (its cap 12.75°), no gear/flaps; its
                    card scores only the result. Touch words say which way the stick goes (TOUCH_WORDS).
                    Cards: tests/flight/windshear.test.js (no reaction hits ~1.4 km short; thrust-only
                    loses ~460 ft; the escape ~150 ft; a dive for speed ~370 ft)
src/steepTurns.js   steep turns (0161, lazy chunk loaded with the mission): the C172 at 3,000 ft AGL over Grapevine Lake,
                    95 KIAS; a 360° at 45° of bank, then one the other way, graded to FAA-S-ACS-6C Area V Task A (entry
                    altitude ±100 ft, airspeed ±10 kt, bank ±5°, roll out on the entry heading ±10°): worst altitude and
                    speed (IAS through a 2 s filter: a gust's spike is not the pilot's), the share of each turn's middle at
                    45° ±5, the worst roll-out (a 720° counts its extra turn); outside a tolerance or under 90% of the bank
                    ≤ B, more than 200 ft off or under 30% of the bank ≤ D, not finished (500 ft, a stall, 150 s) D. Its stt* words reach coach.js through s.ds; Kid
                    and Learner get a 53° bank cap there (assists.js s.bankMaxDeg: full stick = 45°), Kid's guide flies the
                    turns (pitch for the path less α(1 − cos φ)) and Kid's autothrottle holds 95. sim.steepTurns is null once
                    graded (KEEP FLYING is free flight). Cards: tests/flight/steepTurns.test.js
src/aroundPoint.js  turns around a point (0211, lazy chunk loaded with `turns_around_point`, `aroundPoint: true`): the C172 at 90 KIAS,
                    1,000 ft AGL over the fields north-west of Alliance, a scenario 12 kt south wind (its `wind`, currentWeather()'s while
                    it flies; the spawn's airspeed kept as it arrives, refreshWeather) and a lit pole (makeMarker: three's classes
                    windsock.js already pulls in) half a mile ahead, the 1,500 ft circle off the left wing: the downwind entry
                    (FAA-H-8083-3C ch. 7). Held at the spawn until the player flies (power180.js's way); the circle starts abeam the
                    pole and ends after 720°. Graded on the distance's spread over the circles (the ACS sets no number: ±150 ft for a B,
                    ±350 ft an oval = D), its average against 1,500 ft, altitude ±100 ft, airspeed ±10 kt (2 s filter) and the steepest
                    bank (past 45° for 1 s ≤ B); 3 radii out, 500 ft off, a stall or 300 s fail, never reaching the pole fails. Its tpt*
                    words reach coach.js through s.ds; the HUD's pole readout (drawPole: an arrow to the pole from the nose and its distance against
                    the circle's, under the heading box in the takeoff call's slot; no active runway while it is live) because a high wing can hide the pole in a left turn (AFH p. 7-7). Kid: the guide's circleBankDeg (Vt²/d plus a
                    spring to the radius and radial damping, the handbook's tan φ = Vg²/(gR)), the autothrottle on 90, no auto flaps
                    while it is live; Kid and Learner get a 53° cap (full stick 45°). The card's track plot is src/trackPlot.js (an SVG
                    in results.js's chunk). Kept once graded (its wind flies on); another mission or airframe ends it (endGroundRef).
                    Cards: tests/flight/aroundPoint.test.js (one bank = an oval, D; banking for the groundspeed = A, four winds).
                    main.js holds it (or rectCourse.js's, or sTurns.js's) in sim.groundRef with grLib its chunk (grLibs caches them): all export the same calls
                    (create, live, simStep, coachWord, grade, PLACE, drawHud, kidGuide, makeMarker, seatMarker, debugSnap, SNAP
                    = openaeroDebug's field name).
src/rectCourse.js   the rectangular course (0223, lazy chunk loaded with `rectangular_course`, `rectCourse: true`): the C172 at 90 KIAS,
                    1,000 ft AGL over the same fields in aroundPoint.js's scenario 12 kt south wind, a 1/2 by 3/4 mile field (the
                    game's size: 3C gives none) with a lit pole at each corner, two left-hand laps half a mile (2,640 ft) off its
                    edges (FAA-H-8083-3C ch. 7: "one-half to three-fourths of a mile"; 3B's 1/4 mile is superseded), entered on the
                    downwind leg (east side, heading north) half a statute mile short of abeam (the AFH's downwind entry; ACS
                    PA.V.B.S3a's is 45° to the downwind). The distance is to the field's nearest edge or corner (fieldDistance,
                    signed), so the path asked is the field grown by 2,640 ft: legs and quarter circles from abeam each corner (the
                    game's cue). Held at the spawn until the player flies; the course starts abeam the field flying the left-hand way
                    and ends after 720° anticlockwise round its centre (swept falls in the sim's frame; +90° = 'wrongWay', failed).
                    Graded as aroundPoint.js (spread ±150 ft a B, ±250 ft a C, ±350 ft a D; average vs 2,640 ft, ±100 ft, ±10 kt,
                    45°); 3x the distance out, over the field, 500 ft off, a stall or 900 s fail. rc* coach words (the corner's roll by
                    the wind behind, the crab by the wind's side, which way when wide or close); the HUD's FIELD readout (an arrow to
                    the nearest edge); Kid's guide rectBankDeg (Vt²/R round the corners, led 60 m, a spring and damping on the legs,
                    i.e. a crab); the 53° cap, 90 KIAS, no auto flaps while live; the card's plot draws the field, the path asked (an
                    SVG rect with rx) and the corner poles (trackPlot.js track.rect). Cards: tests/flight/rectCourse.test.js (crab +
                    bank for the groundspeed = S in four winds, corners ~20° downwind / ~12° upwind as tan φ = Vg²/(gR); compass
                    headings with no crab and a fixed 20° = D)
src/sTurns.js       S-turns across a road (0224, lazy chunk loaded with `s_turns_road`, `sTurns: true`): the C172 at 90 KIAS, 1,000 ft
                    AGL over the same fields in aroundPoint.js's scenario 12 kt south wind, an east-west line of five lit poles
                    3,000 ft apart as the road (the game's: 3C names a road, fence or railroad; no real road is claimed), entered
                    downwind heading north 1,200 m south of the first pole (FAA-H-8083-3C ch. 7, S-Turns pp. 7-8 to 7-10: cross the
                    line at 90° downwind, "immediately" a 180° constant-radius turn, the bank steepest as it starts, wings level
                    "just as the airplane crosses", the next turn the opposite way, shallow first). Four 1,500 ft half-circles going
                    west, left (north) first; each half's middle is R west of where the Cessna crossed (centreX: the HUD, coach,
                    guide, drift check and grade all use the pilot's own crossing; the poles mark the spacing asked). Held at the
                    spawn until the player flies; starts crossing northbound within 1 R of the first pole, ends on the fourth
                    crossing back. Graded on the radius round each half's own middle (half-way between its crossings, foldHalf):
                    spread ±150 ft a B, ±250 a C, ±350 a D; the average within 200 ft of 1,500; the bank at each crossing (over 10°
                    a B) and the track off square (over 20° a B); ±100 ft, ±10 kt, 45°. Fails: banked the wrong way and 0.3 R east
                    of the crossing, or back over the road east of it ('wrongWay'), back under R/3 out ('shallow'), 3 R from the
                    half's middle, 500 ft off, a stall, 300 s. st* coach words: the roll-in ("about 30°/25°/20°") chosen once at the
                    crossing by the wind there and held while the wings are level; then "a little steeper / shallower" from the
                    player's bank against the law's (sBankDeg, ±BAND_DEG 6°), "good bank, hold it" inside it; "road ahead: start
                    rolling the wings level" once the half is R/2 out and ~4 s from the road, held to the crossing (first-timer
                    panel: words from the distance alone hooked a coach-following bot back over the road, D). The HUD's RADIUS
                    readout with an arrow to where the half should cross back (ROAD on the way in); Kid's guide sBankDeg (Vt²/d,
                    aroundPoint.js's spring and damping, eased to level from OUT_LEAD_S + OUT_S before the road); the card's plot
                    draws the road, the S asked and the poles in a 2.3:1 view (trackPlot.js track.sTurns). Cards:
                    tests/flight/sTurns.test.js (banking for the groundspeed = S in 0/12/18 kt and an oblique wind, wings within ~3°
                    over the road; the still-air 27° held = B in still air, D in the wind; each bank within 3° of tan φ = Vg²/(gR) at
                    its groundspeed; Kid hands off = S; a pilot flying by the coach's words alone completes, B or better)
src/slowFlight.js   slow flight (0164, lazy chunk loaded with the mission `c172_slow_flight`): the C172 clean at 95 KIAS,
                    4,500 ft AGL over Grapevine Lake; slow to the band and hold it, graded to FAA-S-ACS-6C Area VII Task A
                    (S5: altitude ±100 ft, heading ±10°, airspeed +10/−0; S4: no stall warning). The band is the airplane's
                    own: aero.js stallWarningKts for where the flaps are + 5 kt (C172 clean 63-73). Nothing runs until the
                    player starts flying (cockpitEntered && !modalOpen()); the height and heading are the start's. 45 s
                    inside every tolerance ends it (graded anyway at 90 s in the band's reach). The horn held 1 s ≤ C, outside
                    a tolerance or under 90% in the band ≤ B (on a day whose METAR raises the band, the share reads the IAS
                    through a 6 s needle average from the hold's entry, ACS App. 3 p. 77's "momentary" vs "continual" deviation,
                    and the 2 s speed under the band over 3 s at a stretch counts as out, 0208; Kid's reasons say what the plane did), more than 200 ft off ≤ D; a stall, 500 ft or 120 s without
                    slowing fail (D). Its sfw* words reach coach.js through s.ds. Kid: the guide holds the height and heading
                    (≤ 10° bank) and the autothrottle slows 1 kt/s to the band's middle; main.js zeroes sim.apAt.trim on
                    'holding' (wound up through the slow-down, it sagged the Cessna under the band). Kid/Learner's α
                    protection (stall α − 4°) still lets the speed reach the horn. Cards: tests/flight/slowFlight.test.js
src/emergencyDescent.js emergency descent (0209, lazy chunk loaded with `c172_emergency_descent`, `emergencyDescent: true`): the C172
                    clean at 100 KIAS, 5,000 ft AGL over Grapevine Lake; once the player starts flying (cockpitEntered && !modalOpen())
                    "smoke in the cockpit" and a level-off 3,000 ft lower (the start's MSL, rounded to 100 ft; the words name it,
                    descentWords). FAA-S-ACS-6C Area IX Task A (S4 bank 30-45°, S5 airspeed +0/-10, level off ±100 ft) and
                    FAA-H-8083-3C ch. 18 (idle, the bank, never past VNE/VFE); the 172S POH has none, so the speed is its VA: band 95-105
                    KIAS (2 s filter). Graded on the time to the level-off (fail at 240 s; < 1,000 fpm ≤ D), the share of the held descent
                    (5 s in to 300 ft above) in the band and the bank, and the level-off held 15 s (entered within 100 ft, or the descent
                    stopped within 500 ft above it; the hold counts only under 300 fpm). VNE/VFE 0.5 s (aero.js speedLimitKts), the raw seat g
                    past +3.8 for 0.15 s, a stall, 300 ft through, levelled > 500 ft high or 240 s: failed (D); a straight dive ≤ C; fast,
                    slow, the bank (45° + 1° grace), power over 0.1, the seat's g through a 2 s filter (METAR bumps: 0.6-1.9 g in 25G38)
                    under 0 or over 2.5 ≤ B. The HUD speed bug (coachKts) is 100 ± 5 in the drill.
                    Its edw* words reach coach.js through s.ds. Kid: the guide banks 40° right, walks the path (from -9°) down for 100 KIAS at
                    idle (main.js kidIdle), levels off on a 10% lead and the autothrottle holds 95; Kid and Learner get a 47° bank cap
                    (full stick 40°). Cards: tests/flight/emergencyDescent.test.js
src/upset.js        unusual-attitude recovery (0174, lazy chunk loaded with its two missions, `upset: 'high' | 'low'`):
                    the C172 spawns level at 100 KIAS, 5,000 ft AGL over Grapevine Lake; 1.5 s after the player starts
                    flying (the sim runs behind the start screen, so never before) the instructor hands it over
                    (applyUpset): nose-high +35°, 60 KIAS, slowing; or nose-low −25° in a 60° left bank, 130 KIAS.
                    Recovered = wings ±10°, nose ±5°, ≥ 70 KIAS for 1 s. Graded on time, height, the order
                    (FAA-H-8083-15B pp. 7-27/7-28: nose-high power, nose down, wings; nose-low idle, wings, ease back;
                    out of order ≤ B) and peak g; failed (D) by a stall, the stall warning (α within 3°) after 3 s,
                    VNE, +3.8 g, 20 s, or, on Pilot, hands off the whole way (the game's stick-fixed Cessna comes round
                    itself). "Hands off" and a pull in the bank (named) read the player's own stick (main.js
                    sim.pitchIn / rollIn), never the assists' output. Its ua* words reach coach.js through s.ds.
                    Cards: tests/flight/upset.test.js
src/noFlap.js       no-flap landing lesson (0210, lazy chunk loaded with `kads_16_no_flap`, `noFlap: true`, Drills group): the C172 on
                    a 4 NM final to KADS 16 with the flap lever stuck at 0 (main.js moveFlapLever refuses it with a toast; Kid's
                    autoConfigure flaps are held at 0). The coach's target is 70 KIAS (POH Section 4 NORMAL LANDING: 65-75 flaps up),
                    band 65-80 (ACS +10/-5, half the gust) from 500 to 50 ft: under it "too slow for no flaps" caps C, over it B. Graded
                    at the stop (as the short field): the zone's full marks run 50 m further (to 650 m, ~the first third: the flown float; stretched in a tailwind), the touchdown speed
                    against the flaps-up stall (53 KCAS), and a "Landing roll" row beside flaps30RollFt (the same braking from the same
                    ratio over the flaps-30 stall, (48/53)^2 in calm air; "est.": within 15% of a flown flaps-30 landing with brakes, ~20% over without).
                    Cards: tests/flight/noFlap.test.js (AFH ch. 9: a higher nose, a later, faster touchdown, a longer roll)
src/shortField.js   short-field landing lesson (0181, lazy chunk loaded with `kads_16_short_field`, `shortField: true`, in the Drills group
                    though it flies at Addison): the C172 on a 3 NM final to KADS 16, flaps up at 70 KIAS (POH Section 4's checklist:
                    65-75 flaps up, FULL DOWN 30°, 61 KIAS until the flare, idle after the obstacle, heavy braking). Flown on the PAPI's
                    3° path, which crosses the threshold at ~47 ft of wheels: Fig. 5-11's 50 ft obstacle. main.js gives the landing
                    coach 61 as its target (its slow/fast are then the ACS band, 61 +10/-5) and FULL_FLAPS (30°: the game's C172
                    landing flaps are 20°), the gate GATE_VREF 56 (61 is under the 62 Vref), Kid 30° flaps, 61 KIAS and a path
                    kidLiftM lower (its flare floated past 1,000 ft on the PAPI's; Kid crosses the threshold ~27 ft up), the coach's
                    flare at 20 ft (FLARE_FT). The landing waits for the stop (checkBounce): graded at < 3 kt, a taxiway exit under
                    15 kt or 60 s (off faster: D); the zone from the first 1,000 ft (full marks 360-1,000 ft, past it ≤ C; both
                    stretched by note 2 in a tailwind), the touchdown speed against the sim's calibrated 48 kt stall (POH 40 KIAS),
                    the roll against pohRollFt (Fig. 5-11 by pressure altitude and °C, note 2's wind; > 1.15x ≤ B, > 1.5x ≤ C),
                    the brakes' delay; out of the band or not at 30° by 500 ft ≤ B (not Kid); a bounce keeps its cap. Its own
                    "Next time" tip (landingTip.js defers) and strip zone. Leaving 500 ft or the runway again re-arms it.
                    Cards: tests/flight/shortField.test.js, kidFinal.test.js
src/softField.js    soft-field takeoff lesson (0182, lazy chunk loaded with `kads_16_soft_field`, `softField: true`, Drills group):
                    the C172 on all of Addison 16, flaps 10, with sim.surfaceMu = SURFACE_MU (0.07, Raymer's soft turf: a game
                    surface, said in the blurb; gear.js rolls every tyre at it). AFH ch. 5's technique: stick back from the start,
                    the nose ~11° up (PITCH_DEG, the tail call above 12°), lift off slow, level in ground effect to 70 KIAS, climb
                    at Vy 74. Its prompts reach coach.js through s.ds / s.dsGround. Graded at 200 ft (checkSoftField: the landing
                    grade skips it until then): the nose wheel's mean load over its static share from 20 kt to the lift-off, the
                    lift-off speed, the wheels' peak height before 70 kt (Kid: the plane's climb); the tail ≤ B (not Kid), a settle-back ≤ C
                    (not Kid), an overrun, run-off or no lift-off ≤ D. Every tyre rolls at the same μ, so the Handbook roll
                    wins by the wing's early lift and slower lift-off, not a lighter nose tyre: nose-wheel bogging is not
                    modelled. The takeoff callouts are off in it (it lifts off under Vr). Cards: tests/flight/softField.test.js
src/shortTakeoff.js short-field takeoff lesson (0225, lazy chunk loaded with `kads_16_short_field_takeoff`, `shortTakeoff: true`, Drills
                    group): the C172 on all of Addison 16, flaps 10, the brakes set at the spawn (main.js startDrills). POH Section 4's
                    checklist (p. 4-16: flaps 10, brakes, full throttle, release, slightly tail low, 56 KIAS until clear) and AFH ch. 6
                    pp. 6-10 to 6-12. The coach (s.ds / dsGround): flaps, full power on the brakes, "let the brakes go (B)" (and again if
                    they go back on mid-roll; a 10 s stop on them ends it), the nose down to ROTATE_KTS 45 then "tap ↑" to about 11° (the ease
                    call looks 0.5 s ahead on the pitch rate: the arrow key raises the nose on the mains up to ~65°/s at 60 kt in
                    flightModel), "Flying!" from 5 ft (the c172 card's rotation: the game's Cessna lifts off ~53-54 KIAS against Fig. 5-5's
                    51), 56 to 50 ft (slow/fast at -3/+4), then Vy 74; graded at 200 ft. The distances run from the brake release against
                    Fig. 5-5 (pohTakeoff: pressure altitude, °C, note 3's wind; the table at the release, st.poh): roll and 50 ft, the
                    lift-off speed, when the nose came up (pitch ≥ 3° on the runway), the speed at 50 ft (no dip under 51 from 20 ft),
                    the roll's centreline. Caps: 50 ft past x 1.15 ≤ B; not Kid: flaps not 10 at the lift-off, the nose up > 8 kt early
                    (the AFH's premature lift-off: the game's Cessna pays little distance for it, so it is graded as technique), the tail
                    ≤ B (Learner: named, uncapped); a settle-back ≤ C; overrun/run-off/stop ≤ D (a lift-off, settle and stop named so);
                    a tailwind past note 3's 10 kt is said on the card and lifts the x 1.15 cap. The brakes let go before full power is named, not capped (AFH p.
                    6-11: not established to shorten the run; the sim agrees). Kid: its brakes come off at full power (the chunk clears
                    sim.brakesOn), its card is the roll and the 50 ft. The takeoff callouts are off in it. tests/unit/shortTakeoff.test.js,
                    tests/flight/shortTakeoff.test.js (both models: POH technique S, early rotation B, flaps up D), e2e shortTakeoff(.mobile).spec.js.
                    The hot-day takeoff (0226, `kads_16_hot_takeoff`, `shortTakeoff: true, hot: true`; createShortTakeoff(end, true)):
                    the same lesson on a scenario day, st.wx = hotWx (38 °C, 29.92, calm, live false: main.js currentWeather returns it
                    while the lesson is loaded, so the start screen's DA line reads 3,500 ft (scenario, 38 °C) and the ribbon SCENARIO WX;
                    another mission gives the day's weather back). hto* words on the brakes give the density altitude and Fig. 5-5's roll
                    against a cool day's (15 °C, same field), the speeds stay the short field's; past 50 ft above FLAPS_UP_KTS 60 (POH step
                    8) st.flapsUp lets main.js moveFlapLever raise the lever a notch and the coach says flaps up; graded at 400 ft. The card
                    puts each distance beside the 15 °C one and adds the climb from 200 to 400 ft against POH Fig. 5-6 (pohClimbFpm, p.
                    5-17: 625 vs 701 fpm at Addison; off Vy ±8 kt held to 60 and named). A reject (power under half below 51 KIAS) is
                    judged by rejectCall: the roll still needed to 54 KIAS (the game's lift-off) on a = A − B v² fitted through 15 kt and
                    now, against 0.75 of the runway left: the right call grades A (90), a needless one D. The acceleration is measured
                    only at the power held with the brakes off; the reject is judged from where that ended (st.cut), and only after 1 s of
                    steady power at half or more (physics panel: averaged through a ramped throttle and brakes, a needless stop read A).
                    The chunk reads the unrounded ground speed (flightModel.js rounds sim.gsKts: its per-frame derivative made the fit
                    read Infinity, an A, on a normal reject) and a fit's acceleration is floored at 0.3 of the measured one. The climb
                    is the energy height's rate (Δh + (v0² − v1²)/2g: a speed traded for height is not climb), and past the obstacle the
                    coach says sinking, fast, "let the speed build" and, back on the runway, hold the attitude (first-timer panel). The game's Cessna flies away
                    when hauled off where a cool day lifted off (no settle-back, printed): the card shows a slower lift-off, no cap.
                    tests/unit/hotTakeoff.test.js, tests/flight/hotTakeoff.test.js (both models: hot/cool roll x 1.15-1.23 vs the POH's
                    1.18, climb x 0.83-0.95 vs 0.89, POH pilot S, the reject estimate x 0.83-0.97 of the roll flown), e2e
                    hotTakeoff(.mobile).spec.js.
src/xwTakeoff.js    crosswind takeoff lesson (0220, lazy chunk loaded with `kads_crosswind_takeoff`, `xwTakeoff: true`, Drills group):
                    the C172 on KADS 16 flaps up, full length, in the wing-low lesson's wind (wingLow.js liveSuits/scenarioWx: Addison's
                    own live METAR 5-15 kt across, else 12 kt from the right, labelled SCENARIO; frozen once the roll starts). AFH
                    FAA-H-8083-3C ch. 6 pp. 6-6 to 6-9: the coach (through coach.js dsGround/ds) names the stick (A/D, or "stick
                    right" on touch) before the power, asks for full aileron into the wind to 40 KIAS, then to ease it, calls the
                    centreline's pedal (Q/E or the RUD buttons, the wing-low lesson's touch pedals), "ease back" at the POH's 55 KIAS,
                    the sideslip under 50 ft and the crab (and drift either way) from 50 to 200 ft. checkXwTakeoff grades at 200 ft
                    (drillCard): the roll's widest centreline excursion, the time-weighted aileron into the wind to 40 kt, the
                    lift-off (speed, tapered past Vr + 20; early < 50 kt, the downwind wing low and a > 5° bank into the wind named),
                    the ground track against the runway from 50 ft (mean within 3° = the crab within the wind correction angle ±3°;
                    the crab itself shown, not graded) with the distance off the extended centreline at 200 ft (> 100 ft caps B,
                    > 500 ft D); a skip (back on the runway after the lift-off) caps C, off the side/overrun/no lift-off caps D. Kid: the
                    centreline and the lift-off only (its pedals and its hands-off climb flew the rest); Learner's card notes its
                    pedals. The roll starts at half power. A latched touch pedal resets at the lift-off. checkTouchdown skips a skip
                    and the roll that ended the lesson; the landing coach's "touchdown" stays off while it flies. tests/unit/xwTakeoff.test.js,
                    tests/flight/xwTakeoff.test.js (the handbook's takeoff, no aileron, no crab), e2e xwTakeoff(.mobile).spec.js.
src/wingLow.js      wing-low crosswind landing lesson (0188, lazy chunk loaded with `kads_crosswind_wing_low`, `wingLow: true`, Drills
                    group): the C172 on a 2 NM final to KADS 16 at 70 KIAS, flaps 10 (a game choice after POH p. 4-34's "minimum
                    flap setting" in a strong crosswind; the landing coach asks for FLAPS). Its wind is currentWeather()'s while it
                    flies (lessonWx): Addison's own live METAR when it is 5-15 kt across with gusts within the POH's demonstrated 15
                    and ≤ 2 kt of tailwind, else a scenario 12 kt from 90° right of the runway (labelled SCENARIO); chosen per
                    report object, frozen once the player flies; before then refreshWeather moves the spawn's velocity with the air. AFH
                    ch. 9 (pp. 9-15 to 9-17): the coach names the wing and the pedal from that wind (keys Q/E, or the RUD buttons on
                    touch), calls a nose > 5° off the runway under 300 ft and "upwind wheel first" from 50 ft, then hands the flare
                    to the landing coach. checkWingLow records the first touchdown's bank into the wind, the groundspeed across
                    the nose, the nose against the runway and the first main (gear.js wheelLoads; on JSBSim, which reports none,
                    the bank). wingLowResult (at the touchdown, before the bounce cap): the flare factor drops its bank penalty up
                    to 6°, the four rows (wing, drift, nose, wheel) take 30% of the score, a nose > 3° off caps B. The AFH's "just
                    enough bank to cancel the drift" is graded as the wing's side (≥ 0.5° into the wind) and the drift (full marks
                    ≤ 1 kt), not a fixed band: a correct landing banks ~0.2° a knot (1° at 5 kt). Drift > 2 kt, a level or wrong
                    wing, both mains and the downwind wheel first are named, uncapped. Kid: the landing's own card (its de-crab
                    flew the wing and the nose). Its own "Next time" tip. The coach's centreline calls are the lesson's (more or
                    less wing, not "bank gently", which would level the upwind wing) and so is the flare call under 30 ft (the
                    wing stays down); the wind strip says R/L WING DOWN (gateVerdict.js, not "aim into it", a crab). The touch
                    pedals (#touchRudder, the trim rocker's slot under the left thumb, which the lesson hides; Pilot and
                    Learner): a tap steps sim.touchYaw 20% and it stays (held, 0.6/s more), the other pedal brings it back,
                    centred on the runway after the touchdown; a released pedal must not hand Learner's rudder back to the
                    coordination, which undoes the slip. Cards: tests/flight/wingLow.test.js (both models, harness.js crosswindLanding)
src/noXr.js         a stand-in for three's WebXRManager (vite.config.js aliases WebGLRenderer's import to it): XR
                    off, ~3.7 kB gz off boot (0174). tests/unit/upset.test.js checks it has every `xr.` member
                    three's WebGL renderer reads outside a presenting session. Want WebXR: drop the alias.
src/apTutor.js      autopilot "show and teach": what it is doing and why, per phase (pure
                    state machine like coach.js); shown in the coach card, spoken, Your turn.
                    A lazy chunk fetched right after boot (0091); its on/off flag and blank
                    state are src/tutorPrefs.js, at boot
src/trim.js         Pilot's pitch trim (0094): trimStep moves sim.trimAlphaDeg, 9%/s of hands-off
                    speed ([ ] / Numpad 7 1, the touch rocker by the throttle, the gamepad's right
                    stick), stops 4° short of the stall and at spec.vneKts; trimSpeedKts is the
                    HUD's amber T speed. Not under autoTrim, the F-16's pitchFbw or JSBSim.
                    takeoffTrimAoaDeg (0141): the takeoff spawn's trim, flaps up Vy where spec.vyKts is
                    published (the C172's 74), else 1.2 Vr
src/autopilot.js    autopilot control laws (pure) + weathervane term + trim AoA. **Sign
                    conventions (pinned by tests):** aileron + = roll right, elevator + =
                    nose down, rudder + = yaw right; body rates: angVel.x + = nose up,
                    angVel.y + = nose left, angVel.z + = roll left.
src/magvar.js       magnetic variation (0078): WMM-2025 2.7° E over DFW (NCEI, cited); the HUD heading,
                    HDG, NAV1 runway course and tutor read magnetic (°M), physics/geometry/wind stay true
src/geo.js          Web Mercator tile math, lat/lon → sim metres, Esri tile URLs
src/terrain.js      the one ground truth: baked DEM (public/terrain/dfw-dem-v1.bin, from
                    AWS Terrain Tiles via scripts/bake-terrain.mjs) + every runway
                    flattened onto the plane through its surveyed end elevations.
                    ground.heightAt(x, z) → sim Y; physics, AGL, runways, PAPIs read it
src/ecef.js         WGS84 ECEF ↔ geodetic ↔ sim (geoid plane fit), rigid ECEF→sim matrix
src/googleSession.js  the billable part of Google 3D Tiles: one root per page, quota
                    back-off, signed URLs, usage counters (pure, tested)
src/photorealLazy.js  boot stand-in for photoreal.js (same API, idle until Fly loads the chunk) +
                    photorealAllowed (0084)
src/photoreal.js    Google Photorealistic 3D Tiles (lazy 3d-tiles-renderer): exact per-
                    vertex ECEF → sim remap on load, vertical calibration against runway
                    thresholds, attribution, ?debug usage readout
src/tileTree.js     quadtree LOD selection for the streamed imagery (pure, tested)
src/terrainLod.js   streamed Esri imagery draped on terrain.js: per-tile height grids with
                    skirts, hillshade in vertex colours, load queue, LRU cache; reset() drops it
                    when the WebGL context is lost (0034: main.js pauses behind #gfxLost, Resume
                    after restore, Reload after 5 s); a failed tile is drawn plain olive and counted
                    (stats.failed)
                    (0248: when WebGL cannot start at all, main.js leaves `renderer` undefined, sets
                    gfx.unsupported, shows the start screen's #gfxNone notice, disables Fly and ✕
                    and never starts the render loop; tests/e2e/noWebgl.spec.js launches without WebGL)
src/imageryStatus.js  (0236, lazy: fetched with the first failed tile) the imagery verdict: after
                    5 s of flight, failed > 0 and none loaded (or > 3x loaded) swaps #creditsFree's
                    Esri credit for "Satellite imagery unavailable: showing terrain only" and toasts
                    once per page (20% down, or 66% on a short landscape phone: clear of the horizon
                    band; held below 500 ft in the air); not while photoreal or Grid is on; the next
                    loaded tile restores it
src/sun.js          real sun (NOAA solar position) over DFW, Now/Dawn/Noon/Dusk/Night presets
                    (each with its moment, `at`), sky zenith/horizon/glow, haze (= horizon) and
                    light colours by sun elevation; night ambient keeps the imagery moonlit
                    defaultTimeMode (0151): the boot's When? is Noon (the Day chip) while the live sun is
                    below -6° (civil twilight), else Now; nothing stored, Live one tap away
src/sky.js          the real night sky (pure, tested): sidereal time, J2000 → sim rotation, the
                    Moon's topocentric position + illumination, nightness, star colours
src/skyDome.js      lazy chunk after boot: atmosphere dome (sun disc/halo, twilight glow, deeper
                    towards space with altitude), Yale BSC stars (public/sky/stars-v1.bin from
                    scripts/bake-stars.mjs), the Moon with its real phase, METAR cloud layers
src/layerFog.js     pure, carried by skyDome.js's chunk (0252): each BKN/OVC layer (ceiling: 14 CFR 1.1) fogs the camera
                    on any flight (~120 m in it, ramps over its bottom and top 60 ft, a 1,000 ft thick layer: a game
                    choice); main.js updateSkyAndLights sets scene.fog.density each frame from the camera's height above
                    the field flown to (else DFW's datum, as setClouds), the report's visibility outside it; the low-IFR mission keeps cloudFog
src/nightGround.js  shader patch on the ground's MeshBasicMaterials (terrainLod, photoreal):
                    moonlit grade after sunset + street lights on the asphalt (world space)
src/runwayLights.js lazy chunk: edge/centreline/threshold/end lights and ALSF-2/MALSR approach
                    lights with sequenced flashers, one Points draw (layout pure, tested); on at night or under 5 SM
                    (its update). The centreline is colour-coded per direction (0234, AIM 2-1-5 / AC 150/5340-30J 3.3.1.2: white, red/white
                    from 3,000 ft to go starting with red, red from 1,000 ft; a fixture both ends see white is one omni point,
                    else two directional ones) and every centreline runway's ends have touchdown zone bars (LIGHT.tdz, 3+3 white
                    every 100 ft from 100 ft to 3,000 ft or half the runway under 6,000 ft, inner lights 36 ft apart, facing the approach;
                    a simplification: every end of a centreline runway gets them, not only the Chart Supplement's TDZL ends; drawn at
                    0.6 size and intensity so the rows stay apart on final). One airport beacon per field (0251, LIGHT.beacon, AIM 2-1-9 +
                    the 5010 record: white and green in turn, BEACON_FPM 27 a minute, `beaconLight` pure; `beaconOn`: night, or by day under 3 SM or a 1,000 ft ceiling; 15 m up near the
                    runways' centre, moved 300 m off any runway it would sit on: approximate, no survey; ?debug beaconAt(id)). Re-exports landingLight.js, so the landing light shares its chunk (no boot name)
src/runwaySigns.js  runway distance-remaining signs (0235, in runwayLights.js's chunk, added beside its group on 'added'):
                    AC 150/5340-18H ch. 2 preferred method (double-faced, one side: left of the le end's direction; half the
                    excess over whole thousands added at each end; near side 60 ft off the pavement edge, Table 2-1 size 4; one black cabinet, both faces as wide).
                    Simplified: every runway gets them (2.1: frequent turbojet ops), not switched with the edge lights.
                    One merged mesh + a 512x256 canvas atlas (plain Texture: no boot preload), one draw, not culled, unlit (same by day and night).
                    Standard layout on every runway, not a survey of any field's own signs. ?debug: openaeroRunwayLights.signs (count)
src/landingLight.js the landing light (0076, in runwayLights.js's chunk): a grid over the beam's footprint on terrain.js heights
                    (lifted 0.3 m + 0.4% of the distance over the coarser drawn tiles), drawn twice: dst · (1 + k) (the ground's colour)
                    and k · PAVEMENT added (the near-black runway decals); k = gain · cone · cos(incidence) / r², a display gain on the
                    sRGB frame tuned by eye (poolK, FRAG, footprint, lampAxis: pure, tested), faded by the scene fog both ways;
                    lampGain = GAIN · uNight⁴ (nothing while the sunset sky is bright, 0 by day: hidden). Re-laid only when the lamp
                    moves past the grid's margins; no per-frame allocation. A faint beam cone in outside views and the replay. LAMPS
                    (placement, aim for the landing attitude, spread; approximate; the F-16's on the nose gear) here, not in boot
                    aircraft.js. On at every new flight; off climbing through 10,000 ft MSL, on descending (AIM 4-3-23 encourages
                    them below 10,000 ft); L (not in a form field) or the menu's #btnLandLight (💡; "Landing light" from lg); not stored.
                    ?debug: window.openaeroLandingLight (as runwayLights.js/windsock.js set their own ?debug handles)
src/shadow.js       the aircraft's ground shadow (0190, in runwayLights.js's chunk, made by its createLandingLight wrapper on the group's
                    'added'; a dynamic import of its own would add a preload-map entry to boot): the drawn airframe's top-down silhouette
                    (rasterised once per airframe, idle time, from the root's visible lit meshes into a 128 px canvas Texture, no readback), a 4-vertex quad
                    in the body's x-z plane through the main wheels (spec.gearHeight under the CG) projected along main.js's sun light onto terrain.js heights where the shadow falls (lifted
                    0.15 m + 0.4% of the camera distance, ≤ 1.5 m, polygon offset like the landing light). shadowOffset (h / tan el, away from the
                    sun), shadowOpacity (0.55 by day, fades in from a 3° to a 10° sun, out from 400 to 600 ft AGL, × (1 - the METAR's
                    largest layer coverage²)), cloudCover: pure, tested. scene.onBeforeRender chained; follows the root, so the replay
                    too; every view and level. ?debug: window.openaeroShadow (state: visible, opacity, sunElevationDeg, aglFt, offsetM)
src/touchdownFeel.js touchdown you can feel (0147, in runwayLights.js's chunk like landingLight.js): at each contact main.js touchdownBuzz
                    counts (first touchdown and re-contacts) touch() plays a synthesized tyre chirp (band-passed noise) and, from
                    240 fpm, a thump (95 → 40 Hz + an overtone a phone speaker plays) on audio.js's ctx (only while it runs, not behind a menu), louder with the sink (touchdownFeel: pure, capped at the 600 fpm
                    crash line; a belly landing: the thump alone), and puffs smoke at both mains' axles from 100 fpm: a pool of 6 sprites on one DataTexture, drifting downwind,
                    animated by its own rAF on the wall clock for 1.4 s (no render-loop call). A game-feel cue by the sink, not a tyre
                    spin-up model. Reduced motion: no puff; sound off: silent; Kid: a light chirp only. ?debug window.openaeroTouchdownFeel
src/buffet.js       stall buffet (0079, in runwayLights.js's chunk, created by its createTouchdownFeel wrapper on the group's 'added'): buffetIntensity (pure) 0 below 85% of aero.js stallAoaDeg on |α|, smoothstep
                    to 1 at the stall angle (1 past it): ~2.5-3.5 kt above the C172's stall, after the Vs + 5 horn. wingBuffet: the stall angle where the
                    flaps are (flapPos, in transit too) and × (IAS / Vs)² capped at 1 (a tail slide hardly shakes). createBuffet sets
                    scene.onBeforeRender/onAfterRender: the AoA smoothed ~0.15 s, a camera shake (shakeAt into a scratch object, ≤ 0.35° pitch,
                    11/17 Hz; yaw 40%) only in the Cockpit 3D and Wing Tip views, put on after the camera's pose and taken off after the draw (the
                    HUD's projections never see it), and a 300 Hz low-passed noise rumble wobbling at 9 Hz on audio.js's ctx (only while it runs
                    and sound is on; its noise made in idle time, its nodes stopped 2 s after the buffet ends). Off on the ground, paused,
                    behind the start screen, in the replay. Reduced motion: no shake, #buffetCue (the screen's edge, inside the safe area, glows
                    amber by the intensity; z 15, under the panels) instead. Never feeds the physics. Kid's and Learner's AoA caps stay under
                    its onset (the F-16: 0.007 at their 24°; its limiter's ~25° and Kid's flare cap 0.2). A full-stall touchdown's hold-off
                    (the C172 a knot above Vs) buffets ~0.66. Cards: tests/flight/buffet.test.js. ?debug window.openaeroBuffet
src/fuel.js         the Cessna's fuel (0162, in runwayLights.js's chunk, created with buffet.js on the group's 'added'; Pilot only):
                    53 gal usable, burnt on the sim clock (scene.onBeforeRender, sim.simTime) at the POH Fig. 5-8 lean flow for the
                    brake power: torque × rpm, the torque engineN × engine.js's piston lapse (inlined with the ISA and the altimeter
                    setting, pinned by a unit card), the rpm engineSound.js engineRpm's (fetched lazily, passed in: a static import
                    cost boot 20 B); at each Fig. 5-8 row's KTAS the model turns its rpm within ~1% and makes its power within ~4
                    points (Fig. 5-8's rows are one line of % BHP, extended past 40-83% along its end segments). A ground spawn starts full, an airborne
                    one less Fig. 5-7's 1.4 gal start/taxi/takeoff and its climb fuel. Dry: sim.engineFailed (the dead-stick path, ENG
                    OUT) and sim.fuelOut (the results card's FUEL EXHAUSTED). #txtFuel (the weather ribbon, panels shown) / #txtFuelCell
                    (desktop clean view: a 7th cell in #topRow's strip, #fuelCell; never on a touch screen) /
                    #txtTouchFuel (over THR, inside the throttle's 64 px: two lines): "FUEL 50.2 GAL 5h31" (the hours left at this
                    burn, only at Fig. 5-8's 40-83% power, else gallons alone), amber under a fixed reserve (45 min at 75%, ~7.6 gal). main.js loadScenario nulls sim.fuelGal (fuel.js then refills and clears fuelOut);
                    Kid/Learner and the jets have none (a level change reloads the mission). Cards: tests/flight/c172.test.js
                    (Fig. 5-8 rows' rpm and power; burn; Section 1's 518 NM / 4.26 h and 638 NM / 6.72 h); ?debug window.openaeroFuel
src/windsock.js     wind cones (0027, lazy chunk after boot): one beside every runway end's touchdown zone
                    (~1,000 ft in, ~300 ft left, clear of every runway), streaming downwind in its own field's
                    METAR (the flown field: sim.wx), lifted by drag ∝ V² to straight out at 15 kt at the cone (AC 150/5345-27)
                    and swung there as a damped pendulum on the sim clock; gusts and the log-law thinning are
                    weather.js's, passed in. Two InstancedMesh draws; a minimum 0.7° on screen (≤ 7x) at range;
                    lit at night. ?debug: openaeroDebug().windsocks (debugScreen.js reads the handle), window.openaeroWindsocks
src/wake.js         wake-turbulence lesson (0115, lazy chunk loaded with `kdfw_35c_wake`, `wake: true`, the C172 on a 5 NM
                    final to KDFW 35C at midday): AIM 7-4-6, behind a larger aircraft on the same runway, stay at or above
                    its path, note its touchdown point, land beyond it. Once the player starts flying (sim.wake.ready),
                    traffic.js spawns its jet on the player's own end 2 NM closer in (wakeSpawnFor; none in a tailwind over
                    10 kt, inside 3.5 NM or after dark: coached and carded), kept on a struggling device, and records its
                    CG height along the final (5 m bins) and its touchdown point into sim.wake. While the chunk loads no
                    parallel jet spawns; a jet whose wake is no longer sim.wake (a reload) is dropped. wakeStep checks the
                    player's CG inside 2 NM to where the jet's path was 100 ft up (20 ft under for 2 s = below); wakeResult
                    rescores the touchdown zone from the jet's point (full marks 30-750 m past it) and caps short or below
                    at C. The gate's glideslope and the coach (wkHigh, wkAim on the 3° path: it lands short) accept 3° up to
                    Kid's path (kidLiftM: 100 m + 10 m per headwind knot past the jet, 675 m expected until it lands;
                    assists.js kidFinalGuide liftM). No vortex is simulated (the card says so). Cards:
                    tests/flight/wake.test.js, kidFinal.test.js (Kid lands beyond it from 20 kt headwind to 10 kt tailwind)
src/traffic.js      ambient traffic (0080, lazy chunk fetched by runwayLights.js's touchdown-feel hook, as fuel.js is):
                    one 737 at a time on a parallel final into DFW (only while the player's end is at KDFW; same flow,
                    2,500 ft+ beside the player's runway first, JO 7110.65 §5-9-6; placed never on their runway and
                    ≥ 1 NM from them, not kept apart afterwards: no collision; none on an end with over 10 kt of
                    tailwind, none after dark (uNight > 0.5: no lights yet)), the first one 5 s into a flight and 2.5 NM
                    closer than the player (1.5 NM at least: ~20° off the default final's nose, just inside a phone's portrait
                    view), later ones 4-8 NM out after a 40-90 s gap. Flown by stepFlightModel and the
                    autopilot's glidepath/flare/autothrottle laws at 1/60 s on the sim clock; its localizer is a track
                    law with a slow integral (main.js's heading law weaved in 18 kt of crosswind) and it de-crabs in the
                    last 2 m; its own wind from sim.wx at its own height (never sim.windVec: the windshear drill's
                    microburst); autobrake 2 (3 on 9,300 ft or less, MAX with under 1,800 m left), gone at 30 kt; drawn
                    with aircraftModel.js's twin-jet copy.
                    The flight model comes in as main.js `sim.fm` (importing flightModel.js, or autopilot.js without
                    assists.js, from a lazy chunk split aero.js out of boot; three's Group split Object3D). Off for the
                    flight once resScale sits at 1 on a screen above 1x. Cards: tests/flight/traffic.test.js (every
                    KDFW end lands in the touchdown zone). ?debug: window.openaeroTraffic()
src/world/          the Rapier world (0043; @dimforge/rapier3d 0.21, Apache-2.0, the non-compat build): physicsWorld.js (pure,
                    flown in Node by tests/unit/physicsWorld.test.js) is one World on a fixed 1/60 s step (≤ 15 a frame), a flat
                    fixed cuboid whose top runs through terrain.js heights at both ends of serviceRoad.js SERVICE_ROAD (~200 m
                    N-S on Terminal C's east ramp at KDFW, lon -97.0344, read off the imagery: approximate) and its return lane
                    beside it (laneOffsetM, a full-lock U-turn's diameter), and ONE tow tractor (3 t box + seat + tow bar, four
                    sprung wheels on Rapier's raycast vehicle controller, rear drive, front steering) driving a closed loop at
                    5 km/h: out, a U-turn, back on the return lane, a U-turn, a 3 s hold. Each wheel's max suspension force is
                    the tug's weight (Rapier's 6 kN default bottomed the springs and the box slid on the road). Steps only
                    while the aircraft is < WAKE_M (3 km) from the tug; the aircraft is not a Rapier body. initRapier
                    instantiates the .wasm itself: Rapier's glue imports it as an ES module, which neither Vite nor Node
                    loads, so vite.config.js's rapierWasm plugin resolves its `./rapier_wasm3d` to rapierRaw.js (the
                    bindings without that import; Vitest inlines the package). worldScene.js (lazy chunk, ~41 kB gz + the
                    1.19 MB gz wasm) is fetched by runwayLights.js's landing-light hook once #onboardingModal has hidden on a
                    flight whose runway end is KDFW's (sim.activeEnd), or within serviceRoad.js LOAD_M (5 km) of the road:
                    never at boot, never at another airport. It takes one step at load (Chrome compiles the wasm lazily on
                    first call: ~400 ms on a 4x-throttled phone, so on the spawn, not in a frame mid-flight), steps on
                    sim.simTime from the scene's onBeforeRender and poses the tug and its wheels (suspension, steer, spin).
                    Rapier's getters fill preallocated objects; asleep, nothing calls into the wasm. ?debug:
                    window.openaeroWorld()
src/replay.js       landing replay (0019, lazy chunk after boot): main.js records pos, quat, throttle, gear, flaps and
                    the stick into one preallocated ring buffer, the last 30 s at 20 Hz of sim time (reset by loadScenario);
                    ▶ REPLAY on the results card plays it back with the physics paused (main.js renderLoop calls its step
                    instead of updateCamera; the aircraft is posed from the recording, sim untouched): chase, then the
                    wing, then Side: a spot beside the end of the track (level with it if it ended aloft) for the last 7 s; any key or tap (#replayBar) returns
                    to the card. The HUD and panels hide (body.replaying), the imagery credits stay
src/debugScreen.js  ?debug only (lazy): openaeroDebug().runwayScreen, the active runway's screen outline, and papiLampsWhite (the 3D PAPI's white lamps);
                    hooks() installs the test hooks openaeroDebugFinal/Hop/DeadStick (0137; openaeroDebugCaption stays in main.js)
src/gateVerdict.js  the stabilized gate's HUD verdict (0020; lazy, fetched after boot, 0137): gateVerdictRect (pure, tested); the speed
                    tape's trim bug (0094) and low-speed band (0128) drawing (moved from main.js, 0156); also the
                    wind box's plain words for Kid/Learner (0142: windPlainWords RIGHT WIND / AIM INTO IT, Kid HANDS OFF, TAILWIND /
                    FLOATS LONG, HEADWIND / SHORT ROLL; a 24 px strip over the box; not on the ground, under 30 ft RA or under a
                    .coach-top card), drawn through drawAltCaption's call (main.js passes sim and _windBox)
                    and the altimeter setting (0146: baroRect/baroLabel/baroSource, "30.11 IN" over METAR / STANDARD (weather.js's 29.92 fallback) /
                    SCENARIO under the altitude tape, sim.altimInHg and sim.wx; Pilot only, not on an upright screen too short for it over the
                    touch deck; ?debug hudWind.baro). The tape is true MSL (terrain.js yToFtMsl): the setting feeds airAt, not the tape
                    puts it at cy + 76 under the boresight; on a screen held upright too short for that over the touch
                    deck (TOUCH_DECK_H + 40 px of inset) it takes the callout caption's slot under the heading box, as
                    narrow, and gives way while a caption shows (on a 320 px phone its lines are squeezed to fit)
src/viewPrefs.js    clean view (desktop panels folded, H) on by default, remembered
src/handPrefs.js    left-handed touch layout (0221): the Options chip (touch-only screens) sets the root class `lefty`;
                    styles.css mirrors the deck (stick left, throttle with the trim or pedals inboard right, buttons
                    between; sideways the stick's clamp keeps it left of the speed scale, cx - 191) and hudLayout.js
                    windBoxRect(…, left) puts the sideways wind box left of the speed tape, over the stick (the trim
                    column stands where it was; the ATIS card owns the top-left). Under 360 px tall the throttle is 4.5rem
                    while the crosswind lessons' pedals stand over it (the coach card's top-right slot). The controls sheet and How to fly name the thumbs. Right-handed by default
src/prefs.js        sound, camera and the last mission flown (0022): loadPrefs/savePrefs over a storage getter (window.localStorage
                    can throw), each field validated alone (a dropped mission or crosswind_today is not restored). Restored at boot
                    unless a deep link picks the flight (the Fly button then reads "Continue ✈"); written on Fly, on every mission
                    load once flying, the camera button and the sound toggle (which also sets #chkAutoSound, sound's one record).
                    Sound still starts only on the Fly tap
src/noPmrem.js      a stand-in for three's PMREMGenerator in the renderer's WebGLEnvironments only (vite.config.js alias, 0022):
                    the sim sets no env map, scene.environment or texture background; −4.0 kB gz of boot. tests/unit/noPmrem.test.js
src/noShadowMap.js  a stand-in for three's WebGLShadowMap in WebGLRenderer only (vite.config.js alias, 0191): the sim
                    turns no shadow map on (the aircraft's ground shadow is a decal); −2.6 kB gz of boot. tests/unit/noShadowMap.test.js
                    holds src/ to that. Want env maps: drop the alias
src/resScale.js     adaptive render resolution: steps the 3D pixel ratio down on slow 1 s
                    windows, back up after a fast cool-down that backs off (pure, tested)
src/saver.js        battery saver (0238, lazy chunk): Options #saverPicker; on, renderLoop's first line `saver?.skip()` returns on
                    a skipped display frame (the next frame's dt spans it: the sim keeps wall-clock pace, the physics
                    sub-steps it, 3 x 1/90 s at 30 fps), at most ~30 drawn a second at any refresh, none skipped under ~45 fps
                    (a slow frame made slower would pass the 0.25 s catch-up cap); the pixel ratio is capped at 1 and resScale is
                    held (its grace never runs out while on). Stored as openaero_prefs_v1.saver (storage defaults to localStorage in the chunk); absent follows navigator.connection.saveData (then Options opens on its
                    reason; no toast: at Fly it overwrote the takeoff's DA toast). ?debug: window.openaeroSaver { state, frames() } (three's render.frame). Cards: kidFinal.test.js
                    lands the same at 1/90 and 1/180 s sub-steps (calm, steady wind; turbulence's per-frame gusts differ); e2e saver.spec.js counts drawn vs display frames
src/haptics.js      phone haptics (0033): touchdownPattern by sink (landing.js's bands: < 240 fpm a 40 ms
                    tick, ≤ 600 80 ms, else [80,40,120]; Kid never the last; re-contacts too), stall/pull-up pulses once per onset (createAlertEdge,
                    3 s hold-off), feature-detected navigator.vibrate (Android; iOS has none). Reduced motion:
                    no alert pulses, one short touchdown tick. "Vibrate" toggle only on touch-only screens
                    with the API (main.js canBuzz), or once a pad that can rumble shows up (0228, gamepad.js); e2e haptics.mobile.spec.js stubs vibrate
src/wakeLock.js     Screen Wake Lock while flying (not paused/hidden/modal/results), feature-
                    detected and silent; hiding the tab pauses the sim + audio (ticket 0032)
src/hudLayout.js    canvas HUD geometry that depends on the screen (the speed bug's SPD label plate, 0245: spdLabelRect,
                    SPD_PLATE navy at 0.85 under the magenta, >= 4.5:1 over white imagery; e2e spdLabel.spec.js samples it; heading box clears the
                    phone's top bar in landscape; hudScale, 0218: on a touch screen whose short side is
                    over 600 px the HUD draws in a virtual w/s x h/s space under setTransform(s),
                    s = short side / 600 capped at 1.5, so an iPad's tapes are ~1.24 (mini) to 1.5x; 1 on every
                    phone and any fine pointer (main.js touchOnly is read once at boot: an iPad booted with a trackpad may stay at 1); the callout caption grows with it (--hud-s); ?debug hudTapes.scale, boxes published in screen px) and the camera FOV (62° vertical in
                    landscape; portrait opens towards 60° across, capped at 80° vertical:
                    an iPad gets 60°, a phone ~42°, 0044; pure, tested) + the coach card's slot (0130:
                    coachOverHud; over the tapes, SPD label or 12% under the horizon on a short upright
                    screen or the iPad held sideways, main.js placeCoach moves #coach under the top bar,
                    .coach-top, for the rest of the flight; .coach-tight if it would reach the heading box) + the wind box
                    (0075): over the altitude tape, its text (source, arrow, speed, XW/HW
                    vs the active runway under 1,500 ft) refreshed once a second; fixed1
                    (the AoA badge's one decimal, never "-0.0", 2026-10-31); altCaptionRect (0132): the altitude tape's "MSL"
                    tab under its readout box, right of the ticks (drawTape keeps the scale's numbers off it); gateVerdict.js (lazy) draws it and holds
                    altLabels (0140): Pilot MSL / AGL, Kid and Learner "SEA LVL" (a 51 px tab) / "GROUND" (index.html's
                    .plainWord/.pilotWord spans, body.assist-pilot from setAssist)
src/prism.js        flat-sided prism from a convex outline (the primitive 737's wing and fin; no
                    ExtrudeGeometry, which costs ~8 kB of boot JS: earcut + three's curves, 0105)
src/aircraftModel.js  detailed open-licensed glTF aircraft (0045), lazy after the first Fly:
                    GLTFLoader + three's bundled meshopt decoder, public/models/*.glb in the
                    body frame (nose -Z, wheels at -gearHeight), gear_* nodes follow the gear;
                    the primitive in main.js buildAircraft stays as the fallback. Built by
                    scripts/build-models.mjs from assets-src/models/ (README: sources, rules)
src/surfaces.js     moving parts (0063, lazy chunk after boot): ctl_* surfaces from the control
                    state at each aircraft's real throws (spec.controlThrowsDeg), flaps from
                    flapDeg, gear legs swung by gearPos, prop/fans by the spool; pure mapping,
                    poseParts allocates nothing. The twin-jet glTF has no ctl_* nodes yet
src/flightModel.js  the 6-DOF rigid body: one sub-step of forces, moments, gear contact and
                    integration on a `body` (main.js passes `sim`). Pure: flown headless by
                    tests/flight/ against published performance data. Sideslip (0081): side
                    force spec.cyBeta/cyRudder and dihedral spec.clBeta (as aileron, /clAileron).
                    Prop torque (0194): spec.prop.torqueArmM, in the air only, as aileron
                    (body.propAil); the AP and the assists feed it forward, raw Pilot holds it.
                    Pitch stability (0090): the nose returns to body.trimAlphaDeg, full stick =
                    spec.elevatorAlphaDeg (Cmδe/Cmα); autoTrim (assists, AP, harness pilots) and
                    spec.pitchFbw (F-16) carry the trim with α; Pilot's is the spawn's (or the
                    autopilot's), moved only by a held stick (main.js, ~8 s, 4° short of the stall).
                    Elevator lift (0214, spec.clElevator: the C172's Roskam CLδe 0.43, as our JSBSim C172 since
                    0203): elevatorLiftCl adds CLδe on the elevator beyond the one that trims α (the stick's plus
                    α's distance from the trimmed α, at pitchBreak's η, held at the clean stall): nothing in steady
                    wings-level pre-stall flight (a steady turn keeps Cmq's ~−0.02 CL), a transient download on a pull,
                    ~−0.13 CL at full back past the stall. In the air only (on the wheels the rotation is gear.js
                    tailVsMainsAccel's, a weight-scaled heuristic), faded in over 0.5 s after the wheels leave
                    (body.elevLiftK), so a pull doesn't put them back down; never faded by height (a landing cushion).
                    Roll (0156): rollRateGain, the steady rate per aileron, goes as the TAS where a
                    source gives the roll power (spec.rollPerTas: C172 Roskam p·b/2V 0.116; F-16
                    TP-1538 0.128, capped by its 308°/s roll-rate command spec.rollCmdRad); the 737
                    keeps the old constant rollAuthority/rollDamping. Every bank hold (autopilot,
                    assists) multiplies its aileron by rollHoldScale, so its loop is the old one.
                    body.loadFactor (0121): the seat's g along the body up axis, the HUD's G-LOAD
src/fbw.js          the F-16's g/AoA limiter (0121; a push stops at TP-1538 Fig. 62(b)'s 0 to −3 g by q̄, 0138; lazy chunk right after boot; tests/flight/harness.js
                    imports it), and its roll-rate stick (0156: spec.pilotRoll, Pilot's expo curve on touch/gamepad and a
                    ~0.5 s ramp on the keys; main.js smooths linearly until it loads): installs spec.fbw on pitchFbw airframes, which flightModel.js calls in
                    the air. NASA TP-1538 App. A + Fig. 63: the stick commands 1 g + 8 g × the pull,
                    capped at 9 g less 0.322 g/° past α 15° and 1.322 g/° past 20.4° (1 g at ~25°)
src/supersonic.js   the F-16's wave drag (0133, lazy chunk right after boot; tests/flight/harness.js
                    imports it): installs f16.transonic (Korn + Lock rise) and f16.supersonicCd past MDD
                    (Raymer's Sears-Haack correlation, AeroSandbox's transonic fairing), aero.js waveDragCd
src/pitchBreak.js   the Cessna's post-stall pitch break (0109, lazy chunk right after boot; tests/flight/harness.js imports it):
                    installs c172.pitchBreak, which flightModel.js reads in the pitch moment: the elevator's share of its power
                    by α (up: NASA CR-3201 model C, δe −15°; down: CR-3097 model B, δe +23°) and model B's nose-down break
                    at the stall as degrees of α; full back stick settles at α ~17° (was ~41°). The same tables in
                    public/jsbsim/ c172.xml (Cmde_up, Cmde_down, Cm_break). Cards: tests/flight/c172.test.js, tests/unit/pitchBreak.test.js
src/fdm/jsbsim.js   JSBSim adapter (?fdm=jsbsim): the same contract as stepFlightModel on
                    JSBSim (LGPL WASM, own chunk, lazy after Start flight); trims the
                    elevator and settles the engine at its throttle on an airborne spawn
                    (0085), lever→plate throttle map. fdm/loadJsbsim.js loads it
                    in the browser, tests/flight/jsbsimNode.js in Node. The aircraft it flies
                    is our own MIT data: public/jsbsim/ (C172 from POH + Roskam)
src/systems.js      aircraft systems (pure, run first in every flightModel sub-step): hydraulic
                    gear and flap travel (levers are commands; gearPos/flapDeg/flapPos are where
                    they are), 737 flap load relief, brake pressure + anti-skid, autobrake
                    1/2/3/MAX (Boeing decelerations), thrust reversers, belly when not locked; a wet
                    runway (0108: body.wetRunway) caps the brakes at 14 CFR 25.109(c)'s wet μ by
                    groundspeed and tyre pressure × anti-skid efficiency (cards: tests/flight/wetRunway.test.js)
src/gear.js         landing gear on oleo struts (0074): nose + mains at their real positions,
                    per-wheel loads and moments through spec.inertia, harder rebound damping,
                    pedal nose-wheel steering, the tail against the mains' moment with q;
                    tyre friction per wheel at its axle, brakes on the mains only (0082; body.surfaceMu, a
                    softer surface's rolling μ, replaces the runway's 0.03 on every tyre: 0182); the loaded
                    nose tyre holds its steered yaw rate against the fin and lets go as the nose lifts
                    (noseWheelYawHold, 0110; cards in tests/flight/groundSteer.test.js); nearly
                    stopped and not breaking away, static friction holds a parked airplane against wind and
                    idle thrust, and its heading up to the tyres' scrub moment (wheelScrubYawHold, 0106)
                    spec.gear.tail (0144, the C172): a stiff structural tail contact at our JSBSim C172's TAIL
                    point (15.0° about the mains) in the same loop, wheelLoads[3]: it carries load, scrapes (μ 0.5)
                    and stops the rotation in the air too, but alone it is not onGround (no grade, bounce or
                    horn from it); flightModel.js's onGround pitch clamp is off for it; damper sized for 1/60 s sub-steps;
                    its force is the step's mean (0214: penetration and in-contact share over the step), so a tail
                    crossing into the runway mid-step meets it in that step; it never adds energy (at 1/60 s it damps a little more)
                    radioAltitudeM (0122): the lowest main wheel's height (struts out, 0 at touchdown) =
                    sim.raFt, what the GPWS heights, retard, sink rate / pull up and too low gear read
                    (audio.js, main.js), as do the RADAR AGL box, the phone's AGL, the HUD FLARE/IDLE cue
                    and the AP tutor's flare/retard; the coach, grade and assists keep sim.aglFt (the CG's)
src/tower.js        the tower's landing clearance (0145, lazy chunk loaded on Start flight): towerClearance (pure) says
                    "<type>, wind <mag, nearest 10°> at <kt> [gusts], runway <digits> <left/center/right>, cleared to land"
                    (FAA JO 7110.65 3-10-5, 2-4-17, 2-4-21; the type is the call sign, no facility name); the caption reads
                    "Cleared to land 35C · Wind 350 at 23G32" (two parts ≤ 26 chars: two lines; "Scenario wind" off a live METAR, "KDFW wind" for another field's) and holds while it is said
                    (captions.js say's hold). towerStep: once per runway end (sim.towerFor, cleared by loadScenario), descending
                    on a lined-up final inside 5 NM at 800 ft above the threshold or 2 NM, never under 600 ft (GPWS's 500 ft call cancels speech), never in a drill
                    with its own voice (go-around, dead stick, engine out, RTO, windshear, stall, pattern, steep turns) or with
                    the engine failed; spoken with audio.takeoffCall (at once, cutting stale coach lines), captioned with sound off too
src/atis.js         ATIS-style briefing (0030, lazy chunk loaded on Start flight): buildAtis (pure) says the flown METAR
                    as FAA JO 7110.65 para 2-9-3 lists it (field, letter by the observation's UTC hour, time, wind magnetic to
                    10° (its own copy of magvar.js's 2.7°, pinned by a unit test: importing magvar.js split it out of boot),
                    visibility (the raw SM group: less/more than), weather (+FC a tornado), sky (CLR "clear below 12,000", VV an
                    indefinite ceiling, CB/TCU), the remarks' lightning/CB/TCU, temp/dew, altimeter, landing or departing runway,
                    "your runway, tailwind N" when the mission's runway has one) with 2-4-17's numbers ("niner"). #atis: Pilot
                    sees it after Start flight (not Kid/Learner, not a phone held sideways); #btnAtis at the weather ribbon's
                    right end opens it at any level. Placed under #phoneHeader and a .coach-top coach card; hidden under the
                    menu sheet; re-rendered when sim.wx changes. Spoken only from the button and only when no coach talks (ground
                    without a coached takeoff/drill, or above 1,000 ft), its own utterance, so a tap/Esc/Sound OFF stops it alone.
                    Labelled "not the real broadcast"; SCENARIO on the offline weather
src/atmosphere.js   ICAO standard atmosphere + the METAR's temperature/altimeter: density,
                    IAS ↔ TAS, speed of sound (pure, tested against the ICAO table); densityAltitudeFt
                    (0111: the FAA-H-8083-25 rule, display only) for the start screen's #txtDensityAlt line
                    and the takeoff briefing toast on Fly, with a thin-air hint 1,500 ft above the field
src/engine.js       thrust by engine type: fixed-pitch prop (thrust table + power lapse: δ/√θ less friction, 0099;
                    windmilling at idle), turbofan (Mach/density lapse, idle, spool lag; the 737's σ^0.94
                    fitted to CFM's FL350 max climb thrust, 0116); full throttle is the take-off/go-around
                    rating. maxClimbThrustN (0135): the 737's CLB rating (Bartel & Young 2008, anchored to CFM's
                    FL350 figure, spec.engine.climb), what the APD climb cards fly; the game does not use it
src/aero.js         pure aero/avionics: CL with stall, CD + ground effect + the 737's Mach drag rise
                    (waveDragCd, 0120: Mason's Korn + Lock, spec.transonic), PAPI, stabilized-
                    approach gate (500/1,000 ft, ILS dots),
                    GPWS callouts, takeoff callouts (80 kt, V1, rotate, positive rate; 0035),
                    warnings, heading math; speedLimitKts (0127): VMO/VNE clean, else the flaps'
                    placard (spec.vfeKtsByFlapDeg, by where the flaps are, in transit too), overspeedStep's latch (re-arms
                    3 kt below); main.js calls "overspeed" once, flashes the IAS box, and hudLayout.js
                    speedLimitBand marks the tape (not for Kid)
                    stallSpeedKts (1 g, sea-level ρ: the model's IAS is EAS) at sim.flapPos is the tape's low-speed
                    band (0128, hudLayout.js stallBand: red up to Vs, amber to 1.1 Vs; not for Kid, not on the ground)
src/weather.js      wind vector, gusts, runway components, fog, the scenario fallback; surfaceWindFactor
                    (0106): the METAR's 10 m wind by the log law (z0 0.03 m) at the CG's height,
                    ~70% on the runway, which main.js updateWind applies
src/turbulence.js   turbulence (0195, in metar.js's lazy chunk, re-exported there; main.js reads it through metarLib, loaded with the first
                    report, the API's refusal or after a failed fetch): Dryden gusts in MIL-F-8785C's low-altitude form (L_w = h, σ_u/σ_w by
                    h; held at 1,000 ft's above; full from 10 ft up, fading linearly to 0 at the wheels below), seeded (mulberry32), on the sim
                    clock, no allocation. turbulenceSigmaW: σ_w = 0.1 W20 (the METAR's 10 m wind by the log law at 20 ft) or the gust spread / 3
                    as σ_u at 10 m, the larger; calm 0. main.js updateWind adds it to sim.windVec (u along the nose, v across, w up) at the
                    wheels' height (sim.raFt); assistTurbulenceScale: Pilot all, Learner half, Kid half from 500 ft, none below 200 ft; none in
                    slow flight (0199); the windshear drill's downdraft replaces w in the shear. A span lag 4b/(πV) on w (a game approximation:
                    the spec puts it on the rotary gusts). The same air for every type: the Cessna shakes more by its wing loading (Pratt-Walker
                    Δn = ρVCLα w / 2 W/S). isBumpy (moderate, W20 30 kt): the ribbon's #wxBumpy, the HUD wind box's BUMPY METAR / SCN and
                    its amber edge. Kid's Cessna adds half the gust spread (assists.js kidGustAddKts, AFH ch. 9; shortField.js kidKts too).
                    Cards: tests/flight/turbulence.test.js, kidFinal.test.js (30 seeds)
src/metar.js        reading a METAR (lazy chunk, fetched with the first report, 0092): parseMetar, cloudLayers,
                    today's crosswind pick (pickCrosswindRunway, crosswindMission); metarWetRunway (0108): RA/DZ
                    falling at the field (rawOb's weather groups) → wx.wetRunway → sim.wetRunway, the
                    wind box's amber WET RWY and the coach's "wet" call on a steady final; metarPrecip (0196): what falls
                    at the field (kind drizzle/rain/snow, the drawn kind's intensity - 0 / none 1 / + 2, ts; BL/DR snow is not falling) → wx.precip
src/precip.js       rain, snow and thunderstorms (0196, lazy chunk imported by main.js syncPrecip only when the flown field's
                    OWN LIVE report has wx.precip (sim.precip; DFW's report lent to a field with none, and scenario weather, never): one LineSegments draw of ≤ 5,000 streaks seeded
                    in a 40 m box that wraps around the camera in the vertex shader (uniforms only per frame, no allocation),
                    streaked by the drop's velocity relative to the aircraft (sim wind + fall − sim.vel) × a short exposure,
                    ≤ 1.2 m, from the camera's own motion (tower view, replay), none within 5 m of the eye, hidden above the
                    report's ceiling (else its lowest layer, else 10,000 ft); idle (paused, a modal, graphics lost): the drops hang and no lightning; precipCount (pure) by kind and
                    intensity. TS: applySky darkens and lowers the sky (overcast 0.9, × 0.45), and the haze flashes once every
                    8-25 s (flashLevel: 120 ms rise, 0.7 s in all; WCAG 2.3.1); a live TS heads the HUD wind box T-STORM in amber (hudLayout.js windReadout). Reduced motion: no streaks, no flashes. The
                    haze in precipitation reads the report's own 10 SM, never thicker (weather.js precipFogSm). ?debug
                    snapshot `precip` {kind, intensity, ts, count, visible, flashes}
src/airspace.js     DFW's Class B on the moving map (0197, lazy chunk imported by main.js sizeMap only once the map panel has a size:
                    never on touch screens or below lg, not in the clean view until the panels come back): fetches
                    public/airspace/dfw-classb-v1.json (same origin; baked by scripts/bake-airspace.mjs from the FAA's Class
                    Airspace layer, public domain, 15 shelves with floor/ceiling ft MSL, ~5.6 kB gz), outlines each shelf under
                    the runways with its chart label (ceiling/floor in hundreds: 110/SFC, 110/40), a status line (shelfAt: the
                    lowest floor of the polygons holding the airplane, since the FAA's Area J encloses the inner shelves;
                    IN / UNDER / ABOVE / OUTSIDE CLASS B) and NOT FOR NAVIGATION. Re-bake each AIRAC cycle if the shelves change;
                    tests/unit/airspace.test.js holds every floor/ceiling to the FAA's. ?debug snapshot `airspace`
src/lowIfr.js       low-ceiling ILS (0092, lazy chunk loaded with kdfw_35c_low_ifr, the picker's Weather group): a
                    scripted LIFR report (BKN004 OVC008 2SM BR, 350/12; flightCategory = AIM 7-1-7) parsed by metar.js,
                    labelled scenario; main.js currentWeather() returns it while sim.dh is set (also DFW's flow); the
                    chunk's first load re-spawns in its wind. Decision height 200 ft above the threshold (FAA P/CG
                    ILS Category I): dhStep calls "minimums" once descending on the final (re-armed 100 ft above),
                    dhPrompt the coach's decision words for 5 s (s.ds), then after full power and a climb (st.missed)
                    the missed approach step by step (ma*: power, pitch, a flap notch, gear, climb, RESET to retry).
                    cloudFog: the sky dome's layers are see-through planes, so main.js sets scene.fog.density from the
                    camera's height each step (~120 m in cloud above ~440 ft, the report's 2 SM below 380); the runway
                    lamps dim only past a 1 SM fog (runwayLights.js, Allard). The wind box reads 'LIFR SCN' / 'IFR METAR'
                    for any IFR/LIFR report (hudLayout.js windReadout); atis.js says "this mission's" for wx.scripted
src/input.js        keyboard state → control targets (keyCode, 0171: the code a key sends → the default code of the action it is
                    bound to, so every handler reads the default keys; null for a default key the player moved away), virtual stick mapping (main.js bindStick: a held touch control ends on its own pointer's
                    end anywhere or the window's blur, 0136, tests/e2e/handsOff.mobile.spec.js); tillerRudder: Pilot taxiing
                    (< 40 kt) steers the nose wheel with the stick's sideways push (touch has no pedals, 0110);
                    touchGroundRudder: otherwise (thumb not steering, or above 40 kt) Pilot on touch gets
                    groundSteerRudder's centreline hold on the runway (0106)
src/audio.js        Web Audio engine/wind/stall/GPWS chirps (starts on user gesture); a lazy chunk fetched at boot (0243):
                    main.js's audio?.x calls; a tap before it arrives makes the AudioContext in the gesture (initAudio,
                    iOS) and init(ctx) starts on it; the engine voice is
                    src/engineSound.js (0148, lazy on init): the C172's prop rpm from prop76.xml's Cp(J) against the
                    IO-360's torque (2300 static, 2700 at 126 KTAS, 650 idle, windmilling dead), sounded at 4x the blade-pass
                    (two octaves up: phone speakers drop the 22-90 Hz blade-pass); a plain drone if the chunk never loads; jets by
                    N1 = √(idle + (1 − idle)·engineN), so the spool lag is heard; the GPWS heights,
                    sink rate / pull up and the sim's calls are picked sound or not, each to a caption
src/audioSession.js iOS's silent switch (0169, in engineSound.js's lazy chunk, re-exported there): audio.js update calls it each frame
                    once sound has started; navigator.audioSession.type (W3C Audio Session; through the switch from iOS 17) 'playback' with sound on
                    (plays through the ringer switch), 'auto' with it off, 'ambient' paused (pause() sets it too: a hidden tab draws no frame); written only on a change; speech unverified; feature-detected
                    (Chromium/Firefox: nothing). e2e tests/e2e/audioSession.spec.js stubs it
src/rollSound.js    the ground roll's sound (0149, in engineSound.js's lazy chunk, re-exported there): audio.js update calls
                    play(sim) each frame while sound is on and the sim runs; mute() calls play(null). rumbleLevel (pure, into an out
                    object): low-passed noise (2 s loop), 0 in the air, stopped or on a belly slide (gear not down and locked), gain
                    0.12·min(1, gs/120) (gs/60 on the piston C172), cut-off 250 + 5·gs Hz (≤ 1000). brakeSqueal: a 0.4 s triangle
                    tone 2.1 → 1.7 kHz, peak 0.08-0.12 (~the touchdown chirp's RMS; band-passed noise was inaudible), on the
                    player's brakes (sim.brakesOn, not the autobrake) above 40 kt GS, once per application, ≥ 1.5 s apart, not for
                    brakes set before the touchdown, none on Kid, only while the context runs. Tuned by ear, not data.
                    tests/unit/rollSound.test.js
src/keyMap.js       rebindable keys (0171, lazy, in controlsSheet.js's chunk): DEFAULT_KEYS (action → codes; the first is the
                    one a player rebinds, the arrows / Num 7 / Num 1 / right-hand Shift and Ctrl stay), rebindKey (a code another
                    action has is refused, naming it; only plain keys: no Tab/Escape, F-keys, CapsLock, Alt, Slash, Quote, or N/T (Ctrl+N/T opens a window)), keyTable (the Map input.js setKeyMap
                    takes), readKeys (openaero_keys_v1, validated), keyLabel (the key it printed when bound, else Chromium's
                    keyboard layout map, else US names). main.js fetches the chunk at boot only when a map is stored
                    (controlsSheet.js useStoredKeys); the sheet's ⌨ CHANGE KEYS view binds one with click-then-press; the
                    sheet's rows and the in-flight key strip (#keyHints kbd data-k) print the player's keys
src/captions.js     callout captions (0117): #calloutCaption shows each spoken call's words for 1.2 s, in
                    the takeoff call's slot under the heading box (it wins it), left of the wind box; a queued
                    call joins the line, two calls at most: the newest, and of the two before it a warning over a height count (0137); plainCaption gives Kid/Learner plain words (pure, tested)
src/controlsSheet.js controls cheat sheet (0049, lazy): "?" or Controls (menu/toolbar) opens #controlsSheet,
                    keyboard / gamepad / touch rows (touch first on a touch screen); pauses the flight while
                    open unless it already was, owns the keyboard (Esc / "?" close, Tab trapped). Its rows are
                    data a unit test holds to every key, pad button and touch control the code binds
src/styles.css      Tailwind entry + ported custom HUD styles; the imagery credit's words on a dark plate (0250: #creditsFree and
                    #txtGoogleData only, Google's logo and its clear space stay open; e2e credits.spec.js); the PAPI cue (0089): main.js writes the HUD word and data-papi
                    (white-lamp count), styles.css draws its colour, a fly-to glyph (▲▲ ▲ ◆ ▼ ▼▼ for low … high) and the lamp row (white
                    rings, red squares), so the reading never rests on colour alone (zero boot JS)
src/worker/         edge Worker (runs only for /openaero/api/*, see wrangler.jsonc):
                    GET /openaero/api/metar?ids=KDFW,… → aviationweather.gov METARs,
                    validated ids, trimmed JSON, 5-min edge cache.
                    GET /openaero/api/config → { googleTilesKey } from the
                    GOOGLE_MAPS_KEY Worker secret (null when unset), no-store. Operator-frozen with
                    wrangler.jsonc: changes go in a build/ PR the operator merges.
tests/unit/         Vitest for the pure modules
tests/e2e/          Playwright: smoke, controls, missions, phone, perf probe, device-class probe
                    (`devices` project: iPhone/iPad/Pixel sizes, touch, 4x CPU, 0044)
```

World frame: metres from the KDFW origin, +X east, +Y up, **−Z north**. **Y is height
above KDFW's field elevation (606 ft MSL)**, not above the local ground: Love Field's
runways are at y ≈ −40, Alliance's at y ≈ +20–35. Always use `sim.groundY` (terrain under
the aircraft) for AGL/contact and `end.thrY` (threshold height) for approach geometry and
PAPIs; never assume the ground is y = 0. The imagery is unlit and draped on the terrain
and writes depth; runway surfaces/markings are decals over it with negative polygon
offset (holds at any distance, ticket 0002); ground materials are `MeshBasicMaterial`
tinted by `applyGroundLight()` (per-pixel Lambert on a full-screen ground is too slow on
software GL). Approach guidance
(ILS bars, PAPI text, APR autopilot, DME, NAV1) follows `sim.activeEnd`, re-picked twice
a second by `selectActiveRunway` from whatever you're lined up on. Loop per frame
(`renderLoop`): `step6DofPhysics(dt)` (dt capped at 250 ms, split into ≥ 3 sub-steps of
≤ 1/60 s, each: input + autopilot in main.js → `stepFlightModel`, so sim time keeps pace with real time down to 4 fps) → `updateCamera` →
`terrainLod.update` (re-selects tiles 5x a second) → `renderer.render` → `renderHud`
(2D canvas) → `renderRadar`
→ `syncUI` (DOM text) → `audio.update`.

### URL parameters (deep links, ticket 0028)

The site launcher links into the sim with these. `airport`/`mission` are stripped after use
(a refresh starts at the default mission); invalid values are ignored. **Nothing skips the
Start flight tap**, and the billable Google session still starts only there (see 0024).

| Param | Effect |
|---|---|
| `?airport=KDFW\|KDAL\|KADS\|KAFW\|KFTW\|KGKY` | fly from that airport: its takeoff if it has one, else its first approach (`src/deeplink.js`) |
| `?mission=<key>` | that mission from `src/missions.js` (wins over `?airport`) |
| `?view=terrain` | free terrain map this visit: no Google config/session request at all |
| `?photoreal` | force photoreal off the live origin (tests/debugging; Google refuses other referrers) |
| `?debug` | debug overlay; `openaeroDebugFinal(airport, rwy, nm)` flies the final to any runway end from any distance (tests, 0068); `openaeroDebugHop(mps)` throws the airplane up off the runway, a scripted bounce (0091) |

## 5 · Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server at http://localhost:5173/openaero/ |
| `npm run build` | Production build into `dist/openaero/` |
| `npm run preview` | Serve the production build locally (static; the /api Worker isn't running: vite.config.js `apiStub` answers `api/config` with `{}` and `api/metar` with `{"metars":[]}`, the Worker's empty case, and `/ads/v1/ads.js` (the Marquee loader, absent locally) with an empty script, no ads (0255), in dev and preview only (0254), so the console stays clean and the weather reads SCENARIO) |
| `npx wrangler dev --local --port 8799` | Build first; serves assets **and** the edge Worker locally (real METARs) |
| `npm test` | Unit tests (Vitest) |
| `npm run e2e` | Playwright e2e (builds first) |
| `npm run check` | **The gate**: backlog validator + unit + known-gap ledger + build + boot JS budget + e2e. CI runs exactly this. |
| `node scripts/check-gaps.mjs` | The known-gap ledger (0160): every `it.fails` card the last full `npm test` ran (scripts/gap-reporter.mjs records them) is titled `KNOWN GAP (NNNN): ...` and NNNN is an open ticket (proposed, ready, in-progress). Closing a ticket means promoting or retargeting its cards. |
| `npx playwright test --project=devices --no-deps` | The device-class probe alone (iPhone 15 both ways, iPad Air both ways, iPad Pro 12.9 portrait, Pixel 8, Chromium with emulated touch; touch, 4x CPU throttle, layout + frame time; numbers in `docs/PERF.md`) |
| `npm run check:fast` | Everything but e2e (budget included), for sandboxes that can't install Playwright browsers. CI still runs the full gate. |

Budgets: JS ≤ 201 kB gzipped at boot, **enforced by `scripts/check-budget.mjs` in `npm run check` and
`check:fast`** (the entry plus its modulepreloaded chunks, gzip -9, kB = 1000 B; it reads the number from this line).
2026-12-20 (0258): 200.33 kB (the overshoot coach's inputs in updateCoach and coachInput's literal, createCoach's `os`, +0.07 kB over main's 200.26 measured the same way; the 0256 soft-field landing's +0.5 kB had gone unrecorded; overshoot.js rides in coach.js's lazy chunk).
2026-12-17 (0254): 199.73 kB (src/jsonBody.js fetchJson: fetchWeather reads a non-JSON or failed response as no data, without a console warning, +0.07 kB).
2026-12-17 (0253): 199.66 kB (the Fort Worth landmarks' two entries, their two prisms and the tour's mission entry and blurb, +0.20 kB over main's 199.46 measured the same way).
2026-12-14 (0246): 198.07 kB (the warning banners' 0.5 s hold: aero.js bannerLastOn/bannerShown, two sim times and their reset, +0.07 kB).
2026-12-14 (0245): 198.00 kB (the SPD label's plate: its rect, measureText on a length change and the fill, +0.19 kB over main's 197.81).
2026-12-13 (0243): 197.48 kB, 3.52 kB of headroom bought back with no behaviour change: the landing coach's words and state
machine (coach.js, −1.45 kB; its boot half is coachPrefs.js) and sound (audio.js, −1.2 kB) are lazy chunks fetched at boot, the
drills' ~24 import()s are one in drills.js's chunk (−0.67 kB: each import() costs its hashed file name twice, which gzip cannot
shrink), and Vite's modulepreload polyfill is off (−0.23 kB: it ran after the boot chunks had loaded). Spend it on features.
2026-12-02 (0240): 200.97 kB (no boot JS for the feature: the first-visit class is a ~500 B inline script in index.html, set before
the first paint, and the lazy dailyRow.js's returning(); a `bestGrades` import from the lazy chunk cost the entry +0.01 kB, so it is
written out there. At 200.99 the entry tipped over the limit on hash names alone (a CSS edit changed the asset names it lists, ±0.01),
so the mission picker's heading class string became styles.css `.pick-head`, −0.03 kB, computed style identical). ~30 B of headroom.
2026-12-02 (0237): 200.99 kB (Today's flight: boot's results-chunk fetch also mounts the start screen's row, +10 B; the row,
the date pick and the grade's record are the results chunk's (dailyRow.js, daily.js), driving the start screen's own buttons).
2026-12-02 (0238): 200.98 kB (the battery saver's lazy import and the render loop's `saver?.skip()`, +~70 B, and savePrefs keeping
the stored record's other fields instead of the ghost's alone, −10 B, paid for by the snapshot's eight drill copies and three runway-lesson
copies each becoming one Object.fromEntries loop over their names (the snapshot works without ?debug: it cannot move to debugScreen.js);
the toggle, Save-Data, the cadence and the resScale hold are saver.js's lazy chunk). ~20 B of headroom: the next boot feature trims first.
2026-12-01 (0236): 200.96 kB (the imagery status's lazy import and per-frame call behind `stats.failed`, showToast's `top`, +0.09 kB over 0230's 200.87;
the verdict, credit swap and toast words are imageryStatus.js's lazy chunk). ~30 B of headroom: the next boot feature trims first.
2026-11-29 (0230): 200.87 kB (the ghost's lazy import and its four calls (update, drawHud, reset, the snapshot) and savePrefs keeping the
stored ghost and the gate chunk's retry (the wind box now waits for it), paid for by the HUD wind box's drawing moving into the lazy gateVerdict.js (drawWindBox; main.js keeps windBoxRect for the
altitude tab's words), −0.08 kB net from 0232's 200.95; the ghost is ghost.js's 3.2 kB lazy chunk).
2026-11-29 (0232): 200.95 kB (the tailwind landing's mission entry and blurb, currentWeather's lesson air, refreshWeather's airspeed keep before the
start, its refreshWeather on the chunk's arrival, the flap lever stepping up in its go-around and createShortField's tailwind argument, +0.20 kB over 0231's 200.75; the scenario wind, the go-around call and the card's words are
shortField.js's lazy chunk). ~50 B of headroom: the next boot feature trims first.
2026-11-28 (0231): 200.75 kB (phone tilt steering's boot wiring: the Options toggle, its permission ask inside the tap, setTilt/showTilt,
the live gate, combineTargets' tilt rank and the snapshot's tilt, +0.41 kB over 0229's 200.34; the mapping and the sensor are tilt.js's lazy chunk).
2026-11-26 (0228): 200.34 kB (the gamepad rumble: pollGamepad's two arguments, the Vibrate toggle bound on every screen and
canBuzz on the phone's buzz calls, sim.tdT for the touchdown, ~+10 B; the rest is lazy-chunk hash noise: main's main.js with only
the chunk edits built 200.33; the rumble is gamepad.js's lazy chunk).
2026-11-26 (0226): 200.31 kB (the hot-day lesson's mission entry and blurb, createShortTakeoff's hot argument, currentWeather's
lesson air and moveFlapLever's flaps-up hook, +0.20 kB over 0225's 200.11; the rest rides in shortTakeoff.js's lazy chunk).
2026-11-26 (0225): 200.11 kB (the short-field takeoff's mission entry and blurb, its lazy import and wiring (checkShortTakeoff, the brakes set at the spawn and let go with an airplane switch, the coach's ground and air prompts, checkTouchdown's skip, the callouts off, the snapshot's shortTakeoff), +0.33 kB over 0224's 199.78; shortTakeoff.js is a lazy chunk).
2026-11-26 (0224): 199.78 kB (the S-turns' mission entry and blurb, its lazy import in the ground-reference slot (grLibs), tower.js's quiet key, +0.21 kB over 0223's 199.57; sTurns.js is a lazy chunk).
2026-11-24 (0223): 199.57 kB (the rectangular course's mission entry and blurb, its lazy import beside aroundPoint.js's in one ground-reference slot (sim.groundRef, grLib), the snapshot's computed field, placeCoach dropping the readout below a card over it, +0.40 kB over 0214's 199.17; rectCourse.js is a lazy chunk).
2026-11-24 (0214): 199.17 kB (the C172's elevator lift beyond trim: flightModel.js elevatorLiftCl, its call and lift-off fade, gear.js's step-mean tail contact, +0.25 kB over 0221's 198.92).
2026-11-24 (0221): 198.92 kB (the left-handed chip's wiring (setHand, the stored hand, the wind box's side and height), +0.19 kB over 0220's 198.73; the mirror is CSS).
2026-11-24 (0220): 198.73 kB (the crosswind takeoff's mission entry and blurb, its lazy import and wiring (checkXwTakeoff, the coach's ground and air prompts, currentWeather's lesson wind, the pedals' and trim's toggles, checkTouchdown's skip, the snapshot's xwTakeoff, the touch pedal's reset at the lift-off, the coach's and checkTouchdown's skip guards), +0.44 kB over 0219's 198.29; xwTakeoff.js is a lazy chunk).
2026-11-23 (0219): 198.29 kB (the speed bug's gust share: assists.js bugKts/gustAddKts in coachKts, the APR autothrottle and its tutor, the go-around drill's hold, the coach's and gate's gust input, the bug band's Vref floor and the snapshot's speedBug, +0.11 kB over 0218's 198.18).
2026-11-23 (0218): 198.18 kB (the tablet HUD scale: hudLayout.js hudScale, renderHud's setTransform and the screen-px ?debug boxes (hudPx), the coach slot's scale, +0.26 kB over 0211's 197.92).
2026-11-23 (0211): 197.92 kB (the turns-around-a-point mission's entry and blurb, its lazy import and wiring (the pole, its wind, coach, Kid's guide and cap, no auto flaps, the HUD's pole readout call, the snapshot's aroundPoint), +0.61 kB over 0217's 197.31; aroundPoint.js is a lazy chunk, trackPlot.js rides in results.js's).
2026-11-23 (0217): 197.31 kB (the tapes' edges from the width on phones under 390 px: hudLayout.js speedTapeX/altTapeX, altCaptionRect's altX and the snapshot's hudTapes, +0.22 kB over 0210's 197.09).
2026-11-22 (0210): 197.09 kB (the no-flap lesson's mission entry and blurb, its lazy import and wiring (the stuck lever's toast, the coach target, Kid's flaps and speed, the stop-hold and grade hooks, the snapshot's noFlap), +0.48 kB over 0209's 196.61; noFlap.js is a lazy chunk).
2026-11-21 (0209): 196.61 kB (the emergency descent's mission entry and blurb, its lazy import and wiring (coach, Kid's guide, idle and bank cap, the snapshot's emergencyDescent), +0.44 kB over 0197's 196.17; emergencyDescent.js is a lazy chunk).
2026-11-18 (0197): 196.17 kB (the Class B map layer: main.js sizeMap's lazy import of airspace.js and its draw call, the snapshot's airspace, +0.09 kB over main's 196.08; airspace.js is a lazy chunk and its data a same-origin JSON, both fetched only where the map is shown).
2026-11-18 (0196): 196.08 kB (rain/snow/TS: main.js syncPrecip and its per-frame update call, applySky's storm sky, the wind box's T-STORM, weather.js
precipFogSm and the snapshot's precip, +0.29 kB over main's 195.79; precip.js is a 1.6 kB lazy chunk fetched only with live precipitation,
metarPrecip rides in metar.js's). 2026-11-17 (0194): 195.34 kB (the prop torque: flightModel.js's propTorqueAileron and its write-back, the AP's and the assists' feed-forward, +0.15 kB over main's 195.19). 2026-11-17 (0195): 195.19 kB (turbulence: its hook in updateWind, the ribbon's BUMPY and the wind box's bumpy line and edge, Kid's gust additive, +0.22 kB over main's 194.97; turbulence.js rides statically in metar.js's lazy chunk: as a boot import it cost +0.85 kB). 2026-11-17 (0191): 194.94 kB (the power-on stall's mission entry and blurb, its boot wiring (the drill spawn's flaps, the coach, Kid's guide and lifted pitch cap), +0.23 kB over main's 197.32 measured the same way, paid for by aliasing WebGLRenderer's WebGLShadowMap to src/noShadowMap.js, −2.6 kB: the sim never turns shadow maps on). ~6 kB of headroom. 2026-11-17 (0022): 197.24 kB (remembered sound, camera and mission: src/prefs.js and its boot wiring, +0.27 kB over main's 200.97, paid for by aliasing the renderer's PMREMGenerator to src/noPmrem.js, −4.0 kB: WebGLEnvironments built it, and the classes only it used, for env maps the sim never sets). ~3.7 kB of headroom: spend it on features, not by default. 2026-11-16 (0189): 200.96 kB (the power-off 180's mission entry and blurb, its lazy import and p180Step hook, +0.11 kB over main's 200.85 measured the same way (the 0188 line's 200.53 no longer rebuilds: main measured 200.85 on 2026-11-16), paid for in part by the ?debug snapshot's wingLow and wake moving into their lazy chunks (debugSnap); power180.js is a lazy chunk). ~40 B of headroom: the next boot feature trims first. 2026-11-15 (0188): 200.53 kB (the wing-low lesson's mission entry and blurb, its lazy import, checkWingLow, the weather, coach, flaps and landing hooks, the touch pedals' ramp and toggle and the snapshot's wingLow, +0.72 kB over main's 199.81; wingLow.js is a lazy chunk). 2026-11-15 (0187): 199.81 kB (the pattern-entry mission's entry and blurb, its entryStep and entryResult hooks, +0.19 kB over main's 199.62; the entry is pattern.js's lazy chunk). 2026-11-14 (0182): 199.59 kB (the soft-field lesson's mission entry and blurb, its lazy import, step, coach and landing-skip hooks,
the snapshot's softField and surfaceMu, gear.js's surface μ and deeplink.js skipping the lesson for ?airport and the callouts off in it, +0.42 kB; softField.js is a lazy chunk). 2026-11-14 (0181): 199.17 kB (the short-field lesson's mission entry and blurb, its lazy import, step, coach target, flaps and flare height,
gate, Kid, speed bug and stop-hold hooks and the snapshot's shortField, +0.68 kB over main's 198.49; shortField.js is a lazy chunk). 2026-11-12 (0171): 198.49 kB (rebindable keys: input.js keyCode/setKeyMap, the key listeners reading it and the stored map's lazy
fetch, +0.15 kB; the table, storage and Keys view are keyMap.js in controlsSheet.js's lazy chunk: in input.js they cost +0.57 kB). 2026-11-12 (0164): 198.34 kB (the slow-flight mission's entry, its lazy import and wiring, the snapshot's slowFlight, +0.32 kB; slowFlight.js is a lazy chunk). 2026-11-12 (0115): 198.02 kB (the wake lesson's mission entry, its lazy import, checkWake, the coach/gate/Kid-guide hooks
and assists.js kidFinalGuide's liftM, +0.46 kB; wake.js is a lazy chunk). 2026-11-12 (0174): 197.56 kB (the two unusual-attitude missions' entries and their wiring, +0.31 kB over main's 200.97, paid
for by aliasing three's WebXRManager to src/noXr.js, −3.7 kB: WebGLRenderer built the whole WebXR stack, its controllers and
depth sensing, for a sim that never starts an XR session). ~3.4 kB of headroom: spend it on features, not by default.
2026-10-26 (0078): 200.89 kB (magvar +70 B, paid for by `byId` for main.js's ~200
`document.getElementById` calls, −180 B). 2026-10-26 (0087): 200.99 kB (main was 199.89 after 0086/0034/0085; the drill's wiring and prompts, its
state machine, grade and card text are a lazy chunk). 2026-10-26 (0090): 200.98 kB (pitch stability +90 B, paid for by
moving the ?debug overlay's inline style into styles.css). 20 B of headroom: the next boot feature trims first. 2026-11-01 (0019): 200.19 kB (the replay's lazy import, the recorder call, REPLAY wiring and the camera hook, +0.19 kB; replay.js is a lazy chunk). 2026-11-02 (0060): 200.42 kB (the night/dusk missions' entries and missionSun's wiring). 2026-11-02 (0130): 200.60 kB (the coach card's slot check, placeCoach, +0.18 kB). 2026-11-02 (0131): 200.72 kB (the ?debug PAPI fields; the HUD and 3D lamps share airports.js papiWhite). 2026-11-02 (0132): 200.99 kB (the altitude tape's MSL tab, its layout and ?debug rect, +0.27 kB); 10 B of headroom: the next boot feature trims first. 2026-11-03 (0121): 200.99 kB (the seat load factor and the F-16 limiter's hook, paid for by the limiter's lazy chunk src/fbw.js and the ?debug runwayScreen moving into src/debugScreen.js); a few bytes of headroom. 2026-11-03 (0136): 200.98 kB (every touch control lets go on its pointer's end anywhere and on the window's blur, +70 B, paid for by the ?debug-only papiLampsWhite moving into src/debugScreen.js). 2026-11-03 (0141): 200.94 kB (the flaps-up Vy takeoff trim, +20 B, paid for by the ?debug snapshot's landmark seats moving into src/debugScreen.js `landmarkSeats`, −60 B). 2026-11-03 (0133): 200.98 kB (the F-16's wave drag and its data are a lazy chunk, src/supersonic.js; boot pays its import and aero.js's hook, +50 B; 20 B of headroom). 2026-11-04 (0100): 200.92 kB (Kid's de-crab, its hold on the mains and the line-up over the whole runway, +~130 B, paid for by the graphics-lost card's three longer lines moving into index.html data-* on #txtGfxLost and the weather badge's live colours into Tailwind data-[live]: classes there, −150 B: bytes moved into the boot HTML, not saved). 2026-11-03 (0137): 200.91 kB (the caption's warning-first cap; paid for by the HUD's gate verdict moving into the lazy src/gateVerdict.js and the ?debug test hooks openaeroDebugFinal/Hop/DeadStick into src/debugScreen.js hooks()). 2026-11-01 (0027): 199.96 kB (main was 199.70; the windsocks' lazy import, update and ?debug line, +0.26 kB; windsock.js is a lazy chunk). 2026-10-27 (0048): 200.996 kB (the pattern mission and its wiring +160 B, paid for by one
`loadDrill` for the drills' lazy chunks, `startDrills`, and the ?debug Google usage line and
snapshot moving into photoreal.js `debugLine`/`debugState`); 4 B of headroom. A lazy chunk that
imports a boot symbol nothing else imported grows the boot chunk's exports: inline it instead. 2026-10-27 (0097): 200.996 kB (Kid's
line-up on the ground track, paid for by main.js's seven `0.514444` literals becoming `KTS_TO_MPS`). 2026-10-28 (0098): 200.994 kB (Kid's final guide as assists.js
kidFinalGuide with its past-the-threshold gate, +70 B, paid for by the ?debug snapshot's moving-parts poses moving into the lazy surfaces.js
chunk (`partPoses`), its go-around a plain copy, one `if (debugOverlay)` for the ?debug hooks and a dead `_q1`); 6 B of headroom. 2026-11-04 (0140): 200.91 kB (the altitude tab's drawing moved into the lazy gateVerdict.js with Kid/Learner's plain words; the top bar's word is CSS). 2026-11-04 (0148): 200.97 kB (the engine voice's lazy import, per-frame call and fallback drone, +60 B over 0140's 200.91; src/engineSound.js is a lazy chunk). 2026-11-05 (0150): 200.98 kB (Kid/Learner's rollout rudder, +~50 B, paid for by the ?debug readout's element and text moving into src/debugScreen.js `overlay` and dropping the snapshot's elevInput, which nothing read). 2026-11-04 (0151): 200.98 kB (the dark-sun Day default at boot and the caption's dark band on the unrounded -6°, +30 B over 0152's 200.95: grows, under the 201 line). 2026-11-04 (0144): 200.96 kB (the C172's tail contact, +~120 B, paid for by dropping three snapshot fields nothing read (trimShown, crosswindMission, cloudLayers), one heading sum in it, and its draw-call readout moving to debugScreen.js renderInfo). 2026-10-28 (0099): 200.982 kB (the piston lapse's friction term, paid for by folding engine.js's P0/T0 constants into the one line that used them); 18 B of headroom. 2026-10-30 (0112): 196.74 kB (main was 196.07; the windshear mission's entry and wiring, +0.67 kB; windshear.js is a lazy chunk). 2026-10-29 (0108): 195.06 kB (main was 194.35; the wet-runway μ table, the METAR weather-group parse and the labels, +0.71 kB). 2026-10-29 (0107): 195.42 kB (main was 195.06; the rejected takeoff's mission, wiring and ENGINE FIRE banner, +0.36 kB; rto.js is a lazy chunk). 2026-10-29 (0111): 196.02 kB (the density-altitude rule, line, per-mission hints and briefing, +0.60 kB). 2026-10-29 (0104): 194.29 kB (the engine-failure missions' entries and wiring, +0.40 kB over main's 193.89; engineOut.js is a 2.6 kB lazy chunk). 2026-10-28 (0105): 192.38 kB (−8.6 kB, no behaviour change: the primitive 737's wing and fin were three's `ExtrudeGeometry`, which pulled earcut and every curve class into boot; `src/prism.js` builds the same flat-sided outlines from a `BufferGeometry`). A headroom under ~10 B is noise: the boot chunk embeds ~20 lazy chunks' hashed names, and a lazy-only edit moved the total −6 to +9 B over 8 rebuilds (0141's panel). Rank the boot chunk by source (a `--sourcemap` build, gzip per source) before trimming: one three.js class can outweigh a week of literal trims. 2026-11-06 (0076): 200.988 kB (the landing light rides in the runway lights' chunk, so boot pays its constructor call and per-frame update, +~40 B; paid for by the runway lights' on/off rule moving into their own update, the runway lights' and windsocks' ?debug handles set by their chunks, and openaeroDebug's runwayScreen/render spread from debugScreen.js `screen`, −55 B; a ConeGeometry in a lazy chunk split three's BufferGeometry out of boot, +620 B: CylinderGeometry(0, …) draws the same cone). 2026-11-09 (0161): 200.98 kB (the steep-turn mission's entry, its lazy import and wiring, the snapshot's steepTurns and the assists' turn compensation, +~0.35 kB, paid for by src/gamepad.js becoming a lazy chunk fetched once a pad shows up in getGamepads, −0.40 kB, and one drillCard for the stall/RTO/windshear/steep-turn cards; ~20 B of headroom). 2026-11-09 (0162): 200.99 kB (the Cessna's fuel is in the runway lights' chunk, created with the buffet; boot pays loadScenario's `sim.fuelGal = null`, ~+6 B). 2026-11-11 (0070): 200.85 kB (the 737's flaps 5 notch: aero.js vrFor/landingFlaps and their wiring in main.js and assists.js, the notch data, +~110 B over main's 200.74; lowIfr.js, takeoffCoach.js and trim.js inline the rules). 2026-11-11 (0149): 200.97 kB (the ground roll's rumble and squeal ride in engineSound.js's lazy chunk; boot pays audio.js's import hook, its .catch(console.warn) and two calls, +~25 B). 2026-11-11 (0145): 200.95 kB (the tower clearance's lazy import, its per-frame call and the caption's hold argument, +~100 B; the words and the trigger are tower.js's chunk). 2026-11-11 (0066): 200.74 kB (the F-16's TP-1538 lift table above 20° in aero.js liftCoefficient and its spec rows, +~130 B over main's 200.61). 2026-11-10 (0109): 200.60 kB (the Cessna's post-stall pitch break is a lazy chunk, src/pitchBreak.js; boot pays its import and flightModel.js's two reads of spec.pitchBreak, +50 B over main's 200.55). 2026-11-10 (0092): 200.55 kB (the low-ceiling mission's entry, the Weather group, its lazy import, currentWeather/flow/coach/DH hooks and the wind box's category, +~0.39 kB, paid for by moving parseMetar, metarWetRunway, cloudLayers and today's crosswind pick out of boot into src/metar.js, a lazy chunk fetched with the first report, −0.86 kB: nothing at boot reads a METAR). 2026-11-10 (0080): 200.97 kB (the traffic's lazy chunk imports ~13 boot symbols the boot chunk now exports and main.js passes `sim.fm`, +~90 B, paid for by the gamepad toast's words and padName moving into gamepad.js, the ?debug snapshot's windsocks into debugScreen.js, its unread sun.azimuthDeg and three lazy-import catches becoming `.catch(console.warn)`; importing flightModel.js, three's Group or nightGround.js from a lazy chunk split aero.js, Object3D or Color out of boot, +0.3-0.6 kB each: see traffic.js). 2026-11-10 (0169): 200.98 kB (the iOS audio session rides in engineSound.js's lazy chunk; boot pays its two hooks in audio.js (update and pause), +~30 B, paid for by main.js's four primitive-aircraft ConeGeometry becoming CylinderGeometry(0, …), the same mesh, which drops three's ConeGeometry class, −20 B; setValueAtTime → .value trims measured 0). 2026-11-09 (0079): 200.98 kB (the stall buffet costs boot nothing: runwayLights.js's createTouchdownFeel wraps touchdownFeel.js's and creates it when the group is added to the scene; a constructor call in main.js measured 200.99-201.004 over lazy-only edits, i.e. over the line). 2026-11-09 (0147): 200.97 kB (the touchdown feel's constructor and its touch() call (not behind a menu), its re-export through the runway lights' chunk and audio.js's ctx getter (replacing `started`), +~60 B, paid for by three lazy-chunk catches becoming `.catch(console.warn)` (the failed import names its chunk) and the mission picker's colour map becoming one ternary). 2026-11-06 (0030): 200.997 kB (the ATIS chunk's lazy import on Start flight, +~20 B, less the DFW FLOW text built from the flow's own word, −8 B; src/atis.js is a lazy chunk; 3 B of headroom: the next boot feature trims first). 2026-11-05 (0156): 200.94 kB (the roll law's rollRateGain/rollHoldScale, their wiring into the autopilot and assists and the
F-16's stick hook, +~170 B, paid for by the speed tape's trim bug and low-speed band drawing moving into the lazy gateVerdict.js, −230 B;
the F-16's stick shaping is fbw.js's). 2026-11-04 (0093): 200.99 kB (the takeoff coach's lazy import and coach wiring, +~100 B, paid for by the go-around
and stall drills' ranks and the go-around's touch words moving from coach.js into goAround.js / stallDrill.js; the lazy
chunk reads sim.stallKts rather than import aero.js, and inlines trim.js's rule: importing trim.js split it out of boot, +620 B). Gzip
eats repeated-literal trims (an `onClick` helper for ~35 click bindings and a `noseHdgDeg()` helper each
measured 0 or worse): move code to a lazy chunk instead. 2026-10-26 (0036): 200.95 kB (the dead-stick mission, engine-out flag and its effects, coach hook and HUD readouts, paid for by moving the go-around and stall drills' coach words into their lazy chunks through coach.js DRILL_TEXT, and the abeam spawn to a lat/lon). 2026-10-26 (0091): 200.61 kB (the bounce tracker, prompts and re-contact crash, paid for by moving the results card (results.js) and the autopilot tutor's words and phases (apTutor.js) into lazy chunks fetched after boot). 2026-10-23 (0084): 199.2 kB by that measure (main was 206.7, which Vite printed as 208.9): bare `three` resolves to
`three/src/Three.js` (vite.config.js) so the bundler splits it per file, the three.js the lazy glTF/3D-tiles chunks
need (animation, skinning, loaders' classes) leaves the boot chunk for theirs (the boot part of three that they share
is a few small modulepreloaded chunks: a manual `codeSplitting` group for it made a chunk cycle through rolldown's
runtime helpers, `__exportAll is not a function` at boot, and `strictExecutionOrder` cost 7 kB); photoreal.js + googleSession.js load on Fly through `src/photorealLazy.js`. Vite's own per-file gzip column reads
~1% higher than the script. History: 208.9 kB after 0082, 205.68 kB on 2026-10-22 (over the line since 0045). (2026-10-21: 201.00 kB after 0045's model hook; the loader,
decoder and model are lazy, the twin-jet is 29 kB gz. 2026-10-19: 200.27 kB after 0055/0056/0011: the night
ground shader the imagery needs at first paint, the HUD tapes, clean view and When? picker
(+3.0 kB); the sky dome (4.9 kB gz) and runway lights (1.9 kB) are lazy chunks and the star
catalogue (43 kB gz) is fetched by the dome; raised from 198 to 201. Before that: 197.25 kB with the ?fdm=jsbsim hook and the turn-rate heading hold (+0.3 kB), raised from 197 to 198; JSBSim itself is a lazy chunk, 4.6 kB JS + 493 kB WASM gz, fetched only with ?fdm=jsbsim; 196.95 kB after 0042's assist levels, raised from 196 to 197; 195.02 kB after 0032's wake lock + pause on hide (+0.43 kB after trimming to locals and dropping a per-frame duplicate), raised from 195 to 196; 194.6 kB after 0029's generated mission picker; 193.2 kB after 0046 and 0026; 191.4 kB raised from 190 for the validated flight model: atmosphere, engines, per-flap aero, feed-forward autothrottle; 2026-10-17: 184 kB, almost all three.js; raised
from 180 for photoreal: three is one module, so the core classes the lazy glTF/3D-tiles
chunk needs are hoisted into the entry chunk; 3d-tiles-renderer + Draco load only when
photoreal starts), CSS ≤ 10 kB gzipped (4.2 kB). Frame-time numbers live in `docs/PERF.md`.

## 6 · The agents

Four cloud routines run this repo with no human in the loop (see `agents/prompts/`):

| Agent | Job | Branch prefix |
|---|---|---|
| Scout | Plays the build, researches, grooms and refills `docs/backlog/` | `scout/` |
| Builder | Ships the top ready ticket test-first, merges on green, verifies live | `build/`, `fix/` |
| Keeper | Dependencies, perf budget, refactors, prompt tuning, red-main backstop | `keep/` |
| Validator | Independently checks merged work: flight test cards vs published data, iPhone/iPad/Android device runs, a first-timer and a pilot play-through; files gaps, reverts regressions | `fix/`, `scout/` |

Nobody validates their own work. Before merge the Builder runs a three-reviewer
validation panel (flight physics, device + performance, first-timer); after merge the
Validator measures again from the outside.

The operator controls them via `agents/control.json` (pause, per-agent enable, focus,
caps) and their schedules at https://claude.ai/code/routines (frequency).

## 7 · Definition of done

- [ ] `npm run check` green locally and in CI
- [ ] Test added that fails without the change
- [ ] Flight-model changes: `tests/flight` green, a card for the new behaviour, no card regressed
- [ ] Validation panel run (Builder § 7); findings fixed and listed in the PR body
- [ ] Screenshot checked at 1280x720, 390x844, 844x390 and 820x1180 (iPad)
- [ ] No new runtime hosts, no new console errors, frame budget held
- [ ] Ticket marked `shipped` with PR number; `docs/CHANGELOG.md` line added
- [ ] Lesson appended to `docs/LESSONS.md` if one was learned
