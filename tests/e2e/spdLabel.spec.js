import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
import { SPD_LABEL_DY, SPD_PLATE } from '../../src/hudLayout.js';

// Ticket 0245: the speed bug's "SPD nnn" label under the speed tape is drawn on a navy plate, so it reads
// >= 4.5:1 over any imagery. Sampled from a real frame of the default KDFW final: the HUD canvas holds
// the plate's own colour under and around the text, whatever the 3D world behind it shows.
const plate = SPD_PLATE.match(/[\d.]+/g).map(Number);
const lum = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

for (const [w, h] of [[390, 844], [1280, 720]]) test(`the SPD label sits on its plate on a real final at ${w}x${h} (0245)`, async ({ page }, info) => {
  const errors = collectErrors(page);
  await page.setViewportSize({ width: w, height: h });
  await stubTiles(page);
  await page.goto(BASE);
  await page.locator('#btnStartFlight').click();
  await expect(page.locator('#onboardingModal')).toBeHidden();
  await expect.poll(async () => (await page.evaluate(() => window.openaeroDebug())).hudTapes?.speedX ?? 0).toBeGreaterThan(0);
  await page.waitForTimeout(300); // a few frames on the final
  const s = await page.evaluate((dy) => {
    const { hudTapes: t } = window.openaeroDebug();
    const c = document.getElementById('hudCanvas'), k = t.scale, x = Math.round(t.speedX), cy = c.height / 2;
    const y0 = Math.round(cy + (dy - 11) * k), y1 = Math.round(cy + (dy + 4) * k), x0 = Math.round(x - 60 * k);
    const img = c.getContext('2d').getImageData(x0, y0, x + Math.round(6 * k) - x0, y1 - y0);
    const px = (X, Y) => { const i = ((Y - y0) * img.width + (X - x0)) * 4; return [...img.data.slice(i, i + 4)]; };
    let magenta = 0;
    for (let i = 0; i < img.data.length; i += 4) {
      const [r, g, b, a] = img.data.slice(i, i + 4);
      if (a > 200 && r > 180 && b > 180 && g < 150) magenta++;
    }
    // The plate's right margin (2 px right of the text's anchor) and a pixel above the caps.
    return { pad: px(x + 1, Math.round(cy + (dy - 4) * k)), top: px(x - Math.round(20 * k), Math.round(cy + (dy - 9) * k)), magenta, k };
  }, SPD_LABEL_DY);
  const shot = await page.screenshot({ path: info.outputPath(`spd-label-${w}x${h}.png`) });
  await info.attach(`SPD label ${w}x${h}`, { body: shot, contentType: 'image/png' });
  for (const p of [s.pad, s.top]) {
    expect(Math.abs(p[0] - plate[0]) + Math.abs(p[1] - plate[1]) + Math.abs(p[2] - plate[2]), `plate rgb ${p}`).toBeLessThanOrEqual(9);
    expect(Math.abs(p[3] - plate[3] * 255), `plate alpha ${p}`).toBeLessThanOrEqual(3);
  }
  expect(s.magenta, 'the label is drawn').toBeGreaterThan(10);
  // As sampled, over the brightest imagery the HUD can sit on (white): still >= 4.5:1 for the bug's magenta.
  const a = s.pad[3] / 255, bg = [0, 1, 2].map((i) => s.pad[i] * a + 255 * (1 - a));
  expect(ratio([0xe8, 0x79, 0xf9], bg)).toBeGreaterThanOrEqual(4.5);
  expect(errors).toEqual([]);
});
