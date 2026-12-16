'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..');
const catalog=require('./helpers/catalog.cjs')();
const section=catalog.find(section=>section.key==='monsters');
const records=JSON.parse(fs.readFileSync(path.join(require('./helpers/compiled-assets.cjs').fixture().sourceRoot,'reference/monsters/source/generic-name-index.json'),'utf8')).records;
const copy=value=>JSON.parse(JSON.stringify(value));
const targetKey=target=>JSON.stringify([target.source,target.group,target.name]);
const identities=entries=>Array.from(entries,targetKey).sort();
function boot(){
  const context=vm.createContext({localStorage:{getItem:()=>null,setItem:()=>{}}});
  for(const file of ['monster-editor.js','monster-views.js'])vm.runInContext(fs.readFileSync(path.join(root,'web',file),'utf8'),context);
  return context;
}

test('all reviewed generic profiles export directly in their current families with historical names as provenance',()=>{
  const editor=boot().MonsterEditor,data=copy(section);editor.apply(data);
  assert.deepEqual(identities(data.entries),identities(section.entries));
  assert.equal(records.length,69);
  const exports=new Map();
  for(const source of editor.sourceChoices(data))exports.set(source,copy(editor.sourceCollection(data,source)));
  const familyRows=[...exports.values()].flatMap(exported=>exported.entries);
  assert.equal(familyRows.length,data.entries.length);
  assert(data.entries.every(entry=>/^monsters\/.+\.ya?ml$/.test(entry.source)));
  for(const record of records){
    const entry=data.entries.find(entry=>entry.name===record.to);assert(entry,record.to);
    assert.doesNotThrow(()=>editor.validate(entry));assert.match(entry.details.id,/^mon-[a-f0-9]{20}$/);
    const naming=entry.details.source_naming;
    assert([naming.original_name,...(naming.previous_names||[])].includes(record.from),record.from);
    assert(entry.details.encounter_theme);assert.equal(entry.monster_target,undefined);
    const exported=exports.get(entry.source);
    assert.equal(exported.monster_overrides,undefined);
    assert.equal(familyRows.filter(row=>row.reference===entry.monsterSource.reference).length,1);
    assert.deepEqual(exported.entries.find(row=>row.reference===entry.monsterSource.reference),copy(entry.sourceRecord));
  }
});

test('canonical family import accepts a campaign rename by reference and preserves the reviewed original name fields',()=>{
  const record=records.find(r=>r.to==='Lionfolk Greataxe Captain');
  const editor=boot().MonsterEditor,data=copy(section);editor.apply(data);
  const current=data.entries.find(entry=>entry.name===record.to);
  const draft={...copy(current.sourceRecord),name:'My spear captain',hp:'198'};delete draft.source_naming;
  editor.importCollection({section:'monsters',entries:[draft]},data,current.source);
  const imported=data.entries.find(entry=>entry.details.id===current.details.id);
  assert.equal(imported.name,'My spear captain');assert.equal(imported.details.hp,'198');assert.equal(imported.source,current.source);
  assert.deepEqual(copy(imported.details.source_naming),copy(current.details.source_naming));
});
