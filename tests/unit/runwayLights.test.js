import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { layoutRunwayLights, LIGHT, tdzLastBarFt, REIL_PHASE, BEACON_FPM, BEACON_CLEAR_M, beaconLight, beaconSpot, beaconOn, gapToRunway } from '../../src/runwayLights.js';
import { RUNWAYS_GEOM, RUNWAY_ENDS, runwayEndById, runwayEnd, courseVector } from '../../src/airports.js';

const FT = 0.3048;
const lights = layoutRunwayLights(RUNWAYS_GEOM, runwayEndById);
// Distance before the threshold along the approach (positive = out on final), and offset.
function onApproach(end, L) {
  const c = courseVector(end.hdgT);
  const dx = L.x - end.thrX, dz = L.z - end.thrZ;
  return { before: -(dx * c.x + dz * c.z), cross: dx * c.z - dz * c.x };
}

describe('runway lights (ticket 0011)', () => {
  const e35c = runwayEnd('KDFW', '35C');
  const final35c = lights.map((L) => ({ L, ...onApproach(e35c, L) })).filter((p) => Math.abs(p.cross) < 25);

  it('lights KDFW 35C with a 2,400 ft approach system on the extended centreline', () => {
    const appr = final35c.filter((p) => p.L.kind === LIGHT.approach && p.before > 0);
    expect(Math.max(...appr.map((p) => p.before))).toBeCloseTo(2400 * FT, 0);
    expect(appr.every((p) => p.L.dirX * courseVector(e35c.hdgT).x + p.L.dirZ * courseVector(e35c.hdgT).z < -0.99)).toBe(true);
  });

  it('runs the flashers outside-in towards the threshold', () => {
    const fl = final35c.filter((p) => p.L.kind === LIGHT.flasher && p.before > 0).sort((a, b) => b.before - a.before);
    expect(fl.length).toBeGreaterThan(8);
    for (let i = 1; i < fl.length; i++) expect(fl[i].L.phase).toBeGreaterThan(fl[i - 1].L.phase);
  });

  it('puts a green threshold bar across the full width, facing the approach', () => {
    const green = final35c.filter((p) => p.L.kind === LIGHT.threshold && Math.abs(p.before) < 1);
    expect(green.length).toBeGreaterThanOrEqual(6);
    expect(Math.max(...green.map((p) => Math.abs(p.cross)))).toBeCloseTo(e35c.widthM / 2, 0);
  });

  it('edges every runway at about 200 ft spacing', () => {
    const edges = lights.filter((L) => L.kind === LIGHT.edge).length;
    const expected = RUNWAYS_GEOM.reduce((n, r) => n + 2 * (Math.round(r.lengthM / (200 * FT)) + 1), 0);
    expect(edges).toBe(expected);
  });

  it('gives the short GA fields a MALSR, not an ALSF', () => {
    // KFTW 16 (MALSR in its FAA record, 0247: 35, used here before, has no approach lights).
    const e = runwayEnd('KFTW', '16');
    const far = lights.filter((L) => L.kind === LIGHT.approach).map((L) => onApproach(e, L))
      .filter((p) => Math.abs(p.cross) < 10 && p.before > 0 && p.before < 1000);
    expect(Math.max(...far.map((p) => p.before))).toBeCloseTo(1400 * FT, 0);
  });
});

// Ticket 0234: the centreline's colour code and the touchdown zone's light bars (AIM 2-1-5;
// AC 150/5340-30J 3.3.1.2, 3.3.2 and Fig. A-35).
describe('centreline colour code and touchdown zone lights (ticket 0234)', () => {
  const CENTRE = [LIGHT.centre, LIGHT.centreRed];
  // Along the runway from end `from`'s physical end towards the other end, and across it.
  const along = (from, L) => {
    const c = courseVector(from.hdgT);
    const dx = L.x - from.endX, dz = L.z - from.endZ;
    return { s: dx * c.x + dz * c.z, cross: dx * c.z - dz * c.x };
  };
  // What a pilot rolling down `land` sees: lights shining back at them (dir against the
  // landing course) or omnidirectional, on the centreline, sorted by distance to the far end.
  function centrelineSeenLanding(ls, land, far, lengthM) {
    const c = courseVector(land.hdgT);
    return ls.filter((L) => CENTRE.includes(L.kind))
      .filter((L) => (L.dirX === 0 && L.dirZ === 0) || L.dirX * c.x + L.dirZ * c.z < -0.99)
      .map((L) => ({ L, toEnd: lengthM - along(land, L).s, cross: along(land, L).cross }))
      // The centreline runs down the first end's published heading, a few metres off the far end's.
      .filter((p) => Math.abs(p.cross) < 5 && p.toEnd > 0 && p.toEnd < lengthM)
      .sort((a, b) => b.toEnd - a.toEnd);
  }

  for (const [land, far] of [['35C', '17C'], ['17C', '35C']]) {
    it(`KDFW ${land}: white, then red/white from 3,000 ft to go, then red for the last 1,000 ft`, () => {
      const e = runwayEnd('KDFW', land), o = runwayEnd('KDFW', far);
      const rw = RUNWAYS_GEOM.find((r) => r.ends.includes(e.id));
      const seen = centrelineSeenLanding(lights, e, o, rw.lengthM);
      // One light every 50 ft, each seen exactly once from this direction.
      expect(seen.length).toBe(Math.floor((rw.lengthM - 25 * FT) / (50 * FT)) + 1);
      for (const p of seen) {
        if (p.toEnd > 3000 * FT) expect(p.L.kind, `${(p.toEnd / FT).toFixed(0)} ft to go`).toBe(LIGHT.centre);
        else if (p.toEnd <= 1000 * FT) expect(p.L.kind, `${(p.toEnd / FT).toFixed(0)} ft to go`).toBe(LIGHT.centreRed);
      }
      const mid = seen.filter((p) => p.toEnd <= 3000 * FT && p.toEnd > 1000 * FT);
      expect(mid.length).toBe(40);
      expect(mid[0].L.kind).toBe(LIGHT.centreRed); // AC 3.3.1.2: "starting with red"
      for (let i = 1; i < mid.length; i++) expect(mid[i].L.kind).not.toBe(mid[i - 1].L.kind);
    });
  }

  it('the colour belongs to the direction: the same fixture is white seen from the other end', () => {
    const e = runwayEnd('KDFW', '35C');
    const red = lights.filter((L) => L.kind === LIGHT.centreRed && L.airport === 'KDFW');
    expect(red.length).toBeGreaterThan(0);
    expect(red.every((L) => L.dirX !== 0 || L.dirZ !== 0)).toBe(true); // never omnidirectional unless both sides agree
    // A red light near 17C's end, shining at a 35C rollout, has a white twin shining the other way.
    const c = courseVector(e.hdgT);
    const r0 = red.find((L) => L.dirX * c.x + L.dirZ * c.z < -0.99 && Math.abs(along(e, L).cross) < 5);
    const twin = lights.find((L) => L !== r0 && Math.hypot(L.x - r0.x, L.z - r0.z) < 0.01 && CENTRE.includes(L.kind));
    expect(twin.kind).toBe(LIGHT.centre);
    expect(twin.dirX * c.x + twin.dirZ * c.z).toBeGreaterThan(0.99);
  });

  // A synthetic runway along true north, its thresholds at its physical ends.
  function synthetic(lengthFt) {
    const lengthM = lengthFt * FT;
    const endA = { id: 'T_36', hdgT: 0, endX: 0, endZ: 0, thrX: 0, thrZ: 0 };
    const cA = courseVector(0);
    const endB = { id: 'T_18', hdgT: 180, endX: cA.x * lengthM, endZ: cA.z * lengthM, thrX: cA.x * lengthM, thrZ: cA.z * lengthM };
    const byId = { T_36: endA, T_18: endB };
    const rw = { airport: 'TEST', ends: ['T_36', 'T_18'], widthM: 150 * FT, lengthM, ax: 0, az: 0, bx: endB.endX, bz: endB.endZ };
    return { ls: layoutRunwayLights([rw], (id) => byId[id]), endA, endB, lengthM };
  }

  function tdzBars(ls, end) {
    const c = courseVector(end.hdgT);
    const bars = new Map();
    for (const L of ls.filter((L) => L.kind === LIGHT.tdz)) {
      const dx = L.x - end.thrX, dz = L.z - end.thrZ;
      const s = dx * c.x + dz * c.z, cross = dx * c.z - dz * c.x;
      if (!(L.dirX * c.x + L.dirZ * c.z < -0.99) || Math.abs(cross) > 15) continue; // this runway's, facing its approach
      const k = Math.round(s / (100 * FT));
      (bars.get(k) ?? bars.set(k, []).get(k)).push({ s, cross });
    }
    return [...bars.entries()].sort((a, b) => a[0] - b[0]);
  }

  it('KDFW 35C: touchdown zone bars every 100 ft from 100 ft to 3,000 ft past the threshold, facing the approach', () => {
    const e = runwayEnd('KDFW', '35C');
    const bars = tdzBars(lights, e);
    expect(bars.map(([k]) => k)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    for (const [k, ls] of bars) {
      expect(ls.length).toBe(6); // two bars of three
      for (const p of ls) expect(p.s).toBeCloseTo(k * 100 * FT, 1); // measured down the published heading, laid down the surveyed line
      const mid = ls.reduce((t, p) => t + p.cross, 0) / ls.length; // the bar pair's own axis
      const offs = ls.map((p) => Math.abs(p.cross - mid) / FT).sort((a, b) => a - b);
      expect(offs[0]).toBeCloseTo(18, 1); // inner lights 36 ft apart (Fig. A-35)
      expect(offs[5]).toBeCloseTo(28, 1); // three lights 5 ft apart
      expect(ls.filter((p) => p.cross > mid).length).toBe(3);
    }
  });

  it('every runway with a centreline has touchdown zone bars on both ends, and no other runway has any', () => {
    for (const r of RUNWAYS_GEOM) {
      const hasCl = lights.some((L) => L.airport === r.airport && CENTRE.includes(L.kind) && onRunway(r, L));
      for (const id of r.ends) {
        const n = tdzBars(lights, runwayEndById(id)).length;
        expect(n, `${id}`).toBe(hasCl ? 30 : 0);
      }
    }
  });

  it('a runway under 6,000 ft stops its touchdown zone at half its length; its centreline still counts from the far end', () => {
    // The centreline rule (> 2,300 m) leaves no real short runway with these lights: a synthetic
    // 7,600 ft runway (3,000 ft cap) and the half-length rule checked on the layout's own cut-off.
    const long = synthetic(7600);
    expect(tdzBars(long.ls, long.endA).at(-1)[0]).toBe(30);
    expect(tdzBars(long.ls, long.endB).at(-1)[0]).toBe(30);
    const seen = centrelineSeenLanding(long.ls, long.endA, long.endB, long.lengthM);
    expect(seen.filter((p) => p.L.kind === LIGHT.centreRed && p.toEnd > 3000 * FT)).toEqual([]);
    expect(seen.filter((p) => p.toEnd <= 1000 * FT).every((p) => p.L.kind === LIGHT.centreRed)).toBe(true);
    expect(tdzLastBarFt(5000)).toBe(2500);
    expect(tdzLastBarFt(5950)).toBe(2900);
    expect(tdzLastBarFt(6000)).toBe(3000);
    expect(tdzLastBarFt(11000)).toBe(3000);
  });

  it('the centreline runs down the middle of every end\'s touchdown zone bars (the surveyed line, not one end\'s heading)', () => {
    for (const r of RUNWAYS_GEOM) {
      for (const id of r.ends) {
        const end = runwayEndById(id);
        const c = courseVector(end.hdgT);
        const tdz = lights.filter((L) => L.kind === LIGHT.tdz && L.dirX * c.x + L.dirZ * c.z < -0.99)
          .filter((L) => { const dx = L.x - end.thrX, dz = L.z - end.thrZ; return Math.abs(dx * c.z - dz * c.x) < 30 && dx * c.x + dz * c.z > 0 && dx * c.x + dz * c.z < 950; });
        if (!tdz.length) continue;
        // Each bar pair's midpoint is on the runway's axis there; the nearest centreline light is on it too.
        const byBar = new Map();
        for (const L of tdz) { const k = Math.round(((L.x - end.thrX) * c.x + (L.z - end.thrZ) * c.z) / (100 * FT)); (byBar.get(k) ?? byBar.set(k, []).get(k)).push(L); }
        for (const [k, bar] of byBar) {
          const mx = bar.reduce((t, L) => t + L.x, 0) / bar.length, mz = bar.reduce((t, L) => t + L.z, 0) / bar.length;
          const near = Math.min(...lights.filter((L) => CENTRE.includes(L.kind) && L.airport === r.airport)
            .map((L) => { const dx = L.x - mx, dz = L.z - mz; return Math.abs(dx * c.z - dz * c.x) + (Math.abs(dx * c.x + dz * c.z) < 8 ? 0 : 1e9); }));
          expect(near, `${id} bar ${k}`).toBeLessThan(1);
        }
      }
    }
  });

  function onRunway(r, L) {
    const dx = L.x - r.ax, dz = L.z - r.az;
    const c = courseVector(runwayEndById(r.ends[0]).hdgT);
    const s = dx * c.x + dz * c.z, cross = dx * c.z - dz * c.x;
    return Math.abs(cross) < 5 && s > 0 && s < r.lengthM;
  }
});

// Ticket 0247: each end's approach lighting is the FAA 5010 record's (airports.js `als`, AirNav, effective
// 2026-11-26), not a guess by runway size: ALSF-2 2,400 ft with flashers from 1,100 ft out, MALSR 1,400 ft
// of bars and its RAIL flashers 1,600-2,400 ft, MALS the bars alone, REIL a pair of synchronized flashers
// beside the threshold (AIM 2-1-3), none nothing before the threshold bar.
describe('approach lighting per real runway end (ticket 0247)', () => {
  const RECORD = {
    KDFW_18L: 'MALSR', KDFW_36R: 'MALSR', KDFW_17C: 'ALSF2', KDFW_35C: 'ALSF2', KDFW_17R: 'MALSR', KDFW_35L: 'MALSR',
    KDFW_18R: 'ALSF2', KDFW_36L: 'ALSF2', KDFW_13R: 'MALSR', KDFW_31L: 'REIL', KDFW_13L: 'REIL', KDFW_31R: 'MALSR',
    KDFW_17L: 'ALSF2', KDFW_35R: 'ALSF2',
    KDAL_13R: 'none', KDAL_31L: 'MALSR', KDAL_13L: 'MALSR', KDAL_31R: 'MALSR',
    KAFW_16R: 'REIL', KAFW_34L: 'REIL', KAFW_16L: 'ALSF2', KAFW_34R: 'MALSR',
    KADS_16: 'MALSR', KADS_34: 'REIL',
    KFTW_16: 'MALSR', KFTW_34: 'MALS', KFTW_17: 'none', KFTW_35: 'none',
    KGKY_16: 'REIL', KGKY_34: 'MALSR',
  };
  // [steady approach lights, flashers] per type: bars of five every 100 ft plus the 1,000 ft crossbar's 20.
  const COUNT = { ALSF2: [24 * 5 + 20, 14], MALSR: [14 * 5 + 20, 9], MALS: [14 * 5 + 20, 0], REIL: [0, 2], none: [0, 0] };
  const ofEnd = (id) => lights.filter((L) => L.end === id);

  it('every runway end carries the type its FAA record gives', () => {
    expect(RUNWAY_ENDS.length).toBe(30);
    for (const e of RUNWAY_ENDS) expect(e.als, e.id).toBe(RECORD[e.id]);
  });

  it('each end gets exactly its type\'s lights, and they reach as far as the type does', () => {
    for (const e of RUNWAY_ENDS) {
      const ls = ofEnd(e.id);
      const [bars, flash] = COUNT[e.als];
      expect(ls.filter((L) => L.kind === LIGHT.approach).length, e.id).toBe(bars);
      expect(ls.filter((L) => L.kind === LIGHT.flasher).length, e.id).toBe(flash);
      const far = Math.max(0, ...ls.map((L) => onApproach(e, L).before));
      const reach = { ALSF2: 2400, MALSR: 2400, MALS: 1400, REIL: 0, none: 0 }[e.als] * FT;
      expect(far, e.id).toBeCloseTo(reach, 0);
    }
  });

  it('a REIL is two flashers abeam the threshold, ~40 ft outside the edges, firing together, facing the approach', () => {
    for (const e of RUNWAY_ENDS.filter((x) => x.als === 'REIL')) {
      const c = courseVector(e.hdgT);
      const f = ofEnd(e.id).map((L) => ({ L, ...onApproach(e, L) }));
      expect(f.length, e.id).toBe(2);
      expect(f.map((p) => Math.sign(p.cross)).sort()).toEqual([-1, 1]);
      for (const p of f) {
        expect(Math.abs(p.before), e.id).toBeLessThan(0.5);
        expect(Math.abs(p.cross) - e.widthM / 2, e.id).toBeCloseTo(40 * FT, 0);
        expect(p.L.phase).toBe(REIL_PHASE); // both the same: they fire together, low beside the threshold (not on a mast)
        expect(p.L.dirX * c.x + p.L.dirZ * c.z).toBeLessThan(-0.99);
      }
    }
  });

  it('an end with none has nothing lit out on its approach beyond the pavement', () => {
    // 13R's threshold is displaced 490 ft: the edge lights down that pavement are the runway's, not an approach system.
    const e = runwayEnd('KDAL', '13R');
    expect(ofEnd(e.id)).toEqual([]);
    const out = lights.filter((L) => L.airport === 'KDAL').map((L) => onApproach(e, L))
      .filter((p) => p.before > e.displacedM + 5 && Math.abs(p.cross) < 30);
    expect(out).toEqual([]);
  });
});

// 0247 device panel: the flasher pulse as the shader computes it, sampled by a frame-locked clock. A phase-0 lamp
// fired from one side only and a 30 fps frame could miss it on every cycle; a REIL pair alone must always be seen.
describe('the flashers are caught by a 30 fps frame (0247)', () => {
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const pulse = (time, phase) => {
    const t = (time * 2) % 1;
    let d = Math.abs(t - Math.abs(phase) * 0.95); d = Math.min(d, 1 - d);
    return 1 - smooth(0, phase < 0 ? 0.12 : 0.05, d);
  };
  it('a REIL peaks over 0.5 at 30 fps whatever the clock\'s offset; the shader carries the same math', () => {
    for (let off = 0; off < 1 / 30; off += 0.0005) {
      let peak = 0;
      for (let f = 0; f < 30; f++) peak = Math.max(peak, pulse(off + f / 30, REIL_PHASE));
      expect(peak, `offset ${off}`).toBeGreaterThan(0.5);
    }
    const src = readFileSync(new URL('../../src/runwayLights.js', import.meta.url), 'utf8');
    expect(src).toContain('d = min(d, 1.0 - d);');
    expect(src).toContain('smoothstep(0.0, aPhase < 0.0 ? 0.12 : 0.05, d)');
  });
});

// Ticket 0251: AIM 2-1-9, a lighted land airport's beacon flashes white and green alternately, 24 to 30 flashes a
// minute; the FAA 5010 record lists one (white-green, sunset to sunrise) at each of the six fields.
describe('the airport beacon (ticket 0251)', () => {
  const beacons = lights.filter((L) => L.kind === LIGHT.beacon);
  const airports = [...new Set(RUNWAYS_GEOM.map((r) => r.airport))].sort();

  it('every airport has exactly one beacon, omnidirectional, in its runways\' box and clear of every runway', () => {
    expect(airports).toEqual(['KADS', 'KAFW', 'KDAL', 'KDFW', 'KFTW', 'KGKY']);
    expect(beacons.map((L) => L.airport).sort()).toEqual(airports);
    for (const b of beacons) {
      expect([b.dirX, b.dirZ, b.end]).toEqual([0, 0, '']);
      const rs = RUNWAYS_GEOM.filter((r) => r.airport === b.airport);
      const xs = rs.flatMap((r) => [r.ax, r.bx]), zs = rs.flatMap((r) => [r.az, r.bz]);
      // The box round the runways, padded by 600 m: a single runway's box is only its width.
      expect(b.x, b.airport).toBeGreaterThan(Math.min(...xs) - 600);
      expect(b.x, b.airport).toBeLessThan(Math.max(...xs) + 600);
      expect(b.z, b.airport).toBeGreaterThan(Math.min(...zs) - 600);
      expect(b.z, b.airport).toBeLessThan(Math.max(...zs) + 600);
      for (const r of rs) {
        const d = { x: (r.bx - r.ax) / r.lengthM, z: (r.bz - r.az) / r.lengthM };
        const along = (b.x - r.ax) * d.x + (b.z - r.az) * d.z;
        const t = Math.min(r.lengthM, Math.max(0, along));
        const gap = Math.hypot(b.x - (r.ax + d.x * t), b.z - (r.az + d.z * t));
        expect(gap, `${b.airport} ${r.ends.join('/')}`).toBeGreaterThan(BEACON_CLEAR_M - 1);
      }
    }
  });

  it('a single runway\'s beacon is BEACON_CLEAR_M abeam its middle; KDFW\'s stays at the runways\' centre', () => {
    for (const id of ['KADS', 'KGKY']) {
      const r = RUNWAYS_GEOM.find((x) => x.airport === id);
      const s = beaconSpot([r]);
      expect(Math.hypot(s.x - (r.ax + r.bx) / 2, s.z - (r.az + r.bz) / 2), id).toBeCloseTo(BEACON_CLEAR_M, 3);
    }
    const dfw = RUNWAYS_GEOM.filter((r) => r.airport === 'KDFW');
    const cx = dfw.reduce((s, r) => s + (r.ax + r.bx) / 2, 0) / dfw.length;
    expect(beaconSpot(dfw).x).toBeCloseTo(cx, 6);
  });

  it('a crossing runway near the centre pushes the beacon clear of it, never back onto another (physics panel)', () => {
    const rw = (ax, az, bx, bz) => ({ ax, az, bx, bz, lengthM: Math.hypot(bx - ax, bz - az) });
    // Two N-S parallels 1,200 m apart and an E-W runway through the middle: the centre sits on the crossing runway.
    const rs = [rw(-600, -1500, -600, 1500), rw(600, -1500, 600, 1500), rw(-1000, 0, 1000, 0)];
    const s = beaconSpot(rs);
    for (const r of rs) expect(gapToRunway(r, s.x, s.z)).toBeGreaterThan(BEACON_CLEAR_M - 1);
  });

  it('on at night; by day only under 3 SM or a ceiling under 1,000 ft (AIM 2-1-9)', () => {
    expect(beaconOn(1)).toBe(true);
    expect(beaconOn(0, 10, null)).toBe(false);
    expect(beaconOn(0, 4, null)).toBe(false); // marginal VFR: the runway lights are on (under 5 SM), the beacon is not
    expect(beaconOn(0, 2.5, null)).toBe(true);
    expect(beaconOn(0, 10, 800)).toBe(true);
    expect(beaconOn(0, 10, 1500)).toBe(false);
  });

  it('flashes 24-30 times a minute, white and green in turn, as a pure function of the clock', () => {
    expect(BEACON_FPM).toBeGreaterThanOrEqual(24);
    expect(BEACON_FPM).toBeLessThanOrEqual(30);
    // Count the flashes (level rising through 0.5) and their colours over one minute at 1 ms.
    const seen = [];
    let prev = beaconLight(-0.001).level;
    for (let t = 0; t < 60; t += 0.001) {
      const { level, green } = beaconLight(t);
      if (prev < 0.5 && level >= 0.5) seen.push(green);
      prev = level;
    }
    expect(seen.length).toBeGreaterThanOrEqual(24);
    expect(seen.length).toBeLessThanOrEqual(30);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBe(!seen[i - 1]);
    // Same clock, same light; and dark between flashes.
    expect(beaconLight(12.345)).toEqual(beaconLight(12.345));
    expect(beaconLight(60 / BEACON_FPM / 2).level).toBe(0);
  });

  it('a 30 fps frame always catches each flash; the shader carries the same constants', () => {
    for (let off = 0; off < 1 / 30; off += 0.001) {
      for (let n = 1; n < 20; n++) {
        const at = n * 60 / BEACON_FPM; // the nth flash's peak
        let peak = 0;
        for (let t = Math.ceil((at - 0.5 - off) * 30) / 30 + off; t < at + 0.5; t += 1 / 30) peak = Math.max(peak, beaconLight(t).level);
        expect(peak, `offset ${off}, flash ${n}`).toBeGreaterThan(0.5);
      }
    }
    const src = readFileSync(new URL('../../src/runwayLights.js', import.meta.url), 'utf8');
    expect(src).toContain('float k = uBeaconT * ${(BEACON_FPM / 60).toFixed(4)};');
    expect(src).toContain('smoothstep(0.0, ${BEACON_WIN.toFixed(2)}, min(f, 1.0 - f))');
    expect(src).toContain('if (mod(floor(k + 0.5), 2.0) > 0.5) col =');
  });
});
