// Today's flight on the start screen (0237): the row above the mission picker (index.html #btnDaily) that
// names today's mission and time of day (daily.js) and flies it in one tap. A lazy chunk, fetched with the
// results card's (main.js boot): it drives the start screen's own controls (the mission's card, the When?
// button, Fly), so main.js pays nothing for it. Hidden when today's mission is not in the picker.
import { MISSIONS } from './missions.js';
import { TIME_MODES } from './sun.js';
import { GRADE_COLOURS } from './landing.js';
import { dailyKey, dailyPick, loadDaily } from './daily.js';

const WHEN = { Noon: 'by day', Dusk: 'at dusk', Night: 'at night' };

export function mountDaily(doc = document, store = () => window.localStorage) {
  const btn = doc.getElementById('btnDaily');
  if (!btn) return null;
  const done = doc.getElementById('txtDailyDone');
  let pick = null;
  const card = () => pick && doc.querySelector(`#missionList .btnMission[data-scenario="${pick.key}"]`);
  // Re-read whenever the start screen opens: a landing may have graded it, or midnight in Dallas passed.
  const refresh = () => {
    pick = dailyPick(dailyKey(new Date()), MISSIONS);
    const ok = !!card();
    btn.classList.toggle('hidden', !ok);
    btn.classList.toggle('flex', ok);
    if (!ok) return;
    doc.getElementById('txtDailyMission').textContent = pick.mission.label;
    doc.getElementById('txtDailyTime').textContent = WHEN[pick.time];
    let grade = null;
    try { grade = loadDaily(store(), pick.date); } catch { /* storage unavailable: not done */ }
    done.textContent = grade ? `Done today: ${grade}` : '';
    done.className = `shrink-0 text-[10px] font-mono ${grade ? `rounded bg-slate-950/80 px-1.5 py-0.5 ${GRADE_COLOURS[grade]}` : ''}`;
    btn.setAttribute('aria-label', `Today's flight: ${pick.mission.label}, ${WHEN[pick.time]}.${grade ? ` Done today: ${grade}.` : ''} Fly it`);
  };
  btn.addEventListener('click', () => {
    refresh();
    const c = card();
    if (!c) return;
    c.click(); // loads the mission (and gives back any sky a night mission had taken)
    doc.querySelector(`#timePicker .btnTime[data-time="${TIME_MODES.indexOf(pick.time)}"]`)?.click();
    doc.getElementById('btnStartFlight').click();
  });
  doc.getElementById('btnOpenMissions')?.addEventListener('click', refresh);
  refresh();
  // Boot scrolled a returning player's Continue card into view before this row arrived above it: keep it there.
  if (/Continue/.test(doc.getElementById('btnStartFlight')?.textContent)) doc.querySelector('#missionList .btnMission.active')?.scrollIntoView({ block: 'nearest' });
  return refresh;
}
