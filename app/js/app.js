'use strict';
/* =====================================================================
   De app: Schoolwijs-SDK, voortgang, reeksen vragen, bewijs (evidence).
   Werkt ook zonder Schoolwijs (los geopend): dan bewaart de browser de voortgang.
   ===================================================================== */
const App = {sw: null, ctx: {mode: 'standalone'}, standalone: true, view: '3d', data: null, current: null};
const KEY = 'voortgang', LOCAL = 'chemie-waarom-reageert-dit:';
const STATION_KEYS = Chemie.STATIONS.map(st => st.key);
const fresh = () => ({v: 1, seen: {}, wrong: [], streak: {}, ms: {}, best: {}, played: {}, view: null});
const cut = (x, n = 200) => { const t = String(x ?? ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
// De versie die ook het beheer van Schoolwijs toont. Zonder Schoolwijs: geen versie.
const appVersion = () => (App.standalone ? null : App.ctx.app?.version ?? null);

// Elke SDK-oproep apart beveiligd: een fout in Schoolwijs mag het oefenen nooit stoppen.
function safe(fn, fallback = null) {
  try {
    const r = fn();
    return r && typeof r.then === 'function' ? r.catch(e => { console.warn('Schoolwijs:', e?.message ?? e); return fallback; }) : r;
  } catch (e) {
    console.warn('Schoolwijs:', e?.message ?? e);
    return fallback;
  }
}

/* ---------- voortgang bewaren ---------- */
async function load() {
  let raw = null;
  if (App.sw?.storage) raw = await safe(() => App.sw.storage.get(KEY));
  else try { raw = localStorage.getItem(LOCAL + KEY); } catch (e) { /* geen opslag beschikbaar */ }
  try { if (typeof raw === 'string') raw = JSON.parse(raw); } catch (e) { raw = null; }
  const d = fresh();
  if (raw && raw.v === 1) {
    for (const k of ['seen', 'streak', 'ms', 'best', 'played']) if (raw[k] && typeof raw[k] === 'object') d[k] = raw[k];
    if (Array.isArray(raw.wrong)) d.wrong = raw.wrong.filter(id => Chemie.unitById(id)).slice(0, 40);
    if (raw.view === '2d' || raw.view === '3d') d.view = raw.view;
  }
  return d;
}
function save() {
  const d = App.data;
  if (App.sw?.storage) safe(() => App.sw.storage.set(KEY, d));
  else try { localStorage.setItem(LOCAL + KEY, JSON.stringify(d)); } catch (e) { /* geen opslag beschikbaar */ }
}

/* ---------- voorkeuren uit Schoolwijs ---------- */
const RM_MEDIA = matchMedia('(prefers-reduced-motion: reduce)');
function applyPrefs(p) {
  RM = !!p?.reducedMotion || RM_MEDIA.matches;
}

/* ---------- de kaart ---------- */
function stationStatus(key) {
  if (App.data.ms[key]) return 'beheerst';
  return App.data.played[key] ? 'bezig' : 'nieuw';
}
function showMapScreen() {
  App.current = null;
  const d = App.data;
  const list = Chemie.STATIONS.map(st => ({...st, status: stationStatus(st.key)}));
  const fin = d.best.eindproef >= .8 ? 'beheerst' : d.played.eindproef ? 'bezig' : 'nieuw';
  list.push({n: 0, naam: 'Eindproef', sub: 'alles door elkaar', icon: 'star', status: fin});
  const nxt = list.findIndex(st => st.status !== 'beheerst');
  if (nxt >= 0) list[nxt].next = true;
  showMap({
    stations: list, view: App.view, version: appVersion(),
    onPick: i => (i < 5
      ? startSeries({stations: [STATION_KEYS[i]], count: 10, key: STATION_KEYS[i], label: `Station ${i + 1} · ${Chemie.STATIONS[i].naam}`})
      : startSeries({stations: STATION_KEYS, count: 15, minLevel: 2, key: 'eindproef', label: 'Eindproef'})),
    onView: md => { App.view = md; d.view = md; save(); showMapScreen(); },
  });
}

/* ---------- een reeks vragen ---------- */
function startSeries({stations, count, minLevel = 1, key, label}) {
  const units = Chemie.series({stations, count, wrong: App.data.wrong, minLevel});
  const run = {queue: units.map(u => ({...u, first: true})), i: 0, count, right: 0, key, label, perStation: {}, milestones: [], sent: [], repeats: {}, done: false};
  if (key === 'eindproef') App.data.played.eindproef = (App.data.played.eindproef ?? 0) + 1;
  safe(() => App.sw?.progress(0, run.queue.length));
  nextUnit(run);
}
const exitFor = run => (App.ctx.assignment ? null : () => { run.done = true; save(); showMapScreen(); });
function send(run, kind, payload) {
  if (!App.sw) return;
  const p = kind === 'answer' ? safe(() => App.sw.evidence.answer(payload))
    : kind === 'milestone' ? safe(() => App.sw.evidence.milestone(payload))
      : safe(() => App.sw.evidence.complete(payload));
  run.sent.push(Promise.resolve(p).catch(() => null));
}
function nextUnit(run) {
  if (run.done) return;
  if (run.i >= run.queue.length) { endSeries(run); return; }
  const u = run.queue[run.i];
  if (!App.data.seen[u.station]) {
    App.current = {example: u.station, run};
    showExample(u.station, () => { App.data.seen[u.station] = true; save(); playUnit(run, u); }, exitFor(run));
    return;
  }
  playUnit(run, u);
}
function playUnit(run, u) {
  const S = Chemie.STATION_BY[u.station], steps = Chemie.stepsOf(u);
  let ok = true;
  const R = {
    head: {crumb: `${S.n}. ${S.naam}`, pos: [run.i + 1, run.queue.length], again: !!u.again || !u.first, exit: exitFor(run)},
    get nextLabel() { return run.i >= run.queue.length - 1 ? 'Naar het resultaat' : 'Volgende vraag'; },
    // Precies één antwoord per vraagstap naar Schoolwijs.
    record(step, {correct, response, errorType, ms}) {
      const ev = {item: step.item, skills: [step.skill], correct: !!correct, response: cut(response), expected: cut(strip(step.expected)), ms};
      if (!correct && errorType) ev.errorType = errorType;
      send(run, 'answer', ev);
      if (!correct && ok) {
        ok = false;
        // Een foute vraag komt terug na drie andere vragen (hoogstens twee keer).
        const n = run.repeats[u.id] = (run.repeats[u.id] ?? 0) + 1;
        if (n <= 2) run.queue.splice(Math.min(run.i + 4, run.queue.length), 0, {...u, first: false, again: true});
      }
    },
    finish(allOk) { finishUnit(run, u, allOk && ok); },
  };
  App.current = {unit: u, steps, run};
  SCREEN[u.kind](u, steps, R);
}
function finishUnit(run, u, ok) {
  const d = App.data, st = u.station;
  d.played[st] = (d.played[st] ?? 0) + 1;
  if (u.first) {
    const ps = run.perStation[st] ??= {right: 0, total: 0};
    ps.total++;
    if (ok) { ps.right++; run.right++; }
  }
  if (ok) {
    d.wrong = d.wrong.filter(id => id !== u.id);
    d.streak[st] = (d.streak[st] ?? 0) + 1;
    if (d.streak[st] >= 5 && !d.ms[st]) { // mijlpaal: vijf keer na elkaar juist in dit station
      d.ms[st] = true;
      send(run, 'milestone', st);
      run.milestones.push(Chemie.MILESTONES[st]);
      toast(`Mijlpaal: ${Chemie.MILESTONES[st]}`);
    }
  } else {
    d.wrong = [u.id, ...d.wrong.filter(id => id !== u.id)].slice(0, 40);
    d.streak[st] = 0;
  }
  run.i++;
  safe(() => App.sw?.progress(run.i, run.queue.length));
  save();
  nextUnit(run);
}
async function endSeries(run) {
  run.done = true;
  App.current = {end: true, run};
  const d = App.data, f = run.right / run.count;
  d.best[run.key] = Math.max(d.best[run.key] ?? 0, f);
  save();
  // Binnen Schoolwijs rondt de leerling af met Klaar: pas dan komt de resultaatkaart van Schoolwijs over het eindscherm.
  // Afronden gebeurt pas als alle antwoorden verstuurd zijn.
  const onDone = App.sw ? async () => {
    await Promise.all(run.sent);
    send(run, 'complete', {score: run.right, max: run.count});
    await Promise.all(run.sent);
  } : null;
  showEnd({right: run.right, count: run.count, perStation: run.perStation, milestones: run.milestones, label: run.label,
    onMap: App.ctx.assignment ? null : showMapScreen, onDone, version: appVersion()});
}

/* ---------- opstarten ---------- */
function assignedSettings(st = {}) {
  const stations = (Array.isArray(st.stations) ? st.stations : []).filter(k => STATION_KEYS.includes(k));
  const count = Math.max(5, Math.min(30, Math.round(+st.count || 10)));
  return {stations: stations.length ? stations : STATION_KEYS, count};
}
async function start() {
  initDefs();
  let sw = null;
  if (window.Schoolwijs) sw = await safe(() => window.Schoolwijs.connect());
  App.sw = sw;
  App.ctx = sw?.context ?? {mode: 'standalone'};
  App.standalone = !sw || App.ctx.mode === 'standalone';
  applyPrefs(App.ctx.preferences);
  if (sw) {
    safe(() => sw.on('preferences', p => applyPrefs(p)));
    safe(() => sw.on('pause', () => { PAUSED = true; }));
    safe(() => sw.on('resume', () => { PAUSED = false; }));
  }
  App.data = await load();
  App.view = HAS_GL ? App.data.view ?? '3d' : '2d';
  if (App.ctx.assignment) {
    const {stations, count} = assignedSettings(App.ctx.settings);
    const one = stations.length === 1 ? Chemie.STATION_BY[stations[0]] : null;
    startSeries({stations, count, key: one ? one.key : 'opdracht', label: one ? `Station ${one.n} · ${one.naam}` : 'Opdracht'});
  } else showMapScreen();
  safe(() => sw?.ready());
}
window.__chemie = {App, Chemie}; // voor de klik-test
start();
