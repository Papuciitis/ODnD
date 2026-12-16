'use strict';

// Read-only live-catalog audit probes. Run: node reference/audits/2026-12-16/audit-engine-repros.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let root = __dirname;
while (!fs.existsSync(path.join(root, 'FOR_AI.md')) && path.dirname(root) !== root) root = path.dirname(root);
const vm = require(path.join(root, 'tests/helpers/context.cjs'));
const {metadata, catalog} = require(path.join(root, 'tests/helpers/compiled-assets.cjs')).live();
const browser = vm.createContextFor('live', {crypto: require('node:crypto').webcrypto});
for (const name of ['entry-order', 'character-state', 'character-effects', 'character-equipment', 'character-casting',
  'character-prerequisites', 'character-automation', 'character-checks', 'character-actions', 'magic-items',
  'character-feats', 'character-rules', 'character-builder']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'web', name + '.js'), 'utf8'), browser, {filename: name + '.js'});
}
const rules = browser.CharacterRules.create(metadata, catalog);
const State = browser.CharacterState;
const Casting = browser.CharacterCasting;
const failures = [];
function probe(name, run) {
  try { run(); console.log('PASS:', name); }
  catch (error) { failures.push(name); console.log('FAIL:', name, '\n ', error.message); }
}

probe('a class spell retains its separately granted Arcane Insight casting route', () => {
  const wizard = metadata.classes.find(row => row.name === 'Wizard');
  let c = rules.enable(State.normalizeCharacter({level: 3, abilities: {int: 16}}));
  c.build.classId = wizard.id;
  let d = rules.derive(c);
  const asi = d.choices.find(group => group.label === 'Ability score improvement');
  c.build.choices[asi.id] = [asi.featureId + ':feat'];
  d = rules.derive(c);
  const group = d.choices.find(group => group.kind === 'feat');
  const feat = group.options.find(option => option.name === 'Arcane Insight');
  assert.ok(feat, 'live Arcane Insight is available');
  c.build.choices[group.id] = [feat.id];
  d = rules.derive(c);
  const source = d.featPlan.sources.find(source => source.name === 'Arcane Insight');
  const spec = d.featPlan.specs[source.id];
  const first = spec.fields.find(field => field.key === 'learn-first').options[0];
  const cantrip = spec.fields.find(field => field.key === 'learn-cantrip').options[0];
  c.build.featChoices[source.id] = {upgrade: ['int'], 'learn-first': [first.id], 'learn-cantrip': [cantrip.id]};
  c.spells.push({id: 'audit-class-spell', entryId: first.id, name: first.name, prepared: true, classId: wizard.id});
  const declaredGrant = rules.derive(c).featPlan.spells.find(row => row.entryId === first.id);
  assert.equal(declaredGrant.ruleCasting.resource, 'restDice');
  const reconciled = rules.reconcile(c);
  const rows = reconciled.spells.filter(row => row.entryId === first.id);
  console.log('  spell:', first.name, '| declaration routes:', JSON.stringify(declaredGrant.ruleCasting),
    '| saved row sources:', rows.map(row => row.featSource || 'class'));
  assert.ok(rows.some(row => row.id === declaredGrant.id), 'reconcile drops the distinct feat row because its entryId matches the existing class row');
  const entry = catalog.find(section => section.key === 'spells').entries.find(entry => Casting.spellId(entry) === first.id);
  assert.ok(rows.some(row => Casting.castOptions(reconciled, rules.derive(reconciled), entry, row).some(option => option.poolId === 'feat:rest')));
});

probe('Relic cross-type training is not presented as an unconditional ancestry skill', () => {
  const race = metadata.races.find(row => row.name === 'Relic');
  const c = rules.enable(State.createCharacter());
  c.build.raceId = race.id;
  c.build.classId = metadata.classes.find(row => row.name === 'Wizard').id;
  c.build.weaponGroups = ['light blades']; // Choose the printed weapon-group alternative.
  const d = rules.derive(c);
  let html = '';
  const builder = browser.CharacterBuilder.create({rules, show: (_title, body) => { html = body; }});
  builder.start(c);
  builder.handleAction('builder-step', {dataset: {builderStep: 'Review'}});
  console.log('  printed training:', race.proficiencies[0], '| forced ancestry skills:', d.raceSkillCount,
    '| mandatory-skill warning:', html.includes('Relic: choose 1 ancestry skill'));
  assert.equal(d.raceSkillCount, 0, 'Relic can instead choose a tool or weapon group, but the prose heuristic makes one skill mandatory');
});

probe('a Wizard trained with a throwable dagger can qualify for Quick Throw', () => {
  const c = rules.enable(State.normalizeCharacter({level: 3, abilities: {dex: 14}}));
  c.build.classId = metadata.classes.find(row => row.name === 'Wizard').id;
  const dagger = catalog.find(section => section.key === 'items').entries.find(entry => entry.name === 'Dagger');
  const feat = catalog.find(section => section.key === 'feats').entries.find(entry => entry.name === 'Quick Throw');
  c.inventory.push({id: 'audit-dagger', entryId: dagger.entryId, name: dagger.name, quantity: 1, equipped: true});
  const d = rules.derive(c);
  assert.equal(browser.CharacterEquipment.weaponTrained(dagger, {}, d), true);
  assert.ok(d.attacks.some(attack => attack.name === 'Dagger (thrown)' && attack.trained));
  const eligibility = browser.CharacterPrerequisites.evaluate(feat,
    browser.CharacterPrerequisites.context(c, d, catalog, c.level, d.abilities, metadata));
  console.log('  trained weapon:', dagger.name, '| properties:', dagger.details.properties.join(', '),
    '| Quick Throw:', JSON.stringify(eligibility));
  assert.equal(eligibility.eligible, true, 'the throwing-weapon candidate matcher misses the actual throw property on the proficient dagger');
});

console.log('\nAudit findings reproduced:', failures.length);
process.exitCode = failures.length ? 1 : 0;
