import test from 'node:test';
import assert from 'node:assert/strict';
import {SHEETS_KEY,characterStats} from '../tabletop/web/resources.mjs';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import Conditions from '../web/character-conditions.js';

const LINKS_KEY='vara.tabletop.links.v1';
const rules={reconcile:character=>structuredClone(character),derive:()=>({armorClass:10,speed:30,abilities:{}})};
const character=()=>({id:'linked',name:'Linked character',notes:'Original note',inventory:[],conditions:[],conditionEffects:{},resources:{hp:{current:20,max:20},block:{current:0,max:4}}});
let fixtureId=0;
async function fixture(t){
  const originals=Object.fromEntries(['localStorage','fetch','CharacterRules','CharacterConditions'].map(key=>[key,globalThis[key]]));
  let release;const manifest=new Promise(resolve=>release=resolve),writes=[];
  const service=new RoomService(new MemoryStore()),created=await service.create('0123456789abcdef','Resource revisions','DM');
  const id=created.view.scene.tokens.find(token=>token.canEditStats).id;
  const linked=await service.command(created.key,{type:'token.update',id,name:character().name,...characterStats(character(),rules.derive()),expectedResourceRevision:0,
    expectedSpatialProfileRevision:created.view.scene.tokens.find(token=>token.id===id).spatialProfileRevision});
  const before=structuredClone(linked.scene.tokens.find(token=>token.id===id));
  const state={server:'https://table.example',view:await service.command(created.key,{type:'token.damage',id,amount:8})};
  const after=structuredClone(state.view.scene.tokens.find(token=>token.id===id));
  const key=()=>state.server+'|'+state.view.id+'|'+state.view.self.id+'|'+after.id;
  const storage=new Map([[SHEETS_KEY,JSON.stringify({version:1,activeId:'linked',characters:[character(),{id:'other',notes:'Other original note'}]})],
    [LINKS_KEY,JSON.stringify({[key()]:{kind:'character',id:'linked',resourceRevision:0}})]]);
  globalThis.localStorage={getItem:key=>storage.get(key) ?? null,setItem:(key,value)=>{writes.push({key,value:JSON.parse(value)});storage.set(key,value);}};
  globalThis.fetch=async url=>String(url).endsWith('/data/catalog-manifest.json')?manifest:new Response('{}');
  globalThis.CharacterRules={create:()=>rules};
  globalThis.CharacterConditions=Conditions;
  const {LocalSources}=await import('../tabletop/web/sources.mjs?push-fixture='+(++fixtureId));
  let pulls=0;const pulled=[],errors=[];
  const sources=Object.assign(Object.create(LocalSources.prototype),{getView:()=>state.view,getServer:()=>state.server,tail:Promise.resolve(),notify:message=>errors.push(message),
    onPull:async(id,patch)=>{pulled.push({id,patch});state.view=await service.command(created.key,{type:'token.update',id,...patch});return state.view;}});
  sources.pull=function(){pulls++;return LocalSources.prototype.pull.call(this);};
  t.after(()=>{release(new Response('{}'));for(const [key,value] of Object.entries(originals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
  return {state,storage,writes,before,after,sources,key,LocalSources,service,created,pulled,errors,pulls:()=>pulls,
    release:()=>release(new Response(JSON.stringify({builder:'data/test-builder.json',sections:[],tabletopHelpers:[]}))),
    saved:()=>JSON.parse(storage.get(SHEETS_KEY)),save:value=>storage.set(SHEETS_KEY,JSON.stringify(value))};
}

test('a linked resource push merges into the latest character container after helpers load',async t=>{
  const h=await fixture(t),pushing=h.sources.push(h.before,h.after),latest=h.saved();
  latest.activeId='other';latest.characters[0].notes='New linked note';latest.characters[0].inventory=[{name:'New item'}];latest.characters[0].deathSaves={successes:1,failures:2};
  latest.characters[0].resources.hp.current=18;latest.characters[0].resources.block={current:3,max:4};
  latest.characters[1].notes='New unrelated note';latest.characters.push({id:'new-character',notes:'Keep newly saved character'});h.save(latest);
  h.release();await pushing;
  const saved=h.saved();assert.equal(saved.characters[0].resources.hp.current,12,'Accepted server HP is an absolute value, not a local delta.');
  assert.deepEqual(saved.characters[0].resources.block,{current:3,max:4},'Unchanged resource fields retain their latest local values.');
  assert.equal(saved.characters[0].notes,'New linked note');assert.deepEqual(saved.characters[0].inventory,[{name:'New item'}]);assert.deepEqual(saved.characters[0].deathSaves,{successes:1,failures:2});
  assert.deepEqual(saved.characters.slice(1),latest.characters.slice(1));assert.equal(saved.activeId,'other');assert.equal(h.pulls(),1);
  const token=h.state.view.scene.tokens.find(token=>token.id===h.after.id);assert.equal(token.resources.block.current,3);assert.equal(token.hp,12);
  assert.equal(h.pulled.length,1);assert.equal(h.pulled[0].patch.expectedResourceRevision,h.after.resourceRevision);assert.deepEqual(h.errors,[]);
});

for(const transition of ['leave','room','actor','server','unlink','relink','deleted source','deleted token','permission revoked'])
test(`a waiting linked resource push does not write after ${transition}`,async t=>{
  const h=await fixture(t),pushing=h.sources.push(h.before,h.after),originalKey=h.key();
  if(transition==='leave')h.state.view=null;
  if(transition==='room')h.state.view.id='replacement';
  if(transition==='actor')h.state.view.self.id='replacement';
  if(transition==='server')h.state.server='https://replacement.example';
  if(transition==='unlink')h.storage.set(LINKS_KEY,'{}');
  if(transition==='relink')h.storage.set(LINKS_KEY,JSON.stringify({[originalKey]:{kind:'character',id:'other'}}));
  if(transition==='deleted source'){const saved=h.saved();saved.characters=saved.characters.filter(row=>row.id!=='linked');h.save(saved);}
  if(transition==='deleted token')h.state.view.scene.tokens=[];
  if(transition==='permission revoked')h.state.view.scene.tokens.find(token=>token.id===h.after.id).canEditStats=false;
  const expected=h.storage.get(SHEETS_KEY);h.release();await pushing;
  assert.equal(h.storage.get(SHEETS_KEY),expected);assert.equal(h.writes.length,0);assert.equal(h.pulls(),0);
});

test('a newer authoritative resource revision uses normal pull instead of replaying the old push',async t=>{
  const h=await fixture(t),pushing=h.sources.push(h.before,h.after);
  h.state.view=await h.service.command(h.created.key,{type:'token.damage',id:h.after.id,amount:1});
  await assert.rejects(h.service.command(h.created.key,{type:'token.stats',id:h.after.id,hp:h.after.hp,expectedResourceRevision:h.after.resourceRevision}),error=>error.status===409);
  const newest=h.state.view.scene.tokens.find(token=>token.id===h.after.id),latest=h.saved();latest.characters[0].notes='Keep latest note';h.save(latest);
  h.release();await pushing;
  assert.equal(h.pulls(),1);assert.equal(h.saved().characters[0].resources.hp.current,newest.hp);assert.equal(h.saved().characters[0].notes,'Keep latest note');
  assert(h.writes.filter(write=>write.key===SHEETS_KEY).every(write=>write.value.characters[0].resources.hp.current===newest.hp),'An older acknowledged value must never overwrite a newer resource revision.');
  assert.deepEqual(h.errors,[]);
});

test('a resource push acknowledges its matching revision even when the local values already match',async t=>{
  const h=await fixture(t),pushing=h.sources.push(h.before,h.after),latest=h.saved();
  latest.characters[0].resources.hp.current=h.after.hp;latest.characters[0].resources.block.current=3;h.save(latest);
  h.release();await pushing;
  assert.equal(JSON.parse(h.storage.get(LINKS_KEY))[h.key()].resourceRevision,h.after.resourceRevision);
  assert.equal(h.writes.filter(write=>write.key===SHEETS_KEY).length,0);
  assert.equal(h.state.view.scene.tokens.find(token=>token.id===h.after.id).resources.block.current,3);
  assert.equal(h.pulls(),1);assert.equal(h.pulled.length,1);assert.deepEqual(h.errors,[]);
});

test('an older push never downgrades a link that already acknowledged a newer resource revision',async t=>{
  const h=await fixture(t),pushing=h.sources.push(h.before,h.after),links=JSON.parse(h.storage.get(LINKS_KEY));
  links[h.key()].resourceRevision=h.after.resourceRevision+1;h.storage.set(LINKS_KEY,JSON.stringify(links));
  const latest=h.saved();latest.characters[0].resources.hp.current=9;h.save(latest);
  h.release();await pushing;
  assert.equal(h.saved().characters[0].resources.hp.current,9);assert.equal(JSON.parse(h.storage.get(LINKS_KEY))[h.key()].resourceRevision,h.after.resourceRevision+1);
  assert.equal(h.writes.length,0);assert.equal(h.pulls(),0);
});

test('a pull started before push never replays the character snapshot captured before acknowledgement',{timeout:5000},async t=>{
  const h=await fixture(t),latest=h.saved();latest.characters[0].resources.block.current=3;h.save(latest);
  let releasePull,captured,acknowledged,hold=true;
  const held=new Promise(resolve=>releasePull=resolve),sourceCaptured=new Promise(resolve=>captured=resolve),ack=new Promise(resolve=>acknowledged=resolve);
  t.after(()=>releasePull());
  h.sources.syncConditions=async function(...args){
    const source=await h.LocalSources.prototype.syncConditions.apply(this,args);
    if(hold){hold=false;captured();await held;}return source;
  };
  const setItem=globalThis.localStorage.setItem;
  globalThis.localStorage.setItem=(key,value)=>{setItem(key,value);if(key===LINKS_KEY && JSON.parse(value)[h.key()]?.resourceRevision===h.after.resourceRevision)acknowledged();};
  const pulling=h.sources.pull();h.release();await sourceCaptured;
  const pushing=h.sources.push(h.before,h.after);await ack;
  assert.equal(h.saved().characters[0].resources.hp.current,h.after.hp);
  releasePull();await Promise.all([pulling,pushing]);
  assert(h.pulled.length>0,'The overlap must exercise an actual outgoing pull patch.');
  assert(h.pulled.every(({patch})=>patch.hp===h.after.hp),'No pull may send the captured old HP back to the authoritative server.');
  assert.equal(h.state.view.scene.tokens.find(token=>token.id===h.after.id).hp,h.after.hp);
  assert.equal(h.state.view.scene.tokens.find(token=>token.id===h.after.id).resources.block.current,3);
  assert.equal(h.saved().characters[0].resources.hp.current,h.after.hp);assert.equal(h.saved().characters[0].resources.block.current,3);
  assert.deepEqual(h.errors,[]);
});

for(const transition of ['leave','permission revoked'])test(`a pull rechecks access after its condition result waits through ${transition}`,async t=>{
  const h=await fixture(t);let releasePull,captured;
  const held=new Promise(resolve=>releasePull=resolve),sourceCaptured=new Promise(resolve=>captured=resolve);t.after(()=>releasePull());
  h.sources.syncConditions=async function(...args){const source=await h.LocalSources.prototype.syncConditions.apply(this,args);captured();await held;return source;};
  const pulling=h.sources.pull();h.release();await sourceCaptured;
  if(transition==='leave')h.state.view=null;
  else h.state.view.scene.tokens.find(token=>token.id===h.after.id).canEditStats=false;
  const writes=h.writes.length;releasePull();await pulling;
  assert.equal(h.pulled.length,0);assert.equal(h.writes.length,writes);assert.deepEqual(h.errors,[]);
});
