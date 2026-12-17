import test from 'node:test';
import assert from 'node:assert/strict';
import {SHEETS_KEY,characterStats} from '../tabletop/web/resources.mjs';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

const LINKS_KEY='vara.tabletop.links.v1';
const rules={reconcile:character=>structuredClone(character),derive:()=>({armorClass:10,speed:30,abilities:{}})};
const character=()=>({id:'linked',name:'Linked character',notes:'Original note',inventory:[],resources:{hp:{current:20,max:20},block:{current:0,max:4}}});
let fixtureId=0;
async function fixture(t){
  const originals=Object.fromEntries(['localStorage','fetch','CharacterRules'].map(key=>[key,globalThis[key]]));
  let release;const manifest=new Promise(resolve=>release=resolve),writes=[];
  const state={server:'https://table.example',view:{id:'room',self:{id:'owner'},scene:{tokens:[]}}};
  const before={id:'token',canEditStats:true,resourceRevision:0,...characterStats(character(),rules.derive())};
  const after={...structuredClone(before),hp:12,resourceRevision:1};state.view.scene.tokens=[after];
  const key=()=>state.server+'|'+state.view.id+'|'+state.view.self.id+'|'+after.id;
  const storage=new Map([[SHEETS_KEY,JSON.stringify({version:1,activeId:'linked',characters:[character(),{id:'other',notes:'Other original note'}]})],
    [LINKS_KEY,JSON.stringify({[key()]:{kind:'character',id:'linked',resourceRevision:0}})]]);
  globalThis.localStorage={getItem:key=>storage.get(key) ?? null,setItem:(key,value)=>{writes.push({key,value:JSON.parse(value)});storage.set(key,value);}};
  globalThis.fetch=async url=>String(url).endsWith('/data/catalog-manifest.json')?manifest:new Response('{}');
  globalThis.CharacterRules={create:()=>rules};
  const {LocalSources}=await import('../tabletop/web/sources.mjs?push-fixture='+(++fixtureId));
  let pulls=0;
  const sources=Object.assign(Object.create(LocalSources.prototype),{getView:()=>state.view,getServer:()=>state.server,pull:async()=>{pulls++;}});
  t.after(()=>{release(new Response('{}'));for(const [key,value] of Object.entries(originals)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
  return {state,storage,writes,before,after,sources,key,LocalSources,pulls:()=>pulls,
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
  if(transition==='permission revoked')h.state.view.scene.tokens[0].canEditStats=false;
  const expected=h.storage.get(SHEETS_KEY);h.release();await pushing;
  assert.equal(h.storage.get(SHEETS_KEY),expected);assert.equal(h.writes.length,0);assert.equal(h.pulls(),0);
});

test('a newer authoritative resource revision uses normal pull instead of replaying the old push',async t=>{
  const h=await fixture(t),service=new RoomService(new MemoryStore()),created=await service.create('0123456789abcdef','Resource revisions','DM');
  const id=created.view.scene.tokens.find(token=>token.canEditStats).id;
  let view=await service.command(created.key,{type:'token.update',id,...characterStats(character(),rules.derive()),expectedResourceRevision:0});
  const before=structuredClone(view.scene.tokens.find(token=>token.id===id));
  view=await service.command(created.key,{type:'token.stats',id,hp:before.hp-1,expectedResourceRevision:before.resourceRevision});
  const after=structuredClone(view.scene.tokens.find(token=>token.id===id));h.state.view=view;
  h.storage.set(LINKS_KEY,JSON.stringify({[h.sources.key(id)]:{kind:'character',id:'linked',resourceRevision:before.resourceRevision}}));
  const pushing=h.sources.push(before,after);
  view=await service.command(created.key,{type:'token.damage',id,amount:1});h.state.view=view;
  await assert.rejects(service.command(created.key,{type:'token.stats',id,hp:after.hp,expectedResourceRevision:after.resourceRevision}),error=>error.status===409);
  const newest=view.scene.tokens.find(token=>token.id===id),latest=h.saved();latest.characters[0].notes='Keep latest note';h.save(latest);
  let pulls=0;h.sources.pull=async()=>{pulls++;h.sources.syncServerResources(newest,h.saved().characters[0],rules,[]);};
  h.release();await pushing;
  assert.equal(pulls,1);assert.equal(h.saved().characters[0].resources.hp.current,newest.hp);assert.equal(h.saved().characters[0].notes,'Keep latest note');
  assert(h.writes.filter(write=>write.key===SHEETS_KEY).every(write=>write.value.characters[0].resources.hp.current===newest.hp),'An older acknowledged value must never overwrite a newer resource revision.');
});
