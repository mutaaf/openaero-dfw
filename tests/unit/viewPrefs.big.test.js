import { describe, it, expect } from 'vitest';
import { VIEW_KEY, loadCleanView, saveCleanView, loadBigHud, saveBigHud } from '../../src/viewPrefs.js';

// 0244: HUD text Normal / Large is an added `big` field of openaero_view_v1 (older records read false).
const mem = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};

describe('HUD text size preference (0244)', () => {
  it('is Normal on a first visit and on a record written before 0244', () => {
    expect(loadBigHud(mem())).toBe(false);
    expect(loadBigHud(mem({ [VIEW_KEY]: JSON.stringify({ v: 1, clean: false, at: 3 }) }))).toBe(false);
  });
  it('round-trips big and keeps the clean view (both ways)', () => {
    const st = mem({ [VIEW_KEY]: JSON.stringify({ v: 1, clean: false, at: 3 }) });
    saveBigHud(st, true, 7);
    expect(JSON.parse(st.getItem(VIEW_KEY))).toEqual({ v: 1, clean: false, big: true, at: 7 });
    expect(loadBigHud(st)).toBe(true);
    expect(loadCleanView(st)).toBe(false);
    saveCleanView(st, true, 9);
    expect(JSON.parse(st.getItem(VIEW_KEY))).toEqual({ v: 1, clean: true, big: true, at: 9 });
    expect(loadBigHud(st)).toBe(true);
    saveBigHud(st, false, 11);
    expect(loadBigHud(st)).toBe(false);
    expect(loadCleanView(st)).toBe(true);
  });
  it('a first save of big alone leaves the clean view at its default (on)', () => {
    const st = mem();
    saveBigHud(st, true, 1);
    expect(loadCleanView(st)).toBe(true);
    expect(loadBigHud(st)).toBe(true);
  });
  it('ignores junk and other versions, and storage that throws', () => {
    expect(loadBigHud(mem({ [VIEW_KEY]: '{nope' }))).toBe(false);
    expect(loadBigHud(mem({ [VIEW_KEY]: JSON.stringify({ v: 1, clean: true, big: 'yes' }) }))).toBe(false);
    expect(loadBigHud(mem({ [VIEW_KEY]: JSON.stringify({ v: 2, clean: true, big: true }) }))).toBe(false);
    // A junk record is replaced, not merged.
    const st = mem({ [VIEW_KEY]: '{nope' });
    saveBigHud(st, true, 2);
    expect(JSON.parse(st.getItem(VIEW_KEY))).toEqual({ v: 1, clean: true, big: true, at: 2 });
    const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    expect(loadBigHud(throwing)).toBe(false);
    expect(() => saveBigHud(throwing, true)).not.toThrow();
    expect(() => saveCleanView(throwing, true)).not.toThrow();
  });
});
