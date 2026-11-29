import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
test.use({ simWarp: 4, deviceScaleFactor: 0.25 });

// Tailwind landing lesson (ticket 0232, shortField.js tailwindWx): the deep link opens it in the picker's Drills, the
// Cessna spawns on Addison 16's 3 NM final at its 70 KIAS through the air in the lesson's scenario air (10 kt from
// behind, not the METAR), the wind box says TW 10 near the runway and the coach briefs the tailwind. Then Kid flies a
// short final of it: the card waits for the stop and names the tailwind in the roll's row. The grade and the go-around
// call are flown headless (tests/flight/tailwind.test.js).
test.beforeEach(async ({ page }) => { await stubTiles(page); });
const snap = (page) => page.evaluate(() => window.openaeroDebug());

test('?mission=kads_16_tailwind: in Drills, the scenario tailwind (not the METAR), 70 KIAS at the spawn, the briefing', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await page.addInitScript(() => localStorage.setItem('openaero_assist_v1', '{"v":1,"level":"pilot","at":0}'));
  await page.goto(`${BASE}?mission=kads_16_tailwind&debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await expect(page.locator('#missionList section', { hasText: 'Drills' }).locator('[data-scenario="kads_16_tailwind"]')).toBeVisible();
  await expect(page.locator('#onboardingModal')).toContainText(/10 knots from behind/);
  await expect.poll(async () => (await snap(page)).shortField?.wx?.windKts, { timeout: 10_000 }).toBe(10);
  // The lesson's air is the sim's (one weather poll, a second).
  await expect.poll(async () => (await snap(page)).hudWind?.kts, { timeout: 5_000 }).toBe(10);
  const spawn = await snap(page);
  expect(spawn).toMatchObject({ mission: 'kads_16_tailwind', aircraft: 'c172', flapsIndex: 0, onGround: false, missionRunway: 'KADS_16', wxLive: false });
  expect(spawn.hudWind.source).toBe('SCENARIO');
  expect(Math.abs(spawn.iasKts - 70)).toBeLessThan(5); // its airspeed kept when the lesson's wind replaced the METAR's
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await expect(page.locator('#txtCoach')).toHaveText(/Tailwind landing: 10 knots from behind/, { timeout: 10_000 });
  await page.screenshot({ path: test.info().outputPath('tailwind-1280.png') });
  expect(errors).toEqual([]);
});

test('Kid on a short final of the tailwind lesson, brakes at the touchdown: TW 10 on the wind box, the card names the tailwind', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = collectErrors(page);
  await page.addInitScript(() => localStorage.setItem('openaero_assist_v1', '{"v":1,"level":"kid","at":0}'));
  await page.goto(`${BASE}?mission=kads_16_tailwind&debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await page.evaluate(() => window.openaeroDebugFinal('KADS', '16', 0.6, 0, { aircraft: 'c172', kias: 61, flaps: 3, shortField: true, tailwind: true }));
  await expect.poll(async () => (await snap(page)).shortField?.wx?.windKts, { timeout: 10_000 }).toBe(10);
  await expect.poll(async () => (await snap(page)).hudWind?.hw, { timeout: 30_000 }).toBe('TW 10');
  await expect.poll(async () => (await snap(page)).onGround, { timeout: 90_000 }).toBe(true);
  await page.keyboard.press('KeyB');
  const card = page.locator('#resultsCard');
  await expect(card).toBeVisible({ timeout: 60_000 });
  const done = await snap(page);
  expect(done.shortField.stopped).toBe(true);
  expect(done.shortField.off).toBe(false);
  expect(done.shortField.headKts).toBeLessThan(-9.9);
  await expect(page.locator('#resultsFactors')).toContainText(/Landing roll\s*[\d,]+ ft \(handbook [\d,]+: \+50% for 10 kt behind, note 2\)/);
  expect(['S', 'A', 'B', 'C']).toContain(done.lastLanding?.grade);
  await page.screenshot({ path: test.info().outputPath('tailwind-card-1280.png') });
  expect(errors).toEqual([]);
});

// Device panel: the lesson's chunk arriving after Start (a cold cache on a phone) must still fly the lesson's wind from its
// first step (the briefing, the stretched line) and keep the airspeed through the switch from the METAR's wind.
test('the lesson\'s chunk 3 s late, Start tapped at once: the tailwind is latched, the briefing shows, no airspeed drop', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await page.route('**/assets/shortField-*.js', async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
  await page.addInitScript(() => localStorage.setItem('openaero_assist_v1', '{"v":1,"level":"pilot","at":0}'));
  await page.goto(`${BASE}?mission=kads_16_tailwind&debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  let minIas = Infinity;
  await expect.poll(async () => {
    const s = await snap(page);
    minIas = Math.min(minIas, s.iasKts);
    return s.shortField?.readyT !== undefined && s.shortField?.readyT !== null ? s.shortField.headKts : null;
  }, { timeout: 20_000, intervals: [100] }).toBeLessThan(-9.9);
  for (let i = 0; i < 10; i++) { minIas = Math.min(minIas, (await snap(page)).iasKts); await page.waitForTimeout(100); }
  expect(minIas).toBeGreaterThan(62); // 70 at the spawn: the METAR's wind swapped for the lesson's without a 10-14 kt drop
  await expect(page.locator('#txtCoach')).toHaveText(/Tailwind landing: 10 knots from behind/, { timeout: 10_000 });
  expect(errors).toEqual([]);
});
