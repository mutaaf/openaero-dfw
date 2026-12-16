// In the METAR's cloud (ticket 0252). The sky dome's layers are flat planes you see through edge-on,
// so without this a real OVC008 day showed the runway from the spawn above the deck. The ceiling is
// the lowest broken or overcast layer (14 CFR 1.1; metar.js cloudLayers: coverage 0.75 BKN, 1 OVC);
// FEW and SCT never fog the camera. Pure (no THREE, no DOM): tests/unit/layerFog.test.js. Carried by
// the sky dome's lazy chunk (skyDome.js), not boot; main.js sets scene.fog.density from it each frame
// (one number, no allocation). The scripted low-IFR mission keeps its own (lowIfr.js cloudFog).

// Inside a cloud you see ~120 m (lowIfr.js uses the same: 1.517 / m is a 5% contrast at m metres).
export const IN_CLOUD_FOG = 1.517 / 120;
// The fog thickens over the bottom 60 ft of the layer (the break-out is a ramp, not a cut) and thins
// over its top 60 ft.
export const RAMP_FT = 60;
// No METAR reports tops, so a game choice: every ceiling layer is 1,000 ft thick.
export const LAYER_FT = 1000;

// The lowest BKN/OVC layer's base (ft above the field), or null. A loop, not find(): no closure a frame.
export function ceilingBaseFt(layers) {
  if (!layers) return null;
  for (let i = 0; i < layers.length; i++) if (layers[i].coverage >= 0.75) return layers[i].baseFt;
  return null;
}

// The fog density for a camera camHatFt above the field, given the report's own (clear) density.
export function layerFog(camHatFt, layers, clearDensity) {
  const base = ceilingBaseFt(layers);
  if (base === null || !(camHatFt > base)) return clearDensity;
  const top = base + LAYER_FT;
  if (camHatFt >= top) return clearDensity;
  const k = Math.min(1, (camHatFt - base) / RAMP_FT, (top - camHatFt) / RAMP_FT);
  const cloud = Math.max(clearDensity, IN_CLOUD_FOG);
  return clearDensity + (cloud - clearDensity) * k;
}
