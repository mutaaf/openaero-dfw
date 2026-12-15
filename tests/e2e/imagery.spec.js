import { test, expect } from './fixtures.js';
import { BASE, stubTiles, stubMetar, collectErrors } from './helpers.js';

// Ticket 0236: when the Esri tiles cannot be fetched the ground is drawn plain, and the credit
// line must say so rather than claim "Satellite imagery ©" over it; a toast says it once.
const ESRI = 'https://server.arcgisonline.com/**';
const TILE_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==', 'base64');
const credit = (page) => page.locator('#creditsFree a').first();

test('imagery blocked: the credit says unavailable, one toast, and a loaded tile brings the credit back', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await stubMetar(page);
  let blocked = true;
  await page.route(ESRI, (route) => (blocked
    ? route.abort('internetdisconnected')
    : route.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: TILE_PNG })));
  const toasts = [];
  await page.exposeFunction('__toastSeen', (t) => toasts.push(t));
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      const el = document.getElementById('toast');
      new MutationObserver(() => { if (!el.classList.contains('hidden')) window.__toastSeen(el.textContent); })
        .observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
    });
  });
  await page.goto(`${BASE}?debug`);
  await expect(credit(page)).toHaveText(/^Satellite imagery © Esri/);
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  const t0 = Date.now();
  await expect(credit(page)).toHaveText('Satellite imagery unavailable: showing terrain only', { timeout: 20_000 });
  expect(Date.now() - t0, 'not before the first 5 s of flight').toBeGreaterThan(4500);
  expect(await credit(page).getAttribute('href'), 'no link to imagery that is not there').toBe(null);
  // The elevation is baked and same-origin: its credit stays.
  await expect(page.locator('#creditsFree')).toContainText('Elevation: USGS 3DEP');
  await expect(page.locator('#toast')).toBeVisible();
  await expect(page.locator('#toast')).toHaveText('No satellite imagery right now: the terrain is plain. Flying still works.');
  // Imagery comes back: the next tile that loads restores the credit.
  blocked = false;
  await expect(credit(page)).toHaveText(/^Satellite imagery © Esri, Maxar, Earthstar Geographics$/, { timeout: 40_000 });
  expect(await credit(page).getAttribute('href')).toContain('esri.com');
  const said = new Set(toasts.filter((t) => /imagery/.test(t)));
  expect([...said]).toHaveLength(1);
  expect(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e))).toEqual([]);
});

// 0249 rides on this flight (no new boot: CI time): low on the 4 NM final the ground near the
// aircraft streams past the old z16 cap, the deep tiles in memory stay under their cap all the
// way, and every tile still comes from the one imagery host.
test('imagery working: the credit and the toast are unchanged after the first seconds of flight', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await stubTiles(page);
  const hosts = new Set();
  const zooms = new Set();
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.hostname !== 'localhost') hosts.add(u.host);
    const m = u.pathname.match(/\/tile\/(\d+)\//);
    if (m) zooms.add(Number(m[1]));
  });
  await page.goto(`${BASE}?debug`);
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  const terrain = () => page.evaluate(() => window.openaeroDebug().terrain);
  const t0 = Date.now();
  let peak = 0, finest = 0, cap = 0;
  // At least the first 7 s of flight, and on until the sharper tiles have drawn (a slow runner).
  while (Date.now() - t0 < 7000 || (finest <= 16 && Date.now() - t0 < 30_000)) {
    const t = await terrain();
    peak = Math.max(peak, t.deep, t.deepPeak, t.deepWantedPeak); // in memory, and asked for in one round
    finest = Math.max(finest, t.finestZoom);
    cap = t.deepCap;
    await page.waitForTimeout(250);
  }
  await expect(credit(page)).toHaveText(/^Satellite imagery © Esri/);
  await expect(page.locator('#toast')).not.toContainText('imagery');
  expect(cap).toBeGreaterThan(0);
  expect(peak, 'deep tiles in memory never exceed the cap').toBeLessThanOrEqual(cap);
  expect(Math.max(...zooms), 'tiles past z16 near the aircraft on the final').toBeGreaterThan(16);
  expect(finest).toBeGreaterThan(16);
  expect([...hosts], 'no host but the imagery one (and the page itself)').toEqual(['server.arcgisonline.com']);
  expect(errors).toEqual([]);
});
