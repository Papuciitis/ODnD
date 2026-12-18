import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {createVisibilityContext,visionForActor} from '../tabletop/web/spatial-visibility.mjs';
import {evaluateRoute} from '../tabletop/web/route-preview.mjs';
import {planRoute} from '../tabletop/web/route-planner.mjs';

const p=(x,y)=>({x,y});
const gap={a:p(300,500),b:p(300,550)};
async function setup(){
  const store=new MemoryStore(),service=new RoomService(store);
  const dm=await service.create('0123456789abcdef','Gatehouse','GM'),key='a'.repeat(64);
  const guest=await service.join(key,'Scout'),actor=guest.self;
  const hero=guest.scene.tokens.find(t=>t.ownerId===actor.id);
  const send=cmd=>service.command(dm.key,cmd),player=cmd=>service.command(key,cmd);
  const view=()=>service.view(key);
  await send({type:'fog.all',reveal:true});
  const cut=async()=>{
    const walls=await send({type:'walls.add',segments:[{a:p(300,0),b:p(300,1000)}]});
    return send({type:'wall.cut',id:walls.scene.walls[0].id,from:.5,to:.55,asDoor:true,expectedSpatialRevision:1});
  };
  return {store,service,dm,actor,hero,send,player,view,cut};
}

test('one toggle changes the same doorway for route previews, legal movement, individual sight and light',async()=>{
  const {service,actor,hero,send,player,view,cut}=await setup();
  const opened=await cut(),door=opened.scene.doors[0];
  assert.deepEqual(door,{...gap,id:door.id,open:true});
  const target=p(375,525),start=p(hero.x,hero.y),move={type:'token.move',id:hero.id,...target};
  const sight=scene=>visionForActor(createVisibilityContext({scene}),actor).canSeePoint(target);
  const preview=scene=>evaluateRoute({token:hero,scene,start,points:[start,target]}).stop?.reason;
  const toggle=(open,revision)=>send({type:'door.set',id:door.id,open,expectedSpatialRevision:revision});
  const first=(await service.read()).scene;
  assert.equal(sight(first),true);assert.equal(preview(first),undefined);
  const guest=await view();assert.equal(guest.scene.doors,undefined);assert.equal(guest.scene.walls.length,2);
  const previous=service.spatialIndex(first);
  const closed=await toggle(false,2);
  assert.equal(closed.scene.spatialRevision,3);assert.equal(closed.scene.doors[0].open,false);
  assert.notEqual(service.spatialIndex(closed.scene),previous);
  assert.equal(sight(closed.scene),false);assert.equal(preview(closed.scene),'wall');
  const blocked=(await view()).scene;assert.equal(blocked.walls.length,3);assert.equal(blocked.doors,undefined);
  assert.equal(preview(blocked),'wall');await assert.rejects(player(move),/wall/i);
  await assert.rejects(player({...move,points:[start,target],expectedStart:{...start,z:0},expectedSpatialRevision:2}),{status:409});
  await send({type:'scene.ambient',ambient:'darkness'});await send({type:'light.add',...start,range:30});
  // Place the observer across the door. Their normal vision is unobstructed,
  // so this check depends solely on the light getting through the opening.
  const across=scene=>{const s=structuredClone(scene);Object.assign(s.tokens.find(t=>t.id===hero.id),target);return sight(s);};
  assert.equal(across((await service.read()).scene),false);
  const reopened=await toggle(true,3);assert.equal(across(reopened.scene),true);
  assert.equal(reopened.scene.spatialRevision,4);assert.deepEqual(reopened.scene.walls,opened.scene.walls);
  assert.equal(sight(reopened.scene),true);
  const moved=await player(move);assert.equal(moved.scene.tokens.find(t=>t.id===hero.id).x,375);
});

test('a lone closed door suppresses motion crossing its shadow even with both endpoints in sight',async()=>{
  const {send,view}=await setup();
  const {scene}=await send({type:'door.add',a:p(350,545),b:p(350,555),expectedSpatialRevision:0});
  const id=scene.doors[0].id,npc=scene.tokens.find(row=>row.x===475 && row.y===625);
  const visible=async()=>(await view()).scene.tokens.find(t=>t.id===npc.id);
  await send({type:'door.set',id,open:false,expectedSpatialRevision:1});
  assert.ok(await visible(),'The starting point is visible');
  await send({type:'token.move',id:npc.id,x:475,y:525});
  assert.equal((await visible()).motion,null,'The destination is visible but the route crosses a shadow');
  await send({type:'door.set',id,open:true,expectedSpatialRevision:2});
  assert.ok((await visible()).motion);
});

test('door access, stale revisions, retries and malformed edits leave geometry intact',async()=>{
  const {send,player,store,cut}=await setup(),view=await cut(),{id}=view.scene.doors[0];
  const change={type:'door.set',id,expectedSpatialRevision:2,open:false};
  const before=await store.get('room');
  for(const cmd of [change,{type:'door.delete',id,expectedSpatialRevision:2},{type:'door.add',...gap,expectedSpatialRevision:2}])
    await assert.rejects(player(cmd),{status:403});
  for(const patch of [{open:'false'},{open:undefined},{expectedSpatialRevision:1},{id:'missing'},{a:p(5,5)}])
    await assert.rejects(send({...change,...patch}));
  assert.deepEqual(await store.get('room'),before);
  const closed=await send(change);
  await assert.rejects(send(change),{status:409});
  await assert.rejects(send({type:'door.delete',id,expectedSpatialRevision:2}),{status:409});
  const repeat=await send({...change,expectedSpatialRevision:3});
  assert.equal(repeat.scene.spatialRevision,closed.scene.spatialRevision);
  const removed=await send({type:'door.delete',id,expectedSpatialRevision:3});
  assert.deepEqual(removed.scene.doors,[]);assert.equal(removed.scene.walls.length,2);
});

test('dragging a door into a pre-existing gap supports angled endpoints, save, restore and map replacement',async()=>{
  const {service,store,dm,send}=await setup();
  const newDoor={type:'door.add',a:p(240,480),b:p(290,530),expectedSpatialRevision:0};
  const added=await send(newDoor),door=added.scene.doors[0];assert.equal(door.open,true);
  const closed=await send({type:'door.set',id:door.id,open:false,expectedSpatialRevision:1});
  assert.deepEqual((await new RoomService(store).view(dm.key)).scene.doors,closed.scene.doors);
  const backup=await service.exportCampaign(dm.key);
  assert.deepEqual((await service.importCampaign(dm.key,backup)).scene.doors,closed.scene.doors);
  const before=await store.get('room');
  for(const doors of [null,[door,door],[{...door,open:'yes'}],[{...door,b:door.a}],[{...door,b:p(-1,15)}],{}]){
    await assert.rejects(service.importCampaign(dm.key,{...backup,scene:{...backup.scene,doors}}),{status:400});
    assert.deepEqual(await store.get('room'),before);
  }
  const replaced=await service.uploadMap(dm.key,{dataUrl:'data:image/png;base64,YQ==',width:800,height:600});
  assert.deepEqual(replaced.scene.doors,[]);
  delete backup.scene.doors;assert.deepEqual((await service.importCampaign(dm.key,backup)).scene.doors,[]);
});

test('doors reserve wall capacity even when open, and malformed duplicate identities are rejected atomically',async()=>{
  const {service,store,dm,send}=await setup();
  const backup=await service.exportCampaign(dm.key);
  const walls=Array.from({length:511},(_,i)=>({id:'s'+i,a:p(50,5),b:p(50,100)}));
  const door={id:'gate',open:true,...gap},scene={...backup.scene,walls,doors:[door]};
  const full=await service.importCampaign(dm.key,{...backup,scene}),rev=full.scene.spatialRevision,before=await store.get('room');
  await assert.rejects(send({type:'walls.add',segments:[gap]}),/512/);
  await assert.rejects(send({type:'door.add',...gap,expectedSpatialRevision:rev}),/512/);
  await assert.rejects(send({type:'wall.cut',id:'s0',from:.25,to:.75,asDoor:true,expectedSpatialRevision:rev}),/512/);
  await assert.rejects(service.importCampaign(dm.key,{...backup,scene:{...scene,doors:[{...door,id:'s1'}]}}),{status:400});
  assert.deepEqual(await store.get('room'),before);
  const closed=await send({type:'door.set',id:door.id,open:false,expectedSpatialRevision:rev});
  assert.equal(service.spatialIndex(closed.scene).walls.length,512);
});

test('a closed freestanding door detours the GM route and reopening restores the direct route',()=>{
  const door={...gap,id:'door',open:false};
  const scene={walls:[],doors:[door],width:800,height:800,gridSize:50};
  const path=()=>planRoute({scene,token:{size:1},footprint:17.5,dm:true,points:[p(225,525),p(375,525)]});
  assert.ok(path().length>2);door.open=true;assert.equal(path().length,2);
});
