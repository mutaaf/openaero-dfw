// Runway distance-remaining signs (0235): a white numeral on a black sign beside the runway, the
// thousands of feet left to the end, which a pilot reads on the rollout or a rejected takeoff.
// Laid out per FAA AC 150/5340-18H (Sept. 30, 2024), "Standards for Airport Sign Systems", chapter 2,
// pp. 2-1 to 2-3 (https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC-150-5340-18H-Airport-Signs.pdf):
// - 2.2.1: white numeral on black, the runway distance remaining in increments of 1,000 ft.
// - 2.3.1, preferred method: double-faced signs on one side only, on the left as seen from the most often
//   used direction. Which direction that is at each field is not surveyed here: the left of the runway's
//   first-listed (le) end is used. This is the standard layout, not a survey of any airport's own signs.
// - 2.3.1: on a runway that is not a whole number of thousands, half the excess is added to each sign's
//   distance from each end (6,500 ft: the last sign each way stands 1,250 ft from the end).
// - 2.4: lit whenever the runway edge lights are. Here the material ignores the scene's light, so the
//   white legend reads the same by day and at night (not switched with the edge lights).
// - Table 2-1, size 4: 48 in legend panel (40 in legend), at most 60 in tall installed, its near side
//   50-75 ft from the defined runway pavement edge (here 60 ft). The panel's width is not in the AC; it is ours.
// Simplifications: every runway gets them (2.1 asks for runways with frequent turbojet operations), and the
// along-track positions use the surveyed ends' distance, not the published length (within 2.3.1's ±50 ft).
// One merged mesh, one draw call, one canvas atlas; in runwayLights.js's lazy chunk, not boot.
import * as THREE from 'three';

const FT = 0.3048;
export const SIGN = {
  edgeFt: 60,                 // pavement edge to the sign's near side (Table 2-1: 50-75 ft)
  panelM: 48 * 0.0254,        // legend panel height (Table 2-1, size 4)
  topM: 60 * 0.0254,          // installed height, top of sign to grade (Table 2-1, max)
  depthM: 0.3,                // the cabinet's depth, face to face (along the runway)
};
// The panel's width is not in the AC (ours): a one-digit legend on a square panel, two digits 1.6x as wide.
// Both faces of one sign share it (one cabinet).
export const signWidthM = (maxNumeral) => SIGN.panelM * (maxNumeral >= 10 ? 1.6 : 1);

// Pure: one entry per sign, { airport, x, z, dirX, dirZ, towardsA, towardsB, n, widthM } (x, z: the cabinet's centre). dir is the a -> b
// direction along the runway; the face read by traffic rolling towards b shows towardsB (thousands of
// feet left to b), the other face towardsA. n is the runway's whole thousands.
export function layoutDistanceSigns(runways) {
  const out = [];
  for (const r of runways) {
    const lengthFt = r.lengthM / FT;
    const n = Math.floor(lengthFt / 1000 + 1e-9);
    if (n < 2) continue;
    const d = { x: (r.bx - r.ax) / r.lengthM, z: (r.bz - r.az) / r.lengthM };
    const left = { x: d.z, z: -d.x };
    const excess = lengthFt - 1000 * n;
    for (let k = 1; k < n; k++) {
      const s = (excess / 2 + 1000 * k) * FT;
      // The faces look along the runway, so the panel spans across it: its near edge at edgeFt.
      const widthM = signWidthM(Math.max(k, n - k));
      const off = r.widthM / 2 + SIGN.edgeFt * FT + widthM / 2;
      out.push({
        airport: r.airport,
        x: r.ax + d.x * s + left.x * off, z: r.az + d.z * s + left.z * off,
        dirX: d.x, dirZ: d.z, towardsA: k, towardsB: n - k, n, widthM,
      });
    }
  }
  return out;
}

// The atlas: numerals 1..15, 4 x 4 cells each twice as wide as tall, white on black.
const COLS = 4, CELL_W = 128, CELL_H = 64; // 512 x 256: ~0.7 MB with mipmaps, sharp enough for a 1.2 m panel
function atlasTexture() {
  const c = document.createElement('canvas');
  c.width = COLS * CELL_W; c.height = 4 * CELL_H;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0b0b';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Legend 40 in on a 48 in panel (Table 2-1): the bold glyph about 80% of the cell.
  g.font = `bold ${Math.round(CELL_H * 1.12)}px Arial, Helvetica, sans-serif`;
  for (let v = 1; v < 16; v++) {
    const i = v - 1;
    g.fillText(String(v), (i % COLS + 0.5) * CELL_W, (Math.floor(i / COLS) + 0.54) * CELL_H);
  }
  // A plain Texture, not CanvasTexture: that class would cost boot a preload entry (as in shadow.js).
  const t = new THREE.Texture(c);
  t.needsUpdate = true;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// The geometry: per sign a black cabinet, its two faces looking each way along the runway, each read by the
// traffic rolling towards it, plus its two ends and top (all from the atlas's unused, black 16th cell).
// Each vertex keeps its sign's ground point and its height above it, so reseat() can re-drape them.
const BLACK_U = (3 + 0.5) / COLS, BLACK_V = 0.5 / 4;
function buildGeometry(signs, heightAt) {
  const quads = signs.length * 5;
  const pos = new Float32Array(quads * 12), uv = new Float32Array(quads * 8);
  const index = [];
  const ground = new Float32Array(quads * 8), lift = new Float32Array(quads * 4);
  const H = SIGN.panelM, y1 = SIGN.topM, y0 = y1 - H, D = SIGN.depthM / 2;
  let q = 0;
  // corners: [along, across, y, u, v] x4, counter-clockwise as seen from outside.
  const quad = (s, corners) => {
    corners.forEach(([a, c, y, u, v], k) => {
      const j = q * 4 + k;
      pos[j * 3] = s.x + s.dirX * a - s.dirZ * c; pos[j * 3 + 2] = s.z + s.dirZ * a + s.dirX * c;
      ground[j * 2] = s.x; ground[j * 2 + 1] = s.z; lift[j] = y;
      uv[j * 2] = u; uv[j * 2 + 1] = v;
    });
    index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
    q++;
  };
  for (const s of signs) {
    const w = s.widthM / 2, frac = s.widthM / (2 * H);    // the share of a 2:1 cell the face shows
    // across: + is the right of the a -> b direction (-left). f = -1: the face at -D looks back along -d,
    // at traffic rolling towards b; its viewer's right is +across. f = +1 mirrors it.
    for (const [num, f] of [[s.towardsB, -1], [s.towardsA, 1]]) {
      const i = Math.min(num, 15) - 1, col = i % COLS, row = Math.floor(i / COLS);
      const u0 = (col + 0.5 - frac / 2) / COLS, u1 = (col + 0.5 + frac / 2) / COLS;
      const v1 = 1 - row / 4, v0 = 1 - (row + 1) / 4;
      const r = -f;                                     // the viewer's right, in across
      quad(s, [[f * D, -r * w, y0, u0, v0], [f * D, r * w, y0, u1, v0], [f * D, r * w, y1, u1, v1], [f * D, -r * w, y1, u0, v1]]);
    }
    const b = [BLACK_U, BLACK_V];
    for (const c of [-1, 1]) quad(s, [[-c * D, c * w, y0, ...b], [c * D, c * w, y0, ...b], [c * D, c * w, y1, ...b], [-c * D, c * w, y1, ...b]]);
    quad(s, [[-D, -w, y1, ...b], [-D, w, y1, ...b], [D, w, y1, ...b], [D, -w, y1, ...b]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  const reseat = () => {
    for (let j = 0; j < lift.length; j++) pos[j * 3 + 1] = heightAt(ground[j * 2], ground[j * 2 + 1]) + lift[j];
    g.attributes.position.needsUpdate = true;
  };
  reseat();
  return { g, reseat };
}

export function createRunwaySigns({ runways, heightAt }) {
  const signs = layoutDistanceSigns(runways);
  const { g, reseat } = buildGeometry(signs, heightAt);
  const material = new THREE.MeshBasicMaterial({ map: atlasTexture(), side: THREE.FrontSide });
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'runwaySigns';
  mesh.frustumCulled = false; // spans every field (~60 km): always in view anyway, a few hundred quads in one draw
  return { mesh, count: signs.length, reseat };
}
