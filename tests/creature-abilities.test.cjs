'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sourcePath = path.resolve(__dirname, '../web/creature-abilities.js');

function setup() {
  assert.ok(fs.existsSync(sourcePath), 'The bounded creature ability resolver must exist');
  const sandbox = vm.createContext({});
  vm.runInContext(fs.readFileSync(sourcePath, 'utf8'), sandbox, {filename: 'creature-abilities.js'});
  return sandbox.CreatureAbilities;
}
const plain = value => JSON.parse(JSON.stringify(value));
const context = changes => ({modifiers: {str: 0, dex: 1, con: 2, int: 3, wis: 2, cha: 0},
  ability: 'int', proficiency: 2, dcBase: 8, slots: {}, areaTargets: 2, recoverFirst: false,
  useShield: false, spellDamageBonus: 0, selfSaveBonuses: {con: 6}, resistances: [], ...changes});
const attack = changes => ({id: 'bolt', name: 'Force Bolt', level: 0, kind: 'attack', action: 'action',
  damage: '1d6', rangeFeet: 30, description: 'A blockable magical bolt.', ...changes});
const heal = changes => ({id: 'heal', name: 'Heal', level: 1, kind: 'heal', action: 'action', spell: 'Heal',
  damage: '1d8', abilityDamage: true, description: 'Touch one creature and heal it.', ...changes});

test('empty selection produces three legal Wait rounds and retains independent slot counts', () => {
  const result = setup().resolve([], context({slots: {'1': 2}}));
  assert.deepEqual(plain(result.rounds), [0, 0, 0]);
  assert.deepEqual(plain(result.accuracyByRound), [{automatic: true}, {automatic: true}, {automatic: true}]);
  for (const field of ['actions', 'bonus_actions', 'reactions', 'spellNames', 'used', 'flags']) {
    assert.deepEqual(plain(result[field]), []);
  }
  assert.equal(result.healing, 0);
  assert.equal(result.blockBonus, 0);
  assert.equal(result.selfDamage, 0);
  assert.deepEqual(plain(result.slotsRemaining), {'1': 2});
  assert.equal(result.routine.length, 3);
  assert.ok(result.routine.every(line => /Wait/i.test(line)));
});

test('two different spells, Shield reserve, and heal-first spend one shared exact-level slot pool', () => {
  const cards = [attack(), attack({id: 'fire', name: 'Fire Burst', level: 1, spell: 'Cone of fire', damage: '2d10'}),
    attack({id: 'force', name: 'Force Burst', level: 1, spell: 'Telekinesis', damage: '2d8'}), heal(),
    {id: 'shield', name: 'Shield', spell: 'Shield', level: 1, kind: 'ward', action: 'reaction', block: 1,
      description: 'React to an incoming attack for one temporary Block.'}];
  const result = setup().resolve(cards, context({slots: {'1': 3}, recoverFirst: true, useShield: true}));
  assert.equal(result.healing, 7.5);
  assert.equal(result.blockBonus, 1);
  assert.equal(result.rounds[0], 0);
  assert.deepEqual([...result.rounds.slice(1)].sort((a, b) => a - b), [3.5, 11]);
  assert.deepEqual(plain(result.slotsRemaining), {'1': 0});
  assert.deepEqual([...result.used].sort(), ['bolt', 'fire', 'heal', 'shield']);
  assert.ok(result.spellNames.includes('Telekinesis'), 'Unused selected spells still appear on the sheet');
});

test('one finite burst supplements the best at-will action without repeating the limited power', () => {
  const result = setup().resolve([
    attack({id: 'burst', name: 'One Fresh Burst', damage: '4d6', uses: 1}), attack({damage: '1d8'})
  ], context());
  assert.deepEqual([...result.rounds].sort((a, b) => a - b), [4.5, 4.5, 14]);
  assert.equal(result.routine.filter(line => /One Fresh Burst/.test(line)).length, 1);
});

test('area half-save damage counts declared enemy targets and never adds alternative attacks', () => {
  const result = setup().resolve([attack({damage: '3d10'}), attack({id: 'cold', name: 'Cold Sphere', kind: 'save',
    save: 'Constitution', damage: '3d6', area: true, halfOnSave: true})], context());
  assert.deepEqual(plain(result.rounds), [21, 21, 21]);
  assert.deepEqual(plain(result.accuracyByRound), Array.from({length: 3}, () =>
    ({usesSaves: true, saveDC: 13, saveSuccessFraction: 0.5})));
  assert.ok(result.flags.includes('aoe'));
  assert.ok(result.routine.every(line => /2.*target/i.test(line)));
});

test('routine maximizes normalized expected damage rather than raw failed-save damage', () => {
  const result = setup().resolve([attack({damage: '4d6', ability: 'str'}),
    attack({id: 'save', name: 'Reliable Flame', kind: 'save', save: 'Dexterity', damage: '2d8', halfOnSave: true})], context());
  // The raw-14 STR attack compares as 14 * .45 / .55; raw-9 half-save compares as 13.5.
  assert.deepEqual(plain(result.rounds), [9, 9, 9]);
  assert.deepEqual(plain(result.used), ['save']);
});

test('self-inclusive split-damage recharge power has one fresh use and applies only matching resistance', () => {
  const wave = {id: 'wave', name: 'Combustion Wave', level: 0, kind: 'save', action: 'action',
    damage: [{dice: '3d6', type: 'fire'}, {dice: '3d6', type: 'thunder'}], save: 'Constitution',
    halfOnSave: true, area: true, selfInclusive: true, recharge: '5–6', description: 'The blast includes the caster.'};
  const result = setup().resolve([wave, attack()], context({modifiers: {...context().modifiers, int: 4}, resistances: ['fire']}));
  assert.deepEqual([...result.rounds].sort((a, b) => a - b), [3.5, 3.5, 42]);
  // DC14 versus own CON+6 fails .35; half on success gives .675.
  // Only 10.5 fire is halved; 10.5 thunder remains, for 15.75 * .675.
  assert.ok(Math.abs(result.selfDamage - 10.63125) < 1e-10);
  assert.equal(result.routine.filter(line => /Combustion Wave/.test(line)).length, 1);
  assert.match(result.actions.find(row => /Combustion Wave/.test(row.name)).description, /recharge.*5–6/i);
});

test('two printed attacks form one action without granting two actions or two slot payments', () => {
  const result = setup().resolve([attack({id: 'blast', name: 'Twin Fire Blast', attacks: 2, damage: '3d6',
    spell: 'Pyromancy', level: 2})], context({slots: {'2': 1}}));
  assert.deepEqual(plain(result.rounds), [21, 0, 0]);
  assert.deepEqual(plain(result.slotsRemaining), {'2': 0});
  assert.match(result.actions[0].description, /2 attacks/i);
});

test('card Wisdom overrides the default casting ability for damage, attack bonus, and DC', () => {
  const result = setup().resolve([attack({ability: 'wis', abilityDamage: true, damage: '2d6'}),
    attack({id: 'judgment', name: 'Judgment', kind: 'save', save: 'Wisdom', ability: 'wis', damage: '1d6'})],
  context({proficiency: 3, modifiers: {...context().modifiers, int: 1, wis: 4}}));
  assert.deepEqual(plain(result.rounds), [11, 11, 11]);
  assert.deepEqual(plain(result.accuracyByRound[0]), {usesSaves: false, attackBonus: 7});
  assert.match(result.actions.find(row => /Judgment/.test(row.name)).description, /DC 15/);
});

test('support powers render save DCs from their own abilities without adding damage', () => {
  const result = setup().resolve([
    {id: 'rings', name: 'Rings of Binding', level: 0, kind: 'support', action: 'action',
      save: 'Strength', ability: 'wis', description: 'A failed save binds the target.'},
    {id: 'burp', name: 'Intoxicating Burp', level: 0, kind: 'support', action: 'bonus',
      save: 'Constitution', ability: 'con', description: 'A failed save sickens the target.'}
  ], context({proficiency: 3, modifiers: {...context().modifiers, int: 1, wis: 4}}));
  assert.match(result.actions[0].description, /Strength save DC 15/);
  assert.match(result.bonus_actions[0].description, /Constitution save DC 13/);
  assert.deepEqual(plain(result.rounds), [0, 0, 0]);
});

test('explicit unblockable attacks retain their attack roll and suppress only the Block DC', () => {
  const cards = [attack({id: 'harm', name: 'Harm', flags: ['unblockable'], description: 'A harmful touch.'}), attack({id: 'ordinary'})];
  const result = setup().resolve(cards, context());
  const harm = result.actions.find(row => row.name === 'Harm').description;
  const ordinary = result.actions.find(row => row.name === 'Force Bolt').description;
  assert.match(harm, /Attack \+5/);
  assert.match(harm, /cannot be blocked/i);
  assert.doesNotMatch(harm, /Block DC/);
  assert.match(ordinary, /Attack \+5; Block DC 13/);
  assert.deepEqual(plain(result.rounds), [3.5, 3.5, 3.5]);
  assert.deepEqual(plain(result.accuracyByRound[0]), {usesSaves: false, attackBonus: 5});
});

test('a save name on a support card must name a supported ability', () => {
  const abilities = setup();
  for (const save of ['Mind', '', null, 42, 'constructor', '__proto__']) {
    assert.throws(() => abilities.resolve([
      {id: 'support', name: 'Binding', level: 0, kind: 'support', action: 'action', save,
        description: 'The target must save.'}
    ], context()));
  }
});

test('all selected powers render in their action groups with full-round costs and honest finite uses', () => {
  const cards = [attack({id: 'full', name: 'Great Exhalation', action: 'full-round', damage: '4d6', uses: 1,
    description: 'The source requires a whole turn.'}), attack(),
    {id: 'rally', name: 'Rally', level: 0, kind: 'support', action: 'bonus', uses: 1, description: 'An ally gains a bonus.'},
    {id: 'guard', name: 'Guard', level: 0, kind: 'ward', action: 'reaction', uses: 1, description: 'Guard one ally.'}];
  const result = setup().resolve(cards, context());
  assert.equal(result.actions.length, 2);
  assert.equal(result.bonus_actions.length, 1);
  assert.equal(result.reactions.length, 1);
  assert.match(result.actions[0].description, /full.round.*no bonus.*move/i);
  assert.match(result.actions[0].description, /whole turn/);
  assert.doesNotMatch(result.actions[0].name + result.actions[0].description, /1\s*\/\s*rest|once per rest/i);
  assert.ok(!result.used.includes('rally'));
  assert.ok(!result.used.includes('guard'));
  assert.equal(result.blockBonus, 0);
});

test('focus damage is added once per cast rather than per target or attack and never to healing', () => {
  const abilities = setup(), result = abilities.resolve([attack({attacks: 2, damage: '2d6', area: true, spell: 'Pyromancy'})],
    context({spellDamageBonus: 2}));
  assert.deepEqual(plain(result.rounds), [30, 30, 30]);
  const recovery = abilities.resolve([heal()], context({slots: {'1': 1}, recoverFirst: true, spellDamageBonus: 2}));
  assert.equal(recovery.healing, 7.5);
  assert.deepEqual(plain(recovery.rounds), [0, 0, 0]);
  assert.doesNotMatch(recovery.actions[0].description, /damage once per cast/);
});

test('support and unused healing render without inventing outgoing damage or recovery', () => {
  const result = setup().resolve([heal(),
    {id: 'prayer', name: 'Battle Prayer', level: 2, kind: 'support', action: 'bonus', spell: 'Battle prayer',
      description: 'Grant allies the stated save bonus.'}], context({slots: {'1': 2, '2': 1}}));
  assert.deepEqual(plain(result.rounds), [0, 0, 0]);
  assert.equal(result.healing, 0);
  assert.deepEqual(plain(result.slotsRemaining), {'1': 2, '2': 1});
  assert.ok(result.flags.includes('support'));
  assert.equal(result.actions.length, 1);
  assert.equal(result.bonus_actions.length, 1);
});

test('malformed dice, costs, uses, targets, slot pools, and unbounded healing are rejected', () => {
  const abilities = setup();
  const invalidCards = ['d6', '1d1', '0d6', '2d6+3', '101d6'].map(damage => attack({damage}));
  invalidCards.push(attack({level: -1}), attack({level: 1.5}), attack({action: 'free'}), attack({attacks: 0}),
    attack({attacks: null}),
    attack({damage: undefined}), attack({parts: [{dice: '1d6', type: 'fire'}]}),
    attack({damage: undefined, parts: [{dice: '1d6', type: 'fire'}]}),
    attack({damage: []}), attack({damage: [{dice: 'not dice', type: 'fire'}]}),
    attack({damage: [{dice: '1d6'}]}), heal({level: 0}),
    attack({uses: -1}), attack({uses: 1.5}), attack({uses: Infinity}), attack({uses: '1'}));
  for (const card of invalidCards) assert.throws(() => abilities.resolve([card], context()));
  for (const count of [-1, 0.5, Infinity, NaN, null, '2']) {
    assert.throws(() => abilities.resolve([attack()], context({slots: {'1': count}})));
  }
  for (const areaTargets of [0, -1, 0.5, Infinity, '2', null]) {
    assert.throws(() => abilities.resolve([attack()], context({areaTargets})));
  }
  for (const changes of [{slots: null}, {dcBase: null}, {spellDamageBonus: null}, {selfSaveBonuses: null}]) {
    assert.throws(() => abilities.resolve([attack()], context(changes)));
  }
});

test('unaffordable exact-level spells remain visible and never consume higher-level slots', () => {
  const result = setup().resolve([attack({id: 'one', name: 'Level One', level: 1, spell: 'Telekinesis', damage: '4d6'}),
    attack()], context({slots: {'2': 3}}));
  assert.deepEqual(plain(result.rounds), [3.5, 3.5, 3.5]);
  assert.deepEqual(plain(result.slotsRemaining), {'2': 3});
  assert.equal(result.actions.length, 2);
  assert.match(result.actions[0].description, /shared.*level 1|level 1.*shared/i);
});

test('heal-first maximizes recovery then preserves slots for the best remaining damage', () => {
  const result = setup().resolve([heal({damage: '2d6', abilityDamage: false}),
    heal({id: 'brew', name: 'Divine Brew', spell: undefined, level: 0, damage: '2d6', abilityDamage: false,
      uses: 1, temporary: true}), attack({id: 'burst', name: 'Burst', level: 1, damage: '3d6'}), attack()],
  context({slots: {'1': 1}, recoverFirst: true}));
  assert.equal(result.healing, 7);
  assert.equal(result.rounds[0], 0);
  assert.deepEqual([...result.rounds.slice(1)].sort((a, b) => a - b), [3.5, 10.5]);
  assert.ok(result.used.includes('brew'));
  assert.ok(!result.used.includes('heal'));
  assert.match(result.actions.find(row => /Divine Brew/.test(row.name)).description, /temporary/i);
});

test('unaffordable healing and Shield reserve fall back to offense without free resource benefits', () => {
  const result = setup().resolve([heal(), attack(),
    {id: 'shield', name: 'Shield', spell: 'Shield', level: 1, kind: 'ward', action: 'reaction', block: 1,
      description: 'A finite reaction.'}], context({recoverFirst: true, useShield: true}));
  assert.equal(result.healing, 0);
  assert.equal(result.blockBonus, 0);
  assert.deepEqual(plain(result.rounds), [3.5, 3.5, 3.5]);
});

test('ordinary weapon fallback competes as one action and receives no spell focus bonus', () => {
  const result = setup().resolve([attack()], context({spellDamageBonus: 1,
    weapon: {name: 'Battle axe', damage: 5, attackBonus: 4, count: 2}}));
  assert.deepEqual(plain(result.rounds), [10, 10, 10]);
  assert.ok(result.routine.every(line => /Battle axe/.test(line)));
  assert.deepEqual(plain(result.used), []);
  assert.equal(result.actions.length, 1);
});

test('frozen cards and context remain unchanged and returned arrays do not alias later resolves', () => {
  const abilities = setup(), cards = Object.freeze([Object.freeze(attack({uses: 1}))]);
  const inputs = context({slots: Object.freeze({'1': 2}), modifiers: Object.freeze(context().modifiers)});
  Object.freeze(inputs);
  const before = JSON.stringify({cards, inputs}), first = abilities.resolve(cards, inputs), again = abilities.resolve(cards, inputs);
  assert.deepEqual(plain(first), plain(again));
  assert.equal(JSON.stringify({cards, inputs}), before);
  first.rounds[0] = 999;
  first.slotsRemaining['1'] = 999;
  assert.deepEqual(plain(abilities.resolve(cards, inputs)), plain(again));
});

test('automatic power damage competes using the original attack benchmark rather than raw totals', () => {
  const result = setup().resolve([attack({damage: '2d6'}),
    attack({id: 'auto', name: 'Unerring Ember', kind: 'automatic', damage: '1d8'})], context());
  // Raw 4.5 automatic compares as 4.5/.55, above raw-7 +5 attack at 7*.6/.55.
  assert.deepEqual(plain(result.rounds), [4.5, 4.5, 4.5]);
  assert.deepEqual(plain(result.accuracyByRound), [{automatic: true}, {automatic: true}, {automatic: true}]);
});
