import test from 'node:test';
import assert from 'node:assert/strict';
import {planRoute} from '../tabletop/web/route-planner.mjs';
import {createSpatialIndex,firstWallContact} from '../tabletop/web/spatial-geometry.mjs';
import {routeCells} from '../tabletop/web/route-preview.mjs';

const p=(x,y,z=0)=>({x,y,z});
const base={width:100,height:100,gridSize:10,distancePerSquare:5,distanceUnit:'ft',walls:[],fog:{enabled:false,revealed:[]}};
const token={id:'walker',size:1};
const wall={id:'barrier',a:{x:50,y:20},b:{x:50,y:80}};
function plan(scene,points,options={}){return planRoute({scene,token,points,index:createSpatialIndex({walls:scene.walls,bounds:scene}),footprint:5,metric:'straight',dm:true,...options});}
function legal(scene,path,{radius=5,fog=false}={}){
  const index=createSpatialIndex({walls:scene.walls,bounds:scene}),revealed=new Set(scene.fog.revealed);
  for(let i=1;i<path.length;i++){
    assert.equal(firstWallContact(index,{from:path[i-1],to:path[i],radius}),null,'Every planned leg clears the actual footprint.');
    if(fog)for(const id of routeCells(path[i-1],path[i],scene))assert.ok(revealed.has(id),'Every supercover tile must be revealed.');
  }
}

// Break: rerouting a legal line adds needless cost or changes the exact committed start.
test('a legal direct path and its manual anchors remain exact without mutating input',()=>{
  const points=[p(13.2,17.4,2),p(75,35,4),p(75,85,4)],before=structuredClone(points);
  const result=plan(base,points);assert.deepEqual(result,before);assert.notEqual(result,points);assert.deepEqual(points,before);
});

// Break: returning the blocked chord instead of finding a legal path keeps an ordinary reachable target unusable.
test('a blocking wall is detoured on snapped cells while keeping the requested destination',()=>{
  const scene={...base,walls:[wall]},points=[p(25,45),p(75,45)],path=plan(scene,points);
  assert.ok(path.length>2,'A reachable target across this wall needs a detour.');
  assert.deepEqual(path[0],points[0]);assert.deepEqual(path.at(-1),points[1]);
  assert.ok(path.some(point=>point.y<=15),'The shorter route passes above the wall endpoint.');legal(scene,path);
  for(const point of path.slice(1))assert.equal(point.x%10,5),assert.equal(point.y%10,5);
  assert.deepEqual(path,plan(scene,points),'Ties and output must be deterministic.');
});

// Break: smoothing across a waypoint changes the route the player explicitly chose.
test('each manual anchor survives smoothing and only blocked legs receive a detour',()=>{
  const scene={...base,walls:[wall]},points=[p(25,45),p(75,45),p(75,85)],path=plan(scene,points);
  assert.ok(path.length>points.length);assert.equal(path.filter(point=>point.x===75 && point.y===45).length,1);
  assert.deepEqual(path.slice(-2),points.slice(-2));legal(scene,path);
});

// Break: searching through fog or smoothing over a concealed corner leaks an illegal player route.
test('players detour around concealed tiles using the server supercover policy',()=>{
  const scene={...base,fog:{enabled:true,revealed:Array.from({length:100},(_,i)=>i).filter(i=>![43,44,45].includes(i))}};
  const points=[p(15,45),p(75,45)],path=plan(scene,points,{dm:false});
  assert.ok(path.length>2);legal(scene,path,{fog:true});assert.deepEqual(path.at(-1),points[1]);
  assert.deepEqual(plan(scene,points,{dm:true}),points,'The GM does not need a fog detour.');
});

test('a diagonal corner route avoids even a tile touched only by supercover',()=>{
  const scene={...base,fog:{enabled:true,revealed:Array.from({length:100},(_,i)=>i).filter(i=>i!==1)}};
  const points=[p(5,5),p(25,25)],path=plan(scene,points,{dm:false});
  assert.ok(path.length>2);legal(scene,path,{fog:true});
});

// Break: conflating special wall passage and forced repositioning bypasses the player's fog restrictions.
test('wall passage skips walls but only force skips both walls and fog',()=>{
  const scene={...base,walls:[wall],fog:{enabled:true,revealed:Array.from({length:100},(_,i)=>i).filter(i=>i!==44)}};
  const points=[p(25,45),p(75,45)];
  assert.deepEqual(plan(scene,points,{wallPassage:true}),points);
  const fogPath=plan(scene,points,{wallPassage:true,dm:false});assert.ok(fogPath.length>2);
  for(let i=1;i<fogPath.length;i++)for(const id of routeCells(fogPath[i-1],fogPath[i],scene))assert.notEqual(id,44);
  assert.deepEqual(plan(scene,points,{force:true,dm:false}),points);
});

// Break: an unreachable destination must not fabricate a teleport or replace the target with a nearby square.
test('a sealed target retains its direct leg so the authoritative evaluator can reject it',()=>{
  const walls=[{id:'left',a:{x:40,y:20},b:{x:40,y:80}},{id:'right',a:{x:60,y:20},b:{x:60,y:80}},{id:'top',a:{x:40,y:20},b:{x:60,y:20}},{id:'bottom',a:{x:40,y:80},b:{x:60,y:80}}];
  const points=[p(15,45),p(55,45)];assert.deepEqual(plan({...base,walls},points),points);
  const hidden={...base,fog:{enabled:true,revealed:[41]}};assert.deepEqual(plan(hidden,points,{dm:false}),points);
});

// Break: treating Tiny tokens as normal-grid centres moves the committed partial start sideways.
test('Tiny routes preserve an exact partial start and use quarter-cell detour centres',()=>{
  const scene={...base,walls:[wall]},points=[p(13.1,47.3,2),p(77.5,47.5,12)];
  const path=plan(scene,points,{token:{...token,size:.5},footprint:2.5});
  assert.ok(path.length>2);assert.deepEqual(path[0],points[0]);assert.deepEqual(path.at(-1),points[1]);legal(scene,path,{radius:2.5});
  for(const point of path.slice(1,-1)){assert.equal(point.x%5,2.5);assert.equal(point.y%5,2.5);assert.ok(point.z>2 && point.z<12);}
});

test('footprint width prevents a detour through an undersized doorway',()=>{
  const scene={...base,walls:[{id:'upper',a:{x:50,y:0},b:{x:50,y:40}},{id:'lower',a:{x:50,y:60},b:{x:50,y:100}}]},points=[p(25,45),p(75,45)];
  const small=plan(scene,points,{footprint:4});legal(scene,small,{radius:4});
  assert.deepEqual(plan(scene,points,{footprint:11}),points,'No legal passage or outside-map shortcut exists for the larger footprint.');
});

test('altitude-only legs stay exact even at an unsnapped position',()=>{
  const points=[p(13.1,17.3,2),p(13.1,17.3,12)];assert.deepEqual(plan({...base,walls:[wall]},points),points);
});

// Break: building new indexes or reading traps defeats immutable caller caching or leaks hidden information.
test('supplied geometry is reused without reading wall storage, traps or other tokens',()=>{
  const scene={...base},index=createSpatialIndex({walls:[wall],bounds:base});let queries=0;
  for(const key of ['walls','traps','tokens'])Object.defineProperty(scene,key,{get(){throw new Error('Planner read '+key);}});
  const path=planRoute({scene,token,points:[p(25,45),p(75,45)],index:{query(area){queries++;return index.query(area);}},footprint:5,metric:'straight',dm:true});
  assert.ok(path.length>2);assert.ok(queries>1 && queries<1000,'The ordinary detour uses bounded indexed candidates.');legal({...base,walls:[wall]},path);
});

test('a normal token can route to the canonical clamped centre of a partial map cell',()=>{
  const scene={...base,width:97,height:93,walls:[wall]},points=[p(25,45),p(96,45)],path=plan(scene,points);
  assert.ok(path.length>2);assert.deepEqual(path.at(-1),p(96,45));legal(scene,path);
  for(const point of path)assert.ok(point.x>=0 && point.x<=96 && point.y>=0 && point.y<=92);
});

// Break: consuming route slots with inserted corners discards a later explicit waypoint or sends a rejected oversized command.
test('the 256-point command limit reserves all manual anchors and falls back for an oversized detour',()=>{
  const points=[p(25,45),p(75,45),...Array.from({length:254},(_,i)=>p(i%2?75:85,85))];
  const path=plan({...base,walls:[wall]},points);assert.equal(path.length,256);assert.deepEqual(path,points);
});

// Break: an enclosed target on a large map causes unbounded interactive search.
test('an unreachable large-map route exhausts a finite indexed search budget and preserves its target',()=>{
  const scene={...base,width:4096,height:4096,gridSize:20,walls:[{id:'a',a:{x:1980,y:1980},b:{x:2040,y:1980}},{id:'b',a:{x:2040,y:1980},b:{x:2040,y:2040}},{id:'c',a:{x:2040,y:2040},b:{x:1980,y:2040}},{id:'d',a:{x:1980,y:2040},b:{x:1980,y:1980}}]};
  const index=createSpatialIndex({walls:scene.walls,bounds:scene}),points=[p(5,5),p(2005,2005)];let queries=0;
  const path=planRoute({scene,token:{...token,size:.5},points,index:{query(area){assert.ok(++queries<=131073,'The planner exceeded its per-call edge budget.');return index.query(area);}},footprint:2.5,metric:'grid',dm:true});
  assert.deepEqual(path,points);assert.ok(queries>100,'This fixture must exercise search, not just the direct-line fast path.');
});

test('aiming at a sealed single tile avoids flooding the whole map during a drag',()=>{
  const scene={...base,width:1800,height:1800,gridSize:50};
  const corners=[p(800,800),p(850,800),p(850,850),p(800,850)];
  const walls=corners.map((a,i)=>({id:String(i),a,b:corners[(i+1)%4]}));
  const index=createSpatialIndex({walls,bounds:scene}),points=[p(725,825),p(825,825)];let queries=0;
  assert.deepEqual(planRoute({scene,token,points,index:{query(area){queries++;return index.query(area);}},footprint:17.5}),points);
  assert.ok(queries<40,'An enclosed destination should stop at the adjacent walls, got '+queries+' edge checks.');
});

test('detours preserve the direction of travel when a wall was drawn over the start',()=>{
  const scene={...base,walls:[wall,{id:'overlap',a:p(27,0),b:p(27,55)}]},points=[p(25,45),p(75,45)];
  const path=plan(scene,points);assert.ok(path.length>2);legal(scene,path);
  assert.ok(path[1].x<=25 && path[1].y>=55);
});

test('invalid route inputs fail without silently disabling collision or cost policy',()=>{
  const input={scene:base,token,points:[p(15,15),p(75,75)],footprint:5};
  for(const patch of [{metric:'other'},{footprint:NaN},{footprint:-1},{points:[]},{points:[p(Infinity,1)]},{points:[p(100,1)]},{token:{size:0}},{scene:{...base,gridSize:0}}])assert.throws(()=>planRoute({...input,...patch}));
});

// Break: using Euclidean weights for grid movement (or vice versa) chooses the more expensive side of this T-shaped obstacle.
test('straight and grid metrics choose their independently cheaper detour',()=>{
  const scene={...base,width:140,height:120,walls:[{id:'stem',a:{x:65,y:45},b:{x:65,y:85}},{id:'cap',a:{x:25,y:45},b:{x:105,y:45}}]},points=[p(15,55),p(115,55)];
  const straight=plan(scene,points),grid=plan(scene,points,{metric:'grid'});
  assert.ok(straight.some(point=>point.y<=35),'The short upper corner route costs less Euclidean distance.');
  assert.ok(grid.some(point=>point.y>=95),'The lower diagonal route costs fewer grid squares.');
  legal(scene,straight);legal(scene,grid);assert.deepEqual(grid.at(-1),points[1]);
});
