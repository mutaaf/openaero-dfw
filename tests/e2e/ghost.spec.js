import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
import { trackOf, ghostAt } from '../../src/ghost.js';

// Ticket 0230: the ghost of your best landing. A stored best track for the 1 NM flare challenge
// (KDFW 35C) starts 120 m ahead of the spawn and runs 20 s down a line 15 m under the 3° path, so the
// ghost starts within a couple of seconds and the player, hands off on the path, is above it (+).
const TAN3 = Math.tan(3 * Math.PI / 180);
const Z0 = -1852 + 120;
const PACK = { v: 1, dt: 1, pts: [], at: 1, end: 'KDFW_35C' };
for (let i = 0; i <= 20; i++) {
  const z = Z0 + 70 * i;
  PACK.pts.push([0, Math.round(Math.max(0, (-z + 305) * TAN3 - 15)), z]);
}
const seed = ([pack, ghost]) => {
  if (sessionStorage.getItem('seeded')) return; // once: a reload keeps what the page wrote
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('openaero_besttrack_v1', JSON.stringify({ v: 1, tracks: { kdfw_35c_flare: pack } }));
  if (ghost !== null) localStorage.setItem('openaero_prefs_v1', JSON.stringify({ v: 1, sound: false, camera: 0, mission: null, ghost, at: 0 }));
};
const ghostOf = (page) => page.evaluate(() => window.openaeroDebug().ghost);

async function start(page, ghost = null) {
  await stubTiles(page);
  await page.addInitScript(seed, [PACK, ghost]);
  await page.goto(`${BASE}?mission=kdfw_35c_flare`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await expect.poll(async () => (await ghostOf(page))?.hasTrack, { timeout: 15_000 }).toBe(true);
}
async function fly(page) {
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
}

test('a stored best flies as a ghost along its recorded path, and the chip says how far above it you are (0230)', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  await start(page);
  // Behind the start screen: nothing yet.
  expect(await ghostOf(page)).toMatchObject({ on: true, shown: false, chip: null });
  await expect(page.locator('#btnGhost')).toHaveText('Ghost: ON');
  await fly(page);
  await expect.poll(async () => (await ghostOf(page)).started, { timeout: 30_000 }).toBe(true);
  const track = trackOf(PACK);
  for (let k = 0; k < 3; k++) {
    const g = await ghostOf(page);
    expect(g.shown).toBe(true);
    expect(g.pos).not.toBe(null); // drawn (faded out while it is this close beside you)
    const want = ghostAt(track, g.t);
    expect(Math.abs(g.rel.x - want.x)).toBeLessThan(2);
    expect(Math.abs(g.rel.y - want.y)).toBeLessThan(2);
    expect(Math.abs(g.rel.z - want.z)).toBeLessThan(2);
    // Hands off on the path, 15 m (~49 ft) over a line 15 m under it: + and roughly that.
    expect(g.deltaFt).toBeGreaterThan(15);
    expect(g.chip).toMatch(/^\+\d+ ft$/);
    expect(g.chipBox).not.toBe(null);
    await page.waitForTimeout(700);
  }
  // The chip sits over the speed tape's top, under the top bar, in the sky above the boresight.
  const d = await page.evaluate(() => { const s = window.openaeroDebug(); return { box: s.ghost.chipBox, tapes: s.hudTapes, h: innerHeight }; });
  expect(d.box.y).toBeGreaterThanOrEqual(72);
  expect(d.box.y + d.box.h).toBeLessThanOrEqual(d.h / 2 - 90 * d.tapes.scale);
  expect(d.box.x + d.box.w).toBeLessThanOrEqual(d.tapes.speedX + 1);
  expect(errors).toEqual([]);
});

test('Fly pressed after the airplane flew past the ghost\'s start behind the menu: it joins at your distance (0230)', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  await page.waitForTimeout(4000); // the sim flies on behind the start screen: ~300 m, past the track's first point
  expect((await ghostOf(page)).started).toBe(false);
  await fly(page);
  await expect.poll(async () => (await ghostOf(page)).started, { timeout: 10_000 }).toBe(true);
  const g = await ghostOf(page);
  expect(g.skipped).toBe(false);
  expect(g.t).toBeGreaterThan(2); // not from its first point: from where it was at your distance
  expect(g.chip).toMatch(/^\+\d+ ft$/);
});

test('switched off in Options: no ghost and no chip, and the choice is kept (0230)', async ({ page }) => {
  test.setTimeout(90_000);
  await start(page);
  await page.locator('#ghostPicker').evaluate((e) => { e.closest('details').open = true; });
  const btn = page.locator('#btnGhost');
  await btn.scrollIntoViewIfNeeded();
  expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await btn.click();
  await expect(btn).toHaveText('Ghost: OFF');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('openaero_prefs_v1')).ghost)).toBe(false);
  await fly(page);
  await page.waitForTimeout(4000);
  expect(await ghostOf(page)).toMatchObject({ on: false, shown: false, meshVisible: false, chip: null });
  // Fly's own prefs save kept it, and a reload still has it off.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('openaero_prefs_v1')).ghost)).toBe(false);
  await page.reload();
  await expect.poll(async () => (await ghostOf(page))?.hasTrack, { timeout: 15_000 }).toBe(true);
  expect((await ghostOf(page)).on).toBe(false);
});

test('a mission with no stored best has no ghost and says so (0230)', async ({ page }) => {
  await start(page);
  await page.locator('#missionList .btnMission[data-scenario="kdfw_35c_final"]').click();
  await expect.poll(async () => (await ghostOf(page)).hasTrack).toBe(false);
  await expect(page.locator('#btnGhost')).toBeDisabled();
  await expect(page.locator('#btnGhost')).toHaveText('Ghost: none yet');
  await expect(page.locator('#txtGhostWhy')).toHaveText(/personal best/);
});
