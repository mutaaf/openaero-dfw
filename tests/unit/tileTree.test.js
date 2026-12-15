import { describe, it, expect } from 'vitest';
import {
  rootTiles, tileBounds, distanceToTile, selectTiles, flatten, resolveVisible, segmentsForZoom,
  ROOT_ZOOM, MAX_ZOOM, COVER_M, DEEP_ZOOM, DEEP_RADIUS_M, DEEP_AGL_M, DEEP_MAX_TILES,
  ancestorRect, colourGain, COLOUR_GAIN_MIN, COLOUR_GAIN_MAX,
} from '../../src/tileTree.js';
import { latLonToSimMeters } from '../../src/geo.js';

const leaves = (trees) => flatten(trees).filter((n) => !n.children);

describe('roots', () => {
  it('cover ±60 km around DFW with zoom-10 tiles', () => {
    const roots = rootTiles();
    expect(roots.every((r) => r.z === ROOT_ZOOM)).toBe(true);
    const b = roots.map((r) => tileBounds(r.z, r.x, r.y));
    expect(Math.min(...b.map((t) => t.minX))).toBeLessThan(-COVER_M);
    expect(Math.max(...b.map((t) => t.maxX))).toBeGreaterThan(COVER_M);
    expect(Math.min(...b.map((t) => t.minZ))).toBeLessThan(-COVER_M);
    expect(Math.max(...b.map((t) => t.maxZ))).toBeGreaterThan(COVER_M);
  });
});

describe('distanceToTile', () => {
  const b = { minX: 0, maxX: 100, minZ: 0, maxZ: 100 };
  it('is zero over the tile on the ground, and counts height above it', () => {
    expect(distanceToTile(b, { x: 50, y: 0, z: 50 })).toBe(0);
    expect(distanceToTile(b, { x: 50, y: 300, z: 50 })).toBe(300);
    expect(distanceToTile(b, { x: 50, y: 310, z: 50 }, 10)).toBe(300);
  });
  it('measures to the nearest edge from outside', () => {
    expect(distanceToTile(b, { x: 130, y: 0, z: 140 })).toBeCloseTo(50, 6);
  });
});

describe('selectTiles', () => {
  it('is finest right under a low camera and coarsest far away', () => {
    const trees = selectTiles({ x: 0, y: 50, z: 0 });
    const ls = leaves(trees);
    const under = ls.find((n) => { const b = tileBounds(n.z, n.x, n.y); return b.minX <= 0 && b.maxX >= 0 && b.minZ <= 0 && b.maxZ >= 0; });
    expect(under.z).toBe(MAX_ZOOM);
    const far = ls.filter((n) => distanceToTile(tileBounds(n.z, n.x, n.y), { x: 0, y: 50, z: 0 }) > 40000);
    expect(far.length).toBeGreaterThan(0);
    expect(Math.max(...far.map((n) => n.z))).toBeLessThanOrEqual(12);
  });
  it('stays coarse from high up', () => {
    const ls = leaves(selectTiles({ x: 0, y: 30000, z: 0 }));
    expect(Math.max(...ls.map((n) => n.z))).toBeLessThanOrEqual(12);
  });
  it('leaves tile the area exactly once (no overlaps, no gaps)', () => {
    const ls = leaves(selectTiles({ x: 1200, y: 400, z: 7400 }));
    const area = ls.reduce((a, n) => { const b = tileBounds(n.z, n.x, n.y); return a + b.w * b.l; }, 0);
    const rootArea = rootTiles().reduce((a, r) => { const b = tileBounds(r.z, r.x, r.y); return a + b.w * b.l; }, 0);
    expect(area / rootArea).toBeCloseTo(1, 3);
  });
  it('does not refine what the caller says is out of view', () => {
    const all = leaves(selectTiles({ x: 0, y: 50, z: 0 }));
    const culled = leaves(selectTiles({ x: 0, y: 50, z: 0 }, { visible: (b) => b.cz < 0 })); // only the north half
    expect(culled.length).toBeLessThan(all.length);
  });
  it('keeps the drawn mesh light: a few thousand triangles of terrain at most', () => {
    const ls = leaves(selectTiles({ x: 0, y: 400, z: 7400 }));
    const tris = ls.reduce((a, n) => { const s = segmentsForZoom(n.z); return a + s * s * 2 + s * 8; }, 0);
    expect(tris).toBeLessThan(25000); // everything, before frustum culling
  });
});

describe('resolveVisible', () => {
  const tree = [{ key: 'p', children: [
    { key: 'a', children: null }, { key: 'b', children: null }, { key: 'c', children: null }, { key: 'd', children: null },
  ] }];
  const keys = (r) => r.map((n) => n.key).sort().join(',');
  it('draws the children once they are all ready', () => {
    expect(keys(resolveVisible(tree, () => true))).toBe('a,b,c,d');
  });
  it('falls back to the ready parent while any child is still loading, never both', () => {
    expect(keys(resolveVisible(tree, (k) => k !== 'c'))).toBe('p');
  });
  it('draws what is ready when the parent is not (holes show the base plane)', () => {
    expect(keys(resolveVisible(tree, (k) => k === 'a' || k === 'b'))).toBe('a,b');
  });
  // 0249 panel: two levels down, a child whose own subtree has nothing ready must not count as
  // drawn: the ready grandparent covers it (no hole to the base plane while z17/z18 stream or fail).
  it('falls back to the ready grandparent when a child and all its children are still loading', () => {
    const deep = [{ key: 'p', children: [
      { key: 'a', children: [{ key: 'a1', children: null }, { key: 'a2', children: null }, { key: 'a3', children: null }, { key: 'a4', children: null }] },
      { key: 'b', children: null }, { key: 'c', children: null }, { key: 'd', children: null },
    ] }];
    expect(keys(resolveVisible(deep, (k) => k !== 'a' && !k.startsWith('a')))).toBe('p');
    // Every grandchild ready (the child itself failed): they cover their quadrant.
    expect(keys(resolveVisible(deep, (k) => k !== 'a'))).toBe('a1,a2,a3,a4,b,c,d');
    // Nothing above ready: draw what is, holes elsewhere, as before.
    expect(keys(resolveVisible(deep, (k) => k === 'b' || k === 'a1'))).toBe('a1,b');
  });
});

// Ticket 0249: sharper imagery near the aircraft, low down, under a hard cap of deep tiles.
describe('selectTiles deep zoom near the aircraft (0249)', () => {
  const thr = latLonToSimMeters(32.878899, -97.026199); // KDFW 35C threshold (airports.js)
  const cam = { x: thr.x, y: 100, z: thr.z };            // 100 m over it (ground at 0)
  const hdist = (n, c) => distanceToTile({ ...tileBounds(n.z, n.x, n.y) }, { x: c.x, y: 0, z: c.z });
  const deep = (ls) => ls.filter((n) => n.z > MAX_ZOOM);

  it('reaches DEEP_ZOOM right under a camera 100 m over the threshold, only within the radius', () => {
    const ls = leaves(selectTiles(cam, { deepZoom: DEEP_ZOOM }));
    const under = ls.find((n) => { const b = tileBounds(n.z, n.x, n.y); return b.minX <= cam.x && b.maxX >= cam.x && b.minZ <= cam.z && b.maxZ >= cam.z; });
    expect(under.z).toBe(DEEP_ZOOM);
    expect(DEEP_ZOOM).toBeGreaterThan(MAX_ZOOM);
    const d = deep(ls);
    expect(d.length).toBeGreaterThan(0);
    for (const n of d) expect(hdist(n, cam)).toBeLessThan(DEEP_RADIUS_M);
    // Outside the radius nothing passes the old cap.
    for (const n of ls) if (hdist(n, cam) >= DEEP_RADIUS_M) expect(n.z).toBeLessThanOrEqual(MAX_ZOOM);
  });

  it('never selects more than DEEP_MAX_TILES deep tiles, nearest first', () => {
    const all = flatten(selectTiles({ ...cam, y: 20 }, { deepZoom: DEEP_ZOOM }));
    const d = all.filter((n) => n.z > MAX_ZOOM);
    expect(d.length).toBeGreaterThan(0);
    expect(d.length).toBeLessThanOrEqual(DEEP_MAX_TILES);
    // A tighter cap keeps the tile under the camera deep: the budget goes to the nearest first.
    const few = leaves(selectTiles({ ...cam, y: 20 }, { deepZoom: DEEP_ZOOM, deepMax: 8 }));
    expect(deep(few).length).toBeLessThanOrEqual(8);
    expect(Math.min(...deep(few).map((n) => hdist(n, cam)))).toBe(0);
  });

  it('keeps the old cap above the AGL gate, and when the caller does not ask for it', () => {
    const high = leaves(selectTiles({ ...cam, y: DEEP_AGL_M + 10 }, { deepZoom: DEEP_ZOOM }));
    expect(Math.max(...high.map((n) => n.z))).toBeLessThanOrEqual(MAX_ZOOM);
    const off = leaves(selectTiles(cam));
    expect(Math.max(...off.map((n) => n.z))).toBe(MAX_ZOOM);
    // The gate is AGL: the same 100 m over higher ground is still low.
    const hill = leaves(selectTiles({ ...cam, y: 300 }, { groundY: 200, deepZoom: DEEP_ZOOM }));
    expect(Math.max(...hill.map((n) => n.z))).toBe(DEEP_ZOOM);
  });

  it('still tiles the area exactly once with deep tiles in it', () => {
    const ls = leaves(selectTiles(cam, { deepZoom: DEEP_ZOOM }));
    const area = ls.reduce((a, n) => { const b = tileBounds(n.z, n.x, n.y); return a + b.w * b.l; }, 0);
    const rootArea = rootTiles().reduce((a, r) => { const b = tileBounds(r.z, r.x, r.y); return a + b.w * b.l; }, 0);
    expect(area / rootArea).toBeCloseTo(1, 3);
  });

  it('does not refine deep tiles the caller says are out of view', () => {
    const ls = leaves(selectTiles(cam, { deepZoom: DEEP_ZOOM, visible: (b) => b.maxX < cam.x - 2000 }));
    expect(deep(ls)).toHaveLength(0);
  });
});

// 0249 panel: Esri's z17-18 mosaic can differ in colour from its z16 (a different source/date), so a
// deep tile is tinted to its base ancestor's mean colour over the same ground: no two-tone patchwork.
describe('deep tile colour match (0249)', () => {
  it('finds the pixel rect of a deep tile inside its base ancestor', () => {
    expect(ancestorRect(18, 4 * 100 + 3, 4 * 200 + 1, 16)).toEqual({ x: 100, y: 200, sx: 192, sy: 64, size: 64 });
    expect(ancestorRect(17, 2 * 7 + 1, 2 * 9, 16)).toEqual({ x: 7, y: 9, sx: 128, sy: 0, size: 128 });
  });
  it('gains each channel by parent / child, clamped, and leaves it alone with nothing to compare', () => {
    const g = colourGain([100, 120, 80], [50, 120, 100]);
    expect(g[0]).toBeCloseTo(COLOUR_GAIN_MAX, 6); // 2.0 clamps
    expect(g[1]).toBeCloseTo(1, 6);
    expect(g[2]).toBeCloseTo(0.8, 6);
    expect(colourGain([10, 10, 10], [200, 200, 200])).toEqual([COLOUR_GAIN_MIN, COLOUR_GAIN_MIN, COLOUR_GAIN_MIN]);
    expect(colourGain(null, [1, 2, 3])).toEqual([1, 1, 1]);
    expect(colourGain([100, 100, 100], [0, 0, 0])).toEqual([1, 1, 1]); // a blank sample (no image): untouched
  });
});
