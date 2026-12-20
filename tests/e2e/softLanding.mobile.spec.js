import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
test.use({ simWarp: 4 });

// Ticket 0256 on a phone (390x844, touch), Kid: the soft-field landing's coach fits, Kid's guide lands it and holds the nose
// wheel up on the roll, no brakes, and the card (the touchdown and the nose wheel) comes at the stop, inside the screen.
test('phone, Kid: the soft-field landing\'s coach, the nose held up on the roll, and the card at the stop', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = collectErrors(page);
  await stubTiles(page);
  await page.addInitScript(() => localStorage.setItem('openaero_assist_v1', '{"v":1,"level":"kid","at":0}'));
  await page.goto(`${BASE}?debug&mission=kads_16_soft_landing`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#btnStartFlight').tap();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  const snap = () => page.evaluate(() => window.openaeroDebug());
  await expect(page.locator('#txtCoach')).toHaveText(/Soft field: your plane lands it gently/, { timeout: 10_000 });
  const coach = await page.locator('#txtCoach').boundingBox();
  expect(coach.x).toBeGreaterThanOrEqual(0);
  expect(coach.x + coach.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: test.info().outputPath('soft-landing-390-coach.png') });
  // A short final of it: Kid flies the touchdown, holds the nose wheel up and lets it roll to a stop on the soft surface.
  await page.evaluate(() => window.openaeroDebugFinal('KADS', '16', 0.6, 0, { aircraft: 'c172', kias: 61, flaps: 3, softLanding: true }));
  await expect.poll(async () => (await snap()).softLanding?.end, { timeout: 10_000 }).toBe('KADS_16');
  await expect.poll(async () => (await snap()).softLanding?.tdM ?? null, { timeout: 90_000 }).not.toBeNull();
  await expect(page.locator('#txtCoach')).toHaveText(/Your plane keeps the nose up: no brakes/, { timeout: 10_000 });
  const card = page.locator('#resultsCard');
  await expect(card).toBeVisible({ timeout: 90_000 });
  const done = await snap();
  expect(done.softLanding.stopped).toBe(true);
  expect(done.softLanding.noseFirst).toBe(false);
  expect(done.softLanding.maxBrake).toBe(0);
  await expect(page.locator('#resultsFactors')).toContainText(/Nose wheel\s*held up/);
  await expect(page.locator('#resultsFactors')).toContainText(/Landing roll\s*[\d,]+ ft on the soft surface/);
  const box = await card.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: test.info().outputPath('soft-landing-390-card.png') });
  expect(errors).toEqual([]);
});
