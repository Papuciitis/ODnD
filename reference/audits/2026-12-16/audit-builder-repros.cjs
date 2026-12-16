'use strict';

// Read-only audit probes. Loads the current site data and existing DOM harness
// into memory; does not change sources, saved browser data, or game rules.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
let root = __dirname;
while (!fs.existsSync(path.join(root, 'FOR_AI.md')) && path.dirname(root) !== root) root = path.dirname(root);
process.chdir(root);
const vm = require(path.join(root, 'tests/helpers/context.cjs'));
vm.createContext = (...args) => vm.createContextFor('live', ...args);
const assets = require(path.join(root, 'tests/helpers/compiled-assets.cjs')).live();
const testFile = path.join(root, 'tests/character-events.test.cjs');
const harness = new Module(testFile, module);
harness.filename = testFile;
harness.paths = Module._nodeModulePaths(path.dirname(testFile));
let source = fs.readFileSync(testFile, 'utf8').split("test('character naming")[0];
// Existing lazy fixture returns empty metadata and hardcodes its fixture catalog.
// Let these audit probes exercise exactly the same loader with current live data.
source = source.replace("return {};},", "return options.metadata||{};},")
  .replace('const sections=catalog.map', 'const sections=fixtureCatalog.map')
  .replace('section.entries=catalog.find', 'section.entries=fixtureCatalog.find');
harness._compile(source + 'module.exports={boot,storage,key,saved};', testFile);
const {boot, storage, key, saved} = harness.exports;
const options = {catalog: assets.catalog, metadata: assets.metadata};
const cls = name => assets.metadata.classes.find(item => item.name === name);
const race = name => assets.metadata.races.find(item => item.name === name);
const tick = () => new Promise(resolve => setImmediate(resolve));

(async () => {
  storage.clear();
  let h = boot(options);
  const State = h.context.CharacterState;
  const rules = h.context.CharacterRules.create(assets.metadata, assets.catalog);
  const upgradeSpell = assets.catalog.find(section => section.key === 'spells').entries.find(entry =>
    assets.metadata.spellProgressions.some(profile => profile.entryId === entry.entryId));
  const manual = State.normalizeCharacter({spells:[{id:'audit-manual-spell', entryId:upgradeSpell.entryId, name:upgradeSpell.name, prepared:true}]});
  assert.equal(manual.build, undefined);
  assert.throws(() => rules.derive(manual), /Cannot read properties of undefined/);
  console.log('CONFIRMED: a valid manual sheet with '+upgradeSpell.name+' crashes derivation because ordered spell choices receive undefined build.choices.');
  const ui = h.context.CharacterBuilder.create({rules, show() {}, onFinish() {}});
  ui.start(State.createCharacter(), true);
  ui.handleChange({dataset:{builderPath:'build.classId'}, value:cls('Fighter').id});
  ui.handleChange({dataset:{builderClassLevel:cls('Fighter').id}, value:'2'});
  assert.throws(() => ui.handleChange({dataset:{builderPath:'build.classId'}, value:''}), /Class level history/);
  assert.throws(() => ui.handleAction('builder-step', {dataset:{builderStep:'Review'}}), /Class level history/);
  console.log('CONFIRMED: clearing starting class after editing its level leaves invalid classOrder and throws on subsequent builder navigation.');
  ui.cancel();

  storage.clear();
  h = boot(options);
  h.action('builder').click();
  const ancestry = h.q('[data-builder-path="build.raceId"]');
  ancestry.focus();
  h.set(ancestry, race('Elf').id);
  assert.equal(ancestry.isConnected, false);
  assert.notEqual(h.document.activeElement, h.q('[data-builder-path="build.raceId"]'));
  console.log('CONFIRMED: changing ancestry replaces the focused select without focusing its replacement (DOM event harness; browser-specific focus fallback not asserted).');
  h.action('builder-cancel').click();

  let c = rules.enable(State.createCharacter());
  c.id = 'audit-live-elf-cantrip';
  c.build.classId = cls('Fighter').id;
  c.build.raceId = race('Elf').id;
  let d = rules.derive(c);
  const elven = d.choices.find(group => group.featureName === 'Elven Traits');
  c.build.choices[elven.id] = [elven.options.find(item => item.name === 'Arcane Intuition').id];
  d = rules.derive(c);
  const grant = d.featPlan.sources.find(item => item.name === 'Arcane Intuition');
  const learn = d.featPlan.specs[grant.id].fields.find(field => field.choiceType === 'spell');
  c.build.featChoices[grant.id] = {[learn.key]:[learn.options[0].id]};
  c = rules.reconcile(c);
  assert.equal(c.spells.length, 1);
  const grantedName = c.spells[0].name;
  storage.set(key, JSON.stringify({version:1, activeId:c.id, characters:[c]}));
  h = boot({...options, lazy:true});
  await tick();
  assert.ok(h.requests.includes('spells'));
  assert.equal(saved().characters[0].spells.length, 1);
  h.q('[data-tab="spells"]').click();
  assert.equal(h.q('#pane-spells').textContent.includes(grantedName), false);
  console.log('CONFIRMED: hosted reload loads spell references but omits saved Elf Arcane Intuition / '+grantedName+' from the Spells pane.');
  h.set(h.q('#character-name'), 'Reconciliation after an edit');
  h.flush();
  h.q('[data-tab="spells"]').click();
  assert.equal(h.q('#pane-spells').textContent.includes(grantedName), true);
  console.log('CONFIRMED: a subsequent edit/reconcile plus tab render restores the grant, identifying the initial reconciliation order as the fault.');

  c = rules.enable(State.createCharacter());
  c.id = 'audit-multiclass-review';
  c.level = 2;
  c.build.classId = cls('Sorcerer').id;
  c.build.classOrder = [cls('Sorcerer').id, cls('Druid').id];
  c.build.raceId = race('Half-Elf').id;
  d = rules.derive(c);
  const Casting = h.context.CharacterCasting;
  const selection = Casting.spellSelection(c, d, assets.catalog);
  const eligible = selection.eligible;
  const chosen = [
    ...eligible.filter(entry => Casting.spellInfo(entry).cantrip).slice(0, selection.cantripLimit),
    ...eligible.filter(entry => !Casting.spellInfo(entry).cantrip).slice(0, selection.spellLimit),
  ];
  c.spells = chosen.map((entry,index) => ({id:'audit-spell-'+index, entryId:Casting.spellId(entry), name:entry.name, prepared:true, classId:cls('Sorcerer').id}));
  let html = '';
  const builder = h.context.CharacterBuilder.create({rules, show(_title, body) { html = body; }, onFinish() {}});
  builder.start(c);
  builder.handleAction('builder-step', {dataset:{builderStep:'Review'}});
  assert.doesNotMatch(html, /Choose \d+ more (?:spells|cantrips)/);
  builder.handleChange({dataset:{builderCastingClass:''}, value:cls('Druid').id});
  assert.match(html, /Choose \d+ more (?:spells|cantrips)/);
  console.log('CONFIRMED: Review omits unfinished secondary Druid spell selections until that casting class is selected.');
  console.log('Live snapshot: '+assets.manifest.version);
})().catch(error => { console.error(error); process.exitCode = 1; });
