// Runway surface and marking geometry (ticket 0259).
//
// The ground model (terrain.js heightAt) is the runway's plane only where one pad stands alone:
// where pads overlap (parallel runways 364 m apart, crossing runways) it blends their planes, so
// one flat quad per runway left the drawn asphalt up to 0.94 m under the ground model on 35C and
// 1.26 m over it where 13L crosses the 17s. The imagery is draped on heightAt, so the decal lost
// to it near the camera (green flicker at the chase camera's feet) and the wheels sat off the
// drawn runway. Every quad is therefore a grid whose corners sit on heightAt, as coarse as keeps it
// within RUNWAY_TOL_M of heightAt (cells no shorter than RUNWAY_CELL_M, ~7 mm at worst): a quad
// whose ground is one plane stays one quad. The imagery itself is a chord of heightAt too (z18:
// within ~1.5 cm here), so near the camera the polygon offset now wins over centimetres, not a metre.
// Built once at boot. Inside every pad the height is runway planes only, so the DEM arriving later
// (terrain.js setDem) does not move it.
export const RUNWAY_CELL_M = 20;
export const RUNWAY_TOL_M = 0.005;
const COARSER_M = [Infinity, 320, 160, 80, 40];
const PROBES = [[0.5, 0.5], [0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5], [0.75, 0.25], [0.25, 0.75]];

// Appends an axis-aligned quad in a runway's local frame, rotated by `rot` around Y and
// translated to (ox, oz), as an indexed grid to `buf` ({ pos: [], idx: [] }). Heights come
// from `heightAt(x, z)` at every grid corner. `cell` forces one cell size (no search).
export function pushQuad(buf, ox, oz, rot, lx, lz, w, l, heightAt, cell) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const at = (px, pz) => heightAt(ox + px * c + pz * s, oz - px * s + pz * c);
  const sizes = cell ? [cell] : [...COARSER_M, RUNWAY_CELL_M];
  for (let k = 0; k < sizes.length; k++) {
    const nx = Math.max(1, Math.ceil(w / sizes[k] - 1e-9)), nz = Math.max(1, Math.ceil(l / sizes[k] - 1e-9));
    if (k < sizes.length - 1 && !fits(at, lx, lz, w, l, nx, nz)) continue;
    const base = buf.pos.length / 3;
    for (let j = 0; j <= nz; j++) {
      const pz = lz - l / 2 + (j / nz) * l;
      for (let i = 0; i <= nx; i++) {
        const px = lx - w / 2 + (i / nx) * w;
        buf.pos.push(ox + px * c + pz * s, at(px, pz), oz - px * s + pz * c);
      }
    }
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = base + j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
        buf.idx.push(a, e, b, a, d, e); // the corner order of the single quad this replaced
      }
    }
    return;
  }
}

// Does an nx-by-nz grid stay within RUNWAY_TOL_M of heightAt? Checked at each cell's centre,
// edge midpoints and quarter points against the triangle drawn there (diagonal corner 0 → 2).
function fits(at, lx, lz, w, l, nx, nz) {
  const cw = w / nx, cl = l / nz, x0 = lx - w / 2, z0 = lz - l / 2;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const xa = x0 + i * cw, za = z0 + j * cl;
      const h00 = at(xa, za), h10 = at(xa + cw, za), h11 = at(xa + cw, za + cl), h01 = at(xa, za + cl);
      for (const [u, v] of PROBES) {
        const drawn = u >= v ? h00 + (h10 - h00) * (u - v) + (h11 - h00) * v : h00 + (h01 - h00) * (v - u) + (h11 - h00) * u;
        if (Math.abs(at(xa + u * cw, za + v * cl) - drawn) > RUNWAY_TOL_M) return false;
      }
    }
  }
  return true;
}
