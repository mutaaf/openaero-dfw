// Boot JS headroom (0243): the drills' loaders, the landing coach's words and sound left the boot chunk for
// lazy chunks. These pin the seams that move added: every drill main.js loads by name has a loader in
// drills.js that brings that drill's module; coach.js still hands the drills and main.js the boot half it
// moved to coachPrefs.js (one module instance, so a drill's words reach coachText); audio.js starts on an
// AudioContext main.js made inside a tap that came before the chunk.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import * as drills from '../../src/drills.js';
import * as coach from '../../src/coach.js';
import * as coachPrefs from '../../src/coachPrefs.js';
import { createAudio } from '../../src/audio.js';

const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');

describe('drills.js: one lazy chunk for the drills\' loaders (0243)', () => {
  // Every string literal in a loadDrill(...) call's third argument (including the ternaries' arms).
  const names = [...main.matchAll(/loadDrill\(mission, [\w[\]]+, ([^,]+?), \(lib\)/g)]
    .flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((n) => n[1]));

  it('main.js names 25 drills (0256: the soft-field landing), each with a loader here', () => {
    expect(new Set(names).size).toBe(25);
    for (const n of names) expect(typeof drills[n], n).toBe('function');
    expect(Object.keys(drills).sort()).toEqual([...new Set(names)].sort());
  });

  it('main.js imports no drill module itself (one import() for the lot)', () => {
    for (const n of names) expect(main, n).not.toContain(`import('./${n}.js')`);
    expect(main).toContain("import('./drills.js')");
  });

  it('each loader brings its own drill module', async () => {
    const make = { goAround: 'createGoAround', shortField: 'createShortField', noFlap: 'createNoFlap', wingLow: 'createWingLow',
      xwTakeoff: 'createXwTakeoff', softField: 'createSoftField', shortTakeoff: 'createShortTakeoff', wake: 'createWake',
      upset: 'createUpset', slowFlight: 'createSlowFlight', emergencyDescent: 'createEmergencyDescent', steepTurns: 'createSteepTurns',
      powerOnStall: 'createStallDrill', power180: 'createDeadStick', deadStick: 'createDeadStick', pattern: 'createPattern',
      engineOut: 'createEngineOut', rto: 'createRto', takeoffCoach: 'createTakeoffCoach', lowIfr: 'createDh', windshear: null,
      aroundPoint: 'coachWord', rectCourse: 'coachWord', sTurns: 'coachWord' };
    for (const [n, fn] of Object.entries(make)) {
      const m = await drills[n]();
      expect(Object.keys(m).length, n).toBeGreaterThan(0);
      if (fn) expect(typeof m[fn], `${n}.${fn}`).toBe('function');
    }
  }, 30000);
});

describe('coach.js re-exports its boot half from coachPrefs.js (0243)', () => {
  it('the same bindings, so tests and drills see one coach', () => {
    for (const k of ['COACH_KEY', 'BOUNCE_HIGH_FT', 'createCoach', 'coachSeen', 'markCoachSeen']) expect(coach[k], k).toBe(coachPrefs[k]);
  });
  it('main.js takes only the boot half statically; the words and state machine come lazily', () => {
    expect(main).not.toMatch(/from '\.\/coach\.js'/);
    expect(main).toContain("import('./coach.js')");
    expect(main).not.toMatch(/from '\.\/audio\.js'/);
    expect(main).toContain("import('./audio.js')");
  });
});

describe('audio.js init(ctx): sound starts on a context made in an earlier tap (0243)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const node = () => ({
    connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {}, setTargetAtTime() {} },
    gain: { value: 0, setValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {} },
  });
  class FakeCtx {
    constructor() { FakeCtx.made++; this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; }
    createOscillator() { return node(); } createBiquadFilter() { return node(); } createGain() { return node(); }
    createBufferSource() { return node(); } createBuffer(_c, n) { return { getChannelData: () => new Float32Array(n) }; }
    suspend() { return Promise.resolve(); } resume() { return Promise.resolve(); }
  }
  const sim = () => ({ audioEnabled: false, paused: false });

  it('uses the given context and makes none of its own', async () => {
    vi.stubGlobal('window', { AudioContext: FakeCtx });
    vi.stubGlobal('navigator', {});
    FakeCtx.made = 0;
    const tap = new FakeCtx();
    const s = sim(), changed = vi.fn();
    const audio = createAudio(s, changed);
    expect(audio.state).toBe('off');
    audio.init(tap);
    await vi.dynamicImportSettled();
    expect(audio.ctx).toBe(tap);
    expect(FakeCtx.made).toBe(1);
    expect(s.audioEnabled).toBe(true);
    expect(changed).toHaveBeenCalledOnce();
  });

  it('without one it makes its own, as before', async () => {
    vi.stubGlobal('window', { AudioContext: FakeCtx });
    vi.stubGlobal('navigator', {});
    FakeCtx.made = 0;
    const audio = createAudio(sim(), () => {});
    audio.init();
    await vi.dynamicImportSettled();
    expect(FakeCtx.made).toBe(1);
    expect(audio.state).toBe('running');
  });
});
