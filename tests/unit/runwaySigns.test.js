import { describe, it, expect } from 'vitest';
import { layoutDistanceSigns, createRunwaySigns, SIGN } from '../../src/runwaySigns.js';
import { RUNWAYS_GEOM } from '../../src/airports.js';

const FT = 0.3048;
// Where a sign stands on its runway: ft from the le (a) end along the surveyed line, and ft from the
// centreline, + to the left of a -> b (the le end's landing direction).
function place(r, s) {
  const d = { x: (r.bx - r.ax) / r.lengthM, z: (r.bz - r.az) / r.lengthM };
  const dx = s.x - r.ax, dz = s.z - r.az;
  return { alongFt: (dx * d.x + dz * d.z) / FT, leftFt: (dx * d.z - dz * d.x) / FT, d };
}
const geom = (airport, name) => RUNWAYS_GEOM.find((r) => r.airport === airport && r.name.endsWith(name));
// A synthetic straight 3,000 ft runway, 100 ft wide, running north from the origin.
const SHORT = { airport: 'TEST', name: 'TEST 36/18', ax: 0, az: 0, bx: 0, bz: -3000 * FT, lengthM: 3000 * FT, widthM: 100 * FT };

describe('runway distance-remaining signs (0235, AC 150/5340-18H ch. 2)', () => {
  it('a 3,000 ft runway: signs at 1,000 and 2,000 ft, 2 and 1 to go each way, on the left of the first end', () => {
    const signs = layoutDistanceSigns([SHORT]);
    expect(signs.length).toBe(2);
    const at = signs.map((s) => ({ s, ...place(SHORT, s) })).sort((p, q) => p.alongFt - q.alongFt);
    expect(at[0].alongFt).toBeCloseTo(1000, 3);
    expect(at[1].alongFt).toBeCloseTo(2000, 3);
    // Heading north the left is west (-x): the preferred method's one side, left of the most used direction.
    for (const p of at) {
      expect(p.s.x).toBeLessThan(0);
      // Near side of the sign 60 ft past the pavement edge (Table 2-1, size 4: 50-75 ft): the panel spans across.
      expect(p.leftFt - p.s.widthM / 2 / FT).toBeCloseTo(50 + SIGN.edgeFt, 3);
    }
    // Double-faced: northbound traffic (from the 36 end) reads the distance to the far end.
    expect(at.map((p) => p.s.towardsB)).toEqual([2, 1]);
    expect(at.map((p) => p.s.towardsA)).toEqual([1, 2]);
  });

  it('KDFW 17C/35C (13,440 ft between the surveyed ends): 12 signs, the 440 ft excess split 220 to each end', () => {
    const r = geom('KDFW', '17C/35C');
    const L = r.lengthM / FT;
    const signs = layoutDistanceSigns([r]).map((s) => ({ s, ...place(r, s) })).sort((p, q) => p.alongFt - q.alongFt);
    expect(signs.length).toBe(12);
    const excess = L - 13000;
    signs.forEach((p, i) => {
      expect(p.alongFt).toBeCloseTo(excess / 2 + 1000 * (i + 1), 3);
      expect(p.s.towardsB).toBe(12 - i);
      expect(p.s.towardsA).toBe(i + 1);
      // The number never overstates what is left: each face's numeral is at or under the real distance.
      expect(p.s.towardsB * 1000).toBeLessThanOrEqual(L - p.alongFt);
      expect(p.s.towardsA * 1000).toBeLessThanOrEqual(p.alongFt);
      expect(p.leftFt - p.s.widthM / 2 / FT).toBeCloseTo(75 + SIGN.edgeFt, 3); // 150 ft wide
    });
    // The last sign each way stands no closer than 1,000 ft to the end (2.3.1).
    expect(signs[0].alongFt).toBeGreaterThanOrEqual(1000);
    expect(L - signs.at(-1).alongFt).toBeGreaterThanOrEqual(1000);
  });

  it('KADS 16/34 (7,198 ft between the surveyed ends): 6 signs from 1,099 ft, 6 down to 1', () => {
    const r = geom('KADS', '16/34');
    const signs = layoutDistanceSigns([r]).map((s) => ({ s, ...place(r, s) })).sort((p, q) => p.alongFt - q.alongFt);
    expect(signs.map((p) => p.s.towardsB)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(signs[0].alongFt).toBeCloseTo(1000 + (r.lengthM / FT - 7000) / 2, 3);
  });

  it('faces each way along the runway, and every field gets the standard layout', () => {
    const all = layoutDistanceSigns(RUNWAYS_GEOM);
    for (const s of all) {
      expect(Math.hypot(s.dirX, s.dirZ)).toBeCloseTo(1, 6);
      expect(s.towardsA + s.towardsB).toBe(s.n); // n = whole thousands in the runway
    }
    expect(new Set(all.map((s) => s.airport))).toEqual(new Set(RUNWAYS_GEOM.map((r) => r.airport)));
    // A runway under 2,000 ft has no whole thousand between its ends: no sign.
    expect(layoutDistanceSigns([{ ...SHORT, lengthM: 1900 * FT, bz: -1900 * FT }])).toEqual([]);
  });

  it('one cabinet: both faces as wide, every quad facing outwards (front side, the legend not mirrored)', () => {
    const doc = globalThis.document;
    globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
    const r = geom('KDFW', '17C/35C');
    const { mesh, count } = createRunwaySigns({ runways: [r], heightAt: () => 0 });
    globalThis.document = doc;
    const s = layoutDistanceSigns([r]);
    expect(count).toBe(12);
    const p = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv, idx = mesh.geometry.index.array;
    expect(idx.length).toBe(12 * 5 * 6); // two faces, two ends, a top
    const v = (i) => [p.getX(idx[i]), p.getY(idx[i]), p.getZ(idx[i])];
    for (let q = 0; q < idx.length / 6; q++) {
      const sign = s[Math.floor(q / 5)];
      const [a, b, c] = [v(q * 6), v(q * 6 + 1), v(q * 6 + 2)];
      const u = a.map((x, i) => b[i] - x), w = a.map((x, i) => c[i] - x);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const out = [(a[0] + c[0]) / 2 - sign.x, (a[1] + c[1]) / 2 - 0.9, (a[2] + c[2]) / 2 - sign.z];
      expect(n[0] * out[0] + n[1] * out[1] + n[2] * out[2]).toBeGreaterThan(0);
      if (q % 5 < 2) {
        // A face: as wide as the sign, and the texture's u runs left to right as its viewer sees it.
        expect(Math.hypot(b[0] - a[0], b[2] - a[2])).toBeCloseTo(sign.widthM, 3); // Float32 positions: to the millimetre
        expect(uv.getX(idx[q * 6 + 1])).toBeGreaterThan(uv.getX(idx[q * 6]));
      }
    }
  });
});
