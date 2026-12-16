// Ticket 0252: a live METAR's broken or overcast layer puts the camera in the cloud.
import { describe, it, expect } from 'vitest';
import { layerFog, ceilingBaseFt, IN_CLOUD_FOG, RAMP_FT, LAYER_FT } from '../../src/layerFog.js';
import { cloudLayers } from '../../src/metar.js';
import { fogDensityForVisibility } from '../../src/weather.js';
import { cloudFog } from '../../src/lowIfr.js';

const CLEAR = fogDensityForVisibility(4);
const layers = (...c) => cloudLayers(c.map(([cover, base]) => ({ cover, base })));
const HEIGHTS = [-50, 0, 100, 500, 799, 800, 830, 860, 1200, 1740, 1800, 1801, 3000, 25000];

describe('layerFog (0252)', () => {
  it('no layer, or FEW/SCT only: the visibility\'s fog at every height', () => {
    for (const l of [null, [], layers(['FEW', 250]), layers(['SCT', 800]), layers(['FEW', 500], ['SCT', 900])]) {
      for (const h of HEIGHTS) expect(layerFog(h, l, CLEAR)).toBe(CLEAR);
    }
    expect(ceilingBaseFt(layers(['SCT', 800]))).toBe(null);
  });

  it('OVC008: clear below the base and above the top, in-cloud from 60 ft above the base through the layer, a monotone ramp between', () => {
    const l = layers(['OVC', 800]);
    expect(layerFog(0, l, CLEAR)).toBe(CLEAR);
    expect(layerFog(799, l, CLEAR)).toBe(CLEAR);
    expect(layerFog(800, l, CLEAR)).toBe(CLEAR);
    for (const h of [800 + RAMP_FT, 1000, 1500, 800 + LAYER_FT - RAMP_FT]) expect(layerFog(h, l, CLEAR)).toBeCloseTo(IN_CLOUD_FOG, 12);
    expect(layerFog(800 + LAYER_FT, l, CLEAR)).toBe(CLEAR);
    expect(layerFog(25000, l, CLEAR)).toBe(CLEAR);
    // ~120 m in the cloud: the runway at 4 SM (6.4 km) would be gone in 1 km.
    expect(Math.exp(-((IN_CLOUD_FOG * 1000) ** 2))).toBeLessThan(1e-6);
    let prev = -1;
    for (let h = 790; h <= 870; h += 2) {
      const d = layerFog(h, l, CLEAR);
      expect(d).toBeGreaterThanOrEqual(prev);
      prev = d;
    }
    const mid = layerFog(830, l, CLEAR);
    expect(mid).toBeGreaterThan(CLEAR);
    expect(mid).toBeLessThan(IN_CLOUD_FOG);
  });

  it('BKN counts, SCT does not: the lowest BKN/OVC is the ceiling', () => {
    expect(ceilingBaseFt(layers(['BKN', 1500]))).toBe(1500);
    expect(ceilingBaseFt(layers(['SCT', 400], ['BKN', 1500], ['OVC', 3000]))).toBe(1500);
    expect(layerFog(450, layers(['SCT', 400], ['BKN', 1500]), CLEAR)).toBe(CLEAR);
    expect(layerFog(2000, layers(['SCT', 400], ['BKN', 1500]), CLEAR)).toBeCloseTo(IN_CLOUD_FOG, 12);
  });

  it('never thins a report that is already thicker than the cloud', () => {
    const thick = 1.517 / 100;
    expect(layerFog(1200, layers(['OVC', 800]), thick)).toBe(thick);
  });

  it('agrees with the scripted low-IFR mission in its cloud (which keeps its own values)', () => {
    expect(cloudFog(1000)).toBeCloseTo(IN_CLOUD_FOG, 12);
    expect(cloudFog(300)).toBeCloseTo(fogDensityForVisibility(2), 12);
  });
});
