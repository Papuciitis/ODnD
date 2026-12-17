import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {SHEETS_KEY,characterStats} from '../tabletop/web/resources.mjs';
import Conditions from '../web/character-conditions.js';

const LINKS_KEY='vara.tabletop.links.v1',feet=value=>({mode:'feet',feet:value});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
let sequence=0;
async function fixture(t,{holdManifest=false,dispatch}={}){
  const names=['localStorage','fetch','CharacterRules','CharacterConditions','CharacterVision','MagicItems'],original=Object.fromEntries(names.map(name=>[name,globalThis[name]]));
  const context=vm.createContext({RulesConfig:{abilityNames:{str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'}}});
  for(const name of ['magic-items','character-checks','character-automation','character-vision'])vm.runInContext(fs.readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),context);
  const declaration={key:'tier-one',activationKey:'lamp-toggle',kind:'light',range:feet(20),operation:'grant',activation:'manual',source:'lamp',sourceName:'Controlled lamp',declarationEntryId:'lamp'};
  const metadata={automation:{sources:{lamp:{vision:[declaration]}}}},catalog=[{key:'magic-items',entries:[{entryId:'lamp',name:'Controlled lamp',automationId:'lamp',details:{attunement:'Yes'}}]}];
  const rules={metadata,reconcile:value=>structuredClone(value),derive:()=>({armorClass:10,speed:30,abilities:{}})};
  const character={id:'linked',name:'Controlled source',notes:'Keep latest note',deathSaves:{successes:1,failures:2},conditions:[],conditionEffects:{},
    inventory:[{id:'held-lamp',entryId:'lamp',equipped:true,quantity:1,attuned:true}],resources:{hp:{current:20,max:20},block:{current:3,max:4}}};
  const store=new MemoryStore(),service=new RoomService(store),created=await service.create('0123456789abcdef','Source synchronization','GM'),id=created.view.scene.tokens.find(row=>row.canEditStats).id;
  const state={server:'https://synthetic.invalid',view:created.view},key=()=>state.server+'|'+state.view.id+'|'+state.view.self.id+'|'+id;
  const data=new Map([[SHEETS_KEY,JSON.stringify({activeId:'linked',characters:[character,{id:'other',notes:'Other sheet'}]})],[LINKS_KEY,JSON.stringify({[key()]:{kind:'character',id:'linked'}})]]),errors=[],patches=[];
  globalThis.localStorage={getItem:name=>data.get(name) ?? null,setItem:(name,value)=>data.set(name,value)};
  Object.assign(globalThis,{CharacterRules:{create:()=>rules},CharacterConditions:Conditions,CharacterVision:context.CharacterVision,MagicItems:{apply:()=>{}}});
  const manifest=deferred();if(!holdManifest)manifest.resolve();
  globalThis.fetch=async url=>{if(String(url).endsWith('catalog-manifest.json')){await manifest.promise;return new Response(JSON.stringify({builder:'data/metadata.json',sections:[{url:'data/catalog.json'}],tabletopHelpers:[]}));}
    return new Response(JSON.stringify(String(url).endsWith('metadata.json')?metadata:catalog[0]));};
  const {LocalSources}=await import('../tabletop/web/sources.mjs?spatial-sync='+(++sequence));
  const sources=Object.assign(Object.create(LocalSources.prototype),{getView:()=>state.view,getServer:()=>state.server,tail:Promise.resolve(),notify:message=>errors.push(message),onChange:()=>{},
    onPull:async(tokenId,patch)=>{patches.push(structuredClone(patch));if(dispatch)await dispatch(patch);state.view=await service.command(created.key,{type:'token.update',id:tokenId,...patch});return state.view;}});
  t.after(()=>{manifest.resolve();for(const name of names){if(original[name]===undefined)delete globalThis[name];else globalThis[name]=original[name];}});
  return {sources,state,service,store,created,id,key,data,errors,patches,metadata,catalog,declaration,rules,release:()=>manifest.resolve(),failReferences:()=>manifest.reject(new Error('Controlled helper fetch failure')),
    saved:()=>JSON.parse(data.get(SHEETS_KEY)),save:value=>data.set(SHEETS_KEY,JSON.stringify(value)),token:()=>state.view.scene.tokens.find(row=>row.id===id)};
}
async function seedActiveLamp(h){
  const character=h.saved().characters[0],before=h.token();
  h.state.view=await h.service.command(h.created.key,{type:'token.update',id:h.id,...characterStats(character,h.rules.derive(character),h.catalog,h.metadata),
    expectedResourceRevision:before.resourceRevision,expectedSpatialProfileRevision:before.spatialProfileRevision});
  const token=h.token();h.state.view=await h.service.command(h.created.key,{type:'spatial.activate',id:h.id,
    activationId:token.spatialProfile.lightSources[0].activationId,active:true,expectedSpatialProfileRevision:token.spatialProfileRevision});
  assert.equal(h.token().activeSpatialSources.length,1);
}

test('real source pulls forward metadata gates and revoke selected lights without rewriting character fields',async t=>{
  const h=await fixture(t);await h.sources.pull();
  let token=h.token();assert.equal(token.spatialProfile.lightSources.length,1);const id=token.spatialProfile.lightSources[0].activationId;
  h.state.view=await h.service.command(h.created.key,{type:'spatial.activate',id:h.id,activationId:id,active:true,expectedSpatialProfileRevision:token.spatialProfileRevision});
  h.declaration.key='tier-two';h.declaration.range=feet(40);await h.sources.pull();token=h.token();
  assert.equal(token.spatialProfile.lightSources[0].range.feet,40);assert.deepEqual(token.activeSpatialSources,[id]);
  for(const [field,value] of [['equipped',false],['quantity',0],['attuned',false]]){
    const restored=h.saved();Object.assign(restored.characters[0].inventory[0],{equipped:true,quantity:1,attuned:true});h.save(restored);await h.sources.pull();
    token=h.token();h.state.view=await h.service.command(h.created.key,{type:'spatial.activate',id:h.id,activationId:id,active:true,expectedSpatialProfileRevision:token.spatialProfileRevision});
    const saved=h.saved();Object.assign(saved.characters[0].inventory[0],{equipped:true,quantity:1,attuned:true,[field]:value});h.save(saved);await h.sources.pull();
    assert.deepEqual(h.token().spatialProfile.lightSources,[]);assert.deepEqual(h.token().activeSpatialSources,[]);
    assert.equal(h.saved().characters[0].notes,'Keep latest note');assert.deepEqual(h.saved().characters[0].deathSaves,{successes:1,failures:2});assert.equal(h.saved().characters[1].notes,'Other sheet');
  }
  assert(h.patches.every(patch=>Number.isSafeInteger(patch.expectedSpatialProfileRevision)));assert.deepEqual(h.errors,[]);
});

test('a removed local source revokes carried capabilities without rewriting unrelated token stats',async t=>{
  const h=await fixture(t);await h.sources.pull();const token=h.token(),activationId=token.spatialProfile.lightSources[0].activationId;
  h.state.view=await h.service.command(h.created.key,{type:'spatial.activate',id:h.id,activationId,active:true,expectedSpatialProfileRevision:token.spatialProfileRevision});
  const saved=h.saved();saved.characters=saved.characters.filter(row=>row.id!=='linked');h.save(saved);await h.sources.pull();
  assert.deepEqual(h.token().spatialProfile.lightSources,[]);assert.deepEqual(h.token().activeSpatialSources,[]);assert.equal(h.token().hp,token.hp);
  assert.equal(h.saved().characters[0].notes,'Other sheet');assert.match(h.errors[0],/missing|relink/i);
});

test('a held obsolete source error does not notify after unlink and its queued clear still completes', {timeout:5000},async t=>{
  const h=await fixture(t),gate=deferred(),started=deferred();h.data.set(LINKS_KEY,JSON.stringify({[h.key()]:{kind:'monster',id:'old-monster'}}));
  h.sources.monsters=async()=>{started.resolve();await gate.promise;throw new Error('Obsolete lookup error');};
  const pulling=h.sources.pull();await started.promise;const unlinking=h.sources.unlink(h.id);gate.resolve();await Promise.allSettled([pulling,unlinking]);
  assert.deepEqual(h.errors,[]);assert(h.patches.some(patch=>patch.type==='spatial.clear'));assert.deepEqual(h.token().activeSpatialSources,[]);
});

test('a held first source update followed by unlink settles to a cleared server profile and cannot replay',{timeout:5000},async t=>{
  const gate=deferred(),started=deferred();let held=true;
  const h=await fixture(t,{dispatch:async patch=>{if(held && !patch.type){held=false;started.resolve();await gate.promise;}}});
  t.after(()=>gate.resolve());const pulling=h.sources.pull();await started.promise;
  const oldRevision=h.token().spatialProfileRevision,unlinking=h.sources.unlink(h.id);gate.resolve();await Promise.all([pulling,unlinking]);await h.sources.pull();
  const stored=(await h.service.read()).scene.tokens.find(row=>row.id===h.id);
  assert.deepEqual(stored.spatialProfile.lightSources,[]);assert.deepEqual(stored.activeSpatialSources,[]);assert.deepEqual(stored.spatialRangeOverrides,{});
  assert.ok(stored.spatialProfileRevision>oldRevision);assert.equal(h.sources.linkFor(h.id),undefined);assert(h.patches.some(patch=>patch.type==='spatial.clear'));
  const before=await h.store.get('room');await assert.rejects(h.service.command(h.created.key,{type:'token.update',id:h.id,
    spatialProfile:{lightSources:[]},expectedSpatialProfileRevision:oldRevision}),{status:409});assert.deepEqual(await h.store.get('room'),before);
  assert.deepEqual(h.errors,[]);
});

test('a later explicit relink is retained rather than erased by a queued unlink clear',{timeout:5000},async t=>{
  const gate=deferred(),started=deferred();let held=true;
  const h=await fixture(t,{dispatch:async patch=>{if(held && !patch.type){held=false;started.resolve();await gate.promise;}}});
  t.after(()=>gate.resolve());const pulling=h.sources.pull();await started.promise;
  const unlinking=h.sources.unlink(h.id),relinking=h.sources.link(h.id,'character','other');await Promise.resolve();gate.resolve();
  await Promise.all([pulling,unlinking,relinking]);await h.sources.pull();
  assert.equal(h.sources.linkFor(h.id).id,'other');assert.equal(h.token().statblock.sourceId,'other');assert.deepEqual(h.token().activeSpatialSources,[]);
  assert.equal(h.patches.filter(patch=>patch.type==='spatial.clear').length,0);assert.deepEqual(h.errors,[]);
});

test('a newer relink that fails before adoption cannot cancel the queued active-source unlink',{timeout:5000},async t=>{
  const h=await fixture(t,{holdManifest:true});await seedActiveLamp(h);const tail=deferred();h.sources.tail=tail.promise;t.after(()=>tail.resolve());
  const unlinking=h.sources.unlink(h.id),replacement=h.sources.link(h.id,'character','other');h.failReferences();
  await assert.rejects(replacement,/Controlled helper fetch failure/);tail.resolve();assert.equal(await unlinking,true);await h.sources.pull();
  const stored=(await h.service.read()).scene.tokens.find(row=>row.id===h.id);
  assert.equal(h.sources.linkFor(h.id),undefined);assert.deepEqual(stored.activeSpatialSources,[]);assert.deepEqual(stored.spatialProfile.lightSources,[]);
  assert.deepEqual(h.patches.map(patch=>patch.type),['spatial.clear']);assert.deepEqual(h.errors,[]);
});

test('a newer relink adopted after successful helper loading retains precedence over a queued unlink',{timeout:5000},async t=>{
  const h=await fixture(t,{holdManifest:true});await seedActiveLamp(h);const tail=deferred(),adopted=deferred();h.sources.tail=tail.promise;t.after(()=>tail.resolve());
  const write=globalThis.localStorage.setItem;globalThis.localStorage.setItem=(key,value)=>{write(key,value);if(key===LINKS_KEY && JSON.parse(value)[h.key()]?.id==='other')adopted.resolve();};
  const unlinking=h.sources.unlink(h.id),replacement=h.sources.link(h.id,'character','other');h.release();await adopted.promise;tail.resolve();
  await Promise.all([unlinking,replacement]);await h.sources.pull();
  assert.equal(h.sources.linkFor(h.id).id,'other');assert.equal(h.token().statblock.sourceId,'other');assert.deepEqual(h.token().activeSpatialSources,[]);
  assert.equal(h.patches.filter(patch=>patch.type==='spatial.clear').length,0);assert(h.patches.some(patch=>patch.spatialProfile));assert.deepEqual(h.errors,[]);
});

test('a later adopted unlink supersedes the older queued revocation rather than clearing twice',{timeout:5000},async t=>{
  const h=await fixture(t);await seedActiveLamp(h);const tail=deferred();h.sources.tail=tail.promise;t.after(()=>tail.resolve());
  const first=h.sources.unlink(h.id),second=h.sources.unlink(h.id);tail.resolve();await Promise.all([first,second]);await h.sources.pull();
  assert.equal(h.patches.filter(patch=>patch.type==='spatial.clear').length,1);assert.deepEqual(h.token().activeSpatialSources,[]);assert.deepEqual(h.errors,[]);
});

test('unlink during helper loading clears even an empty profile and suppresses the captured source pull',{timeout:5000},async t=>{
  const h=await fixture(t,{holdManifest:true}),old=h.token().spatialProfileRevision,pulling=h.sources.pull();await Promise.resolve();
  const unlinking=h.sources.unlink(h.id);h.release();await Promise.all([pulling,unlinking]);await h.sources.pull();
  assert.ok(h.token().spatialProfileRevision>old);assert.deepEqual(h.token().spatialProfile.lightSources,[]);
  assert.deepEqual(h.patches.map(patch=>patch.type),['spatial.clear']);assert.deepEqual(h.errors,[]);
});

test('a held monster lookup cannot overwrite a relinked source or a replacement server context',{timeout:5000},async t=>{
  for(const transition of ['relink','server']){
    const h=await fixture(t),gate=deferred(),started=deferred();
    h.data.set(LINKS_KEY,JSON.stringify({[h.key()]:{kind:'monster',id:'old-monster'}}));
    h.sources.monsters=async()=>{started.resolve();await gate.promise;return [{name:'Old monster',_monsterEditorKey:'old-monster',details:{hp:10,senses:'darkvision 60 feet'}}];};
    const pulling=h.sources.pull();await started.promise;
    if(transition==='relink')h.data.set(LINKS_KEY,JSON.stringify({[h.key()]:{kind:'character',id:'linked'}}));else h.state.server='https://replacement.invalid';
    gate.resolve();await pulling;assert.equal(h.patches.length,0,transition);assert.deepEqual(h.errors,[]);
  }
});

test('a resumed monster source uses current encounter resources rather than the pre-lookup token',{timeout:5000},async t=>{
  const h=await fixture(t),entry={name:'Controlled monster',_monsterEditorKey:'controlled-monster',details:{hp:40,senses:'darkvision 60 feet'}};
  h.data.set(LINKS_KEY,JSON.stringify({[h.key()]:{kind:'monster',id:'controlled-monster'}}));h.sources.monsters=async()=>[entry];await h.sources.pull();
  const gate=deferred(),started=deferred();h.sources.monsters=async()=>{started.resolve();await gate.promise;return [entry];};
  const pulling=h.sources.pull();await started.promise;
  h.state.view=await h.service.command(h.created.key,{type:'token.damage',id:h.id,amount:5});gate.resolve();await pulling;
  assert.equal(h.token().hp,35);assert.deepEqual(h.errors,[]);
});

test('a current unlink failure remains truthful and retryable while abandoned failure stays silent',{timeout:5000},async t=>{
  for(const abandoned of [false,true]){
    const gate=deferred(),started=deferred(),h=await fixture(t,{dispatch:async patch=>{if(patch.type==='spatial.clear'){started.resolve();await gate.promise;throw new Error('Controlled clear failure');}}});
    await h.sources.pull();const unlinking=h.sources.unlink(h.id);await started.promise;
    if(abandoned)h.state.server='https://replacement.invalid';gate.resolve();await unlinking;
    if(abandoned)assert.deepEqual(h.errors,[]);else {assert.equal(h.errors.length,1);assert.match(h.errors[0],/unlink|source|clear/i);assert.equal(h.sources.linkFor(h.id).id,'linked');}
  }
});
