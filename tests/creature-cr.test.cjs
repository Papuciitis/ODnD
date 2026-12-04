'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sourcePath = path.resolve(__dirname, '../web/creature-cr.js');

function setup() {
  assert.ok(fs.existsSync(sourcePath), 'The pure creature CR estimator must exist');
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(sourcePath, 'utf8'), context, {filename: 'creature-cr.js'});
  return context.CreatureCR;
}
const fixture = changes => ({hp: 45, ac: 13, attackBonus: 4, saveDC: null, usesSaves: false,
  rounds: [9, 9, 9], block: {pool: 0, check: 0}, healing: 0, flags: [], ...changes});
const numeric = rating => rating.includes('/') ? Number(rating.split('/')[0]) / Number(rating.split('/')[1]) : Number(rating);
const plain = value => JSON.parse(JSON.stringify(value));

test('resistance and stance flags keep their different situational defense warnings',()=>{
  const cr=setup(),resistant=cr.estimate(fixture({flags:['resistance']})),stable=cr.estimate(fixture({flags:['stability']}));
  assert.match(resistant.warnings.join(' '),/party.s damage types/i);
  assert.doesNotMatch(resistant.warnings.join(' '),/forced movement/i);
  assert.match(stable.warnings.join(' '),/forced movement.*Prone/i);
});

test('declared benchmark creature gets separate offense and defense with a provisional range', () => {
  const cr = setup(), result = cr.estimate(fixture());
  assert.equal(result.rating, '1');
  assert.equal(result.offense, '1');
  assert.equal(result.defense, '1');
  assert.deepEqual(plain(result.range), ['1/2', '2']);
  assert.equal(result.confidence, 'provisional');
  assert.ok(result.assumptions.some(line => /provisional/i.test(line)));
  assert.ok(result.assumptions.some(line => /three.round|3.round/i.test(line)));
});

test('round totals average once and no unchosen damage routine is invented', () => {
  const result = setup().estimate(fixture({rounds: [12, 0, 6]}));
  assert.equal(result.metrics.rawDpr, 6);
  assert.equal(result.metrics.adjustedDpr, 6);
  assert.equal(result.offense, '1/2');
});

test('raising declared damage never lowers in-range offense or overall rating', () => {
  const cr = setup();
  const results = [0, 2, 6, 9, 19, 31].map(damage => cr.estimate(fixture({rounds: [damage, damage, damage]})));
  for (let i = 1; i < results.length; i++) {
    assert.ok(numeric(results[i].offense) >= numeric(results[i - 1].offense));
    assert.ok(numeric(results[i].rating) >= numeric(results[i - 1].rating));
  }
  assert.ok(numeric(results.at(-1).offense) > numeric(results[0].offense));
});

test('raising HP changes defense without changing offense', () => {
  const cr = setup();
  const results = [4, 18, 45, 85, 135].map(hp => cr.estimate(fixture({hp})));
  for (let i = 1; i < results.length; i++) {
    assert.ok(numeric(results[i].defense) >= numeric(results[i - 1].defense));
    assert.equal(results[i].offense, '1');
  }
  assert.ok(numeric(results.at(-1).defense) > numeric(results[0].defense));
});

test('AC contributes once to durability and leaves offense alone', () => {
  const cr = setup(), normal = cr.estimate(fixture()), armored = cr.estimate(fixture({ac: 19}));
  assert.equal(normal.metrics.effectiveHp, 45);
  assert.equal(armored.metrics.effectiveHp, 90);
  assert.ok(numeric(armored.defense) > numeric(normal.defense));
  assert.equal(armored.offense, normal.offense);
});

test('attack and save accuracy each modify only their chosen offense mode', () => {
  const cr = setup(), normal = cr.estimate(fixture());
  const accurate = cr.estimate(fixture({attackBonus: 8}));
  assert.ok(accurate.metrics.adjustedDpr > normal.metrics.adjustedDpr);
  assert.equal(accurate.metrics.effectiveHp, normal.metrics.effectiveHp);
  const spell = cr.estimate(fixture({usesSaves: true, attackBonus: null, saveDC: 13}));
  const betterSpell = cr.estimate(fixture({usesSaves: true, attackBonus: -99, saveDC: 17}));
  assert.equal(spell.metrics.adjustedDpr, 9);
  assert.ok(betterSpell.metrics.adjustedDpr > spell.metrics.adjustedDpr);
});

test('Block uses a finite pool and finite incoming hits rather than permanent damage reduction', () => {
  const cr = setup(), one = cr.estimate(fixture({block: {pool: 1, check: 100}}));
  const many = cr.estimate(fixture({block: {pool: 1000, check: 100}}));
  assert.equal(one.metrics.expectedBlocks, 1);
  assert.ok(Math.abs(many.metrics.expectedBlocks - 1.8) < 1e-10);
  assert.ok(Math.abs(many.metrics.blockPrevented - 14.4) < 1e-10);
  assert.ok(many.metrics.expectedBlocks <= many.metrics.incomingHits);
  assert.ok(many.metrics.blockPrevented < 24);
});

test('Block check includes critical disadvantage and finite healing is added only once', () => {
  const cr = setup(), result = cr.estimate(fixture({block: {pool: 1, check: 1}, healing: 6}));
  // Versus DC12, +1 succeeds on 11..20 (1/2); 1/12 of hits are critical at AC13.
  assert.ok(Math.abs(result.metrics.expectedBlocks - 23 / 48) < 1e-10);
  assert.ok(Math.abs(result.metrics.effectiveHp - (51 + 23 / 6)) < 1e-10);
});

test('zero damage does not require an attack and remains offense CR0', () => {
  const result = setup().estimate(fixture({hp: 0, attackBonus: null, rounds: [0, 0, 0]}));
  assert.equal(result.rating, '0');
  assert.equal(result.offense, '0');
  assert.equal(result.metrics.adjustedDpr, 0);
  assert.ok(result.assumptions.some(line => /no damage/i.test(line)));
});

test('missing or malformed combat facts yield an unavailable estimate', () => {
  const cr = setup();
  const invalid = [undefined, {}, fixture({hp: undefined}), fixture({ac: NaN}), fixture({hp: Infinity}),
    fixture({hp: -1}), fixture({hp: '45'}), fixture({rounds: [9, 9]}), fixture({rounds: [9, -1, 9]}),
    fixture({rounds: [9, Infinity, 9]}), fixture({attackBonus: null}), fixture({usesSaves: true, saveDC: null}),
    fixture({block: {pool: 1}}), fixture({block: {pool: -1, check: 4}}), fixture({healing: Infinity}),
    fixture({flags: ['control', null]})];
  for (const facts of invalid) {
    const result = cr.estimate(facts);
    assert.equal(result.rating, null);
    assert.equal(result.range, null);
    assert.equal(result.confidence, 'unavailable');
    assert.ok(result.warnings.length > 0);
    assert.ok(!JSON.stringify(result).includes('NaN'));
  }
});

test('powerful creatures retain numeric offense, defense and overall estimates beyond calibration', () => {
  const cr = setup();
  for (const facts of [fixture({rounds: [500, 500, 500]}), fixture({hp: 1000}), fixture({ac: 40})]) {
    const result = cr.estimate(facts);
    assert.notEqual(result.rating, null);assert.notEqual(result.offense,null);assert.notEqual(result.defense,null);
    assert.ok(result.range.length===2);assert.equal(result.extrapolated,true);
    assert.equal(result.confidence, 'low');
    assert.ok(result.warnings.some(line => /extrapolat/i.test(line)));
  }
  const strong=cr.estimate(fixture({rounds:[500,500,500]}));
  assert.equal(strong.offense,'58','Continue the last declared DPR trend, without silently clamping at CR10 or CR30.');
  assert.equal(strong.rating,'29');assert.deepEqual(plain(strong.range),['26','32']);
});

test('crossing the final comparison center preserves continuity and higher damage never lowers CR',()=>{
  const cr=setup(),results=[68.9,69,69.01,70,100,500,1000,10000].map(damage=>cr.estimate(fixture({hp:160,rounds:[damage,damage,damage]})));
  assert.equal(results[1].rating,results[2].rating);
  assert.equal(results[1].extrapolated,false);assert.equal(results[2].extrapolated,true);
  for(let i=1;i<results.length;i++){
    assert.ok(numeric(results[i].offense)>=numeric(results[i-1].offense));
    assert.ok(numeric(results[i].rating)>=numeric(results[i-1].rating));
    assert.ok(numeric(results[i].range[0])<=numeric(results[i].rating));assert.ok(numeric(results[i].range[1])>=numeric(results[i].rating));
  }
  assert.ok(numeric(results.at(-1).rating)>30);
});

test('extrapolation honors custom upper trends without mutating or filling the table',()=>{
  const cr=setup(),bands=Object.freeze([Object.freeze({rating:'0',hp:4,dpr:1}),Object.freeze({rating:'1',hp:45,dpr:9}),Object.freeze({rating:'2',hp:100,dpr:30})]);
  const before=JSON.stringify(bands),result=cr.estimate(fixture({rounds:[72,72,72]}),bands);
  assert.equal(result.offense,'4');assert.equal(result.extrapolated,true);assert.equal(JSON.stringify(bands),before);
  const fractional=[{rating:'0',hp:1,dpr:1},{rating:'1/2',hp:10,dpr:10}];
  assert.equal(cr.estimate(fixture({hp:10,rounds:[10.01,10.01,10.01]}),fractional).offense,'1/2');
});

test('control and support widen uncertainty without inventing numeric damage from text', () => {
  const cr = setup(), normal = cr.estimate(fixture());
  const complex = cr.estimate(fixture({flags: ['control', 'support', 'aoe', 'reload', 'manual']}));
  assert.equal(complex.rating, normal.rating);
  assert.equal(complex.metrics.adjustedDpr, normal.metrics.adjustedDpr);
  assert.equal(complex.confidence, 'low');
  assert.deepEqual(plain(complex.range), ['1/4', '3']);
  assert.ok(complex.warnings.some(line => /control/i.test(line)));
  assert.ok(complex.warnings.some(line => /reload/i.test(line)));
});

test('repeated estimates leave facts and exposed comparison bands unchanged', () => {
  const cr = setup(), facts = fixture({flags: ['support']}), before = JSON.stringify(facts);
  const bandsBefore = JSON.stringify(cr.bands), first = cr.estimate(facts), second = cr.estimate(facts);
  assert.deepEqual(plain(first), plain(second));
  assert.equal(JSON.stringify(facts), before);
  assert.equal(JSON.stringify(cr.bands), bandsBefore);
  assert.ok(Object.isFrozen(cr.bands));
  assert.ok(Object.isFrozen(cr.bands[0]));
});

test('an explicit comparison table is validated and controls numeric comparisons', () => {
  const cr = setup(), bands = [{rating: '0', hp: 4, dpr: 1}, {rating: '1', hp: 45, dpr: 9}, {rating: '2', hp: 100, dpr: 30}];
  const result = cr.estimate(fixture(), bands);
  assert.equal(result.rating, '1');
  assert.deepEqual(plain(result.range), ['0', '2']);
  for (const malformed of [[], [{rating: '1', hp: 0, dpr: NaN}], [...bands].reverse()]) {
    assert.equal(cr.estimate(fixture(), malformed).confidence, 'unavailable');
  }
});

test('sparse arrays and nonfinite inactive accuracy facts cannot masquerade as complete numeric data', () => {
  const cr = setup(), sparseBands = [{rating: '0', hp: 4, dpr: 1}, , {rating: '2', hp: 100, dpr: 30}];
  for (const facts of [fixture({rounds: new Array(3)}), fixture({flags: new Array(1)}),
    fixture({saveDC: Infinity}), fixture({usesSaves: true, saveDC: 13, attackBonus: NaN})]) {
    assert.equal(cr.estimate(facts).confidence, 'unavailable');
  }
  assert.equal(cr.estimate(fixture(), sparseBands).confidence, 'unavailable');
});

test('overflowing finite totals are unavailable instead of leaking nonfinite metrics', () => {
  const result = setup().estimate(fixture({hp: Number.MAX_VALUE, healing: Number.MAX_VALUE}));
  assert.equal(result.rating, null);
  assert.equal(result.confidence, 'unavailable');
  assert.deepEqual(plain(result.metrics), {});
});

test('mixed attack and save rounds each use their own accuracy reference before averaging', () => {
  const cr = setup(), facts = fixture({rounds: [10, 5.5, 5.5], usesSaves: true, saveDC: 12,
    accuracyByRound: [{usesSaves: false, attackBonus: 4}, {usesSaves: true, saveDC: 12}, {usesSaves: true, saveDC: 12}]});
  const result = cr.estimate(facts);
  // +4 is the attack reference; DC12 fails 45% vs +2, compared with the 50% save reference.
  // (10 + 5.5 * 0.9 + 5.5 * 0.9) / 3 = 199 / 30.
  assert.ok(Math.abs(result.metrics.adjustedDpr - 199 / 30) < 1e-10);
  assert.equal(result.metrics.rawDpr, 7);
  assert.deepEqual(plain(result.metrics.adjustedRounds), [10, 4.95, 4.95]);
});

test('per-round facts work without aggregate accuracy and zero damage needs no accuracy bonus', () => {
  const result = setup().estimate(fixture({rounds: [0, 9, 9], attackBonus: null, saveDC: null,
    accuracyByRound: [{usesSaves: false}, {usesSaves: false, attackBonus: 4}, {usesSaves: true, saveDC: 13}]}));
  assert.equal(result.metrics.adjustedDpr, 6);
  assert.equal(result.offense, '1/2');
});

test('per-round attack bonuses are not replaced with the aggregate attack bonus', () => {
  const result = setup().estimate(fixture({accuracyByRound: [
    {usesSaves: false, attackBonus: 4}, {usesSaves: false, attackBonus: 8}, {usesSaves: false, attackBonus: 4}]}));
  assert.ok(Math.abs(result.metrics.adjustedDpr - 111 / 11) < 1e-10);
});

test('malformed per-round modes or nonfinite bonuses return unavailable rather than a legacy fallback', () => {
  const cr = setup(), attack = {usesSaves: false, attackBonus: 4};
  const invalid = [null, [], [attack, attack], [attack, attack, attack, attack], new Array(3),
    [attack, null, attack], [attack, {}, attack], [attack, {usesSaves: 'false', attackBonus: 4}, attack],
    [attack, {usesSaves: false, attackBonus: Infinity}, attack], [attack, {usesSaves: false, attackBonus: null}, attack],
    [attack, {usesSaves: true, saveDC: null}, attack], [attack, {usesSaves: true, saveDC: NaN}, attack],
    [attack, {usesSaves: false, attackBonus: 4, saveDC: Infinity}, attack]];
  for (const accuracyByRound of invalid) {
    const result = cr.estimate(fixture({accuracyByRound}));
    assert.equal(result.rating, null);
    assert.equal(result.confidence, 'unavailable');
    assert.ok(result.warnings.some(line => /round|accuracy/i.test(line)));
  }
});

test('per-round accuracy is read without altering facts or their nested mode objects', () => {
  const cr = setup(), facts = fixture({rounds: [10, 5.5, 5.5], accuracyByRound: [
    {usesSaves: false, attackBonus: 4}, {usesSaves: true, saveDC: 12}, {usesSaves: true, saveDC: 12}]});
  const before = JSON.stringify(facts), first = cr.estimate(facts), again = cr.estimate(facts);
  assert.deepEqual(plain(first), plain(again));
  assert.equal(JSON.stringify(facts), before);
  assert.ok(Array.isArray(first.metrics.adjustedRounds));
  first.metrics.adjustedRounds[0] = 999;
  assert.equal(cr.estimate(facts).metrics.adjustedRounds[0], 10);
});

test('save success damage raises comparison damage against the existing failed-save benchmark', () => {
  const cr = setup(), results = [0, 0.5, 1].map(saveSuccessFraction => cr.estimate(fixture({
    accuracyByRound: Array.from({length: 3}, () => ({usesSaves: true, saveDC: 13, saveSuccessFraction}))
  })));
  // DC13 fails half the time versus +2: expected damage fractions are 1/2, 3/4, and 1.
  // The original failed-save reference stays 1/2, so raw 9 becomes 9, 13.5, and 18.
  assert.deepEqual(results.map(result => result.metrics.adjustedDpr), [9, 13.5, 18]);
  assert.ok(results[1].metrics.adjustedDpr > results[0].metrics.adjustedDpr);
  assert.deepEqual(plain(results[1].metrics.hitProbabilitiesByRound), [0.75, 0.75, 0.75]);
  assert.deepEqual(plain(results[1].metrics.referenceAccuraciesByRound), [0.5, 0.5, 0.5]);
});

test('automatic round damage exceeds the same damage at benchmark attack accuracy', () => {
  const cr = setup(), normal = cr.estimate(fixture()), automatic = cr.estimate(fixture({
    attackBonus: null, accuracyByRound: [{automatic: true}, {automatic: true}, {automatic: true}]
  }));
  assert.notEqual(automatic.confidence, 'unavailable');
  // +4 versus AC14 hits on 10..20: automatic raw 9 compares as 9 / 0.55.
  assert.ok(Math.abs(automatic.metrics.adjustedDpr - 180 / 11) < 1e-10);
  assert.ok(automatic.metrics.adjustedDpr > normal.metrics.adjustedDpr);
  assert.deepEqual(plain(automatic.metrics.hitProbabilitiesByRound), [1, 1, 1]);
  assert.deepEqual(plain(automatic.metrics.referenceAccuraciesByRound), [0.55, 0.55, 0.55]);
});

test('mixed attack, half-save, and automatic rounds apply their separate damage expectations once', () => {
  const result = setup().estimate(fixture({rounds: [11, 10, 5.5], accuracyByRound: [
    {usesSaves: false, attackBonus: 4},
    {usesSaves: true, saveDC: 13, saveSuccessFraction: 0.5},
    {automatic: true}
  ]}));
  assert.notEqual(result.confidence, 'unavailable');
  assert.deepEqual(plain(result.metrics.adjustedRounds), [11, 15, 10]);
  assert.equal(result.metrics.adjustedDpr, 12);
  assert.ok(Math.abs(result.metrics.rawDpr - 53 / 6) < 1e-10);
});

test('save success fractions must be finite numbers from zero through one even in inactive rounds', () => {
  const cr = setup(), invalid = [-0.01, 1.01, NaN, Infinity, -Infinity, '0.5', null, undefined, true, {}, []];
  for (const saveSuccessFraction of invalid) {
    for (const rounds of [[9, 9, 9], [0, 0, 0]]) {
      const result = cr.estimate(fixture({rounds, accuracyByRound: [
        {usesSaves: true, saveDC: 13, saveSuccessFraction},
        {usesSaves: false, attackBonus: 4}, {usesSaves: false, attackBonus: 4}
      ]}));
      assert.equal(result.confidence, 'unavailable', 'Invalid save success fraction: ' + String(saveSuccessFraction));
      assert.equal(result.rating, null);
      assert.deepEqual(plain(result.metrics), {});
    }
  }
});

test('automatic and save success modes reject contradictory fields rather than silently ignoring them', () => {
  const cr = setup(), attack = {usesSaves: false, attackBonus: 4}, invalid = [
    {automatic: false}, {automatic: 1}, {automatic: 'true'}, {automatic: undefined},
    {automatic: true, usesSaves: false}, {automatic: true, usesSaves: true},
    {automatic: true, usesSaves: undefined}, {automatic: true, attackBonus: 4},
    {automatic: true, attackBonus: null}, {automatic: true, saveDC: 13},
    {automatic: true, saveDC: undefined}, {automatic: true, saveSuccessFraction: 0.5},
    {usesSaves: false, attackBonus: 4, saveSuccessFraction: 0},
    {usesSaves: false, attackBonus: 4, saveSuccessFraction: 0.5},
    {usesSaves: true, saveDC: 13, automatic: false}
  ];
  for (const mode of invalid) {
    const result = cr.estimate(fixture({accuracyByRound: [attack, mode, attack]}));
    assert.equal(result.confidence, 'unavailable', 'Contradictory mode: ' + JSON.stringify(mode));
    assert.equal(result.rating, null);
    assert.ok(result.warnings.some(line => /round|accuracy/i.test(line)));
  }
});

test('new per-round modes preserve frozen inputs and zero-damage rounds need no accuracy bonus', () => {
  const cr = setup(), accuracyByRound = Object.freeze([
    Object.freeze({usesSaves: true, saveSuccessFraction: 0.5}),
    Object.freeze({automatic: true}),
    Object.freeze({usesSaves: true, saveDC: 13, saveSuccessFraction: 0.5})
  ]), facts = Object.freeze(fixture({rounds: Object.freeze([0, 5.5, 10]), accuracyByRound}));
  const before = JSON.stringify(facts), first = cr.estimate(facts), again = cr.estimate(facts);
  assert.notEqual(first.confidence, 'unavailable');
  assert.deepEqual(plain(first.metrics.adjustedRounds), [0, 10, 15]);
  assert.deepEqual(plain(first), plain(again));
  assert.equal(JSON.stringify(facts), before);
  first.metrics.adjustedRounds[1] = 999;
  assert.deepEqual(plain(cr.estimate(facts).metrics.adjustedRounds), [0, 10, 15]);
});

test('declared self-damage reduces base HP before AC scaling without changing offense', () => {
  const cr = setup(), results = [0, 5, 45, 100].map(selfDamage => cr.estimate(fixture({ac: 19, selfDamage})));
  // AC19 doubles equivalent HP; expected self-damage reduces the 45 base HP first.
  assert.deepEqual(results.map(result => result.metrics.effectiveHp), [90, 80, 0, 0]);
  assert.deepEqual(results.map(result => result.metrics.selfDamage), [0, 5, 45, 100]);
  assert.ok(results[1].metrics.effectiveHp < results[0].metrics.effectiveHp);
  assert.ok(results.every(result => result.metrics.adjustedDpr === 9));
  assert.equal(cr.estimate(fixture()).metrics.selfDamage, 0);
});

test('self-damage clamps remaining base HP before adding finite healing and Block protection', () => {
  const result = setup().estimate(fixture({selfDamage: 100, healing: 6, block: {pool: 1, check: 100}}));
  // Base HP clamps to zero before adding 6 healing + 8 blocked damage at reference AC.
  assert.ok(Math.abs(result.metrics.effectiveHp - 14) < 1e-10);
  assert.equal(result.metrics.healing, 6);
  assert.equal(result.metrics.blockPrevented, 8);
});

test('self-damage rejects negative, nonfinite, and nonnumeric values', () => {
  const cr = setup();
  for (const selfDamage of [-1, NaN, Infinity, -Infinity, '5', null, true, [], {}]) {
    const result = cr.estimate(fixture({selfDamage}));
    assert.equal(result.confidence, 'unavailable', 'Invalid self-damage: ' + String(selfDamage));
    assert.equal(result.rating, null);
    assert.deepEqual(plain(result.metrics), {});
  }
});

test('self-damage is read without altering frozen facts', () => {
  const cr = setup(), facts = Object.freeze(fixture({selfDamage: 7})), before = JSON.stringify(facts);
  const first = cr.estimate(facts), again = cr.estimate(facts);
  assert.equal(first.metrics.effectiveHp, 38);
  assert.deepEqual(plain(first), plain(again));
  assert.equal(JSON.stringify(facts), before);
});
