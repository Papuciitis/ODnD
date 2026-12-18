import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../tabletop/web/spatial-visibility.mjs';
import {createSpatialIndex} from '../tabletop/web/spatial-geometry.mjs';
import {normalizeSpatialProfile} from '../tabletop/web/spatial-sources.mjs';

const actor=id=>({id,role:'player'}),gm={id:'gm',role:'dm'},p=(x,y)=>({x,y});
const token=(id,ownerId,x,y,extra={})=>({id,ownerId,x,y,hidden:false,mobility:{mode:'walk',z:0},conditions:[],...extra});
const scene=(extra={})=>({width:200,height:200,gridSize:10,distancePerSquare:10,distanceUnit:'ft',ambient:'daylight',walls:[],lights:[],tokens:[],fog:{enabled:false,revealed:[]},...extra});
const wall={id:'wall',a:p(100,0),b:p(100,200)};
const profile=(extra={})=>normalizeSpatialProfile(extra);
const sense=(kind,feet,constraints)=>({kind,range:{mode:'feet',feet},...(constraints?{constraints}:{})});
const cap=(id,kind,feet,extra={})=>({id,activationId:id,kind,range:{mode:'feet',feet},operation:'grant',activation:'manual',sourceName:'Private source',sourceType:'inventory',binding:{id:'private-item',entryId:'private-entry'},...extra});
const view=(s,extra={})=>V.createVisibilityContext({scene:s,...extra});
const prepare=(s,who=actor('A'),extra={})=>V.visionForActor(view(s,extra),who);

test('dim, darkness and magical darkness distinguish lighting, darkvision, darksight, truesight and sonar',()=>{
  const a=token('a','A',20,50),b=token('b','B',40,50),s=scene({tokens:[a,b],ambient:'dim'});
  const check=(kind,visible)=>{
    a.grantedSenses=kind?{[kind]:30}:{};
    assert.equal(prepare(s).canSeeEntity(b),visible,kind);
    assert.equal(prepare(s).canSeePoint(b),visible,kind);
  };
  check(null,true);s.ambient='darkness';check('lowlight',false);check('darkvision',true);
  s.lights=[{id:'one',x:20,y:50,range:60}];check(null,true);
  s.ambient='magical';check(null,false);check('darkvision',false);
  assert.equal(prepare(s).canSeeMotion([a,b]),false,'A free light cannot disclose the path through magical darkness');
  assert.deepEqual(prepare(s).dto.lights,[]);
  for(const kind of ['truesight','darksight','echosight','blindsight'])check(kind,true);
  a.conditions=[{id:'deafened'}];check('echosight',false);check('blindsight',true);
  a.conditions=[{id:'blinded'}];check('truesight',false);check('echosight',true);
  s.walls=[wall];b.x=120;a.grantedSenses={echosight:200};assert.equal(prepare(s).canSeeEntity(b),false);
});

test('electrolocation needs two underwater bodies and a living target, metal gives only a cue and undead have a separate signature',()=>{
  const a=token('a','A',20,50,{grantedSenses:{electrolocation:20}}),b=token('b','B',40,50),s=scene({ambient:'darkness',tokens:[a,b]});
  const see=()=>prepare(s).perception();
  a.senseTraits={underwater:true};assert.deepEqual(see().outlines,[]);
  b.senseTraits={underwater:true};assert.deepEqual(see().outlines,[{...p(40,50),kind:'electrolocation'}]);
  assert.equal(prepare(s).canSeeEntity(b),false);assert.equal(prepare(s).canSeePoint(b),false);
  a.senseTraits.underwater=false;assert.equal(prepare(s).perception,null,'A dry observer has no active detector');
  a.senseTraits.underwater=true;b.movementProfile={traits:{creatureType:'Medium undead'}};assert.deepEqual(see().outlines,[]);
  a.grantedSenses={undeadsense:20};assert.equal(see().outlines[0].kind,'undeadsense');
  b.senseTraits.undead=false;assert.deepEqual(see().outlines,[]);
  a.grantedSenses={metalsense:20};b.senseTraits.metal=true;
  assert.deepEqual(see(),{outlines:[],nearby:['metalsense']});
  b.hidden=true;assert.deepEqual(see(),{outlines:[],nearby:[]});
  b.hidden=false;a.grantedSenses={weakness:20};b.hp=5;b.maxHp=5;
  assert.deepEqual(see().outlines,[]);b.hp=4;assert.equal(see().outlines[0].kind,'weakness');
  b.senseTraits.wounded=false;assert.deepEqual(see().outlines,[]);
});

test('aura reaches the near edge of a marked base and carries only its outline geometry, including Tiny and Colossal',()=>{
  const a=token('a','A',20,50,{grantedSenses:{aurasight:30}});
  const b=token('b','B',50,50,{senseTraits:{aura:true}}),s=scene({tokens:[a,b],ambient:'darkness'});
  const outlines=()=>prepare(s).perception().outlines;
  for(const [sizeCategory,size,radius] of [['Tiny',.5,1.75],['Small',1,2.8],['Medium',1,3.5],['Large',2,7],['Huge',3,10.5],['Gargantuan',4,14],['Colossal',6,21]]){
    Object.assign(b,{sizeCategory,size,x:50+radius});
    const [report]=outlines();
    assert.ok(report && Math.abs(report.radius-radius)<1e-8,sizeCategory);
    assert.deepEqual(report,{x:b.x,y:50,kind:'aurasight',radius:report.radius});
    assert.equal(prepare(s).canSeeEntity(b),false);
    b.x+=.1;assert.deepEqual(outlines(),[]);
  }
  b.x=60;s.walls=[{id:'cut',a:p(33,0),b:p(33,100)}];assert.deepEqual(outlines(),[]);
  s.walls=[];s.fog.enabled=true;assert.deepEqual(outlines(),[]);
  s.fog.enabled=false;b.hidden=true;assert.deepEqual(outlines(),[]);
});

test('target-specific senses require qualifying bodies, same contact, unblocked LOS and revealed squares',()=>{
  const a=token('a','A',20,50),b=token('b','B',40,50),s=scene({ambient:'darkness',tokens:[a,b]});
  for(const [kind,key] of Object.entries({aurasight:'aura',heatvision:'warm',lifesight:'living',bloodsense:'blood',movement:'moving',woodsense:'vegetation',websense:'web'})){
    const read=()=>prepare(s).perception().outlines;
    a.grantedSenses={[kind]:30};a.senseTraits={};b.senseTraits={[key]:false};assert.deepEqual(read(),[]);
    b.senseTraits[key]=true;
    if(['web','vegetation'].includes(key)){assert.deepEqual(read(),[]);a.senseTraits[key]=true;}
    assert.deepEqual(read(),[{x:40,y:50,kind,...(kind==='aurasight'?{radius:3.5}:{})}]);assert.equal(prepare(s).canSeeEntity(b),false);
    s.fog.enabled=true;assert.deepEqual(read(),[]);s.fog.enabled=false;
    a.grantedSenses[kind]=10;assert.deepEqual(read(),[]);
  }
  a.grantedSenses={etherealsight:50};b.conditions=[{id:'ethereal'}];
  assert.deepEqual(prepare(s).perception().outlines,[{x:40,y:50,kind:'etherealsight'}]);
  b.conditions=[{id:'invisible'}];s.ambient='daylight';assert.equal(prepare(s).canSeeEntity(b),false);
  a.grantedSenses={'see-invisible':30};assert.equal(prepare(s).canSeeEntity(b),true);
  b.senseTraits={mist:true};assert.equal(prepare(s).canSeeEntity(b),false);
  a.grantedSenses.mistsight=25;assert.equal(prepare(s).canSeeEntity(b),true);
  s.ambient='darkness';assert.equal(prepare(s).canSeeEntity(b),false);
});

// Break: daylight-only policy leaks unlit terrain, or illumination bypasses opaque/manual fog.
test('ordinary sight needs permitted illumination in darkness and cannot cross walls or manual fog',()=>{
  const s=scene({ambient:'darkness',walls:[wall],tokens:[token('a','A',20,50)],lights:[{id:'free',x:30,y:50,range:20}]});
  const c=view(s);
  assert.equal(V.canActorSeePoint(c,actor('A'),p(60,50)),false);
  assert.equal(V.canActorSeePoint(c,actor('A'),p(40,50)),true);
  assert.equal(V.canActorSeePoint(c,actor('A'),p(130,50)),false);
  s.lights=[{id:'across',x:130,y:50,range:150}];
  assert.equal(V.canActorSeePoint(c,actor('A'),p(40,50)),false);
  s.ambient='daylight';assert.equal(V.canActorSeePoint(c,actor('A'),p(60,50)),true);
  s.fog={enabled:true,revealed:[]};assert.equal(V.canActorSeePoint(c,actor('A'),p(60,50)),false);
});

// Break: finite terrain senses become infinite, hidden ownership becomes sight, or empty private profiles restore blindness.
test('finite visual senses obey range LOS and preserved normalVision false baseline',()=>{
  const a=token('a','A',20,50,{normalVision:false,spatialProfile:profile({normalVision:false,automaticSenses:[sense('darkvision',30)]})});
  const s=scene({ambient:'darkness',walls:[wall],tokens:[a]}),c=view(s);
  assert.equal(V.canActorSeePoint(c,actor('A'),p(50,50)),true);
  assert.equal(V.canActorSeePoint(c,actor('A'),p(51,50)),false);
  s.ambient='daylight';a.spatialProfile=profile();assert.equal(V.canActorSeePoint(c,actor('A'),p(30,50)),false);
  a.spatialProfile=profile({automaticSenses:[sense('truesight',150)]});assert.equal(V.canActorSeePoint(c,actor('A'),p(130,50)),false);
  a.hidden=true;assert.equal(V.canActorSeePoint(c,actor('A'),p(30,50)),false);
});

// Break: ordinary/darkvision sees invisible bodies, truesight is lost, or owned-body exception reveals terrain.
test('invisible entities need explicit precise senses while own bodies and GM overview stay independent',()=>{
  const a=token('a','A',20,50,{spatialProfile:profile({automaticSenses:[sense('darkvision',60)]})});
  const other=token('b','B',40,50,{conditions:[{id:'invisible'}]}),s=scene({ambient:'darkness',tokens:[a,other]});
  assert.equal(prepare(s).canSeeEntity(other),false);
  a.spatialProfile=profile({automaticSenses:[sense('truesight',20)]});assert.equal(prepare(s).canSeeEntity(other),true);
  other.x=41;assert.equal(prepare(s).canSeeEntity(other),false);
  a.conditions=[{id:'blinded'}];assert.equal(prepare(s).canSeeEntity(a),true);assert.equal(prepare(s).canSeePoint(a),false);
  other.hidden=true;other.ownerId='A';assert.equal(prepare(s).canSeeEntity(other),false);
  const overview=prepare(s,gm);assert.equal(overview.canSeeEntity(other),true);assert.equal(overview.canSeePoint(p(199,199)),true);
  assert.deepEqual(overview.dto,{overview:true,ambient:'darkness',observers:[],senses:[],lights:[]});
});

test('sonar terrain requires hearing when declared, tremors require contact, imprecision never reveals a body',()=>{
  const a=token('a','A',20,50,{normalVision:false,spatialProfile:profile({normalVision:false,automaticSenses:[sense('echosight',90,{hearing:true})]})});
  const b=token('b','B',40,50,{conditions:[{id:'invisible'}]}),s=scene({tokens:[a,b],walls:[wall]});
  assert.equal(prepare(s).canSeeEntity(b),true);assert.equal(prepare(s).canSeePoint(b),true);assert.deepEqual(prepare(s).dto.senses,[{x:20,y:50,radius:90,mode:'sonar'}]);
  a.conditions=[{id:'deafened'}];assert.equal(prepare(s).canSeeEntity(b),false);
  a.conditions=[{id:'blinded'}];assert.equal(prepare(s).canSeeEntity(b),true,'Blinded does not disable hearing.');
  a.spatialProfile=profile({normalVision:false,automaticSenses:[sense('tremorsense',100,{grounded:true})]});
  assert.equal(prepare(s).canSeeEntity(b),true);
  for(const mobility of [{mode:'fly',z:0},{mode:'hover',z:0},{mode:'swim',z:0},{mode:'climb',z:1}]){b.mobility=mobility;assert.equal(prepare(s).canSeeEntity(b),false);}
  b.mobility={mode:'burrow',z:4};assert.equal(prepare(s).canSeeEntity(b),true);
  a.mobility={mode:'fly',z:0};assert.equal(prepare(s).canSeeEntity(b),false);
  a.mobility={mode:'walk',z:0};b.mobility={mode:'walk',z:0};b.x=120;assert.equal(prepare(s).canSeeEntity(b),false);
  b.x=40;a.spatialProfile=profile({normalVision:false,automaticSenses:[sense('blindsight',100,{imprecise:true})]});assert.equal(prepare(s).canSeeEntity(b),false);
});

// Break: manual sources autoactivate, source loss persists, or range override typed arithmetic is duplicated/lost.
test('active sources and explicit unknown-range overrides use current canonical helper results',()=>{
  const unresolved={...cap('unknown','darkvision',0),range:{mode:'unknown'},activation:'automatic',label:'Unknown vision',reason:'unknown-range'};
  const a=token('a','A',20,50,{normalVision:false,spatialProfile:profile({normalVision:false,activatableSenses:[cap('spell','truesight',10)],automaticSenses:[{
    ...sense('darkvision',120),terms:[{id:'extension',operation:'gain-or-extend',range:{mode:'feet',feet:120}}]
  }],unresolved:[unresolved]})});
  const s=scene({width:400,tokens:[a],ambient:'darkness'});
  // The actual typed helper retains base30 + gain-or-extend120, then restores its printed120 fallback on clear.
  a.spatialRangeOverrides={unknown:30};assert.equal(prepare(s).canSeePoint(p(170,50)),true);assert.equal(prepare(s).canSeePoint(p(171,50)),false);
  a.spatialRangeOverrides={};assert.equal(prepare(s).canSeePoint(p(140,50)),true);assert.equal(prepare(s).canSeePoint(p(141,50)),false);
  const b=token('b','B',25,50,{conditions:[{id:'invisible'}]});s.tokens.push(b);
  assert.equal(prepare(s).canSeeEntity(b),false);a.activeSpatialSources=['spell'];assert.equal(prepare(s).canSeeEntity(b),true);
  a.spatialProfile=profile({normalVision:false});assert.equal(prepare(s).canSeeEntity(b),false);assert.equal(prepare(s).canSeePoint(p(30,50)),false);
});

// Break: private carried source provenance leaks, hidden carriers light the scene, or emitter origin needs recursive illumination.
test('carried emitters are recipient-permitted opaque proxies independent of invisible carrier bodies',()=>{
  const a=token('a','A',20,50),b=token('private-carrier','B',40,50,{
    conditions:[{id:'invisible'}],spatialProfile:profile({lightSources:[cap('private-activation','light',20,{
      bands:[{key:'bright',range:{mode:'feet',feet:10}},{key:'dim',range:{mode:'feet',feet:20}}]
    })]})
  }),s=scene({ambient:'darkness',tokens:[a,b]});
  const cache=V.createVisibilityCache();assert.equal(prepare(s,actor('A'),{cache}).dto.lights.length,0);
  b.activeSpatialSources=['private-activation'];const prepared=prepare(s,actor('A'),{cache}),light=prepared.dto.lights[0];
  assert.equal(prepared.canSeePoint(p(55,50)),true);assert.equal(prepared.canSeeEntity(b),false);
  assert.match(light.id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
  assert.deepEqual(Object.keys(light).sort(),['bands','id','radius','x','y']);assert.deepEqual(light.bands,[{key:'bright',radius:10},{key:'dim',radius:20}]);
  assert.equal(JSON.stringify(prepared.dto).includes('private'),false);
  b.spatialProfile.lightSources[0].id='changed-tier-record';assert.equal(prepare(s,actor('A'),{cache}).dto.lights[0].id,light.id);
  b.hidden=true;assert.equal(prepare(s,actor('A'),{cache}).dto.lights.length,0);
  b.hidden=false;s.fog={enabled:true,revealed:[102]};assert.equal(prepare(s,actor('A'),{cache}).dto.lights.length,0);
  assert.equal(prepare(s,actor('B'),{cache}).dto.lights.length,1,'Ownership permits an otherwise fog-concealed emitter.');
});

// Break: recipient A primes an illumination answer that grants B an omitted carried light.
test('same cache respects reversed recipient emitter sets ambient movement and range changes',()=>{
  const a=token('a','A',20,50),b=token('b','B',160,50),carrier=token('secret','C',40,50,{spatialProfile:profile({lightSources:[cap('torch','light',180,{activation:'automatic'})]})});
  const s=scene({ambient:'darkness',walls:[wall],tokens:[a,b,carrier]}),index=createSpatialIndex({walls:s.walls,bounds:s}),cache=V.createVisibilityCache();
  const check=(order)=>{for(const id of order){const q=prepare(s,actor(id),{index,cache});assert.equal(q.dto.lights.length,id==='A'?1:0);assert.equal(q.canSeePoint(p(170,50)),false);}};
  check(['A','B']);check(['B','A']);
  // B can physically see this point but cannot use A's permitted emitter, even with no light wall crossing.
  s.walls=[];const open=createSpatialIndex({walls:[],bounds:s});b.normalVision=false;
  b.spatialProfile=profile({normalVision:false,automaticSenses:[sense('darkvision',5)]});
  const qa=prepare(s,actor('A'),{index:open,cache});assert.equal(qa.canSeePoint(p(170,50)),true);
  const qb=prepare(s,actor('B'),{index:open,cache});assert.equal(qb.dto.lights.length,0);assert.equal(qb.canSeePoint(p(170,50)),false);
  b.normalVision=true;b.spatialProfile=profile();s.tokens=[b];
  assert.equal(prepare(s,actor('B'),{index:open,cache}).canSeePoint(p(170,50)),false);
  s.ambient='daylight';assert.equal(prepare(s,actor('B'),{index:open,cache}).canSeePoint(p(170,50)),true);
  s.ambient='darkness';s.lights=[{id:'same',x:170,y:50,range:5}];assert.equal(prepare(s,actor('B'),{index:open,cache}).canSeePoint(p(170,50)),true);
  s.lights[0].x=190;assert.equal(prepare(s,actor('B'),{index:open,cache}).canSeePoint(p(170,50)),false);
  s.lights[0].range=20;assert.equal(prepare(s,actor('B'),{index:open,cache}).canSeePoint(p(170,50)),true);
});

// Break: A's owned fog-concealed torch illuminates B's visible target through a warm shared final-answer cache.
test('A-only owned concealed emitters cannot illuminate B in either warm-cache ordering',()=>{
  const a=token('a','A',20,50,{spatialProfile:profile({lightSources:[cap('owned','light',180,{activation:'automatic'})]})});
  const s=scene({ambient:'darkness',tokens:[a,token('b','B',160,50)],fog:{enabled:true,revealed:[117]}});
  // Cell 117 is x=17,y=5; emitter cell 102 is intentionally not manually revealed.
  const index=createSpatialIndex({walls:[],bounds:s}),cache=V.createVisibilityCache();
  for(const order of [['A','B'],['B','A'],['A','B']])for(const id of order){
    const q=prepare(s,actor(id),{index,cache});
    assert.equal(q.dto.lights.length,id==='A'?1:0);
    assert.equal(q.canSeePoint(p(170,50)),id==='A');
    assert.equal(q.canSeeEntity(token('target','C',170,50)),id==='A');
  }
});

// Break: reconciling retained identities from only one recipient's permitted subset churns another live source.
test('recipient ordering preserves all live opaque identities without sharing concealed emitters',()=>{
  const a=token('private-a','A',20,50,{spatialProfile:profile({lightSources:[cap('source-a','light',100,{activation:'automatic'})]})});
  const b=token('private-b','B',160,50,{spatialProfile:profile({lightSources:[cap('source-b','light',100,{activation:'automatic'})]})});
  const s=scene({mapAsset:'map',ambient:'darkness',tokens:[a,b],fog:{enabled:true,revealed:[]}}),cache=V.createVisibilityCache(),ids=new Map();
  for(const order of [['A','B'],['B','A'],['A','B']])for(const id of order){
    const q=prepare(s,actor(id),{cache});assert.equal(q.dto.lights.length,1);
    if(ids.has(id))assert.equal(q.dto.lights[0].id,ids.get(id));else ids.set(id,q.dto.lights[0].id);
    assert.deepEqual(Object.keys(q.dto.lights[0]).sort(),['id','radius','x','y']);assert.equal(JSON.stringify(q.dto).includes('private'),false);
    assert.equal(q.canSeePoint(p(90,50)),false,'Retained identity is not retained terrain authorization.');
  }
  assert.notEqual(ids.get('A'),ids.get('B'));assert.equal(cache.metrics().byType.identity,2);
});

// Break: pinning source identities indefinitely keeps obsolete hidden/source/owner/map bindings in the payload.
test('current hidden source ownership and map changes revoke and release carried identities',()=>{
  const carrier=token('private-carrier','A',20,50,{spatialProfile:profile({lightSources:[cap('private-source','light',100,{activation:'automatic'})]})});
  const s=scene({mapAsset:'map-a',ambient:'darkness',tokens:[carrier],fog:{enabled:true,revealed:[]}}),cache=V.createVisibilityCache();
  const q=id=>prepare(s,actor(id),{cache}),initial=q('A').dto.lights[0].id;
  assert.equal(q('B').dto.lights.length,0);carrier.hidden=true;assert.equal(q('A').dto.lights.length,0);assert.equal(cache.metrics().byType.identity,0);
  carrier.hidden=false;assert.equal(q('A').dto.lights.length,1);assert.equal(q('B').dto.lights.length,0);
  const saved=carrier.spatialProfile;carrier.spatialProfile=profile();assert.equal(q('A').dto.lights.length,0);assert.equal(cache.metrics().byType.identity,0);
  carrier.spatialProfile=saved;assert.equal(q('A').dto.lights.length,1);carrier.ownerId='B';assert.equal(q('A').dto.lights.length,0);
  const reassigned=q('B').dto.lights[0].id;assert.notEqual(reassigned,initial);assert.equal(cache.metrics().byType.identity,1);
  s.mapAsset='map-b';assert.notEqual(q('B').dto.lights[0].id,reassigned);assert.equal(cache.metrics().byType.identity,1);
  s.tokens=[];assert.equal(q('B').dto.lights.length,0);assert.equal(cache.metrics().byType.identity,0);
});

// Break: Blinded keeps visual source channels or the proxy-origin exception invents extra visual range.
test('Blinded disables every visual channel and finite observers cannot expose distant carried origins',()=>{
  const a=token('a','A',20,50,{normalVision:false,spatialProfile:profile({normalVision:false,automaticSenses:[sense('truesight',10)]})});
  const b=token('b','B',31,50,{spatialProfile:profile({lightSources:[cap('light','light',100,{activation:'automatic'})]})});
  const s=scene({ambient:'darkness',tokens:[a,b]});assert.equal(prepare(s).dto.lights.length,0);
  b.x=30;assert.equal(prepare(s).dto.lights.length,1);
  a.conditions=[{id:'blinded'}];const q=prepare(s);assert.deepEqual(q.dto.observers,[]);assert.deepEqual(q.dto.senses,[]);assert.deepEqual(q.dto.lights,[]);assert.equal(q.canSeePoint(p(21,50)),false);
});

// Break: DTO retains mutable private inputs, feet/meters use different scale, or no observer gets terrain.
test('recipient DTO is copied bounded world geometry and invalid or observerless roles fail closed',()=>{
  const s=scene({distancePerSquare:3.048,distanceUnit:'m',tokens:[token('a','A',20,50,{spatialProfile:profile({automaticSenses:[sense('darkvision',20)]})})],lights:[{id:'free',x:40,y:50,range:20}]});
  const before=JSON.stringify(s),q=prepare(s);assert.equal(q.dto.senses[0].radius,20);assert.equal(q.dto.lights[0].radius,20);
  q.dto.lights[0].x=999;q.dto.senses[0].radius=999;assert.equal(JSON.stringify(s),before);
  assert.equal(prepare(s,actor('unassigned')).canSeePoint(p(20,50)),false);assert.deepEqual(prepare(s,actor('unassigned')).dto.observers,[]);
  for(const who of [{role:'player'}, {id:'A',role:'invalid'},null]){const empty=prepare(s,who);assert.equal(empty.canSeePoint(p(20,50)),false);assert.equal(empty.canSeeEntity(s.tokens[0]),false);}
  for(const point of [p(NaN,50),p(-1,50),p(201,50),{x:20,y:50,z:Infinity},null])assert.equal(q.canSeePoint(point),false);
});

// Break: public light queries rasterize or omit emitter positions/ranges/ambient/index identity from final memo keys.
test('lightAtPoint is exact physical illumination with complete set keys and daylight bypass',()=>{
  const bounds={width:200,height:200},index=createSpatialIndex({walls:[wall],bounds}),cache=V.createVisibilityCache();
  const lights=[{id:'x',x:20,y:50,radius:100}];
  assert.equal(V.lightAtPoint(index,lights,p(60,50),'darkness',cache),true);
  assert.equal(V.lightAtPoint(index,[],p(60,50),'darkness',cache),false);
  assert.equal(V.lightAtPoint(index,lights,p(120,50),'darkness',cache),false);
  assert.equal(V.lightAtPoint(index,[],p(120,50),'daylight',cache),true);
  lights[0].radius=10;assert.equal(V.lightAtPoint(index,lights,p(60,50),'darkness',cache),false);
  const open=createSpatialIndex({walls:[],bounds});lights[0].radius=150;assert.equal(V.lightAtPoint(open,lights,p(120,50),'darkness',cache),true);
});
