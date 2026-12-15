import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';

// Ticket 0238: the battery saver. Off on a desktop by default; Options switches it (and the keyboard reaches it);
// on, the loop draws at most ~30 frames a second and the drawing buffer holds at most one device pixel per CSS pixel.
// Save-Data (stubbed navigator.connection) turns it on at boot and opens Options on its reason; a stored OFF wins.
const saveData = () => Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => ({ saveData: true }) });
const stored = (saver) => {
  if (sessionStorage.getItem('seeded')) return; // once: a reload keeps what the page wrote
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('openaero_prefs_v1', JSON.stringify({ v: 1, sound: false, camera: 0, mission: null, saver, at: 0 }));
};
// A steady 60 Hz display whatever the runner's real frame rate: every rAF callback (and performance.now, which the
// saver reads) sees the clock one 60th of a second on. A loaded CI runner drawing at a few fps would otherwise make
// the saver (rightly) skip nothing (saver.js: a device under ~45 fps draws every frame).
const clock60 = () => {
  let t = 1000;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf(() => cb(t));
  performance.now = () => t;
  const step = () => { t += 1000 / 60; raf(step); };
  raf(step);
  window.__ticks = 0;
  const count = () => { window.__ticks++; raf(count); };
  raf(count);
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
// Display frames (rAF ticks) and drawn frames (three's render.frame) over the next `n` ticks (not a wall-clock window:
// a loaded runner ticks slowly, and the fake 60 Hz clock makes the count, not the time, what matters).
const cadence = (page, n) => page.evaluate((n) => new Promise((done) => {
  const f0 = window.openaeroSaver.frames(), t0 = window.__ticks, s0 = window.openaeroDebug().simTime;
  const poll = () => (window.__ticks - t0 >= n
    ? done({ ticks: window.__ticks - t0, drawn: window.openaeroSaver.frames() - f0, simS: window.openaeroDebug().simTime - s0 })
    : setTimeout(poll, 20));
  poll();
}), n);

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
  // Keyboard: a real <button>; Enter and Space switch it.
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
  // 2x for the cap, on a small viewport: swiftshader at 1280x720x2 drew 2-3 fps (device panel)
  test.use({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 2 });
  test('on a 60 Hz display: on, about half the frames are drawn at one device pixel per CSS pixel and the sim keeps the clock; off, every frame at 2x', async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, { init: [[stored, false], [clock60]] });
    await page.locator('#btnStartFlight').click();
    await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
    const w = () => page.evaluate(() => { const c = document.querySelector('canvas'); return c.width / c.clientWidth; });
    const off = await cadence(page, 20);
    expect(off.drawn / off.ticks).toBeGreaterThan(0.9);
    expect(await w()).toBeGreaterThan(1.4); // resScale's top rung on a 2x screen (it may have stepped to 1.5)
    await page.locator('#btnOpenMissions').evaluate((b) => b.click()); // the menu mid-flight: switch it on, close it
    const btn = await options(page);
    await btn.click();
    await expect(btn).toHaveText('Battery saver: ON');
    expect(await w()).toBeCloseTo(1, 2);
    await page.locator('#btnCloseModal').click();
    await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
    const on = await cadence(page, 60);
    console.log(`[saver] off ${off.drawn}/${off.ticks}, on ${on.drawn}/${on.ticks}, sim ${on.simS.toFixed(2)} s in ${(on.ticks / 60).toFixed(2)} s`);
    expect(on.drawn / on.ticks).toBeGreaterThanOrEqual(0.45);
    expect(on.drawn / on.ticks).toBeLessThanOrEqual(0.55);
    expect(await w()).toBeCloseTo(1, 2);
    // The sim's clock keeps the display's (no slow motion, no 2x): within a frame or two of the ticks' time.
    expect(Math.abs(on.simS - on.ticks / 60)).toBeLessThan(0.05);
  });
});

test('Save-Data turns it on at boot and Options opens on why; a stored OFF wins over it (0238)', async ({ page }) => {
  await open(page, { init: [[saveData]] });
  expect(await saverState(page)).toMatchObject({ on: true, auto: true });
  await expect(page.locator('#btnSaver')).toBeVisible(); // Options opened by itself
  await expect(page.locator('#btnSaver')).toHaveText('Battery saver: ON');
  await expect(page.locator('#txtSaverWhy')).toHaveText(/browser asked to save data.*skips the extra-sharp ground on final; other downloads stay the same/);
  await page.locator('#btnStartFlight').click();
  await page.locator('#onboardingModal').waitFor({ state: 'hidden' });
  await expect(page.locator('#toast')).not.toContainText('save data'); // nothing over the flight
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('openaero_prefs_v1') || '{}').saver)).toBe(undefined); // nothing chosen yet

  const p2 = await page.context().newPage();
  await p2.addInitScript(saveData);
  await p2.addInitScript(stored, false);
  await stubTiles(p2);
  await p2.goto(`${BASE}?debug`);
  await expect.poll(() => saverState(p2), { timeout: 15_000 }).toMatchObject({ on: false, auto: false });
  await expect(p2.locator('#txtSaverWhy')).toHaveText('');
  await p2.close();
});
