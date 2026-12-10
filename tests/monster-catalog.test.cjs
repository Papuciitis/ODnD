'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./helpers/context.cjs');
const {execFileSync} = require('node:child_process');
const builtCatalog = require('./helpers/catalog.cjs');
const assets = require('./helpers/compiled-assets.cjs');

const root = path.resolve(__dirname, '..');
const plain = value => JSON.parse(JSON.stringify(value));
function readPython(script,input) {
  const interpreters = [path.join(root, '.venv/Scripts/python.exe'), path.join(root, '.venv/bin/python')];
  const python = process.env.VARA_TEST_PYTHON || interpreters.find(file=>fs.existsSync(file)) || 'python3';
  return JSON.parse(execFileSync(python, ['-c', script], {cwd:root, encoding:'utf8', input}));
}
function readAuthored(body,kind='fixture') {
  const script = ['import json,sys', 'sys.path.insert(0,"tests")',
    'from pathlib import Path', 'SOURCE_ROOT=Path('+JSON.stringify(assets[kind]().sourceRoot)+')',
    'from catalog_expectations import authored_monster_inventory, authored_monster_records',
    'print(json.dumps('+body+'))'].join(';');
  return readPython(script);
}
const sourceIdentity = entry => {
  const owner=entry.monster_target || entry;
  return JSON.stringify([owner.source || entry.source,owner.group,owner.name]);
};
const visibleIdentity = entry => JSON.stringify([entry.source,entry.group,entry.name]);
const rowIdentity = row => JSON.stringify([row.group.trim(),row.name.trim()]);
function bootEditor(kind='fixture') {
  const context = vm.createContextFor(kind,{localStorage:{getItem:()=>null,setItem:()=>{}}});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/monster-editor.js'), 'utf8'), context);
  return context.MonsterEditor;
}

function assertCurrentExports(section,editor){
  const originals=plain(section.entries),seeded=[];
  editor.apply(section);
  assert.deepEqual(Array.from(section.entries,visibleIdentity),originals.map(visibleIdentity),'the editor must keep current display names and collections');
  const families=new Set(editor.sourceChoices(section));
  let exported=0;
  function checkRow(entry,row){
    exported++;
    if(entry.sourceRecord){
      assert.deepEqual(row,entry.sourceRecord,entry.name+' must retain every authored field and value type');
      seeded.push({source:entry.source,record:row});
      return;
    }
    assert.ok(entry.monster_target,entry.name+' is missing its canonical export seed without an explicit legacy override');
    // Legacy replacements export their current compiled statblock. They do not
    // own the original target's typed source record.
    const expected={name:entry.name,group:entry.group,...entry.details};
    if(entry.monsterSource){
      delete expected.id;
      for(const key of Object.keys(expected))if(!['source_naming','source_template'].includes(key) && /^(?:source_|original_|conversion_|replacement_sources$|fallback_reference$|ability_score_sources$)/.test(key))delete expected[key];
      if(entry.monsterSource.authoredId)expected.id=entry.monsterSource.authoredId;
      expected.reference=entry.monsterSource.reference;
    }
    assert.deepEqual(row,expected,entry.name+' must export its current legacy replacement without losing mechanics');
  }
  for(const source of new Set(originals.map(entry=>entry.source))){
    const entries=originals.filter(entry=>entry.source===source);
    if(families.has(source)){
      const payload=plain(editor.sourceCollection(section,source));
      assert.deepEqual(Object.keys(payload).sort(),['entries','section']);
      assert.equal(payload.section,'monsters');
      assert.equal(payload.entries.length,entries.length,source+' must include every untouched peer');
      assert.deepEqual(payload.entries.map(rowIdentity).sort(),entries.map(rowIdentity).sort(),source);
      assert.deepEqual(plain(editor.parseYaml(editor.stringifyYaml(payload))),payload,source+' must survive YAML serialization');
      for(const entry of entries)checkRow(entry,payload.entries.find(row=>rowIdentity(row)===rowIdentity(entry)));
    }else{
      assert.throws(()=>editor.sourceCollection(section,source),/standalone monster source/i);
      for(const entry of entries){
        const current=section.entries.find(row=>visibleIdentity(row)===visibleIdentity(entry)),fragment=editor.inlineFragment(current);
        assert.ok(fragment.startsWith('# Owning source file: data/'+source+'\n'),entry.name+' must identify its inline owner');
        assert.match(fragment,/# Replace the existing summons\[\]\.monster mapping/);
        checkRow(entry,plain(editor.parseYaml(fragment)));
      }
    }
  }
  assert.equal(exported,originals.length,'every current monster needs its supported family or inline export');
  return seeded;
}

test('a compiled renamed override retains its original inventory identity beside typed peers and an inline summon',()=>{
  const section=readPython(`
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import yaml
from tests.fixture_data import compile_fixture_data
from odnd.monsters.monster_source_data import attach_monster_source_records
with TemporaryDirectory() as temporary:
    data=Path(temporary)
    (data/'monsters').mkdir()
    (data/'monsters/sentries.yaml').write_text(yaml.safe_dump({'section':'monsters','entries':[
        {'name':'Original sentry','group':'Sentries','hp':31},
        {'name':'Untouched sentry','group':'Sentries','hp':23,'amphibious':False}]}),encoding='utf-8')
    (data/'monsters/replacements.yaml').write_text(yaml.safe_dump({'section':'monsters','entries':[],
        'monster_overrides':[{'target':{'source':'monsters/sentries.yaml','group':'Sentries','name':'Original sentry'},
        'entry':{'name':'Renamed sentry','group':'Campaign sentries','hp':44}}]}),encoding='utf-8')
    (data/'rules.yaml').write_text(yaml.safe_dump({'section':'rules','entries':[
        {'name':'Fixture summoning rule','summons':[{'monster':{'name':'Inline ward','hp':5,'ac':11}}]}]}),encoding='utf-8')
    sections=compile_fixture_data(data)
    attach_monster_source_records(sections,data)
    print(json.dumps(next(section for section in sections if section['key']=='monsters')))
`);
  const renamed=section.entries.find(entry=>entry.name==='Renamed sentry');
  assert.equal(sourceIdentity(renamed),JSON.stringify(['monsters/sentries.yaml','Sentries','Original sentry']));
  assert.equal(renamed.group,'Campaign sentries');
  assert.equal(renamed.sourceRecord,undefined,'an override must not borrow the replaced record as its export seed');
  const missingSeed=plain(section);
  delete missingSeed.entries.find(entry=>entry.name==='Untouched sentry').sourceRecord;
  assert.throws(()=>assertCurrentExports(missingSeed,bootEditor()),/Untouched sentry is missing its canonical export seed/);
  const editor=bootEditor();
  assertCurrentExports(section,editor);
  const family=plain(editor.sourceCollection(section,'monsters/sentries.yaml'));
  assert.deepEqual(family,{section:'monsters',entries:[
    {name:'Renamed sentry',group:'Campaign sentries',hp:'44'},
    {name:'Untouched sentry',group:'Sentries',hp:23,amphibious:false}
  ]});
  const inline=section.entries.find(entry=>entry.name==='Inline ward');
  assert.throws(()=>editor.sourceCollection(section,inline.source),/standalone monster source/i);
  assert.deepEqual(plain(editor.parseYaml(editor.inlineFragment(inline))),plain(inline.sourceRecord));
  assert.equal(section.entries.find(entry=>entry.name==='Renamed sentry').group,'Campaign sentries');
});

test('the live monster manual includes every currently authored creature and the editor can open every statblock', () => {
  const section = builtCatalog.live().find(section => section.key === 'monsters');
  const authored=readAuthored('[identity for identity,count in authored_monster_inventory(SOURCE_ROOT/"data").items() for _ in range(count)]','live');
  assert.deepEqual(Array.from(section.entries,sourceIdentity).sort(),authored.map(identity=>JSON.stringify(identity)).sort());
  const editor=bootEditor('live');
  for(const entry of section.entries)assert.doesNotThrow(()=>editor.validate(entry),entry.name);
  const current=Array.from(section.entries,visibleIdentity);
  editor.apply(section);
  assert.deepEqual(Array.from(section.entries,visibleIdentity),current);
  const families=editor.sourceChoices(section);
  const standalone=section.entries.filter(entry=>families.includes(entry.source));
  const inline=section.entries.filter(entry=>!families.includes(entry.source));
  assert.equal(families.flatMap(source=>editor.sourceCollection(section,source).entries).length,standalone.length);
  for(const entry of inline)assert.doesNotThrow(()=>editor.inlineFragment(entry),entry.name);
  assert.equal(standalone.length+inline.length,authored.length);
});

test('the compiled fixture retains converted source profiles and their evidence', () => {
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
  const converted=readAuthored(`[{"group":record["group"],"name":record["name"]} for _,record in authored_monster_records(SOURCE_ROOT/"reference/monsters/collections",${JSON.stringify(convertedSources)})]`);
  assert.equal(converted.length,279);
  for(const record of converted){
    const entry=section.entries.find(entry=>entry.group===record.group&&(entry.name===record.name||[entry.details.source_naming?.original_name,...(entry.details.source_naming?.previous_names||[])].includes(record.name)));
    assert(entry,record.name+' missing from the manual');
    assert(entry.details.original_5e, entry.name + ' lost its original');
    assert(entry.details.source_ref, entry.name + ' lost its source');
    assert(entry.details.conversion_notes?.length, entry.name + ' lost its conversion notes');
    assert(entry.details.ac && entry.details.hp && entry.details.block, entry.name + ' lacks defenses');
  }
});

test('live canonical exports retain exact authored records and types while legacy and inline owners use their supported formats', () => {
  const section=builtCatalog.live().find(section=>section.key==='monsters'),editor=bootEditor('live');
  const seeded=assertCurrentExports(section,editor);
  const compare=`
import json,sys
from tests.catalog_expectations import authored_monster_records
authored={(source,record['group'].strip(),record['name'].strip()):json.loads(json.dumps(record,default=str))
    for source,record in authored_monster_records('data')}
errors=[]
for row in json.load(sys.stdin.buffer):
    record=row['record']
    key=(row['source'],record['group'].strip(),record['name'].strip())
    if key not in authored:
        errors.append([*key,'missing current authored record'])
    elif authored[key]!=record:
        errors.append([*key,'authored fields or types changed'])
print(json.dumps(errors))
`;
  assert.deepEqual(readPython(compare,JSON.stringify(seeded)),[]);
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
  const references=readAuthored('[record["source_ref"] for _,record in authored_monster_records(SOURCE_ROOT/"reference/monsters/collections",["monsters/chronica.yaml"])]'),archived=new Set(references);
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
  const catalog = builtCatalog.live();
  const monsters = catalog.find(section => section.key === 'monsters').entries;
  const spells = catalog.find(section => section.key === 'spells').entries;
  for (const monster of monsters) {
    for (const reference of monster.details.spell_references || []) {
      assert(spells.some(spell => spell.name === reference.name && spell.group === reference.group),
        monster.name + ': missing spell link ' + reference.name + ' / ' + reference.group);
    }
  }
});
