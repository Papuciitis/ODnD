'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./helpers/context.cjs');
const {execFileSync} = require('node:child_process');
const builtCatalog = require('./helpers/catalog.cjs');

const root = path.resolve(__dirname, '..');
function authoredIdentities() {
  const interpreters = [path.join(root, '.venv/Scripts/python.exe'), path.join(root, '.venv/bin/python')];
  const python = process.env.VARA_TEST_PYTHON || interpreters.find(file=>fs.existsSync(file)) || 'python3';
  const script = ['import json,sys', 'sys.path.insert(0,"tests")',
    'from catalog_expectations import authored_monster_inventory',
    'print(json.dumps([identity for identity,count in authored_monster_inventory("data").items() for _ in range(count)]))'].join(';');
  return JSON.parse(execFileSync(python, ['-c', script], {cwd:root, encoding:'utf8'})).map(identity=>JSON.stringify(identity)).sort();
}
const sourceIdentity = entry => {
  const target = entry.monster_target || entry;
  return JSON.stringify([target.source || entry.source, target.group, target.name]);
};

test('the built monster manual includes every supplied creature and the editor can open every statblock', () => {
  const section = builtCatalog().find(section => section.key === 'monsters');
  const convertedSources = new Set([
    'monsters/template.yaml', 'monsters/steel-dragons.yaml',
    'monsters/chronica.yaml', 'monsters/smash-and-grab.yaml',
    'monsters/tarta-wiki.yaml', 'monsters/tarta-elementals-low.yaml',
    'monsters/tarta-elementals-high.yaml', 'monsters/tarta-summons.yaml',
    'monsters/recovered-fauna.yaml', 'monsters/recovered-warriors.yaml',
    'monsters/recovered-horrors.yaml', 'monsters/recovered-lore.yaml',
    'monsters/legacy-creatures.yaml', 'monsters/legacy-spiders.yaml',
    'monsters/goblin-variants.yaml', 'monsters/setting-creatures.yaml'
  ]);
  const context = vm.createContext({localStorage:{getItem:()=>null}});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/monster-editor.js'), 'utf8'), context);
  assert.deepEqual(Array.from(section.entries,sourceIdentity).sort(), authoredIdentities());
  for (const source of convertedSources) {
    const entries = section.entries.filter(entry => entry.source === source);
    for (const entry of entries) {
      assert.doesNotThrow(() => context.MonsterEditor.validate(entry), entry.name);
      assert(entry.details.original_5e, entry.name + ' lost its original');
      assert(entry.details.source_ref, entry.name + ' lost its source');
      assert(entry.details.conversion_notes?.length, entry.name + ' lost its conversion notes');
      assert(entry.details.ac && entry.details.hp && entry.details.block, entry.name + ' lacks defenses');
    }
  }
  assert.equal(new Set(section.entries.map(entry => entry.name.toLowerCase())).size, section.entries.length);
});

test('built Chronica profiles expose six numeric ability scores with traceable reconstruction status', () => {
  const entries=builtCatalog().find(section=>section.key==='monsters').entries.filter(entry=>entry.source==='monsters/chronica.yaml');
  for (const entry of entries) {
    for (const key of ['str','dex','con','int','wis','cha']) {
      const value=entry.details.abilities[key];
      assert(/^\d+$/.test(String(value)) && Number(value)>=1,entry.name+' '+key+': '+value);
    }
    assert(['sourced','reconstructed'].includes(entry.details.ability_score_status),entry.name);
    assert(entry.details.source_ability_scores,entry.name+' missing score provenance');
  }
});

test('converted spell references navigate to existing current spells', () => {
  const catalog = builtCatalog();
  const monsters = catalog.find(section => section.key === 'monsters').entries;
  const spells = catalog.find(section => section.key === 'spells').entries;
  let references = 0;
  for (const monster of monsters) {
    for (const reference of monster.details.spell_references || []) {
      references++;
      assert(spells.some(spell => spell.name === reference.name && spell.group === reference.group),
        monster.name + ': missing spell link ' + reference.name + ' / ' + reference.group);
    }
  }
  assert(references > 20);
});
