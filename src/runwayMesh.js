// Runway surface and marking geometry (ticket 0259).
//
// The ground model (terrain.js heightAt) is the runway's plane only where one pad stands alone:
// where pads overlap (parallel runways 364 m apart, crossing runways) it blends their planes, so
// one flat quad per runway left the drawn asphalt up to 0.94 m under the imagery on 35C and
// 1.26 m over it where 13L crosses the 17s. The imagery is draped on heightAt, so the decal lost
// to it near the camera (green flicker at the chase camera's feet) and the wheels sat off the
// drawn runway. Every quad is therefore a grid of cells no longer than RUNWAY_CELL_M, each corner
// on heightAt: 20 m keeps the drawn runway within ~7 mm of the ground model everywhere.
export const RUNWAY_CELL_M = 20;

// Appends an axis-aligned quad in a runway's local frame, rotated by `rot` around Y and
// translated to (ox, oz), as an indexed grid to `buf` ({ pos: [], idx: [] }). Heights come
// from `heightAt(x, z)` at every grid corner.
export function pushQuad(buf, ox, oz, rot, lx, lz, w, l, heightAt, cell = RUNWAY_CELL_M) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const nx = Math.max(1, Math.ceil(w / cell - 1e-9)), nz = Math.max(1, Math.ceil(l / cell - 1e-9));
  const base = buf.pos.length / 3;
  for (let j = 0; j <= nz; j++) {
    const pz = lz - l / 2 + (j / nz) * l;
    for (let i = 0; i <= nx; i++) {
      const px = lx - w / 2 + (i / nx) * w;
      const x = ox + px * c + pz * s, z = oz - px * s + pz * c;
      buf.pos.push(x, heightAt(x, z), z);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = base + j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1;
      buf.idx.push(a, e, b, a, d, e); // the corner order of the single quad this replaced
    }
  }
}
