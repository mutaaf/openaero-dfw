// Flight test cards: the speed placards the game warns against (validator, 2026-12-17).
//
// Sources, each a published document, not a crew study card:
//   Cessna 172S POH (Section 2, Airspeed Limitations): VNE 163 KIAS "never exceed"; VFE 110 KIAS
//     (flaps up to 10°) and 85 KIAS (10° to 30°); VNO 129 KIAS is the top of the green arc (Section 2,
//     airspeed indicator markings: green arc 48-129, white arc 40-85, yellow arc 129-163, red line 163).
//   FAA TCDS A16WE (Boeing 737-800): VMO 340 KCAS, MMO 0.82 (the value src/aircraft.js already cites).
// The 737's flap placards (5 250 ... 40 162) are NOT carded: the repo records them as crew study
// values with no public Boeing FCOM, so there is no published reference to hold them to.
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { speedLimitKts, overspeedStep, OVERSPEED_REARM_KTS } from '../../src/aero.js';

const c172 = AIRCRAFT_DATABASE.c172, b738 = AIRCRAFT_DATABASE.b738;

describe('C172S speed placards vs the POH, Section 2', () => {
  it('VNE is 163 KIAS flaps up', () => {
    expect(speedLimitKts(c172, 0)).toBe(163);
  });
  it('VFE is 110 KIAS to flaps 10 and 85 KIAS from 10° to 30° (a flap in transit past 10 is under the 85)', () => {
    expect(speedLimitKts(c172, 10)).toBe(110);
    expect(speedLimitKts(c172, 20)).toBe(85);
    expect(speedLimitKts(c172, 30)).toBe(85);
  });
  it('flaps between 0 and 10 are under the 110 placard, and none ever exceeds VNE', () => {
    for (let f = 0; f <= 30; f += 0.5) expect(speedLimitKts(c172, f)).toBeLessThanOrEqual(163);
    expect(speedLimitKts(c172, 5)).toBe(110);
  });
  it('the limit never rises as the flaps go down (a placard only gets tighter)', () => {
    let prev = Infinity;
    for (let f = 0; f <= 30; f += 0.5) { const l = speedLimitKts(c172, f); expect(l).toBeLessThanOrEqual(prev); prev = l; }
  });
  it('the approach speed the game teaches (Vref 62) and the climb speed (Vy 74) sit inside the white and green arcs', () => {
    expect(c172.vrefKts).toBeLessThan(speedLimitKts(c172, 30) + 1);
    expect(c172.vyKts).toBeLessThan(129);
    expect(c172.vGlideKts).toBeLessThan(129);
  });
  it('the overspeed call latches once: on above the limit, held until 3 kt below it', () => {
    expect(OVERSPEED_REARM_KTS).toBe(3);
    expect(overspeedStep(false, 163.5, 163)).toBe(true);
    expect(overspeedStep(false, 162.9, 163)).toBe(false);
    expect(overspeedStep(true, 161, 163)).toBe(true);
    expect(overspeedStep(true, 159.9, 163)).toBe(false);
  });
});

describe('737-800 VMO vs FAA TCDS A16WE', () => {
  it('VMO is 340 KCAS flaps up', () => {
    expect(speedLimitKts(b738, 0)).toBe(340);
  });
  it('the flap placards never exceed VMO and fall as the flaps go down', () => {
    let prev = Infinity;
    for (let f = 0; f <= 40; f += 1) { const l = speedLimitKts(b738, f); expect(l).toBeLessThanOrEqual(340); expect(l).toBeLessThanOrEqual(prev); prev = l; }
  });
});
