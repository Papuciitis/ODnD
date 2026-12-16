import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {roomRequest} from '../tabletop/server/protocol.mjs';
import {LIMITS,tokenFrom} from '../tabletop/shared/state.mjs';
import {campaignBackupJSON,readCampaignBackup} from '../tabletop/web/campaign-backup.mjs';

async function largeCampaign() {
  const service=new RoomService(new MemoryStore());
  const dm=await service.create('0123456789abcdef','Large campaign','DM');
  const statblock={type:'monster',rules:'R'.repeat(12000),notes:'N'.repeat(4000),
    attacks:Array.from({length:48},(_,index)=>({name:'Attack '+index,damage:'1d6',notes:'A'.repeat(800)}))};
  const command={type:'token.add',token:{name:'Full creature',kind:'monster',statblock}};
  assert.ok(Buffer.byteLength(JSON.stringify(command))<70000);
  for(let index=0;index<36;index++)await service.command(dm.key,command);
  await service.uploadMap(dm.key,{dataUrl:'data:image/png;base64,'+'YWFh'.repeat(200000),width:800,height:600});
  return {service,dm};
}

test('campaigns larger than the former import cap restore all exported tokens and map data',async()=>{
  const {service,dm}=await largeCampaign();
  const backup=await service.exportCampaign(dm.key);
  assert.ok(Buffer.byteLength(JSON.stringify(backup))>2000000);
  assert.equal(backup.scene.tokens.length,39);
  const restored=await service.importCampaign(dm.key,backup);
  const after=await service.exportCampaign(dm.key);
  assert.equal(restored.scene.tokens.length,39);
  assert.deepEqual(after.scene.tokens.map(token=>token.statblock),backup.scene.tokens.map(token=>token.statblock));
  assert.equal(after.mapDataUrl,backup.mapDataUrl);
  assert.equal(after.name,'Large campaign');
});

test('the HTTP backup route accepts its own large exported payload',async()=>{
  const {service,dm}=await largeCampaign();
  const request=(method,body)=>new Request('https://table.test/api/rooms/0123456789abcdef/'+(body?'import':'backup'),{
    method,headers:{Authorization:'Bearer '+dm.key,'Content-Type':'application/json'},
    ...(body?{body:JSON.stringify(body)}:{})});
  const exported=await roomRequest(service,request('GET'),'backup');
  assert.equal(exported.status,200);
  const backup=await exported.json();
  const restored=await roomRequest(service,request('POST',backup),'import');
  assert.equal(restored.status,200,await restored.clone().text());
  assert.equal((await restored.json()).scene.tokens.length,39);
});

test('downloaded and indented backup files above two megabytes reach the restore request intact',async()=>{
  const {service,dm}=await largeCampaign();
  const backup=await service.exportCampaign(dm.key);
  for(const text of [campaignBackupJSON(backup),'\uFEFF'+JSON.stringify(backup,null,2)]){
    const file=new Blob([text],{type:'application/json'});
    assert.ok(file.size>2000000);
    const parsed=await readCampaignBackup(file);
    assert.deepEqual(parsed,backup);
    assert.equal((await service.importCampaign(dm.key,parsed)).scene.tokens.length,39);
  }
});

test('a scene exceeding restore capacity in UTF-8 bytes is rejected before persistence',async()=>{
  const storage=new MemoryStore(),service=new RoomService(storage);
  await service.create('0123456789abcdef','Capacity test','DM');
  const before=await storage.get('room'),room=structuredClone(before),text='界';
  const token=tokenFrom({name:'Full creature',kind:'monster',statblock:{type:'monster',
    rules:text.repeat(12000),notes:text.repeat(4000),attacks:Array.from({length:64},()=>({
      name:text.repeat(80),damage:text.repeat(240),notes:text.repeat(800)}))},
    conditions:Array.from({length:64},(_,i)=>({custom:true,name:'Effect '+i,notes:text.repeat(600)}))},room.scene);
  room.scene.tokens=Array.from({length:128},(_,i)=>({...structuredClone(token),id:'full-creature-'+i}));
  const json=JSON.stringify(room.scene);
  assert.ok(json.length<LIMITS.backup,'character count alone must not reject this fixture');
  assert.ok(Buffer.byteLength(json)>LIMITS.backup,'UTF-8 request bytes exceed restore capacity');
  await assert.rejects(service.save(room),/backup limit/);
  assert.deepEqual(await storage.get('room'),before);
});

test('failed map saves and imports remove their staged assets and retain the saved campaign',async()=>{
  class FailingStore extends MemoryStore {
    async put(key,value){if(this.fail && key==='room')throw new Error('Storage write failed');return super.put(key,value);}
  }
  const storage=new FailingStore(),service=new RoomService(storage);
  const dm=await service.create('0123456789abcdef','Atomic map','DM');
  await service.uploadMap(dm.key,{dataUrl:'data:image/png;base64,YQ==',width:800,height:600});
  const backup=await service.exportCampaign(dm.key),before=await storage.get('room'),keys=[...storage.values.keys()];
  storage.fail=true;
  await assert.rejects(service.uploadMap(dm.key,{dataUrl:'data:image/png;base64,Yg==',width:800,height:600}),/Storage write failed/);
  assert.deepEqual([...storage.values.keys()],keys);
  await assert.rejects(service.importCampaign(dm.key,backup),/Storage write failed/);
  assert.deepEqual([...storage.values.keys()],keys);
  assert.deepEqual(await storage.get('room'),before);
});
