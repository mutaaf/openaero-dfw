// Tailwind landing lesson (ticket 0232, src/shortField.js with a tailwind): the scenario air, the stretched zone and
// roll reference, the go-around call and the card. The flown lesson is tests/flight/tailwind.test.js.
import { describe, it, expect } from 'vitest';
import {
  createShortField, shortFieldStep, shortFieldPrompt, shortFieldResult, pohRollFt, headwindKts, tailFactor, longM,
  tailwindWx, TAILWIND_KEY, TAIL_KTS, LONG_M, POH_AIR_FT, GA_S, GA_TOP_FT, GA_DECIDE_FT, GA_DONE_FT, GA_SAY_DONE_S, SAY_S, DONE_NOTE, TAIL_NOTE, SF_TEXT,
} from '../../src/shortField.js';
import { gradeLanding } from '../../src/landing.js';
import { coachText, RANK } from '../../src/coach.js';
import { runwayEnd } from '../../src/airports.js';
import { missionByKey, groupMissions, MISSIONS } from '../../src/missions.js';
import { FT_TO_M, M_TO_FT } from '../../src/constants.js';

const END = runwayEnd('KADS', '16');
const FPM_PER_KT = 6076.12 / 60;

// One airborne frame at a height on a straight descent at `gammaDeg` over the ground, `alongM` past the threshold.
const air = (alongM, aglFt, { gammaDeg = 3, gsKts = 71, wx = tailwindWx(END) } = {}) => ({
  alongM, crossM: 0, aglFt, vsFpm: -gsKts * FPM_PER_KT * Math.tan(gammaDeg * Math.PI / 180), iasKts: 61, flapsFull: true,
  onGround: false, gsKts, braking: false, wx,
});
// Fly a straight descent from 600 ft to `toFt` on `gammaDeg`, aimed to reach the runway `aimM` past the threshold.
function descend(sf, { gammaDeg = 3, aimM = 300, toFt = 40, dt = 1 / 30, wx = tailwindWx(END) } = {}) {
  const tan = Math.tan(gammaDeg * Math.PI / 180);
  for (let ft = 600; ft > toFt; ft -= 71 * FPM_PER_KT * tan / 60 * dt) {
    shortFieldStep(sf, air(aimM - ft * FT_TO_M / tan, ft, { gammaDeg, wx }), dt);
  }
  return sf;
}

describe('the scenario air (0232)', () => {
  it('blows TAIL_KTS from behind 16: a tailwind of 10 kt along it, under 1 kt across, a scenario not "live"', () => {
    const wx = tailwindWx(END);
    expect(TAIL_KTS).toBe(10);
    expect(headwindKts(wx, END.hdgT)).toBeCloseTo(-10, 0);
    expect(headwindKts(wx, END.hdgT)).toBeLessThan(-9.9);
    expect(Math.abs(wx.windKts * Math.sin((wx.windDirDeg - END.hdgT) * Math.PI / 180))).toBeLessThan(1);
    expect(wx.live).toBe(false);
    expect(wx.scripted).toBe(true);
    expect(wx.raw).toMatch(/^SCENARIO KADS 3\d0(10)KT/);
    expect(wx.gustKts).toBe(wx.windKts); // no gust: the band's top stays 71
  });
  it('the lesson carries it; the plain short-field lesson does not (main.js currentWeather falls back to the METAR)', () => {
    expect(createShortField(END, true).wx).toEqual(tailwindWx(END));
    expect(createShortField(END).wx).toBeNull();
  });
  it('the mission: the Drills group, the short-field lesson flagged tailwind, the Cessna on a 3 NM final to KADS 16', () => {
    const m = missionByKey(TAILWIND_KEY);
    expect(m).toMatchObject({ kind: 'final', airport: 'KADS', rwy: '16', distNm: 3, aircraft: 'c172', shortField: true, tailwind: true, group: 'drills' });
    expect(groupMissions(MISSIONS).find((g) => g.id === 'drills').missions).toContain(m);
    expect(missionByKey('kads_16_short_field').tailwind).toBeUndefined();
  });
});

describe('the stretched zone and the roll reference (Fig. 5-11 note 2: +10% per 2 kt of tailwind, up to 10 kt)', () => {
  it.each([[0, 1, 588], [6, 1.3, 588 * 1.3], [10, 1.5, 588 * 1.5]])('%i kt behind: x%f, Addison 15 °C roll ~%i ft', (kts, k, roll) => {
    expect(tailFactor(-kts)).toBeCloseTo(k, 6);
    expect(longM(-kts)).toBeCloseTo(LONG_M * k, 6);
    expect(pohRollFt(END.elevFt, 29.92, 15, -kts)).toBeCloseTo(roll, -1);
  });
  it('the scenario day (18 °C, 30.00) at Addison with the tailwind: 1.5x its calm roll', () => {
    const wx = tailwindWx(END);
    const tail = pohRollFt(END.elevFt, wx.altimInHg, wx.tempC, headwindKts(wx, END.hdgT));
    expect(tail / pohRollFt(END.elevFt, wx.altimInHg, wx.tempC, 0)).toBeCloseTo(1.5, 2);
  });
});

describe('the long landing and the go-around (AFH ch. 9: a landing past the touchdown zone is a go-around; POH Section 4 balked landing)', () => {
  const coach = (sf, aglFt, { throttle = 0.3, flapsLanding = true, kid = false, distM = 500 } = {}) => shortFieldPrompt(sf, { aglFt, kid, throttle, flapsLanding }, { distM });
  // Steps down a straight 3° descent aimed `aimM` past the threshold, with a pitch wobble of `wobbleDeg` (a steady hand's)
  // on the sink rate: the call reads the position, so the wobble must not matter.
  function fly(sf, { aimM = 305, fromFt = 600, toFt = 40, wobbleDeg = 0, dt = 1 / 30, onStep = null } = {}) {
    const tan = Math.tan(3 * Math.PI / 180);
    let t = 0;
    for (let ft = fromFt; ft > toFt; ft -= 71 * FPM_PER_KT * tan / 60 * dt) {
      t += dt;
      shortFieldStep(sf, air(aimM - ft * FT_TO_M / tan, ft, { gammaDeg: 3 + wobbleDeg * Math.sin(t * 2 * Math.PI / 8) }), dt);
      onStep?.(ft);
    }
    return sf;
  }
  it('the briefing names the tailwind first, and only once', () => {
    const sf = createShortField(END, true);
    shortFieldStep(sf, air(-3000, 700), 1 / 30);
    expect(coach(sf, 700)).toBe('twBrief');
    expect(coachText('twBrief')).toMatch(/Tailwind/);
    sf.t = sf.readyT + SAY_S + 1;
    expect(coach(sf, 600)).toBeNull(); // not sfTail again
  });
  it('on the PAPI\'s path (to its 305 m aim point) with a ±0.5° pitch wobble: no warning, no call (first-timer panel: five calls before)', () => {
    const said = new Set();
    const sf = createShortField(END, true);
    fly(sf, { wobbleDeg: 0.5, onStep: (ft) => said.add(coach(sf, ft)) });
    expect(sf.ga).toBeNull();
    expect([...said].filter((k) => k?.startsWith('tw') && k !== 'twBrief')).toEqual([]);
  });
  it('heading for 700 m (past the 457 m stretched line): "you will land long" from 300 ft, the go-around at GA_DECIDE_FT, not before', () => {
    const sf = createShortField(END, true);
    let warnFt = null, gaFt = null;
    fly(sf, { aimM: 700, toFt: 60, onStep: (ft) => {
      const k = coach(sf, ft);
      if (k === 'twLong' && warnFt === null) warnFt = ft;
      if (k === 'twGaPower' && gaFt === null) gaFt = ft;
    } });
    expect(longM(sf.headKts)).toBeCloseTo(1500 * FT_TO_M, 3);
    expect(warnFt).toBeLessThanOrEqual(GA_TOP_FT);
    expect(warnFt).toBeGreaterThan(GA_TOP_FT - 15); // after GA_S
    expect(gaFt).toBeLessThanOrEqual(GA_DECIDE_FT);
    expect(gaFt).toBeGreaterThan(GA_DECIDE_FT - 5);
    expect(sf.ga).toBe('go');
    expect(coachText('twLong')).toMatch(/land long/);
  });
  it('the go-around is coached step by step (power, flaps to 20, climb at 60), touch words too, and mutes the landing coach', () => {
    const sf = createShortField(END, true);
    fly(sf, { aimM: 700, toFt: 100 });
    expect(sf.ga).toBe('go');
    expect(coach(sf, 100, { throttle: 0.2 })).toBe('twGaPower');
    expect(coach(sf, 20, { throttle: 0.2 })).toBe('twGaPower'); // under 30 ft too: over the flare's words
    expect(coach(sf, 100, { throttle: 1 })).toBe('twGaFlaps');
    expect(coach(sf, 100, { throttle: 1, flapsLanding: false })).toBe('twGaClimb');
    expect(coachText('twGaPower')).toMatch(/Full power \(hold Shift\)/);
    expect(coachText('twGaPower', { touch: true })).toMatch(/Slide the throttle to the top/);
    expect(coachText('twGaFlaps')).toMatch(/20°: press F once/);
    expect(coachText('twGaFlaps', { touch: true })).toMatch(/tap FLAPS once/);
    expect(coachText('twGaClimb')).toMatch(/60 knots/);
    for (const k of ['twGaPower', 'twGaFlaps', 'twGaClimb']) expect(RANK[k]).toBeGreaterThan(RANK.flare);
    // A climb doesn't end it (no "idle", no "nose down" while it climbs): only GA_DONE_FT does, then "good call".
    for (let ft = 100; ft < GA_DONE_FT; ft += 2) shortFieldStep(sf, { ...air(-200, ft, { gammaDeg: -5 }) }, 1 / 30);
    expect(sf.ga).toBe('go');
    shortFieldStep(sf, air(-100, GA_DONE_FT + 1, { gammaDeg: -5 }), 1 / 30);
    expect(sf.ga).toBe('done');
    expect(coach(sf, GA_DONE_FT + 1, { throttle: 1, flapsLanding: false })).toBe('twGaDone');
    expect(coachText('twGaDone')).toMatch(/good call.*RESET/);
    sf.t = sf.gaT + GA_SAY_DONE_S + 0.1;
    expect(coach(sf, 700, { throttle: 1, flapsLanding: false })).toBeNull();
    // Back past 600 ft: the next approach is its own (and can be called again).
    for (let ft = GA_DONE_FT; ft < 650; ft += 5) shortFieldStep(sf, air(0, ft, { gammaDeg: -5 }), 1 / 30);
    expect(sf.ga).toBeNull();
    expect(sf.below500).toBe(false);
  });
  it('still flying past the stretched line (a float): the go-around at once, whatever the height; Kid hears none', () => {
    const sf = createShortField(END, true);
    shortFieldStep(sf, air(-2000, 450), 1 / 30);
    shortFieldStep(sf, air(longM(-10) + 5, 8, { gammaDeg: 0.3 }), 1 / 30);
    expect(sf.ga).toBe('go');
    expect(coach(sf, 8, { throttle: 0 })).toBe('twGaPower');
    sf.t = sf.readyT + SAY_S + 1; // past Kid's own briefing
    expect(coach(sf, 8, { throttle: 0, kid: true })).toBeNull();
  });
  it('idle over the fence is before the threshold only (first-timer panel: it said idle past it, in a float)', () => {
    const sf = createShortField(END);
    shortFieldStep(sf, air(-2000, 450, { wx: null }), 1 / 30);
    sf.t = sf.readyT + 3 * SAY_S;
    expect(coach(sf, 60, { throttle: 0.3, distM: 30 })).toBe('sfIdle');
    expect(coach(sf, 60, { throttle: 0.3, distM: -30 })).toBeNull();
  });
  it('the plain short-field lesson has no long-landing words', () => {
    const sf = createShortField(END);
    shortFieldStep(sf, air(-2000, 450, { wx: null }), 1 / 30);
    shortFieldStep(sf, air(LONG_M + 5, 8, { gammaDeg: 0.3, wx: null }), 1 / 30);
    sf.t = sf.readyT + 3 * SAY_S;
    expect(sf.ga).toBeNull();
    expect(coach(sf, 8, { throttle: 0, distM: -500 })).toBeNull();
    expect(SF_TEXT.sfBrief).toMatch(/Short field/);
  });
});

describe('the card', () => {
  const land = (tdM, rollFt) => {
    const sf = createShortField(END, true);
    descend(sf, { toFt: 51 });
    shortFieldStep(sf, { ...air(tdM, 0), onGround: true, iasKts: 50, gsKts: 60 }, 1 / 30);
    shortFieldStep(sf, { ...air(tdM + 1, 0), onGround: true, iasKts: 48, gsKts: 58, braking: true }, 0.3);
    shortFieldStep(sf, { ...air(tdM + rollFt * FT_TO_M, 0), onGround: true, iasKts: 0, gsKts: 1, braking: true }, 1 / 30);
    const g = gradeLanding({ vsFpm: -150, crossM: 0, pastThresholdM: tdM, runwayLengthM: END.lengthM - END.displacedM, runwayWidthM: END.widthM, pitchDeg: 5, bankDeg: 0, iasKts: 50, vrefKts: 62 });
    const wx = tailwindWx(END);
    return { sf, r: shortFieldResult(g, sf, pohRollFt(END.elevFt, wx.altimInHg, wx.tempC, headwindKts(wx, END.hdgT))) };
  };
  it('a touchdown 1,200 ft in (past 1,000, inside the stretched 1,500) is full zone marks and no float cap; the roll row names the tailwind', () => {
    const { sf, r } = land(1200 * FT_TO_M, 850);
    expect(sf.headKts).toBeLessThan(-9.9);
    expect(r.factors.find((f) => f.key === 'zone').score).toBe(100);
    expect(r.reason ?? '').not.toMatch(/Floated/);
    expect(r.factors.find((f) => f.key === 'roll').value).toMatch(/handbook [\d,]+: \+50% for 10 kt behind, note 2/);
    expect(r.note).toBe(TAIL_NOTE);
    expect(r.note).not.toBe(DONE_NOTE);
    expect(r.zoneM[1]).toBeCloseTo(longM(-10), 6);
    expect(r.zoneM[0]).toBeCloseTo((POH_AIR_FT - 400) * FT_TO_M * 1.5, 6);
  });
  it('past the stretched line is the float cap, which says it was stretched for the tailwind', () => {
    const { r } = land(1700 * FT_TO_M, 850);
    expect(r.reason).toMatch(/1,500 ft \(1,000 stretched for the tailwind/);
    expect(r.score).toBeLessThanOrEqual(69);
    expect((r.rollFt)).toBeCloseTo(850, -1);
    expect(r.pohFt * M_TO_FT * FT_TO_M).toBeGreaterThan(850);
  });
});
