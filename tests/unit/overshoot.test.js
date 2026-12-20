// Ticket 0258: the base-to-final overshoot's coach words (src/overshoot.js through coach.js stepCoach).
import { describe, it, expect } from 'vitest';
import {
  overshooting, skidDeg, tooSlowInTurn, turnStallKts, overshootStep, createOvershoot,
  OS_MAX_FT, OS_MIN_FT, OS_PAST_M, OS_BANK_DEG, OS_SKID_DEG, OS_HOLD_S, OS_SHOW_S, OS_MAX_DIST_M, OS_TEXT,
} from '../../src/overshoot.js';
import { createCoach, stepCoach, coachText, COACH_PROMPTS, RANK } from '../../src/coach.js';

// Overshot a left-traffic final (left turn): 60 m right of the centreline, 35° left bank, 700 ft, 1.5 NM out,
// the nose yawed 5° into the turn (β > 0 in a left turn), 70 KIAS with a 48 kt stall (flaps 20 in the model).
const skid = {
  c172: true, kid: false, autopilot: false, onGround: false, aglFt: 700, distM: 2800, crossM: 60,
  bankDeg: -35, betaDeg: 5, iasKts: 70, stallKts: 48, vsiFpm: -500, papiWhite: 2, throttle: 0.3,
};
const run = (st, s, seconds, dt = 0.05) => { let k = null; for (let t = 0; t < seconds - 1e-9; t += dt) k = overshootStep(st, s, dt); return k; };

describe('overshooting: the predicate', () => {
  it('past the centreline and banked back towards it, low and near, in the Cessna', () => {
    expect(overshooting(skid)).toBe(true);
    expect(overshooting({ ...skid, crossM: -60, bankDeg: 35, betaDeg: -5 })).toBe(true); // right traffic, mirrored
  });
  it('edges: height, distance, the margin past the line, the bank, its side', () => {
    expect(overshooting({ ...skid, aglFt: OS_MAX_FT + 1 })).toBe(false);
    expect(overshooting({ ...skid, aglFt: OS_MAX_FT - 1 })).toBe(true);
    expect(overshooting({ ...skid, aglFt: OS_MIN_FT })).toBe(false);
    expect(overshooting({ ...skid, distM: -10 })).toBe(false); // past the threshold
    expect(overshooting({ ...skid, distM: OS_MAX_DIST_M + 1 })).toBe(false);
    expect(overshooting({ ...skid, crossM: OS_PAST_M })).toBe(false);
    expect(overshooting({ ...skid, crossM: OS_PAST_M + 1 })).toBe(true);
    expect(overshooting({ ...skid, bankDeg: -(OS_BANK_DEG - 0.1) })).toBe(false);
    expect(overshooting({ ...skid, bankDeg: -OS_BANK_DEG })).toBe(true);
    expect(overshooting({ ...skid, bankDeg: 35 })).toBe(false); // banked away: not turning back to the course
  });
  it('never the 737 or F-16, Kid, the autopilot, or on the ground', () => {
    expect(overshooting({ ...skid, c172: false })).toBe(false);
    expect(overshooting({ ...skid, kid: true })).toBe(false);
    expect(overshooting({ ...skid, autopilot: true })).toBe(false);
    expect(overshooting({ ...skid, onGround: true })).toBe(false);
  });
  it('the skid is the nose yawed into the turn; a slip is the other way', () => {
    expect(skidDeg(skid)).toBe(5);
    expect(skidDeg({ ...skid, betaDeg: -5 })).toBe(-5); // nose outside the turn: a slip
    expect(skidDeg({ ...skid, bankDeg: 35, betaDeg: -5 })).toBe(5);
  });
  it("the bank's stall speed goes as 1/√cos φ (AFH ch. 5): 60° doubles the load, √2 the stall", () => {
    expect(turnStallKts(48, 0)).toBeCloseTo(48, 6);
    expect(turnStallKts(48, 60)).toBeCloseTo(48 * Math.SQRT2, 6);
    expect(turnStallKts(48, -35)).toBeCloseTo(48 / Math.sqrt(Math.cos(35 * Math.PI / 180)), 6);
    const edge = turnStallKts(48, 35) + 5;
    expect(tooSlowInTurn({ ...skid, iasKts: edge - 0.1 })).toBe(true);
    expect(tooSlowInTurn({ ...skid, iasKts: edge + 0.1 })).toBe(false);
    expect(tooSlowInTurn({ ...skid, iasKts: 50, stallKts: null })).toBe(false); // no stall speed (Kid, the F-16): never
  });
});

describe('overshootStep: once per approach, the stall margin each time', () => {
  it('a skid held 1 s says the line once; it shows 4 s and is not said again', () => {
    const st = createOvershoot();
    expect(run(st, skid, OS_HOLD_S - 0.1)).toBeNull();
    expect(run(st, skid, 0.15)).toBe('osSkid');
    expect(run(st, skid, OS_SHOW_S - 0.3)).toBe('osSkid');
    expect(run(st, skid, 0.5)).toBeNull();
    // Still skidding, later again: never repeated this approach.
    expect(run(st, { ...skid, betaDeg: 0 }, 2)).toBeNull();
    expect(run(st, skid, 5)).toBeNull();
    // A new flight (createCoach's os: null) re-arms it.
    expect(run(createOvershoot(), skid, 1.2)).toBe('osSkid');
  });
  it('a coordinated overshoot recovery (no sideslip, or a slip) says nothing', () => {
    expect(run(createOvershoot(), { ...skid, betaDeg: 0 }, 10)).toBeNull();
    expect(run(createOvershoot(), { ...skid, betaDeg: OS_SKID_DEG - 0.1 }, 10)).toBeNull();
    expect(run(createOvershoot(), { ...skid, betaDeg: -6 }, 10)).toBeNull();
  });
  it('a skid flicked for under a second is not a skid', () => {
    const st = createOvershoot();
    for (let i = 0; i < 10; i++) { run(st, skid, 0.8); run(st, { ...skid, betaDeg: 0 }, 0.2); }
    expect(st.said).toBe(false);
  });
  it('inside the stall margin at that bank the go-around line fires at once, skidding or not, and again later', () => {
    const slow = { ...skid, iasKts: 55, betaDeg: 0 }; // 35° bank: stall 53.0 kt, + 5 = 58.0
    const st = createOvershoot();
    expect(overshootStep(st, slow, 0.05)).toBe('osSlow');
    expect(run(st, { ...skid, betaDeg: 0 }, OS_SHOW_S + 0.2)).toBeNull();
    expect(overshootStep(st, slow, 0.05)).toBe('osSlow');
    // Wings level (bank under 15°), the same speed: no longer in the turn.
    expect(run(createOvershoot(), { ...slow, bankDeg: -10 }, 2)).toBeNull();
    // Fast enough for the bank: nothing.
    expect(run(createOvershoot(), { ...slow, iasKts: 62 }, 2)).toBeNull();
  });
  it('with no engine (dead stick, power-off 180, engine out) it never says go around', () => {
    expect(overshootStep(createOvershoot(), { ...skid, iasKts: 55, noPower: true }, 0.05)).toBe('osSlowGlide');
  });
  it('a normal turn to base or final (left traffic, still left of the line, banked left) is not an overshoot, skid or not', () => {
    // Downwind to base: west of the centreline, heading south, turning left; base to final: west, heading east, turning left.
    expect(run(createOvershoot(), { ...skid, crossM: -800, distM: 300, iasKts: 55 }, 5)).toBeNull();
    expect(run(createOvershoot(), { ...skid, crossM: -300, iasKts: 55 }, 5)).toBeNull();
    // Right traffic mirrored: east of the line, banked right.
    expect(run(createOvershoot(), { ...skid, crossM: 300, bankDeg: 35, betaDeg: -5, iasKts: 55 }, 5)).toBeNull();
  });
  it('above 1,000 ft, for the 737/F-16 and for Kid: never a line', () => {
    expect(run(createOvershoot(), { ...skid, aglFt: 1200, iasKts: 50 }, 5)).toBeNull();
    expect(run(createOvershoot(), { ...skid, c172: false, iasKts: 50 }, 5)).toBeNull();
    expect(run(createOvershoot(), { ...skid, kid: true, iasKts: 50 }, 5)).toBeNull();
  });
});

describe('the landing coach says them', () => {
  it('stepCoach puts the overshoot over a final\'s PAPI words and a drill\'s (s.ds) at once', () => {
    let c = createCoach();
    for (let t = 0; t < 1.2; t += 0.05) c = stepCoach(c, { ...skid, ds: 'ptFinal' }, 0.05);
    expect(c.prompt).toBe('osSkid');
    expect(coachText('osSkid')).toBe(OS_TEXT.osSkid);
    expect(COACH_PROMPTS.osSkid).toMatch(/ease off the rudder, don't skid/i);
    expect(coachText('osSlow')).toMatch(/too slow: lower the nose, roll level, go around/i);
    expect(coachText('osSlowGlide')).not.toMatch(/go around/i);
    expect(RANK.osSlow).toBeGreaterThan(RANK.osSkid);
    // The slow line interrupts the skid line.
    c = stepCoach(c, { ...skid, iasKts: 55 }, 0.05);
    expect(c.prompt).toBe('osSlow');
  });
  it('a new flight\'s coach re-arms the line (createCoach clears os)', () => {
    let c = createCoach();
    for (let t = 0; t < 1.2; t += 0.05) c = stepCoach(c, skid, 0.05);
    expect(c.os.said).toBe(true);
    Object.assign(c, createCoach()); // main.js loadScenario
    expect(c.os).toBeNull();
  });
});
