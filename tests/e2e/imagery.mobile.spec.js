import { test, expect } from './fixtures.js';
import { BASE, stubMetar, collectErrors } from './helpers.js';

// Ticket 0236 on a phone (390x844, touch): with the imagery blocked the credit says so and the one
// toast sits above the horizon band (40-60% of the height in portrait), on screen.
test('390x844: no-imagery credit fits and its toast clears the horizon', async ({ page }, info) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await stubMetar(page);
  await page.route('https://server.arcgisonline.com/**', (route) => route.abort('internetdisconnected'));
  await page.goto(BASE);
  await page.locator('#btnStartFlight').tap();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  const credit = page.locator('#creditsFree a').first();
  await expect(credit).toHaveText('Satellite imagery unavailable: showing terrain only', { timeout: 30_000 });
  const toast = page.locator('#toast');
  await expect(toast).toBeVisible();
  const vp = page.viewportSize();
  const t = await toast.boundingBox();
  expect(t.y, 'toast on screen').toBeGreaterThanOrEqual(0);
  expect(t.x + t.width).toBeLessThanOrEqual(vp.width);
  expect(t.y + t.height, 'toast above the horizon band').toBeLessThanOrEqual(vp.height * 0.4);
  const c = await credit.boundingBox();
  expect(c.x).toBeGreaterThanOrEqual(0);
  expect(c.x + c.width, 'credit whole on screen').toBeLessThanOrEqual(vp.width);
  const shot = await page.screenshot({ path: info.outputPath('no-imagery-390x844.png') });
  await info.attach('no imagery 390x844', { body: shot, contentType: 'image/png' });
  expect(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e))).toEqual([]);
});

// On a phone held sideways the band above the horizon holds the heading and wind boxes: the toast
// goes below the horizon instead, still on screen (0236 panel).
test.describe('844x390 landscape', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test('the no-imagery toast clears the heading, the wind box and the horizon', async ({ page }, info) => {
    test.setTimeout(90_000);
    await stubMetar(page);
    await page.route('https://server.arcgisonline.com/**', (route) => route.abort('internetdisconnected'));
    await page.goto(BASE);
    await page.locator('#btnStartFlight').tap();
    await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
    const toast = page.locator('#toast');
    await expect(toast).toContainText('No satellite imagery', { timeout: 30_000 });
    const vp = page.viewportSize();
    const t = await toast.boundingBox();
    expect(t.y, 'below the horizon band (and the heading and wind boxes above it)').toBeGreaterThanOrEqual(vp.height * 0.65);
    expect(t.y + t.height, 'on screen').toBeLessThanOrEqual(vp.height);
    const shot = await page.screenshot({ path: info.outputPath('no-imagery-844x390.png') });
    await info.attach('no imagery 844x390', { body: shot, contentType: 'image/png' });
  });
});
