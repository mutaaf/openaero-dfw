// The results card (lazy chunk, loaded by main.js at the touchdown or a drill's end): the
// grade, score, personal best, the stabilized-gate verdict and one bar per factor. DOM only;
// main.js pauses the flight first (in the air, 0047; on the rollout, 0106).
import { GRADE_COLOURS } from './landing.js';
import { landingTip } from './landingTip.js';
import { drawStrip, touchdownLabel } from './touchdownStrip.js';
import { saveBestLanding } from './bestTrack.js';
import { dailyGraded } from './daily.js';
// The start screen's Today's flight row (0237) rides in this chunk: main.js fetches it at boot anyway.
import { flownDaily } from './dailyRow.js';
export { mountDaily } from './dailyRow.js';
import { trackPlotSvg, trackLabel, trackLegend, LEGEND_PX, profilePoints, profileSvg, profileSummary, profileLegend } from './trackPlot.js';

const byId = (id) => document.getElementById(id);
// replayBuf: replay.js's buffer on a landing's card (0227's approach profile), else null.
export function showResults(sim, result, best, end, gate, replayBuf = null) {
  const card = byId('resultsCard');
  const goAround = result.kind === 'goAround';
  byId('txtResultTitle').textContent = result.title ?? (goAround ? 'Go-around complete' : 'Landing grade');
  byId('btnKeepRolling').textContent = sim.onGround ? 'KEEP ROLLING' : 'KEEP FLYING';
  // A drill that ended in the ground (the windshear, 0112) has nothing to keep flying: FLY AGAIN only.
  byId('btnKeepRolling').classList.toggle('hidden', result.kind === 'windshear' && result.grade === 'CRASH');
  const gradeEl = byId('txtGrade');
  gradeEl.textContent = result.grade;
  gradeEl.className = `${result.grade === 'CRASH' ? 'text-2xl' : 'text-5xl'} font-black w-20 text-center ${GRADE_COLOURS[result.grade]}`;
  byId('txtScore').textContent = String(result.score);
  byId('txtResultRunway').textContent = end.name;
  const reason = byId('txtGradeReason');
  // A tank run dry (fuel.js, 0162) says so first: the engine didn't just fail.
  const why = [sim.fuelOut && 'FUEL EXHAUSTED: the engine stopped.', result.reason].filter(Boolean).join(' ');
  reason.textContent = why;
  reason.classList.toggle('hidden', !why);
  // The one thing to fix next time (0061); none for an S or a drill's own card.
  const tip = landingTip(result, { kid: sim.assist === 'kid', noEngine: !!sim.engineFailed });
  byId('txtTip').textContent = tip || '';
  byId('tipRow').classList.toggle('hidden', !tip);
  const bestEl = byId('txtBest');
  if (best.isNewBest) bestEl.textContent = best.previous ? `★ New personal best (was ${best.previous.score})` : '★ First personal best on this mission';
  else bestEl.textContent = best.best ? `Personal best: ${best.best.grade} · ${best.best.score}` : '';
  // Kid and Learner bests are their own (assists.js): say which level this grade is for.
  if (bestEl.textContent && sim.assist !== 'pilot') bestEl.textContent = `${sim.assist === 'kid' ? 'Kid' : 'Learner'} level · ${bestEl.textContent}`;
  // Today's flight (0237, daily.js): Fly started today's mission at today's time of day, and it landed on that runway:
  // the Dallas date keeps its best grade.
  let daily = null;
  try { daily = dailyGraded(window.localStorage, flownDaily(), sim, end?.id, result); } catch { /* storage unavailable */ }
  if (daily) bestEl.textContent = [bestEl.textContent, `Today's flight, best today: ${daily}`].filter(Boolean).join(' · ');
  // Not scored: the stabilized-gate verdict (null when the mission started below the gate).
  const gateEl = byId('txtStabilized');
  gateEl.classList.toggle('hidden', !gate && !result.note);
  if (gate) {
    gateEl.textContent = gate.stable ? `Stabilized at ${gate.gateHeight} ft ✓`
      : `Unstabilized at ${gate.gateHeight} ft ✗ ${gate.failing.join(', ')}`;
    // The drill flown back to stable: landing was the right call (0047).
    if (gate.stable && sim.goAround) gateEl.textContent += ' You fixed it: landing was right';
    if ((result.wake || result.shortField || result.noFlap || result.entry || result.wingLow || result.softLanding) && result.note) gateEl.textContent += ` · ${result.note}`; // the wake (0115), short-field (0181) and pattern-entry (0187), wing-low (0188) and soft-field (0256) lessons' verdicts beside the gate's
    gateEl.classList.toggle('text-emerald-300', gate.stable); // over the amber default (later in the CSS)
  } else if (result.note) {
    gateEl.textContent = `${result.note} ✓`;
    gateEl.classList.add('text-emerald-300');
  }
  const list = byId('resultsFactors');
  list.innerHTML = '';
  for (const f of result.factors) {
    const li = document.createElement('li');
    li.className = 'flex flex-col gap-0.5';
    const tone = f.score >= 85 ? 'bg-emerald-400' : f.score >= 60 ? 'bg-amber-400' : 'bg-red-400';
    li.innerHTML = `<div class="flex justify-between"><span class="text-slate-400">${f.label}</span><span>${f.value}</span></div>`
      + `<div class="h-1.5 rounded bg-slate-800 overflow-hidden"><div class="h-full ${tone}" style="width:${f.score}%"></div></div>`;
    list.appendChild(li);
  }
  card.classList.remove('hidden');
  // The runway strip (0088): a landing on the runway's own picture; none for a drill's card or a
  // glide that missed the runway (the miss is its own line, the strip would only pin it to an edge).
  const strip = byId('touchdownStrip');
  const td = result.madeRunway === false || !result.touchdown ? null : { ...result.touchdown, displacedM: end.displacedM || 0, zoneM: result.zoneM };
  strip.classList.toggle('hidden', !td);
  strip.setAttribute('aria-label', td ? touchdownLabel(td) : '');
  shownStrip = td ? { td, grade: result.grade } : null;
  if (td) drawStrip(strip, td, result.grade);
  // A ground-reference lesson's track from above (0211, trackPlot.js): an SVG, so it fits any size it is given.
  const plot = byId('trackPlot');
  plot.classList.toggle('hidden', !result.track);
  plot.innerHTML = result.track ? trackPlotSvg(result.track, plot.clientHeight - LEGEND_PX) + trackLegend(result.track) : '';
  plot.setAttribute('aria-label', result.track ? trackLabel(result.track) : '');
  // The approach from the side against the 3° path (0227): a landing on the runway with 5 s of final in the replay's
  // buffer; not a lesson with its own plot. Built once here, never per frame.
  const side = byId('profilePlot');
  const prof = replayBuf && td && !result.track ? profilePoints(replayBuf, end, td.pastThresholdM) : null;
  side.classList.toggle('hidden', !prof);
  side.innerHTML = prof ? profileSvg(prof) + profileLegend : '';
  side.setAttribute('aria-label', prof ? profileSummary(prof) : '');
  // A new personal best keeps its final approach (0229, bestTrack.js): the ghost's data. Storage may throw.
  try { saveBestLanding(localStorage, best, result, replayBuf, end, td); } catch { /* blocked storage */ }
  const body = byId('resultsBody');
  body.scrollTop = 0;
  markMore();
}
// The card's middle scrolls on a short screen (0125): fade its foot while there is more below.
function markMore() {
  const body = byId('resultsBody');
  body.classList.toggle('more', body.scrollTop + body.clientHeight < body.scrollHeight - 2);
}
byId('resultsBody').addEventListener('scroll', markMore, { passive: true });
// Turned sideways with the card up, the strip changes size: draw it again at the new one.
let shownStrip = null;
addEventListener('resize', () => {
  if (shownStrip && !byId('resultsCard').classList.contains('hidden')) drawStrip(byId('touchdownStrip'), shownStrip.td, shownStrip.grade);
  markMore();
});
