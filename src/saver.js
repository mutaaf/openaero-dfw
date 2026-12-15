// Battery saver (ticket 0238), a lazy chunk: main.js imports it after boot and asks it, first thing each display frame,
// skip(). On, the loop draws no more than ~30 frames a second (drawThisFrame below): a skipped frame returns before
// anything runs, so the next one's dt is the real time since the last drawn frame and the physics sub-steps it as it
// would any 30 fps frame (main.js step6DofPhysics: ≤ 1/60 s each). The drawing buffer is capped at one device pixel per
// CSS pixel, and resScale.js's ladder is held (it runs again when the saver is off).
// The choice rides in openaero_prefs_v1 as `saver` (prefs.js savePrefs keeps it): absent follows the browser's
// Save-Data signal (navigator.connection.saveData, Chromium; feature-detected), a stored true / false wins over it.
// Nothing here claims a measured saving: it draws fewer frames, that is all it says.
export const PREFS_KEY = 'openaero_prefs_v1';
export const SAVER_MAX_RATIO = 1;
// Said under the toggle, with Options opened on the start screen, when Save-Data switched it on. Not a toast at Fly:
// that overwrote the takeoff's density-altitude toast and covered the tapes in the busiest seconds (0238 panel).
// Honest: the drawing is lighter, and the only download it skips is the extra-sharp ground near the
// aircraft low down (0249: terrainLod's deep tiles are off while the saver is on).
export const AUTO_TEXT = 'On because your browser asked to save data. It makes the game draw less and skips the extra-sharp ground on final; other downloads stay the same.';

// The cap: no more than ~30 drawn frames a second, whatever the screen's refresh. A display frame is drawn when it
// is nearer to 1/30 s after the last drawn one than the next display frame would be: every second frame at 60 Hz,
// every fourth at 120 Hz, every fifth or so at 144 Hz. A device already slower than ~45 fps (a display frame over
// 22 ms) draws every frame: skipping one there would only make a slow frame slower and push it past main.js's
// 0.25 s catch-up cap, where the sim loses time.
export const SAVER_FRAME_MS = 1000 / 30;
/** Draw this display frame? sinceDrawnMs: since the last drawn frame; frameMs: since the last display frame. */
export const drawThisFrame = (sinceDrawnMs, frameMs, on = true) => !on || !(sinceDrawnMs < SAVER_FRAME_MS - frameMs / 2);

/** The drawing buffer's pixel ratio: resScale's rung, capped at 1 when on. */
export const saverRatio = (ratio, on) => (on ? Math.min(ratio, SAVER_MAX_RATIO) : ratio);

/** The browser's own ask to save data: true only when it says so (no NetworkInformation, a throwing getter: false). */
export function saveDataAsked(nav) {
  try { return nav?.connection?.saveData === true; } catch { return false; }
}

/** The stored choice: true / false, or null when none is stored (then Save-Data decides). Never throws. */
export function loadSaverPref(storage) {
  try {
    const d = JSON.parse(storage().getItem(PREFS_KEY));
    return d?.v === 1 && typeof d.saver === 'boolean' ? d.saver : null;
  } catch { return null; }
}

export function saveSaverPref(storage, on, now = Date.now()) {
  let d = null;
  try { d = JSON.parse(storage().getItem(PREFS_KEY)); } catch { /* none or junk */ }
  try { storage().setItem(PREFS_KEY, JSON.stringify({ ...(d?.v === 1 ? d : { v: 1 }), saver: !!on, at: now })); } catch { /* private mode */ }
}

/** On or off at boot, and why: { on, auto } (auto: switched on by Save-Data, not by the player). */
export function saverAtBoot(stored, nav) {
  if (stored !== null) return { on: stored, auto: false };
  const on = saveDataAsked(nav);
  return { on, auto: on };
}

// renderer: three's WebGLRenderer; res: resScale.js's state (its .ratio); storage: () => localStorage (may throw;
// main.js prefStore's getter). The Options toggle is index.html #saverPicker, unhidden here. Positional, the rest
// defaulted here: main.js pays for every byte at boot.
export function createSaver(renderer, res, storage = () => globalThis.localStorage, nav = globalThis.navigator, doc = globalThis.document) {
  const boot = saverAtBoot(loadSaverPref(storage), nav);
  const st = { on: boot.on, auto: boot.auto, tick: -Infinity, drawn: -Infinity, skipped: 0 };
  const apply = () => renderer?.setPixelRatio(saverRatio(res.ratio, st.on));

  const picker = doc?.getElementById('saverPicker'), btn = doc?.getElementById('btnSaver'), why = doc?.getElementById('txtSaverWhy');
  function syncUi() {
    if (!btn) return;
    btn.textContent = `Battery saver: ${st.on ? 'ON' : 'OFF'}`;
    btn.setAttribute('aria-pressed', String(st.on));
    btn.classList.toggle('active', st.on);
    if (why) why.textContent = st.auto ? AUTO_TEXT : '';
  }
  picker?.classList.replace('hidden', 'flex');
  btn?.addEventListener('click', () => {
    st.on = !st.on;
    st.auto = false;
    if (!st.on) res.graceMs = 1000; // resScale.js RES_GRACE_MS: judged again after a second (inlined: a boot module)
    saveSaverPref(storage, st.on);
    apply();
    syncUi();
  });
  // Switched on by the browser, not the player: Options opens on it so the reason is in view before Fly.
  if (st.auto) picker?.closest?.('details')?.setAttribute('open', '');
  syncUi();
  if (st.on) apply();

  const saver = {
    get on() { return st.on; },
    // Once per display frame, first thing (the time: now, as main.js calls it; tests pass their own): true = return
    // without drawing (or stepping) this one.
    skip(time = performance.now()) {
      const frame = time - st.tick;
      st.tick = time;
      if (!st.on) return false;
      // resScale stays where it was: a 33 ms frame is the cap, not load (stepResScale counts down a grace that never
      // ends; resetResScale, at the next pause or menu, or the switch going off, gives it back its one second).
      res.graceMs = Infinity;
      if (drawThisFrame(time - st.drawn, frame)) { st.drawn = time; return false; }
      st.skipped++;
      return true;
    },
    state: st,
  };
  // ?debug (tests): the drawn-frame counter is three's own (renderer.info.render.frame).
  if (/[?&]debug\b/.test(globalThis.location?.search ?? '')) globalThis.openaeroSaver = { state: st, frames: () => renderer?.info.render.frame ?? 0 };
  return saver;
}
