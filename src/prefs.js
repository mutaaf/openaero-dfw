// Player prefs (0022): sound, camera and the last mission flown, remembered between visits as
// openaero_prefs_v1 = { v: 1, sound, camera, mission, tilt, ghost, saver, at } (ghost: 0230's switch, ghost.js; saver: 0238's battery saver, saver.js; tilt: phone tilt steering, 0231,
// off unless stored true; a v1 record without it reads off, so no version bump). Pure: the storage comes in through a
// getter (window.localStorage itself can throw in private mode), each field is validated on its
// own (a bad one falls back alone), and nothing here throws. The assist level and clean view keep
// their own keys. The camera is an index into main.js sim.cameraNames: reorder that list and a
// returning player gets another view (in range, so harmless) (assists.js, viewPrefs.js); personal bests are landing.js's openaero_best.
export const PREFS_KEY = 'openaero_prefs_v1';

/** { sound, camera, mission, tilt }: sound on, the first camera, no mission and no tilt unless stored and valid. */
export function loadPrefs(store, missionKeys, cameras) {
  let d;
  try { d = JSON.parse(store().getItem(PREFS_KEY)); } catch { /* unavailable or junk */ }
  if (d?.v !== 1) d = {};
  const c = d.camera;
  return {
    sound: d.sound !== false,
    camera: Number.isInteger(c) && c >= 0 && c < cameras ? c : 0,
    mission: missionKeys.includes(d.mission) ? d.mission : null,
    tilt: d.tilt === true,
  };
}

// What other modules keep in this record rides along untouched: the ghost's switch (0230, ghost.js) and the battery
// saver's (0238, saver.js). Each reader validates its own field, so nothing stored is thrown away here.
export function savePrefs(store, { sound, camera, mission, tilt = false }, at = Date.now()) {
  let d;
  try { d = JSON.parse(store().getItem(PREFS_KEY)); } catch { /* none or junk */ }
  try { store().setItem(PREFS_KEY, JSON.stringify({ ...(d?.v === 1 && d), v: 1, sound, camera, mission, tilt: !!tilt, at })); } catch { /* private mode */ }
}
