// Klik-test voor de mock-up: klikt elk scherm door in headless Chrome (via het DevTools-protocol),
// meet of het paneel moet scrollen, vangt JS-fouten op en maakt screenshots.
// Gebruik:  node mockup/test/klik-test.mjs [toestel,...]      (bv. phone,chromebook; standaard alle 5)
// Omgeving: CHROME=<pad naar Chrome>   OUT=<map voor screenshots>   (standaard: tijdelijke map)
//           MODE=3d|2d   (standaard 3d: de three.js-weergave)
import {spawn} from 'node:child_process';
import {writeFileSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const [, , onlyDevices] = process.argv;
const file = fileURLToPath(new URL('../index.html', import.meta.url));
const out = process.env.OUT ?? join(tmpdir(), 'chemie-klik-test');
mkdirSync(out, {recursive: true});
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const MODE = process.env.MODE ?? '3d';
const DEVICES = {digibord: [1920, 870], chromebook: [1366, 550], ipadL: [1024, 610], ipadP: [768, 870], phone: [390, 670]};
const devs = onlyDevices ? onlyDevices.split(',') : Object.keys(DEVICES);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${out}/profile`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--enable-unsafe-swiftshader', 'about:blank'], {stdio: 'ignore'});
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
const errors = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
});
const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({id: i, method, params})); });
await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');

async function ev(expression) {
  const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
  if (r.result?.exceptionDetails) throw new Error(`${expression}\n→ ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
  return r.result?.result?.value;
}
const HELPERS = `window.__t = {
  opt: k => { const b = document.querySelector('.opt[data-key="' + k + '"]'); if (!b) throw new Error('geen optie ' + k); b.click(); },
  btn: txt => { const b = [...document.querySelectorAll('.panel button.btn')].find(b => !b.hidden && (!txt || b.textContent.includes(txt))); if (!b) throw new Error('geen knop ' + txt); b.click(); },
  plus: (k, n) => { for (let i = 0; i < n; i++) document.querySelectorAll('.stp')[k].querySelectorAll('.stp-b')[1].click(); },
  tok: l => { const b = [...document.querySelectorAll('.tok:not(.static)')].find(b => b.textContent === l); if (!b) throw new Error('geen token ' + l); b.click(); },
  measure: () => {
    const p = document.querySelector('.panel'), scr = document.querySelector('.screen'), v = document.querySelector('.viz');
    const fr = document.getElementById('frame');
    return { panelOverflow: p.scrollHeight - p.clientHeight, screenOverflow: scr.scrollHeight - scr.clientHeight,
      vizH: Math.round(v.getBoundingClientRect().height), vizW: Math.round(v.getBoundingClientRect().width),
      font: getComputedStyle(document.getElementById('app')).fontSize, scale: fr.style.transform,
      gl: !!document.querySelector('.viz3 canvas.gl') };
  },
};`;

const results = [];
let run = 0;
async function open(hash, dev) {
  const [w, h] = DEVICES[dev];
  await send('Emulation.setDeviceMetricsOverride', {width: Math.max(w + 40, 1280), height: h + 150, deviceScaleFactor: 1, mobile: false});
  await send('Page.navigate', {url: `file://${file}?run=${++run}#${hash}:${dev}:${MODE}`});
  await sleep(900);
  await ev(HELPERS);
}
async function check(dev, name, shot = true) {
  const m = await ev('__t.measure()');
  results.push({dev, name, ...m});
  if (shot) {
    const r = await send('Page.captureScreenshot', {format: 'png'});
    writeFileSync(`${out}/${MODE}-${dev}-${name}.png`, Buffer.from(r.result.data, 'base64'));
  }
}
const t = js => ev(`__t.${js}`);

for (const dev of devs) {
  const before = errors.length;
  // A1 Touwtrekken
  await open('A1', dev);
  await t('opt(2)'); await check(dev, 'A1-q1', false);
  await t("btn('Verder')"); await t('opt(3)'); await sleep(1400); await check(dev, 'A1-NaCl');
  await t("btn('Volgend paar')"); await t('opt(2)'); await t("btn('Verder')"); await t('opt(1)'); await sleep(1400); await check(dev, 'A1-HCl-fout');
  await t("btn('Volgend paar')"); await t('opt(1)'); await t("btn('Verder')"); await t('opt(1)'); await sleep(1400); await check(dev, 'A1-CH');
  // A2 Redox
  await open('A2', dev);
  await t('opt(2)'); await sleep(7000); await check(dev, 'A2-q1');
  await t("btn('Verder')"); await t('opt(2)'); await check(dev, 'A2-q2');
  // A3 Boekhouden
  await open('A3', dev);
  await t("btn('Controleer')"); await check(dev, 'A3-fout');
  await t('plus(0,1)'); await t('plus(1,2)'); await t('plus(2,1)'); await t('plus(3,2)'); await t("btn('Controleer')"); await check(dev, 'A3-ok');
  // B1 Reageert het?
  await open('B1', dev);
  await t('opt(1)'); await sleep(5200); await check(dev, 'B1-agcl');
  await t("btn('Volgende proef')"); await sleep(1600); await t('opt(5)'); await sleep(4200); await check(dev, 'B1-water-fout');
  await t("btn('Volgende proef')"); await sleep(1600); await t('opt(3)'); await sleep(5200); await check(dev, 'B1-gas');
  await t("btn('Volgende proef')"); await sleep(1600); await t('opt(4)'); await sleep(600); await check(dev, 'B1-geen-fout');
  // B2 Netto-ionenvergelijking
  await open('B2', dev);
  await t("tok('Na⁺')"); await t("tok('Ag⁺')"); await t("btn('Controleer')"); await check(dev, 'B2-fout', false);
  await t("tok('Ag⁺')"); await t("tok('NO₃⁻')"); await t("btn('Controleer')"); await check(dev, 'B2-ok');
  // C Leerpad
  await open('C1', dev); await check(dev, 'C0-kaart');
  await open('C2', dev); await sleep(2200); await check(dev, 'C1-voorbeeld');
  await t("btn('Probeer zelf')"); await t('opt(1)'); await sleep(2200); await check(dev, 'C1-O');
  await t("btn('Volgende')"); await t('opt(3)'); await sleep(2200); await check(dev, 'C1-Mg-fout');
  await open('C3', dev); await t('opt(2)'); await t("btn('Verder')"); await t('opt(2)'); await sleep(1400); await check(dev, 'C2-OH');
  await open('C4', dev); await t('opt(2)'); await sleep(4200); await check(dev, 'C3-water');
  await open('C5', dev); await t('plus(1,1)'); await t('plus(3,1)'); await t("btn('Controleer')"); await check(dev, 'C4-CH4');
  console.log(`${dev}: klaar, ${errors.length - before} fouten`);
}

console.log('\nOVERLOOP (panelOverflow > 0 = paneel moet scrollen; screenOverflow > 0 = scherm loopt over):');
for (const r of results) {
  const flag = r.panelOverflow > 1 || r.screenOverflow > 1 ? '  <-- OVERLOOP' : '';
  console.log(`${r.dev.padEnd(10)} ${r.name.padEnd(14)} paneel+${String(r.panelOverflow).padStart(4)} scherm+${String(r.screenOverflow).padStart(3)} tekening ${r.vizW}x${r.vizH}${r.gl ? ' 3D' : ''} font ${r.font} ${r.scale}${flag}`);
}
console.log('\nFOUTEN:', errors.length ? errors : 'geen');
console.log(`Screenshots: ${out}`);
chrome.kill();
process.exit(errors.length || results.some(r => r.panelOverflow > 1 || r.screenOverflow > 1) ? 1 : 0);
