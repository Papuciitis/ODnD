import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRoute,evaluateRoute} from '../tabletop/web/route-preview.mjs';
import {createSpatialIndex} from '../tabletop/web/spatial-geometry.mjs';
import {routeDistance,routePoint} from '../tabletop/shared/route-geometry.mjs';

const point=(x,y,z=0)=>({x,y,z});
const scene={width:100,height:100,gridSize:20,distancePerSquare:5,distanceUnit:'ft',walls:[]};
const token={size:1};
const wall={id:'partition',a:{x:20,y:0},b:{x:20,y:40}};
const near=(actual,want)=>assert.ok(Math.abs(actual-want)<1e-8,`${actual} should equal ${want}`);

// Break: normal-grid or radius-derived snapping changes the established Tiny quarter-cell centres.
test('normalization preserves an exact off-grid start and uses token-size snapping',()=>{
  const start=point(3,7,8),points=[{x:31,y:28}];
  assert.deepEqual(normalizeRoute({scene,token,start,points}),[start,point(30,30,8)]);
  assert.deepEqual(normalizeRoute({scene,token:{size:.5},start,points}),[start,point(35,25,8)]);
  assert.deepEqual(start,point(3,7,8));assert.deepEqual(points,[{x:31,y:28}]);
});

// Break: resnapping starts or discarding same-XY legs shifts a trap-stopped token during vertical movement.
test('normalization is idempotent and keeps altitude-only legs without horizontal snapping',()=>{
  const start=point(13.2,17.4,8),points=[point(13.2,17.4,13)];
  const canonical=normalizeRoute({scene,token:{size:.5},start,points,altitudeOnly:true});
  assert.deepEqual(canonical,[start,point(13.2,17.4,13)]);
  assert.deepEqual(normalizeRoute({scene,token:{size:.5},start,points:canonical}),canonical);
  assert.deepEqual(normalizeRoute({scene,token,start,points:[start,start,{x:31,y:28},{x:31,y:28}]}),[start,point(30,30,8)]);
});

// Break: checking only the final destination permits a multi-leg route to cross a wall on its first leg.
test('evaluation clips the first blocked leg with its exact prefix cost',()=>{
  const result=evaluateRoute({scene:{...scene,walls:[wall]},token,start:point(10,10),points:[point(30,10),point(30,50)]});
  assert.deepEqual(result.points,[point(10,10)],'The physical radius is ten pixels, so this body already touches the wall.');
  assert.deepEqual(result.stop,{segmentIndex:0,t:0,point:point(10,10),reason:'wall'});assert.equal(result.cost,0);
  const thin=evaluateRoute({scene:{...scene,walls:[wall]},token,start:point(10,10),points:[point(30,10)],footprint:2});
  assert.deepEqual(thin.points,[point(10,10),point(18,10)]);near(thin.cost,2);near(thin.stop.t,.4);
});

// Break: the clipped second leg returns Infinity even though its multiplier and individual leg costs are finite.
test('partial wall stops retain finite ordinary costs and reject aggregate overflow',()=>{
  const input={scene:{...scene,walls:[{id:'horizontal',a:{x:0,y:29},b:{x:100,y:29}}]},token,start:point(10,10),points:[point(30,10),point(30,30)],footprint:1};
  for(const [multiplier,cost] of [[1,9.5],[2,19]]){
    const result=evaluateRoute({...input,multiplier});
    assert.deepEqual(result.points,[point(10,10),point(30,10),point(30,28)]);
    assert.deepEqual(result.stop,{segmentIndex:1,t:.9,point:point(30,28),reason:'wall'});assert.equal(result.cost,cost);
  }
  assert.throws(()=>evaluateRoute({...input,multiplier:2.8e307}),{name:'TypeError',message:'Route cost must be finite.'});
});

// Break: summing displacement instead of leg lengths undercounts a route around an obstacle.
test('legal waypoints around a wall retain every leg and cumulative distance',()=>{
  const result=evaluateRoute({scene:{...scene,walls:[wall]},token,start:point(10,10),points:[point(10,50),point(30,50)],footprint:2});
  assert.deepEqual(result,{points:[point(10,10),point(10,50),point(30,50)],cost:15,stop:null});
});

// Break: clamping each leg to the original allowance overspends a multi-leg move.
test('range clamping spends earlier legs before interpolating the stopping leg',()=>{
  const result=evaluateRoute({scene,token,start:point(10,10),points:[point(30,10),point(30,50)],multiplier:2,remaining:15});
  assert.deepEqual(result.points,[point(10,10),point(30,10),point(30,20)]);assert.equal(result.cost,15);
  assert.deepEqual(result.stop,{segmentIndex:1,t:.25,point:point(30,20),reason:'range'});
  const empty=evaluateRoute({scene,token,start:point(10,10),points:[point(30,10)],remaining:0});
  assert.deepEqual(empty,{points:[point(10,10)],cost:0,stop:{segmentIndex:0,t:0,point:point(10,10),reason:'range'}});
});

// Break: reusing GM-force semantics for wall passage would erase movement cost and ignore range limits.
test('wall passage bypasses collision while force separately bypasses cost and allowance',()=>{
  const input={scene:{...scene,walls:[wall]},token,start:point(10,10),points:[point(30,10)],remaining:3};
  const passage=evaluateRoute({...input,wallPassage:true});
  assert.deepEqual(passage.points,[point(10,10),point(22,10)]);assert.equal(passage.cost,3);assert.equal(passage.stop.reason,'range');
  assert.deepEqual(evaluateRoute({...input,force:true}),{points:[point(10,10),point(30,10)],cost:0,stop:null});
});

// Break: treating map metres as feet or flattening height produces a different preview from server movement.
test('straight/grid and metric maps reuse the existing three-dimensional distance policy',()=>{
  assert.equal(routeDistance(point(0,0),point(12,16,12),{...scene,gridSize:5,distancePerSquare:5}),Math.sqrt(544));
  assert.deepEqual(routePoint(point(1,2,3),point(5,6,11),.25),point(2,3,5));
  const metricScene={...scene,distancePerSquare:1.524,distanceUnit:'m'};
  const input={scene:metricScene,token,start:point(10,10),points:[point(30,30,5)]};
  near(evaluateRoute(input).cost,Math.sqrt(75));assert.equal(evaluateRoute({...input,metric:'grid'}).cost,5);
  const vertical=evaluateRoute({...input,start:point(13.2,17.4,1),points:[point(13.2,17.4,6)],remaining:3});
  assert.deepEqual(vertical.points,[point(13.2,17.4,1),point(13.2,17.4,4)]);assert.equal(vertical.cost,3);
});

// Break: rebuilding supplied geometry defeats caller-owned semantic caching.
test('an explicit immutable index can be reused without reading scene wall storage',()=>{
  const indexed=createSpatialIndex({walls:[wall],bounds:scene,revision:1});
  const reuse={...scene};Object.defineProperty(reuse,'walls',{get(){throw new Error('Already indexed');}});
  assert.equal(evaluateRoute({scene:reuse,token,start:point(10,10),points:[point(30,10)],index:indexed}).stop.reason,'wall');
});

// Break: accepting NaN, excessive vertices or invalid budgets silently disables authoritative checks.
test('normalization and evaluation reject unbounded or nonfinite route inputs',()=>{
  const base={scene,token,start:point(10,10),points:[point(30,10)]};
  for(const input of [{points:[point(NaN,1)]},{token:{size:0}},{scene:{...scene,gridSize:0}},{points:Array.from({length:256},(_,i)=>point(i%2?30:50,10))},{points:[point(101,10)]},{altitudeOnly:true}])assert.throws(()=>normalizeRoute({...base,...input}));
  for(const input of [{remaining:-1},{remaining:Infinity},{multiplier:NaN},{multiplier:Number.MAX_VALUE},{footprint:-1},{metric:'invented'}])assert.throws(()=>evaluateRoute({...base,...input}));
  assert.deepEqual(evaluateRoute({...base,points:[point(10,10),point(10,10)]}),{points:[point(10,10)],cost:0,stop:null});
});
