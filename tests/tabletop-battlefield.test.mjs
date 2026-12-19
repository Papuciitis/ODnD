import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {roomRequest} from '../tabletop/server/protocol.mjs';
import {isRevealed} from '../tabletop/shared/state.mjs';
import {explorationDelta} from '../tabletop/web/campaign-backup.mjs';
import {planRoute} from '../tabletop/web/route-planner.mjs';
import {routeTiles,evaluateRoute} from '../tabletop/web/route-preview.mjs';

async function table(){
  const store=new MemoryStore(),service=new RoomService(store);
  const dm=await service.create('0123456789abcdef','Battlefield','GM'),key='a'.repeat(64);
  const player=await service.join(key,'Scout');
  const gm=action=>service.command(dm.key,action);
  return {store,service,dm,key,player,gm};
}
async function large(){
  const t=await table();
  await t.service.uploadMap(t.dm.key,{width:2000,height:2000,dataUrl:'data:image/png;base64,YQ=='});
  const {scene}=await t.gm({type:'scene.grid',gridSize:2});
  return {...t,scene};
}

test('each guest remembers one bit per grid square and rejects stale writes after grid changes',async()=>{
  const {service,player,key,gm}=await table();
  const id=player.scene.explorationId,mask=Buffer.alloc(80,255).toString('base64');
  await service.updateExploration(key,{explorationId:id,mask});
  assert.equal((await service.getExploration(key)).mask,mask);
  await gm({type:'scene.grid',gridSize:25});
  assert.equal((await service.getExploration(key)).mask,'');
  await assert.rejects(service.updateExploration(key,{explorationId:id,mask}),{status:409});
});

test('one million tiles, sparse manual fog, 400 ft movement and 500 ft range',async()=>{
  const {gm,service,dm}=await large();
  const open=await gm({type:'fog.all',reveal:true});
  assert.ok(JSON.stringify(open.scene.fog).length<120);
  assert.equal(isRevealed(open.scene,1999,1999),true);
  const {scene}=await gm({type:'fog.paint',reveal:false,cells:[999999,0]});
  assert.equal(isRevealed(scene,1999,1999),false);assert.equal(isRevealed(scene,1997,1999),true);
  assert.ok(JSON.stringify(scene.fog).length<512);
  const token={size:1,x:101,y:101},from={x:101,y:101,z:0},to={x:301,y:101,z:0};
  const points=planRoute({scene,token,points:[from,to],footprint:.7});
  assert.deepEqual(points,[from,to]);assert.equal(routeTiles(points,scene,2).length,100);
  const route=evaluateRoute({scene,token,start:from,points,footprint:.7,remaining:400});
  assert.equal(route.cost,400);assert.equal(route.points.at(-1).x,261);
  const backup=await service.exportCampaign(dm.key);
  const restored=await service.importCampaign(dm.key,backup);
  assert.equal(isRevealed(restored.scene,1999,1999),false);assert.equal(isRevealed(restored.scene,1997,1999),true);
});

test('private million-tile exploration can update the final byte alone, or all tiles in one request',async()=>{
  const {service,scene,key}=await large();
  const send=async data=>roomRequest(service,new Request('https://table.test/api/rooms/fixture/exploration',{
    method:'POST',headers:{Authorization:'Bearer '+key},body:JSON.stringify({explorationId:scene.explorationId,...data})
  }),'exploration');
  const packed=Buffer.alloc(125000);packed[124999]=128;
  const delta=explorationDelta(packed.toString('latin1'));assert.ok(delta.runs.length<20);
  assert.equal((await send(delta)).status,200);
  assert.equal((await service.getExploration(key)).mask,packed.toString('base64'));
  packed.fill(255);
  assert.equal((await send(explorationDelta(packed.toString('latin1')))).status,200);
  assert.equal((await service.getExploration(key)).mask,packed.toString('base64'));
});

test('chat to two subscriptions of one player avoids scene projections and reads the saved room once',async t=>{
  const {service,store,gm,key}=await table();
  const frames=[],peers=Array.from({length:2},()=>({socket:{readyState:1,send:frame=>frames.push(JSON.parse(frame))},key,close:()=>assert.fail('Access should stay active')}));
  await service.broadcast(peers,['dm']);
  const project=t.mock.method(service,'project'),read=t.mock.method(store,'get');
  const ack=await service.command(key,{type:'chat.send',text:'Hi'},{ack:true});
  read.mock.resetCalls();
  await service.broadcast(peers,['dm']);
  assert.equal(read.mock.callCount(),1);
  assert.equal(project.mock.callCount(),0);
  assert.equal(frames[2].revision,ack.revision);assert.deepEqual(frames[2],frames[3]);
  await gm({type:'fog.all',reveal:false});project.mock.resetCalls();
  await service.broadcast(peers,['dm']);
  assert.equal(project.mock.callCount(),1);
});

test('GM can add a million-square battlefield in one action and return to the original map',async()=>{
  const {service,dm,player,key,gm}=await table();
  const expectedMapId=dm.view.mapBook.activeId;
  const input={expectedMapId,add:true,width:2000,height:2000,gridSize:2,name:'Battlefield',dataUrl:'data:image/png;base64,YQ=='};
  await assert.rejects(service.uploadMap(key,input),{status:403});
  const battle=await service.uploadMap(dm.key,input);
  assert.equal(battle.scene.gridSize,2);assert.equal(battle.scene.tokens.length,1);
  assert.equal(battle.scene.tokens[0].ownerId,player.self.id);
  assert.equal(battle.scene.tokens[0].x%2,1);assert.equal(battle.scene.tokens[0].y%2,1);
  const original=await gm({type:'map.switch',expectedMapId:battle.mapBook.activeId,id:expectedMapId});
  assert.equal(original.scene.gridSize,50);
  await assert.rejects(service.uploadMap(dm.key,{...input,width:4096,height:4096}),{status:400});
  assert.equal((await service.read()).mapBook.maps.length,2);
});

test('the last Tiny half-square can be occupied, exited and restored on the two-pixel grid',async()=>{
  const {service,gm,dm}=await large();
  const added=await gm({type:'token.add',token:{name:'Moth',size:.5,x:1999,y:1999}});
  const moth=added.scene.tokens.at(-1);
  assert.deepEqual([moth.x,moth.y],[1999.5,1999.5]);
  const backup=await service.exportCampaign(dm.key);
  await service.importCampaign(dm.key,backup);
  const moved=await gm({type:'token.move',id:moth.id,x:1998,y:1999,force:true});
  assert.equal(moved.scene.tokens.find(t=>t.id===moth.id).x,1998.5);
});
