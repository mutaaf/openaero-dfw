// Flight test card: glide over the ground in a wind (validator, 2026-12-24).
//
// Source: FAA-H-8083-3C Airplane Flying Handbook ch. 8 (Emergency Procedures), "Maximum Glide
// Distance": best glide speed is an airspeed through the AIR, so a headwind shortens the distance over
// the ground and a tailwind lengthens it; POH Fig. 3-1 gives 1.5 NM per 1,000 ft in ZERO wind only.
// The law is kinematic: ground ratio = (TAS -/+ wind) / sink rate, and the sink rate in the air mass
// does not depend on the wind. The card flies the same 68 KIAS idle glide in still air, a 15 kt
// headwind and a 15 kt tailwind, and checks the ground ratio scales by (TAS -/+ wind) / TAS (±5%)
// while the sink rate in the air mass stays put (±3%).
// What it catches: a wind applied to the ground track but not the airflow (or twice), which would
// leave every wind-aware coach (dead-stick, turn-back) calibrated against the wrong glide.
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { M_TO_FT, KTS_TO_MPS } from '../../src/constants.js';
import { makeBody, fly, speedHoldPilot, vsFpm } from './harness.js';

const c172 = AIRCRAFT_DATABASE.c172;

// Engine failed, 68 KIAS held, 4,000 ft MSL. `headwindKts` > 0 is a headwind, < 0 a tailwind: the
// air mass moves at wind kts along the flight direction (-z), as flyEngineOut sets it.
function glide(headwindKts) {
  const b = Object.assign(makeBody(c172, { kts: c172.vGlideKts, altM: 1220, throttle: 0 }), { engineFailed: true });
  b.windVec.set(0, 0, headwindKts * KTS_TO_MPS);
  const pilot = speedHoldPilot(() => c172.vGlideKts);
  fly(b, c172, 40, pilot); // settle the speed and the sink
  const h0 = b.pos.y, d0 = b.distM, t0 = b.t;
  fly(b, c172, 40, pilot);
  const sinkM = h0 - b.pos.y;
  return { ratio: (b.distM - d0) / sinkM, sinkFpm: (sinkM * M_TO_FT * 60) / (b.t - t0), tas: b.tasKts, ias: b.iasKts, fpm: vsFpm(b) };
}

describe('C172S glide over the ground in a wind (FAA-H-8083-3C ch. 8; POH Fig. 3-1 is zero wind) (validator)', () => {
  const calm = glide(0), head = glide(15), tail = glide(-15);
  console.log(`[glide wind] calm ${calm.ratio.toFixed(2)}:1 sink ${calm.sinkFpm.toFixed(0)} fpm TAS ${calm.tas.toFixed(1)} | `
    + `15 kt head ${head.ratio.toFixed(2)}:1 sink ${head.sinkFpm.toFixed(0)} | 15 kt tail ${tail.ratio.toFixed(2)}:1 sink ${tail.sinkFpm.toFixed(0)}`);

  it('all three glides fly the same airspeed (68 KIAS ±1) and the calm one meets POH Fig. 3-1 (8:1 to 11:1)', () => {
    for (const g of [calm, head, tail]) expect(Math.abs(g.ias - c172.vGlideKts)).toBeLessThan(1);
    expect(calm.ratio).toBeGreaterThanOrEqual(8);
    expect(calm.ratio).toBeLessThanOrEqual(11);
  });

  it('the sink rate through the air mass is the same whatever the wind (±3%)', () => {
    for (const g of [head, tail]) expect(Math.abs(g.sinkFpm - calm.sinkFpm) / calm.sinkFpm).toBeLessThan(0.03);
  });

  it('a 15 kt headwind cuts the ground ratio by 15/TAS, a tailwind adds it (±5%)', () => {
    expect(head.ratio).toBeLessThan(calm.ratio);
    expect(tail.ratio).toBeGreaterThan(calm.ratio);
    expect(Math.abs(head.ratio / calm.ratio - (calm.tas - 15) / calm.tas)).toBeLessThan(0.05);
    expect(Math.abs(tail.ratio / calm.ratio - (calm.tas + 15) / calm.tas)).toBeLessThan(0.05);
  });
});
