import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {LIMITS,tokenFrom,importedScene} from '../tabletop/shared/state.mjs';

const byteLength=value=>Buffer.byteLength(JSON.stringify(value));

async function nearCapacityCampaign() {
  const storage=new MemoryStore(),service=new RoomService(storage);
  const dm=await service.create('0123456789abcdef','Near capacity','DM');
  const guest=await service.join('b'.repeat(64),'Player');
  const own=guest.scene.tokens.find(token=>token.ownerId===guest.self.id);
  await service.command('b'.repeat(64),{type:'token.stats',id:own.id,
    statblock:{type:'character',sourceId:'PRIVATE-SHEET-REFERENCE',notes:'PRIVATE-PLAYER-NOTES',rules:'PRIVATE-PLAYER-RULES'}});
  const mapDataUrl='data:image/png;base64,YQ==';
  await service.uploadMap(dm.key,{dataUrl:mapDataUrl,width:800,height:600});
  const room=await service.read(),privateToken=room.scene.tokens.find(token=>token.id===own.id),count=40;
  // Fill the player's actual 512 by 384 exploration mask so the near-limit
  // export includes every byte reserved for their private terrain.
  const mask=Buffer.alloc(512*384/8,255).toString('base64');
  await service.updateExploration('b'.repeat(64),{explorationId:room.scene.explorationId,mask});
  const exploration={[guest.self.id]:mask};
  const snapshot=async current=>({...await service.campaignBackup(current),exploration});
  const raw={name:'Full creature',kind:'monster',statblock:{type:'monster',rules:'界'.repeat(12000),notes:'界'.repeat(4000),
    attacks:Array.from({length:64},()=>({name:'界'.repeat(80),damage:'界'.repeat(240),notes:''}))},
    conditions:Array.from({length:64},(_,i)=>({custom:true,name:'Effect '+i,notes:'界'.repeat(600)}))};
  function setTokens(attackNotesLength) {
    const source=structuredClone(raw);
    for(const attack of source.statblock.attacks)attack.notes='界'.repeat(attackNotesLength);
    const token=tokenFrom(source,room.scene);
    room.scene.tokens=[...Array.from({length:count},(_,i)=>({...structuredClone(token),id:'full-creature-'+i})),privateToken];
  }
  setTokens(0);
  room.scene.notes=Array.from({length:4},(_,i)=>({id:'filler-note-'+i,title:'Capacity filler',text:'',shared:false}));
  const initial=byteLength(await snapshot(room)),target=LIMITS.backup-1;
  const step=count*64*Buffer.byteLength('界'),attackNotesLength=Math.floor((target-8192-initial)/step);
  assert.ok(attackNotesLength>=0&&attackNotesLength<=800,'all attack notes stay within their supported bound');
  setTokens(attackNotesLength);
  let remaining=target-byteLength(await snapshot(room));
  for(const note of room.scene.notes){const count=Math.min(8000,remaining);note.text='A'.repeat(count);remaining-=count;}
  assert.equal(remaining,0,'four legal campaign notes fill the boundary exactly');
  return {storage,service,dm,room,privateToken,mapDataUrl,snapshot};
}

test('capacity includes restored private-token defaults before persistence and smaller backups still roundtrip privately',async()=>{
  const {storage,service,dm,room,privateToken,mapDataUrl,snapshot}=await nearCapacityCampaign();
  const candidate=await snapshot(room);
  assert.equal(byteLength(candidate),LIMITS.backup-1);
  const normalized=importedScene(candidate.scene);
  // Custom maps receive a fresh UUID during the actual restore.
  normalized.mapAsset=room.scene.mapAsset;
  const restoredCandidate=await snapshot({...room,scene:normalized});
  assert.ok(byteLength(restoredCandidate)>LIMITS.backup,'restored default stats enlarge the redacted projection');
  const before=await storage.get('room');
  await assert.rejects(service.save(room),/backup limit/);
  assert.deepEqual(await storage.get('room'),before,'an unrestorable candidate must not replace the saved campaign');

  room.scene.notes[0].text=room.scene.notes[0].text.slice(0,-4096);
  await service.save(room);
  const backup=await service.exportCampaign(dm.key);
  assert.deepEqual(backup.exploration,candidate.exploration);
  assert.ok(byteLength(backup)>LIMITS.backup-8192,'the valid roundtrip remains near capacity');
  assert.equal(backup.scene.tokens.length,41);
  assert.equal(backup.scene.tokens.find(token=>token.id===privateToken.id).statblock,null);
  assert.doesNotMatch(JSON.stringify(backup),/PRIVATE-SHEET-REFERENCE|PRIVATE-PLAYER-NOTES|PRIVATE-PLAYER-RULES/);
  const restored=await service.importCampaign(dm.key,backup);
  assert.equal((await service.getExploration('b'.repeat(64))).mask,backup.exploration[privateToken.ownerId]);
  assert.equal(restored.scene.tokens.length,41);
  assert.deepEqual(restored.scene.tokens.filter(token=>token.id!==privateToken.id).map(token=>token.statblock),
    backup.scene.tokens.filter(token=>token.id!==privateToken.id).map(token=>token.statblock));
  assert.equal(restored.scene.tokens.find(token=>token.id===privateToken.id).statblock,null);
  assert.doesNotMatch(JSON.stringify(restored),/PRIVATE-SHEET-REFERENCE|PRIVATE-PLAYER-NOTES|PRIVATE-PLAYER-RULES/);
  assert.deepEqual(restored.scene.notes,backup.scene.notes);
  assert.equal(await service.mapAsset(dm.key,restored.scene.mapAsset),mapDataUrl);
});
