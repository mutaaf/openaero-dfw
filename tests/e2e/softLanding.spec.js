import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
test.use({ simWarp: 4, deviceScaleFactor: 0.25 });

// Soft-field landing lesson (ticket 0256): the deep link opens the lesson in the picker's Drills, the Cessna spawns on Addison
// 16's 2 NM final at 61 KIAS with flaps 30, the runway soft (softField.js's surface), and the coach briefs the Handbook's way
// (keyboard, 1280x720). The Kid landing and its card are the phone spec's (softLanding.mobile.spec.js); the grade is flown
// headless (tests/flight/softLanding.test.js).
test('?mission=kads_16_soft_landing: in Drills, flaps 30 at 61 on a soft runway, and the briefing', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await stubTiles(page);
  await page.addInitScript(() => localStorage.setItem('openaero_assist_v1', '{"v":1,"level":"pilot","at":0}'));
  await page.goto(`${BASE}?mission=kads_16_soft_landing&debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await expect(page.locator('#missionList section', { hasText: 'Drills' }).locator('[data-scenario="kads_16_soft_landing"]')).toBeVisible();
  await expect(page.locator('#onboardingModal')).toContainText(/hold it off 1-2 feet/);
  const snap = () => page.evaluate(() => window.openaeroDebug());
  await expect.poll(async () => (await snap()).softLanding?.end, { timeout: 10_000 }).toBe('KADS_16');
  const spawn = await snap();
  expect(spawn).toMatchObject({ mission: 'kads_16_soft_landing', aircraft: 'c172', flapsIndex: 3, onGround: false, missionRunway: 'KADS_16', surfaceMu: 0.07 });
  expect(Math.abs(spawn.iasKts - 61)).toBeLessThan(5);
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await expect(page.locator('#txtCoach')).toHaveText(/Soft field: flaps 30, 61 knots\. Keep a little power on, hold it off 1-2 feet/, { timeout: 10_000 });
  await page.screenshot({ path: test.info().outputPath('soft-landing-1280.png') });
  expect(errors).toEqual([]);
});
