import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {MapBoard} from '../tabletop/web/board.mjs';

async function fixture(){
  const storage=new MemoryStore(),service=new RoomService(storage),dm=await service.create('0123456789abcdef','Routes','GM'),key='a'.repeat(64),player=await service.join(key,'Scout');
  const id=player.scene.tokens.find(t=>t.ownerId===player.self.id).id;
  await service.command(dm.key,{type:'fog.all',reveal:true});
  await service.command(key,{type:'token.stats',id,speed:30,hp:100,maxHp:100,movementProfile:{speeds:{walk:30,fly:30},hover:true}});
  const read=async()=> (await service.read()).scene.tokens.find(t=>t.id===id);
  const route=async(points,extra={})=>{const token=await read(),scene=(await service.read()).scene;return service.command(key,{type:'token.move',id,points,expectedStart:{x:token.x,y:token.y,z:token.mobility.z},expectedSpatialRevision:scene.spatialRevision,...extra});};
  const wall=(a,b)=>service.command(dm.key,{type:'walls.add',segments:[{a,b}]});
  const trap=(x,y,extra={})=>service.command(dm.key,{type:'trap.save',trap:{shape:'circle',x,y,size:2.5,unit:'ft',name:'Synthetic hazard',hidden:true,revealOnTrigger:false,action:{type:'damage',amount:3},...extra}});
  const start=async()=>{await service.command(key,{type:'combat.set',id,value:99});await service.command(dm.key,{type:'combat.start'});};
  return {storage,service,dm,key,player,id,read,route,wall,trap,start};
}
const p=(x,y,z=0)=>({x,y,z});

test('the visible body can stand beside a slightly inset wall and leave a wall drawn too close',async()=>{
  const f=await fixture();await f.wall(p(296,400),p(296,650));
  await f.route([p(275,525)]); // Body radius 17.5, clearance 21. A half-cell radius would reject this.
  await f.wall(p(285,450),p(285,600));
  await f.route([p(225,525)]);
  assert.equal((await f.read()).x,225);
  await assert.rejects(f.route([p(325,525)]),/wall/i);
});

test('only the submitting player receives their own approved corners through darkness and wall shadows',async()=>{
  const f=await fixture();await f.wall(p(350,400),p(350,600));
  await f.service.command(f.dm.key,{type:'scene.ambient',ambient:'darkness'});
  const points=[p(225,525),p(225,675),p(475,675),p(475,525)];
  const view=await f.route(points);
  assert.deepEqual(view.scene.tokens.find(t=>t.id===f.id).motion?.points,points);
  const other='b'.repeat(64);await f.service.join(other,'Witness');
  await f.service.command(f.dm.key,{type:'light.add',x:475,y:525,range:5});
  await f.service.command(f.dm.key,{type:'token.move',id:(await f.service.view(other)).scene.tokens.find(t=>t.ownerId!==f.player.self.id && t.ownerId).id,x:475,y:575,force:true});
  const witness=(await f.service.view(other)).scene.tokens.find(t=>t.id===f.id);
  assert.ok(witness);assert.equal(witness.motion,null);
  await f.service.command(f.dm.key,{type:'fog.paint',cells:[13*32+4],reveal:false});
  assert.equal((await f.service.view(f.key)).scene.tokens.find(t=>t.id===f.id).motion,null);
  await f.service.command(f.dm.key,{type:'token.move',id:f.id,x:675,y:525});
  assert.equal((await f.service.view(f.key)).scene.tokens.find(t=>t.id===f.id).motion,null,'GM paths stay private even on a player-owned token');
});

test('a player sees continuous nearby movement in a room with a distant wall, never a path behind a wall',async()=>{
  const f=await fixture();await f.wall(p(800,0),p(800,900));
  const npc=(await f.service.read()).scene.tokens.find(row=>!row.ownerId && !row.hidden && row.y===625);
  await f.service.command(f.dm.key,{type:'token.move',id:npc.id,x:475,y:575});
  const body=async()=>(await f.service.view(f.key)).scene.tokens.find(t=>t.id===npc.id);
  assert.deepEqual((await body()).motion?.points,[p(npc.x,npc.y),p(475,575)]);
  await f.service.command(f.dm.key,{type:'scene.ambient',ambient:'darkness'});
  await f.service.command(f.dm.key,{type:'light.add',x:475,y:575,range:20});
  assert.ok((await body()).motion);
  await f.wall(p(325,555),p(325,590));
  assert.equal((await body()).motion,null,'One concealed origin is enough to suppress the motion.');
});

test('a bent route travels its actual accepted legs and aggregates the move hook once',async()=>{
  const f=await fixture();await f.wall({x:350,y:400},{x:350,y:600});
  await f.service.command(f.key,{type:'effect.save',effect:{name:'One move',tokenId:f.id,trigger:'move',uses:2,action:{type:'damage',amount:1}}});
  await f.route([p(225,525),p(225,675),p(475,675),p(475,525)]);
  const token=await f.read();assert.deepEqual([token.x,token.y,token.mobility.spent,token.hp],[475,525,55,99]);
  assert.deepEqual(token.motion.points,[p(225,525),p(225,675),p(475,675),p(475,525)]);
  assert.equal((await f.service.read()).scene.effects[0].uses,1);
});

// Break: accepting an early leg before checking a later wall partially commits an invalid route.
test('a wall on a later reachable leg rejects the complete initial move atomically',async()=>{
  const f=await fixture();await f.wall({x:350,y:650},{x:350,y:800});await f.trap(225,625);
  const before=await f.storage.get('room');
  await assert.rejects(f.route([p(225,725),p(475,725)]),/wall/i);
  assert.deepEqual(await f.storage.get('room'),before);
});

// Break: stale geometry or moved-token previews are replayed as backtracking waypoints.
test('planned routes require current geometry and the exact queue-checked start, but tolerate chat',async()=>{
  const f=await fixture(),old=p(225,525);
  const command={type:'token.move',id:f.id,points:[old,p(325,525)],expectedStart:old,expectedSpatialRevision:0};
  await f.service.command(f.key,{type:'chat.send',text:'No spatial change'});
  await f.service.command(f.key,command);assert.equal((await f.read()).x,325);
  let before=await f.storage.get('room');await assert.rejects(f.service.command(f.key,command),{status:409});assert.deepEqual(await f.storage.get('room'),before);
  await f.wall({x:800,y:0},{x:800,y:1000});before=await f.storage.get('room');
  await assert.rejects(f.service.command(f.key,{...command,expectedStart:p(325,525)}),{status:409});assert.deepEqual(await f.storage.get('room'),before);
  for(const extra of [{expectedStart:undefined,expectedSpatialRevision:1},{expectedStart:p(325,525),expectedSpatialRevision:undefined}])await assert.rejects(f.service.command(f.key,{...command,...extra}),{status:409});
});

// Break: wallPassage/ignored supplied by a player bypass authoritative collisions or triggers.
test('only canonical Ethereal passes walls and it still pays costs, triggers traps and obeys fog',async()=>{
  const f=await fixture();await f.wall({x:350,y:400},{x:350,y:700});
  await assert.rejects(f.route([p(525,525)],{wallPassage:true}),/wall/i);
  await assert.rejects(f.route([p(525,525)],{force:true}),{status:403});
  await f.service.command(f.dm.key,{type:'token.condition',id:f.id,condition:{id:'ethereal'}});
  await f.trap(425,525);await f.route([p(525,525)],{ignored:(await f.service.read()).scene.traps.map(t=>t.id)});
  let token=await f.read();assert.equal(token.x,375);assert.equal(token.mobility.spent,15);assert(token.pendingMove);
  await f.service.command(f.dm.key,{type:'event.resolve',id:token.pendingMove.eventId,resolution:'apply',continue:false});
  await f.service.command(f.dm.key,{type:'fog.all',reveal:false});
  await assert.rejects(f.route([p(525,525)]),{status:403});
  await f.service.command(f.dm.key,{type:'token.move',id:f.id,x:625,y:525,force:true});token=await f.read();assert.equal(token.x,625);assert.equal(token.mobility.spent,15);
});

// Break: checking only the final chord permits a hidden middle waypoint.
test('every canonical submitted leg is preflighted for manual fog, including beyond a range stop',async()=>{
  const f=await fixture();await f.start();
  await f.service.command(f.dm.key,{type:'fog.paint',cells:[14*32+4],reveal:false});
  const before=await f.storage.get('room');await assert.rejects(f.route([p(225,725),p(725,725),p(725,525)]),{status:403});assert.deepEqual(await f.storage.get('room'),before);
});

// Break: distance is measured by endpoints, or an unreachable wall rejects a clamped move.
test('cumulative allowance clips a later leg without reaching walls beyond the prefix',async()=>{
  const f=await fixture();await f.start();await f.wall({x:600,y:600},{x:600,y:800});
  await f.route([p(225,675),p(725,675)]);
  const token=await f.read();assert.deepEqual([token.x,token.y,token.mobility.spent],[375,675,30]);assert.deepEqual(token.motion.points,[p(225,525),p(225,675),p(375,675)]);
});

// Break: pending saves only a chord/clamped destination or a new wall rolls back resolved damage.
test('a trap retains the full original remaining route and new walls safely stop after durable resolution',async()=>{
  const f=await fixture();await f.trap(425,725);await f.route([p(225,725),p(625,725),p(625,525)]);
  let token=await f.read();assert.deepEqual([token.x,token.y,token.mobility.spent],[375,725,35]);
  assert.deepEqual(token.pendingMove.points,[p(375,725),p(625,725),p(625,525)]);assert.equal(token.pendingMove.ownerIdAtStart,f.player.self.id);
  const eventId=token.pendingMove.eventId;
  await f.wall({x:500,y:650},{x:500,y:800});
  const reopened=new RoomService(f.storage);await reopened.command(f.dm.key,{type:'event.resolve',id:eventId,resolution:'apply'});
  token=await f.read();assert.deepEqual([token.x,token.y,token.hp,token.mobility.spent],[375,725,97,35]);assert.equal(token.pendingMove,null);
  assert.equal((await f.service.read()).scene.events.find(e=>e.id===eventId).status,'resolved');
});

// Break: resumption forgets later vertices, triggers out of order or drops the original unclamped remainder.
test('ordered remaining legs survive restart and each accepted portion fires one move hook',async()=>{
  const f=await fixture();await f.trap(425,725);await f.trap(625,625);
  await f.service.command(f.key,{type:'effect.save',effect:{name:'Move portions',tokenId:f.id,trigger:'move',uses:5,action:{type:'damage',amount:1}}});
  await f.route([p(225,725),p(625,725),p(625,525)]);
  let token=await f.read();await new RoomService(f.storage).command(f.dm.key,{type:'event.resolve',id:token.pendingMove.eventId,resolution:'apply'});
  token=await f.read();assert.deepEqual([token.x,token.y,token.mobility.spent],[625,675,65]);assert.deepEqual(token.pendingMove.points,[p(625,675),p(625,525)]);
  await f.service.command(f.dm.key,{type:'event.resolve',id:token.pendingMove.eventId,resolution:'apply'});token=await f.read();
  assert.deepEqual([token.x,token.y,token.mobility.spent,token.hp],[625,525,80,91]);assert.equal(token.pendingMove,null);assert.equal((await f.service.read()).scene.effects[0].uses,2);
});

// Break: newly assigned ownership inherits a GM/unowned token's pending private destination.
test('unowned-to-player assignment clears the original private continuation and motion',async()=>{
  const f=await fixture(),npc=(await f.service.read()).scene.tokens.find(t=>!t.ownerId && !t.hidden);await f.trap(675,625);
  await f.service.command(f.dm.key,{type:'token.move',id:npc.id,x:825,y:625});assert((await f.service.read()).scene.tokens.find(t=>t.id===npc.id).pendingMove);
  await f.service.command(f.dm.key,{type:'token.update',id:npc.id,ownerId:f.player.self.id});
  const token=(await f.service.view(f.key)).scene.tokens.find(t=>t.id===npc.id);assert.equal(token.pendingMove,null);assert.equal(token.motion,null);
});

// Break: stat visibility or revealed endpoints are mistaken for visibility of every traversed cell.
test('a visible destination never exposes a hidden motion origin or middle leg',async()=>{
  const f=await fixture(),npc=(await f.service.read()).scene.tokens.find(t=>!t.ownerId && t.y===625);
  await f.service.command(f.dm.key,{type:'token.move',id:npc.id,points:[p(475,625),p(775,625),p(775,525)],expectedStart:p(475,625),expectedSpatialRevision:0});
  await f.service.command(f.dm.key,{type:'fog.paint',cells:[12*32+12],reveal:false});
  assert.equal((await f.service.view(f.key)).scene.tokens.find(t=>t.id===npc.id).motion,null);
  assert.deepEqual((await f.service.view(f.dm.key)).scene.tokens.find(t=>t.id===npc.id).motion.points,[p(475,625),p(775,625),p(775,525)]);
});

// Break: interpolating endpoints, or the previous displayed position, cuts through a route corner.
test('Board animation samples accepted polyline legs and replacement begins on its own approved origin',()=>{
  const board=new MapBoard({getContext:()=>({})},{interactive:false});board.draw=()=>{};board.camera={z:1};
  const view=token=>({id:'room',self:{id:'actor',role:'player'},scene:{width:1600,height:1000,tokens:[token]}});
  const token={id:'token',x:100,y:100,mobility:{z:0}};board.setView(view(token));
  const moved={...token,x:200,y:200,motion:{id:'move-one',from:p(100,100),to:p(200,200),points:[p(100,100),p(200,100),p(200,200)],duration:1000}};
  board.setView(view(moved));let animation=board.animations.get(token.id);animation.start=performance.now()-250;
  let displayed=board.displayToken(moved);assert.equal(displayed.y,100);assert(displayed.x>145 && displayed.x<155);
  animation.start=performance.now()-750;displayed=board.displayToken(moved);assert.equal(displayed.x,200);assert(displayed.y>145 && displayed.y<155);
  const next={...moved,x:300,y:300,motion:{id:'move-two',from:p(200,200),to:p(300,300),points:[p(200,200),p(200,300),p(300,300)],duration:1000}};
  board.setView(view(next));animation=board.animations.get(token.id);animation.start=performance.now()-250;displayed=board.displayToken(next);assert.equal(displayed.x,200);assert(displayed.y>245 && displayed.y<255);
  board.setView(view({...next,motion:null}));assert.equal(board.animations.size,0);
  board.setView(view(next));assert.equal(board.animations.size,0,'Removing a wall or adding a light cannot replay an old move at an unchanged position.');
});

// Break: possession of private stats leaks a GM-created route through concealed terrain.
test('owned private statistics do not authorize a concealed motion or remaining route',async()=>{
  const f=await fixture();await f.service.command(f.dm.key,{type:'token.move',id:f.id,x:775,y:525,force:true});
  await f.service.command(f.dm.key,{type:'fog.paint',cells:[10*32+4],reveal:false});
  const token=(await f.service.view(f.key)).scene.tokens.find(t=>t.id===f.id);assert.equal(token.canViewStats,true);assert.equal(token.motion,null);
  await f.trap(925,525);await f.service.command(f.dm.key,{type:'token.move',id:f.id,x:1125,y:525});
  await f.service.command(f.dm.key,{type:'fog.paint',cells:[10*32+21],reveal:false});
  const paused=(await f.service.view(f.key)).scene.tokens.find(t=>t.id===f.id);assert.equal(paused.pendingMove.paused,true);assert.equal(paused.pendingMove.points,undefined);assert.equal(paused.pendingMove.destination,undefined);
});

// Break: importer rewrites ownership but retains original owner movement authorization or drops unowned routes.
test('a genuinely unowned paused route retains its remaining polyline across backup restore',async()=>{
  const f=await fixture(),npc=(await f.service.read()).scene.tokens.find(t=>!t.ownerId && t.y===625);await f.trap(675,725);
  await f.service.command(f.dm.key,{type:'token.move',id:npc.id,points:[p(475,725),p(825,725),p(825,625)],expectedStart:p(475,625),expectedSpatialRevision:0});
  const paused=(await f.service.read()).scene.tokens.find(t=>t.id===npc.id);assert.equal(paused.pendingMove.ownerIdAtStart,null);
  const restored=await f.service.importCampaign(f.dm.key,await f.service.exportCampaign(f.dm.key));
  const token=restored.scene.tokens.find(t=>t.id===npc.id);assert.deepEqual(token.pendingMove.points,paused.pendingMove.points);
  await f.service.command(f.dm.key,{type:'event.resolve',id:token.pendingMove.eventId,resolution:'apply'});
  const done=(await f.service.read()).scene.tokens.find(t=>t.id===npc.id);assert.deepEqual([done.x,done.y],[825,625]);assert.equal(done.pendingMove,null);
});

// Break: service normalization rebuilds trees for chat/HP, caches them in persistence, or never invalidates wall edits.
test('the per-service geometry index is lazy, survives token snapshots, and invalidates on geometry changes',async()=>{
  const overview=new RoomService(new MemoryStore());await overview.create('0123456789abcdef','Controlled GM overview','GM');assert.equal(overview.geometry,undefined);
  const f=await fixture(),joined=f.service.geometry.index;
  await f.service.command(f.key,{type:'chat.send',text:'Reuse the player projection tree'});assert.equal(f.service.geometry.index,joined);
  await f.route([p(275,525)]);const index=f.service.geometry.index;
  await f.service.command(f.key,{type:'token.stats',id:f.id,hp:99});await f.service.command(f.key,{type:'chat.send',text:'Same tree'});
  await f.route([p(325,525)]);assert.equal(f.service.geometry.index,index);assert.equal(JSON.stringify(await f.storage.get('room')).includes('"geometry"'),false);
  await f.wall({x:400,y:400},{x:400,y:700});assert.equal(f.service.geometry.index,index);
  await assert.rejects(f.route([p(475,525)]),/wall/i);assert.notEqual(f.service.geometry.index,index);assert.equal((await f.read()).x,325);
});

// Break: continuation remembers only the earlier clamped prefix or silently passes a new condition/footprint.
test('resumption uses current capacity and retains the original route beyond the old range clamp',async()=>{
  const f=await fixture();await f.start();await f.trap(225,625);
  await f.route([p(225,725),p(625,725),p(625,525)]);let token=await f.read();
  assert.deepEqual(token.pendingMove.points,[p(225,575),p(225,725),p(625,725),p(625,525)]);
  await f.service.command(f.key,{type:'token.stats',id:f.id,speed:100});
  await f.service.command(f.dm.key,{type:'event.resolve',id:token.pendingMove.eventId,resolution:'apply'});token=await f.read();
  assert.deepEqual([token.x,token.y,token.mobility.spent],[625,525,80]);assert.equal(token.pendingMove,null);
});

// Break: initial route checks ignore the full footprint or a later size change on resume.
test('doorway tangency permits a Medium token but a current larger footprint blocks resumption',async()=>{
  const f=await fixture();await f.wall({x:500,y:0},{x:500,y:500});await f.wall({x:500,y:550},{x:500,y:1000});
  await f.route([p(625,525)]);assert.equal((await f.read()).x,625);
  await f.service.command(f.dm.key,{type:'token.move',id:f.id,x:225,y:525,force:true});await f.trap(375,525);
  await f.route([p(625,525)]);const paused=await f.read();await f.service.command(f.key,{type:'token.stats',id:f.id,size:2});
  await f.service.command(f.dm.key,{type:'event.resolve',id:paused.pendingMove.eventId,resolution:'apply'});
  const token=await f.read();assert.equal(token.x,paused.x);assert.equal(token.hp,97);assert.equal(token.pendingMove,null);
});

// Break: Tiny route normalization snaps the exact trap start or grants a whole-cell keyboard movement.
test('Tiny exact interruption starts and same-XY heights remain exact across route replay',async()=>{
  const f=await fixture();await f.service.command(f.key,{type:'token.stats',id:f.id,size:.5,sizeCategory:'Tiny'});await f.trap(378,525,{size:.1});
  await f.route([p(625,525)]);let token=await f.read(),exact=p(token.x,token.y);assert.notEqual(token.x%25,12.5);
  await f.service.command(f.dm.key,{type:'event.resolve',id:token.pendingMove.eventId,resolution:'apply',continue:false});
  await f.route([{x:exact.x,y:exact.y,z:10}],{mode:'fly'});token=await f.read();assert.equal(token.x,exact.x);assert.equal(token.y,exact.y);assert.equal(token.mobility.z,10);
});

// Break: invalid route coordinates mutate earlier legs, or scalar height limits apply only at the destination.
test('oversized, malformed and invalid intermediate-height routes reject without mutation',async()=>{
  const f=await fixture(),before=await f.storage.get('room');
  for(const points of [null,Array.from({length:257},()=>p(225,525)),[p(275,525),p(325,525,5001)],[p(275,525),p(-1,525)],[p(275,525),{x:NaN,y:525}],['bad'],[p(275,525,10),p(325,525,0)]]){
    await assert.rejects(f.route(points),{status:400});assert.deepEqual(await f.storage.get('room'),before);
  }
});

// Break: event resolution lends GM overview to a player-scoped pending route.
for(const initiatedBy of ['player','GM'])test(initiatedBy+'-started owned movement keeps its player scope after GM trap resolution',async()=>{
  const f=await fixture();await f.trap(425,725);
  const token=await f.read(),scene=(await f.service.read()).scene;
  await f.service.command(initiatedBy==='GM'?f.dm.key:f.key,{type:'token.move',id:f.id,points:[p(225,725),p(625,725)],expectedStart:p(token.x,token.y),expectedSpatialRevision:scene.spatialRevision});
  const paused=await f.read();await f.service.command(f.dm.key,{type:'fog.paint',cells:[14*32+10],reveal:false});
  await f.service.command(f.dm.key,{type:'event.resolve',id:paused.pendingMove.eventId,resolution:'apply'});
  const done=await f.read();assert.deepEqual([done.x,done.y,done.hp],[375,725,97]);assert.equal(done.pendingMove,null);
  assert.equal((await f.service.read()).scene.events.find(e=>e.id===paused.pendingMove.eventId).status,'resolved');
});

// Break: changing actor leaves a running animation from the previous session.
test('Board actor changes clear running spatial animation even when its motion ID is unchanged',()=>{
  const board=new MapBoard({getContext:()=>({})},{interactive:false});board.draw=()=>{};board.camera={z:1};
  const scene={width:1600,height:1000,tokens:[{id:'token',x:100,y:100}]};board.setView({id:'room',self:{id:'actor'},scene});
  const moved={...scene.tokens[0],x:200,motion:{id:'move',from:p(100,100),to:p(200,100),points:[p(100,100),p(200,100)],duration:1000}};
  board.setView({id:'room',self:{id:'actor'},scene:{...scene,tokens:[moved]}});assert.equal(board.animations.size,1);
  board.setView({id:'room',self:{id:'other-actor'},scene:{...scene,tokens:[moved]}});assert.equal(board.animations.size,0);
});

// Break: multiplier/grid costs reset at vertices or range clipping uses the route's final chord.
test('grid diagonal legs accumulate their fallback swimming multiplier before clamping',async()=>{
  const f=await fixture();await f.service.command(f.dm.key,{type:'scene.adventure',metric:'grid'});await f.start();
  await f.route([p(325,625),p(425,525)],{mode:'swim'});
  const token=await f.read();assert.deepEqual([token.x,token.y,token.mobility.spent],[375,575,30]);assert.deepEqual(token.motion.points,[p(225,525),p(325,625),p(375,575)]);
});

// Break: the captured start is checked outside the queue, or idempotent retries are rejected as stale.
test('queued competing plans validate authoritative starts while request-ID retries stay idempotent',async()=>{
  const f=await fixture(),command={type:'token.move',id:f.id,points:[p(225,525),p(325,525)],expectedStart:p(225,525),expectedSpatialRevision:0,requestId:'route-accepted-001'};
  const results=await Promise.allSettled([f.service.command(f.key,command),f.service.command(f.key,{...command,requestId:'route-competing-002',points:[p(225,525),p(425,525)]})]);
  assert.equal(results[0].status,'fulfilled');assert.equal(results[1].status,'rejected');assert.equal(results[1].reason.status,409);
  const before=await f.storage.get('room');await f.service.command(f.key,command);assert.deepEqual(await f.storage.get('room'),before);assert.equal((await f.read()).x,325);
});

// Break: a freshly removed passage capability or move-blocking effect is ignored on resumption.
for(const change of ['Ethereal removed','Snared applied'])test('resolved trap effects remain committed when '+change+' blocks the remaining route',async()=>{
  const f=await fixture();await f.service.command(f.dm.key,{type:'token.condition',id:f.id,condition:{id:'ethereal'}});await f.wall({x:500,y:400},{x:500,y:700});await f.trap(375,525);
  await f.route([p(625,525)]);const paused=await f.read();
  await f.service.command(f.dm.key,change==='Ethereal removed'?{type:'token.condition',id:f.id,condition:{id:'ethereal'},action:'clear'}:{type:'token.condition',id:f.id,condition:{id:'snared'}});
  await f.service.command(f.dm.key,{type:'event.resolve',id:paused.pendingMove.eventId,resolution:'apply'});
  const token=await f.read();assert.equal(token.x,paused.x);assert.equal(token.hp,97);assert.equal(token.pendingMove,null);assert.equal((await f.service.read()).scene.events.find(e=>e.id===paused.pendingMove.eventId).status,'resolved');
});

// Break: the server-only ignored-trigger list reveals hidden trap identities to its token owner.
test('an owner may inspect their visible planned route without receiving hidden trap identities',async()=>{
  const f=await fixture();await f.trap(375,525);const trapId=(await f.service.read()).scene.traps[0].id;
  await f.route([p(625,525)]);const view=await f.service.view(f.key),token=view.scene.tokens.find(t=>t.id===f.id);
  assert.deepEqual(token.pendingMove.points,[p(325,525),p(625,525)]);assert.equal(token.pendingMove.ignored,undefined);assert(!JSON.stringify(view).includes(trapId));
  assert.deepEqual((await f.read()).pendingMove.ignored,[trapId]);
  await f.service.command(f.dm.key,{type:'event.resolve',id:token.pendingMove.eventId,resolution:'apply'});assert.equal((await f.read()).x,625);
});

// Break: collapsing a no-op route skips the requested mode's target-height validation.
for(const shape of ['empty','start-only'])test(shape+' planned route cannot become Walking at an unchanged flying height',async()=>{
  const f=await fixture();await f.service.command(f.key,{type:'token.travel',id:f.id,mode:'fly',z:10});
  const before=await f.storage.get('room'),token=await f.read();assert.deepEqual([token.mobility.mode,token.mobility.z,token.mobility.spent],['fly',10,10]);
  await assert.rejects(f.route(shape==='empty'?[]:[p(token.x,token.y,10)],{mode:'walk'}),{status:400});
  assert.deepEqual(await f.storage.get('room'),before);
});

// Break: validating the original flying height for every route also rejects a legitimate paid descent.
test('stationary current-mode routes preserve flight while exact altitude changes and descent pay their distance',async()=>{
  const f=await fixture();await f.service.command(f.key,{type:'token.travel',id:f.id,mode:'fly',z:10});
  for(const points of [[],[p(225,525,10)]]){
    await f.route(points,{mode:'fly'});const token=await f.read();assert.deepEqual([token.x,token.y,token.mobility.mode,token.mobility.z,token.mobility.spent],[225,525,'fly',10,10]);
  }
  await f.route([p(225,525,20)],{mode:'fly'});let token=await f.read();assert.deepEqual([token.x,token.y,token.mobility.mode,token.mobility.z,token.mobility.spent],[225,525,'fly',20,20]);
  await f.route([p(225,525,0)],{mode:'walk'});token=await f.read();assert.deepEqual([token.x,token.y,token.mobility.mode,token.mobility.z,token.mobility.spent],[225,525,'walk',0,40]);
  assert.deepEqual(token.motion.points,[p(225,525,20),p(225,525,0)]);
});
