// Ticket 0246: without reduced motion the approach lights' flashers keep sequencing (uFlash 1).
import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';

test('no reduced-motion preference: the night final\'s flashers sequence (0246)', async ({ page }) => {
  const errors = collectErrors(page);
  await stubTiles(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${BASE}?debug&mission=kdfw_35c_night`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await expect.poll(() => page.evaluate(() => window.openaeroRunwayLights?.flash ?? null), { timeout: 15_000 }).toBe(1);
  expect(errors).toEqual([]);
});
