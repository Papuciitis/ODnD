import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRoute,evaluateRoute} from '../tabletop/web/route-preview.mjs';
import {createSpatialIndex} from '../tabletop/web/spatial-geometry.mjs';
import {routeDistance,routePoint} from '../tabletop/shared/route-geometry.mjs';
import {MapBoard} from '../tabletop/web/board.mjs';
import {tokenRadius} from '../tabletop/web/resources.mjs';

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
  assert.deepEqual(result.points,[point(10,10),point(13,10)],'Stop when the visible seven-pixel body touches the wall.');
  assert.deepEqual(result.stop,{segmentIndex:0,t:.15,point:point(13,10),reason:'wall'});assert.equal(result.cost,.75);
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

function captionFixture(t,target,{zoom=1,stats=false}={}){
  const texts=[],rectangles=[],arcs=[],stack=[],paints=[];
  const ctx=new Proxy({font:'12px sans-serif',textAlign:'start',textBaseline:'alphabetic',
    save(){stack.push({font:this.font,textAlign:this.textAlign,textBaseline:this.textBaseline,fillStyle:this.fillStyle});},
    restore(){Object.assign(this,stack.pop());},
    measureText(text){const size=Number(/([\d.]+)px/.exec(this.font)[1]);return {width:String(text).length*size*.6,actualBoundingBoxAscent:size*.8,actualBoundingBoxDescent:size*.2};},
    fillRect(x,y,width,height){const rect={left:x,right:x+width,top:y,bottom:y+height,style:this.fillStyle};rectangles.push(rect);paints.push({kind:'rect',item:rect});},
    fillText(text,x,y){const measured=this.measureText(text),left=this.textAlign==='center'?x-measured.width/2:x;
      const caption={text,x,y,font:this.font,bounds:{left,right:left+measured.width,top:y-measured.actualBoundingBoxAscent,bottom:y+measured.actualBoundingBoxDescent}};texts.push(caption);paints.push({kind:'text',item:caption});},
    arc(x,y,radius){arcs.push({x,y,radius});}
  },{get:(object,key)=>object[key] ?? (()=>{})});
  const canvas={style:{},getContext:()=>ctx},board=new MapBoard(canvas,{interactive:false});
  const body={id:'caption-token',name:'Spatial QA player',ownerId:null,kind:'hero',x:225,y:225,size:1,color:'#fff',conditions:[],canViewStats:false,hp:null,travelState:{multiplier:1,remaining:30}};
  if(stats)Object.assign(body,{canViewStats:true,hp:12,maxHp:20,resources:{armorClass:{current:14,max:null},block:{current:5,max:10},tempHP:{current:0,max:0},arcaneHealth:{current:0,max:0}},bars:[{enabled:true,label:'Block',resource:'block',valueOnly:false}]});
  Object.assign(board,{width:1000,height:800,dpr:1,camera:{x:0,y:0,z:zoom},view:{id:'caption-room',self:{id:'dm',role:'dm'},scene:{width:1600,height:1000,gridSize:50,distancePerSquare:5,distanceUnit:'ft',mapAsset:'sample',spatialRevision:0,walls:[],tokens:[body],fog:{enabled:false,revealed:[]},combat:{active:false},adventure:{metric:'straight'}}}});
  board.enabled=true;board.selected=body.id;
  board.routeDraft={kind:'drag',id:body.id,start:point(body.x,body.y),points:[point(body.x,body.y),point(target.x,target.y)],key:board.routeKey(body)};
  const state=board.routeEvaluation();assert.ok(state.canSubmit);board.draw();
  const name=rectangles.find(rect=>rect.style==='#14251cf0'),caption=texts.find(row=>row.text===state.label);assert.ok(name && caption,'Actual Board.draw must paint both the committed name and actual drawRoute caption.');
  t.after(()=>board.destroy());return {board,body,name,caption,arcs,state,rectangles,paints};
}
const intersects=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;

for(const zoom of [.5,1,2])test(`short horizontal draft caption clears the committed token name at camera scale ${zoom}`,t=>{
  const f=captionFixture(t,point(275,225),{zoom});
  assert.equal(intersects(f.caption.bounds,f.name),false,'The useful movement caption must remain readable beside the committed token name.');
  assert.ok(f.caption.bounds.bottom<f.name.top,'A colliding short-drag caption clears the committed name above instead of hiding the text.');
  assert.match(f.caption.text,/5 ft.*movement/);assert.ok(f.arcs.some(row=>row.x===275 && row.y===225 && row.radius===tokenRadius(f.board.view.scene,f.body)));
  assert.deepEqual({x:f.body.x,y:f.body.y},{x:225,y:225},'Caption layout must not move the committed token.');
});

for(const target of [point(625,225),point(225,125)])test(`a noncolliding draft at ${target.x},${target.y} keeps its normal above-ghost caption`,t=>{
  const f=captionFixture(t,target);assert.equal(intersects(f.caption.bounds,f.name),false);
  assert.ok(f.caption.bounds.bottom<target.y-tokenRadius(f.board.view.scene,f.body));assert.equal(f.caption.x,target.x);assert.match(f.caption.text,/movement/);
});

test('the same short drag with visible HP and Block strips keeps the movement caption outside their later paint band',t=>{
  const f=captionFixture(t,point(275,225),{stats:true}),strips=f.rectangles.filter(rect=>['#102019','#0f211bf2'].includes(rect.style));
  assert.equal(strips.length,2,'Actual drawResources must paint both visible HP and Block backgrounds.');
  const captionPaint=f.paints.findIndex(event=>event.item===f.caption);
  for(const strip of strips){assert.ok(f.paints.findIndex(event=>event.item===strip)>captionPaint,'The actual resource strip is painted after the route caption.');assert.equal(intersects(f.caption.bounds,strip),false,'Caption placement must not merely move the name overlap into the later HP/Block strips.');}
});
