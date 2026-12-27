// Flight test card: the standard-rate turn (validator, 2026-12-19).
//
// Source: the AIM Pilot/Controller Glossary, "Standard Rate Turn": a turn of 3 degrees per second
// (a 360° turn in 2 minutes), the rate every turn coordinator's index marks. The bank that gives it is
// the handbook's tan(bank) = rate × TAS / g (FAA-H-8083-25B ch. 5, the 1091·tan(bank)/V rule), so the
// card flies the bank that THIS airframe's own true airspeed asks for, then measures the rate the game
// reports and the time for a full circle. levelTurn (harness.js) holds the ball centred and the height.
// What it catches that the 30° and 45° turn cards do not: a card at a round 30° or 45° bank cannot see a rate error
// at the shallow banks pilots fly on instruments (a TAS or heading-unwrap slip shows most at 15-25°).
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { DEG_TO_RAD, M_TO_FT } from '../../src/constants.js';
import { levelTurn } from './harness.js';

const c172 = AIRCRAFT_DATABASE.c172, b738 = AIRCRAFT_DATABASE.b738;
const STD_RATE = 3; // °/s, AIM P/CG
const G = 9.80665, KT = 0.514444;

// Fly once to learn the true airspeed at this IAS and height, then fly the bank standard rate needs.
function standardRate(spec, kts, opts) {
  const probe = levelTurn(spec, 20, kts, opts);
  const bank = Math.atan((STD_RATE * DEG_TO_RAD * probe.tasKts * KT) / G) / DEG_TO_RAD;
  const r = levelTurn(spec, bank, kts, opts);
  console.log(`[standard rate ${spec.name ?? ''}] ${kts} KIAS: bank ${bank.toFixed(1)}° (TAS ${probe.tasKts.toFixed(0)} kt) -> ${r.rateDegS.toFixed(2)}°/s, `
    + `circle ${(360 / r.rateDegS).toFixed(0)} s, ball ${r.ballG.toFixed(4)} g`);
  return { bank, r };
}

describe('standard-rate turn, AIM P/CG: 3°/s, a full circle in 2 minutes (validator)', () => {
  it('C172S, 90 KIAS, 5,000 ft: the bank its TAS asks for (15-17°) turns 3°/s within 5%, a circle in 114-126 s', () => {
    const { bank, r } = standardRate(c172, 90, { altM: 5000 / M_TO_FT });
    expect(bank).toBeGreaterThan(14); // the IFR rule of thumb, ~15% of TAS
    expect(bank).toBeLessThan(18);
    expect(Math.abs(r.ballG)).toBeLessThan(0.01);
    expect(Math.abs(r.bankDeg - bank)).toBeLessThan(1);
    expect(r.rateDegS).toBeGreaterThan(STD_RATE * 0.95);
    expect(r.rateDegS).toBeLessThan(STD_RATE * 1.05);
    expect(360 / r.rateDegS).toBeGreaterThan(114);
    expect(360 / r.rateDegS).toBeLessThan(126);
  });

  it('737-800, flaps 30, 150 KIAS, 3,000 ft: its standard-rate bank (~22-26°) turns 3°/s within 5%', () => {
    const { bank, r } = standardRate(b738, 150, { altM: 3000 / M_TO_FT, flaps: 3 });
    expect(bank).toBeGreaterThan(20);
    expect(bank).toBeLessThan(27);
    expect(Math.abs(r.ballG)).toBeLessThan(0.01);
    expect(Math.abs(r.bankDeg - bank)).toBeLessThan(1);
    expect(r.rateDegS).toBeGreaterThan(STD_RATE * 0.95);
    expect(r.rateDegS).toBeLessThan(STD_RATE * 1.05);
  });

  // Added 2026-12-23: same AIM definition, third airframe (the F-16 is the only one with a
  // jet at 300+ kt, where a TAS or heading-unwrap slip would show as a rate error well beyond the 5% band).
  it('F-16C, 300 KIAS, 10,000 ft: its standard-rate bank (~44°, tan(bank) = rate × TAS / g) turns 3°/s within 5%', () => {
    const { bank, r } = standardRate(AIRCRAFT_DATABASE.f16, 300, { altM: 10000 / M_TO_FT, throttle: 0.8 });
    expect(bank).toBeGreaterThan(40);
    expect(bank).toBeLessThan(48);
    expect(Math.abs(r.ballG)).toBeLessThan(0.02);
    expect(Math.abs(r.bankDeg - bank)).toBeLessThan(2);
    expect(r.rateDegS).toBeGreaterThan(STD_RATE * 0.95);
    expect(r.rateDegS).toBeLessThan(STD_RATE * 1.05);
  });
});
