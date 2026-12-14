import { describe, it, expect } from 'vitest';
import { headingBoxTop, HEADING_BOX_H, TAPE_TOP, BELOW_TOP_BAR, takeoffCallTop, TAKEOFF_CALL_H, TAKEOFF_CALL_W, cameraFovDeg, BASE_FOV_DEG, MIN_HFOV_DEG, MAX_FOV_DEG,
  windBoxRect, windArrowDeg, windReadout, nearRunwayForWind, WIND_BOX_W, WIND_BOX_H, fixed1 } from '../../src/hudLayout.js';
import { runwayWindComponents, scenarioWeather } from '../../src/weather.js';
import { runwayEnd } from '../../src/airports.js';

describe('headingBoxTop', () => {
  it('keeps the classic cy - 145 on tall screens (desktop, portrait phone)', () => {
    expect(headingBoxTop(720 / 2)).toBe(720 / 2 - 145);
    expect(headingBoxTop(844 / 2)).toBe(844 / 2 - 145);
  });

  it('drops below the top bar on a phone held sideways (0025)', () => {
    for (const h of [320, 360, 375, 390, 414, 430]) {
      const top = headingBoxTop(h / 2);
      // The top bar (and a coach or alert wrapped to three lines) ends by ~66 px.
      expect(top, `${h}: below the top bar`).toBeGreaterThanOrEqual(70);
      // And above the horizon box the layout keeps free (35% … 65% of the height).
      expect(top + HEADING_BOX_H, `${h}: above the horizon box`).toBeLessThanOrEqual(h * 0.35);
    }
  });

  it('sits above the tapes wherever the phone is at least 375 px tall', () => {
    for (const h of [375, 390, 414, 430, 480, 720, 844]) {
      expect(headingBoxTop(h / 2) + HEADING_BOX_H).toBeLessThanOrEqual(h / 2 + TAPE_TOP);
    }
    expect(BELOW_TOP_BAR).toBe(72);
  });
});

describe('takeoffCallTop (0035)', () => {
  it('sits under the heading box and clear above the horizon on every screen height', () => {
    for (const h of [320, 360, 375, 390, 414, 430, 480, 720, 844, 1180, 1366]) {
      const top = takeoffCallTop(h / 2);
      expect(top, `${h}: under the heading box`).toBeGreaterThanOrEqual(headingBoxTop(h / 2) + HEADING_BOX_H);
      // The horizon is at cy on the roll (pitch 0) and only drops once rotated.
      expect(top + TAKEOFF_CALL_H, `${h}: above the horizon`).toBeLessThanOrEqual(h / 2 - 25);
    }
  });
  it('fits between the speed tape (ends cx - 131) and the altitude tape (starts cx + 130)', () => {
    expect(TAKEOFF_CALL_W / 2).toBeLessThanOrEqual(130 - 8);
  });
});

describe('cameraFovDeg (0044)', () => {
  const hFov = (vDeg, aspect) => 2 * Math.atan(Math.tan((vDeg * Math.PI) / 360) * aspect) * (180 / Math.PI);

  it('keeps the classic 62° on landscape screens (desktop, phone sideways, iPad sideways)', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [844, 390], [568, 320], [1180, 820], [1024, 1024]]) {
      expect(cameraFovDeg(w, h), `${w}x${h}`).toBe(BASE_FOV_DEG);
    }
    expect(BASE_FOV_DEG).toBe(62);
  });

  it('opens the vertical FOV in portrait so the view is not a 31° keyhole', () => {
    // At 62° vertical a 390x844 phone saw only 31° across: a crab or a turn put the
    // runway off the side. Portrait keeps at least MIN_HFOV_DEG across, up to the cap.
    for (const [w, h] of [[820, 1180], [768, 1024], [834, 1194], [1024, 1366]]) {
      const v = cameraFovDeg(w, h);
      expect(v, `${w}x${h}`).toBeGreaterThan(BASE_FOV_DEG);
      expect(hFov(v, w / h), `${w}x${h} across`).toBeCloseTo(MIN_HFOV_DEG, 6);
    }
    for (const [w, h] of [[390, 844], [412, 915], [360, 800], [430, 932], [320, 568]]) {
      const v = cameraFovDeg(w, h);
      expect(v, `${w}x${h}`).toBe(MAX_FOV_DEG);
      expect(hFov(v, w / h), `${w}x${h} across`).toBeGreaterThan(40);
    }
  });

  it('never narrows or exceeds the cap, and grows monotonically as the screen gets taller', () => {
    let prev = 0;
    for (let aspect = 2.5; aspect >= 0.3; aspect -= 0.01) {
      const v = cameraFovDeg(1000 * aspect, 1000);
      expect(v).toBeGreaterThanOrEqual(BASE_FOV_DEG);
      expect(v).toBeLessThanOrEqual(MAX_FOV_DEG);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('tolerates a zero-sized window (returns the base FOV)', () => {
    expect(cameraFovDeg(0, 0)).toBe(BASE_FOV_DEG);
    expect(cameraFovDeg(390, 0)).toBe(BASE_FOV_DEG);
  });
});

describe('wind readout (0075)', () => {
  const SCREENS = [[1280, 720], [1920, 1080], [390, 844], [412, 915], [360, 800], [375, 667], [320, 568],
    [844, 390], [568, 320], [640, 360], [667, 375], [932, 430], [820, 1180], [1180, 820], [1024, 1366]];
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it('sits on screen, under the top bar, clear of the tapes, the heading box and the horizon band', () => {
    for (const [w, h] of SCREENS) {
      const r = windBoxRect(w, h);
      const cx = w / 2, cy = h / 2;
      expect(r.w).toBe(WIND_BOX_W);
      expect(r.h).toBe(WIND_BOX_H);
      expect(r.x, `${w}x${h} left`).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w, `${w}x${h} right`).toBeLessThanOrEqual(w);
      expect(r.y, `${w}x${h} under the top bar`).toBeGreaterThanOrEqual(BELOW_TOP_BAR);
      const tapes = [{ x: cx - 175, y: cy - 90, w: 44, h: 180 }, { x: cx + 130, y: cy - 90, w: 56, h: 180 }];
      for (const t of tapes) expect(overlaps(r, t), `${w}x${h} vs a tape`).toBe(false);
      const hdg = { x: cx - 52, y: headingBoxTop(cy), w: 104, h: HEADING_BOX_H };
      expect(overlaps(r, hdg), `${w}x${h} vs the heading box`).toBe(false);
      const call = { x: cx - TAKEOFF_CALL_W / 2, y: takeoffCallTop(cy), w: TAKEOFF_CALL_W, h: TAKEOFF_CALL_H };
      // On a 320 px phone the 232 px call reaches the box's corner; it is drawn on top, for its 2 s.
      if (w >= 360) expect(overlaps(r, call), `${w}x${h} vs the takeoff call`).toBe(false);
      const horizon = { x: w * 0.3, y: h * 0.35, w: w * 0.4, h: h * 0.3 };
      expect(overlaps(r, horizon), `${w}x${h} vs the horizon band`).toBe(false);
    }
  });

  it('left-handed (0221): beside the tapes on a phone held sideways it mirrors to the speed side, clear of the scale; elsewhere it stays', () => {
    for (const [w, h] of SCREENS) {
      const r = windBoxRect(w, h), l = windBoxRect(w, h, {}, true);
      const cx = w / 2, cy = h / 2;
      if (r.y === Math.max(cy - 90, BELOW_TOP_BAR) && r.x > cx + 130) { // the sideways slot, right of the altitude tape
        expect(l.x, `${w}x${h}`).toBe(w - r.x - WIND_BOX_W);
        // Low on the left, over the stick (its CSS clamp, 12 px padding + a 21 px inset) and under the
        // ATIS card's top-left slot (its foot: 154 px at 568x320, 127 at 667x375, 101 at 844x390).
        const stick = Math.min(128, Math.max(56, cx - 207));
        expect(l.y + l.h, `${w}x${h} over the stick`).toBeLessThanOrEqual(h - 33 - stick);
        expect(l.y, `${w}x${h} under the ATIS card`).toBeGreaterThanOrEqual({ 568: 154, 667: 127, 844: 101 }[w] ?? BELOW_TOP_BAR);
        expect(l.x).toBeGreaterThanOrEqual(0);
        expect(l.x + l.w, `${w}x${h} left of the speed scale`).toBeLessThan(cx + speedTapeX(w) - TAPE_SCALE_W);
        const horizon = { x: w * 0.3, y: h * 0.35, w: w * 0.4, h: h * 0.3 };
        expect(overlaps(l, horizon)).toBe(false);
      } else {
        expect(l, `${w}x${h}`).toEqual(r);
      }
    }
    // The phones held sideways all take the mirrored slot.
    for (const [w, h] of [[844, 390], [568, 320], [640, 360], [667, 375]]) expect(windBoxRect(w, h, {}, true).x).toBeLessThan(w / 2);
  });

  it('writes into the object it is given (no per-frame allocation)', () => {
    const out = { x: 0, y: 0, w: 0, h: 0 };
    expect(windBoxRect(1280, 720, out)).toBe(out);
    const o = {};
    expect(windReadout({ windDirDeg: 80, windKts: 10, gustKts: 10, live: true }, null, o)).toBe(o);
  });

  // Ticket 0108: "WET RWY" only with a wet METAR; a dry one and the scenario say what they did.
  it('a wet METAR heads the box WET RWY; dry and scenario weather keep their source', () => {
    const o = {};
    expect(windReadout({ windDirDeg: 80, windKts: 10, gustKts: 10, live: true, wetRunway: true }, null, o).source).toBe('WET RWY');
    expect(o.wet).toBe(true);
    expect(windReadout({ windDirDeg: 80, windKts: 10, gustKts: 10, live: true, wetRunway: false }, null, o).source).toBe('METAR WIND');
    expect(o.wet).toBe(false);
    expect(windReadout({ windDirDeg: 80, windKts: 10, gustKts: 10, live: false }, null, o).source).toBe('SCENARIO');
  });

  // Ticket 0196: a thunderstorm at the field on the LIVE report heads the box T-STORM (over wet, IFR and bumpy:
  // the storm is the news) with the amber edge; scenario weather never says it.
  // main.js passes storm only from the flown field's own live report (sim.precip; scenario and a lent DFW report never).
  it('a live TS report heads the box T-STORM with an amber edge; otherwise wet / IFR keep theirs', () => {
    const o = {}, wx = { windDirDeg: 200, windKts: 14, gustKts: 24, live: true, wetRunway: true, fltCat: 'IFR' };
    expect(windReadout(wx, null, o, false, true).source).toBe('T-STORM');
    expect(o.storm).toBe(true);
    expect(windReadout(wx, null, o, true, true).source).toBe('T-STORM');
    expect(windReadout(wx, null, o).source).toBe('WET RWY');
    expect(o.storm).toBe(false);
  });

  // Ticket 0195: moderate turbulence or more (turbulence.js isBumpy) heads the box BUMPY; a wet runway and an IFR
  // report keep their line (they say more about the landing) and the box's amber edge says bumpy. 'BUMPY METAR' fits the 68 px box like 'LIFR METAR'.
  it('a bumpy day heads the box BUMPY METAR / BUMPY SCN; wet and IFR keep theirs; smooth says nothing', () => {
    const o = {}, wx = { windDirDeg: 360, windKts: 20, gustKts: 40, live: true };
    expect(windReadout(wx, null, o, true).source).toBe('BUMPY METAR');
    expect(o.bumpy).toBe(true);
    expect(windReadout({ ...wx, live: false }, null, o, true).source).toBe('BUMPY SCN');
    expect(windReadout({ ...wx, wetRunway: true }, null, o, true).source).toBe('WET RWY');
    expect(o.bumpy).toBe(true); // the amber edge still says it (main.js drawWindBox)
    expect(windReadout({ ...wx, fltCat: 'IFR' }, null, o, true).source).toBe('IFR METAR');
    expect(windReadout(wx, null, o).source).toBe('METAR WIND');
    expect(o.bumpy).toBe(false);
    expect('BUMPY METAR'.length).toBeLessThanOrEqual('LIFR METAR'.length + 1);
  });

  it('the arrow points where the wind blows, relative to the nose', () => {
    expect(windArrowDeg(350, 10, 350)).toBeCloseTo(180); // on the nose: blows at you
    expect(windArrowDeg(80, 10, 0)).toBeCloseTo(260); // from the right: blows to the left
    expect(windArrowDeg(170, 10, 350)).toBeCloseTo(0); // tailwind: blows the way you fly
    expect(windArrowDeg(null, 10, 0)).toBeNull(); // variable
    expect(windArrowDeg(80, 1, 0)).toBeNull(); // calm
  });

  it('350° at 10 kt on KDFW 35C is almost all headwind (METAR winds are true; 35C is 000.3° true)', () => {
    const end = runwayEnd('KDFW', '35C');
    const wx = { windDirDeg: 350, windKts: 10, gustKts: 10, live: true };
    const r = windReadout(wx, runwayWindComponents(wx.windDirDeg, wx.windKts, end.hdgT));
    expect(r.hwKts).toBe(10);
    expect(Math.abs(r.xwKts)).toBeLessThanOrEqual(2);
    expect(r.xw).toBe('XW 2L');
    expect(r.hw).toBe('HW 10');
    expect(r.speed).toBe('350/10');
    expect(r.source).toBe('METAR WIND');
  });

  it('080° at 10 kt on 35C is 10 kt from the right; on the reciprocal 17C, from the left with a tailwind', () => {
    const wx = { windDirDeg: 80, windKts: 10, gustKts: null, live: true };
    const on35 = windReadout(wx, runwayWindComponents(80, 10, runwayEnd('KDFW', '35C').hdgT));
    expect(on35.xwKts).toBe(10);
    expect(on35.xw).toBe('XW 10R');
    const on17 = windReadout(wx, runwayWindComponents(80, 10, runwayEnd('KDFW', '17C').hdgT));
    expect(on17.xw).toBe('XW 10L');
    expect(on17.hw).toMatch(/^(HW|TW) [0-2]$/);
    const tail = windReadout({ windDirDeg: 170, windKts: 8, live: true }, runwayWindComponents(170, 8, runwayEnd('KDFW', '35C').hdgT));
    expect(tail.hw).toBe('TW 8');
  });

  it('shows gusts, variable wind and calm honestly, and says when the weather is not live', () => {
    expect(windReadout({ windDirDeg: 180, windKts: 12, gustKts: 22, live: true }, null).speed).toBe('180/12G22');
    const vrb = windReadout({ windDirDeg: null, windKts: 4, gustKts: null, live: true }, { headwindKts: 0, crosswindKts: 0 });
    expect(vrb.speed).toBe('VRB/4');
    expect(windArrowDeg(vrb.dirDeg, vrb.kts, 0)).toBeNull();
    expect(vrb.xw).toBe(''); // no direction, no components
    const calm = windReadout({ windDirDeg: 180, windKts: 1, live: true }, { headwindKts: 1, crosswindKts: 0 });
    expect(calm.calm).toBe(true);
    expect(calm.speed).toBe('CALM');
    expect(calm.xw).toBe('');
    // 1.6 kt rounds to 2: then it is not calm, and the arrow shows too (one cut-off for both).
    const two = windReadout({ windDirDeg: 90, windKts: 1.6, live: true }, null);
    expect(two.calm).toBe(false);
    expect(windArrowDeg(two.dirDeg, 1.6, 0)).not.toBeNull();
    expect(windArrowDeg(90, 1.4, 0)).toBeNull();
    expect(windReadout(scenarioWeather(), null).source).toBe('SCENARIO');
  });

  it('shows components only on (or lined up for) the runway, low down', () => {
    const L = 4085;
    expect(nearRunwayForWind({ distM: 7400, crossM: 20 }, L, 1200)).toBe(true); // 4 NM final
    expect(nearRunwayForWind({ distM: -60, crossM: 0 }, L, 8)).toBe(true); // takeoff roll
    expect(nearRunwayForWind({ distM: -L + 100, crossM: 5 }, L, 300)).toBe(true); // climbing out over it
    expect(nearRunwayForWind({ distM: 7400, crossM: 20 }, L, 1600)).toBe(false); // too high
    expect(nearRunwayForWind({ distM: 37000, crossM: 0 }, L, 1000)).toBe(false); // 20 NM out
    expect(nearRunwayForWind({ distM: -L - 2000, crossM: 0 }, L, 900)).toBe(false); // departed, 2 km past the end
    expect(nearRunwayForWind({ distM: 5000, crossM: 4000 }, L, 1000)).toBe(false); // off to the side
  });

  it('every line fits the box (bold 10 px monospace is ~6 px a character)', () => {
    const r = windReadout({ windDirDeg: 80, windKts: 35, gustKts: 48, live: true }, { headwindKts: -25, crosswindKts: 34 });
    expect(r.speed).toBe('080/35G48');
    const vrb = windReadout({ windDirDeg: null, windKts: 12, gustKts: 25, live: true }, null);
    expect(vrb.speed).toBe('VRB/12G25');
    // The speed line spans the box; XW/HW sit right of the arrow.
    for (const s of [r.speed, vrb.speed]) expect(s.length * 6, s).toBeLessThanOrEqual(WIND_BOX_W - 6);
    for (const s of [r.xw, r.hw]) expect(s.length * 6, s).toBeLessThanOrEqual(WIND_BOX_W - 24);
    expect(windReadout(scenarioWeather(), null).source.length * 5.5).toBeLessThanOrEqual(WIND_BOX_W - 4);
    expect('METAR WIND'.length * 5.5).toBeLessThanOrEqual(WIND_BOX_W - 4);
  });
});

describe('fixed1', () => {
  // A parked airplane's AoA wobbles around zero; "-0.0°" and "0.0°" took turns on the
  // top bar and shifted its whole right-aligned line (main went red on surfaces.spec).
  it('never prints a negative zero', () => {
    for (const v of [-0, -0.0001, -0.04, -0.049]) expect(fixed1(v)).toBe('0.0');
    expect(fixed1(0.04)).toBe('0.0');
  });
  it('keeps the sign and one decimal otherwise', () => {
    expect(fixed1(-0.06)).toBe('-0.1');
    expect(fixed1(-12.34)).toBe('-12.3');
    expect(fixed1(15.26)).toBe('15.3');
  });
});

// Ticket 0123: the HUD's localizer and glideslope fly-to bars read in ILS dots (aero.js ilsDots),
// the scale the stabilized gate's "more than 1 dot" is judged on.
import { ilsBarOffsetPx, ILS_PX_PER_DOT, ILS_MAX_DOTS, ILS_BOX_HALF } from '../../src/hudLayout.js';
import { ilsDots, LOC_DOT_DEG, GS_DOT_DEG } from '../../src/aero.js';

describe('ilsBarOffsetPx (0123)', () => {
  it('draws zero error through the centre and one dot on one tick', () => {
    expect(ilsBarOffsetPx(0)).toBe(0);
    expect(ilsBarOffsetPx(1)).toBe(ILS_PX_PER_DOT);
    expect(ilsBarOffsetPx(-1)).toBe(-ILS_PX_PER_DOT);
    expect(ilsBarOffsetPx(0.5)).toBeCloseTo(ILS_PX_PER_DOT / 2, 9);
  });

  it('is symmetric and clamps at full scale (2 dots: 2.5° localizer, 0.7° glideslope, AIM 1-1-9)', () => {
    expect(ILS_MAX_DOTS).toBe(2);
    expect(ILS_MAX_DOTS * LOC_DOT_DEG).toBeCloseTo(2.5, 9);
    expect(ILS_MAX_DOTS * GS_DOT_DEG).toBeCloseTo(0.7, 9);
    for (const d of [0.3, 1.7, 2, 3, 40]) expect(ilsBarOffsetPx(-d)).toBe(-ilsBarOffsetPx(d));
    expect(ilsBarOffsetPx(2)).toBe(ILS_MAX_DOTS * ILS_PX_PER_DOT);
    expect(ilsBarOffsetPx(7)).toBe(ILS_MAX_DOTS * ILS_PX_PER_DOT);
    expect(ilsBarOffsetPx(-1e6)).toBe(-ILS_MAX_DOTS * ILS_PX_PER_DOT);
  });

  it('never leaves the 140 px crosshair box, and a bad input draws centred', () => {
    expect(ILS_BOX_HALF).toBe(70);
    expect(ILS_MAX_DOTS * ILS_PX_PER_DOT).toBeLessThan(ILS_BOX_HALF);
    expect(ilsBarOffsetPx(NaN)).toBe(0);
    expect(ilsBarOffsetPx(Infinity)).toBe(ILS_MAX_DOTS * ILS_PX_PER_DOT);
  });

  it('is a function of the angle only: the same angular error is the same offset at 4 NM and 1 NM', () => {
    const nm = 1852;
    for (const deg of [0.1, 0.35, 0.6]) {
      const off = (distM) => ilsBarOffsetPx(ilsDots(Math.tan(deg * Math.PI / 180) * distM, distM, GS_DOT_DEG));
      expect(off(4 * nm)).toBeCloseTo(off(1 * nm), 9);
    }
    // ...and the same 100 m off the centreline is much more of a dot at 1 NM than at 4 NM.
    const loc = (distM) => ilsBarOffsetPx(ilsDots(100, distM, LOC_DOT_DEG));
    expect(loc(1 * nm + 3300)).toBeGreaterThan(loc(4 * nm + 3300) * 1.8);
  });
});

// Ticket 0132: the altitude tape's readout is MSL; a caption under its box says so, clear of the
// box's digits, the tape's ticks and its scale numbers, the speed tape and the wind box.
import { altCaptionRect, ALT_CAPTION, ALT_TAPE_X, SPEED_TAPE_X, ALT_BOX } from '../../src/hudLayout.js';
describe('altCaptionRect (0132)', () => {
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  it('says MSL', () => expect(ALT_CAPTION).toBe('MSL'));
  for (const [w, h] of [[1280, 720], [390, 844], [844, 390], [820, 1180], [375, 548]]) {
    it(`${w}x${h}: under the readout box, off the ticks, the speed tape and the wind box, on screen`, () => {
      const cx = w / 2, cy = h / 2;
      const r = altCaptionRect(cx, cy, {});
      const x = cx + ALT_TAPE_X;
      const box = { x: x + ALT_BOX.dx, y: cy - ALT_BOX.h / 2, w: ALT_BOX.w, h: ALT_BOX.h };
      expect(overlaps(r, box), 'readout box').toBe(false);
      expect(r.y).toBeGreaterThan(box.y + box.h); // just under it
      expect(r.y - (box.y + box.h)).toBeLessThanOrEqual(4);
      expect(r.x, 'past the major ticks (9 px)').toBeGreaterThan(x + 9);
      expect(r.x + r.w).toBeLessThanOrEqual(box.x + box.w); // inside the tape's column
      expect(r.x + r.w).toBeLessThanOrEqual(w);
      expect(r.y + r.h).toBeLessThanOrEqual(cy - TAPE_TOP);
      expect(r.w).toBeGreaterThanOrEqual(24); // three 11 px glyphs and a margin
      const speed = { x: cx + SPEED_TAPE_X - 60, y: cy + TAPE_TOP, w: 60, h: -2 * TAPE_TOP };
      expect(overlaps(r, speed), 'speed tape').toBe(false);
      expect(overlaps(r, windBoxRect(w, h)), 'wind box').toBe(false);
    });
  }
  it('writes into out (no allocation per frame)', () => {
    const out = {};
    expect(altCaptionRect(640, 360, out)).toBe(out);
  });
});

// Ticket 0137: the stabilized gate's verdict (main.js drawGateVerdict) sits cy + 76 … under the
// boresight. On a screen held upright too short for that over the touch deck (TOUCH_DECK_H, + 40 px
// for a gesture bar's inset) it was under the deck: there it takes the caption's slot in the sky.
import { headingBoxTop as hbTop, HEADING_BOX_H as HB_H, windBoxRect as wbr, GATE_VERDICT_BOTTOM } from '../../src/hudLayout.js';
import { gateVerdictRect, TOUCH_DECK_H } from '../../src/gateVerdict.js';
describe('gateVerdictRect (0137)', () => {
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const lines of [1, 2]) {
    for (const [w, h] of [[1280, 720], [844, 390], [820, 1180], [1180, 820], [390, 844], [430, 932]]) {
      it(`${w}x${h}, ${lines} line(s): where it always was, over the deck with a 40 px inset`, () => {
        const r = gateVerdictRect(w, h, lines, {});
        expect(r).toEqual({ sky: false, x: w / 2 - 120, y: h / 2 + 76, w: 240, h: 24 + lines * 16 });
        if (h > w) expect(r.y + r.h).toBeLessThanOrEqual(h - TOUCH_DECK_H - 40);
      });
    }
    for (const [w, h] of [[390, 664], [375, 548], [360, 640], [375, 667], [320, 568], [390, 740]]) {
      it(`${w}x${h} upright, ${lines} line(s): in the sky, off the horizon at -5° … +10°, the heading box, tapes and wind box`, () => {
        const cx = w / 2, cy = h / 2;
        const r = gateVerdictRect(w, h, lines, {});
        expect(r.sky).toBe(true);
        expect(r.y).toBe(Math.max(cy - 117, 100)); // the caption's slot (styles.css #calloutCaption)
        expect(r.h).toBe(24 + lines * 16);
        for (let p = -5; p <= 10; p += 0.5) { // the pitch ladder's zero rung (7 px a degree), cx ± 35, ± 12 px
          expect(overlaps(r, { x: cx - 47, y: cy + 7 * p - 12, w: 94, h: 24 }), `horizon at ${p}°`).toBe(false);
        }
        expect(r.y + r.h).toBeLessThan(cy - 21); // above the flight-path marker on a 3° path, level nose
        expect(overlaps(r, { x: cx - 40, y: hbTop(cy), w: 80, h: HB_H }), 'heading box').toBe(false);
        expect(overlaps(r, { x: cx - 191, y: cy - 90, w: 60, h: 180 }), 'speed tape').toBe(false);
        expect(overlaps(r, { x: cx + 130, y: cy - 90, w: 64, h: 180 }), 'altitude tape').toBe(false);
        expect(overlaps(r, wbr(w, h)), 'wind box').toBe(false);
        // A 26-character line of bold 13 px monospace fits from 360 px; on a 320 px phone drawGateVerdict
        // squeezes it (fillText's maxWidth, r.w - 8) to ~80%.
        expect(r.w).toBeGreaterThanOrEqual(w >= 360 ? 26 * 7.8 + 8 : 0.8 * 26 * 7.8 + 8);
        expect(r.y).toBeGreaterThanOrEqual(100); // under the GPWS box's one line (80 … 120)
      });
    }
  }
  it('writes into out (no allocation per frame)', () => {
    const out = {};
    expect(gateVerdictRect(390, 548, 2, out)).toBe(out);
  });
  it('its two-line foot is the one the coach slot clears (hudLayout.js GATE_VERDICT_BOTTOM)', () => {
    const r = gateVerdictRect(1280, 720, 2, {});
    expect(r.y + r.h - 360).toBe(GATE_VERDICT_BOTTOM);
  });
});

// Ticket 0140: Kid and Learner read plain words for the same two numbers: "SEA LVL" under the
// altitude readout, "GROUND" on the top bar; Pilot keeps MSL / AGL byte for byte. The wider tab
// still sits under the readout box, inside its column, past the ticks, off the speed tape and wind box.
import { altLabels, drawAltCaption } from '../../src/gateVerdict.js';
import { ALT_CAPTION_W } from '../../src/hudLayout.js';
describe('altLabels and drawAltCaption (0140)', () => {
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const fakeCtx = () => {
    const calls = [];
    return { calls, set font(f) { calls.push(['font', f]); }, fillRect: (...a) => calls.push(['rect', ...a]), fillText: (...a) => calls.push(['text', ...a]) };
  };
  it('Pilot keeps MSL and AGL, at the 0132 tab width', () => {
    expect(altLabels('pilot')).toEqual({ alt: ALT_CAPTION, altW: ALT_CAPTION_W, agl: 'AGL' });
  });
  for (const level of ['kid', 'learner']) {
    it(`${level} reads SEA LVL and GROUND`, () => {
      expect(altLabels(level).alt).toBe('SEA LVL');
      expect(altLabels(level).agl).toBe('GROUND');
    });
  }
  it('the plain tab holds seven bold 11 px monospace glyphs (0.6 em) with a margin', () => {
    expect(altLabels('learner').altW).toBeGreaterThanOrEqual(7 * 11 * 0.6 + 4);
  });
  for (const [w, h] of [[1280, 720], [390, 844], [844, 390], [820, 1180], [375, 548], [360, 800], [568, 320]]) {
    it(`${w}x${h}: the SEA LVL tab stays under the readout box, inside its column, off the speed tape and wind box`, () => {
      const cx = w / 2, cy = h / 2, x = cx + ALT_TAPE_X;
      const r = altCaptionRect(cx, cy, {});
      const ctx = fakeCtx();
      drawAltCaption(ctx, r, 'kid', w);
      const font = ctx.calls.find((c) => c[0] === 'font')[1];
      const box = { x: x + ALT_BOX.dx, y: cy - ALT_BOX.h / 2, w: ALT_BOX.w, h: ALT_BOX.h };
      // Full width at 11 px wherever the readout box is on screen; at 375 and 360 px (the box runs past
      // the edge) a 9 px word squeezed at most 10%.
      if (box.x + box.w <= w) {
        expect(r.w).toBe(altLabels('kid').altW);
        expect(font).toBe('bold 11px monospace');
      } else {
        expect(font).toBe('bold 9px monospace');
        expect(r.w - 2).toBeGreaterThanOrEqual(7 * 9 * 0.6 * 0.9);
      }
      expect(overlaps(r, box), 'readout box').toBe(false);
      expect(r.x).toBeGreaterThan(x + 9);
      expect(r.x + r.w).toBeLessThanOrEqual(box.x + box.w);
      expect(r.x + r.w).toBeLessThanOrEqual(w);
      expect(r.y + r.h).toBeLessThanOrEqual(cy - TAPE_TOP);
      const speed = { x: cx + SPEED_TAPE_X - 60, y: cy + TAPE_TOP, w: 60, h: -2 * TAPE_TOP };
      expect(overlaps(r, speed), 'speed tape').toBe(false);
      expect(overlaps(r, windBoxRect(w, h)), 'wind box').toBe(false);
    });
  }
  it('Pilot\'s MSL tab is 0132\'s at any width (not clamped, as before)', () => {
    for (const w of [320, 360, 375, 1280]) {
      const r = altCaptionRect(w / 2, 400, {});
      drawAltCaption(fakeCtx(), r, 'pilot', w);
      expect(r.w).toBe(ALT_CAPTION_W);
    }
  });
  for (const [level, word] of [['pilot', 'MSL'], ['learner', 'SEA LVL'], ['kid', 'SEA LVL']]) {
    it(`${level}: draws the tab and "${word}" centred in it, never wider than the tab`, () => {
      const ctx = fakeCtx();
      const r = altCaptionRect(640, 360, {});
      drawAltCaption(ctx, r, level, 1280);
      expect(r.text).toBe(word);
      const [, rx, ry, rw, rh] = ctx.calls.find((c) => c[0] === 'rect');
      expect([rx, ry, rw, rh]).toEqual([r.x, r.y, r.w, r.h]);
      const [, text, tx, , maxW] = ctx.calls.find((c) => c[0] === 'text');
      expect(text).toBe(word);
      expect(tx).toBe(r.x + r.w / 2);
      expect(maxW).toBeLessThan(r.w);
    });
  }
});

// Ticket 0217: on a 360 or 375 px phone the speed tape's scale and the altitude readout ran off the
// screen (they need ~190 px each side of the centre). Under 390 px across the tapes' edges come in.
import { speedTapeX, altTapeX, NARROW_HUD_W, HUD_EDGE, TAPE_SCALE_W } from '../../src/hudLayout.js';
describe('speedTapeX / altTapeX (0217)', () => {
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // What drawTape draws: the speed scale and its 44 px readout left of the edge, the altitude scale
  // and its readout (ALT_BOX) right of it.
  const speedOuter = (w) => w / 2 + speedTapeX(w) - TAPE_SCALE_W;
  const altOuter = (w) => w / 2 + altTapeX(w) + Math.max(TAPE_SCALE_W, ALT_BOX.dx + ALT_BOX.w);

  it('keeps today\'s offsets from 390 px across (no pixel change)', () => {
    expect(NARROW_HUD_W).toBe(390);
    for (const w of [390, 393, 412, 430, 568, 667, 820, 844, 1180, 1280, 1920]) {
      expect(speedTapeX(w), `${w}`).toBe(SPEED_TAPE_X);
      expect(altTapeX(w), `${w}`).toBe(ALT_TAPE_X);
    }
  });

  it('keeps both tapes and their readouts at least 4 px inside every width from 320 to 480 px', () => {
    for (let w = 320; w <= 480; w++) {
      expect(speedOuter(w), `${w}: speed tape's left edge`).toBeGreaterThanOrEqual(HUD_EDGE);
      // From 390 px up the layout is today's, whose readout ends 1 px in at 390 (the ticket keeps it).
      expect(altOuter(w), `${w}: altitude readout's right edge`).toBeLessThanOrEqual(w < NARROW_HUD_W ? w - HUD_EDGE : w - 1);
    }
    // The ticket's phones, exactly 4 px in.
    for (const w of [360, 375]) {
      expect(speedOuter(w)).toBe(HUD_EDGE);
      expect(altOuter(w)).toBe(w - HUD_EDGE);
    }
  });

  it('never moves out, and stays clear of the TRK box, the boresight and the pitch ladder', () => {
    for (let w = 320; w <= 480; w++) {
      expect(speedTapeX(w)).toBeGreaterThanOrEqual(SPEED_TAPE_X);
      expect(altTapeX(w)).toBeLessThanOrEqual(ALT_TAPE_X);
      // TRK box ±40, ladder lines ±35 and its numbers to ~+52 px (main.js renderHud).
      expect(-speedTapeX(w), `${w}`).toBeGreaterThan(60);
      expect(altTapeX(w), `${w}`).toBeGreaterThan(60);
    }
  });

  for (const [w, h] of [[360, 800], [360, 640], [375, 667], [375, 548], [390, 844], [1280, 720]]) {
    it(`${w}x${h}: the tapes clear the gate verdict, the takeoff call and the heading box; the MSL tab follows its tape`, () => {
      const cx = w / 2, cy = h / 2;
      const speed = { x: cx + speedTapeX(w) - TAPE_SCALE_W, y: cy + TAPE_TOP, w: TAPE_SCALE_W, h: -2 * TAPE_TOP };
      const alt = { x: cx + altTapeX(w), y: cy + TAPE_TOP, w: ALT_BOX.dx + ALT_BOX.w, h: -2 * TAPE_TOP };
      for (const lines of [1, 2]) {
        const v = gateVerdictRect(w, h, lines, {});
        expect(overlaps(v, speed), `verdict vs speed tape (${lines})`).toBe(false);
        expect(overlaps(v, alt), `verdict vs altitude tape (${lines})`).toBe(false);
        expect(v.w, 'the verdict holds a 26-character line (~205 px)').toBeGreaterThanOrEqual(205);
      }
      const call = { x: cx - TAKEOFF_CALL_W / 2, y: takeoffCallTop(cy), w: TAKEOFF_CALL_W, h: TAKEOFF_CALL_H };
      if (h > w) {
        expect(overlaps(call, speed), 'takeoff call vs speed tape').toBe(false);
        expect(overlaps(call, alt), 'takeoff call vs altitude tape').toBe(false);
      }
      const hdg = { x: cx - 40, y: headingBoxTop(cy), w: 80, h: HEADING_BOX_H };
      expect(overlaps(hdg, speed) || overlaps(hdg, alt), 'heading box').toBe(false);
      const r = altCaptionRect(cx, cy, {}, altTapeX(w));
      const box = { x: cx + altTapeX(w) + ALT_BOX.dx, y: cy - ALT_BOX.h / 2, w: ALT_BOX.w, h: ALT_BOX.h };
      expect(overlaps(r, box)).toBe(false);
      expect(r.x).toBeGreaterThan(cx + altTapeX(w) + 9);
      expect(r.x + altLabels('kid').altW, 'the SEA LVL tab fits its column').toBeLessThanOrEqual(box.x + box.w + 1);
      expect(r.x + altLabels('kid').altW).toBeLessThanOrEqual(w);
    });
  }
});

describe('hudScale (0218): the canvas HUD grows on a tablet, never on a phone', async () => {
  const { hudScale, HUD_SCALE_MAX, coachOverHud, coachClearBottom, GATE_VERDICT_BOTTOM, speedTapeX: spX } = await import('../../src/hudLayout.js');
  const { gateVerdictRect, baroRect, windPlainRect, TOUCH_DECK_H } = await import('../../src/gateVerdict.js');
  const PHONES = [[360, 800], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [844, 390], [932, 430], [667, 375], [568, 320]];

  it('is exactly 1 on every phone, both ways up (their geometry is unchanged to the pixel)', () => {
    for (const [w, h] of PHONES) expect(hudScale(w, h), `${w}x${h}`).toBe(1);
  });

  it('is 1 on a fine pointer, whatever the size (desktop 1280x720, 1920x1080)', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 1366]]) expect(hudScale(w, h, false)).toBe(1);
  });

  it('draws the iPad Air at least 1.3x and the iPad Pro 12.9 at 1.5x, both ways up', () => {
    expect(hudScale(820, 1180)).toBeGreaterThanOrEqual(1.3);
    expect(hudScale(1180, 820)).toBe(hudScale(820, 1180));
    expect(hudScale(1024, 1366)).toBe(1.5);
    expect(hudScale(1366, 1024)).toBe(1.5);
    expect(hudScale(744, 1133)).toBeGreaterThan(1.2); // iPad mini
  });

  it('rises monotonically with the short side and stops at the cap', () => {
    let last = 0;
    for (let side = 300; side <= 2000; side += 10) {
      const s = hudScale(side, side * 1.4);
      expect(s).toBeGreaterThanOrEqual(last);
      expect(s).toBeLessThanOrEqual(HUD_SCALE_MAX);
      expect(s).toBeGreaterThanOrEqual(1);
      last = s;
    }
    expect(hudScale(0, 0)).toBe(1);
    expect(hudScale(NaN, 800)).toBe(1);
  });

  it('keeps the scaled tapes and their readouts on a tablet screen, clear of the TRK box', () => {
    for (const [w, h] of [[744, 1133], [820, 1180], [1180, 820], [1024, 1366], [1366, 1024], [834, 1194]]) {
      const s = hudScale(w, h), vw = w / s, vh = h / s;
      expect(Math.min(vw, vh), 'the virtual short side is at least a phone held upright').toBeGreaterThanOrEqual(390);
      const left = (vw / 2 + spX(vw) - 60) * s, right = (vw / 2 + 130 + 64) * s;
      expect(left).toBeGreaterThanOrEqual(4);
      expect(right).toBeLessThanOrEqual(w - 4);
      // The heading box (cy - 145) is under the top bar in the virtual space: the 72 px floor never binds.
      expect(headingBoxTop(vh / 2) * s).toBeGreaterThan(BELOW_TOP_BAR);
    }
  });

  it('moves the coach card\'s band with the scaled tapes (screen px)', () => {
    const h = 1180, s = hudScale(820, h);
    expect(coachClearBottom(h, s)).toBeCloseTo(Math.max(h / 2 + GATE_VERDICT_BOTTOM * s, h / 2 + h * 0.12));
    // A card spanning the tapes' scaled top (cy - 90 s) is over the HUD; one ending above it is not.
    expect(coachOverHud(h, h / 2 - 100 * s, h / 2 - 85 * s, s)).toBe(true);
    expect(coachOverHud(h, h / 2 - 140 * s, h / 2 - 95 * s, s)).toBe(false);
    // s = 1 is the phone's rule, unchanged.
    expect(coachOverHud(844, 300, 400)).toBe(coachOverHud(844, 300, 400, 1));
  });

  it('keeps the DOM-bound floors in screen px in the gate verdict, baro and plain-wind boxes', () => {
    // The verdict goes to the sky where its foot (screen px) would meet the deck: the same answer scaled or not.
    for (const [w, h] of [[820, 1180], [1024, 1366], [744, 1133]]) {
      const s = hudScale(w, h);
      const r = gateVerdictRect(w / s, h / s, 2, {}, s);
      const footScreen = (h / s / 2 + 132) * s;
      expect(r.sky).toBe(footScreen > h - TOUCH_DECK_H - 40);
      const b = baroRect(w / s, h / s, {}, s);
      expect(b.show).toBe((b.y + b.h) * s <= h - TOUCH_DECK_H - 40);
    }
    // Sideways, the button row's 660 px is screen px: an iPad held sideways shows the box at any scale.
    expect(baroRect(1180 / 1.5, 820 / 1.5, {}, 1.5).show).toBe(true);
    // The plain words sit over the wind box where that stays under the 72 px top bar, on screen.
    // A box at virtual y 96: over it the strip starts at 70, which is 70 px on a phone (under the bar: below
    // the box instead) but 105 px on screen at 1.5 (clear of the bar: over the box).
    expect(windPlainRect({ x: 0, y: 96, w: 68, h: 50 }, {}).y).toBe(96 + 50 + 2);
    expect(windPlainRect({ x: 0, y: 96, w: 68, h: 50 }, {}, 1.5).y).toBe(96 - 26);
  });
});

describe('hudScale big (0244): the Larger HUD text option', async () => {
  const { hudScale, HUD_BIG, HUD_BIG_MIN_SIDE, speedTapeX: spX, altTapeX: alX, windBoxRect: wbox, ALT_BOX: AB, TAPE_SCALE_W: TSW } = await import('../../src/hudLayout.js');
  const { gateVerdictRect } = await import('../../src/gateVerdict.js');
  const PORTRAIT_PHONES = [[360, 640], [360, 800], [375, 667], [390, 844], [412, 915], [430, 932]];
  const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const sc = (r, s) => ({ x: r.x * s, y: r.y * s, w: r.w * s, h: r.h * s });

  it('Normal is today\'s scale, byte for byte', () => {
    for (const [w, h] of [...PORTRAIT_PHONES, [844, 390], [820, 1180], [1180, 820], [1024, 1366]]) expect(hudScale(w, h, true, false)).toBe(hudScale(w, h));
    expect(hudScale(1280, 720, false, false)).toBe(1);
  });

  it('Large grows the HUD up to 1.25x, never shrinking the virtual screen under the smallest phone it is tuned for', () => {
    expect(HUD_BIG).toBe(1.25);
    expect(hudScale(390, 844, true, true)).toBeCloseTo(390 / HUD_BIG_MIN_SIDE, 9); // ~1.22
    expect(hudScale(430, 932, true, true)).toBe(1.25);
    expect(hudScale(1280, 720, false, true)).toBe(1.25);
    expect(hudScale(820, 1180, true, true)).toBeCloseTo(hudScale(820, 1180) * 1.25, 9);
    for (const [w, h] of [...PORTRAIT_PHONES.filter(([, ph]) => ph > 640), [820, 1180], [1180, 820], [1024, 1366], [1280, 720], [1920, 1080]]) {
      const touch = !(w === 1280 || w === 1920);
      const s = hudScale(w, h, touch, true);
      expect(s, `${w}x${h}`).toBeGreaterThan(hudScale(w, h, touch));
      expect(Math.min(w, h) / s, `${w}x${h} virtual short side`).toBeGreaterThanOrEqual(HUD_BIG_MIN_SIDE - 1e-9);
    }
  });

  it('on touch the TRK box stays under the alert banners\' foot (375x667: ~1.06, device panel)', async () => {
    const { HUD_BIG_ALERT_FOOT } = await import('../../src/hudLayout.js');
    for (const [w, h] of [[360, 640], [375, 667], [390, 844], [360, 800], [820, 1180], [1180, 820], [1366, 1024]]) {
      const s = hudScale(w, h, true, true);
      if (s > hudScale(w, h)) expect((h / s / 2 - 145) * s, `${w}x${h}`).toBeGreaterThanOrEqual(HUD_BIG_ALERT_FOOT - 1e-9);
    }
    expect(hudScale(375, 667, true, true)).toBeCloseTo((333.5 - 180) / 145, 9);
    expect(hudScale(360, 640, true, true)).toBe(1); // no room: Normal
  });

  it('a phone held sideways keeps the normal HUD (its stick and throttle are sized to the tapes\' screen edges)', () => {
    for (const [w, h] of [[844, 390], [932, 430], [667, 375], [568, 320]]) expect(hudScale(w, h, true, true), `${w}x${h}`).toBe(1);
  });

  it('at 360x640, 390x844 and 1180x820 the large tapes, TRK box, wind box and gate verdict stay on screen and apart', () => {
    for (const [w, h] of [[360, 640], [390, 844], [1180, 820], [375, 667], [412, 915]]) {
      for (const big of [false, true]) {
        const s = hudScale(w, h, true, big), vw = w / s, vh = h / s, cx = vw / 2, cy = vh / 2;
        const speed = sc({ x: cx + spX(vw) - TSW, y: cy - 90, w: TSW, h: 180 }, s);
        const alt = sc({ x: cx + alX(vw), y: cy - 90, w: AB.dx + AB.w, h: 180 }, s);
        const trk = sc({ x: cx - 52, y: headingBoxTop(cy), w: 104, h: 24 }, s);
        const wind = sc(wbox(vw, vh, {}), s);
        const gate = sc(gateVerdictRect(vw, vh, 2, {}, s), s);
        const tag = `${w}x${h} big=${big}`;
        expect(speed.x, tag).toBeGreaterThanOrEqual(4);
        expect(alt.x + alt.w, tag).toBeLessThanOrEqual(w - 1);
        expect(wind.x + wind.w, tag).toBeLessThanOrEqual(w);
        expect(trk.y, tag).toBeGreaterThanOrEqual(BELOW_TOP_BAR);
        const boxes = { speed, alt, trk, wind, gate };
        const names = Object.keys(boxes);
        for (let i = 0; i < names.length; i++) {
          for (let j = i + 1; j < names.length; j++) {
            const a = names[i], b = names[j];
            if ((a === 'alt' && b === 'wind') || (a === 'speed' && b === 'gate') || (a === 'alt' && b === 'gate')) continue; // the wind box sits over the tape's top; checked below
            expect(ov(boxes[a], boxes[b]), `${tag}: ${a} vs ${b}`).toBe(false);
          }
        }
        // The wind box ends above the tape it sits over, and the verdict fits between the tapes.
        if (wind.y + wind.h <= h * 0.35 + 1) expect(wind.y + wind.h, tag).toBeLessThanOrEqual(alt.y + 1e-9);
        expect(gate.x, tag).toBeGreaterThanOrEqual(speed.x + speed.w - 1e-9);
        expect(gate.x + gate.w, tag).toBeLessThanOrEqual(alt.x + 1e-9);
      }
    }
  });
});

// Ticket 0245: the speed bug's "SPD nnn" label sits on a plate it can't lose, so it reads >= 4.5:1
// (WCAG relative luminance, invariant 7) whatever the imagery under the tape is.
import { spdLabelRect, SPD_LABEL_DY, SPD_COLOR, SPD_PLATE, speedTapeX as spdTapeX } from '../../src/hudLayout.js';
import { gateVerdictRect as gvr } from '../../src/gateVerdict.js';
describe('speed bug label plate (0245)', () => {
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const rgba = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = ([r, g, b, a], bg) => [r, g, b].map((v, i) => v * a + bg[i] * (1 - a));
  // The imagery the Scout saw it lost on (2026-12-14), and the extremes.
  const BACKDROPS = { 'white roof': [255, 255, 255], 'tan field': [210, 180, 140], 'pale concrete': [200, 200, 195], 'dark water': [20, 45, 70], black: [0, 0, 0] };

  it('reads >= 4.5:1 on its plate over white roofs, tan fields and dark water', () => {
    const plate = rgba(SPD_PLATE), fg = hex(SPD_COLOR);
    expect(SPD_COLOR).toBe('#e879f9'); // the bug's own magenta, unchanged
    for (const [name, bg] of Object.entries(BACKDROPS)) {
      expect(ratio(fg, over(plate, bg)), name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('without the plate it failed over bright imagery (the bug the ticket filed)', () => {
    const tape = [2, 6, 23, 0.3]; // drawTape's see-through strip ends above the label: this is the most it ever had
    expect(ratio(hex(SPD_COLOR), over(tape, BACKDROPS['white roof']))).toBeLessThan(4.5);
  });

  it('wraps the text at the same anchor, clear of the tape and the gate verdict at every size', () => {
    const r = spdLabelRect(64, 422, 46, {});
    expect(r).toEqual({ x: 15, y: 422 + SPD_LABEL_DY - 10, w: 51, h: 13 });
    expect(r.x + r.w - 64).toBe(2); // 2 px right of the right-aligned text's anchor
    const out = {};
    expect(spdLabelRect(0, 0, 10, out)).toBe(out); // no allocation when given a box
    for (const [w, h] of [[320, 568], [360, 640], [375, 667], [390, 844], [1280, 720], [844, 390]]) {
      const cx = w / 2, cy = h / 2, x = cx + spdTapeX(w);
      const p = spdLabelRect(x, cy, 7 * 6.7, {}); // "SPD 155": 7 glyphs of 11 px bold monospace (~6.6 px)
      expect(p.y, `${w}x${h} below the tape`).toBeGreaterThan(cy + 90);
      expect(p.x, `${w}x${h} on screen`).toBeGreaterThanOrEqual(0);
      expect(p.x, `${w}x${h} inside the tape's column`).toBeGreaterThanOrEqual(x - 60);
      const g = gvr(w, h, 2, {});
      const hit = p.x < g.x + g.w && g.x < p.x + p.w && p.y < g.y + g.h && g.y < p.y + p.h;
      expect(hit, `${w}x${h} vs gate verdict`).toBe(false);
    }
  });
});
