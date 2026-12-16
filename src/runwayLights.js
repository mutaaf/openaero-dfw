// Runway and approach lighting (ticket 0011), laid out from the surveyed runway ends the way
// the FAA lays it out (AC 150/5340-30): white edge lights every 200 ft, centreline lights
// every 50 ft on the long instrument runways, green threshold bars facing the approach and
// red end bars facing the rollout, and each end's approach lighting as its FAA record has it (0247,
// airports.js `als`): ALSF-2-style (2,400 ft, a light bar every 100 ft, 1,000 ft crossbar, sequenced
// flashers racing to the threshold twice a second), MALSR (1,400 ft of bars, its flashers out to
// 2,400 ft), MALS (the bars alone), REIL (two synchronized flashers beside the threshold) or none.
// One Points draw call per airport (culled off screen and beyond range); lights keep a constant on-screen size like the real thing at range,
// fade in at dusk, and are directional where real fixtures are (thresholds, ends, approach).
// The centreline is colour-coded towards the far end and the touchdown zone has its bars (0234), per
// FAA AIM 2-1-5 "In-runway lighting" and AC 150/5340-30J 3.3.1.2 / 3.3.2 / Fig. A-35: seen from the
// landing threshold the centreline is white until 3,000 ft to go, then alternates red and white
// (starting with red) to 1,000 ft to go, then is all red; the fixtures are two-way, so a light near one
// end is red one way and white the other. Touchdown zone: two rows of transverse bars of three
// unidirectional white lights (5 ft apart, the inner lights 36 ft apart) facing the threshold, every
// 100 ft from 100 ft past it to 3,000 ft, or half the runway on one under 6,000 ft.
import * as THREE from 'three';
import { courseVector } from './airports.js';
// The aircraft's landing light (0076) rides in this chunk: its own would cost the boot chunk a name.
import { createLandingLight as landingLight } from './landingLight.js';
import { createShadow } from './shadow.js';
import { createTouchdownFeel as touchdownFeel } from './touchdownFeel.js';
import { createBuffet } from './buffet.js';
import { createFuel } from './fuel.js';
import { ROAD_START, LOAD_M } from './world/serviceRoad.js';
import { nightUniforms } from './nightGround.js'; // landingLight.js imports it too: no new boot export
import { createRunwaySigns } from './runwaySigns.js';
// The touchdown's chirp and tyre smoke (0147), and with it the stall buffet's shake and rumble (0079)
// the Cessna's fuel (0162) and the ambient traffic (0080): all hook the scene the touchdown group is added to (main.js
// scene.add), so boot pays nothing for them (its 201 kB line had no room for even a constructor call).
// The landing light (0076), and with it the aircraft's ground shadow (0190), which needs the same
// three things: the shared state, the aircraft's root and terrain.js heights. In this chunk, not one
// of its own: a dynamic import adds its file list to boot's preload map (+20 B, and boot has none).
export function createLandingLight(sim, root, heightAt) {
  const light = landingLight(sim, root, heightAt);
  let shadow = null;
  light.group.addEventListener('added', () => {
    shadow ??= createShadow(light.group.parent, sim, root, heightAt);
    watchStart(light.group.parent, sim, heightAt);
  });
  return light;
}

// The Rapier world (0043): its own lazy chunk (Rapier's glue and ~1.2 MB gz of wasm), fetched once the
// player has started flying (the start screen closed) a flight at KDFW (the runway end flown is DFW's, so the
// wasm compiles on the spawn, not mid-final: device panel), or within LOAD_M of the tug's road; never at
// boot, behind the first start screen or at another airport. A check a frame, no allocation, until it loads.
let worldWatched = false;
function watchStart(scene, sim, heightAt) {
  if (worldWatched) return;
  worldWatched = true;
  const startScreen = globalThis.document?.getElementById('onboardingModal'); // none in Node tests: never loads
  const before = scene.onBeforeRender;
  let loading = false;
  scene.onBeforeRender = function (renderer, sc, camera, target) {
    before.call(this, renderer, sc, camera, target);
    if (loading || !startScreen?.classList.contains('hidden')) return;
    if (sim.activeEnd?.airport !== 'KDFW' && Math.hypot(sim.pos.x - ROAD_START.x, sim.pos.z - ROAD_START.z) >= LOAD_M) return;
    loading = true;
    import('./world/worldScene.js').then((m) => m.createWorldScene(scene, sim, heightAt)).catch(console.warn);
  };
}

export function createTouchdownFeel(sim, root, audio, reducedMotion) {
  const feel = touchdownFeel(sim, root, audio, reducedMotion);
  let buffet = null, fuel = null, traffic = false;
  feel.group.addEventListener('added', () => {
    buffet ??= createBuffet(feel.group.parent, sim, audio, reducedMotion);
    fuel ??= createFuel(feel.group.parent, sim);
    // Ambient traffic on a parallel final into DFW (0080): its own lazy chunk, fetched from here.
    if (!traffic) {
      traffic = true;
      const scene = feel.group.parent;
      import('./traffic.js').then((m) => m.createTraffic(scene, sim, () => nightUniforms.uNight.value > 0.5)).catch(console.warn);
    }
  });
  return feel;
}

const FT = 0.3048;
export const LIGHT = { edge: 0, centre: 1, threshold: 2, end: 3, approach: 4, flasher: 5, centreRed: 6, tdz: 7, beacon: 8 };
// Approach lights and flashers stand on masts; everything else is set in or beside the pavement.
// A REIL (0247) is a flasher with phase REIL_PHASE: low and frangible beside the threshold lights, not on a mast.
export const REIL_PHASE = -1;
const onMast = (kind, phase) => (kind === LIGHT.approach || kind === LIGHT.flasher) && phase !== REIL_PHASE;
// Height over the terrain: the beacon (0251) on its tower, approach lights on masts, the rest proud of the ground.
const lift = (kind, phase) => (kind === LIGHT.beacon ? BEACON_MAST_M : onMast(kind, phase) ? 1.5 : 0.4);
const COLOURS = [
  [1, 0.93, 0.78],  // edge: warm white incandescent
  [0.92, 0.95, 1],  // centreline: white
  [0.2, 1, 0.35],   // threshold: green
  [1, 0.12, 0.08],  // end: red
  [1, 0.95, 0.85],  // approach bars: white
  [0.85, 0.92, 1],  // flashers: blue-white strobes
  [1, 0.12, 0.08],  // centreline, red (the last 3,000 ft): the end bar's red
  [0.92, 0.95, 1],  // touchdown zone bars: white
  [1, 1, 1],        // airport beacon: white; the shader turns every other flash green (BEACON_GREEN)
];

// The airport beacon (0251). AIM 2-1-9 (FAA AIM, chap. 2 sec. 1, read 2026-12-16): a lighted land airport's
// beacon flashes white and green alternately, 24 to 30 flashes a minute in total; by day it is on when the
// visibility is under 3 SM or the ceiling under 1,000 ft (`beaconOn`, AIM 2-1-9's daylight note). The FAA 5010 record (AirNav,
// effective 26 November 2026) lists "Beacon: white-green (lighted land airport), operates sunset to sunrise"
// for all six fields; none is military (no doubled white flash). The record gives no beacon position, so it
// stands near the runways' geometric centre (the airport reference point's definition, FAA AC 150/5300-13), moved
// BEACON_CLEAR_M off any runway it would sit on: an approximation, not a survey. The flashes are BEACON_FPM / 60 a
// second (0.45 Hz, far under 0246's 3 Hz), each colour half as often.
export const BEACON_FPM = 27;
export const BEACON_CLEAR_M = 300; // under a 15 m mast, outside a precision runway's 7:1 transitional surface (first-timer panel)
export const BEACON_MAST_M = 15; // about 50 ft: a tower over the hangars (approximate)
export const BEACON_WIN = 0.12; // the pulse's half-width, a share of one flash interval: over half bright for 0.27 s
export const BEACON_GREEN = [0.2, 1, 0.35]; // the threshold lights' green
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
// Pure: the beacon seen at sim clock t (s, sim.simTime: frozen while paused, so a paused frame holds still): level 0-1 (1 at a flash) and whether this flash is the green one.
// The shader computes the same (VERT); under reduced motion the level holds at 0.7 and the colour still alternates.
export const beaconOn = (night, visibilitySm = 10, ceilingFt = null) => night > 0.02 || visibilitySm < 3 || (ceilingFt != null && ceilingFt < 1000);
export function beaconLight(t) {
  const k = t * BEACON_FPM / 60; // flashes since t = 0
  const f = k - Math.floor(k);
  return { level: 1 - smooth(0, BEACON_WIN, Math.min(f, 1 - f)), green: Math.floor(k + 0.5) % 2 === 1 };
}

// Distance (m) from (x, z) to a runway's surveyed centreline segment.
export function gapToRunway(r, x, z) {
  const dx = (r.bx - r.ax) / r.lengthM, dz = (r.bz - r.az) / r.lengthM;
  const t = Math.min(r.lengthM, Math.max(0, (x - r.ax) * dx + (z - r.az) * dz));
  return Math.hypot(x - (r.ax + dx * t), z - (r.az + dz * t));
}

// Pure: where an airport's beacon stands, from its runways (sim metres). The centre of the runways' midpoints; if
// that is within BEACON_CLEAR_M of any runway (a single runway, or between close parallels), it moves square to the
// first runway, left or right, the nearest spot BEACON_CLEAR_M clear of every runway's segment.
export function beaconSpot(runways) {
  let x = 0, z = 0;
  for (const r of runways) { x += (r.ax + r.bx) / 2; z += (r.az + r.bz) / 2; }
  x /= runways.length; z /= runways.length;
  const clear = (px, pz) => runways.every((r) => gapToRunway(r, px, pz) >= BEACON_CLEAR_M - 0.5);
  if (clear(x, z)) return { x, z };
  const r0 = runways[0], nx = (r0.bz - r0.az) / r0.lengthM, nz = -(r0.bx - r0.ax) / r0.lengthM;
  for (let s = 10; s < 5000; s += 10) {
    for (const side of [1, -1]) if (clear(x + nx * s * side, z + nz * s * side)) return { x: x + nx * s * side, z: z + nz * s * side };
  }
  return { x, z };
}

// The centreline light `toEndM` short of the end a pilot is rolling towards (AC 150/5340-30J 3.3.1.2):
// white, then from 3,000 ft to go red and white alternately, starting with red, then red from 1,000 ft.
export function centrelineKind(toEndM) {
  if (toEndM <= 1000 * FT) return LIGHT.centreRed;
  if (toEndM > 3000 * FT) return LIGHT.centre;
  return Math.floor((3000 * FT - toEndM) / (50 * FT) + 1e-6) % 2 === 0 ? LIGHT.centreRed : LIGHT.centre;
}

// The last touchdown zone bar, ft past the threshold (AC 3.3.2.2): 3,000 ft, or half the runway under
// 6,000 ft, on the 100 ft grid the bars are laid on.
export function tdzLastBarFt(lengthFt) {
  return lengthFt < 6000 ? Math.floor(lengthFt / 2 / 100 + 1e-9) * 100 : 3000;
}

// Pure: every light as { x, z, kind, dirX, dirZ, phase }. dir is the way the light shines
// (towards an approaching pilot), 0,0 for omnidirectional. phase orders the flashers (0 at
// the outer end, 1 at the threshold).
export function layoutRunwayLights(runways, endById) {
  const out = [];
  let airport = '', endId = '';
  // `end`: the runway end an approach light or REIL belongs to ('' for the runway's own lights).
  const add = (x, z, kind, dirX = 0, dirZ = 0, phase = 0) => out.push({ x, z, kind, dirX, dirZ, phase, airport, end: endId });
  for (const r of runways) {
    airport = r.airport;
    const [a, b] = r.ends.map(endById);
    // From a's end towards b's along the surveyed line (0234: the published heading can be 0.26° off it,
    // 13 m at the far end, which put the centreline outside the touchdown zone bars there).
    const d = { x: (r.bx - r.ax) / r.lengthM, z: (r.bz - r.az) / r.lengthM };
    const left = { x: d.z, z: -d.x };
    const half = r.widthM / 2 + 3;
    const len = r.lengthM;
    const ax = r.ax, az = r.az;
    // Edge lights: 200 ft spacing down both sides.
    const nEdge = Math.max(2, Math.round(len / (200 * FT)));
    for (let i = 0; i <= nEdge; i++) {
      const s = (i / nEdge) * len;
      for (const side of [-1, 1]) add(ax + d.x * s + left.x * half * side, az + d.z * s + left.z * half * side, LIGHT.edge);
    }
    // Centreline on the long (CAT II/III-style) runways: 50 ft spacing, colour-coded by the distance to
    // the end each way (0234). A light both directions see white stays one omnidirectional point; one
    // in either end's last 3,000 ft is two, each shining back at the pilot rolling towards that end.
    const centreline = len > 2300;
    if (centreline) {
      for (let s = 25 * FT; s < len; s += 50 * FT) {
        const x = ax + d.x * s, z = az + d.z * s;
        const towardsB = centrelineKind(len - s), towardsA = centrelineKind(s);
        if (towardsA === towardsB) add(x, z, towardsA);
        else {
          add(x, z, towardsB, -d.x, -d.z);
          add(x, z, towardsA, d.x, d.z);
        }
      }
    }
    for (const end of [a, b]) {
      const c = courseVector(end.hdgT);      // landing direction for this end
      const l = { x: c.z, z: -c.x };
      // Threshold bar (green, towards the approach) and, at the physical end, the red bar
      // seen by an aircraft rolling out towards it from the other end.
      const n = Math.max(6, Math.round(r.widthM / 3));
      for (let i = 0; i <= n; i++) {
        const o = -r.widthM / 2 + (i / n) * r.widthM;
        add(end.thrX + l.x * o, end.thrZ + l.z * o, LIGHT.threshold, -c.x, -c.z);
        add(end.endX + l.x * o + c.x * 0.6, end.endZ + l.z * o + c.z * 0.6, LIGHT.end, c.x, c.z);
      }
      // Touchdown zone bars (0234): with the centreline, each end's from 100 ft past its threshold, laid
      // along the centreline's own (surveyed) line from the threshold's point on it, facing the approach.
      if (centreline) {
        const sg = end === a ? 1 : -1, u = { x: d.x * sg, z: d.z * sg }, ul = { x: u.z, z: -u.x };
        const t0 = (end.thrX - ax) * d.x + (end.thrZ - az) * d.z;
        const ox = ax + d.x * t0, oz = az + d.z * t0;
        const last = tdzLastBarFt(len / FT) * FT + 0.01;
        for (let s = 100 * FT; s <= last; s += 100 * FT) {
          for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
            const o = side * (18 + 5 * k) * FT;
            add(ox + u.x * s + ul.x * o, oz + u.z * s + ul.z * o, LIGHT.tdz, -u.x, -u.z);
          }
        }
      }
      // Approach lights, out from the threshold against the landing direction, as this end's FAA record
      // has them (0247, end.als; an end without one, such as a test's runway, falls back to the size rule):
      // steady bars, the 1,000 ft crossbar, then the flashers out to 2,400 ft (MALS: none).
      const als = end.als ?? (len > 2300 && r.widthM >= 45 ? 'ALSF2' : 'MALSR');
      const at = (s, o) => [end.thrX - c.x * s + l.x * o, end.thrZ - c.z * s + l.z * o];
      endId = end.id;
      if (als === 'ALSF2' || als === 'MALSR' || als === 'MALS') {
        const bars = (als === 'ALSF2' ? 2400 : 1400) * FT;
        for (let s = 100 * FT; s <= bars + 1; s += 100 * FT) {
          for (let k = -2; k <= 2; k++) add(...at(s, k * 1.05), LIGHT.approach, -c.x, -c.z);
          if (Math.abs(s - 1000 * FT) < 1) {
            for (const side of [-1, 1]) for (let k = 3; k <= 12; k++) add(...at(s, side * k * 1.5), LIGHT.approach, -c.x, -c.z);
          }
        }
      }
      if (als === 'ALSF2' || als === 'MALSR') {
        const flashFrom = (als === 'ALSF2' ? 1100 : 1600) * FT, flashTo = 2400 * FT;
        for (let s = flashFrom; s <= flashTo + 1; s += 100 * FT) {
          add(...at(s, 0), LIGHT.flasher, -c.x, -c.z, (flashTo - s) / (flashTo - flashFrom));
        }
      }
      // REIL (AIM 2-1-3): a pair of synchronized flashing lights, one each side of the threshold, 40 ft
      // outside the runway edge (AC 150/5340-30), facing the approach. Phase 0 for both: they fire together,
      // at the flashers' FLASHER_HZ (the REIL's own rate is not in the sources cited here), steady under reduced motion. Their
      // phase is REIL_PHASE: the shader gives them a wider pulse, so a 30 fps frame always catches the flash.
      if (als === 'REIL') {
        for (const side of [-1, 1]) add(...at(0, side * (r.widthM / 2 + 40 * FT)), LIGHT.flasher, -c.x, -c.z, REIL_PHASE);
      }
      endId = '';
    }
  }
  // One beacon per airport (0251), omnidirectional: a rotating beacon sweeps every bearing.
  for (const id of new Set(runways.map((r) => r.airport))) {
    airport = id;
    const { x, z } = beaconSpot(runways.filter((r) => r.airport === id));
    add(x, z, LIGHT.beacon);
  }
  return out;
}

// The sequenced flashers' rate (0246): each lamp fires FLASHER_HZ times a second, under WCAG 2.3.1's
// three flashes (and the FAA's twice a second for ALSF/MALSR sequenced flashers, AC 150/5345-51).
// prefers-reduced-motion: uFlash 0, every flasher burns steady at 0.7 (api.flash reads it).
export const FLASHER_HZ = 2;

const VERT = /* glsl */`
attribute vec3 aCol;
attribute vec2 aDir;
attribute float aKind;
attribute float aPhase;
uniform float uPx, uNight, uTime, uFlash, uRwy, uBeacon, uBeaconT;
uniform float fogDensity;
varying vec3 vCol;
varying float vA;
varying float vW;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec3 toEye = normalize(cameraPosition - wp.xyz);
  float facing = 1.0;
  if (dot(aDir, aDir) > 0.0) facing = smoothstep(-0.05, 0.35, dot(normalize(aDir), normalize(toEye.xz)));
  float dist = length(cameraPosition - wp.xyz);
  float on = (0.18 + 0.82 * uNight) * (aKind > 7.5 ? uBeacon : uRwy);
  float size = mix(2.2, 5.0, uNight);
  if (aKind > 4.5 && aKind < 5.5) {
    // Sequenced flashers: one runs from the outer end to the threshold every 1 / FLASHER_HZ s.
    float t = fract(uTime * ${FLASHER_HZ.toFixed(1)});
    // The distance to the lamp's moment wraps round the cycle (a phase-0 lamp fired only from one side and a
    // frame-locked 30 fps clock could miss it every time: device panel, 0247). REILs (aPhase < 0, a lone pair)
    // get a 0.12-cycle window: brighter than half for ~60 ms, longer than a 30 fps frame. Still one flash per cycle.
    float d = abs(t - abs(aPhase) * 0.95);
    d = min(d, 1.0 - d);
    float pulse = 1.0 - smoothstep(0.0, aPhase < 0.0 ? 0.12 : 0.05, d);
    float a = mix(0.7, pulse, uFlash);
    on *= a * 1.6;
    size *= 1.0 + a * 0.8;
  }
  vec3 col = aCol;
  float w = 1.0;
  if (aKind > 7.5) {
    // The airport beacon (0251, beaconLight): a flash every ${(60 / BEACON_FPM).toFixed(2)} s, white and green in turn.
    float k = uBeaconT * ${(BEACON_FPM / 60).toFixed(4)};
    float f = fract(k);
    float pulse = 1.0 - smoothstep(0.0, ${BEACON_WIN.toFixed(2)}, min(f, 1.0 - f));
    float a = mix(0.7, pulse, uFlash);
    if (mod(floor(k + 0.5), 2.0) > 0.5) col = vec3(${BEACON_GREEN.map((v) => v.toFixed(2)).join(', ')});
    on *= a * 1.8;
    size *= 1.5 + 1.5 * a; // the strongest lamp on the field: bigger than the threshold's at any range
    w = col.r > 0.5 ? 1.0 : 0.0; // no white core on the green flash, or at its peak it clips to white
  }
  // Far edge and centreline lights shrink a little, never below a pixel and a half by day and
  // three at night. Threshold, end and approach lights and flashers (kind > 1.5), the most
  // intense lamps and the approach's transition cue (FAA AIM 2-1-1), keep their size out to
  // 10 NM: on screen, size stands for intensity, not the lamp (0068). The centreline's red and the
  // touchdown zone's bars (kinds 6, 7: 0234) are in-pavement lamps like the centreline's white.
  size *= clamp(9000.0 / (dist + 3000.0), (aKind > 1.5 && aKind < 5.5) || aKind > 7.5 ? 1.0 : 0.55, 1.4);
  // Touchdown zone bars: 100 ft apart down the runway, they stack ~9 deep per pixel on a 1 km final; a
  // smaller, dimmer sprite keeps the two rows from merging into one white band over the threshold's green.
  if (aKind > 6.5 && aKind < 7.5) { size *= 0.6; on *= 0.6; }
  gl_PointSize = max((1.5 + 1.5 * uNight) * max(1.0, uPx), size * uPx);
  // A lamp outshines the haze a surface fades into (Allard's law: lights carry ~3x the visibility),
  // so the scene's fog dims it only past a 1 SM fog's density: never on a clear or hazy day, by
  // ~2 km in 1/2 SM, and at once inside a cloud (0092: the low-ceiling ILS's in-cloud fog).
  float thick = max(0.0, fogDensity - 9.4e-4) * dist;
  vA = on * facing * exp(-thick * thick);
  vCol = col;
  vW = w;
  gl_Position = projectionMatrix * viewMatrix * wp;
  // The beacon's 15 m mast is under a pixel high from 10 NM: without a nudge the ground in front clips the lower half of its sprite.
  if (aKind > 7.5) gl_Position.z -= 0.0005 * gl_Position.w;
  // A light facing away is dark: clip it before the rasterizer sets up its quad.
  if (vA < 0.004) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}`;

const FRAG = /* glsl */`
varying vec3 vCol;
varying float vA;
varying float vW;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.0, 0.55, r);
  float halo = 1.0 - smoothstep(0.0, 1.0, r);
  vec3 c = vCol * (core * 1.6 + halo * halo * 0.6) + core * core * 0.6 * vW;
  gl_FragColor = vec4(c, vA * halo);
}`;

// Beyond this a field's lights are not drawn (about 19 NM, well past a night visual approach).
export const LIGHTS_RANGE_M = 35000;

export function createRunwayLights({ runways, endById, heightAt, reducedMotion = false }) {
  const all = layoutRunwayLights(runways, endById);
  const uniforms = {
    uPx: { value: 1 }, uNight: { value: 0 }, uTime: { value: 0 }, uFlash: { value: reducedMotion ? 0 : 1 }, uRwy: { value: 0 }, uBeacon: { value: 0 }, uBeaconT: { value: 0 },
    fogDensity: { value: 0 }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2000 }, // three fills these (fog: true)
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const group = new THREE.Group();
  group.name = 'runwayLights';
  const fields = [];
  for (const id of new Set(all.map((L) => L.airport))) {
    const lights = all.filter((L) => L.airport === id);
    const n = lights.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const dir = new Float32Array(n * 2), kind = new Float32Array(n), phase = new Float32Array(n);
    lights.forEach((L, i) => {
      pos[i * 3] = L.x; pos[i * 3 + 2] = L.z;
      // Approach lights stand on masts over the terrain; runway lights sit just proud of it.
      pos[i * 3 + 1] = heightAt(L.x, L.z) + lift(L.kind, L.phase);
      col.set(COLOURS[L.kind], i * 3);
      dir[i * 2] = L.dirX; dir[i * 2 + 1] = L.dirZ;
      kind[i] = L.kind; phase[i] = L.phase;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 2));
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.computeBoundingSphere(); // frustum culling: a field behind the camera costs nothing
    const points = new THREE.Points(g, material);
    points.name = `runwayLights:${id}`;
    points.renderOrder = 3;
    group.add(points);
    fields.push({ points, g, pos, kind, phase, n });
  }
  // The distance-remaining signs (0235): scenery by day and night, so beside the lights' group (which hides
  // by day), added to the scene the lights join; a canvas atlas, so only in a page (not Node tests).
  let signs = null;
  group.addEventListener('added', () => {
    if (signs || !globalThis.document) return;
    signs = createRunwaySigns({ runways, heightAt });
    group.parent.add(signs.mesh);
  });
  const api = {
    points: group,
    count: all.length,
    get flash() { return uniforms.uFlash.value; }, // 0: steady (reduced motion), 1: sequenced (0246)
    get signs() { return signs?.count ?? 0; },
    // Approach lights, flashers and REILs laid out for one runway end (0247; e2e reads it under ?debug).
    approachAt: (id) => all.reduce((n, L) => n + (L.end === id), 0),
    // Beacons laid out at one airport (0251; e2e reads it under ?debug).
    beaconAt: (id) => all.reduce((n, L) => n + (L.kind === LIGHT.beacon && L.airport === id), 0),
    // Re-seat on the terrain once the elevation grid arrives.
    reseat() {
      signs?.reseat();
      for (const { g, pos, kind, phase, n } of fields) {
        for (let i = 0; i < n; i++) pos[i * 3 + 1] = heightAt(pos[i * 3], pos[i * 3 + 2]) + lift(kind[i], phase[i]);
        g.attributes.position.needsUpdate = true;
        g.computeBoundingSphere();
      }
    },
    update(time, pixelRatio, night, eye, visibilitySm = 10, ceilingFt = null, simTime = time) {
      // On from dusk, and by day in low visibility (under 5 SM), as at the real fields; the beacon by its own rule (0251).
      const rwy = night > 0.02 || visibilitySm < 5, bcn = beaconOn(night, visibilitySm, ceilingFt);
      uniforms.uRwy.value = +rwy; uniforms.uBeacon.value = +bcn;
      group.visible = rwy || bcn;
      // Wrapped at whole cycles of the flashers (0.5 s) and the beacon's white-green pair (40/9 s): float32 stays exact for days.
      uniforms.uTime.value = time % 40;
      uniforms.uBeaconT.value = simTime % 40;
      uniforms.uPx.value = pixelRatio;
      uniforms.uNight.value = night;
      if (eye) {
        for (const { points, g } of fields) {
          const b = g.boundingSphere;
          points.visible = Math.hypot(b.center.x - eye.x, b.center.z - eye.z) - b.radius < LIGHTS_RANGE_M;
        }
      }
    },
  };
  if (globalThis.location && new URLSearchParams(location.search).has('debug')) window.openaeroRunwayLights = api; // e2e: switch them off for a control frame
  return api;
}
