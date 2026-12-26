import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {characterStats,updateCharacterResources} from '../tabletop/web/resources.mjs';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {monsterSpatialProfile} from '../tabletop/web/spatial-sources.mjs';

test('built tabletop loads typed vision after checks and derives only eligible carried capabilities',async()=>{
  const keys=['fetch','document','CharacterVision'],originals=Object.fromEntries(keys.map(key=>[key,globalThis[key]])),loaded=[];
  delete globalThis.CharacterVision;
  globalThis.fetch=async url=>new Response(await fs.readFile(fileURLToPath(url)));
  globalThis.document={createElement:()=>({}),head:{append(script){
    fs.readFile(fileURLToPath(script.src),'utf8').then(source=>{
      try{loaded.push(new URL(script.src).pathname);vm.runInThisContext(source,{filename:fileURLToPath(script.src)});script.onload();}
      catch(error){script.onerror(error);}
    },error=>script.onerror(error));
  }}};
  try{
    const {loadReferences}=await import('../site/tabletop/sources.mjs?typed-vision-regression');
    const {rules,catalog:current}=await loadReferences();
    const stems=loaded.map(path=>path.split('/').at(-1).split('.')[0]);
    assert.equal(stems.filter(stem=>stem==='character-vision').length,1,'The built compact runtime must load CharacterVision exactly once.');
    assert.ok(stems.indexOf('character-checks')>=0 && stems.indexOf('character-checks')<stems.indexOf('character-vision'),'Vision source traversal requires CharacterChecks first.');
    assert.ok(stems.indexOf('character-vision')<stems.indexOf('character-actions'),'The compact runtime must retain the canonical character dependency order.');
    assert.ok(stems.includes('character-conditions'),'The typed source merge must retain tabletop condition rules.');
    for(const stem of ['character-builder','character-drafts','character','popup-dismissal'])assert.equal(stems.includes(stem),false,`${stem} must stay outside compact reference loading.`);
    assert.equal(typeof globalThis.CharacterVision?.derive,'function');
    const monk=rules.enable(CharacterState.normalizeCharacter({level:1}));
    monk.build.classId=rules.metadata.classes.find(row=>row.name==='Monk').id;
    const group=rules.derive(monk).choices.find(row=>row.options.some(option=>option.name==='Blind Oracle'));
    const oracle=group.options.find(row=>row.name==='Blind Oracle');
    const projected=()=>characterStats(monk,rules.derive(monk),current,rules.metadata).spatialProfile;
    monk.build.choices[group.id]=[oracle.id];
    assert.equal(projected().normalVision,false);
    const ranges=()=>Object.fromEntries(projected().automaticSenses.map(row=>[row.kind,row.range.feet]));
    assert.deepEqual(ranges(),{aurasight:40,echosight:120});
    monk.level=2;assert.deepEqual(ranges(),{aurasight:45,echosight:140});
    monk.level=12;assert.deepEqual(ranges(),{aurasight:95,echosight:340});
    monk.build.choices[group.id].push(oracle.id);
    assert.deepEqual(ranges(),{aurasight:95,echosight:340});
    monk.level=1;assert.deepEqual(ranges(),{aurasight:40,echosight:120});
    monk.build.choices[group.id]=[];assert.equal(projected().normalVision,true);
    const monsters=current.find(section=>section.key==='monsters').entries;
    const profileFor=name=>monsterSpatialProfile(monsters.find(entry=>entry.name===name));
    const feet=(name,kind)=>profileFor(name).automaticSenses.find(row=>row.kind===kind)?.range.feet;
    for(const entry of monsters)assert.doesNotThrow(()=>monsterSpatialProfile(entry),entry.name);
    for(const [name,kind,range] of [
      ['Goblin Shark','electrolocation',20],['Great Iron','metalsense',240],['Giant Pit Viper','heatvision',30],
      ['Undead-Quelling Crystal Breather','undeadsense',60],['Forest Trapper','movement',20],
      ['Mageripper Swarm','aurasight',30],['Death Giant','darksight',120],['Nightshade Zombie','darksight',60],
      ['Barrow Wraith','etherealsight',60],['Snow Elf Scout','mistsight',60],['Stormcrowned Sky Titan','lowlight',5280]
    ])assert.equal(feet(name,kind),range,name);
    assert.ok(profileFor('Giant Black Widow Spider').unresolved.some(row=>row.kind==='websense' && row.range.mode==='unknown'));
    const lizard=profileFor('Bark Lizard');
    assert.ok(!lizard.automaticSenses.some(row=>row.kind==='tremorsense'));
    assert.ok(lizard.activatableSenses.some(row=>row.kind==='tremorsense' && row.range.feet===60));
    const catalog=[{key:'items',entries:[{entryId:'runtime-lamp',name:'Runtime lamp',group:'Tools',details:{},automation:{
      choices:[],effects:[],grants:[],baseGrants:[],vision:[
        {key:'lamp-light',kind:'light',range:{mode:'feet',feet:25},operation:'grant',activation:'manual',activationKey:'lamp-on'},
        {key:'lamp-sight',kind:'darkvision',range:{mode:'feet',feet:45},operation:'grant',activation:'manual'}
      ]
    }}]}],character={level:1,conditions:[],inventory:[{id:'held-lamp',entryId:'runtime-lamp',equipped:true,quantity:1}],spells:[]},derived={};
    const before=JSON.stringify({character,derived,catalog}),result=CharacterVision.derive(character,derived,catalog,{});
    assert.deepEqual(result.lightSources.map(row=>({kind:row.kind,feet:row.range.feet,activation:row.activation,sourceType:row.sourceType,binding:row.binding})),
      [{kind:'light',feet:25,activation:'manual',sourceType:'inventory',binding:{id:'held-lamp',entryId:'runtime-lamp'}}]);
    assert.equal(result.lightSources[0].activationId,'["held-lamp","runtime-lamp","lamp-on"]','The carried activation handle must use the declared stable activation key.');
    assert.deepEqual(result.activatableSenses.map(row=>({kind:row.kind,feet:row.range.feet,revealsTerrain:row.revealsTerrain})),
      [{kind:'darkvision',feet:45,revealsTerrain:true}]);
    assert.deepEqual(result.automaticSenses,[],'Available manual sources must not activate themselves.');
    assert.deepEqual(result.unresolved,[]);
    assert.equal(JSON.stringify({character,derived,catalog}),before,'Derivation must not alter linked character data or source declarations.');
    for(const patch of [{quantity:0},{equipped:false}]){
      const unavailable=structuredClone(character);Object.assign(unavailable.inventory[0],patch);
      const next=CharacterVision.derive(unavailable,derived,catalog,{});
      assert.deepEqual(next.lightSources,[],'An unavailable carried source must stop granting light.');
      assert.deepEqual(next.activatableSenses,[],'An unavailable carried source must stop granting manual senses.');
    }
  }finally{
    for(const [key,value] of Object.entries(originals)){
      if(value===undefined)delete globalThis[key];else globalThis[key]=value;
    }
  }
});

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

test('built tabletop imports generated-score metadata before linking and preserves applied scores through resource sync',async()=>{
  const keys=['fetch','document','window','localStorage','CharacterAbilityScores','CharacterState','CharacterBuilder','CharacterDrafts'];
  const originals=Object.fromEntries(keys.map(key=>[key,globalThis[key]])),storage=new Map(),loaded=[];
  for(const key of ['CharacterAbilityScores','CharacterState','CharacterBuilder','CharacterDrafts'])delete globalThis[key];
  globalThis.window=new EventTarget();
  globalThis.localStorage={getItem:key=>storage.get(key) ?? null,setItem:(key,value)=>storage.set(key,value)};
  globalThis.fetch=async url=>new Response(await fs.readFile(fileURLToPath(url)));
  globalThis.document={createElement:()=>({}),head:{append(script){
    fs.readFile(fileURLToPath(script.src),'utf8').then(source=>{
      try{loaded.push(new URL(script.src).pathname);vm.runInThisContext(source,{filename:fileURLToPath(script.src)});script.onload();}
      catch(error){script.onerror(error);}
    },error=>script.onerror(error));
  }}};
  try{
    const built=new URL('../site/tabletop/sources.mjs?generated-score-regression',import.meta.url);
    const {loadReferences,LocalSources}=await import(built.href);
    const {rules,catalog}=await loadReferences();
    const scoreIndex=loaded.findIndex(path=>/\/character-ability-scores\.[^/]+\.js$/.test(path));
    const stateIndex=loaded.findIndex(path=>/\/character-state\.[^/]+\.js$/.test(path));
    assert.ok(scoreIndex>=0,'The built tabletop must load the pure ability-score helper.');
    assert.ok(scoreIndex<stateIndex,'Generator metadata must be understood before character state loads.');
    const castingIndex=loaded.findIndex(path=>/\/character-casting\.[^/]+\.js$/.test(path));
    const automationIndex=loaded.findIndex(path=>/\/character-automation\.[^/]+\.js$/.test(path));
    assert.ok(castingIndex>=0 && castingIndex<automationIndex,'Automation needs the casting metadata API loaded first.');
    assert.equal(typeof CharacterCasting.spellMetadata,'function','The built runtime must expose cheap spell metadata to automation.');
    assert.equal(typeof CharacterEquipment.defenseTrained,'function','The built runtime must expose shield training to prerequisites.');
    assert.equal(typeof CharacterChecks.deathSaveOutcome,'function','The compact runtime must expose the shared death-save outcome API.');
    const deathRule=RulesConfig.values.deathSaves;assert.ok(deathRule,'Current authored death-save settings must reach the compact runtime.');
    for(const slots of [1,5]){
      const state={successes:0,failures:0,slots,hp:0,hpMaximum:12},before=JSON.stringify([state,deathRule]);
      const success=CharacterChecks.deathSaveOutcome({face:8,total:deathRule.successThreshold},state,deathRule);
      assert.equal(success.kind,'success');assert.equal(success.successes,Math.min(slots,deathRule.successesOnSuccess));
      const one=CharacterChecks.deathSaveOutcome({face:1,total:deathRule.successThreshold+100},state,deathRule);
      assert.equal(one.kind,'natural-one');assert.equal(one.failures,Math.min(slots,deathRule.naturalOneFailures));
      const twenty=CharacterChecks.deathSaveOutcome({face:20,total:deathRule.successThreshold-100},{...state,successes:slots,failures:slots},deathRule);
      assert.equal(twenty.kind,'natural-twenty');assert.equal(twenty.successes,0);assert.equal(twenty.failures,0);
      assert.equal(twenty.hp,Math.min(state.hpMaximum,deathRule.naturalTwentyHealing));
      assert.equal(JSON.stringify([state,deathRule]),before,'The shared helper must not mutate character inputs or the compiled rules.');
    }
    assert.equal(globalThis.CharacterBuilder,undefined,'The tabletop must not load the builder UI.');
    assert.equal(globalThis.CharacterDrafts,undefined,'The tabletop must not load draft-editor UI state.');
    const scores=globalThis.CharacterAbilityScores,state=globalThis.CharacterState;
    const config=RulesConfig.values.abilityScoreGeneration,codes=RulesConfig.abilityCodes;
    assert.equal(config.standardArray.length,codes.length);
    let proposal=scores.select(undefined,'standard-array',config);
    for(const [index,code] of codes.entries())proposal=scores.assign(proposal,code,proposal.standardArray.pool[index].id,config);
    const expectedScores=Object.fromEntries(codes.map((code,index)=>[code,config.standardArray[index]]));
    let character=rules.enable(state.normalizeCharacter({id:'generator-linked-character',level:1,name:'Generated score character',notes:'Keep the generator workspace.'}));
    const availableClass=rules.metadata.classes.find(owner=>owner.id);assert.ok(availableClass);
    character.build.classId=availableClass.id;
    character=scores.apply(character,proposal,config);
    // Keep an unapplied second proposal beside the scores already in use.
    character.build.abilityScoreGeneration=scores.select(character.build.abilityScoreGeneration,'point-buy',config);
    character=rules.reconcile(state.normalizeCharacter(character));
    const workspace=structuredClone(character.build.abilityScoreGeneration);
    assert.equal(workspace.method,'point-buy');assert.equal(workspace.applied.method,'standard-array');
    const imported=state.importCharacter(state.exportCharacter(character));
    assert.deepEqual(imported.abilities,expectedScores);
    assert.deepEqual(imported.build.abilityScoreGeneration,workspace);
    storage.set('vara.character-sheets.v1',JSON.stringify({version:1,activeId:imported.id,characters:[imported]}));
    const service=new RoomService(new MemoryStore()),created=await service.create('0123456789abcdef','Generated score sync','DM');
    let view=created.view;
    const id=view.scene.tokens.find(token=>token.canEditStats && token.kind==='hero').id;
    const sources=new LocalSources({getView:()=>view,getServer:()=>'https://generator-table.test',notify:message=>assert.fail(message),
      onPull:async(tokenId,patch)=>{view=await service.command(created.key,{type:'token.update',id:tokenId,...patch});return view;}});
    assert.equal(sources.characters()[0].id,imported.id);
    await sources.link(id,'character',imported.id);
    const linked=structuredClone(view.scene.tokens.find(token=>token.id===id));
    assert.deepEqual(linked.statblock.abilities,rules.derive(imported).abilities);
    assert.equal(linked.hp,imported.resources.hp.current);assert.equal(linked.maxHp,imported.resources.hp.max);
    assert.ok(linked.hp>0);
    view=await service.command(created.key,{type:'token.stats',id,hp:linked.hp-1,expectedResourceRevision:linked.resourceRevision});
    await sources.push(linked,view.scene.tokens.find(token=>token.id===id));
    const saved=JSON.parse(storage.get('vara.character-sheets.v1')).characters[0];
    assert.equal(saved.resources.hp.current,imported.resources.hp.current-1);
    assert.equal(saved.resources.hp.max,imported.resources.hp.max);
    assert.deepEqual(saved.abilities,expectedScores);
    assert.deepEqual(saved.build.abilityScoreGeneration,workspace);
    assert.equal(saved.notes,imported.notes);
    assert.deepEqual(state.importCharacter(state.exportCharacter(saved)).build.abilityScoreGeneration,workspace);
    assert.equal(globalThis.CharacterBuilder,undefined);assert.equal(globalThis.CharacterDrafts,undefined);
  }finally{
    for(const [key,value] of Object.entries(originals)){
      if(value===undefined)delete globalThis[key];else globalThis[key]=value;
    }
  }
});
