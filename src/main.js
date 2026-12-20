// OpenAero DFW: renderer, scene, 6-DOF integrator, HUD, radar, and UI wiring.
// Ported from the single-file prototype. Pure logic lives in the sibling modules
// (constants, aircraft, runways, geo, aero, input, audio); the Keeper keeps carving
// this file into focused modules with no behavior change.
import * as THREE from 'three';
import './styles.css';
import {
  M_TO_FT, FT_TO_M, NM_TO_M, KTS_TO_MPS, DEG_TO_RAD, RAD_TO_DEG, DFW_ORIGIN_LAT, DFW_ORIGIN_LON,
} from './constants.js';
import { AIRCRAFT_DATABASE } from './aircraft.js';
import { prismGeometry } from './prism.js';
import { magHeadingText } from './magvar.js';
import { LANDMARKS, landmarkPos, DOWNTOWN_DALLAS } from './landmarks.js';
import {
  RUNWAY_ENDS, RUNWAYS_GEOM, runwayEnd, runwayEndById, approachGeometry, selectActiveRunway,
  approachSpawn, takeoffSpawn, courseVector, AIM_POINT_M, AIRPORT_NAMES, papiWhite, runwayFactsText,
} from './airports.js';
import { MISSIONS, missionByKey, CROSSWIND_KEY, groupMissions, missionSun } from './missions.js';
import { missionFromLink, terrainOnly, stripDeepLink, fdmFromLink } from './deeplink.js';
import { gradeLanding, recordBest, driftAngleDeg, bestGrades, createBounceTracker, stepBounce, capBounced, recontactCrash, BOUNCE_MIN_S, GRADE_COLOURS } from './landing.js';
import { createCoach, coachSeen, markCoachSeen, BOUNCE_HIGH_FT } from './coachPrefs.js';
import { createTutor, tutorOn, setTutorOn } from './tutorPrefs.js';
import {
  localizerInterceptDeg, bankCommandForHeading, aileronForBank, glidepathGammaDeg,
  flareSinkMps, elevatorForPitch, pitchForPath, autothrottleCommand, trimAoaDeg,
} from './autopilot.js';
import {
  scenarioWeather, windVector, gustFactor, runwayWindComponents, surfaceWindFactor,
  fogDensityForVisibility, precipFogSm, metarAgeMinutes, flowForWind,
} from './weather.js';
import { createTerrainLod } from './terrainLod.js';
import { createLazyPhotoreal, photorealAllowed } from './photorealLazy.js';
import { fetchJson } from './jsonBody.js';
import { createGround, decodeDem, DEM_URL_PATH, yToFtMsl, REF_ELEV_M } from './terrain.js';
import { airAt, isaDeviationC, tasFromIas, densityAltitudeFt, thinAir } from './atmosphere.js';
import {
  headingError, isStallWarning, isGpwsWarning, isGearWarning, stallWarningKts,
  stabilizedGate, gateStep, gateVsStep, isImc, ilsDots, LOC_DOT_DEG, GS_DOT_DEG, GATE_VMC_FT, GATE_IMC_FT, stallAoaDeg, vrefFor, vrFor, landingFlaps,
  takeoffCalloutIndex, TAKEOFF_CALLOUTS, TAKEOFF_CALLOUT_HUD, TAKEOFF_CALLOUT_HUD_PLAIN, speedLimitKts, overspeedStep, OVERSPEED_FLASH_MS, bannerLastOn, bannerShown, stallSpeedKts,
} from './aero.js';
import {
  ASSIST_LEVELS, DEFAULT_ASSIST, assistConfig, createAssistState, resetAssistState, shapeControls, slewRudder,
  autoConfigure, kidTargetKts, gustAddKts, bugKts, kidFinalGuide, headwindPathRatio, updateDeparture, KID_CLIMB_GAMMA_DEG, assistBestKey, loadAssist, saveAssist,
  groundSteerRudder,
} from './assists.js';
import { keys, pilotTargets, stickFromPoint, combineTargets, throttleFromPoint, trimDirection, touchGroundRudder, tillerShare, keyCode } from './input.js';
import { trimStep, trimSpeedKts, clampTrim, takeoffTrimAoaDeg } from './trim.js';
import { createWakeLock } from './wakeLock.js';
import { TIME_MODES, sunPreset, sunDirection, skyForSun, defaultTimeMode } from './sun.js';
import { nightUniforms, cityLightsFor, setCityLights } from './nightGround.js';
import { loadCleanView, saveCleanView, loadBigHud, saveBigHud } from './viewPrefs.js';
import { loadLeftHanded, saveLeftHanded } from './handPrefs.js';
import { loadPrefs, savePrefs } from './prefs.js';
import { TICK, touchdownPattern, alertPattern, createAlertEdge, buzz, hapticsSupported, loadHaptics, saveHaptics } from './haptics.js';
import {
  headingBoxTop, HEADING_BOX_H, takeoffCallTop, TAKEOFF_CALL_H, TAKEOFF_CALL_W, cameraFovDeg,
  windBoxRect, altCaptionRect, ALT_CAPTION_H, speedTapeX, altTapeX, ALT_BOX, windArrowDeg, windReadout, nearRunwayForWind, fixed1, speedLimitBand,
  ilsBarOffsetPx, ILS_PX_PER_DOT, ILS_MAX_DOTS, ILS_BOX_HALF, coachOverHud, hudScale, spdLabelRect, SPD_LABEL_DY, SPD_COLOR, SPD_PLATE,
} from './hudLayout.js';
import { stepFlightModel, trimThrottle, dihedralAileron, rollHoldScale } from './flightModel.js';
import { radioAltitudeM } from './gear.js';
import { seedSystems, stepSystems, gearLocked, gearInTransit, systemsOf, AUTOBRAKE_LABELS } from './systems.js';
import { createResScale, stepResScale, resetResScale } from './resScale.js';
import { createCaption, plainCaption, captionWords } from './captions.js';
// The drills' loaders (drills.js, 0243): fetched as this module starts, so it is here before boot's first
// loadScenario and a deep-linked drill's chunk waits on no extra round trip (a failed fetch is tried again).
let drillsChunk = import('./drills.js');
const drills = () => drillsChunk.catch(() => (drillsChunk = import('./drills.js')));
// Boot-budget trim (0078): one short name for the ~200 element lookups.
const byId = (id) => document.getElementById(id);

// --- Simulation State ---
const sim = {
  paused: false,
  pitchIn: 0, rollIn: 0, // the player's own stick, before the assists (upset.js, 0174)
  aircraftKey: 'b738',
  spec: AIRCRAFT_DATABASE.b738,

  // 6-DOF Rigid Body States (World Frame)
  pos: new THREE.Vector3(0, 390, 7408), // 4 NM on KDFW 35C
  vel: new THREE.Vector3(0, -3.6, -72),
  quat: new THREE.Quaternion(),
  angVel: new THREE.Vector3(0, 0, 0),

  // Flight Parameters
  iasKts: 140, tasKts: 144, gsKts: 122, mach: 0.22,
  vsiFpm: -700, aglFt: 1270, raFt: 1258, mslFt: 1876, loadFactor: 1,
  aoaDeg: 2.4, betaDeg: 0,

  // Controls
  throttle: 0.44, elevInput: 0, aileronInput: 0, rudderInput: 0,
  flapsIndex: 2, flapAngles: [0, 10, 25, 40], // labels for airframes without spec.flapDetentsDeg
  spoilers: 0, // ground spoiler extension 0–1 (flightModel.js)
  propAil: 0, // the aileron the prop's torque takes (flightModel.js, 0194)
  aoaPrevRad: null, aoaRateF: 0, // the α-rate damping's last α and filtered α̇ (flightModel.js Cmα̇, 0202)
  gateVsFpm: null, // the lagged vertical speed the stabilized gate reads (aero.js gateVsStep)
  gearDown: true, brakesOn: false, onGround: false,
  // Systems (systems.js): the levers above are commands; gearPos/flapDeg/brakePress/
  // reverserPos are where things are. autobrake 0 OFF, 1–3, 4 MAX; reverseCmd the reverse levers.
  autobrake: 0, reverseCmd: false,
  speedLimitKts: null, overspeed: false, stallOnT: -1, alertOnT: -1, // the flaps' / VMO limit and its warning latch (0127)
  stallKts: null, // the 1 g stall speed for where the flaps are, the tape's red band (0128)
  groundY: 0, // terrain height under the aircraft (terrain.js), sim Y
  // Air (atmosphere.js): y = 0 is KDFW's elevation; ISA + the METAR's temperature/altimeter
  mslOffsetM: REF_ELEV_M, isaDevC: 0, altimInHg: 29.92, sigma: 1,
  fm: { stepFlightModel, trimThrottle, rollHoldScale }, // the traffic's flight model (traffic.js, 0080)

  // Autopilot
  apMaster: false, apHdgHold: false, apAltHold: false, apApproach: false,
  apPrevIasKts: null, apIasRate: 0, apGsIntegral: 0, apGsEndId: null, apAt: { trim: 0 }, // autothrottle / glidepath filter state
  targetHdgDeg: 360, targetAltFt: 1880,
  hudHdg: '', // the HUD heading box's text (0078), for tests

  // Camera System
  cameraMode: 0,
  cameraNames: ['Cockpit 3D', 'Orbit Chase', 'Spotter Flyby', 'Wing Tip', 'ATC Tower', 'Tail Drone'],
  orbitYaw: 0, orbitPitch: 0.2, orbitDist: 48,
  mouseYoke: false,

  // Environment & Layers
  timeOfDayMode: 0,
  satelliteEnabled: true,
  // Weather (weather.js): today's METARs from the edge Worker, or labelled scenario weather
  wx: scenarioWeather(),
  wxByIcao: {},
  // Today's crosswind challenge (ticket 0018): exists only while live METARs do
  crosswindMission: null,
  dynamicMissions: [],
  loadedMission: null,
  windVec: new THREE.Vector3(),
  windNowKts: 0,
  // The HUD wind readout's text (0075), refreshed with the ribbon once a second
  hudWind: windReadout(scenarioWeather(), null),
  hudScale: 1, // the canvas HUD's scale on a tablet (0218, hudLayout.js hudScale; handleResize)
  coachTopFoot: 0, // 0244: the top-slot coach card's foot, screen px, with HUD text Large on an upright phone (placeCoach)
  simTime: 0,

  // Touchdown detection for the landing grade (landing.js)
  wasOnGround: false,
  airborneTime: 0,
  lastAirVsi: 0,
  landingGraded: false,
  lastLanding: null,
  audioEnabled: false,
  lastCalloutIdx: -1,
  // Takeoff callouts (0035, aero.js takeoffCalloutIndex): last one called (-1 at brake
  // release), the words called so far this roll, and until when the HUD shows the last
  takeoffCalloutIdx: -1,
  takeoffCalls: [],
  takeoffCallShownUntil: 0,
  // Stabilized-approach gate (ticket 0020): armed above the gate, evaluated once on the way down
  gateState: { armed: false, armFt: GATE_VMC_FT, done: false }, // aero.js gateStep
  gate: null, // { gateHeight, stable, failing[], runway, iasKt } for this approach, or null
  gateLines: [], // HUD lines for the failing items, built once at the gate
  gateShownUntil: 0, // sim time until which the HUD shows the verdict
  // Go-around drill (0047, goAround.js): the missed approach after an unstabilized gate;
  // null on every other mission
  goAround: null,
  // Stall recovery drill (0087, stallDrill.js): its state on that mission, else null
  stallDrill: null,
  wake: null, // the wake-turbulence lesson (0115, wake.js): its state on that mission, the jet ahead's path (traffic.js)
  shortField: null, // the short-field landing lesson (0181, shortField.js): its approach, touchdown and roll
  noFlap: null, // the no-flap landing lesson (0210, noFlap.js): its approach speed, float and roll
  softLanding: null, // the soft-field landing lesson (0256, softLanding.js): its level-off, nose wheel, brakes and roll
  wingLow: null, // the wing-low crosswind lesson (0188, wingLow.js): its wind, its touchdown
  touchYaw: 0, // the touch pedals (0188): shown on the wing-low lesson, -1..1 (+ = right)
  // Dead-stick challenge (0036, deadStick.js): its state on that mission, and the dead engine
  deadStick: null,
  engineOut: null, // engine failure after takeoff (0104, engineOut.js)
  softField: null, // the soft-field takeoff lesson (0182, softField.js): its roll, lift-off and ground-effect leg
  shortTakeoff: null, // the short-field takeoff lesson (0225, shortTakeoff.js): the brakes, the roll, the lift-off and the 50 ft
  xwTakeoff: null, // the crosswind takeoff lesson (0220, xwTakeoff.js): its wind, the roll's aileron and line, the climb's track
  surfaceMu: null, // that lesson's soft surface: the tyres' rolling μ in place of the runway's (gear.js)
  rto: null, // rejected takeoff drill (0107, rto.js)
  windshear: null, // microburst windshear drill (0112, windshear.js)
  engineFailed: false,

  // Input channels merged by combineTargets(): on-screen stick (touch/drag) and gamepad
  stick: { x: 0, y: 0, active: false },
  tilt: null, // phone tilt steering (0231, tilt.js): { x, y, active } in the stick's units once switched on
  touchTrim: 0, // the touch trim rocker held: +1 nose up, -1 nose down (0094)
  trimUsed: false, // the player has trimmed this flight: the hold-to-trim stand-in stops
  mouseStick: { x: 0, y: 0 }, // direct mouse yoke position (M), read by the assists

  // Assist level (assists.js, ticket 0042): 'kid' | 'learner' | 'pilot' (raw)
  assist: DEFAULT_ASSIST,

  // Approach guidance target (airports.js); re-picked twice a second from what you're lined up on
  activeEnd: null,
  missionKey: 'kdfw_35c_final',
  approach: { distM: 0, crossM: 0, heightAbovePathM: 0, pathHeightM: 0 },
  // ILS deviations in dots (0123, + = right of / above), on the stabilized gate's antennas.
  ilsLocDots: 0, ilsGsDots: 0, ilsLocBarPx: null, ilsGsBarPx: null,
  rwySelectTimer: 0,
  pad: null,
  inputSource: 'keyboard',
  papiWhite: null, // white lamps on the active runway's PAPI (null = no runway ahead)
};

// Math vectors
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const simCanvas = byId('simCanvas');
const hudCanvas = byId('hudCanvas');
const hudCtx = hudCanvas.getContext('2d');
const mapCanvas = byId('mapCanvas');
const mapCtx = mapCanvas.getContext('2d');

let renderer, scene, camera, ambientLight, sunLight;
let aircraftRoot, terrainGroup, terrainLod, photoreal;
const runwayMeshes = []; // runway surface + markings: hidden under the photoreal mesh
let animRefs = { flame: null, parts: null, model: null };
let papiLamps = null; // THREE.Points, 4 lamps per runway end (RUNWAY_ENDS order)

// Render resolution: the device's pixel ratio capped at 2, stepped down on slow frames (0026).
const resScale = createResScale(window.devicePixelRatio || 1);
let resCounting = false, saver; // saver: the battery saver (0238, saver.js, lazy): ≤ ~30 frames drawn a second, ratio ≤ 1, resScale held
// WebGL context lost and not yet restored (0034); see the webglcontextlost handler.
// unsupported: WebGL could not start at all (0248): the start screen says so and Fly stays disabled.
const gfx = { lost: false, pausedIt: false, hidPaused: false, reloadTimer: 0, unsupported: false };

try {
  renderer = new THREE.WebGLRenderer({
    canvas: simCanvas,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(resScale.ratio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  // Program validation forces a synchronous GPU round-trip per shader; three recommends it
  // off in production. It stays on in `npm run dev`, where shader bugs get caught.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
} catch (err) {
  renderer = undefined; // a half-made renderer is no renderer
  gfx.unsupported = true; // boot() shows #gfxNone (0248); three has already logged why
  console.warn('Three.js renderer init failure:', err.message);
}

scene = new THREE.Scene();
scene.background = new THREE.Color(0x38bdf8); // behind the sky dome; only seen if it fails
scene.fog = new THREE.FogExp2(0x94a3b8, 0.000035);
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
// The atmosphere, the real stars and Moon over DFW, and the METAR's clouds (skyDome.js):
// its own chunk, loaded right after boot; until then the sky is the plain haze colour.
let skyDome = null;
let layerFog = null; // layerFog.js (0252), carried by the sky dome's chunk: the METAR's ceiling layer fogs the camera
let clearFog = scene.fog.density; // the report's own visibility (refreshWeather)
let runwayLights = null;
let windsocks = null; // windsock.js (0027), lazy
let landingLight, tdFeel; // landingLight.js (0076), touchdownFeel.js (0147): lazy, in the runway lights' chunk
// Landing replay (0019, lazy): the last 30 s at 20 Hz of sim time, REPLAY on the results card.
let replayLib = null, replayBuf = null, replaying = null;
let _sockT = 0;

camera = new THREE.PerspectiveCamera(cameraFovDeg(window.innerWidth, window.innerHeight), window.innerWidth / window.innerHeight, 0.5, 95000);

// three ≥ r155 uses physically based light units: Lambert/Standard BRDFs divide by π,
// so the r128-era intensities are scaled by π to keep the same exposure (docs/THREE-UPGRADE.md).
const LIGHT_SCALE = Math.PI;

ambientLight = new THREE.AmbientLight(0xdbeafe, 0.85 * LIGHT_SCALE);
scene.add(ambientLight);

sunLight = new THREE.DirectionalLight(0xfffbeb, 1.4 * LIGHT_SCALE);
sunLight.position.set(-4500, 7500, 3500);
scene.add(sunLight);
// The real sun over DFW (sun.js), placed by placeSun() before the terrain bakes its relief.
const sun = { elevationDeg: 50, azimuthDeg: 210 };
const _sunVec = { x: 0, y: 0, z: 0 };

// Every spoken callout is captioned (0117), sound on or off; the line clears itself in renderLoop.
const captionEl = byId('calloutCaption');
// Each call is its own no-wrap span (one that fits the line), so a joined line breaks between calls.
const caption = createCaption((t) => {
  captionEl.replaceChildren(...t.split(' · ').flatMap((w, i) => {
    const s = document.createElement('span');
    if (w.length <= 26) s.className = 'whitespace-nowrap';
    s.textContent = w;
    return i ? [' · ', s] : [s];
  }));
  captionEl.classList.toggle('hidden', !t);
});
const sayCaption = (t, queued) => caption.say(sim.assist === 'pilot' ? captionWords(t) : plainCaption(captionWords(t)), performance.now() / 1000, queued);
// Sound (audio.js) is a lazy chunk fetched at boot (0243): nothing plays before a tap anyway. A tap that comes
// before it (a slow phone) makes the AudioContext then, inside the gesture as iOS asks, and the chunk starts on it.
let audio = null, tapCtx = null;
import('./audio.js').then((m) => { audio = m.createAudio(sim, updateAudioButton, sayCaption); if (tapCtx) { audio.init(tapCtx); if (sim.paused) audio.pause(true); } }).catch(console.warn);
function initAudio() {
  if (audio) audio.init();
  else try { (tapCtx ||= new (window.AudioContext || window.webkitAudioContext)()).resume?.(); } catch { /* no Web Audio: silent */ }
}

function updateAudioButton() {
  const txt = byId('txtAudioState');
  const btn = byId('btnAudio');
  if (sim.audioEnabled) {
    txt.textContent = 'ON';
    txt.className = 'text-emerald-400 font-bold';
    btn.classList.add('active');
  } else {
    txt.textContent = 'OFF';
    txt.className = 'text-amber-400 font-bold';
    btn.classList.remove('active');
    audio?.mute();
  }
}

// Real ground (terrain.js): one height model for physics and drawing. The streamed imagery
// (terrainLod.js) is draped on it and writes depth, so hills hide what is behind them.
// Surfaces lying on the imagery use polygon offset, which scales with depth precision and
// so holds at any distance (ticket 0002): the runway surface and markings are pulled in
// front of the imagery, the base plane is pushed behind everything.
const ground = createGround(RUNWAYS_GEOM);
const GROUND_ORDER = { imagery: -5, base: -4, runway: -3, marking: -2 }; // base after imagery: depth rejects it
const GROUND_OFFSET = { base: 8, runway: -2, marking: -4 };

// The ground is unlit: satellite imagery already carries real sunlight, and since three r151
// Lambert lights every pixel, which on a full-screen ground costs more than everything else
// combined on software GL. Each ground material is tinted with exactly what Lambert would
// give a flat, up-facing surface under the current lights (applyGroundLight); terrain
// relief gets its shading baked into vertex colours (terrainLod.js).
const groundMats = [];
const _tint = new THREE.Color();
const _sunTint = new THREE.Color();
const _sunDir = new THREE.Vector3();
function groundMaterial(opts, order, offsetKey) {
  const off = GROUND_OFFSET[offsetKey] ?? 0;
  const decal = off < 0; // runway surface and markings: drawn over the imagery, no depth write
  const m = new THREE.MeshBasicMaterial({
    ...opts,
    depthWrite: !decal,
    side: decal ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: off !== 0,
    polygonOffsetFactor: Math.sign(off),
    polygonOffsetUnits: off,
  });
  m.userData.order = order;
  m.userData.baseColor = m.color.clone();
  groundMats.push(m);
  applyGroundLight(m);
  return m;
}
function applyGroundLight(only) {
  const nDotL = Math.max(0, _sunDir.copy(sunLight.position).normalize().y);
  _sunTint.copy(sunLight.color).multiplyScalar(sunLight.intensity * nDotL);
  _tint.copy(ambientLight.color).multiplyScalar(ambientLight.intensity).add(_sunTint).multiplyScalar(1 / Math.PI);
  for (const m of only ? [only] : groundMats) m.color.copy(m.userData.baseColor).multiply(_tint);
  if (!only) terrainLod?.setTint(_tint);
  // Photoreal tiles take the same light, relative to full day (Google's photos are daylit).
  nightUniforms.uGroundTint.value.copy(_tint).multiplyScalar(1 / DAY_TINT);
  setCityLights(cityLightsFor(sun.elevationDeg));
}
// Luminance of the flat-ground tint under the high noon sun (skyForSun(60)).
const DAY_TINT = (() => {
  const k = skyForSun(60);
  const c = new THREE.Color(k.ambient).multiplyScalar(k.ambientIntensity)
    .add(new THREE.Color(k.sun).multiplyScalar(k.sunIntensity * Math.sin(60 * DEG_TO_RAD)));
  return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
})();

// Append an axis-aligned quad (in a runway's local frame) to a flat position array,
// rotated by `rot` around Y and translated to (ox, oz). y is the height above ground.
function pushQuad(arr, ox, oz, rot, lx, lz, w, l, y) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const pts = [[lx - w / 2, lz - l / 2], [lx + w / 2, lz - l / 2], [lx + w / 2, lz + l / 2], [lx - w / 2, lz + l / 2]];
  const world = pts.map(([px, pz]) => [ox + px * c + pz * s, oz - px * s + pz * c]);
  for (const i of [0, 2, 1, 0, 3, 2]) arr.push(world[i][0], y, world[i][1]);
}

// Runway surfaces sit on the ground model, which on a runway is the plane through its
// surveyed end elevations (so the quads follow the real slope; no DEM needed).
function flatMesh(positions, material, order) {
  for (let i = 0; i < positions.length; i += 3) positions[i + 1] += ground.heightAt(positions[i], positions[i + 2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = order;
  return mesh;
}

function buildRunways() {
  const surface = [];
  const marks = [];
  for (const r of RUNWAYS_GEOM) {
    // Local frame: +Z runs from the le end towards the he end (along the le heading).
    const rot = Math.PI - r.hdgT * DEG_TO_RAD;
    const half = r.lengthM / 2;
    pushQuad(surface, r.cx, r.cz, rot, 0, 0, r.widthM, r.lengthM, 0);
    // Centreline: 120 ft stripes with 80 ft gaps.
    for (let z = -half + 120; z < half - 120; z += 61) pushQuad(marks, r.cx, r.cz, rot, 0, z, 0.9, 36.6, 0);
    // Each end: piano keys at the landing threshold, aiming-point bars, side stripes.
    r.ends.forEach((id, i) => {
      const e = runwayEndById(id);
      const sign = i === 0 ? -1 : 1; // le end sits at local -Z, he end at +Z
      const thrZ = sign * (half - e.displacedM);
      const inward = -sign;
      const keyW = 1.8, keys = Math.max(4, Math.floor((r.widthM - 6) / 3.6));
      for (let k = 0; k < keys; k++) {
        const x = -((keys - 1) * 3.6) / 2 + k * 3.6;
        pushQuad(marks, r.cx, r.cz, rot, x, thrZ + inward * 26, keyW, 45, 0);
      }
      pushQuad(marks, r.cx, r.cz, rot, 0, thrZ + inward * 1.5, r.widthM - 2, 3, 0); // threshold bar
      for (const side of [-1, 1]) {
        pushQuad(marks, r.cx, r.cz, rot, side * r.widthM * 0.22, thrZ + inward * (AIM_POINT_M + 22), 9, 45, 0);
      }
    });
    for (const side of [-1, 1]) pushQuad(marks, r.cx, r.cz, rot, side * (r.widthM / 2 - 1), 0, 0.9, r.lengthM, 0);
  }
  runwayMeshes.push(flatMesh(surface, groundMaterial({ color: 0x1c2029 }, GROUND_ORDER.runway, 'runway'), GROUND_ORDER.runway));
  scene.add(runwayMeshes[0]);
  const markMat = new THREE.MeshBasicMaterial({
    color: 0xf1f5f9, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: GROUND_OFFSET.marking,
  });
  runwayMeshes.push(flatMesh(marks, markMat, GROUND_ORDER.marking));
  scene.add(runwayMeshes[1]);

  // PAPI: four lamps left of every runway end, abeam the aiming point. Drawn as one
  // Points object with a constant on-screen size, the way real lights read from miles out.
  const lampPos = new Float32Array(RUNWAY_ENDS.length * 4 * 3);
  const lampCol = new Float32Array(RUNWAY_ENDS.length * 4 * 3);
  RUNWAY_ENDS.forEach((e, ei) => {
    const d = courseVector(e.hdgT);
    const left = { x: d.z, z: -d.x };
    for (let i = 0; i < 4; i++) {
      const off = e.widthM / 2 + 15 + i * 9;
      const k = (ei * 4 + i) * 3;
      lampPos[k] = e.thrX + d.x * AIM_POINT_M + left.x * off;
      lampPos[k + 2] = e.thrZ + d.z * AIM_POINT_M + left.z * off;
      lampPos[k + 1] = ground.heightAt(lampPos[k], lampPos[k + 2]) + 1.5;
      lampCol[k] = 1; lampCol[k + 1] = 0.13; lampCol[k + 2] = 0.13;
    }
  });
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.BufferAttribute(lampPos, 3));
  lampGeo.setAttribute('color', new THREE.BufferAttribute(lampCol, 3));
  papiLamps = new THREE.Points(lampGeo, new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, vertexColors: true }));
  scene.add(papiLamps);

  // Runway and approach lights (ticket 0011): their own chunk, after boot.
  import('./runwayLights.js').then(({ createRunwayLights, createLandingLight, createTouchdownFeel }) => {
    runwayLights = createRunwayLights({ runways: RUNWAYS_GEOM, endById: runwayEndById, heightAt: ground.heightAt, reducedMotion });
    scene.add(runwayLights.points);
    scene.add((landingLight = createLandingLight(sim, () => aircraftRoot, ground.heightAt)).group); // the landing light (0076)
    scene.add((tdFeel = createTouchdownFeel(sim, () => aircraftRoot, { get ctx() { return audio?.ctx; } }, reducedMotion)).group);
  }).catch(console.warn); // the failed import names its chunk
  // A wind cone by every runway end's touchdown zone, in its field's METAR wind (0027).
  import('./windsock.js').then(({ createWindsocks }) => {
    windsocks = createWindsocks({ runways: RUNWAYS_GEOM, endById: runwayEndById, heightAt: ground.heightAt, gustAt: gustFactor, surfaceFactor: surfaceWindFactor, reducedMotion });
    scene.add(windsocks.group);
  }).catch(console.warn);
  import('./replay.js').then((m) => { replayLib = m; replayBuf = m.createReplayBuffer(); }).catch(() => {});
}

function buildSatelliteTerrain() {
  terrainGroup = new THREE.Group();

  // Base regional fallback ground plane
  // Below the lowest DEM point, beyond the imagery ring.
  const basePlane = new THREE.Mesh(new THREE.PlaneGeometry(160000, 160000), groundMaterial({ color: 0x1b281f }, GROUND_ORDER.base, 'base'));
  basePlane.rotation.x = -Math.PI / 2;
  basePlane.position.y = -90;
  basePlane.renderOrder = GROUND_ORDER.base;
  terrainGroup.add(basePlane);

  // Esri satellite imagery, streamed by distance: ~2 m/px under the aircraft, coarse at the
  // horizon, ±60 km around DFW (terrainLod.js + tileTree.js). Low down, the ground near the
  // aircraft goes one (phone, tablet) or two (computer) zoom levels deeper, unless resScale has
  // stepped down or the battery saver is on (0249).
  const phone = window.innerWidth < 700, maxZoom = phone ? 15 : 16;
  terrainLod = createTerrainLod({
    scene: terrainGroup, ground, renderOrder: GROUND_ORDER.imagery,
    maxZoom, deepZoom: maxZoom + (phone || touchOnly ? 1 : 2), deepOk: () => !resScale.rung && !saver?.on,
    anisotropy: Math.min(4, renderer?.capabilities.getMaxAnisotropy() || 1),
    sunDir: reliefSunDir(),
  });
  applyGroundLight();
  loadDem();

  photoreal = createLazyPhotoreal({
    scene, camera, renderer,
    base: import.meta.env.BASE_URL,
    storage: safeStorage(),
    isMobile: window.innerWidth < 700,
    runwayEnds: RUNWAY_ENDS,
    onActive: () => setPhotorealMode(true),
    onUnavailable: () => setPhotorealMode(false),
  });

  scene.add(terrainGroup);
  buildRunways();

  // Stand-in landmarks at their true coordinates and heights (landmarks.js). Each one is a
  // top-level object so seatLandmarks() stands it on its own ground, not a neighbour's.
  const place = (key, obj) => {
    const p = landmarkPos(key);
    obj.position.x = p.x; obj.position.z = p.z;
    obj.userData.landmark = key;
    scene.add(obj);
    landmarks.push(obj);
    return obj;
  };
  const tower = (key, w, color) => {
    const h = LANDMARKS[key].heightM;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshLambertMaterial({ color }));
    m.position.y = h / 2;
    return place(key, m);
  };

  // Bank of America Plaza with emerald green perimeter outline
  const boa = tower('bankOfAmericaPlaza', 58, 0x1e293b);
  const neon = new THREE.Mesh(new THREE.BoxGeometry(60, LANDMARKS.bankOfAmericaPlaza.heightM, 2), new THREE.MeshBasicMaterial({ color: 0x10b981 }));
  neon.position.z = 30;
  boa.add(neon);
  const named = [boa, tower('jpmorganChaseTower', 48, 0x334155), tower('renaissanceTower', 48, 0x0f293a),
    tower('comericaBankTower', 52, 0x3d352e)];

  // Reunion Tower: shaft up to the geodesic ball at the top
  const reunionH = LANDMARKS.reunionTower.heightM;
  const reunion = new THREE.Group();
  const rShaft = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, reunionH - 36, 12), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
  rShaft.position.y = (reunionH - 36) / 2;
  reunion.add(rShaft);
  const rBall = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 16), new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true }));
  rBall.position.y = reunionH - 18;
  reunion.add(rBall);
  named.push(place('reunionTower', reunion));

  // Generic towers fill the core between Reunion and the Chase tower (north-east of BoA),
  // clear of the named ones.
  for (let i = 0; i < 24; i++) {
    const ang = i * 0.92;
    const rad = 180 + (i % 5) * 110;
    const x = DOWNTOWN_DALLAS.x + 250 + Math.cos(ang) * rad, z = DOWNTOWN_DALLAS.z - 250 + Math.sin(ang) * rad;
    if (named.some((o) => Math.max(Math.abs(o.position.x - x), Math.abs(o.position.z - z)) < 60)) continue;
    const bh = 80 + (i * 27) % 110;
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(36, bh, 36), new THREE.MeshLambertMaterial({ color: i % 2 === 0 ? 0x1e293b : 0x273549 }));
    bldg.position.set(x, bh / 2, z);
    scene.add(bldg);
    landmarks.push(bldg);
  }

  // Margaret Hunt Hill Bridge: one arch over the 184 m main span, along the deck
  const bridge = LANDMARKS.margaretHuntHillBridge;
  const bridgeGroup = new THREE.Group();
  bridgeGroup.rotation.y = -bridge.spanBearingDeg * DEG_TO_RAD;
  const archR = 92;
  const bridgeArch = new THREE.Mesh(new THREE.TorusGeometry(archR, 3.5, 8, 32, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  bridgeArch.scale.y = bridge.heightM / archR;
  bridgeArch.rotation.y = Math.PI / 2;
  bridgeGroup.add(bridgeArch);
  place('margaretHuntHillBridge', bridgeGroup);

  // Arlington AT&T Stadium: a drum up to the top of its roof arches (no detailed model)
  const attH = LANDMARKS.attStadium.heightM;
  const att = new THREE.Mesh(new THREE.CylinderGeometry(150, 130, attH, 24), new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
  att.position.y = attH / 2;
  place('attStadium', att);

  // Fort Worth (0253): plain prisms to the cited heights (footprints and colours are stand-ins, not surveyed)
  tower('burnettPlaza', 50, 0x1f2937);
  tower('bankOfAmericaTowerFw', 44, 0x64748b);
  seatLandmarks();
}

function safeStorage() {
  try { return window.localStorage; } catch { return null; }
}

// Photoreal on: Google's mesh has the real ground, runways, buildings and landmarks, so our
// imagery, runway surfaces and stand-in landmarks step aside (PAPIs and lights stay), and
// the credits switch to Google's logo + the data providers of the tiles on screen.
let photorealOn = false;
function setPhotorealMode(on) {
  photorealOn = on;
  const sat = sim.satelliteEnabled;
  terrainLod?.setVisible(sat && !on);
  for (const m of runwayMeshes) m.visible = !on;
  for (const o of landmarks) o.visible = !on;
  photoreal?.setVisible(sat);
  byId('creditsFree').classList.toggle('hidden', on);
  byId('creditsGoogle').classList.toggle('hidden', !on);
}

// Landmarks stand on the real ground; their own y is the height above it.
const landmarks = [];
function seatLandmarks() {
  for (const o of landmarks) {
    if (o.userData.baseY === undefined) o.userData.baseY = o.position.y;
    o.position.y = o.userData.baseY + ground.heightAt(o.position.x, o.position.z);
  }
}

// The baked elevation grid (scripts/bake-terrain.mjs): gzip, decompressed natively.
// Until it arrives the ground is flat at y 0 away from the airports (runways are already
// at their real heights), so nothing waits on it.
async function loadDem() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}${DEM_URL_PATH}`);
    if (!res.ok || !res.body || typeof DecompressionStream === 'undefined') return;
    const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    ground.setDem(decodeDem(new Uint8Array(raw)));
    terrainLod.redrape();
    seatLandmarks();
    runwayLights?.reseat();
    windsocks?.reseat();
  } catch (err) {
    console.warn('Terrain elevation unavailable, flying on flat ground:', err.message);
  }
}

function buildAircraft(type) {
  if (aircraftRoot) {
    scene.remove(aircraftRoot);
    // Free the primitive's own buffers (the glTF copies share the cached model's: keep those).
    aircraftRoot.traverse((o) => { if (o.userData.own) { o.geometry.dispose(); o.material.dispose(); } });
  }
  aircraftRoot = new THREE.Group();
  animRefs = { flame: null, parts: null, model: null };

  // Shaders & materials
  const fuselageWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.25, roughness: 0.35 });
  const airlineBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.35, roughness: 0.3 });
  const cockpitGlass = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.1 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.4 });
  const fanMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const surfaceMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.3, roughness: 0.4 });
  // A control surface (0063): a pivot named for surfaces.js on the hinge line (local +X
  // along it, `yaw` for a swept hinge), the box hanging `d` aft of it.
  const hinged = (name, x, y, z, w, h, d, { yaw = 0, pitch = 0, aft = d / 2, mat = surfaceMat } = {}) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, y, z);
    pivot.rotation.set(pitch, yaw, 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.z = aft;
    pivot.add(m);
    return pivot;
  };

  if (type === 'b738') {
    // --- Boeing 737-800 NG ---
    const plane = new THREE.Group();

    // Streamlined Fuselage using Lathe Geometry
    const points = [];
    points.push(new THREE.Vector2(0.01, -18));
    points.push(new THREE.Vector2(0.9, -17.2));
    points.push(new THREE.Vector2(1.5, -16.0));
    points.push(new THREE.Vector2(1.88, -14.0));
    points.push(new THREE.Vector2(1.88, 12.0));
    points.push(new THREE.Vector2(1.5, 15.0));
    points.push(new THREE.Vector2(0.8, 17.5));
    points.push(new THREE.Vector2(0.01, 18.5));
    const fuseGeo = new THREE.LatheGeometry(points, 24);
    const fuseMesh = new THREE.Mesh(fuseGeo, fuselageWhite);
    fuseMesh.rotation.x = Math.PI / 2;
    plane.add(fuseMesh);

    // Cockpit Eyebrow Windshield
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 1.8), cockpitGlass);
    glass.position.set(0, 0.85, -14.6);
    glass.rotation.x = -0.22;
    plane.add(glass);

    // Airline cheatline livery strip
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.82, 0.45, 24), airlineBlue);
    stripe.position.set(0, 0.1, -1);
    plane.add(stripe);

    // Swept Main Wings with Airfoil Shape
    // The old extrusion's outline before its 8 cm bevel and its thickness (0.35 + 2 x 0.08 m), flat-sided.
    const wingLGeo = prismGeometry([[0, -3.2], [-17.5, 2.5], [-17.5, 4.0], [0, 1.2]], -0.08, 0.43);
    const wingLMesh = new THREE.Mesh(wingLGeo, fuselageWhite);
    wingLMesh.rotation.x = Math.PI / 2;
    wingLMesh.position.set(0, -0.2, 0);
    plane.add(wingLMesh);

    // Mirrored Right Wing
    const wingRMesh = wingLMesh.clone();
    wingRMesh.scale.set(-1, 1, 1);
    plane.add(wingRMesh);

    // Flaps inboard, ailerons outboard, hinged just ahead of the trailing edge (swept 9°).
    const teSweep = Math.atan2(2.8, 17.5), teZ = (x) => 1.2 + 2.8 * x / 17.5 - 0.1;
    for (const [side, sgn] of [['L', -1], ['R', 1]]) {
      const yaw = -sgn * teSweep;
      plane.add(hinged(`ctl_flap_${side}`, sgn * 5.6, -0.38, teZ(5.6), 7.0, 0.12, 0.7, { yaw }));
      plane.add(hinged(`ctl_aileron_${side}`, sgn * 13.2, -0.38, teZ(13.2), 5.6, 0.12, 0.6, { yaw }));
    }

    // Blended Winglets
    [-17.5, 17.5].forEach((wx, idx) => {
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.4, 1.2), airlineBlue);
      winglet.position.set(wx, 1.1, 3.2);
      winglet.rotation.z = idx === 0 ? 0.2 : -0.2;
      plane.add(winglet);
    });

    // Twin CFM56-7B Turbofan Engines with Spinning Intake Fans
    [-5.8, 5.8].forEach((ex, idx) => {
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.05, 4.4, 20), fuselageWhite);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(ex, -1.35, -1.2);
      plane.add(nacelle);

      const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.08, 8, 20), titaniumMat);
      intakeRing.position.set(ex, -1.35, -3.4);
      plane.add(intakeRing);

      // The fan disc in a holder whose Z is the engine's axis: surfaces.js spins it about Z.
      const fan = new THREE.Group();
      fan.name = idx === 0 ? 'fan_L' : 'fan_R';
      fan.position.set(ex, -1.35, -3.2);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.1, 16), fanMat);
      disc.rotation.x = Math.PI / 2;
      fan.add(disc);
      plane.add(fan);

      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.55, 1.4, 16), titaniumMat);
      exhaust.rotation.x = -Math.PI / 2;
      exhaust.position.set(ex, -1.35, 1.4);
      plane.add(exhaust);

    });

    // Vertical Stabilizer / Tail Fin
    const vStabGeo = prismGeometry([[0, 0], [0, 6.8], [2.8, 6.5], [5.2, 0]], -0.05, 0.37);
    const vStab = new THREE.Mesh(vStabGeo, airlineBlue);
    vStab.rotation.y = Math.PI / 2;
    vStab.position.set(0.16, 1.6, 11.5);
    plane.add(vStab);
    // The rudder on the fin's trailing edge (z 11.5, the fin's prism spans x 0.11–0.53).
    plane.add(hinged('ctl_rudder', 0.32, 4.4, 11.55, 0.26, 4.4, 1.1, { mat: airlineBlue }));

    // Horizontal Stabilizers, the elevator hinged on their trailing edge
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.22, 2.0), fuselageWhite);
    hStab.position.set(0, 1.2, 16.1);
    plane.add(hStab);
    plane.add(hinged('ctl_elevator', 0, 1.2, 17.1, 11.0, 0.16, 0.9));

    aircraftRoot.add(plane);

  } else if (type === 'c172') {
    // --- Cessna 172S Skyhawk ---
    const cGroup = new THREE.Group();

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 4.4), fuselageWhite);
    cabin.position.set(0, 0.15, -0.2);
    cGroup.add(cabin);

    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.72, 1.8, 16), fuselageWhite);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0, -3.1);
    cGroup.add(nose);

    const windowMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1 });
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.7, 1.1), windowMat);
    windshield.position.set(0, 0.55, -1.2);
    windshield.rotation.x = -0.35;
    cGroup.add(windshield);

    // High Wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.18, 1.25), fuselageWhite);
    wing.position.set(0, 0.95, -0.6);
    cGroup.add(wing);
    // Flaps inboard, ailerons outboard, on the trailing edge (0.4 m of the 1.65 m chord).
    for (const [side, sgn] of [['L', -1], ['R', 1]]) {
      cGroup.add(hinged(`ctl_flap_${side}`, sgn * 1.85, 0.95, 0.025, 2.3, 0.1, 0.4));
      cGroup.add(hinged(`ctl_aileron_${side}`, sgn * 4.25, 0.95, 0.025, 2.5, 0.1, 0.4));
    }

    // Propeller
    const prop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 0.06), fanMat);
    prop.position.set(0, 0, -4.05);
    prop.name = 'prop';
    cGroup.add(prop);

    // Tail: fin and rudder (raked), stabilizer and elevator
    const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.0, 1.1), airlineBlue);
    vTail.position.set(0, 1.1, 3.35);
    vTail.rotation.x = 0.3; // the fin leans aft
    cGroup.add(vTail);
    cGroup.add(hinged('ctl_rudder', 0, 1.3, 3.9, 0.12, 1.5, 0.5, { pitch: 0.3, mat: airlineBlue })); // clear of the elevator

    const hTail = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.45), fuselageWhite);
    hTail.position.set(0, 0.35, 3.82);
    cGroup.add(hTail);
    cGroup.add(hinged('ctl_elevator', 0, 0.35, 4.05, 3.4, 0.08, 0.35));

    aircraftRoot.add(cGroup);

  } else {
    // --- F-16C Fighting Falcon ---
    const fGroup = new THREE.Group();

    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 11.5, 16), titaniumMat);
    fuse.rotation.x = Math.PI / 2;
    fGroup.add(fuse);

    const radome = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.75, 3.8, 16), fanMat);
    radome.rotation.x = -Math.PI / 2;
    radome.position.set(0, 0, -7.6);
    fGroup.add(radome);

    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, transparent: true, opacity: 0.65 })
    );
    canopy.scale.set(0.85, 0.72, 2.8);
    canopy.position.set(0, 0.62, -3.5);
    fGroup.add(canopy);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(9.96, 0.14, 3.3), titaniumMat);
    wings.position.set(0, 0, 0.55);
    fGroup.add(wings);
    // Flaperons (flaps and ailerons in one), all-moving stabilators, rudder.
    for (const [side, sgn] of [['L', -1], ['R', 1]]) {
      fGroup.add(hinged(`ctl_aileron_${side}`, sgn * 2.6, 0, 2.2, 2.8, 0.1, 0.7));
      fGroup.add(hinged(`ctl_elevator_${side}`, sgn * 2.2, 0, 5.1, 2.4, 0.1, 1.8, { aft: 0.2 }));
    }

    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 2.2), airlineBlue);
    vFin.position.set(0, 1.7, 4.0);
    fGroup.add(vFin);
    fGroup.add(hinged('ctl_rudder', 0, 1.7, 5.1, 0.14, 2.8, 0.6, { mat: airlineBlue }));

    const flame = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.55, 3.5, 12), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    flame.rotation.x = Math.PI / 2;
    flame.position.set(0, 0, 7.8);
    fGroup.add(flame);
    animRefs.flame = flame;

    aircraftRoot.add(fGroup);
  }

  aircraftRoot.traverse((o) => { if (o.isMesh) o.userData.own = true; });
  rigSurfaces(animRefs, aircraftRoot);
  scene.add(aircraftRoot);
  ads?.paint(aircraftRoot);
  attachDetailedModel(type);
}

// Moving parts (0063, src/surfaces.js): a small chunk loaded after boot. Until it arrives
// the surfaces sit at neutral; a model attached meanwhile brings its own rig.
let surfaces = null;
const surfacesReady = import('./surfaces.js').then((m) => { surfaces = m; return m; });
function rigSurfaces(refs, root) {
  surfacesReady.then((m) => { if (!refs.parts) refs.parts = m.rigParts(root); }).catch(() => {});
}

// The detailed glTF model (ticket 0045) replaces the primitive stand-in once it has loaded.
// It loads only after the first Fly (src/aircraftModel.js, the loader and the model are
// their own chunks and file: nothing at boot); if it fails, the primitive stays. A model that
// arrives after the aircraft was changed is dropped.
let detailedModelsArmed = false;
function attachDetailedModel(type) {
  const refs = animRefs;
  if (detailedModelsArmed) import('./aircraftModel.js').then((m) => m.attachModel(aircraftRoot, type, import.meta.env.BASE_URL, refs, () => refs === animRefs))
    .then(() => ads?.paint()).catch(console.warn); // the error names the chunk or the model's URL
}

// --- Stabilized-approach gate (ticket 0020) ----------------------------------------
// Armed above the gate (500 ft above the runway in VMC, 1,000 ft in IMC), evaluated once
// as the aircraft descends through it on the final (aero.js gateStep). A go-around re-arms
// it for the next approach. Per frame it is scalars only; objects are made once, at the gate.
function checkStabilizedGate() {
  const end = sim.activeEnd;
  if (!end || sim.onGround || sim.engineFailed) return; // no "go around" without an engine
  if (sim.windshear) return; // the windshear drill (0112): its warning, not the gate, calls the escape
  const gs = sim.gateState;
  const aaeFt = (sim.pos.y - end.thrY) * M_TO_FT;
  const gateFt = isImc(sim.wx) ? GATE_IMC_FT : GATE_VMC_FT;
  const ap = sim.approach;
  // On the final: within 18 m per ft of gate height (3x the 3° path's distance to the gate:
  // a steep dive from a 4 NM final still counts, a tour 15 km out doesn't) and 3 loc dots.
  let locDots = 0;
  if (gs.armed && aaeFt <= gs.armFt && sim.vel.y < 0) locDots = ilsDots(ap.crossM, ap.distM + locPastThresholdM(end), LOC_DOT_DEG);
  const onFinal = ap.distM > 0 && ap.distM < gs.armFt * 18 && Math.abs(locDots) <= 3;
  const step = gateStep(gs, aaeFt, gateFt, sim.vel.y < 0, onFinal);
  if (step === 'reset') sim.gate = null;
  if (step !== 'evaluate') return;
  const gate = sim.gate = stabilizedGate({
    iasKt: sim.iasKts, vref: sim.shortField ? sfdLib.GATE_VREF : sim.softLanding ? slLib.GATE_VREF : vrefFor(sim.spec, sim.flapsIndex), gustAddKts: coachGustKts(), vsFpm: sim.gateVsFpm ?? sim.vsiFpm, gearDown: gearLocked(sim),
    // The two landing notches (737: 30°/40°, 172: 20°/30°), set and there (not in transit).
    flapsOk: flapsLanding(lessonFlaps()), // 0181: the short-field lesson's 30°
    // The wake lesson (0115): above the 3° path up to a path past the jet's touchdown point is on path (wake.js).
    glideDevDots: ilsDots(sim.wake?.end.id === end.id ? wakeLib.gateHeightAbovePathM(sim.wake, ap.heightAbovePathM) : ap.heightAbovePathM, ap.distM + AIM_POINT_M, GS_DOT_DEG), locDevDots: locDots,
    vmc: gs.armFt === GATE_VMC_FT,
  });
  gate.runway = end.id;
  gate.iasKt = Math.round(sim.iasKts);
  gate.vsFpm = Math.round(sim.gateVsFpm ?? sim.vsiFpm); // what SINK read (lagged, aero.js gateVsStep)
  // HUD lines, 3 items each, built here so drawing them allocates nothing.
  sim.gateLines = [0, 3].map((i) => gate.failing.slice(i, i + 3).join(' · '));
  sim.gateShownUntil = sim.simTime + 6;
  if (!gate.stable) audio?.callout('unstabilized, go around');
}

// --- Go-around drill (ticket 0047, goAround.js) -------------------------------------
// After the gate calls "unstabilized, go around" on the drill, the climb away is graded on
// the results card at 500 ft; landing anyway is capped (checkTouchdown). Scalars per frame.
// goAround.js is a lazy chunk, loaded with the drill (loadScenario), not at boot.
let goAroundLib = null;
// The landing flaps (aero.js landingFlaps) or more set, and there (not in transit).
const flapsLanding = (lf = landingFlaps(sim.spec)) => sim.flapsIndex >= lf && sim.flapPos >= lf - 0.001;
const _gaIn = { gate: null, aaeFt: 0, vsFpm: 0, iasKts: 0, throttle: 0, flapsIndex: 0, onGround: false };
// The missed approach is flown (and coached) from the call until it is over (goAround.js:
// 2,000 ft, or descending again for another approach).
const goAroundActive = () => {
  const ga = sim.goAround?.phase;
  return (ga === 'goAround' || ga === 'complete') && !sim.onGround;
};
function checkGoAround() {
  const ga = sim.goAround;
  if (!ga) return;
  // Height above the drill's runway, whichever runway the airplane ends up over (a landing
  // on 35L after the call is still a landing the gate said not to make).
  const end = ga.end;
  _gaIn.gate = sim.gate && sim.gate.runway === end.id ? sim.gate : null;
  _gaIn.aaeFt = (sim.pos.y - end.thrY) * M_TO_FT;
  _gaIn.vsFpm = sim.vsiFpm;
  _gaIn.iasKts = sim.iasKts;
  _gaIn.throttle = sim.throttle;
  _gaIn.flapsIndex = sim.flapsIndex;
  _gaIn.onGround = sim.onGround;
  const step = goAroundLib.goAroundState(ga, _gaIn);
  // Kid: the airplane flies the go-around itself (full power, climb away, as after a takeoff).
  if (step === 'goAround' && assistConfig(sim.assist)?.autoThrottle) assistState.departing = true;
  if (step !== 'complete') return;
  const cfg = assistConfig(sim.assist);
  const result = goAroundLib.gradeGoAround({
    callFt: ga.callFt, lowFt: ga.lowFt, gateFt: ga.gate ? ga.gate.gateHeight : GATE_VMC_FT,
    minIasKts: ga.minIasKts, vrefKts: vrefFor(sim.spec, ga.callFlaps), climbFpm: ga.climbFpm,
    // Kid's assist flies the flaps (assists.js autoConfigure): not the player's to score.
    flapsUp: cfg?.autoConfig ? null : sim.flapsIndex < ga.callFlaps,
  });
  let best = { isNewBest: false, best: null };
  try { best = recordBest(window.localStorage, assistBestKey(sim.missionKey, sim.assist), result); } catch { /* storage unavailable */ }
  showResults(result, best, end, ga.gate);
}

// A drill's card: its personal best, the coach cleared (the card pauses the flight), the results.
function drillCard(result, place) {
  let best = { isNewBest: false, best: null };
  try { best = recordBest(window.localStorage, assistBestKey(sim.missionKey, sim.assist), result); } catch { /* storage unavailable */ }
  updateCoach(0);
  showResults(result, best, place, null);
}

// The drills' lazy chunks: `lib` if already here, else fetched by its name in drills.js (0243: the loaders'
// own lazy chunk, so the boot chunk holds one import() for them all); `arm` sets the drill
// up only if its mission is still the one loaded (another may have been picked meanwhile).
function loadDrill(mission, lib, name, arm) {
  const go = (m) => { if (sim.loadedMission === mission) arm(m); };
  if (lib) go(lib);
  else drills().then((d) => d[name]()).then(go).catch(console.warn); // the failed import names its chunk
}

function startGoAroundDrill(mission) {
  sim.goAround = null;
  if (mission.goAround) loadDrill(mission, goAroundLib, 'goAround', (lib) => {
    goAroundLib = lib;
    sim.goAround = lib.createGoAround();
    sim.goAround.end = runwayEnd(mission.airport, mission.rwy);
    // Kid's autothrottle holds the drill's fast approach speed down to the gate (the hands-
    // off guide still flies the path), so the gate calls it and Kid sees the go-around. On a gusty day applyAssists adds
    // the bug's gust share (0219), as the gate's FAST limit does: the drill stays fastKts over the raised bug.
    sim.goAround.holdKts = sim.spec.vrefKts + 5 + (mission.fastKts ?? 0);
  });
}

// --- Stall recovery drill (ticket 0087, stallDrill.js) ------------------------------
// Slow the Cessna at idle until the wing stalls, then recover: graded on the results card
// once it climbs away (or fails). stallDrill.js is a lazy chunk, loaded with the drill.
let stallLib = null;
let stallRoot = null; // powerOnStall.js, both stall drills' chunk (0191): kept, so FLY AGAIN arms at once
let aircraftBeforeMission = null; // yours, while a mission flies its own airframe (the drill's)
let sunBeforeMission = null; // your When? choice, while a night or dusk mission flies its own (0060)
let sunPickedFor = null; // the mission you picked a When? on: its reloads (METAR, assist, FLY AGAIN) keep your pick
const _stIn = { t: 0, dt: 0, altFt: 0, aglFt: 0, aoaDeg: 0, stallAoaDeg: 0, vsFpm: 0, bankDeg: 0, pullIn: 0, throttle: 0, iasKts: 0, warnKts: 0, hdgDeg: 0, pitchDeg: 0, flapsIndex: 0 };
let stallPullIn = 0; // the player's back stick this sub-step, before the assists
let towerLib = null;
let drillCoach = false; // the drill is always coached (its only instructions) until Skip
const stallLive = () => sim.stallDrill && sim.stallDrill.phase !== 'complete' && sim.stallDrill.phase !== 'failed';
function checkStallDrill(dt) {
  const st = sim.stallDrill;
  if (!st) return;
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  _stIn.t = sim.simTime; _stIn.dt = dt;
  _stIn.altFt = sim.pos.y * M_TO_FT; _stIn.aglFt = sim.aglFt;
  _stIn.aoaDeg = sim.aoaDeg; _stIn.stallAoaDeg = stallAoaDeg(sim.spec, sim.flapsIndex);
  _stIn.vsFpm = sim.vsiFpm; _stIn.bankDeg = -_euler.z * RAD_TO_DEG;
  _stIn.pullIn = stallPullIn; _stIn.throttle = sim.throttle;
  _stIn.iasKts = sim.iasKts; _stIn.warnKts = stallWarningKts(sim.spec, sim.flapsIndex);
  _stIn.hdgDeg = -_euler.y * RAD_TO_DEG; _stIn.pitchDeg = _euler.x * RAD_TO_DEG; _stIn.flapsIndex = sim.flapsIndex; // the power-on drill's (0191)
  const step = stallLib.stallDrillState(st, _stIn);
  if (step !== 'complete' && step !== 'failed') return;
  const result = stallLib.gradeStallRecovery(stallLib.stallResultInput(st, sim.assist === 'kid', sim.aglFt));
  drillCard(result, stallLib.STALL_PLACE);
}

// --- Dead-stick challenge (ticket 0036, deadStick.js) -------------------------------
// The engine has failed (sim.engineFailed: no power whatever the throttle): glide to Addison.
// The touchdown is graded on Addison's runway, made or missed; deadStick.js is a lazy chunk.
let deadLib = null;
// --- Traffic pattern (ticket 0048, pattern.js): sim.pattern = { end, traffic } on that mission
let patLib = null;
// --- Engine failure after takeoff (ticket 0104, engineOut.js): sim.engineOut on those missions;
// the engine quits at the mission's height (engineOutStep), then the dead-stick's rules apply.
let eoLib = null;
// --- Rejected takeoff (ticket 0107, rto.js): sim.rto on that mission; an engine fire warning below
// V1 on the roll, graded when the 737 stops (or overruns, runs off, or takes off).
let rtoLib = null;
function checkRto() {
  const ev = sim.rto && !rtoLib.rtoDone(sim.rto) && rtoLib.rtoStep(sim.rto, sim);
  if (!ev) return;
  // Kid: the plane rejects for you, and keeps rejecting (thrust idle, autobrake MAX as the RTO
  // setting does), whatever the throttle is pushed to.
  if (sim.rto.phase === 'fire' && sim.assist === 'kid') {
    sim.throttle = 0; sim.reverseCmd = false;
    if (!sim.autobrakeActive) sim.autobrake = 4;
  }
  if (ev === 'fire') return;
  byId('masterAlertBanner').classList.add('hidden'); // the card pauses the flight: no warning frozen under it
  const result = rtoLib.gradeRto(sim.rto, sim.assist === 'kid');
  drillCard(result, rtoLib.RTO_END);
}
// --- Microburst windshear (ticket 0112, windshear.js): sim.windshear on that mission; the shear
// starts at 600 ft on the final (its air added in updateWind), graded when out of it (or not).
let wsLib = null;
function checkWindshear(dt) {
  const ev = sim.windshear && wsLib.shearLive(sim.windshear) && wsLib.shearStep(sim.windshear, sim, dt);
  if (ev === 'warning') audio?.callout('windshear, windshear, windshear');
  // The escape is flown by hand (the training aid's manual one): ILS AUTO stays off until out of it.
  if (sim.windshear?.phase === 'warning') { sim.apMaster = false; sim.apApproach = false; }
  if (ev !== 'clear' && ev !== 'failed') return;
  byId('masterAlertBanner').classList.add('hidden');
  const result = wsLib.gradeShear(sim.windshear, sim.assist === 'kid');
  drillCard(result, wsLib.SHEAR_END);
}

let ifrLib = null; // lowIfr.js (0092)
// --- Steep turns (ticket 0161, steepTurns.js): sim.steepTurns on that mission, graded after both
// turns (or not finished); null once graded, so KEEP FLYING is free flight.
let stLib = null;
function checkSteepTurns(dt) {
  const ev = sim.steepTurns && stLib.steepStep(sim.steepTurns, sim, dt);
  if (ev !== 'complete' && ev !== 'failed') return;
  const result = stLib.gradeSteepTurns(sim.steepTurns, sim.assist === 'kid');
  sim.steepTurns = null;
  drillCard(result, stLib.STEEP_PLACE);
}
// The ground-reference lessons (0211 turns around a point, aroundPoint.js; 0223 the rectangular course, rectCourse.js;
// 0224 S-turns, sTurns.js): one at a time in sim.groundRef, grLib its chunk (all export the same calls), its poles in the scene; graded after two
// circles or laps; kept once graded (its wind flies on for KEEP FLYING), ended by another mission or airframe.
const grLibs = []; // aroundPoint.js, rectCourse.js, sTurns.js (0224) once loaded
let grLib = null, grMarker = null;
function checkGroundRef(dt) {
  const st = sim.groundRef;
  if (!st) return;
  grLib.seatMarker(st, grMarker, ground.heightAt); // the DEM can arrive after the poles
  const ev = grLib.simStep(st, sim, dt, cockpitEntered && !modalOpen());
  if (ev === 'complete' || ev === 'failed') drillCard(grLib.grade(st, sim.assist === 'kid'), grLib.PLACE);
}
function endGroundRef() {
  if (!sim.groundRef) return;
  sim.groundRef = null;
  scene.remove(grMarker);
  refreshWeather(); // the lesson's wind goes with it
}
// Unusual attitudes (0174, upset.js): handed over once the player is flying; graded when level (or not).
let upLib = null;
function checkUpset(dt) {
  const ev = sim.upset && upLib.upsetSimStep(sim.upset, sim, dt, cockpitEntered && !modalOpen());
  if (ev !== 'done' && ev !== 'failed') return;
  const result = upLib.gradeUpset(sim.upset, sim.assist);
  sim.upset = null;
  drillCard(result, upLib.UPSET_PLACE);
}
// Slow flight (0164, slowFlight.js): timed from when the player starts flying; graded after the hold (or not).
let sfLib = null;
function checkSlowFlight(dt) {
  const ev = sim.slowFlight && sfLib.slowSimStep(sim.slowFlight, sim, dt, cockpitEntered && !modalOpen());
  // Kid's autothrottle: the slow-down's integral trim is not the hold's (wound up, it sagged the Cessna under the band).
  if (ev === 'holding' && sim.assist === 'kid') sim.apAt.trim = 0;
  if (ev !== 'complete' && ev !== 'failed') return;
  const result = sfLib.gradeSlowFlight(sim.slowFlight, sim.assist === 'kid');
  sim.slowFlight = null;
  drillCard(result, sfLib.SLOW_PLACE);
}
// Emergency descent (0209, emergencyDescent.js): timed from when the player starts flying; graded after the level-off (or not).
let edLib = null;
let edWordsShown = 0; // emergencyDescent.js descentWordsRev at the last render
function checkEmergencyDescent(dt) {
  const ev = sim.emergencyDescent && edLib.descentSimStep(sim.emergencyDescent, sim, dt, cockpitEntered && !modalOpen());
  if (ev === 'leveling' && sim.assist === 'kid') sim.apAt.trim = 0; // Kid's autothrottle comes back on from idle (as slow flight's hold)
  if (ev !== 'complete' && ev !== 'failed') return;
  const result = edLib.gradeEmergencyDescent(sim.emergencyDescent, sim.assist === 'kid');
  sim.emergencyDescent = null;
  drillCard(result, edLib.ED_PLACE);
}
// Wake turbulence (0115, wake.js): once the player is flying, the jet ahead lands on the same runway (traffic.js
// spawns it on sim.wake.ready and records its path); the player's wheels are checked against that path.
let wakeLib = null;
function checkWake(dt) {
  const w = sim.wake;
  if (!w) return;
  if (!w.ready) { if (!cockpitEntered || modalOpen()) return; w.ready = true; }
  const e = w.end, r = e.hdgT * DEG_TO_RAD;
  wakeLib.wakeStep(w, (sim.pos.x - e.thrX) * Math.sin(r) - (sim.pos.z - e.thrZ) * Math.cos(r), sim.pos.y, sim.onGround, dt);
}
// Short-field landing (0181, shortField.js): the approach speed and flaps below 500 ft, the touchdown, the brakes and the stop.
let sfdLib = null;
const _sfIn = { alongM: 0, crossM: 0, aglFt: 0, vsFpm: 0, iasKts: 0, flapsFull: false, onGround: false, gsKts: 0, braking: false, wx: null };
// Soft-field takeoff (0182, softField.js): the nose wheel on the roll, the lift-off, the ground-effect leg; graded at 200 ft.
let sfoLib = null;
function checkSoftField(dt) {
  const f = sim.softField;
  if (!f || sfoLib.softFieldDone(f) || !cockpitEntered || modalOpen()) return;
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  if (sfoLib.softFieldSimStep(f, sim, _euler.x * RAD_TO_DEG, dt) !== 'done') return;
  sim.surfaceMu = null; // the soft surface is the lesson's takeoff only: a landing after the card rolls on the runway
  drillCard(sfoLib.gradeSoftField(f, sim.assist === 'kid'), f.end);
}
// Short-field takeoff (0225, shortTakeoff.js): from the brake release to the lift-off and 50 ft; graded at 200 ft.
let stoLib = null;
function checkShortTakeoff(dt) {
  const f = sim.shortTakeoff;
  if (!f || stoLib.shortTakeoffDone(f) || !cockpitEntered || modalOpen()) return;
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  if (stoLib.shortTakeoffSimStep(f, sim, _euler.x * RAD_TO_DEG, dt) === 'done') drillCard(stoLib.gradeShortTakeoff(f, sim.assist === 'kid', sim.assist === 'learner'), f.end);
}
// Crosswind takeoff (0220, xwTakeoff.js): the aileron into the wind and the centreline on the roll, the climb's track; graded at 200 ft.
let xtLib = null;
function checkXwTakeoff(dt) {
  const f = sim.xwTakeoff;
  if (!f || xtLib.xwTakeoffDone(f) || !cockpitEntered || modalOpen()) return;
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  const was = f.phase;
  const done = xtLib.xwTakeoffSimStep(f, sim, (-_euler.y * RAD_TO_DEG + 360) % 360, -_euler.z * RAD_TO_DEG, dt) === 'done';
  if (was === 'roll' && f.phase !== 'roll') sim.touchYaw = 0; // the roll's latched touch pedal is not the climb's (first-timer panel)
  if (done) drillCard(xtLib.gradeXwTakeoff(f, sim.assist === 'kid', sim.assist === 'learner'), f.end);
}
function checkShortField(dt) {
  const f = sim.shortField;
  if (!f || !cockpitEntered || modalOpen()) return;
  const g = f.end === sim.activeEnd ? sim.approach : approachGeometry(f.end, sim.pos); // no per-step objects on the lesson's runway
  const s = _sfIn;
  s.alongM = -g.distM; s.crossM = g.crossM; s.aglFt = sim.aglFt; s.vsFpm = sim.vsiFpm; s.iasKts = sim.iasKts; s.flapsFull = flapsLanding(sfdLib.FULL_FLAPS);
  s.onGround = sim.onGround; s.gsKts = sim.gsKts; s.braking = sim.brakesOn || sim.autobrakeActive; s.wx = sim.wx;
  sfdLib.shortFieldStep(f, s, dt);
}
// No-flap landing (0210, noFlap.js): the approach speed below 500 ft, the float, the touchdown and the stop (_sfIn's fields).
let nfLib = null;
// The lever is stuck while the lesson flies, and before its chunk arrives (an aircraft switch away and back ends it).
const flapsStuck = () => !!sim.noFlap || (!!sim.loadedMission?.noFlap && !nfLib && sim.aircraftKey === sim.loadedMission.aircraft);
function checkNoFlap(dt) {
  const f = sim.noFlap;
  if (!f || (f.stopped && sim.onGround) || !cockpitEntered || modalOpen()) return; // after the graded stop, until it flies again
  const g = f.end === sim.activeEnd ? sim.approach : approachGeometry(f.end, sim.pos);
  const s = _sfIn;
  s.alongM = -g.distM; s.crossM = g.crossM; s.aglFt = (sim.pos.y - sim.groundY - sim.spec.gearHeight) * M_TO_FT; s.vsFpm = sim.vsiFpm; s.iasKts = sim.iasKts;
  s.onGround = sim.onGround; s.gsKts = sim.gsKts; s.wx = sim.wx;
  nfLib.noFlapStep(f, s, dt);
}
// Soft-field landing (0256, softLanding.js): the band, the power in the level-off, the touchdown, the nose wheel, the brakes, the stop.
let slLib = null;
const _slIn = { alongM: 0, crossM: 0, aglFt: 0, vsFpm: 0, iasKts: 0, onGround: false, gsKts: 0, throttle: 0, noseOn: false, pitchDeg: 0, pitchRateDps: 0, brakePress: 0, wx: null };
function checkSoftLanding(dt) {
  const f = sim.softLanding;
  if (!f) return;
  sim.surfaceMu = f.end === sim.activeEnd ? slLib.SURFACE_MU : null; // soft on the lesson's runway only, not the next field's (device panel)
  if ((f.stopped && sim.onGround) || !cockpitEntered || modalOpen()) return; // after the graded stop, until it flies again
  const g = f.end === sim.activeEnd ? sim.approach : approachGeometry(f.end, sim.pos);
  const s = _slIn;
  s.alongM = -g.distM; s.crossM = g.crossM; s.aglFt = (sim.pos.y - sim.groundY - sim.spec.gearHeight) * M_TO_FT; s.vsFpm = sim.vsiFpm; s.iasKts = sim.iasKts;
  s.onGround = sim.onGround; s.gsKts = sim.gsKts; s.throttle = sim.throttle; s.wx = sim.wx; s.brakePress = sim.brakePress ?? 0;
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  // The nose tyre's load (gear.js); JSBSim reports none: the nose is on its wheel when the pitch is under 2° there.
  s.noseOn = sim.wheelLoads && !jsbsim?.flies(sim.aircraftKey) ? sim.wheelLoads[0] > 0 : sim.onGround && _euler.x * RAD_TO_DEG < 2;
  s.pitchDeg = _euler.x * RAD_TO_DEG; s.pitchRateDps = sim.angVel.x * RAD_TO_DEG;
  slLib.softLandingStep(f, s, dt);
}
// Wing-low crosswind landing (0188, wingLow.js): the touchdown's bank into the wind, the nose against the runway, the first main.
let wlLib = null;
const _wlIn = { aglFt: 0, onGround: false, bankRightDeg: 0, noseHdgT: 0, pitchDeg: 0, loads: null, driftKts: 0 };
function checkWingLow(dt) {
  const w = sim.wingLow;
  if (!w || !cockpitEntered || modalOpen()) return;
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  const s = _wlIn;
  s.aglFt = (sim.pos.y - sim.groundY - sim.spec.gearHeight) * M_TO_FT; s.onGround = sim.onGround;
  s.bankRightDeg = -_euler.z * RAD_TO_DEG; s.noseHdgT = (-_euler.y * RAD_TO_DEG + 360) % 360; s.pitchDeg = _euler.x * RAD_TO_DEG;
  s.loads = jsbsim?.flies(sim.aircraftKey) ? null : sim.wheelLoads ?? null; // JSBSim reports none: wingLow.js reads the bank
  const h = s.noseHdgT * DEG_TO_RAD; // the groundspeed across the nose (+ = right): the side load the wing-low avoids
  s.driftKts = (sim.vel.x * Math.cos(h) + sim.vel.z * Math.sin(h)) / KTS_TO_MPS;
  wlLib.wingLowStep(w, s, dt);
}

// The stall drill, the dead-stick challenge and the traffic pattern: each always coached (its
// only instructions) until Skip; their state is null on every other mission.
function startDrills(mission) {
  sim.stallDrill = null;
  sim.deadStick = null;
  sim.pattern = null;
  sim.engineOut = null;
  sim.rto = null;
  sim.windshear = null;
  sim.steepTurns = sim.upset = sim.wake = sim.slowFlight = sim.shortField = sim.noFlap = sim.emergencyDescent = null;
  sim.softField = sim.surfaceMu = sim.shortTakeoff = sim.softLanding = null;
  sim.wingLow = sim.xwTakeoff = null; sim.touchYaw = 0;
  endGroundRef();
  sim.dh = null;
  sim.engineFailed = !!mission.deadStick;
  drillCoach = !!(mission.stallDrill || mission.deadStick || mission.pattern || mission.engineOutFt || mission.rto || mission.steepTurns || mission.upset || mission.wake || mission.slowFlight || mission.emergencyDescent || mission.shortField || mission.noFlap || mission.softLanding || mission.softField || mission.shortTakeoff || mission.wingLow || mission.xwTakeoff || mission.aroundPoint || mission.rectCourse || mission.sTurns);
  if (mission.shortField) loadDrill(mission, sfdLib, 'shortField', (lib) => { sfdLib = lib; if (sim.aircraftKey === mission.aircraft) { sim.shortField = lib.createShortField(runwayEnd(mission.airport, mission.rwy), mission.tailwind); refreshWeather(); } });
  if (mission.noFlap) loadDrill(mission, nfLib, 'noFlap', (lib) => { nfLib = lib; if (sim.aircraftKey === mission.aircraft) sim.noFlap = lib.createNoFlap(runwayEnd(mission.airport, mission.rwy)); });
  // The soft-field landing (0256): the soft-field takeoff's surface (0182) for the landing's roll, for as long as the lesson flies.
  if (mission.softLanding) loadDrill(mission, slLib, 'softLanding', (lib) => { slLib = lib; if (sim.aircraftKey === mission.aircraft) { sim.softLanding = lib.createSoftLanding(runwayEnd(mission.airport, mission.rwy)); sim.surfaceMu = lib.SURFACE_MU; } });
  // The wing-low lesson (0188): its wind is currentWeather()'s while it flies (the live METAR's when it suits, else its scenario's).
  if (mission.wingLow) loadDrill(mission, wlLib, 'wingLow', (lib) => { wlLib = lib; if (sim.aircraftKey === mission.aircraft) { sim.wingLow = lib.createWingLow(runwayEnd(mission.airport, mission.rwy)); refreshWeather(); } });
  // The crosswind takeoff (0220): the wing-low lesson's wind, currentWeather()'s while it flies.
  if (mission.xwTakeoff) loadDrill(mission, xtLib, 'xwTakeoff', (lib) => { xtLib = lib; if (sim.aircraftKey === mission.aircraft) { sim.xwTakeoff = lib.createXwTakeoff(runwayEnd(mission.airport, mission.rwy)); refreshWeather(); } });
  if (mission.softField) loadDrill(mission, sfoLib, 'softField', (lib) => { sfoLib = lib; if (sim.aircraftKey === mission.aircraft) { sim.softField = lib.createSoftField(runwayEnd(mission.airport, mission.rwy)); sim.surfaceMu = lib.SURFACE_MU; } });
  // The short-field takeoff (0225): the brakes held from the spawn (POH Section 4: brakes, full throttle, release).
  if (mission.shortTakeoff) loadDrill(mission, stoLib, 'shortTakeoff', (lib) => { stoLib = lib; if (sim.aircraftKey === mission.aircraft) { sim.shortTakeoff = lib.createShortTakeoff(runwayEnd(mission.airport, mission.rwy), mission.hot); sim.brakesOn = true; refreshWeather(); } });
  if (mission.wake) loadDrill(mission, wakeLib, 'wake', (lib) => { wakeLib = lib; if (sim.aircraftKey === mission.aircraft) sim.wake = lib.createWake(runwayEnd(mission.airport, mission.rwy)); });
  if (mission.upset) loadDrill(mission, upLib, 'upset', (lib) => { upLib = lib; sim.upset = lib.createUpset(mission.upset); });
  if (mission.slowFlight) loadDrill(mission, sfLib, 'slowFlight', (lib) => { sfLib = lib; if (sim.aircraftKey === mission.aircraft) lib.slowSimStep(sim.slowFlight = lib.createSlowFlight(), sim, 0, false); }) // one held step: its band and start from the arming frame (0243: the chunk can now land just before a frame);
  if (mission.emergencyDescent) loadDrill(mission, edLib, 'emergencyDescent', (lib) => { edLib = lib; if (sim.aircraftKey === mission.aircraft) sim.emergencyDescent = lib.createEmergencyDescent(); });
  if (mission.steepTurns) loadDrill(mission, stLib, 'steepTurns', (lib) => { stLib = lib; sim.steepTurns = lib.createSteepTurns(); });
  // Turns around a point (0211), the rectangular course (0223) and S-turns (0224): the scenario wind is currentWeather()'s while it flies; the poles go in the scene.
  const gk = mission.rectCourse ? 1 : mission.sTurns ? 2 : mission.aroundPoint ? 0 : -1;
  if (gk >= 0) loadDrill(mission, grLibs[gk], (gk === 1 ? 'rectCourse' : gk === 2 ? 'sTurns' : 'aroundPoint'), (lib) => { grLibs[gk] = lib; if (sim.aircraftKey === mission.aircraft) { grLib = lib; scene.add(grMarker = lib.makeMarker(sim.groundRef = lib.create(mission))); refreshWeather(); } });
  // The stall drills: powerOnStall.js (0191) is the one chunk, the idle drill its `idle` (stallDrill.js, 0087): the same calls, the
  // power-on drill's plus its coach's powerOnPrompt (one import: each import() adds boot bytes to Vite's preload map).
  if (mission.stallDrill) loadDrill(mission, stallRoot, 'powerOnStall', (lib) => { stallRoot = lib; stallLib = mission.powerOn ? lib : lib.idle; sim.stallDrill = stallLib.createStallDrill(); });
  // The power-off 180 (0189): power180.js stands in for deadStick.js (the same calls; the import is the module map's after the first).
  if (mission.deadStick) loadDrill(mission, null, (mission.power180 ? 'power180' : 'deadStick'), (lib) => { deadLib = lib; sim.deadStick = lib.createDeadStick(sim.simTime); });
  if (mission.pattern) loadDrill(mission, patLib, 'pattern', (lib) => { patLib = lib; sim.pattern = lib.createPattern(mission); });
  if (mission.engineOutFt) loadDrill(mission, eoLib, 'engineOut', (lib) => { eoLib = lib; if (sim.aircraftKey === mission.aircraft) sim.engineOut = lib.createEngineOut(mission); });
  if (mission.rto) loadDrill(mission, rtoLib, 'rto', (lib) => { rtoLib = lib; if (sim.aircraftKey === mission.aircraft) sim.rto = lib.createRto(); });
  // The takeoff mission's coach (0093), behind the coach checkbox; its drills have their own.
  sim.toCoach = null;
  if (mission.kind === 'takeoff' && !drillCoach) loadDrill(mission, null, 'takeoffCoach', (lib) => { sim.toCoach = lib.createTakeoffCoach(sim.aircraftKey, sim.spec); });
  if (mission.windshear) loadDrill(mission, wsLib, 'windshear', (lib) => { wsLib = lib; if (sim.aircraftKey === mission.aircraft) { const d = courseVector(runwayEnd(mission.airport, mission.rwy).hdgT); sim.windshear = lib.createShear(d.x, d.z); } });
  // The low-ceiling ILS (0092, lowIfr.js): its scripted weather is currentWeather()'s while sim.dh
  // is set; the first time, the chunk comes after the spawn, so spawn again in its weather (behind the start
  // screen, or in a flight's first seconds: never under a flight already flown).
  if (mission.lowIfr) loadDrill(mission, ifrLib, 'lowIfr', (lib) => { const late = !ifrLib; ifrLib = lib; sim.dh = lib.createDh(); if (late && (!detailedModelsArmed || sim.airborneTime < 3)) loadScenario(sim.missionKey, sim.missionKey.startsWith('debug_') && mission); });
}

// --- Landing grade ---------------------------------------------------------------
let softResetAt = null; // Kid soft landing: sim time at which the mission restarts
// A landing waits for the wheels to settle before its card (0091): a bounce caps the grade,
// and a go-around after it drops the landing (the right call, not a grade).
const bounce = createBounceTracker();
let pendingLanding = null;
let debugHop = null; // ?debug: an armed scripted bounce (openaeroDebugHop)
function checkBounce(dt) {
  const wheelFt = (sim.pos.y - sim.groundY - sim.spec.gearHeight) * M_TO_FT;
  stepBounce(bounce, wheelFt, sim.onGround, dt);
  // Back on the runway after a bounce: not graded again, but a hard hit is still a crash.
  if (bounce.bounces && sim.onGround && !sim.wasOnGround) {
    touchdownBuzz(); // a re-contact is felt too, a hard one hardest
    _euler.setFromQuaternion(sim.quat, 'YXZ');
    const reason = recontactCrash(sim.lastAirVsi, _euler.z * RAD_TO_DEG);
    if (reason) {
      const p = pendingLanding;
      pendingLanding = null;
      const crash = { ...p.result, grade: 'CRASH', score: 0, reason, bounces: bounce.bounces };
      if (!kidSoftLanding(crash)) finishLanding(crash, p.end, p.gate, p.bestKey);
      return;
    }
  }
  if (wheelFt > 50) {
    pendingLanding = null;
    sim.lastLanding = null; // a go-around (or a balloon away), not a landing
    resetCoach();
    if (bounce.bounces && sim.throttle > 0.9) showToast('Going around after the bounce: good call');
  } else if (bounce.settled && !(sim.shortField && !sim.shortField.stopped) && !(sim.noFlap && !sim.noFlap.stopped) && !(sim.softLanding && !sim.softLanding.stopped)) { // the short-field (0181), no-flap (0210) and soft-field (0256) lessons are graded at the stop
    const p = pendingLanding;
    pendingLanding = null;
    let r = capBounced(p.result, bounce.bounces);
    const f = sim.shortField;
    if (f?.end.id === p.end.id) r = sfdLib.shortFieldResult(r, f, sfdLib.pohRollFt(f.end.elevFt, sim.wx.altimInHg, sim.wx.tempC ?? 15, sfdLib.headwindKts(sim.wx, f.end.hdgT)), sim.assist === 'kid');
    if (sim.noFlap?.end.id === p.end.id) r = nfLib.noFlapResult(r, sim.noFlap, sim.assist === 'kid');
    if (sim.softLanding?.end.id === p.end.id) r = slLib.softLandingResult(r, sim.softLanding, sim.assist === 'kid');
    finishLanding(r, p.end, p.gate, p.bestKey);
  }
}
function checkTouchdown(dt) {
  if (softResetAt !== null && sim.simTime >= softResetAt) { softResetAt = null; loadScenario(sim.missionKey); return; }
  if (pendingLanding) checkBounce(dt);
  if (!sim.onGround) {
    sim.airborneTime += dt;
    if (sim.aglFt > 50) sim.landingGraded = false;
  }
  const touchedDown = sim.onGround && !sim.wasOnGround && sim.airborneTime > 3 && !sim.landingGraded;
  sim.wasOnGround = sim.onGround;
  if (!touchedDown) return;
  touchdownBuzz();
  sim.landingGraded = true;
  sim.airborneTime = 0;
  // The engine-failure takeoffs (0104) grade only a landing after the failure: no best without it.
  if (sim.loadedMission?.engineOutFt && !sim.engineOut?.failed) return;
  if (sim.loadedMission?.rto) return; // the rejected takeoff (0107) is graded at its stop
  if (sim.softField && !sfoLib.softFieldDone(sim.softField)) return; // the soft-field takeoff (0182): a settle-back is part of its roll
  if (sim.shortTakeoff && !stoLib.shortTakeoffDone(sim.shortTakeoff)) return; // the short-field takeoff (0225): a settle-back is its roll's
  if (sim.xwTakeoff && (!xtLib.xwTakeoffDone(sim.xwTakeoff) || sim.xwTakeoff.why)) return; // the crosswind takeoff (0220): a skip, or the roll that ended it, is graded on its card
  if (sim.windshear && sim.windshear.phase !== 'final') return; // the windshear escape (0112) is graded out of it
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  // The dead-stick challenge (0036) is graded on Addison wherever the wheels touch.
  const glideLib = sim.deadStick ? deadLib : sim.engineOut?.failed ? eoLib : null; // 0036, 0104
  const end = glideLib ? glideLib.landingEnd((-_euler.y * RAD_TO_DEG + 360) % 360)
    : sim.activeEnd || selectActiveRunway(RUNWAY_ENDS, sim.pos, 0, null);
  if (!end) return;
  const g = approachGeometry(end, sim.pos);
  const geom = RUNWAYS_GEOM.find((r) => r.ends.includes(end.id));
  let result = gradeLanding({
    vsFpm: sim.lastAirVsi,
    crossM: g.crossM,
    pastThresholdM: -g.distM,
    runwayLengthM: geom ? geom.lengthM - end.displacedM : 3000,
    runwayWidthM: end.widthM,
    pitchDeg: _euler.x * RAD_TO_DEG,
    bankDeg: _euler.z * RAD_TO_DEG,
    iasKts: sim.iasKts,
    vrefKts: vrefFor(sim.spec, sim.flapsIndex),
    gearLocked: gearLocked(sim),
    driftDeg: sim.missionKey === CROSSWIND_KEY ? driftAngleDeg((-_euler.y * RAD_TO_DEG + 360) % 360, sim.vel.x, sim.vel.z) : undefined,
  });
  // The go-around drill: landing after the gate called a go-around is capped (0047).
  if (sim.goAround?.phase === 'landed') result = goAroundLib.capUnstableLanding(result);
  if (sim.wingLow?.end.id === end.id) result = wlLib.wingLowResult(result, sim.wingLow, sim.assist === 'kid'); // 0188: the wing, the nose, the first wheel
  if (sim.wake?.end.id === end.id) result = wakeLib.wakeResult(result, sim.wake, -g.distM); // 0115: past the jet's point, above its path
  if (sim.pattern?.ent && sim.aircraftKey === sim.pattern.aircraft) result = patLib.entryResult(result, sim.pattern); // 0187: the join on the card (not another airframe's)
  if (sim.deadStick) result = deadLib.deadStickResult(result, end, sim.pos, sim.deadStick);
  else if (glideLib) result = eoLib.engineOutResult(result, sim.engineOut, end, sim.pos);
  if (kidSoftLanding(result)) return;
  const gate = sim.gate && sim.gate.runway === end.id ? sim.gate : null;
  sim.lastLanding = {
    pastThresholdM: -g.distM, crossM: g.crossM, vsFpm: sim.lastAirVsi,
    pitchDeg: _euler.x * RAD_TO_DEG, bankRightDeg: -_euler.z * RAD_TO_DEG,
    grade: result.grade, score: result.score, runway: end.id, bounces: 0,
    stabilized: gate?.stable ?? null,
  };
  // The crosswind challenge moves runway with the weather: its best is kept per runway end.
  // Kid and Learner keep their own bests (assists.js); Pilot keeps the mission's key.
  const bestKey = assistBestKey(sim.missionKey === CROSSWIND_KEY ? `${CROSSWIND_KEY}:${end.id}` : sim.missionKey, sim.assist);
  if (result.grade === 'CRASH') { finishLanding(result, end, gate, bestKey); return; }
  Object.assign(bounce, createBounceTracker());
  pendingLanding = { result, end, gate, bestKey };
}

// Kid: a hard landing bounces and starts the approach again instead of crashing.
function kidSoftLanding(result) {
  if (result.grade !== 'CRASH' || !assistConfig(sim.assist)?.softLanding) return false;
  sim.vel.y = Math.max(sim.vel.y, 2.5);
  coach.done = true; coach.prompt = null; // no "Touchdown!" over the bounce
  showToast(`Boing! ${result.reason} Let's try again!`);
  softResetAt = sim.simTime + 2; // counted in sim time: a pause holds it
  return true;
}

function finishLanding(result, end, gate, bestKey) {
  Object.assign(sim.lastLanding, { grade: result.grade, score: result.score, bounces: result.bounces ?? 0 });
  let best = { isNewBest: false, best: null };
  try { best = recordBest(window.localStorage, bestKey, result); } catch { /* storage unavailable */ }
  showResults(result, best, end, gate, true);
}

let resultsPaused = false; // the card pauses the flight, in the air (0047) and on the rollout (0106)
// The results card is a lazy chunk (results.js), fetched after boot (a dropped connection
// mid-flight still gets its card) and retried if that fetch failed.
let resultsChunk = null;
const loadResults = () => (resultsChunk ??= import('./results.js').catch((e) => { resultsChunk = null; throw e; }));
// landed: a landing's card (finishLanding), which draws the approach from the side out of the replay's buffer (0227).
function showResults(result, best, end, gate, landed = false) {
  const flight = sim.loadedMission;
  loadResults().then((m) => {
    if (sim.loadedMission !== flight) return; // restarted meanwhile: not this flight's card
    // On the rollout too: the card covers the runway, and the METAR crosswind would roll the
    // airplane on unwatched into the grass behind it (0106). KEEP ROLLING resumes it.
    if (!sim.paused) { resultsPaused = true; setPaused(true); }
    m.showResults(sim, result, best, end, gate, landed ? replayBuf : null);
    byId('btnReplay').classList.toggle('hidden', !(replayBuf && replayLib.replayDuration(replayBuf) > 2));
  }).catch(() => showToast(`${result.title ?? 'Landing'}: ${result.grade} · ${result.score}`));
}

function resumeFromResults() {
  if (resultsPaused && sim.paused) setPaused(false);
  resultsPaused = false;
}
// Marquee (src/ads.js, a lazy chunk): menus and this card only, never in flight. FLY AGAIN may show
// a capped post-flight break while the flight is still paused behind the card.
let ads = null, adHeld = false;
function flyAgain() {
  byId('resultsCard').classList.add('hidden');
  resumeFromResults();
  loadScenario(sim.missionKey);
}
byId('btnFlyAgain').addEventListener('click', () => {
  byId('btnReplay').classList.add('hidden'); // no replay while an ad break is pending
  const brk = ads?.between();
  if (brk) brk.then(flyAgain); else flyAgain();
});
// The replay poses the aircraft from its recording (a pose with sim's fields), then sim's own.
function poseAircraft(b) {
  aircraftRoot.position.copy(b.pos);
  aircraftRoot.quaternion.copy(b.quat);
  if (surfaces && animRefs.parts) surfaces.poseParts(animRefs.parts, sim.spec, b, 0);
  animRefs.model?.update(b);
}
byId('btnReplay').addEventListener('click', () => {
  replaying = aircraftRoot && replayLib.startReplay({ buf: replayBuf, camera, heightAt: ground.heightAt, spec: sim.spec,
    pose: poseAircraft, done: () => { replaying = null; camera.up.set(0, 1, 0); poseAircraft(sim); } });
});
byId('btnKeepRolling').addEventListener('click', () => {
  byId('resultsCard').classList.add('hidden');
  resumeFromResults();
});

// --- First-flight coach (coach.js) -------------------------------------------------
// Enabled for this page from the modal's checkbox (ticked on a first visit); runs only on
// the default final and finishes at touchdown, where the results card takes over.
const coach = createCoach();
// The coach's words and state machine (coach.js) are a lazy chunk fetched at boot (0243), here long before Fly.
let coachLib = null;
import('./coach.js').then((m) => (coachLib = m)).catch(console.warn);
let coachEnabled = false;
let coachShown = undefined; // prompt key on screen, to touch the DOM only on change
let slowWordsShown = 0; // slowFlight.js slowWordsRev at the last render
let coachMarked = false; // 'seen' is stored the first time a prompt actually shows
let coachDoneS = 0;
const COACH_DONE_SHOW_S = 4;
const coachInput = {
  aglFt: 0, vsiFpm: 0, papiWhite: null, throttle: 0, onGround: false, autopilot: false, kid: false,
  iasKts: 0, targetKts: 0, locDots: 0, gearLocked: true, flapsLanding: true, driftDeg: 0, goAround: false,
  stall: null, ds: null, noPower: false, wet: false, bankDeg: 0, bounces: 0, bounceHigh: false,
  c172: false, betaDeg: 0, stallKts: null, crossM: 0, distM: -1, // the overshoot's (0258)
  rollout: { gsKts: 0, canReverse: false, reverserPos: 0, braking: false },
};
const coachVals = { targetKts: 0, flapsDeg: 0 };
// Touch-only screens reverse with the REV button (the ILS slot on the ground), not R.
const touchOnly = window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false;
// Haptics (0033): touch-only screens with the Vibration API (Android; iOS has none), a toggle in
// the menu. Touchdown buzzes by its sink; the stall and pull-up warnings pulse once at onset.
// The same setting rumbles a gamepad that can (0228, gamepad.js rumble; it shows the toggle).
const canBuzz = touchOnly && hapticsSupported(navigator);
let hapticsOn = loadHaptics(safeStorage());
let stallEdge = createAlertEdge(), pullEdge = createAlertEdge();
// Only in a flight the player is flying: not behind the start screen or the Missions picker.
const hapt = (p) => canBuzz && hapticsOn && cockpitEntered && !modalOpen() && buzz(navigator, p);
// A new flight or a pause stops a pattern still running, and re-arms the warnings' onsets.
function hapticsReset() {
  if (canBuzz && hapticsOn) buzz(navigator, [0]);
  stallEdge = createAlertEdge(); pullEdge = createAlertEdge();
}
// A later vibrate() cuts off a running pattern: no alert pulse for 0.5 s after a touchdown's.
// sim.tdT is also the pad's touchdown thump (gamepad.js rumble).
function touchdownBuzz() {
  sim.tdT = sim.simTime;
  hapt(touchdownPattern(sim.lastAirVsi, reducedMotion, sim.assist === 'kid'));
  if (cockpitEntered && !modalOpen()) tdFeel?.touch(); // its chirp and tyre smoke (0147), not behind a menu
}
function updateHapticsButton() {
  const txt = byId('txtHapticsState');
  txt.textContent = hapticsOn ? 'ON' : 'OFF';
  txt.className = hapticsOn ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold';
  const btn = byId('btnHaptics');
  btn.setAttribute('aria-pressed', String(hapticsOn));
  btn.classList.toggle('active', hapticsOn);
}
if (canBuzz) byId('btnHaptics').classList.remove('hidden');
updateHapticsButton();
byId('btnHaptics').addEventListener('click', () => {
  hapticsOn = !hapticsOn;
  saveHaptics(safeStorage(), hapticsOn);
  updateHapticsButton();
  hapt(TICK); // the toggle answers in kind (turning it off is silent: hapticsOn is false)
});

// HUD text Normal / Large (0244): an Options pair on every screen, stored in openaero_view_v1 (viewPrefs.js).
let hudBig = false;
function setHudBig(big, resize = true) {
  hudBig = big;
  for (const b of document.querySelectorAll('#hudTextPicker .btnHudText')) {
    const on = (b.dataset.hudtext === 'large') === big;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  }
  if (resize && renderer) handleResize(); // at boot, boot()'s own handleResize applies it (after the clean view: the map's airspace is fetched only where shown)
}
setHudBig(loadBigHud(safeStorage()), false);
for (const b of document.querySelectorAll('#hudTextPicker .btnHudText')) {
  b.addEventListener('click', () => { const big = b.dataset.hudtext === 'large'; setHudBig(big); saveBigHud(safeStorage(), big); });
}

// Left-handed touch layout (0221): the Options chip on touch-only screens; styles.css mirrors the deck.
let leftHanded = false; // the canvas wind box follows the deck (hudLayout.js windBoxRect)
function setHand(left) {
  leftHanded = left;
  document.documentElement.classList.toggle('lefty', left);
  for (const b of document.querySelectorAll('#handPicker .btnHand')) {
    const on = (b.dataset.hand === 'left') === left;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  }
}
if (touchOnly) {
  byId('handPicker').classList.replace('hidden', 'flex');
  setHand(loadLeftHanded(safeStorage()));
  for (const b of document.querySelectorAll('#handPicker .btnHand')) {
    b.addEventListener('click', () => { const left = b.dataset.hand === 'left'; setHand(left); saveLeftHanded(safeStorage(), left); });
  }
}

// Phone tilt steering (0231, tilt.js, a lazy chunk): an Options toggle on touch-only screens with an
// orientation sensor, off by default. iOS asks for motion access only from a tap, so the ask starts
// here, inside the click (or Start flight's, for a stored on), before the chunk is fetched.
let tilt = null, tiltOn = false, tiltBusy = false, tiltKept = false; // kept: Re-centre was tapped on this start screen // busy: a start is waiting for its answer or first reading
const canTilt = touchOnly && 'DeviceOrientationEvent' in window;
const tiltLive = () => cockpitEntered && !modalOpen() && !sim.paused && !document.hidden && resultsCard.classList.contains('hidden');
function showTilt(why = '') {
  const b = byId('btnTilt');
  b.setAttribute('aria-pressed', String(tiltOn));
  b.classList.toggle('active', tiltOn);
  b.textContent = tiltOn ? 'Tilt: ON' : 'Tilt: OFF';
  byId('btnTiltCentre').classList.toggle('hidden', !tiltOn);
  byId('txtTiltWhy').textContent = why;
}
function setTilt(on) {
  const ask = on && window.DeviceOrientationEvent.requestPermission?.(); // iOS 13+; elsewhere undefined
  tiltOn = tiltBusy = on;
  showTilt();
  import('./tilt.js').then(async (m) => {
    tilt ??= m.createTilt(window, sim, tiltLive);
    const why = on ? await tilt.start(ask) : (tilt.stop(), '');
    if (why === undefined) return; // a later tap overtook this one (0231 panel)
    tiltBusy = false;
    tiltOn = on && !why;
    showTilt(why);
    if (why && cockpitEntered) showToast(why, 6000);
    if (why !== m.TILT_TEXT.tap) rememberPrefs(); // an ask that needed a tap keeps the stored choice
  }).catch(console.warn);
}
if (canTilt) {
  byId('tiltPicker').classList.replace('hidden', 'flex');
  byId('btnTilt').addEventListener('click', () => setTilt(!tiltOn));
  byId('btnTiltCentre').addEventListener('click', () => { tilt?.recentre(); tiltKept = true; showToast('Tilt: this hold is level'); }); // kept through Fly (closeModal)
}

function resetCoach() {
  Object.assign(coach, createCoach());
  coachDoneS = 0;
}

const AP_GLOW_IDS = ['touchStick', 'touchThrottle', 'virtualStickPad'];
let apGlowShown = false;

// --- Autopilot tutor (apTutor.js): while the autopilot flies it explains itself in the
// coach's card, speaks when sound is on, and offers "Your turn" (hand-over to the coach).
const tutor = createTutor();
// The tutor's phases and words (apTutor.js) are a lazy chunk, fetched right after boot; until
// it arrives (or if it can't) the tutor is quiet.
let tutorLib = null;
import('./fbw.js').catch(console.warn); // the F-16's g/AoA limiter (0121): it installs itself; a failed load warns
import('./supersonic.js').catch(console.warn); // the F-16's wave drag (0133): it installs itself
import('./pitchBreak.js').catch(console.warn); // the Cessna's post-stall pitch break (0109): it installs itself
import('./apTutor.js').then((m) => { tutorLib = m; }).catch(console.warn);
let tutorEnabled = true;
let coachHandover = false; // the player took over from the autopilot on a final
const tutorInput = {
  apMaster: false, apApproach: false, apHdgHold: false, apAltHold: false, onGround: false,
  aglFt: 0, crossM: 0, heightAbovePathM: 0, iasKts: 0, targetKts: 0,
};
const tutorVals = { targetKts: 0, hdgDeg: 0, altFt: 0 };

function updateTutor(dt) {
  // The windshear escape (0112) is the coach's, never the autopilot tutor's.
  if (!tutorEnabled || !tutorLib || sim.windshear?.phase === 'warning') { tutor.caption = null; return null; }
  tutorInput.apMaster = sim.apMaster;
  tutorInput.apApproach = sim.apApproach;
  tutorInput.apHdgHold = sim.apHdgHold;
  tutorInput.apAltHold = sim.apAltHold;
  tutorInput.onGround = sim.onGround;
  tutorInput.aglFt = sim.raFt; // an autopilot's flare and retard modes read the radio altitude (0122)
  tutorInput.crossM = sim.approach.crossM;
  tutorInput.heightAbovePathM = sim.approach.heightAbovePathM;
  tutorInput.iasKts = sim.iasKts;
  tutorInput.targetKts = bugKts(sim.spec, sim.flapsIndex, sim.wx);
  tutorLib.stepTutor(tutor, tutorInput, dt);
  return tutor.caption;
}

// The wing-low lesson's coach (0188): coachInput plus the nose against the runway (+ = right).
const wingLowCoachIn = () => {
  coachInput.noseOffDeg = ((-_euler.y * RAD_TO_DEG - sim.wingLow.end.hdgT) % 360 + 540) % 360 - 180;
  return coachInput;
};
const coachKts = () => (sim.shortField ? sfdLib.APPROACH_KTS : sim.noFlap ? nfLib.APPROACH_KTS : sim.softLanding ? slLib.APPROACH_KTS : sim.emergencyDescent ? edLib.ED_KID_KTS : bugKts(sim.spec, sim.flapsIndex, sim.wx)); // 0209: the bug's ±5 is the 95-105 band; 0219: + half the gust factor
const coachGustKts = () => (sim.shortField || sim.noFlap || sim.softLanding || sim.emergencyDescent || !(sim.flapsIndex > 0) ? 0 : gustAddKts(sim.spec, sim.wx)); // the bug's gust share (0219)
const lessonFlaps = () => (sim.noFlap ? nfLib.STUCK_FLAPS : sim.shortField ? sfdLib.FULL_FLAPS : sim.softLanding ? slLib.FULL_FLAPS : sim.wingLow ? wlLib.FLAPS : landingFlaps(sim.spec)); // 0188: POH p. 4-34, the minimum flaps
const _slRoll = { kid: false, gsKts: 0, brakePress: 0 };
function updateCoach(dt) {
  let prompt = null;
  // Every final is coached (0073), and any approach the player takes over from the autopilot.
  // ...and the stall drill (0087) until it is graded, whatever the checkbox (until Skip).
  // ...and the dead-stick challenge (0036) to the stop; the engine failure after takeoff (0104)
  // from the spawn, but not on the runway between a hop and the failure (no "brakes" mid-takeoff).
  if (sim.windshear && !wsLib.shearLive(sim.windshear)) { /* graded (0112): no landing coach under its card */ }
  else if ((coachEnabled && (sim.loadedMission?.kind === 'final' || coachHandover || (sim.toCoach && !sim.toCoach.over))) || (drillCoach && (stallLive() || sim.deadStick || sim.pattern || sim.steepTurns || sim.upset || sim.slowFlight || sim.emergencyDescent || sim.wake || sim.shortField || sim.noFlap || sim.softLanding || sim.wingLow || (sim.groundRef && grLib.live(sim.groundRef)) || (sim.softField && !sfoLib.softFieldDone(sim.softField)) || (sim.shortTakeoff && !stoLib.shortTakeoffDone(sim.shortTakeoff)) || (sim.xwTakeoff && !xtLib.xwTakeoffDone(sim.xwTakeoff)) || (sim.rto && rtoLib.rtoLive(sim.rto)) || (sim.engineOut && (sim.engineFailed || !sim.onGround || !coach.flown))))) {
    coachInput.aglFt = sim.aglFt;
    coachInput.vsiFpm = sim.vsiFpm;
    coachInput.papiWhite = sim.papiWhite;
    coachInput.throttle = sim.engineFailed ? 0 : sim.throttle; // no "idle" call with no engine
    coachInput.noPower = sim.engineFailed; // a bounce is ridden out, not powered (0036)
    coachInput.onGround = sim.onGround;
    coachInput.autopilot = sim.apMaster || sim.apApproach;
    coachInput.kid = sim.assist === 'kid';
    coachInput.iasKts = sim.iasKts;
    coachInput.targetKts = coachKts(); coachInput.gustAddKts = coachGustKts(); // 0181: the POH's short-field 61 (its slow and fast: the ACS band)
    // Localizer dots on the HUD bar's and the gate's antenna (0123).
    coachInput.locDots = sim.activeEnd ? ilsDots(sim.approach.crossM, Math.max(0, sim.approach.distM) + locPastThresholdM(sim.activeEnd), LOC_DOT_DEG) : 0;
    coachInput.gearLocked = gearLocked(sim);
    coachInput.flapsLanding = flapsLanding(lessonFlaps()); // 0181: the POH's full 30° on the short-field lesson
    coachInput.flareFt = sim.shortField ? sfdLib.FLARE_FT : undefined; // 0181: the nose holds 61 past the fence
    coachInput.idleFt = sim.softLanding ? 0 : undefined; // 0256: power through the level-off, never "Idle the throttle"
    coachInput.wet = sim.wetRunway;
    // The drill's missed approach (0047): coached from the gate's call to 2,000 ft. Here the
    // gear prompt means "still down" and the flaps prompt "still at landing flaps" (lever).
    coachInput.goAround = goAroundActive();
    if (coachInput.goAround) {
      coachInput.gearLocked = !sim.spec.fixedGear && sim.gearDown;
      coachInput.flapsLanding = sim.flapsIndex >= sim.goAround.callFlaps;
    }
    _euler.setFromQuaternion(sim.quat, 'YXZ');
    coachInput.stall = sim.stallDrill && !stallLib.powerOnPrompt ? sim.stallDrill.phase : null;
    coachInput.ds = sim.stallDrill && stallLib.powerOnPrompt ? stallLib.powerOnPrompt(sim.stallDrill, coachInput.kid, coachInput.throttle)
      : sim.deadStick ? deadLib.deadStickPrompt(sim.deadStick, sim) : sim.pattern ? patLib.patternPrompt(sim.pattern, sim)
      : sim.engineOut ? eoLib.engineOutPrompt(sim.engineOut, sim) : sim.rto ? rtoLib.rtoPrompt(sim.rto, sim)
      : sim.windshear ? wsLib.shearPrompt(sim.windshear, sim)
      : sim.steepTurns ? stLib.steepCoach(sim.steepTurns, coachInput.kid)
      : sim.groundRef ? grLib.coachWord(sim.groundRef, coachInput.kid)
      : sim.upset ? upLib.upsetCoach(sim.upset, coachInput.kid)
      : sim.slowFlight ? sfLib.slowCoach(sim.slowFlight, coachInput.kid)
      : sim.emergencyDescent ? edLib.descentCoach(sim.emergencyDescent, coachInput.kid)
      : sim.wake ? wakeLib.wakePrompt(sim.wake, coachInput, sim.approach.heightAbovePathM)
      : sim.shortField ? sfdLib.shortFieldPrompt(sim.shortField, coachInput, sim.approach)
      : sim.noFlap ? nfLib.noFlapPrompt(sim.noFlap, coachInput)
      : sim.softLanding ? slLib.softLandingPrompt(sim.softLanding, coachInput)
      : sim.wingLow ? wlLib.wingLowPrompt(sim.wingLow, wingLowCoachIn())
      : sim.softField ? sfoLib.softFieldPrompt(sim.softField, sim, _euler.x * RAD_TO_DEG)
      : sim.shortTakeoff ? stoLib.shortTakeoffPrompt(sim.shortTakeoff, sim, _euler.x * RAD_TO_DEG)
      : sim.xwTakeoff ? xtLib.xwTakeoffSimPrompt(sim.xwTakeoff, sim, (-_euler.y * RAD_TO_DEG + 360) % 360, -_euler.z * RAD_TO_DEG)
      : sim.dh ? ifrLib.dhPrompt(sim.dh, sim, coachInput.kid)
      : sim.toCoach ? sim.toCoach.prompt(sim, _euler.x * RAD_TO_DEG, -_euler.z * RAD_TO_DEG) : null;
    coachInput.dsGround = sim.onGround && (sim.engineOut || sim.rto || sim.toCoach || sim.softField || sim.shortTakeoff || sim.xwTakeoff) ? coachInput.ds : null;
    coachInput.bankDeg = -_euler.z * RAD_TO_DEG;
    // A base-to-final overshoot (0258, overshoot.js): the Cessna's sideslip, its stall where the flaps are, the runway it flies to.
    coachInput.c172 = sim.aircraftKey === 'c172'; coachInput.betaDeg = sim.betaDeg; coachInput.stallKts = sim.stallKts;
    coachInput.crossM = sim.activeEnd ? sim.approach.crossM : 0; coachInput.distM = sim.activeEnd ? sim.approach.distM : -1;
    coachInput.driftDeg = sim.gsKts > 30 ? driftAngleDeg((-_euler.y * RAD_TO_DEG + 360) % 360, sim.vel.x, sim.vel.z) : 0;
    // Only while the wheels are up in a counted bounce (landing.js stepBounce): one prompt per hop.
    coachInput.bounces = pendingLanding && bounce.airS >= BOUNCE_MIN_S ? bounce.bounces : 0;
    coachInput.bounceHigh = bounce.peakFt > BOUNCE_HIGH_FT;
    const r = coachInput.rollout;
    r.gsKts = sim.gsKts;
    r.canReverse = !!systemsOf(sim.spec).reverser;
    r.reverserPos = sim.reverserPos ?? 0;
    r.braking = sim.brakesOn || sim.autobrakeActive;
    if (sim.toCoach || (sim.xwTakeoff && !xtLib.xwTakeoffDone(sim.xwTakeoff)) || (sim.shortTakeoff && !stoLib.shortTakeoffDone(sim.shortTakeoff))) coach.flown = false; // a hop on the rotation is not a landing (0093; 0220's skip)
    coachLib?.stepCoach(coach, coachInput, dt);
    if (coach.done) coachDoneS += dt;
    // After the landing the rollout prompts run to the stop; "Stopped" then fades.
    prompt = coach.prompt === 'stopped' && coachDoneS > COACH_DONE_SHOW_S + 20 ? null : coach.prompt;
    // The soft-field landing's roll (0256): nose up, then down gently, no brakes, in place of "Touchdown! Hold the brakes".
    if (sim.softLanding && coach.done && sim.onGround && !(coach.prompt ?? '').startsWith('bounce')) {
      _slRoll.kid = coachInput.kid; _slRoll.gsKts = sim.gsKts; _slRoll.brakePress = sim.brakePress ?? 0;
      prompt = slLib.softLandingRollPrompt(sim.softLanding, _slRoll) ?? prompt;
    }
  }
  // The coach is silent while the autopilot flies, so the tutor takes its card then.
  const caption = updateTutor(dt);
  const key = caption ? `ap:${caption}` : prompt;
  // A drill's words rewritten under the same key (slow flight's band, 0199) re-render the line.
  if (sim.slowFlight && sfLib && sfLib.slowWordsRev() !== slowWordsShown) { slowWordsShown = sfLib.slowWordsRev(); coachShown = undefined; }
  if (sim.emergencyDescent && edLib.descentWordsRev() !== edWordsShown) { edWordsShown = edLib.descentWordsRev(); coachShown = undefined; } // 0209: the level-off's height
  if (key === coachShown) return;
  coachShown = key;
  byId('coach').classList.toggle('hidden', key === null);
  byId('btnTakeover').classList.toggle('hidden', !caption);
  byId('coach').classList.toggle('coach-ap', !!caption); // the top slot's corner holds Your turn too (0130)
  if (key === null) return;
  byId('txtCoachLabel').textContent = caption ? 'Autopilot' : 'Coach';
  const skip = byId('btnCoachSkip');
  skip.textContent = caption ? 'Hide' : 'Skip';
  skip.setAttribute('aria-label', caption ? 'Hide the autopilot tips' : 'Skip the coach');
  if (caption) {
    tutorVals.targetKts = Math.round(bugKts(sim.spec, sim.flapsIndex, sim.wx));
    tutorVals.hdgDeg = magHeadingText(sim.targetHdgDeg);
    tutorVals.altFt = Math.round(sim.targetAltFt / 100) * 100;
    const text = tutorLib.TUTOR_TEXT[caption](tutorVals);
    byId('txtCoach').textContent = text;
    placeCoach();
    // The GPWS callouts own the last 100 ft; the tutor speaks above them.
    if (sim.aglFt > 100 || caption === 'rollout') audio?.teach(text);
    return;
  }
  coachVals.targetKts = Math.round(coachKts());
  const detents = sim.spec.flapDetentsDeg ?? sim.flapAngles;
  coachVals.flapsDeg = prompt === 'gaFlaps' ? detents[Math.max(0, sim.goAround.callFlaps - 1)] : detents[lessonFlaps()];
  coachVals.touch = touchOnly;
  const text = prompt === 'done' && sim.autobrakeActive ? 'Touchdown! The autobrake is stopping you'
    : prompt === 'done' && sim.shortField ? coachLib?.coachText(touchOnly ? 'sfDoneTouch' : 'sfDone') : coachLib?.coachText(prompt, coachVals) ?? '';
  byId('txtCoach').textContent = text;
  placeCoach();
  // Spoken too when sound is on; the GPWS callouts own the last 100 ft (not a takeoff's first 100, 0093).
  if (sim.aglFt > 100 || sim.onGround || sim.toCoach) audio?.teach(text);
  if (!coachMarked) {
    coachMarked = true;
    try { markCoachSeen(window.localStorage); } catch { /* storage unavailable */ }
  }
}

// The coach card's CSS slot is over the touch deck; on a short screen held upright that is on the
// speed tape, its SPD label and the runway under the horizon (0130): there it goes up under the top
// bar (.coach-top) and stays there for the flight (a wrapped bounce prompt must not make it jump),
// with smaller words (.coach-tight) if a long one would still reach the heading box. Measured when
// the words change and on resize, never per frame.
let coachTopHeld = false, refTop = 0;
function placeCoach(resized = false) {
  const el = byId('coach');
  if (resized) coachTopHeld = false;
  refTop = 0;
  if (el.classList.contains('hidden')) return;
  if (!coachTopHeld) {
    el.classList.remove('coach-top');
    const r = el.getBoundingClientRect();
    coachTopHeld = coachOverHud(window.innerHeight, r.top, r.bottom, sim.hudScale);
    el.classList.toggle('coach-top', coachTopHeld);
  }
  el.classList.remove('coach-tight');
  const k = sim.hudScale; // the heading box's top on screen (the HUD draws at k, 0218)
  if (coachTopHeld && el.getBoundingClientRect().bottom > k * headingBoxTop(window.innerHeight / 2 / k) - 2) el.classList.add('coach-tight');
  // 0223 (device panel): a ground-reference lesson's readout (232 x 24 under the heading box) drops below a card over it (568x320).
  const r = el.getBoundingClientRect(), t = k * takeoffCallTop(window.innerHeight / 2 / k), x = window.innerWidth / 2;
  if (r.bottom > t && r.top < t + 24 * k && r.left < x + 116 * k && r.right > x - 116 * k) refTop = (r.bottom + 4) / k;
  // 0244: with HUD text Large an upright phone holds the card in the top slot all flight; the wind words
  // (gateVerdict.js drawWind) then show where they end below its foot instead of going away.
  sim.coachTopFoot = coachTopHeld && window.innerHeight > window.innerWidth && document.documentElement.classList.contains('hud-big') ? r.bottom : 0;
}

// Leaving the modal (ENTER COCKPIT or ✕) applies the coach checkbox.
function applyCoachChoice() {
  tutorEnabled = byId('chkTutor').checked;
  try { setTutorOn(window.localStorage, tutorEnabled); } catch { /* storage unavailable */ }
  coachEnabled = byId('chkCoach').checked;
  if (coachEnabled) resetCoach();
}

byId('btnCoachSkip').addEventListener('click', () => {
  if (tutor.caption) {
    tutorEnabled = false;
    byId('chkTutor').checked = false;
    try { setTutorOn(window.localStorage, false); } catch { /* storage unavailable */ }
  } else {
    coachEnabled = false;
    drillCoach = false;
    byId('chkCoach').checked = false;
  }
  updateCoach(0); // hide now, even while paused
});

// "Your turn": the autopilot lets go; on a final the coach picks up from here.
byId('btnTakeover').addEventListener('click', () => {
  sim.apMaster = false;
  sim.apApproach = false;
  sim.apHdgHold = false;
  sim.apAltHold = false;
  resetApFilters();
  if (sim.activeEnd && !sim.onGround) {
    coachEnabled = true;
    coachHandover = true;
    resetCoach();
  }
  showToast('You have control');
  updateCoach(0);
});

// --- Weather -----------------------------------------------------------------------
const WX_IDS = 'KDFW,KDAL,KADS,KAFW,KFTW,KGKY';
const OVERCAST_GREY = new THREE.Color(0x9aa5b1);
const NO_SKY = { nightness: 0, moonIllumination: 0, moonElevationDeg: -90 };
const _overcast = new THREE.Color();
const _skyDate = new Date();
placeSun();
sim.timeOfDayMode = defaultTimeMode(sun.elevationDeg); // 0151: Day, not a dark Live
placeSun();

// The sky dome for the sun of the moment, greyed by how much of it a low deck covers, and
// the haze matched to its horizon. Moonlight lifts the night ambient.
function applySky() {
  const base = sim.wx.ceilingFt;
  const ts = sim.wx.live && sim.wx.precip?.ts; // a thunderstorm at the field (0196): a dark, low sky
  const k = ts ? 0.9 : base !== null && base <= 12000 ? (sim.wx.ceilingCover === 'BKN' ? 0.45 : 0.8) : 0;
  const look = skyForSun(sun.elevationDeg);
  _overcast.copy(OVERCAST_GREY).multiplyScalar(Math.min(1, 0.12 + look.ambientIntensity * 0.9 + look.sunIntensity * 0.15) * (ts ? 0.45 : 1));
  _skyDate.setTime(sun.at ?? Date.now());
  skyDome?.setSky({
    look, sunDir: _sunVec, sunElevationDeg: sun.elevationDeg, date: _skyDate,
    latDeg: DFW_ORIGIN_LAT, lonDeg: DFW_ORIGIN_LON, overcast: k, overcastColor: _overcast,
  });
  scene.fog.color.setHex(look.fog).lerp(_overcast, k);
  scene.background.copy(scene.fog.color);
  const st = skyDome?.state ?? NO_SKY;
  const moonlight = st.moonIllumination * Math.max(0, Math.min(1, st.moonElevationDeg / 10)) * st.nightness * (1 - k);
  ambientLight.intensity = (look.ambientIntensity + 0.18 * moonlight) * LIGHT_SCALE;
  // The eye adapts: a little more exposure after dark.
  if (renderer) renderer.toneMappingExposure = 1.05 + 0.35 * st.nightness;
  applyGroundLight();
}

let metarLib = null; // metar.js, with the first report
let precipFx = null; // precip.js (0196), fetched only when a live report has rain, snow or TS at the field
function syncPrecip(p) {
  if (p && !precipFx) import('./precip.js').then((l) => { precipFx ??= l.createPrecip(scene, reducedMotion); refreshWeather(); }).catch(console.warn);
  precipFx?.set(p, sim.activeEnd?.thrY ?? 0, sim.wx.ceilingFt ?? sim.wx.cloudLayers?.[0]?.baseFt);
}
async function fetchWeather() {
  try {
    // no-store + a minute bucket: the zone's Browser Cache TTL can stretch cached edge
    // responses to hours, and weather must never be served stale from a browser cache.
    const bucket = Math.floor(Date.now() / 60000);
    // null when offline, on an error status, or for a body that is not JSON (a static server's HTML page, 0254):
    // the labelled scenario weather stays, with no console noise.
    const body = await fetchJson(`${import.meta.env.BASE_URL}api/metar?ids=${WX_IDS}&t=${bucket}`, { cache: 'no-store' });
    if (body?.metars?.length) {
      metarLib ??= await import('./metar.js'); // reading a report is a lazy chunk (0092)
      const next = {};
      for (const m of body.metars) next[m.icaoId] = metarLib.parseMetar(m);
      sim.wxByIcao = next;
    }
  } catch (e) {
    console.warn(e); // metar.js failed to load (the error names its chunk)
    // Keep the last real weather, or the labelled scenario weather.
  }
  metarLib ??= await import('./metar.js').catch(() => null); // the scenario's turbulence rides in it (0195)
  refreshWeather();
  refreshCrosswindMission();
  // Before the first Fly, spawn again in the weather that just arrived: the boot spawn folded
  // the scenario wind into its ground speed, and the new wind was a ~15 kt shear (0090).
  if (!detailedModelsArmed) loadScenario(sim.missionKey, sim.missionKey.startsWith('debug_') && sim.loadedMission);
}

// Re-pick today's crosswind challenge from the live METARs. A flight already under way keeps
// its runway (sim.activeEnd); the new pick applies from the next load / Fly again.
function refreshCrosswindMission() {
  const m = metarLib && metarLib.crosswindMission(metarLib.pickCrosswindRunway(sim.wxByIcao, RUNWAY_ENDS, Date.now() / 1000));
  sim.crosswindMission = m;
  // Flying the challenge when it disappears: Fly again keeps the runway you were flying.
  const flying = sim.missionKey === CROSSWIND_KEY && sim.loadedMission ? [sim.loadedMission] : [];
  sim.dynamicMissions = m ? [m] : flying;
  const sel = byId('selScenario');
  let opt = sel.querySelector(`option[value="${CROSSWIND_KEY}"]`);
  if (m) {
    if (!opt) { opt = document.createElement('option'); opt.value = CROSSWIND_KEY; sel.prepend(opt); }
    opt.textContent = m.label;
  } else if (opt && sim.missionKey !== CROSSWIND_KEY) {
    opt.remove();
  }
  const btn = byId('btnCrosswindToday');
  if (m) byId('txtCrosswindToday').textContent = m.label.replace("Today's crosswind: ", '');
  if (!m) btn.classList.remove('active');
  btn.classList.toggle('hidden', !m);
  btn.classList.toggle('flex', !!m);
  refreshMissionBests();
}

// The weather for where you are flying: the active runway's field, else DFW, else scenario.
function currentWeather() {
  const field = sim.activeEnd ? sim.activeEnd.airport : 'KDFW';
  if (sim.dh) return ifrLib.WX;
  const wx = sim.wxByIcao[field] || sim.wxByIcao.KDFW || scenarioWeather();
  return sim.wingLow ? wlLib.lessonWx(sim.wingLow, wx) : sim.xwTakeoff ? xtLib.lessonWx(sim.xwTakeoff, wx) : sim.groundRef ? sim.groundRef.wx : (sim.shortTakeoff || sim.shortField)?.wx || wx; // 0188: the lesson's crosswind; 0211's and 0223's wind; 0226's hot day; 0232's tailwind
}

function refreshWeather() {
  const was = sim.wx;
  sim.wx = currentWeather();
  // The wing-low lesson's wind (0188) arrives with its lazy chunk or a METAR, after the spawn: before the flight starts, the
  // spawn keeps its airspeed (its velocity moves with the air) instead of a gust of the difference.
  if (((sim.wingLow && sim.wingLow.readyT === null) || (sim.shortField?.wx && sim.shortField.readyT === null) || (sim.groundRef && !sim.groundRef.live)) && was && was !== sim.wx && !sim.onGround) {
    const f = KTS_TO_MPS * surfaceWindFactor(sim.pos.y - sim.groundY);
    const a = windVector(was.windDirDeg, was.windKts * f), b = windVector(sim.wx.windDirDeg, sim.wx.windKts * f);
    sim.vel.x += b.x - a.x; sim.vel.z += b.z - a.z;
  }
  sim.isaDevC = isaDeviationC(sim.wx.tempC, REF_ELEV_M);
  sim.altimInHg = sim.wx.altimInHg || 29.92;
  sim.wetRunway = !!sim.wx.wetRunway; // the METAR's rain: wet braking (systems.js, 0108)
  // Rain, snow, TS at the field (0196): live reports only, and the flown field's own (not DFW's lent to it).
  const precip = sim.precip = sim.wx.live && sim.wx.icao === (sim.activeEnd?.airport ?? 'KDFW') ? sim.wx.precip : null;
  scene.fog.density = clearFog = fogDensityForVisibility(precipFogSm(sim.wx.visibilitySm, precip));
  syncPrecip(precip);
  // METAR cloud bases are above the reporting field.
  skyDome?.setClouds(sim.wx.cloudLayers, sim.activeEnd?.thrY ?? 0);
  applySky();
  syncDensityAltitude();
}

// Density altitude at the mission's runway (0111): the start screen's line, and the takeoff
// briefing when Fly is pressed. Labelled live or scenario like the ribbon, with the station
// whose report it is when that isn't the mission's field. Rounded to 100 ft: the pilot's rule
// reads up to ~200 ft off the density the physics flies (tests/unit/atmosphere.test.js).
const THIN_AIR = {
  takeoff: 'Thin air: expect a longer takeoff roll and a weaker climb.',
  final: 'Thin air: a faster touchdown over the ground and a longer rollout.',
  other: 'Thin air: less power and lift than on a cool day.',
};
function densityAltitudeText() {
  const wx = currentWeather();
  const end = sim.activeEnd;
  const elevFt = end ? end.elevFt : REF_ELEV_M / FT_TO_M;
  const da = densityAltitudeFt(elevFt, wx.altimInHg, wx.tempC);
  const src = !wx.live ? 'scenario' : wx.icao === end?.airport ? 'live METAR' : `live ${wx.icao} METAR`;
  return {
    where: end ? `${end.airport} ${end.ident}` : 'DFW area',
    ft: `${(Math.round(da / 100) * 100).toLocaleString('en-US')} ft`,
    src: `${src}${typeof wx.tempC === 'number' ? `, ${wx.tempC} °C` : ''}`,
    thin: thinAir(da, elevFt),
  };
}
let daShown = '';
function syncDensityAltitude() {
  const d = densityAltitudeText();
  const kind = sim.loadedMission?.kind;
  const hint = d.thin ? THIN_AIR[kind] || THIN_AIR.other : '';
  const text = `Density altitude ${d.where}: ${d.ft} (${d.src}).`;
  const facts = runwayFactsText(sim.activeEnd);
  const key = text + hint + facts + sim.activeEnd?.src;
  if (key === daShown) return;
  daShown = key;
  const factsEl = byId('txtRunwayFacts');
  byId('txtRunwayFactsLine').textContent = facts;
  if (facts) byId('txtRunwayFactsSrc').textContent = `(${sim.activeEnd.src})`;
  factsEl.classList.toggle('hidden', !facts);
  byId('txtDaValue').textContent = text;
  const el = byId('txtThinAir');
  el.textContent = hint;
  el.classList.toggle('hidden', !hint);
}

// Wind at the aircraft: steady + smoothed gusts, the METAR's 10 m wind thinned by the log law
// below 10 m at the CG's height (weather.js, 0106): on the runway the wing still feels ~70%
// of it. A parked aircraft holds still on its tyres (gear.js), not on calm air.
let turb = null; // turbulence.js's gusts (0195), in metar.js's lazy chunk
function updateWind(dt) {
  sim.simTime += dt;
  const wx = sim.wx;
  sim.windNowKts = gustFactor(sim.simTime, wx.windKts, wx.gustKts);
  const w = windVector(wx.windDirDeg, sim.windNowKts * KTS_TO_MPS * surfaceWindFactor(sim.pos.y - sim.groundY));
  sim.windVec.set(w.x, 0, w.z);
  // The METAR's turbulence (0195, Dryden: turbulence.js) at the wheels' height, none on the ground; Kid and Learner fly
  // part of it (assistTurbulenceScale); the slow-flight drill's band rises for it (0199, slowFlight.js turbulenceFloorKts);
  // in the windshear drill's shear the microburst's downdraft replaces the vertical gust (windshear.js sets windVec.y).
  if (metarLib) metarLib.addTurbulence(turb ??= metarLib.createTurbulence(Date.now()), dt, sim.onGround ? 0 : metarLib.turbulenceSigmaW(wx) * metarLib.assistTurbulenceScale(sim.assist, sim.raFt), sim.raFt * FT_TO_M, sim.tasKts * KTS_TO_MPS, sim.quat, sim.windVec, sim.spec.wingSpanM);
  if (sim.windshear) wsLib.addShearWind(sim.windshear, sim); // the microburst (0112)
}

function windText(wx) {
  if (!wx.windKts) return 'CALM';
  const dir = wx.windDirDeg === null ? 'VRB' : `${String(Math.round(wx.windDirDeg)).padStart(3, '0')}°`;
  return `${dir} @ ${wx.windKts}${wx.gustKts > wx.windKts ? `G${wx.gustKts}` : ''} KT`;
}

// Ribbon text, once a second (cheap, and the age counter only needs minutes).
let wxUiTimer = 0;
function syncWeatherUI(dt) {
  wxUiTimer -= dt;
  if (wxUiTimer > 0) return;
  wxUiTimer = 1;
  const wx = currentWeather();
  if (wx !== sim.wx) refreshWeather();
  const badge = byId('wxBadge');
  badge.textContent = wx.live ? 'LIVE METAR' : 'SCENARIO WX';
  badge.toggleAttribute('data-live', wx.live); // index.html's data-[live]: colours (off the boot JS, 0100)
  const age = wx.live && wx.obsTime ? ` · ${metarAgeMinutes(wx.obsTime, Date.now() / 1000)} min ago` : '';
  // Remarks (RMK …) are for forecasters; drop them so the age stays visible.
  byId('txtMetarString').textContent = `${String(wx.raw).split(' RMK')[0]}${age}`;
  byId('txtWindBadge').textContent = windText(wx);
  // Moderate turbulence or more in the air itself (0195), whatever share the assist level flies.
  const bumpy = !!metarLib?.isBumpy(metarLib.turbulenceSigmaW(wx));
  byId('wxBumpy').classList.toggle('hidden', !bumpy);
  const dfw = sim.dh ? sim.wx : sim.wxByIcao.KDFW || scenarioWeather(); // the low-ceiling day's DFW is its scripted one (0092)
  const flow = flowForWind(dfw.windDirDeg, dfw.windKts);
  byId('txtFlow').textContent = `${flow} (RWY ${flow === 'NORTH' ? '35/36' : '17/18'})`;
  // HUD wind box (0075): components against the active runway only low down, near it.
  const low = sim.activeEnd && nearRunwayForWind(sim.approach, sim.activeEnd.lengthM, sim.aglFt);
  windReadout(wx, low ? runwayWindComponents(wx.windDirDeg, wx.windKts, sim.activeEnd.hdgT) : null, sim.hudWind, bumpy, sim.precip?.ts);
  const rw = byId('txtRwyWind');
  if (sim.activeEnd && wx.windKts) {
    const c = runwayWindComponents(wx.windDirDeg, wx.windKts, sim.activeEnd.hdgT);
    const hw = Math.round(c.headwindKts), xw = Math.round(Math.abs(c.crosswindKts));
    rw.textContent = `${sim.activeEnd.ident}: ${Math.abs(hw)} ${hw >= 0 ? 'HW' : 'TW'} · ${xw} XW${xw ? (c.crosswindKts > 0 ? ' R' : ' L') : ''}${wx.wetRunway ? ' · WET' : ''}`;
  } else {
    rw.textContent = sim.activeEnd && wx.wetRunway ? `${sim.activeEnd.ident}: WET` : '';
  }
}

function step6DofPhysics(dt) {
  if (sim.paused) return;
  sim.groundY = ground.heightAt(sim.pos.x, sim.pos.z);
  updateWind(dt);

  // Sub-stepping: at least 3 per frame and never longer than 1/60 s each, so the
  // integration is as stable on a slow device as at 60 fps, and sim time keeps pace with
  // real time down to 4 fps (renderLoop caps a frame at 250 ms) instead of slowing down.
  const subSteps = Math.max(3, Math.ceil(dt * 60));
  const subDt = dt / subSteps;

  for (let step = 0; step < subSteps; step++) {
    integrateSubStep(subDt);
  }

  // Sync aircraft mesh transform with rigid body states
  if (aircraftRoot) {
    aircraftRoot.position.copy(sim.pos);
    aircraftRoot.quaternion.copy(sim.quat);
  }
  if (replayBuf) replayLib.recordReplay(replayBuf, sim);

  // Secondary visual animations
  // Control surfaces, gear swing and prop/fans (0063): from the state the physics just used.
  if (surfaces && animRefs.parts) surfaces.poseParts(animRefs.parts, sim.spec, sim, surfaces.spinRate(sim.engineN) * dt);
  if (animRefs.flame) {
    animRefs.flame.scale.set(1, 1, 0.8 + sim.throttle * 1.6);
    animRefs.flame.visible = sim.throttle > 0.6;
  }
  animRefs.model?.update(sim);

  // Approach target + PAPI lamps
  updateActiveRunway(dt);
  updatePapi();
  checkStabilizedGate();
  const clr = towerLib?.towerStep(sim); // the tower's landing clearance (0145, tower.js): once per final
  if (clr) { caption.say(clr.text, performance.now() / 1000, true, clr.holdS); audio?.takeoffCall(clr.speech); } // now, not behind queued coach lines
  checkGoAround();
  checkStallDrill(dt);
  if (sim.engineOut && eoLib.engineOutStep(sim.engineOut, sim)) sim.engineFailed = true;
  if (sim.deadStick?.spot) deadLib.p180Step(sim.deadStick, sim, cockpitEntered && !modalOpen()); // 0189: held at the spawn until flying starts; a stall on the way down
  checkRto();
  checkWindshear(dt);
  checkSteepTurns(dt);
  checkGroundRef(dt);
  checkSlowFlight(dt);
  checkEmergencyDescent(dt);
  checkUpset(dt);
  checkWake(dt);
  if (sim.pattern?.ent && cockpitEntered) patLib.entryStep(sim.pattern, sim); // 0187: how the join was flown (the sim flies on behind the menu: so does this)
  checkShortField(dt);
  checkNoFlap(dt);
  checkSoftLanding(dt);
  checkWingLow(dt);
  checkSoftField(dt);
  checkShortTakeoff(dt);
  checkXwTakeoff(dt);
  if (sim.dh) { // the low-ceiling ILS (0092): its decision height, and the cloud the camera is in
    if (ifrLib.dhStep(sim.dh, sim)) audio?.callout('minimums');
    if (sim.activeEnd) scene.fog.density = ifrLib.cloudFog((camera.position.y - sim.activeEnd.thrY) * M_TO_FT);
  }
  checkTouchdown(dt);
  checkTakeoffCallouts();
}

// Takeoff callouts (0035): on the takeoff mission's roll and climb-out only, spoken when
// sound is on and shown on the HUD either way. Re-armed by loadScenario.
function checkTakeoffCallouts() {
  if (sim.loadedMission?.kind !== 'takeoff' || sim.softField || sim.shortTakeoff || sim.takeoffCalloutIdx >= TAKEOFF_CALLOUTS.length - 1) return; // not the soft-field lesson's (0182): it lifts off below Vr and stays low
  // Wheel height, not sim.aglFt: that is the CG's, already ~11 ft with a 737's wheels down.
  const wheelFt = sim.onGround ? 0 : (sim.pos.y - sim.groundY - sim.spec.gearHeight) * M_TO_FT;
  const i = takeoffCalloutIndex(sim.iasKts, sim.vsiFpm, wheelFt, vrFor(sim.spec, sim.flapsIndex), sim.takeoffCalloutIdx, !!sim.spec.twoCrew);
  if (i < 0) return;
  sim.takeoffCalloutIdx = i;
  sim.takeoffCalls.push(TAKEOFF_CALLOUTS[i]);
  sim.takeoffCallShownUntil = sim.simTime + 2.5;
  audio?.takeoffCall(TAKEOFF_CALLOUTS[i]);
}

function integrateSubStep(dt) {
  sim.groundY = ground.heightAt(sim.pos.x, sim.pos.z);
  // ?debug: an armed hop fires after that much sim time on the wheels, whatever the frame rate.
  if (debugHop && sim.onGround && (debugHop.s -= dt) <= 0) { sim.vel.y = debugHop.mps; debugHop = null; }
  const spec = sim.spec;

  // Pilot Input Controls: touch/drag stick > gamepad > keyboard (input.js)
  const targets = combineTargets(pilotTargets(keys), sim.stick, sim.pad, sim.tilt);
  sim.inputSource = targets.source;
  let targetPitch = targets.pitch, targetRoll = targets.roll;
  let targetYaw = targets.yaw;
  // The touch pedals (0188): a tap stepped the rudder (pedalTap); held, it keeps moving 0.6/s; let go, it stays (a slip
  // holds steady pedal; on Learner a released pedal would hand the rudder back to the coordination, which undoes the
  // slip). Centred on the runway after the lesson's touchdown (AFH: the rudder relaxes as the nose wheel comes down).
  const now = performance.now(); // a tap is its step only; held past PEDAL_HOLD_MS, the pedal moves on
  const pedalDir = (pedalHeld.r && now - pedalHeld.r > PEDAL_HOLD_MS ? 1 : 0) - (pedalHeld.l && now - pedalHeld.l > PEDAL_HOLD_MS ? 1 : 0);
  if (pedalDir) sim.touchYaw = THREE.MathUtils.clamp(sim.touchYaw + pedalDir * 0.6 * dt, -1, 1);
  else if (sim.touchYaw && sim.onGround && sim.wingLow?.td) sim.touchYaw = 0;
  if (!targetYaw && sim.touchYaw) targetYaw = sim.touchYaw;
  // Pilot taxiing with the touch/drag stick and no rudder keys: its sideways push is a nose-wheel
  // tiller, not ailerons (0110; one axis can't do both: aileron into the wind steered the nose into
  // it). Handed back to the ailerons from 20 to 40 kt, so the roll, a touchdown and a bounce keep
  // them. Kid and Learner hold the centreline themselves. With no pedals to reach, Pilot on touch
  // (the stick, or a touch-only screen with the thumb off it) gets their centreline hold on the
  // runway whenever the tiller isn't steering (0106: the METAR's crosswind on the roll ran a phone
  // 737 off the side from 40 kt to Vr, and a rollout into the grass).
  if (sim.onGround && (targets.source === 'stick' || targets.source === 'tilt' || (touchOnly && targets.source === 'keyboard')) && !targetYaw && sim.assist === 'pilot' && !sim.apMaster && spec.gear) {
    const gs = Math.hypot(sim.vel.x, sim.vel.z);
    _euler.setFromQuaternion(sim.quat, 'YXZ');
    runwayUnderWheels(gs, -_euler.y * RAD_TO_DEG);
    const a = _assistIn, hold = a.rwyHdgDeg == null ? 0 : groundSteerRudder(a.rwyHdgDeg, a.noseHdgDeg, a.crossM, a.crossVelMps, a.steerRateDegS);
    targetYaw = touchGroundRudder(targetRoll, gs, spec.gear.noseZ + spec.gear.mainZ, spec.gear.steerDeg ?? 7, hold);
    targetRoll *= 1 - tillerShare(gs);
  }

  if (sim.pad && sim.pad.throttleRate) {
    sim.throttle = THREE.MathUtils.clamp(sim.throttle + sim.pad.throttleRate * dt * 0.5, 0, 1);
  }

  if (keys['ShiftLeft'] || keys['ShiftRight']) {
    sim.throttle = Math.min(1.0, sim.throttle + dt * 0.4);
    byId('rngThrottle').value = Math.round(sim.throttle * 100);
  }
  if (keys['ControlLeft'] || keys['ControlRight']) {
    sim.throttle = Math.max(0.0, sim.throttle - dt * 0.4);
    byId('rngThrottle').value = Math.round(sim.throttle * 100);
  }

  const assist = sim.apMaster ? null : assistConfig(sim.assist);
  if (sim.mouseYoke && targets.source === 'keyboard') {
    targetRoll = assist || spec.pilotRoll ? sim.mouseStick.x : sim.aileronInput; // the F-16's yoke is shaped below (0156)
    targetPitch = assist ? sim.mouseStick.y : sim.elevInput;
  }

  stallPullIn = Math.max(0, -targetPitch); // elevator + = nose down
  sim.pitchIn = targetPitch; sim.rollIn = targetRoll; // the player's own stick, before the assists (upset.js, 0174)
  // The assists and a pitch-holding autopilot trim as they fly; Pilot's trim stays where the
  // spawn (or the autopilot it took over from) set it, so a released stick flies that trim (0090).
  sim.autoTrim = sim.assist !== 'pilot' || (sim.apMaster && (sim.apApproach || sim.apAltHold));
  // Pilot's trim (0094): [ ] or Numpad 7/1, the touch rocker, the gamepad's right stick (trimControl).
  const trimDir = THREE.MathUtils.clamp(trimDirection(keys) + sim.touchTrim + (sim.pad?.trim ?? 0), -1, 1);
  if (trimmable() && trimDir) {
    sim.trimAlphaDeg = trimStep(sim.trimAlphaDeg, trimDir, dt, sim.spec, sim.flapsIndex);
    sim.trimUsed = true;
  } else if (!sim.autoTrim && sim.trimAlphaDeg != null && !sim.trimUsed && Math.abs(sim.elevInput) > 0.05) {
    // Until the player first trims this flight, a stick held off centre trims its pressure away
    // over ~8 s, as a pilot would, inside the trim's stops (never closer than 4° to the stall).
    sim.trimAlphaDeg = clampTrim(sim.trimAlphaDeg + (sim.aoaDeg - sim.trimAlphaDeg) * dt / 8, sim.trimAlphaDeg, sim.spec, sim.flapsIndex);
  }
  if (assist) {
    applyAssists(assist, targetPitch, targetRoll, targetYaw, dt);
  } else {
    resetAssistState(assistState);
    sim.elevInput = THREE.MathUtils.lerp(sim.elevInput, targetPitch, dt * 10);
    // The F-16's roll-rate command shapes the stick (fbw.js pilotRoll, 0156).
    sim.aileronInput = spec.pilotRoll ? spec.pilotRoll(sim.aileronInput, targetRoll, dt, spec.rollCmdRad, sim.mouseYoke ? 'stick' : targets.source)
      : THREE.MathUtils.lerp(sim.aileronInput, targetRoll, dt * 10);
    sim.rudderInput = THREE.MathUtils.lerp(sim.rudderInput, targetYaw, dt * 10);
  }

  // Autopilot / ILS coupling (control laws in autopilot.js; signs pinned by unit tests)
  if (sim.apMaster) {
    _euler.setFromQuaternion(sim.quat, 'YXZ');
    const curHdg = (-_euler.y * RAD_TO_DEG + 360) % 360;
    const pitchDeg = _euler.x * RAD_TO_DEG;
    const bankRightDeg = -_euler.z * RAD_TO_DEG;
    const rollRateRight = -sim.angVel.z;
    const pitchRateUp = sim.angVel.x;
    const holdHeading = (hdgDeg) => {
      const bankCmd = bankCommandForHeading(headingError(hdgDeg, curHdg), sim.tasKts * KTS_TO_MPS);
      // Plus the aileron the prop's torque takes, fed forward (0194): the hold is proportional only.
      sim.aileronInput = aileronForBank(bankCmd, bankRightDeg, rollRateRight, rollHoldScale(spec, sim.tasKts * KTS_TO_MPS)) + sim.propAil;
      sim.aileronInput = THREE.MathUtils.clamp(sim.aileronInput, -1, 1);
    };
    // Fly a flight-path angle: pitch = path + current angle of attack (capped 9.5° nose-up: the 737's tail
    // strikes at ~11°). The glideslope mode flies the path over the ground instead (autopilot.js pitchForPath,
    // tests/flight/apGlideslope.test.js); the flare and altitude hold keep path + α until a card flies them.
    const pathDeg = Math.atan2(sim.vel.y, Math.max(20, Math.hypot(sim.vel.x, sim.vel.z))) * RAD_TO_DEG; // the flare's floor
    const holdGamma = (gammaDeg, overGround = false) => {
      const cmd = overGround ? pitchForPath(gammaDeg, pitchDeg, pathDeg) : Math.min(9.5, gammaDeg + sim.aoaDeg);
      sim.elevInput = elevatorForPitch(cmd, pitchDeg, pitchRateUp);
    };

    updateIasTrend(dt);

    if (sim.apApproach && sim.activeEnd) {
      const ap = approachGeometry(sim.activeEnd, sim.pos);
      holdHeading(sim.activeEnd.hdgT + localizerInterceptDeg(ap.crossM));
      const wheelH = sim.pos.y - sim.groundY - spec.gearHeight;
      const gsMps = Math.max(20, Math.hypot(sim.vel.x, sim.vel.z));
      if (wheelH > 15) {
        // Integrate only near the path (no windup while capturing from far above/below),
        // and start over when the active runway changes.
        if (sim.apGsEndId !== sim.activeEnd.id) { sim.apGsEndId = sim.activeEnd.id; sim.apGsIntegral = 0; }
        if (Math.abs(ap.heightAbovePathM) < 15) {
          sim.apGsIntegral = THREE.MathUtils.clamp(sim.apGsIntegral + ap.heightAbovePathM * dt, -100, 100);
        }
        holdGamma(glidepathGammaDeg(ap.heightAbovePathM, sim.apGsIntegral), true);
        sim.throttle = autoThrottle(bugKts(spec, sim.flapsIndex, sim.wx), -3, dt); // the bug: + half the gust factor (0219)
      } else {
        // Flare from 15 m: trade sink rate for height; hold Vref+3 until ~8 m (25 ft), then retard.
        holdGamma(Math.atan2(flareSinkMps(wheelH), gsMps) * RAD_TO_DEG);
        if (wheelH > 8) sim.throttle = autoThrottle(vrefFor(spec, sim.flapsIndex) + 3, -1.5, dt);
        else sim.throttle = Math.max(0, sim.throttle - dt * 0.5);
      }
      if (sim.onGround) { sim.elevInput = 0; sim.throttle = 0; }
    } else {
      if (sim.apHdgHold) holdHeading(sim.targetHdgDeg);
      if (sim.apAltHold) {
        const altErrFt = sim.targetAltFt - sim.mslFt;
        holdGamma(THREE.MathUtils.clamp(altErrFt * 0.01, -4, 4));
      }
    }
  }

  // Forces, moments and integration (flightModel.js, pure and flight-tested headless), or
  // JSBSim under ?fdm=jsbsim once it has loaded, for the airframes it has a model of.
  // JSBSim flies its own prop torque: nothing for the AP or the assists to feed forward (0194).
  if (jsbsim && jsbsim.flies(sim.aircraftKey)) { stepSystems(sim, spec, dt); jsbsim.step(sim, spec, dt); sim.propAil = 0; sim.aoaPrevRad = null; }
  else stepFlightModel(sim, spec, dt);

  // Telemetry derivatives
  sim.aglFt = Math.max(0, Math.round((sim.pos.y - sim.groundY) * M_TO_FT));
  // Radio altitude (0122): the main wheels' height, what the GPWS calls and warnings read.
  sim.raFt = Math.round(radioAltitudeM(sim, spec) * M_TO_FT);
  sim.mslFt = Math.round(yToFtMsl(sim.pos.y));
  sim.vsiFpm = Math.round(sim.vel.y * M_TO_FT * 60);
  sim.gateVsFpm = gateVsStep(sim.gateVsFpm, sim.vel.y * M_TO_FT * 60, dt);

  // Warning alerts
  // Keyed to where the flaps are, like the tape's band (0128): moving the lever doesn't move the wing.
  const stallWarning = isStallWarning(sim.iasKts, stallWarningKts(spec, sim.flapPos ?? sim.flapsIndex), sim.onGround);
  const gpwsWarning = isGpwsWarning(sim.raFt, sim.vsiFpm, sim.onGround);
  const gearWarning = !gpwsWarning && isGearWarning(sim.raFt, sim.vsiFpm, gearLocked(sim), sim.onGround);
  // The banners hold 0.5 s once up (0246, aero.js BANNER_HOLD_S): no flicker on a gusty threshold.
  sim.stallOnT = bannerLastOn(stallWarning, sim.stallOnT, sim.simTime);
  byId('stallAlertBanner').classList.toggle('hidden', !bannerShown(sim.stallOnT, sim.simTime));
  const quiet = sim.simTime - sim.tdT < 0.5;
  if (stallEdge(stallWarning, sim.simTime) && !quiet) hapt(alertPattern('stall', reducedMotion));
  if (pullEdge(gpwsWarning, sim.simTime) && !quiet) hapt(alertPattern('pullup', reducedMotion));
  const banner = byId('masterAlertBanner');
  // The rejected takeoff's warning (0107), with what to do, until the thrust is idle (Kid's plane
  // idles at once: 2 s): a phone held sideways shows alerts in the coach's slot, and the coach has the rest.
  const rto = sim.rto, kid = sim.assist === 'kid', fire = rto?.phase === 'fire' && (kid ? sim.simTime - rto.t0 < 2 : rto.idleS === null);
  // The windshear warning (0112), its first 6 s.
  const shear = sim.windshear?.phase === 'warning' && sim.simTime - sim.windshear.warnT < 6;
  sim.alertOnT = bannerLastOn(gpwsWarning || gearWarning || fire || shear, sim.alertOnT, sim.simTime);
  banner.classList.toggle('hidden', !bannerShown(sim.alertOnT, sim.simTime));
  const bannerText = fire ? (kid ? 'ENGINE FIRE' : 'ENGINE FIRE — IDLE, BRAKES') : shear ? (kid ? 'WINDSHEAR' : 'WINDSHEAR — MAX THRUST, PITCH 15°') : gearWarning ? 'TOO LOW — GEAR' : 'PULL UP — TERRAIN AHEAD';
  if (sim.alertOnT === sim.simTime && banner.textContent !== bannerText) banner.textContent = bannerText; // the held tail keeps its words
  // Spoken once per descent below 500 ft (GPWS mode 4A).
  if (gearWarning && !sim.gearWarned) { sim.gearWarned = true; audio?.callout('too low, gear'); }
  else if (!gearWarning && sim.raFt > 600) sim.gearWarned = false;
  // Overspeed (0127): past VMO / VNE or the flaps' placard, one "overspeed" (caption + voice) and
  // the IAS box flashes amber; a warning only, nothing breaks. Kid has no limit to keep.
  sim.speedLimitKts = kid ? null : speedLimitKts(spec, sim.flapDeg ?? 0);
  const over = overspeedStep(sim.overspeed, sim.iasKts, sim.speedLimitKts);
  if (over && !sim.overspeed) audio?.callout('overspeed');
  sim.overspeed = over;
  // The low-speed band (0128): the 1 g stall speed for where the flaps are (in transit too). Kid
  // has none (its protection keeps it off the stall), nor the F-16 (fly-by-wire, no card for it).
  sim.stallKts = kid || spec.pitchFbw ? null : stallSpeedKts(spec, sim.flapPos ?? sim.flapsIndex);
}

function updatePapi() {
  if (!papiLamps) return;
  // Every runway end's PAPI shows the true picture from where the aircraft is.
  const col = papiLamps.geometry.attributes.color.array;
  RUNWAY_ENDS.forEach((e, ei) => {
    const g = approachGeometry(e, sim.pos);
    const white = papiWhite(e, sim.pos, g.distM) ?? 0; // past the box: dark from behind
    // Lamps are numbered outward from the runway; the inboard lamps turn red first.
    for (let i = 0; i < 4; i++) {
      const k = (ei * 4 + i) * 3;
      const isWhite = (3 - i) < white;
      col[k] = 1; col[k + 1] = isWhite ? 1 : 0.13; col[k + 2] = isWhite ? 1 : 0.13;
    }
  });
  papiLamps.geometry.attributes.color.needsUpdate = true;

  // The HUD's word; its colour, fly-to glyph (▲▲ ▲ ◆ ▼ ▼▼) and lamp row are styles.css's, keyed on data-papi
  // (0089: never colour alone). Written only when the reading changes.
  const white = sim.activeEnd ? papiWhite(sim.activeEnd, sim.pos, sim.approach.distM) : null;
  sim.papiWhite = white;
  const txt = byId('txtPapiStatus');
  if (txt.dataset.papi !== `${white ?? ''}`) {
    txt.dataset.papi = white ?? '';
    txt.textContent = PAPI_WORDS[white] ?? '—';
  }
}
const PAPI_WORDS = ['LOW', 'SLIGHTLY LOW', 'ON GLIDESLOPE', 'SLIGHTLY HIGH', 'HIGH'];

// Re-pick the runway you're flying to (twice a second) and cache its approach geometry.
function updateActiveRunway(dt) {
  sim.rwySelectTimer -= dt;
  if (sim.rwySelectTimer <= 0) {
    sim.rwySelectTimer = 0.5;
    _euler.setFromQuaternion(sim.quat, 'YXZ');
    const hdg = (-_euler.y * RAD_TO_DEG + 360) % 360;
    // 0211: no runway (PAPI, runway wind, Kid's final guide) over the fields while the lesson flies.
    if (!sim.onGround) sim.activeEnd = sim.groundRef && grLib.live(sim.groundRef) ? null : selectActiveRunway(RUNWAY_ENDS, sim.pos, hdg, sim.activeEnd);
  }
  if (sim.activeEnd) {
    const ap = Object.assign(sim.approach, approachGeometry(sim.activeEnd, sim.pos));
    sim.ilsLocDots = ilsDots(ap.crossM, ap.distM + locPastThresholdM(sim.activeEnd), LOC_DOT_DEG);
    sim.ilsGsDots = ilsDots(ap.heightAbovePathM, ap.distM + AIM_POINT_M, GS_DOT_DEG);
  } else sim.ilsLocDots = sim.ilsGsDots = 0;
}

// The localizer antenna's distance past a landing threshold (~300 m beyond the far end), as the
// stabilized gate measures it (checkStabilizedGate); looked up once per runway end.
let _locEnd = null, _locPastM = 0;
function locPastThresholdM(end) {
  if (end !== _locEnd) {
    const geom = RUNWAYS_GEOM.find((r) => r.ends.includes(end.id));
    _locEnd = end;
    _locPastM = (geom ? geom.lengthM : end.lengthM) - end.displacedM + 300;
  }
  return _locPastM;
}

function updateCamera() {
  if (!aircraftRoot) return;
  const mode = sim.cameraMode;

  if (mode === 0) {
    // 1. Cockpit 3D Pilot Eye
    const eye = _v1.copy(sim.spec.eyeOffset).applyQuaternion(sim.quat);
    camera.position.copy(sim.pos).add(eye);

    const fwd = _v2.set(0, sim.spec.eyeOffset.y - 0.15, -400).applyQuaternion(sim.quat);
    camera.lookAt(_v3.copy(sim.pos).add(fwd));
    camera.up.set(0, 1, 0).applyQuaternion(sim.quat);

  } else if (mode === 1) {
    // 2. Smooth Orbit Chase Cam
    const cy = Math.cos(sim.orbitPitch);
    const ox = Math.sin(sim.orbitYaw) * cy * sim.orbitDist;
    const oy = Math.sin(sim.orbitPitch) * sim.orbitDist + 4;
    const oz = Math.cos(sim.orbitYaw) * cy * sim.orbitDist;

    const orbitOffset = _v1.set(ox, oy, oz).applyQuaternion(sim.quat);
    camera.position.copy(sim.pos).add(orbitOffset);
    camera.lookAt(sim.pos.clone().add(_v2.set(0, 2, -10).applyQuaternion(sim.quat)));
    camera.up.set(0, 1, 0);

  } else if (mode === 2) {
    // 3. Spotter Flyby Drone Cam
    const offset = _v1.set(160, 25, -350);
    camera.position.copy(sim.pos).add(offset);
    camera.lookAt(sim.pos);
    camera.up.set(0, 1, 0);

  } else if (mode === 3) {
    // 4. Passenger Left Wing Tip View
    const wingOffset = _v1.set(-sim.spec.wingSpanM * 0.48, 1.2, 2.5).applyQuaternion(sim.quat);
    camera.position.copy(sim.pos).add(wingOffset);
    camera.lookAt(sim.pos.clone().add(_v2.set(-0.2, 0.4, -20).applyQuaternion(sim.quat)));
    camera.up.set(0, 1, 0).applyQuaternion(sim.quat);

  } else if (mode === 4) {
    // 5. KDFW ATC Tower Cab View (96m tower)
    camera.position.set(-960, ground.heightAt(-960, -80) + 96, -80);
    camera.lookAt(sim.pos);
    camera.up.set(0, 1, 0);

  } else {
    // 6. Tail Drone Cam
    const tailOffset = _v1.set(0, 7.5, 24).applyQuaternion(sim.quat);
    camera.position.copy(sim.pos).add(tailOffset);
    camera.lookAt(sim.pos.clone().add(_v2.set(0, 1.2, -40).applyQuaternion(sim.quat)));
    camera.up.set(0, 1, 0);
  }
  // External cameras never dip under the terrain (hills, or a chase cam on the runway).
  if (mode !== 0) {
    const floor = ground.heightAt(camera.position.x, camera.position.z) + 1.5;
    if (camera.position.y < floor) camera.position.y = floor;
  }
}

// One HUD tape: a vertical scale whose inner edge is at x (side −1 = scale to the left of
// it, +1 = to the right), centred on y, scrolling so `value` sits at the readout.
// clearBelow: how far under the readout the scale's numbers stay out (the altitude tape's MSL tab).
function drawTape(x, y, side, value, pxPerUnit, minor, major, warn = false, clearBelow = 16) {
  const half = 90;
  hudCtx.save();
  hudCtx.beginPath();
  hudCtx.rect(side < 0 ? x - 60 : x, y - half, 60, half * 2);
  hudCtx.clip();
  // A faint dark strip keeps the scale readable over bright imagery and still shows the
  // runway through it (a text shadow blur did the same at many times the cost on software
  // rasterizers).
  hudCtx.fillStyle = 'rgba(2, 6, 23, 0.3)';
  hudCtx.fill();
  hudCtx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
  hudCtx.fillStyle = '#e0f2fe';
  hudCtx.font = '10px monospace';
  hudCtx.textAlign = side < 0 ? 'right' : 'left';
  hudCtx.beginPath();
  hudCtx.moveTo(x, y - half); hudCtx.lineTo(x, y + half);
  const lo = Math.floor((value - half / pxPerUnit) / minor) * minor;
  for (let v = lo; v <= value + half / pxPerUnit; v += minor) {
    const ty = y - (v - value) * pxPerUnit;
    const isMajor = v % major === 0;
    hudCtx.moveTo(x, ty); hudCtx.lineTo(x + side * (isMajor ? 9 : 5), ty);
    if (isMajor && (ty < y - 16 || ty > y + clearBelow)) hudCtx.fillText(`${v}`, x + side * 12, ty + 3.5);
  }
  hudCtx.stroke();
  hudCtx.restore();
  // The readout box points at the scale.
  const bw = side < 0 ? 44 : 56;
  const bx = side < 0 ? x - 8 - bw : x + 8;
  // An overspeed (0127) turns the box amber, flashing twice a second (steady for reduced motion).
  const amber = warn && (reducedMotion || (performance.now() / OVERSPEED_FLASH_MS | 0) % 2 === 0);
  hudCtx.fillStyle = 'rgba(2, 6, 23, 0.7)';
  hudCtx.strokeStyle = amber ? '#f59e0b' : '#38bdf8';
  hudCtx.beginPath();
  hudCtx.rect(bx, y - 11, bw, 22);
  hudCtx.fill(); hudCtx.stroke();
  hudCtx.fillStyle = amber ? '#fbbf24' : '#f0f9ff';
  hudCtx.font = 'bold 13px monospace';
  hudCtx.textAlign = 'center';
  hudCtx.fillText(`${Math.round(value)}`, bx + bw / 2, y + 4.5);
  hudCtx.textAlign = 'left';
}

// "MSL" under the altitude readout (0132, hudLayout.js altCaptionRect): the tape is the CG's height
// above sea level, the top bar's AGL the main wheels' radio altitude (sim.raFt). gateVerdict.js (lazy)
// draws it, in plain words for Kid and Learner (0140).
const _altCap = {};
// The tapes' inner edges this frame, canvas px (the ?debug snapshot's hudTapes, 0217), and the HUD's scale (0218).
const hudTapes = { speedX: 0, altX: 0, scale: 1 };
// The scale's numbers (text ty - 4 … ty + 3.5) stay off the tab's rows.
const ALT_CAPTION_CLEAR = ALT_BOX.h / 2 + 2 + ALT_CAPTION_H + 4;

// A HUD box from renderHud's virtual space to canvas px = CSS px (the ?debug snapshot, 0218).
const hudPx = (r, k = sim.hudScale) => r && { ...r, x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k };

function renderHud() {
  // On a tablet everything draws larger (0218, hudLayout.js hudScale): in a virtual w x h, s px each.
  const s = sim.hudScale;
  const w = hudCanvas.width / s;
  const h = hudCanvas.height / s;
  hudCtx.setTransform(s, 0, 0, s, 0, 0);
  hudCtx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;

  _euler.setFromQuaternion(sim.quat, 'YXZ');
  const pitchRad = _euler.x;
  const rollRad = _euler.z;
  const hdgTrue = -_euler.y * RAD_TO_DEG;
  const hdgDeg = Math.round((hdgTrue + 360) % 360);

  hudCtx.save();
  hudCtx.strokeStyle = '#38bdf8';
  hudCtx.fillStyle = '#38bdf8';
  hudCtx.lineWidth = 1.5;
  hudCtx.font = '12px monospace';

  // Aircraft Bore Sight Symbol
  hudCtx.beginPath();
  hudCtx.arc(cx, cy, 6, 0, Math.PI * 2);
  hudCtx.moveTo(cx - 18, cy); hudCtx.lineTo(cx - 6, cy);
  hudCtx.moveTo(cx + 6, cy); hudCtx.lineTo(cx + 18, cy);
  hudCtx.moveTo(cx, cy - 6); hudCtx.lineTo(cx, cy - 14);
  hudCtx.stroke();

  // Flight path marker (velocity vector), conformal (0073): the point in the scene the
  // aircraft is actually moving towards, projected through the camera, so it sits on the
  // ground exactly where the aircraft will meet it. Put it on the aim point to land there.
  const fpm = sim.vel.lengthSq() > 4 ? hudProject(_v1.copy(sim.vel).normalize().multiplyScalar(20000).add(camera.position), w, h) : null;
  if (fpm) {
    const fpmX = THREE.MathUtils.clamp(fpm.x, 40, w - 40), fpmY = THREE.MathUtils.clamp(fpm.y, 40, h - 40);
    hudCtx.strokeStyle = '#10b981';
    hudCtx.lineWidth = 2;
    hudCtx.beginPath();
    hudCtx.arc(fpmX, fpmY, 7, 0, Math.PI * 2);
    hudCtx.moveTo(fpmX - 18, fpmY); hudCtx.lineTo(fpmX - 7, fpmY);
    hudCtx.moveTo(fpmX + 7, fpmY); hudCtx.lineTo(fpmX + 18, fpmY);
    hudCtx.moveTo(fpmX, fpmY - 7); hudCtx.lineTo(fpmX, fpmY - 13);
    hudCtx.stroke();
    hudCtx.lineWidth = 1.5;
  }

  // Aim point (0073): a diamond on the runway's aiming point (the big white blocks, 1,000 ft
  // in), so "put the green ring on the diamond" flies the 3° path to the touchdown zone.
  const ae = sim.activeEnd;
  if (ae && !sim.onGround && sim.approach.distM > -AIM_POINT_M && sim.approach.distM < 20000) {
    const d = courseVector(ae.hdgT);
    const aim = hudProject(_v2.set(ae.thrX + d.x * AIM_POINT_M, ae.thrY, ae.thrZ + d.z * AIM_POINT_M), w, h);
    if (aim) {
      hudCtx.strokeStyle = '#f8fafc';
      hudCtx.beginPath();
      hudCtx.moveTo(aim.x, aim.y - 7); hudCtx.lineTo(aim.x + 7, aim.y);
      hudCtx.lineTo(aim.x, aim.y + 7); hudCtx.lineTo(aim.x - 7, aim.y); hudCtx.closePath();
      hudCtx.stroke();
    }
  }

  // Pitch Ladder
  hudCtx.save();
  hudCtx.translate(cx, cy);
  hudCtx.rotate(-rollRad);
  const pitchPxPerDeg = 7;
  const curPitchDeg = pitchRad * RAD_TO_DEG;
  [-20, -10, -5, 0, 5, 10, 15, 20].forEach(deg => {
    const dy = (curPitchDeg - deg) * pitchPxPerDeg;
    if (dy > -140 && dy < 140) {
      hudCtx.strokeStyle = deg === 0 ? 'rgba(56, 189, 248, 0.9)' : 'rgba(56, 189, 248, 0.45)';
      hudCtx.beginPath();
      hudCtx.moveTo(-35, dy); hudCtx.lineTo(-12, dy);
      hudCtx.moveTo(12, dy); hudCtx.lineTo(35, dy);
      hudCtx.stroke();
      if (deg !== 0) {
        hudCtx.fillStyle = '#38bdf8';
        hudCtx.font = '9px monospace';
        hudCtx.fillText(`${deg}`, 40, dy + 3);
      }
    }
  });
  hudCtx.restore();

  // Speed and altitude tapes: see-through scales that scroll past a boxed readout, so
  // they never hide the runway (2 px per knot, 0.2 px per foot over a 180 px window).
  // Their edges come in on a phone under 390 px across so both stay on screen (0217, hudLayout.js).
  const spdX = cx + speedTapeX(w), altX = altTapeX(w);
  hudTapes.speedX = spdX * s;
  hudTapes.altX = (cx + altX) * s;
  hudTapes.scale = s;
  drawTape(spdX, cy, -1, sim.iasKts, 2, 5, 20, sim.overspeed);
  drawTape(cx + altX, cy, 1, sim.mslFt, 0.2, 100, 500, false, ALT_CAPTION_CLEAR);
  gateVerdict?.drawAltCaption(hudCtx, altCaptionRect(cx, cy, _altCap, altX), sim.assist, w, sim, _windBox); // + the wind box's plain words (0142)
  if (sim.speedLimitKts) drawSpeedLimit(spdX, cy);
  if (sim.stallKts && !sim.onGround) gateVerdict?.drawStallBand(hudCtx, spdX, cy, sim.stallKts, sim.iasKts); // lazy (0156)
  if (sim.activeEnd && !sim.onGround) drawSpeedBug(spdX, cy);
  const showTrim = trimControl() && !((sim.wingLow || sim.xwTakeoff) && sim.assist !== 'kid'); // 0188, 0220: the pedals take the rocker's slot
  if (showTrim !== trimShown) { // the rocker follows (no layout work on other frames)
    trimShown = showTrim;
    byId('touchTrim').classList.toggle('hidden', !showTrim);
    if (!showTrim) { trimHeld.up = trimHeld.dn = false; sim.touchTrim = 0; }
  }
  const showPedals = !!(sim.wingLow || sim.xwTakeoff) && sim.assist !== 'kid'; // 0188, 0220: Kid's de-crab and line-up have the rudder
  if (showPedals !== pedalsShown) {
    pedalsShown = showPedals;
    byId('touchRudder').classList.toggle('hidden', !showPedals);
    if (!showPedals) { pedalHeld.l = pedalHeld.r = 0; sim.touchYaw = 0; }
  }
  const rudPct = showPedals ? Math.round(sim.touchYaw * 100) : 0;
  if (rudPct !== rudShown) { // the pedal's position, beside the throttle (it stays where it was left)
    rudShown = rudPct;
    byId('txtTouchRud').textContent = rudPct ? `${Math.abs(rudPct)}% ${rudPct < 0 ? 'L' : 'R'}` : '0';
  }
  // Pilot's trim bug (0094): drawn by the lazy gateVerdict.js (off the boot budget, 0156).
  if (trimControl() && sim.trimAlphaDeg != null) gateVerdict?.drawTrimBug(hudCtx, spdX, cy, trimSpeedKts(sim.spec, sim.trimAlphaDeg, sim.flapsIndex), sim.iasKts);
  if (sim.activeEnd && !sim.onGround && sim.raFt < 60) drawFlareCue(cx, cy);

  // Heading
  const hdgTop = headingBoxTop(cy);
  hudCtx.strokeStyle = '#38bdf8';
  hudCtx.fillStyle = 'rgba(2, 6, 23, 0.55)';
  hudCtx.fillRect(cx - 40, hdgTop, 80, HEADING_BOX_H);
  hudCtx.strokeRect(cx - 40, hdgTop, 80, HEADING_BOX_H);
  hudCtx.fillStyle = '#e0f2fe';
  hudCtx.textAlign = 'center';
  hudCtx.font = 'bold 13px monospace';
  // Magnetic, like the runway numbers and a real compass (0078); the wind box stays true.
  hudCtx.fillText(sim.hudHdg = `${magHeadingText(hdgTrue)}°M`, cx, hdgTop + 16);
  hudCtx.font = '12px monospace';

  drawWindBox(w, h, hdgDeg);
  ghost?.drawHud(hudCtx, spdX, cy, s); // 0230: over the speed tape

  // ILS Guidance Crosshairs
  // Fly-to bars: the localizer bar sits where the centreline is (left when you're right of
  // it), the glideslope bar where the path is (below when you're high). They read in dots
  // (0123, hudLayout.js ilsBarOffsetPx), the angle a real ILS needle shows and the stabilized
  // gate judges, with a tick at each dot. The glideslope bar goes on the ground (a takeoff roll
  // starts past the threshold, under the path: full-scale fly-up), once past its antenna, and
  // under the flare cue's 60 ft, where a real needle swings to fly-up and a kid would chase it.
  sim.ilsLocBarPx = sim.ilsGsBarPx = null;
  if (sim.activeEnd && sim.approach.distM > -500 && sim.approach.distM < 20000) {
    const B = ILS_BOX_HALF;
    const locDev = sim.ilsLocBarPx = -ilsBarOffsetPx(sim.ilsLocDots);
    const gs = !sim.onGround && sim.raFt >= 60 && sim.approach.distM > -AIM_POINT_M;
    const gsDev = gs ? (sim.ilsGsBarPx = ilsBarOffsetPx(sim.ilsGsDots)) : 0;

    hudCtx.fillStyle = 'rgba(245, 158, 11, 0.8)';
    for (let k = -ILS_MAX_DOTS; k <= ILS_MAX_DOTS; k++) {
      if (!k) continue;
      const o = k * ILS_PX_PER_DOT;
      // Upright marks along the bottom (localizer), flat ones down the right (glideslope): shaped
      // across their scale so they don't read as pitch-ladder rungs, and apart at the corner.
      hudCtx.fillRect(cx + o - 1, cy + B - 8, 2, 6);
      if (gs) hudCtx.fillRect(cx + B - 8, cy + o - 1, 6, 2);
    }
    hudCtx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
    hudCtx.setLineDash(ILS_DASH);
    hudCtx.beginPath();
    hudCtx.moveTo(cx + locDev, cy - B); hudCtx.lineTo(cx + locDev, cy + B);
    if (gs) { hudCtx.moveTo(cx - B, cy + gsDev); hudCtx.lineTo(cx + B, cy + gsDev); }
    hudCtx.stroke();
    hudCtx.setLineDash(NO_DASH);
  }

  // Stabilized-gate verdict (ticket 0020), for a few seconds after the gate
  if (sim.gate && sim.simTime < sim.gateShownUntil) gateVerdict?.drawGateVerdict(hudCtx, sim, w, h, caption.text);
  // A callout caption (0117) takes the same slot: it wins (a GPWS call just after lift-off).
  if (sim.takeoffCalloutIdx >= 0 && sim.simTime < sim.takeoffCallShownUntil && !caption.text) drawTakeoffCall(cx, cy);
  else if (sim.groundRef && !caption.text) grLib.drawHud(hudCtx, cx, refTop || takeoffCallTop(cy), sim.groundRef, sim, hdgTrue); // 0211, 0223: the arrow to the pole or the field, and its distance

  hudCtx.restore();
}

const ILS_DASH = [3, 3], NO_DASH = [];
let gateVerdict = null; // gateVerdict.js (lazy, fetched after boot): draws the stabilized gate's verdict
let ghost = null; // ghost.js (0230, lazy): the best landing's ghost and its HUD chip

// Screen position (HUD canvas px) of a world point, or null behind the camera.
const _hudP = new THREE.Vector3();
const _hudXY = { x: 0, y: 0 };
function hudProject(p, w, h) {
  _hudP.copy(p).project(camera);
  if (_hudP.z > 1 || _hudP.z < -1) return null;
  _hudXY.x = (_hudP.x + 1) / 2 * w;
  _hudXY.y = (1 - _hudP.y) / 2 * h;
  return _hudXY;
}

// Target speed (Vref + 5, + half the gust factor on a gusty day (0219); the short-field lesson's 61) on the speed tape (0073): a magenta bug and its band, Vref to
// the bug + 5, the speeds a stable approach lives in; the bug parks at the tape's end when off scale.
const _spdLabel = {};
let spdLabelLen = 0, spdLabelW = 0;
function drawSpeedBug(x, y) {
  const target = coachKts(); // the coach's target: 0181's short field flies the POH's 61
  const off = (target - sim.iasKts) * 2;
  const by = y - THREE.MathUtils.clamp(off, -88, 88);
  hudCtx.fillStyle = 'rgba(16, 185, 129, 0.35)';
  const top = THREE.MathUtils.clamp(y - (target + 5 - sim.iasKts) * 2, y - 90, y + 90);
  const bot = THREE.MathUtils.clamp(y - (target - 5 - coachGustKts() - sim.iasKts) * 2, y - 90, y + 90); // 0219: on a gusty day down to Vref, the coach's slow
  hudCtx.fillRect(x - 3, top, 3, bot - top);
  hudCtx.fillStyle = SPD_COLOR;
  hudCtx.beginPath();
  hudCtx.moveTo(x, by); hudCtx.lineTo(x + 9, by - 6); hudCtx.lineTo(x + 9, by + 6); hudCtx.closePath();
  hudCtx.fill();
  hudCtx.font = 'bold 11px monospace';
  const label = `SPD ${Math.round(target)}`;
  if (label.length !== spdLabelLen) { spdLabelLen = label.length; spdLabelW = hudCtx.measureText(label).width; } // monospace: the width follows the length
  const r = spdLabelRect(x, y, spdLabelW, _spdLabel); // 0245: a plate it can't lose over bright imagery (4.5:1)
  hudCtx.fillStyle = SPD_PLATE;
  hudCtx.fillRect(r.x, r.y, r.w, r.h);
  hudCtx.fillStyle = SPD_COLOR;
  hudCtx.textAlign = 'right';
  hudCtx.fillText(label, x, y + SPD_LABEL_DY);
  hudCtx.textAlign = 'left';
}

// The speed limit for the flaps (0127, aero.js speedLimitKts): an orange tick at it and an orange
// strip from it up the tape, inside the target band's strip; nothing when it is above the tape.
const _limitBand = { y: 0, tick: false, top: 0, bot: 0, show: false };
function drawSpeedLimit(x, y) {
  const b = speedLimitBand(y, sim.speedLimitKts, sim.iasKts, _limitBand);
  if (!b.show) return;
  hudCtx.fillStyle = 'rgba(249, 115, 22, 0.9)'; // orange: not the trim bug's amber
  hudCtx.fillRect(x - 7, b.top, 3, b.bot - b.top);
  if (b.tick) hudCtx.fillRect(x - 8, b.y - 1, 8, 2); // clear of the readout box (ends at x - 8)
}

// Pilot's trim (0094) works where the trim is the player's: not under an assist or a
// pitch-holding autopilot (they trim as they fly, sim.autoTrim), not on the F-16's fly-by-wire
// (its pitch law carries the trim), not on JSBSim (?fdm=jsbsim keeps its own trim).
const trimControl = () => !sim.autoTrim && !sim.spec.pitchFbw && !(jsbsim && jsbsim.flies(sim.aircraftKey));
const trimmable = () => trimControl() && sim.trimAlphaDeg != null;
let trimShown = false;

// Wind readout (0075): source, an arrow for where the wind blows relative to the nose, its
// speed and, low near the active runway, the cross and head/tail components. Box geometry in
// hudLayout.js; the text is refreshed once a second (syncWeatherUI), so nothing is built here.
const _windBox = windBoxRect(1, 1);
function drawWindBox(w, h, hdgDeg) {
  gateVerdict?.drawWindBox(hudCtx, windBoxRect(w, h, _windBox, leftHanded), sim.hudWind, hdgDeg); // lazy (0230: off the boot JS)
}

// Flare cue (0073): under 60 ft, FLARE above the boresight (and IDLE with power on from 20 ft of radio
// altitude, with the "retard" call, 0122).
function drawFlareCue(cx, cy) {
  const idle = sim.raFt <= 20 && sim.throttle > 0.05;
  hudCtx.font = 'bold 15px monospace';
  hudCtx.textAlign = 'center';
  hudCtx.fillStyle = idle ? '#fcd34d' : '#6ee7b7';
  hudCtx.fillText(idle ? '▼ IDLE ▼' : '▲ FLARE ▲', cx, cy - 34);
  hudCtx.textAlign = 'left';
}

// The takeoff callout's word (0035), just under the heading box (hudLayout.js).
function drawTakeoffCall(cx, cy) {
  const top = takeoffCallTop(cy);
  hudCtx.textAlign = 'center';
  hudCtx.fillStyle = 'rgba(15, 23, 42, 0.8)';
  hudCtx.fillRect(cx - TAKEOFF_CALL_W / 2, top, TAKEOFF_CALL_W, TAKEOFF_CALL_H);
  hudCtx.font = 'bold 15px monospace';
  hudCtx.fillStyle = '#f8fafc';
  const words = sim.assist === 'pilot' ? TAKEOFF_CALLOUT_HUD : TAKEOFF_CALLOUT_HUD_PLAIN;
  hudCtx.fillText(words[sim.takeoffCalloutIdx], cx, top + 18);
}

let airspace = null, airspaceReq = null, mapShown = true;
function renderRadar() {
  if (!mapShown) return; // a hidden panel (clean view, touch, narrow): nothing to draw (0197)
  const w = mapCanvas.width;
  const h = mapCanvas.height;
  mapCtx.clearRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h / 2;
  const scale = 0.007;

  mapCtx.fillStyle = '#090e1a';
  mapCtx.fillRect(0, 0, w, h);
  airspace?.draw(mapCtx, cx, cy, scale, sim.pos); // DFW's Class B (0197), under the runways

  mapCtx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  mapCtx.beginPath();
  mapCtx.arc(cx, cy, 35, 0, Math.PI * 2);
  mapCtx.arc(cx, cy, 65, 0, Math.PI * 2);
  mapCtx.stroke();

  // Runways in true orientation; the active one highlighted, airport idents labelled.
  mapCtx.lineCap = 'round';
  const labelled = new Set();
  for (const r of RUNWAYS_GEOM) {
    const d = courseVector(r.hdgT);
    const hx = d.x * r.lengthM / 2, hz = d.z * r.lengthM / 2;
    const ax = cx + (r.cx - hx - sim.pos.x) * scale, az = cy + (r.cz - hz - sim.pos.z) * scale;
    const bx = cx + (r.cx + hx - sim.pos.x) * scale, bz = cy + (r.cz + hz - sim.pos.z) * scale;
    const active = sim.activeEnd && r.ends.includes(sim.activeEnd.id);
    mapCtx.strokeStyle = active ? '#f59e0b' : '#38bdf8';
    mapCtx.lineWidth = active ? 3 : 2;
    mapCtx.beginPath(); mapCtx.moveTo(ax, az); mapCtx.lineTo(bx, bz); mapCtx.stroke();
    if (!labelled.has(r.airport)) {
      labelled.add(r.airport);
      mapCtx.fillStyle = '#94a3b8';
      mapCtx.font = '8px monospace';
      mapCtx.fillText(r.airport, Math.max(ax, bx) + 4, (az + bz) / 2);
    }
  }
  mapCtx.lineWidth = 1;

  const dx = cx + (DOWNTOWN_DALLAS.x - sim.pos.x) * scale;
  const dy = cy + (DOWNTOWN_DALLAS.z - sim.pos.z) * scale;
  mapCtx.fillStyle = '#10b981';
  mapCtx.beginPath();
  mapCtx.arc(dx, dy, 3.5, 0, Math.PI * 2);
  mapCtx.fill();
  mapCtx.fillText('DALLAS', dx + 5, dy + 2);

  // Ownship Chevron
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  mapCtx.save();
  mapCtx.translate(cx, cy);
  mapCtx.rotate(_euler.y);
  mapCtx.fillStyle = '#f59e0b';
  mapCtx.beginPath();
  mapCtx.moveTo(0, -7);
  mapCtx.lineTo(5, 6);
  mapCtx.lineTo(0, 3);
  mapCtx.lineTo(-5, 6);
  mapCtx.closePath();
  mapCtx.fill();
  mapCtx.restore();
  airspace?.status(mapCtx, sim.pos, sim.mslFt); // over everything: where you are, NOT FOR NAVIGATION
}

// Autothrottle: the model's trim throttle for this speed and path, plus corrections.
const _apAir = {};
// Filtered airspeed trend (kt/s) for the autothrottle's proportional term. A jump of
// > 5 kt in one sub-step is a teleport (mission load), not flight: skip that sample.
function updateIasTrend(dt) {
  if (sim.apPrevIasKts !== null && dt > 0) {
    const dIas = sim.iasKts - sim.apPrevIasKts;
    if (Math.abs(dIas) < 5) sim.apIasRate += (dIas / dt - sim.apIasRate) * Math.min(1, dt / 0.5);
  }
  sim.apPrevIasKts = sim.iasKts;
}

// Kid / Learner (assists.js): shape the stick into the envelope; Kid also flies the
// throttle, gear and flaps. Pilot never comes here. Reuses module-scope objects.
const assistState = createAssistState();
const _assistIn = {};
const _assistOut = { elev: 0, ail: 0, rud: 0 };
const _assistCfg = { gearDown: true, flapsIndex: 0 };
const NO_AOA_LIMIT_DEG = 90;
// The runway under the wheels, for groundSteerRudder (0110): _assistIn.rwyHdgDeg is its true heading
// when lined up on it (null off it), with the nose's heading, the offset and drift right of its
// centreline and full pedal's nose-wheel yaw rate at this groundspeed (gear.js noseSteerYawRate).
function runwayUnderWheels(gsMps, noseDeg) {
  const end = sim.activeEnd, ap = sim.approach, g = sim.spec.gear;
  const onRunway = sim.onGround && end && Math.abs(ap.crossM) < end.widthM / 2 + 3 && Math.abs(headingError(end.hdgT, noseDeg)) < 20;
  _assistIn.rwyHdgDeg = onRunway ? end.hdgT : null;
  if (!onRunway) return;
  const r = end.hdgT * DEG_TO_RAD; // right of the runway course (airports.js courseVector), no allocation
  _assistIn.noseHdgDeg = noseDeg;
  _assistIn.crossM = ap.crossM;
  _assistIn.crossVelMps = sim.vel.x * Math.cos(r) + sim.vel.z * Math.sin(r);
  _assistIn.steerRateDegS = g ? gsMps * Math.tan((g.steerDeg ?? 7) * DEG_TO_RAD) / (g.noseZ + g.mainZ) * RAD_TO_DEG : 0;
}

function applyAssists(cfg, pitchIn, rollIn, yawIn, dt) {
  const spec = sim.spec;
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  const wheelHeightM = sim.pos.y - sim.groundY - spec.gearHeight;
  const gsMps = Math.hypot(sim.vel.x, sim.vel.z);
  _assistIn.pitchIn = pitchIn; _assistIn.rollIn = rollIn; _assistIn.yawIn = yawIn;
  _assistIn.pitchDeg = _euler.x * RAD_TO_DEG;
  _assistIn.bankRightDeg = -_euler.z * RAD_TO_DEG;
  _assistIn.pitchRateUp = sim.angVel.x;
  _assistIn.rollRateRight = -sim.angVel.z;
  _assistIn.rollScale = rollHoldScale(spec, sim.tasKts * KTS_TO_MPS);
  _assistIn.yawRateRight = -sim.angVel.y;
  const noseDeg = -_euler.y * RAD_TO_DEG, trackDeg = Math.atan2(sim.vel.x, -sim.vel.z) * RAD_TO_DEG;
  _assistIn.driftDeg = headingError(noseDeg, trackDeg); // Kid's de-crab (0100)
  _assistIn.aoaDeg = sim.aoaDeg;
  _assistIn.betaDeg = sim.betaDeg;
  _assistIn.dihedralAil = dihedralAileron(spec, sim.betaDeg * DEG_TO_RAD);
  _assistIn.propAil = sim.propAil; // the prop's torque (0194)
  // The stall drill (0087) turns the stall protection off until the wing stalls (drillAssist).
  const drill = sim.stallDrill ? stallLib.drillAssist(sim.stallDrill.phase) : null;
  _assistIn.stallAoaDeg = drill && !drill.protect ? NO_AOA_LIMIT_DEG : stallAoaDeg(spec, sim.flapsIndex)
    - (sim.slowFlight && sfLib ? sfLib.slowGustAoaDeg(sim, sim.assist === 'pilot' ? 1 : 0.5) : 0); // the drill's bumps (0199)
  _assistIn.pitchUpMaxDeg = drill?.pitchUpMaxDeg ?? null; // the power-on stall's nose (0191)
  _assistIn.tailstrikeDeg = spec.maxGroundPitchDeg ?? 15;
  _assistIn.onGround = sim.onGround;
  _assistIn.noseWheelDown = !(sim.wheelLoads?.[0] <= 0); // JSBSim reports no wheel loads: its nose wheel steers
  _assistIn.wheelHeightM = wheelHeightM;
  _assistIn.airspeedMps = sim.tasKts * KTS_TO_MPS;
  _assistIn.flarePerS = spec.kidFlarePerS;
  _assistIn.vsMps = sim.vel.y;
  // A touchdown waiting to settle (0091) is a landing, not a touch-and-go: Kid holds the flare at
  // idle through a bounce instead of climbing away from it, so the bounce is graded.
  const departing = cfg.autoThrottle && updateDeparture(assistState, sim.onGround && !pendingLanding, sim.aglFt);
  // Kid hands-off guide: level flight, or the final (assists.js kidFinalGuide).
  _assistIn.guideBankDeg = 0;
  _assistIn.guideGammaDeg = 0;
  const ap = sim.approach;
  // Kid's windshear escape (0112): full power and the climb guide from the warning.
  const wsEscape = sim.windshear && wsLib.kidEscape(sim.windshear);
  if (wsEscape) {
    _assistIn.guideGammaDeg = 15 - sim.aoaDeg; // the escape's 15° nose up (Kid's pitch cap, 12.75°, and stall margin hold it under)
  } else if (drill?.kidPitchDeg) {
    _assistIn.guideGammaDeg = drill.kidPitchDeg - sim.aoaDeg; // the power-on stall (0191): Kid's nose up to its attitude
  } else if (departing || drill?.kidClimb) {
    _assistIn.guideGammaDeg = KID_CLIMB_GAMMA_DEG; // after lift-off or a stall: climb away, wings level
  } else if (cfg.handsOff && sim.activeEnd && !pendingLanding) { // a bounce settles under the flare alone
    kidFinalGuide(sim.activeEnd, ap, noseDeg, trackDeg, _assistIn, sim.wake?.end.id === sim.activeEnd.id ? wakeLib.kidLiftM(sim.wake, undefined, sim.wx) : sim.shortField ? sfdLib.kidLiftM() : 0,
      headwindPathRatio(sim.vel.x, sim.vel.z, sim.windVec.x, sim.windVec.z)); // the path over the ground (0199)
  }
  // No engine (0036): Kid's hands-off guide flies best glide and the challenge's pattern to
  // Addison, not a glidepath it can't hold (deadStick.js kidGuide).
  if (sim.deadStick) deadLib.kidGuide(sim.deadStick, sim, _assistIn);
  // The engine quit after takeoff (0104): best glide, land ahead (engineOut.js kidGuide).
  else if (sim.engineFailed && sim.engineOut) eoLib.kidGuide(sim, _assistIn);
  // The traffic pattern (0048): Kid's guide flies the legs and turns (pattern.js kidGuide).
  else if (sim.pattern && !departing) patLib.kidGuide(sim.pattern, sim, _assistIn);
  // Steep turns (0161): Kid's guide flies the turns, and returns Kid's and Learner's 53° cap (full stick = 45°).
  _assistIn.bankMaxDeg = sim.steepTurns ? stLib.kidGuide(sim.steepTurns, _assistIn) : sim.groundRef ? grLib.kidGuide(sim.groundRef, _assistIn) : 0; // 0211, 0223: the same cap, the circle's or the course's guide
  if (sim.emergencyDescent) _assistIn.bankMaxDeg = edLib.kidGuide(sim.emergencyDescent, _assistIn); // 0209: Kid spirals down; full stick = 40°
  if (sim.slowFlight) sfLib.kidGuide(sim.slowFlight, _assistIn); // slow flight (0164): level, on the heading
  _assistIn.noFloor = sim.engineFailed;
  // On the runway it is lined up on, Kid and Learner hold its centreline with the pedals (0110).
  runwayUnderWheels(gsMps, noseDeg);
  shapeControls(cfg, assistState, _assistIn, dt, _assistOut);
  if (sim.onGround) {
    // The soft-field landing (0256): Kid's guide holds the stick back on the roll, the nose wheel up to its slow end.
    const kidNose = sim.softLanding && cfg.handsOff ? slLib.kidNosePitchDeg(sim.softLanding, sim.gsKts) : null;
    if (kidNose !== null) _assistOut.elev = Math.min(_assistOut.elev, elevatorForPitch(kidNose, _assistIn.pitchDeg, sim.angVel.x));
    // The takeoff roll's stick, power and the stop are the player's, smoothed like Pilot's.
    sim.elevInput = THREE.MathUtils.lerp(sim.elevInput, _assistOut.elev, dt * 10);
    sim.aileronInput = THREE.MathUtils.lerp(sim.aileronInput, _assistOut.ail, dt * 10);
    sim.rudderInput = slewRudder(sim.rudderInput, _assistOut.rud, dt);
    return;
  }
  sim.elevInput = _assistOut.elev;
  sim.aileronInput = _assistOut.ail;
  sim.rudderInput = slewRudder(sim.rudderInput, _assistOut.rud, dt);
  // No engine (0036): no power to manage, and flaps are the pilot's call (the coach says when).
  if (sim.engineFailed) return;
  if (cfg.autoConfig && !wsEscape && !(sim.groundRef && grLib.live(sim.groundRef))) { // no gear or flaps in the shear; none round the pole or the field (0211: a sink at 1,000 ft is no approach)
    _assistCfg.gearDown = sim.gearDown; _assistCfg.flapsIndex = sim.flapsIndex;
    autoConfigure(spec, sim, _assistCfg);
    if (sim.shortField && _assistCfg.flapsIndex >= landingFlaps(spec)) _assistCfg.flapsIndex = sfdLib.FULL_FLAPS; // 0181: the POH's 30°
    if (sim.softLanding && _assistCfg.flapsIndex >= landingFlaps(spec)) _assistCfg.flapsIndex = slLib.FULL_FLAPS; // 0256: the same 30°
    if (flapsStuck()) _assistCfg.flapsIndex = 0; // 0210: the lever is stuck
    sim.gearDown = _assistCfg.gearDown; sim.flapsIndex = _assistCfg.flapsIndex;
  }
  if (cfg.autoThrottle) {
    updateIasTrend(dt);
    if (wsEscape) sim.throttle = 1;
    else if (sim.windshear?.phase === 'shear') { /* the outflow's speed gain: keep the power (the trap is to take it off) */ }
    else if (sim.emergencyDescent && edLib.kidIdle(sim.emergencyDescent)) sim.throttle = 0; // 0209: idle in the descent
    else if (drill && drill.kidThrottle !== null) {
      sim.throttle = drill.kidThrottle; // the stall drill: idle until the stall, then full power
    } else if (departing) {
      sim.throttle = 1; // full power until 1,000 ft
    } else if (wheelHeightM > 8) {
      const gammaDeg = Math.atan2(sim.vel.y, Math.max(20, gsMps)) * RAD_TO_DEG;
      // The go-around drill's fast approach; the steep turns' entry speed (0161).
      const drillKts = sim.goAround?.phase === 'approach' ? sim.goAround.holdKts + coachGustKts() : sim.steepTurns || sim.groundRef ? sim.loadedMission.kias : sim.slowFlight ? sfLib.slowKidKts(sim.slowFlight) : sim.emergencyDescent ? edLib.ED_KID_LEVEL_KTS : sim.shortField ? sfdLib.kidKts(flapsLanding(sfdLib.FULL_FLAPS), gustAddKts(spec, sim.wx)) : sim.noFlap ? nfLib.APPROACH_KTS + gustAddKts(spec, sim.wx) : sim.softLanding ? slLib.APPROACH_KTS + gustAddKts(spec, sim.wx) : 0;
      sim.throttle = autoThrottle(drillKts || kidTargetKts(spec, sim.flapsIndex, gustAddKts(spec, sim.wx)), gammaDeg, dt);
    } else {
      sim.throttle = Math.max(0, sim.throttle - dt * 0.5); // retard in the flare, like the autoland
    }
  }
}

function autoThrottle(targetKts, gammaDeg, dt) {
  airAt(sim.pos.y + sim.mslOffsetM, sim.isaDevC, sim.altimInHg, _apAir);
  const ff = trimThrottle(sim.spec, targetKts * KTS_TO_MPS, sim.flapsIndex, gammaDeg, sim.gearDown, _apAir);
  return autothrottleCommand(ff, sim.apAt, sim.iasKts, targetKts, sim.apIasRate, dt);
}

function resetApFilters() {
  sim.apPrevIasKts = null;
  sim.apIasRate = 0;
  sim.apAt.trim = 0;
  sim.apGsIntegral = 0;
  sim.apGsEndId = null;
}

// `final` (?debug only, 0068): fly the default final to another runway end or distance.
function loadScenario(key, final = null) {
  coachTopHeld = false;
  hapticsReset();
  replaying?.stop(false); // a restart ends a replay without the old card (0019)
  if (replayBuf) replayLib.resetReplay(replayBuf);
  const mission = final ? { ...MISSIONS[0], ...final } : missionByKey(key, sim.dynamicMissions);
  // A mission flown in one airframe (the stall drill's Cessna) brings it; the next mission
  // without one gives yours back.
  if (mission.aircraft) {
    if (mission.aircraft !== sim.aircraftKey) { aircraftBeforeMission ??= sim.aircraftKey; setAircraft(mission.aircraft); }
  } else if (aircraftBeforeMission) { setAircraft(aircraftBeforeMission); aircraftBeforeMission = null; }
  // A night or dusk mission flies its own sky; the next mission without one gives your When? back.
  if (mission.key !== sunPickedFor) {
    sunPickedFor = null;
    const sky = missionSun(mission, sim.timeOfDayMode, sunBeforeMission);
    sunBeforeMission = sky.before;
    if (sky.mode !== sim.timeOfDayMode) { sim.timeOfDayMode = sky.mode; applySun(); }
  }
  sim.missionKey = mission.key;
  sim.towerFor = null;
  let trimAlpha = null;
  sim.loadedMission = mission;
  sim.brakesOn = false;
  sim.apMaster = false;
  sim.apApproach = false;
  resetApFilters();
  resetAssistState(assistState);
  softResetAt = null;
  sim.lastCalloutIdx = -1;
  sim.takeoffCalloutIdx = -1;
  sim.takeoffCalls.length = 0;
  sim.takeoffCallShownUntil = 0;
  Object.assign(sim.gateState, { armed: false, armFt: GATE_VMC_FT, done: false });
  sim.gate = null;
  sim.gateShownUntil = 0;
  sim.angVel.set(0, 0, 0);
  sim.rwySelectTimer = 0;
  sim.landingGraded = false;
  sim.airborneTime = 0;
  sim.lastLanding = null;
  sim.fuelGal = null; // fuel.js fills the tanks (and clears fuelOut) for the new flight (0162)
  pendingLanding = null;
  if (cockpitEntered) rememberPrefs(); // the last mission flown (0022); a deep link counts once flown
  startGoAroundDrill(mission);
  startDrills(mission);
  resetCoach();
  coachHandover = false;
  Object.assign(tutor, createTutor());
  byId('resultsCard').classList.add('hidden');
  resumeFromResults();

  if (mission.kind === 'final') {
    const end = runwayEnd(mission.airport, mission.rwy);
    sim.activeEnd = end;
    refreshWeather(); // the spawn's air (density, altimeter) is this field's, or this mission's (0092)
    // The go-around drill (0047) starts fast and high on purpose.
    const vApp = (mission.kias ?? sim.spec.vrefKts + 5 + (mission.fastKts ?? 0)) * KTS_TO_MPS; // indicated (0181: the short field's flaps-up 70)
    const airThr = airAt(end.thrY + REF_ELEV_M, sim.isaDevC, sim.altimInHg);
    const vTas = tasFromIas(vApp, airThr.sigma);
    const highM = Math.tan((mission.highDots ?? 0) * GS_DOT_DEG * DEG_TO_RAD) * (mission.distNm * NM_TO_M + AIM_POINT_M);
    const s = approachSpawn(end, mission.distNm, vTas, highM);
    sim.pos.set(s.pos.x, s.pos.y, s.pos.z);
    sim.vel.set(s.vel.x, s.vel.y, s.vel.z);
    sim.flapsIndex = mission.flaps ?? landingFlaps(sim.spec);
    // Spawn in trim: pitch = trim AoA − 3° path, so the final starts stable, not sinking.
    const pitch = (trimAoaDeg(sim.spec, vApp, sim.flapsIndex) - 3) * DEG_TO_RAD;
    sim.quat.setFromEuler(_euler.set(pitch, s.yawRad, 0, 'YXZ'));
    sim.throttle = trimThrottle(sim.spec, vApp, sim.flapsIndex, -3, true, airThr);
    trimAlpha = trimAoaDeg(sim.spec, vApp, sim.flapsIndex);
    sim.gearDown = true;
    sim.onGround = false;
    sim.activeEnd = end;
  } else if (mission.kind === 'takeoff') {
    const end = runwayEnd(mission.airport, mission.rwy);
    const s = takeoffSpawn(end, mission.fullLength ? 30 - end.displacedM : 60); // 0104: all the pavement
    sim.pos.set(s.pos.x, ground.heightAt(s.pos.x, s.pos.z) + sim.spec.gearHeight, s.pos.z);
    sim.vel.set(0, 0, 0);
    sim.quat.setFromAxisAngle(_v3.set(0, 1, 0), s.yawRad);
    sim.throttle = 0;
    sim.flapsIndex = mission.flaps ?? 1;
    // Takeoff trim: a neutral stick flies the climb-out speed (Vy, else 1.2 Vr) once it lifts off (0141).
    trimAlpha = takeoffTrimAoaDeg(sim.spec, sim.flapsIndex);
    sim.gearDown = true;
    sim.onGround = true;
    sim.activeEnd = end;
  } else if (mission.kind === 'drill') {
    // High over a fixed point, clean, in trim at its speed and level (0087).
    const [x, z] = mission.pos;
    const vIas = mission.kias * KTS_TO_MPS;
    const y = ground.heightAt(x, z) + mission.aglFt * FT_TO_M;
    const air = airAt(y + REF_ELEV_M, sim.isaDevC, sim.altimInHg);
    const vTas = tasFromIas(vIas, air.sigma);
    const d = courseVector(mission.hdg);
    sim.pos.set(x, y, z);
    sim.vel.set(d.x * vTas, 0, d.z * vTas);
    sim.flapsIndex = mission.flaps ?? 0; // the power-on stall's takeoff flaps (0191)
    sim.gearDown = !!sim.spec.fixedGear;
    sim.quat.setFromEuler(_euler.set(trimAoaDeg(sim.spec, vIas, sim.flapsIndex) * DEG_TO_RAD, -mission.hdg * DEG_TO_RAD, 0, 'YXZ'));
    // The dead-stick challenge: the engine has just quit, the trim already set for best glide.
    sim.throttle = mission.deadStick ? 0 : trimThrottle(sim.spec, vIas, sim.flapsIndex, 0, sim.gearDown, air);
    trimAlpha = trimAoaDeg(sim.spec, mission.deadStick ? sim.spec.vGlideKts * KTS_TO_MPS : vIas, sim.flapsIndex);
    sim.onGround = false;
    sim.activeEnd = null;
  } else {
    const [x, y, z] = mission.pos;
    const yaw = -mission.hdg * DEG_TO_RAD;
    const d = courseVector(mission.hdg);
    sim.pos.set(x, y, z);
    // A tour's speed is the jets'; the Cessna starts at ~VNO (0.8 VNE), not past its VNE (0127).
    const v = sim.spec.vneKts ? Math.min(mission.speedMps, 0.8 * sim.spec.vneKts * KTS_TO_MPS) : mission.speedMps;
    sim.vel.set(d.x * v, 0, d.z * v);
    sim.quat.setFromAxisAngle(_v3.set(0, 1, 0), yaw);
    sim.throttle = mission.throttle;
    sim.flapsIndex = 0;
    sim.gearDown = !!sim.spec.fixedGear;
    sim.onGround = false;
    sim.activeEnd = null;
  }
  sim.engineN = sim.throttle; // engines start spooled to the spawn's power setting
  // Finals and the drill are trimmed for their speed (the wind can change the airspeed after the
  // spawn); tours spawn level, so their first step's angle of attack is the trim (0090).
  sim.trimAlphaDeg = trimAlpha;
  sim.trimUsed = false; // the hold-to-trim stand-in helps until the player trims (0094)
  sim.spoilers = 0; // a landing's deployed spoilers must not ride into the next final
  sim.aoaPrevRad = null; sim.aoaRateF = 0; // a teleport: no α-rate from the old α (flightModel.js Cmα̇, 0202)
  sim.gateVsFpm = null; // nor the old flight's sink rate at the gate
  // Airline practice on a final: autobrake 2 armed, reversers stowed (systems.js). The
  // gear and flaps start where the spawn put the levers.
  sim.autobrake = mission.kind === 'final' && systemsOf(sim.spec).autobrake ? 2 : 0;
  // 0252: approaches and takeoffs fly into the METAR's cloud; the visual drills and tours are VFR lessons, flown clear of it.
  sim.cloudFog = mission.kind === 'final' || mission.kind === 'takeoff';
  sim.gearWarned = false;
  sim.overspeed = false;
  sim.stallOnT = sim.alertOnT = -1; // no banner held over from the last flight (0246)
  seedSystems(sim.spec, sim);
  sim.groundY = ground.heightAt(sim.pos.x, sim.pos.z);
  // Airborne spawns fly their speed through the air: the wind adds to the ground velocity
  // (a final with a tailwind starts at its airspeed, not 5 kt slow).
  if (!sim.onGround) {
    refreshWeather(); // this field's (or this mission's, 0092) wind
    updateWind(0);
    sim.vel.add(sim.windVec);
  }
  photoreal?.noteSessionReuse(); // a new mission keeps the same Google session (usage counter)
  if (sim.activeEnd) Object.assign(sim.approach, approachGeometry(sim.activeEnd, sim.pos));
  ghost?.reset();
  byId('rngThrottle').value = Math.round(sim.throttle * 100);
  syncMissionPicker(mission);
}

// Time of day (ticket 0014): Now (the real sun over DFW, followed minute by minute), or
// today's Dawn / Noon / Dusk / Night. The sun sets light direction, light colours, sky and haze.
function placeSun() {
  Object.assign(sun, sunPreset(TIME_MODES[sim.timeOfDayMode], new Date(), DFW_ORIGIN_LAT, DFW_ORIGIN_LON));
  sunDirection(sun, _sunVec);
  sunLight.position.set(_sunVec.x, _sunVec.y, _sunVec.z).multiplyScalar(10000);
  const look = skyForSun(sun.elevationDeg);
  sunLight.color.setHex(look.sun);
  sunLight.intensity = look.sunIntensity * LIGHT_SCALE;
  ambientLight.color.setHex(look.ambient);
  ambientLight.intensity = look.ambientIntensity * LIGHT_SCALE;
}

// Terrain relief is baked into vertex colours once per tile, so it takes the boot-time sun,
// held at least 20° up: a grazing or night sun would blacken every slope facing away.
function reliefSunDir() {
  const d = sunDirection({ elevationDeg: Math.max(20, sun.elevationDeg), azimuthDeg: sun.azimuthDeg });
  return new THREE.Vector3(d.x, d.y, d.z);
}

function applySun() {
  placeSun();
  applySky(); // also re-lights the ground
  const mode = TIME_MODES[sim.timeOfDayMode];
  for (const btn of document.querySelectorAll('#timePicker .btnTime')) {
    const on = Number(btn.dataset.time) === sim.timeOfDayMode;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  byId('txtSkyNow').textContent = skyCaption(mode);
  byId('txtTimeBadge').textContent = mode;
  byId('btnTimeOfDay').title = `Sun: ${mode} (${Math.round(sun.elevationDeg)}° up). Cycle Now / Dawn / Noon / Dusk / Night`;
}

// One line under the When? picker: what the sky over Dallas is doing at that moment.
const DALLAS_CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' });
function skyCaption(mode) {
  const st = skyDome?.state ?? NO_SKY;
  const el = Math.round(sun.elevationDeg);
  const light = el > 6 ? `sun ${el}° up` : el > -1 ? 'sun on the horizon' : sun.elevationDeg > -6 ? 'twilight' : 'dark';
  const moon = st.moonElevationDeg > 0 ? `Moon ${Math.round(st.moonIllumination * 100)}% lit, ${Math.round(st.moonElevationDeg)}° up` : 'Moon below the horizon';
  const when = mode === 'Now' ? `Live over Dallas, ${DALLAS_CLOCK.format(new Date(sun.at))}` : `Today's ${mode === 'Noon' ? 'midday' : mode.toLowerCase()} in Dallas, ${DALLAS_CLOCK.format(new Date(sun.at))}`;
  return `${when} · ${light} · ${moon}`;
}
for (const btn of document.querySelectorAll('#timePicker .btnTime')) {
  btn.addEventListener('click', () => { sim.timeOfDayMode = Number(btn.dataset.time); sunBeforeMission = null; sunPickedFor = sim.missionKey; applySun(); });
}

// Clean view (desktop): panels folded away, the world fills the screen (H toggles).
function setCleanView(clean, remember = true) {
  document.body.classList.toggle('view-clean', clean);
  if (!clean) setHudMenu(false);
  sizeMap();
  if (remember) { try { saveCleanView(window.localStorage, clean); } catch { /* storage unavailable */ } }
  if (renderer && hudBig) handleResize(); // HUD text Large applies in the clean view only on desktop (0244)
}
byId('btnPanelsShow').addEventListener('click', () => setCleanView(false));
byId('btnPanelsHide').addEventListener('click', () => setCleanView(true));

function toggleTimeOfDay() {
  sim.timeOfDayMode = (sim.timeOfDayMode + 1) % TIME_MODES.length;
  sunBeforeMission = null; // your choice now, kept through this mission's reloads
  sunPickedFor = sim.missionKey;
  applySun();
}

let rngThrottleEl = null;
let draggingThrottle = false;
// The flap lever's detent (deg) for the current notch, as the airframe labels it.
const flapDeg = () => (sim.spec.flapDetentsDeg ?? sim.flapAngles)[sim.flapsIndex];
// Where the flaps are, and where they are going while they move (systems.js).
const flapText = () => {
  const at = Math.round(sim.flapDeg ?? flapDeg());
  return at === flapDeg() ? `${at}°` : `${at}→${flapDeg()}°`;
};

function syncUI() {
  const throttlePct = Math.round(sim.throttle * 100);
  byId('txtThrottle').textContent = sim.engineFailed ? 'ENG OUT' : `${throttlePct}%`;
  // Autothrottle and gamepad move sim.throttle too: keep the slider honest, but never
  // fight a player who is dragging it (ticket 0017). Focus alone doesn't count: a range
  // input keeps focus after a click, and arrow keys must step from the current throttle.
  const rng = rngThrottleEl || (rngThrottleEl = byId('rngThrottle'));
  if (!draggingThrottle && Math.abs(Number(rng.value) - throttlePct) >= 1) rng.value = throttlePct;
  byId('txtIasGs').textContent = `${Math.round(sim.iasKts)}/${sim.gsKts}K`;
  byId('txtAltMsl').textContent = `${sim.mslFt} FT`;
  byId('txtAltAgl').textContent = `${sim.raFt} FT`; // RADAR AGL: the wheels' radio altitude (0122)
  byId('txtVsi').textContent = `${sim.vsiFpm} FPM`;
  byId('txtGLoad').textContent = `${sim.loadFactor.toFixed(2)}G`; // the seat's, body up axis (0121)
  byId('txtAoaBadge').textContent = `${fixed1(sim.aoaDeg)}°`;

  _euler.setFromQuaternion(sim.quat, 'YXZ');
  byId('txtRadarHdg').textContent = `${magHeadingText(-_euler.y * RAD_TO_DEG)}°M`;

  const nav1 = byId('txtNav1');
  if (sim.activeEnd) {
    const distNm = Math.max(0, sim.approach.distM) / NM_TO_M;
    byId('txtNavDist').textContent = `DME ${distNm.toFixed(1)} NM`;
    nav1.textContent = `NAV1: ${sim.activeEnd.name} ILS · RWY ${magHeadingText(sim.activeEnd.hdgT)}°M`;
  } else {
    byId('txtNavDist').textContent = 'DME ---';
    nav1.textContent = 'NAV1: no runway ahead';
  }
  byId('txtSurfaceState').textContent = sim.onGround ? 'TOUCHDOWN / GROUND' : 'AIRBORNE';

  if (sim.engineFailed) sim.apMaster = sim.apApproach = false; // no engine, no autopilot (0036)
  byId('btnApMaster').classList.toggle('active', sim.apMaster);
  byId('btnApHdg').classList.toggle('active', sim.apHdgHold);
  byId('btnApAlt').classList.toggle('active', sim.apAltHold);
  byId('btnApApr').classList.toggle('active', sim.apApproach);

  // Gear and flaps as they are, not as the levers are: amber while the hydraulics move them.
  const locked = gearLocked(sim), transit = gearInTransit(sim);
  byId('btnGear').classList.toggle('active', locked);
  byId('btnGear').classList.toggle('active-amber', transit);
  byId('txtGear').textContent = locked ? 'DOWN 3 GRN' : transit ? (sim.gearDown ? 'TRANSIT ▼' : 'TRANSIT ▲') : 'UP';

  byId('txtFlaps').textContent = flapText();
  byId('btnBrakes').classList.toggle('active-amber', sim.brakesOn);
  byId('txtBrakes').textContent = sim.brakesOn ? 'SET' : sim.autobrakeActive ? 'AUTO' : 'OFF';
  const sys = systemsOf(sim.spec);
  byId('btnAutobrake').disabled = !sys.autobrake;
  byId('txtAutobrake').textContent = sys.autobrake ? AUTOBRAKE_LABELS[sim.autobrake] : 'N/A';
  byId('btnAutobrake').classList.toggle('active-amber', sim.autobrakeActive);
  byId('btnReverse').disabled = !sys.reverser;
  byId('txtReverse').textContent = !sys.reverser ? 'N/A' : sim.reverserPos >= 1 ? 'REV' : sim.reverserPos > 0 ? 'UNLK' : 'STOW';
  byId('btnReverse').classList.toggle('active-amber', sim.reverserPos > 0);
  byId('txtHyd').textContent = sys.hydraulics ? `HYD ${sim.hydPsi} PSI` : 'HYD —';

  byId('meterElev').textContent = `${Math.round(sim.elevInput * 100)}%`;
  byId('meterAil').textContent = `${Math.round(sim.aileronInput * 100)}%`;
  byId('meterRud').textContent = `${Math.round(sim.rudderInput * 100)}%`;

  const knob = byId('virtualStickKnob');
  if (knob) {
    const kx = sim.aileronInput * 36;
    const ky = sim.elevInput * 36;
    knob.style.transform = `translate(${kx}px, ${ky}px)`;
  }

  // Show the autopilot's hands: light the stick and throttle while it flies them.
  if (sim.apMaster !== apGlowShown) {
    apGlowShown = sim.apMaster;
    for (const id of AP_GLOW_IDS) byId(id)?.classList.toggle('ap-flying', sim.apMaster);
  }

  // Phone layout (touch deck + telemetry strip)
  const tKnob = byId('touchStickKnob');
  tKnob.style.transform = `translate(${sim.aileronInput * 44}px, ${sim.elevInput * 44}px)`;
  const thrPct = Math.round(sim.throttle * 100);
  byId('txtTouchThr').textContent = sim.engineFailed ? 'OUT' : `${thrPct}%`; // THR OUT: the dead-stick (0036)
  byId('touchThrottleFill').style.height = `${thrPct}%`;
  byId('touchThrottleHandle').style.bottom = `${thrPct}%`;
  byId('touchThrottle').setAttribute('aria-valuenow', String(thrPct));
  byId('txtTouchGear').textContent = locked ? 'DN' : transit ? '···' : 'UP';
  byId('touchGear').classList.toggle('active', locked);
  byId('txtTouchFlaps').textContent = flapText();
  byId('touchBrakes').classList.toggle('active-amber', sim.brakesOn);
  // On the ground the ILS button is the reverse levers (airframes that have them).
  const revSlot = sim.onGround && !!sys.reverser;
  const ilsTxt = revSlot ? (sim.reverserPos > 0 ? 'REV ON' : 'REV') : 'ILS AUTO';
  const ilsEl = byId('txtTouchIls');
  if (ilsEl.textContent !== ilsTxt) ilsEl.textContent = ilsTxt;
  byId('touchIls').classList.toggle('active-amber', revSlot ? sim.reverserPos > 0 : sim.apApproach);
  byId('txtPhoneIas').textContent = `${Math.round(sim.iasKts)}`;
  byId('txtPhoneAgl').textContent = `${sim.raFt}`; // the wheels' height, what the callouts say (0122)
  byId('txtPhoneVs').textContent = `${sim.vsiFpm}`;
  byId('txtPhoneThr').textContent = sim.engineFailed ? 'OUT' : `${throttlePct}%`;
  byId('txtPhoneConfig').textContent = `${sim.spec.fixedGear ? 'FIXED' : locked ? 'DN' : transit ? '···' : 'UP'} · ${flapText()}`;
  const papi = byId('txtPapiStatus');
  const phonePapi = byId('txtPhonePapi');
  if (phonePapi.dataset.papi !== papi.dataset.papi) {
    phonePapi.dataset.papi = papi.dataset.papi; // the glyph tells LOW from SLIGHTLY LOW (styles.css)
    phonePapi.textContent = papi.textContent.replace('ON GLIDESLOPE', 'ON GS').replace('SLIGHTLY ', '');
  }
}

function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w === 0 || h === 0) return;

  renderer?.setSize(w, h); // none without WebGL (0248)
  camera.aspect = w / h;
  camera.fov = cameraFovDeg(w, h); // wider vertical in portrait (0044)
  camera.updateProjectionMatrix();
  photoreal?.resize();

  hudCanvas.width = w;
  hudCanvas.height = h;
  // 0218: larger on a tablet; the callout caption follows (styles.css --hud-s). 0244: HUD text Large on top of it,
  // and .hud-big grows the top bar's numbers and the coach's words where it applies (not a phone held sideways).
  sim.hudScale = hudScale(w, h, touchOnly, hudBig && (touchOnly || document.body.classList.contains('view-clean')));
  document.documentElement.style.setProperty('--hud-s', sim.hudScale);
  document.documentElement.classList.toggle('hud-big', sim.hudScale > hudScale(w, h, touchOnly));

  sizeMap();
  placeCoach(true);
}

// The moving map's canvas follows its panel; showing the panels (clean view off) sizes it again.
// The Class B layer (0197) is a lazy chunk fetched once, only where the map panel is shown (not on touch).
function sizeMap() {
  const mapRect = mapCanvas.parentElement.getBoundingClientRect();
  mapShown = mapRect.width > 0;
  mapCanvas.width = Math.max(120, Math.floor(mapRect.width));
  mapCanvas.height = Math.max(80, Math.floor(mapRect.height));
  if (mapRect.width && !airspaceReq) airspaceReq = import('./airspace.js').then((m) => m.loadAirspace()).then((a) => { airspace = a; }).catch(console.warn);
}

window.addEventListener('resize', handleResize);

// Modal Triggers. The modal is a dialog (ticket 0007): Tab stays inside it while it is open,
// Escape closes it, and focus goes back to whatever opened it.
const onboardingModal = byId('onboardingModal');
let modalOpener = null;
let cockpitEntered = false; // the start screen was dismissed once (ticket 0032)
function openModal(opener) {
  modalOpener = opener;
  refreshMissionBests();
  onboardingModal.classList.remove('hidden');
  byId('modalPanel').focus({ preventScroll: true });
}
// Focus goes back to the opener only when the modal was dismissed from the keyboard (Esc,
// or ✕ activated with Enter/Space); after a mouse/touch close or ENTER COCKPIT nothing
// keeps focus, so a flight key can't land on a HUD button.
function closeModal(restoreFocus = false) {
  cockpitEntered = true; // ENTER COCKPIT, ✕ or Esc: the flight is under way
  if (tiltOn) tilt?.on || tiltBusy ? tiltKept || tilt?.recentre() : setTilt(true);
  tiltKept = false; // the phone as it is held now is level; a stored on asks inside this tap
  hapticsReset(); // an onset behind the start screen was not felt: re-arm it
  onboardingModal.classList.add('hidden');
  // On phones the Missions button lives in the folded menu: fall back to ☰ Menu.
  const back = restoreFocus && [modalOpener, byId('btnMenu')].find((el) => el?.offsetParent);
  if (back) back.focus({ preventScroll: true });
  else document.activeElement?.blur();
  modalOpener = null;
}
const modalOpen = () => !onboardingModal.classList.contains('hidden');
byId('btnCloseModal').addEventListener('click', (e) => {
  applyCoachChoice();
  closeModal(e.detail === 0);
});
// ?fdm=jsbsim: the Cessna flies on JSBSim (WASM, LGPL, src/fdm/), fetched only once someone
// starts flying so it never touches boot. Until it arrives (or if it can't load) the
// built-in model flies; the adapter picks up from wherever the aircraft is.
const jsbsimWanted = fdmFromLink(window.location.search) === 'jsbsim';
let jsbsim = null;
let jsbsimLoading = false;
function loadJsbsimOnce() {
  if (!jsbsimWanted || jsbsimLoading) return;
  jsbsimLoading = true;
  import('./fdm/loadJsbsim.js')
    .then((m) => m.loadJsbsim(import.meta.env.BASE_URL))
    .then((f) => { jsbsim = f; })
    .catch((e) => console.warn('[openaero] JSBSim unavailable, flying the built-in model:', e));
}

byId('btnStartFlight').addEventListener('click', () => {
  loadJsbsimOnce();
  if (!detailedModelsArmed) {
    detailedModelsArmed = true;
    attachDetailedModel(sim.aircraftKey);
  }
  if (byId('chkAutoSound').checked) initAudio();
  applyCoachChoice();
  import('./atis.js').then((m) => m.showAtis(sim)).catch(() => {}); // the ATIS-style briefing (0030)
  import('./tower.js').then((m) => { towerLib = m; }).catch(() => {});
  if (sim.loadedMission?.kind === 'takeoff') {
    const d = densityAltitudeText();
    showToast(`DA ${d.ft} at ${d.where}${d.thin ? ': thin air, longer roll, weaker climb' : ` (${d.src})`}`, 6000);
  }
  // The (billable) Google session starts only when someone actually flies, once per page.
  if (photorealAllowed(window.location) && !terrainOnly(window.location.search)) photoreal.start(`${import.meta.env.BASE_URL}api/config`);
  closeModal();
  rememberPrefs();
  byId('btnStartFlight').textContent = 'Fly ✈';
});
// Sound, camera and the last mission flown, kept between visits (0022, src/prefs.js). The
// start screen's sound box is the one record of sound: the in-flight toggle writes it too.
const prefStore = () => window.localStorage;
const rememberPrefs = () => savePrefs(prefStore, { sound: byId('chkAutoSound').checked, camera: sim.cameraMode, mission: sim.missionKey, tilt: tiltOn });
byId('btnOpenMissions').addEventListener('click', (e) => {
  setHudMenu(false);
  syncDensityAltitude(); // the active runway may have changed since the pick
  openModal(e.currentTarget);
});
document.addEventListener('keydown', (e) => {
  if (!modalOpen()) return;
  if (e.key === 'Escape') { byId('btnCloseModal').click(); return; }
  if (e.key !== 'Tab') return;
  const items = [...onboardingModal.querySelectorAll('button, input, select, a[href]')]
    .filter((el) => !el.disabled && el.offsetParent);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  const inside = onboardingModal.contains(document.activeElement) && document.activeElement !== byId('modalPanel');
  if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
});

// Phone top HUD (ticket 0021): ☰ Menu opens the folded bars as a sheet (CSS shows #hudMenu
// always from lg up). Picking a mission, resetting or touching the view closes it.
function setHudMenu(open) {
  const menu = byId('hudMenu');
  const btn = byId('btnMenu');
  // Focus inside a sheet that is about to vanish goes back to the button that opens it.
  if (!open && menu.contains(document.activeElement) && btn.offsetParent) btn.focus();
  menu.classList.toggle('open', open);
  btn.setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('hud-menu-open', open);
}
byId('btnMenu').addEventListener('click', () => {
  setHudMenu(!byId('hudMenu').classList.contains('open'));
});
for (const id of ['simCanvas', 'touchStick', 'touchThrottle']) {
  byId(id).addEventListener('pointerdown', () => setHudMenu(false));
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setHudMenu(false); });

byId('missionList').addEventListener('click', (e) => {
  const btn = e.target.closest('.btnMission');
  if (!btn) return;
  const scenario = btn.dataset.scenario;
  byId('btnStartFlight').textContent = 'Fly ✈'; // Continue is only for the remembered mission
  byId('selScenario').value = scenario;
  loadScenario(scenario);
});

// Aircraft Selector
byId('selAircraft').addEventListener('change', (e) => {
  aircraftBeforeMission = null; // you picked this one
  // The stall drill is the Cessna's (its POH figure, its best): another airframe ends it.
  // So does the dead-stick challenge (0036), and its failed engine with it.
  sim.stallDrill = null;
  sim.deadStick = null;
  sim.engineOut = null;
  sim.rto = null;
  const hotDay = sim.shortTakeoff?.hot || sim.shortField?.wx; // 0232: the tailwind's air too
  sim.steepTurns = sim.upset = sim.wake = sim.slowFlight = sim.shortField = sim.noFlap = sim.emergencyDescent = null;
  if (sim.shortTakeoff) sim.brakesOn = false; // 0225: the lesson's held brakes go with it (device panel)
  sim.softField = sim.surfaceMu = sim.shortTakeoff = sim.softLanding = null;
  if (hotDay) refreshWeather(); // 0226: and its scenario air
  if (sim.wingLow || sim.xwTakeoff) { sim.wingLow = sim.xwTakeoff = null; sim.touchYaw = 0; refreshWeather(); } // 0188, 0220: the lesson's wind goes with it
  endGroundRef(); // 0211: and this one's, with its pole
  sim.windshear = null;
  sim.engineFailed = false;
  setAircraft(e.target.value);
});
function setAircraft(key) {
  byId('selAircraft').value = key;
  sim.aircraftKey = key;
  sim.spec = AIRCRAFT_DATABASE[sim.aircraftKey];
  sim.trimAlphaDeg = null; // the new airframe trims where it flies now (0090)
  sim.aoaPrevRad = null; sim.aoaRateF = 0; // a teleport: no α-rate from the old α (flightModel.js Cmα̇, 0202)
  sim.gateVsFpm = null; // nor the old flight's sink rate at the gate
  sim.trimUsed = false;
  if (sim.spec.fixedGear) sim.gearDown = true;
  if (!systemsOf(sim.spec).autobrake) sim.autobrake = 0;
  seedSystems(sim.spec, sim); // the new airframe's gear and flaps where its levers are
  sim.takeoffCalloutIdx = -1; // its own callouts (0035), from the top
  sim.takeoffCalls.length = 0;
  byId('txtAircraftTitle').textContent = sim.spec.name;
  buildAircraft(sim.aircraftKey);
}
// ?fdm=jsbsim flies the Cessna, the airframe with a JSBSim model so far.
if (jsbsimWanted) {
  const sel = byId('selAircraft');
  sel.value = 'c172';
  sel.dispatchEvent(new Event('change'));
}

byId('selScenario').addEventListener('change', e => {
  loadScenario(e.target.value);
});

// Camera, Satellite & Time Toggles
byId('btnCamera').addEventListener('click', () => {
  setCamera((sim.cameraMode + 1) % sim.cameraNames.length);
  rememberPrefs();
});
function setCamera(i) {
  sim.cameraMode = i;
  byId('txtCamMode').textContent = sim.cameraNames[i];
}

byId('btnSatLayer').addEventListener('click', () => {
  sim.satelliteEnabled = !sim.satelliteEnabled;
  if (terrainGroup) terrainGroup.visible = sim.satelliteEnabled;
  setPhotorealMode(photorealOn);
  const txt = byId('txtSatState');
  txt.textContent = sim.satelliteEnabled ? 'Satellite' : 'Grid';
  byId('btnSatLayer').classList.toggle('active-sky', sim.satelliteEnabled);
});

byId('btnMouseYoke').addEventListener('click', () => {
  sim.mouseYoke = !sim.mouseYoke;
  const txt = byId('txtMouseYokeState');
  const crosshair = byId('mouseFlightCrosshair');
  if (sim.mouseYoke) {
    txt.textContent = 'ON';
    txt.className = 'text-emerald-400 font-bold';
    byId('btnMouseYoke').classList.add('active');
    crosshair.classList.remove('hidden');
  } else {
    txt.textContent = 'OFF';
    txt.className = 'text-amber-400 font-bold';
    byId('btnMouseYoke').classList.remove('active');
    crosshair.classList.add('hidden');
    sim.aileronInput = 0;
    sim.elevInput = 0;
  }
});

byId('btnTimeOfDay').addEventListener('click', toggleTimeOfDay);

function setPaused(paused) {
  if (paused && canBuzz && hapticsOn) buzz(navigator, [0]);
  if (!paused && gfx.lost) return; // nothing to fly by until the GPU is back (0034)
  gfx.hidPaused = false;
  sim.paused = paused;
  if (!paused) tilt?.recentre(); // Resume: the phone as it is held now is level (0231)
  audio?.pause(paused);
  byId('btnPause').textContent = sim.paused ? 'RESUME' : 'PAUSE';
  // Pause/Resume lives in the folded menu on phones: say so on the button that's always shown.
  const menuBtn = byId('btnMenu');
  menuBtn.textContent = sim.paused ? '☰ PAUSED' : '☰ Menu';
  menuBtn.setAttribute('aria-label', sim.paused ? 'Menu, paused' : 'Menu');
  menuBtn.classList.toggle('text-red-400', sim.paused);
  menuBtn.classList.toggle('text-sky-300', !sim.paused);
}
// Controls cheat sheet (0049, a lazy chunk): pauses the flight while open, unless it already was.
// controlsPaused: the sheet's own pause, the one its close undoes (the player's PAUSE takes it over).
const controlsSheetEl = byId('controlsSheet');
let controlsPaused = false;
function showControls(from = document.activeElement) {
  setHudMenu(false);
  import('./controlsSheet.js').then((m) => m.openControls({
    from, touch: touchOnly,
    pause: () => (sim.paused ? null : (setPaused(true), controlsPaused = true, () => controlsPaused && setPaused(controlsPaused = false))),
  })).catch(() => showToast('Controls could not load: check the connection and try again'));
}
byId('btnControls').addEventListener('click', (e) => showControls(e.currentTarget));
byId('btnPause').addEventListener('click', () => {
  resultsPaused = controlsPaused = false; // the player's own pause or resume: KEEP FLYING must not undo it
  setPaused(!sim.paused);
  if (!sim.paused) setHudMenu(false); // on a phone, Resume puts the view back
});

// Ticket 0032: switching tabs or locking the phone pauses the flight (also behind the
// Missions modal mid-flight, where the sim keeps running). Coming back does not resume it:
// the player taps Resume, so a landing never starts without them. Before the first ENTER
// COCKPIT nothing is flying and there is no sound yet.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !sim.paused && cockpitEntered) { setPaused(true); gfx.hidPaused = true; }
});

// Ticket 0034: phones and integrated GPUs take the WebGL context back (backgrounding, memory
// pressure). preventDefault() asks for it back; until then the sim is paused behind an
// overlay. three.js re-uploads what it still holds on restore; the imagery cache is dropped
// on loss and streams in again. The player resumes with a tap; no restore in 5 s offers Reload.
const gfxLostEl = byId('gfxLost');
const gfxPanel = byId('gfxLostPanel');
const txtGfxLost = byId('txtGfxLost');
const gfxWaitText = txtGfxLost.textContent; // index.html's first line; its other lines are data-* there (off the boot JS, 0100)
const txtGfxLostTitle = byId('txtGfxLostTitle');
const btnGfxResume = byId('btnGfxResume');
const btnGfxReload = byId('btnGfxReload');
simCanvas.addEventListener('webglcontextlost', (e) => {
  replaying?.stop(false); // the Graphics paused dialog takes over (0019)
  e.preventDefault();
  if (gfx.lost) return;
  // A phone usually loses the context in the background, after hiding paused the flight:
  // that pause was the system's, so RESUME FLIGHT may undo it. The player's own pause stays.
  // A second loss before the card is dismissed keeps the first one's answer.
  if (gfxLostEl.classList.contains('hidden')) gfx.pausedIt = !sim.paused || gfx.hidPaused || controlsPaused;
  // The controls sheet steps aside for the card; its pause is now the card's (RESUME FLIGHT lifts it).
  controlsPaused = false;
  controlsSheetEl.classList.add('hidden');
  setPaused(true);
  gfx.lost = true;
  terrainLod?.reset();
  txtGfxLostTitle.textContent = 'Graphics paused';
  txtGfxLost.textContent = gfxWaitText;
  btnGfxResume.classList.add('hidden');
  btnGfxReload.classList.add('hidden');
  gfxLostEl.classList.remove('hidden');
  gfxPanel.focus();
  clearTimeout(gfx.reloadTimer);
  gfx.reloadTimer = setTimeout(() => {
    if (!gfx.lost) return;
    txtGfxLost.textContent = txtGfxLost.dataset.gone;
    btnGfxReload.classList.remove('hidden');
    btnGfxReload.focus();
  }, 5000);
});
simCanvas.addEventListener('webglcontextrestored', () => {
  gfx.lost = false;
  clearTimeout(gfx.reloadTimer);
  txtGfxLostTitle.textContent = 'Graphics are back';
  txtGfxLost.textContent = txtGfxLost.dataset[gfx.pausedIt ? 'ready' : 'held'];
  btnGfxResume.textContent = gfx.pausedIt ? 'RESUME FLIGHT' : 'CONTINUE';
  btnGfxReload.classList.add('hidden');
  btnGfxResume.classList.remove('hidden');
  btnGfxResume.focus();
});
btnGfxResume.addEventListener('click', () => {
  gfxLostEl.classList.add('hidden');
  if (gfx.pausedIt) setPaused(false);
  gfx.pausedIt = false;
});
// While the card is up it owns the keyboard: Tab cycles its buttons, and no flight key, the
// start screen's Escape or its Tab trap reaches anything behind it. Enter/Space press buttons.
document.addEventListener('keydown', (e) => {
  if (gfxLostEl.classList.contains('hidden')) return;
  e.stopImmediatePropagation();
  if (e.key !== 'Tab') return;
  e.preventDefault();
  const items = [btnGfxResume, btnGfxReload].filter((b) => !b.classList.contains('hidden'));
  if (!items.length) { gfxPanel.focus(); return; }
  const i = items.indexOf(document.activeElement);
  items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
}, true);
btnGfxReload.addEventListener('click', () => window.location.reload());

byId('btnReset').addEventListener('click', () => {
  loadScenario(byId('selScenario').value);
  setHudMenu(false);
});

// Autopilot Buttons
byId('btnApMaster').addEventListener('click', () => {
  sim.apMaster = !sim.apMaster;
  if (sim.apMaster) { sim.apHdgHold = true; sim.apAltHold = true; resetApFilters(); }
});
byId('btnApHdg').addEventListener('click', () => { sim.apHdgHold = !sim.apHdgHold; });
byId('btnApAlt').addEventListener('click', () => { sim.apAltHold = !sim.apAltHold; });
byId('btnApApr').addEventListener('click', () => {
  sim.apApproach = !sim.apApproach;
  if (sim.apApproach) { sim.apMaster = true; resetApFilters(); }
});

// Controls Surfaces
byId('btnGear').addEventListener('click', () => {
  if (!sim.onGround && !sim.spec.fixedGear) sim.gearDown = !sim.gearDown;
});
// The flap lever cycles down a notch (wrapping to up); in the drill's missed approach (0047)
// it comes up a notch, the one direction a go-around needs.
function moveFlapLever() {
  if (flapsStuck()) { if (byId('toast').classList.contains('hidden')) showToast('Flaps stuck at 0° for this lesson'); return; } // 0210: once, not per key repeat
  if (goAroundActive() || sim.stallDrill?.flapsUp || sim.shortTakeoff?.flapsUp || sim.shortField?.ga === 'go') sim.flapsIndex = Math.max(0, sim.flapsIndex - 1); // the power-on stall's climb-away (0191) too
  else sim.flapsIndex = (sim.flapsIndex + 1) % (sim.spec.flapDetentsDeg ?? sim.flapAngles).length;
}
byId('btnFlaps').addEventListener('click', moveFlapLever);
byId('btnBrakes').addEventListener('click', () => {
  sim.brakesOn = !sim.brakesOn;
});
// Autobrake selector OFF → 1 → 2 → 3 → MAX (airframes that have one, systems.js).
byId('btnAutobrake').addEventListener('click', () => {
  if (systemsOf(sim.spec).autobrake) sim.autobrake = (sim.autobrake + 1) % AUTOBRAKE_LABELS.length;
});
// Reverse levers: only on the ground, from idle. Deploying or stowing brings the power to
// idle first, as the interlock does; then the throttle sets reverse thrust.
byId('btnReverse').addEventListener('click', () => {
  if (!systemsOf(sim.spec).reverser || (!sim.onGround && !sim.reverseCmd)) return;
  sim.reverseCmd = !sim.reverseCmd;
  sim.throttle = 0;
});

// Throttle Buttons
byId('rngThrottle').addEventListener('input', e => {
  sim.throttle = Number(e.target.value) / 100;
});
byId('rngThrottle').addEventListener('pointerdown', () => { draggingThrottle = true; });
window.addEventListener('pointerup', () => { draggingThrottle = false; });
window.addEventListener('pointercancel', () => { draggingThrottle = false; });
byId('btnIdle').addEventListener('click', () => {
  sim.throttle = 0; byId('rngThrottle').value = 0;
});
byId('btnApp').addEventListener('click', () => {
  sim.throttle = 0.44; byId('rngThrottle').value = 44;
});
byId('btnClimb').addEventListener('click', () => {
  sim.throttle = 0.75; byId('rngThrottle').value = 75;
});
byId('btnToga').addEventListener('click', () => {
  sim.throttle = 1.0; byId('rngThrottle').value = 100;
});

byId('btnCenterWings').addEventListener('click', () => {
  sim.elevInput = 0; sim.aileronInput = 0; sim.rudderInput = 0;
  sim.angVel.set(0, 0, 0);
});

// On-screen sticks (desktop drag pad + phone touch stick) feed sim.stick through pointer
// events. Each control captures its own pointer, so two thumbs work at once. A held stick or
// trim button lets go when its pointer ends anywhere (a lost capture sends the pointerup to
// whatever is under the thumb) and when the window loses focus or the page is hidden (an app
// switch mid-hold), so nothing stays deflected hands-off (0136). The throttle keeps its setting.
// (blur is the window's own: not captured, so a button losing focus never lets go of the stick.)
const onPtrEnd = (f) => {
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(t, f, true);
  window.addEventListener('blur', f);
  document.addEventListener('visibilitychange', f);
};
function bindStick(el) {
  let pointerId = null;
  const move = (e) => {
    const s = stickFromPoint(e.clientX, e.clientY, el.getBoundingClientRect());
    sim.stick.x = s.x; sim.stick.y = s.y;
  };
  el.addEventListener('pointerdown', (e) => {
    pointerId = e.pointerId;
    el.setPointerCapture(e.pointerId);
    sim.stick.active = true;
    move(e);
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === pointerId) move(e); });
  const release = (e) => {
    if (e.pointerId != null && e.pointerId !== pointerId) return; // a blur has no pointerId
    pointerId = null;
    sim.stick.active = false; sim.stick.x = 0; sim.stick.y = 0;
  };
  onPtrEnd(release);
}
bindStick(byId('virtualStickPad'));
bindStick(byId('touchStick'));

// Phone throttle track: drag anywhere on it, top = TO/GA, bottom = idle.
(function bindTouchThrottle() {
  const el = byId('touchThrottle');
  let pointerId = null;
  const set = (e) => {
    sim.throttle = throttleFromPoint(e.clientY, el.getBoundingClientRect());
    byId('rngThrottle').value = Math.round(sim.throttle * 100);
  };
  el.addEventListener('pointerdown', (e) => { pointerId = e.pointerId; el.setPointerCapture(e.pointerId); set(e); e.preventDefault(); });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === pointerId) set(e); });
  onPtrEnd((e) => { if (e.pointerId === pointerId) pointerId = null; });
})();

// Touch trim rocker (0094, Pilot): trims while a thumb holds a button, like the wheel.
const trimHeld = { up: false, dn: false };
for (const [id, key] of [['touchTrimDn', 'dn'], ['touchTrimUp', 'up']]) {
  const el = byId(id);
  let pointerId = null;
  const set = (on) => { trimHeld[key] = on; sim.touchTrim = (trimHeld.up ? 1 : 0) - (trimHeld.dn ? 1 : 0); };
  el.addEventListener('pointerdown', (e) => { pointerId = e.pointerId; el.setPointerCapture(e.pointerId); set(true); e.preventDefault(); });
  const release = (e) => { if (e.pointerId == null || e.pointerId === pointerId) { pointerId = null; set(false); } };
  onPtrEnd(release);
}

// Touch rudder pedals (0188, the wing-low lesson): held like the trim rocker; the frame moves sim.touchYaw.
const pedalHeld = { l: 0, r: 0 }; // when each was pressed (performance.now), 0 = up
const PEDAL_HOLD_MS = 400;
for (const [id, key] of [['touchRudL', 'l'], ['touchRudR', 'r']]) {
  const el = byId(id);
  let pointerId = null;
  el.addEventListener('pointerdown', (e) => {
    pointerId = e.pointerId; el.setPointerCapture(e.pointerId); pedalHeld[key] = performance.now(); e.preventDefault();
    sim.touchYaw = Math.round(THREE.MathUtils.clamp(sim.touchYaw + (key === 'r' ? 0.2 : -0.2), -1, 1) * 10) / 10; // a tap: 20%
  });
  onPtrEnd((e) => { if (e.pointerId == null || e.pointerId === pointerId) { pointerId = null; pedalHeld[key] = 0; } });
}
let pedalsShown = false, rudShown = 0;

// Phone system buttons reuse the desktop handlers.
byId('touchGear').addEventListener('click', () => byId('btnGear').click());
byId('touchFlaps').addEventListener('click', () => byId('btnFlaps').click());
byId('touchBrakes').addEventListener('click', () => byId('btnBrakes').click());
byId('touchIls').addEventListener('click', () => {
  const rev = sim.onGround && systemsOf(sim.spec).reverser;
  byId(rev ? 'btnReverse' : 'btnApApr').click();
});

// Small status toast (gamepad connect/disconnect, etc.)
let toastTimer = 0;
function showToast(msg, ms = 3500, top = '45%') {
  const el = byId('toast');
  el.textContent = msg;
  el.style.top = top; // 0236's imagery toast sits above the horizon band
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}
// gamepad.js (0161): fetched once a pad shows up in getGamepads (updateGamepad), so a pad pressed before this
// listener existed works too; a failed fetch lets the next frame try again.
let padLib = null, padLoading = false;
// The connect toast's words are gamepad.js's (connectedText): a pad that connects fetches it anyway.
window.addEventListener('gamepadconnected', (e) => import('./gamepad.js').then((m) => showToast(m.connectedText(e.gamepad?.id))).catch(console.warn));
window.addEventListener('gamepaddisconnected', () => { sim.pad = null; showToast('🎮 Controller disconnected'); });

// Per-frame gamepad poll: continuous axes into sim.pad, edge-triggered buttons into actions.
function updateGamepad() {
  if (!padLib) {
    if (!padLoading && navigator.getGamepads?.().some(Boolean)) {
      padLoading = import('./gamepad.js').then((m) => (padLib = m), (err) => { padLoading = false; console.warn(err); });
    }
    sim.pad = null;
    return;
  }
  const p = padLib.pollGamepad(sim, hapticsOn); // 0228: and rumbles the pad (gamepad.js gates it on the flight)
  if (!p) { sim.pad = null; return; }
  sim.pad = p.targets;
  if (replaying) { if (p.edges.length) replaying.stop(); return; } // any button ends the replay (0019), nothing else
  if (!controlsSheetEl.classList.contains('hidden')) return; // no pad button acts behind the controls sheet
  for (const b of p.edges) if (padLib.PAD_CLICKS[b]) byId(padLib.PAD_CLICKS[b]).click();
}

// Canvas Dragging for Orbit Camera & Mouse-Fly
let isCanvasOrbiting = false;
let prevMouseX = 0, prevMouseY = 0;
simCanvas.addEventListener('mousedown', e => {
  isCanvasOrbiting = true;
  prevMouseX = e.clientX;
  prevMouseY = e.clientY;
});

window.addEventListener('mousemove', e => {
  if (sim.mouseYoke) {
    const crosshair = byId('mouseFlightCrosshair');
    crosshair.style.left = `${e.clientX}px`;
    crosshair.style.top = `${e.clientY}px`;

    const normX = (e.clientX / window.innerWidth) * 2 - 1;
    const normY = (e.clientY / window.innerHeight) * 2 - 1;
    sim.mouseStick.x = THREE.MathUtils.clamp(normX * 1.5, -1, 1);
    sim.mouseStick.y = THREE.MathUtils.clamp(normY * 1.5, -1, 1);
    if (!assistConfig(sim.assist)) { if (!sim.spec.pilotRoll) sim.aileronInput = sim.mouseStick.x; sim.elevInput = sim.mouseStick.y; }
  } else if (isCanvasOrbiting) {
    const dx = e.clientX - prevMouseX;
    const dy = e.clientY - prevMouseY;
    prevMouseX = e.clientX;
    prevMouseY = e.clientY;

    sim.orbitYaw -= dx * 0.008;
    sim.orbitPitch = THREE.MathUtils.clamp(sim.orbitPitch + dy * 0.008, -0.4, 1.4);
  }
});

window.addEventListener('mouseup', () => { isCanvasOrbiting = false; });

// Mouse Wheel Zoom
window.addEventListener('wheel', e => {
  sim.orbitDist = THREE.MathUtils.clamp(sim.orbitDist + e.deltaY * 0.05, 12, 160);
}, { passive: true });

// Keyboard Listeners. The player's own keys (0171, input.js keyCode): `code` is the default key of
// the action the pressed key is bound to; a stored map (keyMap.js, through the sheet's chunk) is set and
// relabels the key strip a moment after boot.
try { if (localStorage.getItem('openaero_keys_v1')) import('./controlsSheet.js').then((m) => m.useStoredKeys()).catch(console.warn); } catch { /* storage that throws: the default keys */ }
window.addEventListener('keydown', e => {
  const code = keyCode(e.code);
  keys[code] = true;
  // Ctrl winds the power back: Ctrl+R (reverse) and Ctrl+B (brakes) must not reload or bookmark (0107),
  // whichever of the two keys the player has them on. A moved key is a flight key, not the browser's.
  if (!modalOpen() && ((e.ctrlKey && /Key[RB]/.test(e.code + code)) || code !== e.code)) e.preventDefault();
  // Space is a flight key (center controls): it must not also press a focused HUD button.
  if (e.code === 'Space' && e.target.closest?.('button') && !onboardingModal.contains(e.target)) e.preventDefault();
  // "?" first: on AZERTY it is Shift + the M key (0171 panel), which must not also fly by mouse.
  if (e.key === '?') { if (!e.repeat) showControls(); }
  else if (code === 'KeyG') { if (!sim.onGround && !sim.spec.fixedGear) sim.gearDown = !sim.gearDown; }
  else if (code === 'KeyF') { if (!e.repeat || !flapsStuck()) moveFlapLever(); }
  else if (code === 'KeyB') { sim.brakesOn = !sim.brakesOn; }
  else if (code === 'KeyK') { byId('btnAutobrake').click(); }
  else if (code === 'KeyR') { byId('btnReverse').click(); }
  else if (code === 'KeyC') { byId('btnCamera').click(); }
  else if (code === 'KeyM') { byId('btnMouseYoke').click(); }
  else if (code === 'KeyH') { setCleanView(!document.body.classList.contains('view-clean')); }
  else if (code === 'KeyZ') { byId('btnApMaster').click(); }
  else if (code === 'Space') {
    sim.elevInput = 0; sim.aileronInput = 0; sim.rudderInput = 0;
    sim.angVel.set(0, 0, 0);
  }
});
window.addEventListener('keyup', e => { keys[keyCode(e.code)] = false; });

byId('btnAudio').addEventListener('click', () => {
  if (!audio?.ctx) initAudio();
  else {
    sim.audioEnabled = !sim.audioEnabled;
    updateAudioButton();
  }
  byId('chkAutoSound').checked = sim.audioEnabled || (!audio && !!tapCtx); // a tap before audio.js arrives turns it on (0243)
  rememberPrefs();
});

const wakeLock = createWakeLock();
const resultsCard = byId('resultsCard');
let lastTime = performance.now();
// Longest frame the sim catches up on (a hidden tab or a stall beyond this is skipped).
const MAX_FRAME_S = 0.25;
let imagery;
function renderLoop(time) {
  requestAnimationFrame(renderLoop);
  if (saver?.skip()) return; // 0238: the next frame's dt spans this one
  const frameMs = time - lastTime;
  const dt = Math.min(frameMs / 1000, MAX_FRAME_S);
  lastTime = time;
  // Frames behind the modal, paused or hidden are not load; resScale also drops lone stalls.
  // (Photoreal tile LOD follows the CSS size, not the pixel ratio: nothing else to resize.)
  const idle = sim.paused || gfx.lost || document.hidden || modalOpen();
  if (idle) {
    if (resCounting) resetResScale(resScale);
    resCounting = false;
  } else {
    resCounting = true;
    if (stepResScale(resScale, frameMs)) renderer.setPixelRatio(resScale.ratio); // drawing buffer only
  }

  // Keep the screen awake while flying (released when paused, hidden, in a modal or on results).
  wakeLock.sync(!!replaying || (!idle && resultsCard.classList.contains('hidden')));

  updateGamepad();
  step6DofPhysics(dt);
  if (!sim.paused) updateCoach(dt);
  syncWeatherUI(dt);
  if (replaying) replaying.step(dt); else updateCamera();
  ghost?.update(!!replaying);
  updateSkyAndLights(time / 1000);
  precipFx?.update(dt, camera, sim.windVec, idle);
  if (!gfx.lost) terrainLod.update(dt, camera);
  // 0236: imageryStatus.js (lazy, fetched with the first failed tile) says when the ground has no imagery.
  if (terrainLod.stats.failed) imagery ? imagery.update?.(dt, idle) : imagery = import('./imageryStatus.js').then((m) => { imagery = m.createImageryStatus(terrainLod.stats, byId('creditsFree').firstElementChild, showToast, sim); }).catch(console.warn);
  photoreal.update(dt);
  updateDebugOverlay(dt);
  renderer.render(scene, camera);
  renderHud();
  renderRadar();
  syncUI();
  audio?.update(!modalOpen());
  caption.update(performance.now() / 1000);
}

// The sky follows the camera; runway lights and PAPIs brighten as the light goes.
function updateSkyAndLights(t) {
  skyDome?.update(camera, { time: t, pixelRatio: renderer.getPixelRatio(), wind: sim.windVec, altitudeM: camera.position.y + REF_ELEV_M });
  // In the METAR's BKN/OVC layers (0252), from the same level the sky dome draws them at (refreshWeather's setClouds: the flown
  // field's threshold, else DFW's datum). A report lent by DFW to another field is read as that field's: ~±120 ft, approximate,
  // as the drawn deck is. The low-IFR mission sets its own (sim.dh). Only the flown field's own live report (like the rain, 0196),
  // only on approaches and takeoffs (sim.cloudFog). Deep in the cloud the unfogged dome is hidden: the background is the fog's colour,
  // not a bright false horizon overhead (> 0.006: past halfway to the ~120 m cloud from any visibility's fog, ≤ 0.0038).
  if (layerFog && sim.dh) skyDome.group.visible = true;
  else if (layerFog) {
    const d = scene.fog.density = sim.cloudFog && sim.wx.live && sim.wx.icao === (sim.activeEnd?.airport ?? 'KDFW')
      ? layerFog((camera.position.y - (sim.activeEnd?.thrY ?? 0)) * M_TO_FT, sim.wx.cloudLayers, clearFog) : clearFog;
    skyDome.group.visible = d < 0.006;
  }
  const night = nightUniforms.uNight.value;
  runwayLights?.update(t, renderer.getPixelRatio(), night, camera.position, sim.wx.visibilitySm, sim.wx.ceilingFt, sim.simTime);
  if (papiLamps) papiLamps.material.size = 5 + 4 * night;
  landingLight?.update(night);
  // On the sim's clock (frozen when paused), the flown field in the wind the aircraft feels.
  if (windsocks) {
    windsocks.update(sim.simTime, sim.simTime - _sockT, sockWx, camera.position, night, nightUniforms.uGroundTint.value);
    _sockT = sim.simTime;
  }
}
function sockWx(icao) {
  return icao === (sim.activeEnd?.airport ?? 'KDFW') ? sim.wx : sim.wxByIcao[icao] || sim.wx;
}

// ?debug: a one-line usage readout of the Google session (to verify the free tier holds).
// The readout's element and its text are debugScreen.js overlay() (off the boot budget, 0150).
const debugOverlay = new URLSearchParams(window.location.search).has('debug');
let debugTimer = 0;
let debugScreen; // ?debug only: debugScreen.js
let creditsTimer = 0;
function updateDebugOverlay(dt) {
  if (photorealOn && (creditsTimer -= dt) <= 0) {
    creditsTimer = 1;
    const txt = byId('txtGoogleData');
    if (txt.textContent !== photoreal.state.attributions) txt.textContent = photoreal.state.attributions;
  }
  if (!debugScreen || (debugTimer -= dt) > 0) return;
  debugTimer = 1;
  debugScreen.overlay(`${photoreal.debugLine()} · px ${resScale.ratio}`); // photoreal.js has its usage
}

if (debugOverlay) {
  // ?debug (tests, 0117): put words on the caption line as audio.js would.
  window.openaeroDebugCaption = sayCaption;
  // runwayScreen, papiLampsWhite, landmarkSeats and the test hooks (a final anywhere, a scripted hop, the dead-stick
  // final): off the boot budget. The hop is armed here (debugHop) and fires in the physics.
  import('./debugScreen.js').then((m) => (debugScreen = m).hooks(sim, (key, f) => runwayEnd(f.airport, f.rwy) && loadScenario(key, f), (h) => (debugHop = h), () => deadLib, ground));
}
// Read-only snapshot for e2e tests and curious players (no setters, no globals mutated).
window.openaeroDebug = () => {
  _euler.setFromQuaternion(sim.quat, 'YXZ');
  const m = sim.loadedMission || missionByKey(sim.missionKey), hdg = (-_euler.y * RAD_TO_DEG + 360) % 360;
  return {
    mission: sim.missionKey,
    assist: sim.assist,
    trimAlphaDeg: sim.trimAlphaDeg,
    trimKts: sim.trimAlphaDeg == null ? null : trimSpeedKts(sim.spec, sim.trimAlphaDeg, sim.flapsIndex),
    speedLimitKts: sim.speedLimitKts ?? null,
    overspeed: !!sim.overspeed,
    stallKts: sim.stallKts ?? null,
    // The PAPI (0131): the white lamps the HUD/coach read, and the active end's 3D lamps that are white.
    papiWhite: sim.papiWhite, papiLampsWhite: debugScreen?.papiLampsWhite(papiLamps, sim.activeEnd, RUNWAY_ENDS) ?? null, // ?debug (debugScreen.js)
    ilsLocDots: sim.ilsLocDots, ilsGsDots: sim.ilsGsDots, ilsLocBarPx: sim.ilsLocBarPx && sim.ilsLocBarPx * sim.hudScale, ilsGsBarPx: sim.ilsGsBarPx && sim.ilsGsBarPx * sim.hudScale, // screen px (0218)
    inputSource: sim.inputSource,
    stick: { ...sim.stick },
    tilt: sim.tilt && { ...sim.tilt, on: tiltOn },
    ghost: ghost?.debug(),
    simTime: sim.simTime,
    missionRunway: m.airport ? `${m.airport}_${m.rwy}` : null,
    activeRunway: sim.activeEnd?.id ?? null,
    runwayHdgT: sim.activeEnd?.hdgT ?? null,
    hudHeading: sim.hudHdg,
    hudTapes: { ...hudTapes }, // the tapes' inner edges (0217), canvas px
    speedBug: { kts: coachKts(), gustAddKts: coachGustKts() }, // the bug and its gust share (0219)
    hudAltCaption: hudPx(_altCap), // the altitude tape's MSL / SEA LVL tab (0132, 0140), canvas px
    headingDeg: hdg,
    pitchDeg: _euler.x * RAD_TO_DEG,
    bankRightDeg: -_euler.z * RAD_TO_DEG,
    aileronInput: sim.aileronInput,
    rudderInput: sim.rudderInput, // 0188: the pedals (touch, Q/E)
    crossM: sim.approach.crossM,
    distM: sim.approach.distM,
    heightAbovePathM: sim.approach.heightAbovePathM,
    pos: { x: sim.pos.x, y: sim.pos.y, z: sim.pos.z },
    aircraft: sim.aircraftKey,
    aircraftModel: animRefs.model?.name,
    brakesOn: sim.brakesOn,
    // Moving parts (0063): the rigged node names and each one's pose (deg) right now.
    parts: animRefs.parts && surfaces ? surfaces.partPoses(animRefs.parts) : [], // rigged by the surfaces chunk
    gearDown: sim.gearDown,
    fdm: jsbsim && jsbsim.flies(sim.aircraftKey) ? 'jsbsim' : 'builtin',
    groundY: sim.groundY,
    aglFt: sim.aglFt,
    raFt: sim.raFt, // radio altitude at the main wheels (0122)
    windUpMps: sim.windVec.y, // the turbulence's vertical gust (0195)
    mslFt: sim.mslFt,
    onGround: sim.onGround,
    iasKts: sim.iasKts,
    gsKts: sim.gsKts,
    throttle: sim.throttle,
    engineN: sim.engineN,
    flapsIndex: sim.flapsIndex,
    aoaDeg: sim.aoaDeg,
    wxLive: sim.wx.live,
    wetRunway: !!sim.wetRunway,
    precip: precipFx && { ...precipFx.state }, // 0196: what falls, how many streaks, flashes so far
    airspace: airspace && { ...airspace.state }, // 0197: shelves drawn, the status line
    // The HUD wind box (0075): what it says and where it is (canvas px = CSS px).
    hudWind: { ...sim.hudWind, arrowDeg: windArrowDeg(sim.hudWind.dirDeg, sim.hudWind.kts, hdg), box: hudPx(_windBox),
      plainBox: hudPx(sim.hudWind.plainBox), baroBox: hudPx(sim.hudWind.baroBox) },
    pixelRatio: resScale.ratio,
    paused: sim.paused,
    gfxLost: gfx.lost,
    gfxUnsupported: gfx.unsupported,
    audio: audio?.state ?? 'off',
    caption: caption.text,
    wakeLock: wakeLock.held,
    sun: { mode: TIME_MODES[sim.timeOfDayMode], elevationDeg: sun.elevationDeg },
    fltCat: sim.wx.fltCat, dh: sim.dh && { ...sim.dh },
    cloudBaseFt: sim.wx.cloudLayers?.find((l) => l.coverage >= 0.75)?.baseFt ?? null,
    fogDensity: scene.fog.density, clearFog, skyHidden: !!skyDome && !skyDome.group.visible, // 0252: the camera in the METAR's cloud
    sky: { ...skyDome?.state, cityLights: nightUniforms.uNight.value, runwayLights: runwayLights?.count ?? 0 },
    lastLanding: sim.lastLanding,
    stabilizedGate: sim.gate,
    engineFailed: !!sim.engineFailed,
    // The drills' state, a copy each, null when not flying that one (one loop since 0238: it paid for the battery saver's hooks).
    ...Object.fromEntries(['goAround', 'stallDrill', 'rto', 'windshear', 'steepTurns', 'upset', 'slowFlight', 'emergencyDescent'].map((k) => [k, sim[k] ? { ...sim[k] } : null])),
    ...(sim.groundRef && { [grLib.SNAP]: grLib.debugSnap(sim.groundRef) }), // aroundPoint.js (0211) / rectCourse.js (0223) / sTurns.js (0224)
    wake: sim.wake && wakeLib.debugSnap(sim.wake), // wake.js
    noFlap: sim.noFlap && nfLib.debugSnap(sim.noFlap),
    wingLow: sim.wingLow && wlLib.debugSnap(sim.wingLow), // wingLow.js (0189 paid for the power-off 180's wiring with it)
    touchYaw: sim.touchYaw,
    xwTakeoff: sim.xwTakeoff && xtLib.debugSnap(sim.xwTakeoff), // xwTakeoff.js (0220)
    // The runway lessons' state with their runway end's id (shortField.js 0181, softField.js 0182, shortTakeoff.js 0225).
    ...Object.fromEntries(['shortField', 'softField', 'shortTakeoff', 'softLanding'].map((k) => [k, sim[k] && { ...sim[k], end: sim[k].end.id }])),
    surfaceMu: sim.surfaceMu,
    takeoffCalls: [...sim.takeoffCalls],
    landmarks: debugScreen?.landmarkSeats(landmarks, ground) ?? null, // ?debug (debugScreen.js)
    terrain: terrainLod ? { ...terrainLod.stats, demLoaded: ground.hasDem() } : null,
    photoreal: photoreal ? photoreal.debugState() : null, // photoreal.js (or its boot stand-in)
    ...debugScreen?.screen(sim.activeEnd, camera, simCanvas, ground, renderer), // ?debug (debugScreen.js): runwayScreen, render (draw calls, triangles), windsocks
  };
};

function populateMissionSelect() {
  const sel = byId('selScenario');
  sel.innerHTML = '';
  for (const m of MISSIONS) {
    const o = document.createElement('option');
    o.value = m.key;
    o.textContent = m.label;
    sel.appendChild(o);
  }
}

// Start-screen mission picker (ticket 0029): one card per mission, grouped by airport, built
// from MISSIONS so a new mission needs no HTML. Today's crosswind card (static, shown only
// with live weather) sits under the recommended flight.
const PICKER_TITLES = { recommended: 'Recommended first flight', weather: 'Weather', drills: 'Drills', tours: 'Tours' };
function buildMissionPicker() {
  const list = byId('missionList');
  const crosswindCard = byId('btnCrosswindToday');
  list.replaceChildren();
  for (const g of groupMissions(MISSIONS)) {
    const section = document.createElement('section');
    section.className = 'flex flex-col gap-1.5';
    const head = document.createElement('h2');
    head.className = 'pick-head'; // styles.css (a class there costs no boot JS)
    head.textContent = PICKER_TITLES[g.id] || (AIRPORT_NAMES[g.id] ? `${g.id} · ${AIRPORT_NAMES[g.id]}` : g.id);
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2';
    for (const m of g.missions) grid.appendChild(missionCard(m, g.id === 'recommended'));
    if (g.id === 'recommended') grid.appendChild(crosswindCard);
    section.append(head, grid);
    list.appendChild(section);
  }
  if (!crosswindCard.isConnected) list.prepend(crosswindCard);
}
function missionCard(m, recommended) {
  const btn = document.createElement('button');
  btn.className = `btnMission hud-btn p-3 min-h-[44px] rounded-xl text-left flex flex-col gap-1${recommended ? ' border-emerald-500/50' : ''}`;
  btn.dataset.scenario = m.key;
  const row = document.createElement('div');
  row.className = 'flex items-center justify-between gap-2 font-bold';
  const title = document.createElement('span');
  title.className = recommended ? 'text-emerald-300' : m.kind === 'tour' ? 'text-amber-300' : 'text-sky-300'; // tours amber, the rest sky
  title.textContent = m.label;
  const best = document.createElement('span');
  best.className = 'missionBest shrink-0 text-[10px] font-mono';
  row.append(title, best);
  const blurb = document.createElement('div');
  blurb.className = 'text-[10px] text-slate-400';
  blurb.textContent = m.blurb || '';
  btn.append(row, blurb);
  return btn;
}
// Personal bests are re-read whenever the picker opens (a landing may have set a new one).
function refreshMissionBests() {
  let grades = {};
  try { grades = bestGrades(window.localStorage); } catch { /* storage unavailable: no grades */ }
  for (const btn of document.querySelectorAll('#missionList .btnMission')) {
    let key = btn.dataset.scenario;
    if (key === CROSSWIND_KEY) {
      const m = sim.crosswindMission;
      key = m ? `${CROSSWIND_KEY}:${runwayEnd(m.airport, m.rwy).id}` : null;
    }
    const grade = (key && grades[assistBestKey(key, sim.assist)]) || null;
    const el = btn.querySelector('.missionBest');
    el.textContent = grade ? `Best ${grade}` : '';
    el.className = `missionBest shrink-0 text-[10px] font-mono ${grade ? `rounded bg-slate-950/80 px-1.5 py-0.5 ${GRADE_COLOURS[grade]}` : ''}`;
  }
}
// Assist level picker on the start screen (ticket 0042): three big buttons, remembered.
function setAssist(level, remember = true) {
  if (!ASSIST_LEVELS.includes(level)) return;
  const changed = sim.assist !== level;
  sim.assist = level;
  for (const btn of document.querySelectorAll('#assistPicker .btnAssist')) {
    const on = btn.dataset.assist === level;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', String(on));
  }
  document.body.classList.toggle('assist-kid', level === 'kid');
  document.body.classList.toggle('assist-pilot', level === 'pilot'); // the top bar's AGL / GROUND (index.html, 0140)
  resetAssistState(assistState);
  if (remember) { try { saveAssist(window.localStorage, level); } catch { /* storage unavailable */ } }
  refreshMissionBests();
  // A new level starts the flight over: a landing is graded and kept under the level it was
  // flown at, and no surface is left where the other input path put it.
  if (remember && changed) loadScenario(sim.missionKey);
}
for (const btn of document.querySelectorAll('#assistPicker .btnAssist')) {
  btn.addEventListener('click', () => setAssist(btn.dataset.assist));
}

function syncMissionPicker(mission) {
  for (const btn of document.querySelectorAll('#missionList .btnMission')) {
    btn.classList.toggle('active', btn.dataset.scenario === mission.key);
  }
  byId('txtPickedMission').textContent = mission.label;
  syncDensityAltitude();
}

function boot() {
  populateMissionSelect();
  buildMissionPicker();
  refreshMissionBests();
  let seen = false;
  try { seen = coachSeen(window.localStorage); } catch { /* storage unavailable: coach on */ }
  byId('chkCoach').checked = !seen;
  try { tutorEnabled = tutorOn(window.localStorage); } catch { /* storage unavailable: tutor on */ }
  byId('chkTutor').checked = tutorEnabled;
  try { setAssist(loadAssist(window.localStorage), false); } catch { setAssist(DEFAULT_ASSIST, false); }
  try { setCleanView(loadCleanView(window.localStorage), false); } catch { setCleanView(true, false); }
  fetchWeather();
  setInterval(fetchWeather, 10 * 60 * 1000);
  applySun();
  setInterval(() => { if (TIME_MODES[sim.timeOfDayMode] === 'Now') applySun(); }, 60 * 1000);
  buildSatelliteTerrain();
  import('./skyDome.js').then(({ createSkyDome, layerFog: lf }) => {
    skyDome = createSkyDome({ scene, base: import.meta.env.BASE_URL, reducedMotion });
    layerFog = lf;
    refreshWeather(); // clouds
    applySun();       // sky, stars, Moon and the caption
  }).catch((err) => console.warn('Sky unavailable, plain haze instead:', err.message));
  loadResults().then((m) => m.mountDaily(), () => {}); // retried at the card; with it the start screen's Today's flight (0237)
  const gv = () => import('./gateVerdict.js').then((m) => (gateVerdict = m), () => setTimeout(gv, 5000)); // the gate's verdict (0137), the wind box (0230): retried
  gv();
  import('./ghost.js').then((m) => (ghost = m.createGhost(scene, sim, tiltLive)), console.warn); // the best landing's ghost (0230)
  import('./saver.js').then((m) => (saver = m.createSaver(renderer, resScale)), console.warn);
  import('./ads.js').then((m) => {
    ads = m.createAds({
      level: () => sim.assist,
      inMenu: () => modalOpen() || !resultsCard.classList.contains('hidden'),
      pause: () => { adHeld = !sim.paused; setPaused(true); },
      resume: () => { if (adHeld) setPaused(false); adHeld = false; },
      root: () => aircraftRoot,
    });
  }).catch(() => {});
  buildAircraft('b738');
  // Deep links (?airport= / ?mission=): pick the flight; Start flight is still a tap. Without one
  // a returning player's last mission, sound and camera come back (0022); sound still waits for Fly.
  const linked = missionFromLink(window.location.search);
  const p = loadPrefs(prefStore, MISSIONS.map((m) => m.key), sim.cameraNames.length);
  byId('chkAutoSound').checked = p.sound;
  setCamera(p.camera);
  if (canTilt && p.tilt) { tiltOn = true; showTilt(); } // switched on at Start flight's tap (closeModal)
  const key = linked || p.mission;
  loadScenario(key || 'kdfw_35c_final');
  if (key) byId('selScenario').value = key;
  // A returning player sees what Continue flies: its card scrolled into view, and a remembered mute
  // shown (Options open on its sound box) rather than a silent mystery.
  if (p.mission && !linked) { byId('btnStartFlight').textContent = 'Continue ✈'; byId('btnStartFlight').classList.replace('px-7', 'px-4'); document.querySelector('#missionList .btnMission.active')?.scrollIntoView({ block: 'nearest' }); }
  if (!p.sound) byId('chkAutoSound').closest('details').open = true;
  if (linked) {
    try { history.replaceState(null, '', `${location.pathname}${stripDeepLink(location.search)}${location.hash}`); } catch { /* sandboxed */ }
  }
  handleResize();
  if (gfx.unsupported) { // 0248: say so on the start screen; nothing past it can draw
    const note = byId('gfxNone'), words = note.innerHTML;
    note.innerHTML = '';
    note.classList.remove('hidden');
    setTimeout(() => { note.innerHTML = words; }, 300); // shown first, then filled: a live region announces a change, not a first paint
    for (const id of ['btnStartFlight', 'btnCloseModal', 'btnDaily', 'btnDailyChip']) { // Today's flight would pick a flight it can't start
      const b = byId(id);
      b.disabled = true;
      b.setAttribute('aria-disabled', 'true');
      b.setAttribute('aria-describedby', 'gfxNone');
    }
    return;
  }
  requestAnimationFrame(renderLoop);
}

// The prototype booted on window.onload; a module script runs before 'load', so wait for it.
if (document.readyState === 'complete') boot();
else window.addEventListener('load', boot, { once: true });
