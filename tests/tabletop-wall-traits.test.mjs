import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

const vertical=x=>({a:{x,y:0},b:{x,y:1000}});
const traits=(id,revision=1,hidden=true,trapped=true)=>({type:'wall.traits',id,expectedSpatialRevision:revision,hidden,trapped});
async function fixture(){
  const storage=new MemoryStore(),service=new RoomService(storage);
  const {key}=await service.create('0123456789abcdef','Wall traits','GM'),player='a'.repeat(64);
  const joined=await service.join(player,'Scout'),id=joined.scene.tokens.find(t=>t.ownerId===joined.self.id).id;
  const gm=command=>service.command(key,command),move=(x,y=525,extra={})=>service.command(player,{type:'token.move',id,x,y,...extra});
  const read=async()=> (await service.read()).scene.tokens.find(t=>t.id===id);
  await gm({type:'fog.all',reveal:true});
  const drawn=await gm({type:'walls.add',segments:[vertical(400)]});
  return {service,storage,key,player,id,gm,move,read,wall:drawn.scene.walls[0]};
}

test('wall traits require the GM, current geometry and explicit booleans, with no partial edits',async()=>{
  const {storage,service,player,gm,wall}=await fixture(),command=traits(wall.id),before=await storage.get('room');
  await assert.rejects(service.command(player,command),{status:403});
  for(const expectedSpatialRevision of [undefined,0])await assert.rejects(gm({...command,expectedSpatialRevision}),{status:409});
  await assert.rejects(gm({...command,id:'removed'}),{status:404});
  for(const change of [{hidden:'true'},{trapped:null},{hidden:undefined},{trapped:1},{damage:4}])
    await assert.rejects(gm({...command,...change}),{status:400});
  assert.deepEqual(await storage.get('room'),before);
  const applied=await gm(command);assert.equal(applied.scene.spatialRevision,2);
  assert.deepEqual(applied.scene.walls,[{...wall,hidden:true,trapped:true}]);
  await assert.rejects(gm(command),{status:409});
  assert.equal((await gm(traits(wall.id,2))).scene.spatialRevision,2);
  assert.deepEqual((await gm(traits(wall.id,2,false,true))).scene.walls,[{...wall,trapped:true}]);
  assert.deepEqual((await gm(traits(wall.id,3,false,false))).scene.walls,[wall]);
});

test('hidden walls remain opaque and solid, without player trap metadata or synthetic trigger rows',async()=>{
  const {service,player,gm,wall,move}=await fixture();
  await gm(traits(wall.id));
  const view=await service.view(player);
  assert.deepEqual(view.scene.walls,[{...wall,hidden:true}]);
  assert.doesNotMatch(JSON.stringify(view),/trapped|wall trap/i);
  assert.ok(!view.scene.tokens.some(t=>t.x===475 && t.y===625),'the other side is occluded');
  await assert.rejects(move(475),/wall/i);
  assert.equal((await service.read()).scene.events.length,0);
  await gm(traits(wall.id,2,true,false));
  assert.equal((await move(375)).scene.events.length,0,'hidden alone is not a hazard');
  await gm({type:'wall.delete',id:wall.id,expectedSpatialRevision:3});
  const free=await move(475);
  assert.ok(free.scene.tokens.some(t=>t.x===475 && t.y===625));
  assert.deepEqual(free.scene.traps,[]);
});

test('edits, cuts and backup round trips preserve traits on both fragments but not on the door',async()=>{
  const {service,storage,key,player,gm,wall}=await fixture();
  await gm(traits(wall.id));
  await gm({type:'wall.update',id:wall.id,...vertical(450),expectedSpatialRevision:2});
  const cut=await gm({type:'wall.cut',id:wall.id,from:.4,to:.6,asDoor:true,expectedSpatialRevision:3});
  assert.equal(cut.scene.walls.length,2);
  assert.ok(cut.scene.walls.every(row=>row.hidden && row.trapped && row.a.x===450));
  assert.equal(cut.scene.doors.length,1);assert.ok(!('trapped' in cut.scene.doors[0]));
  const backup=await service.exportCampaign(key),before=await storage.get('room');
  for(const field of ['trapped','hidden']){
    const malformed=structuredClone(backup);malformed.scene.walls[0][field]='yes';
    await assert.rejects(service.importCampaign(key,malformed),{status:400});
    assert.deepEqual(await storage.get('room'),before);
  }
  const restored=await service.importCampaign(key,backup);
  assert.deepEqual(restored.scene.walls,cut.scene.walls);
  assert.ok((await service.view(player)).scene.walls.every(row=>row.hidden && !('trapped' in row)));
});

test('approaching a trap pauses at the base plus a quarter square, charges the prefix and resumes once after a GM decision',async()=>{
  const {service,storage,player,key,gm,wall,move,read}=await fixture();
  await gm(traits(wall.id));
  const view=await move(375,525,{ignored:['wall:'+wall.id]});
  const token=await read(),event=view.scene.events[0];
  assert.deepEqual([token.x,token.y,token.mobility.spent,token.hp],[370,525,14.5,20]);
  assert.equal(event.kind,'movement-review');assert.equal(event.status,'pending');
  assert.equal(token.pendingMove.eventId,event.id);assert.equal(event.action,undefined);
  assert.deepEqual(view.scene.traps,[]);
  assert.doesNotMatch(JSON.stringify(view),/"trapped"|"ignored"|wall:|"trapId"|"wallId"/);
  await assert.rejects(move(225),{status:409});
  await assert.rejects(service.command(player,{type:'event.resolve',id:event.id,resolution:'apply'}),{status:403});
  const reopened=new RoomService(storage);
  await reopened.command(key,{type:'event.resolve',id:event.id,resolution:'apply'});
  const resumed=await read();
  assert.deepEqual([resumed.x,resumed.mobility.spent,resumed.hp,resumed.pendingMove],[375,15,20,null]);
  assert.equal((await move(225)).scene.events.length,1,'walking away never triggers');
  const again=await move(375);
  assert.equal(again.scene.events.length,2,'a fresh approach can trigger again');
  const pending=again.scene.events.find(row=>row.status==='pending');
  await gm({type:'event.resolve',id:pending.id,resolution:'dismiss',continue:false});
  assert.equal((await read()).x,370);
});

test('an earlier area and a later wall interrupt a bent route in order, and deleting the wall leaves the decision resolvable',async()=>{
  const {service,player,id,wall,gm,read,move}=await fixture();
  await gm(traits(wall.id,1,false,true));
  await gm({type:'trap.save',trap:{shape:'circle',x:225,y:625,size:2.5,unit:'ft',action:{type:'message',text:'Area'}}});
  await service.command(player,{type:'token.move',id,expectedStart:{x:225,y:525,z:0},expectedSpatialRevision:2,
    points:[{x:225,y:725},{x:375,y:725},{x:375,y:825}]});
  const first=await read();
  assert.deepEqual([first.x,first.y],[225,575]);
  await gm({type:'event.resolve',id:first.pendingMove.eventId});
  const second=await read();
  assert.deepEqual([second.x,second.y],[370,725]);
  assert.deepEqual(second.pendingMove.points,[{x:370,y:725,z:0},{x:375,y:725,z:0},{x:375,y:825,z:0}]);
  await gm({type:'wall.delete',id:wall.id,expectedSpatialRevision:2});
  await gm({type:'event.resolve',id:second.pendingMove.eventId});
  const final=await read();
  assert.deepEqual([final.x,final.y,final.mobility.spent,final.pendingMove],[375,825,45,null]);
  const free=await move(475,825);
  assert.equal(free.scene.events.filter(e=>e.status==='pending').length,0);
});

test('the trigger only checks reachable legs and respects disabled adventure events without opening a wall',async()=>{
  const {service,player,id,gm,wall,move,read}=await fixture();
  await gm(traits(wall.id));
  await service.command(player,{type:'token.stats',id,speed:10});
  await service.command(player,{type:'combat.set',id,value:99});
  await gm({type:'combat.start'});
  await move(375);
  const clipped=await read();
  assert.equal(clipped.x,325);assert.equal(clipped.pendingMove,null);
  await gm({type:'scene.adventure',enabled:false,limitDistance:false});
  assert.equal((await move(375)).scene.events.length,0);
  await assert.rejects(move(475),/wall/i);
});

test('a wall marker survives a paused GM backup alongside all 32 initially occupied areas',async()=>{
  const {gm,service,key,wall}=await fixture();
  await gm(traits(wall.id));
  const setup=await service.exportCampaign(key);
  const {id,x,y}=setup.scene.tokens.find(t=>!t.ownerId && t.x===325);
  setup.scene.traps=Array.from({length:32},(_,i)=>({id:'hazard-'+i,shape:'circle',x,y,size:1,unit:'ft'}));
  await service.importCampaign(key,setup);
  const paused=await gm({type:'token.move',id,x:375,y});
  assert.equal(paused.scene.events.length,1);
  assert.equal(paused.scene.events[0].kind,'movement-review');
  await service.importCampaign(key,await service.exportCampaign(key));
  const resolved=await gm({type:'event.resolve',id:paused.scene.events[0].id});
  const resumed=resolved.scene.tokens.find(t=>t.id===id);
  assert.equal(resumed.x,375);assert.equal(resumed.pendingMove,null);
  assert.equal(resolved.scene.events.length,1);
});

test('ethereal movement can cross a wall but still needs a decision before crossing a trap',async()=>{
  const {gm,id,wall,move,read}=await fixture();
  await gm(traits(wall.id));
  await gm({type:'token.condition',id,condition:{id:'ethereal'}});
  await move(475);
  const paused=await read();
  assert.equal(paused.x,370);
  await gm({type:'event.resolve',id:paused.pendingMove.eventId});
  assert.equal((await read()).x,475);
});

test('current walls are rechecked before resumption and only the GM can force repositioning',async()=>{
  const {gm,wall,move,id,read}=await fixture();
  await gm(traits(wall.id));
  await assert.rejects(move(375,525,{force:true}),{status:403});
  await move(375);
  const {pendingMove}=await read();
  await gm({type:'walls.add',segments:[vertical(390)]});
  const resolved=await gm({type:'event.resolve',id:pendingMove.eventId});
  assert.equal(resolved.scene.events[0].status,'resolved');
  const stopped=await read();
  assert.equal(stopped.x,370);assert.equal(stopped.pendingMove,null);
  await gm({type:'token.move',id,x:475,y:525,force:true});
  assert.equal((await read()).x,475);
});
