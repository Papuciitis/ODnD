'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),copy=value=>JSON.parse(JSON.stringify(value));
const records=JSON.parse(fs.readFileSync(path.join(require('./helpers/compiled-assets.cjs').fixture().sourceRoot,'reference/monsters/source/cross-system-index.json'),'utf8')).records;
const names=new Set(records.map(r=>r.name));
const catalog=require('./helpers/catalog.cjs')();
const identities=entries=>Array.from(entries,entry=>JSON.stringify([entry.source,entry.group,entry.name])).sort();

test('all cross-system profiles survive editor YAML export/import with original system notes',()=>{
  const section=copy(catalog.find(s=>s.key==='monsters'));
  const originalIdentities=identities(section.entries);
  const authoredThemes=new Map(section.entries.filter(entry=>names.has(entry.name)).map(entry=>[entry.name,copy(entry.sourceRecord.encounter_theme)]));
  const storage=new Map();
  const context=vm.createContext({localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}});
  vm.runInContext(fs.readFileSync(path.join(root,'web/monster-editor.js'),'utf8'),context);
  const editor=context.MonsterEditor;editor.apply(section);
  const added=section.entries.filter(e=>names.has(e.name));
  assert.deepEqual(Array.from(added,e=>e.name).sort(),records.map(r=>r.name).sort());
  for(const entry of added)assert.doesNotThrow(()=>editor.validate(entry),entry.name);
  for(const source of new Set(added.map(entry=>entry.source))){
    const payload=editor.sourceCollection(section,source);
    const roundtrip=editor.parseYaml(editor.stringifyYaml(payload));
    assert.deepEqual(copy(roundtrip),copy(payload));
    assert.equal(payload.entries.length,section.entries.filter(entry=>entry.source===source).length);
    editor.importCollection(roundtrip,section,source);
  }
  assert.deepEqual(identities(section.entries),originalIdentities);
  for(const record of records){
    const entry=section.entries.find(e=>e.name===record.name);
    assert.match(entry.details.id,/^mon-[a-f0-9]{20}$/);
    assert.equal(entry.details.original_5e.source_system,record.source_system);
    assert.deepEqual(copy(entry.details.encounter_theme),authoredThemes.get(record.name));
  }
  const original=section.entries.find(e=>e.name==='Goblin Shark'),edited=copy(original);
  edited.details.hp='87';editor.save(section,original,edited);
  assert.equal(section.entries.find(e=>e.name==='Goblin Shark').details.hp,'87');
  assert.equal(section.entries.find(e=>e.name==='Shark-Shifting Goblin').details.hp,'27');
  assert.deepEqual(identities(section.entries),originalIdentities);
});
