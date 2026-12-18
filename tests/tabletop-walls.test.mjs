import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

const segment=(ax=100,ay=100,bx=200,by=100)=>({a:{x:ax,y:ay},b:{x:bx,y:by}});
async function fixture(){
  const storage=new MemoryStore(),service=new RoomService(storage);
  const dm=await service.create('0123456789abcdef','Synthetic walls','DM');
  const guestKey='a'.repeat(64);await service.join(guestKey,'Scout');
  return {storage,service,key:dm.key,guestKey};
}
const add=(service,key,segments=[segment()])=>service.command(key,{type:'walls.add',segments});

test('cutting a wall atomically retains its two collinear remainders and source group with server identities',async()=>{
  const {service,key}=await fixture(),added=await add(service,key,[segment(100,100,300,300)]),wall=added.scene.walls[0];
  const cut=await service.command(key,{type:'wall.cut',id:wall.id,from:.25,to:.75,expectedSpatialRevision:1});
  assert.equal(cut.scene.spatialRevision,2);assert.equal(cut.scene.walls.length,2);
  assert.deepEqual(cut.scene.walls.map(row=>({a:row.a,b:row.b})),[segment(100,100,150,150),segment(250,250,300,300)]);
  assert.equal(cut.scene.walls[0].id,wall.id);assert.notEqual(cut.scene.walls[1].id,wall.id);assert.ok(cut.scene.walls.every(row=>row.groupId===wall.groupId));
  const end=await service.command(key,{type:'wall.cut',id:wall.id,from:0,to:.5,expectedSpatialRevision:2});
  assert.deepEqual({a:end.scene.walls[0].a,b:end.scene.walls[0].b},segment(125,125,150,150));
  const gone=await service.command(key,{type:'wall.cut',id:wall.id,from:0,to:1,expectedSpatialRevision:3});assert.equal(gone.scene.walls.length,1);
});

test('wall cuts reject player authority, stale or malformed gaps and forged fields without storage changes',async()=>{
  const {storage,service,key,guestKey}=await fixture(),added=await add(service,key),wall=added.scene.walls[0],before=await storage.get('room');
  const command={type:'wall.cut',id:wall.id,from:.25,to:.75,expectedSpatialRevision:1};
  await assert.rejects(service.command(guestKey,command),{status:403});
  for(const change of [{from:-.1},{to:1.1},{from:.75,to:.25},{from:.5,to:.5},{from:'0.25'},{to:Infinity},{id:'missing'},{id:wall.id,authorId:'forged'},{from:undefined}]){
    await assert.rejects(service.command(key,{...command,...change}));assert.deepEqual(await storage.get('room'),before);
  }
  for(const expectedSpatialRevision of [undefined,0])await assert.rejects(service.command(key,{...command,expectedSpatialRevision}),{status:409});
  assert.deepEqual(await storage.get('room'),before);
});

test('a split respects the 512-wall cap while an end cut and entire short-edge removal remain possible',async()=>{
  const {storage,service,key}=await fixture();let view;
  for(let i=0;i<16;i++)view=await add(service,key,Array.from({length:32},()=>segment()));
  const wall=view.scene.walls[0],before=await storage.get('room');
  await assert.rejects(service.command(key,{type:'wall.cut',id:wall.id,from:.25,to:.75,expectedSpatialRevision:16}),{status:400});assert.deepEqual(await storage.get('room'),before);
  const end=await service.command(key,{type:'wall.cut',id:wall.id,from:0,to:.5,expectedSpatialRevision:16});assert.equal(end.scene.walls.length,512);assert.equal(end.scene.spatialRevision,17);
  const removed=await service.command(key,{type:'wall.cut',id:wall.id,from:0,to:1,expectedSpatialRevision:17});assert.equal(removed.scene.walls.length,511);
});

// Break: allowing player wall commands or partially persisting a rejected command changes shared geometry.
test('only the DM can add, update or delete walls, with no rejected mutation',async()=>{
  const {storage,service,key,guestKey}=await fixture();
  const added=await add(service,key),wall=added.scene.walls[0],before=await storage.get('room');
  for(const command of [
    {type:'walls.add',segments:[segment()]},
    {type:'wall.update',id:wall.id,...segment(120,100,200,100),expectedSpatialRevision:added.scene.spatialRevision},
    {type:'wall.delete',id:wall.id,expectedSpatialRevision:added.scene.spatialRevision}
  ]){
    await assert.rejects(service.command(guestKey,command),{status:403});
    assert.deepEqual(await storage.get('room'),before);
  }
});

// Break: trusting client IDs, losing wall identity on edits, or using room revisions for geometry invalidation.
test('a draw batch assigns server identities and edits use semantic stale-write guards',async()=>{
  const {storage,service,key}=await fixture();
  assert.equal((await service.read()).scene.spatialRevision,0);
  const added=await add(service,key,[{...segment(),id:'forged',groupId:'forged'},segment(200,100,200,200)]);
  assert.equal(added.scene.spatialRevision,1);
  const [first,second]=added.scene.walls;
  assert.notEqual(first.id,'forged');assert.notEqual(first.groupId,'forged');
  assert.notEqual(first.id,second.id);assert.equal(first.groupId,second.groupId);
  await service.command(key,{type:'chat.send',text:'Ordinary room change'});
  const updated=await service.command(key,{type:'wall.update',id:first.id,...segment(100,120,200,120),expectedSpatialRevision:1});
  assert.equal(updated.scene.spatialRevision,2);
  assert.deepEqual(updated.scene.walls[0],{id:first.id,groupId:first.groupId,...segment(100,120,200,120)});
  const before=await storage.get('room');
  for(const command of [
    {type:'wall.update',id:first.id,...segment(),expectedSpatialRevision:1},
    {type:'wall.delete',id:second.id,expectedSpatialRevision:1},
    {type:'wall.delete',id:second.id}
  ])await assert.rejects(service.command(key,command),{status:409});
  assert.deepEqual(await storage.get('room'),before);
  const unchanged=await service.command(key,{type:'wall.update',id:first.id,...segment(100,120,200,120),expectedSpatialRevision:2});
  assert.equal(unchanged.scene.spatialRevision,2,'A no-op endpoint edit does not invalidate geometry.');
  const removed=await service.command(key,{type:'wall.delete',id:second.id,expectedSpatialRevision:2});
  assert.equal(removed.scene.spatialRevision,3);assert.deepEqual(removed.scene.walls,[updated.scene.walls[0]]);
});

// Break: validating one segment at a time would persist a valid prefix of an invalid draw batch.
test('malformed, zero-length, out-of-map and oversized draw batches fail atomically',async()=>{
  const {storage,service,key}=await fixture(),before=await storage.get('room');
  const invalid=[null,[],[null],[segment(100,100,100,100)],[segment(-1,0,10,10)],
    [segment(0,0,1601,10)],[segment(0,0,10,1001)],[segment(NaN,0,10,10)],
    [{a:{x:'10',y:0},b:{x:10,y:10}}],Array.from({length:33},()=>segment()),[segment(),segment(0,0,Infinity,10)]];
  for(const segments of invalid){
    await assert.rejects(add(service,key,segments),{status:400});
    assert.deepEqual(await storage.get('room'),before);
  }
  const accepted=await add(service,key,[segment(0,0,1600,1000)]);
  assert.deepEqual(accepted.scene.walls[0].a,{x:0,y:0});
  assert.deepEqual(accepted.scene.walls[0].b,{x:1600,y:1000});
});

// Break: accepting a 513th wall or an invalid update changes persisted geometry beyond supported limits.
test('the 512-segment scene limit and update validation are atomic',async()=>{
  const {storage,service,key}=await fixture();
  let view;for(let i=0;i<16;i++)view=await add(service,key,Array.from({length:32},()=>segment()));
  assert.equal(view.scene.walls.length,512);assert.equal(view.scene.spatialRevision,16);
  const before=await storage.get('room'),wall=view.scene.walls[0];
  await assert.rejects(add(service,key),{status:400});
  await assert.rejects(service.command(key,{type:'wall.update',id:wall.id,...segment(0,0,0,0),expectedSpatialRevision:16}),{status:400});
  await assert.rejects(service.command(key,{type:'wall.delete',id:'missing',expectedSpatialRevision:16}),{status:404});
  assert.deepEqual(await storage.get('room'),before);
});

// Break: read/default normalization losing walls or import trusting an old/forged cache revision.
test('read and backup roundtrips preserve geometry while each import obtains a fresh current revision',async()=>{
  const {storage,service,key}=await fixture();
  const added=await add(service,key,[segment(),segment(200,100,200,200)]);
  const reopened=await new RoomService(storage).view(key);
  assert.deepEqual(reopened.scene.walls,added.scene.walls);assert.equal(reopened.scene.spatialRevision,1);
  const backup=await service.exportCampaign(key);
  backup.scene.spatialRevision=Number.MAX_SAFE_INTEGER;
  const restored=await service.importCampaign(key,backup);
  assert.deepEqual(restored.scene.walls,added.scene.walls);assert.equal(restored.scene.spatialRevision,2);
  const again=await service.importCampaign(key,{...backup,scene:{...backup.scene,spatialRevision:'untrusted'}});
  assert.equal(again.scene.spatialRevision,3);
  const before=await storage.get('room');
  for(const walls of [[{id:'bad',...segment(-1,0,10,10)}],
    [{id:'same',...segment()},{id:'same',...segment(200,100,200,200)}],
    Array.from({length:513},(_,i)=>({id:String(i),...segment()})),null]){
    await assert.rejects(service.importCampaign(key,{...backup,scene:{...backup.scene,walls}}),{status:400});
    assert.deepEqual(await storage.get('room'),before);
  }
});

test('import rejects invalid wall identities atomically and bounds the retained maximum-wall geometry key',async t=>{
  const {storage,service,key}=await fixture(),backup=await service.exportCampaign(key),before=await storage.get('room');
  for(const field of ['id','groupId'])for(const identity of ['x'.repeat(37),'quote"','bad\\escape','é','']){
    const walls=[{id:'valid',groupId:'group',...segment(),[field]:identity}];
    await assert.rejects(service.importCampaign(key,{...backup,scene:{...backup.scene,walls}}),{status:400});
    assert.deepEqual(await storage.get('room'),before);
  }
  const walls=Array.from({length:512},(_,i)=>({id:String(i).padStart(36,'a'),groupId:'b'.repeat(36),
    ...segment(1.2345678901234567e-100,1.2345678901234567e-99,1.2345678901234567e-98,1.2345678901234567e-97)}));
  const imported=await service.importCampaign(key,{...backup,scene:{...backup.scene,walls}});
  assert.deepEqual(imported.scene.walls,walls);service.spatialIndex((await service.read()).scene);
  assert.ok(service.geometry.key.length*2<=1024+512*walls.length,'Admitted semantic key must fit the conservative geometry payload reservation.');
  t.diagnostic(`512-wall retained semantic key: ${service.geometry.key.length*2} bytes; geometry reservation: ${1024+512*walls.length} bytes.`);
  assert.deepEqual((await service.exportCampaign(key)).scene.walls,walls);
});

// Break: ordinary room mutations rebuild a semantic key or scale changes leave cached distance/geometry stale.
test('grid and scale changes retain pixel walls and invalidate only semantic spatial inputs',async()=>{
  const {service,key}=await fixture();
  const added=await add(service,key),walls=added.scene.walls;
  for(const command of [{type:'scene.grid',showGrid:false,gridOpacity:.4},
    {type:'scene.grid',gridSize:50,distancePerSquare:5,distanceUnit:'ft'},
    {type:'chat.send',text:'No spatial change'}]){
    const view=await service.command(key,command);assert.equal(view.scene.spatialRevision,1);
  }
  let revision=1;
  for(const command of [{type:'scene.grid',gridSize:60},{type:'scene.grid',distancePerSquare:10},{type:'scene.grid',distanceUnit:'m'}]){
    const view=await service.command(key,command);assert.equal(view.scene.spatialRevision,++revision);
    assert.deepEqual(view.scene.walls,walls);
  }
});

// Break: replacing a map keeps geometry anchored to the wrong image, or wall edits clear pending events.
test('wall edits leave pending movement intact and map replacement clears old geometry',async()=>{
  const {service,key,guestKey}=await fixture();
  await service.command(key,{type:'fog.all',reveal:true});
  const guest=await service.view(guestKey),token=guest.scene.tokens.find(row=>row.ownerId===guest.self.id);
  await service.command(key,{type:'trap.save',trap:{shape:'circle',x:425,y:525,size:2.5,unit:'ft',
    action:{type:'message',text:'Synthetic wall interruption'},hidden:true}});
  await service.command(guestKey,{type:'token.move',id:token.id,x:625,y:525});
  const before=(await service.read()).scene;
  assert.ok(before.tokens.find(row=>row.id===token.id).pendingMove);
  assert.ok(before.events.some(event=>event.status==='pending'));
  const added=await add(service,key,[segment(),segment(200,100,200,200)]),[first,second]=added.scene.walls;
  await service.command(key,{type:'wall.update',id:first.id,...segment(100,120,200,120),expectedSpatialRevision:1});
  await service.command(key,{type:'wall.delete',id:second.id,expectedSpatialRevision:2});
  const edited=(await service.read()).scene;
  assert.deepEqual(edited.events,before.events);
  assert.deepEqual(edited.tokens.find(row=>row.id===token.id).pendingMove,before.tokens.find(row=>row.id===token.id).pendingMove);
  assert.equal(edited.walls.length,1);
  const replaced=await service.uploadMap(key,{dataUrl:'data:image/png;base64,YQ==',width:800,height:600});
  assert.deepEqual(replaced.scene.walls,[]);assert.equal(replaced.scene.spatialRevision,4);
  assert.equal(replaced.scene.tokens.find(row=>row.id===token.id).pendingMove,null);
});
