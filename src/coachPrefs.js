// The landing coach's boot half (0243): what main.js needs before the coach first speaks. The words, ranks and
// state machine are coach.js, a lazy chunk fetched at boot, which re-exports these. Pure (storage is passed in).

export const COACH_KEY = 'openaero_coach_v1';
// The FAA Airplane Flying Handbook saves only a slight bounce (power to cushion it); a severe
// one is a go-around, and the Flight Safety Foundation puts "don't try to land" at ~5 ft.
export const BOUNCE_HIGH_FT = 5;

export const createCoach = () => ({ prompt: null, pending: null, pendingS: 0, flown: false, done: false, doneS: 0, os: null });

export function coachSeen(storage) {
  try {
    const data = JSON.parse(storage.getItem(COACH_KEY) || 'null');
    return !!(data && data.v === 1 && data.seen === true);
  } catch {
    return false;
  }
}

export function markCoachSeen(storage, now = Date.now()) {
  try { storage.setItem(COACH_KEY, JSON.stringify({ v: 1, seen: true, at: now })); } catch { /* private mode */ }
}
