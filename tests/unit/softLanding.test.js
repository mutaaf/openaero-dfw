// Soft-field landing lesson (ticket 0256, src/softLanding.js): the mission, the grader's pure parts (the nose wheel's time and
// speed, the nose-first and dropped caps, the brake rule, the power in the level-off, the band), the coach's words, driven with
// synthetic traces. The flown lesson is tests/flight/softLanding.test.js.
import { describe, it, expect } from 'vitest';
import {
  SOFT_LANDING_KEY, SURFACE_MU, APPROACH_KTS, FULL_FLAPS, STALL_KTS, BRAKE_PRESS, NOSE_DROP_DPS, NOSE_FULL_KTS, LOWER_KTS, FLARE_FT, HOLD_FT, CAP_B, CAP_C,
  DONE_NOTE, DONE_NOTE_KID, SAY_S, SL_TEXT, createSoftLanding, softLandingStep, softLandingPrompt, softLandingRollPrompt, softLandingResult, kidNosePitchDeg, KID_PITCH_DEG, KID_DOWN_KTS,
} from '../../src/softLanding.js';
import { SURFACE_MU as SOFT_FIELD_MU } from '../../src/softField.js';
import { FULL_FLAPS as SF_FULL_FLAPS, STALL_KTS as SF_STALL_KTS, APPROACH_KTS as SF_APPROACH_KTS } from '../../src/shortField.js';
import { gradeLanding } from '../../src/landing.js';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { coachText, coachTarget, RANK } from '../../src/coach.js';
import { landingTip } from '../../src/landingTip.js';
import { runwayEnd } from '../../src/airports.js';
import { MISSIONS, missionByKey, groupMissions } from '../../src/missions.js';
import { M_TO_FT } from '../../src/constants.js';

const END = runwayEnd('KADS', '16');
const FT = 1 / M_TO_FT;
const c172 = AIRCRAFT_DATABASE.c172;
// The approach from 900 ft at kts, a level-off at the throttle `power` held under FLARE_FT, the touchdown at tdKts (the nose
// wheel with it if noseFirst), then a roll from tdKts to a stop over 20 s with the nose wheel down at noseKts (null: never),
// pitching down at noseDps, the brakes at brake (0..1).
function flown({ pitch = 8, kts = 61, power = 0.2, tdKts = 54, noseFirst = false, noseKts = 32, noseDps = 7, brake = 0, off = false } = {}) {
  const sl = createSoftLanding(END), dt = 1 / 30;
  const s = { alongM: -6000, crossM: 0, aglFt: 900, vsFpm: -330, iasKts: kts, onGround: false, gsKts: kts, throttle: 0.4, noseOn: false, pitchDeg: pitch, pitchRateDps: 0, brakePress: 0, wx: null };
  for (let ft = 900; ft > 0; ft -= 10 * dt) {
    s.aglFt = ft; s.alongM = 300 - ft / Math.tan(3 * Math.PI / 180) * FT;
    if (ft < FLARE_FT) s.throttle = power;
    softLandingStep(sl, s, dt);
  }
  Object.assign(s, { onGround: true, aglFt: 0, alongM: 400, iasKts: tdKts, gsKts: tdKts, noseOn: noseFirst, pitchRateDps: noseFirst ? -noseDps : 0 });
  softLandingStep(sl, s, dt);
  for (let t = 0; t < 40 && !sl.stopped; t += dt) {
    s.gsKts = Math.max(0, tdKts * (1 - t / 20));
    s.alongM = off ? 400 + t * 40 : 400 + 500 * Math.min(1, t / 20);
    if (off) { s.gsKts = 40; s.crossM = t > 3 ? 40 : 0; }
    s.noseOn = noseFirst || (noseKts !== null && s.gsKts <= noseKts);
    s.pitchRateDps = s.noseOn ? -noseDps : 0;
    s.brakePress = brake;
    softLandingStep(sl, s, dt);
  }
  return sl;
}
const grade = (extra = {}) => gradeLanding({ vsFpm: -60, crossM: 0.5, pastThresholdM: 400, runwayLengthM: END.lengthM - END.displacedM,
  runwayWidthM: END.widthM, pitchDeg: 8, bankDeg: 0, iasKts: 54, vrefKts: c172.vrefKts, ...extra });

describe('the mission', () => {
  it('a Cessna 2 NM final to Addison 16 at the POH\'s short-field 61 KIAS with flaps 30, in the Drills group', () => {
    const m = missionByKey(SOFT_LANDING_KEY);
    expect(m).toMatchObject({ kind: 'final', airport: 'KADS', rwy: '16', distNm: 2, aircraft: 'c172', kias: APPROACH_KTS, flaps: FULL_FLAPS, softLanding: true, group: 'drills' });
    expect(groupMissions(MISSIONS).find((g) => g.id === 'drills')?.missions.map((x) => x.key)).toContain(SOFT_LANDING_KEY);
    expect(c172.flapDetentsDeg[FULL_FLAPS]).toBe(30);
    expect(m.blurb).toMatch(/game surface/);
  });
  it('shares the soft-field takeoff\'s surface and the short-field lesson\'s speed, flaps and stall (inlined, so no chunk loads another)', () => {
    expect(SURFACE_MU).toBe(SOFT_FIELD_MU);
    expect(FULL_FLAPS).toBe(SF_FULL_FLAPS);
    expect(STALL_KTS).toBe(SF_STALL_KTS);
    expect(APPROACH_KTS).toBe(SF_APPROACH_KTS);
  });
});

describe('the grade', () => {
  it('the technique: S or A with the done note, the lesson\'s rows first and its own tip (none)', () => {
    const r = softLandingResult(grade(), flown());
    expect(['S', 'A']).toContain(r.grade);
    expect(r.factors.slice(0, 4).map((f) => f.key)).toEqual(['speed', 'nose', 'power', 'brakes']);
    expect(r.factors.find((f) => f.key === 'nose').value).toMatch(/held up \d+\.\d s, down at 32 kt/);
    expect(r.note).toBe(DONE_NOTE);
    expect(r.softLanding).toBe(true);
    expect(landingTip(r)).toBeNull();
  });
  it('the nose wheel: full marks down at NOSE_FULL_KTS or slower, fewer the faster it came down', () => {
    const at = (k) => softLandingResult(grade(), flown({ noseKts: k })).factors.find((f) => f.key === 'nose').score;
    expect(at(NOSE_FULL_KTS)).toBe(100);
    expect(at(45)).toBeLessThan(100);
    expect(at(52)).toBeLessThan(at(45));
    const r = softLandingResult(grade(), flown({ noseKts: 52 }));
    expect(r.tip).toMatch(/Keep the stick back after touchdown \(the nose came down at 52 kt\)/);
    expect(landingTip(r)).toBe(r.tip);
  });
  it('the nose wheel with the mains, or dropped faster than NOSE_DROP_DPS: best grade C', () => {
    const first = softLandingResult(grade(), flown({ noseFirst: true }));
    expect(first.score).toBeLessThanOrEqual(CAP_C);
    expect(first.reason).toMatch(/nose wheel touched with the mains/);
    const drop = softLandingResult(grade(), flown({ noseKts: 36, noseDps: NOSE_DROP_DPS + 5 }));
    expect(drop.score).toBeLessThanOrEqual(CAP_C);
    expect(drop.reason).toMatch(/The nose dropped/);
    expect(softLandingResult(grade(), flown({ noseKts: 36, noseDps: NOSE_DROP_DPS - 5 })).score).toBeGreaterThan(CAP_C);
  });
  it('brakes over BRAKE_PRESS above 10 kt: best grade B; a light touch does not count; Kid\'s are not capped', () => {
    const r = softLandingResult(grade(), flown({ brake: 1 }));
    expect(r.score).toBeLessThanOrEqual(CAP_B);
    expect(r.reason).toMatch(/Brakes on a soft field/);
    expect(r.tip).toMatch(/No brakes on a soft field/);
    expect(softLandingResult(grade(), flown({ brake: BRAKE_PRESS - 0.1 })).factors.find((f) => f.key === 'brakes').value).toBe('not used');
    const kid = softLandingResult(grade(), flown({ brake: 1 }), true);
    expect(kid.reason ?? '').not.toMatch(/Brakes/);
    expect(kid.factors.map((f) => f.key)).not.toContain('brakes');
    // The brakes, not the stick, brought the nose down: the tip names them, and Kid's braked drop is not capped as a drop.
    const braked = flown({ brake: 1, noseKts: 44, noseDps: NOSE_DROP_DPS + 4 });
    expect(softLandingResult(grade(), braked).tip).toMatch(/No brakes on a soft field/);
    expect(softLandingResult(grade(), braked, true).tip).toMatch(/BRAKES pushed the nose down/);
    expect(softLandingResult(grade(), braked, true).reason ?? '').not.toMatch(/dropped/);
  });
  it('idle through the level-off: the power row loses marks and the tip asks for power', () => {
    const r = softLandingResult(grade(), flown({ power: 0 }));
    expect(r.factors.find((f) => f.key === 'power').score).toBeLessThan(100);
    expect(r.tip).toMatch(/little power/);
  });
  it('fast on final: best grade B, the float named; Kid not capped (its autothrottle flies it)', () => {
    const sl = flown({ kts: 76 });
    expect(sl.fastOut).toBe(true);
    const r = softLandingResult(grade(), sl);
    expect(r.score).toBeLessThanOrEqual(CAP_B);
    expect(r.reason).toMatch(/a fast approach floats in the hold-off\. Touched down 1,312 ft past the threshold at 54 kt/);
    expect(softLandingResult(grade(), sl, true).reason).toBeNull();
  });
  it('a touchdown over SLOW_TD_KTS: best grade B and the tip to hold it off longer; the flare row gives the nose-high touchdown full marks', () => {
    const r = softLandingResult(grade({ iasKts: 60 }), flown({ tdKts: 60 }));
    expect(r.score).toBeLessThanOrEqual(CAP_B);
    expect(r.tip).toMatch(/hold it off 1-2 feet/);
    const good = softLandingResult(grade({ pitchDeg: 11 }), flown({ pitch: 11 }));
    expect(good.factors.find((f) => f.key === 'flare').score).toBe(100);
  });
  it('the nose wheel loaded within NOSE_WITH_MAINS_S of the mains counts as with the mains', () => {
    const r = softLandingResult(grade(), flown({ noseKts: 53.9, noseDps: 1 }));
    expect(r.factors.find((f) => f.key === 'nose').value).toBe('down with the mains');
    expect(r.score).toBeLessThanOrEqual(CAP_C);
  });
  it('off the runway rolling: D; a crash stays a crash; Kid\'s note', () => {
    expect(softLandingResult(grade(), flown({ off: true })).grade).toBe('D');
    const crash = { ...grade(), grade: 'CRASH', score: 0 };
    expect(softLandingResult(crash, flown())).toBe(crash);
    expect(softLandingResult(grade(), flown(), true).note).toBe(DONE_NOTE_KID);
  });
});

describe('the coach', () => {
  const air = (over) => { const sl = flown(); Object.assign(sl, { tdM: null, stopped: false, readyT: 0, t: 20 }, over); return sl; };
  it('the briefing, then the level-off\'s words over the landing coach\'s idle and flare', () => {
    expect(softLandingPrompt(air({ t: SAY_S / 2, wheelFt: 300, alongM: -1000 }), { kid: false, throttle: 0.3 })).toBe('slBrief');
    expect(softLandingPrompt(air({ wheelFt: 300, alongM: -1000 }), { kid: false, throttle: 0.3 })).toBeNull();
    expect(softLandingPrompt(air({ wheelFt: 15, alongM: 50 }), { kid: false, throttle: 0 })).toBe('slPower');
    expect(softLandingPrompt(air({ wheelFt: 15, alongM: 50 }), { kid: false, throttle: 0.2 })).toBe('slFlare');
    expect(softLandingPrompt(air({ wheelFt: HOLD_FT - 1, alongM: 80 }), { kid: false, throttle: 0.2 })).toBe('slHold');
    expect(softLandingPrompt(air({ t: 1, wheelFt: 300, alongM: -1000 }), { kid: true, throttle: 0 })).toBe('slKid');
    // coach.js: the drill's key comes before the landing coach's idle (under 30 ft) and flare.
    expect(coachTarget({ aglFt: 20, throttle: 0.2, papiWhite: 2, onGround: false, ds: 'slFlare' })).toBe('slFlare');
    expect(RANK.slPower).toBeGreaterThanOrEqual(RANK.idle);
  });
  it('on the roll: nose up, lower it at the slow end, no brakes, then the landing coach\'s stop', () => {
    const sl = air({ tdM: 400, noseS: null });
    expect(softLandingRollPrompt(sl, { kid: false, gsKts: 50, brakePress: 0 })).toBe('slNoseUp');
    expect(softLandingRollPrompt(sl, { kid: false, gsKts: LOWER_KTS - 1, brakePress: 0 })).toBe('slLower');
    expect(softLandingRollPrompt(sl, { kid: false, gsKts: 50, brakePress: 1 })).toBe('slBrakes');
    expect(softLandingRollPrompt({ ...sl, noseS: 10 }, { kid: false, gsKts: 20, brakePress: 0 })).toBe('slRoll');
    expect(softLandingRollPrompt(sl, { kid: false, gsKts: 1, brakePress: 0 })).toBeNull();
    expect(softLandingRollPrompt(sl, { kid: true, gsKts: 50, brakePress: 0 })).toBe('slKidRoll');
    // The touchdown's frame, before the lesson's step has seen the wheels: still the lesson's words, never "Hold the brakes".
    expect(softLandingRollPrompt({ ...sl, tdM: null }, { kid: false, gsKts: 55, brakePress: 0 })).toBe('slNoseUp');
    expect(softLandingRollPrompt({ ...sl, tdM: null }, { kid: true, gsKts: 55, brakePress: 0 })).toBe('slKidRoll');
    // Kid's guide: the nose held at KID_PITCH_DEG to the slow end, then eased down, not let go; nothing once the wheel is down.
    expect(kidNosePitchDeg(sl, 50)).toBe(KID_PITCH_DEG);
    expect(kidNosePitchDeg(sl, (LOWER_KTS + KID_DOWN_KTS) / 2)).toBeCloseTo(KID_PITCH_DEG / 2);
    expect(kidNosePitchDeg(sl, KID_DOWN_KTS - 1)).toBe(0);
    expect(kidNosePitchDeg({ ...sl, noseS: 5 }, 50)).toBeNull();
    expect(kidNosePitchDeg({ ...sl, tdM: null }, 50)).toBeNull();
  });
  it('every key has words, and the touch ones name the stick and the BRAKES button', () => {
    for (const k of Object.keys(SL_TEXT)) expect(coachText(k)).toBe(SL_TEXT[k]);
    expect(coachText('slNoseUp', { touch: true })).toMatch(/stick up/);
    expect(coachText('slBrakes', { touch: true })).toMatch(/Tap BRAKES to let them off/);
  });
});
