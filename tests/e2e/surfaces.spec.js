import { test, expect } from './fixtures.js';
import { stubTiles, collectErrors, enterCockpit, FULL_RES } from './helpers.js';

// Ticket 0063: the control surfaces follow the stick in the chase view. At the start of the
// takeoff roll, idle and brakes set, a held stick moves the ailerons but not the airplane, so two paused
// frames differ only where the surfaces are.
test.use(FULL_RES);
test.beforeEach(async ({ page }) => { await stubTiles(page); });
const snap = (page) => page.evaluate(() => window.openaeroDebug());
const part = (s, name) => s.parts.find((p) => p.name === name);
// A DOM click: Playwright's actionability waits cost seconds a frame under SwiftShader.
const pause = (page) => page.evaluate(() => document.getElementById('btnPause').click());

// Holds `key`, lets the surfaces get there, pauses, and returns the canvas as RGBA + the snapshot.
async function frameWith(page, key) {
  await page.keyboard.down(key);
  await page.waitForTimeout(1200);
  await pause(page);
  await page.waitForTimeout(600);
  const s = await snap(page);
  // The 3D scene alone: every panel and the HUD canvas over it carry numbers that tick on
  // their own (the METAR's age, the 1 s wind box, speeds), which read as "noise" here.
  const png = await page.locator('#simCanvas').screenshot({ style: 'body * { visibility: hidden !important; } #simCanvas { visibility: visible !important; }' });
  await pause(page);
  await page.keyboard.up(key);
  return { s, png: png.toString('base64') };
}

// Pixels (of a 4-px grid) whose colour differs by more than 40 between two frames, split
// into the screen's left and right halves: the chase view has one wing on each side.
function diff(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const load = async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height);
    };
    const [x, y] = [await load(a), await load(b)];
    // The whole frame (0259). `bottom` also counts the bottom eighth on its own: the ground a few
    // metres in front of the 12 m chase camera, where the imagery and the runway decal used to
    // trade pixels (green vs asphalt) between two frames of the same stick: 0-1175 sampled pixels
    // (2026-12-16), so this diff skipped that strip. Not depth precision: the one flat quad per
    // runway sat up to 0.94 m under the imagery on 35C where 35L's pad blends in (runwayMesh.js);
    // with the runway on the ground model it read 0 in 9 of 9 runs. The ailerons sit at 480-520 of
    // 720 and the prop at ~440, all above it.
    const out = { left: 0, right: 0, bottom: 0 };
    for (let j = 0; j < x.height; j += 4) for (let i = 0; i < x.width; i += 4) {
      const k = (j * x.width + i) * 4;
      const d = Math.abs(x.data[k] - y.data[k]) + Math.abs(x.data[k + 1] - y.data[k + 1]) + Math.abs(x.data[k + 2] - y.data[k + 2]);
      if (d > 40) {
        out[i < x.width / 2 ? 'left' : 'right']++;
        if (j >= x.height * 7 / 8) out.bottom++;
      }
    }
    return out;
  }, [a, b]);
}

test('full left vs full right stick moves the Cessna\'s ailerons in the chase view', async ({ page }, info) => {
  test.setTimeout(120_000); // six full-resolution software-GL frames
  const errors = collectErrors(page);
  await enterCockpit(page);
  await page.selectOption('#selScenario', 'kdfw_takeoff');
  await page.locator('#selAircraft').selectOption('c172');
  await page.locator('#btnCamera').click(); // Orbit Chase
  // Zoom the chase in (the wheel: 48 m → its 12 m stop). At the default 48 m the
  // ailerons are a few pixels each and the signal sat at 41-44 against a 51-72 floor on CI.
  await page.mouse.move(640, 360);
  await page.mouse.wheel(0, -1000);
  await page.keyboard.press('KeyB'); // brakes: the idling Cessna must not creep between frames
  await expect.poll(async () => (await snap(page)).brakesOn).toBe(true);
  await expect.poll(async () => (await snap(page)).parts.length, { timeout: 10_000 }).toBeGreaterThanOrEqual(6);
  const names = (await snap(page)).parts.map((p) => p.name).sort();
  expect(names).toEqual(['ctl_aileron_L', 'ctl_aileron_R', 'ctl_elevator', 'ctl_flap_L', 'ctl_flap_R', 'ctl_rudder']);
  // Let the ground finish refining before the first frame. The terrain streams finer tiles under
  // the zoomed chase (0249 goes to z18) for ~15 s on a loaded runner; frames taken meanwhile drew
  // different meshes (pending 143 -> 47 -> 0, finest z14 -> z17 -> z18), and the "still" pair read
  // 865-1009 sampled pixels of ground edge, as much as the ailerons. Settled = nothing pending and
  // the same triangle count on two polls in a row.
  let lastTris = -1;
  await expect.poll(async () => {
    const t = (await snap(page)).terrain;
    const settled = t.pending === 0 && t.triangles === lastTris;
    lastTris = t.triangles;
    return settled;
  }, { timeout: 45_000, intervals: [1000] }).toBe(true);

  const left = await frameWith(page, 'KeyA');
  const right = await frameWith(page, 'KeyD');
  const right2 = await frameWith(page, 'KeyD');
  // Full left: left aileron up 20°, right down 15° (TCDS 3A12); and the other way round.
  expect(left.s.aileronInput).toBeLessThan(-0.95);
  expect(part(left.s, 'ctl_aileron_L').deg).toBeCloseTo(20 * Math.abs(left.s.aileronInput), 0);
  expect(part(left.s, 'ctl_aileron_R').deg).toBeCloseTo(15 * Math.abs(left.s.aileronInput), 0);
  expect(part(right.s, 'ctl_aileron_R').deg).toBeCloseTo(20 * right.s.aileronInput, 0);
  expect(right.s.onGround).toBe(true);
  expect(right2.s.gsKts).toBeLessThan(1);

  const moved = await diff(page, left.png, right.png);
  const still = await diff(page, right.png, right2.png); // the same stick twice: the noise floor
  info.annotations.push({ type: 'pixels', description: JSON.stringify({ moved, still }) });
  // The wings change clearly more than the same stick held twice does (the noise: the prop,
  // the airplane settling on its struts). Measured: moved 105-111 sampled pixels, still 0-13;
  // 2026-10-31 at 1280x720 with the panels in the shot: moved 245-280, still 4-45, and up to
  // ~160 on CI (an AoA badge flickering "-0.0°"/"0.0°" shifted the top bar's line, and other
  // live text ticks); the 3D scene alone at 48 m: moved 41-270 (41-44 on CI, red), still 0-14;
  // zoomed to 12 m (2026-11-06): moved 216-236, still 0-7; with z18 ground under it (0249) and
  // no settle, moved 1600-2700 and still 12-1009 (red on CI and here, 2026-12-16); full frame with
  // the runway on the ground model (0259): moved 241-247, still 1-10, bottom eighth 0.
  const sum = (d) => d.left + d.right;
  expect(sum(moved)).toBeGreaterThan(3 * sum(still) + 30);
  expect(Math.min(moved.left, moved.right)).toBeGreaterThan(5); // both wings, not one
  // The ground at the camera's feet holds still (0259): with the runway on the ground model the
  // decal beats the imagery under the 12 m chase, so neither the same stick twice nor a stick
  // change (which nudges the airplane) redraws the near ground. Measured 0 and 0 in 9 of 9 runs;
  // before, the still pair read 0-101. The ailerons are above this strip, so a ground flicker can
  // no longer pass for aileron pixels in `moved`.
  expect(still.bottom).toBeLessThanOrEqual(5);
  expect(moved.bottom).toBeLessThanOrEqual(5);
  expect(errors).toEqual([]);
});
