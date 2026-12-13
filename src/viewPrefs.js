// Clean view (desktop): the instrument panels folded away so the world fills the screen.
// On by default; remembered as openaero_view_v1 = { v: 1, clean, big, at }. `big` (0244) is the
// HUD text option Normal / Large: absent on older records (Normal). Each save keeps the other field.
// Pure, storage passed in (it may throw in private mode).
export const VIEW_KEY = 'openaero_view_v1';

function read(storage) {
  try {
    const data = JSON.parse(storage.getItem(VIEW_KEY) || 'null');
    return data && data.v === 1 ? data : null;
  } catch {
    return null;
  }
}

function write(storage, clean, big, now) {
  const rec = { v: 1, clean: !!clean };
  if (big !== undefined) rec.big = big;
  rec.at = now;
  try { storage.setItem(VIEW_KEY, JSON.stringify(rec)); } catch { /* private mode */ }
}

export function loadCleanView(storage) {
  const data = read(storage);
  return data && typeof data.clean === 'boolean' ? data.clean : true;
}

export function loadBigHud(storage) {
  const data = read(storage);
  return !!data && data.big === true;
}

export function saveCleanView(storage, clean, now = Date.now()) {
  const data = read(storage);
  write(storage, clean, data && typeof data.big === 'boolean' ? data.big : undefined, now);
}

export function saveBigHud(storage, big, now = Date.now()) {
  write(storage, loadCleanView(storage), !!big, now);
}
