// Flight test cards: the Cessna 172S flown headless (harness.js) against the Pilot's
// Operating Handbook (Cessna 172S POH, Section 5, 2550 lb, sea level ISA unless noted;
// Fig. 5-3 stall speeds, 5-5 short field takeoff (p. 5-14), 5-6 maximum rate of climb, 5-11 short
// field landing (p. 5-23), 3-1 maximum glide). The model has no instrument error, so stall speeds compare with KCAS.
//
// A card the model does not yet meet is a KNOWN GAP: `it.fails` keeps the gate green
// while the gap exists and turns it red the day the model is fixed, so the fixing PR
// must promote the card to `it` (and the gap can never silently come back).
//
// Every card flies twice: flightModel.js (the game's default) and JSBSim (src/fdm/jsbsim.js
// flying our public/jsbsim/ C172, ?fdm=jsbsim in the game). Gaps are per model.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Vector3, Quaternion } from 'three';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { M_TO_FT, KTS_TO_MPS } from '../../src/constants.js';
import { trimThrottle, stepFlightModel } from '../../src/flightModel.js';
import { airAt, tasFromIas } from '../../src/atmosphere.js';
import { stallAoaDeg, stallWarningKts, stallSpeedKts, isStallWarning } from '../../src/aero.js';
import { elevatorForPitch, aileronForBank, trimAoaDeg } from '../../src/autopilot.js';
import { createStallDrill, stallDrillState, gradeStallRecovery, stallResultInput } from '../../src/stallDrill.js';
import { DT, loadFactorMeter, makeBody, noseWheelOn, fly, speedHoldPilot, settle, vsFpm, shortFieldTakeoff, shortFieldLanding, stallInTurn, crosswindTakeoff, crosswindLanding, forwardSlip, attitude, useFdm, steadyRoll } from './harness.js';
import { nodeJsbsim } from './jsbsimNode.js';
import { missionByKey } from '../../src/missions.js';
import { runwayEnd, approachGeometry } from '../../src/airports.js';
import { DEADSTICK_KEY, createDeadStick, deadStickPrompt, kidGuide } from '../../src/deadStick.js';
import { trimStep, trimSpeedKts, clampTrim, takeoffTrimAoaDeg } from '../../src/trim.js';
import { radioAltitudeM } from '../../src/gear.js';
import { engineRpm } from '../../src/engineSound.js';
import { fuelStep, brakePowerPct, USABLE_GAL, START_TAXI_TAKEOFF_GAL, RESERVE_MIN } from '../../src/fuel.js';

const c172 = AIRCRAFT_DATABASE.c172;
const within = (measured, ref, tol) => expect(Math.abs(measured - ref) / ref).toBeLessThanOrEqual(tol);
// A card in a GAPS map (card id → its open ticket) runs as `it.fails` titled KNOWN GAP (ticket),
// so scripts/check-gaps.mjs can hold the ticket open (0160); otherwise it is a plain `it`.
const gapCard = (gaps, id) => (gaps.has(id)
  ? (title, ...rest) => it.fails(`KNOWN GAP (${gaps.get(id)}): ${title}`, ...rest)
  : it);

// 1 kt/s deceleration at idle, wings level, until the wing passes its stall angle.
function stallKts(flaps) {
  const b = makeBody(c172, { kts: 70, altM: 1500, flaps });
  let kts = null;
  fly(b, c172, 60, speedHoldPilot((x) => Math.max(20, 70 - x.t)), (x) => {
    if (x.aoaDeg > stallAoaDeg(c172, flaps)) { kts = x.iasKts; return true; }
    return false;
  });
  return kts;
}

// Flown at POH Fig. 5-6's climb speed for the altitude: 74 KIAS at sea level, 72 KIAS from 8,000 ft up.
const rocFpm = (altM, kts = 74) => settle(makeBody(c172, { kts, altM, throttle: 1 }), c172, 10, speedHoldPilot(() => kts), vsFpm, 60);

// JSBSim's short-field lift-off (ticket 0165) was 55.4 kt against the band's 55.08 until 0203: its lift table already
// held the trimmed elevator's download and Roskam's CLδe took it off again. With CLδe on the deflection beyond trim,
// 54.2 kt and a 951 ft roll (996 before; POH 960). The 11° hold still sags on JSBSim's tail; that was not the cause.
//
// Short-field landing, both models (ticket 0082): the C172's mains at their POH arm, the
// tyres' friction below the CG (gear.js) and the brakes on the mains, torque-limited (fitted
// to Fig. 5-11: flightModel.js μ 0.39, JSBSim's brake command 0.42). flightModel.js rolls
// ~578 ft and its air segment is 754 ft (POH 1335 - 575 = 760). JSBSim floated ~943 ft
// (+24%) until 0085: its glide (7.2:1 at 61 KIAS, flaps 30, idle) and flare (20 ft to
// touchdown) were within about 2% of flightModel.js, but every airborne spawn started its engine at
// 2,283 rpm and ~135 hp whatever the throttle, so the first ~3 s were powered. Now ~751 ft.
const GAPS = {
  flightModel: new Map(),
  jsbsim: new Map(),
};

for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S vs POH (${model})`, () => {
  beforeAll(async () => useFdm(model === 'jsbsim' ? await nodeJsbsim() : null));
  afterAll(() => useFdm(null));
  const card = (id) => gapCard(GAPS[model], id);

  it('stalls clean near 53 KCAS (POH: 48 KIAS / 53 KCAS, ±10%)', () => {
    within(stallKts(0), 53, 0.10);
  });

  it('stalls with flaps 10 near 50 KCAS (POH: 42 KIAS / 50 KCAS, ±10%)', () => {
    within(stallKts(1), 50, 0.10);
  });

  it('stalls with full flaps near 48 KCAS (POH: 40 KIAS / 48 KCAS, ±10%)', () => {
    within(stallKts(3), 48, 0.10);
  });

  // The speed tape's red band (0128) is stallSpeedKts: flown, both models stall at it.
  it('stalls within 2 kt of the speed tape\'s red band (stallSpeedKts) at every flap notch', () => {
    for (const flaps of [0, 1, 2, 3]) expect(Math.abs(stallKts(flaps) - stallSpeedKts(c172, flaps))).toBeLessThanOrEqual(2);
  });

  // Both models fly one lift table, aero.js's fit to the POH stall speeds (OAERO in c172.xml), so flown with
  // the elevator each takes they stall at the same speed. Ticket 0203: JSBSim added Roskam's CLδe 0.43 on
  // the whole elevator, though the fit already holds the trimmed elevator's download, and stalled 1.1-1.9 kt
  // fast (54.85 / 51.46 / 50.17 / 49.11 kt against the table's 52.96 / 49.95 / 48.88 / 48.00). With CLδe on
  // the deflection beyond trim: 53.07 / 49.98 / 48.85 / 47.94.
  it('stalls within 0.5 kt of the lift table\'s stall speed (stallSpeedKts) at every flap notch (one lift fit, ticket 0203)', () => {
    for (const flaps of [0, 1, 2, 3]) expect(Math.abs(stallKts(flaps) - stallSpeedKts(c172, flaps))).toBeLessThanOrEqual(0.5);
  });

  // POH short-field technique: flaps 10, full power, rotate nose-high, lift off at 51 KIAS.
  card('takeoff')('short-field ground roll near 960 ft, lift-off near 51 kt (POH, ±15%)', () => {
    const { rollFt, liftoffKts } = shortFieldTakeoff(c172, 0);
    within(rollFt, 960, 0.15);
    within(liftoffKts, 51, 0.08);
  });

  // POH Fig. 5-5 sheet 1 (p. 5-14), 2550 lb, flaps 10°, full throttle before brake release,
  // paved level dry runway, zero wind, lift off 51 KIAS, 56 KIAS at 50 ft. Sea level,
  // interpolated to ISA 15 °C: ground roll (925 + 995) / 2 = 960 ft, total over a 50 ft
  // obstacle (1575 + 1690) / 2 = 1633 ft. The POH's takeoff tables are all short-field
  // (flaps 10°); there is no flaps-up one. Lift-off speed is the card above's job; this one
  // checks the distances and that the harness pilot stayed on the runway heading and climbed
  // near 56 KIAS. Rotating at 45 KIAS to 11° is the harness's convention (the POH says only
  // "slightly tail low"); its quick rotation is printed, not judged. The speed hold
  // overshoots to ~58 KIAS by 50 ft, which lengthens the total a little.
  it('short-field takeoff: roll near 960 ft, 1633 ft over a 50 ft obstacle (POH Fig. 5-5, ±15%)', () => {
    const r = shortFieldTakeoff(c172, 0, 50);
    console.log(`[c172 ${model}] roll ${r.rollFt.toFixed(0)} ft, 50 ft at ${r.totalFt.toFixed(0)} ft; `
      + `rotate ${r.rotateKts.toFixed(1)} KIAS, peak pitch rate ${r.maxPitchRateDegS.toFixed(1)}°/s, `
      + `lift-off ${r.liftoffKts.toFixed(1)} KIAS, ${r.clearKts.toFixed(1)} KIAS at 50 ft, heading ±${r.maxHeadingDevDeg.toFixed(2)}°`);
    expect(r.maxHeadingDevDeg).toBeLessThan(2);
    within(r.clearKts, 56, 0.05);
    within(r.rollFt, 960, 0.15);
    within(r.totalFt, 1633, 0.15);
  });

  // POH Fig. 5-5 (p. 5-14) heads its short-field table with the speeds: lift-off 51 KIAS and 56 KIAS at
  // 50 ft, 2550 lb, flaps 10. The harness rotates at 45 KIAS to 11° (its convention), so the lift-off
  // speed carries the pilot's rotation; ±10% is the band that still catches a stall-speed or CL error.
  // Measured (validator, 2026-11-05): flightModel.js 53.4 KIAS (+4.7%), JSBSim 55.2 (+8.2%).
  it('lifts off near 51 KIAS, flaps 10, 2550 lb, sea level (POH Fig. 5-5 table speeds, ±10%)', () => {
    const r = shortFieldTakeoff(c172, 0, 0);
    within(r.liftoffKts, 51, 0.1);
  });

  // POH Fig. 5-11 (p. 5-23), 2550 lb, flaps 30°, power off, maximum braking, paved level dry
  // runway, zero wind, 61 KIAS at 50 ft, short-field technique (Section 4). Sea level,
  // interpolated to ISA 15 °C: ground roll (565 + 585) / 2 = 575 ft, total over a 50 ft
  // obstacle (1320 + 1350) / 2 = 1335 ft. This replaces a card that braked from 58 kt against
  // flightModel.js's own μ 0.45 (not a published figure). The pilot must land like the book:
  // one touchdown, on the mains, gently, near the stall (KCAS 48 flaps 30, Fig. 5-3).
  // The pilot is checked on its own (never an it.fails), so a gap card can't hide a bad landing.
  it('short-field landing pilot: one touchdown on the mains, gently, near the stall, to a stop', () => {
    const r = shortFieldLanding(c172);
    console.log(`[c172 ${model}] landing roll ${r.rollFt.toFixed(0)} ft, ${r.totalFt.toFixed(0)} ft from 50 ft; `
      + `touchdown ${r.tdKts.toFixed(1)} KCAS at ${r.tdSinkFpm} fpm, airborne again ${r.bounceS.toFixed(2)} s`);
    expect(r.stopped).toBe(true);
    expect(r.bounceS).toBe(0);
    expect(r.tdSinkFpm).toBeLessThan(300);
    expect(r.tdKts).toBeGreaterThan(48);
    expect(r.tdKts).toBeLessThan(48 * 1.15);
    // "Hold the control wheel full back" (Section 4): the brakes keep the nose wheel down.
    expect(r.noseDownS).not.toBeNull();
    expect(r.noseOffS).toBe(0);
    expect(r.rollPitchMaxDeg).toBeLessThanOrEqual(1);
  });

  // The POH's short-field approach is power off at 50 ft: an airborne spawn with the throttle
  // closed must not carry power the pilot never set (JSBSim's engine start did, 0085).
  it('an airborne spawn at idle makes no power (under 2%) from its first 0.1 s (Fig. 5-11: power off)', () => {
    const b = makeBody(c172, { kts: 61, altM: 100, flaps: 3, throttle: 0 });
    fly(b, c172, 0.1, null);
    expect(b.engineN).toBeLessThan(0.02);
  });

  card('landRoll')('short-field landing: ground roll near 575 ft (POH Fig. 5-11, ±15%)', () => {
    within(shortFieldLanding(c172).rollFt, 575, 0.15);
  });

  card('landAir')('short-field landing: 760 ft from the 50 ft obstacle to touchdown (POH Fig. 5-11 total - roll, ±15%)', () => {
    within(shortFieldLanding(c172).airFt, 1335 - 575, 0.15);
  });

  card('landTotal')('short-field landing: 1335 ft from a 50 ft obstacle to a stop (POH Fig. 5-11, ±15%)', () => {
    within(shortFieldLanding(c172).totalFt, 1335, 0.15);
  });

  // POH Fig. 5-5 at sea level: 960 ft at 15 °C (interpolated), 1150 ft at 40 °C (+20%).
  it('a hot day lengthens the ground roll like the POH table (ISA +25 °C: +20%, ±8%)', () => {
    within(shortFieldTakeoff(c172, 25).rollFt / shortFieldTakeoff(c172, 0).rollFt, 1.198, 0.08);
  });

  // POH Fig. 5-6: 785 fpm at 0 °C, 710 at 20 °C → 729 fpm at 15 °C.
  it('climbs about 729 fpm at Vy 74 KIAS, full throttle, sea level (POH, ±10%)', () => {
    within(rocFpm(1), 729, 0.10);
  });

  // Thinner air for the wing (0038) and less power from the engine (0039, Gagg-Ferrar).
  // POH Fig. 5-6 at 10,000 ft: 360 fpm at −20 °C, 300 at 0 °C → 315 fpm at ISA (−4.8 °C).
  // Both models climb ~279 here (−11%) since 0099's friction lapse: the POH's curve bends down
  // above 10,000 ft more than any single power lapse does, so this card and the ceiling share it.
  // Fig. 5-6's climb speed column: 72 KIAS at 10,000 ft (74 at sea level), so the card flies 72
  // (2026-11-06; 280 fpm flightModel.js, 275 JSBSim; at 74 it was 279 / 278).
  it('climbs about 315 fpm at 10,000 ft, ISA, at 72 KIAS (POH Fig. 5-6, ±15%)', () => {
    within(rocFpm(3048, 72), 315, 0.15);
  });

  // The POH's Section 1 specifications give a service ceiling of 14,000 ft, the altitude where
  // the climb falls to 100 fpm. flightModel.js climbed ~183 fpm there until 0099 took the
  // engine's friction power out of the δ/√θ lapse (engine.js): ~116 fpm at 74 KIAS, JSBSim ~115; flown at
  // 72 KIAS since 0242 (Fig. 5-6's speed from 8,000 ft up, as the 10,000 ft card): ~120 / ~122.
  card('ceiling')('climbs about 100 fpm at the 14,000 ft service ceiling, ISA (POH Section 1 specifications, ±35%)', () => {
    within(rocFpm(14000 / M_TO_FT, 72), 100, 0.35);
  });

  // Ticket 0242: bracket the ceiling instead of reading one point (the card above reads 14,000 ft alone,
  // at 74 KIAS). The 172S's service ceiling is 14,000 ft (Textron Aviation's Skyhawk specifications,
  // https://cessna.txtav.com/en/piston/cessna-skyhawk: 730 fpm, 14,000 ft; the POH's Section 1 specifications
  // agree), and a service ceiling is by definition the altitude where the best climb rate has fallen to
  // 100 fpm. GlobalAir (13,000) and Embry-Riddle (13,500) list lower figures for unspecified 172s; the card
  // cites the manufacturer's 172S figure. Flown at 72 KIAS,
  // the speed the 10,000 ft card flies from Fig. 5-6's upper rows, carried above the top of that chart;
  // ISA, 2,550 lb, the same 60 s settle and 10 s averaging window as the 10,000 ft card (harness.js settle).
  // Measured 2026-12-13: 13,000 ft 160 fpm, 15,000 ft 80 (both models), so 14,000 ft interpolates to
  // ~120 and the model's 100 fpm line is near 14,500 ft: ~500 ft better than the book, inside the band.
  // The two bracket checks are the claim (the book's 100 fpm lies between 13,000 and 15,000 ft); the
  // ticket's 50-200 fpm band at 14,000 ft adds only its 200 fpm top (the bracket already keeps it over 50),
  // and that top bites only on a curve far steeper than this one. The single-point card above catches the
  // same thrust mutations (±3-7%); this one adds where the line is crossed and that the climb falls with height.
  // Mutation: 5% more flightModel.js thrust puts 15,000 ft over 100 fpm and turns this card red.
  it('the climb falls through 100 fpm between 13,000 and 15,000 ft (above at 13,000, below but still climbing at 15,000, at most 200 fpm at 14,000 interpolated): 172S service ceiling 14,000 ft = 100 fpm, Textron / POH Section 1', () => {
    const lo = rocFpm(13000 / M_TO_FT, 72);
    const hi = rocFpm(15000 / M_TO_FT, 72);
    expect(lo).toBeGreaterThan(100);
    expect(hi).toBeLessThan(100);
    expect(hi).toBeGreaterThan(0);
    expect((lo + hi) / 2).toBeLessThanOrEqual(200);
  }, 30000);

  // POH Fig. 4-3 / 5-8 (2550 lb, standard day): at 8,000 ft, 2700 rpm, 77% BHP, 124 KTAS
  // (Fig. 4-3 says 124 KTAS at 75% power, 8000 ft). Full throttle at 8,000 ft is the
  // nearest the model's power lever gets to that row. The pilot holds altitude with pitch
  // and lets the speed settle; level-flight TAS is what drag and the power lapse decide.
  it('cruises about 124 KTAS level at 8,000 ft, full throttle (POH Fig. 4-3 / 5-8, ±8%)', () => {
    const alt0 = 8000 / M_TO_FT;
    const b = makeBody(c172, { kts: 100, altM: alt0, throttle: 1 });
    const hold = (x, dt) => {
      const { pitchDeg, bankRightDeg } = attitude(x);
      const vsErr = vsFpm(x);
      x.pitchTrim = (x.pitchTrim ?? x.pitchCmd) + ((alt0 - x.pos.y) * 0.002 - vsErr * 0.00005) * dt * 20;
      x.pitchCmd = Math.max(-5, Math.min(20, x.pitchTrim + (alt0 - x.pos.y) * 0.02 - vsErr * 0.001));
      x.elevInput = elevatorForPitch(x.pitchCmd, pitchDeg, x.angVel.x);
      x.aileronInput = aileronForBank(0, bankRightDeg, -x.angVel.z);
    };
    fly(b, c172, 180, hold);
    const tas = [];
    fly(b, c172, 60, (x, dt) => { hold(x, dt); tas.push(x.tasKts); });
    // Settled: speed varies < 2 kt and the altitude stayed within 100 ft of 8,000.
    expect(Math.max(...tas) - Math.min(...tas)).toBeLessThan(2);
    expect(Math.abs(b.pos.y - alt0) * M_TO_FT).toBeLessThan(100);
    within(tas.reduce((a, c) => a + c, 0) / tas.length, 124, 0.08);
  }, 30000);

  // Was 4.6:1 with lift in body axes (0037); the idle prop windmills (0039).
  it('glides about 9:1 at 68 KIAS, idle (POH: ~1.5 NM per 1000 ft, ±15%)', () => {
    const g = makeBody(c172, { kts: 68, altM: 1500 });
    const pilot = speedHoldPilot(() => 68);
    fly(g, c172, 60, pilot);
    const h0 = g.pos.y, d0 = g.distM;
    fly(g, c172, 30, pilot);
    within((g.distM - d0) / (h0 - g.pos.y), 9.1, 0.15);
  });
});

// Flaps steepen the glide (ticket 0180). FAA-H-8083-3C (Airplane Flying Handbook) ch. 9, p. 9-1,
// "Use of Flaps": flap extension helps by "Producing greater drag and permitting a steeper descent
// angle", and "Flap deflection of up to 15° primarily produces lift with minimal drag ... Deflection
// beyond 15° produces a large increase in drag." Neither the Handbook nor the POH gives a number
// (the POH's Fig. 3-1 glide is flaps up only). So every notch (0/10/20/30) glides at one speed, the
// POH's 68 KIAS best glide (Section 3; inside its 60-70 KIAS flaps-30 approach speeds and the 85 KIAS
// flaps 10-30 placard), idle, wings level, from 3,000 ft: 60 s to settle (20 s left the IAS at
// 65-67.5 kt), then the ratio over 10 s (ground distance / height lost, ~2,100-1,800 ft, out of
// ground effect). One speed means one CL, so what changes is the flap drag.
// Measured 2026-11-14 with linear flap drag (0.012 a notch): flightModel.js 9.19 / 8.21 / 7.42 / 6.76,
// JSBSim 9.65 / 8.58 / 7.72 / 7.02, the reverse of the Handbook's shape (0 → 10 cost 0.98 of ratio,
// 20 → 30 only 0.66). Since 0186 the C172's flapCd is 0 / .004 / .022 / .040 (src/aircraft.js: the
// Handbook's shape in Raymer eq. 12.61's form, small to 10° then linear; the .004, the slope and the
// total are fitted, not calculated from Raymer: see the comment there), mirrored as a table in
// c172.xml's CDflap. Measured 2026-11-15 (flaps 0 / 10 / 20 / 30): flightModel.js 9.19 / 8.84 / 7.54 /
// 6.57 (flaps 30 -28.5%), JSBSim 9.65 / 9.26 / 7.85 / 6.81 (-29.4%). The two still share one flap
// table (tagged OAERO), so JSBSim is not an independent check of it.
// Cards:
//  - the Handbook's direction: flaps 10 no shallower than clean (up to 15° the drag is "minimal"),
//    20 and 30 each at least 3% steeper than the notch before (they measure 13-15%);
//  - the Handbook's shape (0186): the 20 → 30 step costs more glide than 0 → 10 (0.97 vs 0.35 of
//    ratio in flightModel.js, 1.04 vs 0.39 in JSBSim);
//  - flaps 30 loses at least 25% of the clean ratio: the ticket's guess, written before anything was
//    measured, not a published figure.
// With the flap drag at 0 every notch glides 9.19:1 (the mutation card below).
const FLAP_GLIDE_KIAS = 68;
function flapGlide(spec, flaps) {
  const g = makeBody(spec, { kts: FLAP_GLIDE_KIAS, altM: 3000 / M_TO_FT, flaps });
  const hold = speedHoldPilot(() => FLAP_GLIDE_KIAS);
  const pilot = (x, dt) => { hold(x, dt); x.throttle = 0; };
  fly(g, spec, 60, pilot);
  const h0 = g.pos.y, d0 = g.distM;
  let ias = 0, power = 0, n = 0;
  fly(g, spec, 10, (x, dt) => { pilot(x, dt); ias += x.iasKts; power = Math.max(power, x.engineN); n++; });
  // Where the flaps are (flightModel.js moves flapPos to the lever; the JSBSim bridge sets them from it).
  return { ratio: (g.distM - d0) / (h0 - g.pos.y), iasKts: ias / n, power, flaps: g.flapPos ?? g.flapsIndex, endFt: g.pos.y * M_TO_FT };
}
const NOTCHES = [0, 1, 2, 3];

for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S glide with flaps, FAA-H-8083-3C p. 9-1 (${model}, ticket 0180)`, () => {
  let r;
  beforeAll(async () => {
    useFdm(model === 'jsbsim' ? await nodeJsbsim() : null);
    r = NOTCHES.map((f) => flapGlide(c172, f));
    console.log(`[c172 ${model}] glide at 68 KIAS, flaps 0/10/20/30: ${r.map((x) => x.ratio.toFixed(2)).join(' / ')} (flaps 30 ${((r[3].ratio / r[0].ratio - 1) * 100).toFixed(1)}%)`);
  }, 30000);
  afterAll(() => useFdm(null));

  // The baseline is settled before the window (LESSONS 2026-11-12): on speed, idle, flaps out to the
  // lever, and high enough to be out of ground effect.
  it('every glide flies the same conditions: 68 KIAS within 0.5 kt, idle (under 2% power), flaps out to the lever, above 1,500 ft', () => {
    for (const [i, x] of r.entries()) {
      expect(Math.abs(x.iasKts - FLAP_GLIDE_KIAS)).toBeLessThanOrEqual(0.5);
      expect(x.power).toBeLessThan(0.02);
      expect(x.flaps).toBeCloseTo(NOTCHES[i], 2);
      expect(x.endFt).toBeGreaterThan(1500);
    }
  });

  it('more flap, steeper glide at the same speed: flaps 10 no shallower than clean, 20 and 30 each at least 3% steeper than the notch before (p. 9-1: "greater drag ... a steeper descent angle")', () => {
    expect(r[1].ratio).toBeLessThanOrEqual(r[0].ratio);
    expect(r[2].ratio).toBeLessThan(0.97 * r[1].ratio);
    expect(r[3].ratio).toBeLessThan(0.97 * r[2].ratio);
  });

  it('flaps 20 to 30 costs more glide ratio than flaps 0 to 10 (p. 9-1: up to 15° "minimal drag", beyond 15° "a large increase in drag")', () => {
    expect(r[2].ratio - r[3].ratio).toBeGreaterThan(r[0].ratio - r[1].ratio);
  });

  it('flaps 30 loses at least 25% of the clean glide ratio at 68 KIAS (the ticket\'s floor, not a published figure; measured ~26-27%)', () => {
    expect(r[3].ratio).toBeLessThanOrEqual(0.75 * r[0].ratio);
  });

  // The cards above have teeth: flightModel.js flown with no flap drag glides the same at every
  // notch (JSBSim reads c172.xml, so the mutation is flown on flightModel.js only).
  if (model === 'flightModel') it('with the flap drag at 0 the flaps no longer steepen the glide (within 1%), so the 3%-a-notch and 25% cards would fail', () => {
    const noFlapDrag = { ...c172, flapCd: [0, 0, 0, 0] };
    const clean = flapGlide(noFlapDrag, 0).ratio, full = flapGlide(noFlapDrag, 3).ratio;
    expect(Math.abs(full / clean - 1)).toBeLessThan(0.01);
    expect(full).toBeGreaterThan(0.75 * clean);
  }, 30000);
});

// Best angle vs best rate of climb (ticket 0154). C172S POH Section 4, "Airspeeds for Normal
// Operation" (a table, no figure number): best angle of climb (Vx) 62 KIAS and best rate of
// climb (Vy) 74 KIAS at sea level, 2,550 lb, flaps up. FAA-H-8083-3C (Airplane Flying
// Handbook) ch. 6: Vx gives the most height per distance, Vy the most per time. The POH
// publishes no climb rate or gradient at Vx (Fig. 5-6 is at Vy only), so these cards check
// the order and where the peaks fall, not a number at Vx.
//
// Each speed: full throttle, flaps up, ISA, spawned at 500 ft (a spawn at 1 m starts on the
// runway's height and, at some speeds, the first pitch swing puts the tail on the ground),
// 40 s to settle and 10 s measured. Gradient = height gained / distance flown (still air).
//
// The model has no instrument error, so these IAS are flown as CAS (the POH's 62 KIAS is ~1-2 kt
// more CAS; no verdict here moves on that). The pilot holds each speed 0.1-0.4 kt low.
//
// Measured (KIAS: fpm, gradient %), flightModel.js / JSBSim:
//   56: 468 8.2 / 439 7.7   62: 560 8.9 / 531 8.4   68: 633 9.1 / 604 8.7
//   74: 687 9.1 / 661 8.8   80: 700 8.6 / 690 8.5
// A 2 kt sweep from 56 to 90 KIAS (same protocol, not carded) puts the best gradient at 70-74 KIAS
// in both models and the best rate near 81 (flightModel.js) and 85 KIAS (JSBSim): Vx about 10 kt
// and Vy 7-11 kt above the POH's. flightModel.js's full-throttle thrust is flat from 0 to 38 m/s
// (aircraft.js thrustTableN 2070 → 2105 N), so its excess thrust peaks at the minimum-drag speed,
// not below it; JSBSim's prop is not yet diagnosed. KNOWN GAP (0157). A mutation (thrust falling
// from 3,000 N static to 1,700 N at 50 m/s) turned vxGradient and vyPeak green, but not vxPeak, and
// took the 729 fpm Vy card out of its band: the shape needs a source, not a guess.
// 2026-11-06 (Builder, 0157 not shipped): with this drag polar the POH's own numbers bound the shape.
// The best angle at 62 needs T(62 KIAS) more than T(68) by ~35 N and T(74) by ~40 N. A small hump does
// it, [0, 2070] [20, 2160] [28, 2195] [32, 2200] [35, 2148] [38, 2105] with the table above 38 m/s
// unchanged: vxGradient and vxPeak go green (62: 9.66%, 56: 8.99, 68: 9.48, 74: 9.11) and every other
// flightModel.js card passes except the 15 kt crosswind takeoff. That card's "wind is felt" check (mean
// pedal over the whole roll < -0.1) reads -0.1006 today, and the quicker run through 40-60 KIAS takes it
// to -0.098 (steady pedal still -0.18). The best rate at 74 also needs thrust falling ~22 N per m/s
// through 40-42 m/s (74 to 80 KIAS), and at 10,000 ft that costs the 315 fpm card ~15-20 fpm
// (it read 260-265 against a 268 floor). Neither was changed: see the ticket.
const climbAt = (kts) => {
  const b = makeBody(c172, { kts, altM: 500 / M_TO_FT, throttle: 1 });
  const pilot = speedHoldPilot(() => kts);
  fly(b, c172, 40, pilot);
  const h0 = b.pos.y, d0 = b.distM;
  let fpm = 0, ias = 0, n = 0;
  fly(b, c172, 10, (x, dt) => { pilot(x, dt); fpm += vsFpm(x); ias += x.iasKts; n++; });
  return { fpm: fpm / n, ias: ias / n, gradient: (b.pos.y - h0) / (b.distM - d0) };
};

// If one of these flips green, promote it per 0157. flightModel.js's vyPeak misses by only 13 fpm
// (687 at 74 vs 700 at 80, a flat curve), so a fix should show a clear peak at 74, not a 1 fpm win.
const VX_GAPS = {
  flightModel: new Map([['vxGradient', '0157'], ['vxPeak', '0157'], ['vyPeak', '0157']]),
  jsbsim: new Map([['vxGradient', '0157'], ['vxPeak', '0157'], ['vyPeak', '0157']]),
};

for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S Vx vs Vy, POH Section 4 (${model})`, () => {
  const card = (id) => gapCard(VX_GAPS[model], id);
  const c = {};
  beforeAll(async () => {
    useFdm(model === 'jsbsim' ? await nodeJsbsim() : null);
    for (const kts of [56, 62, 68, 74, 80]) c[kts] = climbAt(kts);
    console.log(`[c172 ${model}] climb (KIAS: fpm, gradient %): ${Object.entries(c)
      .map(([k, r]) => `${k}: ${r.fpm.toFixed(0)} ${(100 * r.gradient).toFixed(2)}`).join(', ')}`);
  }, 120000);
  afterAll(() => useFdm(null));

  it('the pilot holds each climb speed within 1 kt (the cards below compare like with like)', () => {
    for (const [kts, r] of Object.entries(c)) expect(Math.abs(r.ias - Number(kts))).toBeLessThan(1);
  });

  it('climbs faster at Vy (74 KIAS) than at Vx (62 KIAS)', () => {
    expect(c[74].fpm).toBeGreaterThan(c[62].fpm);
  });

  card('vxGradient')('climbs steeper at Vx (62 KIAS) than at Vy (74 KIAS)', () => {
    expect(c[62].gradient).toBeGreaterThan(c[74].gradient);
  });

  card('vxPeak')('the best angle is at Vx: 62 KIAS out-climbs 56 and 68 KIAS on gradient', () => {
    expect(c[62].gradient).toBeGreaterThan(c[56].gradient);
    expect(c[62].gradient).toBeGreaterThan(c[68].gradient);
  });

  card('vyPeak')('the best rate is at Vy: 74 KIAS out-climbs 68 and 80 KIAS', () => {
    expect(c[74].fpm).toBeGreaterThan(c[68].fpm);
    expect(c[74].fpm).toBeGreaterThan(c[80].fpm);
  });
});

// Balked landing (ticket 0175). The 172S POH has no balked-landing climb chart: Section 4 gives the
// procedure only (p. 4-17 checklist and p. 4-34 amplified: "Throttle -- FULL OPEN. Wing Flaps --
// RETRACT TO 20°. Climb Speed -- 60 KIAS"; p. 4-5 "Balked Landing: Maximum Power, Flaps 20°, 60 KIAS").
// The number is the certification floor, 14 CFR 23.77(a) (as in force to 2017-08-30, read through
// the eCFR versioner): a reciprocating single of 6,000 lb or less "must be able to maintain a steady
// gradient of climb at sea level of at least 3.3 percent with (1) Takeoff power ... (2) The landing
// gear extended; (3) The wing flaps in the landing position ... and (4) A climb speed equal to VREF",
// and 23.73(a): VREF is at least 1.3 VS1, here 1.3 x 48 KCAS (Fig. 5-3, flaps 30, 2550 lb) = 62.4.
// The POH's 60 KIAS is 63 KCAS with flaps 30 and with flaps 10 (Fig. 5-1, normal static), so both
// climbs fly 63 KCAS (the model's IAS has no instrument error): flaps 30 is §23.77's configuration,
// and flaps 30 with the lever moved to 20 after 0.5 s (the flaps travel there) is the POH's go-around. (The game's Cessna
// finals fly flaps 20, aero.js landingFlaps, so 0047's coach asks it for flaps 10, not 20.)
// Full throttle, 2550 lb, ISA, spawned at 500 ft: settled for 60 s (rate and speed steady within a
// few fpm), then measured over 10 s: flaps 30 at ~840-930 ft, flaps 20 at ~910-1,020 ft (σ ≥ 0.97;
// aero.js groundEffectFactor ≥ 0.995 there, i.e. out of ground effect; the flaps 20 window's thinner
// air works against it). Measured 2026-11-15 (since 0186's flap drag table): flaps 30 5.23% (flightModel.js)
// / 4.78% (JSBSim), flaps 20 6.83% / 6.38% (2026-11-11, linear flap drag: 5.6 / 5.1, 6.6 / 6.2). The floor
// is one-sided, and it bites: the throttle lever at 0.85 takes flaps 30 to 2.37% / 2.55%.
const BALKED_KCAS = 63;
function balkedClimb(lever, fdm) {
  const b = makeBody(c172, { kts: BALKED_KCAS, altM: 500 / M_TO_FT, throttle: 1, flaps: 3 });
  const pilot = speedHoldPilot(() => BALKED_KCAS);
  // Spawned with flaps 30 out; the lever moves after the first half second, so the flaps travel to it.
  fly(b, c172, 0.5, pilot);
  b.flapsIndex = lever;
  fly(b, c172, 59.5, pilot);
  const h0 = b.pos.y, d0 = b.distM;
  let fpm = 0, ias = 0, n = 0;
  fly(b, c172, 10, (x, dt) => { pilot(x, dt); fpm += vsFpm(x); ias += x.iasKts; n++; });
  return {
    fpm: fpm / n, ias: ias / n, gradient: (b.pos.y - h0) / (b.distM - d0),
    fromFt: h0 * M_TO_FT, toFt: b.pos.y * M_TO_FT, throttle: b.throttle, gearDown: b.gearDown,
    flapDeg: fdm ? fdm.get('fcs/flap-pos-deg') : b.flapDeg,
  };
}

for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S balked landing, 14 CFR 23.77(a) (${model}, ticket 0175)`, () => {
  const r = {};
  beforeAll(async () => {
    const fdm = model === 'jsbsim' ? await nodeJsbsim() : null;
    useFdm(fdm);
    r.f30 = balkedClimb(3, fdm);
    r.f20 = balkedClimb(2, fdm);
    console.log(`[c172 ${model}] balked landing at ${BALKED_KCAS} KCAS: ${Object.entries(r)
      .map(([k, x]) => `${k} ${x.fpm.toFixed(0)} fpm ${(100 * x.gradient).toFixed(2)}% (${x.fromFt.toFixed(0)}-${x.toFt.toFixed(0)} ft, ${x.ias.toFixed(1)} kt)`).join(', ')}`);
  }, 120000);
  afterAll(() => useFdm(null));

  // The pilot is checked on its own, so the cards below compare like with like (LESSONS 2026-11-11).
  it('both climbs fly the same conditions: 63 KCAS within 1 kt, full throttle, gear down, the same 60 s settle and 10 s window length near sea level (under 1,200 ft), flaps where the lever is', () => {
    for (const [k, x] of Object.entries(r)) {
      expect(Math.abs(x.ias - BALKED_KCAS), k).toBeLessThan(1);
      expect(x.throttle, k).toBe(1);
      expect(x.gearDown, k).toBe(true);
      expect(x.fromFt, k).toBeGreaterThan(0);
      expect(x.toFt, k).toBeLessThan(1200);
    }
    expect(Math.abs(r.f30.flapDeg - 30)).toBeLessThan(0.5);
    expect(Math.abs(r.f20.flapDeg - 20)).toBeLessThan(0.5);
  });

  it('flaps 30, full throttle, gear down, at VREF (1.3 VS1, flaps 30 = 62.4 KCAS): a steady climb gradient of at least 3.3% (14 CFR 23.77(a), 23.73(a))', () => {
    expect(r.f30.gradient).toBeGreaterThanOrEqual(0.033);
  });

  // At one speed the wing flies one CL whatever the flaps, so the gain is the flap drag the lever
  // takes off: ~+19% (flightModel.js) / ~+21% (JSBSim). With flaps 20 given flaps 30's drag it
  // measured +0.3%, which a bare "greater" passes; 5% says it climbs clearly better, not by noise.
  it('the POH go-around, flaps 30 to 20 at 60 KIAS (POH p. 4-17), out-climbs flaps 30 at the same speed by over 5%, in rate and in gradient', () => {
    expect(r.f20.fpm).toBeGreaterThan(1.05 * r.f30.fpm);
    expect(r.f20.gradient).toBeGreaterThan(1.05 * r.f30.gradient);
  });
});

// Wind down the runway (ticket 0103). The airplane lifts off and touches down at an airspeed,
// so a headwind takes groundspeed off both ends of the roll and a tailwind adds it. The wind is
// body.windVec, where main.js puts the METAR's. Two references:
//  - FAA Pilot's Handbook (FAA-H-8083-25C) ch. 11, p. 11-14 and Fig. 11-19: "A headwind that is
//    10 percent of the takeoff airspeed reduces the takeoff distance approximately 19 percent
//    ... a tailwind that is 10 percent of the takeoff airspeed increases the takeoff distance
//    approximately 21 percent", and "the effect of wind on landing distance is identical". The
//    same page's "headwind speed is 50 percent of the takeoff speed ... approximately 25 percent
//    of the zero wind takeoff distance" is the square law, (1 - 0.5)². That is the physics; the
//    model must reproduce it (±4 points).
//  - C172S POH Fig. 5-5 note 3 and Fig. 5-11 note 2: "Decrease distances 10% for each 9 knots
//    headwind. For operation with tail winds up to 10 knots, increase distances by 10% for each
//    2 knots." These are planning corrections, and by the handbook's square law they are
//    conservative: a 9 kt headwind at a 55 kt lift-off saves ~30%, not 10%, and both models
//    (flightModel.js and JSBSim's C172) agree within a point. So the POH card is one-sided: flown in the note's
//    wind, the roll is never longer than the note plans for, and the tailwind still costs at
//    least 10%. With the wind zeroed every card here fails (ratio 1).
for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S headwind and tailwind roll (${model}, ticket 0103)`, () => {
  beforeAll(async () => useFdm(model === 'jsbsim' ? await nodeJsbsim() : null));
  afterAll(() => useFdm(null));
  const takeoff = (w) => shortFieldTakeoff(c172, 0, 0, { windKts: w });
  const landing = (w) => shortFieldLanding(c172, { windKts: w });
  const show = (what, calm, head, tail, hw, tw) => console.log(`[c172 ${model}] ${what} roll calm ${calm.toFixed(0)} ft, `
    + `${hw.toFixed(1)} kt headwind ${head.toFixed(0)} ft (${((head / calm) * 100).toFixed(1)}%), `
    + `${tw.toFixed(1)} kt tailwind ${tail.toFixed(0)} ft (${((tail / calm) * 100).toFixed(1)}%)`);

  it('takeoff: a wind 10% of the lift-off speed takes 19% off the roll, a tailwind adds 21% (FAA-H-8083-25C Fig. 11-19, ±4 points)', () => {
    const calm = takeoff(0);
    const w = calm.liftoffKts * 0.1;
    const head = takeoff(w), tail = takeoff(-w);
    show('takeoff', calm.rollFt, head.rollFt, tail.rollFt, w, w);
    // IAS is not groundspeed: it lifts off at the same airspeed whatever the wind.
    expect(Math.abs(head.liftoffKts - calm.liftoffKts)).toBeLessThan(1);
    expect(Math.abs(tail.liftoffKts - calm.liftoffKts)).toBeLessThan(1);
    expect(Math.abs(head.rollFt / calm.rollFt - 0.81)).toBeLessThanOrEqual(0.04);
    expect(Math.abs(tail.rollFt / calm.rollFt - 1.21)).toBeLessThanOrEqual(0.04);
  });

  it('landing: a wind 10% of the touchdown speed takes 19% off the roll, a tailwind adds 21% (FAA-H-8083-25C Fig. 11-19, ±4 points)', () => {
    const calm = landing(0);
    const w = calm.tdKts * 0.1;
    const head = landing(w), tail = landing(-w);
    show('landing', calm.rollFt, head.rollFt, tail.rollFt, w, w);
    for (const r of [head, tail]) {
      expect(r.stopped).toBe(true);
      expect(r.bounceS).toBe(0);
      expect(Math.abs(r.tdKts - calm.tdKts)).toBeLessThan(1);
    }
    expect(Math.abs(head.rollFt / calm.rollFt - 0.81)).toBeLessThanOrEqual(0.04);
    expect(Math.abs(tail.rollFt / calm.rollFt - 1.21)).toBeLessThanOrEqual(0.04);
  });

  it('takeoff in a 9 kt headwind or a 6 kt tailwind never needs more roll than POH Fig. 5-5 note 3 plans (90% / 130%), and the tailwind costs at least 10%', () => {
    const calm = takeoff(0).rollFt, head = takeoff(9).rollFt, tail = takeoff(-6).rollFt;
    show('takeoff', calm, head, tail, 9, 6);
    expect(head / calm).toBeLessThanOrEqual(0.90);
    expect(tail / calm).toBeLessThanOrEqual(1.30);
    expect(tail / calm).toBeGreaterThanOrEqual(1.10);
  });

  it('landing in a 9 kt headwind or a 6 kt tailwind never needs more roll than POH Fig. 5-11 note 2 plans (90% / 130%), and the tailwind costs at least 10%', () => {
    const calm = landing(0).rollFt, head = landing(9).rollFt, tail = landing(-6).rollFt;
    show('landing', calm, head, tail, 9, 6);
    expect(head / calm).toBeLessThanOrEqual(0.90);
    expect(tail / calm).toBeLessThanOrEqual(1.30);
    expect(tail / calm).toBeGreaterThanOrEqual(1.10);
  });
});

// The game's wind on the runway (ticket 0106). main.js used to fade the METAR's wind to zero
// on the wheels, so the 0103 cards' headwind never reached the player's takeoff roll. Now it is
// the METAR's 10 m wind thinned by the log law to the CG's height (weather.js
// surfaceWindFactor, ~70% at the C172's 1.65 m): a 10 kt METAR headwind is ~7 kt at the wing,
// ~13% of the 51 kt lift-off, so the handbook's square law (FAA-H-8083-25C Fig. 11-19) puts the
// roll near (1 - 0.13)^2 = 76% of calm. With the old fade the ratio is 1.
describe('Cessna 172S takeoff in the METAR wind the game flies (ticket 0106)', () => {
  it('a 10 kt METAR headwind shortens the takeoff roll by at least 20%; a 5 kt METAR tailwind lengthens it', () => {
    const calm = shortFieldTakeoff(c172, 0, 0, { metarKts: 0 });
    const head = shortFieldTakeoff(c172, 0, 0, { metarKts: 10 });
    const tail = shortFieldTakeoff(c172, 0, 0, { metarKts: -5 });
    console.log(`[c172 game wind] takeoff roll calm ${calm.rollFt.toFixed(0)} ft, 10 kt METAR headwind ${head.rollFt.toFixed(0)} ft `
      + `(${((head.rollFt / calm.rollFt) * 100).toFixed(1)}%), 5 kt tailwind ${tail.rollFt.toFixed(0)} ft (${((tail.rollFt / calm.rollFt) * 100).toFixed(1)}%)`);
    expect(Math.abs(head.liftoffKts - calm.liftoffKts)).toBeLessThan(1);
    expect(head.rollFt / calm.rollFt).toBeLessThanOrEqual(0.80);
    // Not the whole 10 kt either: the wing is below the anemometer (the full 10 kt is ~67%).
    expect(head.rollFt / calm.rollFt).toBeGreaterThan(0.70);
    expect(tail.rollFt / calm.rollFt).toBeGreaterThan(1.08);
  });

  // The landing roll the same way: the METAR wind is all there at 50 ft and ~70% on the runway.
  it('a 10 kt METAR headwind shortens the landing roll by at least 15%; a 5 kt METAR tailwind lengthens it', () => {
    const calm = shortFieldLanding(c172, { metarKts: 0 });
    const head = shortFieldLanding(c172, { metarKts: 10 });
    const tail = shortFieldLanding(c172, { metarKts: -5 });
    console.log(`[c172 game wind] landing roll calm ${calm.rollFt.toFixed(0)} ft (${calm.tdKts.toFixed(1)} KIAS), 10 kt METAR headwind ${head.rollFt.toFixed(0)} ft `
      + `(${((head.rollFt / calm.rollFt) * 100).toFixed(1)}%), 5 kt tailwind ${tail.rollFt.toFixed(0)} ft (${((tail.rollFt / calm.rollFt) * 100).toFixed(1)}%)`);
    for (const r of [head, tail]) {
      expect(r.stopped).toBe(true);
      expect(r.bounceS).toBe(0);
      // The wind thins through the flare, so it arrives a little slower in a headwind.
      expect(Math.abs(r.tdKts - calm.tdKts)).toBeLessThan(2.5);
    }
    // ~7 kt at the wing on the runway, ~13% of the touchdown speed: the square law gives ~75%.
    expect(head.rollFt / calm.rollFt).toBeLessThanOrEqual(0.85);
    expect(head.rollFt / calm.rollFt).toBeGreaterThan(0.62);
    expect(tail.rollFt / calm.rollFt).toBeGreaterThan(1.08);
  });
});

// FAA Airplane Flying Handbook (FAA-H-8083-3C) ch. 5 / Pilot's Handbook (FAA-H-8083-25B)
// ch. 5: in a level coordinated turn rate = g·tan(bank)/V (= 1091·tan(bank)/V[kt] °/s) and
// load factor = 1/cos(bank). The model must turn like that, whatever its own drag says.
for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S level turns vs FAA handbook (${model})`, () => {
  beforeAll(async () => useFdm(model === 'jsbsim' ? await nodeJsbsim() : null));
  afterAll(() => useFdm(null));
  function levelTurn(bankDeg, kts) {
    const b = makeBody(c172, { kts, altM: 1500, throttle: 0.75 });
    const alt0 = b.pos.y;
    const hold = speedHoldPilot(() => kts);
    let heading0 = null, t0 = null, tasSum = 0, tanSum = 0, ballSum = 0, n = 0, rudInt = 0;
    const prevVel = b.vel.clone(), f = new Vector3(), inv = new Quaternion();
    const headingDeg = (x) => (Math.atan2(x.vel.x, -x.vel.z) * 180) / Math.PI;
    let unwrapped = 0, last = headingDeg(b);
    fly(b, c172, 45, (x, dt) => {
      // Altitude held with pitch, speed with throttle; bank commanded and rolled in.
      const bank = Math.min(bankDeg, x.t * 10);
      const { pitchDeg, bankRightDeg } = attitude(x);
      const vsErr = x.vel.y * 3.281 * 60;
      x.pitchTrim = (x.pitchTrim ?? x.pitchCmd) + ((alt0 - x.pos.y) * 0.002 - vsErr * 0.00005) * dt * 20;
      x.pitchCmd = Math.max(-5, Math.min(20, x.pitchTrim + (alt0 - x.pos.y) * 0.02 - vsErr * 0.001));
      x.elevInput = elevatorForPitch(x.pitchCmd, pitchDeg, x.angVel.x);
      x.aileronInput = aileronForBank(bank, bankRightDeg, -x.angVel.z);
      // Coordinated, as the handbook's turn is: rudder centres the ball, i.e. no sideways
      // specific force (the formula assumes none; sideslip and the rudder each push the fin).
      // Ball = (dv/dt + g up) across the airframe, in g, + = pushed right.
      f.subVectors(x.vel, prevVel).divideScalar(dt);
      f.y += 9.80665;
      prevVel.copy(x.vel);
      const ball = f.applyQuaternion(inv.copy(x.quat).invert()).x / 9.80665;
      rudInt = Math.max(-1, Math.min(1, rudInt - ball * 4 * dt));
      x.rudderInput = Math.max(-1, Math.min(1, rudInt - ball * 2));
      x.throttle = Math.max(0.2, Math.min(1, x.throttle + (kts - (x.iasKts ?? kts)) * 0.02 * dt));
      const h = headingDeg(x);
      let d = h - last; if (d > 180) d -= 360; if (d < -180) d += 360;
      unwrapped += d; last = h;
      if (x.t > 25 && heading0 === null) { heading0 = unwrapped; t0 = x.t; }
      if (x.t > 25) { tasSum += x.tasKts; tanSum += Math.tan((attitude(x).bankRightDeg * Math.PI) / 180); ballSum += ball; n++; }
    });
    return { rateDegS: (unwrapped - heading0) / (b.t - t0), altErrM: b.pos.y - alt0, tasKts: tasSum / n, tanBank: tanSum / n, ballG: ballSum / n };
  }
  for (const bank of [30, 45]) {
    // V is true airspeed and bank the one actually flown (the harness pilot rolls in and
    // holds ~${bank}°), so this checks the model's turn dynamics, not the pilot's accuracy.
    it(`turns at 1091·tan(bank)/TAS °/s at ~${bank}° bank, 90 KIAS, 5,000 ft, ball centred (FAA-H-8083-25B, ±5%)`, () => {
      const { rateDegS, altErrM, tasKts, tanBank, ballG } = levelTurn(bank, 90);
      const book = (1091 * Math.abs(tanBank)) / tasKts;
      console.log(`[c172 ${model}] ${bank}° turn: ${Math.abs(rateDegS).toFixed(2)}°/s vs ${book.toFixed(2)}°/s (${((Math.abs(rateDegS) / book - 1) * 100).toFixed(1)}%), ball ${ballG.toFixed(3)} g`);
      expect(Math.abs(altErrM)).toBeLessThan(60);
      expect(Math.abs(ballG)).toBeLessThan(0.01); // it flew the coordinated turn
      within(Math.abs(rateDegS), book, 0.05);
    });
  }

  // Accelerated stall (ticket 0067). POH Fig. 5-3 (power off, flaps up, aft CG): 57 KIAS /
  // 63 KCAS at 45° of bank, 68 KIAS / 75 KCAS at 60°. That is the 53 KCAS wings-level stall
  // times √(load factor) = √(1/cos(bank)), the FAA-H-8083-25B ch. 5 "Load Factors and
  // Stalling Speeds" rule. The harness pilot holds the turn level and coordinated and
  // bleeds ~1 kt/s on the throttle; the card checks it flew that turn (bank, sideslip,
  // true load factor, altitude, bleed rate), then checks the break two ways: against the
  // POH (±10%) and, tighter, against √n times the same pilot's wings-level break (±3%), so
  // a lift model that scaled like n^0.4 could not pass. A level 60° turn needs full power,
  // where the POH's figures are power off: power-on stalls come a little lower in the real
  // airplane too.
  const levelBreak = {};
  for (const bank of [45, 60]) {
    const poh = { 45: [57, 63], 60: [68, 75] }[bank];
    it(`stalls near ${poh[1]} KCAS in a level ${bank}° turn, flaps up (POH: ${poh[0]} KIAS / ${poh[1]} KCAS, ±10%)`, () => {
      levelBreak[model] ??= stallInTurn(c172, 0, stallAoaDeg(c172, 0));
      const r0 = levelBreak[model];
      const r = stallInTurn(c172, bank, stallAoaDeg(c172, 0));
      const sqrtLaw = r0.kts * Math.sqrt(r.n / r0.n);
      console.log(`[c172 ${model}] ${bank}° turn: break ${r.kts.toFixed(1)} KCAS (POH ${poh[1]}, √n law ${sqrtLaw.toFixed(1)}), `
        + `${r.n.toFixed(2)} g, bank ${r.bankDeg.toFixed(1)}°, β ${r.betaDeg.toFixed(2)}°, alt ${r.altErrM.toFixed(1)} m, bleed ${r.bleedKtsS.toFixed(2)} kt/s`);
      expect(Math.abs(r.bankDeg - bank)).toBeLessThan(2);
      expect(Math.abs(r.betaDeg)).toBeLessThan(1);
      within(r.n, 1 / Math.cos((bank * Math.PI) / 180), 0.05);
      expect(Math.abs(r.altErrM)).toBeLessThan(30);
      expect(r.bleedKtsS).toBeGreaterThan(0.5);
      expect(r.bleedKtsS).toBeLessThan(1.5);
      within(r.kts, sqrtLaw, 0.03);
      within(r.kts, poh[1], 0.10);
    });
  }
});

// Crosswind (ticket 0069). C172S POH Section 4, Airspeeds for Normal Operation: "Maximum
// Demonstrated Crosswind Velocity, Takeoff or Landing: 15 KNOTS". A test pilot took off and
// landed with a 15 kt crosswind component and kept it on the runway; the model's rudder,
// nose-wheel steering and ailerons must let our harness pilot do the same, here with the
// whole 15 kt at 90° from the right. Technique (harness.js crosswindTakeoff and
// crosswindLanding): the POH's crosswind advice (Section 4 amplified procedures: minimum
// flaps, ailerons into the wind, lift off cleanly; flaps up and the nose wheel lifted at
// 55 KIAS for the takeoff, flaps 10 at 70 KIAS for the approach) and FAA-H-8083-3C ch. 9's
// wing-low landing: touch down on the upwind main with no side drift and the nose along the
// centreline (also the Private Pilot ACS standard). Runway: 150 ft wide (KDFW 35C/17C), so
// the edges are 75 ft either side of the centreline. Each card flies controls in the same
// test: in calm air the same pilot needs no pedal, and in the wind a pilot who does nothing
// about it (feet flat) leaves the runway on the takeoff and arrives crabbed and skating
// sideways on the landing, so a wind the model ignored could not pass.
for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S 15 kt crosswind vs POH (${model})`, () => {
  beforeAll(async () => useFdm(model === 'jsbsim' ? await nodeJsbsim() : null));
  afterAll(() => useFdm(null));

  it('takes off in a 15 kt direct crosswind within 30 ft of the centreline, with pedal to spare (POH max demonstrated 15 kt)', () => {
    const calm = crosswindTakeoff(c172, 0);
    const r = crosswindTakeoff(c172, 15);
    const feetFlat = crosswindTakeoff(c172, 15, { pedals: false });
    console.log(`[c172 ${model}] 15 kt crosswind takeoff: ±${r.maxOffFt.toFixed(1)} ft, heading ±${r.maxHeadingDevDeg.toFixed(1)}°, `
      + `rudder mean ${r.meanRudder.toFixed(2)} steady ${r.steadyRudder.toFixed(2)} peak ${r.maxRudder.toFixed(2)}, aileron mean ${r.meanAileron.toFixed(2)}, `
      + `bank on the wheels ±${r.maxBankDeg.toFixed(1)}°, lift-off ${r.liftoffKts?.toFixed(1)} KIAS in ${r.rollFt.toFixed(0)} ft; `
      + `calm rudder mean ${calm.meanRudder.toFixed(3)}; feet flat: ${feetFlat.maxOffFt.toFixed(0)} ft off, heading ${feetFlat.maxHeadingDevDeg.toFixed(0)}°`);
    // Control: no wind, no pedal needed and nowhere to drift.
    expect(Math.abs(calm.meanRudder)).toBeLessThan(0.05);
    expect(calm.maxOffFt).toBeLessThan(5);
    // The wind is felt: it takes steady left pedal (wind from the right weathervanes the nose
    // right), and with the feet flat the airplane leaves the runway.
    expect(r.meanRudder).toBeLessThan(-0.1);
    expect(feetFlat.maxOffFt).toBeGreaterThan(75);
    // The card: it lifts off on the centreline, pointing down the runway, wings level on the
    // wheels; 15 kt is demonstrated, not limiting, so the steady pedal leaves a margin.
    expect(r.liftoffKts).not.toBeNull();
    expect(r.maxOffFt).toBeLessThan(30);
    expect(r.maxHeadingDevDeg).toBeLessThan(5);
    expect(r.maxBankDeg).toBeLessThan(5);
    expect(Math.abs(r.steadyRudder)).toBeLessThan(0.6);
  }, 20000);

  it('lands wing-low in a 15 kt direct crosswind on the centreline with no drift and stops on the runway (POH, FAA-H-8083-3C)', () => {
    const calm = crosswindLanding(c172, 0);
    const r = crosswindLanding(c172, 15);
    const noSlip = crosswindLanding(c172, 15, { wingLow: false });
    const t = r.td;
    console.log(`[c172 ${model}] 15 kt crosswind landing: slip on short final rudder ${r.finalRudder.toFixed(2)}, bank ${r.finalBankDeg.toFixed(1)}° right, `
      + `β ${r.finalBetaDeg.toFixed(1)}°; touchdown ${t.offFt.toFixed(1)} ft off the centreline, drift ${t.driftKts.toFixed(1)} kt, heading ${t.headingDeg.toFixed(1)}°, `
      + `bank ${t.bankRightDeg.toFixed(1)}°, ${t.sinkFpm} fpm, ${t.iasKts.toFixed(0)} KIAS, ${t.distFt.toFixed(0)} ft past the threshold; `
      + `rollout ±${r.maxRollOffFt.toFixed(1)} ft; feet flat: skating ${noSlip.td.driftKts.toFixed(1)} kt, crab ${noSlip.td.headingDeg.toFixed(1)}°`);
    // Control: in calm air the same pilot touches down on the centreline without a slip.
    expect(Math.abs(calm.finalRudder)).toBeLessThan(0.05);
    expect(Math.abs(calm.td.offFt)).toBeLessThan(10);
    // The wind is felt: with the feet flat the airplane arrives crabbed into the wind and
    // skating sideways across its nose (the side load the slip exists to avoid).
    expect(Math.abs(noSlip.td.driftKts)).toBeGreaterThan(10);
    expect(Math.abs(noSlip.td.headingDeg)).toBeGreaterThan(10);
    // The slip: opposite (left) rudder holding the nose straight, the upwind (right) wing down
    // (how far down: the sideslip card below), the upwind main touching first.
    expect(r.finalRudder).toBeLessThan(-0.1);
    expect(r.finalBankDeg).toBeGreaterThan(0.5);
    expect(t.bankRightDeg).toBeGreaterThan(0);
    // The card: on the centreline, no side drift, nose aligned, not a hard landing, and the
    // rollout stays between the edges to a stop.
    expect(Math.abs(t.offFt)).toBeLessThan(25);
    expect(Math.abs(t.driftKts)).toBeLessThan(2);
    expect(Math.abs(t.headingDeg)).toBeLessThan(3);
    expect(t.sinkFpm).toBeLessThan(360);
    expect(r.stopped).toBe(true);
    expect(r.maxRollOffFt).toBeLessThan(75);
  }, 20000);
});

// Ticket 0081: a sideslip pushes the fuselage and fin sideways (Roskam CYβ −0.31, the
// slip's opposite rudder taking back part of it, CYδr 0.187) and rolls the windward wing up
// (dihedral effect, Roskam Clβ −0.089). Before 0081 flightModel.js had neither: the 15 kt
// wing-low slip above held with 1.2° of bank where JSBSim, flying our public/jsbsim/ C172
// built on those derivatives, needs 4.2°, and the slip needed no aileron into the wind.
// Reference: the JSBSim run of the same pilot in the same test (the same sideslip, ~12.5°).
// Still different on the crosswind takeoff roll: flightModel.js banks ±0.7° on the wheels
// with aileron 0.01, JSBSim ±4.3° with 0.07 (the gear: JSBSim's spring-steel mains give more
// than gear.js's struts). No published figure decides it, so it is printed, not carded.
describe('Cessna 172S sideslip: flightModel.js vs the Roskam derivatives (JSBSim)', () => {
  afterAll(() => useFdm(null));
  it('banks for a 15 kt wing-low slip within 30% of JSBSim, holding aileron into the wind (side force and dihedral, ticket 0081)', async () => {
    useFdm(await nodeJsbsim());
    const ref = crosswindLanding(c172, 15);
    useFdm(null);
    const r = crosswindLanding(c172, 15);
    const calm = crosswindLanding(c172, 0);
    console.log(`[c172] slip bank: flightModel ${r.finalBankDeg.toFixed(1)}° at β ${r.finalBetaDeg.toFixed(1)}° (aileron ${r.finalAileron.toFixed(3)}, calm ${calm.finalAileron.toFixed(3)}), `
      + `JSBSim ${ref.finalBankDeg.toFixed(1)}° at β ${ref.finalBetaDeg.toFixed(1)}° (aileron ${ref.finalAileron.toFixed(3)})`);
    within(ref.finalBetaDeg, r.finalBetaDeg, 0.15); // the same slip, so the banks compare
    within(r.finalBankDeg, ref.finalBankDeg, 0.30);
    // Dihedral: holding the upwind (right) wing down takes steady right aileron against the
    // slip's rolling moment; in calm air the same pilot holds none.
    expect(r.finalAileron).toBeGreaterThan(0.05);
    expect(Math.abs(calm.finalAileron)).toBeLessThan(0.02);
  }, 20000);
});

// Ticket 0176: the forward slip. FAA-H-8083-3C (Airplane Flying Handbook) ch. 9, p. 9-13: "A forward
// slip is used to dissipate altitude and increase descent rate without increasing airspeed. In a forward
// slip, the airplane's direction of motion continues the same as before the slip was begun", the wing
// lowered with the ailerons and "sufficient opposite rudder" so the nose points off the flight path;
// power to idle, "the pilot controls airspeed using elevator control". In most light airplanes the
// slip's steepness is limited by the rudder's travel, so the card flies full rudder.
// harness.js forwardSlip: 70 KIAS, flaps up, idle, from 3,000 ft in still air; 60 s of straight glide
// (the last 10 s the baseline, settled on 70 KIAS), then full right rudder over 2 s, the left wing lowered to
// hold the original track, 10 s to settle and 10 s measured. The handbook gives no number, so the bounds are
// the ticket's: (a) at least 30% more descent, (b) IAS within 5 kt of the glide's, (c) the track within 15°
// of the start heading while the nose points 10°+ off it.
// Measured (baseline → slip, fpm; bank, β): flightModel.js 798 → 943 (+18%; 5.6° left, β 23°); JSBSim
// 759 → 1,332 (+75%; 8.3° left, β 27°, aileron mean 0.86, never at full throw). JSBSim's drag due to sideslip
// is Roskam's CDβ 0.17·|β| (public/jsbsim/aircraft/c172/c172.xml), and its whole margin is that line: with
// CDβ 0 the slip sinks 637 fpm, less than the glide, and fails (a) and (b). So JSBSim checks the
// coefficient, not separate slip physics. flightModel.js has no drag due to sideslip at all (its only slip
// drag is the side force's ~sin β share along the wind): KNOWN GAP (0178). Roskam's 0.17·|β| added to
// flightModel.js's CD (not shipped here) gave 1,427 fpm (+79%) at 67.9 KIAS. Both models hold the track
// with only 6-8° of bank at full rudder, so the sink cannot come from tilting the lift: it is the drag.
// Self-checks: the glide has settled (IAS within 0.5 kt of 70); flightModel.js flown with no rudder
// repeats its baseline (797 vs 798 fpm). JSBSim with no rudder wanders (its ailerons alone, uncoordinated:
// 9° off track, +14%), so that check is flightModel.js's only. The slip must not ride the aileron stops
// (under 10% of the window at full throw: a slip limited by the ailerons is not the handbook's, which is
// limited by the rudder's travel).
// Not carded: full LEFT rudder in JSBSim runs out of aileron (mean 0.88, at the stop 15% of the window)
// and turns ~47° off the track; flightModel.js is symmetric. The handbook allows either wing; a fuel-
// starvation slip limit (C172S POH Section 2) is out of scope.
const SLIP_GAPS = { flightModel: new Map([['slipSink', '0178']]), jsbsim: new Map() };
for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S forward slip, FAA-H-8083-3C ch. 9 (${model}, ticket 0176)`, () => {
  const card = (id) => gapCard(SLIP_GAPS[model], id);
  let r;
  beforeAll(async () => {
    useFdm(model === 'jsbsim' ? await nodeJsbsim() : null);
    r = forwardSlip(c172);
    const f = (w) => `${(-w.fpm).toFixed(0)} fpm at ${w.iasKts.toFixed(1)} KIAS, bank ${w.bankRightDeg.toFixed(1)}° right, β ${w.betaDeg.toFixed(1)}°, nose ${w.noseOffTrackDeg.toFixed(1)}° right of the track`;
    console.log(`[c172 ${model}] forward slip: glide ${f(r.baseline)}; slip ${f(r.slip)} (IAS ${r.slip.minIasKts.toFixed(1)}-${r.slip.maxIasKts.toFixed(1)}, `
      + `aileron mean ${r.slip.aileron.toFixed(2)}, ${(100 * r.slip.aileronSaturated).toFixed(0)}% at full throw), worst track ${r.worstTrackDeg.toFixed(1)}°`);
  }, 60000);
  afterAll(() => useFdm(null));

  it('the windows compare like with like: the glide has settled on 70 KIAS (±0.5 kt)' + (model === 'flightModel' ? ', and with no rudder the slip window repeats its sink (±3%)' : ''), () => {
    expect(Math.abs(r.baseline.iasKts - 70)).toBeLessThan(0.5);
    if (model === 'flightModel') {
      const twice = forwardSlip(c172, { rudder: 0 });
      within(-twice.slip.fpm, -r.baseline.fpm, 0.03);
    }
  });

  it('crossed controls, full right rudder and the left wing down: the airplane keeps its track (within 15°) while the nose points 10°+ off it', () => {
    expect(r.slip.rudder).toBe(1);
    expect(r.slip.bankRightDeg).toBeLessThan(-2); // the wing lowered against the rudder
    expect(r.slip.noseOffTrackDeg).toBeGreaterThan(10);
    expect(r.worstTrackDeg).toBeLessThan(15);
    expect(r.slip.aileronSaturated).toBeLessThan(0.1); // the rudder limits the slip, not the ailerons
  });

  it('the slip holds the airspeed: IAS stays within 5 kt of the straight glide\'s, flown with the elevator (it must not gain speed)', () => {
    expect(r.slip.maxIasKts).toBeLessThan(r.baseline.iasKts + 5);
    expect(r.slip.minIasKts).toBeGreaterThan(r.baseline.iasKts - 5);
  });

  card('slipSink')('the slip descends at least 30% faster than the straight glide at the same speed ("dissipate altitude ... without increasing airspeed")', () => {
    expect(-r.slip.fpm).toBeGreaterThan(-r.baseline.fpm * 1.3);
  });
});

// Ticket 0087: the stall recovery drill (src/stallDrill.js) flown headless on both models.
// Entry: clean, idle, wings level, 1 kt/s deceleration from 80 KIAS at 4,500 ft until the
// wing passes its stall angle. Recovery (FAA-H-8083-3C ch. 5): nose down until the angle of
// attack is 4° below the stall, full power, wings level, then a Vy (74 KIAS) climb. Reference:
// POH Fig. 5-3 note 1, "Altitude loss during a stall recovery may be as much as 230 feet".
// The second card holds the stick full back at idle through the stall: never above a D.
const STALL_ALT_M = 4500 * 0.3048;
function stallDrill(recover) {
  const b = Object.assign(makeBody(c172, { kts: 80, altM: STALL_ALT_M, throttle: 0 }), { autoTrim: false });
  const st = createStallDrill();
  const entry = speedHoldPilot((x) => Math.max(20, 80 - x.t));
  const climb = speedHoldPilot(() => 74);
  const sa = stallAoaDeg(c172, 0);
  let noseDown = true, endBank = 0;
  const s = { t: 0, dt: DT, altFt: 0, aglFt: 0, aoaDeg: 0, stallAoaDeg: sa, vsFpm: 0, bankDeg: 0, pullIn: 0, throttle: 0 };
  fly(b, c172, 90, (x, dt) => {
    const { pitchDeg, bankRightDeg } = attitude(x);
    if (st.phase === 'armed') entry(x, dt);
    else if (recover) {
      x.throttle = 1;
      if (noseDown && x.aoaDeg > sa - 4) {
        x.elevInput = elevatorForPitch(pitchDeg - 6, pitchDeg, x.angVel.x);
        x.aileronInput = aileronForBank(0, bankRightDeg, -x.angVel.z);
      } else { noseDown = false; climb(x, dt); }
    } else {
      x.throttle = 0; x.elevInput = -1;
      x.aileronInput = aileronForBank(0, bankRightDeg, -x.angVel.z);
    }
    endBank = bankRightDeg;
  }, (x) => {
    Object.assign(s, { t: x.t, altFt: x.pos.y * M_TO_FT, aglFt: x.pos.y * M_TO_FT, aoaDeg: x.aoaDeg, vsFpm: vsFpm(x), bankDeg: attitude(x).bankRightDeg,
      pullIn: Math.max(0, -x.elevInput), throttle: x.throttle, iasKts: x.iasKts, warnKts: stallWarningKts(c172, 0) });
    stallDrillState(st, s);
    return st.phase === 'complete' || st.phase === 'failed';
  });
  // ...and on up at Vy for 10 s more: it ends level and climbing, not on the edge again.
  if (recover && st.phase === 'complete') fly(b, c172, 10, (x, dt) => { climb(x, dt); endBank = attitude(x).bankRightDeg; });
  return { st, result: gradeStallRecovery(stallResultInput(st)), vsFpm: vsFpm(b), bankDeg: endBank };
}

// Static pitch stability (ticket 0090, was a known gap): before it, flightModel.js's pitch rate
// was the elevator against damping, so with the stick released at the stall the nose stayed
// where it was (10.5°) and the wing sank deeper (α 26° after 7 s); JSBSim, flying our C172
// with Roskam's Cmα −0.89, drops the nose and flies again in ~1 s. Both models now do.
const STALL_GAPS = { flightModel: new Map(), jsbsim: new Map() };

// Released at the stall: idle, stick neutral, wings level. Seconds until the wing flies again.
function releasedAtStall() {
  // Trimmed at 80 kt and pulled to the stall without retrimming, as the POH's stall entry is flown.
  const b = Object.assign(makeBody(c172, { kts: 80, altM: STALL_ALT_M, throttle: 0 }), { autoTrim: false });
  const entry = speedHoldPilot((x) => Math.max(20, 80 - x.t));
  const sa = stallAoaDeg(c172, 0);
  let stallT = null, flyingS = null;
  fly(b, c172, 60, (x, dt) => {
    if (stallT === null) { entry(x, dt); if (x.aoaDeg > sa) stallT = x.t; return; }
    x.elevInput = 0;
    x.aileronInput = aileronForBank(0, attitude(x).bankRightDeg, -x.angVel.z);
  }, (x) => {
    if (stallT !== null && x.aoaDeg < sa - 3) flyingS = x.t - stallT;
    return flyingS !== null || (stallT !== null && x.t - stallT > 10);
  });
  return flyingS;
}

for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S stall recovery drill (${model}, ticket 0087)`, () => {
  beforeAll(async () => useFdm(model === 'jsbsim' ? await nodeJsbsim() : null));
  afterAll(() => useFdm(null));
  const card = (id) => gapCard(STALL_GAPS[model], id);

  card('release')('released at the stall, the nose drops by itself and the wing flies again within 2 s (static stability, Roskam Cmα)', () => {
    const s = releasedAtStall();
    expect(s).not.toBeNull();
    expect(s).toBeLessThanOrEqual(2);
  });

  it('nose down, full power, wings level: recovers level and climbing inside the POH\'s 230 ft, graded A or S', () => {
    const { st, result, vsFpm: vs, bankDeg } = stallDrill(true);
    console.log(`[c172 ${model}] stall recovery: lost ${(st.stallFt - st.lowFt).toFixed(0)} ft, flying again in ${st.recoverS?.toFixed(2)} s, `
      + `${result.grade} ${result.score}, climbing ${vs.toFixed(0)} fpm`);
    expect(st.phase).toBe('complete');
    expect(st.stallFt - st.lowFt).toBeLessThanOrEqual(230);
    expect(vs).toBeGreaterThan(300);
    expect(Math.abs(bankDeg)).toBeLessThan(5);
    expect(st.secondary).toBe(false);
    expect(['S', 'A']).toContain(result.grade);
  });

  it('holding the stick full back through the stall never grades above D', () => {
    const { st, result } = stallDrill(false);
    console.log(`[c172 ${model}] stick held back: ${st.phase}, ${st.stalledS.toFixed(1)} s stalled, lost ${(st.stallFt - st.lowFt).toFixed(0)} ft, ${result.grade} ${result.score}`);
    expect(['complete', 'failed']).toContain(st.phase);
    expect(result.grade).toBe('D');
  });
});

// Full back stick after the stall (tickets 0094, 0109): idle, wings level, the stick held full back
// from the stall for 30 s. Before 0090 flightModel.js locked at α 90°; after it, it cycled between
// α ~13° and ~69° (a falling leaf); with 0102's stiffer pitch it settled, but at α 39.7-41.9° (JSBSim
// 41.6°): Roskam's linear Cmα and Cmδe give full stick 36.7° of α past the trim at any angle. 0109
// (src/pitchBreak.js) breaks both models past the stall from NASA's rotary-balance tunnel data for
// high-wing GA singles (CR-3097 model B, CR-3201 model C, static points): the up elevator keeps a
// quarter to a half of its power past α 18° and the Cm breaks nose down at the stall, so full back
// stick balances just past it, α ~16-18° on the reports' own tables. Pinned: no falling leaf, both
// models in that band, and the two agree (both carry the same tables).
function fullBackAfterStall(flaps = 0) {
  const b = Object.assign(makeBody(c172, { kts: 80, altM: STALL_ALT_M, throttle: 0, flaps }), { autoTrim: false });
  const entry = speedHoldPilot((x) => Math.max(20, 80 - x.t));
  const sa = stallAoaDeg(c172, flaps);
  let stallT = null;
  const late = [];
  fly(b, c172, 60, (x, dt) => {
    if (stallT === null) { entry(x, dt); if (x.aoaDeg > sa) stallT = x.t; return; }
    x.throttle = 0; x.elevInput = -1;
    x.aileronInput = aileronForBank(0, attitude(x).bankRightDeg, -x.angVel.z);
  }, (x) => {
    if (stallT !== null && x.t - stallT > 20) late.push(x.aoaDeg);
    return stallT !== null && x.t - stallT > 30;
  });
  return { minA: Math.min(...late), maxA: Math.max(...late), meanA: late.reduce((a, v) => a + v, 0) / late.length };
}

describe('Cessna 172S full back stick after the stall (both models, tickets 0094, 0109)', () => {
  afterAll(() => useFdm(null));
  it('no falling leaf: α settles (swings under 5° in the last 10 s) at 15-20°, where NASA CR-3097/CR-3201 balance full up elevator, and flightModel.js is within 3° of JSBSim', async () => {
    useFdm(null);
    const fm = fullBackAfterStall();
    useFdm(await nodeJsbsim());
    const jsb = fullBackAfterStall();
    useFdm(null);
    for (const [name, r] of [['flightModel', fm], ['jsbsim', jsb]]) {
      console.log(`[c172 ${name}] full back after the stall: α ${r.minA.toFixed(1)}-${r.maxA.toFixed(1)}° in the last 10 s (mean ${r.meanA.toFixed(1)}°)`);
      expect(r.maxA - r.minA).toBeLessThan(5);
      expect(r.minA).toBeGreaterThanOrEqual(15);
      expect(r.maxA).toBeLessThanOrEqual(20);
    }
    expect(Math.abs(fm.meanA - jsb.meanA)).toBeLessThan(3);
  }, 30000);
  it('flaps 10, 20 and 30: full back stick after the stall settles at α 15-20° too (flightModel.js)', () => {
    useFdm(null);
    for (const flaps of [1, 2, 3]) {
      const r = fullBackAfterStall(flaps);
      console.log(`[c172 flightModel] flaps ${flaps * 10} full back after the stall: α ${r.minA.toFixed(1)}-${r.maxA.toFixed(1)}°`);
      expect(r.maxA - r.minA).toBeLessThan(5);
      expect(r.minA).toBeGreaterThanOrEqual(15);
      expect(r.maxA).toBeLessThanOrEqual(20);
    }
  });
});

// Hands off, trimmed (ticket 0090): bumped 10 kt fast and let go, a stable airplane trades the
// speed for height and back in a damped phugoid and settles on the speed it is trimmed for,
// not on an attitude. Stick neutral throughout, wings held level, trim and power left alone.
function handsOffUpset(kts) {
  const altM = 1500;
  const throttle = trimThrottle(c172, kts * KTS_TO_MPS, 0, 0, true, airAt(altM));
  const b = Object.assign(makeBody(c172, { kts, altM, throttle }), { autoTrim: false });
  fly(b, c172, 1, (x) => { x.elevInput = 0; });
  const pitch0 = attitude(b).pitchDeg;
  b.vel.multiplyScalar((kts + 10) / kts);
  let maxPitch = -90;
  fly(b, c172, 180, (x) => {
    x.elevInput = 0;
    x.aileronInput = aileronForBank(0, attitude(x).bankRightDeg, -x.angVel.z);
    maxPitch = Math.max(maxPitch, attitude(x).pitchDeg);
  });
  return { iasKts: b.iasKts, noseUpDeg: maxPitch - pitch0 };
}

// flightModel.js only: the upset is written into the body's velocity, which JSBSim (with its
// own Cmα, out of the ticket's scope) keeps in its own state and would not see.
const model = 'flightModel';
describe('Cessna 172S hands off in trim (flightModel, ticket 0090)', () => {
  for (const kts of [70, 90, 110]) it(`trimmed at ${kts} KIAS, 10 kt fast and let go: the nose comes up and the speed is back within 2 kt in 3 min`, () => {
    const { iasKts, noseUpDeg } = handsOffUpset(kts);
    console.log(`[c172 ${model}] hands off at ${kts} kt: ${iasKts.toFixed(1)} kt after 3 min, nose up ${noseUpDeg.toFixed(1)}°`);
    expect(noseUpDeg).toBeGreaterThan(2);
    expect(Math.abs(iasKts - kts)).toBeLessThan(2);
  });
});

// Pitch trim (ticket 0094): trimmed level at one speed, the pilot rolls the trim (trim.js
// trimStep at its rate, the stick never touched) until it reads the new speed, sets the power
// for level flight there and lets go. A stable airplane settles on the trimmed speed (0090).
function retrim(fromKts, toKts) {
  const altM = 1500;
  const b = Object.assign(makeBody(c172, { kts: fromKts, altM, throttle: trimThrottle(c172, fromKts * KTS_TO_MPS, 0, 0, true, airAt(altM)) }),
    { autoTrim: false, trimAlphaDeg: trimAoaDeg(c172, fromKts * KTS_TO_MPS, 0) });
  const dir = toKts < fromKts ? 1 : -1; // slower = nose-up trim
  const reads = () => trimSpeedKts(c172, b.trimAlphaDeg, 0);
  let trimS = 0;
  const handsOff = (x) => { x.elevInput = 0; x.aileronInput = aileronForBank(0, attitude(x).bankRightDeg, -x.angVel.z); };
  fly(b, c172, 1, handsOff);
  b.throttle = trimThrottle(c172, toKts * KTS_TO_MPS, 0, 0, true, airAt(altM));
  fly(b, c172, 10, (x, dt) => {
    handsOff(x);
    if (dir > 0 ? reads() > toKts : reads() < toKts) { x.trimAlphaDeg = trimStep(x.trimAlphaDeg, dir, dt, c172, 0); trimS += dt; }
  });
  fly(b, c172, 180, handsOff);
  return { trimS, readsKts: reads(), iasKts: b.iasKts };
}

describe('Cessna 172S pitch trim (flightModel, ticket 0094)', () => {
  for (const [from, to] of [[90, 70], [70, 90]]) it(`trimmed at ${from} KIAS, rolled to read ${to} and let go: within 2 kt of ${to} after 3 min, the trim run under 3 s`, () => {
    const r = retrim(from, to);
    console.log(`[c172 flightModel] trim ${from} → ${to}: ${r.trimS.toFixed(1)} s of trim, reads ${r.readsKts.toFixed(1)}, ${r.iasKts.toFixed(1)} kt after 3 min hands off`);
    expect(r.trimS).toBeLessThan(3);
    expect(Math.abs(r.readsKts - to)).toBeLessThan(0.5);
    expect(Math.abs(r.iasKts - to)).toBeLessThan(2);
  });
});

// Phugoid period (validator, ticket 0102). Lanchester's constant-energy approximation, T = pi*sqrt(2)*V/g
// (Lanchester 1908; Etkin & Reid, Dynamics of Flight, the phugoid approximation), is the period of a
// drag-free exchange of speed and height. Drag lengthens a real phugoid, but at a Cessna's L/D it only
// stretches it by tens of percent, so a stick-fixed C172 sits between 1x and about 1.6x of it. Measured
// on the 0090 upset (10 kt fast, stick neutral, trim and power left alone) as the mean spacing of the
// airspeed's maxima. The reference is a bound from the approximation, not a C172 flight-test number
// (the POH publishes none): the card pins the physics, not a handbook figure.
function phugoidPeriodS(kts) {
  const altM = 1500;
  const throttle = trimThrottle(c172, kts * KTS_TO_MPS, 0, 0, true, airAt(altM));
  const b = Object.assign(makeBody(c172, { kts, altM, throttle }), { autoTrim: false });
  fly(b, c172, 1, (x) => { x.elevInput = 0; });
  b.vel.multiplyScalar((kts + 10) / kts);
  const ias = [];
  for (let i = 0; i < 240; i++) {
    fly(b, c172, 0.5, (x) => { x.elevInput = 0; x.aileronInput = aileronForBank(0, attitude(x).bankRightDeg, -x.angVel.z); });
    ias.push(b.iasKts);
  }
  const peaks = [];
  for (let i = 1; i < ias.length - 1; i++) if (ias[i] > ias[i - 1] && ias[i] >= ias[i + 1] && ias[i] > kts + 0.5) peaks.push(i * 0.5);
  return peaks.length > 1 ? (peaks[peaks.length - 1] - peaks[0]) / (peaks.length - 1) : null;
}

describe('Cessna 172S phugoid period (flightModel, ticket 0102)', () => {
  const lanchester = (kts) => Math.PI * Math.SQRT2 * kts * KTS_TO_MPS / 9.80665;
  // Closed by 0102: 33 / 42 / 56 s (1.9-2.2x) with the C172's soft pitch stiffness, 23 / 29 / 37 s
  // (1.3-1.4x) with it four times stiffer (aircraft.js pitchAuthority).
  for (const kts of [75, 90, 110]) it(`at ${kts} KIAS the period is 1.0-1.6x Lanchester's pi*sqrt(2)*V/g`, () => {
    const T = phugoidPeriodS(kts);
    const ref = lanchester(kts);
    console.log(`[c172 flightModel] phugoid at ${kts} kt: ${T?.toFixed(1)} s vs Lanchester ${ref.toFixed(1)} s (${(T / ref).toFixed(2)}x)`);
    expect(T).not.toBeNull();
    expect(T).toBeGreaterThanOrEqual(ref);
    expect(T).toBeLessThanOrEqual(1.6 * ref);
  });
});

// Stick-fixed takeoff (0090), the trim set as main.js's takeoff spawn sets it (flaps 1: 1.2 Vr;
// 0141 trims for Vy only flaps up): full power and a neutral stick never rotate the Cessna by themselves before 1.4 Vr,
// and with the stick held back the nose comes up near Vr as before.
function stickFixedNoseLiftKts(elev) {
  const b = Object.assign(makeBody(c172, { flaps: 1, throttle: 1 }), { autoTrim: false, trimAlphaDeg: takeoffTrimAoaDeg(c172, 1) });
  let liftKts = null;
  fly(b, c172, 60, (x) => { x.elevInput = x.iasKts >= c172.vrKts ? elev : 0; x.brakesOn = false; },
    (x) => { if (x.t > 1 && !noseWheelOn(x)) liftKts = x.iasKts; return liftKts !== null; });
  return liftKts;
}

describe('Cessna 172S stick-fixed takeoff (flightModel, ticket 0090)', () => {
  it('takeoff trim, neutral stick: the nose wheel stays down until 1.4 Vr; full back stick at Vr lifts it within 8 kt', () => {
    const hands = stickFixedNoseLiftKts(0);
    const pulled = stickFixedNoseLiftKts(-1);
    console.log(`[c172 flightModel] stick-fixed nose lift: neutral ${hands?.toFixed(0)} kt, pulled at Vr ${pulled?.toFixed(0)} kt`);
    expect(hands === null || hands > 1.4 * c172.vrKts).toBe(true);
    expect(pulled).not.toBeNull();
    expect(pulled).toBeLessThan(c172.vrKts + 8);
  });
});

// Full aft stick at Vr (ticket 0144): a keyboard or touch player yanks the stick fully back the
// moment the Cessna reaches 55 KIAS (through the game's 10/s stick lag) and holds it. The rotation
// rate is the elevator against the mains' weight (gear.js tailVsMainsAccel) and the pitch damping;
// the cross-check is our JSBSim C172 (Roskam's Cmδe −1.28, Cmq −12.4) flying the same step. The
// tail (gear.js spec.gear.tail, JSBSim's TAIL contact) meets the runway at 15° about the mains:
// before 0144 nothing stopped the rotation once the mains were up (pitch was clamped only while
// a wheel touched, and snapped from ~45° back to 15° on the next touch), so the tail went ~2.1 m
// into the runway at ~57°. The tail point here is a literal, so the card holds against old code.
const TAIL_AFT_M = 3.297, TAIL_UP_M = 0.884; // c172.xml TAIL vs the main tyres' contact
const _tail = new Vector3();
function fullAftAtVr(flaps, seconds = 8) {
  const b = Object.assign(makeBody(c172, { flaps, throttle: 1 }), { autoTrim: false, apMaster: false, trimAlphaDeg: takeoffTrimAoaDeg(c172, flaps) });
  let t0 = null, rotQ = 0, lowTailM = Infinity, peakLowDeg = 0, peakAoaDeg = 0;
  fly(b, c172, 40 + seconds, (x, dt) => {
    if (t0 === null && x.iasKts >= c172.vrKts) t0 = x.t;
    x.elevInput += ((t0 === null ? 0 : -1) - x.elevInput) * Math.min(1, dt * 10);
  }, (x) => {
    if (t0 === null) return false;
    const pitch = attitude(x).pitchDeg;
    // The rotation on the runway: the pitch rate until the nose is 12° up (short of the tail).
    if (pitch < 12) rotQ = Math.max(rotQ, x.angVel.x * 180 / Math.PI);
    if (radioAltitudeM(x, c172) < 5 / M_TO_FT) peakLowDeg = Math.max(peakLowDeg, pitch);
    peakAoaDeg = Math.max(peakAoaDeg, x.aoaDeg);
    if (!noseWheelOn(x) && x.wheelLoads) {
      _tail.set(0, -(c172.gearHeight + c172.gear.strokeM) + TAIL_UP_M, c172.gear.mainZ + TAIL_AFT_M).applyQuaternion(x.quat);
      lowTailM = Math.min(lowTailM, x.pos.y + _tail.y - x.groundY);
    }
    return x.t - t0 >= seconds;
  });
  return { rotQ, lowTailM, peakLowDeg, peakAoaDeg };
}

describe('Cessna 172S full aft stick at Vr (ticket 0144)', () => {
  afterAll(() => useFdm(null));
  for (const flaps of [0, 1]) {
    it(`flaps ${flaps * 10}: the rotation's pitch rate is within 30% of JSBSim's C172 for the same step`, async () => {
      useFdm(null);
      const fm = fullAftAtVr(flaps, 1.5);
      useFdm(await nodeJsbsim());
      const jsb = fullAftAtVr(flaps, 1.5);
      useFdm(null);
      console.log(`[c172] full aft at Vr flaps ${flaps * 10}: rotation ${fm.rotQ.toFixed(1)}°/s, JSBSim ${jsb.rotQ.toFixed(1)}°/s`);
      within(fm.rotQ, jsb.rotQ, 0.3);
    }, 30000);
    it(`flaps ${flaps * 10}: held for 8 s, the tail meets the runway and stops there (never 15 cm into it; 2.1 m before 0144)`, () => {
      useFdm(null);
      const r = fullAftAtVr(flaps);
      console.log(`[c172 flightModel] full aft at Vr flaps ${flaps * 10}: tail ${(r.lowTailM * 100).toFixed(1)} cm from the runway at its lowest, peak pitch ${r.peakLowDeg.toFixed(1)}° with the wheels under 5 ft`);
      // JSBSim's 20,000 lb/ft spring under a ~40 kN strike off a stalled hop: ~11 cm.
      expect(r.lowTailM).toBeGreaterThan(-0.15);
    });
    // The game's sub-step runs 1/180 s at 60 fps down to 1/60 s on a slow phone (main.js): a
    // tail damper stiff for its ~120 kg of effective mass overshot at 1/60 s (device panel: the
    // nose thrown down at 260°/s, 112 kN on the tail). The same yank flies the same at both.
    it(`flaps ${flaps * 10}: the tail strike is the same at 1/60 s and 1/180 s sub-steps (no energy gained on a slow phone)`, () => {
      useFdm(null);
      const strike = (dt) => {
        const b = Object.assign(makeBody(c172, { flaps, throttle: 1 }), { autoTrim: false, apMaster: false, trimAlphaDeg: takeoffTrimAoaDeg(c172, flaps) });
        let t = 0, t0 = null, tailN = 0, downQ = 0;
        while (t0 === null || t - t0 < 8) {
          if (t0 === null && b.iasKts >= c172.vrKts) t0 = t;
          b.elevInput += ((t0 === null ? 0 : -1) - b.elevInput) * Math.min(1, dt * 10);
          stepFlightModel(b, c172, dt);
          t += dt;
          tailN = Math.max(tailN, b.wheelLoads?.[3] ?? 0);
          downQ = Math.min(downQ, b.angVel.x * 180 / Math.PI);
        }
        return { tailN, downQ };
      };
      const fine = strike(1 / 180), slow = strike(1 / 60);
      console.log(`[c172 flightModel] tail strike flaps ${flaps * 10}: 1/180 s ${(fine.tailN / 1000).toFixed(1)} kN, ${fine.downQ.toFixed(0)}°/s; 1/60 s ${(slow.tailN / 1000).toFixed(1)} kN, ${slow.downQ.toFixed(0)}°/s`);
      expect(fine.tailN).toBeGreaterThan(0);
      // The hops diverge with the step, so the peaks differ either way; gaining energy is worse at 1/60 s.
      expect(slow.tailN).toBeLessThan(1.3 * fine.tailN);
      expect(-slow.downQ).toBeLessThan(1.3 * -fine.downQ);
    });
    // Before 0109 both models pitched on past 30° a few feet up (the elevator's linear 36.7° of α);
    // with the post-stall break both peak lower. 0170 measured the rest against JSBSim, same step, and
    // dropped the old card's "under 20°": that bound was 0144's estimate, and JSBSim itself is 20.0 / 21.7°.
    // - The angle of attack: before 0202 flightModel.js overshot full back stick's ~19° (20.4 / 20.1° at flaps
    //   0 / 10, JSBSim 18.9 / 19.1°): it had no α-rate damping (its pitch damping, 0102, is under a third of
    //   Roskam's Cmq + Cmα̇ at Vr). With Roskam's Cmα̇ −5.2, as JSBSim flies it (0202): 18.9 / 18.7°.
    // - The pitch: the rest of the 3-5° is the flight path. JSBSim's lift table is aero.js's POH stall-speed fit
    //   (OAERO), which already holds the trimmed elevator's download; until 0203 it added Roskam's CLδe 0.43 on
    //   the whole elevator (full up: −0.21 CL) and peaked at 20.0 / 21.7°. 0203 counts only the deflection beyond
    //   trim (−0.11 to −0.18 CL at full up): 21.1 / 22.6°. flightModel.js had no elevator lift at all (23.3 / 24.4°)
    //   until 0214 counted the same CLδe beyond its own trimmed elevator (flightModel.js elevatorLiftCl): 21.8 / 23.7°.
    it(`flaps ${flaps * 10}, held: the peak angle of attack within 0.75° of JSBSim's C172 (Roskam's Cmα̇, 0202)`, async () => {
      useFdm(null);
      const fm = fullAftAtVr(flaps);
      useFdm(await nodeJsbsim());
      const jsb = fullAftAtVr(flaps);
      useFdm(null);
      console.log(`[c172] full aft at Vr flaps ${flaps * 10}: peak α ${fm.peakAoaDeg.toFixed(1)}°, JSBSim ${jsb.peakAoaDeg.toFixed(1)}°; peak pitch under 5 ft ${fm.peakLowDeg.toFixed(1)}°, JSBSim ${jsb.peakLowDeg.toFixed(1)}°`);
      expect(Math.abs(fm.peakAoaDeg - jsb.peakAoaDeg)).toBeLessThanOrEqual(0.75);
    }, 30000);
    it(`flaps ${flaps * 10}, held: peak pitch while the wheels are under 5 ft within 1.5° of JSBSim's C172 (Roskam's CLδe beyond trim, 0214)`, async () => {
      useFdm(null);
      const fm = fullAftAtVr(flaps);
      useFdm(await nodeJsbsim());
      const jsb = fullAftAtVr(flaps);
      useFdm(null);
      expect(Math.abs(fm.peakLowDeg - jsb.peakLowDeg)).toBeLessThanOrEqual(1.5);
    }, 30000);
  }
});

// The elevator's lift beyond trim (0214) switched on in full the step the wheels left: a pull's 0.05-0.19 CL put them
// straight back down ~20 ms later (the validation panel). It fades in over 0.5 s after lift-off, so a held partial pull
// leaves the runway once, at either sub-step.
describe('Cessna 172S lift-off with a held pull: the wheels leave once (ticket 0214)', () => {
  for (const hz of [60, 180]) it(`20-60% pulls from Vr at 1/${hz} s: one lift-off, no touch back`, () => {
    for (const pull of [0.2, 0.4, 0.6]) {
      const dt = 1 / hz;
      const b = Object.assign(makeBody(c172, { flaps: 1, throttle: 1 }), { autoTrim: false, apMaster: false, trimAlphaDeg: takeoffTrimAoaDeg(c172, 1) });
      let t = 0, t0 = null, toggles = 0, was = true;
      while (t0 === null || t - t0 < 10) {
        if (t0 === null && b.iasKts >= c172.vrKts) t0 = t;
        b.elevInput += ((t0 === null ? 0 : -pull) - b.elevInput) * Math.min(1, dt * 10);
        stepFlightModel(b, c172, dt);
        t += dt;
        if (t0 !== null && b.onGround !== was) toggles++;
        was = b.onGround;
      }
      expect(toggles, `${pull * 100}% pull`).toBe(1);
    }
  });
});

// Takeoff trim, hands off after the rotation (ticket 0141). Cessna 172S POH Section 4: the
// before-takeoff checklist sets the elevator trim for takeoff; Normal Takeoff rotates at 55 KIAS
// and climbs at 70-80 KIAS; Vy 74 KIAS (flaps up, sea level). The pilot flies Pilot as main.js
// does: full power, at Vr the stick pulls the nose to a lift-off attitude through the game's 10/s
// stick lag (an idealised stick or gamepad pilot; a keyboard is full deflection only, 0144), the
// hold-to-trim stand-in trims the pull's pressure away over ~8 s (main.js, until the player first
// trims; `standIn: false` is a player who touched the trim), and the stick is let go at "positive
// rate" (aero.js takeoffCalloutIndex: wheels > 5 ft, > 300 fpm). Then hands off for 60 s. The
// model's phugoid is barely damped (period ~22 s), so the speed swings ±4-7 kt about its mean.
const POH_VY_KTS = 74; // literal, so a card run against an older trim still has its bounds
function handsOffTakeoff(flaps, pitchDeg, { trimAlphaDeg = takeoffTrimAoaDeg(c172, flaps), standIn = true } = {}) {
  const b = Object.assign(makeBody(c172, { flaps, throttle: 1 }), { autoTrim: false, apMaster: false, trimAlphaDeg });
  const warnKts = stallWarningKts(c172, flaps);
  let rel = null, h0 = 0, warned = false, landed = false, lo = Infinity, hi = 0, sum = 0, n = 0;
  const wheelsFt = (x) => Math.max(0, (x.pos.y - c172.gearHeight) * M_TO_FT);
  fly(b, c172, 150, (x, dt) => {
    let target = 0;
    if (rel === null) {
      if (x.iasKts >= c172.vrKts) x.rotating = true;
      if (x.rotating) target = elevatorForPitch(pitchDeg, attitude(x).pitchDeg, x.angVel.x);
      if (!x.onGround && wheelsFt(x) > 5 && vsFpm(x) > 300) { rel = x.t; h0 = wheelsFt(x); }
    }
    x.elevInput += (target - x.elevInput) * Math.min(1, dt * 10);
    // Hands off in pitch only: the wings are held level against the prop's torque (0194), which
    // hands-off rolls it left, and a bank drops the nose: that is not the trim this card tests.
    x.aileronInput = aileronForBank(0, attitude(x).bankRightDeg, -x.angVel.z) + (x.propAil ?? 0);
    if (standIn && rel === null && Math.abs(x.elevInput) > 0.05) {
      x.trimAlphaDeg = clampTrim(x.trimAlphaDeg + (x.aoaDeg - x.trimAlphaDeg) * dt / 8, x.trimAlphaDeg, c172, x.flapsIndex);
    }
    if (rel !== null) {
      if (isStallWarning(x.iasKts, warnKts, x.onGround)) warned = true;
      if (x.onGround) landed = true;
      if (x.t - rel >= 30) { lo = Math.min(lo, x.iasKts); hi = Math.max(hi, x.iasKts); sum += x.iasKts; n++; }
    }
  }, (x) => rel !== null && x.t - rel >= 60);
  return { rel, gainFt: wheelsFt(b) - h0, lo, hi, meanKts: sum / n, warned, landed };
}
const fmtTakeoff = (r) => `+${r.gainFt.toFixed(0)} ft in 60 s, ${r.lo.toFixed(1)}-${r.hi.toFixed(1)} (mean ${r.meanKts.toFixed(1)}) KIAS from 30 s, warned ${r.warned}, back on the runway ${r.landed}`;
// The card: climbing, no stall warning, never back on the runway, the mean from 30 s within Vy
// ±10 kt, the trough at 63+ KIAS (the warning + 5 kt) and the crest under Vy + 10.
const meetsTakeoffCard = (r) => r.rel !== null && !r.warned && !r.landed && r.gainFt >= 500
  && Math.abs(r.meanKts - POH_VY_KTS) <= 10 && r.lo >= 63 && r.hi <= POH_VY_KTS + 10;

describe('Cessna 172S takeoff trim, hands off after the rotation (flightModel, ticket 0141)', () => {
  for (const standIn of [true, false]) for (const pitchDeg of [6, 7, 8, 9]) {
    it(`flaps up, rotated to ${pitchDeg}° and let go at positive rate${standIn ? '' : ' (trim touched: no stand-in)'}: climbs 500+ ft in 60 s about Vy, no stall warning, never back on the runway (POH Sec. 4/5)`, () => {
      const r = handsOffTakeoff(0, pitchDeg, { standIn });
      console.log(`[c172 flightModel] hands-off takeoff flaps 0 ${pitchDeg}° stand-in ${standIn}: ${fmtTakeoff(r)}`);
      expect(meetsTakeoffCard(r)).toBe(true);
    });
  }
  // The proof the card tests the change: the old spawn trim (1.2 Vr, 66 kt) fails it at every rotation.
  it('the old 1.2 Vr takeoff trim fails the same card flaps up at every rotation (6-9°)', () => {
    for (const pitchDeg of [6, 7, 8, 9]) {
      const r = handsOffTakeoff(0, pitchDeg, { trimAlphaDeg: trimAoaDeg(c172, c172.vrKts * 0.617, 0) });
      console.log(`[c172 flightModel] hands-off takeoff flaps 0 ${pitchDeg}° on the old 1.2 Vr trim: ${fmtTakeoff(r)}`);
      expect(meetsTakeoffCard(r)).toBe(false);
    }
  });
  // Flaps 10 keeps 1.2 Vr (trim.js): Vy's lower nose leaves a held partial pull (touch, gamepad)
  // short of speed and back on the runway (device panel, #177). 0144's tail contact stops the
  // rotation on the runway; 0109 broke the stall; 0170 measured the rest (the full-aft cards above).
  it('logs flaps 10 and the over-rotations (10-12°) it does not card', () => {
    for (const [flaps, pitches] of [[1, [6, 7, 8, 9, 10, 11, 12]], [0, [10, 11, 12]]]) for (const pitchDeg of pitches) {
      const r = handsOffTakeoff(flaps, pitchDeg);
      console.log(`[c172 flightModel] hands-off takeoff flaps ${flaps} ${pitchDeg}° (not carded): ${fmtTakeoff(r)}`);
      expect(r.rel).not.toBeNull();
    }
  });
});

// A held partial pull (touch, gamepad; 0144's criterion): 40-100% of the stick held from Vr until
// "positive rate" (wheels > 5 ft, > 300 fpm), then let go, on Vy's trim at flaps 10. 0144 hoped it would
// climb away; after 0109's post-stall break it settles back onto the runway with no stall warning, and
// 0170 measured why: it is let go at 57-64 KIAS, 10-17 kt under the 74 KIAS the trim flies, and the nose
// drops to find that speed with no height to spare. JSBSim's C172 (Roskam's derivatives) does the same at
// every pull. So the premise did not hold, and the card is now the agreement: back on the runway in both
// models, no stall warning in flightModel.js. The POH's way (Sec. 4: climb at 70-80 KIAS) is to hold the
// attitude until the speed comes up, which the hands-off cards above fly. The game's flaps-10 spawn keeps
// 1.2 Vr's trim (trim.js), where flightModel.js climbs away from a 50-60% pull (40% and 80% warn; 80% settles back).
function heldPullTakeoff(pull, flaps, trimKts = POH_VY_KTS) {
  const b = Object.assign(makeBody(c172, { flaps, throttle: 1 }), { autoTrim: false, apMaster: false, trimAlphaDeg: trimAoaDeg(c172, trimKts * KTS_TO_MPS, flaps) });
  const warnKts = stallWarningKts(c172, flaps);
  let rel = null, relKts = 0, warned = false, landed = false;
  fly(b, c172, 150, (x, dt) => {
    if (rel === null && !x.onGround && radioAltitudeM(x, c172) * M_TO_FT > 5 && vsFpm(x) > 300) { rel = x.t; relKts = x.iasKts; }
    x.elevInput += ((rel === null && x.iasKts >= c172.vrKts ? -pull : 0) - x.elevInput) * Math.min(1, dt * 10);
    if (rel !== null) { warned ||= isStallWarning(x.iasKts, warnKts, x.onGround); landed ||= x.onGround; }
  }, (x) => rel !== null && x.t - rel >= 60);
  return { rel, relKts, warned, landed };
}
describe('Cessna 172S held partial pull at Vr, flaps 10 on Vy trim (ticket 0144, retargeted by 0170)', () => {
  afterAll(() => useFdm(null));
  it('a 40-100% pull held to positive rate, then let go 10+ kt under the trim speed, settles back onto the runway, as JSBSim\'s C172 does', async () => {
    for (const pull of [0.4, 0.6, 0.8, 1]) {
      useFdm(null);
      const fm = heldPullTakeoff(pull, 1);
      useFdm(await nodeJsbsim());
      const jsb = heldPullTakeoff(pull, 1);
      useFdm(null);
      console.log(`[c172] held ${pull * 100}% pull, flaps 10, Vy trim: let go at ${fm.relKts.toFixed(1)} KIAS, warned ${fm.warned}, back on the runway ${fm.landed}; JSBSim at ${jsb.relKts.toFixed(1)} KIAS, back on the runway ${jsb.landed}`);
      expect(fm.rel).not.toBeNull();
      expect(POH_VY_KTS - fm.relKts).toBeGreaterThanOrEqual(10);
      expect(jsb.landed).toBe(true);
      expect(fm.landed).toBe(true);
      expect(fm.warned).toBe(false);
    }
  }, 60000);
  it('logs the same pulls on the game\'s flaps-10 takeoff trim (1.2 Vr, trim.js)', () => {
    for (const pull of [0.4, 0.5, 0.6, 0.8]) {
      const r = heldPullTakeoff(pull, 1, c172.vrKts * 1.2);
      console.log(`[c172 flightModel] held ${pull * 100}% pull, flaps 10, 1.2 Vr trim (not carded): let go at ${r.relKts.toFixed(1)} KIAS, warned ${r.warned}, back on the runway ${r.landed}`);
      expect(r.rel).not.toBeNull();
    }
  });
});

// Dead-stick challenge (ticket 0036). POH Section 3, engine failure during flight: "Airspeed 68
// KIAS (best glide)"; Fig. 3-1 Maximum Glide: 1.5 NM per 1,000 ft (~9:1), flaps up, prop
// windmilling, zero wind. The failed engine makes no power whatever the throttle says.
for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S engine failure (${model}, ticket 0036)`, () => {
  beforeAll(async () => useFdm(model === 'jsbsim' ? await nodeJsbsim() : null));
  afterAll(() => useFdm(null));

  it('engine failed, throttle full forward: no power, and it glides 8:1 to 11:1 at 68 KIAS (POH Fig. 3-1)', () => {
    const g = Object.assign(makeBody(c172, { kts: 68, altM: 1067, throttle: 1 }), { engineFailed: true });
    const pilot = speedHoldPilot(() => c172.vGlideKts);
    fly(g, c172, 60, pilot);
    const h0 = g.pos.y, d0 = g.distM;
    fly(g, c172, 30, pilot);
    const ratio = (g.distM - d0) / (h0 - g.pos.y);
    console.log(`[c172 ${model}] engine out, throttle 1: glide ${ratio.toFixed(1)}:1, ${vsFpm(g).toFixed(0)} fpm at ${g.iasKts.toFixed(0)} KIAS`);
    expect(g.throttle).toBe(1);
    expect(ratio).toBeGreaterThanOrEqual(8);
    expect(ratio).toBeLessThanOrEqual(11);
  });
});

// The challenge as spawned (missions.js): 3,500 ft above the ground, 2 NM abeam the middle of
// Addison's runway on a left downwind for 16 at 75 KIAS, engine dead. A tight pattern at 68
// KIAS (downwind to 0.5 NM before the threshold, base, a 1 NM final) gets there ~950 ft high:
// the height is the puzzle. Flown the way the coach (deadStick.js) says, gliding on until it
// says turn, then to the runway line (Kid's hands-off guide steers exactly this), and landing
// flaps when it says "high" on final, it crosses the threshold at a normal height. Flat ground.
function deadStickPattern(mode) {
  const m = missionByKey(DEADSTICK_KEY);
  const end = runwayEnd('KADS', '16');
  const b = Object.assign(makeBody(c172, { kts: m.kias, altM: m.aglFt * 0.3048 }), { engineFailed: true });
  const yaw = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -m.hdg * Math.PI / 180);
  b.quat.premultiply(yaw);
  b.vel.applyQuaternion(yaw);
  b.pos.x = m.pos[0]; b.pos.z = m.pos[1];
  const d = { x: Math.sin(end.hdgT * Math.PI / 180), z: -Math.cos(end.hdgT * Math.PI / 180) };
  const at = (beforeM, rightM) => ({ x: end.thrX - d.x * beforeM - d.z * rightM, z: end.thrZ - d.z * beforeM + d.x * rightM });
  const wps = [at(926, -3704), at(1852, 0), at(-300, 0)];
  let wp = 0;
  const hold = speedHoldPilot(() => c172.vGlideKts);
  const st = createDeadStick(0), guide = {};
  const prompts = [];
  let overFt = null, maxDistNm = 0, lined = false;
  fly(b, c172, 600, (x, dt) => {
    hold(x, dt);
    const track = Math.atan2(x.vel.x, -x.vel.z) * 180 / Math.PI;
    const sim = { simTime: x.t, iasKts: x.iasKts, aglFt: x.pos.y * M_TO_FT, pos: x.pos, vel: x.vel, flapsIndex: x.flapsIndex, gsKts: x.gsKts, tasKts: x.tasKts, assist: 'pilot' };
    const p = deadStickPrompt(st, sim);
    if (p && p !== prompts[prompts.length - 1]) prompts.push(p);
    let bank;
    if (mode === 'tight') {
      if (wp < 2 && Math.hypot(wps[wp].x - x.pos.x, wps[wp].z - x.pos.z) < 250) wp++;
      const brg = Math.atan2(wps[wp].x - x.pos.x, -(wps[wp].z - x.pos.z)) * 180 / Math.PI;
      bank = Math.max(-25, Math.min(25, (((brg - track) % 360 + 540) % 360 - 180) * 1.5));
    } else {
      bank = kidGuide(st, sim, guide).guideBankDeg;
      if (p === 'dsHigh') x.flapsIndex = 3;
    }
    x.aileronInput = aileronForBank(bank, attitude(x).bankRightDeg, -x.angVel.z);
    x.rudderInput = Math.max(-1, Math.min(1, (x.betaDeg ?? 0) * 0.1));
    maxDistNm = Math.max(maxDistNm, Math.hypot(x.pos.x - end.thrX, x.pos.z - end.thrZ) / 1852);
    lined ||= p === 'dsFinal' || p === 'dsHigh';
  }, (x) => {
    const g = approachGeometry(end, x.pos);
    if ((mode === 'tight' ? wp === 2 : lined) && g.distM <= 0) { overFt = (x.pos.y - c172.gearHeight) * M_TO_FT; return true; }
    return x.pos.y < c172.gearHeight;
  });
  return { overFt, prompts, flaps: b.flapsIndex, maxDistNm, t: b.t };
}

describe('Cessna 172S dead-stick challenge at Addison (flightModel, ticket 0036)', () => {
  it('a tight pattern at best glide reaches Addison 16 high: makeable, and the coach calls it high', () => {
    const { overFt, prompts } = deadStickPattern('tight');
    console.log(`[c172 flightModel] dead-stick tight pattern: ${overFt?.toFixed(0)} ft over the threshold; coach ${prompts.join(' > ')}`);
    expect(overFt).toBeGreaterThan(300);
    expect(prompts[0]).toBe('dsFail');
    expect(prompts).toContain('dsHigh');
    expect(prompts).not.toContain('dsLow');
  });

  it('flown as the coach says (glide on, turn when told, flaps when high): over the threshold at 20 to 250 ft', () => {
    const { overFt, prompts, flaps, maxDistNm, t } = deadStickPattern('coach');
    console.log(`[c172 flightModel] dead-stick as coached: ${overFt?.toFixed(0)} ft over the threshold, flaps ${flaps}, out to ${maxDistNm.toFixed(1)} NM, ${t.toFixed(0)} s; coach ${prompts.join(' > ')}`);
    expect(overFt).toBeGreaterThan(20);
    expect(overFt).toBeLessThan(250);
    expect(maxDistNm).toBeLessThan(4);
    const turn = prompts.indexOf('dsTurnL');
    expect(prompts.indexOf('dsLeft')).toBeGreaterThan(0);
    expect(turn).toBeGreaterThan(prompts.indexOf('dsLeft'));
    expect(prompts.indexOf('dsFinal') > turn || prompts.indexOf('dsHigh') > turn).toBe(true);
    expect(prompts).not.toContain('dsLow');
    expect(prompts).not.toContain('dsTurnR');
  });
});

// Roll rate (ticket 0153). The POH publishes none, so the reference is our JSBSim C172
// (public/jsbsim/, the same oracle as the rotation card above), whose roll axis is the file's "ROSK"
// set (Roskam, Airplane Flight Dynamics, Part I, App. B; the panel suspects some of its lateral
// values are the book's Cessna 182; 0156 found its Clp/Clδa/Clβ/CYβ (−0.47, 0.178, −0.089, −0.31) are not the
// figures usually quoted for Roskam's Airplane A, a Cessna 182 (−0.484, 0.229, −0.0923, −0.393), but has not checked
// the book itself): Clδa 0.178 /rad at
// the POH's 17.5° mean aileron throw (0.3054 rad) against roll damping Clp −0.47 per unit p·b/2V.
// With no other rolling moment, the steady rate is p = Clδa·δa/(−Clp) · 2V/b (V true airspeed,
// b 36.1 ft = 11.0 m), a roll power p·b/2V of 0.116 at any speed: at 90 KIAS and 5,000 ft ISA (σ 0.862,
// 96.9 KTAS, 49.9 m/s) 0.178 × 0.3054 / 0.47 × 2 × 49.9 / 11.0 = 1.05 rad/s, 60°/s. That is a linear
// quasi-steady estimate from cruise derivatives (no hinge-moment or stick-force limit); no flight-test
// roll rate for the 172 has been found yet.
// The roll (harness.js steadyRoll) is entered at 90 KIAS from 120° of left bank and measured through
// level; gravity steepens the path on the way, so the window is flown faster (JSBSim ~97 KIAS, the
// model ~105, it rolls slower so it dives longer). The cards therefore compare at the speed each model
// actually flew: JSBSim against its own derivatives at its window TAS (so the reference is the
// arithmetic, not a black box), and the game's flightModel.js against JSBSim's measured roll power
// at the model's window TAS (valid because the first card shows JSBSim's rate goes as 2V/b).
describe('Cessna 172S full-aileron roll rate vs JSBSim / Roskam (ticket 0153)', () => {
  const KTS = 90, ALT_M = 5000 / M_TO_FT;
  const SPAN_M = 36.1 * 0.3048;
  const HELIX = 0.178 * 0.3054 / 0.47; // p·b/2V
  const rollPower = (r) => (r.rateDegS * Math.PI / 180) * SPAN_M / (2 * r.tasKts * KTS_TO_MPS);
  afterAll(() => useFdm(null));

  it(`JSBSim's C172 rolls at its derivatives' p·b/2V = Clδa·δa/(−Clp) = ${HELIX.toFixed(3)} at its window TAS (±3%), ball centred`, async () => {
    useFdm(await nodeJsbsim());
    const jsb = steadyRoll(c172, KTS, ALT_M);
    useFdm(null);
    const strip = HELIX * 2 * jsb.tasKts * KTS_TO_MPS / SPAN_M * 180 / Math.PI;
    console.log(`[c172 JSBSim] full aileron entered at ${KTS} KIAS, 5,000 ft: ${jsb.rateDegS.toFixed(1)}°/s at ${jsb.iasKts.toFixed(1)} KIAS / ${jsb.tasKts.toFixed(1)} KTAS (strip ${strip.toFixed(1)}°/s), β ≤ ${jsb.betaMaxDeg.toFixed(1)}°`);
    expect(jsb.samples).toBeGreaterThan(20);
    expect(jsb.betaMaxDeg).toBeLessThan(3);
    within(jsb.rateDegS, strip, 0.03);
  }, 30000);

  // The pilot is checked on its own (never an it.fails), so the gap card below can only fail on the
  // rate; and the roll had settled: the rate entering and leaving the window agree within 3% (a mean
  // over a roll still building up is not the steady rate).
  it(`the roll card's pilot flies flightModel.js's roll: settled through level, ball centred (|β| < 3°)`, () => {
    useFdm(null);
    const fm = steadyRoll(c172, KTS, ALT_M);
    console.log(`[c172 flightModel] full aileron entered at ${KTS} KIAS: ${fm.rateDegS.toFixed(1)}°/s (in ${fm.pEntry.toFixed(1)}, out ${fm.pExit.toFixed(1)}) at ${fm.iasKts.toFixed(1)} KIAS, β ≤ ${fm.betaMaxDeg.toFixed(1)}°`);
    expect(fm.samples).toBeGreaterThan(20);
    expect(fm.betaMaxDeg).toBeLessThan(3);
    expect(Math.abs(fm.pExit - fm.pEntry) / fm.rateDegS).toBeLessThan(0.03);
    expect(fm.iasKts).toBeLessThan(KTS + 20);
  });

  // Closed by 0156 (was a KNOWN GAP at −45%: the old law's steady rate was rollAuthority / rollDamping,
  // 38°/s at any speed). flightModel.js rollRateGain now rolls at aircraft.js c172.rollPerTas × TAS,
  // the same Roskam p·b/2V. The damping now sets only the roll-in lag (no card times it; out of scope), so
  // the mutation that catches a regression is the old law (rollPerTas ignored): these cards go red.
  // The sweep enters at 60, 90 and 110 KIAS (JSBSim's own rate grows with the speed, 52-75°/s), each
  // compared with JSBSim's roll power at the model's window TAS, ball centred through the window
  // (entered at 60 KIAS from 120° of bank the pitch pull-out slips ~6° on the way in, outside it).
  for (const kts of [60, KTS, 110]) {
    it(`flightModel.js's steady roll rate is within ±25% of JSBSim's roll power at the same TAS (entered at ${kts} KIAS, 5,000 ft)`, async () => {
      useFdm(null);
      const fm = steadyRoll(c172, kts, ALT_M);
      useFdm(await nodeJsbsim());
      const jsb = steadyRoll(c172, kts, ALT_M);
      useFdm(null);
      const ref = rollPower(jsb) * 2 * fm.tasKts * KTS_TO_MPS / SPAN_M * 180 / Math.PI;
      console.log(`[c172] full aileron entered at ${kts} KIAS: flightModel ${fm.rateDegS.toFixed(1)}°/s at ${fm.tasKts.toFixed(1)} KTAS (β ≤ ${fm.betaWindowDeg.toFixed(1)}° in the window); JSBSim's p·b/2V ${rollPower(jsb).toFixed(3)} there is ${ref.toFixed(1)}°/s (${(100 * (fm.rateDegS / ref - 1)).toFixed(0)}%)`);
      expect(fm.samples).toBeGreaterThan(20);
      expect(fm.betaWindowDeg).toBeLessThan(3);
      within(fm.rateDegS, ref, 0.25);
    }, 30000);
  }

  // The rate goes as the speed (0156), as JSBSim's does: 110 KIAS rolls faster than 60 by more than
  // half the TAS ratio's gain, where the old law rolled both at 38°/s.
  it('rolls faster the faster it flies: 110 KIAS vs 60 KIAS', () => {
    useFdm(null);
    const slow = steadyRoll(c172, 60, ALT_M), fast = steadyRoll(c172, 110, ALT_M);
    expect(fast.rateDegS / slow.rateDegS).toBeGreaterThan(1 + 0.5 * (fast.tasKts / slow.tasKts - 1));
  });
});

// Fuel (ticket 0162, src/fuel.js): the burn at the model's own power, flown level, against the POH.
// Cessna 172S POH (July 8/98, Rev. 4): Section 1 (75% power at 8,500 ft: 518 NM, 4.26 h on 53 gal
// usable, recommended lean, allowing for start, taxi, takeoff, climb and a 45-minute reserve);
// Fig. 5-7 (climb from sea level to 8,500 ft: 15.5 min, 3.2 gal, 20.5 NM, interpolated; 1.4 gal
// start, taxi and takeoff); Fig. 5-8 (8,000 ft, standard temperature, 2700 rpm: 77% BHP, 124 KTAS,
// 10.4 GPH). In a fixed-pitch Cessna that much power at 8,000-8,500 ft is full throttle, so the cards
// fly full throttle and let the model's power lapse and drag decide the speed and the burn.
describe('Cessna 172S fuel burn vs POH (flightModel, ticket 0162)', () => {
  function cruise(altFt, seconds = 60, throttle = 1, ktas = null) {
    const alt0 = altFt / M_TO_FT;
    const kts = ktas ? ktas * Math.sqrt(airAt(alt0).sigma) : 100; // indicated
    const b = makeBody(c172, { kts, altM: alt0, throttle });
    const hold = (x, dt) => {
      const { pitchDeg, bankRightDeg } = attitude(x);
      const vsErr = vsFpm(x);
      x.pitchTrim = (x.pitchTrim ?? x.pitchCmd) + ((alt0 - x.pos.y) * 0.002 - vsErr * 0.00005) * dt * 20;
      x.pitchCmd = Math.max(-5, Math.min(20, x.pitchTrim + (alt0 - x.pos.y) * 0.02 - vsErr * 0.001));
      x.elevInput = elevatorForPitch(x.pitchCmd, pitchDeg, x.angVel.x);
      x.aileronInput = aileronForBank(0, bankRightDeg, -x.angVel.z);
    };
    fly(b, c172, 180, hold);
    b.fuelGal = 40;
    const tas = [];
    fly(b, c172, seconds, (x, dt) => { hold(x, dt); fuelStep(x, dt, engineRpm); tas.push(x.tasKts); });
    expect(Math.abs(b.pos.y - alt0) * M_TO_FT).toBeLessThan(100); // level
    return { b, ktas: tas.reduce((a, c) => a + c, 0) / tas.length, gph: ((40 - b.fuelGal) / seconds) * 3600, bhp: brakePowerPct(b, engineRpm) };
  }

  // The model's full throttle there flies ~118 KTAS (the cruise card above: 124, ±8%) at ~2650 rpm, so
  // its power is held to the same ±8%.
  it('full throttle level at 8,000 ft makes ~77% power and burns ~10.4 GPH (POH Fig. 5-8, 2700 rpm: ±8%, ±10%)', () => {
    const { gph, bhp } = cruise(8000);
    console.log(`[c172 fuel] 8,000 ft full throttle: ${bhp.toFixed(1)}% (POH 77), ${gph.toFixed(2)} GPH (POH 10.4)`);
    within(bhp, 77, 0.08);
    within(gph, 10.4, 0.1);
  });

  it('at 8,500 ft the tanks give ~518 NM in ~4.26 h with the POH\'s allowances and 45 min reserve (POH Section 1, ±10%)', () => {
    const { ktas, gph } = cruise(8500);
    const climb = { h: 15.5 / 60, gal: 3.2, nm: 20.5 }; // Fig. 5-7, sea level to 8,500 ft
    const cruiseGal = USABLE_GAL - START_TAXI_TAKEOFF_GAL - climb.gal - (RESERVE_MIN / 60) * gph;
    const hours = climb.h + cruiseGal / gph;
    const nm = climb.nm + ktas * (cruiseGal / gph);
    console.log(`[c172 fuel] 8,500 ft full throttle: ${ktas.toFixed(1)} KTAS, ${gph.toFixed(2)} GPH -> ${nm.toFixed(0)} NM in ${hours.toFixed(2)} h (POH 518 NM, 4.26 h)`);
    within(nm, 518, 0.1);
    within(hours, 4.26, 0.1);
  });

  // Fig. 5-8's standard-temperature rows (ft, rpm, % BHP, KTAS): flown level at the row's KTAS (the model's
  // own throttle for it, trimThrottle), the prop turns the row's rpm and the engine makes the row's power.
  // The rpm is prop76.xml's Cp(J) against the IO-360's torque (engineSound.js), the power torque × rpm.
  const ROWS = [[2000, 2550, 77, 118], [2000, 2300, 57, 104], [2000, 2100, 44, 90], [4000, 2500, 69, 115], [4000, 2200, 48, 96],
    [6000, 2600, 73, 119], [6000, 2300, 51, 101], [8000, 2700, 77, 124], [8000, 2500, 61, 112], [8000, 2300, 48, 99], [8000, 2200, 43, 92],
    [10000, 2700, 72, 123], [10000, 2500, 57, 111], [10000, 2300, 46, 97], [12000, 2500, 54, 109], [12000, 2300, 44, 95]];
  it('level at each Fig. 5-8 row\'s KTAS the throttle reaches (standard temperature): the row\'s rpm (±3%) and % BHP (±5 points)', () => {
    let worstRpm = 0, worstPct = 0;
    const capped = [];
    for (const [ft, rpm, pct, ktas] of ROWS) {
      const air = airAt(ft / M_TO_FT), tas = ktas * KTS_TO_MPS;
      const n = trimThrottle(c172, tas * Math.sqrt(air.sigma), 0, 0, true, air);
      if (n >= 1) { capped.push(`${ft}/${rpm}`); continue; } // past full throttle: the cruise card's ±8% speed gap
      const body = { engineN: n, pos: { y: ft / M_TO_FT }, tasKts: ktas, sigma: air.sigma };
      worstRpm = Math.max(worstRpm, Math.abs(engineRpm(n, tas, air.sigma, true) / rpm - 1));
      worstPct = Math.max(worstPct, Math.abs(brakePowerPct(body, engineRpm) - pct));
    }
    console.log(`[c172 fuel] Fig. 5-8 rows: worst rpm ${(worstRpm * 100).toFixed(1)}%, worst power ${worstPct.toFixed(1)} points; full throttle short of the row's KTAS: ${capped.join(' ')}`);
    expect(capped.length).toBeLessThanOrEqual(2); // only the 2700 rpm rows at 8,000 and 10,000 ft
    expect(worstRpm).toBeLessThanOrEqual(0.03);
    expect(worstPct).toBeLessThanOrEqual(5);
  });

  // Section 1's second point: 45% power at 10,000 ft, 638 NM in 6.72 h (the same allowances; Fig. 5-7 to
  // 10,000 ft: 20 min, 3.9 gal, 27 NM). Fig. 5-8's nearest row is 2300 rpm, 46%, 97 KTAS: the card sets
  // the throttle that flies 97 KTAS level there and lets the model hold it and burn.
  it('at ~45% power and 10,000 ft the tanks give ~638 NM in ~6.72 h (POH Section 1, ±10%)', () => {
    const air = airAt(10000 / M_TO_FT);
    const n = trimThrottle(c172, 97 * KTS_TO_MPS * Math.sqrt(air.sigma), 0, 0, true, air);
    const { ktas, gph, bhp } = cruise(10000, 60, n, 97);
    expect(Math.abs(bhp - 46)).toBeLessThanOrEqual(5);
    const climb = { h: 20 / 60, gal: 3.9, nm: 27 };
    const cruiseGal = USABLE_GAL - START_TAXI_TAKEOFF_GAL - climb.gal - (RESERVE_MIN / 60) * gph;
    const hours = climb.h + cruiseGal / gph;
    const nm = climb.nm + ktas * (cruiseGal / gph);
    console.log(`[c172 fuel] 10,000 ft ${bhp.toFixed(1)}%: ${ktas.toFixed(1)} KTAS, ${gph.toFixed(2)} GPH -> ${nm.toFixed(0)} NM in ${hours.toFixed(2)} h (POH 638 NM, 6.72 h)`);
    within(nm, 638, 0.1);
    within(hours, 6.72, 0.1);
  });

  it('a dry tank stops the engine: no power whatever the throttle, and the fuel says why', () => {
    const b = makeBody(c172, { kts: 100, altM: 3000 / M_TO_FT, throttle: 1 });
    b.fuelGal = 0.02; // ~6 s at full throttle
    fly(b, c172, 30, (x, dt) => { x.throttle = 1; fuelStep(x, dt, engineRpm); x.aileronInput = aileronForBank(0, attitude(x).bankRightDeg, -x.angVel.z); });
    expect(b.fuelGal).toBe(0);
    expect(b.engineFailed).toBe(true);
    expect(b.fuelOut).toBe(true);
    expect(b.engineN).toBeLessThan(0.01);
    expect(brakePowerPct(b, engineRpm)).toBe(0);
  });
});

// Maneuvering speed (ticket 0167; first cut by the Validator in #228). Va (maneuvering speed) is the
// speed below which one full, abrupt pull stalls the wing before it reaches the limit load. The POH
// prints it (172S POH July 8/98, Section 2, Fig. 2-1 "Airspeed Limitations", p. 2-4: VA 102 KCAS /
// 105 KIAS at 2,550 lb, 95 / 98 at 2,200 lb, 88 / 90 at 1,900 lb; VNO 126 / 129, VNE 160 / 163), with
// the normal-category limit on p. 2-10 ("Flight Load Factor Limits", 2,550 lb, flaps up: +3.8 g,
// -1.52 g). The physics behind the number is the certification rule the 172S was built to: Va >=
// Vs x sqrt(n) (former 14 CFR 23.335(c)(1)) with n = +3.8 g (former 23.337(a)(1)), both removed by
// Amendment 23-64 in 2017; FAA-H-8083-3C ch. 5, "Maneuvering speed": Va falls with weight. It covers
// one full deflection on one axis, not combined or reversed inputs. The model has no instrument
// error, so the cards fly the POH's KCAS; the height (4,900 ft, the steep-turn cards') does not
// change a calibrated speed's load factor (3.59 g at sea level too). The model does not enforce the
// limit (nothing breaks above Va): these cards say what a pilot would feel.
// The model's 1-g stall is fitted to POH Fig. 5-3 (53 KCAS clean), so the first cards link two POH
// figures (Fig. 2-1's Va and Fig. 5-3's stall) through the model's lift curve: it reads 103.5 / 96.2 /
// 89.4 KCAS at 2,550 / 2,200 / 1,900 lb, 1.2-1.6% over the printed rows. Those three rows are no flight
// (Va from the formula scales with sqrt(W) by construction, and so do the POH's rows); the 2,200 lb
// pull is the card that flies the weight. The spec's own mass is 1,150 kg (2,535 lb), so the cards
// set 2,550 lb.
// Measured (0.5 s stick ramp to full aft, then held 3.5 s, trim held where it was): at Va 3.56 g
// (flightModel.js) / 3.32 g (JSBSim, whose 1-g stall is a little higher: it passes the POH's Va with
// more margin), at 1.3 Va 5.94 / 5.65 g, each peak at the clean stall AoA; at 2,200 lb 3.56 g at its
// own Va and 4.08 g at the 2,550 lb Va.
const POH_VA_KCAS = [[2550, 102], [2200, 95], [1900, 88]]; // POH Fig. 2-1, p. 2-4
const LIMIT_G = 3.8; // POH p. 2-10, normal category, flaps up
const LB_TO_KG = 0.45359237;
const atLb = (lb) => ({ ...c172, massKg: lb * LB_TO_KG });
const vaModelKts = (spec) => stallSpeedKts(spec, 0) * Math.sqrt(LIMIT_G);
// At `kts` at 4,900 ft on the power for level flight (full throttle where that is not enough: 1.3 Va
// is past the C172's top speed, so it is held in a shallow dive), then the stick full aft in 0.5 s
// and held. The trim stops following the AoA (autoTrim off, as fullBackAfterStall does): a trim
// that chases α zeroes the stability that resists the stick and the pull ends at 90°. Returns the
// speed when the pull began, the peak seat load factor and the angle of attack at that peak.
function fullPull(spec, kts) {
  const altM = 1500;
  const throttle = Math.min(1, trimThrottle(spec, kts * KTS_TO_MPS, 0, 0, true, airAt(altM)));
  const b = makeBody(spec, { kts, altM, throttle });
  const hold = speedHoldPilot(() => kts);
  fly(b, spec, 40, (x, dt) => { hold(x, dt); x.throttle = throttle; });
  b.autoTrim = false;
  const meter = loadFactorMeter();
  meter(b);
  const t0 = b.t, startKts = b.iasKts;
  let peakG = 0, aoaAtPeak = 0;
  fly(b, spec, 4, (x) => {
    x.elevInput = -Math.min(1, (x.t - t0) / 0.5); // - = back stick
    x.aileronInput = 0;
  }, (x) => {
    const g = meter(x);
    if (g > peakG) { peakG = g; aoaAtPeak = x.aoaDeg; }
    return false;
  });
  return { peakG, aoaAtPeak, startKts };
}

for (const model of ['flightModel', 'jsbsim']) describe(`Cessna 172S maneuvering speed Va, POH Fig. 2-1 (${model}, ticket 0167)`, () => {
  const r = {};
  const va = POH_VA_KCAS[0][1];
  const gross = atLb(2550); // JSBSim's C172 is 2,550 lb from its own mass and payload
  beforeAll(async () => {
    useFdm(model === 'jsbsim' ? await nodeJsbsim() : null);
    r.atVa = fullPull(gross, va);
    r.above = fullPull(gross, 1.3 * va);
    console.log(`[c172 ${model}] start ${r.atVa.startKts.toFixed(1)} / ${r.above.startKts.toFixed(1)} kt; full pull at Va ${va} KCAS: `
      + `${r.atVa.peakG.toFixed(2)} g, AoA at the peak ${r.atVa.aoaAtPeak.toFixed(1)}°; `
      + `at 1.3 Va ${(1.3 * va).toFixed(0)} KCAS: ${r.above.peakG.toFixed(2)} g, AoA at the peak ${r.above.aoaAtPeak.toFixed(1)}°`);
  }, 120000);
  afterAll(() => useFdm(null));

  // The pull is checked on its own (LESSONS 2026-11-11): it starts at the speed asked and really does
  // take the wing to the stall in both runs (the peak g comes at the stall angle, not short of it on
  // a stick that ran out), so a weak pull cannot pass the ceiling or the 1.3 Va card.
  it('each pull starts at the speed asked (±1 kt) and its peak g comes at the stall angle of attack (±2°)', () => {
    for (const [k, x, kts] of [['Va', r.atVa, va], ['1.3 Va', r.above, 1.3 * va]]) {
      expect(Math.abs(x.startKts - kts), k).toBeLessThan(1);
      expect(Math.abs(x.aoaAtPeak - stallAoaDeg(c172, 0)), k).toBeLessThanOrEqual(2);
    }
  });
  // No transient allowance (the ticket offered +0.3 g): the pull peaks under the steady value
  // (102/53)^2 = 3.7 g, so the bare limit holds. With the clean stall AoA raised 14.1 -> 15.8°
  // (~12% more CLmax) it reads 3.83 g and this card fails; with the 0.3 g allowance it passed.
  // (14.1 -> 15.0°, ~5% more, passes here at 3.71 g and fails the one-sided Va rows below.)
  // The floor is the steady value less ~10% (JSBSim's higher stall: 3.0 g): mass x1.1 read 3.28 g.
  it('a full, abrupt pull at the POH Va (102 KCAS, 2,550 lb) stalls the wing at or under the +3.8 g limit', () => {
    expect(r.atVa.peakG).toBeLessThanOrEqual(LIMIT_G);
    expect(r.atVa.peakG).toBeGreaterThan(model === 'jsbsim' ? 3.0 : 3.3);
  });
  it('the same pull at 1.3 Va goes past +3.8 g: the wing can pull more than the POH limit load', () => {
    expect(r.above.peakG).toBeGreaterThan(LIMIT_G);
  });
});

describe('Cessna 172S Va vs weight, POH Fig. 2-1 (flightModel, ticket 0167)', () => {
  // Each POH row against the model's 1-g stall x sqrt(3.8) at that weight. One-sided: the model's Va
  // may not sit under the printed one (less 0.5%, the POH's whole-knot rounding), or a full pull at
  // the printed Va would pass the limit; and at most 3% over it.
  for (const [lb, kcas] of POH_VA_KCAS) {
    it(`at ${lb} lb the model's 1-g stall x sqrt(3.8) is the POH's Va ${kcas} KCAS, -0.5% / +3%`, () => {
      const ratio = vaModelKts(atLb(lb)) / kcas;
      expect(ratio).toBeGreaterThanOrEqual(0.995);
      expect(ratio).toBeLessThanOrEqual(1.03);
    });
  }
  it('at 2,200 lb a full pull at its own Va (95 KCAS) stays within +3.8 g, and at the 2,550 lb Va it makes over 0.3 g more', () => {
    const light = atLb(2200);
    const own = fullPull(light, 95), grossVa = fullPull(light, 102);
    console.log(`[c172 flightModel] 2,200 lb full pull at 95 KCAS ${own.peakG.toFixed(2)} g (AoA ${own.aoaAtPeak.toFixed(1)}°), at 102 KCAS ${grossVa.peakG.toFixed(2)} g`);
    expect(Math.abs(own.aoaAtPeak - stallAoaDeg(c172, 0))).toBeLessThanOrEqual(2);
    expect(own.peakG).toBeLessThanOrEqual(LIMIT_G);
    expect(grossVa.peakG).toBeGreaterThan(own.peakG + 0.3);
  }, 30000);
});
