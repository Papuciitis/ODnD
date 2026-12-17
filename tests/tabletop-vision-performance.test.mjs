import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createSpatialIndex} from '../tabletop/web/spatial-geometry.mjs';
import {createVisibilityContext,createVisibilityCache,visionForActor,lightAtPoint,castVisibility} from '../tabletop/web/spatial-visibility.mjs';

const p=(x,y)=>({x,y});
function stressScene(){
  const walls=[];let serial=0;
  const wall=(ax,ay,bx,by)=>walls.push({id:'w'+serial++,a:p(ax,ay),b:p(bx,by)});
  for(let x=40;x<640;x+=40)wall(x,0,x,320);
  for(let y=40;y<320;y+=40)wall(0,y,640,y);
  while(walls.length<512){const i=walls.length-22,x=10+(i%35)*27,y=400+Math.floor(i/35)*35;wall(x,y,x+8,y+8);}
  const tokens=Array.from({length:128},(_,i)=>({id:'t'+i,ownerId:'p'+i%12,x:20+i%16*40,y:20+Math.floor(i/16)*40,conditions:[],hidden:false,
    spatialProfile:{automaticSenses:[{kind:'darkvision',range:{mode:'feet',feet:5000}}]}}));
  const lights=Array.from({length:64},(_,i)=>({id:'l'+i,x:5+i%8*.5,y:5+Math.floor(i/8)*.5,range:5000}));
  return {width:1000,height:1000,gridSize:10,distancePerSquare:10,distanceUnit:'ft',ambient:'darkness',walls,tokens,lights,fog:{enabled:false,revealed:[]}};
}

// Break: physical/illumination LRU pressure evicts an unchanged active source's opaque identity.
test('live carried-light identity survives 13000 distinct valid point queries within the shared budget',()=>{
  const scene={width:1000,height:1000,mapAsset:'map',gridSize:10,distancePerSquare:10,ambient:'darkness',walls:[],lights:[],fog:{enabled:false,revealed:[]},tokens:[
    {id:'private-carrier',ownerId:'A',x:10,y:20,spatialProfile:{lightSources:[{id:'private-record',activationId:'private-source',kind:'light',range:{mode:'feet',feet:5000},operation:'grant',activation:'automatic',sourceName:'secret',sourceType:'feature'}]}}
  ]};
  const index=createSpatialIndex({walls:[],bounds:scene}),cache=createVisibilityCache(),actor={id:'A',role:'player'};
  const prepare=()=>visionForActor(createVisibilityContext({scene,index,cache}),actor),first=prepare(),id=first.dto.lights[0].id;
  for(let i=0;i<13000;i++)assert.equal(first.canSeePoint(p(100+i%200,(Math.floor(i/200)+1)*10)),true);
  const pressured=cache.metrics();assert.equal(prepare().dto.lights[0].id,id);
  assert.ok(pressured.entries>24000,'The fixture must exercise the default entry limit.');
  assert.equal(pressured.byType.identity,1);assert.ok(pressured.entries<=24576);assert.ok(pressured.totalBytes<=8*1024*1024);
  const before=cache.stats(),again=prepare();assert.equal(again.canSeePoint(p(299,650)),true);
  const after=cache.stats();assert.ok(after.hits>before.hits);assert.equal(after.misses,before.misses);
});

// Break: retaining the complete 64-source set secretly escapes the same payload cap or never releases it.
test('64 retained live identities share the total memo budget and are released after source loss',()=>{
  const lights=Array.from({length:64},(_,i)=>({id:'record'+i,activationId:'private-source-'+i+'x'.repeat(200),kind:'light',range:{mode:'feet',feet:5000},operation:'grant',activation:'automatic',sourceName:'secret',sourceType:'feature'}));
  const scene={width:1000,height:1000,mapAsset:'map',gridSize:10,distancePerSquare:10,ambient:'daylight',walls:[],lights:[],fog:{enabled:false,revealed:[]},tokens:[
    {id:'private-carrier',ownerId:'A',x:10,y:20,spatialProfile:{lightSources:lights}}
  ]};
  const index=createSpatialIndex({walls:[],bounds:scene}),cache=createVisibilityCache(),prepare=()=>visionForActor(createVisibilityContext({scene,index,cache}),{id:'A',role:'player'});
  const first=prepare(),ids=first.dto.lights.map(row=>row.id);assert.equal(new Set(ids).size,64);
  const retained=cache.metrics();assert.equal(retained.byType.identity,64);assert.equal(retained.byType.signature,0);
  assert.ok(retained.bytes>64*400,'The retained private keys are charged before any physical or illumination memo exists.');
  scene.ambient='darkness';const dark=prepare();assert.deepEqual(dark.dto.lights.map(row=>row.id),ids);
  for(let i=0;i<13000;i++)assert.equal(dark.canSeePoint(p(100+i%200,(Math.floor(i/200)+1)*10)),true);
  assert.deepEqual(prepare().dto.lights.map(row=>row.id),ids);
  const metrics=cache.metrics();assert.equal(metrics.byType.identity,64);assert.ok(metrics.entries<=24576);assert.ok(metrics.totalBytes<=8*1024*1024);
  scene.tokens[0].spatialProfile={};const revoked=prepare();assert.deepEqual(revoked.dto.lights,[]);assert.equal(revoked.canSeePoint(p(299,650)),false);
  assert.equal(cache.metrics().byType.identity,0);assert.ok(cache.metrics().totalBytes<=8*1024*1024);
});

// Break: an undersized default memo thrashes unchanged physical LOS across a full 12-recipient HP/chat batch.
test('512 walls 64 lights 128 tokens and 12 recipients reuse warm physical answers within total budget',t=>{
  const scene=stressScene(),raw=createSpatialIndex({walls:scene.walls,bounds:scene});let queries=0;
  const index={walls:raw.walls,bounds:raw.bounds,query(area){queries++;return raw.query(area);}},cache=createVisibilityCache();
  const batch=s=>{
    const start=performance.now(),answers=[];
    for(let i=0;i<12;i++){
      const actor={id:'p'+i,role:'player'},view=visionForActor(createVisibilityContext({scene:s,index,cache}),actor);
      assert.equal(view.dto.lights.length,64);assert.ok(view.dto.observers.length<=128);assert.ok(view.dto.senses.length<=128);
      answers.push(s.tokens.map(entity=>view.canSeeEntity(entity)));
    }
    return {answers,ms:performance.now()-start};
  };
  const cold=batch(scene),first=cache.stats(),firstMetrics=cache.metrics(),coldQueries=queries;
  const copy=structuredClone(scene);copy.tokens.forEach((token,i)=>token.hp=i);copy.chat=[{text:'unchanged spatial inputs'}];
  const warm=batch(copy),second=cache.stats(),secondMetrics=cache.metrics();
  assert.deepEqual(warm.answers,cold.answers);
  assert.ok(first.misses>8000,'The fixture must exercise more than the old 4096-entry physical working set.');
  t.diagnostic(JSON.stringify({scope:'pure preparation + exact entity projection only; no JSON/network/storage/raster',coldMs:cold.ms,warmMs:warm.ms,
    coldPhysical:first,warmPhysicalDelta:{hits:second.hits-first.hits,misses:second.misses-first.misses},coldQueries,warmQueries:queries-coldQueries,
    coldCache:firstMetrics,warmCache:secondMetrics}));
  assert.equal(second.misses-first.misses,0,'Unchanged HP/chat projection must not repeat physical work within the supported aggregate.');
  assert.ok(second.hits-first.hits>1000);assert.equal(queries-coldQueries,0);
  assert.ok(firstMetrics.totalBytes<=8*1024*1024);assert.ok(secondMetrics.totalBytes<=8*1024*1024);
  assert.ok(secondMetrics.entries<=secondMetrics.maxEntries);assert.ok(coldQueries<=first.misses,'Server entity checks perform exact LOS queries, without caster/raster queries.');
});

// Break: separate identity or illumination maps evade the entry/byte cap and mutable metrics corrupt accounting.
test('all memo types share byte and entry eviction limits and copied metrics',()=>{
  const scene={width:1000,height:1000,gridSize:10,distancePerSquare:10,ambient:'darkness',tokens:[],lights:[],fog:{enabled:false,revealed:[]}};
  const index=createSpatialIndex({walls:[],bounds:scene}),cache=createVisibilityCache({maxBytes:4096,maxEntries:4});
  for(let i=0;i<30;i++){
    scene.tokens=[{id:'private'+i,ownerId:'A',x:i+1,y:20,spatialProfile:{lightSources:[{id:'record'+i,activationId:'private-source'+i,kind:'light',range:{mode:'feet',feet:30},operation:'grant',activation:'automatic',sourceName:'secret',sourceType:'feature'}]}}];
    const q=visionForActor(createVisibilityContext({scene,index,cache}),{id:'A',role:'player'});
    q.canSeePoint(p(i+2,20));
    const metrics=cache.metrics();assert.ok(metrics.entries<=4);assert.ok(metrics.totalBytes<=4096);
  }
  const metrics=cache.metrics();assert.ok(metrics.byType.identity>0);metrics.byType.identity=999;metrics.bytes=Infinity;
  assert.ok(cache.metrics().byType.identity<=4);assert.ok(Number.isFinite(cache.metrics().bytes));
  cache.clear();assert.deepEqual(cache.stats(),{entries:0,bytes:0,hits:0,misses:0});assert.equal(cache.metrics().totalBytes,0);
});

// Break: too many emitters or caster rays escape the explicit aggregate/raster bounds.
test('light queries reject oversized or invalid emitter sets while client silhouettes retain ray budget',()=>{
  const scene=stressScene(),index=createSpatialIndex({walls:scene.walls,bounds:scene});
  assert.throws(()=>lightAtPoint(index,Array.from({length:65},(_,i)=>({id:String(i),x:5,y:5,radius:10})),p(10,10),'darkness'));
  for(const light of [{x:NaN,y:5,radius:10},{x:5,y:5,radius:Infinity},{x:5,y:5,radius:-1}])assert.throws(()=>lightAtPoint(index,[light],p(10,10),'darkness'));
  const tooMany=structuredClone(scene);tooMany.tokens.push({...tooMany.tokens[0],id:'extra'});
  assert.throws(()=>visionForActor(createVisibilityContext({scene:tooMany,index}),{id:'p0',role:'player'}));
  const extraEmitter=structuredClone(scene);extraEmitter.tokens[0].spatialProfile.lightSources=[{id:'extra-light',activationId:'extra-light',kind:'light',range:{mode:'feet',feet:20},operation:'grant',activation:'automatic',sourceName:'extra',sourceType:'feature'}];
  assert.throws(()=>visionForActor(createVisibilityContext({scene:extraEmitter,index}),{id:'p0',role:'player'}),'Free plus carried lights share the same 64-emitter bound.');
  const silhouette=castVisibility(index,{origin:p(20,20),radius:2000,bounds:scene});assert.ok(silhouette.rayCount<=4096);assert.ok(silhouette.rayCount>128);
});
