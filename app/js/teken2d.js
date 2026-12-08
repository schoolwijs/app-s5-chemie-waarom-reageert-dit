'use strict';
/* =====================================================================
   2D-tekeningen (SVG, viewBox 800×500). Ook de terugval als WebGL ontbreekt.
   Elke tekening heeft dezelfde API als haar 3D-tegenhanger in teken3d.js.
   ===================================================================== */
const BOND_NAME = Chemie.BOND_NAME;
const atomR2 = sym => 12 + (Chemie.EL[sym].ra ?? .8) * 18;

/* ---------- elektronegativiteitsschaal (2D, en als strook onder de 3D-tekening) ---------- */
function enBar(svg, a, b, enY) {
  const EL = Chemie.EL, X = en => 130 + (en - .5) / 3.5 * 540;
  svg.append(s('rect', {x: 130, y: enY - 4, width: 540, height: 8, rx: 4, fill: 'url(#enGrad)'}));
  for (const v of [1, 2, 3, 4]) svg.append(s('line', {x1: X(v), x2: X(v), y1: enY + 6, y2: enY + 12, stroke: PAL.faint}), txt(X(v), enY + 28, String(v), {size: 13, fill: PAL.dim}));
  svg.append(txt(130, enY + 52, '← trekt zwak', {size: 13, fill: PAL.dim, anchor: 'start'}),
    txt(400, enY + 52, 'elektronegativiteit (EN)', {size: 13, fill: PAL.dim}),
    txt(670, enY + 52, 'trekt hard →', {size: 13, fill: PAL.dim, anchor: 'end'}));
  const valTxt = {};
  for (const sym of new Set([a, b])) {
    const m = ball(sym, EL[sym].color, 13);
    m.setAttribute('transform', `translate(${X(EL[sym].en)} ${enY - 24})`);
    valTxt[sym] = txt(X(EL[sym].en), enY - 46, fmt(EL[sym].en), {size: 14, weight: 700});
    svg.append(m, valTxt[sym]);
  }
  const bracket = s('g', {opacity: 0});
  svg.append(bracket);
  return {
    highlight(W) { valTxt[W]?.setAttribute('fill', PAL.gold); },
    delta(type) {
      const d = Math.abs(EL[a].en - EL[b].en);
      const xa = X(Math.min(EL[a].en, EL[b].en)), xb = X(Math.max(EL[a].en, EL[b].en)), by = enY - 74;
      bracket.append(s('path', {d: `M${xa} ${by + 8} V${by} H${xb} V${by + 8}`, fill: 'none', stroke: PAL.gold, 'stroke-width': 2}),
        txt((xa + xb) / 2, by - 9, `ΔEN = ${fmt(d)} → ${BOND_NAME[type]}`, {size: 15, fill: PAL.gold, weight: 700}));
      fade(bracket, 1, 500);
    },
  };
}

/* ---------- touwtrekken om een elektronenpaar ---------- */
function loneAngles(n, dir) {
  const pos = dir > 0 ? [-90, 180, 90] : [-90, 0, 90];
  const cnt = [0, 0, 0];
  for (let k = 0; k < n; k++) cnt[k % 3]++;
  return pos.flatMap((a, k) => (cnt[k] === 1 ? [a] : cnt[k] === 2 ? [a - 10, a + 10] : []));
}
function tugViz(svg, a, b) {
  const EL = Chemie.EL, Y = 185;
  const sides = [a, b].map((sym, k) => {
    const el = EL[sym], r = atomR2(sym), x = k ? 550 : 250, sr = r + 30, dir = k ? -1 : 1;
    const shell = s('circle', {cx: x, cy: Y, r: sr, fill: 'none', stroke: PAL.line, 'stroke-width': 1.5, 'stroke-dasharray': '4 5', opacity: .65});
    const core = ball(sym, el.color, r);
    core.setAttribute('transform', `translate(${x} ${Y})`);
    const cfg = txt(x, Y + sr + 26, Chemie.cfgStr(el.shells), {size: 15, fill: PAL.soft});
    const delta = txt(x, Y - sr - 14, '', {size: 24, weight: 800, opacity: 0});
    return {sym, el, r, x, sr, dir, shell, core, cfg, delta, val: el.shells.at(-1)};
  });
  const [L, R] = sides;
  const eL = L.x + L.sr, eR = R.x - R.sr, mid = (eL + eR) / 2;
  const rope = s('line', {x1: L.x + L.r, y1: Y, x2: R.x - R.r, y2: Y, stroke: '#c39a5f', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-dasharray': '9 5', opacity: .8});
  svg.append(rope, ...sides.map(sd => sd.shell));
  for (const sd of sides) for (const ang of loneAngles(sd.val - 1, sd.dir)) svg.append(electron(sd.x + sd.sr * cosd(ang), Y + sd.sr * sind(ang)));
  for (const sd of sides) svg.append(sd.core, sd.cfg, sd.delta);
  const cloud = s('ellipse', {rx: 38, ry: 24, fill: PAL.gold, opacity: .14});
  const pair = s('g', {}, cloud, electron(0, -8), electron(0, 8));
  svg.append(pair);
  let px = mid;
  const setPx = x => { px = x; pair.setAttribute('transform', `translate(${x.toFixed(1)} ${Y})`); };
  setPx(mid);
  const pullG = s('g', {opacity: 0});
  const fairLbl = txt(mid, Y - 40, '', {size: 14, fill: PAL.gold, weight: 700, opacity: 0});
  svg.append(pullG, fairLbl);
  const EB = enBar(svg, a, b, 392);
  let wob = false;
  return {
    wobble() {
      if (RM) return;
      wob = true;
      const t0 = performance.now();
      loop(() => {
        if (!wob) return;
        const t = (performance.now() - t0) / 1000;
        setPx(mid + 34 * Math.sin(t * 2.6) + 10 * Math.sin(t * 6.3));
      });
    },
    pull(W) {
      wob = false;
      const x0 = px;
      tween(400, t => setPx(x0 + (mid - x0) * t));
      if (a === b) return;
      const w = sides.find(sd => sd.sym === W), toward = w.dir > 0 ? -1 : 1;
      pullG.append(
        s('line', {x1: mid - 46 * toward, y1: 92, x2: mid + 46 * toward, y2: 92, stroke: PAL.gold, 'stroke-width': 3, 'marker-end': 'url(#arrowGold)'}),
        txt(mid, 74, `${W} trekt harder`, {size: 15, fill: PAL.gold, weight: 700}));
      fade(pullG, 1);
      EB.highlight(W);
    },
    async settle(type, W) {
      wob = false;
      const wi = a === b ? 1 : sides.findIndex(sd => sd.sym === W), w = sides[wi], l = sides[1 - wi];
      const toward = w.x > l.x ? 1 : -1;
      EB.delta(type);
      const x0 = px;
      if (type === 'ion') {
        const tx = w.x - toward * w.sr;
        await tween(900, t => setPx(x0 + (tx - x0) * t));
        fade(cloud, 0);
        fade(l.shell, 0, 600);
        fade(rope, .12, 600);
        w.shell.setAttribute('stroke', PAL.gold);
        l.core.setLabel(`${l.sym}⁺`);
        w.core.setLabel(`${w.sym}⁻`);
        l.cfg.textContent = `${Chemie.cfgStr(l.el.shells.slice(0, -1))}  volle schil`;
        w.cfg.textContent = `${Chemie.cfgStr([...w.el.shells.slice(0, -1), 8])}  volle schil`;
        l.delta.textContent = '+'; l.delta.setAttribute('fill', PAL.pos);
        w.delta.textContent = '−'; w.delta.setAttribute('fill', PAL.neg);
        fade(l.delta, 1); fade(w.delta, 1);
      } else {
        const f = a === b ? 0 : type === 'polair' ? .55 : .1;
        const tx = mid + toward * f * (eR - eL) / 2;
        await tween(900, t => setPx(x0 + (tx - x0) * t));
        if (type === 'polair') {
          l.delta.textContent = 'δ+'; l.delta.setAttribute('fill', PAL.pos);
          w.delta.textContent = 'δ−'; w.delta.setAttribute('fill', PAL.neg);
          fade(l.delta, 1); fade(w.delta, 1);
        } else {
          fairLbl.textContent = a === b ? 'eerlijk gedeeld' : 'praktisch eerlijk gedeeld';
          fairLbl.setAttribute('x', tx);
          fade(fairLbl, 1);
        }
      }
    },
  };
}

/* ---------- schillenmodel ---------- */
const SHELL_RADII = {1: [80], 2: [66, 108], 3: [58, 92, 128], 4: [50, 80, 110, 140]};
const SLOT_ANGLES = [[-90, -12], [0, -12], [90, -12], [180, -12], [-90, 12], [0, 12], [90, 12], [180, 12]].map(([b, o]) => b + o);
function shellViz(svg, sym, {hidden = false} = {}) {
  const el = Chemie.EL[sym], cx = 400, cy = 220, n = el.shells.length, val = el.shells.at(-1);
  const radii = SHELL_RADII[n], outerR = radii[n - 1];
  const rings = radii.map((r, k) => {
    const c = s('circle', {cx, cy, r, fill: 'none', stroke: k === n - 1 ? PAL.line : PAL.faint, 'stroke-width': k === n - 1 ? 2 : 1.2, 'stroke-dasharray': k === n - 1 ? '5 5' : null});
    svg.append(c);
    return c;
  });
  // doelplekken: binnenschillen gelijk verdeeld, buitenschil in paren
  const targets = [];
  el.shells.slice(0, -1).forEach((cnt, k) => {
    for (let j = 0; j < cnt; j++) {
      const a = j * 360 / cnt + (cnt === 2 ? 0 : 22.5);
      targets.push({x: cx + radii[k] * cosd(a), y: cy + radii[k] * sind(a), inner: true, k});
    }
  });
  const slots = SLOT_ANGLES.map((a, k) => {
    const x = cx + outerR * cosd(a), y = cy + outerR * sind(a);
    const empty = s('circle', {cx: x, cy: y, r: 6, fill: 'none', stroke: PAL.line, 'stroke-dasharray': '2 2', opacity: k < val || hidden ? 0 : .8});
    svg.append(empty);
    return {x, y, empty};
  });
  for (let k = 0; k < val; k++) targets.push({x: slots[k].x, y: slots[k].y, inner: false});
  const styleInner = e => { e.setAttribute('r', 4); e.setAttribute('fill', PAL.inner); e.removeAttribute('filter'); e.setAttribute('opacity', .8); };
  const es = targets.map(t => {
    const start = hidden ? (() => { const a = Math.random() * 360, r = 40 + Math.random() * 130; return [cx + r * cosd(a), cy + r * sind(a)]; })() : [t.x, t.y];
    const e = new P(electron(), 5.5, ...start);
    e.t = t;
    if (!hidden && t.inner) styleInner(e.g);
    svg.append(e.g);
    return e;
  });
  const outer = es.filter(e => !e.t.inner);
  const core = ball(sym, el.color, 30);
  core.setAttribute('transform', `translate(${cx} ${cy})`);
  svg.append(core);
  const cfgT = txt(cx, cy + outerR + 42, hidden ? '?' : Chemie.cfgStr(el.shells), {size: 24, weight: 800});
  const info = txt(cx, cy - outerR - 22, hidden ? `${el.Z} elektronen` : `buitenschil: ${val} van 8`, {size: 16, fill: PAL.soft, weight: 600});
  svg.append(cfgT, info,
    s('circle', {cx: 250, cy: 476, r: 4, fill: PAL.inner}), txt(262, 481, 'binnenschillen', {size: 13, anchor: 'start', fill: PAL.soft}),
    electron(410, 476, 5), txt(422, 481, 'buitenschil (valentie-elektronen)', {size: 13, anchor: 'start', fill: PAL.soft}));
  let drifting = hidden && !RM;
  if (drifting) {
    for (const e of es) { e.vx *= 1.5; e.vy *= 1.5; e.fast = true; }
    loop(dt => {
      if (!drifting) return;
      for (const e of es) {
        e.vx = (e.vx + (Math.random() - .5) * .5 * dt) * .96; e.vy = (e.vy + (Math.random() - .5) * .5 * dt) * .96;
        let x = e.x + e.vx * dt, y = e.y + e.vy * dt;
        const d = Math.hypot(x - cx, y - cy);
        if (d > 175 || d < 40) { e.vx *= -1; e.vy *= -1; x = e.x; y = e.y; }
        e.set(x, y);
      }
    });
  }
  const full = k => (k === 0 ? 2 : 8);
  return {
    async reveal() {
      drifting = false;
      await Promise.all(es.map(async (e, j) => {
        await wait(j * 40);
        await moveTo(e, e.t.x, e.t.y, 700);
        if (e.t.inner) styleInner(e.g);
      }));
      slots.forEach((sl, k) => sl.empty.setAttribute('opacity', k < val ? 0 : .8));
      cfgT.textContent = Chemie.cfgStr(el.shells);
      info.textContent = `buitenschil: ${val} van 8`;
    },
    async gain(k, label) {
      await Promise.all(range(k).map(async j => {
        await wait(j * 350);
        const sl = slots[val + j];
        const e = new P(electron(), 5.5, 760, 40);
        svg.append(e.g);
        await moveTo(e, sl.x, sl.y, 900);
        sl.empty.setAttribute('opacity', 0);
      }));
      core.setLabel(label);
      cfgT.textContent = Chemie.cfgStr([...el.shells.slice(0, -1), val + k]);
      info.textContent = 'buitenschil: 8 van 8 ✓';
      info.setAttribute('fill', PAL.gold);
      rings[n - 1].setAttribute('stroke', PAL.gold);
    },
    async lose(k, label) {
      await Promise.all(outer.slice(-k).map(async (e, j) => {
        await wait(j * 350);
        await moveTo(e, 760, 40, 900);
        e.g.remove();
      }));
      for (const sl of slots) sl.empty.setAttribute('opacity', 0);
      fade(rings[n - 1], 0, 500);
      core.setLabel(label);
      cfgT.textContent = Chemie.cfgStr(el.shells.slice(0, -1));
      cfgT.setAttribute('y', cy + radii[n - 2] + 42);
      rings[n - 2].setAttribute('stroke', PAL.gold);
      rings[n - 2].setAttribute('stroke-width', 2);
      es.filter(e => e.t.inner && e.t.k === n - 2).forEach(e => { e.g.setAttribute('fill', PAL.gold); e.g.setAttribute('opacity', 1); });
      info.setAttribute('y', cy - radii[n - 2] - 22);
      info.textContent = `nieuwe buitenschil: ${full(n - 2)} van ${full(n - 2)} ✓`;
      info.setAttribute('fill', PAL.gold);
    },
  };
}

/* ---------- redox: metaal in een oplossing ---------- */
const DEPOSIT = {Cu: '#b4683a', Ag: '#d3d9e6'};
// Macro: metaalplaatje in een bekerglas. step(k) toont hoe ver de reactie staat (k van 4).
function redoxMacro(svg, sc, x = 45, sc2 = 1) {
  const g = s('g', {transform: `translate(${x} 0) scale(${sc2}) translate(-45 0)`});
  svg.append(g);
  const metalCol = Chemie.EL[sc.metal].color;
  g.append(s('rect', {x: 104, y: 120, width: 26, height: 262, rx: 3, fill: metalCol, stroke: mix(metalCol, '#ffffff', .35)}));
  const red = Chemie.koppel(sc.ion).red;
  const dep = s('rect', {x: 101, y: 252, width: 32, height: 130, rx: 4, fill: DEPOSIT[red] ?? metalCol, opacity: 0, 'stroke-dasharray': red === 'Ag' ? '3 3' : null, stroke: red === 'Ag' ? '#ffffff' : null});
  const from = liquidColor([sc.ion]), to = sc.Mion === 'Cu²⁺' ? Chemie.colorOf('Cu²⁺') : sc.Mion === 'Fe²⁺' ? Chemie.colorOf('Fe²⁺') : PAL.water;
  const colored = from !== PAL.water;
  const B = beakerMacro(g, {x: 45, y: 180, w: 150, h: 230, liquid: from, level: .7, opacity: colored ? .55 : .22});
  g.append(dep, txt(117, 108, sc.metal, {size: 17, weight: 700}), txt(120, 440, `${sc.stof}-oplossing`, {size: 14, fill: PAL.soft}));
  return {
    B,
    step(k) {
      if (!sc.reacts) return;
      const f = k / 4;
      B.liquid.setAttribute('fill', mix(from, to, f));
      fade(B.liquid, colored ? .55 - .3 * f : .22 + (to !== PAL.water ? .3 * f : 0), 700);
      if (red === 'H₂') bubblesMacro({...B, x: 84, w: 66}, 4);
      else fade(dep, .25 * k, 700);
    },
  };
}
// Spanningsreeks: wie grijpt elektronen het hardst?
function ladderSvg(svg, sc) {
  const Ey = E => 440 - (E + 2.5) / 3.5 * 340;
  svg.append(txt(722, 64, 'Wie grijpt e⁻', {size: 15, weight: 700}), txt(722, 82, 'het hardst?', {size: 15, weight: 700}),
    s('line', {x1: 664, y1: 440, x2: 664, y2: 100, stroke: PAL.gold, 'stroke-width': 2.5, 'marker-end': 'url(#arrowGold)', opacity: .8}));
  const on = new Set([Chemie.koppel(sc.metal).ox, sc.ion]);
  for (const {ox, red, E} of Chemie.REEKS) {
    const y = Ey(E), hi = on.has(ox);
    svg.append(s('circle', {cx: 664, cy: y, r: hi ? 6 : 4, fill: hi ? PAL.gold : PAL.faint}),
      txt(678, y - 2, `${ox}/${red}`, {size: 14, weight: hi ? 700 : 400, anchor: 'start', fill: hi ? '#ffffff' : PAL.dim}),
      txt(678, y + 14, Chemie.volt(E), {size: 12, anchor: 'start', fill: hi ? PAL.gold : PAL.faint}));
  }
}
// Hoeveel metaalatomen (a) en ionen (b) per groep, en hoeveel groepen we tonen.
function redoxGroups(sc, nIons) {
  return Math.max(1, Math.min(3, Math.floor(5 / sc.a), Math.floor(nIons / sc.b)));
}
const redoxBanner = sc => (sc.reacts ? `oxidatie: ${Chemie.halfOx(sc.metal)}   ·   reductie: ${Chemie.halfRed(sc.ion)}` : `Geen reactie: ${sc.ion} grijpt zwakker dan ${Chemie.koppel(sc.metal).ox}`);

function redoxViz(svg, sc) {
  const cx = 445, cy = 250, R = 190, edge = cx - 75;
  const M = redoxMacro(svg, sc);
  const Z = zoomView(svg, {cx, cy, R, from: [130, 320]});
  svg.append(txt(cx - 120, cy + R + 26, `${Chemie.EL[sc.metal].naam} (metaal)`, {size: 14, fill: PAL.soft}), txt(cx + 90, cy + R + 26, 'oplossing', {size: 14, fill: PAL.soft}));
  Z.layer.append(s('rect', {x: cx - R, y: cy - R, width: edge - (cx - R), height: 2 * R, fill: '#221f55'}));
  const lattice = [];
  for (let col = 0; col < 4; col++) {
    for (let row = -6; row <= 6; row++) {
      const x = edge - 18 - col * 32, y = cy + row * 34 + (col % 2 ? 17 : 0);
      if (Math.hypot(x - cx, y - cy) > R + 12) continue;
      const p = ion(sc.metal, x, y);
      p.busy = true; p.col = col;
      Z.layer.append(p.g);
      lattice.push(p);
    }
  }
  const swimmers = [], taken = [];
  for (let k = 0; k < 12; k++) {
    const [x, y] = spot(cx, cy, R - 10, [], cx - R, edge - 8);
    const e = new P(electron(), 5, x, y);
    e.maxX = edge - 6; e.fast = true;
    Z.layer.append(e.g);
    swimmers.push(e);
  }
  const nIon = sc.ion === 'H₃O⁺' ? 8 : 7;
  for (const [lbl, n] of [[sc.ion, nIon], [sc.anion, 4]]) {
    for (let k = 0; k < n; k++) {
      const [x, y] = spot(cx, cy, R - 26, taken, edge + 30);
      const p = ion(lbl, x, y);
      p.minX = edge + 6 + p.r;
      Z.layer.append(p.g);
      swimmers.push(p);
    }
  }
  swim(swimmers, {cx, cy, R});
  ladderSvg(svg, sc);
  const red = Chemie.koppel(sc.ion).red;

  async function react() {
    const surface = lattice.filter(p => p.col === 0).sort((p, q) => Math.abs(p.y - cy) - Math.abs(q.y - cy));
    const ions = swimmers.filter(p => p.label === sc.ion);
    if (!sc.reacts) { // ionen komen kijken en zwemmen weer weg
      await Promise.all(ions.slice(0, 3).map(async (p, k) => {
        await wait(k * 500);
        const y0 = surface[2 * k + 1].y;
        await moveTo(p, edge + 6 + p.r, y0, 900);
        await wait(500);
        await moveTo(p, edge + 70 + Math.random() * 100, y0 + (Math.random() - .5) * 80, 900);
        p.busy = false;
      }));
      banner(svg, cx, 34, redoxBanner(sc), 16);
      return;
    }
    const G = redoxGroups(sc, ions.length);
    let si = 0;
    await Promise.all(range(G).map(async g => {
      await wait(g * 1300);
      const atoms = range(sc.a).map(() => surface[si++]);
      const docks = range(sc.b).map(() => surface[si++] ?? surface[0]);
      const take = ions.slice(g * sc.b, g * sc.b + sc.b);
      await Promise.all(take.map((p, j) => moveTo(p, edge + 6 + p.r, docks[j].y, 900)));
      const trips = [];
      atoms.forEach(m => {
        m.relabel(sc.Mion);
        for (let e = 0; e < sc.zM; e++) {
          const tgt = take[Math.floor(trips.length / sc.zN)];
          const el = new P(electron(), 5, m.x, m.y + (e - (sc.zM - 1) / 2) * 10);
          Z.layer.append(el.g);
          const o = (trips.length % sc.zN - (sc.zN - 1) / 2) * 10;
          trips.push(along(el, [[edge - 7, el.y], [edge - 7, tgt.y + o], [tgt.x - 7, tgt.y + o]], 1000).then(() => el.g.remove()));
        }
      });
      await Promise.all(trips);
      if (red === 'H₂') {
        take.forEach(p => { p.relabel('H₂O'); p.busy = false; });
        const h2 = ion('H₂', edge + 20, take[0].y);
        Z.layer.append(h2.g);
        moveTo(h2, edge + 40 + Math.random() * 60, cy - R - 30, 1600).then(() => h2.g.remove());
      } else take.forEach(p => p.relabel(red));
      M.step(Math.min(4, g + 1));
      await Promise.all(atoms.map(async m => {
        m.minX = edge + 6 + m.r;
        await moveTo(m, edge + 70 + Math.random() * 110, m.y + (Math.random() - .5) * 60, 1000);
        m.busy = false;
        swimmers.push(m);
      }));
    }));
    M.step(4);
    banner(svg, cx, 34, redoxBanner(sc), 16);
  }
  return {react};
}

/* ---------- reageert het? bekerglas + zoombel met ionen ---------- */
function mixViz(svg, sc, {instant = false} = {}) {
  const cx = 470, cy = 250, R = 200;
  const B = beakerMacro(svg, {x: 45, y: 190, w: 150, h: 220, liquid: liquidColor(sc.ions.map(x => x[0])), level: .68, opacity: .4});
  svg.append(txt(120, 445, `${sc.a} + ${sc.b}`, {size: 15, fill: PAL.soft}));
  const Z = zoomView(svg, {cx, cy, R, from: [150, 345]});
  const parts = [], taken = [];
  for (const [lbl, n, sol] of sc.ions) {
    for (let j = 0; j < n; j++) {
      const [x, y] = spot(cx, cy, R - 26, taken, -Infinity, Infinity, 38);
      const p = ion(lbl, x, y);
      Z.layer.append(p.g);
      parts.push(p);
      if (sol === 1 && !instant && !RM) { // de tweede oplossing wordt erbij gegoten
        p.set(x, cy - R - 40 - Math.random() * 120);
        moveTo(p, x, y, 900 + Math.random() * 700).then(() => { p.busy = false; });
      }
    }
  }
  swim(parts, {cx, cy, R});
  const v = {svg, B, Z, parts, cx, cy, R, sc, t: ms => (instant ? 0 : ms), noBanner: instant};
  v.react = () => REACT2[sc.type](v);
  v.dim = (label, on) => parts.filter(p => p.label === label).forEach(p => p.g.classList.toggle('dim', on));
  return v;
}
function toWater(p) {
  p.relabel('H₂O');
  p.sc = 13 / p.r;
  p.set(p.x, p.y);
  p.g.style.opacity = .6;
  p.busy = false;
}
async function hop(v, from, to) {
  const pr = new P(protonDot(), 4, from.x, from.y);
  v.Z.layer.append(pr.g);
  await moveTo(pr, to.x, to.y, v.t(350));
  pr.g.remove();
}
// Volgorde in een neerslag: om en om, in de verhouding van de formule (bv. 1 Pb²⁺ op 2 I⁻).
function latticeOrder(nk, na, total) {
  const out = [];
  let k = 0, a = 0;
  for (let i = 0; i < total; i++) {
    const wantK = (k + 1) / nk <= (a + 1) / na ? 'k' : 'a';
    out.push(wantK);
    if (wantK === 'k') k++; else a++;
  }
  return out;
}
const REACT2 = {
  async neerslag(v) {
    const [[nk, kat], [na, an]] = v.sc.net.l;
    const A = v.parts.filter(p => p.label === kat), C = v.parts.filter(p => p.label === an);
    const units = Math.min(Math.floor(A.length / nk), Math.floor(C.length / na));
    const useA = A.slice(0, units * nk), useC = C.slice(0, units * na), total = useA.length + useC.length;
    const cols = Math.ceil(total / 2), order = latticeOrder(nk, na, total), qa = [...useA], qc = [...useC];
    const sites = order.map((t, i) => {
      const col = Math.floor(i / 2), row = (i + col) % 2;
      return {t, x: v.cx - (cols - 1) * 18 + col * 36, y: v.cy + v.R - 48 - row * 35};
    });
    const latticeTop = v.cy + v.R - 48 - 35 - 22;
    const crystal = new Set([...useA, ...useC]);
    for (const p of v.parts) if (!crystal.has(p)) p.maxY = latticeTop - p.r;
    const col = v.sc.kleur[1];
    const cloud = s('rect', {x: v.B.x + 5, y: v.B.top + 2, width: v.B.w - 10, height: v.B.bottom - v.B.top - 6, rx: 8, fill: col, opacity: 0});
    const layer = s('rect', {x: v.B.x + 7, y: v.B.bottom - 20, width: v.B.w - 14, height: 15, rx: 5, fill: col, opacity: 0});
    v.B.g.append(cloud, layer);
    fade(cloud, .45, v.t(800));
    const plan = sites.map(st => ({p: st.t === 'k' ? qa.shift() : qc.shift(), st}));
    await Promise.all(plan.map(async ({p, st}, i) => {
      await wait(v.t(i * 180));
      await moveTo(p, st.x, st.y, v.t(1100));
    }));
    fade(cloud, .12, v.t(900));
    fade(layer, .9, v.t(900));
    if (!v.noBanner) banner(v.svg, v.cx, 30, v.sc.eq);
  },
  async water(v) {
    const A = v.parts.filter(p => p.label === 'H₃O⁺'), C = v.parts.filter(p => p.label === 'OH⁻');
    const warm = s('rect', {x: v.B.x + 5, y: v.B.top + 2, width: v.B.w - 10, height: v.B.bottom - v.B.top - 6, rx: 8, fill: '#ff9a5a', opacity: 0});
    v.B.g.append(warm);
    await Promise.all(range(Math.min(A.length, C.length)).map(async k => {
      await wait(v.t(k * 400));
      const a = A[k], c = C[k];
      a.busy = c.busy = true;
      const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
      await Promise.all([moveTo(a, mx - 18, my, v.t(600)), moveTo(c, mx + 18, my, v.t(600))]);
      await hop(v, a, c);
      toWater(a); toWater(c);
    }));
    fade(warm, .14, v.t(800));
    const t = txt(120, 172, 'wordt warm', {size: 15, fill: '#ffb07a', weight: 700, opacity: 0});
    v.svg.append(t);
    fade(t, 1, v.t(600));
    if (!v.noBanner) banner(v.svg, v.cx, 30, v.sc.eq);
  },
  async gas(v) {
    bubblesMacro(v.B, v.t(1) ? 16 : 0);
    if (v.sc.gas === 'NH₃') {
      const A = v.parts.filter(p => p.label === 'NH₄⁺'), C = v.parts.filter(p => p.label === 'OH⁻');
      await Promise.all(range(Math.min(A.length, C.length)).map(async k => {
        await wait(v.t(k * 500));
        const a = A[k], c = C[k];
        a.busy = c.busy = true;
        const mx = (a.x + c.x) / 2, my = (a.y + c.y) / 2;
        await Promise.all([moveTo(a, mx - 20, my, v.t(600)), moveTo(c, mx + 20, my, v.t(600))]);
        await hop(v, a, c);
        toWater(c);
        a.relabel('NH₃');
        a.g.classList.add('bubble');
        await moveTo(a, a.x + (Math.random() - .5) * 40, v.cy - v.R - 30, v.t(1600));
        a.gone = true;
        a.g.remove();
      }));
    } else {
      const Hs = v.parts.filter(p => p.label === 'H₃O⁺'), Cs = v.parts.filter(p => p.label === 'CO₃²⁻');
      await Promise.all(Cs.map(async (c, k) => {
        await wait(v.t(k * 700));
        const h1 = Hs[2 * k], h2 = Hs[2 * k + 1];
        if (!h1 || !h2) return;
        c.busy = true;
        await Promise.all([moveTo(h1, c.x - 36, c.y - 8, v.t(700)), moveTo(h2, c.x + 36, c.y + 8, v.t(700))]);
        await hop(v, h1, c);
        await hop(v, h2, c);
        toWater(h1); toWater(h2);
        const w = ion('H₂O', c.x, c.y + 24);
        v.Z.layer.append(w.g);
        v.parts.push(w);
        toWater(w);
        c.relabel('CO₂');
        c.g.classList.add('bubble');
        await moveTo(c, c.x + (Math.random() - .5) * 40, v.cy - v.R - 30, v.t(1600));
        c.gone = true;
        c.g.remove();
      }));
    }
    if (!v.noBanner) banner(v.svg, v.cx, 30, v.sc.eq);
  },
  async geen(v) {
    await wait(v.t(300));
    if (!v.noBanner) banner(v.svg, v.cx, 30, v.sc.eq);
  },
};

/* ---------- kloppend maken: moleculen links en rechts, met een telling ---------- */
// Telling links ↔ rechts: atomen per soort, lading en elektronen. Bovenrand op y0.
function tallyTable(svg, eq, y0, rowH = 34) {
  const first = Chemie.tally(eq, eq.species.map(() => 1));
  svg.append(s('rect', {x: 40, y: y0, width: 720, height: 32 + rowH * first.length, rx: 12, fill: 'rgba(255,255,255,.05)'}),
    txt(330, y0 + 16, 'links', {size: 12, fill: PAL.dim, anchor: 'end'}), txt(470, y0 + 16, 'rechts', {size: 12, fill: PAL.dim, anchor: 'start'}));
  const rowEls = first.map((r, k) => {
    const y = y0 + 40 + rowH * k;
    const lv = txt(330, y, '', {size: 18, weight: 700, anchor: 'end', fill: r.gold ? PAL.gold : '#ffffff'});
    const rv = txt(470, y, '', {size: 18, weight: 700, anchor: 'start', fill: r.gold ? PAL.gold : '#ffffff'});
    const ic = txt(400, y, '', {size: 20, weight: 800});
    svg.append(txt(60, y, r.label, {size: 15, anchor: 'start', fill: PAL.soft}), lv, rv, ic);
    return {lv, rv, ic};
  });
  return {
    height: 32 + rowH * first.length,
    update(coef) {
      Chemie.tally(eq, coef).forEach((r, k) => {
        rowEls[k].lv.textContent = r.fmt(r.l);
        rowEls[k].rv.textContent = r.fmt(r.r);
        rowEls[k].ic.textContent = r.ok ? '✓' : '≠';
        rowEls[k].ic.setAttribute('fill', r.ok ? PAL.ok : PAL.warn);
      });
    },
  };
}
function legendRow(svg, eq, x0, y) {
  const els = [...new Set(eq.species.flatMap(x => Object.keys(x.atoms)))];
  let x = x0;
  for (const el of els) {
    svg.append(s('g', {transform: `translate(${x} ${y})`}, ball('', Chemie.EL[el].color, 8)), txt(x + 14, y + 5, el, {size: 13, anchor: 'start', fill: PAL.soft}));
    x += 62;
  }
}
function balanceViz(svg, eq) {
  const sp = eq.species, colX = [];
  const nRows = Chemie.tally(eq, sp.map(() => 1)).length, rowH = nRows > 4 ? 28 : 34;
  const tableH = 32 + rowH * nRows, y0 = 500 - 34 - tableH, molY = (40 + y0 - 34) / 2;
  const ks = side => sp.map((x, k) => (x.side === side ? k : -1)).filter(k => k >= 0);
  const place = (list, x0, x1) => list.forEach((k, j) => { colX[k] = x0 + (x1 - x0) * (j + .5) / list.length; });
  place(ks(0), 30, 370); place(ks(1), 430, 770);
  svg.append(txt(200, 30, 'links', {size: 14, fill: PAL.dim}), txt(600, 30, 'rechts', {size: 14, fill: PAL.dim}),
    txt(400, molY + 12, '→', {size: 44, fill: PAL.gold, weight: 700}));
  for (const side of [0, 1]) {
    const l = ks(side);
    for (let j = 1; j < l.length; j++) svg.append(txt((colX[l[j - 1]] + colX[l[j]]) / 2, molY + 8, '+', {size: 26, fill: PAL.soft, weight: 700}));
  }
  const cellW = Math.min(54, 330 / Math.max(ks(0).length, ks(1).length) / 3);
  const groups = sp.map(() => { const g = s('g'); svg.append(g); return g; });
  const flabel = sp.map((x, k) => { const t = txt(colX[k], y0 - 14, '', {size: 17, weight: 700}); svg.append(t); return t; });
  const T = tallyTable(svg, eq, y0, rowH);
  legendRow(svg, eq, 60, 484);
  // één schaal voor alle deeltjes: hetzelfde atoom is links en rechts even groot
  const Rmax = Math.max(...sp.map(x => Math.max(...Chemie.spec(x.f).atoms.map(([, ax, ay, , r]) => Math.hypot(ax, ay) + r))));
  const scaleOf = () => Math.min(26, cellW * .5 / Rmax);
  function update(coef) {
    sp.forEach((x, k) => {
      const n = coef[k], cols = Math.min(3, n), rows = Math.ceil(n / 3), cell = cellW, sc = scaleOf(x.f);
      groups[k].replaceChildren();
      for (let j = 0; j < n; j++) {
        const c = j % 3, r = Math.floor(j / 3), inRow = r === rows - 1 ? n - r * 3 : cols;
        const g = molecule2D(x.f, sc);
        g.setAttribute('transform', `translate(${colX[k] + (c - (inRow - 1) / 2) * cell} ${molY + (r - (rows - 1) / 2) * cell})`);
        groups[k].append(g);
      }
      flabel[k].textContent = `${n} ${x.f}`;
    });
    T.update(coef);
  }
  return {update};
}

/* ---------- de kaart: vijf stations en een eindproef ---------- */
const MAP_POS = [[105, 392, 'below'], [250, 232, 'above'], [400, 372, 'below'], [545, 212, 'above'], [690, 352, 'below']];
const MAP_FINAL = [715, 92];
function stationIcon(kind) {
  const g = s('g');
  if (kind === 'shell') {
    g.append(s('circle', {r: 22, fill: 'none', stroke: PAL.line, 'stroke-width': 1.5, 'stroke-dasharray': '3 3'}), ball('', Chemie.EL.Cl.color, 9));
    for (const a of [-90, 0, 90, 180]) for (const o of [-14, 14]) g.append(electron(22 * cosd(a + o), 22 * sind(a + o), 3));
  } else if (kind === 'tug') {
    const l = ball('', Chemie.EL.H.color, 8), r = ball('', Chemie.EL.O.color, 11);
    l.setAttribute('transform', 'translate(-18 0)');
    r.setAttribute('transform', 'translate(17 0)');
    g.append(s('line', {x1: -18, y1: 0, x2: 17, y2: 0, stroke: '#c39a5f', 'stroke-width': 3, 'stroke-dasharray': '4 3'}), l, r, electron(4, -4, 3), electron(4, 4, 3));
  } else if (kind === 'beaker') {
    g.append(s('rect', {x: -13, y: -2, width: 26, height: 19, rx: 4, fill: PAL.water, opacity: .55}),
      s('path', {d: 'M-17 -20 Q-14 -19 -14 -15 V13 Q-14 19 -8 19 H8 Q14 19 14 13 V-15 Q14 -19 17 -20', fill: 'none', stroke: PAL.glass, 'stroke-width': 2.5}),
      s('rect', {x: -11, y: 12, width: 22, height: 5, rx: 2, fill: '#f3f5fb'}),
      s('circle', {cx: 5, cy: -6, r: 2.5, fill: 'none', stroke: '#fff', 'stroke-width': 1.5}),
      s('circle', {cx: -2, cy: -15, r: 2, fill: 'none', stroke: '#fff', 'stroke-width': 1.5}));
  } else if (kind === 'redox') {
    const cu = ball('', Chemie.colorOf('Cu²⁺'), 8);
    cu.setAttribute('transform', 'translate(14 4)');
    g.append(s('rect', {x: -20, y: -18, width: 12, height: 36, rx: 2, fill: Chemie.EL.Zn.color}), cu,
      s('path', {d: 'M-6 -10 Q4 -20 12 -8', fill: 'none', stroke: PAL.gold, 'stroke-width': 2, 'marker-end': 'url(#arrowGold)'}),
      electron(-2, -14, 3));
  } else if (kind === 'scale') {
    g.append(s('path', {d: 'M0 -14 L-7 17 H7 Z', fill: PAL.soft}),
      s('line', {x1: -22, y1: -12, x2: 22, y2: -12, stroke: PAL.glass, 'stroke-width': 3, 'stroke-linecap': 'round'}),
      s('path', {d: 'M-22 -12 L-29 2 H-15 Z M22 -12 L15 2 H29 Z', fill: 'none', stroke: PAL.glass, 'stroke-width': 1.5}),
      s('path', {d: 'M-30 2 Q-22 10 -14 2 M14 2 Q22 10 30 2', fill: PAL.gold, stroke: PAL.gold, 'stroke-width': 1.5}));
  } else { // eindproef: een ster
    g.append(s('path', {d: 'M0 -22 L6 -7 L22 -7 L9 3 L14 19 L0 9 L-14 19 L-9 3 L-22 -7 L-6 -7 Z', fill: PAL.gold, stroke: '#fff2c4', 'stroke-width': 1.5, 'stroke-linejoin': 'round'}));
  }
  return g;
}
const STATUS_COL = {nieuw: PAL.faint, bezig: PAL.gold, beheerst: PAL.ok};
function mapViz(svg, stations, onPick) {
  svg.append(txt(36, 46, 'Van atoom tot reactie', {size: 22, weight: 800, anchor: 'start', fill: '#ffffff'}),
    txt(36, 70, 'vijf principes, één pad', {size: 14, anchor: 'start', fill: PAL.dim}));
  const pts = [...MAP_POS.map(([x, y]) => [x, y]), MAP_FINAL];
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2;
    d += ` C ${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}`;
  }
  svg.append(s('path', {d, fill: 'none', stroke: '#2c2878', 'stroke-width': 16, 'stroke-linecap': 'round'}),
    s('path', {d, fill: 'none', stroke: '#5a55b8', 'stroke-width': 2, 'stroke-dasharray': '2 10', 'stroke-linecap': 'round'}));
  const node = (st, x, y, lbl, i) => {
    const col = STATUS_COL[st.status];
    const g = s('g', {class: 'station', tabindex: 0, role: 'button', 'aria-label': `${st.n ? `Station ${st.n}: ` : ''}${st.naam}`, transform: `translate(${x} ${y})`});
    if (st.next) g.append(s('circle', {r: 52, fill: 'none', stroke: PAL.gold, 'stroke-width': 3, class: 'pulse'}));
    g.append(s('circle', {r: 44, fill: '#1a1650', stroke: col, 'stroke-width': 3, class: 'st-ring'}), stationIcon(st.icon));
    if (st.n) g.append(s('circle', {cx: -32, cy: -32, r: 13, fill: col}), txt(-32, -27, String(st.n), {size: 14, weight: 800, fill: '#14113f'}));
    if (st.status === 'beheerst') g.append(s('circle', {cx: 32, cy: -32, r: 12, fill: col}), txt(32, -27, '✓', {size: 14, weight: 800, fill: '#14113f'}));
    const ny = lbl === 'below' ? 66 : lbl === 'left' ? 4 : -80, nx = lbl === 'left' ? -58 : 0, anchor = lbl === 'left' ? 'end' : 'middle';
    g.append(txt(nx, ny, st.naam, {size: 16, weight: 700, fill: '#ecebff', anchor}), txt(nx, ny + 18, st.sub, {size: 13, fill: PAL.dim, anchor}));
    g.addEventListener('click', () => onPick(i));
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i); } });
    svg.append(g);
  };
  stations.forEach((st, i) => (i < 5 ? node(st, ...MAP_POS[i], i) : node(st, ...MAP_FINAL, 'left', i)));
}
