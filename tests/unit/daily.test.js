import { describe, it, expect } from 'vitest';
import { DAILY_KEY, DAILY_POOL, DAILY_TIMES, dailyKey, dailyPick, fnv1a, loadDaily, recordDaily, dailyGraded } from '../../src/daily.js';
import { MISSIONS } from '../../src/missions.js';
import { TIME_MODES } from '../../src/sun.js';

// Ticket 0237: "Today's flight", one mission and time of day per Dallas calendar date, the same for
// everyone, chosen by a pure function of the date (no server, no account).
const mem = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};
const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
const nextKey = (key, n = 1) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

describe("today's flight: the Dallas date (0237)", () => {
  it('rolls over at midnight CST (06:00Z), not at UTC midnight', () => {
    expect(dailyKey(new Date('2026-12-02T05:59:00Z'))).toBe('2026-12-01');
    expect(dailyKey(new Date('2026-12-02T06:01:00Z'))).toBe('2026-12-02');
    expect(dailyKey(new Date('2026-12-02T00:30:00Z'))).toBe('2026-12-01'); // 18:30 CST the evening before
  });
  it('rolls over at midnight CDT (05:00Z) after the spring change (2027-03-14, 02:00 CST → 03:00 CDT)', () => {
    // Midnight that begins the 14th is still CST (06:00Z); midnight that begins the 15th is CDT (05:00Z).
    expect(dailyKey(new Date('2027-03-14T05:59:00Z'))).toBe('2027-03-13');
    expect(dailyKey(new Date('2027-03-14T06:00:00Z'))).toBe('2027-03-14');
    expect(dailyKey(new Date('2027-03-15T04:59:00Z'))).toBe('2027-03-14');
    expect(dailyKey(new Date('2027-03-15T05:00:00Z'))).toBe('2027-03-15');
  });
});

describe("today's flight: the pick (0237)", () => {
  it('every pool mission is in the catalogue, flies its own runway with no sky or airplane of its own, and grades', () => {
    for (const key of DAILY_POOL) {
      const m = MISSIONS.find((x) => x.key === key);
      expect(m, key).toBeTruthy();
      expect(m.kind, key).toBe('final');
      expect(m.sun, key).toBeUndefined(); // the pick's time of day must stick
      expect(m.aircraft, key).toBeUndefined(); // your airplane, every level
    }
    expect(new Set(DAILY_POOL).size).toBe(DAILY_POOL.length);
    for (const t of DAILY_TIMES) expect(TIME_MODES).toContain(t);
  });
  it('is deterministic: the same date gives the same mission and time of day on every call', () => {
    const a = dailyPick('2026-12-02', MISSIONS);
    for (let i = 0; i < 5; i++) expect(dailyPick('2026-12-02', MISSIONS)).toEqual(a);
    expect(a.date).toBe('2026-12-02');
    expect(DAILY_POOL).toContain(a.key);
    expect(a.mission.key).toBe(a.key);
    expect(['Noon', 'Dusk', 'Night']).toContain(a.time);
  });
  it('60 days in a row use at least 6 missions and never repeat the day before (across years too)', () => {
    for (const start of ['2026-12-02', '2027-12-20', '2030-02-01']) {
      let key = start, prev = null;
      const seen = new Set(), times = new Set();
      for (let i = 0; i < 60; i++) {
        const p = dailyPick(key, MISSIONS);
        expect(p.key, key).not.toBe(prev);
        seen.add(p.key); times.add(p.time);
        prev = p.key; key = nextKey(key);
      }
      expect(seen.size).toBeGreaterThanOrEqual(6);
      expect(times).toEqual(new Set(['Noon', 'Dusk', 'Night']));
    }
  });
  it('never repeats the day before over ten years', () => {
    let key = '2026-01-01', prev = null;
    for (let i = 0; i < 3653; i++) {
      const p = dailyPick(key, MISSIONS);
      expect(p.key, key).not.toBe(prev);
      prev = p.key; key = nextKey(key);
    }
  });
  it('a renamed or missing pool key gives no pick, and never throws', () => {
    const p = dailyPick('2026-12-02', MISSIONS);
    expect(dailyPick('2026-12-02', MISSIONS.filter((m) => m.key !== p.key))).toBeNull();
    expect(dailyPick('2026-12-02', [])).toBeNull();
    expect(dailyPick('junk', MISSIONS)).toBeNull();
  });
  it('hashes with FNV-1a (32-bit)', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
  });
});

describe("today's flight: the record (0237)", () => {
  it('keeps the best grade for the date, one record, and a new date replaces it', () => {
    const s = mem();
    expect(loadDaily(s, '2026-12-02')).toBeNull();
    expect(recordDaily(s, '2026-12-02', 'C', 1)).toBe('C');
    expect(recordDaily(s, '2026-12-02', 'A', 2)).toBe('A');
    expect(recordDaily(s, '2026-12-02', 'B', 3)).toBe('A'); // a worse one later keeps the best
    expect(JSON.parse(s.getItem(DAILY_KEY))).toEqual({ v: 1, key: '2026-12-02', grade: 'A', at: 2 });
    expect(loadDaily(s, '2026-12-02')).toBe('A');
    expect(loadDaily(s, '2026-12-03')).toBeNull(); // the next day shows no done mark
    expect(recordDaily(s, '2026-12-03', 'D', 4)).toBe('D');
    expect(JSON.parse(s.getItem(DAILY_KEY))).toEqual({ v: 1, key: '2026-12-03', grade: 'D', at: 4 });
  });
  it('a crash records nothing, junk reads as none, and storage that throws is tolerated', () => {
    const s = mem();
    expect(recordDaily(s, '2026-12-02', 'CRASH', 1)).toBeNull();
    expect(s.getItem(DAILY_KEY)).toBeNull();
    expect(loadDaily(mem({ [DAILY_KEY]: '{oops' }), '2026-12-02')).toBeNull();
    expect(loadDaily(mem({ [DAILY_KEY]: JSON.stringify({ v: 2, key: '2026-12-02', grade: 'S' }) }), '2026-12-02')).toBeNull();
    expect(loadDaily(mem({ [DAILY_KEY]: JSON.stringify({ v: 1, key: '2026-12-02', grade: 'X' }) }), '2026-12-02')).toBeNull();
    expect(loadDaily(throwing, '2026-12-02')).toBeNull();
    expect(recordDaily(throwing, '2026-12-02', 'S', 1)).toBe('S');
  });
  it("records a grade only for today's mission at today's time of day", () => {
    const now = new Date('2026-12-02T18:00:00Z');
    const p = dailyPick('2026-12-02', MISSIONS);
    const mode = TIME_MODES.indexOf(p.time);
    const other = DAILY_POOL.find((k) => k !== p.key);
    const s = mem();
    expect(dailyGraded(s, { missionKey: other, timeOfDayMode: mode }, { grade: 'S' }, now)).toBeNull();
    expect(dailyGraded(s, { missionKey: p.key, timeOfDayMode: (mode + 1) % TIME_MODES.length }, { grade: 'S' }, now)).toBeNull();
    expect(s.getItem(DAILY_KEY)).toBeNull();
    expect(dailyGraded(s, { missionKey: p.key, timeOfDayMode: mode }, { grade: 'B' }, now)).toBe('B');
    expect(loadDaily(s, '2026-12-02')).toBe('B');
  });
});
