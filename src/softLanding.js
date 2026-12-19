// Soft-field landing lesson (ticket 0256): the Cessna on a 2 NM final to Addison 16, the runway made soft (0182's game
// surface), flown the Handbook's way and graded on how it was flown. Sources, read 2026-12-19:
//  - FAA Airplane Flying Handbook (FAA-H-8083-3C) ch. 9, "Soft-Field Approach and Landing", pp. 9-22 to 9-24: touch down
//    "as smoothly as possible and at the slowest possible landing speed"; power "is used throughout the level-off and
//    touchdown", the airplane flown "1 to 2 feet off the surface in ground effect" while the airspeed dissipates; flaps
//    "recommended whenever practical" and not retracted on the roll; the short-field final-approach speed "is equally
//    appropriate" (higher "may result in excessive float"); touchdown "in a nose-high pitch attitude"; "after the main
//    wheels touch the surface, the pilot should hold sufficient back-elevator pressure to keep the nose-wheel off the
//    surface", then "gently lower the nose-wheel ... a slight addition of power usually aids"; "the use of brakes on a soft
//    field is not needed and should be avoided". Common errors: excessive descent rate and airspeed on final.
//  - Cessna 172S POH (July 1998) Section 4, SHORT FIELD LANDING: 61 KIAS with the flaps FULL DOWN (30°). The AFH points at
//    the short-field speed, and the POH flies that speed only at 30°, so the lesson flies 61 at 30° (shortField.js's
//    FULL_FLAPS), not the game's 20° normal landing flaps: the slowest touchdown the Handbook asks for is the full-flap one.
//  - The surface: SURFACE_MU (softField.js's 0.07, Raymer's soft turf), a game surface: Addison's runway is paved.
//
// What the sim shows of the technique, flown headless (tests/flight/softLanding.test.js): the hold-off 1-2 ft up bleeds
// the speed to a nose-high touchdown near the stall; the stick held back keeps the nose wheel off down to ~31 kt, released
// it falls at ~52 kt, and the brakes pitch it down at ~44 kt even with the stick back (gear.js: the friction acts below the
// CG). What it cannot show: a nose wheel bogging into soft ground (every tyre rolls at the same μ, as 0182 says), and power
// in the flare does not lower the touchdown speed (no propwash over the wing): the Handbook's power is graded as technique,
// the touchdown speed on its own. A lazy chunk, loaded with the mission (main.js startDrills). Pure (no THREE, no DOM):
// tests/unit/softLanding.test.js.
import { curve, letterGrade } from './landing.js';
import { DRILL_TEXT, RANK, TOUCH_WORDS } from './coach.js';
// Only symbols main.js already imports: a lazy chunk importing one it doesn't grows the boot chunk's exports.
import { M_TO_FT } from './constants.js';

export const SOFT_LANDING_KEY = 'kads_16_soft_landing';
// softField.js SURFACE_MU, inlined (importing it would fetch that chunk): tests/unit/softLanding.test.js pins them equal.
export const SURFACE_MU = 0.07;
// POH Section 4: 61 KIAS with flaps 30° (aircraft.js flapDetentsDeg [0, 10, 20, 30]: the fourth notch).
export const APPROACH_KTS = 61;
export const FULL_FLAPS = 3;
// ACS S7's +10/-5 (shortField.js), from 500 ft to 50 ft, outside it BAND_S in one go counts.
export const BAND_LOW_KTS = 5;
export const BAND_HIGH_KTS = 10;
export const BAND_TOP_FT = 500;
export const BAND_FLOOR_FT = 50;
export const BAND_S = 2;
// The stabilized gate's "Vref" (shortField.js GATE_VREF): the band's lower edge.
export const GATE_VREF = APPROACH_KTS - BAND_LOW_KTS;
// The level-off: the wheels under this (ft) over or just short of the runway, where the lesson's words take over from the
// landing coach's flare (main.js gives that coach idleFt 0: its "Idle the throttle" never shows on this lesson).
export const FLARE_FT = 24;
export const FLARE_FROM_M = -100;
// "1 to 2 feet": the hold-off is called under this (ft, wheels).
export const HOLD_FT = 4;
// The throttle under this is idle (the Handbook's power through the level-off is "some", not a number).
export const POWER_MIN = 0.08;
// The flaps-30 stall (shortField.js STALL_KTS, POH Fig. 5-3 calibrated): the touchdown speed is scored against it.
export const STALL_KTS = 48;
const TD_PTS = [[42, 40], [46, 90], [STALL_KTS, 100], [56, 100], [63, 70], [72, 40]];
// The nose wheel: down at this groundspeed or under, full marks (the stick held back keeps it off to ~31 kt here).
export const NOSE_FULL_KTS = 38;
// Down above this (kt), the nose wheel was not held to the roll's slow end: best grade B.
export const NOSE_EARLY_KTS = 45;
const NOSE_PTS = [[NOSE_FULL_KTS, 100], [45, 60], [52, 25], [60, 0]];
// The coach asks for the nose to come down gently under this.
export const LOWER_KTS = 35;
// Dropped, not lowered: the nose pitching down faster than this (°/s) as its wheel touches (lowered gently: ~7°/s; let go
// at 52 kt: ~17; braked: ~14). Best grade C, as a nose-wheel-first touchdown.
export const NOSE_DROP_DPS = 20;
// With the mains: the nose wheel loaded this soon after the first main contact (s). A flat arrival (2-3° up) puts the nose
// tyre down ~0.1 s after the mains with almost no pitch rate (physics panel): it is the same mistake as nose first.
export const NOSE_WITH_MAINS_S = 0.5;
// Touching down faster than this (1.2x the flaps-30 stall, kt) is not "the slowest possible landing speed": best grade B.
export const SLOW_TD_KTS = 58;
// The flare row for this lesson: the Handbook's nose-high touchdown gets full marks up to a margin under the tail (~13.7°),
// where landing.js's own row marks a normal landing down above 7°. Its bank penalty is kept.
const PITCH_PTS = [[0, 40], [3, 70], [6, 100], [12, 100], [13.7, 60]];
const BASE_PITCH_PTS = [[0, 70], [1, 100], [7, 100], [10, 60]];
// The brakes: over this pressure (systems.js brakePress 0..1) above BRAKE_FROM_KTS, used. Best grade B.
export const BRAKE_PRESS = 0.3;
export const BRAKE_FROM_KTS = 10;
// Power through the level-off: idle this long under FLARE_FT before the touchdown loses marks.
const IDLE_PTS = [[0, 100], [1, 100], [3, 50], [6, 20]];
// Stopped under this (kt), graded anyway this long after the touchdown; leaving the runway slower than EXIT_KTS is an exit.
export const STOP_KTS = 3;
export const GRADE_AFTER_S = 90;
export const EXIT_KTS = 15;
export const CAP_C = 69;
export const CAP_B = 84;
export const SAY_S = 8;
// landing.js's weights for its speed and flare factors, inlined: the lesson rescores them. Then the landing and the lesson's
// own rows (nose wheel, touchdown speed, power, brakes; Kid: the nose wheel and the speed) count half each.
const SPEED_W = 0.1, FLARE_W = 0.15;
const LESSON_W = 0.5;

export const SL_TEXT = {
  slBrief: 'Soft field: flaps 30, 61 knots. Keep a little power on, hold it off 1-2 feet, nose up after touchdown, no brakes',
  slKid: 'Soft field: your plane lands it gently and keeps its nose up. Let it roll: no brakes needed',
  slFlare: 'Level off just above the runway: keep a little power on',
  slPower: 'Keep a little power on (Shift): the handbook\'s soft-field way',
  slHold: 'Hold it off, 1-2 feet: ease back as it slows',
  slNoseUp: 'Keep the nose up: hold S or ↑, no brakes',
  slLower: 'Now lower the nose gently: a little power helps',
  slRoll: 'No brakes: let the soft ground slow you',
  slBrakes: 'Brakes off (B)! They push the nose down: let the soft ground slow you',
  slKidRoll: 'Your plane keeps the nose up: no brakes, let it roll',
};
const SL_TOUCH = {
  slPower: 'Keep a little power on: throttle up a touch',
  slNoseUp: 'Keep the nose up: hold the stick up, no brakes',
  slHold: 'Hold it off, 1-2 feet: ease the stick up as it slows',
  slLower: 'Now let the stick down gently: a little power helps',
  slBrakes: 'Tap BRAKES to let them off: they push the nose down',
};
Object.assign(DRILL_TEXT, SL_TEXT);
Object.assign(TOUCH_WORDS, SL_TOUCH);
// The level-off's words interrupt the landing coach's flare (3) and idle (4); the brakes' interrupt everything on the roll.
Object.assign(RANK, { slFlare: 4, slHold: 4.5, slPower: 4.8, slNoseUp: 5, slLower: 5, slRoll: 5, slBrakes: 6, slKidRoll: 5 });

// end: the lesson's runway end (airports.js runwayEnd). Allocates (a mission load, not a frame).
export const createSoftLanding = (end) => ({
  end, t: 0, readyT: null, again: false, below500: false, outS: 0, slowOut: false, fastOut: false, minKts: Infinity, maxKts: 0, bandTop: APPROACH_KTS + BAND_HIGH_KTS,
  wheelFt: Infinity, alongM: -Infinity, idleS: 0,
  tdM: null, tdT: null, tdKts: null, tdPitch: null, noseFirst: false, noseS: null, noseKts: null, noseDps: 0, maxBrake: 0, stopped: false, off: false, stopM: null,
});

// One frame, once the player is flying (main.js: cockpitEntered, no modal). s: { alongM (metres past the threshold along the
// centreline, - before it), crossM, aglFt (wheels), vsFpm, iasKts, onGround, gsKts, throttle (0..1), noseOn (the nose wheel
// carries weight), pitchDeg, pitchRateDps (+ = nose up), brakePress (0..1), wx (weather.js: the gust for the band) }. Mutates sl,
// allocates nothing.
export function softLandingStep(sl, s, dt) {
  if (sl.readyT === null) sl.readyT = sl.t;
  sl.t += dt;
  sl.wheelFt = s.aglFt; sl.alongM = s.alongM;
  // Airborne again past 50 ft after a touchdown (a go-around, or after the graded stop): the next landing is its own.
  if (sl.tdM !== null && !s.onGround && s.aglFt > 50) {
    sl.tdM = sl.tdT = sl.tdKts = sl.tdPitch = sl.noseS = sl.noseKts = sl.stopM = null;
    sl.noseFirst = sl.stopped = sl.off = false; sl.noseDps = 0; sl.maxBrake = 0;
    sl.again = true;
  }
  if (sl.below500 && s.aglFt > BAND_TOP_FT + 100) sl.again = true;
  if (sl.again && s.aglFt > BAND_TOP_FT) {
    sl.again = false; sl.below500 = false; sl.outS = 0; sl.slowOut = sl.fastOut = false; sl.minKts = Infinity; sl.maxKts = 0; sl.idleS = 0;
  }
  if (sl.stopped) return sl;
  if (sl.tdM === null) {
    if (s.onGround) {
      sl.tdM = s.alongM; sl.tdT = sl.t; sl.tdKts = s.iasKts; sl.tdPitch = s.pitchDeg;
      if (s.noseOn) { sl.noseFirst = true; sl.noseS = 0; sl.noseKts = s.gsKts; sl.noseDps = Math.max(0, -s.pitchRateDps); }
      return sl;
    }
    if (s.aglFt < FLARE_FT && s.alongM > FLARE_FROM_M && s.throttle < POWER_MIN) sl.idleS += dt;
    if (s.aglFt > BAND_TOP_FT) return sl;
    sl.below500 = true;
    if (s.aglFt < BAND_FLOOR_FT || s.vsFpm > 0) return sl; // the descent only
    const gust = s.wx?.gustKts > s.wx?.windKts ? (s.wx.gustKts - s.wx.windKts) / 2 : 0;
    if (s.iasKts < sl.minKts) sl.minKts = s.iasKts;
    if (s.iasKts > sl.maxKts) sl.maxKts = s.iasKts;
    const slow = s.iasKts < APPROACH_KTS - BAND_LOW_KTS, fast = s.iasKts > APPROACH_KTS + BAND_HIGH_KTS + gust;
    sl.outS = slow || fast ? sl.outS + dt : 0;
    if (sl.outS >= BAND_S) { if (slow) sl.slowOut = true; else { sl.fastOut = true; sl.bandTop = APPROACH_KTS + BAND_HIGH_KTS + gust; } }
    return sl;
  }
  // On the roll: the nose wheel's first weight after the mains (a bounce's hop keeps the landing), the brakes.
  if (sl.noseS === null && s.noseOn) { sl.noseS = sl.t - sl.tdT; sl.noseKts = s.gsKts; sl.noseDps = Math.max(0, -s.pitchRateDps); sl.noseFirst = sl.noseS <= NOSE_WITH_MAINS_S; }
  if (s.gsKts > BRAKE_FROM_KTS && s.brakePress > sl.maxBrake) sl.maxBrake = s.brakePress;
  const lda = sl.end.lengthM - sl.end.displacedM;
  const exited = s.onGround && (s.alongM > lda || Math.abs(s.crossM) > sl.end.widthM / 2);
  if (exited || s.gsKts < STOP_KTS || sl.t - sl.tdT > GRADE_AFTER_S) {
    sl.stopped = true; sl.off = exited && s.gsKts > EXIT_KTS; sl.stopM = s.alongM;
  }
  return sl;
}

// The coach's key in the air (through coach.js s.ds, before the landing coach's own), or null for the landing coach's (main.js
// gives it 61 KIAS and flaps 30). s: main.js coachInput (kid, throttle). The level-off is the lesson's: power kept, held off.
export function softLandingPrompt(sl, s) {
  if (sl.readyT === null || sl.tdM !== null) return null;
  if (s.kid) return sl.t - sl.readyT < SAY_S ? 'slKid' : null;
  if (sl.wheelFt < FLARE_FT && sl.alongM > FLARE_FROM_M) return s.throttle < POWER_MIN ? 'slPower' : sl.wheelFt < HOLD_FT ? 'slHold' : 'slFlare';
  return sl.t - sl.readyT < SAY_S ? 'slBrief' : null;
}

// On the roll, in place of the landing coach's "Touchdown! Hold the brakes" and "Brakes on" (main.js), until the stop (null:
// the landing coach's "Stopped"). s: { kid, gsKts, brakePress }.
// The touchdown's frame (coach.js done before this lesson's step has seen the wheels: tdM still null) is the roll's first.
export function softLandingRollPrompt(sl, s) {
  if (sl.stopped || s.gsKts < STOP_KTS) return null;
  if (s.kid) return 'slKidRoll';
  if (sl.tdM === null) return 'slNoseUp';
  if (s.brakePress > BRAKE_PRESS && s.gsKts > BRAKE_FROM_KTS) return 'slBrakes';
  if (sl.noseS === null) return s.gsKts > LOWER_KTS ? 'slNoseUp' : 'slLower';
  return 'slRoll';
}

// Kid's guide on the roll (main.js applyAssists): the stick back to hold KID_PITCH_DEG (under the tail's ~13.7°) to the nose
// wheel's slow end, then the pitch eased down to 0 by KID_DOWN_KTS so the nose is lowered, not dropped (let go at 35 kt, it fell
// at ~17°/s in the game). A fixed half stick let the nose down at ~44 kt (a firmer touchdown than the card's). null: not held.
export const KID_PITCH_DEG = 8;
export const KID_DOWN_KTS = 20;
export const kidNosePitchDeg = (sl, gsKts) => (sl.tdM !== null && !sl.stopped && sl.noseS === null
  ? KID_PITCH_DEG * Math.min(1, Math.max(0, (gsKts - KID_DOWN_KTS) / (LOWER_KTS - KID_DOWN_KTS))) : null);

const fmt = (v) => Math.round(v).toLocaleString('en-US');
export const DONE_NOTE = 'Soft field: held off on power, mains first near the stall, the nose kept up, no brakes.';
export const DONE_NOTE_KID = 'Soft field: a gentle touchdown with the nose held up.';

// The landing's grade (landing.js gradeLanding, after any bounce cap) with the lesson's rules, once the airplane has stopped
// (sl.stopped). The speed factor is rescored against the flaps-30 stall; the nose wheel, the power through the level-off and
// the brakes are the lesson's rows (Kid: the nose wheel only), half the score. Caps: off the runway's end or side rolling D; the
// nose wheel first or dropped C; brakes B; outside the speed band below 500 ft B (not on Kid, whose autothrottle flies it).
// A crash stays a crash, a D stays a D. Pure.
export function softLandingResult(result, sl, kid = false) {
  if (result.grade === 'CRASH' || sl.tdM === null) return result;
  const rollFt = Math.max(0, (sl.stopM - sl.tdM) * M_TO_FT);
  const speed = { key: 'speed', label: 'Touchdown speed', value: `${Math.round(sl.tdKts)} kt (stall ${STALL_KTS})`, score: Math.round(curve(sl.tdKts, TD_PTS)) };
  const nose = {
    key: 'nose', label: 'Nose wheel',
    value: sl.noseFirst ? 'down with the mains' : sl.noseS === null ? 'held up to the stop' : `held up ${sl.noseS.toFixed(1)} s, down at ${Math.round(sl.noseKts)} kt${sl.noseDps > NOSE_DROP_DPS ? ' (dropped)' : ''}`,
    score: sl.noseFirst ? 0 : sl.noseS === null ? 100 : Math.round(curve(sl.noseKts, NOSE_PTS)),
  };
  const brakes = { key: 'brakes', label: 'Brakes', value: sl.maxBrake > BRAKE_PRESS ? `used (${Math.round(sl.maxBrake * 100)}%)` : 'not used', score: sl.maxBrake > BRAKE_PRESS ? 0 : 100 };
  const power = { key: 'power', label: 'Power in the level-off', value: sl.idleS <= 1 ? 'kept on' : `idle ${sl.idleS.toFixed(1)} s`, score: Math.round(curve(sl.idleS, IDLE_PTS)) };
  const roll = { key: 'roll', label: 'Landing roll', value: `${fmt(rollFt)} ft on the soft surface`, score: 100 };
  const old = (k) => result.factors.find((f) => f.key === k)?.score ?? 0;
  const oldFlare = result.factors.find((f) => f.key === 'flare');
  const p = sl.tdPitch ?? 0;
  const bankPenalty = Math.max(0, (p < 0 ? 40 : curve(p, BASE_PITCH_PTS)) - old('flare'));
  const flare = oldFlare && { ...oldFlare, score: Math.round(Math.max(0, (p < 0 ? 30 : curve(p, PITCH_PTS)) - bankPenalty)) };
  const landing = result.score + (speed.score - old('speed')) * SPEED_W + (flare ? (flare.score - old('flare')) * FLARE_W : 0);
  const lesson = kid ? 0.6 * nose.score + 0.4 * speed.score : 0.4 * nose.score + 0.3 * speed.score + 0.15 * power.score + 0.15 * brakes.score;
  let score = Math.round(landing * (1 - LESSON_W) + lesson * LESSON_W);
  const keepD = result.grade === 'D' && result.reason;
  const caps = [];
  const d = sl.off && !keepD ? 'Ran off the runway before stopping.' : null;
  if (result.bounces) caps.push([null, result.bounces > 1 ? 54 : CAP_C]); // landing.js capBounced's cap survives the rescore
  if (sl.noseFirst) caps.push(['The nose wheel touched with the mains: on a real soft field it can dig in (the game does not model that). Mains first, nose high: best grade C.', CAP_C]);
  else if (sl.noseDps > NOSE_DROP_DPS && !(kid && sl.maxBrake > BRAKE_PRESS)) caps.push([`The nose dropped (${Math.round(sl.noseDps)}°/s at ${Math.round(sl.noseKts)} kt): lower it gently. Best grade C.`, CAP_C]);
  else if (sl.noseKts > NOSE_EARLY_KTS) caps.push([`The nose came down at ${Math.round(sl.noseKts)} kt: keep it up with the stick back to the slow end of the roll. Best grade B.`, CAP_B]);
  if (!kid && sl.maxBrake > BRAKE_PRESS) caps.push(['Brakes on a soft field: the handbook says avoid them. Best grade B.', CAP_B]);
  if (sl.tdKts > SLOW_TD_KTS) caps.push([`Touched down at ${Math.round(sl.tdKts)} kt: hold it off longer, nose higher, for the slowest touchdown (stall ${STALL_KTS}). Best grade B.`, CAP_B]);
  if (!kid && sl.fastOut) caps.push([`Over ${Math.round(sl.bandTop)} kt below 500 ft (${Math.round(sl.maxKts)}): a fast approach floats in the hold-off. Touched down ${fmt(sl.tdM * M_TO_FT)} ft past the threshold at ${Math.round(sl.tdKts)} kt. Best grade B.`, CAP_B]);
  else if (!kid && sl.slowOut) caps.push([`Under ${APPROACH_KTS - BAND_LOW_KTS} kt below 500 ft (${Math.round(sl.minKts)}): too close to the stall for a hold-off. Best grade B.`, CAP_B]);
  for (const [, cap] of caps) score = Math.min(score, cap);
  const reasons = [d, ...caps.map(([t]) => t), result.reason].filter(Boolean);
  const rest = result.factors.filter((f) => f.key !== 'speed').map((f) => (f.key === 'flare' && flare ? flare : f));
  const factors = kid ? [speed, nose, roll, ...rest] : [speed, nose, power, brakes, roll, ...rest];
  // The done note only when every row the lesson teaches is full (Kid's: the touchdown rate too, the note says "gentle").
  const low = factors.slice(0, kid ? 2 : 4).some((f) => f.score < 100) || (kid && old('rate') < 100);
  return {
    ...result,
    factors,
    score,
    grade: keepD || d ? 'D' : letterGrade(score),
    reason: reasons.join(' ') || null,
    softLanding: true, // results.js: the note shows beside the gate's verdict; landingTip.js: the lesson's tip
    note: reasons.length || low ? result.note ?? null : kid ? DONE_NOTE_KID : DONE_NOTE,
    rollFt,
    tip: softLandingTip(sl, kid, keepD || d),
  };
}

// The card's "Next time" line (landingTip.js hands this lesson's over), in the lesson's order.
export function softLandingTip(sl, kid, isD) {
  if (sl.off) return 'Steer with the pedals and keep it on the runway: a soft field stops you without brakes.';
  if (isD) return null; // short of or beside the runway: the reason says it
  if (sl.tdKts > SLOW_TD_KTS && !sl.noseFirst) return kid ? null : `Touched down at ${Math.round(sl.tdKts)} kt: keep a little power on and hold it off 1-2 feet, easing back, until it settles near ${STALL_KTS + 4}.`;
  if (sl.noseFirst) return kid ? 'Let go of the stick on short final: the plane holds it off and lands on the back wheels.' : 'Hold it off 1-2 feet and let it settle nose high: the back wheels first, never the nose wheel.';
  if (sl.maxBrake > BRAKE_PRESS) return kid ? 'The BRAKES pushed the nose down: let it roll without them.' : 'No brakes on a soft field: let the soft ground slow you (the brakes pitch the nose down onto its wheel).';
  if (sl.noseDps > NOSE_DROP_DPS || (sl.noseKts ?? 0) > NOSE_FULL_KTS) return kid ? 'Let go of the stick after touchdown: the plane keeps the nose up.' : `Keep the stick back after touchdown${sl.noseKts ? ` (the nose came down at ${Math.round(sl.noseKts)} kt)` : ''}: hold it off until it won't stay up, then lower it gently.`;
  if (kid) return null;
  if (sl.fastOut) return 'Hold 61 knots on final: every extra knot is more float in the hold-off.';
  if (sl.idleS > 1) return 'Keep a little power on through the level-off, not idle: the handbook\'s soft-field way of holding it off 1-2 feet.';
  if (sl.slowOut) return 'Hold 61 knots to the level-off: the slow end is for the hold-off, not the final.';
  return null;
}
