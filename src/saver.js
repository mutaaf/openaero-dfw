// Battery saver (ticket 0238), a lazy chunk: main.js imports it after boot and asks it two things each display
// frame, skip() (draw this one or not) and on (hold the adaptive resolution still). On, the loop draws every second
// display frame: a skipped frame returns before anything runs, so the next one's dt is the real time since the last
// drawn frame and the physics sub-steps it as it would any 30 fps frame (main.js step6DofPhysics: ≤ 1/60 s each). The
// drawing buffer is capped at one device pixel per CSS pixel (resScale.js's ladder still runs when it is off).
// The choice rides in openaero_prefs_v1 as `saver` (prefs.js savePrefs keeps it): absent follows the browser's
// Save-Data signal (navigator.connection.saveData, Chromium; feature-detected), a stored true / false wins over it.
// Nothing here claims a measured saving: it draws half the frames, that is all it says.
export const PREFS_KEY = 'openaero_prefs_v1';
export const SAVER_MAX_RATIO = 1;
export const AUTO_TEXT = 'Battery saver is on because your browser asked to save data. Change it in Options.';

// Where the toast goes: imageryStatus.js imageryToastTop's rule (0236), inlined (that is another lazy chunk): above the
// horizon band, or below it on a short landscape phone, where the band above holds the heading and wind boxes.
export const toastTop = (w, h) => (w > h && h < 500 ? '66%' : '20%');

/** Draw display frame `frameNo` (1, 2, 3 …)? Every frame when off, every second one when on. */
export const drawThisFrame = (frameNo, on) => !on || frameNo % 2 === 0;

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

// renderer: three's WebGLRenderer; res: resScale.js's state (its .ratio); storage: () => localStorage (may throw);
// toast(msg, ms): main.js showToast. The Options toggle is index.html #saverPicker, unhidden here.
// Positional (main.js pays for every byte at boot).
export function createSaver(renderer, res, storage, toast = () => {}, nav = globalThis.navigator, doc = globalThis.document) {
  const boot = saverAtBoot(loadSaverPref(storage), nav);
  const st = { on: boot.on, auto: boot.auto, n: 0, skipped: 0 };
  const apply = () => renderer?.setPixelRatio(saverRatio(res.ratio, st.on));

  const picker = doc?.getElementById('saverPicker'), btn = doc?.getElementById('btnSaver'), why = doc?.getElementById('txtSaverWhy');
  function syncUi() {
    if (!btn) return;
    btn.textContent = `Battery saver: ${st.on ? 'ON' : 'OFF'}`;
    btn.setAttribute('aria-pressed', String(st.on));
    btn.classList.toggle('active', st.on);
    if (why) why.textContent = st.auto ? 'On because your browser asked to save data.' : '';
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
  // Said once, as the start screen closes (the toast sits under the menu).
  if (st.auto) doc?.getElementById('btnStartFlight')?.addEventListener('click', () => st.auto && toast(AUTO_TEXT, 6000, toastTop(globalThis.innerWidth, globalThis.innerHeight)), { once: true }); // not if they switched it already
  syncUi();
  if (st.on) apply();

  const saver = {
    get on() { return st.on; },
    // Once per display frame, first thing: true = return without drawing (or stepping) this one.
    skip() {
      if (!st.on) return false;
      // resScale stays where it was: a 33 ms frame is the cap, not load (stepResScale counts down a grace that never
      // ends; resetResScale, at the next pause or menu, or the switch going off, gives it back its one second).
      res.graceMs = Infinity;
      if (drawThisFrame(++st.n, true)) return false;
      st.skipped++;
      return true;
    },
    state: st,
  };
  // ?debug (tests): the drawn-frame counter is three's own (renderer.info.render.frame).
  if (/[?&]debug\b/.test(globalThis.location?.search ?? '')) globalThis.openaeroSaver = { state: st, frames: () => renderer?.info.render.frame ?? 0 };
  return saver;
}
