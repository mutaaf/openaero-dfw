import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';

// Ticket 0240: on a phone's first visit (no personal best stored) the recommended first flight is on the first
// screen of the start screen, above the Fly bar, not pushed under it by How to fly, the guide link and Today's
// flight (0237). Layout only: Today's flight's one tap is daily.mobile.spec.js's.
const REC = '#missionList .btnMission[data-scenario="kdfw_35c_final"]';
const BEST = JSON.stringify({ v: 1, missions: { kdfw_35c_final: { score: 82, grade: 'B', at: 1 } } });

async function open(page) {
  await page.goto(BASE);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await page.locator(REC).waitFor({ state: 'attached' });
}
// Where the scrolling part of the start screen ends: anything below it is under the Fly bar.
const viewBottom = (page) => page.locator('#modalScroll').evaluate((e) => e.getBoundingClientRect().bottom);

test.beforeEach(async ({ page }) => { await stubTiles(page); });

test('first visit at 390x844: the whole recommended card is above the Fly bar, and nothing moves when Today\'s flight fills in (0240)', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  await expect(page.locator('html')).toHaveClass(/\bfresh\b/);
  const before = await page.locator(REC).boundingBox();
  await expect(page.locator('#btnDaily')).not.toHaveClass(/invisible/); // its chunk has filled it
  const card = await page.locator(REC).boundingBox();
  expect(card.y).toBe(before.y); // the row held its one-line height from the first paint
  const bar = await page.locator('#btnStartFlight').evaluate((e) => e.parentElement.getBoundingClientRect().top);
  expect(card.y).toBeGreaterThanOrEqual(0);
  expect(card.y + card.height).toBeLessThanOrEqual(await viewBottom(page));
  expect(card.y + card.height).toBeLessThan(bar);
  await expect(page.locator(REC)).toContainText('KDFW RWY 35C');
  // Today's flight is one line, still a full-size target, and names today's mission.
  const daily = await page.locator('#btnDaily').boundingBox();
  expect(daily.height).toBeGreaterThanOrEqual(44);
  expect(daily.height).toBeLessThan(60);
  expect(daily.x + daily.width).toBeLessThanOrEqual(390);
  await expect(page.locator('#btnDaily .daily-blurb')).toBeHidden();
  await expect(page.locator('#txtDailyMission')).toBeVisible();
  // Only the mission's name shortens: the time of day (a dusk flight is not the daytime recommendation) is whole.
  const when = await page.locator('#txtDailyTime').evaluate((e) => ({ r: e.getBoundingClientRect().right, cut: e.scrollWidth > e.clientWidth, text: e.textContent }));
  expect(when.text).toMatch(/^(by day|at dusk|at night)$/);
  expect(when.cut).toBe(false);
  expect(when.r).toBeLessThanOrEqual(daily.x + daily.width - 12);
  // How to fly and the guide share a row; both still there, the guide a 44 px target; no sideways scroll.
  const how = await page.locator('.how-to').boundingBox();
  const guide = await page.locator('#lnkGuide').boundingBox();
  expect(Math.abs(guide.y - how.y)).toBeLessThan(8);
  expect(guide.height).toBeGreaterThanOrEqual(44);
  expect(guide.x + guide.width).toBeLessThanOrEqual(390);
  expect(await page.locator('#modalScroll').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  // Opening How to fly gives it the full width (the guide drops under it).
  await page.locator('.how-to summary').tap();
  await expect(page.locator('.how-to .lg\\:hidden')).toBeVisible();
  expect((await page.locator('#lnkGuide').boundingBox()).y).toBeGreaterThan(how.y + how.height);
  expect(errors).toEqual([]);
});

test('first visit at 360x640: the recommended card\'s title and first line are on screen (0240)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page);
  const bottom = await viewBottom(page);
  const title = await page.locator(`${REC} > div`).first().boundingBox();
  const line = await page.locator(`${REC} > div`).nth(1).evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { top: r.top, first: r.top + parseFloat(getComputedStyle(e).lineHeight) };
  });
  expect(title.y).toBeGreaterThanOrEqual(0);
  expect(title.y + title.height).toBeLessThanOrEqual(bottom);
  expect(line.first).toBeLessThanOrEqual(bottom);
  expect(await page.locator('#modalScroll').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  // The assist levels keep their words (a kid chooses by them).
  await expect(page.locator('#assistPicker .btnAssist[data-assist="kid"]')).toContainText('Hard to crash');
});

for (const [who, key, value] of [
  ['a stored best', 'openaero_best', BEST],
  ['one flight flown, no best (a crash stores none)', 'openaero_prefs_v1', JSON.stringify({ v: 1, sound: true, camera: 0, mission: 'kdfw_35c_final', at: 1 })],
]) test(`a returning player (${who}) keeps the full start screen (0240)`, async ({ page }) => {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [key, value]);
  await open(page);
  await expect(page.locator('#btnDaily')).not.toHaveClass(/invisible/);
  await expect(page.locator('html')).not.toHaveClass(/\bfresh\b/);
  await expect(page.locator('#btnDaily .daily-blurb')).toBeVisible();
  await expect(page.locator('#lnkGuide')).toHaveText('Player guide: controls, grades and tips');
  const how = await page.locator('.how-to').boundingBox();
  expect((await page.locator('#lnkGuide').boundingBox()).y).toBeGreaterThan(how.y + how.height);
});

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test('a first visit on a desktop keeps the full start screen (0240)', async ({ page }) => {
    await open(page);
    await expect(page.locator('#btnDaily')).not.toHaveClass(/invisible/);
    await expect(page.locator('#btnDaily .daily-blurb')).toBeVisible();
    await expect(page.locator('#txtDensityAlt')).toBeVisible();
    const how = await page.locator('.how-to').boundingBox();
    expect((await page.locator('#lnkGuide').boundingBox()).y).toBeGreaterThan(how.y + how.height);
  });
});
