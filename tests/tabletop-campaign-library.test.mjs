import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryStore,RoomService} from '../tabletop/server/room-service.mjs';
import {roomRequest} from '../tabletop/server/protocol.mjs';

const player='b'.repeat(64);
const file=(name='Obsidian watcher')=>({
  kind:'vara.entity',version:1,baseId:'id:watcher',baseName:'Watcher',
  entry:{name,group:'Guardians',details:{hp:30,ac:'14',material_selection:['jade'],
    actions:[{name:'Ring',description:'Wake the sleepers.'}]}}
});
async function fixture(){
  const store=new MemoryStore(),service=new RoomService(store);
  const {key}=await service.create('0123456789abcdef','Gatehouse','GM');
  await service.join(player,'Scout');
  const call=(body,access=key,server=service)=>roomRequest(server,new Request('https://game.test/entities',{
    method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+access},body:JSON.stringify(body)
  }),'entities',()=>assert.fail('Private library edits must not broadcast to players'));
  const save=async(name)=>{const reply=await call({action:'save',file:file(name)});assert.equal(reply.status,200);return (await reply.json()).rows[0];};
  return {store,service,key,call,save};
}

test('GM retrieves the same campaign templates from a new service without a public broadcast or scene payload',async()=>{
  const {store,service,key,call,save}=await fixture();
  const saved=await save();
  assert(saved.id && saved.revision && Number.isSafeInteger(saved.updatedAt));
  assert.deepEqual(saved.file,file());
  const again=new RoomService(store);
  assert.deepEqual((await (await call(undefined,key,again)).json()).rows,[saved]);
  for(const body of [undefined,{action:'save',file:file()},{action:'remove',id:saved.id,revision:saved.revision}]){
    assert.equal((await call(body,player)).status,403);
    assert.equal((await call(body,'c'.repeat(64))).status,401);
  }
  assert.equal((await call(undefined)).headers.get('cache-control'),'no-store');
  const get=store.get.bind(store),reads=[];
  store.get=k=>{reads.push(k);return get(k);};
  for(const access of [player,key]){
    const view=JSON.stringify(await service.view(access));
    assert(!view.includes(saved.id) && !view.includes(saved.file.entry.name) && !view.includes('entityLibrary'));
  }
  await service.command(key,{type:'chat.send',text:'Good morning'});
  assert(!reads.some(k=>k.startsWith('entities:')));
  assert(!JSON.stringify(await service.read()).includes(saved.file.entry.name));
  await service.deleteCampaign(key);assert.equal(store.values.size,0);
});

test('two GM sessions cannot overwrite or delete newer entries; unrelated copies survive',async()=>{
  const {call,save}=await fixture();
  const {id,revision}=await save(),other=await save('Mercenary');
  assert.equal((await call({action:'save',file:file('  MERCENARY ')})).status,409);
  const change={action:'save',file:file('Bronze guard'),id,revision};
  const responses=await Promise.all([call(change),call(change)]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const {rows}=await (await call()).json();
  assert.equal(rows.length,2);
  assert.equal(rows[0].id,id);assert.notEqual(rows[0].revision,revision);
  for(const body of [{action:'remove',id,revision},{action:'save',file:file(),id},{action:'remove',id}]){
    assert(!((await call(body)).ok));
  }
  const gone=await call({action:'remove',id,revision:rows[0].revision});
  assert.deepEqual((await gone.json()).rows,[other]);
  assert.equal((await call(change)).status,409);
});

test('campaign backup round trips checked options and custom actions, renews stale editing handles and restores legacy games',async()=>{
  const {call,save,service,key,store}=await fixture();
  const original=await save();
  const backup=await service.exportCampaign(key);
  assert.equal(backup.entities.length,1);assert.deepEqual(backup.entities[0].file,file());
  await save('Another');
  await service.importCampaign(key,JSON.parse(JSON.stringify(backup)));
  const {rows}=await (await call()).json();
  assert.equal(rows.length,1);assert.equal(rows[0].id,original.id);
  assert.notEqual(rows[0].revision,original.revision);
  assert.deepEqual(rows[0].file,file());
  assert.equal((await call({action:'remove',id:original.id,revision:original.revision})).status,409);
  const before=await service.read();
  for(const entities of [null,{},[{}],[...backup.entities,...backup.entities],[{...original,file:{kind:'character'}}]]){
    await assert.rejects(service.importCampaign(key,{...backup,entities}));
    assert.deepEqual(await service.read(),before);
    assert.deepEqual((await (await call()).json()).rows,rows);
  }
  delete backup.entities;
  await service.importCampaign(key,backup);
  assert.deepEqual((await (await call()).json()).rows,[]);
  assert(![...store.values.keys()].some(k=>k.startsWith('entities:')));
});

test('oversized, structurally invalid and nested unsafe data cannot poison a valid collection',async()=>{
  const {call,save}=await fixture();const saved=await save();
  for(const bad of [{...file(),version:2}, {...file(),entry:null}, {...file(),entry:{...file().entry,name:''}},
    ...[{actions:'not an array'},{material_selection:[{}]},{ac:{}},{notes:'Ā'.repeat(68000)},JSON.parse('{"__proto__":{}}')].map(details=>({...file(),entry:{...file().entry,details}}))]){
    const r=await call({action:'save',file:bad});
    assert([400,413].includes(r.status),String(r.status));
  }
  assert.deepEqual((await (await call()).json()).rows,[saved]);
});

test('a failed room commit keeps the old templates and reclaims only the staged copy',async()=>{
  const {store,save,call}=await fixture();const saved=await save();
  const put=store.put.bind(store),prior=[...store.values.keys()];
  store.put=async(k,v)=>{if(k==='room')throw new Error('test disk failure');return put(k,v);};
  assert.equal((await call({action:'save',file:file('Newcomer')})).status,500);
  assert.deepEqual([...store.values.keys()],prior);
  assert.deepEqual((await (await call()).json()).rows,[saved]);
});

test('library limits count UTF-8 bytes and never replace the last usable collection on overflow',async()=>{
  const {call,service,key}=await fixture();
  const backup=await service.exportCampaign(key);
  const make=(count,chars)=>Array.from({length:count},(_,index)=>{
    const creature=file('Creature '+index);
    creature.entry.details.notes='Ā'.repeat(chars);
    return {id:crypto.randomUUID(),updatedAt:123,file:creature};
  });
  const full=make(256,0);
  await service.importCampaign(key,{...backup,entities:full});
  assert.equal((await call({action:'save',file:file('Over quota')})).status,413);
  assert.equal((await (await call()).json()).rows.length,256);
  const large=make(13,61000);
  await assert.rejects(service.importCampaign(key,{...backup,entities:large}),/1\.5 MiB/);
  assert.deepEqual((await service.exportCampaign(key)).entities.map(row=>row.id),full.map(row=>row.id));
  await service.importCampaign(key,{...backup,entities:large.slice(0,12)});
  assert.equal((await call({action:'save',file:large[12].file})).status,413);
  assert.equal((await service.exportCampaign(key)).entities.length,12);
});
