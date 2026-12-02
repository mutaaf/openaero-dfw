import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';

// Ticket 0238: the battery saver. Off on a desktop by default; Options switches it (and the keyboard reaches it);
// on, the loop draws every second display frame (counted by three's renderer.info.render.frame against the page's
// own requestAnimationFrame ticks in the same window, so a loaded runner's frame rate cancels out) and the drawing
// buffer holds at most one device pixel per CSS pixel. Save-Data (stubbed navigator.connection) turns it on at boot;
// a stored OFF wins over it.
const saveData = () => Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => ({ saveData: true }) });
const stored = (saver) => {
  if (sessionStorage.getItem('seeded')) return; // once: a reload keeps what the page wrote
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('openaero_prefs_v1', JSON.stringify({ v: 1, sound: false, camera: 0, mission: null, saver, at: 0 }));
};
const saverState = (page) => page.evaluate(() => window.openaeroSaver && { ...window.openaeroSaver.state });

async function open(page, { init = [] } = {}) {
  await stubTiles(page);
  for (const [f, a] of init) await page.addInitScript(f, a);
  await page.goto(`${BASE}?debug`);
  await page.locator('#onboardingModal').waitFor({ state: 'visible' });
  await expect.poll(() => saverState(page), { timeout: 15_000 }).toBeTruthy();
}
async function options(page) {
  await page.locator('#saverPicker').evaluate((e) => { e.closest('details').open = true; });
  const btn = page.locator('#btnSaver');
  await btn.scrollIntoViewIfNeeded();
  return btn;
}
// Display frames (rAF ticks) and drawn frames over `ms` of wall time, the same window.
const cadence = (page, ms) => page.evaluate((ms) => new Promise((done) => {
  const f0 = window.openaeroSaver.frames();
  let ticks = 0, stop = false;
  const tick = () => { if (stop) return; ticks++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  setTimeout(() => { stop = true; done({ ticks, drawn: window.openaeroSaver.frames() - f0 }); }, ms);
}), ms);

test('off by default on a desktop; Options switches it, the keyboard reaches it, and the choice is kept (0238)', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page);
  expect((await saverState(page)).on).toBe(false);
  const btn = await options(page);
  await expect(btn).toHaveText('Battery saver: OFF');
  expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await btn.click();
  await expect(btn).toHaveText('Battery saver: ON');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('openaero_prefs_v1')).saver)).toBe(true);
  // Keyboard: focus it and press Enter (a real <button>: Tab reaches it).
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(btn).toHaveText('Battery saver: OFF');
  await page.keyboard.press('Space');
  await expect(btn).toHaveText('Battery saver: ON');
  // Fly's own prefs save keeps it, and a reload still has it on.
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('openaero_prefs_v1')).saver)).toBe(true);
  await page.reload();
  await expect.poll(() => saverState(page), { timeout: 15_000 }).toMatchObject({ on: true, auto: false });
  expect(errors.filter((e) => !/api\/|404/.test(e))).toEqual([]);
});

test.describe('the drawing (0238)', () => {
  test.use({ deviceScaleFactor: 2 });
  test('on, the loop draws about half the display frames and the buffer is one device pixel per CSS pixel; off, every frame at 2x', async ({ page }) => {
    await open(page, { init: [[stored, false]] });
    await page.locator('#btnStartFlight').click();
    await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
    const off = await cadence(page, 2000);
    expect(off.drawn / off.ticks).toBeGreaterThan(0.9);
    const w = () => page.evaluate(() => { const c = document.querySelector('canvas'); return c.width / c.clientWidth; });
    expect(await w()).toBeGreaterThan(1.4); // resScale's top rung on a 2x screen (it may have stepped to 1.5)
    await page.locator('#btnOpenMissions').evaluate((b) => b.click()); // the menu mid-flight: switch it on, close it
    const btn = await options(page);
    await btn.click();
    await expect(btn).toHaveText('Battery saver: ON');
    expect(await w()).toBeCloseTo(1, 2);
    await page.locator('#btnCloseModal').click();
    await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
    const on = await cadence(page, 2000);
    console.log(`[saver] off ${off.drawn}/${off.ticks}, on ${on.drawn}/${on.ticks}`);
    expect(on.drawn / on.ticks).toBeGreaterThanOrEqual(0.45);
    expect(on.drawn / on.ticks).toBeLessThanOrEqual(0.55);
    expect(await w()).toBeCloseTo(1, 2);
    // The sim's clock keeps pace with the wall clock (no slow motion): ~2 s of sim in ~2 s.
    const t0 = await page.evaluate(() => [window.openaeroDebug().simTime, performance.now()]);
    await page.waitForTimeout(2000);
    const t1 = await page.evaluate(() => [window.openaeroDebug().simTime, performance.now()]);
    expect((t1[0] - t0[0]) / ((t1[1] - t0[1]) / 1000)).toBeGreaterThan(0.8);
  });
});

test('Save-Data turns it on at boot and says why; a stored OFF wins over it (0238)', async ({ page }) => {
  await open(page, { init: [[saveData]] });
  expect(await saverState(page)).toMatchObject({ on: true, auto: true });
  const btn = await options(page);
  await expect(btn).toHaveText('Battery saver: ON');
  await expect(page.locator('#txtSaverWhy')).toHaveText(/browser asked to save data/);
  await page.locator('#btnStartFlight').click();
  await expect(page.locator('#toast')).toHaveText(/Battery saver is on because your browser asked to save data/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('openaero_prefs_v1') || '{}').saver)).toBe(undefined); // nothing chosen yet

  const p2 = await page.context().newPage();
  await p2.addInitScript(saveData);
  await p2.addInitScript(stored, false);
  await stubTiles(p2);
  await p2.goto(`${BASE}?debug`);
  await expect.poll(() => saverState(p2), { timeout: 15_000 }).toMatchObject({ on: false, auto: false });
  await p2.close();
});
