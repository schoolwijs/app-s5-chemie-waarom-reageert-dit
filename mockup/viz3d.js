'use strict';
/* =====================================================================
   3D-weergave met three.js r159 (./vendor/three.min.js).
   Elke 3D-tekening heeft dezelfde API als haar 2D-tegenhanger in index.html:
     tug3D ~ tugViz · redox3D ~ redoxViz · mix3D ~ mixViz · shell3D ~ shellViz · balance3D ~ balanceViz
   Dit script laadt vóór het hoofdscript. Het gebruikt helpers uit index.html (tween, wait, loop, EL, EN,
   beakerMacro, ...) pas wanneer een scherm getekend wordt; dan bestaan ze al.
   ===================================================================== */

const HAS_GL = (() => {
  try {
    if (!window.THREE) return false;
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) { return false; }
})();

const G3 = {renderer: null, env: null, sphere: null, mats: new Map(), tex: new Map(), glow: null, eMats: new Map()};
const LEAVE3 = []; // opruimen bij elk nieuw scherm
function cleanup3() { while (LEAVE3.length) LEAVE3.pop()(); }
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------- renderer, materialen, tekst ---------- */
function renderer3() {
  if (G3.renderer) return G3.renderer;
  // Eén gedeelde renderer: browsers geven maar een handvol WebGL-contexten per pagina.
  const r = new THREE.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'high-performance'});
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.1;
  r.domElement.className = 'gl';
  // Een eenvoudige studio als omgeving, voor glans op de bollen (zonder externe HDR-bestanden).
  const env = new THREE.Scene();
  const sky = new THREE.SphereGeometry(20, 32, 16);
  const top = new THREE.Color('#bcd7ff'), bottom = new THREE.Color('#0b1726'), cols = [];
  const pos = sky.attributes.position;
  for (let i = 0; i < pos.count; i++) { const c = bottom.clone().lerp(top, (pos.getY(i) / 20 + 1) / 2); cols.push(c.r, c.g, c.b); }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  env.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.BackSide})));
  for (const [x, y, z, w, hh, c] of [[6, 8, 8, 10, 6, '#ffffff'], [-10, 2, 4, 4, 8, '#9fd0ff'], [0, -6, -10, 12, 3, '#ffd59a']]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({color: c, side: THREE.DoubleSide}));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  }
  const pm = new THREE.PMREMGenerator(r);
  G3.env = pm.fromScene(env, .04).texture;
  pm.dispose();
  G3.renderer = r;
  return r;
}
function sphere3() { return (G3.sphere ??= new THREE.SphereGeometry(1, 32, 20)); }
function mat3(color, o = {}) {
  const key = `${color}|${o.metal ?? 0}|${o.rough ?? .32}`;
  if (!G3.mats.has(key)) {
    G3.mats.set(key, new THREE.MeshPhysicalMaterial({color, metalness: o.metal ?? 0, roughness: o.rough ?? .32, clearcoat: .55, clearcoatRoughness: .3, envMapIntensity: .9}));
  }
  return G3.mats.get(key);
}
function basic3(color, opacity = 1) { // eigen materiaal, mag vervagen
  const m = new THREE.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, toneMapped: false});
  m.userData.own = true;
  return m;
}
function fadeMat(m, to, ms = 400) {
  m.transparent = true;
  const from = m.opacity;
  return tween(ms, t => { m.opacity = from + (to - from) * t; });
}
function glow3() {
  if (G3.glow) return G3.glow;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.3, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  G3.glow = new THREE.CanvasTexture(c);
  G3.glow.colorSpace = THREE.SRGBColorSpace;
  return G3.glow;
}
// Elektron (of proton): een fel bolletje met een gloed.
function electron3(size = .1, color = '#ffe27a') {
  if (!G3.eMats.has(color)) {
    const core = new THREE.MeshBasicMaterial({color, toneMapped: false});
    const halo = new THREE.SpriteMaterial({map: glow3(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false});
    core.userData.keep = halo.userData.keep = true;
    G3.eMats.set(color, {core, halo});
  }
  const {core, halo} = G3.eMats.get(color);
  const g = new THREE.Group();
  const m = new THREE.Mesh(sphere3(), core);
  m.scale.setScalar(size);
  const sp = new THREE.Sprite(halo);
  sp.scale.setScalar(size * 8);
  g.add(m, sp);
  return g;
}
function textTex3(text, {color = '#ffffff', weight = 800, stroke = true} = {}) {
  const key = `${text}|${color}|${weight}|${stroke}`;
  if (G3.tex.has(key)) return G3.tex.get(key);
  const px = 64, font = `${weight} ${px}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width + px * .5), hh = Math.ceil(px * 1.4);
  c.width = w; c.height = hh;
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (stroke) { ctx.lineWidth = px * .18; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,18,32,.85)'; ctx.strokeText(text, w / 2, hh / 2 + px * .04); }
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, hh / 2 + px * .04);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const v = {tex, aspect: w / hh};
  G3.tex.set(key, v);
  return v;
}
// Tekst die altijd naar de camera kijkt.
function sprite3(text, height = .35, o = {}) {
  const first = textTex3(text, o);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map: first.tex, transparent: true, depthWrite: false, toneMapped: false}));
  sp.scale.set(height * first.aspect, height, 1);
  sp.renderOrder = 5;
  sp.setText = (t, oo = o) => {
    const r = textTex3(t, oo);
    sp.material.map = r.tex;
    sp.material.needsUpdate = true;
    sp.scale.set(height * r.aspect, height, 1);
  };
  return sp;
}
function arrow3(from, to, color = '#ffd54a') {
  const g = new THREE.Group(), d = to.clone().sub(from), len = d.length(), m = basic3(color);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, len - .22, 10), m);
  const head = new THREE.Mesh(new THREE.ConeGeometry(.11, .26, 16), m);
  shaft.position.y = (len - .22) / 2;
  head.position.y = len - .13;
  g.add(shaft, head);
  g.position.copy(from);
  g.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
  return g;
}

/* ---------- atomen en moleculen (ruimtevullend) ---------- */
const A3 = { // kleur, straal
  H: ['#eef1f5', .3], C: ['#4a4f57', .46], N: ['#4f7fe8', .44], O: ['#e0453a', .42], S: ['#e6c229', .52],
  Cl: ['#3cb44b', .6], Na: ['#8e5bd6', .5], K: ['#b07ad8', .56], Ag: ['#c3c9d2', .5], Zn: ['#8d9db0', .44],
  Cu: ['#c87533', .44], Al: ['#a7b3bf', .46], Mg: ['#8fc03a', .5],
};
const TET = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(v => v.map(c => c / Math.sqrt(3)));
const TRI = [90, 210, 330].map(a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180), 0]);
const at3 = (el, [x, y, z], d) => [el, x * d, y * d, z * d];
const SPEC3 = {
  'Na⁺': {atoms: [['Na', 0, 0, 0, .36]]},
  'K⁺': {atoms: [['K', 0, 0, 0, .46]]},
  'Ag⁺': {atoms: [['Ag', 0, 0, 0, .42]]},
  'Cl⁻': {atoms: [['Cl', 0, 0, 0, .62]]},
  'Cu²⁺': {atoms: [['Cu', 0, 0, 0, .34]], color: '#2f8fe0'},
  'Zn²⁺': {atoms: [['Zn', 0, 0, 0, .34]], color: '#c4ced8'},
  'Al³⁺': {atoms: [['Al', 0, 0, 0, .3]], color: '#d7dee6'},
  'Zn': {atoms: [['Zn', 0, 0, 0, .3]], metal: true},
  'Cu': {atoms: [['Cu', 0, 0, 0, .32]], metal: true},
  'Al': {atoms: [['Al', 0, 0, 0, .46]], metal: true},
  'OH⁻': {atoms: [['O', 0, 0, 0], ['H', .5, .22, 0]]},
  'H₂O': {atoms: [['O', 0, .08, 0], ['H', .48, -.3, 0], ['H', -.48, -.3, 0]]},
  'H₃O⁺': {atoms: [['O', 0, .1, 0], ...[90, 210, 330].map(a => ['H', .5 * Math.cos(a * Math.PI / 180), -.2, .5 * Math.sin(a * Math.PI / 180)])]},
  'NO₃⁻': {atoms: [['N', 0, 0, 0, .32], ...TRI.map(v => [...at3('O', v, .48), .33])]},
  'CO₃²⁻': {atoms: [['C', 0, 0, 0, .33], ...TRI.map(v => [...at3('O', v, .5), .33])]},
  'SO₄²⁻': {atoms: [['S', 0, 0, 0, .38], ...TET.map(v => [...at3('O', v, .52), .32])]},
  'CO₂': {atoms: [['C', 0, 0, 0], ['O', .6, 0, 0], ['O', -.6, 0, 0]]},
  'CH₄': {atoms: [['C', 0, 0, 0], ...TET.map(v => at3('H', v, .55))]},
  'O₂': {atoms: [['O', .3, 0, 0], ['O', -.3, 0, 0]]},
};
function build3(formula, sc = 1) {
  const spec = SPEC3[formula], g = new THREE.Group();
  let rMax = 0;
  for (const [el, x0, y0, z0, rr] of spec.atoms) {
    const [col, r0] = A3[el], r = (rr ?? r0) * sc, x = x0 * sc, y = y0 * sc, z = z0 * sc;
    const color = spec.atoms.length === 1 && spec.color ? spec.color : col;
    const m = new THREE.Mesh(sphere3(), mat3(color, spec.metal ? {metal: .45, rough: .28} : {}));
    m.scale.setScalar(r);
    m.position.set(x, y, z);
    g.add(m);
    rMax = Math.max(rMax, Math.hypot(x, y, z) + r);
  }
  g.userData.r = rMax;
  return g;
}

// Een deeltje in de scène: positie, snelheid, en (optioneel) een label vooraan.
class Body3 {
  constructor(obj, r) {
    this.obj = obj; this.r = r; this.pos = obj.position;
    this.vel = V3().randomDirection().multiplyScalar(.012);
    this.spin = V3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(.02);
    this.busy = false; this.label = null; this.formula = null; this.sc = 1;
  }
  morph(formula) {
    const fresh = build3(formula, this.sc);
    for (const c of [...this.obj.children]) if (c !== this.label) this.obj.remove(c);
    for (const c of [...fresh.children]) this.obj.add(c);
    this.formula = formula;
    this.r = fresh.userData.r;
    if (this.label) { this.label.setText(formula); this.label.visible = formula !== 'H₂O'; }
  }
  dim(on) {
    this.obj.traverse(m => {
      if (!m.isMesh) return;
      if (!m.material.userData.own) { m.material = m.material.clone(); m.material.userData.own = true; }
      m.material.transparent = true;
      m.material.opacity = on ? .12 : 1;
      m.material.depthWrite = !on;
    });
    if (this.label) this.label.material.opacity = on ? .15 : 1;
  }
}
function moveTo3(p, to, ms = 600) {
  const from = p.pos.clone();
  p.busy = true;
  return tween(ms, t => p.pos.lerpVectors(from, to, t));
}
function along3(p, pts, ms) {
  const all = [p.pos.clone(), ...pts];
  const segs = range(all.length - 1).map(k => all[k].distanceTo(all[k + 1]));
  const tot = segs.reduce((a, b) => a + b, 0);
  p.busy = true;
  return tween(ms, t => {
    let d = t * tot, k = 0;
    while (k < segs.length - 1 && d > segs[k]) { d -= segs[k]; k++; }
    p.pos.lerpVectors(all[k], all[k + 1], segs[k] ? Math.min(1, d / segs[k]) : 1);
  }, x => x);
}
// Willekeurige plek in een bol (of doos), niet te dicht bij de andere.
function spot3(taken, {R = 3, box = null, gap = .95} = {}) {
  let best = null, bestD = -1;
  for (let k = 0; k < 80; k++) {
    const p = box
      ? V3(box[0][0] + Math.random() * (box[1][0] - box[0][0]), box[0][1] + Math.random() * (box[1][1] - box[0][1]), box[0][2] + Math.random() * (box[1][2] - box[0][2]))
      : V3().randomDirection().multiplyScalar(Math.cbrt(Math.random()) * R);
    const d = taken.length ? Math.min(...taken.map(q => q.distanceTo(p))) : 99;
    if (d > gap) { taken.push(p); return p.clone(); }
    if (d > bestD) { bestD = d; best = p; }
  }
  taken.push(best);
  return best.clone();
}

/* ---------- podium: scène, camera, slepen om te draaien ---------- */
function frame3(viz, {strip = 0, overlay = true} = {}) {
  const host = h('div', {class: 'gl-host'});
  viz.append(host);
  const ov = overlay ? s('svg', {class: 'ov', viewBox: '0 0 800 500', preserveAspectRatio: 'xMidYMid meet'}) : null;
  if (ov) host.append(ov);
  host.append(h('span', {class: 'hint3d', 'aria-hidden': 'true'}, 'sleep om te draaien'));
  const st = strip ? s('svg', {class: 'strip', viewBox: `0 0 800 ${strip}`}) : null;
  if (st) viz.append(st);
  return {host, ov, strip: st};
}

function stage3(host, o = {}) {
  const r = renderer3(), canvas = r.domElement;
  host.prepend(canvas);
  const scene = new THREE.Scene();
  scene.environment = G3.env;
  scene.add(new THREE.HemisphereLight('#d6e8ff', '#0b1726', .7));
  const key = new THREE.DirectionalLight('#ffffff', 1.6);
  key.position.set(4, 7, 8);
  const rim = new THREE.DirectionalLight('#7cc8ff', .9);
  rim.position.set(-6, -1, -6);
  scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(o.fov ?? 30, 1, .1, 200);
  const root = new THREE.Group();
  scene.add(root);
  const st = {scene, camera, root, host, updates: [], parts: [], fit: o.fit ?? [10, 6], dir: V3(...(o.dir ?? [0, .2, 1])).normalize(), sway: o.sway ?? .22};
  st.resize = () => {
    const w = Math.max(1, host.clientWidth), hh = Math.max(1, host.clientHeight);
    r.setSize(w, hh, false);
    camera.aspect = w / hh;
    const t = Math.tan(camera.fov * Math.PI / 360);
    const d = Math.max(st.fit[1] / 2 / t, st.fit[0] / 2 / (t * camera.aspect));
    camera.position.copy(st.dir).multiplyScalar(d);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(st.resize);
  ro.observe(host);
  st.resize();
  // Slepen draait de tekening. Zolang niemand sleept, wiegt ze zachtjes.
  const target = {x: 0, y: 0};
  let drag = null, touched = false;
  canvas.onpointerdown = e => { drag = {x: e.clientX, y: e.clientY, tx: target.x, ty: target.y}; touched = true; canvas.setPointerCapture?.(e.pointerId); };
  canvas.onpointermove = e => {
    if (!drag) return;
    target.y = drag.ty + (e.clientX - drag.x) * .008;
    target.x = Math.max(-.8, Math.min(.8, drag.tx + (e.clientY - drag.y) * .008));
  };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  const camLocal = V3();
  let t = 0;
  loop(dt => {
    t += dt / 60;
    if (!touched && !RM) target.y = st.sway * Math.sin(t * .35);
    root.rotation.x += (target.x - root.rotation.x) * .1;
    root.rotation.y += (target.y - root.rotation.y) * .1;
    for (const u of st.updates) u(dt, t);
    for (const p of st.parts) { // labels altijd vooraan op het deeltje
      if (!p.label || !p.label.visible || !p.obj.parent) continue;
      camLocal.copy(camera.position);
      p.obj.worldToLocal(camLocal);
      p.label.position.copy(camLocal.setLength(p.r + .05));
    }
    r.render(scene, camera);
  });
  LEAVE3.push(() => {
    ro.disconnect();
    scene.traverse(x => {
      if (x.material && !x.material.userData.keep && (x.isSprite || x.material.userData.own)) x.material.dispose();
      if (x.geometry && !x.isSprite && x.geometry !== G3.sphere) x.geometry.dispose();
    });
  });
  st.ion = (formula, pos, oo = {}) => {
    const sc = oo.sc ?? st.ionScale ?? 1, obj = build3(formula, sc), p = new Body3(obj, obj.userData.r);
    p.formula = formula; p.sc = sc;
    if (pos) p.pos.copy(pos);
    if (oo.label !== false) {
      p.label = sprite3(formula, oo.labelSize ?? st.labelSize ?? .34);
      p.label.visible = formula !== 'H₂O';
      obj.add(p.label);
    }
    (oo.parent ?? root).add(obj);
    st.parts.push(p);
    return p;
  };
  st.body = (obj, r, pos) => { const p = new Body3(obj, r); if (pos) p.pos.copy(pos); root.add(obj); return p; };
  return st;
}

// Brownse beweging, in een bol met straal R of per deeltje in een doos (p.box).
function swim3(st, list, R = 3) {
  if (RM) return;
  const push = V3();
  st.updates.push(dt => {
    // ionen botsen zacht: wie overlapt, wordt een beetje uit elkaar geduwd
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.formula || p.gone) continue;
      for (let j = i + 1; j < list.length; j++) {
        const q = list[j];
        if (!q.formula || q.gone || (p.busy && q.busy)) continue;
        push.subVectors(p.pos, q.pos);
        const d = push.length(), min = (p.r + q.r) * .92;
        if (d >= min || d < 1e-6) continue;
        push.multiplyScalar((min - d) / d * .08 * dt);
        if (!p.busy) p.vel.add(push);
        if (!q.busy) q.vel.sub(push);
      }
    }
    for (const p of list) {
      if (p.busy || p.gone) continue;
      const jit = p.fast ? .012 : .004;
      p.vel.x += (Math.random() - .5) * jit * dt;
      p.vel.y += (Math.random() - .5) * jit * dt;
      p.vel.z += (Math.random() - .5) * jit * dt;
      p.vel.multiplyScalar(.97);
      const max = p.fast ? .06 : .022;
      if (p.vel.length() > max) p.vel.setLength(max);
      p.pos.addScaledVector(p.vel, dt);
      if (p.box) {
        for (const [i, ax] of ['x', 'y', 'z'].entries()) {
          if (p.pos[ax] < p.box[0][i] + p.r) { p.pos[ax] = p.box[0][i] + p.r; p.vel[ax] = Math.abs(p.vel[ax]); }
          if (p.pos[ax] > p.box[1][i] - p.r) { p.pos[ax] = p.box[1][i] - p.r; p.vel[ax] = -Math.abs(p.vel[ax]); }
        }
      } else {
        const lim = R - p.r;
        if (p.pos.length() > lim) { p.pos.setLength(lim); p.vel.multiplyScalar(-.6); }
      }
      if (p.minY != null && p.pos.y < p.minY) p.vel.y = Math.abs(p.vel.y) + .004; // zacht weg van het neerslag
      if (p.formula && p.formula.length > 2) { // moleculen tuimelen
        p.obj.rotation.x += p.spin.x * dt; p.obj.rotation.y += p.spin.y * dt; p.obj.rotation.z += p.spin.z * dt;
      }
    }
  });
}
function hop3(st, from, to, ms) { // een proton springt over
  const pr = st.body(electron3(.08, '#ffffff'), .08, from.pos);
  return moveTo3(pr, to.pos.clone(), ms).then(() => st.root.remove(pr.obj));
}

/* =====================================================================
   A1 / C2 · Touwtrekken in 3D: elektronenwolken rond twee atomen
   ===================================================================== */
const TUG3_R = {H: .5, C: .72, O: .68, Na: 1.0, Cl: .8, Mg: .9};
function loneDirs3(n, dir) {
  const b = V3(dir, 0, 0);
  const pos = [90, 210, 330].map(a => V3(-dir / 3, .943 * Math.cos(a * Math.PI / 180), .943 * Math.sin(a * Math.PI / 180)));
  const cnt = [0, 0, 0];
  for (let k = 0; k < n; k++) cnt[k % 3]++;
  const out = [];
  pos.forEach((d, k) => {
    if (cnt[k] === 1) out.push(d.clone());
    if (cnt[k] === 2) {
      const perp = V3().crossVectors(d, b).normalize().multiplyScalar(.22);
      out.push(d.clone().add(perp).normalize(), d.clone().sub(perp).normalize());
    }
  });
  return out;
}

function tug3D(viz, a, b) {
  const F = frame3(viz, {strip: 170, overlay: false});
  const EB = enBar(F.strip, a, b, 100);
  const st = stage3(F.host, {fit: [8.8, 5.2], dir: [0, .22, 1], sway: .35});
  const X0 = 2.35;
  const sides = [a, b].map((sym, k) => {
    const x = k ? X0 : -X0, dir = k ? -1 : 1, R0 = TUG3_R[sym], sr = R0 + .62;
    const g = new THREE.Group();
    g.position.x = x;
    st.root.add(g);
    const core = new THREE.Mesh(sphere3(), mat3(EL[sym].color));
    core.scale.setScalar(R0);
    const shellMat = basic3('#8fb1d1', .07);
    const shell = new THREE.Mesh(sphere3(), shellMat);
    shell.scale.setScalar(sr);
    const ringMat = basic3('#8fb1d1', .5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(sr, .014, 6, 96), ringMat);
    ring.rotation.x = Math.PI / 2;
    const lone = new THREE.Group();
    for (const d of loneDirs3(EL[sym].shells.at(-1) - 1, dir)) { const e = electron3(); e.position.copy(d).multiplyScalar(sr); lone.add(e); }
    const label = sprite3(sym, .44);
    const cfg = sprite3(EL[sym].shells.join(','), .3, {color: '#9fb7cf', weight: 600});
    cfg.position.set(0, -sr - .38, 0);
    const delta = sprite3(' ', .5);
    delta.position.set(0, sr + .42, 0);
    delta.material.opacity = 0;
    g.add(core, shell, ring, lone, label, cfg, delta);
    const part = {obj: g, label, r: R0};
    st.parts.push(part);
    return {sym, x, dir, R0, sr, g, core, shellMat, ringMat, lone, label, cfg, delta, part};
  });
  const [L, R] = sides;
  const eL = L.x + L.sr, eR = R.x - R.sr, mid = (eL + eR) / 2;
  const ropeMat = basic3('#b08d57', .75);
  const x1 = L.x + L.R0, x2 = R.x - R.R0;
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1, 8), ropeMat);
  rope.rotation.z = Math.PI / 2;
  rope.scale.y = x2 - x1;
  rope.position.x = (x1 + x2) / 2;
  st.root.add(rope);
  // het elektronenpaar met zijn wolk
  const pair = new THREE.Group(), spinG = new THREE.Group();
  const cloudMat = basic3('#ffd54a', .16);
  const cloud = new THREE.Mesh(sphere3(), cloudMat);
  cloud.scale.set(.8, .44, .44);
  const e1 = electron3(), e2 = electron3();
  e1.position.set(0, .15, 0);
  e2.position.set(0, -.15, 0);
  spinG.add(e1, e2);
  pair.add(cloud, spinG);
  st.root.add(pair);
  let px = mid, wob = false;
  const setPx = x => { px = x; pair.position.x = x; };
  setPx(mid);
  const fair = sprite3('praktisch eerlijk gedeeld', .3, {color: '#ffd54a'});
  fair.position.set(mid, .85, 0);
  fair.material.opacity = 0;
  const arrowG = new THREE.Group();
  arrowG.visible = false;
  st.root.add(fair, arrowG);
  st.updates.push((dt, t) => {
    for (const sd of sides) sd.lone.rotation.x += .006 * dt * sd.dir;
    spinG.rotation.x += .03 * dt;
    if (wob) setPx(mid + .45 * Math.sin(t * 2.6) + .12 * Math.sin(t * 6.3));
  });
  const setDelta = (sd, text, color) => { sd.delta.setText(text, {color}); fadeMat(sd.delta.material, 1); };
  return {
    wobble() { if (!RM) wob = true; },
    pull(W) {
      wob = false;
      const x0 = px;
      tween(400, t => setPx(x0 + (mid - x0) * t));
      const w = sides.find(sd => sd.sym === W), toward = w.dir > 0 ? -1 : 1;
      const lbl = sprite3(`${W} trekt harder`, .34, {color: '#ffd54a'});
      lbl.position.set(mid, 2.25, 0);
      arrowG.add(arrow3(V3(mid - .6 * toward, 1.85, 0), V3(mid + .6 * toward, 1.85, 0)), lbl);
      arrowG.visible = true;
      EB.highlight(W);
    },
    async settle(type, W) {
      const w = sides.find(sd => sd.sym === W), l = sides.find(sd => sd.sym !== W);
      const toward = w.x > l.x ? 1 : -1;
      EB.delta(type);
      const x0 = px;
      if (type === 'ion') {
        const tx = w.x - toward * w.sr;
        await tween(900, t => setPx(x0 + (tx - x0) * t));
        fadeMat(cloudMat, 0);
        fadeMat(l.shellMat, 0, 600);
        fadeMat(l.ringMat, 0, 600);
        fadeMat(ropeMat, .1, 600);
        w.ringMat.color.set('#ffd54a');
        const l0 = l.R0, w0 = w.R0;
        tween(800, t => { // Na⁺ krimpt, Cl⁻ zwelt: zo verschillen ionen echt van hun atomen
          l.core.scale.setScalar(l0 * (1 - .4 * t)); l.part.r = l0 * (1 - .4 * t);
          w.core.scale.setScalar(w0 * (1 + .25 * t)); w.part.r = w0 * (1 + .25 * t);
        });
        l.label.setText(`${l.sym}⁺`);
        w.label.setText(`${w.sym}⁻`);
        l.cfg.setText(`${EL[l.sym].shells.slice(0, -1).join(',')}  volle schil`, {color: '#9fb7cf', weight: 600});
        w.cfg.setText(`${[...EL[w.sym].shells.slice(0, -1), 8].join(',')}  volle schil`, {color: '#9fb7cf', weight: 600});
        setDelta(l, '+', POS);
        setDelta(w, '−', NEG);
      } else {
        const tx = mid + toward * (type === 'polair' ? .55 : .1) * (eR - eL) / 2;
        await tween(900, t => setPx(x0 + (tx - x0) * t));
        if (type === 'polair') {
          // mini-ladingskaart: de wolk rond W kleurt rood (δ−), die rond de andere blauw (δ+)
          w.shellMat.color.set(NEG); l.shellMat.color.set(POS);
          fadeMat(w.shellMat, .16, 600); fadeMat(l.shellMat, .14, 600);
          cloud.scale.set(.95, .46, .46);
          setDelta(l, 'δ+', POS);
          setDelta(w, 'δ−', NEG);
        } else {
          fair.position.x = tx;
          fadeMat(fair.material, 1);
        }
      }
    },
  };
}

/* =====================================================================
   A2 · Redox in 3D: zinkkristal in een Cu²⁺-oplossing
   ===================================================================== */
function redox3D(viz) {
  const F = frame3(viz);
  const M = redoxMacro(F.ov, 12, .72);
  ladderSvg(F.ov);
  const st = stage3(F.host, {fit: [12.6, 6.3], dir: [.45, .3, 1], sway: .18});
  st.root.position.x = -.45; // het midden van rooster + oplossing
  st.labelSize = .3;
  const S = .62, surfX = -.4;
  const ys = range(7).map(i => (i - 3) * S), zs = range(5).map(i => (i - 2) * S);
  // diepere lagen van het rooster: één InstancedMesh
  const deep = new THREE.InstancedMesh(sphere3(), mat3(A3.Zn[0], {metal: .45, rough: .28}), 3 * ys.length * zs.length);
  const mtx = new THREE.Matrix4();
  let n = 0;
  for (let i = 1; i <= 3; i++) for (const y of ys) for (const z of zs) { mtx.makeScale(.3, .3, .3).setPosition(surfX - i * S, y, z); deep.setMatrixAt(n++, mtx); }
  st.root.add(deep);
  // bovenste laag: losse atomen, want die kunnen oplossen
  const surface = [];
  for (const y of ys) for (const z of zs) { const p = st.ion('Zn', V3(surfX, y, z), {label: false}); p.busy = true; surface.push(p); }
  // vrije elektronen in het metaal (metaalbinding)
  const swimmers = [];
  const metalBox = [[surfX - 3 * S - .3, -2.1, -1.4], [surfX + .05, 2.1, 1.4]];
  for (let k = 0; k < 26; k++) {
    const e = st.body(electron3(.07), .07, spot3([], {box: metalBox}));
    e.box = metalBox; e.fast = true;
    swimmers.push(e);
  }
  // de oplossing
  const solBox = [[.35, -2.2, -1.5], [3.4, 2.2, 1.5]];
  const water = new THREE.Mesh(new THREE.BoxGeometry(solBox[1][0] - solBox[0][0] + .3, 4.6, 3.2), basic3('#2f8fe0', .1));
  water.position.set((solBox[0][0] + solBox[1][0]) / 2, 0, 0);
  st.root.add(water);
  const taken = [];
  for (const [f, k] of [['Cu²⁺', 7], ['SO₄²⁻', 4]]) {
    for (let j = 0; j < k; j++) { const p = st.ion(f, spot3(taken, {box: solBox, gap: 1.1})); p.box = solBox; swimmers.push(p); }
  }
  swim3(st, swimmers);
  const lbl = (t, x) => { const sp = sprite3(t, .3, {color: '#9fb7cf', weight: 600}); sp.position.set(x, -2.75, 1.6); sp.material.depthTest = false; sp.renderOrder = 10; st.root.add(sp); };
  lbl('zink (metaal)', -1.4);
  lbl('oplossing', 1.9);

  async function react() {
    const order = surface.slice().sort((p, q) => (Math.abs(p.pos.y) + Math.abs(p.pos.z)) - (Math.abs(q.pos.y) + Math.abs(q.pos.z)));
    const cus = swimmers.filter(p => p.formula === 'Cu²⁺');
    await Promise.all(range(5).map(async k => {
      await wait(k * 1100);
      const zn = order[2 * k], dock = order[2 * k + 1], cu = cus[k];
      const dockPos = V3(dock.pos.x + S, dock.pos.y, dock.pos.z);
      await moveTo3(cu, dockPos, 1000);
      const es = [-1, 1].map(sg => st.body(electron3(), .1, zn.pos.clone().add(V3(0, .13 * sg, 0))));
      zn.label = sprite3('Zn²⁺', .3);
      zn.obj.add(zn.label);
      zn.morph('Zn²⁺');
      await Promise.all(es.map((e, j) => {
        const o = j ? .13 : -.13;
        return along3(e, [V3(surfX - .2, zn.pos.y + o, zn.pos.z), V3(surfX - .2, dockPos.y + o, dockPos.z), dockPos.clone().add(V3(-.2, o, 0))], 1000);
      }));
      es.forEach(e => st.root.remove(e.obj));
      cu.morph('Cu');
      M.step(Math.min(4, k + 1));
      fadeMat(water.material, .1 - .015 * (k + 1), 700);
      zn.box = solBox;
      await moveTo3(zn, spot3([], {box: [[1.4, -1.8, -1.2], [3, 1.8, 1.2]]}), 1100);
      zn.busy = false;
      swimmers.push(zn);
    }));
    banner(F.ov, 400, 34, 'Zn → Zn²⁺ + 2 e⁻      Cu²⁺ + 2 e⁻ → Cu');
  }
  return {react};
}

/* =====================================================================
   B1 / B2 / C3 · Reageert het? Ionen in een glazen bol
   ===================================================================== */
function mix3D(viz, sc, {instant = false} = {}) {
  const F = frame3(viz);
  const B = beakerMacro(F.ov, {x: 22, y: 210, w: 120, h: 180, liquid: '#9cc9ee', level: .68, opacity: .4});
  F.ov.append(txt(82, 420, `${sc.sol[0]} + ${sc.sol[1]}`, {size: 14, fill: '#9fb7cf'}),
    s('circle', {cx: 100, cy: 335, r: 10, fill: 'none', stroke: '#cfe0f0', 'stroke-width': 2}));
  const st = stage3(F.host, {fit: [10, 7.4], dir: [0, .15, 1], sway: .35});
  st.root.position.x = 1.1; // ruimte voor het bekerglas links
  st.ionScale = .82;
  const R = 3;
  const glassMat = new THREE.MeshPhysicalMaterial({color: '#cfe6ff', transparent: true, opacity: .08, roughness: .05, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide});
  glassMat.userData.own = true;
  const glass = new THREE.Mesh(sphere3(), glassMat);
  glass.scale.setScalar(R + .05);
  st.root.add(glass);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + .08, .04, 8, 128), basic3('#b9cde0', .8));
  rim.position.copy(st.root.position);
  st.scene.add(rim);
  st.updates.push(() => rim.quaternion.copy(st.camera.quaternion));
  const parts = [], taken = [];
  sc.ions.forEach(([f, n], k) => {
    for (let j = 0; j < n; j++) {
      const target = spot3(taken, {R: R - .75});
      const p = st.ion(f, target);
      parts.push(p);
      if (k >= 2 && !instant && !RM) { // de tweede oplossing wordt erbij gegoten
        p.pos.y += 7;
        moveTo3(p, target, 900 + Math.random() * 700).then(() => { p.busy = false; });
      }
    }
  });
  swim3(st, parts, R);
  const v = {st, ov: F.ov, B, parts, sc, R, t: ms => (instant ? 0 : ms), noBanner: instant};
  v.react = () => REACT3[sc.type](v);
  v.dim = (label, on) => parts.filter(p => p.formula === label).forEach(p => p.dim(on));
  return v;
}
const meetup3 = (v, a, c, gap = .9) => {
  const mid = a.pos.clone().add(c.pos).multiplyScalar(.5), d = c.pos.clone().sub(a.pos).normalize();
  return Promise.all([moveTo3(a, mid.clone().addScaledVector(d, -a.r * gap), v.t(600)), moveTo3(c, mid.clone().addScaledVector(d, c.r * gap), v.t(600))]);
};
const REACT3 = {
  async neerslag(v) {
    const [ca, an] = v.sc.pair;
    const A = v.parts.filter(p => p.formula === ca), C = v.parts.filter(p => p.formula === an);
    const n = Math.min(A.length, C.length), sites = [[], []];
    // keukenzoutrooster: om en om een positief en een negatief ion
    const d = (A[0]?.r ?? .35) + (C[0]?.r ?? .5); // ionen raken elkaar net
    for (const ix of [0, 1, 2]) for (const iy of [0, 1]) for (const iz of [0, 1]) sites[(ix + iy + iz) % 2].push(V3((ix - 1) * d, -2.1 + iy * d, (iz - .5) * d));
    sites.forEach(l => l.sort((p, q) => p.y - q.y));
    const crystal = new Set([...A.slice(0, n), ...C.slice(0, n)]);
    for (const p of v.parts) if (!crystal.has(p)) p.minY = -.4 + p.r;
    const cloud = s('rect', {x: v.B.x + 5, y: v.B.top + 2, width: v.B.w - 10, height: v.B.bottom - v.B.top - 6, rx: 8, fill: '#ffffff', opacity: 0});
    const layer = s('rect', {x: v.B.x + 7, y: v.B.bottom - 18, width: v.B.w - 14, height: 13, rx: 5, fill: '#f4f6f8', opacity: 0});
    v.B.g.append(cloud, layer);
    fade(cloud, .45, v.t(800));
    await Promise.all(range(n).map(async k => {
      await wait(v.t(k * 350));
      await meetup3(v, A[k], C[k]);
      await Promise.all([moveTo3(A[k], sites[0][k], v.t(900)), moveTo3(C[k], sites[1][k], v.t(900))]);
    }));
    fade(cloud, .12, v.t(900));
    fade(layer, .9, v.t(900));
    if (!v.noBanner) banner(v.ov, 440, 30, v.sc.eq);
  },
  async water(v) {
    const A = v.parts.filter(p => p.formula === 'H₃O⁺'), C = v.parts.filter(p => p.formula === 'OH⁻');
    const warm = new THREE.PointLight('#ff9a5a', 0, 0, 2);
    v.st.root.add(warm);
    await Promise.all(range(Math.min(A.length, C.length)).map(async k => {
      await wait(v.t(k * 400));
      const a = A[k], c = C[k];
      await meetup3(v, a, c);
      await hop3(v.st, a, c, v.t(350));
      a.morph('H₂O'); c.morph('H₂O');
      a.busy = c.busy = false;
    }));
    tween(v.t(900), t => { warm.intensity = 28 * t; });
    const glowR = s('rect', {x: v.B.x + 5, y: v.B.top + 2, width: v.B.w - 10, height: v.B.bottom - v.B.top - 6, rx: 8, fill: '#ff9a5a', opacity: 0});
    v.B.g.append(glowR);
    fade(glowR, .14, v.t(800));
    const t = txt(82, 190, 'wordt warm', {size: 15, fill: '#ffb07a', weight: 700, opacity: 0});
    v.ov.append(t);
    fade(t, 1, v.t(600));
    if (!v.noBanner) banner(v.ov, 440, 30, v.sc.eq);
  },
  async gas(v) {
    const Hs = v.parts.filter(p => p.formula === 'H₃O⁺'), Cs = v.parts.filter(p => p.formula === 'CO₃²⁻');
    bubbles(v);
    const bubbleMat = new THREE.MeshPhysicalMaterial({color: '#ffffff', transparent: true, opacity: .16, roughness: 0, clearcoat: 1, depthWrite: false});
    bubbleMat.userData.own = true;
    await Promise.all(Cs.map(async (c, k) => {
      await wait(v.t(k * 700));
      const h1 = Hs[2 * k], h2 = Hs[2 * k + 1];
      c.busy = true;
      await Promise.all([moveTo3(h1, c.pos.clone().add(V3(-1.05, .25, 0)), v.t(700)), moveTo3(h2, c.pos.clone().add(V3(1.05, -.25, 0)), v.t(700))]);
      await hop3(v.st, h1, c, v.t(300));
      await hop3(v.st, h2, c, v.t(300));
      h1.morph('H₂O'); h2.morph('H₂O');
      h1.busy = h2.busy = false;
      v.parts.push(v.st.ion('H₂O', c.pos.clone().add(V3(0, -.75, 0))));
      c.morph('CO₂');
      const bub = new THREE.Mesh(sphere3(), bubbleMat);
      bub.scale.setScalar(1.05);
      c.obj.add(bub);
      await moveTo3(c, V3(c.pos.x * .5, v.R + 3.2, c.pos.z * .5), v.t(1800));
      c.gone = true;
      v.st.root.remove(c.obj);
    }));
    if (!v.noBanner) banner(v.ov, 440, 30, v.sc.eq);
  },
  async geen(v) {
    await wait(v.t(300));
    if (!v.noBanner) banner(v.ov, 440, 30, v.sc.eq);
  },
};

/* =====================================================================
   C1 · Volle buitenschil in 3D: kern met draaiende schillen
   ===================================================================== */
const NEUTRONS = {H: 0, C: 6, O: 8, Na: 12, Mg: 12, Cl: 18};
function shell3D(viz, sym) {
  const F = frame3(viz);
  const st = stage3(F.host, {fit: [7, 6.4], dir: [0, .28, 1], sway: .4});
  const el = EL[sym], n = el.shells.length, val = el.shells.at(-1);
  const radii = n === 2 ? [1.25, 2.1] : [1.05, 1.75, 2.5];
  // kern: protonen (rood) en neutronen (grijs)
  const Z = el.shells.reduce((x, y) => x + y, 0), A = Z + NEUTRONS[sym];
  const nucleus = new THREE.Group(), Rn = .1 * Math.cbrt(A) * 1.25;
  const taken = [];
  for (let k = 0; k < A; k++) {
    const m = new THREE.Mesh(sphere3(), mat3(k < Z ? '#ff6b5a' : '#9aa7b4'));
    m.scale.setScalar(.13);
    m.position.copy(spot3(taken, {R: Rn, gap: .14}));
    nucleus.add(m);
  }
  const label = sprite3(sym, .42);
  nucleus.add(label);
  st.parts.push({obj: nucleus, label, r: Rn + .18});
  st.root.add(nucleus);
  const slotOrder = [0, 4, 2, 6, 1, 5, 3, 7];
  const shells = radii.map((r, k) => {
    const outer = k === n - 1;
    const pivot = new THREE.Group();
    // De buitenschil staat bijna recht naar de kijker (elektronen tellen), de binnenste schillen kantelen weg.
    if (outer) pivot.rotation.set(.32, .18, 0); else pivot.rotation.set(.85 + k * .4, .5 + k * .8, 0);
    const spin = new THREE.Group();
    const ringMat = basic3(outer ? '#8fb1d1' : '#4d6a86', outer ? .75 : .5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, outer ? .02 : .013, 6, 160), ringMat);
    pivot.add(ring, spin);
    st.root.add(pivot);
    const sh = {r, pivot, spin, ring, ringMat, es: [], slots: [], speed: [.02, .013, .009][k], paused: false};
    if (outer) {
      for (let j = 0; j < 8; j++) {
        const a = slotOrder[j] * Math.PI / 4;
        const ghost = new THREE.Mesh(sphere3(), basic3('#8fb1d1', .3));
        ghost.scale.setScalar(.09);
        ghost.position.set(r * Math.cos(a), r * Math.sin(a), 0);
        spin.add(ghost);
        sh.slots.push(ghost);
        if (j < val) { const e = electron3(.11); e.position.copy(ghost.position); spin.add(e); sh.es.push(e); ghost.visible = false; }
      }
    } else {
      const cnt = el.shells[k];
      for (let j = 0; j < cnt; j++) {
        const a = j * 2 * Math.PI / cnt, e = electron3(.07, '#c9a640');
        e.position.set(r * Math.cos(a), r * Math.sin(a), 0);
        spin.add(e);
        sh.es.push(e);
      }
    }
    return sh;
  });
  st.updates.push(dt => {
    nucleus.rotation.y += .004 * dt;
    for (const sh of shells) if (!sh.paused && !RM) sh.spin.rotation.z += sh.speed * dt;
  });
  const info = txt(400, 40, `buitenschil: ${val} van 8`, {size: 17, fill: '#9fb7cf', weight: 600});
  const cfgT = txt(400, 476, el.shells.join(','), {size: 24, weight: 800});
  F.ov.append(info, cfgT);
  const outerSh = shells[n - 1];
  return {
    async gain(k, lbl) {
      outerSh.paused = true;
      await Promise.all(range(k).map(async j => {
        await wait(j * 350);
        const slot = outerSh.slots[val + j];
        const target = slot.getWorldPosition(V3());
        st.root.worldToLocal(target);
        const e = st.body(electron3(.11), .11, V3(4.5, 3, 1.5));
        await moveTo3(e, target, 900);
        st.root.remove(e.obj);
        const fixed = electron3(.11);
        fixed.position.copy(slot.position);
        outerSh.spin.add(fixed);
        slot.visible = false;
      }));
      outerSh.paused = false;
      label.setText(lbl);
      cfgT.textContent = [...el.shells.slice(0, -1), val + k].join(',');
      info.textContent = 'buitenschil: 8 van 8 ✓';
      info.setAttribute('fill', '#ffd54a');
      outerSh.ringMat.color.set('#ffd54a');
    },
    async lose(k, lbl) {
      outerSh.paused = true;
      await Promise.all(outerSh.es.slice(-k).map(async (e, j) => {
        await wait(j * 350);
        st.root.attach(e);
        const p = new Body3(e, .11);
        await moveTo3(p, V3(4.8, 3.2, 1.2), 900);
        st.root.remove(e);
      }));
      outerSh.slots.forEach(g => { g.visible = false; });
      fadeMat(outerSh.ringMat, 0, 500);
      const inner = shells[n - 2];
      inner.ringMat.color.set('#ffd54a');
      fadeMat(inner.ringMat, .9, 300);
      // de nieuwe buitenschil draait naar de kijker, zodat je de 8 elektronen kunt tellen
      const r0 = inner.pivot.rotation.clone();
      tween(900, t => {
        inner.pivot.rotation.set(r0.x + (.32 - r0.x) * t, r0.y + (.18 - r0.y) * t, 0);
        inner.es.forEach(e => e.scale.setScalar(1 + .55 * t));
      });
      label.setText(lbl);
      cfgT.textContent = el.shells.slice(0, -1).join(',');
      info.textContent = 'nieuwe buitenschil: 8 van 8 ✓';
      info.setAttribute('fill', '#ffd54a');
    },
  };
}

/* =====================================================================
   A3 / C4 · Kloppend maken in 3D: een weegschaal die kantelt
   ===================================================================== */
const MASS = {H: 1, C: 12, O: 16, Al: 27, Cu: 63.5};
function balance3D(viz, cfg) {
  const F = frame3(viz, {strip: 200, overlay: false});
  const T = tallyTable(F.strip, cfg, 4);
  let stripH = T.height + 10;
  if (cfg.legend) { // legende onder de telling
    let x = 60;
    for (const [lbl, col] of cfg.legend) {
      F.strip.append(s('g', {transform: `translate(${x} ${stripH + 10})`}, ball('', col, 8)), txt(x + 14, stripH + 15, lbl, {size: 13, anchor: 'start', fill: '#9fb7cf'}));
      x += 60;
    }
    stripH += 26;
  }
  F.strip.setAttribute('viewBox', `0 0 800 ${stripH}`);
  const st = stage3(F.host, {fit: [8.2, 4.7], dir: [0, .38, 1], sway: .3});
  st.root.position.y = -.35;
  const steel = mat3('#cfd8e3', {metal: .6, rough: .25}), brass = mat3('#d9b45a', {metal: .6, rough: .3});
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.05, .16, 40), steel);
  base.position.y = -2.45;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 3.7, 16), steel);
  post.position.y = -.65;
  const pivot = new THREE.Group();
  pivot.position.y = 1.2;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(5.6, .12, .16), brass);
  const needle = new THREE.Mesh(new THREE.ConeGeometry(.06, .7, 10), basic3('#ffd54a'));
  needle.rotation.z = Math.PI;
  needle.position.y = -.42;
  pivot.add(beam, needle);
  const knob = new THREE.Mesh(sphere3(), brass);
  knob.scale.setScalar(.14);
  knob.position.y = 1.2;
  st.root.add(base, post, pivot, knob);
  const pans = [-1, 1].map(sg => {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.15, .07, 48), steel);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.5, 8), steel);
    rod.position.y = .75;
    const load = new THREE.Group();
    load.position.y = .05;
    const lbl = sprite3(' ', .36, {color: '#ffffff'});
    lbl.position.y = -.42;
    const mass = sprite3(' ', .3, {color: '#9fb7cf', weight: 700});
    mass.position.y = -.82;
    const head = sprite3(sg < 0 ? 'vóór de reactie' : 'na de reactie', .26, {color: '#8aa3bb', weight: 600});
    head.position.y = 1.95;
    for (const sp of [lbl, mass, head]) { sp.material.depthTest = false; sp.renderOrder = 10; }
    g.add(disc, rod, load, lbl, mass, head);
    st.root.add(g);
    return {sg, g, load, lbl, mass};
  });
  let tilt = 0, target = 0;
  const end = V3();
  st.updates.push(dt => {
    tilt += (target - tilt) * Math.min(1, .06 * dt);
    pivot.rotation.z = -tilt;
    for (const p of pans) {
      end.set(p.sg * 2.6, 0, 0).applyEuler(pivot.rotation).add(pivot.position);
      p.g.position.set(end.x, end.y - 1.5, end.z);
      p.load.rotation.y += .004 * dt;
    }
  });
  const sideMass = (coef, side) => cfg.species.reduce((acc, x, k) => acc + (x.side === side ? coef[k] * Object.entries(x.atoms).reduce((m, [el, c]) => m + MASS[el] * c, 0) : 0), 0);
  function update(coef) {
    for (const p of pans) {
      p.load.clear();
      const side = p.sg < 0 ? 0 : 1, ks = cfg.species.map((x, k) => (x.side === side ? k : -1)).filter(k => k >= 0);
      ks.forEach((k, j) => {
        const cx = (j - (ks.length - 1) / 2) * 1.2, n = coef[k];
        const one = build3(cfg.species[k].f).userData.r, sc = Math.min(.62, .3 / one), step = 2 * one * sc + .04;
        for (let i = 0; i < n; i++) {
          const layer = Math.floor(i / 4), c = i % 4;
          const m = build3(cfg.species[k].f, sc);
          m.position.set(cx + (c % 2 - .5) * step, one * sc + .04 + layer * step, (Math.floor(c / 2) - .5) * step);
          m.rotation.set(i * .7, i * 1.3, 0);
          p.load.add(m);
        }
      });
      p.lbl.setText(ks.map(k => `${coef[k]} ${cfg.species[k].f}`).join(' + '));
    }
    const mL = sideMass(coef, 0), mR = sideMass(coef, 1), same = Math.abs(mL - mR) < 1e-9;
    target = Math.max(-.3, Math.min(.3, (mR - mL) / Math.max(mL, mR) * .9));
    const f = m => (Number.isInteger(m) ? String(m) : m.toFixed(1).replace('.', ','));
    pans.forEach((p, k) => p.mass.setText(`${f(k ? mR : mL)} u`, {color: same ? '#5fd38d' : '#9fb7cf', weight: 700}));
    T.update(coef);
  }
  return {update, rows: T.rows};
}
