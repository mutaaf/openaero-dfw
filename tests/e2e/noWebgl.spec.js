// Ticket 0248: a browser that cannot start WebGL (a blocklisted GPU, a locked-down school
// Chromebook, an enterprise policy) gets a plain notice on the start screen instead of a Fly that
// leads to a blank navy flight. This file launches its own Chromium with WebGL switched off; the
// rest of the suite keeps SwiftShader (playwright.config.js), so "nothing changes with WebGL" is
// every other spec.
import { test, expect } from './fixtures.js';
import { BASE, stubTiles, lowContrastLabels } from './helpers.js';

test.use({ launchOptions: { args: ['--disable-webgl', '--disable-3d-apis', '--mute-audio'] } });

// Three logs its own console.error when the context cannot be made; that is the browser telling
// us, not our bug. Every uncaught exception is.
function collectPageErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test.beforeEach(async ({ page }) => { await stubTiles(page); });

for (const [w, h] of [[1280, 720], [390, 844], [568, 320]]) test(`no WebGL: the start screen says so and Fly is disabled at ${w}x${h} (0248)`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  const errors = collectPageErrors(page);
  await page.goto(BASE);
  const note = page.locator('#gfxNone');
  await expect(note).toBeVisible();
  await expect(note).toContainText('could not start 3D graphics');
  await expect(note).toHaveAttribute('role', 'status');
  await expect(note).toHaveAttribute('aria-live', 'polite');
  await expect(note).toBeInViewport({ ratio: 1 });

  const fly = page.locator('#btnStartFlight');
  await expect(fly).toBeDisabled();
  await expect(fly).toHaveAttribute('aria-disabled', 'true');
  await expect(fly).toHaveAttribute('aria-describedby', 'gfxNone');
  await expect(page.locator('#btnCloseModal')).toBeDisabled();
  await expect(page.locator('#btnDaily')).toBeDisabled(); // Today's flight can't start a flight either
  await expect(note).toContainText('ask a grown-up');

  // No way past the start screen: a click on Fly, Escape, the Today chip's programmatic click.
  await fly.click({ force: true });
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.getElementById('btnStartFlight').click());
  await page.waitForTimeout(500);
  await expect(page.locator('#onboardingModal')).toBeVisible();
  expect((await page.evaluate(() => window.openaeroDebug())).gfxUnsupported).toBe(true);

  // Readable over the start screen's panel, and clear of the Fly bar.
  expect(await lowContrastLabels(page, '#gfxNone', { maxFont: 99 })).toEqual([]);
  const [n, bar] = await Promise.all([note.boundingBox(), fly.boundingBox()]);
  expect(n.y + n.height).toBeLessThanOrEqual(bar.y + 0.5);

  await page.waitForTimeout(1000); // a resize or a late chunk must not throw either
  await page.setViewportSize({ width: h, height: w });
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});
