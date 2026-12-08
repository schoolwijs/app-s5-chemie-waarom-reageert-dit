// Klik-test voor de app, in headless Chrome via het DevTools-protocol.
//   1. alles:   elke vraag uit elk station (2D en 3D), juist én fout beantwoord, zonder animatie.
//   2. reeks:   een opdracht via een nagemaakte Schoolwijs-SDK, met animaties, op elk toestel.
//               Controleert: één antwoord per vraagstap, sleutels uit het manifest, complete precies één keer, pas na Klaar.
//   3. kaart:   los geopend (zonder SDK): kaart zonder versie, 3D/2D-schakelaar, terug naar de kaart.
//               Daarna vrij oefenen met de SDK: versie op de kaart, Klaar rondt af, dan terug naar de kaart.
// Op elk scherm meet de test of het paneel of de pagina moet scrollen.
// Gebruik:  node scripts/klik-test.mjs [alles,reeks,kaart] [toestel,...]
// Omgeving: CHROME=<pad naar Chrome>   OUT=<map voor screenshots>   STATIONS=<stations voor deel 2>   SHOT_FAIL=1
import {spawn} from 'node:child_process';
import {writeFileSync, mkdirSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const [, , onlyParts, onlyDevices] = process.argv;
const file = fileURLToPath(new URL('../app/index.html', import.meta.url));
const manifest = JSON.parse(readFileSync(new URL('../app/schoolwijs.json', import.meta.url), 'utf8'));
const out = process.env.OUT ?? join(tmpdir(), 'chemie-app-test');
mkdirSync(out, {recursive: true});
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9334;
const DEVICES = {digibord: [1920, 870], chromebook: [1366, 550], ipadL: [1024, 610], ipadP: [768, 870], phone: [390, 670]};
const parts = (onlyParts ?? 'alles,reeks,kaart').split(',');
const devs = onlyDevices ? onlyDevices.split(',') : Object.keys(DEVICES);
const REEKS = process.env.STATIONS ?? 'drijfveer,elektronen,boekhouden'; // stations voor deel 2
const sleep = ms => new Promise(r => setTimeout(r, ms));
const problems = [];
const fail = msg => { problems.push(msg); console.log('  ✗ ' + msg); };

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${out}/profile`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', 'about:blank'], {stdio: 'ignore'});
process.on('exit', () => chrome.kill());

let targets;
for (let k = 0; k < 50; k++) {
  try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); if (targets.some(t => t.type === 'page')) break; } catch {}
  await sleep(200);
}
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
let errors = [];
const IGNORE = /_sdk\/v1\.js|ERR_FILE_NOT_FOUND|GPU stall|GL_CLOSE_PATH|swiftshader|WebGL-|Automatic fallback to software/i;
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  let msg = null;
  if (m.method === 'Runtime.exceptionThrown') msg = m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text;
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) msg = m.params.args.map(a => a.value ?? a.description).join(' ');
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') msg = `${m.params.entry.text} ${m.params.entry.url ?? ''}`;
  if (msg && !IGNORE.test(msg)) errors.push(msg);
});
const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({id: i, method, params})); });
await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');

async function ev(expression) {
  const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
  if (r.result?.exceptionDetails) throw new Error(`${expression}\n→ ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
  return r.result?.result?.value;
}

// Een nagemaakte Schoolwijs-SDK, enkel als de URL ?sdk=<modus> bevat. Alle oproepen komen in window.__swlog.
await send('Page.addScriptToEvaluateOnNewDocument', {source: `(() => {
  const q = new URLSearchParams(location.search);
  if (!q.has('sdk')) return;
  const log = window.__swlog = [];
  const ctx = {protocol: 1, app: {id: 'chemie-waarom-reageert-dit', version: 'u7', title: 'Waarom reageert dit?'},
    mode: q.get('sdk'), locale: 'nl-BE', learner: null, subject: 'chemie',
    assignment: q.get('assign') ? {id: 'test', goals: [], dueAt: null} : null,
    settings: {stations: (q.get('stations') || 'buitenschil,trekken,drijfveer,elektronen,boekhouden').split(','), count: +(q.get('count') || 10)},
    preferences: {sound: false, reducedMotion: q.get('rm') === '1', reading: q.get('reading') || 'default', readAloud: false}};
  if (ctx.preferences.reading !== 'default') document.documentElement.dataset.swReading = ctx.preferences.reading;
  const store = {};
  const sw = {context: ctx,
    ready: () => log.push(['ready']), progress: (d, t) => log.push(['progress', d, t]), exit: () => log.push(['exit']),
    on: (e, f) => { (window.__swon ??= {})[e] = f; return () => {}; },
    evidence: {
      answer: a => { log.push(['answer', a]); return Promise.resolve({reward: {xp: 0, total: 0, capped: false}}); },
      milestone: m => { log.push(['milestone', m]); return Promise.resolve({reward: {xp: 0}, first: true}); },
      complete: r => { log.push(['complete', r]); return Promise.resolve({}); },
    },
    storage: {get: async k => store[k] ?? null, set: async (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      remove: async k => { delete store[k]; }, keys: async () => Object.keys(store)},
  };
  window.Schoolwijs = {connect: async () => sw};
})();`});

const HELPERS = `window.__t = {
  cur: () => __chemie.App.current,
  where() { const c = this.cur(); return !c ? 'kaart' : c.example ? 'voorbeeld' : c.end ? 'einde' : 'vraag'; },
  step() {
    const c = this.cur(), t = document.querySelector('.panel h1')?.textContent, n = document.querySelectorAll('.opt').length;
    return c.steps.find(s => s.title === t && (s.interactive ? !n : s.options.length === n));
  },
  btns: () => [...document.querySelectorAll('.panel .btn')].filter(b => !b.hidden).map(b => b.textContent),
  btn(labels) {
    const b = [...document.querySelectorAll('.panel .btn')].find(b => !b.hidden && labels.some(l => b.textContent.startsWith(l)));
    if (!b) throw new Error('geen knop ' + labels + ' (wel: ' + this.btns().join(' | ') + ')');
    b.click();
  },
  answer(right) {
    const s = this.step();
    if (!s) throw new Error('stap niet gevonden: ' + document.querySelector('.panel h1')?.textContent);
    if (s.interactive === 'netto') {
      if (right) for (const f of s.spect) [...document.querySelectorAll('.tok:not(.static)')].find(b => b.textContent.replace(/^\\d+ /, '') === f).click();
      this.btn(['Controleer']);
    } else if (s.interactive === 'kloppend') {
      if (right) s.eq.species.forEach((x, k) => { for (let i = 1; i < s.eq.sol[k]; i++) document.querySelector('.stp-b[aria-label="Meer ' + x.f + '"]').click(); });
      this.btn(['Controleer']);
    } else {
      const i = s.options.findIndex(o => (right ? o.value === s.correct : o.value !== s.correct));
      document.querySelectorAll('.opt')[i].click();
    }
    return s.item;
  },
  next() { this.btn(['Verder', 'Volgende vraag', 'Naar het resultaat']); },
  measure() {
    const p = document.querySelector('.panel'), v = document.querySelector('.viz');
    const r = v.getBoundingClientRect();
    return {panel: p.scrollHeight - p.clientHeight, page: document.documentElement.scrollHeight - innerHeight,
      vizW: Math.round(r.width), vizH: Math.round(r.height), gl: !!document.querySelector('canvas.gl'),
      font: getComputedStyle(document.documentElement).fontSize, title: document.querySelector('.panel h1')?.textContent};
  },
};`;

let nav = 0;
async function open(dev, query = '', {rm = false} = {}) {
  const [w, h] = DEVICES[dev];
  await send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: w < 800});
  await send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: rm ? 'reduce' : 'no-preference'}]});
  await send('Page.navigate', {url: `file://${file}?n=${++nav}${query ? '&' + query : ''}`});
  for (let k = 0; k < 40; k++) { await sleep(100); if (await ev('!!(window.__chemie && __chemie.App.data)').catch(() => false)) break; }
  await sleep(250);
  await ev(HELPERS);
}
const t = js => ev(`__t.${js}`);
async function check(where, {shot = null, strict = true} = {}) {
  const m = await t('measure()');
  if (strict && m.panel > 1) {
    fail(`${where}: paneel scrolt ${m.panel}px ("${m.title}")`);
    if (!shot && process.env.SHOT_FAIL) shot = 'fout-' + where.replace(/[^a-z0-9-]+/gi, '_');
  }
  if (m.page > 1) fail(`${where}: pagina scrolt ${m.page}px`);
  if (m.vizH < 120) fail(`${where}: tekening maar ${m.vizH}px hoog`);
  if (shot) {
    const r = await send('Page.captureScreenshot', {format: 'png'});
    writeFileSync(join(out, `${shot}.png`), Buffer.from(r.result.data, 'base64'));
  }
  return m;
}
const flushErrors = where => { for (const e of errors) fail(`${where}: ${e.split('\n').slice(0, 3).join(' ')}`); errors = []; };
// Kies de weergave via de opgeslagen voortgang (los geopend: localStorage).
const setView = view => ev(`(() => { const k = 'chemie-waarom-reageert-dit:voortgang'; let d = {}; try { d = JSON.parse(localStorage.getItem(k)) || {}; } catch (e) {}
  localStorage.setItem(k, JSON.stringify({v: 1, seen: {}, wrong: [], streak: {}, ms: {}, best: {}, played: {}, ...d, view: '${view}'})); })()`);

/* ---------- 1. alles: elke vraag, zonder animatie ---------- */
if (parts.includes('alles')) {
  // de tekening verandert de plaats voor het paneel niet: 3D enkel op de Chromebook, 2D op elk toestel
  for (const [view, dev] of [...devs.filter(d => d === 'chromebook').map(d => ['3d', d]), ...devs.map(d => ['2d', d])]) {
    await open(dev);
    await ev('localStorage.clear()');
    await setView(view);
    await open(dev, '', {rm: true});
    const ids = await ev('Chemie.STATIONS.flatMap(s => Chemie.units(s.key)).map(u => u.id)');
    console.log(`alles (${view}, ${dev}): ${ids.length} vragen`);
    let n = 0;
    for (const uid of ids) {
      const right = n++ % 3 !== 1;
      await ev(`(() => { const u = Chemie.unitById('${uid}'), steps = Chemie.stepsOf(u); window.__fin = null;
        const R = {head: {crumb: 'test', pos: [1, 1], exit: () => {}}, nextLabel: 'Volgende vraag', record() {}, finish(ok) { window.__fin = ok; }};
        __chemie.App.current = {unit: u, steps}; SCREEN[u.kind](u, steps, R); })()`);
      for (let k = 0; k < 3 && !(await ev('window.__fin !== null')); k++) {
        await t(`answer(${right})`);
        await sleep(30);
        await check(`${view} ${dev} ${uid}`);
        await t('next()');
      }
      if (!(await ev('window.__fin !== null'))) fail(`${view} ${uid}: vraag rondt niet af`);
      flushErrors(`${view} ${uid}`);
    }
    // de uitgewerkte voorbeelden
    for (const st of await ev('Chemie.STATIONS.map(s => s.key)')) {
      await ev(`window.__ex = false; showExample('${st}', () => { window.__ex = true; }, null)`);
      for (let k = 0; k < 4 && !(await ev('window.__ex')); k++) {
        await sleep(30);
        await check(`${view} ${dev} voorbeeld ${st} ${k + 1}`);
        await t("btn(['Volgende stap', 'Probeer zelf'])");
      }
      flushErrors(`${view} voorbeeld ${st}`);
    }
  }
}

/* ---------- 2. reeks: een opdracht via de SDK, met animaties ---------- */
if (parts.includes('reeks')) {
  for (const view of ['3d', '2d']) {
    for (const dev of devs) {
      if (view === '2d' && !['chromebook', 'phone'].includes(dev)) continue;
      const tag = `${view}-${dev}${process.env.STATIONS ? '-' + REEKS.split(',').map(x => x.slice(0, 4)).join('') : ''}`;
      await open(dev);
      await ev('localStorage.clear()');
      await open(dev, `sdk=learner&assign=1&count=7&stations=${REEKS}`);
      if (view === '2d') { await ev(`__chemie.App.view = '2d'`); }
      // start opnieuw in de gekozen weergave (de opdracht begint meteen)
      await ev(`App.view = '${view}'; App.data.seen = {}; startSeries({stations: ${JSON.stringify(REEKS.split(','))}, count: 7, key: 'opdracht', label: 'Opdracht'})`);
      await ev('__swlog.length = 0');
      let q = 0, shots = 0, guard = 0;
      while (guard++ < 60) {
        const where = await t('where()');
        if (where === 'einde') break;
        if (where === 'voorbeeld') {
          await sleep(1800);
          await check(`${tag} voorbeeld`, {shot: shots++ < 2 ? `${tag}-voorbeeld-${shots}` : null});
          await t("btn(['Volgende stap', 'Probeer zelf'])");
          continue;
        }
        const right = q !== 1; // de tweede vraag fout: die moet na drie andere terugkomen
        await sleep(900);
        await t(`answer(${right})`);
        await sleep(right ? 2600 : 600);
        const m = await check(`${tag} vraag ${q + 1}`, {shot: q < 4 ? `${tag}-vraag-${q + 1}${right ? '' : '-fout'}` : null});
        if (!m.gl && view === '3d') fail(`${tag}: geen WebGL-canvas`);
        await t('next()');
        if ((await t('where()')) === 'vraag' && (await ev('__chemie.App.current.steps.length > 1')) && (await ev('!!document.querySelector(".opt:not(:disabled)")'))) continue;
        q++;
      }
      await sleep(400);
      await check(`${tag} einde`, {shot: `${tag}-einde`, strict: false});
      // Afronden pas met Klaar; bij een opdracht daarna geen knop naar de kaart.
      if ((await ev(`__swlog.filter(x => x[0] === 'complete').length`)) !== 0) fail(`${tag}: complete vóór Klaar`);
      if ((await ev(`document.querySelector('.panel .version')?.textContent`)) !== 'Versie u7') fail(`${tag}: geen versie op het eindscherm`);
      await t("btn(['Klaar'])");
      await sleep(300);
      if ((await t('btns()')).length) fail(`${tag}: na Klaar nog knoppen: ${(await t('btns()')).join(' | ')}`);
      const log = await ev('__swlog');
      const answers = log.filter(x => x[0] === 'answer').map(x => x[1]);
      const completes = log.filter(x => x[0] === 'complete');
      if (completes.length !== 1) fail(`${tag}: complete ${completes.length} keer`);
      else if (completes[0][1].max !== 7) fail(`${tag}: complete max ${completes[0][1].max}`);
      if (log.findIndex(x => x[0] === 'complete') < log.findLastIndex(x => x[0] === 'answer')) fail(`${tag}: complete vóór een antwoord`);
      for (const a of answers) {
        if (!a.item || a.item.length > 64) fail(`${tag}: item ${a.item}`);
        if (!a.skills?.every(s => s in manifest.skills)) fail(`${tag}: skills ${a.skills}`);
        if (a.errorType && !(a.errorType in manifest.errorTypes)) fail(`${tag}: errorType ${a.errorType}`);
        if (a.correct && a.errorType) fail(`${tag}: errorType bij juist antwoord`);
        if ((a.response ?? '').length > 200 || (a.expected ?? '').length > 200) fail(`${tag}: te lange tekst`);
        if (typeof a.correct !== 'boolean') fail(`${tag}: correct ontbreekt`);
      }
      for (const [, m] of log.filter(x => x[0] === 'milestone')) if (!(m in manifest.milestones)) fail(`${tag}: mijlpaal ${m}`);
      const firstWrong = answers.findIndex(a => !a.correct);
      const again = firstWrong >= 0 && answers.slice(firstWrong + 1).some(a => a.item === answers[firstWrong].item);
      if (!again) fail(`${tag}: de foute vraag kwam niet terug`);
      const prog = log.filter(x => x[0] === 'progress').at(-1);
      if (!prog || prog[1] !== prog[2]) fail(`${tag}: voortgang eindigt op ${prog?.slice(1)}`);
      console.log(`reeks ${tag}: ${answers.length} antwoorden, ${answers.filter(a => a.correct).length} juist, complete ${JSON.stringify(completes[0]?.[1])}`);
      flushErrors(`reeks ${tag}`);
    }
  }
}

/* ---------- 3. kaart: los geopend, zonder SDK ---------- */
if (parts.includes('kaart')) {
  for (const dev of devs) {
    await open(dev);
    await ev('localStorage.clear()');
    await open(dev);
    if ((await t('where()')) !== 'kaart') fail(`${dev}: start niet op de kaart`);
    await check(`kaart ${dev}`, {shot: `kaart-${dev}`, strict: false});
    if (await ev(`!!document.querySelector('.version')`)) fail(`${dev}: versie zonder Schoolwijs`);
    await ev(`[...document.querySelectorAll('.seg button')].find(b => b.textContent === '2D').click()`);
    if ((await ev('App.view')) !== '2d') fail(`${dev}: schakelaar naar 2D werkt niet`);
    await open(dev);
    if ((await ev('App.view')) !== '2d') fail(`${dev}: 2D wordt niet onthouden`);
    await check(`kaart 2D ${dev}`, {shot: `kaart-2d-${dev}`, strict: false});
    await ev(`document.querySelectorAll('.station-btn')[1].click()`);
    await sleep(1500);
    if ((await t('where()')) !== 'voorbeeld') fail(`${dev}: station 2 start niet met een voorbeeld`);
    await ev(`document.querySelector('.icon-btn[aria-label="Terug naar de kaart"]').click()`);
    if ((await t('where()')) !== 'kaart') fail(`${dev}: ✕ gaat niet terug naar de kaart`);
    // oplosbaarheidstabel
    await ev(`showTable()`);
    await sleep(200);
    const tbl = await ev(`(() => { const s = document.querySelector('.sheet').getBoundingClientRect(); return {h: Math.round(s.height), w: Math.round(s.width), sh: document.querySelector('.sheet').scrollHeight - document.querySelector('.sheet').clientHeight}; })()`);
    const r = await send('Page.captureScreenshot', {format: 'png'});
    writeFileSync(join(out, `tabel-${dev}.png`), Buffer.from(r.result.data, 'base64'));
    if (tbl.sh > 1) console.log(`  (tabel scrolt ${tbl.sh}px op ${dev})`);
    await ev(`closeOverlay()`);
    flushErrors(`kaart ${dev}`);
  }
  // Vrij oefenen binnen Schoolwijs: versie op de kaart; na een reeks rondt Klaar af en dan kan je terug naar de kaart.
  const dev = devs[0];
  await open(dev);
  await ev('localStorage.clear()');
  await open(dev, 'sdk=learner');
  if ((await t('where()')) !== 'kaart') fail(`vrij ${dev}: start niet op de kaart`);
  if ((await ev(`document.querySelector('.version')?.textContent`)) !== 'Versie u7') fail(`vrij ${dev}: geen versie op de kaart`);
  await check(`vrij ${dev} kaart`, {shot: `vrij-kaart-${dev}`, strict: false});
  await ev(`__swlog.length = 0; endSeries({right: 1, count: 1, perStation: {}, milestones: [], label: 'Test', key: 'test', sent: []})`);
  await sleep(200);
  if ((await t('btns()')).join('|') !== 'Klaar') fail(`vrij ${dev}: eindscherm toont ${(await t('btns()')).join(' | ')}`);
  await t("btn(['Klaar'])");
  await sleep(300);
  if ((await ev(`__swlog.filter(x => x[0] === 'complete').length`)) !== 1) fail(`vrij ${dev}: complete niet precies één keer`);
  await t("btn(['Terug naar de kaart'])");
  if ((await t('where()')) !== 'kaart') fail(`vrij ${dev}: na Klaar niet terug naar de kaart`);
  flushErrors(`vrij ${dev}`);
  console.log(`vrij ${dev}: versie, Klaar en terug naar de kaart`);
}

console.log(problems.length ? `\n${problems.length} problemen` : '\nGeen problemen.');
console.log(`Screenshots: ${out}`);
process.exit(problems.length ? 1 : 0);
