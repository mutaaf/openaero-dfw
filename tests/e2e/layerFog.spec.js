import { test, expect } from './fixtures.js';
import { BASE, stubTiles, stubMetar, collectErrors, TEST_METAR } from './helpers.js';

// Ticket 0252: a live METAR's broken or overcast layer puts the camera in the cloud on any mission, not
// only the scripted low-IFR one. KDFW reporting 4 SM under an 800 ft overcast: the 4 NM final's spawn
// (~1,300 ft over the threshold) is in the layer, so the fog is the in-cloud ~120 m; under the base it is
// the report's 4 SM again (the break-out). A FEW250 day stays at the visibility's fog the whole way.
const OVC008 = {
  ...TEST_METAR, wdir: 350, wspd: 6, visib: '4', fltCat: 'IFR',
  rawOb: 'METAR KDFW 161953Z 35006KT 4SM BR OVC008 14/12 A3002', temp: 14, dewp: 12,
  clouds: [{ cover: 'OVC', base: 800 }],
};
const IN_CLOUD = 1.517 / 120;
const snap = (page) => page.evaluate(() => window.openaeroDebug());
const pause = (page, on) => page.evaluate((on) => { if (window.openaeroDebug().paused !== on) document.getElementById('btnPause').click(); }, on);
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));

async function fly(page, metar, mission = 'kdfw_35c_final') {
  await stubTiles(page);
  await page.unroute('**/openaero/api/metar*');
  await stubMetar(page, [metar]);
  await page.goto(`${BASE}?debug&mission=${mission}`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await expect.poll(async () => (await snap(page)).wxLive, { timeout: 10_000 }).toBe(true);
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await expect.poll(async () => (await snap(page)).clearFog, { timeout: 10_000 }).toBeGreaterThan(0);
}

async function finalAt(page, nm) {
  await page.evaluate((nm) => window.openaeroDebugFinal('KDFW', '35C', nm, 0), nm);
  await pause(page, false);
  await frames(page);
  await pause(page, true);
  await frames(page);
  return snap(page);
}

for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`OVC008: in the cloud at the 4 NM spawn, the 4 SM view back under the base (${vp.width}x${vp.height})`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(vp);
    const errors = collectErrors(page);
    await fly(page, OVC008);
    const clear = 1.517 / (4 * 1609.34);
    await expect.poll(async () => (await snap(page)).fogDensity, { timeout: 10_000 }).toBeCloseTo(IN_CLOUD, 6);
    const s = await snap(page);
    expect(s).toMatchObject({ wxLive: true, cloudBaseFt: 800, mission: 'kdfw_35c_final' });
    expect(s.clearFog).toBeCloseTo(clear, 9);
    expect(s.skyHidden).toBe(true); // no bright unfogged dome overhead in the cloud
    await pause(page, true);
    await frames(page);
    await page.screenshot({ path: test.info().outputPath(`in-cloud-${vp.width}.png`) });
    // Under the base: the report's own 4 SM.
    const under = await finalAt(page, 0.9);
    expect((under.pos.y - under.groundY) * 3.28084).toBeLessThan(700);
    expect(under.fogDensity).toBeCloseTo(clear, 9);
    expect(under.skyHidden).toBe(false);
    await page.screenshot({ path: test.info().outputPath(`break-out-${vp.width}.png`) });
    expect(errors).toEqual([]);
  });
}

test('FEW250: the visibility\'s fog the whole way down', async ({ page }) => {
  test.setTimeout(90_000);
  await fly(page, TEST_METAR);
  await pause(page, true);
  await frames(page);
  const spawn = await snap(page);
  expect(spawn.cloudBaseFt).toBe(null);
  expect(spawn.fogDensity).toBe(spawn.clearFog);
  const under = await finalAt(page, 0.9);
  expect(under.fogDensity).toBe(under.clearFog);
});

// A VFR lesson is flown clear of the cloud: steep turns at 3,000 ft under a 2,500 ft broken layer stay in the clear.
test('steep turns under BKN025: the drill is never flown blind', async ({ page }) => {
  test.setTimeout(90_000);
  await fly(page, { ...OVC008, rawOb: 'METAR KDFW 161953Z 35006KT 4SM BR BKN025 14/12 A3002', clouds: [{ cover: 'BKN', base: 2500 }] }, 'steep_turns');
  await pause(page, true);
  await frames(page);
  const s = await snap(page);
  expect(s.cloudBaseFt).toBe(2500);
  expect(s.fogDensity).toBe(s.clearFog);
  expect(s.skyHidden).toBe(false);
});
