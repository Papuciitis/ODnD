import test from 'node:test';
import assert from 'node:assert/strict';

let VisionLayer;
try {({VisionLayer}=await import('../tabletop/web/vision-layer.mjs'));}
catch(error){if(error.code!=='ERR_MODULE_NOT_FOUND')throw error;}

// Small, alpha-only Canvas2D raster: tests execute real polygons/composites, not a caster mock.
const contains=(path,x,y)=>{
  let inside=false;
  for(let i=0,j=path.length-1;i<path.length;j=i++){
    const a=path[i],b=path[j];
    if((a.y>y)!==(b.y>y) && x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
};
class RasterCanvas {
  constructor(width=0,height=0,{recordOnly=false}={}){this.recordOnly=recordOnly;this.width=width;this.height=height;this.context=new RasterContext(this);}
  set width(value){this._width=value;this.reset();} get width(){return this._width;}
  set height(value){this._height=value;this.reset();} get height(){return this._height;}
  reset(){this.pixels=this.recordOnly?null:new Float32Array((this._width || 0)*(this._height || 0));}
  getContext(kind){assert.equal(kind,'2d');return this.context;}
  alpha(x,y){return this.pixels[Math.floor(y)*this.width+Math.floor(x)];}
}
class RasterContext {
  constructor(canvas){this.canvas=canvas;this.stack=[];this.ops=[];this.state={transform:[1,0,0,1,0,0],globalAlpha:1,globalCompositeOperation:'source-over',fillStyle:'#000'};}
  get globalAlpha(){return this.state.globalAlpha;} set globalAlpha(value){this.state.globalAlpha=value;}
  get globalCompositeOperation(){return this.state.globalCompositeOperation;} set globalCompositeOperation(value){this.state.globalCompositeOperation=value;}
  get fillStyle(){return this.state.fillStyle;} set fillStyle(value){this.state.fillStyle=value;}
  save(){this.stack.push(structuredClone(this.state));this.ops.push(['save']);}
  restore(){this.state=this.stack.pop();this.ops.push(['restore']);}
  setTransform(a,b,c,d,e,f){this.state.transform=[a,b,c,d,e,f];this.ops.push(['setTransform',a,b,c,d,e,f]);}
  scale(x,y){const t=this.state.transform;t[0]*=x;t[1]*=x;t[2]*=y;t[3]*=y;}
  translate(x,y){const t=this.state.transform;t[4]+=x*t[0]+y*t[2];t[5]+=x*t[1]+y*t[3];}
  transformPoint(x,y){const [a,b,c,d,e,f]=this.state.transform;return {x:a*x+c*y+e,y:b*x+d*y+f};}
  clearRect(){this.canvas.pixels?.fill(0);this.ops.push(['clear']);}
  beginPath(){this.paths=[];}
  moveTo(x,y){this.paths.push([this.transformPoint(x,y)]);}
  lineTo(x,y){this.paths.at(-1).push(this.transformPoint(x,y));}
  closePath(){}
  arc(x,y,r,start,end){for(let i=1;i<=32;i++)this.lineTo(x+r*Math.cos(start+(end-start)*i/32),y+r*Math.sin(start+(end-start)*i/32));}
  rect(x,y,w,h){this.moveTo(x,y);this.lineTo(x+w,y);this.lineTo(x+w,y+h);this.lineTo(x,y+h);}
  clip(rule){assert.equal(rule,'evenodd');this.state.clip=structuredClone(this.paths);}
  fill(rule){const paths=this.paths;this.ops.push(['fill',this.globalCompositeOperation,rule]);this.paint((x,y)=>{
    const count=paths.filter(path=>contains(path,x,y)).length;
    return (rule==='evenodd'?count%2:count>0)?1:0;
  });}
  fillRect(x,y,w,h){this.beginPath();this.rect(x,y,w,h);this.fill();}
  drawImage(source,x,y,w=source.width,h=source.height){
    this.ops.push(['drawImage',source,x,y,w,h]);
    const top=this.transformPoint(x,y),bottom=this.transformPoint(x+w,y+h);
    this.paint((px,py)=>{
      const u=(px-top.x)/(bottom.x-top.x),v=(py-top.y)/(bottom.y-top.y);
      return u>=0 && u<1 && v>=0 && v<1?(source.alpha(Math.min(source.width-1,Math.floor(u*source.width)),Math.min(source.height-1,Math.floor(v*source.height))) || 0):0;
    });
  }
  paint(source){
    if(!this.canvas.pixels)return;
    for(let y=0;y<this.canvas.height;y++)for(let x=0;x<this.canvas.width;x++){
      if(this.state.clip && this.state.clip.filter(path=>contains(path,x+.5,y+.5)).length%2===0)continue;
      const i=y*this.canvas.width+x,s=source(x+.5,y+.5)*this.globalAlpha,d=this.canvas.pixels[i];
      this.canvas.pixels[i]=this.globalCompositeOperation==='destination-in'?d*s:this.globalCompositeOperation==='destination-out'?d*(1-s):s+d*(1-s);
    }
  }
}

const wall={id:'wall',a:{x:50,y:0},b:{x:50,y:100}};
const view=(extra={})=>({id:'room',self:{id:'A',role:'player'},scene:{mapAsset:'map',width:100,height:100,gridSize:10,spatialRevision:1,walls:[],fog:{enabled:false,revealed:[]},vision:{overview:false,ambient:'daylight',observers:[{x:20,y:50,radius:150}],senses:[],lights:[]},...extra}});
function harness({recordOnly=false}={}){
  assert.equal(typeof VisionLayer,'function','VisionLayer renderer must be available');
  const queue=[],canvases=[],ready=[];
  const layer=new VisionLayer({schedule:fn=>queue.push(fn),onReady:()=>ready.push(true),createCanvas:(width,height)=>{const canvas=new RasterCanvas(width,height,{recordOnly});canvases.push(canvas);return canvas;}});
  layer.setScope({server:'local',room:'room',actor:'A',generation:1});
  return {layer,queue,canvases,ready,flush(){while(queue.length)queue.shift()();},paint(camera={x:0,y:0,z:1}){const target=new RasterCanvas(100,100,{recordOnly});layer.draw(target.context,camera);return target;}};
}
const near=(actual,want)=>assert.ok(Math.abs(actual-want)<.02,`${actual} should equal ${want}`);

test('light retains colour, grey and sonar masks affect only progressively wider unlit areas',()=>{
  const h=harness(),s=view(),origin={x:50,y:50};
  s.scene.vision={ambient:'darkness',observers:[{...origin,radius:100}],lights:[{...origin,radius:10,id:'torch'}],senses:[{...origin,radius:22},{...origin,radius:40,mode:'sonar'}]};
  h.layer.update(s);h.flush();const [grey,sonar]=h.layer.current.effects;
  assert.equal(grey.mode,'gray');assert.equal(sonar.mode,'sonar');
  near(grey.canvas.alpha(55,50),0);near(grey.canvas.alpha(68,50),1);near(grey.canvas.alpha(80,50),0);
  near(sonar.canvas.alpha(55,50),0);near(sonar.canvas.alpha(68,50),0);near(sonar.canvas.alpha(80,50),1);
  near(h.paint().alpha(99,50),1);
  s.scene.vision.senses=[{...origin,radius:25,mode:'dim'}];
  h.layer.update(s);h.flush();near(h.paint().alpha(68,50),1);
  s.scene.vision.ambient='dim';h.layer.update(s);h.flush();near(h.paint().alpha(68,50),0);near(h.paint().alpha(88,50),.45);
  s.scene.vision.ambient='magical';h.layer.update(s);h.flush();near(h.paint().alpha(55,50),1);
});

function exploring(){
  const h=harness(),source=view({walls:[wall],explorationId:'first',rememberTerrain:true,tokens:[{id:'scout',ownerId:'A'}]});
  const apply=()=>{h.layer.update(source);h.flush();};
  const move=x=>{source.scene.vision.observers[0].x=x;apply();};
  return {...h,source,apply,move};
}

test('only committed sight accumulates across moves and doors, with no camera or unrelated state work',()=>{
  const h=exploring();h.apply();const explored=h.layer.surfaces[3];
  assert.ok(explored,'A player has a bounded terrain memory mask');
  near(explored.alpha(20,50),1);near(explored.alpha(80,50),0);
  h.move(80);near(explored.alpha(20,50),1);near(explored.alpha(80,50),1);
  near(h.layer.surfaces[0].alpha(20,50),0);near(h.layer.surfaces[0].alpha(80,50),1);
  h.source.scene.spatialRevision++;h.apply();near(explored.alpha(20,50),1);
  const before=h.layer.stats();assert.equal(before.explorationUpdates,3);
  for(let i=0;i<120;i++){h.source.scene.tokens[0].hp=i;h.apply();h.paint({x:i,y:0,z:1});}
  assert.deepEqual(h.layer.stats(),before);h.layer.destroy();assert.equal(h.layer.stats().bytes,0);
});

test('remembered terrain respects square fog, temporary reveal, source removal, opt-out and reset',()=>{
  const h=exploring(),s=h.source.scene;s.revealMap=true;h.apply();assert.equal(h.layer.stats().explorationUpdates,0);
  s.revealMap=false;s.fog={enabled:true,revealed:[52]};h.apply();
  const seen=()=>h.layer.surfaces[3];near(seen().alpha(22,52),1);near(seen().alpha(42,52),0);
  s.fog.enabled=false;s.rememberTerrain=false;h.move(80);near(seen().alpha(80,50),0);
  s.rememberTerrain=true;s.tokens=[];h.apply();near(seen().alpha(80,50),0);
  s.tokens=[{id:'scout',ownerId:'A'}];s.explorationId='next';h.apply();
  near(seen().alpha(22,52),0);near(seen().alpha(80,50),1);
  s.mapAsset='other';h.move(20);near(seen().alpha(80,50),0);
  h.layer.setScope({server:'local',room:'room',actor:'B',generation:2});h.source.self.id='B';s.tokens[0].ownerId='B';
  h.move(80);near(seen().alpha(20,50),0);h.layer.destroy();
});

test('a GM reset or disabling memory retires pending uploads even during whole-map reveal',async()=>{
  for(const change of [{explorationId:'new'},{explorationId:'new',revealMap:true},{rememberTerrain:false}]){
    const h=exploring(),sent=[];
    h.layer.explorationRequest=()=>async body=>{
      if(body)sent.push(body);
      return {explorationId:h.source.scene.explorationId,mask:''};
    };
    h.apply();await Promise.resolve();
    const old=h.layer.explored;
    old.canvas.context.getImageData=()=>({data:new Uint8Array(40000).fill(255)});
    assert.ok(old.timer);
    Object.assign(h.source.scene,change);h.apply();await Promise.resolve();
    old.flush();assert.deepEqual(sent,[]);assert.ok(old.closed);assert.equal(old.timer,null);
    h.layer.destroy();
  }
});

test('long approved movement remembers the path in short sight without leaking through a wall, lighting it or casting new rays',()=>{
  const h=exploring(),s=h.source.scene;s.walls=[{id:'north',a:{x:0,y:45},b:{x:100,y:45}}];
  const point=x=>({x,y:50}),at=x=>({...point(x),radius:12});
  s.vision={ambient:'darkness',observers:[],senses:[at(20)],lights:[]};
  Object.assign(s.tokens[0],point(20));h.apply();const before=structuredClone(s);
  Object.assign(s.tokens[0],point(80),{motion:{id:'trip',duration:350,points:[point(20),point(80)]}});
  s.vision.senses=[at(80)];h.layer.update(h.source,before);h.flush();
  near(h.layer.surfaces[3].alpha(50,50),1);near(h.layer.surfaces[3].alpha(50,43),0);
  near(h.layer.surfaces[0].alpha(50,50),0);assert.equal(h.layer.stats().castBuilds,2);
  s.explorationId='reset';h.layer.update(h.source,before);h.flush();near(h.layer.surfaces[3].alpha(50,50),0);
  h.layer.destroy();
});

test('only an eligible moving light teaches the traversed ground and fog remains absolute',()=>{
  for(const mode of ['carried','unlit','stationary','teleport','concealed']){
    const h=exploring(),s=h.source.scene;s.walls=[];const point=x=>({x,y:50});
    const sight=x=>({ambient:'darkness',observers:[{...point(x),radius:150}],senses:[],lights:mode==='unlit'?[]:[{...point(mode==='stationary'?20:x),id:'light',radius:10}]});
    if(mode==='concealed')s.fog={enabled:true,revealed:[52,58]};
    Object.assign(s.tokens[0],point(20));s.vision=sight(20);h.apply();const old=structuredClone(s);
    Object.assign(s.tokens[0],point(80),{motion:{id:'m',duration:mode==='teleport'?0:300,points:[point(20),point(80)]}});
    s.vision=sight(80);h.layer.update(h.source,old);h.flush();near(h.layer.surfaces[3].alpha(50,50),mode==='carried'?1:0);h.layer.destroy();
  }
});

test('large scene exploration stays under the aggregate budget and never runs on a GM board',()=>{
  const h=harness({recordOnly:true}),s=view({width:4096,height:4096,explorationId:'initial',rememberTerrain:true,tokens:[{ownerId:'A'}]});
  h.layer.update(s);h.flush();assert.equal(h.layer.stats().explorationUpdates,1);
  assert.equal(h.layer.surfaces[3].width,512);assert.ok(h.layer.stats().bytes<=16*1024*1024);
  s.self.role='dm';h.layer.update(s);h.flush();assert.equal(h.layer.stats().explorationUpdates,1);h.layer.destroy();
});

// Break: storing the native default as an instance method loses its Window/global receiver.
test('default scheduling preserves the global receiver and late scoped work never publishes',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'queueMicrotask'),jobs=[],ready=[];let layer;
  try {
    Object.defineProperty(globalThis,'queueMicrotask',{configurable:true,writable:true,value:function(callback){
      if(this!==globalThis)throw new TypeError('Illegal invocation: native scheduler requires its global receiver.');
      jobs.push(callback);
    }});
    layer=new VisionLayer({onReady:()=>ready.push(true),createCanvas:(width,height)=>new RasterCanvas(width,height)});
    const scope={server:'local',room:'room',actor:'A',generation:1},source=view({walls:[wall]});layer.setScope(scope);
    assert.doesNotThrow(()=>layer.update(source),'The first default update must use the native global receiver.');
    source.scene.vision.observers[0].x=80;layer.update(source);assert.equal(jobs.length,1);jobs.shift()();
    assert.equal(layer.stats().maskBuilds,1);assert.equal(ready.length,1);
    let target=new RasterCanvas(100,100);layer.draw(target.context,{x:0,y:0,z:1});near(target.alpha(80,50),0);near(target.alpha(20,50),1);
    source.scene.vision.observers[0].x=75;layer.update(source);const abandoned=jobs.shift();
    layer.setScope({...scope,generation:2});source.scene.vision.observers[0].x=20;layer.update(source);
    abandoned();assert.equal(ready.length,1);jobs.shift()();assert.equal(ready.length,2);assert.equal(layer.stats().maskBuilds,2);
    target=new RasterCanvas(100,100);layer.draw(target.context,{x:0,y:0,z:1});near(target.alpha(20,50),0);near(target.alpha(80,50),1);
    source.scene.vision.observers[0].x=25;layer.update(source);layer.destroy();jobs.shift()();
    assert.equal(ready.length,2);assert.equal(layer.stats().bytes,0);assert.equal(layer.stats().entries,0);
  }finally{
    layer?.destroy();if(previous)Object.defineProperty(globalThis,'queueMicrotask',previous);else delete globalThis.queueMicrotask;
  }
});

// Break: binding all schedulers to the global receiver changes an explicitly injected scheduler's contract.
test('explicit scheduler injection retains its original layer method receiver',()=>{
  const jobs=[];let receiver;
  const layer=new VisionLayer({schedule:function(callback){receiver=this;jobs.push(callback);},createCanvas:(width,height)=>new RasterCanvas(width,height)});
  try {layer.update(view());assert.equal(receiver,layer);assert.equal(jobs.length,1);jobs.shift()();assert.equal(layer.stats().maskBuilds,1);}
  finally{layer.destroy();}
});

// Break: painting unbounded observer circles or skipping final fog intersection exposes the far wall side.
test('daylight uses actual wall-clipped observer polygons then intersects manual revealed fog',()=>{
  const h=harness(),source=view({walls:[wall]});h.layer.update(source);h.flush();
  let mask=h.paint();near(mask.alpha(30,50),0);near(mask.alpha(80,50),1);
  source.scene.fog={enabled:true,revealed:[53]};h.layer.update(source);h.flush();mask=h.paint();
  near(mask.alpha(30,50),0);near(mask.alpha(20,50),1);near(mask.alpha(80,50),1);
  assert.equal(h.layer.stats().geometryBuilds,1);
});

// Break: darkness is ignored, lights bypass walls, or a sense is incorrectly intersected with illumination.
test('darkness intersects observer and clipped light LOS while finite senses union before manual fog',()=>{
  const h=harness(),source=view({walls:[wall]});
  source.scene.vision.ambient='darkness';source.scene.vision.lights=[{id:'far',x:80,y:50,radius:90}];
  source.scene.vision.senses=[{x:20,y:50,radius:12}];h.layer.update(source);h.flush();
  let mask=h.paint();near(mask.alpha(25,50),0);near(mask.alpha(40,50),1);near(mask.alpha(80,50),1);
  source.scene.vision.lights=[{id:'near',x:30,y:50,radius:15}];h.layer.update(source);h.flush();
  mask=h.paint();near(mask.alpha(40,50),0);near(mask.alpha(48,50),1);near(mask.alpha(80,50),1);
  source.scene.fog={enabled:true,revealed:[54]};h.layer.update(source);h.flush();mask=h.paint();
  near(mask.alpha(25,50),1);near(mask.alpha(40,50),0);
});

// Break: discarding authored cumulative bands renders the dim 20–40 ring fully bright or invents a Torch ring.
test('authored bright and dim cumulative light bands retain distinct visual grading',()=>{
  const h=harness(),source=view();source.scene.vision={overview:false,ambient:'darkness',observers:[{x:50,y:50,radius:150}],senses:[],lights:[{id:'votive',x:50,y:50,radius:40,bands:[{key:'bright',radius:20},{key:'dim',radius:40}]}]};
  h.layer.update(source);h.flush();let mask=h.paint();
  near(mask.alpha(60,50),0);assert.ok(mask.alpha(80,50)>.2 && mask.alpha(80,50)<.8);near(mask.alpha(95,50),1);
  source.scene.vision.lights=[{id:'torch',x:50,y:50,radius:20}];h.layer.update(source);h.flush();mask=h.paint();
  near(mask.alpha(60,50),0);near(mask.alpha(80,50),1);
});

// Break: absent player DTO opens terrain, or this component darkens GM overview a second time.
test('missing player vision fails closed while GM overview delegates established fog dimming',()=>{
  const h=harness(),source=view({vision:undefined});h.layer.update(source);h.flush();near(h.paint().alpha(20,50),1);
  source.self.role='dm';h.layer.update(source);h.flush();const target=new RasterCanvas(100,100);
  assert.equal(h.layer.draw(target.context,{x:0,y:0,z:1}),false);near(target.alpha(20,50),0);
});

// Whole-map mode changes only terrain masking, including when there are no observers.
test('whole-map reveal ignores terrain walls darkness and fog then restores the previous mask',()=>{
  const h=harness(),source=view({walls:[wall],fog:{enabled:true,revealed:[]},vision:{ambient:'darkness',observers:[],senses:[],lights:[]}});
  h.layer.update(source);h.flush();near(h.paint().alpha(20,50),1);near(h.paint().alpha(80,50),1);
  source.scene.revealMap=true;h.layer.update(source);
  near(h.paint().alpha(20,50),0);near(h.paint().alpha(80,50),0);
  const before=h.layer.stats();h.flush();near(h.paint().alpha(80,50),0);
  assert.equal(h.layer.stats().castBuilds,before.castBuilds);
  assert.equal(h.layer.stats().geometryBuilds,before.geometryBuilds);
  source.scene.revealMap=false;h.layer.update(source);near(h.paint().alpha(80,50),1);h.flush();
  near(h.paint().alpha(20,50),1);near(h.paint().alpha(80,50),1);
});

test('whole-map reveal suppresses queued older masks and accepts only an explicit boolean',()=>{
  const h=harness(),source=view({vision:undefined});h.layer.update(source);
  source.scene.revealMap=true;h.layer.update(source);h.flush();near(h.paint().alpha(80,50),0);
  source.scene.revealMap='true';h.layer.update(source);near(h.paint().alpha(80,50),1);h.flush();near(h.paint().alpha(80,50),1);
});

// Break: keying on the whole room, camera, or pointer repeats expensive casts/mask work.
test('120 draws and unrelated room updates reuse the mask while changed origins coalesce once',()=>{
  const h=harness({recordOnly:true}),source=view();h.layer.update(source);h.flush();
  for(let i=0;i<120;i++){
    h.paint({x:i,y:-i,z:1+i/100});source.scene.tokens=[{hp:i,notes:'changed',x:i}];source.chat=[i];source.partyReports=[i];
    h.layer.update(source);
  }
  assert.equal(h.queue.length,0);assert.equal(h.layer.stats().maskBuilds,1);assert.equal(h.layer.stats().castBuilds,1);
  for(let i=0;i<120;i++){source.scene.vision.observers[0].x=i%100;h.layer.update(source);}
  assert.equal(h.queue.length,1);h.flush();assert.equal(h.layer.stats().maskBuilds,2);assert.equal(h.layer.stats().geometryBuilds,1);
  assert.equal(h.layer.stats().castBuilds,2);
  source.scene.fog={enabled:true,revealed:[53]};h.layer.update(source);h.flush();assert.equal(h.layer.stats().castBuilds,2);
});

// Break: physical reuse accidentally reuses A's final permitted emitter set or previous ambient/band grading.
test('permitted emitter identity position ambient and bands each invalidate only meaningful caches',()=>{
  const h=harness(),source=view();source.scene.vision.ambient='darkness';
  source.scene.vision.lights=[{id:'A-only',x:30,y:50,radius:20}];h.layer.update(source);h.flush();near(h.paint().alpha(35,50),0);
  source.scene.vision.lights=[];h.layer.update(source);h.flush();near(h.paint().alpha(35,50),1);
  assert.equal(h.layer.stats().castBuilds,2);assert.equal(h.layer.stats().geometryBuilds,1);
  source.scene.vision.ambient='daylight';h.layer.update(source);h.flush();near(h.paint().alpha(80,50),0);
  assert.equal(h.layer.stats().castBuilds,2);
  source.scene.vision.ambient='darkness';source.scene.vision.lights=[{id:'B-only',x:30,y:50,radius:20}];h.layer.update(source);h.flush();
  assert.equal(h.layer.stats().maskBuilds,4);assert.equal(h.layer.stats().castBuilds,2);
  source.scene.vision.lights[0].bands=[{key:'dim',radius:20}];h.layer.update(source);h.flush();assert.ok(h.paint().alpha(35,50)>.2);
  source.scene.vision.lights[0].x=80;h.layer.update(source);h.flush();near(h.paint().alpha(35,50),1);assert.equal(h.layer.stats().castBuilds,3);
});

// Break: a queued old scope paints a replacement map, or pending updates expose a stale bright mask.
test('scope map and destroy boundaries suppress replaced work and stay dark until the current mask is ready',()=>{
  const h=harness(),source=view();h.layer.update(source);const abandoned=h.queue.shift();
  h.layer.setScope({server:'other',room:'room',actor:'B',generation:2});source.self.id='B';source.scene.walls=[wall];source.scene.vision.observers=[{x:80,y:50,radius:150}];
  h.layer.update(source);near(h.paint().alpha(80,50),1);abandoned();assert.equal(h.ready.length,0);h.flush();
  near(h.paint().alpha(80,50),0);near(h.paint().alpha(20,50),1);
  const before=h.layer.stats();h.layer.setScope({server:'other',room:'room',actor:'B',generation:2});h.layer.update(source);h.flush();
  assert.deepEqual(h.layer.stats(),before);
  source.scene.mapAsset='replacement';source.scene.vision.observers=[{x:20,y:50,radius:150}];h.layer.update(source);near(h.paint().alpha(80,50),1);h.flush();
  near(h.paint().alpha(20,50),0);near(h.paint().alpha(80,50),1);
  source.scene.vision.observers[0].x=25;h.layer.update(source);const queued=h.queue.shift(),ready=h.ready.length;
  h.layer.destroy();queued();assert.equal(h.ready.length,ready);assert.equal(h.layer.stats().bytes,0);assert.equal(h.layer.stats().entries,0);
  assert.ok(h.canvases.every(canvas=>canvas.width===0 && canvas.height===0));
  const target=new RasterCanvas(100,100);assert.equal(h.layer.draw(target.context,{x:0,y:0,z:1}),false);
});

// Break: leaking composite/alpha/transform state damages later party labels or ignores the Board camera.
test('drawing uses screen-space camera coordinates and restores the caller Canvas2D state',()=>{
  const h=harness(),source=view({vision:undefined});h.layer.update(source);h.flush();
  const target=new RasterCanvas(100,100),ctx=target.context;ctx.globalAlpha=.3;ctx.globalCompositeOperation='destination-out';
  const before=structuredClone(ctx.state);h.layer.draw(ctx,{x:10,y:15,z:.5});assert.deepEqual(ctx.state,before);assert.equal(ctx.stack.length,0);
  near(target.alpha(20,25),1);near(target.alpha(5,25),0);near(target.alpha(70,25),0);
});

// Break: unbounded casts/history retain more than the Board's aggregate memory or dimension budget.
test('polygon entry pressure evicts safely and extreme map aspect ratios release inactive colour layers',()=>{
  const h=harness({recordOnly:true}),source=view();
  const origins=radius=>Array.from({length:128},(_,i)=>({x:i%16*6+2,y:Math.floor(i/16)*12+2,radius}));
  source.scene.vision={ambient:'darkness',observers:origins(10),senses:origins(11),lights:origins(12).slice(0,64).map((p,i)=>({...p,id:String(i)}))};
  h.layer.update(source);h.flush();let stats=h.layer.stats();
  assert.ok(stats.castBuilds>=320);assert.ok(stats.evictions>0);assert.ok(stats.castEntries<=256);assert.ok(stats.entries<=261);assert.ok(stats.bytes<=16*1024*1024);
  assert.equal(h.canvases.length,4);assert.ok(h.canvases.every(canvas=>Math.max(canvas.width,canvas.height)<=512));
  stats.bytes=Infinity;stats.entries=Infinity;assert.ok(h.layer.stats().bytes<=16*1024*1024);
  source.scene.width=1e9;source.scene.height=1000;source.scene.vision={ambient:'daylight',observers:[{x:1,y:1,radius:1e9}],senses:[],lights:[]};
  h.layer.update(source);h.flush();assert.ok(h.canvases.every(canvas=>canvas.width===512 && canvas.height===1 || canvas.width===0 && canvas.height===0));
  assert.equal(h.layer.stats().canvasBytes,3*512*4);
  assert.ok(h.layer.stats().bytes<=16*1024*1024);h.layer.destroy();assert.equal(h.layer.stats().bytes,0);
});

// Break: malformed origins/walls broaden the mask or over-limit arrays exceed bounded cast work.
test('malformed DTOs fail closed and per-recipient origins and emitters are bounded',()=>{
  const h=harness(),source=view();source.scene.vision={overview:true,ambient:'daylight',observers:[{x:-1,y:50,radius:100},{x:20,y:50,radius:Infinity}],senses:[{x:NaN,y:50,radius:100}],lights:[]};
  assert.doesNotThrow(()=>{h.layer.update(source);h.flush();});near(h.paint().alpha(20,50),1);
  source.scene.walls=[{id:'bad',a:null,b:{x:50,y:100}}];source.scene.vision.observers=[{x:20,y:50,radius:150}];
  assert.doesNotThrow(()=>{h.layer.update(source);h.flush();});near(h.paint().alpha(20,50),1);
  source.scene.walls=[];
  const capped=Array.from({length:128},()=>({x:20,y:50,radius:1}));
  source.scene.vision={ambient:'darkness',observers:[...capped,{x:80,y:50,radius:150}],senses:[...capped,{x:80,y:50,radius:150}],lights:[...Array.from({length:64},(_,i)=>({id:String(i),x:20,y:50,radius:1})),{id:'over-limit',x:80,y:50,radius:150}]};
  h.layer.update(source);h.flush();near(h.paint().alpha(80,50),1);
  source.scene.vision={ambient:'darkness',observers:[{x:20,y:50,radius:150}],senses:[],lights:[{id:'bad-band',x:20,y:50,radius:40,bands:[{key:'bright',radius:Infinity}]}]};
  assert.doesNotThrow(()=>{h.layer.update(source);h.flush();});near(h.paint().alpha(20,50),1);
});

// Break: mere set order changes repeat physical work, while a committed geometry change keeps old casts.
test('equivalent set order reuses the composite and committed wall changes invalidate geometry and casts',()=>{
  const h=harness(),source=view();source.scene.vision.observers.push({x:80,y:50,radius:150});source.scene.vision.lights=[{id:'one',x:10,y:10,radius:5},{id:'two',x:80,y:80,radius:5}];
  source.scene.walls=[wall,{id:'short',a:{x:10,y:10},b:{x:20,y:10}}];h.layer.update(source);h.flush();
  source.scene.vision.observers.reverse();source.scene.vision.lights.reverse();source.scene.walls.reverse();
  h.layer.update(source);assert.equal(h.queue.length,0);assert.equal(h.layer.stats().maskBuilds,1);
  source.scene.vision.observers=[{x:20,y:50,radius:150}];h.layer.update(source);h.flush();near(h.paint().alpha(80,50),1);
  source.scene.walls=[];source.scene.spatialRevision++;h.layer.update(source);h.flush();near(h.paint().alpha(80,50),0);
  assert.equal(h.layer.stats().geometryBuilds,2);assert.equal(h.layer.stats().castBuilds,3);
});

// Break: retaining caller references lets a pending update silently change without a new semantic request.
test('queued DTO snapshots are independent of later caller mutation and accept frozen inputs',()=>{
  const h=harness(),source=view({walls:[wall]});h.layer.update(source);source.scene.vision.observers[0].x=80;h.flush();
  near(h.paint().alpha(20,50),0);near(h.paint().alpha(80,50),1);
  const freeze=value=>{if(value && typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
  const frozen=freeze(view({walls:[structuredClone(wall)]}));assert.doesNotThrow(()=>{h.layer.update(frozen);h.flush();});near(h.paint().alpha(20,50),0);
});

// Break: bypassing the shared bounded caster permits unbounded per-origin work in a maximum wall map.
test('512-wall renderer work retains the shared 4096-ray bound',()=>{
  const h=harness({recordOnly:true}),source=view({width:1000,height:1000});
  source.scene.walls=Array.from({length:512},(_,i)=>({id:String(i),a:{x:i%32*30+20,y:Math.floor(i/32)*60+15},b:{x:i%32*30+25,y:Math.floor(i/32)*60+25}}));
  source.scene.vision.observers=[{x:501,y:501,radius:1000}];h.layer.update(source);h.flush();const stats=h.layer.stats();
  assert.equal(stats.errors,0);assert.equal(stats.castBuilds,1);assert.ok(stats.maxRays>1000);assert.ok(stats.maxRays<=4096);assert.ok(stats.bytes<=16*1024*1024);
});

// Break: constructor eagerly requires browser globals or unavailable Canvas2D leaves the map clear.
test('default construction is lazy and a missing Canvas2D surface stays conservatively dark',()=>{
  const queue=[],layer=new VisionLayer({schedule:fn=>queue.push(fn),createCanvas:()=>{throw new Error('No Canvas2D');}});
  assert.doesNotThrow(()=>new VisionLayer());layer.update(view());assert.doesNotThrow(()=>queue.shift()());
  const target=new RasterCanvas(100,100);layer.draw(target.context,{x:0,y:0,z:1});near(target.alpha(20,50),1);assert.equal(layer.stats().errors,1);
});

// Break: enormous retained semantic keys bypass a budget that counts only canvas pixels and vertices.
test('oversized semantic payload fails closed without retaining keys beyond the aggregate budget',()=>{
  const h=harness({recordOnly:true}),source=view({walls:[{...wall,id:'x'.repeat(9*1024*1024)}]});
  h.layer.update(source);h.flush();const stats=h.layer.stats();assert.ok(stats.bytes<=16*1024*1024);assert.equal(stats.castBuilds,0);
  const target=new RasterCanvas(100,100);h.layer.draw(target.context,{x:0,y:0,z:1});near(target.alpha(20,50),1);
});

// Break: malformed session keys consume the cache budget while still publishing a visible replacement.
test('malformed oversized scope keys cannot retain or publish a visible mask',()=>{
  const h=harness();h.layer.setScope({server:'s'.repeat(9*1024*1024),room:'room',actor:'A',generation:1});h.layer.update(view());h.flush();
  near(h.paint().alpha(20,50),1);assert.equal(h.layer.stats().castBuilds,0);assert.ok(h.layer.stats().bytes<=16*1024*1024);
});

// Break: an unassigned player performs light casts that cannot contribute any ordinary terrain vision.
test('no ordinary observers skips unnecessary light casts and keeps finite senses independent',()=>{
  const h=harness(),source=view();source.scene.vision={ambient:'darkness',observers:[],senses:[],lights:[{id:'reported-light',x:20,y:50,radius:100}]};
  h.layer.update(source);h.flush();near(h.paint().alpha(20,50),1);assert.equal(h.layer.stats().castBuilds,0);
  source.scene.vision.senses=[{x:20,y:50,radius:10}];h.layer.update(source);h.flush();near(h.paint().alpha(25,50),0);assert.equal(h.layer.stats().castBuilds,1);
});

test('tile history samples square centres behind fog independently of the live light mask',()=>{
  const h=harness(),src=view({explorationId:'tiles',explorationTiles:true,rememberTerrain:true,tokens:[{ownerId:'A'}],
    fog:{enabled:true,revealed:[],open:true,pages:{0:[1,...Array(31).fill(0)]}}});
  h.layer.update(src);h.flush();
  const memory=h.layer.surfaces[3];
  assert.equal(memory.width,10);assert.equal(memory.height,10);
  near(memory.alpha(0,0),0);near(memory.alpha(1,0),1);
  near(h.paint().alpha(5,5),1);near(h.paint().alpha(15,5),0);
  assert.equal(h.layer.stats().errors,0);
  src.scene.fog.open=false;
  h.layer.update(src);h.flush();
  near(memory.alpha(0,0),1);near(memory.alpha(1,0),1);
  near(h.paint().alpha(5,5),0);near(h.paint().alpha(15,5),1);
  h.layer.destroy();
});
