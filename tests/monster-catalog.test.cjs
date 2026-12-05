'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./helpers/context.cjs');
const {execFileSync} = require('node:child_process');
const builtCatalog = require('./helpers/catalog.cjs');

const root = path.resolve(__dirname, '..');
const plain = value => JSON.parse(JSON.stringify(value));
function readPython(script,input) {
  const interpreters = [path.join(root, '.venv/Scripts/python.exe'), path.join(root, '.venv/bin/python')];
  const python = process.env.VARA_TEST_PYTHON || interpreters.find(file=>fs.existsSync(file)) || 'python3';
  return JSON.parse(execFileSync(python, ['-c', script], {cwd:root, encoding:'utf8', input}));
}
function readAuthored(body) {
  const script = ['import json,sys', 'sys.path.insert(0,"tests")',
    'from catalog_expectations import authored_monster_inventory, authored_monster_records',
    'print(json.dumps('+body+'))'].join(';');
  return readPython(script);
}
const sourceIdentity = entry => JSON.stringify([entry.source,entry.group,entry.name]);
function bootEditor() {
  const context = vm.createContext({localStorage:{getItem:()=>null,setItem:()=>{}}});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/monster-editor.js'), 'utf8'), context);
  return context.MonsterEditor;
}

test('the built monster manual includes every supplied creature and the editor can open every statblock', () => {
  const section = builtCatalog().find(section => section.key === 'monsters');
  const convertedSources = [
    'monsters/template.yaml', 'monsters/steel-dragons.yaml',
    'monsters/chronica.yaml', 'monsters/smash-and-grab.yaml',
    'monsters/tarta-wiki.yaml', 'monsters/tarta-elementals-low.yaml',
    'monsters/tarta-elementals-high.yaml', 'monsters/tarta-summons.yaml',
    'monsters/recovered-fauna.yaml', 'monsters/recovered-warriors.yaml',
    'monsters/recovered-horrors.yaml', 'monsters/recovered-lore.yaml',
    'monsters/legacy-creatures.yaml', 'monsters/legacy-spiders.yaml',
    'monsters/goblin-variants.yaml', 'monsters/setting-creatures.yaml'
  ];
  const authored=readAuthored('[identity for identity,count in authored_monster_inventory("data").items() for _ in range(count)]');
  assert.deepEqual(Array.from(section.entries,sourceIdentity).sort(),authored.map(identity=>JSON.stringify(identity)).sort());
  const editor=bootEditor();
  for(const entry of section.entries)assert.doesNotThrow(()=>editor.validate(entry),entry.name);
  const converted=readAuthored(`[{"group":record["group"],"name":record["name"]} for _,record in authored_monster_records("reference/monsters/collections",${JSON.stringify(convertedSources)})]`);
  assert.equal(converted.length,279);
  for(const record of converted){
    const entry=section.entries.find(entry=>entry.group===record.group&&(entry.name===record.name||[entry.details.source_naming?.original_name,...(entry.details.source_naming?.previous_names||[])].includes(record.name)));
    assert(entry,record.name+' missing from the manual');
    assert(entry.details.original_5e, entry.name + ' lost its original');
    assert(entry.details.source_ref, entry.name + ' lost its source');
    assert(entry.details.conversion_notes?.length, entry.name + ' lost its conversion notes');
    assert(entry.details.ac && entry.details.hp && entry.details.block, entry.name + ' lacks defenses');
  }
  editor.apply(section);
  const families=editor.sourceChoices(section);
  assert.equal(families.flatMap(source=>editor.sourceCollection(section,source).entries).length,authored.length);
  const embedded=section.entries.filter(entry=>!families.includes(entry.source));
  assert.equal(embedded.length,0);
  assert(section.entries.every(entry=>/^monsters\/.+\.ya?ml$/.test(entry.source)));
  assert.equal(new Set(section.entries.map(entry => entry.name.toLowerCase())).size, section.entries.length);
});

test('every untouched published family export loads as the exact authored YAML, including source types', () => {
  const section=builtCatalog().find(section=>section.key==='monsters'),editor=bootEditor();
  editor.apply(section);
  const exports=Object.fromEntries(editor.sourceChoices(section).filter(source=>section.entries.some(entry=>entry.source===source)).map(source=>[source,editor.stringifyYaml(editor.sourceCollection(section,source))]));
  assert(exports['monsters/dragons.yaml']);
  const compare='import json,sys,yaml; from pathlib import Path; print(json.dumps([path for path,exported in json.load(sys.stdin.buffer).items() if yaml.safe_load((Path("data")/path).read_text(encoding="utf-8-sig"))!=yaml.safe_load(exported)]))';
  assert.deepEqual(readPython(compare,JSON.stringify(exports)),[]);
});

test('a renamed Adult Steel Dragon imports by its source reference without a duplicate', () => {
  const compiled=builtCatalog().find(section=>section.key==='monsters');
  const section=plain(compiled),editor=bootEditor();editor.apply(section);
  const dragon=section.entries.find(entry=>entry.name==='Adult Steel Dragon');
  assert.match(dragon.details.id,/^mon-[a-f0-9]{20}$/);
  editor.save(section,dragon,{...dragon,name:'Adult Mercury Dragon'});
  const exported=editor.stringifyYaml(editor.sourceCollection(section,dragon.source));
  const freshEditor=bootEditor(),fresh=plain(compiled);freshEditor.apply(fresh);
  freshEditor.importCollection(freshEditor.parseYaml(exported),fresh,dragon.source);
  assert.equal(fresh.entries.length,compiled.entries.length);
  const renamed=fresh.entries.find(entry=>entry.name==='Adult Mercury Dragon');
  assert.equal(renamed.source,dragon.source);
  assert.equal(renamed.details.id,dragon.details.id);
  assert.equal(renamed.monsterSource.reference,dragon.monsterSource.reference);
  assert.equal(freshEditor.originalName(renamed),'Adult Steel Dragon');
});

test('archived Chronica profiles expose six numeric ability scores with traceable reconstruction status', () => {
  const references=readAuthored('[record["source_ref"] for _,record in authored_monster_records("reference/monsters/collections",["monsters/chronica.yaml"])]'),archived=new Set(references);
  const entries=builtCatalog().find(section=>section.key==='monsters').entries.filter(entry=>archived.has(entry.monsterSource?.reference));
  assert.equal(entries.length,66);
  assert.deepEqual(entries.map(entry=>entry.monsterSource.reference).sort(),references.slice().sort());
  for (const entry of entries) {
    assert.ok(entry.details.source_ref?.startsWith('Chronica'),entry.name);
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
