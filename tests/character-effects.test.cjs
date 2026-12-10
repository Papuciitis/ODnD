'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('./helpers/context.cjs');

const root = path.resolve(__dirname, '..');
const publishedCatalog = require('./helpers/catalog.cjs')();
const published = require('./helpers/compiled-assets.cjs').fixture().metadata;
const copy = value => JSON.parse(JSON.stringify(value));

function setup(className, level = 1, raceName = 'Human') {
  const context = vm.createContext({crypto: require('node:crypto').webcrypto});
  for (const name of ['entry-order', 'character-state', 'character-effects', 'character-equipment', 'character-casting', 'character-prerequisites', 'character-automation', 'character-feats', 'character-rules', 'character-builder']) {
    vm.runInContext(fs.readFileSync(path.join(root, 'web', name + '.js'), 'utf8'), context);
  }
  const metadata = copy(published);
  const catalog = copy(publishedCatalog);
  const rules = context.CharacterRules.create(metadata, catalog);
  const c = rules.enable(context.CharacterState.normalizeCharacter({level, abilities: {str:14, dex:14, con:14, int:14, wis:14, cha:14}}));
  const owner = metadata.classes.find(row => row.name === className);
  c.build.classId = owner.id;
  c.build.raceId = metadata.races.find(row => row.name === raceName).id;
  return {context, metadata, catalog, rules, c, owner, derive: () => rules.derive(c)};
}

function rawOption(owner, featureName, optionName) {
  const feature = (owner.features || owner.traits).find(row => row.name === featureName);
  const option = feature.choices.flatMap(group => group.options).find(row => row.name === optionName);
  assert.ok(option, optionName);
  return option;
}

function select(h, option) {
  const group = h.derive().choices.find(row => row.options.some(item => item.id === option.id));
  assert.ok(group, option.name + ' must be available');
  h.c.build.choices[group.id] = [option.id];
  return () => { delete h.c.build.choices[group.id]; };
}

function archetype(h, name, slot = 0) {
  const owner = h.metadata.archetypes.find(row => row.name === name);
  h.c.build.archetypes[slot] = owner.id;
  return owner;
}

function background(h, name) {
  const entry = h.catalog.find(row => row.key === 'backgrounds').entries.find(row => row.name === name);
  h.c.build.backgroundId = h.context.RuleIdentity.entryId('backgrounds', entry);
  return h.c.build.backgroundId;
}

test('renamed Noble-line applies the declared Persuasion bonus and withdraws with the trait', () => {
  const h = setup('Fighter', 1, 'elf');
  const elf = h.metadata.races.find(row => row.id === h.c.build.raceId);
  const trait = rawOption(elf, 'Elven traits', 'Noble-line');
  trait.name = 'Unfamiliar lineage';
  trait.details = 'The player can read this new description.';
  const before = h.derive().skillBonuses.Persuasion;
  const clear = select(h, trait);
  assert.equal(h.derive().skillBonuses.Persuasion, before + 1);
  clear();
  assert.equal(h.derive().skillBonuses.Persuasion, before);
});

test('renamed Relic drawbacks remove only their stated defenses and grant the printed save penalties', () => {
  const h = setup('Fighter', 1, 'Relic');
  const relic = h.metadata.races.find(row => row.id === h.c.build.raceId);
  const before = h.derive();
  assert.ok(before.immunities.includes('sleep'));
  assert.ok(before.resistances.includes('cold'));
  assert.ok(before.resistances.includes('psychic'));
  for (const [name, field, defense] of [
    ['fading spark', 'immunities', 'sleep'],
    ['air-dependence', 'resistances', 'cold'],
    ['interference', 'resistances', 'psychic']
  ]) {
    const option = rawOption(relic, 'Relic downside', name);
    option.name = 'Unfamiliar drawback ' + name;
    const clear = select(h, option);
    const d = h.derive();
    assert.deepEqual(copy(d[field]), copy(before[field].filter(type => type !== defense)));
    for (const skill of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
      assert.equal(d.saveBonuses[skill], before.saveBonuses[skill] - Number(name === 'fading spark' && ['int','wis','cha'].includes(skill)));
    }
    clear();
    assert.deepEqual(copy(h.derive()[field]), copy(before[field]));
  }
});

test('renamed Armored core applies AC and combat-start temporary Block', () => {
  const h = setup('Fighter', 1, 'Relic');
  const relic = h.metadata.races.find(row => row.id === h.c.build.raceId);
  const option = rawOption(relic, 'Relic aspect', 'Armored core');
  option.name = 'Unregistered shell';
  const before = h.derive();
  const clear = select(h, option);
  const d = h.derive();
  assert.equal(d.armorClass, before.armorClass + 2);
  assert.equal(d.blockMaximum, before.blockMaximum);
  assert.equal(d.combatFloor, before.combatFloor);
  assert.equal(h.rules.startCombat(h.c).resources.tempBlock.current, 1);
  clear();
  assert.equal(h.rules.startCombat(h.c).resources.tempBlock.current, 0);
});

test('renamed Monk Strength training applies ability and save proficiency', () => {
  const h = setup('Monk', 3);
  const option = rawOption(h.owner, 'Monk training', 'Strength training');
  option.name = 'Unregistered conditioning';
  const before = h.derive();
  assert.equal(before.saves.str, false);
  const clear = select(h, option);
  assert.equal(h.derive().abilities.str, before.abilities.str + 2);
  assert.equal(h.derive().saves.str, true);
  clear();
  assert.equal(h.derive().abilities.str, before.abilities.str);
  assert.equal(h.derive().saves.str, false);
  option.name = 'Strength training';
  select(h, option);
  delete h.metadata.automation.sources[option.automationId];
  assert.equal(h.derive().abilities.str, before.abilities.str);
  assert.equal(h.derive().saves.str, false);
});

for (const [name, feature5, feature6] of [
  ['Disciple', 'Sense aura', 'Disciple insights'],
  ['Brawler', 'Power attack', 'Extra brawler trait'],
  ['Hex warrior', 'Hex warrior I', 'Hex warrior II']
]) {
  test(name + ' is selectable at Monk 4 and its features unlock at Monk 5 and 6', () => {
    const h = setup('Monk', 4);
    let html = '';
    const builder = h.context.CharacterBuilder.create({rules: h.rules, show: (_title, body) => { html = body; }});
    builder.start(h.c);
    builder.handleAction('builder-step', {dataset: {builderStep: 'Class'}});
    const owner = h.metadata.archetypes.find(row => row.name === name);
    assert.equal(owner.archetypeLevel, 4);
    const archetypeMenu = html.match(/<select data-builder-path="build\.archetypes\.0">([\s\S]*?)<\/select>/)?.[1];
    assert.ok(archetypeMenu?.includes('>' + name + '</option>'), name + ' appears in the level-4 archetype menu');
    builder.handleChange({dataset: {builderPath: 'build.archetypes.0'}, value: owner.id});
    assert.ok(html.includes(' selected>') && html.includes(name + ': source details'));
    archetype(h, name);
    assert.ok(h.derive().eligibleArchetypes.some(row => row.id === owner.id));
    const hasFeature = feature => h.derive().features.some(row => row.parent === name && row.name === feature);
    assert.equal(hasFeature(feature5), false);
    assert.equal(hasFeature(feature6), false);
    h.c.level = 5;
    assert.equal(hasFeature(feature5), true);
    assert.equal(hasFeature(feature6), false);
    h.c.level = 6;
    assert.equal(hasFeature(feature6), true);
    if (name === 'Disciple') {
      const before = h.derive().restMaximum;
      const clear = select(h, rawOption(owner, feature6, 'Calm mind'));
      assert.equal(h.derive().restMaximum, before + 2);
      clear();
      assert.equal(h.derive().restMaximum, before);
    }
  });
}

test('background rest floors combine by maximum and apply after adjustments to a manual base', () => {
  const h = setup('Fighter');
  const id = background(h, 'Mana-burn survivor');
  assert.equal(h.derive().restMaximum, 1);
  const rule = h.metadata.automation.sources[id];
  assert.ok(rule, 'Mana-burn survivor must declare its adjustment and floor');
  rule.effects.push({add: {restDiceMinimum: 2}}, {add: {restDiceMinimum: 2}});
  assert.equal(h.derive().restMaximum, 2);
  const feature = h.owner.features.find(row => row.level === 1 && !row.automationId);
  h.metadata.automation.sources[feature.id] = {effects: [{add: {restDiceMinimum: 2}}]};
  assert.equal(h.derive().restMaximum, 2);
  h.c.build.health.restMode = 'manual';
  h.c.build.health.baseRestDice = 8;
  h.c.build.health.restAdjustment = -1;
  assert.equal(h.derive().restMaximum, 6);
  assert.equal(h.derive().restPools[0].max, 6);
  h.c.build.health.restAdjustment = -8;
  assert.equal(h.derive().restMaximum, 2);
  h.c.build.backgroundId = '';
  delete h.metadata.automation.sources[feature.id];
  assert.equal(h.derive().restMaximum, 0);
});

test('the three positive background adjustments change the ordinary rest maximum by one', () => {
  const h = setup('Fighter');
  for (const name of ['Ashlander', 'Conduit', 'Test subject']) {
    background(h, name);
    assert.equal(h.derive().restMaximum, 2, name);
  }
  h.c.build.backgroundId = '';
  assert.equal(h.derive().restMaximum, 1);
});

test('renamed Graymage rest penalty stays in its own typed pool', () => {
  const h = setup('Fighter', 8);
  const sorcerer = h.metadata.classes.find(row => row.name === 'Sorcerer');
  h.c.build.classOrder = [...Array(2).fill(h.owner.id), ...Array(6).fill(sorcerer.id)];
  const graymage = h.metadata.archetypes.find(row => row.name === 'Graymage');
  h.c.build.classArchetypes[sorcerer.id] = [graymage.id];
  const option = rawOption(graymage, 'Graymage trait', 'Graymage staff');
  option.name = 'Unregistered staff';
  option.details = 'A different description.';
  option.ownDetails = option.details;
  const clear = select(h, option);
  const pool = owner => h.derive().restPools.find(row => row.classId === owner.id);
  assert.equal(pool(h.owner).max, 2);
  assert.equal(pool(sorcerer).die, sorcerer.hitDie);
  assert.equal(pool(sorcerer).max, 5);
  clear();
  assert.equal(pool(sorcerer).max, 6);
});

test('Enlightened one grants class-owned rest dice and occult slots together', () => {
  const h = setup('Wizard', 12);
  const occultist = h.metadata.classes.find(row => row.name === 'Occultist');
  h.c.build.classOrder = [h.owner.id, ...Array(11).fill(occultist.id)];
  const devotee = h.metadata.archetypes.find(row => row.name === 'Devotee');
  h.c.build.classArchetypes[occultist.id] = ['', devotee.id];
  const option = rawOption(devotee, 'Cult tradition', 'Enlightened one');
  option.name = 'Unregistered tradition';
  option.details = 'A different description.';
  option.ownDetails = option.details;
  const slots = d => d.castings.find(row => row.classId === occultist.id).pools[0].max;
  const before = h.derive();
  const clear = select(h, option);
  const d = h.derive();
  assert.equal(d.restMaximum, before.restMaximum + 2);
  assert.equal(d.restPools.find(row => row.classId === h.owner.id).max, 1);
  assert.equal(d.restPools.find(row => row.classId === occultist.id).max, 13);
  assert.equal(slots(d), slots(before) + 2);
  assert.deepEqual(copy(d.casting.pools), copy(before.casting.pools));
  clear();
  assert.equal(h.derive().restMaximum, before.restMaximum);
  assert.equal(slots(h.derive()), slots(before));
});

test('Arcane ascension follows Sorcerer thresholds after a rename, and prose does not grant capacity', () => {
  const h = setup('Sorcerer', 12);
  const fighter = h.metadata.classes.find(row => row.name === 'Fighter');
  const option = rawOption(h.owner, 'Innate magic', 'Arcane ascension');
  option.name = 'Unregistered ascension';
  option.details = 'A different description.';
  option.ownDetails = option.details;
  const source = h.owner.features.find(row => row.name === 'Innate magic');
  source.details = 'Your MP maximum is increased by 27. Your rest dice maximum is increased by 29.';
  const mp = d => d.casting.pools.find(row => row.label === 'Metamagic points')?.max;
  for (const [classLevel, amount] of [[3, 0], [4, 1], [7, 1], [8, 4]]) {
    h.c.build.classOrder = [...Array(classLevel).fill(h.owner.id), ...Array(12 - classLevel).fill(fighter.id)];
    const d = h.derive();
    const before = classLevel < 4 ? undefined : h.context.CharacterState.abilityModifier(d.abilities.cha) + d.proficiency;
    assert.equal(mp(d), before);
    assert.equal(d.restMaximum, 12);
    const clear = select(h, option);
    assert.equal(mp(h.derive()), before === undefined ? undefined : before + amount);
    clear();
    assert.equal(mp(h.derive()), before);
  }
});


function metamagicBonus(h) {
  const d = h.derive();
  const pool = d.casting.pools.find(row => row.label === 'Metamagic points');
  return pool.max - h.context.CharacterState.abilityModifier(d.abilities.cha) - d.proficiency;
}

test('Arcanist and Graymage grant their printed Metamagic amounts and withdraw option bonuses', () => {
  const h = setup('Sorcerer', 4);
  const arcanist = archetype(h, 'Arcanist');
  assert.equal(metamagicBonus(h), 0);
  h.c.level = 5;
  assert.equal(metamagicBonus(h), 3);
  assert.ok(!h.derive().choices.some(group => group.featureName === 'Arcanist traits'));
  h.c.level = 6;
  const clearArcanist = select(h, rawOption(arcanist, 'Arcanist traits', 'Cantrip manipulation'));
  assert.equal(metamagicBonus(h), 4);
  clearArcanist();
  assert.equal(metamagicBonus(h), 3);

  const graymage = archetype(h, 'Graymage');
  assert.equal(metamagicBonus(h), 0);
  const clearGraymage = select(h, rawOption(graymage, 'Graymage trait', 'Metamagic interface'));
  assert.equal(metamagicBonus(h), 5);
  clearGraymage();
  assert.equal(metamagicBonus(h), 0);
});

test('Warmage Power training and owned method upgrades grant the printed Metamagic amounts', () => {
  const h = setup('Sorcerer', 5);
  const warmage = archetype(h, 'Warmage');
  const clearManaBurn = select(h, rawOption(warmage, 'Warmage method', 'Mana-burn'));
  assert.equal(metamagicBonus(h), 1);
  assert.equal(h.derive().restMaximum, 5);
  h.c.level = 6;
  assert.equal(metamagicBonus(h), 2);
  assert.equal(h.derive().restMaximum, 7);
  clearManaBurn();

  for (const method of ['Aura-consumption', 'Warmage channeling']) {
    const clear = select(h, rawOption(warmage, 'Warmage method', method));
    h.c.level = 6;
    assert.equal(metamagicBonus(h), 1);
    h.c.level = 7;
    assert.equal(metamagicBonus(h), 2);
    clear();
    assert.equal(metamagicBonus(h), 1);
  }
  h.c.build.archetypes = [];
  assert.equal(metamagicBonus(h), 0);
  assert.equal(h.derive().restMaximum, 7);
});

test('Ascended form keeps its optional routine record and uses a table rest adjustment', () => {
  const h = setup('Monk', 7);
  const ascendant = archetype(h, 'Ascendant', 1);
  const option = rawOption(ascendant, 'Higher path', 'Ascended form');
  const before = h.derive();
  const clear = select(h, option);
  let d = h.derive();
  assert.equal(d.restMaximum, before.restMaximum);
  assert.deepEqual(copy(d.abilities), copy(before.abilities));
  const source = d.featPlan.sources.find(row => row.optionId === option.id);
  const spec = d.featPlan.specs[source.id];
  assert.ok(spec.fields.some(row => row.key === 'agreed-routine' && row.optional));
  assert.ok(spec.notes.some(note => /Table adjustments.*Perfected form/.test(note)));
  h.c.build.featChoices[source.id] = {'agreed-routine': ['A morning meditation agreed with the GM']};
  d = h.derive();
  assert.deepEqual(copy(d.featPlan.specs[source.id].values['agreed-routine']), ['A morning meditation agreed with the GM']);
  assert.equal(d.restMaximum, before.restMaximum);
  h.c.build.health.restAdjustment = -1;
  assert.equal(h.derive().restMaximum, before.restMaximum - 1);
  h.c.level = 10;
  h.c.build.health.restAdjustment = 0;
  d = h.derive();
  assert.ok(d.choices.some(group => group.options.some(row => /Perfected form/.test(row.name) && group.selected.includes(row.id))));
  assert.equal(d.restMaximum, 12);
  clear();
  assert.equal(h.derive().featPlan.specs[source.id], undefined);
});
