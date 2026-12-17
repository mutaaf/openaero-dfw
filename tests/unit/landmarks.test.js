import { describe, it, expect } from 'vitest';
import { LANDMARKS, landmarkPos, DOWNTOWN_DALLAS, ATT_STADIUM, DOWNTOWN_FORT_WORTH } from '../../src/landmarks.js';
import { latLonToTile, tilePlacement } from '../../src/geo.js';
import { missionByKey } from '../../src/missions.js';
import { DFW_ORIGIN_LAT, DFW_ORIGIN_LON } from '../../src/constants.js';

// Where the landmark is in the Esri imagery: its fractional Web Mercator position inside the
// zoom-18 tile (~250 m) that contains it, laid out where geo.js puts that tile in the world.
function inImagery(lat, lon, z = 18) {
  const n = 2 ** z, r = lat * Math.PI / 180;
  const fx = (lon + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n;
  const { x, y } = latLonToTile(lat, lon, z);
  const t = tilePlacement(x, y, z);
  return { x: t.posX - t.widthM / 2 + (fx - x) * t.widthM, z: t.posZ - t.lengthM / 2 + (fy - y) * t.lengthM };
}

describe('landmarks at their true coordinates', () => {
  for (const [key, l] of Object.entries(LANDMARKS)) {
    it(`${l.name}: sim position lands on its lat/lon in the imagery within 10 m`, () => {
      const p = landmarkPos(key);
      const img = inImagery(l.lat, l.lon);
      expect(Math.hypot(p.x - img.x, p.z - img.z)).toBeLessThan(10);
    });
    it(`${l.name}: cites a public source and a real height`, () => {
      expect(l.source).toMatch(/^https:\/\//);
      expect(l.heightM).toBeGreaterThan(50);
      expect(l.heightM).toBeLessThan(300);
    });
  }

  it('downtown Dallas is ~22 km east and ~13 km south of KDFW, not the old hand-placed spot', () => {
    expect(DOWNTOWN_DALLAS.x).toBeGreaterThan(21000);
    expect(DOWNTOWN_DALLAS.x).toBeLessThan(23000);
    expect(DOWNTOWN_DALLAS.z).toBeGreaterThan(12500);
    expect(DOWNTOWN_DALLAS.z).toBeLessThan(14000);
    expect(Math.hypot(DOWNTOWN_DALLAS.x - 17600, DOWNTOWN_DALLAS.z - 9800)).toBeGreaterThan(4000);
  });

  // Bearing from a tour spawn to its landmark, relative to the spawn heading.
  const offNose = (m, t) => {
    const brg = Math.atan2(t.x - m.pos[0], -(t.z - m.pos[2])) * 180 / Math.PI;
    return ((brg - m.hdg + 540) % 360) - 180;
  };
  it('the skyline tour spawns a few km out with downtown dead ahead', () => {
    const m = missionByKey('downtown_skyline');
    expect(Math.abs(offNose(m, DOWNTOWN_DALLAS))).toBeLessThan(15);
    const d = Math.hypot(m.pos[0] - DOWNTOWN_DALLAS.x, m.pos[2] - DOWNTOWN_DALLAS.z);
    expect(d).toBeGreaterThan(2000);
    expect(d).toBeLessThan(6000);
  });
  it('the AT&T tour spawns a few km out with the stadium dead ahead', () => {
    const m = missionByKey('att_stadium');
    expect(Math.abs(offNose(m, ATT_STADIUM))).toBeLessThan(15);
    const d = Math.hypot(m.pos[0] - ATT_STADIUM.x, m.pos[2] - ATT_STADIUM.z);
    expect(d).toBeGreaterThan(2000);
    expect(d).toBeLessThan(6000);
  });
  it('the Fort Worth skyline tour spawns a few km south, northbound, with both towers ahead', () => {
    const m = missionByKey('fortworth_skyline');
    expect(m.key).toBe('fortworth_skyline');
    expect(m.kind).toBe('tour');
    expect(m.hdg).toBe(0);
    for (const k of ['burnettPlaza', 'bankOfAmericaTowerFw']) {
      const t = landmarkPos(k);
      expect(m.pos[2]).toBeGreaterThan(t.z + 2000); // south of it (+Z is south)
      expect(Math.abs(offNose(m, t)), k).toBeLessThan(15);
      const d = Math.hypot(m.pos[0] - t.x, m.pos[2] - t.z);
      expect(d).toBeGreaterThan(2000);
      expect(d).toBeLessThan(6000);
    }
    // Off the LEFT wing, not through the roof: northbound, the track passes east of both towers, a few hundred metres aside.
    for (const k of ['burnettPlaza', 'bankOfAmericaTowerFw']) expect(m.pos[0] - landmarkPos(k).x, k).toBeGreaterThan(300);
    // Clear above them: every tour sinks from its spawn (the 737 at 0.62 throttle; a hands-off headless run lost
    // ~180-195 m by the towers), and the DEM puts their ground at 614-615 ft MSL, ~3 m above the datum (allow 20 m).
    for (const k of ['burnettPlaza', 'bankOfAmericaTowerFw']) {
      expect(m.pos[1] - 200, k).toBeGreaterThan(20 + LANDMARKS[k].heightM + 100);
    }
  });
});

// Fort Worth's two tallest towers (0253): the numbers are the cited pages' (Burnett Plaza: the
// {{Coord}} under its infobox, 567 ft; Bank of America Tower: its {{coord}}, the infobox's
// 546.75 ft). Globe Life Field's page gives no building height (its infobox `elevation` 278 ft is neither the site's
// ~568 ft MSL nor labelled a height), so it is not a landmark (never a guess).
describe('Fort Worth landmarks (0253)', () => {
  const FT = 0.3048;
  const R = 6378137, D = Math.PI / 180;
  // geo.js latLonToSimMeters' equirectangular map, inverted independently.
  const back = ({ x, z }) => ({ lat: DFW_ORIGIN_LAT - z / R / D, lon: DFW_ORIGIN_LON + x / (R * Math.cos(DFW_ORIGIN_LAT * D)) / D });
  for (const [key, lat, lon, ft, page] of [
    ['burnettPlaza', 32.7505, -97.3345, 567, 'Burnett_Plaza'],
    ['bankOfAmericaTowerFw', 32.7561, -97.3306, 546.75, 'Bank_of_America_Tower_(Fort_Worth)'],
  ]) {
    it(`${key}: the page's coordinates and height, inside the metroplex, round-trips through geo.js`, () => {
      const l = LANDMARKS[key];
      expect(l, key).toBeTruthy();
      expect(l.source).toBe(`https://en.wikipedia.org/wiki/${page}`);
      expect(l.lat).toBe(lat);
      expect(l.lon).toBe(lon);
      expect(l.heightM).toBeCloseTo(ft * FT, 2);
      expect(l.lat).toBeGreaterThan(32.5); expect(l.lat).toBeLessThan(33.2);
      expect(l.lon).toBeGreaterThan(-97.6); expect(l.lon).toBeLessThan(-96.5);
      const g = back(landmarkPos(key));
      expect(g.lat).toBeCloseTo(lat, 7);
      expect(g.lon).toBeCloseTo(lon, 7);
    });
  }

  it('downtown Fort Worth is ~27 km west and ~16 km south of KDFW', () => {
    expect(DOWNTOWN_FORT_WORTH.x).toBeGreaterThan(-29000);
    expect(DOWNTOWN_FORT_WORTH.x).toBeLessThan(-26000);
    expect(DOWNTOWN_FORT_WORTH.z).toBeGreaterThan(15000);
    expect(DOWNTOWN_FORT_WORTH.z).toBeLessThan(17500);
  });

  it('no landmark for Globe Life Field: its page has coordinates but no usable height', () => {
    expect(Object.values(LANDMARKS).some((l) => /Globe_Life/.test(l.source))).toBe(false);
  });
});
