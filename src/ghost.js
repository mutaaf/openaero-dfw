// The ghost of your best landing (ticket 0230): a see-through airplane that flies the final approach
// of this mission's personal best (bestTrack.js, 0229) beside you, and one HUD chip saying how far
// above (+) or below (−) it you are at your distance from the threshold. A lazy chunk fetched after
// boot (main.js); nothing here runs a network call, and storage that throws only means no ghost.
//
// When: a final-approach mission (kind 'final') whose best key (the mission key, @kid / @learner as
// landing.js keeps them) has a stored pack for the runway end it lands on. The pack is the last 30 s
// up to that touchdown, one point a second, in runway metres (x right of the centreline, y above the
// threshold, z past it). The ghost waits until you reach its first point's distance from the
// threshold, then flies it at the recorded speed (the sim's clock: frozen when paused); within ~25 m of
// you it fades out (beside or under you it would fill the windscreen), so it is seen once it is ahead. The sim flies
// on behind the start screen, so a player who takes over already past that point (Fly pressed late; a
// 1 NM final's track starts at its spawn) finds the ghost where it was at their distance, flying on
// from there. A mission that spawns past the track's first point gets no ghost.
// A ghost that lands first waits on its touchdown point. Hidden behind the start screen and the results
// card, while paused, in the replay, and from your touchdown on. Reduced motion: nothing moves; the best path is a row of static dots instead.
// Options: "Ghost: ON / OFF", remembered as openaero_prefs_v1.ghost (prefs.js savePrefs keeps it);
// with nothing stored it is on, but off for Kid. Pure helpers are exported for tests/unit/ghost.test.js.
import * as THREE from 'three';
import { loadBestTracks } from './bestTrack.js';
import { courseVector } from './airports.js';
import { FT_TO_M } from './constants.js';

export const PREFS_KEY = 'openaero_prefs_v1'; // prefs.js's (pinned by a unit card: a boot import would grow the boot chunk)
// A mission spawning this far past the pack's first point starts past it: no ghost (the 1 m rounding, a little drift).
export const START_SLACK_M = 30;
const NM_M = 1852; // constants.js NM_TO_M (airports.js approachSpawn: a final spawns distNm before the threshold)
// Kid's plain words: within this many feet of the ghost's height is "with it".
export const KID_WITH_FT = 15;

// A stored pack ({ v, dt, pts: [[x, y, z]], end? }) as { dt, pts: [{ x, y, z }], end }, or null.
export function trackOf(pack) {
  if (!pack || !(pack.dt > 0) || !Array.isArray(pack.pts) || pack.pts.length < 2) return null;
  const pts = [];
  for (const p of pack.pts) {
    if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) return null;
    pts.push({ x: p[0], y: p[1], z: p[2] });
  }
  return { dt: pack.dt, pts, end: typeof pack.end === 'string' ? pack.end : null };
}

// The track's duration, first point to touchdown (s).
export const trackSeconds = (track) => (track.pts.length - 1) * track.dt;

// Where the ghost is t seconds after its first point (runway metres, into `out`); null outside the track.
export function ghostAt(track, t, out = { x: 0, y: 0, z: 0 }) {
  const n = track.pts.length;
  if (!(t >= 0) || t > trackSeconds(track) + 1e-9) return null;
  const f = t / track.dt, i = Math.min(n - 2, Math.floor(f)), u = f - i;
  const a = track.pts[i], b = track.pts[i + 1];
  out.x = a.x + (b.x - a.x) * u;
  out.y = a.y + (b.y - a.y) * u;
  out.z = a.z + (b.z - a.z) * u;
  return out;
}

// The ghost's height (m above the threshold) where it was `z` metres past the threshold: the first
// stretch of the track that spans z. null before its first point or past its touchdown.
export function heightAtAlong(track, z) {
  const p = track.pts;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    const lo = Math.min(a.z, b.z), hi = Math.max(a.z, b.z);
    if (z < lo || z > hi) continue;
    return hi > lo ? a.y + (b.y - a.y) * (z - a.z) / (b.z - a.z) : Math.max(a.y, b.y);
  }
  return null;
}

// When the ghost was `z` metres past the threshold (s after its first point): the first stretch that spans z; null outside.
export function timeAtAlong(track, z) {
  const p = track.pts;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    if (z < Math.min(a.z, b.z) || z > Math.max(a.z, b.z)) continue;
    return (i + (b.z !== a.z ? (z - a.z) / (b.z - a.z) : 0)) * track.dt;
  }
  return null;
}

// Your height over the ghost's at your distance (ft, + above it); null where the ghost never was.
export function deltaFt(track, z, y) {
  const h = heightAtAlong(track, z);
  return h == null ? null : (y - h) / FT_TO_M;
}

// The chip's second line, under "vs GHOST" (a comparison, not an altitude or a warning: first-timer panel):
// Pilot the feet with a sign (U+2212 for minus); Learner the feet in words ("34 ABOVE"); Kid words alone.
// Shown up to 995 ft (nine glyphs fit the box).
export function chipText(dFt, level) {
  if (dFt == null || !Number.isFinite(dFt)) return null;
  if (level === 'kid') return Math.abs(dFt) < KID_WITH_FT ? 'WITH IT' : dFt > 0 ? 'ABOVE IT' : 'BELOW IT';
  const n = Math.min(995, Math.abs(Math.round(dFt / 5) * 5)); // 5 ft steps: the track keeps heights to 1 m
  if (level === 'learner') return n === 0 ? 'WITH IT' : `${n} ${dFt > 0 ? 'ABOVE' : 'BELOW'}`;
  return n === 0 ? '0 ft' : `${dFt > 0 ? '+' : '\u2212'}${n} ft`;
}

// The chip's box in the HUD's virtual space (main.js renderHud): over the speed tape's top
// (hudLayout.js TAPE_TOP, cy - 90), in its column (the scale runs TAPE_SCALE_W = 60 px left of its
// inner edge spdX, speedTapeX), CHIP_GAP clear of it. Off the sky, never on the horizon (cy) or a
// tape's scale. Left out (show false) where its top would be under the phone's top bar (BELOW_TOP_BAR,
// 72 screen px: a phone held sideways under ~380 px tall); s is the HUD's scale (hudScale).
// Those three constants are hudLayout.js's, pinned by a unit card (imported, they would join the boot chunk's exports).
export const CHIP_W = 60;
export const CHIP_H = 26;
export const CHIP_GAP = 4;
export const CHIP_TAPE_TOP = -90;
export const CHIP_SCALE_W = 60;
export const CHIP_BELOW_TOP_BAR = 72;
export function ghostChipRect(spdX, cy, s = 1, out = {}) {
  out.x = Math.round(spdX - CHIP_SCALE_W);
  out.y = Math.floor(cy + CHIP_TAPE_TOP - CHIP_GAP - CHIP_H); // whole px (sharp edges), never down onto the tape
  out.w = CHIP_W;
  out.h = CHIP_H;
  out.show = out.y * s >= CHIP_BELOW_TOP_BAR;
  return out;
}

// Whether the ghost is drawn this frame: switched on, a track, the flight live, not skipped, started, and
// before your touchdown (a ghost that landed first waits on its touchdown point until you do).
export function ghostShown({ on, track, live, skipped, landed, started }) {
  return !!(on && track && live && !skipped && !landed && started);
}

// The airplane's opacity by its distance from the camera (m): gone within FADE_NEAR_M (beside or under
// you it would fill the windscreen, first-timer panel), full from FADE_FAR_M.
export const FADE_NEAR_M = 25;
export const FADE_FAR_M = 70;
export const GHOST_OPACITY = 0.6;
export const fadeOpacity = (m) => GHOST_OPACITY * Math.min(1, Math.max(0, (m - FADE_NEAR_M) / (FADE_FAR_M - FADE_NEAR_M)));

// The stored choice: true / false, or null when the player never chose.
export function loadGhostPref(storage) {
  try {
    const d = JSON.parse(storage.getItem(PREFS_KEY));
    return d?.v === 1 && typeof d.ghost === 'boolean' ? d.ghost : null;
  } catch {
    return null;
  }
}
export const ghostOn = (pref, level) => (pref == null ? level !== 'kid' : pref);
// Writes the choice into openaero_prefs_v1, keeping its other fields (a record that is not v1 becomes { v: 1, ghost }).
export function saveGhostPref(storage, on, now = Date.now()) {
  let d = null;
  try { d = JSON.parse(storage.getItem(PREFS_KEY)); } catch { /* junk */ }
  try { storage.setItem(PREFS_KEY, JSON.stringify({ ...(d?.v === 1 ? d : { v: 1 }), ghost: !!on, at: now })); } catch { /* private mode */ }
}

const bestKey = (key, level) => (level === 'pilot' ? key : `${key}@${level}`); // assists.js assistBestKey (inlined)

// One draw call: a low-poly airplane (fuselage, wing, tailplane, fin) merged into one geometry, nose
// at -z as the sim's aircraft (yaw = -heading), scaled to the airframe's span.
function ghostGeometry(span) {
  const parts = [
    // [width, height, length, x, y, z] as fractions of the span
    [0.09, 0.09, 0.85, 0, 0, 0], // fuselage
    [1, 0.02, 0.14, 0, 0.02, -0.06], // wing
    [0.34, 0.015, 0.09, 0, 0.03, 0.36], // tailplane
    [0.015, 0.16, 0.11, 0, 0.1, 0.36], // fin
  ];
  const pos = [];
  for (const [w, h, l, x, y, z] of parts) {
    const box = new THREE.BoxGeometry(w * span, h * span, l * span).toNonIndexed();
    box.translate(x * span, y * span, z * span);
    pos.push(...box.getAttribute('position').array);
    box.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export function createGhost(scene, sim, live, doc = document, storage = () => localStorage) {
  const store = () => { try { return storage(); } catch { return null; } };
  const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const mat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: GHOST_OPACITY, depthWrite: false });
  let mesh = null, meshSpan = 0, dots = null;
  const st = {
    key: null, mk: undefined, lv: null, track: null, end: null, endId: null, pref: null, on: false,
    spawnZ: 0, seenBefore: false, started: false, skipped: false, landed: false, done: false, t0: 0, t: 0,
    rel: { x: 0, y: 0, z: 0 }, world: { x: 0, y: 0, z: 0 }, d: null, chip: null, chipFor: NaN, box: null, live: false, shown: false,
  };
  const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }, me = { x: 0, y: 0, z: 0 }, rect = {}, box = {};

  // Runway metres → world (approachGeometry's frame inverted: along d, across d rotated right).
  const d = { x: 0, z: 0 }; // the end's course, set at reset (no per-frame object)
  const toWorld = (p, out) => {
    const e = st.end;
    out.x = e.thrX + p.z * d.x - p.x * d.z;
    out.z = e.thrZ + p.z * d.z + p.x * d.x;
    out.y = (e.thrY ?? 0) + p.y;
    return out;
  };

  function buildDots() {
    if (dots) { scene.remove(dots); dots.geometry.dispose(); dots.material.dispose(); dots = null; }
    if (!st.track) return;
    const arr = new Float32Array(st.track.pts.length * 3);
    st.track.pts.forEach((p, i) => { toWorld(p, a); arr[i * 3] = a.x; arr[i * 3 + 1] = a.y; arr[i * 3 + 2] = a.z; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    dots = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xa5f3fc, size: 6, sizeAttenuation: false, transparent: true, opacity: 0.8, depthWrite: false }));
    dots.visible = false;
    dots.renderOrder = 4.8; // after touchdownFeel.js's 4.5, before the clouds and rain (5)
    dots.frustumCulled = false;
    scene.add(dots);
  }

  function load() {
    const m = sim.loadedMission;
    st.mk = sim.missionKey; st.lv = sim.assist;
    // The crosswind challenge keeps its best per runway end (main.js, `crosswind_today:<end id>`).
    st.key = bestKey(st.mk === 'crosswind_today' ? `${st.mk}:${st.endId}` : st.mk, st.lv);
    st.track = null;
    const s = store();
    if (s && st.end && m?.kind === 'final') {
      const t = trackOf(loadBestTracks(s).tracks[st.key]);
      if (t && (!t.end || t.end === st.endId)) st.track = t;
    }
    st.pref = s ? loadGhostPref(s) : null;
    st.on = ghostOn(st.pref, sim.assist);
    buildDots();
    syncUi();
  }

  // A new flight (main.js loadScenario): the mission's runway end, everything from the start.
  function reset() {
    const m = sim.loadedMission;
    st.end = m?.kind === 'final' ? sim.activeEnd : null;
    st.endId = st.end?.id ?? null;
    if (st.end) Object.assign(d, courseVector(st.end.hdgT));
    st.spawnZ = -(m?.distNm ?? 0) * NM_M; // where the mission put you (the sim may have flown on since)
    st.seenBefore = st.started = st.skipped = st.landed = st.done = false;
    st.t = 0;
    st.mk = undefined; // read the store again: the last flight may have set a new best
  }

  // Options: the toggle (index.html #ghostPicker), unhidden once this chunk is here.
  const picker = doc.getElementById('ghostPicker'), btn = doc.getElementById('btnGhost'), why = doc.getElementById('txtGhostWhy');
  let uiKey = '';
  function syncUi() {
    if (!btn) return;
    const has = !!st.track, fin = !!st.end, k = `${has}|${st.on}|${fin}`;
    if (k === uiKey) return;
    uiKey = k;
    btn.disabled = !has;
    btn.setAttribute('aria-pressed', String(has && st.on));
    btn.classList.toggle('active', has && st.on);
    btn.textContent = has ? (st.on ? 'Ghost: ON' : 'Ghost: OFF') : fin ? 'Ghost: none yet' : 'Ghost: finals only';
    if (why) why.textContent = has ? '' : fin ? 'Land a new personal best on this approach to fly against it next time.' : 'The ghost flies on the final-approach missions.';
  }
  if (picker) picker.classList.replace('hidden', 'flex');
  btn?.addEventListener('click', () => {
    if (!st.track) return;
    st.on = st.pref = !st.on;
    const s = store();
    if (s) saveGhostPref(s, st.on);
    syncUi();
  });

  function hide() {
    st.shown = false;
    st.chip = st.d = null;
    st.chipFor = NaN;
    if (mesh) mesh.visible = false;
    if (dots) dots.visible = false;
  }

  function update(replaying = false) {
    st.box = null;
    if (sim.missionKey !== st.mk || sim.assist !== st.lv) load(); // a new flight, mission or level: no string built per frame
    st.live = !replaying && live();
    if (!st.on || !st.track || !st.live || st.skipped || st.landed) return hide();
    const tr = st.track, e = st.end;
    const rx = sim.pos.x - e.thrX, rz = sim.pos.z - e.thrZ; // approachGeometry's frame, inline (no per-frame objects)
    me.x = -rx * d.z + rz * d.x; me.y = sim.pos.y - (e.thrY ?? 0); me.z = rx * d.x + rz * d.z;
    if (sim.onGround) { st.landed = true; return hide(); } // your touchdown: the race is over
    const z0 = tr.pts[0].z;
    if (!st.started) {
      const tj = me.z < z0 ? null : timeAtAlong(tr, me.z); // ~0 at a live crossing; after a menu, where it was at your distance
      if (st.spawnZ > z0 + START_SLACK_M || (me.z >= z0 && tj == null)) { st.skipped = true; return hide(); } // spawned past it, or past its touchdown
      if (me.z < z0) st.seenBefore = true;
      else { st.started = true; st.t0 = sim.simTime - tj; } // from its start, or where it was at your distance
    }
    st.d = st.started ? deltaFt(tr, me.z, me.y) : null;
    // The words change only when the whole feet (or Kid's band) do: no string built per frame.
    const q = st.d == null ? NaN : sim.assist === 'kid' ? (Math.abs(st.d) < KID_WITH_FT ? 0 : Math.sign(st.d) * 1e6) : Math.round(st.d);
    if (!(q === st.chipFor)) { st.chipFor = q; st.chip = chipText(st.d, sim.assist); }
    if (st.started && !st.done) {
      st.t = sim.simTime - st.t0;
      if (!ghostAt(tr, st.t, st.rel)) { st.done = true; st.t = trackSeconds(tr); ghostAt(tr, st.t, st.rel); } // landed: it waits on its touchdown point
    }
    st.shown = ghostShown(st);
    if (reduced.matches) {
      if (mesh) mesh.visible = false;
      if (dots) dots.visible = st.started || st.seenBefore;
      return;
    }
    if (dots) dots.visible = false;
    if (!st.shown) { if (mesh) mesh.visible = false; return; }
    const span = sim.spec?.wingSpanM || 11;
    if (!mesh || meshSpan !== span) {
      if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
      mesh = new THREE.Mesh(ghostGeometry(span), mat);
      mesh.renderOrder = 4.8;
      mesh.rotation.order = 'YXZ';
      meshSpan = span;
      scene.add(mesh);
    }
    toWorld(st.rel, st.world);
    mesh.position.set(st.world.x, st.world.y, st.world.z);
    st.opacity = mat.opacity = fadeOpacity(Math.hypot(st.world.x - sim.pos.x, st.world.y - sim.pos.y, st.world.z - sim.pos.z));
    if (!(st.opacity > 0)) { mesh.visible = false; return; }
    // Nose along the track half a second either side (no kinks at the 1 s points).
    const T = trackSeconds(tr);
    toWorld(ghostAt(tr, Math.max(0, st.t - 0.5), b), a);
    const ax = a.x, ay = a.y, az = a.z;
    toWorld(ghostAt(tr, Math.min(T, st.t + 0.5), b), a);
    const dx = a.x - ax, dy = a.y - ay, dz = a.z - az, hz = Math.hypot(dx, dz);
    if (hz > 0.1) mesh.rotation.set(Math.atan2(dy, hz), Math.atan2(-dx, -dz), 0);
    mesh.visible = true;
  }

  // The chip (HUD virtual px, under main.js renderHud's transform): "vs GHOST" and the height over it.
  function drawHud(ctx, spdX, cy, s) {
    if (!st.chip) return;
    const r = ghostChipRect(spdX, cy, s, rect);
    if (!r.show) return;
    box.x = r.x * s; box.y = r.y * s; box.w = r.w * s; box.h = r.h * s;
    st.box = box; // screen px, for ?debug (drawn this frame)
    ctx.fillStyle = 'rgba(2, 6, 23, 0.7)';
    ctx.strokeStyle = '#a5f3fc';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a5f3fc';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('vs GHOST', r.x + r.w / 2, r.y + 10);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(st.chip, r.x + r.w / 2, r.y + 22);
    ctx.textAlign = 'left';
  }

  const debug = () => ({
    key: st.key ?? null, hasTrack: !!st.track, end: st.endId, pref: st.pref, on: st.on, live: st.live,
    seenBefore: st.seenBefore, started: st.started, skipped: st.skipped, landed: st.landed, done: st.done, t: st.t,
    shown: st.shown, meshVisible: !!mesh?.visible, opacity: st.opacity ?? null, dotsVisible: !!dots?.visible,
    pos: st.shown && !reduced.matches ? { ...st.world } : null, // where it is drawn (faded out when within FADE_NEAR_M of you)
    rel: st.shown ? { ...st.rel } : null, deltaFt: st.d, chip: st.chip,
    chipBox: st.box && { ...st.box },
  });

  reset();
  return { update, drawHud, reset, debug };
}
