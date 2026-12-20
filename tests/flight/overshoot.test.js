// Ticket 0258: a base-to-final overshoot flown headless in the Cessna, the coach's words from src/overshoot.js
// through coach.js stepCoach. A runway heading north at the origin; left traffic, so the base leg flies east and
// the turn to final is to the left. A 25 kt wind from the west (a tailwind on base, a crosswind from the left on
// final, AFH ch. 8's set-up) carries a 20° turn past the centreline; the pilot then tightens it at 35° of bank,
// either skidding it with left rudder or coordinated.
import { describe, it, expect } from 'vitest';
import { Euler } from 'three';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { M_TO_FT, KTS_TO_MPS, DEG_TO_RAD } from '../../src/constants.js';
import { approachGeometry } from '../../src/airports.js';
import { stallSpeedKts } from '../../src/aero.js';
import { elevatorForPitch, aileronForBank } from '../../src/autopilot.js';
import { createCoach, stepCoach } from '../../src/coach.js';
import { OS_PAST_M } from '../../src/overshoot.js';
import { makeBody, fly, attitude } from './harness.js';

const spec = AIRCRAFT_DATABASE.c172;
const END = { thrX: 0, thrZ: 0, thrY: 0, hdgT: 0 };
const FLAPS = 1; // 10°: a base leg's flaps
const WIND_KTS = 25;

// mode: 'skid' (left rudder past the line), 'coord' (the rudder cancels the sideslip), 'slow' (skid, idle, nose up).
function overshoot(mode) {
  const kts = 70;
  const b = makeBody(spec, { kts, altM: 700 / M_TO_FT, flaps: FLAPS, throttle: 0.45 });
  // Heading east from 2,800 m south of the threshold, 300 m left (west) of the centreline.
  const tas = b.vel.length();
  b.quat.setFromEuler(new Euler(attitude(b).pitchDeg * DEG_TO_RAD, -Math.PI / 2, 0, 'YXZ'));
  b.windVec.set(WIND_KTS * KTS_TO_MPS, 0, 0); // from the west: the air moves east
  b.vel.set(tas, 0, 0).add(b.windVec);
  b.pos.set(-300, b.pos.y, 2800);
  const coach = createCoach();
  const said = [];
  let maxCross = -Infinity, maxSkid = 0, minIas = Infinity, minFt = Infinity, maxFt = 0, past = false, last = null;
  const s = { c172: true, kid: false, autopilot: false, onGround: false, papiWhite: 2, vsiFpm: -500, throttle: 0.45, stallKts: stallSpeedKts(spec, FLAPS) };
  fly(b, spec, 40, (x) => {
    const { pitchDeg, bankRightDeg } = attitude(x);
    const g = approachGeometry(END, x.pos);
    const hdg = (Math.atan2(x.vel.x - x.windVec.x, -(x.vel.z - x.windVec.z)) * 180 / Math.PI + 360) % 360; // the nose's track through the air
    if (g.crossM > OS_PAST_M) past = true;
    // Roll out once the nose points back across the line (north-west), else 20° until past it, then 35°.
    const back = past && hdg > 300 && hdg < 350;
    const bank = back ? 0 : past ? -35 : -20;
    const slow = mode === 'slow' && past;
    x.elevInput = elevatorForPitch(slow ? 9 : 2, pitchDeg, x.angVel.x);
    x.aileronInput = aileronForBank(bank, bankRightDeg, -x.angVel.z);
    x.throttle = slow ? 0 : 0.45;
    x.rudderInput = mode !== 'coord' && past && !back ? -0.5 : Math.max(-1, Math.min(1, (x.betaDeg ?? 0) * 0.3));
    Object.assign(s, { aglFt: x.pos.y * M_TO_FT, distM: g.distM, crossM: g.crossM, bankDeg: bankRightDeg, betaDeg: x.betaDeg ?? 0, iasKts: x.iasKts, throttle: x.throttle });
  }, (x) => {
    stepCoach(coach, s, 1 / 120);
    if (coach.prompt !== last) { last = coach.prompt; if (last) said.push(last); }
    maxCross = Math.max(maxCross, s.crossM ?? 0);
    if (past) { maxSkid = Math.max(maxSkid, -(x.betaDeg ?? 0) * Math.sign(s.bankDeg)); minIas = Math.min(minIas, x.iasKts); }
    minFt = Math.min(minFt, s.aglFt); maxFt = Math.max(maxFt, s.aglFt);
    return false;
  });
  return { said, maxCross, maxSkid, minIas, minFt, maxFt };
}

describe('base-to-final overshoot (0258), C172, 25 kt from the left on final', () => {
  it('a 20° turn with the tailwind on base carries the Cessna past the centreline', () => {
    const r = overshoot('coord');
    expect(r.maxCross).toBeGreaterThan(OS_PAST_M);
    expect(r.minFt).toBeGreaterThan(100);
    expect(r.maxFt).toBeLessThan(1000);
  });
  it('skidded back with left rudder at 35° of bank: "Overshot: ease off the rudder, don\'t skid", once', () => {
    const r = overshoot('skid');
    expect(r.maxSkid).toBeGreaterThan(3);
    expect(r.said.filter((k) => k === 'osSkid')).toHaveLength(1);
    expect(r.said).not.toContain('osSlow'); // 70 KIAS-ish: well above the bank's stall
  });
  it('the same turn coordinated (β held near 0): no overshoot line', () => {
    const r = overshoot('coord');
    expect(r.maxSkid).toBeLessThan(3);
    expect(r.said).not.toContain('osSkid');
    expect(r.said).not.toContain('osSlow');
  });
  it('slowed in the skid (idle, nose up): "Too slow: lower the nose" inside Vs/√cos φ + 5 kt', () => {
    const r = overshoot('slow');
    const edge = stallSpeedKts(spec, FLAPS) / Math.sqrt(Math.cos(35 * DEG_TO_RAD)) + 5;
    expect(r.minIas).toBeLessThan(edge);
    expect(r.said).toContain('osSlow');
  });
});
