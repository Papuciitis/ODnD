import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {characterStats,updateCharacterResources} from '../tabletop/web/resources.mjs';

test('built tabletop loads current character rules and round-trips linked resources without changing build choices',async()=>{
  const originals=Object.fromEntries(['fetch','document','window','localStorage'].map(key=>[key,globalThis[key]])),storage=new Map();
  globalThis.window=new EventTarget();
  globalThis.localStorage={getItem:key=>storage.get(key) ?? null,setItem:(key,value)=>storage.set(key,value)};
  globalThis.fetch=async url=>new Response(await fs.readFile(fileURLToPath(url)));
  globalThis.document={createElement:()=>({}),head:{append(script){
    fs.readFile(fileURLToPath(script.src),'utf8').then(source=>{
      try{vm.runInThisContext(source,{filename:fileURLToPath(script.src)});script.onload();}
      catch(error){script.onerror(error);}
    },error=>script.onerror(error));
  }}};
  try{
    const {loadReferences,LocalSources}=await import('../site/tabletop/sources.mjs');
    const {rules,catalog,monsters}=await loadReferences();
    const cls=rules.metadata.classes.find(row=>row.name==='Fighter');assert.ok(cls);
    let character=rules.enable(CharacterState.normalizeCharacter({id:'current-fighter',level:3,notes:'Keep my notes',abilities:{str:16,dex:12,con:14,int:10,wis:10,cha:10}}));
    character.build.classId=cls.id;
    character=rules.reconcile(character);
    const original=structuredClone(character),base=rules.derive(character);
    assert.equal(base.cls.name,'Fighter');assert.equal(base.abilities.str,16);assert.ok(base.hpMaximum>1);
    character=CharacterConditions.applyToCharacter(character,[{id:'hobbled',stacks:2}]);
    const derived=rules.derive(character),token=characterStats(character,derived,catalog);
    assert.equal(derived.speed,base.speed/2);assert.equal(token.speed,base.speed);
    const updated=rules.reconcile(updateCharacterResources(character,token,{...token,hp:token.hp-1}));
    assert.equal(updated.resources.hp.current,character.resources.hp.current-1);
    assert.deepEqual(updated.build.choices,original.build.choices);assert.equal(updated.notes,'Keep my notes');
    assert.equal(monsters.some(entry=>/^Geochemical Golem$/i.test(entry.name)),true);
    const sources=new LocalSources({getView:()=>null}),creature=(await sources.monsters())[0];
    storage.set('vara.monsters.v2',JSON.stringify({kind:'vara.monster-browser-edits',version:1,changes:[
      {key:MonsterEditor.id(creature),mode:'override',entry:{...creature,details:{...creature.details,hp:444}}}
    ]}));
    window.dispatchEvent(Object.assign(new Event('storage'),{key:'vara.monsters.v2'}));
    await sources.tail;
    assert.equal((await sources.monsters()).find(entry=>entry.name===creature.name).details.hp,444,'compendium edits in another tab refresh the current monster source');
  }finally{
    for(const [key,value] of Object.entries(originals)){
      if(value===undefined)delete globalThis[key];else globalThis[key]=value;
    }
  }
});
