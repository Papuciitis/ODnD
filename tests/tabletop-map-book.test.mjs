import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryStore,RoomService} from '../tabletop/server/room-service.mjs';

const image='data:image/png;base64,YQ==';
const upload={width:400,height:300,dataUrl:image};
const key='a'.repeat(64);
async function fixture(storage=new MemoryStore()){
  const service=new RoomService(storage);
  const {key:dm,view}=await service.create('0123456789abcdef','Ruins','GM');
  const player=await service.join(key,'Scout');
  const gm=command=>service.command(dm,command);
  const add=(expectedMapId,name='Undercroft')=>service.uploadMap(dm,{...upload,add:true,name,expectedMapId});
  const go=(expectedMapId,id)=>gm({type:'map.switch',expectedMapId,id});
  return {storage,service,dm,player,gm,add,go,first:view.mapBook?.activeId};
}
const own=view=>view.scene.tokens.find(t=>t.ownerId===view.self.id);

test('a late player ping cannot land on a different active map even at a valid visible position',async()=>{
  const {service,player,dm,gm,first}=await fixture();
  const {x,y}=own(player);
  const pending={type:'map.ping',x,y,expectedMapId:player.activeMapId};
  await service.uploadMap(dm,{...upload,width:1600,height:1000,add:true,name:'Cellar',expectedMapId:first});
  await gm({type:'fog.all',reveal:true});
  const next=await service.view(key);
  await assert.rejects(service.command(key,pending),{status:409});
  assert.equal((await service.read()).scene.pings.length,0);
  assert.equal(player.activeMapId,first);
  assert.equal(next.mapBook,undefined);
  assert.ok(next.activeMapId && next.activeMapId!==first);
  const current=await service.command(key,{...pending,expectedMapId:next.activeMapId});
  assert.equal(current.scene.pings.length,1);
});

test('only the GM can manage the ordered book, with active-map guards, stable names and a 12 map cap',async()=>{
  const {service,dm,player,gm,add,go,first}=await fixture();
  assert.ok(first);assert.equal(player.mapBook,undefined);
  await assert.rejects(service.uploadMap(key,{...upload,add:true,expectedMapId:first}),{status:403});
  await assert.rejects(add(undefined),{status:409});
  const next=await add(first),second=next.mapBook.activeId;
  assert.notEqual(first,second);
  assert.deepEqual(next.mapBook.maps,[{id:first,name:'Ruins'},{id:second,name:'Undercroft'}]);
  for(const type of ['map.switch','map.delete','map.rename']){
    const command={type,id:first,name:'Vault',expectedMapId:second};
    await assert.rejects(service.command(key,command),{status:403});
    await assert.rejects(gm({...command,expectedMapId:first}),{status:409});
  }
  await assert.rejects(gm({type:'map.delete',id:second,expectedMapId:second}),/active/i);
  await assert.rejects(gm({type:'fog.all',reveal:true,expectedMapId:first}),{status:409});
  await gm({type:'fog.remember-terrain',enabled:false,expectedMapId:second});
  await gm({type:'map.rename',id:first,name:'Courtyard',expectedMapId:second});
  assert.equal((await go(second,first)).scene.name,'Courtyard');
  let current=first;
  for(let n=3;n<=12;n++)current=(await add(current,'Level '+n)).mapBook.activeId;
  await assert.rejects(add(current),/12/);
  const remaining=await gm({type:'map.delete',id:second,expectedMapId:current});
  assert.equal(remaining.mapBook.maps.length,11);
  await assert.rejects(go(current,second),{status:404});
});

test('maps keep independent geometry, tokens, images and player masks through restart, switches and image replacement',async()=>{
  const {storage,service,dm,player,gm,add,go,first}=await fixture();
  const id=own(player).id;
  await gm({type:'fog.all',reveal:true});
  await gm({type:'walls.add',segments:[{a:{x:800,y:0},b:{x:800,y:500}}]});
  await gm({type:'light.add',x:200,y:300,range:20});
  await service.command(key,{type:'token.stats',id,hp:13,statblock:{type:'character',sourceId:'PRIVATE-SOURCE',notes:'PRIVATE-NOTES'},
    movementProfile:{sources:[{id:'PRIVATE-ITEM',name:'Private item'}]}});
  await service.command(key,{type:'token.move',id,x:375,y:525});
  const mask=Buffer.alloc(512*320/8,5).toString('base64');
  await service.updateExploration(key,{explorationId:player.scene.explorationId,mask});
  const next=await add(first),second=next.mapBook.activeId;
  assert.equal(next.scene.tokens.length,1);assert.deepEqual(next.scene.walls,[]);assert.deepEqual(next.scene.lights,[]);
  const guest=await service.view(key),clone=own(guest);
  assert.notEqual(clone.id,id);assert.equal(clone.hp,13);assert.equal(clone.motion,null);
  assert.equal(clone.mobility.spent,0);assert.deepEqual(clone.activeSpatialSources,[]);
  assert.doesNotMatch(JSON.stringify(guest),/PRIVATE-SOURCE|PRIVATE-ITEM/);
  assert.equal((await service.getExploration(key)).mask,'');
  const otherMask=Buffer.alloc(400*300/8,3).toString('base64');
  await service.updateExploration(key,{explorationId:next.scene.explorationId,mask:otherMask});
  const reopened=new RoomService(storage);
  const back=await reopened.command(dm,{type:'map.switch',id:first,expectedMapId:second});
  assert.equal(back.scene.walls.length,1);assert.equal(back.scene.lights.length,1);
  assert.equal(own(await service.view(key)).x,375);assert.equal((await service.getExploration(key)).mask,mask);
  assert.ok(!JSON.stringify(await service.view(key)).includes(next.scene.mapAsset));
  await assert.rejects(service.mapAsset(key,next.scene.mapAsset),{status:404});
  await service.uploadMap(dm,{...upload,dataUrl:'data:image/png;base64,Yg=='});
  const again=await go(first,second);
  assert.equal((await service.getExploration(key)).mask,otherMask);
  assert.equal(await service.mapAsset(key,again.scene.mapAsset),image);
});

test('inactive backup payloads use GM projection and round-trip with their own image and exploration',async()=>{
  const {service,gm,dm,first,add,go,player}=await fixture();
  const next=await add(first);
  const mask=Buffer.alloc(400*300/8,7).toString('base64');
  await service.updateExploration(key,{explorationId:next.scene.explorationId,mask});
  await service.command(key,{type:'token.stats',id:own(await service.view(key)).id,statblock:{notes:'PRIVATE-SHEET'}});
  await gm({type:'scene.ambient',ambient:'darkness'});
  await go(next.mapBook.activeId,first);
  const backup=await service.exportCampaign(dm);
  assert.doesNotMatch(JSON.stringify(backup),/PRIVATE-SHEET|ownerHash|snapshot:/);
  const restored=await service.importCampaign(dm,backup);
  assert.deepEqual(restored.mapBook.maps.map(m=>m.name),['Ruins','Undercroft']);
  const other=await go(restored.mapBook.activeId,restored.mapBook.maps[1].id);
  assert.equal(other.scene.ambient,'darkness');assert.equal(await service.mapAsset(dm,other.scene.mapAsset),image);
  assert.ok(other.scene.tokens.every(token=>!token.ownerId));
  assert.equal((await service.getExploration(key)).mask,mask);
  const legacy=structuredClone(backup);delete legacy.mapBook;
  assert.equal((await service.importCampaign(dm,legacy)).mapBook.maps.length,1);
  assert.equal((await service.view(key)).self.id,player.self.id);
});

test('a removed player cannot regain private tokens or masks on a previously inactive map',async()=>{
  const {storage,service,gm,first,add,go,player}=await fixture();
  await service.command(key,{type:'token.stats',id:own(player).id,hp:3,statblock:{notes:'PLAYER-ONLY'}});
  await service.updateExploration(key,{explorationId:player.scene.explorationId,mask:Buffer.alloc(512*320/8,1).toString('base64')});
  const next=await add(first);
  await gm({type:'player.remove',id:player.self.id});
  await assert.rejects(service.view(key),{status:401});
  const replacement=await service.join(key,'New guest');assert.notEqual(replacement.self.id,player.self.id);
  const back=await go(next.mapBook.activeId,first);
  const old=back.scene.tokens.find(t=>t.id===own(player).id);
  assert.equal(old.ownerId,null);assert.equal(old.hp,20);assert.equal(old.statblock,null);
  assert.equal((await service.getExploration(key)).mask,'');
  assert.doesNotMatch(JSON.stringify([...storage.values]),/PLAYER-ONLY/);
});

test('failed staging or room writes preserve every original pointer and byte, including images and masks',async()=>{
  const {storage,service,dm,gm,add,first,go,player}=await fixture();
  const next=await add(first),second=next.mapBook.activeId;
  await service.updateExploration(key,{explorationId:next.scene.explorationId,mask:Buffer.alloc(400*300/8,9).toString('base64')});
  const backup=await service.exportCampaign(dm);
  const before=structuredClone([...storage.values]),put=storage.put.bind(storage);
  storage.put=async(k,v)=>{if(k==='room')throw Error('Room write failed');return put(k,v);};
  for(const act of [()=>go(second,first),()=>add(second),()=>gm({type:'map.delete',id:first,expectedMapId:second}),
    ()=>gm({type:'player.remove',id:player.self.id}),()=>service.importCampaign(dm,backup)]){
    await assert.rejects(act(),/Room write failed/);
    assert.deepEqual([...storage.values],before);
  }
  storage.put=async(k,v)=>{if(k.startsWith('snapshot:'))throw Error('Snapshot failed');return put(k,v);};
  await assert.rejects(add(second),/Snapshot failed/);
  assert.deepEqual([...storage.values],before);
});

test('ordinary commands never read inactive snapshots, images or private masks',async()=>{
  const {storage,gm,add,first}=await fixture();
  const second=await add(first),third=await add(second.mapBook.activeId);
  const get=storage.get.bind(storage),reads=[];
  storage.get=async k=>{reads.push(k);return get(k);};
  await gm({type:'chat.send',text:'Anyone here?'});
  assert.ok(reads.every(k=>k==='room' || k==='asset:'+third.scene.mapAsset));
  const saved=await get('room');
  assert.equal(saved.mapBook.maps.length,3);assert.ok(saved.mapBook.maps.every(row=>!row.scene));
});

test('both adding and replacing a revealed image conceal the new terrain, retaining the old map settings',async()=>{
  const {service,dm,gm,add,first,go}=await fixture();
  const reveal=async()=>{
    await gm({type:'fog.set',enabled:false});
    await gm({type:'fog.reveal-map',enabled:true});
  };
  await reveal();
  const next=await add(first);
  assert.deepEqual(next.scene.fog,{enabled:true,revealed:[]});assert.equal(next.scene.revealMap,false);
  await reveal();
  const replacement=await service.uploadMap(dm,upload);
  assert.deepEqual(replacement.scene.fog,{enabled:true,revealed:[]});assert.equal(replacement.scene.revealMap,false);
  const old=await go(next.mapBook.activeId,first);
  assert.equal(old.scene.fog.enabled,false);assert.equal(old.scene.revealMap,true);
});

test('invalid inactive backups roll back earlier staged assets and leave every stored map unchanged',async()=>{
  const {service,dm,storage,first,add}=await fixture();
  await add(first);
  const source=await service.exportCampaign(dm),before=structuredClone([...storage.values]);
  for(const corrupt of [
    book=>{book.activeId='missing';},
    book=>{book.maps[0].id=book.activeId;},
    book=>{book.maps[0].scene.width=0;},
    book=>{book.maps[0].exploration={unknown:'not-a-mask'};},
    book=>{book.maps[0].mapDataUrl='javascript:invalid';}
  ]){
    const backup=structuredClone(source);corrupt(backup.mapBook);
    await assert.rejects(service.importCampaign(dm,backup),{status:400});
    assert.deepEqual([...storage.values],before);
  }
});

test('each inactive scene reserves enough space for its complete image and every guest mask on ordinary saves',async()=>{
  const {service,dm,player,first,add,gm}=await fixture();
  const second=await add(first,'Spēle');
  const third=await add(second.mapBook.activeId);
  const extraGuest=await service.join('b'.repeat(64),'Another');
  const backup=await service.exportCampaign(dm),book=backup.mapBook;
  for(const row of book.maps)if(row.scene){
    const mask=Buffer.alloc(row.mapDataUrl?400*300/8:512*320/8,5).toString('base64');
    row.exploration={[player.self.id]:mask,[extraGuest.self.id]:mask};
  }
  const expected=Buffer.byteLength(JSON.stringify({mapBook:book}))-1;
  let reserved=0;
  const validate=service.validateBackup.bind(service);
  service.validateBackup=(data,room,extra)=>{reserved=extra;return validate(data,room,extra);};
  await gm({type:'fog.all',reveal:true,expectedMapId:third.mapBook.activeId});
  assert.ok(reserved>=expected,'the complete inactive payload must be covered before publication');
});
