'use strict';
/* =====================================================================
   Basis: elementen maken, kleuren, animatie, deeltjes in SVG.
   Gedeeld door de 2D- en de 3D-tekeningen en de schermen.
   ===================================================================== */
const NS = 'http://www.w3.org/2000/svg';
let RM = matchMedia('(prefers-reduced-motion: reduce)').matches; // minder beweging (ook via Schoolwijs)
let PAUSED = false; // Schoolwijs pauzeert de app (bv. een ander tabblad)
let epoch = 0; // verandert bij elk nieuw scherm: lopende animaties stoppen dan
let uid = 0;

// Kleuren van de tekeningen (donker "nachtlab"): tekst, lijnen, elektronen, ladingen.
const PAL = {
  text: '#eeedff', soft: '#b9bbe8', dim: '#8d90c6', faint: '#5f629e', line: '#a2a5e6', grid: '#2b2870',
  gold: '#ffd166', goldSoft: '#ffe7a3', inner: '#c4a04f', ok: '#55e3aa', warn: '#ffb35c',
  pos: '#5fc6ff', neg: '#ff6d92', proton: '#ff6b6b', neutron: '#9aa3c7',
  glass: '#d8ddff', water: '#8fb2ff', night: '#14113f', deep: '#0c0a2a',
};

function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k instanceof Node ? k : document.createTextNode(k));
  return el;
}
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : document.createTextNode(k));
  return el;
}
function txt(x, y, str, o = {}) {
  return s('text', {
    x, y, 'font-size': o.size ?? 15, fill: o.fill ?? PAL.text, 'text-anchor': o.anchor ?? 'middle',
    'font-weight': o.weight ?? 400, opacity: o.opacity, dy: o.dy, class: o.cls,
  }, str);
}
const fmt = n => Chemie.fmt(n);
const cosd = a => Math.cos(a * Math.PI / 180);
const sind = a => Math.sin(a * Math.PI / 180);
const range = n => [...Array(n).keys()];
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const isLight = c => { const [r, g, b] = rgb(c); return 0.299 * r + 0.587 * g + 0.114 * b > 150; };
const strip = html => html.replace(/<[^>]+>/g, '');

let defs = null; // gedeelde <defs> (verlopen, gloed, pijlpunt)
function initDefs() {
  if (defs) return;
  const svg = s('svg', {width: 0, height: 0, style: 'position:absolute', 'aria-hidden': 'true', focusable: 'false'});
  defs = s('defs', {},
    s('filter', {id: 'glow', x: '-150%', y: '-150%', width: '400%', height: '400%'},
      s('feGaussianBlur', {stdDeviation: 2.6, result: 'b'}),
      s('feMerge', {}, s('feMergeNode', {in: 'b'}), s('feMergeNode', {in: 'SourceGraphic'}))),
    s('linearGradient', {id: 'enGrad', x1: 0, x2: 1},
      s('stop', {offset: 0, 'stop-color': '#3b3a8f'}), s('stop', {offset: .55, 'stop-color': '#9b6cff'}), s('stop', {offset: 1, 'stop-color': PAL.gold})),
    s('marker', {id: 'arrowGold', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse'},
      s('path', {d: 'M0,0 L10,5 L0,10 z', fill: PAL.gold})));
  svg.append(defs);
  document.body.prepend(svg);
}
// Glanzende bol: lichte vlek linksboven, donkere rand.
const gradCache = {};
function grad(color) {
  initDefs();
  if (!gradCache[color]) {
    const id = 'sph' + Object.keys(gradCache).length;
    defs.append(s('radialGradient', {id, cx: '34%', cy: '28%', r: '78%'},
      s('stop', {offset: '0%', 'stop-color': mix(color, '#ffffff', .7)}),
      s('stop', {offset: '22%', 'stop-color': mix(color, '#ffffff', .25)}),
      s('stop', {offset: '62%', 'stop-color': color}),
      s('stop', {offset: '100%', 'stop-color': mix(color, '#0c0a2a', .55)})));
    gradCache[color] = id;
  }
  return `url(#${gradCache[color]})`;
}

/* ---------- animatie ---------- */
const ease = t => (t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
function tween(ms, fn, e = ease) {
  const my = epoch;
  return new Promise(res => {
    if (RM || ms <= 0) { fn(1); res(); return; }
    const t0 = performance.now();
    const step = now => {
      if (my !== epoch) return;
      const t = Math.min(1, (now - t0) / ms);
      fn(e(t));
      if (t < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}
function wait(ms) {
  const my = epoch;
  return new Promise(res => { if (RM || ms <= 0) res(); else setTimeout(() => my === epoch && res(), ms); });
}
function loop(fn) {
  const my = epoch;
  let last = performance.now();
  const step = now => {
    if (my !== epoch) return;
    if (!PAUSED) fn(Math.min(3, (now - last) / 16.67));
    last = now;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function fade(el, to, ms = 400) {
  const from = +(el.getAttribute('opacity') ?? 1);
  return tween(ms, t => el.setAttribute('opacity', (from + (to - from) * t).toFixed(3)));
}

/* ---------- deeltjes in SVG ---------- */
function ball(label, color, r) {
  const c = s('circle', {r});
  const shine = s('ellipse', {cx: -r * .32, cy: -r * .42, rx: r * .34, ry: r * .2, fill: '#ffffff', opacity: .28});
  const t = s('text', {'text-anchor': 'middle', dy: '.35em', 'font-weight': 800});
  const g = s('g', {class: 'ball'}, c, shine, t);
  g.setLabel = l => {
    t.textContent = l;
    const k = l.length >= 5 ? .56 : l.length === 4 ? .64 : l.length === 3 ? .74 : .88;
    t.setAttribute('font-size', (r * k).toFixed(1));
  };
  g.setColor = col => { c.setAttribute('fill', grad(col)); t.setAttribute('fill', isLight(col) ? '#17183a' : '#ffffff'); };
  g.setLabel(label);
  g.setColor(color);
  return g;
}
const electron = (x = 0, y = 0, r = 5.5) => s('circle', {cx: x, cy: y, r, fill: PAL.gold, filter: 'url(#glow)'});
const protonDot = () => s('circle', {r: 4.5, fill: '#ffffff', filter: 'url(#glow)'});
// 2D-grootte van een deeltje (straal in px van de 800×500-tekening).
function r2d(f) {
  const sp = Chemie.spec(f);
  const R = Math.max(...sp.atoms.map(([, x, y, z, r]) => Math.hypot(x, y, z) + r));
  return Math.max(13, Math.min(22, R * 30));
}
// Een molecule als platte projectie van de 3D-vorm (zijaanzicht, achterste atomen eerst).
function molecule2D(f, scale = 26) {
  const g = s('g');
  const atoms = Chemie.spec(f).atoms.slice().sort((p, q) => p[3] - q[3]);
  for (const [el, x, y, , r] of atoms) {
    const b = ball('', Chemie.EL[el].color, r * scale);
    b.setAttribute('transform', `translate(${(x * scale).toFixed(1)} ${(-y * scale).toFixed(1)})`);
    g.append(b);
  }
  return g;
}

class P {
  constructor(g, r, x = 0, y = 0) {
    this.g = g; this.r = r; this.sc = 1; this.busy = false;
    this.vx = Math.random() - .5; this.vy = Math.random() - .5;
    this.set(x, y);
  }
  set(x, y) {
    this.x = x; this.y = y;
    this.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})${this.sc !== 1 ? ` scale(${this.sc})` : ''}`);
  }
  relabel(label) {
    this.label = label;
    this.g.setLabel(label);
    this.g.setColor(col2d(label));
  }
}
// Eén kleur per deeltje voor de platte bolletjes. Samengestelde ionen krijgen een eigen, herkenbare kleur.
const BALL_COLOR = {
  'H₃O⁺': '#ffc7d6', 'OH⁻': '#ff7f93', 'H₂O': '#8fd4ff', 'NO₃⁻': '#7390ff', 'SO₄²⁻': '#ffd04f', 'CO₃²⁻': '#8e98c4',
  'NH₄⁺': '#a7b6ff', 'NH₃': '#c3ceff', 'CO₂': '#e9edf8', 'H₂': '#f2f4fb',
};
const col2d = f => BALL_COLOR[f] ?? Chemie.colorOf(f);
function ion(label, x, y) {
  const r = r2d(label);
  const p = new P(ball(label, col2d(label), r), r, x, y);
  p.label = label;
  return p;
}
function moveTo(p, x, y, ms = 600) {
  const x0 = p.x, y0 = p.y;
  p.busy = true;
  return tween(ms, t => p.set(x0 + (x - x0) * t, y0 + (y - y0) * t));
}
function along(p, pts, ms) {
  const all = [[p.x, p.y], ...pts];
  const segs = range(all.length - 1).map(k => Math.hypot(all[k + 1][0] - all[k][0], all[k + 1][1] - all[k][1]));
  const tot = segs.reduce((a, b) => a + b, 0);
  p.busy = true;
  return tween(ms, t => {
    let d = t * tot, k = 0;
    while (k < segs.length - 1 && d > segs[k]) { d -= segs[k]; k++; }
    const f = segs[k] ? Math.min(1, d / segs[k]) : 1;
    p.set(all[k][0] + (all[k + 1][0] - all[k][0]) * f, all[k][1] + (all[k + 1][1] - all[k][1]) * f);
  }, x => x);
}
// Willekeurige plek in een cirkel, niet te dicht bij de andere deeltjes.
function spot(cx, cy, R, taken, minX = -Infinity, maxX = Infinity, gap = 42) {
  let best = null, bestD = -1;
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    if (x < minX || x > maxX) continue;
    const d = taken.length ? Math.min(...taken.map(([tx, ty]) => Math.hypot(tx - x, ty - y))) : 999;
    if (d > gap) { taken.push([x, y]); return [x, y]; }
    if (d > bestD) { bestD = d; best = [x, y]; }
  }
  best ??= [Math.min(maxX, Math.max(minX, cx)), cy];
  taken.push(best);
  return best;
}
// Brownse beweging binnen een cirkel.
function swim(list, {cx, cy, R}) {
  if (RM) return;
  loop(dt => {
    for (const p of list) {
      if (p.busy || p.gone) continue;
      p.vx = (p.vx + (Math.random() - .5) * .3 * dt) * .96;
      p.vy = (p.vy + (Math.random() - .5) * .3 * dt) * .96;
      const sp = Math.hypot(p.vx, p.vy), max = p.fast ? 2 : 1.1;
      if (sp > max) { p.vx *= max / sp; p.vy *= max / sp; }
      let x = p.x + p.vx * dt, y = p.y + p.vy * dt;
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), lim = R - p.r - 3;
      if (d > lim) { x = cx + dx / d * lim; y = cy + dy / d * lim; p.vx *= -.6; p.vy *= -.6; }
      if (p.minX != null && x < p.minX) { x = p.minX; p.vx = Math.abs(p.vx); }
      if (p.maxX != null && x > p.maxX) { x = p.maxX; p.vx = -Math.abs(p.vx); }
      if (p.maxY != null && y > p.maxY) p.vy = -Math.abs(p.vy) - .25; // zacht weg van het neerslag
      p.set(x, y);
    }
  });
}

/* ---------- bouwstenen voor tekeningen ---------- */
function beakerMacro(svg, {x, y, w, h: hh, liquid, level = .7, opacity = .5}) {
  const top = y + hh * (1 - level), b = y + hh;
  const liq = s('path', {
    d: `M${x + 3} ${top} H${x + w - 3} V${b - 12} Q${x + w - 3} ${b - 3} ${x + w - 12} ${b - 3} H${x + 12} Q${x + 3} ${b - 3} ${x + 3} ${b - 12} Z`,
    fill: liquid, opacity,
  });
  const glass = s('path', {
    d: `M${x - 8} ${y - 4} Q${x} ${y - 2} ${x} ${y + 8} V${b - 12} Q${x} ${b} ${x + 12} ${b} H${x + w - 12} Q${x + w} ${b} ${x + w} ${b - 12} V${y + 8} Q${x + w} ${y - 2} ${x + w + 8} ${y - 4}`,
    fill: 'rgba(210,215,255,.05)', stroke: PAL.glass, 'stroke-width': 3, 'stroke-linejoin': 'round', opacity: .9,
  });
  const marks = [.3, .5, .7].map(f => s('line', {x1: x + w - 24, x2: x + w - 4, y1: y + hh * f, y2: y + hh * f, stroke: PAL.glass, opacity: .35}));
  const g = s('g', {}, liq, ...marks, glass);
  svg.append(g);
  return {g, liquid: liq, top, x, y, w, h: hh, bottom: b};
}
function zoomView(svg, {cx, cy, R, from: [fx, fy], tint = 'rgba(110,120,255,.12)'}) {
  const id = 'zc' + (++uid);
  svg.append(s('defs', {}, s('clipPath', {id}, s('circle', {cx, cy, r: R}))));
  const dx = fx - cx, dy = fy - cy, d = Math.hypot(dx, dy), base = Math.atan2(dy, dx), off = Math.acos(R / d);
  for (const sg of [-1, 1]) {
    const a = base + sg * off;
    svg.append(s('line', {x1: fx, y1: fy, x2: cx + R * Math.cos(a), y2: cy + R * Math.sin(a), stroke: PAL.line, 'stroke-width': 1.2, opacity: .35}));
  }
  svg.append(s('circle', {cx: fx, cy: fy, r: 12, fill: 'none', stroke: PAL.glass, 'stroke-width': 2}));
  const layer = s('g', {'clip-path': `url(#${id})`});
  svg.append(s('circle', {cx, cy, r: R, fill: tint}), layer,
    s('circle', {cx, cy, r: R, fill: 'none', stroke: PAL.glass, 'stroke-width': 4, opacity: .7}));
  return {layer, cx, cy, R};
}
function banner(svg, x, y, text, size = 17) {
  const t = txt(x, y, text, {size, fill: PAL.gold, weight: 700, opacity: 0});
  svg.append(t);
  fade(t, 1, 500);
  return t;
}
async function bubblesMacro(B, n = 16, color = '#ffffff') {
  if (RM) return;
  for (let k = 0; k < n; k++) {
    await wait(180);
    const x = B.x + 20 + Math.random() * (B.w - 40);
    const b = s('circle', {cx: x, cy: B.bottom - 10, r: 2 + Math.random() * 3, fill: 'none', stroke: color, 'stroke-width': 1.5, opacity: .9});
    B.g.append(b);
    tween(1200, t => { b.setAttribute('cy', B.bottom - 10 - t * (B.bottom - B.top - 14)); b.setAttribute('opacity', .9 - t * .6); }, x2 => x2)
      .then(() => b.remove());
  }
}
// Kleur van de vloeistof in het bekerglas (gekleurde ionen kleuren de oplossing).
function liquidColor(ions) {
  const c = ions.map(f => Chemie.spec(f).color).find(Boolean);
  return c ?? PAL.water;
}
