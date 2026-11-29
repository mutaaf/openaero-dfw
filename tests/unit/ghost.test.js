// Ticket 0230: the ghost of your best landing (src/ghost.js).
import { describe, it, expect } from 'vitest';
import {
  fadeOpacity, FADE_NEAR_M, FADE_FAR_M, GHOST_OPACITY, trackOf, trackSeconds, ghostAt, heightAtAlong, timeAtAlong, deltaFt, chipText, ghostChipRect, ghostShown, ghostOn,
  loadGhostPref, saveGhostPref, createGhost, PREFS_KEY, START_SLACK_M,
  CHIP_TAPE_TOP, CHIP_SCALE_W, CHIP_BELOW_TOP_BAR,
} from '../../src/ghost.js';
import { PREFS_KEY as PREFS_KEY_BOOT, savePrefs, loadPrefs } from '../../src/prefs.js';
import { TAPE_TOP, TAPE_SCALE_W, BELOW_TOP_BAR, speedTapeX, headingBoxTop, hudScale } from '../../src/hudLayout.js';
import { approachGeometry } from '../../src/airports.js';
import { TRACK_KEY, recordBestTrack } from '../../src/bestTrack.js';
import { FT_TO_M } from '../../src/constants.js';

const mem = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};
// A 3° final at 60 m/s, a point a second: 600 m out to the touchdown 300 m past the threshold, 2 m right.
const PACK = { v: 1, dt: 1, pts: [], end: 'KADS_16' };
for (let t = 0; t <= 15; t++) {
  const z = -600 + 60 * t;
  PACK.pts.push([2, Math.round(Math.max(0, (300 - z) * Math.tan(3 * Math.PI / 180))), z]);
}
const END = { id: 'KADS_16', hdgT: 155, thrX: 1200, thrY: 30, thrZ: -900 };

describe('track maths', () => {
  const tr = trackOf(PACK);
  it('reads a stored pack, and nothing else', () => {
    expect(tr.pts).toHaveLength(16);
    expect(tr.end).toBe('KADS_16');
    expect(trackSeconds(tr)).toBe(15);
    for (const bad of [null, {}, { dt: 1, pts: [[0, 0, 0]] }, { dt: 0, pts: PACK.pts }, { dt: 1, pts: [[0, 0], [1, 1]] }, { dt: 1, pts: [[0, 0, NaN], [1, 1, 1]] }]) {
      expect(trackOf(bad)).toBe(null);
    }
  });
  it('the ghost at time t is the recording interpolated, null outside it', () => {
    expect(ghostAt(tr, 0)).toEqual({ x: 2, y: PACK.pts[0][1], z: -600 });
    const p = ghostAt(tr, 2.5);
    expect(p.z).toBeCloseTo(-450, 6);
    expect(p.y).toBeCloseTo((PACK.pts[2][1] + PACK.pts[3][1]) / 2, 6);
    expect(ghostAt(tr, 15).z).toBe(300); // the touchdown
    expect(ghostAt(tr, -0.1)).toBe(null);
    expect(ghostAt(tr, 15.1)).toBe(null);
  });
  it('its height at your distance from the threshold; null where it never was', () => {
    expect(heightAtAlong(tr, -600)).toBe(PACK.pts[0][1]);
    expect(heightAtAlong(tr, -570)).toBeCloseTo((PACK.pts[0][1] + PACK.pts[1][1]) / 2, 6);
    expect(heightAtAlong(tr, -601)).toBe(null);
    expect(heightAtAlong(tr, 301)).toBe(null);
  });
  it('when it was at a distance from the threshold', () => {
    expect(timeAtAlong(tr, -600)).toBe(0);
    expect(timeAtAlong(tr, -450)).toBeCloseTo(2.5, 9);
    expect(timeAtAlong(tr, 300)).toBe(15);
    expect(timeAtAlong(tr, -601)).toBe(null);
    expect(timeAtAlong(tr, 301)).toBe(null);
  });
  it('the sign: above the ghost reads +, below reads −', () => {
    const h = heightAtAlong(tr, -300);
    expect(deltaFt(tr, -300, h + 10 * FT_TO_M)).toBeCloseTo(10, 6);
    expect(deltaFt(tr, -300, h - 25 * FT_TO_M)).toBeCloseTo(-25, 6);
    expect(chipText(deltaFt(tr, -300, h + 10 * FT_TO_M), 'pilot')).toBe('+10 ft');
    expect(chipText(deltaFt(tr, -300, h - 25 * FT_TO_M), 'pilot')).toBe('−25 ft');
    expect(chipText(2.4, 'pilot')).toBe('0 ft'); // 5 ft steps
    expect(chipText(-13, 'pilot')).toBe('−15 ft');
    expect(chipText(null, 'pilot')).toBe(null);
  });
  it('Learner reads the feet in words, Kid words alone', () => {
    expect(chipText(34.4, 'learner')).toBe('35 ABOVE');
    expect(chipText(-12, 'learner')).toBe('10 BELOW');
    expect(chipText(0.2, 'learner')).toBe('WITH IT');
    expect(chipText(5000, 'pilot')).toBe('+995 ft');
    expect(chipText(40, 'kid')).toBe('ABOVE IT');
    expect(chipText(-40, 'kid')).toBe('BELOW IT');
    expect(chipText(8, 'kid')).toBe('WITH IT');
  });
});

describe('the HUD chip (hudLayout.js geometry)', () => {
  it('uses hudLayout.js numbers (copied: a lazy import of them would grow the boot chunk)', () => {
    expect(CHIP_TAPE_TOP).toBe(TAPE_TOP);
    expect(CHIP_SCALE_W).toBe(TAPE_SCALE_W);
    expect(CHIP_BELOW_TOP_BAR).toBe(BELOW_TOP_BAR);
    expect(PREFS_KEY).toBe(PREFS_KEY_BOOT);
  });
  // main.js renderHud: virtual w x h = screen / s, the speed tape's inner edge cx + speedTapeX(w).
  const at = (W, H, touch = true) => {
    const s = hudScale(W, H, touch), w = W / s, h = H / s, cx = w / 2, cy = h / 2;
    return { s, w, h, cx, cy, r: ghostChipRect(cx + speedTapeX(w), cy, s) };
  };
  for (const [W, H, touch] of [[390, 844], [375, 667], [360, 780], [844, 390], [932, 430], [1280, 720, false], [820, 1180], [1180, 820]]) {
    it(`${W}x${H}: in the sky over the speed tape, clear of the horizon, the heading box and the screen edge`, () => {
      const { w, cx, cy, r } = at(W, H, touch);
      expect(r.show).toBe(true);
      expect(r.y + r.h).toBeLessThanOrEqual(cy + TAPE_TOP - 4); // over the tape's top, never on it
      expect(r.y + r.h).toBeLessThan(cy - 90); // the level horizon is at cy
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(cx + speedTapeX(w) + 0.5); // in the tape's column
      expect(r.x + r.w).toBeLessThan(cx - 40); // the heading box is cx ± 40
      if (r.y + r.h > headingBoxTop(cy)) expect(r.x + r.w).toBeLessThan(cx - 40);
    });
  }
  it('left out where it would be under the top bar (a phone held sideways under ~380 px tall)', () => {
    expect(at(568, 320).r.show).toBe(false);
    expect(at(640, 360).r.show).toBe(false);
  });
});

describe('the switch (openaero_prefs_v1.ghost)', () => {
  it('on unless chosen; off for Kid', () => {
    expect(ghostOn(null, 'pilot')).toBe(true);
    expect(ghostOn(null, 'learner')).toBe(true);
    expect(ghostOn(null, 'kid')).toBe(false);
    expect(ghostOn(true, 'kid')).toBe(true);
    expect(ghostOn(false, 'pilot')).toBe(false);
  });
  it('is written into the prefs record, keeping the rest, and main.js savePrefs keeps it', () => {
    const st = mem();
    savePrefs(() => st, { sound: false, camera: 2, mission: 'kads_16_final', tilt: true }, 5);
    saveGhostPref(st, false, 6);
    expect(JSON.parse(st.getItem(PREFS_KEY))).toEqual({ v: 1, sound: false, camera: 2, mission: 'kads_16_final', tilt: true, ghost: false, at: 6 });
    savePrefs(() => st, { sound: true, camera: 1, mission: 'kads_16_final', tilt: false }, 7);
    expect(loadGhostPref(st)).toBe(false);
    expect(loadPrefs(() => st, ['kads_16_final'], 6)).toEqual({ sound: true, camera: 1, mission: 'kads_16_final', tilt: false });
    saveGhostPref(st, true);
    expect(loadGhostPref(st)).toBe(true);
  });
  it('never throws on junk or blocked storage', () => {
    expect(loadGhostPref(mem({ [PREFS_KEY]: '{oops' }))).toBe(null);
    expect(loadGhostPref({ getItem: () => { throw new Error('blocked'); } })).toBe(null);
    expect(() => saveGhostPref({ getItem: () => null, setItem: () => { throw new Error('full'); } }, true)).not.toThrow();
    const st = mem({ [PREFS_KEY]: 'junk' });
    saveGhostPref(st, true, 1);
    expect(JSON.parse(st.getItem(PREFS_KEY))).toEqual({ v: 1, ghost: true, at: 1 });
    savePrefs(() => mem({ [PREFS_KEY]: '{oops' }), { sound: true, camera: 0, mission: null }); // no throw
  });
});

describe('when it is drawn', () => {
  const base = { on: true, track: {}, live: true, skipped: false, landed: false, started: true, done: false };
  it('only switched on, live (not behind a menu, paused or in the replay), started, before either touchdown', () => {
    expect(ghostShown(base)).toBe(true);
    for (const k of ['on', 'track', 'live', 'started']) expect(ghostShown({ ...base, [k]: k === 'track' ? null : false })).toBe(false);
    for (const k of ['skipped', 'landed']) expect(ghostShown({ ...base, [k]: true })).toBe(false);
    expect(ghostShown({ ...base, done: true })).toBe(true); // landed first: it waits on its touchdown point
  });
});

// The controller, headless: a scene that only collects, a sim flown down the track's own line.
function rig({ pack = PACK, assist = 'pilot', pref, startZ = -900, kind = 'final', end = END } = {}) {
  const st = mem();
  recordBestTrack(st, assist === 'pilot' ? 'kads_16_final' : `kads_16_final@${assist}`, pack, 1, pack.end);
  if (pref !== undefined) saveGhostPref(st, pref);
  const scene = { kids: [], add(o) { this.kids.push(o); }, remove(o) { this.kids = this.kids.filter((k) => k !== o); } };
  const sim = { missionKey: 'kads_16_final', assist, loadedMission: { kind, distNm: -startZ / 1852 }, activeEnd: end, pos: { x: 0, y: 0, z: 0 }, simTime: 0, onGround: false, spec: { wingSpanM: 11 } };
  let live = true;
  const g = createGhost(scene, sim, () => live, { getElementById: () => null }, () => st);
  const d = { x: Math.sin(END.hdgT * Math.PI / 180), z: -Math.cos(END.hdgT * Math.PI / 180) };
  // Put the airplane at runway metres (x across, y up, z past the threshold).
  const at = (x, y, z) => { sim.pos.x = END.thrX + z * d.x - x * d.z; sim.pos.z = END.thrZ + z * d.z + x * d.x; sim.pos.y = END.thrY + y; };
  at(0, 100, startZ);
  return { g, sim, scene, at, setLive: (v) => { live = v; }, st };
}

describe('createGhost (headless)', () => {
  it('waits for your distance to reach its first point, then flies the track at its own speed within 2 m', () => {
    const { g, sim, at } = rig();
    g.update();
    expect(g.debug()).toMatchObject({ hasTrack: true, on: true, seenBefore: true, started: false, shown: false, chip: null });
    at(0, 40, -600); sim.simTime = 10;
    g.update();
    expect(g.debug().started).toBe(true);
    for (const t of [0.5, 3.25, 7, 14.9]) {
      sim.simTime = 10 + t;
      const want = ghostAt(trackOf(PACK), t);
      at(0, want.y + 13, -600 + 60 * t); // 13 m over it at the same distance
      g.update();
      const dbg = g.debug();
      expect(dbg.shown).toBe(true);
      expect(dbg.meshVisible).toBe(false); // at your own distance it is under you: faded out
      const geo = approachGeometry(END, dbg.pos); // back into runway metres from the mesh's world position
      expect(Math.abs(geo.crossM - want.x)).toBeLessThan(2);
      expect(Math.abs(-geo.distM - want.z)).toBeLessThan(2);
      expect(Math.abs(dbg.pos.y - END.thrY - want.y)).toBeLessThan(2);
    }
    sim.simTime = 10 + 15.5; // the ghost has landed: it waits on its touchdown point while you are still flying
    at(0, 20, -100);
    g.update();
    expect(g.debug()).toMatchObject({ done: true, shown: true, meshVisible: true, opacity: GHOST_OPACITY });
    expect(Math.abs(-approachGeometry(END, g.debug().pos).distM - 300)).toBeLessThan(2);
    sim.simTime = 30;
    g.update();
    expect(g.debug().t).toBe(15);
  });

  it('taking over past its first point (the sim flew on behind the start screen): it is where it was at your distance', () => {
    const { g, sim, at, setLive } = rig();
    setLive(false); // the start screen
    g.update();
    at(0, 30, -450); sim.simTime = 7.5;
    g.update();
    expect(g.debug()).toMatchObject({ started: false, skipped: false });
    setLive(true); // Fly
    g.update();
    expect(g.debug()).toMatchObject({ started: true, shown: true });
    expect(g.debug().t).toBeCloseTo(2.5, 6);
    expect(g.debug().rel.z).toBeCloseTo(-450, 6);
    at(0, 30, 400); // past its touchdown before ever flying: nothing to race
    const r = rig();
    r.setLive(false); r.g.update(); r.at(0, 0.5, 400); r.setLive(true); r.g.update();
    expect(r.g.debug()).toMatchObject({ skipped: true, shown: false });
  });

  it('fades out near you (it would fill the windscreen), full from FADE_FAR_M', () => {
    expect(fadeOpacity(0)).toBe(0);
    expect(fadeOpacity(FADE_NEAR_M)).toBe(0);
    expect(fadeOpacity((FADE_NEAR_M + FADE_FAR_M) / 2)).toBeCloseTo(GHOST_OPACITY / 2, 9);
    expect(fadeOpacity(FADE_FAR_M)).toBe(GHOST_OPACITY);
    expect(fadeOpacity(5000)).toBe(GHOST_OPACITY);
  });

  it('the chip: + above the ghost at your distance, − below', () => {
    const { g, sim, at } = rig();
    g.update();
    const h = heightAtAlong(trackOf(PACK), -300);
    at(0, h + 20 * FT_TO_M, -300); sim.simTime = 1;
    g.update();
    expect(g.debug().chip).toBe('+20 ft');
    at(0, h - 15 * FT_TO_M, -300);
    g.update();
    expect(g.debug().chip).toBe('−15 ft');
  });

  it('no ghost for a mission that spawns past its first point, with no pack, switched off, on another runway end, or not a final', () => {
    let r = rig({ startZ: -600 + START_SLACK_M + 50 });
    r.g.update();
    expect(r.g.debug()).toMatchObject({ skipped: true, shown: false, chip: null });
    r = rig({ pref: false });
    r.g.update(); r.at(0, 30, -500); r.g.update();
    expect(r.g.debug()).toMatchObject({ on: false, shown: false, chip: null });
    r = rig({ end: { ...END, id: 'KADS_34' } });
    r.g.update();
    expect(r.g.debug().hasTrack).toBe(false);
    r = rig({ kind: 'takeoff' });
    r.g.update();
    expect(r.g.debug().hasTrack).toBe(false);
    r = rig({ assist: 'kid' }); // stored under @kid, off by default for Kid
    r.g.update();
    expect(r.g.debug()).toMatchObject({ hasTrack: true, on: false });
  });

  it('hidden in the replay, behind a menu, and from your touchdown on; a new flight starts over', () => {
    const r = rig();
    r.g.update(); r.at(0, 30, -500); r.sim.simTime = 1; r.g.update();
    expect(r.g.debug().shown).toBe(true);
    r.g.update(true); // replaying
    expect(r.g.debug()).toMatchObject({ shown: false, meshVisible: false, chip: null });
    r.setLive(false);
    r.g.update();
    expect(r.g.debug().shown).toBe(false);
    r.setLive(true);
    r.g.update();
    expect(r.g.debug().shown).toBe(true);
    r.sim.onGround = true;
    r.g.update();
    expect(r.g.debug()).toMatchObject({ landed: true, shown: false, chip: null });
    r.sim.onGround = false;
    r.g.update();
    expect(r.g.debug().shown).toBe(false); // still over until the next flight
    r.g.reset(); r.at(0, 100, -900); r.g.update();
    expect(r.g.debug()).toMatchObject({ landed: false, started: false, seenBefore: true });
  });

  it('the crosswind challenge finds its best under its runway end (main.js crosswind_today:<end id>)', () => {
    const st = mem();
    recordBestTrack(st, 'crosswind_today:KADS_16', PACK, 1, 'KADS_16');
    const sim = { missionKey: 'crosswind_today', assist: 'pilot', loadedMission: { kind: 'final', distNm: 3 }, activeEnd: END, pos: { x: END.thrX, y: 100, z: END.thrZ }, simTime: 0, onGround: false, spec: {} };
    const g = createGhost({ add() {}, remove() {} }, sim, () => true, { getElementById: () => null }, () => st);
    g.update();
    expect(g.debug().hasTrack).toBe(true);
  });

  it('a menu opened before its first point and closed past it: the ghost is where it was at your distance, not behind you', () => {
    const { g, sim, at, setLive } = rig();
    g.update(); // live, before it: seen
    setLive(false); at(0, 30, -450); sim.simTime = 7.5; g.update();
    setLive(true); g.update();
    expect(g.debug().t).toBeCloseTo(2.5, 6);
  });

  it('an old track with no runway end recorded still flies (0229 records have none)', () => {
    const { end, ...old } = PACK;
    const st = mem({ [TRACK_KEY]: JSON.stringify({ v: 1, tracks: { kads_16_final: { ...old, at: 1 } } }) });
    const sim = { missionKey: 'kads_16_final', assist: 'pilot', loadedMission: { kind: 'final' }, activeEnd: END, pos: { x: END.thrX, y: 100, z: END.thrZ }, simTime: 0, onGround: false, spec: {} };
    const g = createGhost({ add() {}, remove() {} }, sim, () => true, { getElementById: () => null }, () => st);
    g.update();
    expect(g.debug().hasTrack).toBe(true);
  });
});
