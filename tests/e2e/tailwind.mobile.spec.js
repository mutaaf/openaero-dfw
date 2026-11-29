import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
test.use({ simWarp: 4 });

// Ticket 0232 on a phone (390x844, touch), Kid: the tailwind lesson's briefing fits, and a short final ends on the results
// card naming the tailwind, inside the screen.
test('phone, Kid: the tailwind lesson\'s coach fits and the landing shows the card', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = collectErrors(page);
  await stubTiles(page);
  await page.addInitScript(() => localStorage.setItem('openaero_assist_v1', '{"v":1,"level":"kid","at":0}'));
  await page.goto(`${BASE}?debug&mission=kads_16_tailwind`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#btnStartFlight').tap();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  const snap = () => page.evaluate(() => window.openaeroDebug());
  await expect(page.locator('#txtCoach')).toHaveText(/Short field: your plane lands it/, { timeout: 10_000 });
  const coach = await page.locator('#txtCoach').boundingBox();
  expect(coach.x).toBeGreaterThanOrEqual(0);
  expect(coach.x + coach.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: test.info().outputPath('tailwind-390-coach.png') });
  await page.evaluate(() => window.openaeroDebugFinal('KADS', '16', 0.6, 0, { aircraft: 'c172', kias: 61, flaps: 3, shortField: true, tailwind: true }));
  await expect.poll(async () => (await snap()).shortField?.wx?.windKts, { timeout: 10_000 }).toBe(10);
  await expect.poll(async () => (await snap()).onGround, { timeout: 90_000 }).toBe(true);
  await page.locator('#touchBrakes').tap();
  const card = page.locator('#resultsCard');
  await expect(card).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#resultsFactors')).toContainText(/\+50% for 10 kt behind, note 2/);
  const box = await card.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: test.info().outputPath('tailwind-390-card.png') });
  expect(errors).toEqual([]);
});
