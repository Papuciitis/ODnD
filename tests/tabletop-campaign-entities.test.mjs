import test from 'node:test';
import assert from 'node:assert/strict';
import createRenderDom from './helpers/render-dom.cjs';
import '../web/monster-views.js';
import '../web/monster-editor.js';
import '../web/entity-library.js';
import {Compendium} from '../tabletop/web/compendium.mjs';
import {Slates} from '../tabletop/web/slates.mjs';
import {MemoryStore,RoomService} from '../tabletop/server/room-service.mjs';

const library=globalThis.EntityLibrary;
const draft=(name='Amber Sentinel',hp=18)=>({baseId:'template-id',baseName:'Guard',entry:{
  name, group:'Living armours', details:{hp,ac:17,size:'Large',type:'construct',
    actions:[{name:'Hammer',description:'Heavy blow'}]}
}});
const file=row=>JSON.parse(library.serialize(row));
const saved=(name,hp,id='campaign-a',revision='server-v1')=>({id,revision,updatedAt:123,file:file(draft(name,hp))});
function deferred(){let release;const promise=new Promise(resolve=>{release=resolve;});return {promise,release};}

async function fixture(t, rows=[]) {
  const previous={document:globalThis.document,confirm:globalThis.confirm};
  const oldStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const storage=new Map(),{Node,focused}=createRenderDom();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v)}});
  Object.defineProperty(Node.prototype,'childElementCount',{get(){return this.children.length;}});
  globalThis.document={createElement:tag=>Object.assign(new Node(tag),{dataset:{}}),get activeElement(){return focused();}};
  t.after(()=>{
    Object.assign(globalThis,previous);
    if(oldStorage)Object.defineProperty(globalThis,'localStorage',oldStorage);else delete globalThis.localStorage;
  });
  const calls=[],commands=[],confirmations=[],scope={server:'local',generation:1};
  const view={id:'table-a',self:{role:'dm',id:'actor-a'},mapBook:{activeId:'map-a'},
    scene:{tokens:[],mapAsset:'sample',width:1000,height:800,gridSize:50}};
  const server={accept:true,respond:()=>({rows})};
  globalThis.confirm=message=>{confirmations.push(message);return server.accept;};
  const getView=()=>view, sources={characters:()=>[],fieldGuide:async()=>({monsters:[],entities:library,views:globalThis.MonsterViews})};
  const slate=Object.assign(Object.create(Slates.prototype),{getView,connected:true,selectToken(){},notify(){},
    board:{width:800,height:600,camera:{x:0,y:0,z:1}},command:async action=>{commands.push(action);return view;}});
  const guide=slate.compendium=new Compendium({getView,getScope:()=>scope,sources,place:row=>slate.place(row),
    requestEntities:async body=>{calls.push(body);return server.respond(body);}});
  await guide.render(true);
  function filter(kind){guide.kind.value=kind;return guide.kind.onchange();}
  const find=name=>guide.element.all('button').find(button=>button.textContent===name);
  const click=name=>{const target=find(name);assert.ok(target,name+' button');return target.onclick();};
  const card=()=>guide.list.all('article').find(c=>c.dataset.sourceKind==='campaign');
  return {view,scope,guide,calls,commands,server,confirmations,find,click,filter,card,slate};
}

test('saving uploads one explicit record and keeps the browser library independent',async t=>{
  const f=await fixture(t);library.save(draft('Private creature'));const row=library.save(draft());
  await f.filter('entity');f.guide.activate();f.guide.render(true);assert.deepEqual(f.calls,[]);
  f.server.respond=body=>({rows:body?[saved()]:[]});
  await f.click('Save to campaign');
  assert.deepEqual(f.calls,[undefined,{action:'save',file:file(row)}]);
  assert.equal(f.confirmations.length,0);assert.equal(f.guide.kind.value,'entity');
  assert.match(f.guide.element.textContent,/saved.*campaign/i);
  await f.filter('campaign');assert.ok(f.card());assert.doesNotMatch(f.guide.list.textContent,/Private creature/);
  assert.equal(library.list().length,2);
});

test('second browser can load, search, place, drag, copy and remove without a local link',async t=>{
  const f=await fixture(t,[saved()]);
  assert.deepEqual(f.calls,[]);await f.filter('campaign');assert.deepEqual(f.calls,[undefined]);
  const card=f.card();assert.ok(card);assert.equal(library.list().length,0);
  f.guide.search.value='amber construct';f.guide.search.oninput();assert.ok(f.card());
  f.guide.render(true);f.guide.activate(true);assert.equal(f.calls.length,1);
  await f.click('Place');
  let payload;f.card().events.dragstart({dataTransfer:{setData:(k,v)=>{payload=JSON.parse(v);}}});
  await f.slate.place(payload,{x:200,y:300});
  assert.equal(f.commands.length,2);
  assert.notEqual(f.commands[0].token.id,f.commands[1].token.id);
  for(const {token} of f.commands){
    assert.equal(token.hp,18);assert.equal(token.size,2);assert.equal(token.statblock.sourceId,'');
    assert.match(token.statblock.rules,/Heavy blow/);
    assert.doesNotMatch(JSON.stringify(token),/campaign-a|template-id|server-v1/);
  }
  await f.click('Copy to browser');
  const [copy]=library.list();assert.deepEqual(file(copy),saved().file);assert.notEqual(copy.id,'campaign-a');
  f.server.accept=false;await f.click('Remove from campaign');assert.equal(f.calls.length,1);
  f.server.accept=true;f.server.respond=()=>({rows:[]});await f.click('Remove from campaign');
  assert.deepEqual(f.calls[1],{action:'remove',id:'campaign-a',revision:'server-v1'});
  assert.equal(f.card(),undefined);assert.deepEqual(library.list(),[copy]);assert.equal(f.commands.length,2);
  await f.slate.place(payload,{x:0,y:0});assert.equal(f.commands.length,2);
});

test('replacement always asks, includes the exact revision and refuses ambiguous names',async t=>{
  const f=await fixture(t,[saved()]);const local=library.save(draft('Amber Sentinel',99));
  await f.filter('entity');f.server.accept=false;
  await f.click('Save to campaign');assert.equal(f.calls.length,1);assert.match(f.confirmations[0],/replace/i);
  f.server.accept=true;await f.click('Save to campaign');
  assert.deepEqual(f.calls[1],{action:'save',id:'campaign-a',revision:'server-v1',file:file(local)});
  await f.filter('campaign');f.server.respond=()=>({rows:[saved(),saved('AMBER SENTINEL',3,'campaign-b')]});
  await f.click('Refresh');await f.filter('entity');await f.click('Save to campaign');
  assert.equal(f.calls.length,3);assert.match(f.guide.element.textContent,/more than one|multiple/i);
});

test('stale campaign changes require refresh, with no silent write retries',async t=>{
  const f=await fixture(t,[saved()]);await f.filter('campaign');
  f.server.respond=()=>{throw Object.assign(new Error('Conflict'),{status:409});};
  await f.click('Remove from campaign');assert.equal(f.calls.length,2);
  assert.match(f.guide.element.textContent,/changed.*refresh/i);
  f.server.respond=()=>({rows:[saved('New Sentinel',55,'campaign-a','server-v2')]});
  await f.click('Refresh');assert.match(f.guide.list.textContent,/New Sentinel/);
  assert.equal(f.calls.length,3);assert.equal(f.calls[2],undefined);
});

test('a late read cannot upload from an abandoned room or unlock a new request',async t=>{
  const f=await fixture(t);library.save(draft());await f.filter('entity');
  const a=deferred(),b=deferred();
  f.server.respond=()=>a.promise;const held=f.click('Save to campaign');
  assert.equal(f.find('Save to campaign').disabled,true);
  f.click('Save to campaign');assert.equal(f.calls.length,1);
  f.view.id='second-table';await f.guide.render(true);f.server.respond=()=>b.promise;
  const next=f.filter('campaign');assert.equal(f.calls.length,2);
  a.release({rows:[]});await held;assert.equal(f.calls.length,2);assert.equal(f.find('Refresh').disabled,true);
  b.release({rows:[saved('Second enemy')]});await next;
  assert.equal(f.find('Refresh').disabled,false);assert.match(f.guide.list.textContent,/Second enemy/);
});

test('changing a local template during a preflight prevents uploading an unseen version',async t=>{
  const f=await fixture(t);const row=library.save(draft());await f.filter('entity');
  const held=deferred();f.server.respond=()=>held.promise;
  const saving=f.click('Save to campaign');library.save({...row,...draft('Edited')});
  held.release({rows:[]});await saving;
  assert.equal(f.calls.length,1);assert.match(f.guide.element.textContent,/changed|removed/i);
});

test('players never read the GM catalogue or receive late results, even with a retained control',async t=>{
  const f=await fixture(t,[saved()]);await f.filter('campaign');
  const remove=f.find('Remove from campaign'),request=deferred();
  f.server.respond=()=>request.promise;const refreshing=f.click('Refresh');
  f.view.self={role:'player',id:'other'};await f.guide.render(true);
  request.release({rows:[saved('Private enemy')]});await refreshing;
  await remove.onclick();await f.filter('campaign');
  assert.equal(f.calls.length,2);assert.equal(f.confirmations.length,0);
  assert.doesNotMatch(f.guide.element.textContent,/Private enemy|Amber Sentinel|template-id/);
  assert.equal(f.find('Refresh').hidden,true);
});

test('invalid server files fail safely and a fresh response recovers',async t=>{
  const f=await fixture(t,[{...saved(),file:{wrong:true}}]);await f.filter('campaign');
  assert.equal(f.card(),undefined);assert.match(f.guide.element.textContent,/valid|invalid/i);
  f.server.respond=()=>({rows:[saved()]});await f.click('Refresh');assert.ok(f.card());
});

test('a different browser and map can use a saved campaign entity after the source disappears',async t=>{
  const storage=new MemoryStore(),service=new RoomService(storage);
  const gm=await service.create('0123456789abcdef','Weekend','GM');
  const f=await fixture(t);
  f.server.respond=body=>body?service.editEntities(gm.key,body):service.entities(gm.key);
  const row=library.save(draft());await f.filter('entity');await f.click('Save to campaign');
  const savedRows=await new RoomService(storage).entities(gm.key);
  assert.deepEqual(savedRows.rows.map(r=>r.file),[file(row)]);
  library.remove(row.id,row.revision);f.view.mapBook.activeId='map-b';f.scope.generation++;
  await f.guide.render(true);await f.filter('campaign');assert.ok(f.card());
  const remote=savedRows.rows[0];
  await service.editEntities(gm.key,{action:'save',file:file(draft('Amber Sentinel',70)),id:remote.id,revision:remote.revision});
  await f.click('Remove from campaign');
  assert.match(f.guide.element.textContent,/changed.*refresh/i);
  await f.click('Refresh');await f.click('Place');
  assert.equal(f.commands[0].token.maxHp,70);assert.deepEqual(library.list(),[]);
});

test('a connection interruption cancels the pending read without leaving a permanent loading notice',async t=>{
  const f=await fixture(t),first=deferred();f.server.respond=()=>first.promise;
  const reading=f.filter('campaign');f.guide.render(false);
  first.release({rows:[saved('Old record')]});await reading;
  assert.doesNotMatch(f.guide.element.textContent,/Loading campaign entities|Old record/);
  f.server.respond=()=>({rows:[saved('Recovered record')]});await f.guide.render(true);
  assert.match(f.guide.list.textContent,/Recovered record/);assert.equal(f.calls.length,2);
});
