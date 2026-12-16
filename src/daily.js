// Today's flight (0237): one mission (its runway) and one time of day per Dallas calendar date, the same for everyone,
// chosen by a pure function of the date alone (no server, no account, no leaderboard). Pure: the clock and
// the storage come in as arguments. src/dailyRow.js puts it on the start screen; results.js records the grade.
//
// The pick: day d (days since 1970-01-01 of the Dallas date) is slot d mod n of cycle floor(d / n), where
// every cycle is its own shuffle of the pool (Fisher-Yates driven by xorshift32, seeded by FNV-1a of the
// cycle's number). So every pool mission comes round once every n days, no day repeats the day before (a
// cycle whose first pick would equal the previous cycle's last swaps its first two), and the time of day
// is FNV-1a of the date key itself.
import { TIME_MODES } from './sun.js';

export const DAILY_KEY = 'openaero_daily_v1';

// Finals the Kid level can fly hands-off (assists.js lands them): no sky or airplane of their own, so the
// pick's time of day and the player's airplane hold, and every runway here is lit (runwayLights.js), so Night is a
// real night approach; each end's approach lights are its FAA record's (0247: KAFW 34L has only REILs, its blurb says so). Not `crosswind_today`: its runway comes
// from the live METARs and would differ between players. One mission per runway end (not 35C's flare challenge
// too: "never the day before" would still give 35C four days running). Append only: reordering changes every day's pick.
export const DAILY_POOL = [
  'kdfw_35c_final', 'kdfw_17c_final', 'kdfw_36l_final', 'kdfw_13r_final',
  'kdal_31r_final', 'kdal_13l_final', 'kads_16_final', 'kafw_34l_final', 'kftw_16_final', 'kgky_34_final',
];
// Day twice as often as dusk or night: the times are When?'s presets (sun.js TIME_MODES).
export const DAILY_TIMES = ['Noon', 'Noon', 'Dusk', 'Night'];

const DALLAS_DATE = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' });

/** The Dallas calendar date of `now` as 'YYYY-MM-DD' (America/Chicago, the zone sun.js's Now uses). */
export function dailyKey(now = new Date()) {
  const p = {};
  for (const { type, value } of DALLAS_DATE.formatToParts(now)) p[type] = value;
  return `${p.year}-${p.month}-${p.day}`;
}

/** 32-bit FNV-1a of a string's UTF-16 code units. */
export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

function shuffle(cycle, n) {
  const order = Array.from({ length: n }, (_, i) => i);
  let s = fnv1a(`openaero-daily-${cycle}`) || 1;
  for (let i = n - 1; i > 0; i--) {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    const j = s % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** { key, mission, time, date } for a date key, or null (a bad key, or the day's mission not in `missions`). */
export function dailyPick(date, missions) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const n = DAILY_POOL.length;
  const day = Math.round(Date.UTC(+m[1], m[2] - 1, +m[3]) / 86400000);
  const cycle = Math.floor(day / n);
  const order = shuffle(cycle, n);
  if (order[0] === shuffle(cycle - 1, n)[n - 1]) [order[0], order[1]] = [order[1], order[0]];
  const key = DAILY_POOL[order[day - cycle * n]];
  const mission = missions.find((x) => x.key === key);
  return mission ? { key, mission, time: DAILY_TIMES[fnv1a(date) % DAILY_TIMES.length], date } : null;
}

const RANK = { D: 1, C: 2, B: 3, A: 4, S: 5 };

// One record, for one date: the best grade at each assist level (assists.js; like openaero_best's @kid / @learner, a
// Kid's hands-off S and a Pilot's hand-flown one are not the same flight). A record of another date reads as none.
const readDaily = (storage, date) => {
  try {
    const d = JSON.parse(storage.getItem(DAILY_KEY));
    return d?.v === 1 && d.key === date && d.grades && typeof d.grades === 'object' ? d : null;
  } catch {
    return null;
  }
};

/** The best grade stored for `date` at `level`, or null (none, another date's, junk, or storage that throws). */
export function loadDaily(storage, date, level) {
  const g = readDaily(storage, date)?.grades[level];
  return RANK[g] ? g : null;
}

/** Keeps `grade` for `date` at `level` if it beats the stored one (one record: another date's is replaced). Returns the best, or null for a crash. */
export function recordDaily(storage, date, level, grade, now = Date.now()) {
  if (!RANK[grade]) return null;
  const prev = loadDaily(storage, date, level);
  if (prev && RANK[prev] >= RANK[grade]) return prev;
  const grades = { ...readDaily(storage, date)?.grades, [level]: grade };
  try { storage.setItem(DAILY_KEY, JSON.stringify({ v: 1, key: date, grades, at: now })); } catch { /* private mode */ }
  return grade;
}

/** What Fly started, for dailyGraded: { date, key, time } (the Dallas date, mission and When? at the tap). */
export const dailyFlight = (now, missionKey, mode) => ({ date: dailyKey(now), key: missionKey, time: TIME_MODES[mode] });

/**
 * A graded flight counts when Fly started today's mission at today's time of day (`flight`, from dailyFlight at the
 * tap, judged against the date it was flown on, even past midnight) and it is still that mission, at that time of
 * day, landed on that mission's runway end (`endId`; airports.js ids are AIRPORT_IDENT), kept under `sim.assist`.
 */
export function dailyGraded(storage, flight, sim, endId, result, now = Date.now()) {
  const pick = flight && dailyPick(flight.date, [{ key: flight.key }]);
  if (!pick || pick.time !== flight.time || sim.missionKey !== pick.key || TIME_MODES[sim.timeOfDayMode] !== pick.time) return null;
  const m = sim.loadedMission;
  if (!m || m.key !== pick.key || endId !== `${m.airport}_${m.rwy}`) return null;
  return recordDaily(storage, pick.date, sim.assist, result.grade, now);
}
