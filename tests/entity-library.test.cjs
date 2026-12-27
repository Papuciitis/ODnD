'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('./helpers/context.cjs');

const copy=value=>JSON.parse(JSON.stringify(value));
function library(data=new Map(),storage={}){
  const context=vm.createContext({crypto,localStorage:{
    getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),...storage
  }});
  for(const name of ['monster-editor','monster-views','entity-library']){
    const file=path.resolve(__dirname,'../web',name+'.js');
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:name+'.js'});
  }
  return context.EntityLibrary;
}

function draft(){
  return {baseId:'id:wing',baseName:'Drake',entry:{
    name:' Scout ',group:'Drakes',entryId:'catalogue-id',_monsterEditorKey:'id:wing',
    sourceRecord:{notes:'internal evidence'},source:'monsters/drakes.yaml',
    details:{id:'wing',hp:54,ac:'14 (scales)',abilities:{dex:12},description:'Carries a message.',
      source_page:9,original_profile:{hp:300},builder_recipe:{id:4},ability_score_sources:{str:'donor'},
      actions:[{name:'Gust',description:'Push a creature.',block_dc:12}]}
  }};
}

test('editable copies keep typed game fields and independent identities outside the monster editor',()=>{
  const data=new Map(),api=library(data),source=draft(),before=copy(source);
  const a=api.save(source),b=api.save(source);
  assert.notEqual(a.id,b.id);assert.equal(a.name,'Scout');assert.equal(a.entry.name,a.name);
  assert.equal(a.baseName,'Drake');assert.equal(a.baseId,'id:wing');
  assert.deepEqual([...data.keys()],[api.storageKey]);
  assert.deepEqual(source,before);assert.equal(a.entry.details.actions[0].block_dc,12);
  assert.doesNotMatch(data.get(api.storageKey),/sourceRecord|source_page|entryId|original_profile|builder_recipe|ability_score_sources|_monsterEditorKey/);
  assert.equal(a.entry.details.id,undefined);
  a.entry.details.actions[0].description='Changed';
  assert.equal(api.list()[1].entry.details.actions[0].description,'Push a creature.');
  const edited=api.save(a);
  assert.equal(edited.id,a.id);assert.equal(edited.revision,a.revision+1);
  assert.equal(edited.entry.details.actions[0].description,'Changed');
  const reopened=library(data).list();
  assert.deepEqual(copy(reopened),copy([edited,b]));
  api.remove(edited.id,edited.revision);
  assert.deepEqual(copy(api.list()),copy([b]));
});

test('a stale tab cannot overwrite, delete or resurrect a newer row, and unrelated edits survive',()=>{
  const data=new Map(),a=library(data),b=library(data),first=a.save(draft());
  const second=b.save(draft());
  const edited=b.save({...first,entry:{...first.entry,name:'New version'}});
  assert.throws(()=>a.save(first),/changed/i);
  assert.throws(()=>a.remove(first.id,first.revision),/changed/i);
  assert.deepEqual(copy(a.list()),copy([edited,second]));
  a.remove(edited.id,edited.revision);
  assert.throws(()=>b.save(edited),/changed|removed/i);
  assert.deepEqual(copy(b.list()),copy([second]));
});

test('invalid or unavailable storage never silently replaces the previous library',()=>{
  const data=new Map(),api=library(data),first=api.save(draft());
  const blocked=library(data,{setItem(){throw Error('quota');}});
  assert.throws(()=>blocked.save(draft()),/save/i);
  assert.throws(()=>blocked.remove(first.id,first.revision),/save/i);
  assert.deepEqual(copy(api.list()),copy([first]));
  assert.equal(api.parse(blocked.serialize(draft())).entry.details.hp,54);
  const unreadable=library(data,{getItem(){throw Error('blocked');}});
  assert.throws(()=>unreadable.save(draft()),/read|storage/i);
  data.set(api.storageKey,'{broken');
  assert.throws(()=>api.list(),/read|damaged|invalid/i);
  assert.throws(()=>api.save(draft()),/read|damaged|invalid/i);
  assert.equal(data.get(api.storageKey),'{broken');
});

test('portable entity files keep selected effects without needing a live catalog and reject malformed effects',()=>{
  const api=library(),source=draft();
  source.entry.details.spell_references=[{name:'Craft',group:'Fire',known_effects:['Ember']}];
  const file=api.serialize(source);
  assert.deepEqual(copy(api.parse(file).entry.details.spell_references),source.entry.details.spell_references);
  const bad=JSON.parse(file);bad.entry.details.spell_references[0].known_effects=[{name:'Ember'}];
  assert.throws(()=>api.parse(JSON.stringify(bad)),/known.*effects/i);
});

test('a portable file is a validated new draft, with no imported library or source identity',()=>{
  const api=library(),original=api.save(draft()),file=api.serialize(original);
  assert(!file.includes(original.id));
  const payload={...JSON.parse(file),id:original.id,revision:original.revision,command:{type:'token.delete'}};
  const imported=api.parse(JSON.stringify(payload));
  assert.deepEqual(Object.keys(imported).sort(),['baseId','baseName','entry']);
  const clone=api.save(imported);
  assert.notEqual(clone.id,original.id);assert.deepEqual(copy(clone.entry),copy(original.entry));
  assert.throws(()=>api.parse('not JSON'),/JSON/i);
  assert.throws(()=>api.parse(JSON.stringify({...payload,version:99})),/entity/i);
  for(const details of [null,{actions:[{}]},{ac:[]},{material_options:[null]},
    {spell_references:[null]},{spell_references:[{name:'Try',source_spell:1}]},
    {summoned_by:[{name:{}}]},{properties:[null]},{abilities:{dex:{toString:1}}},
    {material_selection:[{}]},{material_configuration:{surcharges:[null]}},JSON.parse('{"__proto__":{"bad":true}}')]){
    assert.throws(()=>api.parse(JSON.stringify({...payload,entry:{...payload.entry,details}})),JSON.stringify(details));
  }
  assert.throws(()=>api.save({entry:{name:' ',group:'Drakes',details:{}}}),/name/i);
  assert.equal(api.list().length,2);
});

test('material aliases and selection limits use card rules without stacking bonuses on re-placement',()=>{
  const api=library(),src=draft();
  Object.assign(src.entry.details,{
    material_configuration:{maxChoices:1},
    material_options:[
      {id:'ward',name:'Plating',aliases:['Old ward'],effects:{ac:2},effect:'Gain two AC.'},
      {id:'claw',name:'Claws',effects:{ac:8},effect:'Unused effect.'}
    ],
    material_selection:['Old ward','ward','claw']
  });
  const row=api.save(src),backup=api.serialize(row),a=api.tableEntry(row);
  assert.deepEqual(copy(row.entry.details.material_selection),['ward','claw']);
  assert.equal(a.details.ac,'16 (scales)');
  assert.equal(a.details.material_options,undefined);
  assert.equal(a.details.traits[0].name,'Plating');
  assert.match(a.details.traits[0].description,/Gain two AC/);
  assert.doesNotMatch(JSON.stringify(a),/Unused effect/);
  a.details.actions[0].description='Battle only';
  const next=api.tableEntry(api.parse(backup));
  assert.equal(next.details.ac,'16 (scales)');
  assert.equal(next.details.actions[0].description,'Push a creature. Block DC 12.');
  assert.equal(api.serialize(row),backup);
  assert.equal(api.list()[0].entry.details.ac,'14 (scales)');
});

test('typed upgrades adjust supported stats and keep conditional bonuses as readable rules',()=>{
  const api=library(),src=draft();
  Object.assign(src.entry.details,{
    meta:'Small construct',abilities:{str:'14',dex:15},speed:'20 ft., swim 40 ft.',hp:'3d8 + 4',block:'1 / +2',
    material_configuration:{kind:'upgrades'},
    material_options:[
      {name:'Stature',id:'large',effects:{sizeSteps:1,str:2,dex:3,walkSpeed:10,maxHpDice:'1d8'}},
      {name:'Wind shield',id:'shield',effects:{combatBlock:4},effect:'Gain four Block when combat begins.'}
    ],
    material_selection:['large','shield']
  });
  const d=api.tableEntry(api.save(src)).details;
  assert.equal(d.size,'Medium');assert.equal(+d.abilities.str,16);assert.equal(+d.abilities.dex,18);
  assert.equal(d.speed,'30 ft., swim 40 ft.');
  assert.equal(d.hp.replaceAll(' ',''),'3d8+4+1d8');
  src.entry.details.hp='3d8 + 4 (17)';
  assert.equal(api.tableEntry(src).details.hp.replaceAll(' ',''),'17+1d8');
  assert.equal(d.block,'1 / +2');assert.match(d.traits[1].description,/when combat begins/);
  src.entry.details.speed='fly 30 ft.';src.entry.details.hp='Varies by summoner';
  src.entry.details.abilities.str='14–16';
  const missing=api.tableEntry(src).details;
  assert.equal(missing.speed,'fly 30 ft.');assert.equal(missing.hp,'Varies by summoner');
  assert.equal(missing.abilities.str,'14–16');
  assert.match(missing.traits[0].description,/1d8/);
});

test('tabletop plain-text rules retain authored Block DCs and uncommon action groups once',()=>{
  const api=library(),src=draft();
  Object.assign(src.entry.details,{
    traits:[{name:'Weathered',description:'Always on.'}],
    properties:{Grounded:'Resists wind.'},
    reactions:[{name:'Parry',block_dc:'14',description:'Stop one blow. Block DC 14.'}],
    mythic_actions:[{name:'Storm',block_dc:19,description:'Call thunder.'}],
    regional_effects:[{name:'Drizzle',description:'Rains at dawn.'}]
  });
  const before=copy(src),d=api.tableEntry(src).details;
  assert.equal(d.actions[0].description,'Push a creature. Block DC 12.');
  assert.equal(d.reactions[0].description,'Stop one blow. Block DC 14.');
  assert.deepEqual(copy(d.traits.map(t=>t.name)),['Weathered','Grounded','Mythic action · Storm','Regional effect · Drizzle']);
  assert.equal(d.traits[2].description,'Call thunder. Block DC 19.');
  assert.equal(d.traits[3].description,'Rains at dawn.');
  assert.deepEqual(src,before);
});
