import { test, expect } from './fixtures.js';
import { stubTiles, stubMetar, enterCockpit, TEST_METAR } from './helpers.js';

const NORTH_30 = {
  ...TEST_METAR, wdir: 360, wspd: 30, wgst: null,
  rawOb: 'METAR KDFW 162053Z 36030KT 10SM BKN015 18/03 A3041',
  clouds: [{ cover: 'BKN', base: 1500 }],
};

test('real METAR drives the ribbon and the wind in the physics', async ({ page }) => {
  await stubTiles(page);
  await page.unroute('**/openaero/api/metar*');
  await stubMetar(page, [NORTH_30]);
  await enterCockpit(page);
  await expect(page.locator('#wxBadge')).toHaveText('LIVE METAR');
  await expect(page.locator('#txtMetarString')).toContainText('36030KT');
  await expect(page.locator('#txtMetarString')).toContainText('min ago');
  await expect(page.locator('#txtWindBadge')).toHaveText('360° @ 30 KT');
  await expect(page.locator('#txtFlow')).toContainText('NORTH');
  await page.selectOption('#selScenario', 'kdfw_35c_final');
  // 30 kt straight down 35C: indicated airspeed exceeds groundspeed by ~30 kt.
  await expect.poll(async () => {
    const s = await page.evaluate(() => window.openaeroDebug());
    return s.iasKts - s.gsKts;
  }, { timeout: 8_000 }).toBeGreaterThan(20);
  await expect(page.locator('#txtRwyWind')).toContainText('HW');
  const s = await page.evaluate(() => window.openaeroDebug());
  expect(s.cloudBaseFt).toBe(1500);
});

test('without the weather API it falls back to clearly labelled scenario weather', async ({ page }) => {
  await stubTiles(page);
  await page.unroute('**/openaero/api/metar*');
  await stubMetar(page, [], 503);
  await enterCockpit(page);
  await expect(page.locator('#wxBadge')).toHaveText('SCENARIO WX');
  await expect(page.locator('#txtMetarString')).toContainText('SCENARIO');
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(/\blive\b/i);
});

// 0254: `npm run preview` (which this suite runs against) answers /openaero/api/* with the edge Worker's empty case,
// so a local boot and flight with no route stubs for the API have a clean console and still say SCENARIO.
test('a local preview with no API stub: no errors or warnings from our code, weather labelled scenario', async ({ page }) => {
  await stubTiles(page);
  await page.unroute('**/openaero/api/metar*');
  const noise = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') noise.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => noise.push(`pageerror: ${e.message}`));
  const metar = page.waitForResponse((r) => r.url().includes('/openaero/api/metar'));
  await enterCockpit(page);
  const res = await metar;
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/^application\/json/);
  expect(await res.json()).toEqual({ metars: [] });
  await expect(page.locator('#wxBadge')).toHaveText('SCENARIO WX');
  await expect(page.locator('#txtMetarString')).toContainText('SCENARIO');
  expect(await page.locator('body').innerText()).not.toMatch(/\blive\b/i);
  // The server half only: the client never asks for the key off mutaafaziz.com (photorealAllowed); its read of a
  // non-JSON reply is tests/unit/jsonBody.test.js.
  const cfg = await page.request.get('/openaero/api/config');
  expect(await cfg.json()).toEqual({});
  await page.waitForTimeout(500); // fetchWeather's tail (metar.js, refreshWeather) runs after the response
  // SwiftShader's driver chatter (GPU stall on ReadPixels) is not ours; three.js's own WebGL errors still count.
  expect(noise.filter((t) => !/GL Driver Message|GPU stall|ReadPixels/i.test(t))).toEqual([]);
});
