// Today's flight on the start screen (0237): the row above the mission picker (index.html #btnDaily) that
// names today's mission and time of day (daily.js) and flies it in one tap. A lazy chunk, fetched with the
// results card's (main.js boot): it drives the start screen's own controls (the mission's card, the When?
// button, Fly), so main.js pays nothing for it. Hidden when today's mission is not in the picker. While the row is
// scrolled out of sight (a returning player's Continue card is scrolled into view), a small chip by Fly does the same.
import { MISSIONS } from './missions.js';
import { TIME_MODES } from './sun.js';
import { GRADE_COLOURS } from './landing.js';
import { dailyKey, dailyPick, loadDaily, dailyFlight } from './daily.js';

// What the last Fly started (the Dallas date, the mission and When? at the tap): a grade counts for that date's
// flight only if it was started as one (results.js), so a When? changed in flight or midnight passing can't credit it.
let flown = null;
export const flownDaily = () => flown;

// Has this player been here before: a personal best stored (the same test as landing.js bestGrades: a v1 record holding a
// mission with a string grade) or a flight remembered (openaero_prefs_v1's mission, written by Fly; prefs.js loadPrefs also
// drops a key no longer in the catalogue, which still counts here: that player has flown)? The same
// test as index.html's first-paint script that sets the root class `fresh` (0240); written out here, not imported,
// because a new landing.js export used from this lazy chunk costs the boot chunk bytes. tests/unit/freshClass.test.js
// holds them to the same answers.
export function returning(storage) {
  const read = (k) => { try { return JSON.parse(storage.getItem(k)); } catch { return null; /* storage unavailable or junk */ } };
  const b = read('openaero_best');
  const p = read('openaero_prefs_v1');
  const best = !!b && b.v === 1 && !!b.missions && typeof b.missions === 'object' && Object.values(b.missions).some((m) => typeof m?.grade === 'string');
  return best || (!!p && p.v === 1 && typeof p.mission === 'string' && !!p.mission);
}

const WHEN = { Noon: 'by day', Dusk: 'at dusk', Night: 'at night' };

export function mountDaily(doc = document, store = () => window.localStorage) {
  const btn = doc.getElementById('btnDaily');
  if (!btn) return null;
  const chip = doc.getElementById('btnDailyChip');
  const done = doc.getElementById('txtDailyDone');
  const level = () => doc.querySelector('#assistPicker .btnAssist.active')?.dataset.assist || 'pilot';
  const timeBtn = (i) => doc.querySelector(`#timePicker .btnTime[data-time="${i}"]`);
  let pick = null;
  let inView = true;
  const card = () => pick && doc.querySelector(`#missionList .btnMission[data-scenario="${pick.key}"]`);
  // Re-read whenever the start screen opens: a landing may have graded it, or midnight in Dallas passed.
  const refresh = () => {
    // A first visit's folded start screen (0240, index.html sets `fresh`) unfolds once the player has flown (or stored a
    // best): here, as the start screen opens, never under a finger. The same test as index.html's, so mounting changes nothing.
    try { if (returning(store())) doc.documentElement.classList.remove('fresh'); } catch { /* storage unavailable: as it was */ }
    pick = dailyPick(dailyKey(new Date()), MISSIONS);
    const ok = !!card();
    btn.classList.remove('invisible');
    btn.classList.toggle('hidden', !ok);
    chip?.classList.toggle('hidden', !ok || inView);
    if (!ok) return;
    doc.getElementById('txtDailyMission').textContent = pick.mission.label;
    doc.getElementById('txtDailyTime').textContent = WHEN[pick.time];
    let grade = null;
    try { grade = loadDaily(store(), pick.date, level()); } catch { /* storage unavailable: not done */ }
    done.textContent = grade ? `Done today: ${grade}` : '';
    done.className = `shrink-0 text-[10px] font-mono ${grade ? `rounded bg-slate-950/80 px-1.5 py-0.5 ${GRADE_COLOURS[grade]}` : ''}`;
    btn.setAttribute('aria-label', `Today's flight: ${pick.mission.label}, ${WHEN[pick.time]}.${grade ? ` Done today: ${grade}.` : ''} Fly it`);
    chip?.setAttribute('aria-label', `Fly today's flight: ${pick.mission.label}, ${WHEN[pick.time]}`);
  };
  // The pick's time of day is lent, like a night mission's own sky: the next mission picked by hand gives the
  // player's own When? back, unless they chose one themselves meanwhile.
  let lent = null; // the When? index the row replaced
  let ours = false;
  doc.getElementById('timePicker')?.addEventListener('click', (e) => { if (!ours && e.target.closest('.btnTime')) lent = null; });
  doc.getElementById('btnTimeOfDay')?.addEventListener('click', () => { lent = null; });
  // A mission with its own sky (a night ILS) keeps it; the When? comes back with the next one without.
  const giveBack = (key) => {
    if (lent == null || MISSIONS.find((m) => m.key === key)?.sun) return;
    const i = lent;
    lent = null;
    timeBtn(i)?.click();
  };
  doc.getElementById('missionList')?.addEventListener('click', (e) => { const c = !ours && e.target.closest('.btnMission'); if (c) giveBack(c.dataset.scenario); });
  doc.getElementById('selScenario')?.addEventListener('change', (e) => giveBack(e.target.value));
  const fly = () => {
    refresh();
    const c = card();
    if (!c) return;
    const before = Number(doc.querySelector('#timePicker .btnTime.active')?.dataset.time);
    ours = true;
    try {
      c.click(); // loads the mission (and gives back any sky a night mission had taken)
      const mine = Number(doc.querySelector('#timePicker .btnTime.active')?.dataset.time);
      const want = TIME_MODES.indexOf(pick.time);
      if (mine !== want) { lent ??= Number.isInteger(mine) ? mine : before; timeBtn(want)?.click(); }
    } finally { ours = false; }
    doc.getElementById('btnStartFlight').click();
  };
  btn.addEventListener('click', fly);
  chip?.addEventListener('click', fly);
  doc.getElementById('btnOpenMissions')?.addEventListener('click', refresh);
  for (const b of doc.querySelectorAll('#assistPicker .btnAssist')) b.addEventListener('click', refresh);
  doc.getElementById('btnStartFlight')?.addEventListener('click', () => {
    const key = doc.querySelector('#missionList .btnMission.active')?.dataset.scenario;
    const mode = Number(doc.querySelector('#timePicker .btnTime.active')?.dataset.time);
    flown = key && Number.isInteger(mode) ? dailyFlight(new Date(), key, mode) : null;
  });
  if (chip && typeof IntersectionObserver === 'function') {
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; chip.classList.toggle('hidden', btn.classList.contains('hidden') || inView); },
      { root: doc.getElementById('modalScroll') }).observe(btn);
  }
  refresh();
  return refresh;
}
