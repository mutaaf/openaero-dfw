// Quadtree level-of-detail for the streamed satellite imagery (Web Mercator z/x/y tiles).
// Pure module: no THREE, no DOM. src/terrainLod.js turns its answer into meshes.
//
// selectTiles() walks from a fixed set of coarse root tiles and splits any tile the camera
// is close to (relative to the tile's size), so the ground is sharp under the aircraft and
// coarse at the horizon. resolveVisible() then picks what to *draw*: a selected tile once
// its imagery has arrived, else its nearest loaded ancestor (never both, so tiles never
// overlap), else nothing for that patch.
import { latLonToTile, tilePlacement } from './geo.js';
import { DFW_ORIGIN_LAT, DFW_ORIGIN_LON, DEG_TO_RAD } from './constants.js';

export const ROOT_ZOOM = 10;
export const MAX_ZOOM = 16;
// Split while the camera is closer than SPLIT_FACTOR × the tile's width.
export const SPLIT_FACTOR = 2.0;
// Root coverage: ±60 km around the KDFW origin (every airport, the whole imagery horizon).
export const COVER_M = 60000;
// Ticket 0249: below DEEP_AGL_M (1,500 ft) the tiles within DEEP_RADIUS_M of the camera may go
// past the caller's maxZoom, to deepZoom (z18 ≈ 0.5 m/px at DFW), nearest first, never more than
// DEEP_MAX_TILES of them: the last few hundred feet of a landing are flown over sharp ground.
export const DEEP_ZOOM = 18;
export const DEEP_RADIUS_M = 1500;
export const DEEP_AGL_M = 457;
export const DEEP_MAX_TILES = 64;

export const tileKey = (z, x, y) => `${z}/${x}/${y}`;

export function rootTiles(coverM = COVER_M) {
  const R = 6378137;
  const dLat = (coverM / R) / DEG_TO_RAD;
  const dLon = (coverM / (R * Math.cos(DFW_ORIGIN_LAT * DEG_TO_RAD))) / DEG_TO_RAD;
  const nw = latLonToTile(DFW_ORIGIN_LAT + dLat, DFW_ORIGIN_LON - dLon, ROOT_ZOOM);
  const se = latLonToTile(DFW_ORIGIN_LAT - dLat, DFW_ORIGIN_LON + dLon, ROOT_ZOOM);
  const roots = [];
  for (let x = nw.x; x <= se.x; x++) for (let y = nw.y; y <= se.y; y++) roots.push({ z: ROOT_ZOOM, x, y });
  return roots;
}

// Tile bounds in the sim frame (cached; tiles are immutable).
const boundsCache = new Map();
export function tileBounds(z, x, y) {
  const k = tileKey(z, x, y);
  let b = boundsCache.get(k);
  if (!b) {
    const p = tilePlacement(x, y, z);
    b = { cx: p.posX, cz: p.posZ, w: p.widthM, l: p.lengthM, minX: p.posX - p.widthM / 2, maxX: p.posX + p.widthM / 2, minZ: p.posZ - p.lengthM / 2, maxZ: p.posZ + p.lengthM / 2 };
    boundsCache.set(k, b);
  }
  return b;
}

// Distance from the camera to the tile's footprint (height counts: from 10 km up, nothing
// is "close").
export function distanceToTile(b, cam, groundY = 0) {
  const dx = Math.max(b.minX - cam.x, 0, cam.x - b.maxX);
  const dz = Math.max(b.minZ - cam.z, 0, cam.z - b.maxZ);
  const dy = Math.max(0, cam.y - groundY);
  return Math.hypot(dx, dy, dz);
}

// The selection as a tree: { z, x, y, key, children: [4 nodes] | null }.
// `visible(bounds)` (optional) lets the caller veto splitting tiles outside the view.
// deepZoom > maxZoom (0249): low down, the nearest maxZoom leaves split on past it, within
// deepRadiusM (horizontal) and at most deepMax deep nodes, so the cost stays bounded.
export function selectTiles(cam, {
  groundY = 0, maxZoom = MAX_ZOOM, splitFactor = SPLIT_FACTOR, visible = null, roots = rootTiles(),
  deepZoom = maxZoom, deepMax = DEEP_MAX_TILES, deepRadiusM = DEEP_RADIUS_M, deepAglM = DEEP_AGL_M,
} = {}) {
  const deep = deepZoom > maxZoom && cam.y - groundY < deepAglM ? [] : null;
  const split = (z, x, y, b) => {
    const d = distanceToTile(b, cam, groundY);
    return d < b.w * splitFactor && (!visible || visible(b)) ? d : -1;
  };
  const kids = (z, x, y, make) => [make(z + 1, 2 * x, 2 * y), make(z + 1, 2 * x + 1, 2 * y), make(z + 1, 2 * x, 2 * y + 1), make(z + 1, 2 * x + 1, 2 * y + 1)];
  const leaf = (z, x, y) => ({ z, x, y, key: tileKey(z, x, y), children: null });
  const build = (z, x, y) => {
    const node = leaf(z, x, y);
    const d = split(z, x, y, tileBounds(z, x, y));
    if (d >= 0) {
      if (z < maxZoom) node.children = kids(z, x, y, build);
      else if (deep) deep.push({ node, d });
    }
    return node;
  };
  const trees = roots.map((r) => build(r.z, r.x, r.y));
  // Deep splits, nearest first, while the budget lasts (each split adds four deep nodes).
  for (let left = deepMax; deep?.length && left >= 4;) {
    let i = 0;
    for (let j = 1; j < deep.length; j++) if (deep[j].d < deep[i].d) i = j;
    const { node } = deep[i];
    deep[i] = deep[deep.length - 1];
    deep.pop();
    const b = tileBounds(node.z, node.x, node.y);
    if (distanceToTile(b, cam, cam.y) >= deepRadiusM) continue;
    node.children = kids(node.z, node.x, node.y, leaf);
    left -= 4;
    if (node.z + 1 < deepZoom) {
      for (const c of node.children) {
        const d = split(c.z, c.x, c.y, tileBounds(c.z, c.x, c.y));
        if (d >= 0) deep.push({ node: c, d });
      }
    }
  }
  return trees;
}

// Every node of the selection (leaves and their ancestors): what should be loaded/kept.
export function flatten(trees, out = []) {
  for (const n of trees) {
    out.push(n);
    if (n.children) flatten(n.children, out);
  }
  return out;
}

// What to draw: each patch covered exactly once by the finest *ready* tile available.
export function resolveVisible(trees, isReady) {
  // visit → { tiles, whole }: whole when the tiles cover the node's patch with no hole.
  const out = [];
  const visit = (n) => {
    if (!n.children) return isReady(n.key) ? { tiles: [n], whole: true } : { tiles: [], whole: false };
    const parts = n.children.map(visit);
    if (parts.every((p) => p.whole)) return { tiles: parts.flatMap((p) => p.tiles), whole: true };
    if (isReady(n.key)) return { tiles: [n], whole: true };
    // Not ready here: draw whatever is below, leave the rest as a hole (base plane). A child with a
    // hole of its own is not whole (0249 panel): a ready ancestor covers it instead.
    return { tiles: parts.flatMap((p) => p.tiles), whole: false };
  };
  for (const t of trees) out.push(...visit(t).tiles);
  return out;
}

// Mesh resolution per zoom. Imagery sharpness comes from the zoom; the mesh only has to
// follow the terrain, and the metroplex is gentle (and every runway sits on a flat graded
// pad, terrain.js), so a vertex every 128–256 m near the camera is plenty and big far
// tiles need very few.
export function segmentsForZoom(z) {
  if (z <= 13) return 2;
  return 4; // z14 ≈ 2 km tiles → 512 m; z15 → 256 m; z16 ≈ 500 m → 128 m
}

// Deep tile colour match (0249 panel): Esri's z17-18 imagery can come from another source or date
// than its z16, so a deep tile is tinted, channel by channel, to its base ancestor's mean colour
// over the same ground. A tint, not a sharpening: the detail is the deep tile's own.
export const COLOUR_GAIN_MIN = 0.6;
export const COLOUR_GAIN_MAX = 1.6;
// Where tile z/x/y sits inside its ancestor at zoom az, in that ancestor's 256 px image.
export function ancestorRect(z, x, y, az, px = 256) {
  const dz = z - az, size = px >> dz;
  const ax = x >> dz, ay = y >> dz;
  return { x: ax, y: ay, sx: (x - (ax << dz)) * size, sy: (y - (ay << dz)) * size, size };
}
// Per-channel gain that brings `child`'s mean RGB to `parent`'s (both 0-255); [1,1,1] when either
// sample is missing or blank.
export function colourGain(parent, child) {
  if (!parent || !child || child.some((c) => c < 1) || parent.some((c) => c < 1)) return [1, 1, 1];
  return parent.map((p, i) => Math.min(COLOUR_GAIN_MAX, Math.max(COLOUR_GAIN_MIN, p / child[i])));
}
