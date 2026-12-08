// Tests voor de chemie (gegevens, regels, vragen). Gebruik: node --test test/
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const C = require('../app/js/chemie.js');
const manifest = JSON.parse(readFileSync(new URL('../app/schoolwijs.json', import.meta.url), 'utf8'));
const allSteps = () => C.STATIONS.flatMap(s => C.units(s.key)).flatMap(u => C.stepsOf(u).map(step => ({u, step})));

test('vormen van moleculen bevatten de juiste atomen', () => {
  for (const [f, atoms] of Object.entries(C.MOL)) {
    const counted = {};
    for (const [el] of atoms) counted[el] = (counted[el] ?? 0) + 1;
    assert.deepEqual(counted, C.countAtoms(f), f);
  }
});

test('formules ontleden en ladingen lezen', () => {
  assert.deepEqual(C.countAtoms('Cu(OH)₂'), {Cu: 1, O: 2, H: 2});
  assert.deepEqual(C.countAtoms('Pb(NO₃)₂'), {Pb: 1, N: 2, O: 6});
  assert.deepEqual(C.countAtoms('SO₄²⁻'), {S: 1, O: 4});
  assert.equal(C.chargeOf('SO₄²⁻'), -2);
  assert.equal(C.chargeOf('Al³⁺'), 3);
  assert.equal(C.chargeOf('Na⁺'), 1);
  assert.equal(C.chargeOf('H₂O'), 0);
  assert.equal(C.salt('Fe³⁺', 'OH⁻'), 'Fe(OH)₃');
  assert.equal(C.salt('Pb²⁺', 'I⁻'), 'PbI₂');
  assert.equal(C.salt('Na⁺', 'SO₄²⁻'), 'Na₂SO₄');
});

test('elk drijfveer-scenario heeft hoogstens één drijfveer, en die klopt', () => {
  for (const sc of C.DRIJF) {
    assert.ok(sc.found.length <= 1, `${sc.id} heeft ${sc.found.length} drijfveren`);
    if (sc.type === 'geen') assert.ok(sc.id.startsWith('geen'), sc.id);
    // ladingen in het bekerglas zijn in evenwicht
    const q = sc.ions.reduce((s, [f, n]) => s + C.chargeOf(f) * n, 0);
    assert.equal(q, 0, `${sc.id} is niet neutraal`);
    if (sc.type === 'neerslag') { // genoeg ionen om alles te laten neerslaan in de juiste verhouding
      const [[nk], [na]] = sc.net.l, count = f => sc.ions.find(x => x[0] === f)[1];
      assert.equal(count(sc.kat) * na, count(sc.an) * nk, `${sc.id}: verhouding`);
      assert.ok(sc.kleur, `${sc.id}: kleur van het neerslag`);
    }
  }
});

test('de volledige ionenvergelijking klopt (atomen en lading)', () => {
  for (const sc of C.DRIJF.filter(s => s.net)) {
    const {left, right} = C.volledig(sc);
    const tot = side => side.reduce((acc, [n, f]) => {
      for (const [el, c] of Object.entries(C.countAtoms(f))) acc[el] = (acc[el] ?? 0) + n * c;
      acc.q = (acc.q ?? 0) + n * C.chargeOf(f);
      return acc;
    }, {});
    assert.deepEqual(tot(left), tot(right), sc.id);
  }
});

test('elke kloppend-oefening heeft één kleinste oplossing', () => {
  for (const eq of C.KLOP) {
    assert.ok(C.checkKlop(eq, eq.sol).ok, `${eq.id}: oplossing klopt niet`);
    const n = eq.species.length;
    // alle combinaties tot 9: wat klopt, is een veelvoud van de oplossing
    const rec = (k, coef) => {
      if (k === n) {
        const rows = C.tally(eq, coef);
        if (rows.every(r => r.ok)) {
          const f = coef[0] / eq.sol[0];
          assert.ok(coef.every((c, i) => c === eq.sol[i] * f), `${eq.id}: ook ${coef} klopt`);
        }
        return;
      }
      for (let c = 1; c <= 9; c++) rec(k + 1, [...coef, c]);
    };
    rec(0, []);
    assert.ok(!C.checkKlop(eq, eq.species.map(() => 1)).ok, `${eq.id}: alles 1 klopt al`);
  }
});

test('redox volgt de spanningsreeks', () => {
  for (const sc of C.REDOX) assert.equal(sc.reacts, sc.Ei > sc.Em, sc.id);
  assert.ok(C.REDOX_BY['zn-cu'].reacts);
  assert.ok(!C.REDOX_BY['cu-zn'].reacts);
  assert.equal(C.halfRed('Cu²⁺'), 'Cu²⁺ + 2 e⁻ → Cu');
  assert.equal(C.halfOx('Al'), 'Al → Al³⁺ + 3 e⁻');
});

test('bindingstypes liggen niet op de grens', () => {
  for (const [a, b] of C.PAREN) {
    const d = Math.abs(C.EL[a].en - C.EL[b].en);
    assert.ok(Math.abs(d - 1.7) > .1, `${a}-${b} ligt te dicht bij 1,7`);
    assert.ok(Math.abs(d - .4) >= .05 - 1e-9, `${a}-${b} ligt te dicht bij 0,4`);
    if (C.bondType(a, b) === 'ion') { // het touwtrekken toont één elektron: enkel 1+ en 1−
      assert.equal(C.ionPlan(a === 'Cl' || a === 'F' ? b : a).k, 1, `${a}-${b}`);
    }
  }
});

test('elke vraagstap is volledig: juiste optie, uitleg, sleutels uit het manifest', () => {
  for (const {u, step} of allSteps()) {
    const where = `${u.id} / ${step.key}`;
    assert.ok(step.item.length <= 64, where);
    assert.ok(step.skill in C.SKILLS, `${where}: vaardigheid ${step.skill}`);
    assert.ok(step.skill in manifest.skills, `${where}: ${step.skill} ontbreekt in schoolwijs.json`);
    assert.ok(step.title && step.prompt && step.expected, where);
    assert.ok(step.expected.length <= 200, where);
    if (step.interactive) continue;
    const values = step.options.map(o => o.value);
    assert.equal(new Set(values).size, values.length, `${where}: dubbele opties`);
    assert.equal(new Set(step.options.map(o => o.label)).size, values.length, `${where}: dubbele labels`);
    assert.ok(values.includes(step.correct), `${where}: juist antwoord ontbreekt`);
    for (const v of values) {
      const fb = step.feedback(v);
      assert.ok(fb.html && !fb.html.includes('undefined'), `${where}: uitleg bij ${v}`);
      if (v === step.correct) assert.equal(fb.errorType, undefined, where);
      else assert.ok(fb.errorType in manifest.errorTypes, `${where}: fouttype ${fb.errorType}`);
      if (step.response) assert.ok(step.response(v).length <= 200, where);
    }
    assert.ok(!step.prompt.includes('undefined'), where);
  }
});

test('interactieve stappen: juist en fout', () => {
  for (const {u, step} of allSteps()) {
    if (step.interactive === 'netto') {
      assert.ok(step.check(step.spect).ok, u.id);
      const r = step.check([]);
      assert.ok(!r.ok && r.errorType in manifest.errorTypes, u.id);
      const all = step.left.map(([, f]) => f);
      assert.equal(step.check(all).errorType, 'toeschouwer-geschrapt', u.id);
    }
    if (step.interactive === 'kloppend') {
      assert.ok(step.check(step.eq.sol).ok, u.id);
      assert.ok(step.check(step.eq.sol.map(c => c * 2)).errorType === 'kloppend-vereenvoudig', u.id);
      const r = step.check(step.eq.species.map(() => 1));
      assert.ok(!r.ok && r.errorType in manifest.errorTypes && !r.html.includes('undefined'), u.id);
    }
  }
});

test('een reeks heeft het gevraagde aantal vragen, van makkelijk naar moeilijk', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const st of C.STATIONS) {
    const s = C.series({stations: [st.key], count: 10, rnd});
    assert.equal(s.length, 10);
    assert.ok(s.every(u => u.station === st.key));
    assert.ok(s[0].level <= s[9].level, st.key);
    assert.equal(new Set(s.map(u => u.id)).size, 10, `${st.key}: dubbele vragen`);
  }
  const mix = C.series({stations: C.STATIONS.map(s => s.key), count: 12, minLevel: 2, rnd});
  assert.equal(new Set(mix.map(u => u.station)).size, 5);
  const again = C.series({stations: ['buitenschil'], count: 9, wrong: ['ion:Mg', 'ion:O', 'trekken:Na-Cl'], rnd});
  assert.equal(again.filter(u => u.again).length, 2, 'foute vragen van vorige keer (enkel uit dit station)');
  assert.ok(again.some(u => u.id === 'ion:Mg'));
  assert.equal(C.series({stations: ['elektronen'], count: 30, rnd}).length, 30, 'meer vragen dan de pool');
});

test('het manifest bevat precies de sleutels van de app', () => {
  assert.deepEqual(Object.keys(manifest.skills).sort(), Object.keys(C.SKILLS).sort());
  assert.deepEqual(Object.keys(manifest.errorTypes).sort(), Object.keys(C.ERRORS).sort());
  assert.deepEqual(Object.keys(manifest.milestones).sort(), Object.keys(C.MILESTONES).sort());
  assert.deepEqual(manifest.settings.stations.options.map(o => o.value), C.STATIONS.map(s => s.key));
  assert.match(manifest.id, /^[a-z0-9-]{2,40}$/);
  assert.ok(manifest.uses.includes('storage'));
});
