'use strict';
/* =====================================================================
   Chemie: elementen, deeltjes, reacties en de vragen erover.
   Geen DOM: de tests laden dit bestand ook in Node (test/chemie.test.mjs).
   Teksten met <b> zijn HTML voor het paneel.
   ===================================================================== */
const Chemie = (() => {
  /* ---------- hulpjes ---------- */
  const SUBS = '₀₁₂₃₄₅₆₇₈₉', SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const sub = n => (n === 1 ? '' : [...String(n)].map(d => SUBS[d]).join(''));
  const sup = n => [...String(n)].map(d => SUPS[d]).join('');
  const ionOf = (base, q) => base + (Math.abs(q) === 1 ? '' : sup(Math.abs(q))) + (q > 0 ? '⁺' : '⁻');
  function chargeOf(f) {
    const m = f.match(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])$/);
    if (!m) return 0;
    const n = m[1] ? Number([...m[1]].map(c => SUPS.indexOf(c)).join('')) : 1;
    return m[2] === '⁺' ? n : -n;
  }
  const baseOf = f => f.replace(/[↓↑]/g, '').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻]$/, '');
  const fmt = (n, d = 2) => n.toFixed(d).replace('.', ',').replace('-', '−');
  const volt = E => (E > 0 ? '+' : E < 0 ? '−' : '') + fmt(Math.abs(E)) + ' V';
  const signed = q => (q > 0 ? `+${q}` : q < 0 ? `−${-q}` : '0');
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
  const lcm = (a, b) => a / gcd(a, b) * b;
  const co = n => (n === 1 ? '' : `${n} `);
  const eqStr = (l, r) => `${l.map(([n, f]) => co(n) + f).join(' + ')} → ${r.map(([n, f]) => co(n) + f).join(' + ')}`;
  const nE = n => `${n} ${n === 1 ? 'elektron' : 'elektronen'}`;
  const eN = n => (n === 1 ? 'e⁻' : `${n} e⁻`);
  const listNl = a => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} en ${a.at(-1)}`);
  const cap = t => t[0].toUpperCase() + t.slice(1);
  function shuffle(a, rnd = Math.random) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* ---------- elementen ----------
     Z, naam, elektronegativiteit (Pauling), atoommassa (u), kleur,
     r = straal in een molecule (3D, ruimtevullend), ra = straal van het atoom in het schillenmodel. */
  const EL = {
    H: {Z: 1, naam: 'waterstof', en: 2.20, m: 1.008, color: '#f2f4fb', r: .30, ra: .50},
    Li: {Z: 3, naam: 'lithium', en: 0.98, m: 6.94, color: '#f0a8ff', r: .55, ra: .95, metal: true},
    C: {Z: 6, naam: 'koolstof', en: 2.55, m: 12.01, color: '#4e5878', r: .46, ra: .72},
    N: {Z: 7, naam: 'stikstof', en: 3.04, m: 14.01, color: '#5f7dff', r: .44, ra: .70},
    O: {Z: 8, naam: 'zuurstof', en: 3.44, m: 16.00, color: '#ff5d66', r: .42, ra: .68},
    F: {Z: 9, naam: 'fluor', en: 3.98, m: 19.00, color: '#b4ee6a', r: .40, ra: .62},
    Na: {Z: 11, naam: 'natrium', en: 0.93, m: 22.99, color: '#a07eff', r: .50, ra: 1.00, metal: true},
    Mg: {Z: 12, naam: 'magnesium', en: 1.31, m: 24.31, color: '#2fd6bd', r: .50, ra: .90, metal: true},
    Al: {Z: 13, naam: 'aluminium', en: 1.61, m: 26.98, color: '#c8cfe4', r: .46, ra: .85, metal: true},
    S: {Z: 16, naam: 'zwavel', en: 2.58, m: 32.06, color: '#ffc43d', r: .52, ra: .82},
    Cl: {Z: 17, naam: 'chloor', en: 3.16, m: 35.45, color: '#35d69b', r: .60, ra: .80},
    K: {Z: 19, naam: 'kalium', en: 0.82, m: 39.10, color: '#ff7cc4', r: .56, ra: 1.12, metal: true},
    Ca: {Z: 20, naam: 'calcium', en: 1.00, m: 40.08, color: '#70e6f6', r: .54, ra: 1.05, metal: true},
    Fe: {Z: 26, naam: 'ijzer', en: 1.83, m: 55.85, color: '#e8763f', r: .44, metal: true},
    Cu: {Z: 29, naam: 'koper', en: 1.90, m: 63.55, color: '#e89660', r: .44, metal: true},
    Zn: {Z: 30, naam: 'zink', en: 1.65, m: 65.38, color: '#98a7c9', r: .44, metal: true},
    Ag: {Z: 47, naam: 'zilver', en: 1.93, m: 107.87, color: '#dfe4f0', r: .50, metal: true},
    I: {Z: 53, naam: 'jood', en: 2.66, m: 126.90, color: '#b56cff', r: .70},
    Ba: {Z: 56, naam: 'barium', en: 0.89, m: 137.33, color: '#ffb978', r: .60, metal: true},
    Pb: {Z: 82, naam: 'lood', en: 2.33, m: 207.2, color: '#8f8cc4', r: .58, metal: true},
  };
  // Schillenmodel (Bohr) zoals in de klas: 2, 8, 8, 2.
  const shellsOf = Z => { const out = []; let left = Z; for (const c of [2, 8, 8, 2]) { if (left <= 0) break; out.push(Math.min(c, left)); left -= c; } return out; };
  for (const e of Object.values(EL)) if (e.Z <= 20) { e.shells = shellsOf(e.Z); e.neutrons = Math.round(e.m) - e.Z; }
  const cfgStr = sh => sh.join(',');

  /* ---------- deeltjes: vorm in 3D (ook gebruikt voor de 2D-tekening) ---------- */
  const cos = a => Math.cos(a * Math.PI / 180), sin = a => Math.sin(a * Math.PI / 180);
  const TET = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(v => v.map(c => c / Math.sqrt(3)));
  const TRI = [90, 210, 330].map(a => [cos(a), sin(a), 0]);
  const at = (el, [x, y, z], d, r) => [el, x * d, y * d, z * d, r];
  const pyr = (d, y) => [90, 210, 330].map(a => ['H', d * cos(a), y, d * sin(a)]);
  const methyl = (cx, dir, rot) => [0, 120, 240].map(a => ['H', cx + dir * .18, .52 * cos(a + rot), .52 * sin(a + rot)]);
  const MOL = {
    'H₂': [['H', .21, 0, 0], ['H', -.21, 0, 0]],
    'O₂': [['O', .3, 0, 0], ['O', -.3, 0, 0]],
    'N₂': [['N', .3, 0, 0], ['N', -.3, 0, 0]],
    'Cl₂': [['Cl', .45, 0, 0], ['Cl', -.45, 0, 0]],
    'HCl': [['Cl', -.14, 0, 0], ['H', .52, 0, 0]],
    'H₂O': [['O', 0, .08, 0], ['H', .48, -.3, 0], ['H', -.48, -.3, 0]],
    'H₂O₂': [['O', .3, .04, 0], ['O', -.3, -.04, 0], ['H', .56, .44, .22], ['H', -.56, -.44, .22]],
    'OH⁻': [['O', 0, 0, 0], ['H', .5, .22, 0]],
    'H₃O⁺': [['O', 0, .1, 0], ...pyr(.5, -.2)],
    'NH₃': [['N', 0, .1, 0], ...pyr(.5, -.22)],
    'NH₄⁺': [['N', 0, 0, 0], ...TET.map(v => at('H', v, .55))],
    'CH₄': [['C', 0, 0, 0], ...TET.map(v => at('H', v, .55))],
    'CO₂': [['C', 0, 0, 0], ['O', .62, 0, 0], ['O', -.62, 0, 0]],
    'C₂H₆': [['C', .38, 0, 0], ['C', -.38, 0, 0], ...methyl(.38, 1, 0), ...methyl(-.38, -1, 60)],
    'C₃H₈': [['C', -.66, -.18, 0], ['C', 0, .22, 0], ['C', .66, -.18, 0],
      ['H', -1.16, .02, 0], ['H', -.72, -.5, .44], ['H', -.72, -.5, -.44], ['H', 0, .55, .44], ['H', 0, .55, -.44],
      ['H', 1.16, .02, 0], ['H', .72, -.5, .44], ['H', .72, -.5, -.44]],
    'NO₃⁻': [['N', 0, 0, 0, .32], ...TRI.map(v => at('O', v, .48, .33))],
    'CO₃²⁻': [['C', 0, 0, 0, .33], ...TRI.map(v => at('O', v, .5, .33))],
    'SO₄²⁻': [['S', 0, 0, 0, .38], ...TET.map(v => at('O', v, .52, .32))],
    // ionverbindingen: één formule-eenheid, ionen tegen elkaar
    'NaCl': [['Na', -.49, 0, 0, .36], ['Cl', .49, 0, 0, .62]],
    'MgO': [['Mg', -.42, 0, 0, .3], ['O', .42, 0, 0, .54]],
    'Fe₂O₃': [['Fe', 0, .5, 0, .3], ['Fe', 0, -.5, 0, .3], ...TRI.map(v => at('O', [v[0], 0, v[1]], .52, .42))],
    'Al₂O₃': [['Al', 0, .48, 0, .27], ['Al', 0, -.48, 0, .27], ...TRI.map(v => at('O', [v[0], 0, v[1]], .5, .42))],
  };
  // Ionen van één atoom: kleiner (positief) of groter (negatief) dan het atoom.
  const ION_R = {
    'Li⁺': .3, 'Na⁺': .36, 'K⁺': .46, 'Ag⁺': .42, 'Mg²⁺': .3, 'Ca²⁺': .38, 'Ba²⁺': .46, 'Pb²⁺': .44, 'Cu²⁺': .32, 'Zn²⁺': .32,
    'Fe²⁺': .33, 'Fe³⁺': .3, 'Al³⁺': .27, 'F⁻': .5, 'Cl⁻': .62, 'I⁻': .78, 'O²⁻': .54, 'S²⁻': .66, 'N³⁻': .6,
  };
  // Ionen met een eigen kleur in water (de oplossing is gekleurd).
  const ION_COLOR = {'Cu²⁺': '#3f9dff', 'Fe²⁺': '#9be35a', 'Fe³⁺': '#ffad2b'};

  function countAtoms(f) {
    const s = baseOf(f).replace(/[₀-₉]/g, c => SUBS.indexOf(c));
    let i = 0;
    const group = () => {
      const out = {};
      while (i < s.length && s[i] !== ')') {
        let part;
        if (s[i] === '(') { i++; part = group(); i++; } else {
          const m = s.slice(i).match(/^[A-Z][a-z]?/);
          if (!m) throw new Error(`onbekende formule ${f}`);
          i += m[0].length;
          part = {[m[0]]: 1};
        }
        const n = s.slice(i).match(/^\d+/);
        if (n) i += n[0].length;
        for (const [el, c] of Object.entries(part)) out[el] = (out[el] ?? 0) + c * (n ? +n[0] : 1);
      }
      return out;
    };
    return group();
  }
  const massOf = f => Object.entries(countAtoms(f)).reduce((m, [el, n]) => m + EL[el].m * n, 0);
  // Onbekende formule: leg de atomen in een bolletje (vangnet, zodat er altijd iets te zien is).
  function packed(f) {
    const list = Object.entries(countAtoms(f)).flatMap(([el, n]) => Array(n).fill(el));
    const n = list.length, R = n === 1 ? 0 : .3 * Math.cbrt(n) + .2;
    return list.map((el, k) => {
      const y = n === 1 ? 0 : 1 - 2 * (k + .5) / n, rr = Math.sqrt(1 - y * y), a = k * 2.39996;
      return [el, R * rr * Math.cos(a), R * y, R * rr * Math.sin(a), EL[el].r];
    });
  }
  // De vorm van een deeltje: atomen [el, x, y, z, r], plus kleur (enkel ionen) en of het een metaal is.
  function spec(f) {
    if (MOL[f]) return {atoms: MOL[f].map(([el, x, y, z, r]) => [el, x, y, z, r ?? EL[el].r])};
    const b = baseOf(f), q = chargeOf(f);
    if (EL[b] && q) return {atoms: [[b, 0, 0, 0, ION_R[f] ?? EL[b].r * .8]], color: ION_COLOR[f]};
    if (EL[b]) return {atoms: [[b, 0, 0, 0, EL[b].r * (EL[b].metal ? .72 : 1)]], metal: !!EL[b].metal};
    return {atoms: packed(f)};
  }
  // Eén kleur per deeltje (2D-bolletjes): eigen kleur, of de kleur van het centrale atoom.
  const colorOf = f => { const s = spec(f); return s.color ?? EL[s.atoms[0][0]].color; };

  /* ---------- stoffen in oplossing en oplosbaarheid ---------- */
  const OPL = { // formule: [naam, ionen per formule-eenheid]
    NaCl: ['natriumchloride', [['Na⁺', 1], ['Cl⁻', 1]]],
    KCl: ['kaliumchloride', [['K⁺', 1], ['Cl⁻', 1]]],
    'AgNO₃': ['zilvernitraat', [['Ag⁺', 1], ['NO₃⁻', 1]]],
    'KNO₃': ['kaliumnitraat', [['K⁺', 1], ['NO₃⁻', 1]]],
    'NaNO₃': ['natriumnitraat', [['Na⁺', 1], ['NO₃⁻', 1]]],
    'BaCl₂': ['bariumchloride', [['Ba²⁺', 1], ['Cl⁻', 2]]],
    'Na₂SO₄': ['natriumsulfaat', [['Na⁺', 2], ['SO₄²⁻', 1]]],
    'Pb(NO₃)₂': ['loodnitraat', [['Pb²⁺', 1], ['NO₃⁻', 2]]],
    KI: ['kaliumjodide', [['K⁺', 1], ['I⁻', 1]]],
    'CuSO₄': ['kopersulfaat', [['Cu²⁺', 1], ['SO₄²⁻', 1]]],
    'CuCl₂': ['koperchloride', [['Cu²⁺', 1], ['Cl⁻', 2]]],
    'ZnSO₄': ['zinksulfaat', [['Zn²⁺', 1], ['SO₄²⁻', 1]]],
    'MgSO₄': ['magnesiumsulfaat', [['Mg²⁺', 1], ['SO₄²⁻', 1]]],
    NaOH: ['natriumhydroxide', [['Na⁺', 1], ['OH⁻', 1]]],
    KOH: ['kaliumhydroxide', [['K⁺', 1], ['OH⁻', 1]]],
    'FeCl₃': ['ijzer(III)chloride', [['Fe³⁺', 1], ['Cl⁻', 3]]],
    'CaCl₂': ['calciumchloride', [['Ca²⁺', 1], ['Cl⁻', 2]]],
    'Na₂CO₃': ['natriumcarbonaat', [['Na⁺', 2], ['CO₃²⁻', 1]]],
    'K₂CO₃': ['kaliumcarbonaat', [['K⁺', 2], ['CO₃²⁻', 1]]],
    HCl: ['zoutzuur', [['H₃O⁺', 1], ['Cl⁻', 1]]],
    'HNO₃': ['salpeterzuur', [['H₃O⁺', 1], ['NO₃⁻', 1]]],
    'H₂SO₄': ['zwavelzuur', [['H₃O⁺', 2], ['SO₄²⁻', 1]]],
    'NH₄Cl': ['ammoniumchloride', [['NH₄⁺', 1], ['Cl⁻', 1]]],
    'NH₄NO₃': ['ammoniumnitraat', [['NH₄⁺', 1], ['NO₃⁻', 1]]],
  };
  const isAcid = f => OPL[f][1].some(([i]) => i === 'H₃O⁺');
  const solText = f => (isAcid(f) ? `${OPL[f][0]} (${f})` : `${OPL[f][0]}oplossing (${f})`);
  // Oplosbaarheidstabel: g = goed oplosbaar, m = matig, s = slecht (neerslag), – = bestaat niet of reageert anders.
  const KAT = ['Na⁺', 'K⁺', 'NH₄⁺', 'Ag⁺', 'Ba²⁺', 'Ca²⁺', 'Mg²⁺', 'Zn²⁺', 'Cu²⁺', 'Fe³⁺', 'Pb²⁺'];
  const AN = ['NO₃⁻', 'Cl⁻', 'I⁻', 'SO₄²⁻', 'CO₃²⁻', 'OH⁻'];
  const SOL_RIJ = ['gggggg', 'gggggg', 'ggggg–', 'gssmss', 'gggssg', 'gggmsm', 'ggggss', 'ggggss', 'gg–gss', 'gg–g–s', 'gmssss'];
  const oplosbaar = (k, a) => SOL_RIJ[KAT.indexOf(k)]?.[AN.indexOf(a)];
  const OPL_WOORD = {g: 'goed oplosbaar', m: 'matig oplosbaar', s: 'slecht oplosbaar'};
  function salt(k, a) {
    const qk = chargeOf(k), qa = -chargeOf(a), L = lcm(qk, qa);
    const part = (b, n) => (n === 1 ? b : /[A-Z].*[A-Z]|[₀-₉]/.test(b) ? `(${b})${sub(n)}` : b + sub(n));
    return part(baseOf(k), L / qk) + part(baseOf(a), L / qa);
  }
  const NEERSLAG = { // kleur van het neerslag
    AgCl: ['wit', '#f3f5fb'], 'BaSO₄': ['wit', '#f3f5fb'], 'CaCO₃': ['wit', '#f3f5fb'], 'Mg(OH)₂': ['wit', '#f3f5fb'],
    'PbI₂': ['geel', '#ffe04a'], 'Cu(OH)₂': ['lichtblauw', '#7fc2ff'], 'Fe(OH)₃': ['roestbruin', '#c8612a'],
  };

  /* ---------- drijfveer: reageren twee oplossingen? ---------- */
  function analyse(a, b) { // a staat in het bekerglas, b wordt erbij gegoten
    const ia = OPL[a][1].map(x => x[0]), ib = OPL[b][1].map(x => x[0]);
    const cross = (x, y) => (ia.includes(x) && ib.includes(y)) || (ib.includes(x) && ia.includes(y));
    const out = [];
    if (cross('H₃O⁺', 'OH⁻')) out.push({type: 'water', net: {l: [[1, 'H₃O⁺'], [1, 'OH⁻']], r: [[2, 'H₂O']]}});
    if (cross('H₃O⁺', 'CO₃²⁻')) out.push({type: 'gas', gas: 'CO₂', net: {l: [[1, 'CO₃²⁻'], [2, 'H₃O⁺']], r: [[1, 'CO₂↑'], [3, 'H₂O']]}});
    if (cross('NH₄⁺', 'OH⁻')) out.push({type: 'gas', gas: 'NH₃', net: {l: [[1, 'NH₄⁺'], [1, 'OH⁻']], r: [[1, 'NH₃↑'], [1, 'H₂O']]}});
    for (const p of nieuweParen(a, b)) {
      if (p.opl !== 's') continue;
      const qk = chargeOf(p.kat), qa = -chargeOf(p.an), L = lcm(qk, qa);
      out.push({type: 'neerslag', kat: p.kat, an: p.an, product: p.salt, net: {l: [[L / qk, p.kat], [L / qa, p.an]], r: [[1, `${p.salt}↓`]]}});
    }
    return out;
  }
  // Nieuwe paren: een positief ion uit de ene oplossing met een negatief ion uit de andere.
  function nieuweParen(a, b) {
    const out = [];
    for (const [P, Q] of [[a, b], [b, a]]) {
      for (const [k] of OPL[P][1]) for (const [n] of OPL[Q][1]) {
        if (chargeOf(k) > 0 && chargeOf(n) < 0 && KAT.includes(k)) out.push({kat: k, an: n, salt: salt(k, n), opl: oplosbaar(k, n)});
      }
    }
    return out;
  }
  function drijfScenario([id, a, b, n, level]) {
    const found = analyse(a, b), d = found[0] ?? {type: 'geen'};
    const ions = [...OPL[a][1].map(([f, k]) => [f, k * n[0], 0]), ...OPL[b][1].map(([f, k]) => [f, k * n[1], 1])];
    const reag = d.net ? d.net.l.map(x => x[1]) : [];
    return {id, a, b, n, level, ...d, found, ions, spect: ions.map(x => x[0]).filter(f => !reag.includes(f)),
      kleur: d.product ? NEERSLAG[d.product] : null, eq: d.net ? eqStr(d.net.l, d.net.r) : 'Geen drijfveer: alle ionen blijven zwemmen'};
  }
  const DRIJF = [
    ['agcl', 'NaCl', 'AgNO₃', [5, 5], 1], ['water', 'NaOH', 'HCl', [5, 5], 1], ['co2', 'Na₂CO₃', 'HCl', [3, 6], 1], ['geen', 'NaCl', 'KNO₃', [5, 5], 1],
    ['baso4', 'Na₂SO₄', 'BaCl₂', [3, 3], 2], ['cuoh2', 'CuSO₄', 'NaOH', [3, 6], 2], ['water-k', 'KOH', 'HNO₃', [5, 5], 2],
    ['co2-k', 'K₂CO₃', 'HNO₃', [3, 6], 2], ['geen-k', 'KCl', 'NaNO₃', [5, 5], 2],
    ['pbi2', 'Pb(NO₃)₂', 'KI', [3, 6], 3], ['caco3', 'CaCl₂', 'Na₂CO₃', [3, 3], 3], ['nh3', 'NH₄Cl', 'NaOH', [5, 5], 3],
    ['feoh3', 'FeCl₃', 'NaOH', [2, 6], 3], ['water-s', 'H₂SO₄', 'KOH', [3, 6], 3], ['geen-mg', 'MgSO₄', 'KCl', [4, 4], 3],
    ['geen-nh4', 'NH₄NO₃', 'NaCl', [5, 5], 3],
  ].map(drijfScenario);
  const DRIJF_BY = Object.fromEntries(DRIJF.map(s => [s.id, s]));

  // Volledige ionenvergelijking met de toeschouwers, voor "Wie doet er niet mee?".
  function volledig(sc) {
    const units = [sc.a, sc.b].map(stof => {
      const ions = OPL[stof][1], hit = sc.net.l.find(([, f]) => ions.some(x => x[0] === f));
      return hit[0] / ions.find(x => x[0] === hit[1])[1];
    });
    let k = 1;
    while (!units.every(u => Math.abs(u * k - Math.round(u * k)) < 1e-9)) k++;
    const u = units.map(x => Math.round(x * k));
    const left = [...OPL[sc.a][1].map(([f, c]) => [c * u[0], f]), ...OPL[sc.b][1].map(([f, c]) => [c * u[1], f])];
    const right = [...sc.net.r.map(([c, f]) => [c * k, f]), ...left.filter(([, f]) => sc.spect.includes(f))];
    return {left, right, k};
  }
  // Waar zit een reagerend ion na de reactie?
  const waarIn = (sc, ion) => (sc.type === 'neerslag' ? sc.product : sc.gas === 'CO₂' && ion === 'CO₃²⁻' ? 'CO₂' : sc.gas === 'NH₃' && ion === 'NH₄⁺' ? 'NH₃' : 'H₂O');

  function waarom(sc) {
    const sp = `${listNl(sc.spect)} blijven gewoon zwemmen.`;
    if (sc.type === 'neerslag') {
      return `${sc.kat} en ${sc.an} komen elkaar nu voor het eerst tegen. Samen vormen ze <b>${sc.product}</b>, en dat lost slecht op (zie de tabel). Het zakt als een ${sc.kleur[0]} <b>neerslag</b> naar de bodem. ${sp}`;
    }
    if (sc.type === 'water') return `H₃O⁺ geeft een proton (H⁺) door aan OH⁻. Zo ontstaat <b>water</b>, een heel stabiele molecule. De beker wordt warm. ${sp}`;
    if (sc.gas === 'CO₂') return `H₃O⁺ geeft protonen aan CO₃²⁻. Het H₂CO₃ dat zo ontstaat, valt uiteen in water en <b>CO₂-gas</b>. Dat gas ontsnapt en komt niet terug: daarom bruist het. ${sp}`;
    if (sc.gas === 'NH₃') return `OH⁻ pakt een proton van NH₄⁺. Er ontstaat water en <b>NH₃-gas</b> (ammoniak). Dat ontsnapt: je ruikt het. ${sp}`;
    const P = nieuweParen(sc.a, sc.b);
    return `Zoek de nieuwe paren: ${listNl(P.map(p => `${p.salt} (${OPL_WOORD[p.opl]})`))}. Er vormt dus geen neerslag. Er is ook geen zuur dat met een base water vormt, en niets dat een gas vormt. <b>Geen drijfveer, geen reactie</b>: alle ionen blijven zwemmen.`;
  }
  const DRIJF_OPTIES = [
    {value: 'neerslag', label: 'Er vormt een <b>neerslag</b>'},
    {value: 'water', label: 'Er vormt <b>water</b>'},
    {value: 'gas', label: 'Er ontsnapt een <b>gas</b>'},
    {value: 'geen', label: '<b>Geen reactie</b>'},
  ];
  const DRIJF_WOORD = {neerslag: 'een neerslag', water: 'water', gas: 'een gas', geen: 'geen reactie'};
  const DRIJF_NIET = {neerslag: 'Geen neerslag', water: 'Geen water', gas: 'Geen gas'};

  /* ---------- redox: de spanningsreeks ---------- */
  const REEKS = [ // koppel oxidator/reductor met standaardpotentiaal E° (V)
    {ox: 'Mg²⁺', red: 'Mg', E: -2.37}, {ox: 'Al³⁺', red: 'Al', E: -1.66}, {ox: 'Zn²⁺', red: 'Zn', E: -0.76},
    {ox: 'Fe²⁺', red: 'Fe', E: -0.44}, {ox: 'H₃O⁺', red: 'H₂', E: 0}, {ox: 'Cu²⁺', red: 'Cu', E: 0.34}, {ox: 'Ag⁺', red: 'Ag', E: 0.80},
  ];
  const koppel = x => REEKS.find(k => k.ox === x || k.red === x);
  const ePer = ox => chargeOf(ox); // elektronen die één deeltje opneemt (H₃O⁺: 1)
  const halfOx = M => { const k = koppel(M); return `${M} → ${k.ox} + ${eN(ePer(k.ox))}`; };
  const halfOxFout = M => { const k = koppel(M); return `${M} + ${eN(ePer(k.ox))} → ${k.ox}`; };
  const halfRed = ox => (ox === 'H₃O⁺' ? '2 H₃O⁺ + 2 e⁻ → H₂ + 2 H₂O' : `${ox} + ${eN(ePer(ox))} → ${koppel(ox).red}`);
  const halfRedOm = ox => (ox === 'H₃O⁺' ? 'H₂ + 2 H₂O → 2 H₃O⁺ + 2 e⁻' : `${koppel(ox).red} → ${ox} + ${eN(ePer(ox))}`);
  function redoxScenario([id, metal, stof, level, vraag]) {
    const [ion, anion] = OPL[stof][1].map(x => x[0]);
    const km = koppel(metal), ki = koppel(ion), Mion = km.ox;
    const zM = ePer(Mion), zN = ePer(ion), L = lcm(zM, zN), a = L / zM, b = L / zN;
    const reacts = ki.E > km.E;
    const right = ion === 'H₃O⁺' ? [[a, Mion], [b / 2, 'H₂'], [b, 'H₂O']] : [[a, Mion], [b, ki.red]];
    return {id, metal, stof, level, vraag, ion, anion, Mion, reacts, Em: km.E, Ei: ki.E, a, b, zM, zN,
      eq: reacts ? eqStr([[a, metal], [b, ion]], right) : `${metal} + ${ion}: geen reactie`};
  }
  const REDOX = [
    ['zn-cu', 'Zn', 'CuSO₄', 1], ['cu-zn', 'Cu', 'ZnSO₄', 1], ['fe-cu', 'Fe', 'CuSO₄', 1], ['ag-cu', 'Ag', 'CuSO₄', 1],
    ['cu-ag', 'Cu', 'AgNO₃', 2, 'oxidatie'], ['mg-h', 'Mg', 'HCl', 2, 'reductie'], ['cu-h', 'Cu', 'HCl', 2], ['zn-h', 'Zn', 'HCl', 2, 'oxidatie'],
    ['fe-cu2', 'Fe', 'CuCl₂', 2, 'reductie'],
    ['al-cu', 'Al', 'CuCl₂', 3], ['zn-ag', 'Zn', 'AgNO₃', 3], ['mg-zn', 'Mg', 'ZnSO₄', 3], ['zn-mg', 'Zn', 'MgSO₄', 3], ['fe-h', 'Fe', 'HCl', 3],
  ].map(redoxScenario);
  const REDOX_BY = Object.fromEntries(REDOX.map(s => [s.id, s]));
  // Wat je in het bekerglas ziet.
  function zie(sc) {
    if (!sc.reacts) return '';
    const red = koppel(sc.ion).red;
    const a = sc.ion === 'H₃O⁺' ? 'er borrelen gasbelletjes op het metaal (waterstofgas)'
      : red === 'Cu' ? 'het metaal wordt bruin van het koper' : red === 'Ag' ? 'er groeien grijze zilverkristallen op het metaal' : null;
    const b = sc.ion === 'Cu²⁺' ? 'de blauwe kleur verbleekt' : sc.Mion === 'Cu²⁺' ? 'de oplossing kleurt blauw'
      : sc.Mion === 'Fe²⁺' ? 'de oplossing kleurt lichtgroen' : null;
    return ` Kijk: ${[a, b].filter(Boolean).join(' en ')}.`;
  }

  /* ---------- kloppend maken ---------- */
  const KLOP = [
    ['h2o', ['H₂', 'O₂'], ['H₂O'], [2, 1, 2], 1, 'Waterstofgas verbrandt tot water.', 'Begin bij O: links zitten er 2 O-atomen in O₂. Hoeveel H₂O heb je dan rechts nodig? Tel daarna de H-atomen.'],
    ['nacl', ['Na', 'Cl₂'], ['NaCl'], [2, 1, 2], 1, 'Natrium reageert met chloorgas tot keukenzout.', 'Cl₂ brengt 2 Cl-atomen mee. Dan heb je rechts 2 NaCl nodig, en dus links ook 2 Na.'],
    ['mgo', ['Mg', 'O₂'], ['MgO'], [2, 1, 2], 1, 'Magnesium verbrandt met een fel wit licht.', 'O₂ brengt 2 O-atomen mee. Dan heb je rechts 2 MgO nodig, en dus links ook 2 Mg.'],
    ['hcl', ['H₂', 'Cl₂'], ['HCl'], [1, 1, 2], 1, 'Waterstofgas en chloorgas vormen waterstofchloride.', 'Links zijn er 2 H en 2 Cl. Hoeveel HCl heb je rechts nodig?'],
    ['nh3', ['N₂', 'H₂'], ['NH₃'], [1, 3, 2], 2, 'Stikstof en waterstof vormen ammoniak.', 'N₂ brengt 2 N mee: dus 2 NH₃. Die bevatten samen 6 H-atomen.'],
    ['ch4', ['CH₄', 'O₂'], ['CO₂', 'H₂O'], [1, 2, 1, 2], 2, 'Methaan (aardgas) verbrandt in zuurstof.', 'Begin met C, dan H: 4 H links betekent 2 H₂O rechts. Tel daarna de O-atomen rechts.'],
    ['h2o2', ['H₂O₂'], ['H₂O', 'O₂'], [2, 2, 1], 2, 'Waterstofperoxide valt uiteen in water en zuurstof.', 'Elke H₂O₂ geeft één H₂O. Probeer met 2 H₂O₂ en tel de O-atomen.'],
    ['al2o3', ['Al', 'O₂'], ['Al₂O₃'], [4, 3, 2], 2, 'Aluminium vormt een beschermend oxidelaagje.', 'O staat links per 2 (O₂) en rechts per 3 (Al₂O₃). Het kleinste getal waar 2 én 3 in passen, is 6.'],
    ['fe2o3', ['Fe', 'O₂'], ['Fe₂O₃'], [4, 3, 2], 2, 'IJzer roest.', 'O staat links per 2 (O₂) en rechts per 3 (Fe₂O₃). Het kleinste getal waar 2 én 3 in passen, is 6.'],
    ['c3h8', ['C₃H₈', 'O₂'], ['CO₂', 'H₂O'], [1, 5, 3, 4], 3, 'Propaan (in een gasfles) verbrandt.', 'Eerst C (3 CO₂), dan H (8 H → 4 H₂O). Tel dan de O-atomen rechts en verdeel ze over O₂.'],
    ['c2h6', ['C₂H₆', 'O₂'], ['CO₂', 'H₂O'], [2, 7, 4, 6], 3, 'Ethaan verbrandt.', 'Met 1 C₂H₆ kom je rechts op 7 O-atomen: een oneven aantal. Begin daarom met 2 C₂H₆.'],
    ['al-cu', ['Al', 'Cu²⁺'], ['Al³⁺', 'Cu'], [2, 3, 2, 3], 3, 'Aluminium in een koperoplossing.', 'Al geeft 3 e⁻ af, Cu²⁺ neemt er 2 op. Zoek het kleinste getal waar 3 én 2 in passen.'],
    ['cu-ag', ['Cu', 'Ag⁺'], ['Cu²⁺', 'Ag'], [1, 2, 1, 2], 3, 'Koper in een zilvernitraatoplossing.', 'Cu geeft 2 e⁻ af, Ag⁺ neemt er maar 1 op. Hoeveel Ag⁺ heb je nodig per Cu?'],
    ['mg-h', ['Mg', 'H₃O⁺'], ['Mg²⁺', 'H₂', 'H₂O'], [1, 2, 1, 1, 2], 3, 'Magnesium in zoutzuur.', 'Mg geeft 2 e⁻ af, elk H₃O⁺ neemt er 1 op. Tel daarna de H- en O-atomen.'],
  ].map(([id, l, r, sol, level, ctx, hint]) => {
    const species = [...l.map(f => ({f, side: 0})), ...r.map(f => ({f, side: 1}))]
      .map(x => ({...x, atoms: countAtoms(x.f), q: chargeOf(x.f)}));
    const eq = {id, species, sol, level, ctx, hint};
    // Redox: wie geeft elektronen af, wie neemt ze op (enkel als er ionen meedoen).
    const ionic = species.some(x => x.q);
    if (ionic) {
      const give = species.findIndex(x => x.side === 0 && !x.q), take = species.findIndex(x => x.side === 0 && x.q);
      eq.electrons = {give: [give, ePer(koppel(species[give].f).ox)], take: [take, ePer(species[take].f)]};
    }
    return eq;
  });
  const KLOP_BY = Object.fromEntries(KLOP.map(e => [e.id, e]));
  // Telling per rij (atoomsoorten, lading, elektronen) voor gegeven coëfficiënten.
  function tally(eq, coef) {
    const sp = eq.species;
    const els = [...new Set(sp.flatMap(x => Object.keys(x.atoms)))];
    const sum = (side, f) => sp.reduce((acc, x, k) => acc + (x.side === side ? coef[k] * f(x) : 0), 0);
    const rows = els.map(el => ({key: el, label: `${el}-atomen`, l: sum(0, x => x.atoms[el] ?? 0), r: sum(1, x => x.atoms[el] ?? 0)}));
    if (sp.some(x => x.q)) rows.push({key: 'q', label: 'lading', l: sum(0, x => x.q), r: sum(1, x => x.q), fmt: signed});
    if (eq.electrons) {
      const {give: [g, ng], take: [t, nt]} = eq.electrons;
      rows.push({key: 'e', label: 'e⁻ afgegeven ↔ opgenomen', l: coef[g] * ng, r: coef[t] * nt, gold: true});
    }
    return rows.map(r => ({...r, fmt: r.fmt ?? String, ok: r.l === r.r}));
  }
  function checkKlop(eq, coef) {
    const rows = tally(eq, coef), bad = rows.find(r => !r.ok), g = coef.reduce(gcd);
    if (bad) return {ok: false, bad, errorType: bad.key === 'q' || bad.key === 'e' ? 'kloppend-lading' : 'kloppend-atomen', rows};
    if (g > 1) return {ok: false, g, errorType: 'kloppend-vereenvoudig', rows};
    return {ok: true, rows};
  }
  const klopEq = (eq, coef = eq.sol) => eqStr(eq.species.filter(x => !x.side).map(x => [coef[eq.species.indexOf(x)], x.f]),
    eq.species.filter(x => x.side).map(x => [coef[eq.species.indexOf(x)], x.f]));

  /* ---------- stations, vaardigheden, fouttypes, mijlpalen (sleutels = schoolwijs.json) ---------- */
  const STATIONS = [
    {key: 'buitenschil', n: 1, naam: 'Volle buitenschil', sub: 'welk ion vormt een atoom?', icon: 'shell',
      principe: 'Atomen streven naar een volle buitenschil: 8 elektronen (of 2 bij de eerste schil).'},
    {key: 'trekken', n: 2, naam: 'Wie trekt harder?', sub: 'elektronegativiteit en bindingen', icon: 'tug',
      principe: 'Het atoom met de hoogste elektronegativiteit trekt het hardst aan gedeelde elektronen.'},
    {key: 'drijfveer', n: 3, naam: 'Een reactie heeft een drijfveer', sub: 'neerslag · water · gas', icon: 'beaker',
      principe: 'Ionen reageren enkel als er iets stabiels ontstaat: een neerslag, water of een gas.'},
    {key: 'elektronen', n: 4, naam: 'Volg de elektronen', sub: 'redox en de spanningsreeks', icon: 'redox',
      principe: 'Elektronen gaan naar het deeltje dat ze het hardst grijpt: hoger in de spanningsreeks.'},
    {key: 'boekhouden', n: 5, naam: 'Niets verdwijnt', sub: 'reacties kloppend maken', icon: 'scale',
      principe: 'Atomen, lading en elektronen zijn links en rechts van de pijl gelijk.'},
  ];
  const STATION_BY = Object.fromEntries(STATIONS.map(s => [s.key, s]));
  const SKILLS = {
    elektronenverdeling: 'Elektronen over de schillen verdelen',
    ionlading: 'Ionlading voorspellen met de buitenschil',
    elektronegativiteit: 'Elektronegativiteit vergelijken',
    bindingstype: 'Bindingstype bepalen met ΔEN',
    drijfveer: 'Voorspellen of ionen reageren, en waarom',
    'netto-ionen': 'Netto-ionenvergelijking opstellen',
    'redox-richting': 'Voorspellen of een redoxreactie doorgaat',
    'redox-benoemen': 'Oxidatie en reductie benoemen',
    'kloppend-atomen': 'Reactievergelijking kloppend maken',
    'kloppend-lading': 'Redoxvergelijking kloppend maken (lading en elektronen)',
  };
  const ERRORS = {
    'schil-overvol': 'Een schil te vol gezet (meer dan 2 of 8)',
    'schil-aantal': 'Verkeerd aantal elektronen',
    'schil-volgorde': 'Schillen in de verkeerde volgorde gevuld',
    'ion-teken': 'Afgeven en opnemen: lading met het verkeerde teken',
    'ion-richting': 'Elektronen opgenomen in plaats van afgegeven (of omgekeerd)',
    'ion-omweg': 'De lange weg naar een volle buitenschil gekozen',
    'en-omgekeerd': 'Het atoom met de laagste elektronegativiteit gekozen',
    'binding-grens': 'Bindingstype: grens van ΔEN verkeerd ingeschat',
    'drijfveer-gemist': 'Een drijfveer over het hoofd gezien',
    'drijfveer-verzonnen': 'Een reactie voorspeld zonder drijfveer',
    'drijfveer-soort': 'De verkeerde drijfveer gekozen',
    'toeschouwer-geschrapt': 'Een reagerend ion als toeschouwer geschrapt',
    'toeschouwer-vergeten': 'Een toeschouwer laten staan',
    'redox-richting': 'Elektronen de verkeerde kant op gestuurd',
    'redox-gemist': 'Een redoxreactie gemist die wel doorgaat',
    'redox-verzonnen': 'Een redoxreactie voorspeld die niet doorgaat',
    'oxred-omgewisseld': 'Oxidatie en reductie omgewisseld',
    'redox-toeschouwer': 'Een toeschouwer-ion als reagens gekozen',
    'halfreactie-elektronen': 'Elektronen aan de verkeerde kant van de halfreactie',
    'kloppend-atomen': 'Atomen links en rechts niet gelijk',
    'kloppend-lading': 'Atomen kloppen, lading of elektronen niet',
    'kloppend-vereenvoudig': 'Niet de kleinste gehele coëfficiënten',
  };
  const MILESTONES = {
    buitenschil: 'Je voorspelt welk ion een atoom vormt',
    trekken: 'Je voorspelt het bindingstype',
    drijfveer: 'Je voorspelt of ionen reageren',
    elektronen: 'Je volgt de elektronen bij redox',
    boekhouden: 'Je maakt reacties kloppend',
  };

  /* ---------- station 1: volle buitenschil ---------- */
  function verdelingStep(X) {
    const e = EL[X], sh = e.shells, Z = e.Z, val = sh.at(-1), cfg = cfgStr(sh);
    const cand = [];
    const add = (s, err) => { const k = cfgStr(s); if (k !== cfg && !cand.some(c => c.k === k) && s.every(x => x > 0)) cand.push({k, s, err}); };
    add([...sh.slice(0, -1), val + 1], 'schil-aantal');
    const by8 = []; for (let left = Z; left > 0; left -= 8) by8.push(Math.min(8, left));
    add(by8, 'schil-overvol');
    if (sh.length >= 2 && sh.at(-2) + val <= 10) add([...sh.slice(0, -2), sh.at(-2) + val], 'schil-overvol');
    add(sh.slice().reverse(), 'schil-volgorde');
    add(val > 1 ? [...sh.slice(0, -1), val - 1] : sh.slice(0, -1), 'schil-aantal');
    add([...sh, 1], 'schil-aantal');
    const opts = [{value: cfg, label: cfg.replaceAll(',', ', ')}, ...cand.slice(0, 3).map(c => ({value: c.k, label: c.k.replaceAll(',', ', '), err: c.err}))];
    const vier = sh.length === 4 ? ' Bij K en Ca begint de vierde schil al als de derde er 8 heeft.' : '';
    const juist = `De eerste schil is vol met 2, de volgende met 8. ${Z} elektronen geeft <b>${cfg}</b>.${vier} Op de buitenschil zitten er dus <b>${val}</b>.`;
    return {
      key: 'verdeling', item: `verdeling-${X}`, skill: 'elektronenverdeling',
      title: 'Hoe zitten de elektronen?',
      prompt: `${cap(e.naam)} (${X}) heeft ${Z} elektronen. Hoe zijn ze verdeeld over de schillen?`,
      options: opts, correct: cfg, expected: cfg,
      feedback(v) {
        if (v === cfg) return {html: juist};
        const o = opts.find(x => x.value === v), tot = v.split(',').reduce((a, b) => a + +b, 0);
        if (o.err === 'schil-overvol') return {errorType: o.err, html: `${v} zet te veel elektronen op één schil. De eerste schil is vol met 2, de volgende met 8. Vul van binnen naar buiten: <b>${cfg}</b>.${vier}`};
        if (o.err === 'schil-volgorde') return {errorType: o.err, html: `De binnenste schil vult eerst (2), dan de volgende (8). Dus <b>${cfg}</b>, niet ${v}.`};
        return {errorType: 'schil-aantal', html: `Tel na: ${v} zijn samen ${tot} elektronen, maar ${X} heeft er ${Z}. Juist is <b>${cfg}</b>.`};
      },
    };
  }
  // Welk ion? Afgeven (1 tot 3 buitenelektronen) of opnemen (5 tot 7).
  function ionPlan(X) {
    const sh = EL[X].shells, val = sh.at(-1), lose = val <= 3, k = lose ? val : 8 - val;
    return {sh, val, lose, k, ion: ionOf(X, lose ? k : -k), na: lose ? sh.slice(0, -1) : [...sh.slice(0, -1), 8]};
  }
  function ionStep(X) {
    const P = ionPlan(X), {val, lose, k, ion} = P, om = lose ? 8 - val : val;
    const lbl = (n, eraf, q) => `${nE(n)} ${eraf ? 'eraf' : 'erbij'} → ${ionOf(X, q)}`;
    const opts = [
      {value: 'ok', label: lbl(k, lose, lose ? k : -k)},
      {value: 'omweg', label: lbl(om, !lose, lose ? -om : om), err: 'ion-omweg'},
      {value: 'teken', label: lbl(k, lose, lose ? -k : k), err: 'ion-teken'},
      {value: 'richting', label: lbl(k, !lose, lose ? -k : k), err: 'ion-richting'},
    ];
    const cfg = cfgStr(P.sh), na = cfgStr(P.na), doe = lose ? `geeft ${nE(k)} af` : `neemt ${nE(k)} op`;
    const juist = lose
      ? `${X} heeft <b>${cfg}</b>. ${k} afgeven is veel makkelijker dan ${8 - k} opnemen. Dan wordt de schil eronder de buitenschil, en die is vol: <b>${ion}</b> (${na}).`
      : `${X} heeft <b>${cfg}</b>: er ontbreken er ${k}. ${k} opnemen is veel makkelijker dan ${val} afgeven. Zo wordt het <b>${ion}</b> (${na}).`;
    const fout = lose ? [...P.sh.slice(0, -1), val + k] : [...P.sh.slice(0, -1), val - k];
    return {
      key: 'ion', item: `ion-${X}`, skill: 'ionlading',
      title: `Welk ion vormt ${X}?`,
      prompt: `Kijk naar de buitenschil van ${X}. Wat is de kortste weg naar een volle buitenschil?`,
      options: opts, correct: 'ok', expected: ion, oneCol: true, response: v => opts.find(o => o.value === v).label.split('→ ')[1],
      feedback(v) {
        if (v === 'ok') return {html: juist};
        if (v === 'omweg') return {errorType: 'ion-omweg', html: `Dat is de lange weg: ${nE(om)} ${lose ? 'opnemen' : 'afgeven'}. ${X} kiest de korte weg: het ${doe}. Zo wordt het <b>${ion}</b> (${na}).`};
        if (v === 'teken') return {errorType: 'ion-teken', html: `Let op het teken. Elektronen zijn negatief: wie er <b>afgeeft</b>, wordt <b>positief</b>; wie er <b>opneemt</b>, wordt <b>negatief</b>. ${X} ${doe}: <b>${ion}</b>.`};
        return {errorType: 'ion-richting', html: `Met ${nE(k)} ${lose ? 'erbij' : 'eraf'} krijgt ${X} ${cfgStr(fout.filter(x => x > 0))}: geen volle buitenschil. ${X} heeft <b>${cfg}</b> en ${doe}: <b>${ion}</b> (${na}).`};
      },
    };
  }

  /* ---------- station 2: wie trekt harder? ---------- */
  const bondType = (a, b) => { const d = Math.abs(EL[a].en - EL[b].en); return d >= 1.7 ? 'ion' : d < 0.4 ? 'apolair' : 'polair'; };
  const BOND_NAME = {ion: 'ionbinding', polair: 'polaire atoombinding', apolair: 'apolaire atoombinding'};
  const PAREN = [
    ['Na', 'Cl', 1], ['H', 'Cl', 1], ['C', 'H', 1], ['O', 'H', 1], ['K', 'F', 1],
    ['N', 'H', 2], ['C', 'O', 2], ['Cl', 'Cl', 2], ['Li', 'F', 2], ['K', 'Cl', 2], ['C', 'Cl', 2], ['H', 'H', 2],
    ['C', 'S', 3], ['Na', 'F', 3], ['C', 'N', 3], ['Li', 'Cl', 3], ['O', 'F', 3], ['S', 'O', 3],
  ];
  const sterkste = (a, b) => (EL[a].en >= EL[b].en ? [a, b] : [b, a]);
  function trekkerStep(a, b) {
    const [W, Lo] = sterkste(a, b), ew = fmt(EL[W].en), el = fmt(EL[Lo].en);
    return {
      key: 'trekker', item: `en-${a}-${b}`, skill: 'elektronegativiteit',
      title: 'Wie trekt het hardst?',
      prompt: `${a} en ${b} brengen elk één elektron in. Samen vormen ze een elektronenpaar. Wie trekt het hardst aan dat paar?`,
      options: [{value: a, label: a}, {value: b, label: b}], correct: W, expected: W,
      feedback: v => (v === W
        ? {html: `${W} heeft de hoogste elektronegativiteit (${ew} tegen ${el}). Hoe hoger de EN, hoe harder een atoom aan gedeelde elektronen trekt.`}
        : {errorType: 'en-omgekeerd', html: `Kijk naar de EN-schaal onderaan: ${W} staat verder naar rechts (${ew}) dan ${Lo} (${el}). Het atoom met de hoogste EN trekt het hardst.`}),
    };
  }
  function bindingStep(a, b, level) {
    const [W, Lo] = sterkste(a, b), type = bondType(a, b), d = Math.abs(EL[a].en - EL[b].en);
    const same = a === b;
    const prompt = same ? `Twee ${a}-atomen delen een elektronenpaar. Waar komt het paar te liggen?`
      : level === 1 ? `${W} trekt harder, maar hoeveel? ΔEN = ${fmt(EL[W].en)} − ${fmt(EL[Lo].en)} = <b>${fmt(d)}</b>. Waar komt het elektronenpaar te liggen?`
        : level === 2 ? `${W} trekt harder dan ${Lo}. Bereken ΔEN met de schaal onderaan. Waar komt het elektronenpaar te liggen?`
          : `${a} en ${b} delen een elektronenpaar. Welke binding vormen ze? Gebruik de EN-schaal onderaan.`;
    const opts = level === 3 && !same
      ? [{value: 'apolair', label: '<b>Apolaire</b> atoombinding'}, {value: 'polair', label: '<b>Polaire</b> atoombinding'}, {value: 'ion', label: '<b>Ionbinding</b>'}]
      : [{value: 'apolair', label: 'In het midden: <b>eerlijk</b> gedeeld'}, {value: 'polair', label: `Dichter bij ${W}: <b>scheef</b> gedeeld`}, {value: 'ion', label: `Helemaal bij ${W}: <b>afgepakt</b>`}];
    const why = same ? `Twee dezelfde atomen trekken even hard (ΔEN = 0). Het paar ligt precies in het midden.`
      : {
        ion: `ΔEN = ${fmt(d)}. Zo'n groot verschil (≥ 1,7) betekent dat ${W} het elektron helemaal afpakt. ${Lo} wordt ${Lo}⁺ en ${W} wordt ${W}⁻: allebei met een volle buitenschil.`,
        polair: `ΔEN = ${fmt(d)}. ${W} trekt harder, maar niet hard genoeg om het paar af te pakken (tussen 0,4 en 1,7). Het paar ligt dichter bij ${W}: ${W} wordt een beetje negatief (δ−), ${Lo} een beetje positief (δ+).`,
        apolair: `ΔEN = ${fmt(d)}. ${W} trekt net iets harder, maar het verschil is zo klein (< 0,4) dat het paar praktisch eerlijk gedeeld wordt. Er ontstaan geen ladingen.`,
      }[type];
    return {
      key: 'binding', item: `binding-${a}-${b}`, skill: 'bindingstype',
      title: level === 3 && !same ? 'Welke binding?' : 'Waar belandt het paar?', prompt,
      options: opts, correct: type, expected: BOND_NAME[type], oneCol: true, response: v => BOND_NAME[v],
      feedback: v => (v === type ? {html: `${why} Dat heet een <b>${BOND_NAME[type]}</b>.`}
        : {errorType: 'binding-grens', html: `${why} Dat heet een <b>${BOND_NAME[type]}</b>. Grenzen: ΔEN < 0,4 apolair, van 0,4 tot 1,7 polair, vanaf 1,7 ion.`}),
    };
  }

  /* ---------- station 3: drijfveer ---------- */
  function drijfStep(sc) {
    return {
      key: 'drijfveer', item: `drijfveer-${sc.id}`, skill: 'drijfveer',
      title: 'Reageert het?',
      prompt: `Je giet ${solText(sc.b)} bij ${solText(sc.a)}. Welke ionen komen elkaar nu voor het eerst tegen? Wat gebeurt er?`,
      options: DRIJF_OPTIES, correct: sc.type, expected: DRIJF_WOORD[sc.type], response: v => DRIJF_WOORD[v], table: true,
      feedback(v) {
        if (v === sc.type) return {html: waarom(sc)};
        if (v === 'geen') return {errorType: 'drijfveer-gemist', html: `Er is wél een drijfveer. ${waarom(sc)}`};
        if (sc.type === 'geen') return {errorType: 'drijfveer-verzonnen', html: `${cap(DRIJF_WOORD[v])}? ${waarom(sc)}`};
        return {errorType: 'drijfveer-soort', html: `${DRIJF_NIET[v]}. ${waarom(sc)}`};
      },
    };
  }
  function nettoStep(sc) {
    const V = volledig(sc), net = eqStr(sc.net.l, sc.net.r);
    return {
      key: 'netto', item: `netto-${sc.id}`, skill: 'netto-ionen', interactive: 'netto',
      title: 'Wie doet er niet mee?',
      prompt: 'Tik op de <b>toeschouwers</b>: ionen die vóór én na de reactie gewoon rondzwemmen. Wat overblijft, is de netto-ionenvergelijking.',
      left: V.left, right: V.right, spect: sc.spect, expected: net, table: true,
      check(struck) {
        const wrongPick = struck.find(x => !sc.spect.includes(x)), missing = sc.spect.find(x => !struck.includes(x));
        if (wrongPick) return {ok: false, errorType: 'toeschouwer-geschrapt', html: `${wrongPick} doet wél mee: het zit rechts in ${waarIn(sc, wrongPick)}. Netto: <b>${net}</b>.`};
        if (missing) return {ok: false, errorType: 'toeschouwer-vergeten', html: `${missing} staat links én rechts onveranderd: ook dat is een toeschouwer. Netto: <b>${net}</b>.`};
        return {ok: true, html: `Netto blijft over: <b>${net}</b>.${V.k > 1 ? ` (Je deelt alles nog door ${V.k}.)` : ''} Toeschouwers staan links én rechts onveranderd, dus je mag ze schrappen.`};
      },
    };
  }

  /* ---------- station 4: volg de elektronen ---------- */
  function richtingStep(sc) {
    const {metal: M, ion, Mion} = sc, Ei = volt(sc.Ei), Em = volt(sc.Em), naam = EL[M].naam;
    const z = zie(sc);
    return {
      key: 'richting', item: `redox-${sc.id}`, skill: 'redox-richting',
      title: 'Welke kant op?',
      prompt: `Je hangt een stukje ${naam} (${M}) in ${isAcid(sc.stof) ? '' : 'een '}${solText(sc.stof)}. Welke kant gaan de elektronen op?`,
      options: [{value: 'heen', label: `Van ${M} naar ${ion}`}, {value: 'terug', label: `Van ${ion} naar ${M}`}, {value: 'niets', label: 'Nergens heen: er gebeurt niets'}],
      correct: sc.reacts ? 'heen' : 'niets', expected: sc.reacts ? `van ${M} naar ${ion}` : 'geen reactie', oneCol: true,
      response: v => ({heen: `van ${M} naar ${ion}`, terug: `van ${ion} naar ${M}`, niets: 'geen reactie'}[v]),
      feedback(v) {
        if (sc.reacts) {
          if (v === 'heen') return {html: `${ion} grijpt elektronen harder dan ${Mion}: het staat hoger in de spanningsreeks (${Ei} tegen ${Em}). ${M} geeft dus elektronen af en ${ion} neemt ze op.${z}`};
          if (v === 'terug') return {errorType: 'redox-richting', html: `Andersom. ${ion} staat hoger in de reeks (${Ei}) dan ${Mion} (${Em}), dus ${ion} trekt harder aan elektronen. Ze gaan van ${M} naar ${ion}.${z}`};
          return {errorType: 'redox-gemist', html: `Er is wél een drijfveer: ${ion} (${Ei}) grijpt elektronen harder dan ${Mion} (${Em}). Dus springen er elektronen van ${M} naar ${ion}.${z}`};
        }
        if (v === 'niets') return {html: `${ion} grijpt zwakker dan ${Mion}: het staat lager in de spanningsreeks (${Ei} tegen ${Em}). ${M} houdt zijn elektronen. Er gebeurt niets.`};
        if (v === 'heen') return {errorType: 'redox-verzonnen', html: `Dan zou ${ion} de elektronen van ${M} moeten afpakken. Maar ${ion} (${Ei}) grijpt zwakker dan ${Mion} (${Em}): het staat lager in de reeks. Er gebeurt niets.`};
        return {errorType: 'redox-richting', html: `${ion} heeft geen elektronen over om af te geven: het is al een positief ion. En ${M} houdt zijn elektronen, want ${ion} (${Ei}) grijpt zwakker dan ${Mion} (${Em}). Er gebeurt niets.`};
      },
    };
  }
  function oxredStep(sc) {
    const {metal: M, ion, anion} = sc, ox = sc.vraag !== 'reductie';
    const half = `<br><b>${halfOx(M)}</b> (oxidatie)<br><b>${halfRed(ion)}</b> (reductie)`;
    const juist = ox ? M : ion;
    return {
      key: 'oxred', item: `oxred-${sc.id}`, skill: 'redox-benoemen',
      title: ox ? 'Wie wordt geoxideerd?' : 'Wie wordt gereduceerd?',
      prompt: `Oxidatie en reductie gaan altijd samen. Welk deeltje wordt <b>${ox ? 'geoxideerd' : 'gereduceerd'}</b>?`,
      options: [{value: M, label: M}, {value: ion, label: ion}, {value: anion, label: anion}], correct: juist, expected: juist,
      feedback(v) {
        const kern = ox ? `Oxideren = elektronen afgeven, en dat doet ${M}.` : `Reduceren = elektronen opnemen, en dat doet ${ion}.`;
        if (v === juist) return {html: kern + half};
        if (v === anion) return {errorType: 'redox-toeschouwer', html: `${anion} zwemt alleen maar mee: een toeschouwer. ${kern}${half}`};
        return {errorType: 'oxred-omgewisseld', html: `${v} ${ox ? 'neemt elektronen op: dat is reductie' : 'geeft elektronen af: dat is oxidatie'}. ${kern}${half}`};
      },
    };
  }
  function halfStep(sc) {
    const {metal: M, ion} = sc, juist = halfOx(M);
    const opts = [
      {value: 'ok', label: juist},
      {value: 'kant', label: halfOxFout(M), err: 'halfreactie-elektronen'},
      {value: 'red', label: halfRed(ion), err: 'oxred-omgewisseld'},
      {value: 'om', label: halfRedOm(ion), err: 'oxred-omgewisseld'},
    ];
    return {
      key: 'half', item: `half-${sc.id}`, skill: 'redox-benoemen',
      title: 'Welke halfreactie?',
      prompt: `${M} geeft elektronen af aan ${ion}. Welke halfreactie is de <b>oxidatie</b>?`,
      options: opts, correct: 'ok', expected: juist, oneCol: true, response: v => opts.find(o => o.value === v).label,
      feedback(v) {
        const tail = `De oxidatie is <b>${juist}</b>, de reductie is <b>${halfRed(ion)}</b>.`;
        if (v === 'ok') return {html: `Bij oxidatie geeft een deeltje elektronen af: ze staan rechts van de pijl. ${tail}`};
        if (v === 'kant') return {errorType: 'halfreactie-elektronen', html: `Kijk waar de elektronen staan. ${M} geeft ze af, dus ze komen rechts van de pijl vrij. ${tail}`};
        if (v === 'red') return {errorType: 'oxred-omgewisseld', html: `Daar neemt ${ion} elektronen op: dat is de reductie. ${tail}`};
        return {errorType: 'oxred-omgewisseld', html: `Dat gebeurt hier niet: ${koppel(ion).red} ontstaat juist. ${M} is het deeltje dat elektronen afgeeft. ${tail}`};
      },
    };
  }

  /* ---------- station 5: niets verdwijnt ---------- */
  function klopStep(eq) {
    const ionic = !!eq.electrons;
    let prompt = `${eq.ctx} Kies de coëfficiënten: elk atoom dat links binnenkomt, vind je rechts terug.`;
    if (ionic) {
      const {give: [g, ng], take: [t, nt]} = eq.electrons;
      prompt = `${eq.ctx} ${eq.species[g].f} geeft ${ng} e⁻ af, ${eq.species[t].f} neemt er ${nt} op. Atomen, lading én elektronen moeten kloppen.`;
    }
    return {
      key: 'kloppend', item: `kloppend-${eq.id}`, skill: ionic ? 'kloppend-lading' : 'kloppend-atomen', interactive: 'kloppend',
      title: ionic ? 'Geen elektron gaat verloren' : 'Maak kloppend', prompt, eq, expected: klopEq(eq),
      check(coef) {
        const r = checkKlop(eq, coef);
        if (r.ok) {
          const atoms = r.rows.filter(x => x.key !== 'q' && x.key !== 'e').map(x => `${x.l} ${x.key}`);
          const q = r.rows.find(x => x.key === 'q');
          return {ok: true, html: `Links en rechts ${listNl(atoms)}${q ? `, en lading ${q.fmt(q.l)}` : ''}: <b>${klopEq(eq)}</b>. Er verdwijnt niets: de atomen zijn alleen anders gegroepeerd.`};
        }
        if (r.g) return {ok: false, errorType: r.errorType, html: `Alles klopt, maar het kan eenvoudiger: deel alle coëfficiënten door ${r.g}.`};
        return {ok: false, errorType: r.errorType, html: `${cap(r.bad.label)} klopt nog niet: links ${r.bad.fmt(r.bad.l)}, rechts ${r.bad.fmt(r.bad.r)}. ${eq.hint}`};
      },
    };
  }

  /* ---------- oefeningen: eenheden en reeksen ----------
     Een eenheid is één vraag op het scherm, soms in twee stappen (elke stap = één antwoord voor Schoolwijs). */
  function stepsOf(u) {
    switch (u.kind) {
      case 'verdeling': return [verdelingStep(u.sym)];
      case 'ion': return [ionStep(u.sym)];
      case 'trekken': {
        const same = u.a === u.b;
        return same || u.level === 3 ? [bindingStep(u.a, u.b, u.level)] : [trekkerStep(u.a, u.b), bindingStep(u.a, u.b, u.level)];
      }
      case 'drijfveer': return [drijfStep(DRIJF_BY[u.sc])];
      case 'netto': return [nettoStep(DRIJF_BY[u.sc])];
      case 'redox': {
        const sc = REDOX_BY[u.sc], s = [richtingStep(sc)];
        if (sc.reacts && sc.level === 2) s.push(oxredStep(sc));
        if (sc.reacts && sc.level === 3) s.push(halfStep(sc));
        return s;
      }
      case 'kloppend': return [klopStep(KLOP_BY[u.eq])];
    }
    throw new Error(`onbekende vraag ${u.kind}`);
  }
  function units(station) {
    const out = [];
    const add = (kind, key, level, data) => out.push({id: `${kind}:${key}`, station, kind, level, ...data});
    if (station === 'buitenschil') {
      for (const X of ['Li', 'C', 'N', 'O', 'F', 'Na', 'Mg', 'Al', 'S', 'Cl']) add('verdeling', X, 1, {sym: X});
      for (const X of ['K', 'Ca']) add('verdeling', X, 3, {sym: X});
      for (const X of ['Na', 'Mg', 'O', 'Cl', 'F', 'K']) add('ion', X, 2, {sym: X});
      for (const X of ['Al', 'N', 'S', 'Ca', 'Li']) add('ion', X, 3, {sym: X});
    } else if (station === 'trekken') {
      for (const [a, b, level] of PAREN) add('trekken', `${a}-${b}`, level, {a, b});
    } else if (station === 'drijfveer') {
      for (const sc of DRIJF) add('drijfveer', sc.id, sc.level, {sc: sc.id});
      for (const sc of DRIJF) if (sc.type !== 'geen') add('netto', sc.id, Math.max(2, sc.level), {sc: sc.id});
    } else if (station === 'elektronen') {
      for (const sc of REDOX) add('redox', sc.id, sc.level, {sc: sc.id});
    } else if (station === 'boekhouden') {
      for (const eq of KLOP) add('kloppend', eq.id, eq.level, {eq: eq.id});
    }
    return out;
  }
  const ALL_UNITS = Object.fromEntries(STATIONS.flatMap(s => units(s.key)).map(u => [u.id, u]));
  const unitById = id => ALL_UNITS[id] ?? null;

  // Een reeks: van makkelijk naar moeilijk, stations om beurten, foute vragen van vorige keer vooraan.
  function series({stations, count, wrong = [], minLevel = 1, rnd = Math.random}) {
    const pools = Object.fromEntries(stations.map(k => [k, shuffle(units(k), rnd)]));
    const used = new Set(), out = [];
    const earlier = wrong.map(unitById).filter(u => u && stations.includes(u.station)).slice(0, Math.floor(count / 3));
    const slots = new Set(earlier.map((_, i) => 1 + 2 * i));
    let e = 0, turn = 0;
    for (let i = 0; i < count; i++) {
      while (earlier[e] && used.has(earlier[e].id)) e++;
      if (slots.has(i) && earlier[e]) { const u = earlier[e++]; used.add(u.id); out.push({...u, again: true}); continue; }
      const st = stations[turn++ % stations.length];
      const want = Math.min(3, Math.max(minLevel, 1 + Math.floor(3 * i / count)));
      const pool = pools[st];
      let pick = null;
      for (let d = 0; d <= 2 && !pick; d++) pick = pool.find(u => !used.has(u.id) && (u.level === want - d || u.level === want + d));
      if (!pick) { pools[st] = shuffle(units(st), rnd); pick = pools[st][0]; used.clear(); }
      used.add(pick.id);
      out.push(pick);
    }
    return out;
  }

  return {
    EL, MOL, spec, colorOf, countAtoms, massOf, chargeOf, baseOf, ionOf, sub, sup, fmt, volt, signed, gcd, lcm, eqStr, listNl, shuffle,
    OPL, KAT, AN, oplosbaar, salt, NEERSLAG, analyse, nieuweParen, DRIJF, DRIJF_BY, volledig, waarIn,
    REEKS, koppel, halfOx, halfRed, REDOX, REDOX_BY, KLOP, KLOP_BY, tally, checkKlop, klopEq,
    bondType, BOND_NAME, PAREN, ionPlan, cfgStr,
    STATIONS, STATION_BY, SKILLS, ERRORS, MILESTONES, units, unitById, stepsOf, series,
  };
})();
if (typeof module === 'object' && module.exports) module.exports = Chemie;
