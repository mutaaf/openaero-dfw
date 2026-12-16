import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
import { overlaps } from './devices.js';

// Ticket 0250: the imagery credit (AGENTS.md invariant 3: attribution stays visible; invariant 7: 4.5:1 text)
// reads over any ground and never sits under a control. Its words sit on a dark plate (styles.css, as the SPD
// label's, 0245); the box test runs the screens the ticket names, touch and keyboard.
const lum = ([r, g, b]) => {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const CONTROLS = ['#touchThrottle', '#touchStick', '#touchLeft', '#touchButtons button', '#touchTrim button', '#keyHints'];
const SCREENS = [
  { w: 390, h: 844, touch: true },
  { w: 360, h: 640, touch: true },
  { w: 844, h: 390, touch: true },
  { w: 1280, h: 720, touch: false }, // the clean view (players' default): the key-hint bar over the credit
];

async function fly(page) {
  await stubTiles(page);
  await page.goto(BASE);
  await page.locator('#btnStartFlight').click();
  await expect(page.locator('#onboardingModal')).toBeHidden();
}

for (const s of SCREENS) test.describe(`${s.w}x${s.h} imagery credit`, () => {
  test.use({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: 1, hasTouch: s.touch, isMobile: s.touch, storageState: { cookies: [], origins: [] } });
  test(`${s.w}x${s.h}: the credit's box meets no control (0250)`, async ({ page }) => {
    const errors = collectErrors(page);
    await fly(page);
    if (!s.touch) await expect(page.locator('#keyHints')).toBeVisible();
    const r = await page.evaluate((sel) => {
      const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
      const controls = sel.flatMap((q) => [...document.querySelectorAll(q)]).filter((e) => e.checkVisibility())
        .map((e) => ({ id: e.id || e.textContent.trim().slice(0, 12), ...box(e) }));
      return { credit: box(document.getElementById('creditsFree')), whole: box(document.getElementById('mapCredits')), controls };
    }, CONTROLS);
    expect(r.controls.length, 'controls found').toBeGreaterThan(0);
    expect(r.credit.height, 'credit shown').toBeGreaterThan(8);
    expect(r.whole.y + r.whole.height, 'credit inside the screen').toBeLessThanOrEqual(s.h);
    for (const c of r.controls) {
      expect(overlaps(r.credit, c), `credit vs ${c.id}`).toBe(false);
      expect(overlaps(r.whole, c), `credit box vs ${c.id}`).toBe(false);
    }
    expect(errors).toEqual([]);
  });
});

// The plate, sampled: the DOM over a white and a black "imagery" frame (everything but the credit hidden, the
// page painted that colour), at 2x so the 8 px glyphs have solid cores. The plate is the commonest colour in
// the text's box, the text its brightest pixel; both credits (free; Google's providers line, forced on as
// photoreal shows it, tiles being stubbed).
test.describe('imagery credit plate', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, storageState: { cookies: [], origins: [] } });
  for (const google of [false, true]) test(`the ${google ? 'Google' : 'Esri'} credit reads >= 4.5:1 over white and black imagery (0250)`, async ({ page }, info) => {
    const errors = collectErrors(page);
    await fly(page);
    const id = google ? 'txtGoogleData' : 'creditsFree';
    if (google) await page.evaluate(() => {
      document.getElementById('creditsGoogle').classList.remove('hidden');
      document.getElementById('creditsFree').classList.add('hidden');
      document.getElementById('txtGoogleData').textContent = 'Google, Airbus, Maxar Technologies, Vexcel Imaging US';
    });
    const clip = await page.locator(`#${id}`).boundingBox();
    expect(clip.height).toBeGreaterThan(8);
    for (const bg of [[255, 255, 255], [0, 0, 0]]) {
      const style = `* { visibility: hidden !important; } #mapCredits, #mapCredits * { visibility: visible !important; }
        html, body { background: rgb(${bg}) !important; }`;
      const png = await page.screenshot({ clip, style, animations: 'disabled' });
      await info.attach(`${id} over rgb(${bg})`, { body: png, contentType: 'image/png' });
      const { plate, text } = await page.evaluate(async (b64) => {
        const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, img.width, img.height).data;
        const count = new Map();
        let text = [0, 0, 0], best = -1;
        // Inside the rounded corners: one 2x pixel row/column in from every edge.
        for (let y = 2; y < img.height - 2; y++) for (let x = 6; x < img.width - 6; x++) {
          const i = (y * img.width + x) * 4, p = [d[i], d[i + 1], d[i + 2]], k = p.join();
          count.set(k, (count.get(k) || 0) + 1);
          const l = p[0] * 0.2126 + p[1] * 0.7152 + p[2] * 0.0722;
          if (l > best) { best = l; text = p; }
        }
        const plate = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
        return { plate, text };
      }, png.toString('base64'));
      const r = ratio(text, plate);
      expect(r, `${id} over rgb(${bg}): text ${text} on plate ${plate}`).toBeGreaterThanOrEqual(4.5);
      // The plate is a plate, not the backdrop showing through.
      expect(Math.abs(plate[0] - bg[0]) + Math.abs(plate[1] - bg[1]) + Math.abs(plate[2] - bg[2]), `plate ${plate} over rgb(${bg})`).toBeGreaterThan(9);
    }
    expect(errors).toEqual([]);
  });
});
