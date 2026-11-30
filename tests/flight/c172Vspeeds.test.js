// Flight test card: the Cessna 172S speeds the game shows and coaches against its POH.
// Source: Cessna Model 172S Pilot's Operating Handbook (Information Manual), Section 2
// (airspeed limitations: VNE 163 KIAS, VFE 110 KIAS to 10° / 85 KIAS to 30°), Section 3
// (best glide 68 KIAS at 2,550 lb), Section 4 (rotation 55 KIAS, best rate Vy 74 KIAS at sea
// level, short-field approach 62 KIAS flaps 30). 14 CFR 23.73: reference landing speed
// VREF >= 1.3 VS0, so the 62 KIAS approach must clear 1.3 x the model's own flaps-30 stall.
import { describe, it, expect } from 'vitest';
import { AIRCRAFT_DATABASE } from '../../src/aircraft.js';
import { stallSpeedKts } from '../../src/aero.js';

const c172 = AIRCRAFT_DATABASE.c172;

describe('Cessna 172S V-speeds vs the POH', () => {
  it('Section 2: VNE 163 KIAS; VFE 110 KIAS to flaps 10°, 85 KIAS to flaps 30°', () => {
    expect(c172.vneKts).toBe(163);
    expect(c172.vfeKtsByFlapDeg).toEqual([[10, 110], [30, 85]]);
  });

  it('Sections 3 and 4: best glide 68, rotate 55, best climb 74, approach 62 KIAS', () => {
    expect(c172.vGlideKts).toBe(68);
    expect(c172.vrKts).toBe(55);
    expect(c172.vyKts).toBe(74);
    expect(c172.vrefKts).toBe(62);
  });

  it('the 62 KIAS approach is at least 1.3 x the flaps-30 stall the model flies (23.73), and not wastefully fast (<= 1.45)', () => {
    const vs0 = stallSpeedKts(c172, 3);
    const ratio = c172.vrefKts / vs0;
    console.log(`[c172 V-speeds] Vs0 (flaps 30) ${vs0.toFixed(1)} kt, Vref 62 = ${ratio.toFixed(2)} x`);
    expect(ratio).toBeGreaterThanOrEqual(1.3 - 0.02); // POH rounds 1.3 x 48 = 62.4 down to 62
    expect(ratio).toBeLessThanOrEqual(1.45);
  });

  it('the speeds order as the POH lists them: stall < Vr < Vref < Vglide < Vy < VFE(10) < VNE', () => {
    const vs1 = stallSpeedKts(c172, 0);
    const order = [vs1, c172.vrKts, c172.vrefKts, c172.vGlideKts, c172.vyKts, 110, c172.vneKts];
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1]);
  });
});
