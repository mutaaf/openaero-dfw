// Base-to-final overshoot (0258): the coach names the skidding turn and the cross-controlled stall it invites.
// FAA-H-8083-3C (Airplane Flying Handbook) ch. 8 "Base Leg" / "Final Approach" and ch. 5's cross-control stall:
// a pilot who overshoots the final, often with a tailwind on base, and tightens the turn with bottom rudder
// instead of bank skids the airplane (the nose yawed into the turn); slow and low, that is the stall that rolls
// the airplane over the low wing. The answer is a coordinated turn back to the course, or roll out and go around.
// Pure, in the landing coach's lazy chunk (coach.js stepCoach calls overshootStep); tests/unit/overshoot.test.js,
// tests/flight/overshoot.test.js.
//
// s (the coach's input): c172 (only the Cessna: the 737 and F-16 get no line), kid, autopilot, onGround, aglFt,
// bankDeg (+ = right), betaDeg (flightModel.js: + = the relative wind from the right, i.e. the nose left of the
// flight path), crossM (approachGeometry: + = right of the extended centreline), distM (+ = before the
// threshold), iasKts, stallKts (aero.js stallSpeedKts where the flaps are: the 1 g stall, main.js sim.stallKts).
//
// The skid is read as the sideslip, not a drawn slip ball: the HUD has none, and in flightModel.js the rudder's
// side force (CYδr) cancels most of the fin's (CYβ) in a ruddered turn (measured: C172 70 KIAS, 30° bank, half
// rudder into the turn, β 4.5° for 0.006 g of side force), so a ball computed from the model would hardly move.
// The game's thresholds (no source gives numbers; stated here):
export const OS_MAX_FT = 1000; // below 1,000 ft AGL (the ticket; a pattern's height, AC 90-66C)
export const OS_MIN_FT = 100; // the GPWS calls own the last 100 ft and the coach is not spoken there
export const OS_MAX_DIST_M = 5556; // within 3 NM of the threshold: base or final, not a downwind far out
export const OS_PAST_M = 30; // 100 ft past the extended centreline, turning back towards it (inside that the localizer words fit)
export const OS_BANK_DEG = 15; // in a turn
export const OS_SKID_DEG = 3; // the nose yawed 3° into the turn (half rudder at 15-30° bank in the model's Cessna: β 4.5-6.7°)
export const OS_HOLD_S = 1; // a skid held this long, not a gust's or a rudder tap's
export const OS_SHOW_S = 4; // the line stays this long (spoken in full) even if the skid ends sooner
// The stall margin: the stall speed goes as √n, and a level turn's n is 1/cos φ (AFH ch. 5, accelerated stalls),
// so at the bank flown the stall comes at Vs/√cos φ; the line fires inside the game's stall-horn margin above it
// (aero.js stallWarningKts: Vs + 5 kt, the POH's 5-10 kt).
export const OS_SLOW_KTS = 5;

export const OS_TEXT = {
  // The game's skid comes only from the rudder (Q/E, a pad's, the crosswind lessons' touch pedals): the fix is to ease it off.
  osSkid: "Overshot: ease off the rudder, don't skid",
  // AFH ch. 5's stall recovery order: the angle of attack down first, then the wings, then power (≤ 48 characters).
  osSlow: 'Too slow: lower the nose, roll level, go around',
  osSlowGlide: 'Too slow: lower the nose, roll level', // no engine (dead stick, power-off 180, engine out): no go-around
};
export const OS_RANK = { osSkid: 3, osSlow: 4, osSlowGlide: 4 };

// The bank's stall speed: Vs / √cos φ (a level turn at bank φ).
export const turnStallKts = (stallKts, bankDeg) => stallKts / Math.sqrt(Math.max(0.1, Math.cos(Math.abs(bankDeg) * Math.PI / 180)));

// Past the extended centreline and banked back towards it, low, near the runway, in the Cessna, flown by hand.
export function overshooting(s) {
  if (!s.c172 || s.kid || s.autopilot || s.onGround || !(s.aglFt > OS_MIN_FT && s.aglFt < OS_MAX_FT)) return false;
  if (!(s.distM > 0 && s.distM < OS_MAX_DIST_M)) return false;
  const bank = s.bankDeg ?? 0;
  return Math.abs(bank) >= OS_BANK_DEG && Math.abs(s.crossM ?? 0) > OS_PAST_M && s.crossM * bank < 0;
}

// The nose yawed into the turn (+): a left turn's skid has the nose left of the path (β > 0).
export const skidDeg = (s) => -(s.betaDeg ?? 0) * Math.sign(s.bankDeg ?? 0);

export const tooSlowInTurn = (s) => s.stallKts > 0 && s.iasKts < turnStallKts(s.stallKts, s.bankDeg ?? 0) + OS_SLOW_KTS;

// One frame: the line to say, or null. st (the coach's c.os, cleared with the coach on every flight):
// { said (the skid line, once per approach), skidS (how long the skid has held), key, showS }.
export function overshootStep(st, s, dt) {
  const on = overshooting(s);
  // Too slow in the bank: said whenever it holds (no once-per-approach latch: it is the stall's warning).
  if (on && tooSlowInTurn(s)) { st.key = s.noPower ? 'osSlowGlide' : 'osSlow'; st.showS = OS_SHOW_S; return st.key; }
  st.skidS = on && skidDeg(s) >= OS_SKID_DEG ? st.skidS + dt : 0;
  if (!st.said && st.skidS >= OS_HOLD_S) { st.said = true; st.key = 'osSkid'; st.showS = OS_SHOW_S; }
  if (st.key) {
    st.showS -= dt;
    if (st.showS <= 0 || s.onGround || s.autopilot || s.kid) st.key = null;
  }
  return st.key;
}

export const createOvershoot = () => ({ said: false, skidS: 0, key: null, showS: 0 });
