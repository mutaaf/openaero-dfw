import { describe, it, expect, vi } from 'vitest';
import { imageryStep, createImageryStatus, IMAGERY_GRACE_S, imageryToastText, imageryToastTop, NO_IMAGERY_CREDIT } from '../../src/imageryStatus.js';

const SIM = (o = {}) => ({ assist: 'pilot', onGround: false, raFt: 1200, satelliteEnabled: true, ...o });

// Ticket 0236: the imagery credit must not claim Esri imagery over a ground that has none.
const s0 = () => ({ down: false, l0: 0, f0: 0 });

describe('imageryStep (0236)', () => {
  it('waits out the first seconds of flight before deciding', () => {
    const s = s0();
    expect(imageryStep(s, 0, 4, IMAGERY_GRACE_S - 0.1)).toBe(false);
    expect(imageryStep(s, 0, 4, IMAGERY_GRACE_S)).toBe(true);
  });

  it('is unavailable when every tile failed, or failures outnumber loads more than 3 to 1', () => {
    expect(imageryStep(s0(), 0, 1, 10)).toBe(true);
    expect(imageryStep(s0(), 2, 7, 10)).toBe(true);
    expect(imageryStep(s0(), 2, 6, 10)).toBe(false); // 3:1 exactly is a patchy edge, not an outage
    expect(imageryStep(s0(), 20, 1, 10)).toBe(false); // one missing tile at a fine zoom
    expect(imageryStep(s0(), 5, 0, 10)).toBe(false);
  });

  it('comes back as soon as a tile loads, and does not flap straight back down', () => {
    const s = s0();
    expect(imageryStep(s, 0, 8, 6)).toBe(true);
    expect(imageryStep(s, 0, 12, 7)).toBe(true); // more failures: still down
    expect(imageryStep(s, 1, 12, 8)).toBe(false); // a tile loaded: back
    // The old failures (12 vs 1 loaded) no longer count; only what happens after the recovery does.
    expect(imageryStep(s, 1, 12, 9)).toBe(false);
    expect(imageryStep(s, 4, 13, 10)).toBe(false);
    expect(imageryStep(s, 4, 22, 11)).toBe(true); // a fresh outage after it (10 failed vs 3 loaded): down again
  });
});

describe('createImageryStatus (0236)', () => {
  const fakeCredit = (hidden = false) => {
    const attrs = { href: 'https://www.esri.com/terms' };
    return {
      parentElement: { classList: { contains: (c) => c === 'hidden' && hidden } },
      textContent: 'Satellite imagery © Esri, Maxar, Earthstar Geographics',
      getAttribute: (k) => attrs[k] ?? null,
      setAttribute: (k, v) => { attrs[k] = v; },
      removeAttribute: (k) => { delete attrs[k]; },
    };
  };

  it('swaps the credit and toasts once per page; a loaded tile restores the credit', () => {
    const stats = { loaded: 0, failed: 3 };
    const credit = fakeCredit();
    const toast = vi.fn();
    const st = createImageryStatus(stats, credit, toast, SIM());
    st.update(1, true); // behind the menu: not flight time
    st.update(4, false);
    expect(credit.textContent).toMatch(/^Satellite imagery ©/);
    st.update(1.1, false);
    expect(credit.textContent).toBe(NO_IMAGERY_CREDIT);
    expect(credit.getAttribute('href')).toBe(null);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0][0]).toBe(imageryToastText(false));
    stats.loaded = 1;
    st.update(0.1, false);
    expect(credit.textContent).toBe('Satellite imagery © Esri, Maxar, Earthstar Geographics');
    expect(credit.getAttribute('href')).toBe('https://www.esri.com/terms');
    stats.failed = 30;
    st.update(0.1, false);
    expect(credit.textContent).toBe(NO_IMAGERY_CREDIT);
    expect(toast).toHaveBeenCalledTimes(1); // once per page
  });

  it('speaks plainly on Kid and Learner', () => {
    expect(imageryToastText(false)).toBe('No satellite imagery right now: the terrain is plain. Flying still works.');
    expect(imageryToastText(true)).not.toMatch(/satellite|terrain|connection/i);
    const toast = vi.fn();
    const st = createImageryStatus({ loaded: 0, failed: 1 }, fakeCredit(), toast, SIM({ assist: 'kid' }));
    st.update(6, false);
    expect(toast.mock.calls[0][0]).toBe(imageryToastText(true));
    expect(toast.mock.calls[0][1], 'longer to read on Kid').toBe(8000);
  });

  it('swaps the credit at once but holds the toast through the last 500 ft of a landing', () => {
    const sim = SIM({ raFt: 300 });
    const credit = fakeCredit();
    const toast = vi.fn();
    const st = createImageryStatus({ loaded: 0, failed: 2 }, credit, toast, sim);
    st.update(6, false);
    expect(credit.textContent).toBe(NO_IMAGERY_CREDIT);
    expect(toast).not.toHaveBeenCalled();
    sim.onGround = true; sim.raFt = 0;
    st.update(0.1, false);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('does not run its clock or toast while photoreal hides the credit or Grid is on', () => {
    for (const [credit, sim] of [[fakeCredit(true), SIM()], [fakeCredit(), SIM({ satelliteEnabled: false })]]) {
      const toast = vi.fn();
      const st = createImageryStatus({ loaded: 0, failed: 9 }, credit, toast, sim);
      st.update(30, false);
      expect(credit.textContent).toMatch(/^Satellite imagery ©/);
      expect(toast).not.toHaveBeenCalled();
    }
  });

  it('puts the toast above the horizon band, or below it on a short landscape phone', () => {
    expect(imageryToastTop(390, 844)).toBe('20%');
    expect(imageryToastTop(1280, 720)).toBe('20%');
    expect(imageryToastTop(844, 390)).toBe('66%');
  });
});
