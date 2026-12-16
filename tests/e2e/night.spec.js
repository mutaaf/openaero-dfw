import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors, enterCockpit, FULL_RES } from './helpers.js';

test.use(FULL_RES);

// Night keeps the world: the imagery stays readable (moonlight + city lights, never black),
// the runways light up (ticket 0011), and the real stars and Moon are overhead.

const snap = (page) => page.evaluate(() => window.openaeroDebug());

// Mean luminance and the count of bright (lum > 200) pixels in a band of the bare canvas,
// rows from y0 to y1 and columns from x0 to x1 (fractions of the size), at full resolution (lights are 2-5 px).
async function band(page, y0, y1, x0 = 0, x1 = 1, grid = false) {
  const style = await page.addStyleTag({
    content: 'body * { visibility: hidden !important; } #simCanvas { visibility: visible !important; }',
  });
  const png = await page.locator('#simCanvas').screenshot();
  await style.evaluate((el) => el.remove());
  return page.evaluate(async ([b64, y0, y1, x0, x1, grid]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const top = Math.round(y0 * img.height);
    const left = Math.round(x0 * img.width);
    const bw = Math.round(x1 * img.width) - left, bh = Math.round(y1 * img.height) - top;
    const d = ctx.getImageData(left, top, bw, bh).data;
    let sum = 0, bright = 0;
    const cells = grid ? new Array(24).fill(0) : null; // 8 columns x 3 rows of the band
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      sum += l;
      if (l > 200) {
        bright++;
        if (cells) { const p = i / 4; cells[Math.min(2, Math.floor(3 * Math.floor(p / bw) / bh)) * 8 + Math.min(7, Math.floor(8 * (p % bw) / bw))]++; }
      }
    }
    return { mean: sum / (d.length / 4), bright, ...(cells && { w: img.width, h: img.height, cells: cells.join(',') }) };
  }, [png.toString('base64'), y0, y1, x0, x1, grid]);
}

async function pickTime(page, label) {
  await page.locator('#btnOpenMissions').click();
  await page.locator('#timePicker .btnTime', { hasText: label }).click();
  await page.locator('#btnStartFlight').click();
}

test.beforeEach(async ({ page }) => { await stubTiles(page); });

test('at night the ground stays visible, and the sky has stars, the Moon and lit runways', async ({ page }) => {
  test.setTimeout(120_000); // two time picks at full resolution: 40-57 s on CI against the 60 s default, a timeout on #402's run 3 (main too, 3 at once here)
  const errors = collectErrors(page);
  await enterCockpit(page);
  await pickTime(page, 'Day');
  await expect.poll(async () => (await band(page, 0.62, 1)).mean, { timeout: 15_000 }).toBeGreaterThan(60);
  const day = (await band(page, 0.62, 1)).mean;
  expect((await snap(page)).sky.cityLights).toBe(0);

  await pickTime(page, 'Night');
  await expect.poll(async () => (await snap(page)).sky.stars, { timeout: 15_000 }).toBe(1);
  const s = (await snap(page)).sky;
  expect(s.nightness).toBe(1);
  expect(s.cityLights).toBe(1);
  expect(s.runwayLights).toBeGreaterThan(5000);
  expect(s.moonIllumination).toBeGreaterThanOrEqual(0);
  expect(s.moonIllumination).toBeLessThanOrEqual(1);
  // The imagery is moonlit, not gone: before 2026-10-19 night ground was ~3% of day.
  const night = await band(page, 0.62, 1);
  expect(night.mean).toBeGreaterThan(day * 0.25);
  expect(errors).toEqual([]);
});

test('the runway and approach lights show from the 4 NM final at night (ticket 0011)', async ({ page }) => {
  await enterCockpit(page);
  await pickTime(page, 'Night');
  await expect.poll(async () => (await snap(page)).sky.runwayLights, { timeout: 15_000 }).toBeGreaterThan(5000);
  // The runways sit just under the horizon ahead; with the tiles stubbed flat green, the
  // bright pixels there are the lights.
  // Measured 2026-10-19 at 1280x720: ~850 bright pixels with the lights, ~130 from the
  // PAPIs alone without them.
  await expect.poll(async () => (await band(page, 0.5, 0.62)).bright, { timeout: 15_000 }).toBeGreaterThan(450);
});

// Ticket 0060: night and dusk missions bring their own sky for their run, then give the
// player's When? choice back.
const pressed = (page, label) => page.locator('#timePicker .btnTime', { hasText: label });

test('the KDFW 35C night ILS flies at night with the lights showing, and the next mission gives When? back (0060)', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${BASE}?debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  // The player's own choice first: Dusk.
  await pressed(page, 'Dusk').click();
  await page.locator('#missionList .btnMission[data-scenario="kdfw_35c_night"]').click();
  await expect.poll(async () => (await snap(page)).sun.mode).toBe('Night');
  await expect(pressed(page, 'Night')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  expect((await snap(page)).mission).toBe('kdfw_35c_night');
  await expect.poll(async () => (await snap(page)).sky.runwayLights, { timeout: 15_000 }).toBeGreaterThan(5000);
  // No reduced-motion preference: the approach lights' flashers sequence (0246; steady with it: flashers.mobile.spec.js).
  expect(await page.evaluate(() => window.openaeroRunwayLights.flash)).toBe(1);
  // Paused near the 4 NM spawn, inside the page, so the lit and dark frames are the same scene
  // wherever the runner is: flying on, the PAPIs and the runway fill the band and the dark
  // count climbs (~250 at 500 ft, ~440 at 160 ft here; a slow CI runner read >= 450, 2026-11-23).
  await page.evaluate(() => document.getElementById('btnPause').click());
  expect((await snap(page)).paused).toBe(true);
  const s = await snap(page);
  const agl = Math.round(s.aglFt);
  // Same threshold as the 0011 test (~850 lit vs ~130 from the PAPIs alone at 1280x720),
  // and the control: with the runway lights' materials off, the count drops below it.
  // Each frame's numbers and where its bright pixels sit (an 8 x 3 grid over the band) are logged:
  // CI read >= 450 dark at the spawn where this sandbox reads ~30 (2026-11-23).
  // Every read's time in ms (and any error) is logged too: on a slow CI runner (#325, 2026-11-26) no dark read came back
  // inside the old 10 s poll (`dark: null`) while this sandbox reads in ~1 s, so both polls get the same 15 s.
  let lit = null, dark = null;
  const reads = [];
  const read = async () => {
    const t0 = Date.now();
    try { const b = await band(page, 0.5, 0.62, 0, 1, true); reads.push(Date.now() - t0); return b; }
    catch (e) { reads.push(`${Date.now() - t0}:${String(e.message || e).slice(0, 80)}`); throw e; }
  };
  const ctx = () => JSON.stringify({ agl, px: s.pixelRatio, pitch: s.pitchDeg, sky: s.sky, lit, dark, reads });
  await expect.poll(async () => (lit = await read()).bright, { timeout: 15_000, message: `lit: ${agl} ft` }).toBeGreaterThan(450);
  reads.push('dark');
  await page.evaluate(() => { window.openaeroRunwayLights.points.traverse((o) => { if (o.material) o.material.visible = false; }); });
  try {
    await expect.poll(async () => (dark = await read()).bright, { timeout: 15_000, message: `dark: ${agl} ft` }).toBeLessThan(450);
  } finally {
    console.log(`[night 0060] ${ctx()}`);
  }
  await page.evaluate(() => { window.openaeroRunwayLights.points.traverse((o) => { if (o.material) o.material.visible = true; }); });
  await page.evaluate(() => document.getElementById('btnPause').click());
  expect((await snap(page)).paused).toBe(false);

  // The next mission without a sky of its own gives the player's Dusk back.
  await page.locator('#btnOpenMissions').click();
  await page.locator('#missionList .btnMission[data-scenario="kdfw_35c_final"]').click();
  await expect.poll(async () => (await snap(page)).sun.mode).toBe('Dusk');
  await expect(pressed(page, 'Dusk')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('the KDAL 31R dusk final flies at dusk; a When? pick during it is the player\'s to keep (0060)', async ({ page }) => {
  await page.goto(BASE);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#missionList .btnMission[data-scenario="kdal_31r_dusk"]').click();
  await expect.poll(async () => (await snap(page)).sun.mode).toBe('Dusk');
  await expect(pressed(page, 'Dusk')).toHaveAttribute('aria-pressed', 'true');
  // The player picks Day while on it: that is theirs now, the next mission keeps it.
  await pressed(page, 'Day').click();
  // A reload of the same mission (the METAR refresh, an assist change, FLY AGAIN) keeps it.
  await page.evaluate(() => document.querySelector('#selScenario').dispatchEvent(new Event('change')));
  expect((await snap(page)).sun.mode).toBe('Noon');
  await expect(pressed(page, 'Day')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#missionList .btnMission[data-scenario="kdal_31r_final"]').click();
  await expect.poll(async () => (await snap(page)).mission).toBe('kdal_31r_final');
  expect((await snap(page)).sun.mode).toBe('Noon');
});

// Ticket 0076: the landing light lights a patch of ground ahead on a night final, and nothing by day.
// A 737 put on 35C's final at 0.15 NM (~100 ft on the 3° path) and paused at once, so every run
// measures the same frame wherever the runner's speed would have flown it; then the bare canvas
// with the light on and off (L). The measure is how many pixels of the lower half of the view got
// brighter, not a mean over a fixed box: where the pool falls on screen moves with the height, and
// a box over the white threshold bars can't get brighter.
async function canvasPng(page) {
  const style = await page.addStyleTag({
    content: 'body * { visibility: hidden !important; } #simCanvas { visibility: visible !important; }',
  });
  const png = await page.locator('#simCanvas').screenshot();
  await style.evaluate((el) => el.remove());
  return png.toString('base64');
}
// Pixels in rows y0..1 (a fraction of the height) whose luma rose by more than 6 from `a` to `b`, as a
// fraction of the band; and those that fell (a control: nothing should).
function brighter(page, a, b, y0 = 0.5) {
  return page.evaluate(async ([a, b, y0]) => {
    const load = async (s) => {
      const img = new Image();
      img.src = `data:image/png;base64,${s}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const top = Math.round(y0 * img.height);
      return ctx.getImageData(0, top, img.width, img.height - top).data;
    };
    const A = await load(a), B = await load(b);
    const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    let up = 0, down = 0;
    for (let i = 0; i < A.length; i += 4) {
      const d = lum(B, i) - lum(A, i);
      if (d > 6) up++; else if (d < -6) down++;
    }
    return { up: up / (A.length / 4), down: down / (A.length / 4) };
  }, [a, b, y0]);
}
async function lightOnOff(page) {
  // Teleport, let exactly one frame step the physics (the telemetry, aglFt included, is written there;
  // a frame's dt is capped), then pause, all inside the page: a click after a poll let a slow CI
  // runner fly from ~100 ft down to 56 ft first (main, 2026-11-10).
  await page.evaluate(async () => {
    window.openaeroDebugFinal('KDFW', '35C', 0.15);
    await new Promise((r) => requestAnimationFrame(() => r()));
    document.getElementById('btnPause').click();
  });
  await expect.poll(async () => (await snap(page)).mission).toBe('debug_KDFW_35C_0.15');
  expect((await snap(page)).paused).toBe(true);
  const agl = (await snap(page)).aglFt;
  const on = await page.evaluate(() => window.openaeroLandingLight.debug());
  // The teleport streams new imagery tiles: wait until none has arrived for a second.
  let loaded = -1;
  await expect.poll(async () => {
    const n = (await snap(page)).terrain.loaded;
    const settled = n === loaded;
    loaded = n;
    return settled;
  }, { timeout: 30_000, intervals: [1_000] }).toBe(true);
  await page.waitForTimeout(400);
  const lit = await canvasPng(page);
  await page.keyboard.press('KeyL');
  await expect.poll(() => page.evaluate(() => window.openaeroLandingLight.on)).toBe(false);
  // The menu says so (the HUD menu's Land light button).
  await expect(page.locator('#btnLandLight')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#txtLandLight')).toHaveText('OFF');
  await page.waitForTimeout(400);
  const dark = await canvasPng(page);
  const change = await brighter(page, dark, lit);
  await page.keyboard.press('KeyL'); // back on for the next case
  await page.locator('#btnPause').click();
  return { agl, on, ...change };
}

test('the landing light lights the ground ahead at 100 ft on a night final, and nothing at Noon (0076)', async ({ page }) => {
  // Two settled-tile waits (up to 30 s each) and four full-res frame compares: 60 s ran out on a slow runner.
  test.setTimeout(150_000);
  const errors = collectErrors(page);
  await page.goto(`${BASE}?debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await pressed(page, 'Night').click();
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await expect.poll(() => page.evaluate(() => !!window.openaeroLandingLight), { timeout: 15_000 }).toBe(true);
  const night = await lightOnOff(page);
  console.log('[0076 night]', JSON.stringify(night));
  // ~100 ft at the spawn, paused one frame after the teleport.
  expect(night.agl, JSON.stringify(night)).toBeGreaterThan(60);
  expect(night.agl, JSON.stringify(night)).toBeLessThan(120);
  expect(night.on).toMatchObject({ on: true, lit: true });
  // Measured 2026-11-06 at 1280x720 (FULL_RES), 81 ft: 3.5% of the lower half brighter with the light,
  // none darker; the same frames with nothing changed (and Noon, below) are 0. The threshold sits between.
  expect(night.up, JSON.stringify(night)).toBeGreaterThan(0.01);
  expect(night.down, JSON.stringify(night)).toBeLessThan(0.002);

  await pickTime(page, 'Day');
  await expect.poll(async () => (await snap(page)).sky.cityLights, { timeout: 15_000 }).toBe(0);
  const day = await lightOnOff(page);
  console.log('[0076 day]', JSON.stringify(day), JSON.stringify(await page.evaluate(() => [window.openaeroRunwayLights?.points.visible, window.openaeroDebug().sky])));
  expect(day.on).toMatchObject({ on: true, lit: false });
  expect(day.up, JSON.stringify(day)).toBe(0); // identical frames
  expect(day.down, JSON.stringify(day)).toBe(0);
  expect(errors).toEqual([]);
});

// Ticket 0247: each end lights its approach as its FAA record has it. Love Field 13R has no approach
// lights (its reciprocal, 31L, has a MALSR), so a 4 NM night final to it shows none out ahead.
test('a night final to an end with no approach lights (KDAL 13R) has none laid out; 35C keeps its ALSF-2 (0247)', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto(`${BASE}?debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await pickTime(page, 'Night');
  await expect.poll(async () => (await snap(page)).sky.runwayLights, { timeout: 15_000 }).toBeGreaterThan(5000);
  await page.evaluate(() => window.openaeroDebugFinal('KDAL', '13R', 4));
  expect((await snap(page)).activeRunway).toBe('KDAL_13R');
  const n = await page.evaluate(() => ['KDAL_13R', 'KDAL_31L', 'KADS_34', 'KDFW_35C', 'KDFW_17R'].map((id) => window.openaeroRunwayLights.approachAt(id)));
  // none · MALSR (90 bars + 9 flashers) · REIL (2) · ALSF-2 (140 + 14) · MALSR
  expect(n).toEqual([0, 99, 2, 154, 99]);
  expect(errors).toEqual([]);
});

// Ticket 0251: each lighted field has its white-and-green beacon (AIM 2-1-9; the 5010 record lists one at all
// six), one per airport, in the runway lights' chunk; flashing at night, not drawn by day in VFR.
test('a night final from 10 NM to KDFW has the field\'s one beacon laid out with the lights; by day nothing is drawn (0251)', async ({ page }) => {
  test.setTimeout(120_000); // two pinned-clock samples and a Day pick: ~55 s with 3 workers on a 4-core box, 23 s alone
  const errors = collectErrors(page);
  await page.goto(`${BASE}?debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await pickTime(page, 'Night');
  await expect.poll(async () => (await snap(page)).sky.runwayLights, { timeout: 15_000 }).toBeGreaterThan(5000);
  await page.evaluate(() => window.openaeroDebugFinal('KDFW', '35C', 10));
  expect((await snap(page)).activeRunway).toBe('KDFW_35C');
  const n = await page.evaluate(() => ['KDFW', 'KDAL', 'KAFW', 'KADS', 'KGKY', 'KFTW', 'KXXX'].map((id) => window.openaeroRunwayLights.beaconAt(id)));
  expect(n).toEqual([1, 1, 1, 1, 1, 1, 0]);
  await expect.poll(() => page.evaluate(() => window.openaeroRunwayLights.points.visible)).toBe(true);
  // From 10 NM it shows as a coloured point: at its projected pixel, white at one flash's peak and green at the next.
  // The beacon's clock is pinned (a slow runner's screenshots, ~2 s apart, could alias the 2.2 s flash and miss it).
  await page.evaluate(() => {
    const api = window.openaeroRunwayLights, update = api.update;
    api.update = (t, px, night, eye, vis, ceil) => update(t, px, night, eye, vis, ceil, window.__beaconT);
  });
  // Paused, the view holds still between the projection and the screenshot: on a loaded runner the camera was
  // still settling after the teleport and the first sample read the dark ground beside the beacon (CI x3).
  await page.evaluate(() => document.getElementById('btnPause').click());
  await expect.poll(async () => (await snap(page)).paused).toBe(true);
  const style = await page.addStyleTag({ content: 'body * { visibility: hidden !important; } #simCanvas { visibility: visible !important; }' });
  const beaconPixel = async (t) => {
    await page.evaluate((t) => { window.__beaconT = t; }, t);
    // Wait for the second frame drawn with the pinned clock, not a fixed delay: on a loaded runner the first
    // screenshot after a 200 ms wait still showed a frame from before the pin (dark at the white peak, CI x3).
    const uv = await page.evaluate((t) => new Promise((res) => {
      const pts = window.openaeroRunwayLights.points.children.find((c) => c.name === 'runwayLights:KDFW');
      let seen = 0;
      pts.onBeforeRender = (r, sc, cam) => {
        if (Math.abs(pts.material.uniforms.uBeaconT.value - t % 40) > 1e-6 || ++seen < 2) return;
        pts.onBeforeRender = () => {};
        const k = pts.geometry.attributes.aKind.array, p = pts.geometry.attributes.position.array;
        const j = k.indexOf(8);
        const v = new cam.position.constructor(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]).project(cam);
        res([(v.x + 1) / 2, (1 - v.y) / 2]);
      };
    }), t);
    const png = await page.locator('#simCanvas').screenshot();
    return page.evaluate(async ([b64, u, v]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(Math.round(u * img.width) - 5, Math.round(v * img.height) - 5, 11, 11).data;
      let best = [0, 0, 0];
      for (let q = 0; q < d.length; q += 4) if (d[q] + d[q + 1] + d[q + 2] > best[0] + best[1] + best[2]) best = [d[q], d[q + 1], d[q + 2]];
      return best;
    }, [png.toString('base64'), ...uv]);
  };
  const white = await beaconPixel(0), green = await beaconPixel(60 / 27);
  await style.evaluate((el) => el.remove());
  console.log('[0251 beacon px]', JSON.stringify({ white, green }));
  expect(Math.min(...white), `white ${white}`).toBeGreaterThan(200);
  expect(green[1], `green ${green}`).toBeGreaterThan(150);
  expect(green[1] - green[0], `green ${green}`).toBeGreaterThan(60);
  await pickTime(page, 'Day');
  await page.waitForTimeout(2000);
  console.log('[0251 day]', JSON.stringify(await page.evaluate(() => { const d = window.openaeroDebug(); return { vis: window.openaeroRunwayLights.points.visible, sky: d.sky, wx: d.wx, weather: d.weather }; })));
  await expect.poll(() => page.evaluate(() => window.openaeroRunwayLights.points.visible), { timeout: 15_000 }).toBe(false);
  expect(errors).toEqual([]);
});
