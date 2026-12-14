// Ticket 0246: with prefers-reduced-motion the approach lights' sequenced flashers burn steady,
// on a 390x844 touch phone at night, and the first-flight coach still reads.
import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';

test('reduced motion: the night final\'s flashers are steady and the coach reads (0246)', async ({ page }) => {
  const errors = collectErrors(page);
  await stubTiles(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}?debug&mission=kdfw_35c_night`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#btnStartFlight').tap();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await expect.poll(() => page.evaluate(() => window.openaeroRunwayLights?.flash ?? null), { timeout: 15_000 }).toBe(0);
  await expect(page.locator('#coach')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#txtCoach')).not.toBeEmpty();
  expect(errors).toEqual([]);
});
