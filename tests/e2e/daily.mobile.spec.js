import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
import { dailyPick } from '../../src/daily.js';
import { MISSIONS } from '../../src/missions.js';

// Ticket 0237 on a phone (390x844, touch): Today's flight is a big target on the start screen and one tap flies it.
const NOON = new Date('2026-12-03T18:00:00Z'); // 12:00 CST
const PICK = dailyPick('2026-12-03', MISSIONS);

test.beforeEach(async ({ page }) => { await stubTiles(page); });

test("Today's flight is one tap on a phone (0237)", async ({ page }) => {
  const errors = collectErrors(page);
  await page.clock.setSystemTime(NOON);
  await page.goto(BASE);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  const row = page.locator('#btnDaily');
  await row.scrollIntoViewIfNeeded();
  await expect(row).toBeVisible();
  await expect(row).toContainText(PICK.mission.label);
  const box = await row.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await row.tap();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  const s = await page.evaluate(() => window.openaeroDebug());
  expect(s.mission).toBe(PICK.key);
  expect(s.sun.mode).toBe(PICK.time);
  expect(errors).toEqual([]);
});

test("a returning player scrolled to their Continue card gets Today's flight as a chip by Fly (0237)", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('openaero_prefs_v1', JSON.stringify({ v: 1, sound: true, camera: 0, mission: 'kgky_34_final', at: 0 })));
  await page.clock.setSystemTime(NOON);
  await page.goto(BASE);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await expect(page.locator('#btnStartFlight')).toHaveText(/Continue/);
  const chip = page.locator('#btnDailyChip');
  await expect(chip).toBeVisible();
  await expect(chip).toBeInViewport();
  const box = await chip.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await chip.tap();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  const s = await page.evaluate(() => window.openaeroDebug());
  expect(s.mission).toBe(PICK.key);
  expect(s.sun.mode).toBe(PICK.time);
});
