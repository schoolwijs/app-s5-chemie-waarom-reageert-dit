'use strict';
/* =====================================================================
   Schermen: links de tekening, rechts (of onder) het paneel met de vraag.
   Ritme van Schoolwijs: eerst zelf antwoorden, dan uitleg, dan zelf op "Volgende".
   ===================================================================== */
const $ = id => document.getElementById(id);
const OK = '<b>Juist.</b> ', NOK = '<b>Niet helemaal.</b> ';

function layout(label) {
  epoch++;
  cleanup3();
  closeOverlay();
  const svg = s('svg', {class: 'viz', viewBox: '0 0 800 500', role: 'img', 'aria-label': label});
  const panel = h('section', {class: 'panel'});
  $('app').replaceChildren(h('main', {class: 'screen'}, svg, panel));
  return {svg, panel};
}

// Kies per tekening de 2D-versie (SVG) of de 3D-versie (three.js). Beide hebben dezelfde API.
const VIZ = {tug: [tugViz, tug3D], redox: [redoxViz, redox3D], mix: [mixViz, mix3D], shell: [shellViz, shell3D], balance: [balanceViz, balance3D]};
function viz(svg, kind, ...args) {
  const [f2, f3] = VIZ[kind];
  if (App.view !== '3d' || !HAS_GL) return f2(svg, ...args);
  const box = h('div', {class: 'viz viz3', role: 'img', 'aria-label': svg.getAttribute('aria-label')});
  svg.replaceWith(box);
  try {
    return f3(box, ...args);
  } catch (e) { // WebGL faalt toch: verder in 2D
    console.warn('3D lukt niet, verder in 2D:', e.message);
    HAS_GL = false;
    cleanup3();
    box.replaceWith(svg);
    return f2(svg, ...args);
  }
}

/* ---------- kop van het paneel: waar ben je, hoe ver, tabel, terug naar de kaart ---------- */
function panelHead(head = {}) {
  const right = h('span', {class: 'head-right'});
  if (head.again) right.append(h('span', {class: 'pill again'}, 'nog eens'));
  if (head.table) right.append(h('button', {class: 'chip-btn', type: 'button', onclick: showTable}, 'Oplosbaarheid'));
  if (head.pos) right.append(h('span', {class: 'pos', 'aria-label': `vraag ${head.pos[0]} van ${head.pos[1]}`}, `${head.pos[0]} / ${head.pos[1]}`));
  if (head.exit) right.append(h('button', {class: 'icon-btn', type: 'button', 'aria-label': 'Terug naar de kaart', title: 'Terug naar de kaart', onclick: head.exit}, '✕'));
  return h('div', {class: 'head'}, h('p', {class: 'crumb'}, head.crumb ?? ''), right);
}

/* ---------- een vraag met antwoordknoppen ---------- */
function questionUI(panel, q) {
  panel.replaceChildren();
  panel.classList.remove('answered');
  panel.scrollTop = 0;
  const opts = h('div', {class: 'options' + (q.oneCol ? ' one' : '')});
  const fb = h('div', {class: 'feedback', role: 'status', 'aria-live': 'polite'});
  const label = () => (typeof q.nextLabel === 'function' ? q.nextLabel() : q.nextLabel ?? 'Volgende');
  const next = h('button', {class: 'btn', hidden: true, onclick: () => q.onNext()}, label());
  const shown = performance.now();
  const buttons = q.options.map((o, i) => {
    const b = h('button', {class: 'opt', 'data-key': i + 1, onclick: () => pick(o, b)},
      h('span', {class: 'key', 'aria-hidden': 'true'}, String(i + 1)), h('span', {html: o.label}));
    opts.append(b);
    return b;
  });
  function pick(o, b) {
    if (opts.dataset.done) return;
    opts.dataset.done = '1';
    opts.classList.add('done');
    panel.classList.add('answered');
    const res = q.feedback(o.value), ok = o.value === q.correct;
    buttons.forEach(x => { x.disabled = true; });
    b.classList.add(ok ? 'right' : 'wrong');
    if (!ok) buttons[q.options.findIndex(x => x.value === q.correct)]?.classList.add('right-answer');
    fb.className = 'feedback ' + (ok ? 'ok' : 'nok');
    fb.innerHTML = (ok ? OK : NOK) + res.html;
    q.onAnswer?.(o.value, ok, res, Math.round(performance.now() - shown));
    next.textContent = label(); // pas nu: een fout antwoord kan de reeks verlengen
    next.hidden = false;
    next.focus({preventScroll: true});
  }
  panel.append(panelHead(q.head), h('h1', {}, q.title), h('p', {class: 'prompt', html: q.prompt}), opts, fb, next);
}

// Een vraagstap van Chemie (step) als antwoordknoppen, met opname voor Schoolwijs.
function askStep(panel, step, R, {onAnswer, last, onNext}) {
  questionUI(panel, {
    head: {...R.head, table: step.table}, title: step.title, prompt: step.prompt, options: step.options, correct: step.correct,
    oneCol: step.oneCol, feedback: step.feedback,
    onAnswer(v, ok, res, ms) {
      R.record(step, {correct: ok, response: step.response ? step.response(v) : strip(step.options.find(o => o.value === v).label), errorType: res.errorType, ms});
      onAnswer?.(v, ok);
    },
    nextLabel: last ? () => R.nextLabel : 'Verder', onNext,
  });
}
// Een eenheid met een of meer stappen na elkaar. act(step, value) speelt de animatie.
function runSteps(panel, steps, R, act) {
  let allOk = true;
  const go = i => askStep(panel, steps[i], R, {
    last: i === steps.length - 1,
    onAnswer: (v, ok) => { if (!ok) allOk = false; act?.(steps[i], v, ok); },
    onNext: () => (i < steps.length - 1 ? go(i + 1) : R.finish(allOk)),
  });
  go(0);
}

/* ---------- de schermen per soort vraag ---------- */
const SCREEN = {
  verdeling(u, steps, R) {
    const el = Chemie.EL[u.sym];
    const {svg, panel} = layout(`Atoom ${el.naam} met ${el.Z} elektronen`);
    const V = viz(svg, 'shell', u.sym, {hidden: true});
    runSteps(panel, steps, R, () => V.reveal());
  },
  ion(u, steps, R) {
    const {svg, panel} = layout(`Schillenmodel van ${Chemie.EL[u.sym].naam}`);
    const V = viz(svg, 'shell', u.sym);
    const P = Chemie.ionPlan(u.sym);
    runSteps(panel, steps, R, () => (P.lose ? V.lose(P.k, P.ion) : V.gain(P.k, P.ion)));
  },
  trekken(u, steps, R) {
    const {svg, panel} = layout(`${u.a} en ${u.b} trekken aan een elektronenpaar`);
    const V = viz(svg, 'tug', u.a, u.b);
    V.wobble();
    const [W] = Chemie.EL[u.a].en >= Chemie.EL[u.b].en ? [u.a] : [u.b];
    runSteps(panel, steps, R, step => {
      if (step.key === 'trekker') V.pull(W);
      else { if (steps.length === 1) V.pull(W); V.settle(Chemie.bondType(u.a, u.b), W); }
    });
  },
  drijfveer(u, steps, R) {
    const sc = Chemie.DRIJF_BY[u.sc];
    const {svg, panel} = layout(`Bekerglas met ${sc.a} en ${sc.b}, ingezoomd op de ionen`);
    const V = viz(svg, 'mix', sc);
    runSteps(panel, steps, R, () => V.react());
  },
  redox(u, steps, R) {
    const sc = Chemie.REDOX_BY[u.sc];
    const {svg, panel} = layout(`${Chemie.EL[sc.metal].naam} in een ${sc.stof}-oplossing, ingezoomd op het oppervlak`);
    const V = viz(svg, 'redox', sc);
    let played = false;
    runSteps(panel, steps, R, () => { if (!played) { played = true; V.react(); } });
  },
  netto(u, steps, R) {
    const sc = Chemie.DRIJF_BY[u.sc], step = steps[0];
    const {svg, panel} = layout('Bekerglas na de reactie, ingezoomd op de ionen');
    const V = viz(svg, 'mix', sc, {instant: true});
    V.react();
    const struck = new Set(), mirrors = [];
    const join = list => list.flatMap((el, k) => (k ? [h('span', {class: 'op'}, '+'), el] : [el]));
    const left = join(step.left.map(([n, f]) => {
      const b = h('button', {class: 'tok', type: 'button', 'aria-pressed': 'false', onclick: () => toggle(f, b)}, `${n > 1 ? `${n} ` : ''}${f}`);
      return b;
    }));
    const right = join(step.right.map(([n, f]) => {
      const m = h('span', {class: 'tok static'}, `${n > 1 ? `${n} ` : ''}${f}`);
      if (step.spect.includes(f)) { m.dataset.ion = f; mirrors.push(m); }
      return m;
    }));
    const fb = h('div', {class: 'feedback', role: 'status', 'aria-live': 'polite'});
    const check = h('button', {class: 'btn', onclick: doCheck}, 'Controleer');
    const next = h('button', {class: 'btn secondary', hidden: true, onclick: () => R.finish(firstOk)}, R.nextLabel);
    const shown = performance.now();
    let first = true, firstOk = false;
    panel.replaceChildren(panelHead({...R.head, table: true}), h('h1', {}, step.title), h('p', {class: 'prompt', html: step.prompt}),
      h('div', {class: 'eqline'}, ...left), h('div', {class: 'eqline'}, h('span', {class: 'op arrow'}, '→'), ...right),
      fb, h('div', {class: 'row'}, check, next));
    function toggle(f, b) {
      const on = !struck.has(f);
      if (on) struck.add(f); else struck.delete(f);
      b.setAttribute('aria-pressed', String(on));
      mirrors.filter(m => m.dataset.ion === f).forEach(m => m.classList.toggle('struck', on));
      V.dim(f, on);
    }
    function doCheck() {
      const r = step.check([...struck]);
      panel.classList.add('answered');
      if (first) {
        first = false; firstOk = r.ok;
        R.record(step, {correct: r.ok, response: [...struck].join(', ') || '(niets geschrapt)', errorType: r.errorType, ms: Math.round(performance.now() - shown)});
        next.textContent = R.nextLabel;
      }
      next.hidden = false;
      fb.className = 'feedback ' + (r.ok ? 'ok' : 'nok');
      fb.innerHTML = (r.ok ? OK : NOK) + r.html;
      if (r.ok) { check.hidden = true; next.className = 'btn'; next.focus({preventScroll: true}); }
    }
  },
  kloppend(u, steps, R) {
    const step = steps[0], eq = step.eq;
    const {svg, panel} = layout('Atomen links en rechts van de pijl, met een telling');
    const coef = eq.species.map(() => 1);
    const V = viz(svg, 'balance', eq);
    V.update(coef);
    const outs = [];
    const stepper = k => {
      const f = eq.species[k].f;
      outs[k] = h('output', {class: 'stp-v'}, '1');
      return h('span', {class: 'stp'},
        h('button', {class: 'stp-b', type: 'button', 'aria-label': `Minder ${f}`, onclick: () => bump(k, -1)}, '−'),
        outs[k],
        h('button', {class: 'stp-b', type: 'button', 'aria-label': `Meer ${f}`, onclick: () => bump(k, 1)}, '+'),
        h('span', {class: 'stp-f'}, f));
    };
    const sideRow = side => {
      const row = h('div', {class: 'eq-side'});
      eq.species.forEach((x, k) => {
        if (x.side !== side) return;
        if (row.childElementCount) row.append(h('span', {class: 'op'}, '+'));
        row.append(stepper(k));
      });
      return row;
    };
    const fb = h('div', {class: 'feedback', role: 'status', 'aria-live': 'polite'});
    const check = h('button', {class: 'btn', onclick: doCheck}, 'Controleer');
    const show = h('button', {class: 'btn secondary', hidden: true, onclick: showSolution}, 'Toon de oplossing');
    const next = h('button', {class: 'btn secondary', hidden: true, onclick: () => R.finish(firstOk)}, R.nextLabel);
    const shown = performance.now();
    let first = true, firstOk = false;
    panel.replaceChildren(panelHead(R.head), h('h1', {}, step.title), h('p', {class: 'prompt', html: step.prompt}),
      h('div', {class: 'eq'}, sideRow(0), h('div', {class: 'eq-arrow'}, '→'), sideRow(1)), fb, h('div', {class: 'row'}, check, show, next));
    function bump(k, d) {
      coef[k] = Math.max(1, Math.min(9, coef[k] + d));
      outs[k].textContent = coef[k];
      V.update(coef);
    }
    function doCheck() {
      const r = step.check(coef);
      panel.classList.add('answered');
      if (first) {
        first = false; firstOk = r.ok;
        R.record(step, {correct: r.ok, response: Chemie.klopEq(eq, coef), errorType: r.errorType, ms: Math.round(performance.now() - shown)});
        next.textContent = R.nextLabel;
      }
      next.hidden = false;
      fb.className = 'feedback ' + (r.ok ? 'ok' : 'nok');
      fb.innerHTML = (r.ok ? OK : NOK) + r.html;
      if (r.ok) { check.hidden = show.hidden = true; next.className = 'btn'; next.focus({preventScroll: true}); } else show.hidden = false;
    }
    async function showSolution() {
      for (let k = 0; k < coef.length; k++) {
        while (coef[k] !== eq.sol[k]) { bump(k, Math.sign(eq.sol[k] - coef[k])); await wait(120); }
      }
      doCheck();
    }
  },
};

/* ---------- uitgewerkte voorbeelden: eerst kijken, dan zelf doen ---------- */
const EXAMPLES = {
  buitenschil: [
    {label: 'Schillenmodel van chloor', viz: svg => viz(svg, 'shell', 'Cl', {hidden: true}), act: V => V.reveal(),
      html: 'Chloor heeft 17 elektronen. De eerste schil is vol met <b>2</b>, de tweede met <b>8</b>. Er blijven er <b>7</b> over voor de buitenschil: <b>2,8,7</b>.'},
    {act: V => V.gain(1, 'Cl⁻'),
      html: 'In de buitenschil ontbreekt er <b>1</b>. 1 opnemen is veel makkelijker dan er 7 afgeven. Cl neemt er dus 1 op en wordt <b>Cl⁻</b> (2,8,8): een volle buitenschil.'},
    {label: 'Schillenmodel van natrium', viz: svg => viz(svg, 'shell', 'Na'), act: V => V.lose(1, 'Na⁺'),
      html: 'Natrium heeft <b>2,8,1</b>. 1 afgeven is makkelijker dan 7 opnemen. Dan is de schil eronder de buitenschil, en die is vol: <b>Na⁺</b> (2,8).<br>Afgeven maakt een ion <b>positief</b>, opnemen maakt het <b>negatief</b>.'},
  ],
  trekken: [
    {label: 'H en Cl trekken aan een elektronenpaar', viz: svg => { const V = viz(svg, 'tug', 'H', 'Cl'); V.wobble(); return V; }, act: V => V.pull('Cl'),
      html: 'H en Cl delen een elektronenpaar. Wie trekt het hardst? Kijk naar de <b>elektronegativiteit</b> (EN): Cl heeft 3,16, H maar 2,20. <b>Cl trekt harder.</b>'},
    {act: V => V.settle('polair', 'Cl'),
      html: 'ΔEN = 3,16 − 2,20 = <b>0,96</b>: tussen 0,4 en 1,7. Het paar ligt dichter bij Cl. Cl wordt een beetje negatief (δ−), H een beetje positief (δ+): een <b>polaire atoombinding</b>.'},
    {label: 'Na en Cl trekken aan een elektronenpaar', viz: svg => viz(svg, 'tug', 'Na', 'Cl'), act: async V => { V.pull('Cl'); await wait(700); V.settle('ion', 'Cl'); },
      html: 'Bij Na en Cl is ΔEN = <b>2,23</b> (vanaf 1,7). Cl pakt het elektron helemaal af: Na⁺ en Cl⁻, een <b>ionbinding</b>.<br>Onder 0,4 wordt het paar eerlijk gedeeld: een <b>apolaire</b> binding.'},
  ],
  drijfveer: [
    {label: 'Bekerglas met NaCl en AgNO₃', viz: svg => viz(svg, 'mix', Chemie.DRIJF_BY.agcl),
      html: 'In het bekerglas zwemmen Na⁺ en Cl⁻. Je giet er zilvernitraat bij: Ag⁺ en NO₃⁻. Wat kan er gebeuren?'},
    {act: V => V.react(),
      html: 'Zoek de <b>nieuwe paren</b>: AgCl en NaNO₃. In de oplosbaarheidstabel zie je dat AgCl <b>slecht oplost</b>. Ag⁺ en Cl⁻ vormen een rooster dat stabieler is dan "opgelost zijn": een wit <b>neerslag</b>. Dat is de drijfveer.'},
    {act: V => { V.dim('Na⁺', true); V.dim('NO₃⁻', true); },
      html: 'Na⁺ en NO₃⁻ doen niet mee: het zijn <b>toeschouwers</b>. Wat overblijft, is de netto-ionenvergelijking: <b>Ag⁺ + Cl⁻ → AgCl↓</b>.<br>Andere drijfveren: <b>water</b> (H₃O⁺ + OH⁻) en een <b>gas</b> (bv. CO₂). Is er geen drijfveer, dan is er geen reactie.'},
  ],
  elektronen: [
    {label: 'Zink in een kopersulfaatoplossing, ingezoomd op het oppervlak', viz: svg => viz(svg, 'redox', Chemie.REDOX_BY['zn-cu']),
      html: 'Een zinkplaatje hangt in een blauwe oplossing met Cu²⁺. Kijk naar de <b>spanningsreeks</b> rechts: Cu²⁺ (+0,34 V) staat hoger dan Zn²⁺ (−0,76 V).'},
    {act: V => V.react(),
      html: 'Hoger in de reeks = harder aan elektronen grijpen. Dus springen er elektronen <b>van Zn naar Cu²⁺</b>. Zn wordt Zn²⁺ en lost op; Cu²⁺ wordt Cu en zet zich af. De blauwe kleur verbleekt.'},
    {html: 'Zn geeft elektronen af: <b>oxidatie</b> (Zn → Zn²⁺ + 2 e⁻). Cu²⁺ neemt ze op: <b>reductie</b> (Cu²⁺ + 2 e⁻ → Cu). Ze gaan altijd samen.<br>Staat het ion <b>lager</b> in de reeks dan het metaal, dan gebeurt er niets.'},
  ],
  boekhouden: [
    {label: 'Methaan en zuurstof op een weegschaal', viz: svg => { const V = viz(svg, 'balance', Chemie.KLOP_BY.ch4); V.update([1, 1, 1, 1]); return V; },
      html: 'Methaan verbrandt: CH₄ + O₂ → CO₂ + H₂O. Tel links en rechts. <b>C</b> klopt al: 1 = 1. H en O nog niet.'},
    {act: V => V.update([1, 1, 1, 2]),
      html: '<b>H</b>: links 4, rechts 2. Zet een <b>2</b> voor H₂O: nu rechts ook 4.'},
    {act: V => V.update([1, 2, 1, 2]),
      html: '<b>O</b>: rechts nu 2 + 2 = 4, links maar 2. Zet een <b>2</b> voor O₂. Alles klopt: <b>CH₄ + 2 O₂ → CO₂ + 2 H₂O</b>.<br>Je verandert enkel de getallen vóór de formules, nooit de formules zelf. Bij ionen tel je ook de lading.'},
  ],
};
function showExample(station, onDone, exit) {
  const S = Chemie.STATION_BY[station], steps = EXAMPLES[station];
  let V = null, svg, panel;
  const render = i => {
    const st = steps[i];
    if (st.viz || !V) { ({svg, panel} = layout(st.label ?? steps[0].label)); V = st.viz ? st.viz(svg) : steps[0].viz(svg); }
    const last = i === steps.length - 1;
    const btn = h('button', {class: 'btn', onclick: () => (last ? onDone() : render(i + 1))}, last ? 'Probeer zelf' : 'Volgende stap');
    panel.replaceChildren(panelHead({crumb: `Station ${S.n} · uitgewerkt voorbeeld`, pos: [i + 1, steps.length], exit}),
      h('h1', {}, S.naam), h('p', {class: 'principle'}, S.principe), h('div', {class: 'prompt', html: st.html}), btn);
    btn.focus({preventScroll: true});
    if (st.act) wait(st.viz ? 600 : 150).then(() => st.act(V));
  };
  render(0);
}

/* ---------- de kaart ---------- */
// De versie, klein in een hoek. Enkel binnen Schoolwijs (zonder Schoolwijs is `version` leeg).
const versionTag = version => (version ? h('span', {class: 'version'}, `Versie ${version}`) : '');

function showMap({stations, onPick, onView, view, version}) {
  const {svg, panel} = layout('Leerpad met vijf stations en een eindproef');
  mapViz(svg, stations, onPick);
  const PILL = {nieuw: 'Nieuw', bezig: 'Bezig', beheerst: 'Beheerst'};
  panel.append(panelHead({crumb: 'Leerpad'}), h('h1', {}, 'Waarom reageert dit?'),
    h('p', {class: 'prompt map-intro'}, 'Chemie is geen natte vingerwerk. Met vijf principes voorspel je zelf welk ion ontstaat, welke binding, en of een reactie doorgaat. Kies een station.'),
    h('ol', {class: 'stations'}, ...stations.map((st, i) => h('li', {}, h('button', {class: 'station-btn' + (st.next ? ' next' : ''), onclick: () => onPick(i)},
      h('span', {class: 'num'}, st.n ? String(st.n) : '★'), h('span', {class: 'lbl'}, st.naam), h('span', {class: `pill ${st.status}`}, PILL[st.status]))))),
    h('div', {class: 'view-row'}, h('span', {class: 'note'}, 'Weergave'),
      h('span', {class: 'seg', role: 'group', 'aria-label': 'Weergave van de tekeningen'}, ...['3d', '2d'].map(md => h('button', {
        type: 'button', 'aria-pressed': String(md === view), disabled: md === '3d' && !HAS_GL,
        title: md === '3d' ? (HAS_GL ? 'Ruimtelijk, draai met je vinger of muis' : 'WebGL is niet beschikbaar') : 'Plat en licht: voor trage toestellen',
        onclick: () => onView(md),
      }, md.toUpperCase()))), versionTag(version)));
}

/* ---------- het einde van een reeks ---------- */
// Breek een naam in regels van ongeveer n tekens (voor SVG-tekst).
function wrapWords(text, n) {
  const out = [];
  for (const w of text.split(' ')) {
    if (out.length && (out.at(-1) + ' ' + w).length <= n) out[out.length - 1] += ' ' + w;
    else out.push(w);
  }
  return out;
}
// onDone (binnen Schoolwijs): de knop Klaar rondt af; daarna toont Schoolwijs zijn resultaatkaart.
// onMap: terug naar de kaart, zonder Schoolwijs meteen, binnen Schoolwijs pas na Klaar. Niet bij een opdracht.
function showEnd({right, count, perStation, milestones, label, onMap, onDone, version}) {
  const {svg, panel} = layout('Resultaat per station');
  const list = Object.entries(perStation);
  svg.append(txt(400, 70, `${right} van de ${count}`, {size: 40, weight: 800, fill: '#ffffff'}),
    txt(400, 100, 'juist bij de eerste poging', {size: 16, fill: PAL.soft}));
  const gapX = Math.min(150, 720 / list.length);
  list.forEach(([key, r], i) => {
    const S = Chemie.STATION_BY[key], x = 400 + (i - (list.length - 1) / 2) * gapX, y = 290, f = r.right / r.total;
    const lines = wrapWords(S.naam, 16);
    const g = s('g', {transform: `translate(${x} ${y})`});
    g.append(s('circle', {r: 52, fill: '#1a1650', stroke: PAL.faint, 'stroke-width': 8}),
      s('circle', {r: 52, fill: 'none', stroke: f >= .8 ? PAL.ok : PAL.gold, 'stroke-width': 8, 'stroke-linecap': 'round',
        'stroke-dasharray': `${(2 * Math.PI * 52 * f).toFixed(1)} 999`, transform: 'rotate(-90)'}),
      stationIcon(S.icon), ...lines.map((l, j) => txt(0, 84 + j * 17, l, {size: 14, weight: 700})),
      txt(0, 88 + lines.length * 17, `${r.right} van ${r.total}`, {size: 13, fill: PAL.soft}));
    svg.append(g);
  });
  const weak = list.filter(([, r]) => r.right / r.total < .8).sort((a, b) => a[1].right / a[1].total - b[1].right / b[1].total)[0];
  const tip = weak ? `Oefen nog eens <b>${Chemie.STATION_BY[weak[0]].naam}</b>: de vragen die fout gingen, komen dan eerst terug.`
    : 'Knap! Alles zit goed. Probeer ook de andere stations, of alles door elkaar.';
  const mapBtn = () => h('button', {class: 'btn', onclick: onMap}, 'Terug naar de kaart');
  const row = h('div', {class: 'end-row'});
  if (onDone) {
    const done = h('button', {class: 'btn', onclick: async () => {
      done.disabled = true;
      await onDone();
      done.replaceWith(...(onMap ? [mapBtn()] : []));
    }}, 'Klaar');
    row.append(done);
  } else if (onMap) row.append(mapBtn());
  row.append(versionTag(version));
  panel.append(panelHead({crumb: label}), h('h1', {}, 'Einde van de reeks'),
    h('p', {class: 'prompt', html: `Je had <b>${right} van de ${count}</b> vragen juist bij de eerste poging. ${tip}`}),
    ...milestones.map(m => h('p', {class: 'milestone'}, h('span', {class: 'medal', 'aria-hidden': 'true'}, '★'), ` Mijlpaal: ${m}`)),
    row);
}

/* ---------- oplosbaarheidstabel (over de app heen) ---------- */
function closeOverlay() { const o = $('overlay'); if (o && !o.hidden) { o.hidden = true; o.replaceChildren(); } }
function showTable() {
  const o = $('overlay');
  const WORD = {g: 'goed oplosbaar', m: 'matig oplosbaar', s: 'slecht oplosbaar: neerslag', '–': 'bestaat niet of reageert anders'};
  const close = h('button', {class: 'icon-btn', type: 'button', 'aria-label': 'Sluit de tabel', onclick: closeOverlay}, '✕');
  const table = h('table', {class: 'sol'},
    h('thead', {}, h('tr', {}, h('th', {scope: 'col'}, ''), ...Chemie.AN.map(a => h('th', {scope: 'col'}, a)))),
    h('tbody', {}, ...Chemie.KAT.map(k => h('tr', {}, h('th', {scope: 'row'}, k),
      ...Chemie.AN.map(a => { const v = Chemie.oplosbaar(k, a); return h('td', {class: `c-${v === '–' ? 'x' : v}`, title: `${Chemie.salt(k, a)}: ${WORD[v]}`}, v); })))));
  o.replaceChildren(h('div', {class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Oplosbaarheidstabel'},
    h('div', {class: 'head'}, h('h2', {}, 'Oplosbaarheid in water'), close), table,
    h('p', {class: 'note'}, h('b', {}, 'g'), ' goed  ', h('b', {}, 'm'), ' matig  ', h('b', {class: 's'}, 's'), ' slecht: er vormt een neerslag  ', h('b', {}, '–'), ' bestaat niet of reageert anders')));
  o.hidden = false;
  close.focus();
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeOverlay();
  if (e.target.closest?.('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^[1-9]$/.test(e.key) && $('overlay').hidden) {
    const b = document.querySelector(`.opt[data-key="${e.key}"]:not(:disabled)`);
    if (b) { e.preventDefault(); b.click(); }
  }
});
$('overlay')?.addEventListener('click', e => { if (e.target.id === 'overlay') closeOverlay(); });

/* ---------- korte melding (mijlpaal) ---------- */
function toast(text) {
  const t = h('div', {class: 'toast', role: 'status'}, h('span', {class: 'medal', 'aria-hidden': 'true'}, '★'), ` ${text}`);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3800);
}
