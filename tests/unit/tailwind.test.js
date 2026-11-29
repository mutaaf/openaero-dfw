// Tailwind landing lesson (ticket 0232, src/shortField.js with a tailwind): the scenario air, the stretched zone and
// roll reference, the go-around call and the card. The flown lesson is tests/flight/tailwind.test.js.
import { describe, it, expect } from 'vitest';
import {
  createShortField, shortFieldStep, shortFieldPrompt, shortFieldResult, pohRollFt, headwindKts, tailFactor, longM,
  tailwindWx, TAILWIND_KEY, TAIL_KTS, LONG_M, POH_AIR_FT, GA_S, GA_FLOOR_FT, GA_TOP_FT, SAY_S, DONE_NOTE, TAIL_NOTE, SF_TEXT,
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

describe('the go-around call (AFH ch. 9: a landing past the touchdown zone is a go-around)', () => {
  it('on the PAPI\'s 3° path (heading ~300 m in) there is no call; the briefing names the tailwind first', () => {
    const sf = descend(createShortField(END, true));
    expect(sf.predM).toBeGreaterThan(250);
    expect(sf.predM).toBeLessThan(longM(sf.headKts));
    expect(sf.goAround).toBe(false);
    const sf2 = createShortField(END, true);
    shortFieldStep(sf2, air(-3000, 700), 1 / 30);
    expect(shortFieldPrompt(sf2, { aglFt: 700, kid: false, throttle: 0.4 }, { distM: 3000 })).toBe('twBrief');
    expect(coachText('twBrief')).toMatch(/Tailwind/);
    sf2.t = sf2.readyT + SAY_S + 1;
    expect(shortFieldPrompt(sf2, { aglFt: 600, kid: false, throttle: 0.4 }, { distM: 3000 })).toBeNull(); // not sfTail again
  });
  it('high on a path to 700 m in (past the 457 m stretched line): "go around" after GA_S, not before', () => {
    const sf = createShortField(END, true);
    shortFieldStep(sf, air(-2000, 700), 1 / 30); // the briefing's start
    const dt = 1 / 30;
    let firstT = null;
    const tan = Math.tan(3 * Math.PI / 180);
    for (let ft = 450; ft > 100; ft -= 71 * FPM_PER_KT * tan / 60 * dt) {
      shortFieldStep(sf, air(700 - ft * FT_TO_M / tan, ft), dt);
      if (sf.goAround && firstT === null) firstT = sf.t;
    }
    expect(longM(sf.headKts)).toBeCloseTo(1500 * FT_TO_M, 3);
    expect(sf.predM).toBeCloseTo(700, -1);
    expect(firstT).not.toBeNull();
    expect(firstT - sf.readyT).toBeGreaterThanOrEqual(GA_S);
    sf.t = sf.readyT + 3 * SAY_S;
    expect(shortFieldPrompt(sf, { aglFt: 100, kid: false, throttle: 0.3 }, { distM: 100 })).toBe('twGoAround');
    expect(coachText('twGoAround')).toMatch(/go around/i);
    expect(RANK.twGoAround).toBeGreaterThanOrEqual(RANK.flare);
  });
  it('a level-off below GA_TOP_FT goes long too, after GA_S; above it the PAPI\'s "high" has the room, so no call', () => {
    expect(GA_TOP_FT).toBe(300);
    const sf = createShortField(END, true);
    for (let t = 0; t < 3; t += 1 / 30) shortFieldStep(sf, air(-1500, 400, { gammaDeg: -0.0001 }), 1 / 30);
    expect(sf.goAround).toBe(false);
    for (let t = 0; t < 1; t += 1 / 30) shortFieldStep(sf, air(-900, 250, { gammaDeg: -0.0001 }), 1 / 30);
    expect(sf.goAround).toBe(false);
    for (let t = 0; t < 1; t += 1 / 30) shortFieldStep(sf, air(-900, 250, { gammaDeg: -0.0001 }), 1 / 30);
    expect(sf.goAround).toBe(true);
  });
  it('still flying past the stretched line in the flare: the call, under GA_FLOOR_FT too; Kid hears none', () => {
    const sf = createShortField(END, true);
    shortFieldStep(sf, air(-2000, 450), 1 / 30);
    shortFieldStep(sf, air(longM(-10) + 5, 6, { gammaDeg: 0.3 }), 1 / 30);
    expect(GA_FLOOR_FT).toBeGreaterThan(6);
    expect(sf.goAround).toBe(true);
    sf.t = sf.readyT + 3 * SAY_S;
    expect(shortFieldPrompt(sf, { aglFt: 6, kid: false, throttle: 0 }, { distM: -500 })).toBe('twGoAround');
    expect(shortFieldPrompt(sf, { aglFt: 6, kid: true, throttle: 0 }, { distM: -500 })).toBeNull();
  });
  it('climbing away (the go-around flown) silences it; back past 600 ft the next approach is its own', () => {
    const sf = createShortField(END, true);
    shortFieldStep(sf, air(-2000, 450), 1 / 30);
    shortFieldStep(sf, air(longM(-10) + 5, 6, { gammaDeg: 0.3 }), 1 / 30);
    expect(sf.goAround).toBe(true);
    shortFieldStep(sf, air(longM(-10) + 20, 20, { gammaDeg: -4 }), 1 / 30);
    expect(sf.goAround).toBe(false);
    for (let ft = 20; ft < 650; ft += 5) shortFieldStep(sf, air(longM(-10) + 20 + ft, ft, { gammaDeg: -4 }), 1 / 30);
    expect(sf.below500).toBe(false);
    expect(sf.tdM).toBeNull();
  });
  it('the plain short-field lesson keeps its words (no tailwind call)', () => {
    const sf = createShortField(END);
    shortFieldStep(sf, air(-2000, 450, { wx: null }), 1 / 30);
    shortFieldStep(sf, air(LONG_M + 5, 6, { gammaDeg: 0.3, wx: null }), 1 / 30);
    sf.t = sf.readyT + 3 * SAY_S;
    expect(shortFieldPrompt(sf, { aglFt: 6, kid: false, throttle: 0 }, { distM: -500 })).toBeNull();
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
    expect(r.factors.find((f) => f.key === 'roll').value).toMatch(/50% longer for the tailwind/);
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
