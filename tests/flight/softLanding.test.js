// Soft-field landing lesson (ticket 0256, src/softLanding.js), flown headless on flightModel.js from the mission's spawn as
// main.js sets it up (loadScenario: 2 NM final to Addison 16 on the PAPI's 3° path, 61 KIAS, flaps 30, in trim), the runway
// soft (body.surfaceMu, softField.js's 0.07), sea level ISA, calm, flat ground at the threshold. A scripted pilot flies the
// path with pitch and the speed with power (tests/flight/noFlap.test.js's), then the Handbook's soft-field landing (FAA-H-8083-3C
// ch. 9 pp. 9-22 to 9-24): some power kept through the level-off, held off 1-2 ft until it settles nose high, the stick back
// after the mains touch to keep the nose wheel up, the nose lowered gently with a little power, no brakes. Graded by the game's
// own grader (landing.js gradeLanding, softLanding.js softLandingResult); the numbers it uses are printed.
import { describe, it, expect } from 'vitest';
import { Euler } from 'three';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { M_TO_FT, KTS_TO_MPS, DEG_TO_RAD, RAD_TO_DEG } from '../../src/constants.js';
import { trimThrottle } from '../../src/flightModel.js';
import { airAt, tasFromIas } from '../../src/atmosphere.js';
import { stallAoaDeg } from '../../src/aero.js';
import { gradeLanding } from '../../src/landing.js';
import { missionByKey } from '../../src/missions.js';
import {
  SOFT_LANDING_KEY, SURFACE_MU, createSoftLanding, softLandingStep, softLandingResult, CAP_B, CAP_C, DONE_NOTE, NOSE_FULL_KTS, NOSE_DROP_DPS, STALL_KTS,
} from '../../src/softLanding.js';
import { autothrottleCommand, trimAoaDeg, elevatorForPitch, aileronForBank, glidepathGammaDeg } from '../../src/autopilot.js';
import { runwayEnd, approachGeometry, approachSpawn } from '../../src/airports.js';
import { kidLocalizerBankDeg } from '../../src/assists.js';
import { makeBody, fly, attitude, noseWheelOn } from './harness.js';
const c172 = AIRCRAFT_DATABASE.c172;
const _e = new Euler(0, 0, 0, 'YXZ');

// kts: the approach speed; flarePower: the throttle held through the level-off (0: idle); holdFt: the wheels' hold-off height;
// back: the most back stick after touchdown (0: let go); brake: the brakes from the touchdown; push: flown onto the runway
// flat (no flare: the nose wheel with the mains); flatDeg: a flare that holds this pitch at most (a shallow, flat arrival).
function run({ kts = 61, flarePower = 0.2, holdFt = 1.5, back = -1, brake = false, push = false, flatDeg = null } = {}) {
  const m = missionByKey(SOFT_LANDING_KEY);
  const end = { ...runwayEnd(m.airport, m.rwy), thrY: 0 };
  const k0 = m.kias, flaps = m.flaps;
  const sp = approachSpawn(end, m.distNm, tasFromIas(kts * KTS_TO_MPS, airAt(0).sigma));
  const b = makeBody(c172, { kts, altM: sp.pos.y, flaps });
  b.pos.set(sp.pos.x, sp.pos.y, sp.pos.z); b.vel.set(sp.vel.x, sp.vel.y, sp.vel.z);
  b.quat.setFromEuler(_e.set((trimAoaDeg(c172, kts * KTS_TO_MPS, flaps) - 3) * DEG_TO_RAD, sp.yawRad, 0));
  b.throttle = b.engineN = trimThrottle(c172, kts * KTS_TO_MPS, flaps, -3, true, airAt(b.pos.y));
  b.apMaster = false; b.surfaceMu = SURFACE_MU;
  const sl = createSoftLanding(end);
  const sIn = { alongM: 0, crossM: 0, aglFt: 0, vsFpm: 0, iasKts: 0, onGround: false, gsKts: 0, throttle: 0, noseOn: false, pitchRateDps: 0, brakePress: 0, wx: null };
  const at = { trim: 0 }; let prevIas = null, iasRate = 0, flareI = null, td = null, lastVs = 0;
  const aoaMax = stallAoaDeg(c172, flaps) - 1;
  fly(b, c172, 400, (x, dt) => {
    const ap = approachGeometry(end, x.pos);
    const wheelM = x.pos.y - c172.gearHeight, wheelFt = wheelM * M_TO_FT;
    const { pitchDeg, bankRightDeg } = attitude(x);
    const noseDeg = -_e.setFromQuaternion(x.quat, 'YXZ').y * RAD_TO_DEG;
    const trackDeg = Math.atan2(x.vel.x, -x.vel.z) * RAD_TO_DEG;
    const gs = Math.hypot(x.vel.x, x.vel.z) / KTS_TO_MPS;
    x.flapsIndex = flaps; x.rudderInput = 0;
    Object.assign(sIn, { alongM: -ap.distM, crossM: ap.crossM, aglFt: wheelFt, vsFpm: x.vel.y * M_TO_FT * 60, iasKts: x.iasKts, onGround: !!x.onGround, gsKts: gs,
      throttle: x.throttle, noseOn: noseWheelOn(x), pitchDeg, pitchRateDps: x.angVel.x * RAD_TO_DEG, brakePress: x.brakePress ?? 0 });
    softLandingStep(sl, sIn, dt);
    if (td) {
      x.aileronInput = aileronForBank(0, bankRightDeg, -x.angVel.z) / 0.6;
      x.brakesOn = brake;
      // The stick back to hold the touchdown attitude (up to 10°, under the tail's ~13.7°) until the nose won't stay up, then
      // eased forward over 2 s; a little power to lower it, then idle to the stop.
      td.hold = Math.min(10, (td.hold ?? Math.max(td.pitch, 6)) + dt * 2);
      x.elevInput = sl.noseS === null ? Math.max(back, Math.min(1, elevatorForPitch(td.hold, pitchDeg, x.angVel.x))) : Math.min(0, x.elevInput + dt / 2);
      x.throttle = sl.noseS === null ? flarePower / 2 : sl.noseS !== null && x.t - td.t - sl.noseS < 2 ? 0.1 : 0;
      x.rudderInput = Math.max(-1, Math.min(1, -((noseDeg - end.hdgT + 540) % 360 - 180) * 0.3 + x.angVel.y * RAD_TO_DEG * 0.15 - ap.crossM * 0.05));
      return;
    }
    x.aileronInput = aileronForBank(kidLocalizerBankDeg(end.hdgT, trackDeg, ap.crossM), bankRightDeg, -x.angVel.z);
    if (wheelFt > 20) {
      const gamma = Math.max(-6, Math.min(2, glidepathGammaDeg(ap.heightAbovePathM)));
      x.pitchCmd = gamma + (x.aoaDeg ?? 0);
      x.elevInput = elevatorForPitch(x.pitchCmd, pitchDeg, x.angVel.x);
      if (prevIas !== null) iasRate += ((x.iasKts - prevIas) / dt - iasRate) * Math.min(1, dt / 0.5);
      prevIas = x.iasKts;
      const g = Math.atan2(x.vel.y, Math.max(20, gs * KTS_TO_MPS)) * RAD_TO_DEG;
      x.throttle = autothrottleCommand(trimThrottle(c172, kts * KTS_TO_MPS, x.flapsIndex, g, true, airAt(x.pos.y)), at, x.iasKts, kts, iasRate, dt);
      return;
    }
    // The level-off: the power eased to flarePower and held; the wheels held holdFt up, sinking at most 0.05 m/s once there,
    // the wing kept 1° under its stall angle, so it settles as the speed bleeds off.
    x.throttle += (flarePower - x.throttle) * Math.min(1, dt);
    if (push) { x.elevInput = elevatorForPitch(-1, pitchDeg, x.angVel.x); lastVs = x.vel.y; return; }
    const sinkErr = -x.vel.y - Math.max(0.05, (wheelM - holdFt / M_TO_FT) / 2);
    const aoaRoom = aoaMax - x.aoaDeg;
    flareI ??= pitchDeg;
    if (sinkErr < 0 || aoaRoom > 0) flareI += sinkErr * 6 * dt;
    x.pitchCmd = Math.max(-5, Math.min(pitchDeg + aoaRoom, flatDeg ?? 90, flareI + sinkErr * 4));
    x.elevInput = elevatorForPitch(x.pitchCmd, pitchDeg, x.angVel.x);
    lastVs = x.vel.y;
  }, (x) => {
    const g = approachGeometry(end, x.pos);
    if (!td && x.onGround) {
      const { pitchDeg, bankRightDeg } = attitude(x);
      td = { t: x.t, pitch: pitchDeg, vs: lastVs * M_TO_FT * 60,
        grade: gradeLanding({ vsFpm: lastVs * M_TO_FT * 60, crossM: g.crossM, pastThresholdM: -g.distM, runwayLengthM: end.lengthM - end.displacedM,
          runwayWidthM: end.widthM, pitchDeg, bankDeg: -bankRightDeg, iasKts: x.iasKts, vrefKts: c172.vrefKts }) };
    }
    return !!(td && sl.stopped);
  });
  const result = softLandingResult(td.grade, sl);
  const f = (k) => result.factors.find((x) => x.key === k)?.value;
  console.log(`[c172 soft landing] ${kts} kt, power ${flarePower}, back ${back}${brake ? ', brakes' : ''}${push ? ', pushed on' : ''}: td ${(sl.tdM * M_TO_FT).toFixed(0)} ft at ${sl.tdKts.toFixed(1)} KIAS, ${td.vs.toFixed(0)} fpm, pitch ${td.pitch.toFixed(1)}°; `
    + `idle in the level-off ${sl.idleS.toFixed(1)} s; nose: ${f('nose')} (${sl.noseDps.toFixed(0)}°/s); brakes ${sl.maxBrake.toFixed(2)}; roll ${result.rollFt.toFixed(0)} ft; ${result.grade} ${result.score} ${result.reason ?? ''}`);
  return { sl, td, result };
}

describe('Cessna 172S soft-field landing lesson (0256) at Addison 16', () => {
  const good = run();
  it('the Handbook\'s technique (power on, 1-2 ft hold-off, stick back after contact, no brakes): mains first, nose high, near the stall, S or A', () => {
    expect(good.sl.noseFirst).toBe(false);
    expect(good.td.pitch).toBeGreaterThan(6); // "a nose-high pitch attitude"
    expect(good.sl.tdKts).toBeLessThan(STALL_KTS * 1.17); // "the slowest possible landing speed": inside the speed row's full marks (56)
    expect(good.td.vs).toBeGreaterThan(-120); // smooth
    expect(good.sl.idleS).toBeLessThanOrEqual(1);
    expect(good.sl.noseKts).toBeLessThanOrEqual(NOSE_FULL_KTS); // held up to the roll's slow end
    expect(good.sl.noseDps).toBeLessThan(NOSE_DROP_DPS);
    expect(good.sl.maxBrake).toBe(0);
    expect(good.sl.off).toBe(false);
    expect(['S', 'A']).toContain(good.result.grade);
    expect(good.result.note).toBe(DONE_NOTE);
    expect(good.result.tip).toBeNull();
  });

  it('the stick let go at touchdown: the nose falls at the touchdown\'s speed, the nose row loses its marks and the tip says hold it', () => {
    const r = run({ back: 0 });
    expect(r.sl.noseKts).toBeGreaterThan(45);
    expect(r.result.factors.find((f) => f.key === 'nose').score).toBeLessThan(60);
    expect(r.result.score).toBeLessThan(good.result.score - 15);
    expect(r.result.tip).toMatch(/Keep the stick back/);
  });

  it('flown onto the runway flat (no hold-off): the nose wheel with the mains, best grade C', () => {
    const r = run({ push: true });
    expect(r.sl.noseFirst || r.sl.noseDps > NOSE_DROP_DPS).toBe(true);
    expect(r.result.score).toBeLessThanOrEqual(CAP_C);
  });

  it('a flat arrival (the flare held under 3° up): the nose wheel follows the mains within NOSE_WITH_MAINS_S, best grade C, the tip says hold it off', () => {
    const r = run({ flatDeg: 2.5 });
    expect(r.td.pitch).toBeLessThan(3.5);
    expect(r.sl.noseFirst).toBe(true);
    expect(r.result.score).toBeLessThanOrEqual(CAP_C);
    expect(r.result.tip).toMatch(/Hold it off 1-2 feet/);
  });

  it('brakes on the roll: the nose comes down early even with the stick back, best grade B, the reason says why', () => {
    const r = run({ brake: true });
    expect(r.sl.maxBrake).toBeGreaterThan(0.9);
    expect(r.sl.noseKts).toBeGreaterThan(good.sl.noseKts + 5); // gear.js: the brakes' friction below the CG pitches the nose down
    expect(r.result.score).toBeLessThanOrEqual(CAP_B);
    expect(r.result.reason).toMatch(/Brakes on a soft field/);
  });

  it('an approach 15 kt fast: it floats further and lands faster, the float is named, best grade B', () => {
    const r = run({ kts: 76 });
    expect(r.sl.fastOut).toBe(true);
    expect(r.sl.tdM).toBeGreaterThan(good.sl.tdM + 30);
    expect(r.sl.tdKts).toBeGreaterThan(good.sl.tdKts);
    expect(r.result.score).toBeLessThanOrEqual(CAP_B);
    expect(r.result.reason).toMatch(/a fast approach floats in the hold-off\. Touched down [\d,]+ ft past the threshold at \d+ kt/);
  });

  it('idle through the level-off: the power row loses its marks and the tip asks for a little power (the touchdown speed is not what it costs here: no propwash lift)', () => {
    const r = run({ flarePower: 0 });
    expect(r.sl.idleS).toBeGreaterThan(1);
    expect(r.result.factors.find((f) => f.key === 'power').score).toBeLessThan(100);
    expect(r.result.score).toBeLessThan(good.result.score);
    expect(r.result.tip).toMatch(/power/);
  });
});
