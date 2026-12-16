import { test, expect } from './fixtures.js';
import { BASE, stubTiles, collectErrors } from './helpers.js';
import { DEVICES, ALERTS, PANELS, overlaps } from './devices.js';

// Device-size layout checks that fly nothing and time no frames (0216, 0217, PR #60's credits):
// they were the last 17 tests of devices.spec.js, which runs alone after `perf`, one at a time,
// while the other workers sat idle. Here they run in the parallel phase with the rest (own
// `device-layout` project: no Pilot profile, no 0.25x resolution, like `devices`).
// Each test opens its own page, so the file runs in parallel mode: one at a time it was ~35 s of CI's tail on one
// worker after the phone project, two workers idle (#329's run, cancelled at 30 min in `devices`).
test.describe.configure({ mode: 'parallel' });

// 0217 on a short 360 px Android (360x640), outside the matrix above: the tapes, their readouts and the
// MSL tab are whole on screen and no DOM panel covers them. (The matrix's full alert-overlap check is a
// separate gap at this height: the stall banner, forced on, reaches the TRK box.)
test.describe('Android 360 short portrait tapes', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  test('360x640: both tapes and their readouts are inside the screen and uncovered', async ({ page }) => {
    const errors = collectErrors(page);
    await stubTiles(page);
    await page.goto(BASE);
    await page.locator('#btnStartFlight').tap();
    await expect(page.locator('#coach')).toBeVisible({ timeout: 10_000 });
    await expect.poll(async () => (await page.evaluate(() => window.openaeroDebug())).hudTapes?.speedX ?? 0).toBeGreaterThan(0);
    const { hudTapes, hudAltCaption } = await page.evaluate(() => window.openaeroDebug());
    const cy = 320;
    const tapes = [{ x: hudTapes.speedX - 60, y: cy - 90, width: 60, height: 180 }, { x: hudTapes.altX, y: cy - 90, width: 64, height: 180 }];
    expect(tapes[0].x).toBeGreaterThanOrEqual(4);
    expect(tapes[1].x + tapes[1].width).toBeLessThanOrEqual(356);
    expect(hudAltCaption.x + hudAltCaption.w).toBeLessThanOrEqual(356);
    for (const id of PANELS.filter((p) => !ALERTS.includes(p))) {
      const b = await page.locator(id).boundingBox();
      if (b) for (const tp of tapes) expect(overlaps(b, tp), `${id} covers a tape`).toBe(false);
    }
    expect(errors).toEqual([]);
  });
});

// On a tablet the function buttons are one row along the bottom, and with photoreal on the
// Google attribution (logo + data line, ~31 px tall, z-index above the deck) sits there too:
// it must not cover a button or have a button over its logo (PR #60 panel). Tiles are
// stubbed, so the Google credit line is forced on as photoreal shows it.
const TABLETS = DEVICES.filter((d) => Math.min(d.width, d.height) >= 700);
for (const d of TABLETS) {
  test.describe(`${d.name} credits`, () => {
  test.use({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  test(`${d.width}x${d.height}: the Google attribution clears the function buttons`, async ({ page }) => {
    await stubTiles(page);
    await page.goto(BASE);
    await page.locator('#btnStartFlight').tap();
    await expect(page.locator('#coach')).toBeVisible({ timeout: 10_000 });
    const r = await page.evaluate(() => {
      document.getElementById('creditsGoogle').classList.remove('hidden');
      document.getElementById('creditsFree').classList.add('hidden');
      document.getElementById('txtGoogleData').textContent = 'Google, Airbus, Maxar Technologies, Vexcel Imaging US';
      const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
      const buttons = [...document.querySelectorAll('#touchButtons button')].map((e) => {
        const b = e.getBoundingClientRect();
        let blocked = 0; // rows down the button's centre line where a tap lands on something else
        for (let y = Math.ceil(b.top) + 1; y < b.bottom - 1; y++) if (!document.elementFromPoint(b.x + b.width / 2, y)?.closest(`#${e.id}`)) blocked++;
        return { id: e.id, blocked };
      });
      return { credits: box(document.getElementById('mapCredits')), row: box(document.getElementById('touchButtons')), buttons };
    });
    expect(r.credits.height, 'Google credit line shown').toBeGreaterThan(20);
    expect(overlaps(r.credits, r.row), 'credits vs #touchButtons').toBe(false);
    for (const b of r.buttons) expect(b.blocked, `${b.id} fully tappable`).toBe(0);
  });
  });
}

// Ticket 0216: the imagery credit (AGENTS.md invariant 3: attribution stays visible) on the
// commonest small phones, which the matrix above starts above: a Galaxy-class Android at 360 px
// and an iPhone SE / mini at 375. Its one 378 px line ran off both edges there; it now wraps,
// whole, inside the screen and clear of every touch control. On the wider screens it stays one
// line. Both credits are checked whole on screen: the free one (Esri + elevation) and Google's
// (logo + data line, forced on as photoreal shows it; tiles are stubbed).
const CREDIT_TOUCH = ['#touchThrottle', '#touchStick', '#touchButtons', '#touchLeft'];
const creditLayout = (page, google) => page.evaluate(([ids, google]) => {
  if (google) {
    document.getElementById('creditsGoogle').classList.remove('hidden');
    document.getElementById('creditsFree').classList.add('hidden');
    document.getElementById('txtGoogleData').textContent = 'Google, Airbus, Maxar Technologies, Vexcel Imaging US';
  }
  const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
  const el = document.getElementById('mapCredits');
  const controls = ids.flatMap((id) => [...document.querySelectorAll(`${id}, ${id} button, ${id} .touch-control`)])
    .filter((e) => e.checkVisibility()).map((e) => ({ id: e.id || e.textContent.trim().slice(0, 12), ...box(e) }));
  // Each line of the credit's text: one rect per line box of its text nodes (the 8 px lines are 10 px
  // tall). Text nodes only: the plate (0250) is an inline-block whose own box sits ~1 px off its text's.
  const tops = [];
  for (const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); walk.nextNode();) {
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    for (const r of range.getClientRects()) if (r.width > 0 && r.height < 14) tops.push(Math.round(r.top));
  }
  const lines = new Set(tops).size;
  const links = [...el.querySelectorAll('a')].filter((a) => a.checkVisibility()).map((a) => a.href);
  // A thumb on the bottom edge of the throttle and stick lands on them, not on the credit's box.
  const edgeTaps = ['touchThrottle', 'touchStick'].map((id) => {
    const b = document.getElementById(id).getBoundingClientRect();
    return [id, [2, 6, 10].every((dy) => document.elementFromPoint(b.x + b.width / 2, b.bottom - dy)?.closest(`#${id}`))];
  });
  const thrChip = document.getElementById('txtTouchThr').parentElement.getBoundingClientRect().top;
  const googleData = document.getElementById('txtGoogleData').getBoundingClientRect().height;
  return { credit: box(el), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, lines, controls, links, edgeTaps, thrChip, googleData };
}, [CREDIT_TOUCH, google]);

// Under 430 px the free credit is two lines, one credit each, whatever the font: at 390 px one
// line had <1% to spare in CI's font, and a wider font (iOS's SF; simulated with letter spacing)
// wrapped it onto ILS AUTO. `spacing` widens the text that way.
const SMALL_PHONES = [
  { name: 'Android 360 portrait', width: 360, height: 800 },
  { name: 'iPhone SE portrait', width: 375, height: 667 },
  { name: 'Android 360 short portrait', width: 360, height: 640 },
  { name: 'iPhone 15 portrait, wide font', width: 390, height: 844, spacing: 0.2 },
  { name: 'iPhone 17 portrait, wide font', width: 402, height: 874, spacing: 0.2 },
];
for (const d of SMALL_PHONES) {
  test.describe(`${d.name} imagery credit`, () => {
    test.use({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    for (const google of [false, true]) {
      test(`${d.width}x${d.height}: the ${google ? 'Google' : 'Esri'} credit is whole on screen${google ? '' : ' and clear of the touch controls'}`, async ({ page }, info) => {
        const errors = collectErrors(page);
        await stubTiles(page);
        await page.goto(BASE);
        await page.locator('#btnStartFlight').tap();
        await expect(page.locator('#coach')).toBeVisible({ timeout: 10_000 });
        if (d.spacing) await page.addStyleTag({ content: `#mapCredits { letter-spacing: ${d.spacing}px; }` });
        const r = await creditLayout(page, google);
        if (!google) expect(r.lines, 'two lines, one credit each').toBe(2);
        expect(r.credit.x, 'credit left edge').toBeGreaterThanOrEqual(0);
        expect(r.credit.x + r.credit.width, 'credit right edge').toBeLessThanOrEqual(d.width);
        expect(r.credit.y + r.credit.height, 'credit bottom edge').toBeLessThanOrEqual(d.height);
        expect(r.scrollWidth, 'no credit text clipped').toBeLessThanOrEqual(r.clientWidth);
        expect(r.controls.length, 'touch controls found').toBeGreaterThan(3);
        // Google's box is ~31 px tall (the logo's 10 px clear space above it) and stands into the
        // deck at every phone width, 390 included: a separate gap, not this ticket's line.
        if (!google) for (const c of r.controls) expect(overlaps(r.credit, c), `credit vs ${c.id}`).toBe(false);
        for (const [id, ok] of r.edgeTaps) expect(ok, `a tap on ${id}'s bottom edge reaches it`).toBeTruthy();
        // The SPD bug readout is drawn at cy + 106 (main.js renderHud's speed tape): the lifted deck's
        // THR chip stays under it.
        expect(r.thrChip, 'THR chip clear of the SPD readout').toBeGreaterThanOrEqual(d.height / 2 + 108);
        if (google) expect(r.googleData, "Google's providers on one line").toBeLessThan(14);
        expect(r.links.length, 'credit links').toBe(google ? 0 : 2);
        if (!google) {
          expect(r.links[0]).toContain('esri.com');
          expect(r.links[1]).toContain('registry.opendata.aws/terrain-tiles');
        }
        const shot = await page.screenshot({ path: info.outputPath(`credit-${google ? 'google' : 'esri'}-${d.width}x${d.height}.png`) });
        await info.attach(`${d.name} credit`, { body: shot, contentType: 'image/png' });
        expect(errors).toEqual([]);
      });
    }
  });
}

// From 430 px the free credit stays on one line, where it was (phones on their side, tablets, desktop).
for (const d of [{ width: 844, height: 390, touch: true }, { width: 568, height: 320, touch: true }, { width: 1280, height: 720, touch: false }]) {
  test.describe(`${d.width}x${d.height} imagery credit`, () => {
    test.use({ viewport: { width: d.width, height: d.height }, deviceScaleFactor: 1, hasTouch: d.touch, isMobile: d.touch });
    test(`${d.width}x${d.height}: the Esri credit stays one line, on screen`, async ({ page }) => {
      await stubTiles(page);
      await page.goto(BASE);
      await page.locator('#btnStartFlight').click();
      await expect(page.locator('#onboardingModal')).toBeHidden();
      const r = await creditLayout(page, false);
      expect(r.lines, 'one line').toBe(1);
      expect(r.credit.x).toBeGreaterThanOrEqual(0);
      expect(r.credit.x + r.credit.width).toBeLessThanOrEqual(d.width);
      for (const c of r.controls) expect(overlaps(r.credit, c), `credit vs ${c.id}`).toBe(false);
    });
  });
}

// 0244: HUD text Large. Options -> Large at 390x844 portrait: the canvas HUD draws ~1.22x (hudLayout.js hudScale big,
// the virtual short side kept at 320), the top bar's numbers and the coach's words grow (.hud-big), nothing overlaps or
// covers the horizon, every control stays >= 44 px on screen, the page does not scroll, and the choice survives a reload.
test.describe('HUD text Large, iPhone portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  test('390x844: Large grows the HUD, keeps it apart and clear of the horizon, and persists', async ({ page }, info) => {
    test.setTimeout(90_000);
    const errors = collectErrors(page);
    await stubTiles(page);
    await page.goto(BASE);
    await page.locator('summary', { hasText: 'Options' }).tap();
    const large = page.locator('#hudTextPicker [data-hudtext="large"]');
    await expect(large).toHaveAttribute('aria-pressed', 'false');
    await large.tap();
    await expect(large).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#btnStartFlight').tap();
    await expect(page.locator('#coach')).toBeVisible({ timeout: 10_000 });
    await expect.poll(async () => (await page.evaluate(() => window.openaeroDebug())).hudTapes?.speedX ?? 0).toBeGreaterThan(0);
    const { hudTapes, hudAltCaption } = await page.evaluate(() => window.openaeroDebug());
    const k = hudTapes.scale;
    expect(k).toBeCloseTo(390 / 320, 6);
    expect(await page.evaluate(() => document.documentElement.classList.contains('hud-big'))).toBe(true);
    expect(await page.locator('#txtPhoneIas').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThan(12);
    const shot = await page.screenshot({ path: info.outputPath('hud-large-390x844.png') });
    await info.attach('HUD Large 390x844', { body: shot, contentType: 'image/png' });

    // Both alerts forced on, as devices.spec.js does (the sim toggles .hidden every frame).
    await page.addStyleTag({ content: `${ALERTS.map((a) => `${a}.hidden`).join(', ')} { display: block !important; }` });
    const W = 390, H = 844, cx = W / 2, cy = H / 2;
    const boxes = [];
    for (const id of PANELS) {
      const b = await page.locator(id).boundingBox();
      expect(b, `${id} visible`).not.toBeNull();
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(W);
      expect(b.y + b.height).toBeLessThanOrEqual(H);
      boxes.push([id, b]);
    }
    boxes.push(['TRK box', { x: cx - 52 * k, y: k * Math.max(cy / k - 145, 72), width: 104 * k, height: 24 * k }]);
    const sharesSlot = (a, b) => [a, b].every((id) => id === '#coach' || ALERTS.includes(id));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        if (sharesSlot(boxes[i][0], boxes[j][0])) continue;
        expect(overlaps(boxes[i][1], boxes[j][1]), `${boxes[i][0]} vs ${boxes[j][0]}`).toBe(false);
      }
    }
    const horizon = { x: W * 0.3, y: H * 0.35, width: W * 0.4, height: H * 0.3 };
    const tapes = [{ x: hudTapes.speedX - 60 * k, y: cy - 90 * k, width: 60 * k, height: 180 * k }, { x: hudTapes.altX, y: cy - 90 * k, width: 64 * k, height: 180 * k }];
    expect(tapes[0].x, 'speed tape inside the left edge').toBeGreaterThanOrEqual(4);
    expect(tapes[1].x + tapes[1].width, 'altitude tape inside the right edge').toBeLessThanOrEqual(W - 1);
    expect(hudAltCaption.x + hudAltCaption.w).toBeLessThanOrEqual(W - 1);
    for (const tp of tapes) expect(overlaps(tp, horizon), 'a tape covers the horizon band').toBe(false);
    for (const [id, b] of boxes) {
      if (id === 'TRK box') continue;
      expect(overlaps(b, horizon), `${id} covers the horizon`).toBe(false);
      for (const tp of tapes) expect(overlaps(b, tp), `${id} covers a tape`).toBe(false);
    }
    const small = await page.evaluate(() => [...document.querySelectorAll('button, [role="slider"], .touch-control, input, select')]
      .filter((e) => e.checkVisibility())
      .map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.textContent.trim().slice(0, 16), Math.round(r.width), Math.round(r.height), Math.round(r.bottom), Math.round(r.right)]; })
      .filter(([, w, h, bottom, right]) => w > 0 && h > 0 && (w < 44 || h < 44 || bottom > innerHeight || right > innerWidth)));
    expect(small, 'controls under 44 px or off screen').toEqual([]);
    expect(await page.evaluate(() => [document.scrollingElement.scrollHeight <= innerHeight, document.scrollingElement.scrollWidth <= innerWidth])).toEqual([true, true]);

    // A reload keeps Large; Normal brings back the phone HUD to the pixel.
    await page.reload();
    await expect(page.locator('#hudTextPicker [data-hudtext="large"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#btnStartFlight').tap();
    await expect.poll(async () => (await page.evaluate(() => window.openaeroDebug())).hudTapes?.scale ?? 0).toBeCloseTo(390 / 320, 6);
    expect(errors).toEqual([]);
  });

  test('an openaero_view_v1 record written before 0244 still loads: Normal, the phone HUD to the pixel', async ({ page }) => {
    await page.addInitScript(() => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('openaero_view_v1', '{"v":1,"clean":false,"at":0}'); sessionStorage.setItem('seeded', '1'); } } catch { /* */ } });
    await stubTiles(page);
    await page.goto(BASE);
    await expect(page.locator('#hudTextPicker [data-hudtext="normal"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#btnStartFlight').tap();
    await expect.poll(async () => (await page.evaluate(() => window.openaeroDebug())).hudTapes?.speedX ?? 0).toBeGreaterThan(0);
    const { hudTapes } = await page.evaluate(() => window.openaeroDebug());
    expect([hudTapes.scale, hudTapes.speedX, hudTapes.altX]).toEqual([1, 195 - 131, 195 + 130]);
    expect(await page.evaluate(() => document.documentElement.classList.contains('hud-big'))).toBe(false);
  });
});

// 0244 at 1280x720 (desktop, mouse): Large draws the HUD at 1.25x in the clean view; with the panels shown (H) the
// HUD keeps their size (the EICAS and map sit beside phone-sized tapes); the clean view's stored choice is kept beside it.
test.describe('HUD text Large, desktop', () => {
  test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  test('1280x720: Large is 1.25x, tapes on screen, the clean view choice kept', async ({ page }, info) => {
    const errors = collectErrors(page);
    await stubTiles(page);
    await page.goto(BASE);
    await page.locator('summary', { hasText: 'Options' }).click();
    await page.locator('#hudTextPicker [data-hudtext="large"]').click();
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('openaero_view_v1')))).toMatchObject({ v: 1, big: true });
    await page.locator('#btnStartFlight').click();
    await expect.poll(async () => (await page.evaluate(() => window.openaeroDebug())).hudTapes?.scale ?? 0).toBe(1.25);
    const { hudTapes } = await page.evaluate(() => window.openaeroDebug());
    expect(hudTapes.speedX).toBeCloseTo(640 - 131 * 1.25, 6);
    expect(hudTapes.altX).toBeCloseTo(640 + 130 * 1.25, 6);
    await page.keyboard.press('KeyH'); // the panels show: big is kept, but the HUD is the panels' size (device panel)
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('openaero_view_v1')))).toMatchObject({ v: 1, clean: false, big: true });
    await expect.poll(async () => (await page.evaluate(() => window.openaeroDebug())).hudTapes.scale).toBe(1);
    await page.keyboard.press('KeyH');
    await expect.poll(async () => (await page.evaluate(() => window.openaeroDebug())).hudTapes.scale).toBe(1.25);
    const shot = await page.screenshot({ path: info.outputPath('hud-large-1280x720.png') });
    await info.attach('HUD Large 1280x720', { body: shot, contentType: 'image/png' });
    expect(errors).toEqual([]);
  });
});
