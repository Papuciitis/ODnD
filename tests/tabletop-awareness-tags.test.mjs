import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

const point={x:100,y:525},otherSide={x:225,y:525};
const fields=['authorId','id','kind','label','x','y'];

async function fixture(){
  const storage=new MemoryStore(),service=new RoomService(storage);
  const dm=await service.create(crypto.randomUUID().replaceAll('-','').slice(0,16),'Synthetic static reports','GM');
  for(const token of dm.view.scene.tokens)await service.command(dm.key,{type:'token.delete',id:token.id});
  const aKey='a'.repeat(64),bKey='b'.repeat(64);
  const a=await service.join(aKey,'Observer A'),b=await service.join(bKey,'Observer B');
  const aToken=a.scene.tokens.find(row=>row.ownerId===a.self.id).id;
  const bToken=b.scene.tokens.find(row=>row.ownerId===b.self.id).id;
  await service.command(dm.key,{type:'fog.set',enabled:false});
  await service.command(dm.key,{type:'scene.ambient',ambient:'daylight'});
  await service.command(dm.key,{type:'token.move',id:aToken,x:75,y:525,force:true});
  await service.command(dm.key,{type:'token.move',id:bToken,x:225,y:525,force:true});
  const added=await service.command(dm.key,{type:'token.add',token:{name:'Controlled reported body',kind:'monster',x:125,y:625,hp:31,maxHp:31}});
  const target=added.scene.tokens.find(row=>row.name==='Controlled reported body').id;
  await service.command(dm.key,{type:'walls.add',segments:[{a:{x:150,y:0},b:{x:150,y:1000}}]});
  return {storage,service,dmKey:dm.key,aKey,bKey,aId:a.self.id,bId:b.self.id,aToken,bToken,target};
}
const addTag=(h,key=h.aKey,extra={})=>h.service.command(key,{type:'tag.add',...point,kind:'creature',label:'Last reported here',...extra});
function tag(view,id){
  assert.ok(Array.isArray(view.scene.tags),'The recipient scene must contain the bounded static report list.');
  const found=id===undefined?view.scene.tags.at(-1):view.scene.tags.find(row=>row.id===id);
  assert.ok(found,'The expected static report must be present.');return found;
}
async function rejectedUnchanged(h,key,command,status=400){
  const before=await h.storage.get('room');
  await assert.rejects(h.service.command(key,command),{status});
  assert.deepEqual(await h.storage.get('room'),before,'A rejected report command must leave the entire persisted room unchanged.');
}
async function rejectedBackupUnchanged(h,backup){
  const before=await h.storage.get('room');
  await assert.rejects(h.service.importCampaign(h.dmKey,backup),{status:400});
  assert.deepEqual(await h.storage.get('room'),before,'Invalid report data must not partially restore a campaign.');
}
function hiddenBody(view,id){
  assert.equal(view.scene.tokens.some(row=>row.id===id),false,'The recipient must not receive the unseen body.');
  assert.equal(JSON.stringify(view).includes(id),false,'Unseen target IDs and motion must not leak indirectly through the report or other projected fields.');
}

// Break: sharing a report shares a target/body, or movement silently turns a last-known point into tracking.
test('a visible report is shared across the wall without its target and never tracks later motion',async()=>{
  const h=await fixture(),created=await addTag(h),report=tag(created);
  assert.deepEqual(Object.keys(report).sort(),fields);
  assert.equal(report.authorId,h.aId);assert.deepEqual({x:report.x,y:report.y},point);
  assert.ok(created.scene.tokens.some(row=>row.id===h.target),'The author can see the synthetic reported body.');
  let b=await h.service.view(h.bKey);
  assert.deepEqual(tag(b,report.id),report);hiddenBody(b,h.target);
  const dm=await h.service.view(h.dmKey);
  assert.ok(dm.scene.tokens.some(row=>row.id===h.target),'GM overview remains available.');
  await h.service.command(h.dmKey,{type:'token.move',id:h.target,x:75,y:675,force:true});
  b=await h.service.view(h.bKey);hiddenBody(b,h.target);assert.deepEqual(tag(b,report.id),report);
  await h.service.command(h.dmKey,{type:'token.delete',id:h.bToken});
  await h.service.command(h.dmKey,{type:'fog.set',enabled:true});
  await h.service.command(h.dmKey,{type:'fog.all',reveal:false});
  b=await h.service.view(h.bKey);hiddenBody(b,h.target);
  assert.deepEqual(tag(b,report.id),report,'A teammate with no observer and concealed terrain still receives only the static report.');
});

// Break: caller identity/target references or malformed fields become durable shared data.
test('forged identities, target references and malformed report fields fail atomically',async()=>{
  const h=await fixture();
  const invalid=[
    {id:'client-claimed-report'}, {authorId:h.bId}, {targetId:h.target}, {tokenId:h.target},
    {trapId:'client-trap'}, {itemId:'client-item'}, {sourceId:'client-source'},
    {kind:'enemy'}, {x:-1}, {x:1600}, {y:1000}, {x:NaN}, {y:Infinity},
    {x:'100'}, {label:'x'.repeat(121)}, {label:12}
  ];
  for(const extra of invalid)await rejectedUnchanged(h,h.aKey,{type:'tag.add',...point,kind:'interest',label:'Controlled report',...extra});
  const view=await addTag(h,h.aKey,{label:'x'.repeat(120)}),report=tag(view);
  assert.equal(report.label.length,120);
  for(const extra of [{authorId:h.bId},{targetId:h.target},{tokenId:h.target},{trapId:'client-trap'},
    {itemId:'client-item'},{sourceId:'client-source'},{kind:'enemy'},{x:-1},{x:1600},{y:Infinity},{label:'x'.repeat(121)}])
    await rejectedUnchanged(h,h.aKey,{type:'tag.update',id:report.id,...extra});
});

// Break: report ownership is trusted from the caller or current GM management is blocked.
test('authors manage their own reports, another player cannot, and the GM can manage any report',async()=>{
  const h=await fixture(),report=tag(await addTag(h));
  await rejectedUnchanged(h,h.bKey,{type:'tag.update',id:report.id,label:'Stolen report'},403);
  await rejectedUnchanged(h,h.bKey,{type:'tag.delete',id:report.id},403);
  const edited=tag(await h.service.command(h.dmKey,{type:'tag.update',id:report.id,kind:'danger',label:'GM annotation'}),report.id);
  assert.equal(edited.authorId,h.aId);assert.equal(edited.kind,'danger');assert.equal(edited.label,'GM annotation');
  const gmReport=tag(await addTag(h,h.dmKey,{...otherSide,kind:'trap',label:'GM overview report'}));
  assert.equal(gmReport.authorId,'dm');
  await rejectedUnchanged(h,h.aKey,{type:'tag.delete',id:gmReport.id},403);
  const deleted=await h.service.command(h.dmKey,{type:'tag.delete',id:report.id});
  assert.equal(deleted.scene.tags.some(row=>row.id===report.id),false);
  await rejectedUnchanged(h,h.aKey,{type:'tag.update',id:'missing-report',label:'Missing'},404);
  await rejectedUnchanged(h,h.aKey,{type:'tag.delete',id:'missing-report'},404);
});

// Break: an old visible point, a wall, darkness or absent/hidden observers grants fresh placement authority.
test('creation and movement use current individual sight while GM overview bypasses it',async()=>{
  for(const state of ['wall','darkness','no-observer','hidden-observer']){
    const h=await fixture(),report=tag(await addTag(h));
    const destination=state==='wall'?otherSide:point;
    if(state==='darkness')await h.service.command(h.dmKey,{type:'scene.ambient',ambient:'darkness'});
    if(state==='no-observer')await h.service.command(h.dmKey,{type:'token.delete',id:h.aToken});
    if(state==='hidden-observer')await h.service.command(h.dmKey,{type:'token.update',id:h.aToken,hidden:true});
    await rejectedUnchanged(h,h.aKey,{type:'tag.add',...destination,kind:'interest',label:state},403);
    const moved={x:destination.x,y:destination.y+50};
    await rejectedUnchanged(h,h.aKey,{type:'tag.update',id:report.id,...moved},403);
    const gm=tag(await addTag(h,h.dmKey,{...destination,label:'GM '+state}));
    assert.deepEqual({x:gm.x,y:gm.y},destination);
  }
});

// Break: the private ownership exception reveals unknown terrain or authorizes concealed-point pings.
test('an owned body in manual fog does not authorize report or ping placement',async()=>{
  const h=await fixture();
  await h.service.command(h.dmKey,{type:'fog.set',enabled:true});
  await h.service.command(h.dmKey,{type:'fog.all',reveal:false});
  const a=await h.service.view(h.aKey),own=a.scene.tokens.find(row=>row.id===h.aToken);
  assert.ok(own,'Ownership preserves the controlled body without revealing its terrain.');
  for(const type of ['tag.add','map.ping'])await rejectedUnchanged(h,h.aKey,{type,x:own.x,y:own.y,
    ...(type==='tag.add'?{kind:'interest',label:'Not terrain authority'}:{})},403);
  const gmReport=tag(await addTag(h,h.dmKey,{x:own.x,y:own.y}));
  assert.deepEqual({x:gmReport.x,y:gmReport.y},{x:own.x,y:own.y});
  const gmPing=await h.service.command(h.dmKey,{type:'map.ping',x:own.x,y:own.y});
  assert.ok(gmPing.scene.pings.some(row=>row.x===own.x && row.y===own.y));
});

// Break: losing sight strands an author's report, or resubmitting unchanged coordinates is treated as movement.
test('lost sight permits own metadata edits and deletion but a changed position needs current sight',async()=>{
  const h=await fixture(),report=tag(await addTag(h));
  await h.service.command(h.dmKey,{type:'fog.set',enabled:true});
  await h.service.command(h.dmKey,{type:'fog.all',reveal:false});
  let edited=tag(await h.service.command(h.aKey,{type:'tag.update',id:report.id,kind:'danger',label:'Last known danger'}),report.id);
  assert.equal(edited.kind,'danger');assert.equal(edited.label,'Last known danger');
  edited=tag(await h.service.command(h.aKey,{type:'tag.update',id:report.id,x:report.x,y:report.y,label:'Unchanged point'}),report.id);
  assert.equal(edited.label,'Unchanged point');assert.deepEqual({x:edited.x,y:edited.y},point);
  await rejectedUnchanged(h,h.aKey,{type:'tag.update',id:report.id,x:report.x+1},403);
  await rejectedUnchanged(h,h.bKey,{type:'tag.update',id:report.id,label:'Another author'},403);
  const deleted=await h.service.command(h.aKey,{type:'tag.delete',id:report.id});
  assert.equal(deleted.scene.tags.some(row=>row.id===report.id),false);
});

// Break: recipient fog filters a valid reported ping, creation ignores current LOS, or TTL/cooldown regresses.
test('visible pings are shared reports with the existing actual TTL and cooldown',async()=>{
  const h=await fixture(),realNow=Date.now;let now=realNow();
  Date.now=()=>now;
  try{
    const firstView=await h.service.command(h.aKey,{type:'map.ping',...point}),first=firstView.scene.pings.at(-1);
    assert.equal(first.actorId,h.aId);assert.equal(first.expires-first.at,6000);
    let b=await h.service.view(h.bKey);assert.deepEqual(b.scene.pings.find(row=>row.id===first.id),first);hiddenBody(b,h.target);
    await rejectedUnchanged(h,h.bKey,{type:'map.ping',...point},403);
    await rejectedUnchanged(h,h.aKey,{type:'map.ping',...otherSide},403);
    now+=799;await rejectedUnchanged(h,h.aKey,{type:'map.ping',...point},429);
    now+=1;await h.service.command(h.aKey,{type:'map.ping',x:point.x,y:point.y+50});
    await h.service.command(h.dmKey,{type:'token.delete',id:h.bToken});
    await h.service.command(h.dmKey,{type:'fog.set',enabled:true});
    await h.service.command(h.dmKey,{type:'fog.all',reveal:false});
    now=first.at+5999;b=await h.service.view(h.bKey);assert.equal(b.scene.pings.length,2);
    now=first.expires;b=await h.service.view(h.bKey);
    assert.equal(b.scene.pings.some(row=>row.id===first.id),false);assert.equal(b.scene.pings.length,1);
    now=first.at+6800;assert.deepEqual((await h.service.view(h.bKey)).scene.pings,[]);
  }finally{Date.now=realNow;}
});

// Break: reports invalidate physical/illumination inputs or allow unbounded durable marker growth.
test('the 64-report capacity allows edits and replacement without changing spatial or vision inputs',async()=>{
  const h=await fixture(),before=await h.service.view(h.aKey),revision=before.scene.spatialRevision;
  assert.ok(before.scene.vision,'Task4 must provide the assembled individual vision DTO for this invariance assertion.');
  const vision=structuredClone(before.scene.vision);let view;
  for(let i=0;i<64;i++){
    view=await addTag(h,h.aKey,{label:'Report '+i});
    assert.equal(view.scene.spatialRevision,revision);assert.deepEqual(view.scene.vision,vision);
  }
  assert.equal(view.scene.tags.length,64);assert.equal(new Set(view.scene.tags.map(row=>row.id)).size,64);
  await rejectedUnchanged(h,h.aKey,{type:'tag.add',...point,kind:'interest',label:'Report 65'});
  const first=view.scene.tags[0];
  view=await h.service.command(h.aKey,{type:'tag.update',id:first.id,label:'Updated at capacity'});
  assert.equal(view.scene.tags.length,64);assert.equal(tag(view,first.id).label,'Updated at capacity');
  await h.service.command(h.aKey,{type:'tag.delete',id:first.id});
  view=await addTag(h,h.aKey,{label:'Replacement report'});assert.equal(view.scene.tags.length,64);
  view=await h.service.command(h.aKey,{type:'map.ping',...point});
  assert.equal(view.scene.spatialRevision,revision);assert.deepEqual(view.scene.vision,vision);
});

// Break: campaign restore loses the static report or leaves the current GM unable to manage it.
test('backup roundtrips preserve static report data and the current GM can manage restored reports',async()=>{
  const h=await fixture(),report=tag(await addTag(h,h.aKey,{kind:'trap',label:'Reported trap'}));
  const backup=await h.service.exportCampaign(h.dmKey);
  const reopened=await new RoomService(h.storage).view(h.bKey);assert.deepEqual(tag(reopened,report.id),report);
  const restored=await h.service.importCampaign(h.dmKey,backup),saved=tag(restored,report.id);
  assert.deepEqual({x:saved.x,y:saved.y,kind:saved.kind,label:saved.label},
    {x:report.x,y:report.y,kind:report.kind,label:report.label});
  const edited=tag(await h.service.command(h.dmKey,{type:'tag.update',id:saved.id,label:'Restored annotation'}),saved.id);
  assert.equal(edited.label,'Restored annotation');
  const deleted=await h.service.command(h.dmKey,{type:'tag.delete',id:saved.id});assert.deepEqual(deleted.scene.tags,[]);
});

// Break: an invalid late report row partially restores a campaign, or a target binding survives import.
test('invalid report backup bounds, limits and references fail without changing the stored campaign',async()=>{
  const h=await fixture(),report=tag(await addTag(h)),backup=await h.service.exportCampaign(h.dmKey);
  const invalid=[null,[{...report,x:-1}],[{...report,x:1600}],[{...report,y:NaN}],
    [{...report,kind:'enemy'}],[{...report,label:'x'.repeat(121)}],
    [{...report,targetId:h.target}],[{...report,tokenId:h.target}],[{...report,trapId:'client-trap'}],
    [{...report,itemId:'client-item'}],[{...report,sourceId:'client-source'}],
    [report,{...report,x:report.x+1}],Array.from({length:65},(_,i)=>({...report,id:'synthetic-report-'+i}))];
  for(const tags of invalid)await rejectedBackupUnchanged(h,{...backup,scene:{...backup.scene,tags}});
});

// Break: display/scale updates shift reported pixel anchors or a replacement map keeps obsolete reports.
test('grid and scale preserve pixel anchors while map replacement clears tags and pings',async()=>{
  const h=await fixture(),report=tag(await addTag(h));
  await h.service.command(h.dmKey,{type:'map.ping',...otherSide});
  for(const command of [{type:'scene.grid',showGrid:false,gridOpacity:.4},{type:'scene.grid',gridSize:60},
    {type:'scene.grid',distancePerSquare:10,distanceUnit:'m'}]){
    const view=await h.service.command(h.dmKey,command);assert.deepEqual(tag(view,report.id),report);
    assert.ok(view.scene.pings.some(row=>row.x===otherSide.x && row.y===otherSide.y));
  }
  const replaced=await h.service.uploadMap(h.dmKey,{dataUrl:'data:image/png;base64,YQ==',width:800,height:600});
  assert.deepEqual(replaced.scene.tags,[]);assert.deepEqual(replaced.scene.pings,[]);
  const raw=await h.storage.get('room');assert.deepEqual(raw.scene.tags,[]);assert.deepEqual(raw.scene.pings,[]);
});
