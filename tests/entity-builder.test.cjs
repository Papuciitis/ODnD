'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./helpers/context.cjs');
const createDom = require('./helpers/render-dom.cjs');
const plain = value => JSON.parse(JSON.stringify(value));

function setup() {
  const {Node, focused} = createDom(), store = new Map(), downloads = [];
  class Element extends Node {
    constructor(tag) { super(tag); this.value = ''; }
    click() { if (!this.disabled) return this.events.click?.(); }
    remove() {}
    get firstChild() { return this.children[0]; }
    querySelectorAll(tag) { return this.all(tag); }
  }
  const document = {body: new Element('body'), createElement: tag => new Element(tag)};
  const localStorage = {getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key)};
  const ctx = vm.createContext({document, localStorage, Blob, TextEncoder, structuredClone, setTimeout: fn => fn(),
    crypto: require('node:crypto').webcrypto, confirm: () => false,
    URL: {createObjectURL: blob => { downloads.push(blob); return 'blob:example'; }, revokeObjectURL() {}}});
  for (const file of ['monster-views', 'monster-editor', 'entity-library', 'entity-builder']) {
    const source = path.resolve(__dirname, '../web', file + '.js');
    if (fs.existsSync(source)) vm.runInContext(fs.readFileSync(source, 'utf8'), ctx, {filename: file + '.js'});
  }
  assert.equal(typeof ctx.EntityBuilder?.mount, 'function', 'Entity Builder must expose its page mount');
  const golem = {name: 'Ore guardian', group: 'Guardians', source: 'monsters/ore.yaml', details: {
    id: 'ore-guardian', size: 'Medium', type: 'Construct', ac: '14', hp: '30', abilities: {str: '12'},
    material_options: [{id: 'ore', name: 'Ore', cost_gp: 10, effects: {ac: 2}}], material_selection: ['ore'],
    traits: [{name: 'Ward', description: 'Immune to cold.'}]
  }};
  const scout = {name: 'Sky scout', group: 'Scouts', source: 'monsters/scouts.yaml', details: {
    id: 'scout', hp: '9', actions: [{name: 'Gust', description: 'Raise the wind.', block_dc: 11, extra: {range: 20}}],
    reactions: [{name: 'Escape', description: 'Move away.'}]
  }};
  const entries = [scout, golem], original = plain(entries);
  function mount(options = {}) {
    const root = ctx.EntityBuilder.mount({entries, ...options});
    const byId = id => {
      const field = ['input', 'textarea', 'button', 'div', 'select', 'p'].flatMap(tag => root.all(tag)).find(n => n.id === 'entity-' + id);
      assert.ok(field, 'Missing ' + id); return field;
    };
    const click = (text, parent = root) => {
      const button = parent.all('button').find(n => n.textContent === text);
      assert.ok(button && !button.disabled, 'Expected enabled button ' + text); return button.click();
    };
    const input = (id, value) => {
      const node = byId(id); node.value = value;
      node.events[node.tag === 'select' ? 'change' : 'input']?.();
    };
    return {root, byId, click, input};
  }
  return {mount, entries, original, golem, scout, ctx, library: ctx.EntityLibrary, focused, downloads};
}

test('a spell effect edit survives other draft fields, save, reopen and clearing the last choice', () => {
  const {ctx, mount, golem, library} = setup();
  ctx.DND_CATALOG = [{key: 'monsters', spellEffectLists: [{name: 'Sculpt', group: 'Earth', effects: ['Wall', 'Tower']}]}];
  golem.details.spell_references = [{name: 'Sculpt', group: 'Earth'}];
  const draft = mount({initialEntry: golem});
  const choices = editor => {
    const fields = editor.byId('preview').byClass('spell-effect-choices');
    assert.equal(fields.length, 1);
    return fields[0].all('input');
  };
  const tower = choices(draft)[1];
  tower.checked = true; tower.events.change();
  draft.input('name', 'High guardian');
  assert.deepEqual(choices(draft).map(n => n.checked), [false, true]);
  draft.click('Save entity');
  const saved = library.list()[0];
  assert.deepEqual(plain(saved.entry.details.spell_references), [{name: 'Sculpt', group: 'Earth', known_effects: ['Tower']}]);
  assert.deepEqual(plain(saved.entry.details.material_selection), ['ore']);
  const reopened = mount({initialRowId: saved.id}), selected = choices(reopened)[1];
  assert.equal(selected.checked, true);
  selected.checked = false; selected.events.change();
  assert.equal(reopened.root.isDirty(), true);
  reopened.click('Update entity');
  assert.deepEqual(plain(library.list()[0].entry.details.spell_references[0].known_effects), []);
  assert.deepEqual(golem.details.spell_references, [{name: 'Sculpt', group: 'Earth'}]);
});

test('configured entity follows the live material preview, saves independently and reopens for revision', () => {
  const {mount, golem, entries, original, library} = setup();
  const {root, input, byId, click} = mount({initialEntry: golem});
  const ore = () => byId('preview').byClass('monster-infusion-choice').find(n => n.getAttribute('aria-label') === 'Add Ore infusion');
  assert.equal(ore().checked, true);
  input('name', 'Old guardian'); input('hp', '41'); input('str', '16');
  assert.equal(ore().checked, true);
  assert.match(byId('preview').textContent, /Old guardian/);
  click('Save entity');
  assert.equal(root.isDirty(), false);
  const saved = library.list()[0];
  assert.equal(saved.baseName, golem.name);
  assert.deepEqual(plain(saved.entry.details.material_selection), ['ore']);
  assert.equal(saved.entry.details.hp, '41');
  assert.equal(saved.entry.details.abilities.str, '16');
  const reopened = mount({initialRowId: saved.id});
  const checkbox = reopened.byId('preview').byClass('monster-infusion-choice')[0];
  checkbox.checked = false; checkbox.events.change();
  assert.equal(reopened.root.isDirty(), true);
  reopened.click('Update entity');
  assert.deepEqual(plain(library.list()[0].entry.details.material_selection), []);
  assert.deepEqual(entries, original);
});

test('base search and component search copy only one move with its extra fields, and allow editing and removal', () => {
  const {mount, entries, original, library, golem, ctx} = setup();
  const {input, byId, click, root} = mount();
  input('base-search', 'Ore'); input('base', ctx.MonsterEditor.id(golem)); click('Use as base');
  input('component-search', 'scout');
  const gust = byId('component').all('option').find(n => /Gust/.test(n.textContent));
  assert.ok(gust); input('component', gust.value); click('Copy component');
  const move = root.byClass('entity-component-row').find(node => /Gust/.test(node.textContent));
  assert.ok(move);
  const description = move.all('textarea').find(n => n.value === 'Raise the wind.');
  description.value = 'Gale.'; description.events.input();
  click('Save entity');
  const saved = library.list()[0];
  assert.equal(saved.entry.details.hp, '30');
  assert.deepEqual(plain(saved.entry.details.actions), [{...original[0].details.actions[0], description: 'Gale.'}]);
  assert.equal(saved.entry.details.reactions, undefined);
  assert.deepEqual(plain(saved.entry.details.traits), original[1].details.traits);
  click('Remove', root.byClass('entity-component-row').find(node => /Gust/.test(node.textContent)));
  click('Update entity');
  assert.equal(library.list()[0].entry.details.actions?.length || 0, 0);
  assert.deepEqual(entries, original);
});

test('blank entities support custom bonus actions and reactions, saving a copy and opening either original', () => {
  const {mount, library, focused} = setup();
  const {input, click, byId, root} = mount();
  input('name', 'Sea witch'); input('ac', '13'); input('block', '3'); input('senses', 'Darkvision 30 ft.');
  for (const [type, name] of [['bonus_actions', 'Wake'], ['reactions', 'Dive']]) {
    input('new-kind', type); click('Add component');
    const field = focused();
    field.value = name; field.events.input();
    const row = root.byClass('entity-component-row').find(n => n.textContent.includes(name));
    const text = row.all('textarea')[0]; text.value = 'Move 5 ft.'; text.events.input();
  }
  click('Save entity');
  const saved = library.list()[0];
  assert.equal(saved.entry.details.bonus_actions[0].name, 'Wake');
  assert.equal(saved.entry.details.reactions[0].description, 'Move 5 ft.');
  assert.equal(saved.entry.details.senses, 'Darkvision 30 ft.');
  input('name', 'Coral witch'); click('Save as copy');
  assert.equal(library.list().length, 2);
  input('saved', saved.id); click('Open');
  assert.equal(byId('name').value, 'Sea witch');
  assert.equal(byId('block').value, '3');
});

test('unsaved replacement and deletion require consent, stale revisions preserve the working copy', () => {
  const {mount, ctx, library} = setup();
  const {root, click, input, byId} = mount();
  input('name', 'Tide caller'); assert.equal(root.canLeave(), false);
  click('New blank'); assert.equal(byId('name').value, 'Tide caller');
  click('Save entity'); const row = library.list()[0];
  click('Delete'); assert.equal(library.list().length, 1);
  library.save({...row, entry: {...row.entry, name: 'Newer tide'}});
  input('name', 'Other tide'); click('Update entity');
  assert.equal(root.isDirty(), true);
  assert.equal(byId('name').value, 'Other tide');
  assert.equal(library.list()[0].name, 'Newer tide');
  ctx.confirm = () => true;
  input('saved', row.id); click('Open');
  assert.equal(byId('name').value, 'Newer tide');
  click('Delete'); assert.equal(library.list().length, 0);
});

test('JSON export uses the current draft and import makes a new entity without changing the saved source', async () => {
  const {mount, library, downloads} = setup();
  const editor = mount();
  editor.input('name', 'Original'); editor.click('Save entity'); editor.input('name', 'Travel copy');
  editor.click('Export JSON');
  assert.equal(downloads.length, 1);
  const second = mount(), file = second.byId('import');
  file.files = [downloads[0]]; await file.events.change();
  assert.equal(second.byId('name').value, 'Travel copy');
  assert.equal(second.root.isDirty(), true);
  second.click('Save entity');
  assert.deepEqual(plain(library.list().map(row => row.name)).sort(), ['Original', 'Travel copy']);
});

test('slow or malformed imports cannot replace a newer draft or silently write storage', async () => {
  const {mount, library, golem, ctx} = setup();
  const editor = mount(), file = editor.byId('import');
  let finish;
  file.files = [{text: () => new Promise(resolve => { finish = resolve; })}];
  const pending = file.events.change();
  editor.input('name', 'Stay here');
  finish(library.serialize({entry: golem})); await pending;
  assert.equal(editor.byId('name').value, 'Stay here');
  ctx.confirm = () => true;
  file.files = [{text: async () => '{oops'}]; await file.events.change();
  assert.equal(editor.byId('name').value, 'Stay here');
  assert.equal(editor.root.isDirty(), true);
  assert.equal(library.list().length, 0);
});

test('legacy properties and multiattack are editable in place and individually available to other creatures', () => {
  const {mount, scout, library} = setup();
  scout.details.properties = 'Flock: Fly in formation. | Pinions: Resist cold.';
  scout.details.multiattack = 'Make two attacks.';
  const builder = mount();
  builder.input('name', 'Weaver');
  for (const move of ['Pinions', 'Multiattack']) {
    builder.input('component-search', move + ' scout');
    assert.ok(builder.byId('component').all('option').some(option => option.textContent.includes(move)));
    builder.click('Copy component');
  }
  builder.click('Save entity');
  const copied = library.list()[0].entry.details;
  assert.deepEqual(plain(copied.traits), [{name: 'Pinions', description: 'Resist cold.'}]);
  assert.deepEqual(plain(copied.actions), [{name: 'Multiattack', description: 'Make two attacks.'}]);
  const editor = mount({initialEntry: scout});
  editor.input('properties', 'Flock: Turn on a wing.');
  editor.input('multiattack', 'Make three attacks.');
  assert.match(editor.byId('preview').textContent, /Turn on a wing/);
  assert.match(editor.byId('preview').textContent, /Make three attacks/);
  assert.equal(scout.details.multiattack, 'Make two attacks.');
});

test('same-name copies have distinguishable saved options and route callbacks follow successful changes', () => {
  const {mount, library} = setup(), selected = [];
  const {byId, click, input} = mount({onSaved: id => selected.push(id)});
  input('name', 'Ore guardian'); click('Save entity');
  const original = library.list()[0].id;
  click('Save as copy');
  const copy = library.list()[0].id;
  assert.notEqual(copy, original);
  const options = byId('saved').all('option');
  assert.equal(new Set(options.map(option => option.textContent)).size, 2);
  input('saved', original); click('Open'); click('New blank');
  assert.deepEqual(selected, [original, copy, original, '']);
});
