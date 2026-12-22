import { describe, it, expect } from 'vitest';
import { pushQuad, RUNWAY_CELL_M } from '../../src/runwayMesh.js';
import { createGround } from '../../src/terrain.js';
import { RUNWAYS_GEOM } from '../../src/airports.js';

const ground = createGround(RUNWAYS_GEOM);
const rotOf = (r) => Math.PI - r.hdgT * Math.PI / 180;

// Largest |drawn height - ground.heightAt| over every triangle's centroid and edge midpoints.
function worstGap(buf) {
  let worst = 0;
  const p = (k) => [buf.pos[k * 3], buf.pos[k * 3 + 1], buf.pos[k * 3 + 2]];
  for (let t = 0; t < buf.idx.length; t += 3) {
    const [a, b, c] = [p(buf.idx[t]), p(buf.idx[t + 1]), p(buf.idx[t + 2])];
    const pts = [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]];
    for (const [u, v, w] of pts) {
      const x = u * a[0] + v * b[0] + w * c[0], y = u * a[1] + v * b[1] + w * c[1], z = u * a[2] + v * b[2] + w * c[2];
      worst = Math.max(worst, Math.abs(y - ground.heightAt(x, z)));
    }
  }
  return worst;
}

describe('runway surface follows the ground model (0259)', () => {
  it('a single flat quad per runway leaves the asphalt up to ~1 m off the ground where pads blend', () => {
    // What the game drew before 0259: the gap the imagery poked through near the camera.
    const r = RUNWAYS_GEOM.find((g) => g.ends.includes('KDFW_35C'));
    const buf = { pos: [], idx: [] };
    pushQuad(buf, r.cx, r.cz, rotOf(r), 0, 0, r.widthM, r.lengthM, ground.heightAt, Infinity);
    expect(buf.idx.length).toBe(6);
    expect(worstGap(buf)).toBeGreaterThan(0.5);
  });

  it('every runway surface is within 1 cm of heightAt (the imagery and the wheels share it)', () => {
    for (const r of RUNWAYS_GEOM) {
      const buf = { pos: [], idx: [] };
      pushQuad(buf, r.cx, r.cz, rotOf(r), 0, 0, r.widthM, r.lengthM, ground.heightAt);
      expect(worstGap(buf), r.ends.join('/')).toBeLessThan(0.01);
    }
  });

  it('a full-length edge stripe is cut along its length, not across its 0.9 m', () => {
    const r = RUNWAYS_GEOM.find((g) => g.ends.includes('KDFW_35C'));
    const buf = { pos: [], idx: [] };
    pushQuad(buf, r.cx, r.cz, rotOf(r), r.widthM / 2 - 1, 0, 0.9, r.lengthM, ground.heightAt);
    const cells = buf.idx.length / 6;
    expect(buf.pos.length / 3).toBe(2 * (cells + 1)); // one cell across
    expect(cells).toBeGreaterThan(1);
    expect(cells).toBeLessThanOrEqual(Math.ceil(r.lengthM / RUNWAY_CELL_M));
    expect(worstGap(buf)).toBeLessThan(0.01);
  });

  it('stays one quad where the ground is one plane (KDAL 13R/31L stands alone)', () => {
    const r = RUNWAYS_GEOM.find((g) => g.ends.includes('KDAL_13R'));
    const buf = { pos: [], idx: [] };
    pushQuad(buf, r.cx, r.cz, rotOf(r), 0, 0, r.widthM, r.lengthM, ground.heightAt);
    expect(buf.idx.length).toBe(6);
  });

  it('keeps the quad where it was: corners at the rotated, translated rectangle', () => {
    const buf = { pos: [], idx: [] };
    pushQuad(buf, 100, 200, Math.PI / 2, 0, 0, 10, 40, () => 5);
    const xs = [], zs = [];
    for (let k = 0; k < buf.pos.length; k += 3) { xs.push(buf.pos[k]); zs.push(buf.pos[k + 2]); expect(buf.pos[k + 1]).toBe(5); }
    // rot 90°: local z runs along world +x, local x along world -z.
    expect(Math.min(...xs)).toBeCloseTo(80, 9); expect(Math.max(...xs)).toBeCloseTo(120, 9);
    expect(Math.min(...zs)).toBeCloseTo(195, 9); expect(Math.max(...zs)).toBeCloseTo(205, 9);
  });
});
