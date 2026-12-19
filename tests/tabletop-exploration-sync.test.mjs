import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {roomRequest} from '../tabletop/server/protocol.mjs';
import * as Backup from '../tabletop/web/campaign-backup.mjs';

const binary=(size,values={})=>Array.from({length:size},(_,i)=>String.fromCharCode(values[i] || 0)).join('');
const b64=value=>Buffer.from(value,'latin1').toString('base64');
const dimensions=scene=>{const width=Math.ceil(scene.width/scene.gridSize),height=Math.ceil(scene.height/scene.gridSize);return {width,height,bytes:Math.ceil(width*height/8)};};
class TrackedStore extends MemoryStore {
  constructor(){super();this.reads=[];this.writes=[];}
  async get(key){this.reads.push(key);return super.get(key);}
  async put(key,value){this.writes.push(key);return super.put(key,value);}
}
async function fixture(){
  const storage=new TrackedStore(),service=new RoomService(storage),dm=await service.create('0123456789abcdef','Private exploration','GM');
  const aKey='a'.repeat(64),bKey='b'.repeat(64),a=await service.join(aKey,'A'),b=await service.join(bKey,'B');
  const room=await service.read();let changes=0;
  const api=async(method,key=aKey,body)=>{
    const request=new Request('https://table.test/api/rooms/'+room.id+'/exploration',{method,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    const response=await roomRequest(service,request,'exploration',()=>{changes++;});return {status:response.status,body:await response.json()};
  };
  return {storage,service,dm,aKey,bKey,aId:a.self.id,bId:b.self.id,room,epoch:room.scene.explorationId,size:dimensions(room.scene).bytes,api,changes:()=>changes};
}
const post=(h,body,key=h.aKey)=>h.api('POST',key,{explorationId:h.epoch,...body});

test('private GET/POST use the authenticated guest only with no room save, projection, revision or broadcast',async()=>{
  const h=await fixture(),before=await h.storage.get('room');h.storage.reads=[];h.storage.writes=[];
  for(const name of ['read','save','project'])h.service[name]=()=>assert.fail('Private exploration must not call '+name+'.');
  assert.deepEqual(await h.api('GET'),{status:200,body:{explorationId:h.epoch,mask:''}});
  const mask=b64(binary(h.size,{0:3}));assert.deepEqual(await post(h,{mask}),{status:200,body:{explorationId:h.epoch}});
  assert.deepEqual(await h.api('GET'),{status:200,body:{explorationId:h.epoch,mask}});
  assert.deepEqual((await h.api('GET',h.bKey)).body,{explorationId:h.epoch,mask:''});
  assert.equal((await h.api('GET',h.dm.key)).status,403);assert.equal((await h.api('GET','c'.repeat(64))).status,401);
  assert.equal(h.changes(),0);assert.equal(h.storage.writes.includes('room'),false);assert.deepEqual(await h.storage.get('room'),before);
  assert.equal([...h.storage.values.keys()].filter(key=>key.startsWith('exploration:')).length,1);
});

test('concurrent masks merge by monotonic OR, replay is write-free, and restart preserves the private result',async()=>{
  const h=await fixture(),first=b64(binary(h.size,{0:1})),second=b64(binary(h.size,{0:2,30:128}));
  assert.deepEqual((await Promise.all([post(h,{mask:first}),post(h,{mask:second})])).map(result=>result.status),[200,200]);
  const mask=b64(binary(h.size,{0:3,30:128}));assert.equal((await h.api('GET')).body.mask,mask);
  h.storage.writes=[];assert.equal((await post(h,{mask:first})).status,200);assert.deepEqual(h.storage.writes,[]);
  const fresh=new RoomService(h.storage),request=new Request('https://table.test/exploration',{headers:{Authorization:'Bearer '+h.aKey}}),response=await roomRequest(fresh,request,'exploration');
  assert.equal(response.status,200);assert.equal((await response.json()).mask,mask);
  const other=b64(binary(h.size,{0:16}));assert.equal((await post(h,{mask:other},h.bKey)).status,200);assert.equal((await h.api('GET')).body.mask,mask);
});

test('strict body, dimensions, canonical base64 and final little-endian padding reject without any mutation',async()=>{
  const h=await fixture(),before=[...h.storage.values.entries()],valid=b64(binary(h.size,{0:1}));
  for(const body of [{mask:valid,actorId:h.bId},{mask:valid,runs:'AAAAAA=='},{mask:valid,extra:true},{mask:'!'},{mask:b64(binary(h.size-1))},{mask:''},{runs:''},{runs:b64('\0\0\x01')},{runs:b64('\0\0\0\0')},{}]){
    const response=await post(h,body);assert.equal(response.status,400,JSON.stringify(body).slice(0,180));assert.deepEqual([...h.storage.values.entries()],before);
  }
  await h.service.uploadMap(h.dm.key,{dataUrl:'data:image/png;base64,YQ==',width:100,height:101});const room=await h.service.read(),size=dimensions(room.scene).bytes;
  const response=await h.api('POST',h.aKey,{explorationId:room.scene.explorationId,mask:b64(binary(size,{[size-1]:128}))});assert.equal(response.status,400,'Only low bits of the final byte represent pixels.');
  const paddedRun=b64(binary(5,{0:(size-1)&255,1:(size-1)>>8,2:1,4:128}));
  assert.equal((await h.api('POST',h.aKey,{explorationId:room.scene.explorationId,runs:paddedRun})).status,400);
  assert.equal((await h.api('POST',h.aKey,{explorationId:room.scene.explorationId,mask:b64(binary(size,{[size-1]:8}))})).status,200);
});

test('reset, disabling, map replacement and guest removal invalidate stale writes and clean obsolete sidecars',async()=>{
  const h=await fixture(),mask=b64(binary(h.size,{0:1}));await post(h,{mask});
  await h.service.command(h.dm.key,{type:'fog.remember-terrain',enabled:false});assert.equal((await h.api('GET')).status,409);assert.equal((await post(h,{mask})).status,409);
  await h.service.command(h.dm.key,{type:'fog.remember-terrain',enabled:true});assert.equal((await h.api('GET')).body.mask,mask,'Turning remembering off did not erase it.');
  await h.service.command(h.dm.key,{type:'fog.reset-exploration'});assert.equal((await post(h,{mask})).status,409);assert.equal((await h.api('GET')).body.mask,'');assert.equal([...h.storage.values.keys()].some(key=>key.startsWith('exploration:')),false);
  h.epoch=(await h.service.read()).scene.explorationId;await post(h,{mask});await h.service.uploadMap(h.dm.key,{dataUrl:'data:image/png;base64,YQ==',width:800,height:600});assert.equal((await post(h,{mask})).status,409);assert.equal([...h.storage.values.keys()].some(key=>key.startsWith('exploration:')),false);
  const scene=(await h.service.read()).scene;h.epoch=scene.explorationId;await post(h,{mask:b64(binary(dimensions(scene).bytes,{0:1}))});
  await h.service.command(h.dm.key,{type:'player.remove',id:h.aId});assert.equal((await h.api('GET')).status,401);assert.equal([...h.storage.values.keys()].some(key=>key.startsWith('exploration:')),false);
});

test('a failed obsolete mask cleanup cannot turn an already committed reset into a failed command',async t=>{
  const h=await fixture(),mask=b64(binary(h.size,{0:1}));
  await post(h,{mask});await post(h,{mask},h.bKey);
  const remove=h.storage.delete.bind(h.storage);
  h.storage.delete=async key=>{if(key.endsWith(':'+h.aId))throw Error('locked');return remove(key);};
  const warn=t.mock.method(console,'warn',()=>{});
  const reset=await h.service.command(h.dm.key,{type:'fog.reset-exploration'});
  assert.notEqual(reset.scene.explorationId,h.epoch);assert.equal(warn.mock.callCount(),1);
  assert.equal((await h.api('GET')).body.mask,'');assert.equal((await post(h,{mask})).status,409);
  assert.equal([...h.storage.values.keys()].filter(key=>key.startsWith('exploration:')).length,1);
  assert.deepEqual((await h.service.exportCampaign(h.dm.key)).exploration,{});
});

test('DM backup explicitly includes masks without credentials or public projection and restores current exact seats under a fresh epoch',async()=>{
  const h=await fixture(),maskA=b64(binary(h.size,{0:1})),maskB=b64(binary(h.size,{1:4}));await post(h,{mask:maskA});await post(h,{mask:maskB},h.bKey);
  const backup=await h.service.exportCampaign(h.dm.key);assert.deepEqual(backup.exploration,{[h.aId]:maskA,[h.bId]:maskB});
  const text=JSON.stringify(backup);for(const secret of [h.aKey,h.bKey,h.dm.key,'ownerHash'])assert(!text.includes(secret));
  const guest=await h.service.view(h.aKey);assert.equal(guest.exploration,undefined);assert.equal(guest.scene.exploration,undefined);
  h.storage.reads=[];await h.service.command(h.dm.key,{type:'room.rename',name:'Still private'});assert.equal(h.storage.reads.some(key=>key.startsWith('exploration:')),false,'Ordinary commands reserve capacity without loading private masks.');
  backup.exploration['unknown-seat']=maskA;const restored=await h.service.importCampaign(h.dm.key,backup);assert.notEqual(restored.scene.explorationId,h.epoch);
  assert.equal((await h.api('GET')).body.mask,maskA);assert.equal((await h.api('GET',h.bKey)).body.mask,maskB);assert.equal([...h.storage.values.keys()].filter(key=>key.startsWith('exploration:')).length,2);
  assert.equal((await h.service.exportCampaign(h.dm.key)).exploration['unknown-seat'],undefined);
});

test('malformed backup masks reject atomically and backups without masks clear previous history',async()=>{
  const h=await fixture(),mask=b64(binary(h.size,{0:1}));await post(h,{mask});const backup=await h.service.exportCampaign(h.dm.key),before=[...h.storage.values.entries()];
  for(const exploration of [null,[],{[h.aId]:'!'},{'unknown-seat':'bad'}]){
    await assert.rejects(h.service.importCampaign(h.dm.key,{...backup,exploration}),{status:400});assert.deepEqual([...h.storage.values.entries()],before);
  }
  const missing=structuredClone(backup);delete missing.exploration;await h.service.importCampaign(h.dm.key,missing);assert.equal((await h.api('GET')).body.mask,'');assert.equal([...h.storage.values.keys()].some(key=>key.startsWith('exploration:')),false);
});

test('a failed room restore removes staged new-epoch masks and keeps the previous private history intact',async()=>{
  const h=await fixture();await post(h,{mask:b64(binary(h.size,{0:8}))});const backup=await h.service.exportCampaign(h.dm.key),before=[...h.storage.values.entries()],put=h.storage.put.bind(h.storage);
  h.storage.put=async(key,value)=>{if(key==='room')throw new Error('Controlled room write failure');return put(key,value);};
  await assert.rejects(h.service.importCampaign(h.dm.key,backup),/Controlled room write failure/);assert.deepEqual([...h.storage.values.entries()],before);
});

test('sparse delta uses ordered uint16 little-endian byte runs, merges correctly and rejects malformed overlaps',async()=>{
  assert.equal(typeof Backup.explorationDelta,'function');const h=await fixture(),old=binary(h.size,{0:1}),packed=binary(h.size,{0:1,15:3,16:128,77:4});
  assert.equal(Backup.explorationDelta(old,old),null);assert.equal(Backup.explorationDelta(binary(h.size),old),null,'No removed bit becomes a clearing operation.');
  const sparse=Backup.explorationDelta(packed,old);assert.equal(typeof sparse.runs,'string');assert.equal(sparse.mask,undefined);
  const bytes=Buffer.from(sparse.runs,'base64');assert.equal(bytes.readUInt16LE(0),15);assert.equal(bytes.readUInt16LE(2),2);assert.equal(bytes[4],3);assert.equal(bytes[5],128);
  await post(h,{mask:b64(old)});assert.equal((await post(h,sparse)).status,200);assert.equal((await h.api('GET')).body.mask,b64(packed));
  const before=[...h.storage.values.entries()];for(const stream of [binary(5,{2:1,4:1})+binary(5,{2:1,4:2}),binary(5,{0:255,1:255,2:1,4:1})]){
    assert.equal((await post(h,{runs:b64(stream)})).status,400);assert.deepEqual([...h.storage.values.entries()],before);
  }
  assert.deepEqual(Backup.explorationDelta('\xff\xff','\0\0'),{mask:b64('\xff\xff')});assert.throws(()=>Backup.explorationDelta('\u0100','\0'));
});

test('legacy 512-square image masks and their final sparse offset remain readable until a reset',async()=>{
  const h=await fixture();const view=await h.service.uploadMap(h.dm.key,{dataUrl:'data:image/png;base64,YQ==',width:4096,height:4096});h.epoch=view.scene.explorationId;
  const legacy=await h.storage.get('room');delete legacy.scene.explorationTiles;await h.storage.put('room',legacy);
  const packed=binary(32768,{32767:128}),delta=Backup.explorationDelta(packed),bytes=Buffer.from(delta.runs,'base64');assert.equal(bytes.readUInt16LE(0),32767);
  assert.equal((await post(h,delta)).status,200);assert.equal((await h.api('GET')).body.mask,b64(packed));
  assert.equal((await post(h,{mask:b64(binary(32768,{0:1,32767:128}))})).status,200);assert.equal((await h.api('GET')).body.mask,b64(binary(32768,{0:1,32767:128})));
});

test('private masks reserve backup capacity without loading masks during save',async()=>{
  const h=await fixture(),backup=await h.service.campaignBackup(await h.service.read());
  const empty={...backup,exploration:{}},base=Buffer.byteLength(JSON.stringify(empty));
  const candidate={...empty,padding:'x'.repeat(Backup.BACKUP_BYTES-base-150)};assert.doesNotThrow(()=>Backup.campaignBackupJSON(candidate));
  assert.throws(()=>h.service.validateBackup(candidate, h.room),/backup limit/,'Supported player masks must fit before a room is saved or imported.');
  assert.throws(()=>Backup.campaignBackupJSON({ok:true},Backup.BACKUP_BYTES),/backup limit/);
});

test('legacy player memory survives backup restore until an explicit reset moves the map to tiles',async()=>{
  const h=await fixture(),legacy=await h.service.read();
  delete legacy.scene.explorationTiles;
  await h.storage.put('room',legacy);
  const old=Buffer.alloc(512*320/8,9).toString('base64');
  assert.equal((await post(h,{mask:old})).status,200);
  const backup=await h.service.exportCampaign(h.dm.key);
  await h.service.importCampaign(h.dm.key,backup);
  assert.equal((await h.api('GET')).body.mask,old);
  const reset=await h.service.command(h.dm.key,{type:'fog.reset-exploration'});
  assert.equal(reset.scene.explorationTiles,true);
  assert.equal((await h.api('GET')).body.mask,'');
  const current={explorationId:reset.scene.explorationId,mask:Buffer.alloc(80,5).toString('base64')};
  assert.equal((await h.api('POST',h.aKey,current)).status,200);
  assert.deepEqual((await h.api('GET')).body,current);
  assert.equal((await post(h,{mask:old})).status,409);
});
