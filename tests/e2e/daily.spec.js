import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
import { dailyPick } from '../../src/daily.js';
import { MISSIONS } from '../../src/missions.js';
// A landing to the card: sim time at 4x wall time, a quarter of the pixels (fixtures.js; CI's 30 min limit).
test.use({ simWarp: 4, deviceScaleFactor: 0.25 });

// Ticket 0237: Today's flight, one mission and time of day per Dallas date, the same for everyone.
// The first 2027 date whose pick is the flare challenge by day (a short autoland to the card).
const DATE = (() => {
  for (let t = Date.parse('2027-01-01T12:00:00Z'); ; t += 86400000) {
    const k = new Date(t).toISOString().slice(0, 10);
    const p = dailyPick(k, MISSIONS);
    if (p.key === 'kdfw_35c_flare' && p.time === 'Noon') return k;
  }
})();
const NOON = new Date(`${DATE}T18:00:00Z`); // 12:00 CST
const NEXT_DAY = new Date(NOON.getTime() + 86400000);
const NEXT = dailyPick(new Date(NEXT_DAY).toISOString().slice(0, 10), MISSIONS);

test.beforeEach(async ({ page }) => { await stubTiles(page); });

test("Today's flight: Tab reaches it, Enter flies it, the grade is kept for the date, and the next day starts fresh (0237)", async ({ page }) => {
  test.setTimeout(150_000);
  const errors = collectErrors(page);
  await page.clock.setSystemTime(NOON);
  await page.goto(BASE);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  const row = page.locator('#btnDaily');
  await expect(row).toBeVisible();
  await expect(row).toContainText("Today's flight");
  await expect(row).toContainText('KDFW 35C Flare Challenge (1 NM), by day');
  await expect(page.locator('#txtDailyDone')).toHaveText('');
  const box = await row.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  // Keyboard: Tab (the start screen keeps focus inside it) reaches the row, Enter flies it.
  let reached = false;
  for (let i = 0; i < 40 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.evaluate(() => document.activeElement?.id === 'btnDaily');
  }
  expect(reached).toBe(true);
  await page.keyboard.press('Enter');
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  const s = await page.evaluate(() => window.openaeroDebug());
  expect(s.mission).toBe('kdfw_35c_flare');
  expect(s.sun.mode).toBe('Noon');
  // Land it (the ILS autoland) and the grade is kept under today's Dallas date.
  await page.click('#btnApApr');
  await expect(page.locator('#resultsCard')).toBeVisible({ timeout: 120_000 });
  const grade = (await page.locator('#txtGrade').textContent()).trim();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('openaero_daily_v1')));
  if (grade === 'CRASH') expect(stored).toBeNull();
  else {
    expect(stored).toMatchObject({ v: 1, key: DATE, grade });
    await expect(page.locator('#txtBest')).toContainText(`Today's flight: ${grade}`);
    // The same day, the start screen says it is done.
    await page.clock.setSystemTime(NOON);
    await page.reload();
    await page.locator('#onboardingModal').waitFor({ state: 'visible' });
    await expect(page.locator('#txtDailyDone')).toHaveText(`Done today: ${grade}`);
  }
  // The next Dallas date has another flight and no done mark.
  await page.clock.setSystemTime(NEXT_DAY);
  await page.reload();
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await expect(page.locator('#btnDaily')).toContainText(NEXT.mission.label);
  await expect(page.locator('#txtDailyDone')).toHaveText('');
  expect(errors).toEqual([]);
});

test("Today's flight flies the pick's own time of day, whatever When? was chosen before (0237)", async ({ page }) => {
  await page.clock.setSystemTime(NOON);
  await page.goto(`${BASE}?debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await expect(page.locator('#btnDaily')).toBeVisible();
  await page.locator('#missionList .btnMission[data-scenario="kdfw_35c_flare"]').click();
  await page.locator('#timePicker .btnTime[data-time="4"]').click(); // Night
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  // The row flies the pick's own When? even after another was chosen: reopen and tap it.
  await page.locator('#btnOpenMissions').click();
  await page.locator('#btnDaily').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  expect((await page.evaluate(() => window.openaeroDebug())).sun.mode).toBe('Noon');
});
