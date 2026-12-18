import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

const feet=value=>({mode:'feet',feet:value});
const emptyProfile=()=>({normalVision:true,automaticSenses:[],activatableSenses:[],lightSources:[],unresolved:[]});
const profile=fields=>({...emptyProfile(),...fields});
const light=(fields={})=>({id:'private-torch-record',activationId:'private-torch-selection',kind:'light',range:feet(20),
  operation:'grant',activation:'manual',sourceName:'Controlled lamp',sourceType:'inventory',
  binding:{id:'private-inventory-row',entryId:'private-item-entry'},revealsTerrain:false,...fields});
const unknownSense=(fields={})=>({id:'private-unknown-record',activationId:'private-unknown-selection',kind:'darkvision',range:{mode:'unknown'},
  operation:'grant',activation:'automatic',sourceName:'Controlled unknown sight',sourceType:'feature',revealsTerrain:false,
  label:'Controlled unknown sight',reason:'unknown-range',...fields});
const token=(view,id)=>{
  const found=view.scene.tokens.find(row=>row.id===id);
  assert.ok(found,'The controlled token must remain in this recipient view.');return found;
};

async function fixture(){
  const storage=new MemoryStore(),service=new RoomService(storage);
  const dm=await service.create('0123456789abcdef','Controlled light permissions','GM');
  const aKey='a'.repeat(64),bKey='b'.repeat(64);
  const a=await service.join(aKey,'Observer A'),b=await service.join(bKey,'Observer B');
  await service.command(dm.key,{type:'fog.set',enabled:false});
  return {storage,service,dmKey:dm.key,aKey,bKey,aId:a.self.id,bId:b.self.id,
    aToken:a.scene.tokens.find(row=>row.ownerId===a.self.id).id,
    bToken:b.scene.tokens.find(row=>row.ownerId===b.self.id).id,
    dmToken:dm.view.scene.tokens.find(row=>row.canEditStats && !row.hidden).id};
}
async function current(h,key,id){return token(await h.service.view(key),id);}
async function setProfile(h,key,id,value){
  const before=await current(h,key,id);
  const view=await h.service.command(key,{type:'token.update',id,spatialProfile:value,
    expectedSpatialProfileRevision:before.spatialProfileRevision});
  const result=token(view,id);
  assert.deepEqual(result.spatialProfile,value,'Owner token.update must persist the private spatial profile.');
  assert.ok(Number.isSafeInteger(result.spatialProfileRevision) && result.spatialProfileRevision>=0,'The owner view must expose a usable profile CAS revision.');
  return result;
}
async function activate(h,key,id,activationId,active=true){
  const before=await current(h,key,id);
  return token(await h.service.command(key,{type:'spatial.activate',id,activationId,active,
    expectedSpatialProfileRevision:before.spatialProfileRevision}),id);
}
async function setRange(h,key,id,activationId,range){
  const before=await current(h,key,id);
  return token(await h.service.command(key,{type:'spatial.range',id,activationId,range,
    expectedSpatialProfileRevision:before.spatialProfileRevision}),id);
}
async function rejectedUnchanged(h,key,command,status=400){
  const before=await h.storage.get('room');
  await assert.rejects(h.service.command(key,command),{status});
  assert.deepEqual(await h.storage.get('room'),before,'Rejected spatial commands must not persist a valid prefix, revision or other room mutation.');
}
const addLight=(h,fields={})=>h.service.command(h.dmKey,{type:'light.add',x:300,y:500,range:20,...fields});

// Break: merely knowing a manual light or sense must not activate it or infer a dim-light band.
test('the current owner seeds a private profile and explicitly toggles manual sources',async()=>{
  const h=await fixture(),torch=light(),sense={...light({id:'private-manual-sense',activationId:'private-sense-selection',kind:'truesight',
    sourceType:'feature',sourceName:'Controlled temporary sight',range:feet(30),revealsTerrain:true})};delete sense.binding;
  const seeded=await setProfile(h,h.aKey,h.aToken,profile({lightSources:[torch],activatableSenses:[sense]}));
  assert.deepEqual(seeded.activeSpatialSources,[]);
  assert.equal(Object.hasOwn(seeded.spatialProfile.lightSources[0],'bands'),false,'A 20-foot lamp has no invented outer band.');
  const lit=await activate(h,h.aKey,h.aToken,torch.activationId);
  assert.deepEqual(lit.activeSpatialSources,[torch.activationId]);
  const seeing=await activate(h,h.aKey,h.aToken,sense.activationId);
  assert.deepEqual(new Set(seeing.activeSpatialSources),new Set([torch.activationId,sense.activationId]));
  const out=await activate(h,h.aKey,h.aToken,torch.activationId,false);
  assert.deepEqual(out.activeSpatialSources,[sense.activationId]);
});

// Break: a GM overview or shared stats must not grant control over a player's private source claims.
test('other players and the GM cannot change a player source profile, activation or override',async()=>{
  const h=await fixture(),torch=light(),unknown=unknownSense();
  const seeded=await setProfile(h,h.aKey,h.aToken,profile({lightSources:[torch],unresolved:[unknown]}));
  for(const key of [h.bKey,h.dmKey])for(const command of [
    {type:'token.update',id:h.aToken,spatialProfile:emptyProfile(),expectedSpatialProfileRevision:seeded.spatialProfileRevision},
    {type:'spatial.activate',id:h.aToken,activationId:torch.activationId,active:true,expectedSpatialProfileRevision:seeded.spatialProfileRevision},
    {type:'spatial.range',id:h.aToken,activationId:unknown.activationId,range:30,expectedSpatialProfileRevision:seeded.spatialProfileRevision}
  ])await rejectedUnchanged(h,key,command,403);
  await h.service.command(h.aKey,{type:'token.share',id:h.aToken,enabled:true});
  await rejectedUnchanged(h,h.dmKey,{type:'spatial.activate',id:h.aToken,activationId:torch.activationId,active:true,
    expectedSpatialProfileRevision:seeded.spatialProfileRevision},403);
});

// Break: a stale helper response or an unknown/automatic source must not manufacture a manual activation.
test('activation rejects stale, unknown and automatic selections and generic updates cannot forge active IDs',async()=>{
  const h=await fixture(),torch=light(),automatic=light({id:'private-automatic-record',activationId:'private-automatic-selection',activation:'automatic'});
  const first=await setProfile(h,h.aKey,h.aToken,profile({lightSources:[torch,automatic]}));
  const next=await setProfile(h,h.aKey,h.aToken,profile({lightSources:[{...torch,range:feet(25)},automatic]}));
  await rejectedUnchanged(h,h.aKey,{type:'spatial.activate',id:h.aToken,activationId:torch.activationId,active:true,expectedSpatialProfileRevision:first.spatialProfileRevision},409);
  for(const activationId of ['not-an-available-source',automatic.activationId])await rejectedUnchanged(h,h.aKey,
    {type:'spatial.activate',id:h.aToken,activationId,active:true,expectedSpatialProfileRevision:next.spatialProfileRevision});
  const before=await current(h,h.aKey,h.aToken);
  try{await h.service.command(h.aKey,{type:'token.update',id:h.aToken,activeSpatialSources:[torch.activationId]});}
  catch(error){assert.equal(error.status,400);}
  const after=await current(h,h.aKey,h.aToken);
  assert.deepEqual(after.activeSpatialSources,before.activeSpatialSources,'Generic token.update cannot bypass the activation command.');
});

// Break: chat, HP changes or resending the identical profile would make every async source update stale.
test('profile CAS changes only for semantic profile updates and rejects old updates atomically',async()=>{
  const h=await fixture(),firstProfile=profile({lightSources:[light()]});
  const first=await setProfile(h,h.aKey,h.aToken,firstProfile);
  await h.service.command(h.aKey,{type:'chat.send',text:'Unrelated controlled change'});
  await h.service.command(h.aKey,{type:'token.update',id:h.aToken,hp:first.hp-1,expectedResourceRevision:first.resourceRevision});
  const unchanged=await setProfile(h,h.aKey,h.aToken,structuredClone(firstProfile));
  assert.equal(unchanged.spatialProfileRevision,first.spatialProfileRevision);
  const changed=await setProfile(h,h.aKey,h.aToken,profile({lightSources:[light({range:feet(30)})]}));
  assert.ok(changed.spatialProfileRevision>first.spatialProfileRevision);
  await rejectedUnchanged(h,h.aKey,{type:'token.update',id:h.aToken,spatialProfile:firstProfile,
    expectedSpatialProfileRevision:first.spatialProfileRevision},409);
});

// Break: selecting by record ID loses an active source at a tier change, or source loss leaves an orphan active emitter.
test('stable activation IDs survive record and tier changes but disappear when eligibility is removed',async()=>{
  const h=await fixture(),first=light();await setProfile(h,h.aKey,h.aToken,profile({lightSources:[first]}));
  await activate(h,h.aKey,h.aToken,first.activationId);
  const tier=light({id:'private-new-tier-record',range:feet(40),bands:[{key:'bright',range:feet(20)},{key:'dim',range:feet(40)}]});
  const updated=await setProfile(h,h.aKey,h.aToken,profile({lightSources:[tier]}));
  assert.deepEqual(updated.activeSpatialSources,[first.activationId]);assert.deepEqual(updated.spatialProfile.lightSources[0].bands,tier.bands);
  const removed=await setProfile(h,h.aKey,h.aToken,emptyProfile());
  assert.deepEqual(removed.activeSpatialSources,[]);assert.deepEqual(removed.spatialRangeOverrides,{});
});

// Break: private sources must not travel with a token to any new controller, including an unowned GM token.
test('every ownership transfer clears private profiles, active sources and explicit ranges',async()=>{
  for(const transition of ['player to player','player to GM','GM to player']){
    const h=await fixture(),gmStart=transition==='GM to player',id=gmStart?h.dmToken:h.aToken,key=gmStart?h.dmKey:h.aKey;
    const torch=light(),unknown=unknownSense();
    await setProfile(h,key,id,profile({lightSources:[torch],unresolved:[unknown]}));
    await activate(h,key,id,torch.activationId);const before=await setRange(h,key,id,unknown.activationId,30);
    const ownerId=transition==='player to GM'?null:transition==='player to player'?h.bId:h.aId;
    await h.service.command(h.dmKey,{type:'token.update',id,ownerId});
    const next=await current(h,ownerId===h.bId?h.bKey:ownerId===h.aId?h.aKey:h.dmKey,id);
    assert.deepEqual(next.spatialProfile,emptyProfile(),transition);assert.deepEqual(next.activeSpatialSources,[],transition);
    assert.deepEqual(next.spatialRangeOverrides,{},transition);assert.ok(next.spatialProfileRevision>before.spatialProfileRevision,transition);
    assert.equal(JSON.stringify(next).includes(torch.binding.id),false,transition);
  }
});

// Break: players changing public lighting can reveal or conceal the map for everyone.
test('only the GM manages free lights and ambient mode',async()=>{
  const h=await fixture(),added=await addLight(h),lamp=added.scene.lights[0];
  for(const key of [h.aKey,h.bKey])for(const command of [
    {type:'light.add',x:300,y:500,range:20},{type:'light.update',id:lamp.id,x:310},
    {type:'light.delete',id:lamp.id},{type:'scene.ambient',ambient:'darkness'}
  ])await rejectedUnchanged(h,key,command,403);
  const dark=await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  assert.equal(dark.scene.ambient,'darkness');
  const removed=await h.service.command(h.dmKey,{type:'light.delete',id:lamp.id});assert.deepEqual(removed.scene.lights,[]);
});

// Break: implicit ranges, off-map emitters or a partially accepted update corrupt shared lighting.
test('free-light identities, explicit finite bounds and unknown IDs are validated atomically',async()=>{
  const h=await fixture(),added=await addLight(h,{id:'forged-light-id'}),lamp=added.scene.lights[0];
  assert.notEqual(lamp.id,'forged-light-id');assert.deepEqual({x:lamp.x,y:lamp.y,range:lamp.range},{x:300,y:500,range:20});
  for(const fields of [{range:undefined},{range:0},{range:-1},{range:Infinity},{range:NaN},{range:'20'},{range:1000000},
    {x:-1},{x:1600},{y:1000},{y:'500'}])await rejectedUnchanged(h,h.dmKey,{type:'light.add',x:300,y:500,range:20,...fields});
  for(const command of [{type:'light.update',id:lamp.id,x:310,range:0},{type:'light.update',id:'missing-light',range:25},
    {type:'light.delete',id:'missing-light'}])await rejectedUnchanged(h,h.dmKey,command,command.id==='missing-light'?404:400);
  const updated=await h.service.command(h.dmKey,{type:'light.update',id:lamp.id,x:0,y:999,range:999999});
  assert.deepEqual(updated.scene.lights,[{id:lamp.id,x:0,y:999,range:999999}]);
});

// Break: an invented default or malformed ambient value changes the whole scene silently.
test('ambient defaults to daylight and only explicit supported modes are persisted',async()=>{
  const h=await fixture();assert.equal((await h.service.view(h.dmKey)).scene.ambient,'daylight');
  for(const ambient of [undefined,null,'dusk','DAYLIGHT',false])await rejectedUnchanged(h,h.dmKey,{type:'scene.ambient',ambient});
  for(const ambient of ['dim','magical'])assert.equal((await h.service.command(h.dmKey,{type:'scene.ambient',ambient})).scene.vision.ambient,ambient);
  await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  const reopened=await new RoomService(h.storage).view(h.dmKey);assert.equal(reopened.scene.ambient,'darkness');
  assert.equal((await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'daylight'})).scene.ambient,'daylight');
});

// Break: independent carried/free limits could accept more than the supported aggregate active-light count.
test('the 64-active-light aggregate includes both carried and free lights',async()=>{
  const h=await fixture(),one=light(),two=light({id:'private-second-record',activationId:'private-second-selection'});
  await setProfile(h,h.aKey,h.aToken,profile({lightSources:[one,two]}));
  let view;for(let i=0;i<63;i++)view=await addLight(h,{x:i,y:500});assert.equal(view.scene.lights.length,63);
  const active=await activate(h,h.aKey,h.aToken,one.activationId);assert.deepEqual(active.activeSpatialSources,[one.activationId]);
  await rejectedUnchanged(h,h.dmKey,{type:'light.add',x:400,y:500,range:20});
  await rejectedUnchanged(h,h.aKey,{type:'spatial.activate',id:h.aToken,activationId:two.activationId,active:true,
    expectedSpatialProfileRevision:active.spatialProfileRevision});
  await rejectedUnchanged(h,h.aKey,{type:'token.update',id:h.aToken,
    spatialProfile:profile({lightSources:[one,two,light({id:'private-auto-limit',activationId:'private-auto-limit-selection',activation:'automatic'})]}),
    expectedSpatialProfileRevision:active.spatialProfileRevision});
  await activate(h,h.aKey,h.aToken,one.activationId,false);
  assert.equal((await addLight(h,{x:400,y:500})).scene.lights.length,64);
});

// Break: a scale change loses anchored lights, while map replacement leaves lights attached to the old image.
test('scale edits retain free-light pixel anchors and map replacement clears them',async()=>{
  const h=await fixture(),added=await addLight(h),lights=added.scene.lights;
  const scaled=await h.service.command(h.dmKey,{type:'scene.grid',gridSize:60,distancePerSquare:10,distanceUnit:'m'});
  assert.deepEqual(scaled.scene.lights,lights);
  const replaced=await h.service.uploadMap(h.dmKey,{dataUrl:'data:image/png;base64,YQ==',width:800,height:600});
  assert.deepEqual(replaced.scene.lights,[]);
});

// Break: backup validation that ignores the new fields accepts impossible profiles or partially restores a scene.
test('lighting backup roundtrips and malformed spatial fields reject the entire restore',async()=>{
  const h=await fixture();await addLight(h);await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
  await setProfile(h,h.dmKey,h.dmToken,profile({lightSources:[light()]}));
  const backup=await h.service.exportCampaign(h.dmKey),restored=await h.service.importCampaign(h.dmKey,backup);
  assert.equal(restored.scene.ambient,'darkness');assert.deepEqual(restored.scene.lights,backup.scene.lights);
  const variants=[
    value=>{value.scene.ambient='invalid';},
    value=>{value.scene.lights[0].range=0;},
    value=>{value.scene.lights.push({...value.scene.lights[0]});},
    value=>{value.scene.tokens.find(row=>row.id===h.dmToken).spatialProfile={...emptyProfile(),lightSources:[light({range:feet(-1)})]};},
    value=>{value.scene.tokens.find(row=>row.id===h.dmToken).spatialRangeOverrides={'not-a-source':Infinity};}
  ];
  for(const mutate of variants){
    const invalid=structuredClone(backup);mutate(invalid);const before=await h.storage.get('room');
    await assert.rejects(h.service.importCampaign(h.dmKey,invalid),{status:400});assert.deepEqual(await h.storage.get('room'),before);
  }
});

// Break: resolving an unknown base after compressing source terms incorrectly yields MAX(30,120), rather than 30+120.
test('explicit unknown-base ranges combine with existing gain terms and clear without changing authored profile',async()=>{
  const h=await fixture(),unknown=unknownSense(),raw=profile({unresolved:[unknown],automaticSenses:[{
    kind:'darkvision',range:feet(120),revealsTerrain:true,terms:[{id:'controlled-gain-term',operation:'gain-or-extend',range:feet(120)}]}]});
  const seeded=await setProfile(h,h.aKey,h.aToken,raw),entered=await setRange(h,h.aKey,h.aToken,unknown.activationId,30);
  assert.ok(entered.spatialProfileRevision>seeded.spatialProfileRevision);assert.deepEqual(entered.spatialProfile,raw);
  assert.deepEqual(entered.spatialRangeOverrides,{[unknown.activationId]:30});
  const {effectiveSpatialProfile}=await import('../tabletop/web/spatial-sources.mjs');
  assert.equal(effectiveSpatialProfile(entered.spatialProfile,entered.spatialRangeOverrides).automaticSenses.find(row=>row.kind==='darkvision').range.feet,150);
  await rejectedUnchanged(h,h.aKey,{type:'spatial.range',id:h.aToken,activationId:unknown.activationId,range:35,
    expectedSpatialProfileRevision:seeded.spatialProfileRevision},409);
  const cleared=await setRange(h,h.aKey,h.aToken,unknown.activationId,null);
  assert.deepEqual(cleared.spatialRangeOverrides,{});assert.equal(effectiveSpatialProfile(cleared.spatialProfile,cleared.spatialRangeOverrides).automaticSenses[0].range.feet,120);
  await setRange(h,h.aKey,h.aToken,unknown.activationId,30);
  const lost=await setProfile(h,h.aKey,h.aToken,{...raw,unresolved:[]});
  assert.deepEqual(lost.spatialRangeOverrides,{});assert.equal(effectiveSpatialProfile(lost.spatialProfile,lost.spatialRangeOverrides).automaticSenses[0].range.feet,120);
});

// Break: entering a temporary range must not cast/activate a source, nor must clearing and reentry reactivate it.
test('manual unknown range entry stays manual and ineligible ranges never create a new base or modality',async()=>{
  const h=await fixture(),manual=unknownSense({activation:'manual'}),unsupported=unknownSense({id:'unsupported-record',activationId:'unsupported-selection',kind:'xray'}),
    extension=unknownSense({id:'extension-record',activationId:'extension-selection',range:feet(120),operation:'extend',reason:'missing-base'});
  await setProfile(h,h.aKey,h.aToken,profile({unresolved:[manual,unsupported,extension],lightSources:[light()]}));
  const entered=await setRange(h,h.aKey,h.aToken,manual.activationId,30);assert.deepEqual(entered.activeSpatialSources,[]);
  const {effectiveSpatialProfile}=await import('../tabletop/web/spatial-sources.mjs');
  const effective=effectiveSpatialProfile(entered.spatialProfile,entered.spatialRangeOverrides);
  assert.equal(effective.activatableSenses.find(row=>row.activationId===manual.activationId).range.feet,30);
  assert.equal(effective.automaticSenses.length,0);
  await activate(h,h.aKey,h.aToken,manual.activationId);
  const cleared=await setRange(h,h.aKey,h.aToken,manual.activationId,null);assert.deepEqual(cleared.activeSpatialSources,[]);
  const reentered=await setRange(h,h.aKey,h.aToken,manual.activationId,30);assert.deepEqual(reentered.activeSpatialSources,[]);
  for(const activationId of ['missing-selection',unsupported.activationId,extension.activationId,light().activationId])
    await rejectedUnchanged(h,h.aKey,{type:'spatial.range',id:h.aToken,activationId,range:30,expectedSpatialProfileRevision:reentered.spatialProfileRevision});
  for(const range of [undefined,-1,Infinity,NaN,'30',1000000])await rejectedUnchanged(h,h.aKey,{type:'spatial.range',id:h.aToken,
    activationId:manual.activationId,range,expectedSpatialProfileRevision:reentered.spatialProfileRevision});
});

// Break: a visible body or shared health/statblock must not disclose item bindings or private source controls.
test('public and shared-stat recipient views omit private spatial identities while the owner retains them',async()=>{
  const h=await fixture(),torch=light(),unknown=unknownSense();
  await setProfile(h,h.aKey,h.aToken,profile({lightSources:[torch],unresolved:[unknown]}));
  await activate(h,h.aKey,h.aToken,torch.activationId);await setRange(h,h.aKey,h.aToken,unknown.activationId,30);
  const owned=await current(h,h.aKey,h.aToken);assert.equal(owned.spatialProfile.lightSources[0].binding.id,torch.binding.id);
  for(const shared of [false,true]){
    if(shared)await h.service.command(h.aKey,{type:'token.share',id:h.aToken,enabled:true});
    for(const key of [h.bKey,h.dmKey]){
      const view=await h.service.view(key),body=token(view,h.aToken);
      assert.equal(body.canEditStats,false);assert.equal(body.canViewStats,key===h.dmKey && shared);
      for(const field of ['spatialProfile','activeSpatialSources','spatialRangeOverrides'])
        assert.equal(Object.hasOwn(body,field),false,`${field} must stay owner-only even when stats are shared.`);
      for(const value of [torch.id,torch.activationId,torch.binding.id,torch.binding.entryId,unknown.id,unknown.activationId])
        assert.equal(JSON.stringify(view).includes(value),false,'Recipient DTOs must not leak indirect private IDs.');
    }
  }
});

// Break: ignoring malformed profile fields or truncating capabilities can silently change active source semantics.
test('malformed, oversized and incoherent source profiles reject atomically',async()=>{
  const h=await fixture();const seeded=await setProfile(h,h.aKey,h.aToken,profile({lightSources:[light()]}));
  const invalid=[null,[],{...emptyProfile(),unknown:true},profile({normalVision:'true'}),profile({lightSources:[light({range:feet(NaN)})]}),
    profile({lightSources:Array.from({length:65},(_,i)=>light({id:'controlled-record-'+i,activationId:'controlled-selection-'+i}))}),
    profile({unresolved:Array.from({length:49},(_,i)=>({label:'Controlled note '+i,reason:'unsupported'}))}),
    profile({automaticSenses:[{kind:'darkvision',range:feet(120),terms:[{id:'incoherent-term',operation:'grant',range:feet(30)}],revealsTerrain:true}]})];
  for(const spatialProfile of invalid)await rejectedUnchanged(h,h.aKey,{type:'token.update',id:h.aToken,spatialProfile,
    expectedSpatialProfileRevision:seeded.spatialProfileRevision});
});

test('clearing, transferring and backing up an inherently blind token never invents ordinary vision',async()=>{
  const h=await fixture(),blind=profile({normalVision:false,automaticSenses:[{kind:'blindsight',range:feet(30),constraints:{hearing:true},revealsTerrain:true,
    terms:[{id:'controlled-blind-sense',operation:'grant',range:feet(30)}]}]});
  const seeded=await setProfile(h,h.dmKey,h.dmToken,blind);
  let cleared=token(await h.service.command(h.dmKey,{type:'spatial.clear',id:h.dmToken,expectedSpatialProfileRevision:seeded.spatialProfileRevision}),h.dmToken);
  assert.equal(cleared.spatialProfile.normalVision,false);assert.deepEqual(cleared.spatialProfile.automaticSenses,[]);
  await setProfile(h,h.dmKey,h.dmToken,blind);await h.service.command(h.dmKey,{type:'token.update',id:h.dmToken,ownerId:h.aId});
  const owned=await current(h,h.aKey,h.dmToken);assert.deepEqual(owned.spatialProfile,{...emptyProfile(),normalVision:false});
  const backup=await h.service.exportCampaign(h.dmKey),publicToken=backup.scene.tokens.find(row=>row.id===h.dmToken);
  assert.equal(Object.hasOwn(publicToken,'spatialProfile'),false,'Unshared source details stay private in backup.');
  const restored=await h.service.importCampaign(h.dmKey,backup);cleared=token(restored,h.dmToken);
  assert.equal(cleared.spatialProfile.normalVision,false,'A nonbinding blind baseline survives public backup projection and ownership reset.');
});

test('an empty-profile clear advances its source barrier once and request deduplication retains replay behavior',async()=>{
  const h=await fixture(),before=await current(h,h.aKey,h.aToken),command={type:'spatial.clear',id:h.aToken,
    expectedSpatialProfileRevision:before.spatialProfileRevision,requestId:'clear-request-one'};
  const first=await h.service.command(h.aKey,command),cleared=token(first,h.aToken);assert.ok(cleared.spatialProfileRevision>before.spatialProfileRevision);
  const replay=await h.service.command(h.aKey,command);assert.deepEqual(replay,first);
  await rejectedUnchanged(h,h.aKey,{type:'token.update',id:h.aToken,spatialProfile:emptyProfile(),expectedSpatialProfileRevision:before.spatialProfileRevision},409);
});
