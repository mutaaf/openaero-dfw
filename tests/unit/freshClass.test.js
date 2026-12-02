import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { bestGrades } from '../../src/landing.js';
import { anyBest } from '../../src/dailyRow.js';

// Ticket 0240: a first visit (no personal best stored) gets the root class `fresh`, set by index.html's inline
// first-paint script; src/dailyRow.js drops it once a best is stored (anyBest). Both must give the answer
// landing.js bestGrades gives, or the start screen would refold or unfold when the lazy chunk mounts.
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const inline = html.match(/<script>([\s\S]*?classList\.add\('fresh'\)[\s\S]*?)<\/script>/)[1];

const store = (raw, throws = false) => ({ getItem: (k) => { if (throws) throw new Error('denied'); return k === 'openaero_best' ? raw : null; } });
function inlineFresh(storage) {
  const classes = new Set();
  runInNewContext(inline, { localStorage: storage, document: { documentElement: { classList: { add: (c) => classes.add(c) } } }, JSON });
  return classes.has('fresh');
}

const CASES = {
  'nothing stored': null,
  'junk': '{not json',
  'null': 'null',
  'another version': JSON.stringify({ v: 2, missions: { kdfw_35c_final: { score: 80, grade: 'B', at: 1 } } }),
  'no missions': JSON.stringify({ v: 1 }),
  'empty missions': JSON.stringify({ v: 1, missions: {} }),
  'a mission without a grade': JSON.stringify({ v: 1, missions: { kdfw_35c_final: { score: 80, at: 1 } } }),
  'a null mission': JSON.stringify({ v: 1, missions: { kdfw_35c_final: null } }),
  'one best': JSON.stringify({ v: 1, missions: { kdfw_35c_final: { score: 80, grade: 'B', at: 1 } } }),
  'a Kid best only': JSON.stringify({ v: 1, missions: { 'kdal_13l_final@kid': { score: 95, grade: 'S', at: 1 } } }),
};

describe('the first-visit class (0240)', () => {
  for (const [name, raw] of Object.entries(CASES)) {
    it(`${name}: index.html, dailyRow.js and landing.js agree`, () => {
      const s = store(raw);
      const has = Object.keys(bestGrades(s)).length > 0;
      expect(anyBest(s)).toBe(has);
      expect(inlineFresh(s)).toBe(!has);
    });
  }
  it('storage that throws reads as a first visit, and nothing throws', () => {
    const s = store(null, true);
    expect(inlineFresh(s)).toBe(true);
    expect(anyBest(s)).toBe(false);
  });
  it('a stored best really is one: the two plain cases', () => {
    expect(inlineFresh(store(CASES['one best']))).toBe(false);
    expect(inlineFresh(store(null))).toBe(true);
  });
});
