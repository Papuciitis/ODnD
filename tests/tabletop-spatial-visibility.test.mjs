import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpatialIndex,lineOfSight} from '../tabletop/web/spatial-geometry.mjs';
import {createVisibilityContext,canActorSeePoint,canActorSeeEntity,castVisibility,createVisibilityCache} from '../tabletop/web/spatial-visibility.mjs';

const point=(x,y)=>({x,y});
const wall=(id,ax,ay,bx,by)=>({id,a:point(ax,ay),b:point(bx,by)});
const actor=id=>({id,role:'player'}),gm={id:'dm',role:'dm'};
const token=(id,ownerId,x,y,extra={})=>({id,ownerId,x,y,hidden:false,...extra});
const scene=(extra={})=>({width:100,height:100,gridSize:10,mapAsset:'map',spatialRevision:2,walls:[],tokens:[],fog:{enabled:false,revealed:[]},...extra});
const context=(source,extra={})=>createVisibilityContext({scene:source,...extra});
const counted=index=>{
  const counts={queries:0,candidates:0};
  return {counts,index:{bounds:index.bounds,revision:index.revision,query(area){const found=index.query(area);counts.queries++;counts.candidates+=found.length;return found;}}};
};
const near=(actual,want)=>assert.ok(Math.abs(actual-want)<1e-6,`${actual} should equal ${want}`);
const insidePolygon=(points,p)=>{
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a.y>p.y)!==(b.y>p.y) && p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
};

// Break: shared/manual-fog-only vision reveals the other player's side of an opaque partition.
test('individual committed observers see only their own side while GM has overview',()=>{
  const source=scene({walls:[wall('partition',50,0,50,100)],tokens:[token('a','A',20,50),token('b','B',80,50)]});
  const view=context(source);
  for(const [who,left,right] of [[actor('A'),true,false],[actor('B'),false,true],[gm,true,true]]){
    assert.equal(canActorSeePoint(view,who,point(30,50)),left);
    assert.equal(canActorSeePoint(view,who,point(70,50)),right);
    assert.equal(canActorSeeEntity(view,who,source.tokens[0]),left);
    assert.equal(canActorSeeEntity(view,who,source.tokens[1]),right);
  }
  assert.equal(canActorSeePoint(view,actor('unassigned'),point(20,50)),false);
  assert.equal(canActorSeeEntity(view,gm,{x:20,y:50,hidden:true}),true);
});

// Break: an owned-body exception incorrectly becomes terrain vision, or hidden owned bodies become observers.
test('owned-body presence stays independent of terrain and hidden owned tokens never grant sight',()=>{
  const owned=token('a','A',20,50),hidden=token('hidden','A',80,50,{hidden:true});
  const source=scene({tokens:[owned,hidden],fog:{enabled:true,revealed:[]}}),view=context(source);
  assert.equal(canActorSeeEntity(view,actor('A'),owned),true);
  assert.equal(canActorSeePoint(view,actor('A'),owned),false);
  assert.equal(canActorSeeEntity(view,actor('A'),hidden),false);
  source.tokens=[hidden];source.fog.enabled=false;
  assert.equal(canActorSeePoint(view,actor('A'),point(80,50)),false);
  assert.equal(canActorSeeEntity(view,actor('A'),token('other','B',80,50)),false);
});

// Break: cached role/ownership/fog decisions keep granting sight after an authority change.
test('reassignment removal hidden changes and fog are checked fresh around the same physical cache',()=>{
  const source=scene({tokens:[token('a','A',20,50)]}),cache=createVisibilityCache(),view=context(source,{cache});
  const target=point(30,50);
  assert.equal(canActorSeePoint(view,actor('A'),target),true);
  assert.equal(canActorSeePoint(view,actor('A'),target),true);
  assert.ok(cache.stats().hits>0);
  source.tokens[0].ownerId='B';assert.equal(canActorSeePoint(view,actor('A'),target),false);
  assert.equal(canActorSeePoint(view,actor('B'),target),true);
  const other=token('other','C',30,50);
  assert.equal(canActorSeeEntity(view,actor('B'),other),true);
  other.hidden=true;assert.equal(canActorSeeEntity(view,actor('B'),other),false);
  source.tokens[0].hidden=true;assert.equal(canActorSeePoint(view,actor('B'),target),false);
  source.tokens[0].hidden=false;source.fog={enabled:true,revealed:[]};assert.equal(canActorSeePoint(view,actor('B'),target),false);
  source.fog.revealed=[53];assert.equal(canActorSeePoint(view,actor('B'),target),true);
  source.tokens=[];assert.equal(canActorSeePoint(view,actor('B'),target),false);
  const changingRole={id:'B',role:'dm'};assert.equal(canActorSeePoint(view,changingRole,target),true);
  changingRole.role='player';assert.equal(canActorSeePoint(view,changingRole,target),false);
  source.tokens=[token('unowned',null,20,50)];source.fog.enabled=false;
  assert.equal(canActorSeePoint(view,{role:'player'},target),false);
});

// Break: wrapping the right/bottom map boundary to another fog cell can reveal a concealed edge.
test('manual fog uses its physical edge cell and rejects invalid points before ownership exceptions',()=>{
  const source=scene({tokens:[token('a','A',5,5)],fog:{enabled:true,revealed:[99]}}),view=context(source);
  assert.equal(canActorSeePoint(view,actor('A'),point(100,100)),true);
  assert.equal(canActorSeePoint(view,actor('A'),point(99,99)),true);
  assert.equal(canActorSeePoint(view,actor('A'),point(0,0)),false);
  for(const p of [point(-1,5),point(5,-1),point(101,50),point(50,101),point(NaN,50),point(50,Infinity),{x:5,y:5,z:NaN},null]){
    assert.equal(canActorSeePoint(view,actor('A'),p),false);
    assert.equal(canActorSeePoint(view,gm,p),false);
    assert.equal(canActorSeeEntity(view,actor('A'),{...p,ownerId:'A'}),false);
  }
  assert.equal(canActorSeePoint(view,gm,point(0,100)),true);
});

// Break: visibility's own epsilon/contact policy diverges from authoritative opaque geometry.
test('point visibility preserves exact endpoint origin collinear and boundary wall semantics',()=>{
  const source=scene({walls:[wall('short',50,20,50,80)],tokens:[token('a','A',20,20)]}),view=context(source);
  assert.equal(canActorSeePoint(view,actor('A'),point(50,20)),false,'An opaque endpoint blocks.');
  assert.equal(canActorSeePoint(view,actor('A'),point(80,20)),false,'A ray through an endpoint blocks.');
  assert.equal(canActorSeePoint(view,actor('A'),point(80,19)),true);
  source.tokens[0].x=50;source.tokens[0].y=30;
  assert.equal(canActorSeePoint(view,actor('A'),point(50,70)),false,'A collinear wall is opaque.');
  assert.equal(canActorSeePoint(view,actor('A'),point(20,30)),false,'Origin contact is opaque.');
  assert.equal(canActorSeePoint(view,actor('A'),point(50,30)),true,'The same point requires no wall crossing.');
  const boundary=context(scene({walls:[wall('edge',0,0,0,100)],tokens:[token('a','A',20,20)]}));
  assert.equal(canActorSeePoint(boundary,actor('A'),point(0,20)),false);
});

// Break: per-recipient cache copies repeat unchanged physical work or share results across new index identity.
test('equivalent views and reversed sight use physical memo while replacement index clears it',()=>{
  const physical=counted(createSpatialIndex({walls:[],bounds:{width:100,height:100}})),cache=createVisibilityCache();
  const source=scene({tokens:[token('a','A',20,20)]});
  assert.equal(canActorSeePoint(context(source,{index:physical.index,cache}),actor('A'),point(40,40)),true);
  assert.equal(physical.counts.queries,1);
  const changed=structuredClone(source);changed.tokens[0].hp=4;changed.chat=['message'];
  assert.equal(canActorSeePoint(context(changed,{index:physical.index,cache}),actor('A'),point(40,40)),true);
  changed.tokens[0].x=40;changed.tokens[0].y=40;
  assert.equal(canActorSeePoint(context(changed,{index:physical.index,cache}),actor('A'),point(20,20)),true);
  assert.equal(physical.counts.queries,1);assert.deepEqual(cache.stats(),{entries:1,bytes:cache.stats().bytes,hits:2,misses:1});
  const blocked=createSpatialIndex({walls:[wall('new',30,0,30,100)],bounds:{width:100,height:100}});
  assert.equal(canActorSeePoint(context(source,{index:blocked,cache}),actor('A'),point(40,40)),false);
  assert.equal(cache.stats().entries,1);assert.equal(cache.stats().misses,2);
});

// Break: keeping every queried pair exceeds explicit cache budgets; mutating stats corrupts eviction accounting.
test('entry and byte limits evict physical memo without changing answers and stats are copied',()=>{
  const source=scene({walls:[wall('partition',50,0,50,100)],tokens:[token('a','A',10,10)]}),cache=createVisibilityCache({maxEntries:1,maxBytes:1024}),view=context(source,{cache});
  assert.equal(canActorSeePoint(view,actor('A'),point(20,20)),true);
  assert.equal(canActorSeePoint(view,actor('A'),point(70,30)),false);
  assert.equal(canActorSeePoint(view,actor('A'),point(20,20)),true);
  assert.equal(cache.stats().entries,1);assert.equal(cache.stats().misses,3);assert.ok(cache.stats().bytes<=1024);
  const snapshot=cache.stats();snapshot.entries=900;snapshot.bytes=900;assert.equal(cache.stats().entries,1);
  cache.clear();assert.deepEqual(cache.stats(),{entries:0,bytes:0,hits:0,misses:0});
  const byteBounded=createVisibilityCache({maxEntries:10,maxBytes:320}),byteView=context(source,{cache:byteBounded});
  for(const [p,want] of [[point(20,20),true],[point(70,30),false],[point(20,20),true]])assert.equal(canActorSeePoint(byteView,actor('A'),p),want);
  assert.equal(byteBounded.stats().entries,1);assert.equal(byteBounded.stats().misses,3);assert.ok(byteBounded.stats().bytes<=320);
  for(const limits of [{maxBytes:1},{maxEntries:0}]){
    const disabled=createVisibilityCache(limits),other=context(source,{cache:disabled});
    assert.equal(canActorSeePoint(other,actor('A'),point(70,20)),false);
    assert.equal(canActorSeePoint(other,actor('A'),point(70,20)),false);
    assert.equal(disabled.stats().entries,0);assert.equal(disabled.stats().misses,2);
  }
  for(const limits of [{maxBytes:Infinity},{maxBytes:-1},{maxEntries:1.5},{maxEntries:NaN}])assert.throws(()=>createVisibilityCache(limits));
});

// Break: a caster without enough regular rays returns a triangle/square instead of a usable empty-room silhouette.
test('empty-wall casting returns an ordered copied circular silhouette clipped to map bounds',()=>{
  const bounds={width:100,height:100},index=createSpatialIndex({walls:[],bounds}),origin=point(50,50);
  const result=castVisibility(index,{origin,radius:20,bounds});
  assert.ok(result.points.length>=64);assert.ok(result.rayCount<=4096);assert.ok(result.rayCount>=result.points.length);
  for(const p of result.points){near(Math.hypot(p.x-50,p.y-50),20);assert.deepEqual(Object.keys(p).sort(),['x','y']);}
  assert.ok(insidePolygon(result.points,point(50,50)));assert.ok(insidePolygon(result.points,point(68,50)));
  assert.equal(insidePolygon(result.points,point(71,50)),false);
  origin.x=1;bounds.width=1;near(result.points[0].x,70);
  const clipped=castVisibility(index,{origin:point(10,10),radius:200,bounds:{width:100,height:100}});
  for(const p of clipped.points)assert.ok(p.x>=0 && p.x<=100 && p.y>=0 && p.y<=100);
  for(const p of [point(0,0),point(100,0),point(100,100),point(0,100)])assert.ok(clipped.points.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<1e-6));
});

// Break: omitting wall endpoints/angle offsets sees through a corner or cuts away the opening beside it.
test('wall silhouettes stop at opaque faces and retain endpoint openings consistently with exact LOS',()=>{
  const bounds={width:100,height:100},index=createSpatialIndex({walls:[wall('partition',50,20,50,80)],bounds}),origin=point(20,50);
  const {points}=castVisibility(index,{origin,radius:120,bounds});
  for(const p of points)assert.ok(p.x>=0 && p.x<=100 && p.y>=0 && p.y<=100 && Math.hypot(p.x-20,p.y-50)<=120+1e-6);
  assert.ok(points.some(p=>Math.hypot(p.x-50,p.y-20)<1e-6));
  assert.ok(points.some(p=>Math.hypot(p.x-50,p.y-80)<1e-6));
  for(const [p,want] of [[point(30,50),true],[point(80,50),false],[point(60,5),true],[point(60,95),true]]){
    assert.equal(insidePolygon(points,p),want);assert.equal(lineOfSight(index,origin,p),want);
  }
});

// Break: full-wall scans or unbounded endpoint sampling grow a 512-wall scene past the per-origin work budget.
test('512-wall casting stays within 4096 rays and meaningfully queries indexed candidates',()=>{
  const bounds={width:1000,height:1000};
  const walls=Array.from({length:512},(_,i)=>wall(String(i),i%32*30+20,Math.floor(i/32)*60+15,i%32*30+25,Math.floor(i/32)*60+25));
  const physical=counted(createSpatialIndex({walls,bounds}));
  const result=castVisibility(physical.index,{origin:point(501,501),radius:1000,bounds});
  assert.ok(result.rayCount>1000,'The stress case actually casts endpoint rays.');
  assert.ok(result.rayCount<=4096);assert.ok(result.points.length>0);
  assert.ok(physical.counts.queries>=result.rayCount,'Ray intersections use the indexed query seam.');
  assert.ok(physical.counts.candidates<result.rayCount*512/2,'Most rays avoid a complete 512-wall scan.');
});

// Break: malformed numeric input creates NaN polygon vertices or mutates a caller's immutable scene/index.
test('casting rejects invalid inputs and normal visibility leaves frozen inputs untouched',()=>{
  const bounds=Object.freeze({width:100,height:100}),index=createSpatialIndex({walls:[],bounds});
  for(const args of [
    {origin:point(NaN,20),radius:10,bounds},{origin:point(-1,20),radius:10,bounds},
    {origin:point(20,20),radius:-1,bounds},{origin:point(20,20),radius:Infinity,bounds},
    {origin:point(20,20),radius:10,bounds:{width:0,height:100}},
    {origin:point(20,20),radius:10,bounds:{width:100,height:NaN}},
    {origin:{x:20,y:20,z:Infinity},radius:10,bounds}
  ])assert.throws(()=>castVisibility(index,args));
  const source=scene({tokens:[Object.freeze(token('a','A',20,20))]});
  Object.freeze(source.tokens);Object.freeze(source.fog.revealed);Object.freeze(source.fog);Object.freeze(source.walls);Object.freeze(source);
  const before=JSON.stringify(source),view=context(source,{index});
  assert.equal(canActorSeePoint(view,Object.freeze(actor('A')),Object.freeze(point(30,30))),true);
  assert.equal(canActorSeeEntity(view,Object.freeze(actor('A')),source.tokens[0]),true);
  assert.ok(castVisibility(index,{origin:Object.freeze(point(20,20)),radius:10,bounds}).points.length>0);
  assert.equal(JSON.stringify(source),before);
  assert.deepEqual(castVisibility(index,{origin:point(20,20),radius:0,bounds}),{points:[point(20,20)],rayCount:0});
});
