import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { bestGrades } from '../../src/landing.js';
import { loadPrefs } from '../../src/prefs.js';
import { MISSIONS } from '../../src/missions.js';
import { returning } from '../../src/dailyRow.js';

// Ticket 0240: a first visit (no personal best stored, no flight remembered) gets the root class `fresh`, set by
// index.html's inline first-paint script; src/dailyRow.js drops it once the player has flown (returning). Both must
// agree with each other and with the game's own readers (landing.js bestGrades; prefs.js loadPrefs' remembered
// mission, the record that makes the start button Continue), or the start screen would refold or unfold when the
// lazy chunk mounts.
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const inline = html.match(/<script>([\s\S]*?classList\.add\('fresh'\)[\s\S]*?)<\/script>/)[1];
const KEYS = MISSIONS.map((m) => m.key);

const store = (best, prefs = null, throws = false) => ({
  getItem: (k) => { if (throws) throw new Error('denied'); return k === 'openaero_best' ? best : k === 'openaero_prefs_v1' ? prefs : null; },
});
function inlineFresh(storage) {
  const classes = new Set();
  runInNewContext(inline, { localStorage: storage, document: { documentElement: { classList: { add: (c) => classes.add(c) } } }, JSON });
  return classes.has('fresh');
}
const ONE = JSON.stringify({ v: 1, missions: { kdfw_35c_final: { score: 80, grade: 'B', at: 1 } } });
const FLOWN = JSON.stringify({ v: 1, sound: true, camera: 0, mission: 'kdfw_35c_final', at: 1 });

const BESTS = {
  'nothing stored': null,
  'junk': '{not json',
  'null': 'null',
  'another version': JSON.stringify({ v: 2, missions: { kdfw_35c_final: { score: 80, grade: 'B', at: 1 } } }),
  'no missions': JSON.stringify({ v: 1 }),
  'empty missions': JSON.stringify({ v: 1, missions: {} }),
  'a mission without a grade': JSON.stringify({ v: 1, missions: { kdfw_35c_final: { score: 80, at: 1 } } }),
  'a number grade': JSON.stringify({ v: 1, missions: { kdfw_35c_final: { score: 80, grade: 3, at: 1 } } }),
  'a null mission': JSON.stringify({ v: 1, missions: { kdfw_35c_final: null } }),
  'one best': ONE,
  'a Kid best only': JSON.stringify({ v: 1, missions: { 'kdal_13l_final@kid': { score: 95, grade: 'S', at: 1 } } }),
};
const PREFS = {
  'no prefs': null,
  'prefs junk': '[',
  'prefs without a mission (sound only)': JSON.stringify({ v: 1, sound: false, camera: 0, at: 1 }),
  'prefs of another version': JSON.stringify({ v: 2, mission: 'kdfw_35c_final' }),
  'a flight remembered': FLOWN,
};

describe('the first-visit class (0240)', () => {
  for (const [bn, best] of Object.entries(BESTS)) {
    for (const [pn, prefs] of Object.entries(PREFS)) {
      it(`${bn}, ${pn}: index.html, dailyRow.js and the game's readers agree`, () => {
        const s = store(best, prefs);
        const seen = Object.keys(bestGrades(s)).length > 0 || !!loadPrefs(() => s, KEYS, 4).mission;
        expect(returning(s)).toBe(seen);
        expect(inlineFresh(s)).toBe(!seen);
      });
    }
  }
  it('storage that throws reads as a first visit, and nothing throws', () => {
    const s = store(null, null, true);
    expect(inlineFresh(s)).toBe(true);
    expect(returning(s)).toBe(false);
  });
  it('the plain cases: nothing stored is a first visit; a best, or one flight flown, is not', () => {
    expect(inlineFresh(store(null))).toBe(true);
    expect(inlineFresh(store(ONE))).toBe(false);
    expect(inlineFresh(store(null, FLOWN))).toBe(false);
  });
});
