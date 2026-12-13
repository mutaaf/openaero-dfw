// The stabilized gate's verdict on the HUD (0020; a lazy chunk main.js fetches after boot, 0137):
// STABILIZED / UNSTABILIZED and the failing items, three a line, for a few seconds after the gate.
// Also the altitude tape's caption and its plain words for Kid and Learner (0140), and the speed tape's
// trim bug and low-speed band (0156), and the wind box (0075, moved here by 0230), off the boot JS.
import { stallBand, windArrowDeg } from './hudLayout.js';
import { DEG_TO_RAD } from './constants.js';

// Where (pure, tested): 24 px + 16 a line of failing items (two at most), cy + 76 down, 240 px across,
// under the boresight between the tapes. On a screen held upright too short for that over the touch
// deck (its controls start TOUCH_DECK_H over the bottom; 40 px more allows an Android gesture bar or a
// home indicator's inset) it was under the deck, and right under the boresight it covers the green
// ring and the horizon at any nose-up attitude: there (`sky`) it takes the callout caption's slot under
// the heading box (styles.css #calloutCaption, as narrow), in the sky above the horizon, and gives way
// while a caption shows, as the takeoff call does (0137). 132: hudLayout.js GATE_VERDICT_BOTTOM, the
// two-line box's foot, which the coach card's slot clears. Writes into `out`.
export const TOUCH_DECK_H = 207;
// w, h: the HUD's virtual space (main.js renderHud); k its scale (hudLayout.js hudScale, 0218): the deck is
// DOM px, so TOUCH_DECK_H + 40 is that over k here.
export function gateVerdictRect(w, h, lines, out, k = 1) {
  const cy = h / 2, sky = out.sky = h > w && cy + 132 > h - (TOUCH_DECK_H + 40) / k;
  const half = Math.min(120, w / 2 - 74); // under 388 px across, clear of the tapes' edges, which come in there (0217)
  out.x = w / 2 - half;
  out.y = sky ? Math.max(cy - 117, 100) : cy + 76;
  out.w = 2 * half;
  out.h = 24 + lines * 16;
  return out;
}

const _box = {};
// sim.gate and sim.gateLines are main.js's, built once at the gate; nothing is allocated per frame.
export function drawGateVerdict(ctx, sim, w, h, captionOn) {
  const g = sim.gate;
  const lines = Math.ceil(g.failing.length / 3);
  const r = gateVerdictRect(w, h, lines, _box, sim.hudScale), cx = w / 2, y = r.y + 16;
  if (r.sky && captionOn) return;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = g.stable ? '#6ee7b7' : '#fcd34d';
  ctx.fillText(g.stable ? 'STABILIZED' : 'UNSTABILIZED', cx, y + 1);
  // At most 3 items a line (≤ 26 characters, ~205 px): the box holds them, squeezed on a 320 px phone.
  for (let i = 0; i < lines; i++) ctx.fillText(sim.gateLines[i], cx, y + 18 + i * 16, r.w - 8);
}

// The altitude words (0140): Pilot reads MSL under the tape's readout and AGL on the phone's top bar
// (0132); Kid and Learner read plain words for the same numbers, "SEA LVL" and "GROUND". The tab
// (hudLayout.js altCaptionRect, 26 px for MSL) is 51 px for the plain word: seven 11 px monospace
// glyphs (~46 px) and a margin, still inside the readout box's column. The top bar's word is index.html's
// (.assist-pilot shows AGL, else GROUND), so the boot JS carries none of them. Pure, tested.
const PILOT_WORDS = { alt: 'MSL', altW: 26, agl: 'AGL' };
const PLAIN_WORDS = { alt: 'SEA LVL', altW: 51, agl: 'GROUND' };
export function altLabels(level) {
  return level === 'pilot' ? PILOT_WORDS : PLAIN_WORDS;
}

// Draws the tab main.js placed (`r`, from altCaptionRect) with the level's word, and writes its width
// and text into `r` (the ?debug snapshot reads them). Since 0217 the tape comes in under 390 px across
// and its readout box stays on screen, so the tab is whole; the clamp below is a guard: where the box
// would run past the screen's edge the tab stops at it (screenW) and the word drops to 9 px (seven
// glyphs ~38 px; before 0217: whole at 375 px, ~5% squeezed by maxWidth at 360 px; at 320 px the box and both
// tabs are cut by the edge, as MSL was before).
// An opaque-enough tab keeps 4.5:1 over bright imagery.
// The same call draws the wind box's plain words (0142) when main.js passes sim and the wind box
// (one call from the boot chunk for both: its budget has no room for a second).
export function drawAltCaption(ctx, r, level, screenW, s, windBox) {
  if (s) {
    drawWind(ctx, windBox, s, level);
    drawBaro(ctx, s, level);
  }
  const words = altLabels(level);
  r.w = level === 'pilot' ? words.altW : Math.min(words.altW, Math.floor(screenW - r.x)); // Pilot's tab is 0132's
  r.text = words.alt;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = '#e0f2fe';
  ctx.font = r.w < words.altW ? 'bold 9px monospace' : 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(words.alt, r.x + r.w / 2, r.y + r.h - 2.5, r.w - 2);
  ctx.textAlign = 'left';
}

// The wind box's plain words (0142): Kid and Learner read which side the wind is on and what it means,
// on a final, where the box shows its XW/HW numbers (hudLayout.js windReadout). The FAA's Airplane
// Flying Handbook (FAA-H-8083-3C, ch. 9, crosswind approach and landing) holds the nose into the wind
// (a crab or a wing low) to stay on the centreline: Learner reads AIM INTO IT, the angle you hold, not a
// turn to keep making. Kid's final guide flies that itself and stops while the stick is held
// (assists.js handsOff), so Kid reads HANDS OFF, as its coach says. A crosswind of 3 kt or more takes the
// words unless a stronger tailwind does; with the wind behind, the airplane floats further and rolls
// longer (amber, as the box's TW); a headwind lowers the groundspeed, so the roll is shorter (ch. 9). Under
// 3 kt either way there are no words. Pure, tested; the lines are constants (nothing allocated per
// frame). xwKts > 0 is a wind from the right.
const WIND_WORDS = {
  right: ['RIGHT WIND', 'AIM INTO IT'], left: ['LEFT WIND', 'AIM INTO IT'],
  kidRight: ['RIGHT WIND', 'HANDS OFF'], kidLeft: ['LEFT WIND', 'HANDS OFF'],
  // The wing-low lesson (0188): the nose stays on the runway, the wing goes into the wind (not "aim into it", a crab).
  wlRight: ['RIGHT WIND', 'R WING DOWN'], wlLeft: ['LEFT WIND', 'L WING DOWN'],
  tail: ['TAILWIND', 'FLOATS LONG'], head: ['HEADWIND', 'SHORT ROLL'],
};
export function windPlainWords(xwKts, hwKts, kid = false, wingLow = false) {
  if (xwKts === null || hwKts === null) return null;
  const x = Math.abs(xwKts);
  if (wingLow && !kid && x >= 3) return xwKts > 0 ? WIND_WORDS.wlRight : WIND_WORDS.wlLeft;
  if (x >= 3 && x >= -hwKts) return WIND_WORDS[(kid ? 'kid' : '') + (xwKts > 0 ? (kid ? 'Right' : 'right') : (kid ? 'Left' : 'left'))];
  if (hwKts <= -3) return WIND_WORDS.tail;
  return hwKts >= 3 ? WIND_WORDS.head : null;
}

// Their strip: as wide as the wind box (`box`, hudLayout.js windBoxRect), 24 px, two 9 px lines (11
// glyphs, ~60 px, fit its 68). Over the box where that stays under the top bar (72 px, hudLayout.js
// BELOW_TOP_BAR): the box's foot is the line it keeps off the tapes and horizon. Else (a phone held
// sideways under a short top margin, where the box sits right of the altitude tape) under it. On a short
// screen held upright the coach card takes the top slot (main.js placeCoach, .coach-top) and would cover the
// strip: drawWind leaves it out while the card is there (the device panel). Writes `out`.
export const WIND_PLAIN_H = 24;
export function windPlainRect(box, out, k = 1) { // k: the HUD's scale (0218); the top bar is 72 DOM px
  out.x = box.x;
  out.w = box.w;
  out.h = WIND_PLAIN_H;
  out.y = box.y - WIND_PLAIN_H - 2 >= 72 / k ? box.y - WIND_PLAIN_H - 2 : box.y + box.h + 2;
  return out;
}

// drawAltCaption calls this every frame with sim, the wind box (hudLayout.js windBoxRect, main.js _windBox)
// and the level; it writes the words and the strip into sim.hudWind (the ?debug snapshot reads
// plain/plainBox), null for Pilot. Not on the ground or under 30 ft of radio altitude: in the flare the
// assists de-crab and on the runway the airplane weathervanes into the wind, so the final's words no
// longer fit (the physics panel). The box is the one drawWindBox placed last frame (same screen).
const _plain = {};
let coachEl = null;
export function drawWind(ctx, box, s, level) {
  const hw = s.hudWind;
  coachEl ||= globalThis.document?.getElementById('coach');
  const coachTop = coachEl && coachEl.classList.contains('coach-top') && !coachEl.classList.contains('hidden');
  let words = level === 'pilot' || s.onGround || s.raFt < 30 || (coachTop && !s.coachTopFoot) ? null : windPlainWords(hw.xwKts, hw.hwKts, level === 'kid', !!s.wingLow);
  if (words) windPlainRect(box, _plain, s.hudScale);
  if (words && coachTop && _plain.y * s.hudScale < s.coachTopFoot + 2) words = null; // HUD text Large (0244): below the top-slot card only
  hw.plain = words;
  hw.plainBox = words && _plain;
  if (!words) return;
  const r = _plain;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = words === WIND_WORDS.tail ? '#fcd34d' : '#e0f2fe';
  ctx.fillText(words[0], r.x + 3, r.y + 10, r.w - 6);
  ctx.fillText(words[1], r.x + 3, r.y + 21, r.w - 6);
}

// The altimeter setting (0146): the number the altimeter is set to (FAA AIM ch. 7 §2, altimeter setting
// procedures), under the altitude tape, where a glass cockpit's PFD shows it. It is sim.altimInHg (main.js refreshWeather: the flown field's METAR, or
// DFW's, else the scenario's 30.00): what the sim's air is built from (atmosphere.js airAt: pressure
// altitude, so density and the engines). The tape itself is true height above sea level (terrain.js
// yToFtMsl), which a correctly set altimeter reads, so the setting does not move it. Two decimals and IN
// over its source: METAR when a live METAR gave it, STANDARD when a live METAR had none (weather.js
// parseMetar's 29.92 literal, which no hPa reading converts to exactly, or a NaN that refreshWeather
// turns into 29.92; told apart here, so the boot chunk carries no flag), SCENARIO when the weather is not live (the wind box's honesty rule).
// The source is sim.wx, the same weather the number came from (the wind box's hudWind.live is refreshed
// once a second and lagged it on the e2e's first frames). The strings are built when the value or
// source changes, not per frame. Pure, tested.
export function baroSource(wx) {
  return !wx?.live ? 'SCENARIO' : wx.altimInHg === 29.92 || !Number.isFinite(wx.altimInHg) ? 'STANDARD' : 'METAR';
}
export function baroLabel(inHg, src, out) {
  const v = Math.round(inHg * 100);
  if (v !== out.v || src !== out.src) {
    out.v = v;
    out.text = `${(v / 100).toFixed(2)} IN`;
    out.src = src;
  }
  return out;
}

// Its box (canvas px): under the altitude tape's foot (cy + 90, hudLayout.js TAPE_TOP), in the tape's
// column, 4 px right of its edge (cx + 130, ALT_TAPE_X; inlined: a boot symbol a lazy chunk imports grows
// the boot chunk), level with the speed tape's SPD label across the screen (baseline cy + 106), kept on a
// narrow screen. 58 px holds eight bold 11 px monospace glyphs (~53 px). Left out (show false) where it
// would sit under a touch control or the gate verdict (the device panel):
// - held upright, too short for it over the touch deck (TOUCH_DECK_H + 40 px of inset, as the verdict);
// - held sideways: the button row (#touchButtons, ~56 px over the foot plus the home indicator's inset)
//   ends at cx + 130 from ~660 px across (hence the 4 px), and narrower the stick shrinks and the row runs
//   right over it (568x320, 640x304): left out under 660 px across (from there the 4 px keeps it clear,
//   whatever the height or the inset);
// - under ~375 px across the clamp to the screen's edge pulls it into the verdict (cx + 120): 360, 344.
// Under 390 px across the altitude tape's edge comes in (0217, hudLayout.js altTapeX: cx + 119.5 at 375);
// the box stays clamped to the screen, so it is 7.5 px right of that edge there, still in the column.
// Writes `out`.
export const BARO_W = 58;
export const BARO_H = 26;
// w, h: the HUD's virtual space; k its scale (0218): the deck and the 660 px button row are DOM px.
export function baroRect(w, h, out, k = 1) {
  const cx = w / 2;
  out.x = Math.min(cx + 134, w - BARO_W - 2);
  out.y = h / 2 + 94;
  out.w = BARO_W;
  out.h = BARO_H;
  const foot = out.y + BARO_H;
  out.show = out.x >= cx + 122 && (h > w ? foot <= h - (TOUCH_DECK_H + 40) / k : w * k >= 660);
  return out;
}

// Called by drawAltCaption every frame; writes the text and the box into sim.hudWind (the ?debug
// snapshot spreads it). Pilot only: Kid and Learner read plain words on this tape (SEA LVL, 0140) and a
// bare "30.11 IN" gives them nothing to act on (the first-timer panel); null where the box is left out.
const _baro = {}, _baroBox = {};
function drawBaro(ctx, s, level) {
  const hw = s.hudWind;
  const k = s.hudScale || 1; // the canvas is screen px, the HUD draws in its virtual space (0218)
  const r = baroRect(ctx.canvas.width / k, ctx.canvas.height / k, _baroBox, k);
  if (level !== 'pilot' || !r.show || !(s.altimInHg > 0)) {
    hw.baro = hw.baroSrc = hw.baroBox = null;
    return;
  }
  const b = baroLabel(s.altimInHg, baroSource(s.wx), _baro); // sim.wx is where refreshWeather took altimInHg from
  hw.baro = b.text;
  hw.baroSrc = b.src;
  hw.baroBox = r;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e0f2fe';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(b.text, r.x + 3, r.y + 12, r.w - 6);
  ctx.font = 'bold 9px monospace';
  ctx.fillText(b.src, r.x + 3, r.y + 23, r.w - 6);
}

// Trim (0094, Pilot; moved here from main.js, 0156): an amber bug on the speed tape at the speed a
// released stick flies (`kts`, trim.js trimSpeedKts, null when there is none), and its number in a
// box under the airspeed readout (inside the tape, which the touch deck keeps clear at every size);
// the bug parks at the tape's end when off scale. (x, y): the speed tape's centre.
let trimText = '', trimTextKts = NaN;
export function drawTrimBug(ctx, x, y, kts, iasKts) {
  if (kts === null) return;
  const r = Math.round(kts);
  if (r !== trimTextKts) { trimTextKts = r; trimText = `T ${r}`; }
  const by = y - Math.min(88, Math.max(-88, (kts - iasKts) * 2));
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 11, by); ctx.lineTo(x + 19, by - 5); ctx.lineTo(x + 19, by + 5); ctx.closePath();
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#020617'; // opaque: the tape's numbers must not read through it
  ctx.fillRect(x - 52, y + 13, 44, 15);
  ctx.fillStyle = '#fcd34d';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(trimText, x - 30, y + 24);
  ctx.textAlign = 'left';
}

// The low-speed band (0128, hudLayout.js stallBand; moved here from main.js, 0156): red from the
// tape's bottom up to the 1 g stall speed for the flaps, amber up to 1.1 Vs, in the speed limit's
// column (the two never meet). A dark edge either side keeps it readable over bright ground and to
// red-green colour blindness (the hue alone was ~1.4:1 against green terrain).
const _stallBand = { redTop: 0, redBot: 0, red: false, amberTop: 0, amberBot: 0, amber: false };
export function drawStallBand(ctx, x, y, stallKts, iasKts) {
  const b = stallBand(y, stallKts, iasKts, _stallBand);
  if (!b.red && !b.amber) return;
  const top = b.amber ? b.amberTop : b.redTop;
  ctx.fillStyle = '#020617';
  ctx.fillRect(x - 8, top, 5, b.redBot - top);
  if (b.red) {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(x - 7, b.redTop, 3, b.redBot - b.redTop);
  }
  if (b.amber) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x - 7, b.amberTop, 3, b.amberBot - b.amberTop);
  }
}

// The wind box (0075; moved from main.js, 0230, off the boot JS): r is main.js's windBoxRect, hw sim.hudWind
// (its text refreshed once a second by syncWeatherUI, so nothing is built here).
export function drawWindBox(ctx, r, hw, hdgDeg) {
  // Calm is quiet but still legible: a dim border, the text at full contrast.
  ctx.fillStyle = 'rgba(2, 6, 23, 0.7)';
  ctx.strokeStyle = hw.calm ? '#475569' : hw.bumpy || hw.storm ? '#fcd34d' : '#38bdf8'; // amber edge on a bumpy day, even under WET RWY / IFR (0195)
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.textAlign = 'left';
  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = hw.wet || hw.bumpy || hw.storm ? '#fcd34d' : hw.live ? '#6ee7b7' : '#cbd5e1';
  ctx.fillText(hw.source, r.x + 3, r.y + 10);
  const arrow = windArrowDeg(hw.dirDeg, hw.kts, hdgDeg);
  if (arrow !== null) {
    ctx.save();
    ctx.translate(r.x + 12, r.y + 37);
    ctx.rotate(arrow * DEG_TO_RAD);
    ctx.strokeStyle = '#e0f2fe';
    ctx.fillStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 9); ctx.lineTo(0, -4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -10); ctx.lineTo(5, -3); ctx.lineTo(-5, -3); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText(hw.speed, r.x + 3, r.y + 22);
  if (hw.xw) {
    ctx.fillText(hw.xw, r.x + 24, r.y + 35);
    ctx.fillStyle = hw.hwKts < 0 ? '#fcd34d' : '#e0f2fe';
    ctx.fillText(hw.hw, r.x + 24, r.y + 47);
  }
}
