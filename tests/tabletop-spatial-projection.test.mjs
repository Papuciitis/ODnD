import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {normalizeSpatialProfile} from '../tabletop/web/spatial-sources.mjs';

const feet=value=>({mode:'feet',feet:value});
const profile=fields=>normalizeSpatialProfile(fields);
const sense=(kind,range,extra={})=>({kind,range:feet(range),...extra});
const torch=(extra={})=>({id:'private-lamp-record',activationId:'private-lamp-activation',kind:'light',range:feet(20),
  operation:'grant',activation:'manual',sourceName:'Controlled inventory lamp',sourceType:'inventory',
  binding:{id:'private-inventory-row',entryId:'private-item-entry'},revealsTerrain:false,...extra});
const body=(view,id)=>view.scene.tokens.find(row=>row.id===id);
const ids=view=>new Set(view.scene.tokens.map(row=>row.id));
const point=(x,y)=>({x,y,z:0});

test('only GM-marked auras produce violet outlines in range, never live tokens, tracks or identities',async()=>{
  const h=await fixture();await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  const target=await add(h,'Secret caster',425,225);
  const edit=(key,id,fields)=>h.service.command(key,{type:'token.update',id,...fields});
  await assert.rejects(edit(h.aKey,h.aToken,{grantedSenses:{aurasight:30}}),{status:403});
  await assert.rejects(edit(h.aKey,h.aToken,{senseTraits:{aura:true}}),{status:403});
  await assert.rejects(edit(h.dmKey,target,{senseTraits:{aura:'true'}}));
  await assert.rejects(edit(h.dmKey,target,{grantedSenses:{bogus:40}}));
  await edit(h.dmKey,h.aToken,{grantedSenses:{aurasight:30}});
  const check=async seen=>{
    const a=await h.service.view(h.aKey);
    assert.deepEqual(a.scene.perception?.outlines || [],seen?[{x:425,y:225,kind:'aurasight',radius:17.5}]:[]);
    assert.equal(JSON.stringify(a).includes('Secret caster'),false);assert.equal(ids(a).has(target),false);
    assert.ok(!body(a,h.aToken).senseTraits);assert.equal(a.scene.vision.senses.length,0);
    assert.ok(!(await h.service.view(h.bKey)).scene.perception?.outlines?.length);
  };
  await check(false);await edit(h.dmKey,target,{senseTraits:{aura:true}});await check(true);
  await edit(h.dmKey,target,{hidden:true});await check(false);await edit(h.dmKey,target,{hidden:false});
  await h.service.command(h.dmKey,{type:'walls.add',segments:[{a:{x:350,y:0},b:{x:350,y:600}}]});await check(false);
  const backup=await h.service.exportCampaign(h.dmKey);
  assert.equal(backup.scene.tokens.find(t=>t.id===target).senseTraits.aura,true);
});

test('scent reports no count, coordinates or ID, and nonliving targets do not qualify until overridden',async()=>{
  const h=await fixture();await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  const target=await add(h,'Private revenant',325,225,{movementProfile:{traits:{creatureType:'Medium undead'}}});
  await h.service.command(h.dmKey,{type:'token.update',id:h.aToken,grantedSenses:{lifesight:20,heatvision:20,scent:20}});
  const cue=async()=>(await h.service.view(h.aKey)).scene.perception;
  assert.ok(!(await cue())?.outlines?.length);assert.ok(!(await cue())?.nearby?.length);
  await h.service.command(h.dmKey,{type:'token.update',id:target,senseTraits:{scented:true}});
  assert.deepEqual((await cue()).nearby,['scent']);assert.deepEqual((await cue()).outlines,[]);
  await h.service.command(h.dmKey,{type:'token.update',id:target,senseTraits:{living:true}});
  assert.deepEqual((await cue()).outlines,[{kind:'lifesight',x:325,y:225}]);
});

test('new equipped Torch lights automatically, stays out on refresh after extinguish and lights on re-equip',async()=>{
  const h=await fixture(),lamp=torch({sourceName:'Torch',binding:{id:'gear1',entryId:'["items","light arms","Torch"]'}});
  const equip=()=>setProfile(h,h.aKey,h.aToken,profile({lightSources:[lamp]}));
  await equip();
  const lit=async()=>body(await h.service.view(h.aKey),h.aToken);
  assert.deepEqual((await lit()).activeSpatialSources,[lamp.activationId]);
  await h.service.command(h.aKey,{type:'spatial.activate',id:h.aToken,activationId:lamp.activationId,active:false,expectedSpatialProfileRevision:(await lit()).spatialProfileRevision});
  await equip();assert.deepEqual((await lit()).activeSpatialSources,[]);
  await setProfile(h,h.aKey,h.aToken,profile({}));await equip();assert.deepEqual((await lit()).activeSpatialSources,[lamp.activationId]);
  assert.equal((await h.service.view(h.bKey)).scene.vision.lights.length,1);
});

async function fixture({wall=false,third=false}={}){
  const storage=new MemoryStore(),service=new RoomService(storage);
  const created=await service.create('0123456789abcdef','Controlled projection','GM');
  const createGeometry=service.geometry;
  const aKey='a'.repeat(64),bKey='b'.repeat(64),cKey='c'.repeat(64);
  const a=await service.join(aKey,'Observer A'),b=await service.join(bKey,'Observer B');
  const aId=a.self.id,bId=b.self.id,aToken=a.scene.tokens.find(row=>row.ownerId===aId).id,bToken=b.scene.tokens.find(row=>row.ownerId===bId).id;
  const h={storage,service,createGeometry,dmKey:created.key,aKey,bKey,aId,bId,aToken,bToken};
  if(third){const c=await service.join(cKey,'No controlled observer');h.cKey=cKey;h.cId=c.self.id;h.cToken=c.scene.tokens.find(row=>row.ownerId===c.self.id).id;}
  for(const token of (await service.view(h.dmKey)).scene.tokens)if(!token.ownerId)await service.command(h.dmKey,{type:'token.delete',id:token.id});
  await service.command(h.dmKey,{type:'fog.set',enabled:false});
  await move(h,h.aToken,225,225);await move(h,h.bToken,1175,225);
  if(third)await service.command(h.dmKey,{type:'token.delete',id:h.cToken});
  if(wall)await service.command(h.dmKey,{type:'walls.add',segments:[{a:{x:800,y:0},b:{x:800,y:1000}}]});
  return h;
}
const move=(h,id,x,y,extra={})=>h.service.command(h.dmKey,{type:'token.move',id,x,y,force:true,...extra});
async function add(h,name,x,y,extra={}){
  const before=ids(await h.service.view(h.dmKey));
  const view=await h.service.command(h.dmKey,{type:'token.add',token:{name,kind:'npc',x,y,...extra}});
  const token=view.scene.tokens.find(row=>!before.has(row.id));assert.ok(token,'The standard add command must create the controlled fixture token.');return token.id;
}
async function setProfile(h,key,id,value){
  const current=body(await h.service.view(key),id);assert.ok(current,'A current owner view must contain its fixture token.');
  await h.service.command(key,{type:'token.update',id,spatialProfile:value,expectedSpatialProfileRevision:current.spatialProfileRevision});
}
async function activate(h,key,id,activationId){
  const current=body(await h.service.view(key),id);
  await h.service.command(key,{type:'spatial.activate',id,activationId,active:true,expectedSpatialProfileRevision:current.spatialProfileRevision});
}
const condition=(h,id,name,action='add')=>h.service.command(h.dmKey,{type:'token.condition',id,action,condition:{id:name}});
function safeDTO(view){
  const dto=view.scene.vision;
  assert.ok(dto,'Every assembled recipient view must provide scene.vision.');
  assert.deepEqual(Object.keys(dto).sort(),['ambient','lights','observers','overview','senses']);
  for(const row of [...dto.observers,...dto.senses])assert.deepEqual(Object.keys(row).sort(),['radius','x','y']);
  for(const row of dto.lights){
    assert.deepEqual(Object.keys(row).sort(),Object.hasOwn(row,'bands')?['bands','id','radius','x','y']:['id','radius','x','y']);
    assert.equal(typeof row.id,'string');assert.ok(Number.isFinite(row.radius));
  }
  return dto;
}

// Break: public fog cells accidentally become shared party vision through an opaque wall.
test('assembled views keep A and B on their own wall side, GM overview separate and no-observer terrain restrictive',async()=>{
  const h=await fixture({wall:true,third:true}),left=await add(h,'Controlled left body',425,225),right=await add(h,'Controlled right body',1025,225);
  const a=await h.service.view(h.aKey),b=await h.service.view(h.bKey),dm=await h.service.view(h.dmKey),none=await h.service.view(h.cKey);
  assert.equal(ids(a).has(right),false,'A must not receive a body across the full opaque wall.');
  assert.equal(ids(a).has(left),true);assert.equal(ids(a).has(h.bToken),false);
  assert.equal(ids(b).has(left),false);assert.equal(ids(b).has(right),true);assert.equal(ids(b).has(h.aToken),false);
  assert.ok(ids(dm).has(left) && ids(dm).has(right));assert.equal(safeDTO(dm).overview,true);
  assert.deepEqual(safeDTO(none),{overview:false,ambient:'daylight',observers:[],senses:[],lights:[]});assert.deepEqual(none.scene.tokens,[]);
  await h.service.command(h.dmKey,{type:'fog.set',enabled:true});await h.service.command(h.dmKey,{type:'fog.all',reveal:false});
  const concealed=await h.service.view(h.aKey);
  assert.deepEqual([...ids(concealed)],[h.aToken],'Own nonhidden body presence must not reveal other bodies or terrain through manual fog.');
  assert.deepEqual(concealed.scene.fog.revealed,[]);assert.equal(safeDTO(concealed).overview,false);
});

// Break: profile stripping precedes visibility, world radii stay in feet, or carried proxies leak private bindings.
test('scene vision copies only safe world-pixel light geometry and preserves authored bands at the actual grid scale',async()=>{
  const h=await fixture(),lamp=torch();await move(h,h.bToken,425,225);
  await setProfile(h,h.aKey,h.aToken,profile({lightSources:[lamp]}));await activate(h,h.aKey,h.aToken,lamp.activationId);
  const owner=await h.service.view(h.aKey),other=await h.service.view(h.bKey),dm=await h.service.view(h.dmKey);
  assert.ok(body(other,h.aToken),'The privacy assertion needs a physically visible carrier body.');
  for(const view of [other,dm])for(const field of ['spatialProfile','spatialRangeOverrides','activeSpatialSources','spatialProfileRevision'])assert.equal(Object.hasOwn(body(view,h.aToken),field),false,field);
  assert.ok(body(owner,h.aToken).spatialProfile);
  const dto=safeDTO(other),emitter=dto.lights[0];assert.equal(dto.lights.length,1);
  assert.deepEqual({x:emitter.x,y:emitter.y,radius:emitter.radius},{x:225,y:225,radius:200});assert.equal(Object.hasOwn(emitter,'bands'),false,'Torch20 has no invented band.');
  for(const secret of [h.aToken,lamp.id,lamp.activationId,lamp.binding.id,lamp.binding.entryId,lamp.sourceName])assert.equal(JSON.stringify(dto).includes(secret),false,secret);
  assert.equal(safeDTO(await h.service.view(h.bKey)).lights[0].id,emitter.id,'An unchanged permitted carried proxy has stable opaque identity.');
  await setProfile(h,h.aKey,h.aToken,profile({lightSources:[torch({id:'private-tier-two',range:feet(40),bands:[{key:'bright',range:feet(20)},{key:'dim',range:feet(40)}]})]}));
  const tier=safeDTO(await h.service.view(h.bKey)).lights[0];assert.equal(tier.id,emitter.id);assert.equal(tier.radius,400);
  assert.deepEqual(tier.bands,[{key:'bright',radius:200},{key:'dim',radius:400}]);
  await h.service.command(h.dmKey,{type:'scene.grid',gridSize:60,distancePerSquare:10,distanceUnit:'m'});
  const metric=safeDTO(await h.service.view(h.bKey)).lights[0];
  assert.ok(Math.abs(metric.radius-40*60/10*.3048)<1e-8);assert.ok(Math.abs(metric.bands[0].radius-20*60/10*.3048)<1e-8);
});

// Break: disclosing an invisible light origin also discloses the carrier, or GM-hidden carriers illuminate players.
test('an invisible carrier exposes only a permitted opaque light proxy while a GM-hidden carrier emits nothing',async()=>{
  const h=await fixture(),lamp=torch();await move(h,h.bToken,425,225);
  await setProfile(h,h.aKey,h.aToken,profile({lightSources:[lamp]}));await activate(h,h.aKey,h.aToken,lamp.activationId);
  await condition(h,h.aToken,'invisible');
  const other=await h.service.view(h.bKey);assert.equal(ids(other).has(h.aToken),false,'An ordinary observer must not receive an invisible carrier body.');
  const proxy=safeDTO(other).lights;assert.equal(proxy.length,1);assert.equal(proxy[0].x,225);
  for(const secret of [h.aToken,lamp.id,lamp.activationId,lamp.binding.id])assert.equal(JSON.stringify(safeDTO(other)).includes(secret),false);
  await h.service.command(h.dmKey,{type:'token.update',id:h.aToken,hidden:true});
  assert.deepEqual(safeDTO(await h.service.view(h.bKey)).lights,[]);assert.deepEqual(safeDTO(await h.service.view(h.aKey)).lights,[]);
  assert.equal(ids(await h.service.view(h.aKey)).has(h.aToken),false,'GM-hidden ownership is not an observer or own-body exception.');
});

// Break: lighting is ignored, finite darkvision crosses a wall, or Blinded grants invented adjacent sight.
test('assembled darkness, finite darkvision, manual fog and Blinded use the current authorized visual domain',async()=>{
  const h=await fixture({wall:true}),near=await add(h,'Controlled near body',325,225),far=await add(h,'Controlled unlit body',625,225),across=await add(h,'Controlled across body',1025,225);
  await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  let a=await h.service.view(h.aKey);assert.equal(ids(a).has(near),false,'Unlit ordinary bodies must not be sent in darkness.');assert.equal(ids(a).has(h.aToken),true);
  await h.service.command(h.dmKey,{type:'light.add',x:225,y:225,range:20});a=await h.service.view(h.aKey);
  assert.equal(ids(a).has(near),true);assert.equal(ids(a).has(far),false);assert.equal(ids(a).has(across),false);
  await setProfile(h,h.aKey,h.aToken,profile({automaticSenses:[sense('darkvision',80)]}));a=await h.service.view(h.aKey);
  assert.equal(ids(a).has(far),true);assert.equal(ids(a).has(across),false);assert.deepEqual(safeDTO(a).senses,[{x:225,y:225,radius:800}]);
  await h.service.command(h.dmKey,{type:'fog.set',enabled:true});await h.service.command(h.dmKey,{type:'fog.all',reveal:false});
  a=await h.service.view(h.aKey);assert.equal(ids(a).has(near),false);assert.equal(ids(a).has(h.aToken),true);
  await h.service.command(h.dmKey,{type:'fog.set',enabled:false});await condition(h,h.aToken,'blinded');
  a=await h.service.view(h.aKey);assert.deepEqual(safeDTO(a).observers,[]);assert.deepEqual(safeDTO(a).senses,[]);assert.equal(ids(a).has(near),false);
});

// Break: nonvisual ranges turn into terrain, Deafened is ignored, or airborne targets count as grounded.
test('hearing and ground constrained nonvisual senses detect only eligible bodies without terrain origins',async()=>{
  const h=await fixture(),ground=await add(h,'Controlled grounded body',325,225),air=await add(h,'Controlled airborne body',325,325,{mobility:{mode:'fly',z:10},movementProfile:{speeds:{fly:30}}});
  await setProfile(h,h.aKey,h.aToken,profile({normalVision:false,automaticSenses:[sense('tremorsense',30,{constraints:{grounded:true}})]}));
  let a=await h.service.view(h.aKey);assert.equal(ids(a).has(ground),true);assert.equal(ids(a).has(air),false,'A grounded-only sense must not detect a flying target.');
  assert.deepEqual(safeDTO(a).observers,[]);assert.deepEqual(safeDTO(a).senses,[]);
  await condition(h,ground,'invisible');await setProfile(h,h.aKey,h.aToken,profile({normalVision:false,automaticSenses:[sense('blindsight',30,{constraints:{hearing:true}})]}));
  a=await h.service.view(h.aKey);assert.equal(ids(a).has(ground),true);assert.equal(ids(a).has(air),true);
  await condition(h,h.aToken,'deafened');a=await h.service.view(h.aKey);assert.equal(ids(a).has(ground),false);assert.equal(ids(a).has(air),false);
  assert.deepEqual(safeDTO(a).observers,[]);assert.deepEqual(safeDTO(a).senses,[]);
});

// Break: clearing private bindings at transfer silently restores unlimited ordinary daylight vision to a blind monster.
test('blind baseline remains restrictive after actual ownership transfer until the new owner supplies a valid profile',async()=>{
  const h=await fixture();await h.service.command(h.dmKey,{type:'token.delete',id:h.aToken});
  const blind=await add(h,'Controlled blind monster',225,225,{kind:'monster',spatialProfile:profile({normalVision:false,automaticSenses:[sense('blindsight',10,{constraints:{hearing:true}})]})});
  const far=await add(h,'Controlled far transfer body',625,225);
  await h.service.command(h.dmKey,{type:'token.update',id:blind,ownerId:h.aId});
  let a=await h.service.view(h.aKey);assert.equal(body(a,blind).normalVision,false);assert.deepEqual(body(a,blind).activeSpatialSources,[]);
  assert.equal(ids(a).has(far),false,'Removing private source bindings must not broaden a false normal-vision baseline.');
  assert.deepEqual(safeDTO(a).observers,[]);assert.deepEqual(safeDTO(a).senses,[]);
  await setProfile(h,h.aKey,blind,profile({normalVision:true}));a=await h.service.view(h.aKey);assert.equal(ids(a).has(far),true);assert.equal(safeDTO(a).observers.length,1);
});

// Break: token filtering is correct but combat/events/log/areas or an entering body's old route expose the unseen wall side.
test('actual events, combat, logs, point areas and entering motion obey the same recipient visibility',async()=>{
  const h=await fixture({wall:true});
  await h.service.command(h.dmKey,{type:'template.add',template:{shape:'circle',x:1175,y:725,size:5,unit:'ft'}});
  await h.service.command(h.dmKey,{type:'trap.save',trap:{name:'Controlled far public hazard',shape:'circle',x:1175,y:725,size:5,unit:'ft',hidden:false,action:{type:'message',text:'Far point'}}});
  await h.service.command(h.dmKey,{type:'trap.save',trap:{name:'Controlled far pending hazard',shape:'circle',x:1325,y:225,size:2.5,unit:'ft',hidden:true,revealOnTrigger:false,action:{type:'message',text:'Far private event'}}});
  await h.service.command(h.dmKey,{type:'token.move',id:h.bToken,x:1425,y:225});
  await h.service.command(h.bKey,{type:'combat.roll',id:h.bToken,modifier:0});
  const entering=await add(h,'Controlled entering body',1125,425,{conditions:[{id:'ethereal'}]});
  const trapped=await h.service.command(h.dmKey,{type:'trap.save',trap:{name:'Controlled private entry hazard',shape:'circle',x:625,y:425,size:2.5,unit:'ft',hidden:true,revealOnTrigger:false,action:{type:'message',text:'Entry private event'}}});
  const privateTrap=trapped.scene.traps.find(row=>row.name==='Controlled private entry hazard').id;
  const dm=await h.service.command(h.dmKey,{type:'token.move',id:entering,x:525,y:425});
  const rawBody=body(dm,entering);assert.ok(rawBody.x<800 && rawBody.pendingMove && rawBody.motion,'The standard ethereal move must enter sight and stop at its real trap.');assert.equal(rawBody.motion.from.x,1125);
  const a=await h.service.view(h.aKey);assert.equal(ids(a).has(h.bToken),false,'Unseen token identity must not enter the assembled body list.');
  assert.equal(a.scene.combat.order.includes(h.bToken),false);assert.equal(a.scene.combat.activeId===h.bToken,false);
  assert.equal(a.scene.events.some(row=>row.tokenId===h.bToken),false);assert.equal(a.log.some(row=>row.tokenId===h.bToken),false);
  assert.deepEqual(a.scene.templates,[]);assert.equal(a.scene.traps.some(row=>row.x>800),false);
  const visible=body(a,entering);assert.ok(visible);assert.equal(visible.motion,null,'An entering body must not expose its unseen origin or accepted path.');
  assert.equal(visible.pendingMove.paused,true);for(const field of ['destination','points','ignored'])assert.equal(Object.hasOwn(visible.pendingMove,field),false);
  assert.equal(JSON.stringify(a).includes(privateTrap),false);assert.equal(JSON.stringify(a).includes('Controlled private entry hazard'),false);
  assert.equal(JSON.stringify(a).includes(h.bToken),false,'No indirect event/log/combat identity may reintroduce the unseen token.');
  await assert.rejects(h.service.command(h.aKey,{type:'token.move',id:h.bToken,x:1125,y:225}),{status:403});
});

// Break: a visible public area reintroduces an absent source body or private binding through its trap metadata.
test('visible nonowner traps omit withheld source references while GM, owner-known and visible-source controls retain them',async()=>{
  const h=await fixture(),hidden=await add(h,'Controlled hidden trap source',425,225,{hidden:true});
  const fields={name:'Public controlled area',shape:'circle',x:325,y:225,size:5,unit:'ft',hidden:false,tokenId:hidden,
    sourceId:'PRIVATE-SOURCE-CANARY',sourceName:'PRIVATE-SOURCE-NAME',action:{type:'message',text:'Public area description'}};
  const saved=await h.service.command(h.dmKey,{type:'trap.save',trap:fields}),trap=saved.scene.traps[0];
  const a=await h.service.view(h.aKey),area=a.scene.traps.find(row=>row.id===trap.id);assert.ok(area,'The public area remains visible and usable.');
  assert.equal(area.name,fields.name);assert.equal(area.action.text,fields.action.text);
  for(const secret of [hidden,fields.sourceId,fields.sourceName])assert.equal(JSON.stringify(a).includes(secret),false,'The full nonowner view must omit withheld source metadata.');
  const dm=await h.service.view(h.dmKey);for(const field of ['tokenId','sourceId','sourceName'])assert.equal(dm.scene.traps[0][field],fields[field]);
  await h.service.command(h.dmKey,{type:'token.update',id:hidden,hidden:false});
  const visible=(await h.service.view(h.aKey)).scene.traps.find(row=>row.id===trap.id);for(const field of ['tokenId','sourceId','sourceName'])assert.equal(visible[field],fields[field],'A legitimately visible source retains its existing public relationship.');
  const ownFields={...fields,id:undefined,tokenId:h.aToken,name:'Owner-known controlled area'};
  const own=await h.service.command(h.aKey,{type:'trap.save',trap:ownFields}),ownTrap=own.scene.traps.find(row=>row.name===ownFields.name);assert.ok(ownTrap);
  await h.service.command(h.dmKey,{type:'token.update',id:h.aToken,hidden:true});
  const ownerKnown=(await h.service.view(h.aKey)).scene.traps.find(row=>row.id===ownTrap.id);assert.ok(ownerKnown,'Explicit owner-known data remains available without revealing a hidden body.');
  for(const field of ['tokenId','sourceId','sourceName'])assert.equal(ownerKnown[field],ownFields[field]);
});

// Break: one fog Set per visible token consumes CPU even for idle snapshots, instead of one lazy per-read membership.
test('fog membership is lazy and shared across actual multiple motions and an owned pending route in one projection',async()=>{
  const storage=new MemoryStore(),service=new RoomService(storage),created=await service.create('0123456789abcdef','Controlled fog allocation','GM'),key='f'.repeat(64);
  const player=await service.join(key,'Controlled route owner'),actor={id:player.self.id,role:'player'},own=player.scene.tokens.find(row=>row.ownerId===actor.id).id;
  await service.command(created.key,{type:'fog.all',reveal:true});
  function measured(room,who=actor){
    const NativeSet=globalThis.Set;let allocations=0;
    globalThis.Set=class extends NativeSet {constructor(iterable){super(iterable);if(iterable===room.scene.fog.revealed)allocations++;}};
    try{return {view:service.project(room,who),get allocations(){return allocations;}};}finally{globalThis.Set=NativeSet;}
  }
  let room=await service.read();assert.ok(room.scene.tokens.every(row=>!row.motion && !row.pendingMove));
  assert.equal(measured(room).allocations,0,'An idle player projection must allocate no route fog membership.');
  const npc=room.scene.tokens.find(row=>!row.hidden && !row.ownerId);
  await service.command(created.key,{type:'token.move',id:npc.id,x:425,y:525});
  for(let i=0;i<8;i++){
    const added=await service.command(created.key,{type:'token.add',token:{name:'Controlled allocation mover '+i,x:225+i*50,y:725}}),mover=added.scene.tokens.at(-1);
    await service.command(created.key,{type:'token.move',id:mover.id,x:mover.x,y:775});
  }
  await service.command(key,{type:'token.move',id:own,x:325,y:525});
  await service.command(created.key,{type:'trap.save',trap:{shape:'circle',x:625,y:525,size:2.5,unit:'ft',hidden:true,revealOnTrigger:false,action:{type:'message',text:'Controlled pending route'}}});
  await service.command(key,{type:'token.move',id:own,x:825,y:525});room=await service.read();
  assert.ok(room.scene.tokens.filter(row=>row.motion).length>=10);assert.ok(room.scene.tokens.find(row=>row.id===own).pendingMove);
  const expected=service.project(room,actor),actual=measured(room);assert.equal(actual.allocations,1,'All real motion and continuation checks in one view share one lazy fog Set.');assert.deepEqual(actual.view,expected);
  const projected=body(actual.view,own);assert.ok(projected.motion);assert.ok(projected.pendingMove.points);assert.equal(projected.pendingMove.destination.x,825);
  assert.equal(measured(room,{id:'dm',role:'dm'}).allocations,0);
  room=structuredClone(room);room.scene.fog.enabled=false;assert.equal(measured(room).allocations,0,'Fog-disabled paths need no membership allocation.');
  room.scene.fog.enabled=true;room.scene.fog.revealed=[];const concealed=measured(room).view;
  assert.equal(body(concealed,own).motion,null);assert.equal(body(concealed,own).pendingMove.paused,true);assert.equal(body(concealed,own).pendingMove.points,undefined);
});

// Break: projection creates a cache per read, backups serialize the DTO, or HP/chat rebuild the immutable index.
test('RoomService owns one bounded visibility cache and reuses geometry and warm physical answers without persistence',async()=>{
  const h=await fixture({wall:true});await add(h,'Controlled same-side memo target',425,225);
  assert.equal(h.createGeometry,undefined,'Creating a GM overview must not eagerly build geometry.');
  const priorGeometry=h.service.geometry,stored=await h.storage.get('room');await h.service.view(h.dmKey);assert.equal(h.service.geometry,priorGeometry,'GM setup/overview must not rebuild the geometry used by an earlier player join.');
  await h.service.view(h.aKey);const cache=h.service.visibilityCache,index=h.service.geometry?.index;
  assert.ok(cache && typeof cache.stats==='function' && typeof cache.metrics==='function','RoomService must inject its owned visibilityCache into assembled projection.');assert.ok(index);
  const cold=cache.stats();assert.ok(cold.misses>0,'The initial recipient projection must perform actual physical LOS work.');
  for(let i=0;i<4;i++)await h.service.view(h.aKey);
  const warm=cache.stats();assert.equal(warm.misses,cold.misses);assert.ok(warm.hits>cold.hits);
  assert.deepEqual(await h.storage.get('room'),stored,'Read-only projections must not advance revision/savedAt or persist caches and vision DTOs.');
  let current=body(await h.service.view(h.aKey),h.aToken);
  await h.service.command(h.aKey,{type:'token.update',id:h.aToken,hp:Math.max(0,current.hp-1),expectedResourceRevision:current.resourceRevision});
  await h.service.command(h.aKey,{type:'chat.send',text:'Controlled nonspatial cache update'});
  await h.service.view(h.aKey);assert.equal(h.service.visibilityCache,cache);assert.equal(h.service.geometry.index,index);assert.equal(cache.stats().misses,cold.misses);
  const metrics=cache.metrics();assert.ok(metrics.totalBytes<=8*1024*1024);assert.ok(metrics.entries<=metrics.maxEntries);assert.ok(metrics.byType.physical>0);
  const backup=await h.service.exportCampaign(h.dmKey);assert.equal(Object.hasOwn(backup.scene,'vision'),false);
  const persisted=await h.storage.get('room');assert.equal(Object.hasOwn(persisted.scene,'vision'),false);assert.equal(Object.hasOwn(persisted,'visibilityCache'),false);assert.equal(Object.hasOwn(persisted,'geometry'),false);
});

// Break: A's manually concealed owned emitter warms a final illumination answer that B reuses, or ambient changes stay stale.
test('assembled A/B emitter sets stay separate in both cache orders and across daylight-darkness changes',async()=>{
  const h=await fixture(),lamp=torch();await move(h,h.bToken,425,225);const target=await add(h,'Controlled shared point target',325,225);
  await setProfile(h,h.aKey,h.aToken,profile({lightSources:[lamp]}));await activate(h,h.aKey,h.aToken,lamp.activationId);
  await h.service.command(h.dmKey,{type:'fog.set',enabled:true});await h.service.command(h.dmKey,{type:'fog.all',reveal:true});
  await h.service.command(h.dmKey,{type:'fog.paint',cells:[4*32+4],reveal:false});await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  for(const order of [[h.aKey,h.bKey],[h.bKey,h.aKey]]){
    const views=new Map();for(const key of order)views.set(key,await h.service.view(key));
    assert.equal(ids(views.get(h.aKey)).has(target),true);assert.equal(ids(views.get(h.bKey)).has(target),false,'B must not inherit illumination from A-only concealed carried light.');
    assert.equal(safeDTO(views.get(h.aKey)).lights.length,1);assert.deepEqual(safeDTO(views.get(h.bKey)).lights,[]);
  }
  const cache=h.service.visibilityCache;
  await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'daylight'});assert.equal(ids(await h.service.view(h.bKey)).has(target),true);
  await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});assert.equal(ids(await h.service.view(h.bKey)).has(target),false);
  assert.equal(h.service.visibilityCache,cache,'Ambient invalidation must retain the bounded service-owned physical memo.');
});

// Break: visibility at both motion endpoints incorrectly proves the unlit middle of an accepted segment.
test('lit motion endpoints do not expose an unlit middle route in darkness',async()=>{
  const h=await fixture(),target=await add(h,'Controlled crossing body',225,425);
  await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  for(const x of [225,625])await h.service.command(h.dmKey,{type:'light.add',x,y:425,range:5});
  assert.ok(body(await h.service.view(h.aKey),target),'The actual starting endpoint must be visible.');
  const dm=await h.service.command(h.dmKey,{type:'token.move',id:target,x:625,y:425});
  assert.deepEqual(body(dm,target).motion.points,[point(225,425),point(625,425)],'Raw GM motion retains the authoritative segment.');
  const a=await h.service.view(h.aKey);assert.ok(body(a,target),'The ending endpoint remains legitimately visible.');
  assert.equal(body(a,target).motion,null,'Optional animation is omitted unless the complete continuous path is proven visible.');
});

test('lit continuation endpoints cannot expose a pending route through an unlit interior',async()=>{
  const h=await fixture();await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  for(const x of [225,375,825])await h.service.command(h.dmKey,{type:'light.add',x,y:225,range:5});
  const litEnd=await add(h,'Controlled lit continuation end',825,225),unlitMiddle=await add(h,'Controlled unlit continuation middle',625,225);
  const trapped=await h.service.command(h.dmKey,{type:'trap.save',trap:{name:'Controlled hidden continuation hazard',shape:'circle',x:425,y:225,size:2.5,unit:'ft',hidden:true,revealOnTrigger:false,action:{type:'message',text:'Controlled pause'}}}),trap=trapped.scene.traps[0];
  const a=await h.service.command(h.aKey,{type:'token.move',id:h.aToken,x:825,y:225}),dm=await h.service.view(h.dmKey),raw=body(dm,h.aToken);
  assert.equal(raw.x,375);assert.deepEqual(raw.pendingMove.points,[point(375,225),point(825,225)]);assert.deepEqual(raw.pendingMove.destination,point(825,225));assert.ok(raw.motion);
  assert.ok(body(a,h.aToken),'Own lit pending start body is retained.');assert.ok(body(a,litEnd),'The real destination endpoint is lit and visible.');assert.equal(ids(a).has(unlitMiddle),false,'The actual middle point remains unlit.');
  assert.equal(body(a,h.aToken).motion,null);assert.equal(body(a,h.aToken).pendingMove.paused,true);
  for(const field of ['destination','points','ignored'])assert.equal(Object.hasOwn(body(a,h.aToken).pendingMove,field),false);
  assert.equal(JSON.stringify(a).includes(trap.id),false);
});

// Break: real RoomService assembly resets a physical memo per recipient, despite the pure component retaining it.
test('whole-service projection at 512 walls 64 lights 128 tokens and 12 players retains warm LOS within its total payload budget',async t=>{
  const h=await fixture();
  const keys=[h.aKey,h.bKey],actors=[{id:h.aId,role:'player'},{id:h.bId,role:'player'}],owned=[h.aToken,h.bToken];
  for(let i=2;i<12;i++){
    const key=(i+16).toString(16).padStart(64,'0'),joined=await h.service.join(key,'Controlled observer '+i);
    keys.push(key);actors.push({id:joined.self.id,role:'player'});owned.push(joined.scene.tokens.find(row=>row.ownerId===joined.self.id).id);
  }
  await h.service.uploadMap(h.dmKey,{dataUrl:'data:image/png;base64,YQ==',width:1000,height:1000});
  await h.service.command(h.dmKey,{type:'scene.grid',gridSize:20,distancePerSquare:20,distanceUnit:'ft'});
  await h.service.command(h.dmKey,{type:'fog.set',enabled:false});
  const segments=[],wall=(ax,ay,bx,by)=>segments.push({a:{x:ax,y:ay},b:{x:bx,y:by}});
  for(let x=40;x<640;x+=40)wall(x,0,x,320);for(let y=40;y<320;y+=40)wall(0,y,640,y);
  while(segments.length<512){const i=segments.length-22,x=10+(i%35)*27,y=400+Math.floor(i/35)*35;wall(x,y,x+8,y+8);}
  for(let i=0;i<512;i+=32)await h.service.command(h.dmKey,{type:'walls.add',segments:segments.slice(i,i+32)});
  for(let i=0;i<128;i++){
    const x=30+i%16*40,y=30+Math.floor(i/16)*40;
    if(i<12){await move(h,owned[i],x,y);await setProfile(h,keys[i],owned[i],profile({automaticSenses:[sense('darkvision',5000)]}));}
    else await add(h,'Controlled stress body '+i,x,y);
  }
  for(let i=0;i<64;i++)await h.service.command(h.dmKey,{type:'light.add',x:5+i%8*.5,y:5+Math.floor(i/8)*.5,range:5000});
  await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  const room=await h.service.read();assert.equal(room.scene.walls.length,512);assert.equal(room.scene.lights.length,64);assert.equal(room.scene.tokens.length,128);assert.equal(room.players.length,12);
  let builds=0;const actual=h.service.spatialIndex.bind(h.service);let last;
  h.service.spatialIndex=scene=>{const index=actual(scene);if(index!==last){last=index;builds++;}return index;};
  h.service.visibilityCache.clear();
  const batch=input=>{const start=performance.now(),answers=actors.map(actor=>h.service.project(input,actor));return {ms:performance.now()-start,answers};};
  const cold=batch(room),index=h.service.geometry.index,first=h.service.visibilityCache.stats();
  const changed=structuredClone(room);changed.scene.tokens.forEach((token,i)=>{token.hp=i%token.maxHp;});changed.log.push({id:'synthetic-nonspatial-chat',kind:'chat',text:'HP/chat-only change'});
  const warm=batch(changed),second=h.service.visibilityCache.stats(),metrics=h.service.visibilityCache.metrics();
  assert.equal(h.service.geometry.index,index);assert.equal(builds,1);assert.equal(second.misses-first.misses,0,'Warm whole-service assembly must reuse exact LOS across HP/chat projections.');assert.ok(second.hits-first.hits>1000);assert.ok(first.misses>1000);
  assert.deepEqual(warm.answers.map(view=>[...ids(view)]),cold.answers.map(view=>[...ids(view)]));assert.ok(metrics.totalBytes<=8*1024*1024);assert.ok(metrics.entries<=metrics.maxEntries);
  const serializedBytes=Buffer.byteLength(JSON.stringify(warm.answers));
  t.diagnostic(JSON.stringify({scope:'actual RoomService.project + private filtering + copied DTO and collections; excludes auth/read/storage/network/raster',walls:512,lights:64,tokens:128,players:12,coldMs:cold.ms,warmMs:warm.ms,geometryBuilds:builds,coldPhysical:first,warmPhysicalDelta:{hits:second.hits-first.hits,misses:second.misses-first.misses},cache:metrics,twelveRecipientJSONBytes:serializedBytes}));
});
