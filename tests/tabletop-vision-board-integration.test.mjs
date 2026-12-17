import test from 'node:test';
import assert from 'node:assert/strict';
import {MapBoard} from '../tabletop/web/board.mjs';
import {VisionLayer} from '../tabletop/web/vision-layer.mjs';
import createRenderDom from './helpers/render-dom.cjs';

// Generic Canvas2D call recording only: polygon/raster correctness belongs to the renderer's real raster tests.
class RecordingCanvas {
  constructor(width=0,height=0){this.width=width;this.height=height;this.style={};this.calls=[];this.handlers=[];this.context=new RecordingContext(this);}
  getContext(kind){assert.equal(kind,'2d');return this.context;}
  addEventListener(...args){this.handlers.push(args);}
  hasPointerCapture(){return false;}
  setPointerCapture(){}
  releasePointerCapture(){}
  focus(){}
}
class RecordingContext {
  constructor(canvas){this.canvas=canvas;this.stack=[];this.state={transform:[1,0,0,1,0,0],globalAlpha:1,globalCompositeOperation:'source-over'};}
  record(name,...args){this.canvas.calls.push({name,args,transform:[...this.state.transform]});}
  save(){this.stack.push({...this.state,transform:[...this.state.transform]});this.record('save');}
  restore(){this.state=this.stack.pop();this.record('restore');}
  setTransform(...args){this.state.transform=args;this.record('setTransform',...args);}
  translate(x,y){const a=this.state.transform;this.state.transform=[a[0],a[1],a[2],a[3],a[4]+x*a[0]+y*a[2],a[5]+x*a[1]+y*a[3]];this.record('translate',x,y);}
  scale(x,y){const a=this.state.transform;this.state.transform=[a[0]*x,a[1]*x,a[2]*y,a[3]*y,a[4],a[5]];this.record('scale',x,y);}
  get globalAlpha(){return this.state.globalAlpha;}set globalAlpha(value){this.state.globalAlpha=value;}
  get globalCompositeOperation(){return this.state.globalCompositeOperation;}set globalCompositeOperation(value){this.state.globalCompositeOperation=value;}
  measureText(value){return {width:String(value).length*6};}
}
for(const name of ['clearRect','beginPath','moveTo','lineTo','closePath','rect','fill','fillRect','drawImage','stroke','strokeRect','clip','arc','setLineDash','fillText','strokeText'])RecordingContext.prototype[name]=function(...args){this.record(name,...args);};

const view=(extra={})=>({id:'controlled-room',revision:1,self:{id:'A',role:'player'},log:[],players:[],scene:{
  mapAsset:'controlled-map',width:200,height:200,gridSize:20,distancePerSquare:5,distanceUnit:'ft',showGrid:false,spatialRevision:1,walls:[],
  fog:{enabled:false,revealed:[]},tokens:[{id:'own',ownerId:'A',name:'Controlled body',kind:'hero',x:40,y:100,size:1,color:'#fff',conditions:[],canViewStats:false,hp:null}],
  combat:{active:false,order:[],activeId:null},templates:[],traps:[],pings:[],
  vision:{overview:false,ambient:'daylight',observers:[{x:40,y:100,radius:300}],senses:[],lights:[]},...extra}});
function harness(t,{dom=false}={}){
  const previous={OffscreenCanvas:globalThis.OffscreenCanvas,queueMicrotask:globalThis.queueMicrotask,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
  const jobs=[],frames=new Map(),offscreens=[];let serial=0;
  globalThis.OffscreenCanvas=class extends RecordingCanvas {constructor(...args){super(...args);offscreens.push(this);}};
  globalThis.queueMicrotask=fn=>jobs.push(fn);
  globalThis.requestAnimationFrame=fn=>{const id=++serial;frames.set(id,fn);return id;};
  globalThis.cancelAnimationFrame=id=>frames.delete(id);
  const canvas=new RecordingCanvas(400,400);
  if(dom){
    const {Node}=createRenderDom();
    class Overlay extends Node {constructor(tag){super(tag);this.dataset={};this.style={setProperty(){}};}append(...nodes){for(const node of nodes)node.parentNode=this;super.append(...nodes);}remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(node=>node!==this);this.parentNode=null;}}
    canvas.ownerDocument={createElement:tag=>new Overlay(tag)};canvas.parentElement=new Overlay('div');canvas.parentElement.append(canvas);
  }
  const board=new MapBoard(canvas,{interactive:false});
  Object.assign(board,{width:200,height:200,dpr:2,camera:{x:10,y:15,z:1}});
  t.after(()=>{board.destroy();Object.assign(globalThis,previous);});
  const flush=()=>{let turns=0;while(jobs.length || frames.size){assert.ok(++turns<100,'A finite mask/frame batch must settle.');while(jobs.length)jobs.shift()();const pending=[...frames.values()];frames.clear();for(const fn of pending)fn();}};
  const scope={server:'local',room:'controlled-room',actor:'A',generation:1};board.setScope(scope);
  return {board,canvas,jobs,frames,offscreens,scope,flush,maskPaints:()=>canvas.calls.filter(row=>row.name==='drawImage' && offscreens.includes(row.args[0]))};
}
function assembled(h){assert.ok(h.board.visionLayer instanceof VisionLayer,'MapBoard must own the real VisionLayer before the read-only constructor return.');return h.board.visionLayer;}

// Break: the read-only saved preview skips renderer construction, attaches edit handlers, or never releases mask memory.
test('read-only assembled Board owns, updates and destroys the actual vision renderer without mutation handlers',t=>{
  const h=harness(t),layer=assembled(h);assert.deepEqual(h.canvas.handlers,[]);
  h.board.setView(view({walls:[{id:'controlled-wall',a:{x:100,y:0},b:{x:100,y:200}}]}));h.flush();
  assert.equal(layer.stats().geometryBuilds,1);assert.equal(layer.stats().maskBuilds,1);assert.equal(layer.stats().castBuilds,1);assert.equal(layer.stats().errors,0);
  assert.ok(h.maskPaints().length>0,'A normal read-only Board draw must paint the real cached mask.');
  assert.ok(layer.stats().bytes>0);h.board.destroy();assert.equal(layer.stats().bytes,0);assert.equal(layer.stats().entries,0);assert.equal(h.frames.size,0);
  const before=h.canvas.calls.length;h.flush();assert.equal(h.canvas.calls.length,before);assert.ok(h.offscreens.every(canvas=>canvas.width===0 && canvas.height===0));
});

// Break: reports are hidden under the fog canvas, steal token events, rebuild masks, or disappear in read-only preview.
test('assembled read-only static reports sit in a noninteractive overlay and reuse unchanged mask inputs',t=>{
  const h=harness(t,{dom:true}),b=h.board,layer=assembled(h),source=view();
  source.scene.tags=[{id:'reported',authorId:'B',x:160,y:150,kind:'danger',label:'<b>Last known</b>'}];
  source.scene.tokens[0].conditions=[{id:'prone',name:'Prone',stacks:1}];
  source.scene.tokens[0].mobility={mode:'fly',z:10};
  source.scene.pings=[{id:'quick',name:'Observer B',x:150,y:160,expires:Date.now()+60000}];
  b.setView(source);h.flush();
  assert.ok(b.conditionHost,'Read-only Board must initialize the overlay before returning.');
  assert.equal(h.canvas.parentElement.children.at(-1),b.conditionHost,'The DOM overlay follows the mask canvas.');
  const marker=b.tagNodes.get('reported');assert.ok(marker);assert.equal(marker.dataset.tagId,'reported');assert.equal(marker.textContent,'<b>Last known</b>');
  assert.equal(marker.children.length,0);assert.equal(marker.style.pointerEvents,'none');assert.equal(marker.onclick,undefined);assert.equal(marker.onpointerdown,undefined);
  assert.deepEqual(h.canvas.handlers,[]);assert.equal(b.conditionNodes.size,0,'Read-only condition data must not install condition buttons or their pointer/context handlers.');assert.equal(b.travelNodes.size,0,'Read-only travel data must not install travel buttons or undefined selection callbacks.');assert.ok(b.pingNodes.has('quick'));assert.ok(h.maskPaints().length>0);
  const dpr=globalThis.devicePixelRatio;globalThis.devicePixelRatio=2;t.after(()=>{globalThis.devicePixelRatio=dpr;});
  h.canvas.offsetLeft=18;h.canvas.offsetTop=12;h.canvas.getBoundingClientRect=()=>({width:200,height:200});b.resize();
  assert.equal(b.conditionHost.style.left,'18px');assert.equal(b.conditionHost.style.top,'12px');assert.equal(b.conditionHost.style.width,'200px');assert.equal(b.conditionHost.style.height,'200px');
  const initial=layer.stats();
  for(let i=0;i<30;i++){const next=structuredClone(source);next.scene.tags[0].label='Report '+i;next.scene.tags[0].x=120+i;next.scene.pings[0].name='Reporter '+i;b.setView(next);}
  h.flush();const stats=layer.stats();assert.equal(stats.geometryBuilds,initial.geometryBuilds);assert.equal(stats.maskBuilds,initial.maskBuilds);assert.equal(stats.castBuilds,initial.castBuilds);
  assert.equal(b.tagNodes.get('reported').textContent,'Report 29');assert.deepEqual(b.view.scene.vision,source.scene.vision);
  const expired=structuredClone(b.view);expired.scene.pings[0].expires=Date.now()-1;b.setView(expired);h.flush();assert.equal(b.pingNodes.size,0);assert.equal(layer.stats().maskBuilds,initial.maskBuilds);
  b.interactive=true;b.enabled=true;let moved=0;b.onSelect=()=>{};b.onMove=()=>moved++;
  b.point=event=>event.position;const token=b.view.scene.tokens[0];b.view.scene.tags[0].x=token.x;b.view.scene.tags[0].y=token.y;b.draw();
  b.down({position:{x:token.x,y:token.y},clientX:40,clientY:100,pointerId:1,button:0});assert.equal(b.drag.kind,'token');assert.equal(b.drag.id,token.id);
  b.move({position:{x:60,y:100},clientX:60,clientY:100});b.up({pointerId:1});assert.equal(moved,1);assert.equal(b.view.scene.tags[0].x,token.x,'Token drag does not drag the overlapping report.');
  b.interactive=false;
  b.setScope({...h.scope,generation:2});assert.equal(b.tagNodes.size,0);assert.equal(b.pingNodes.size,0);
  b.setView({...source,scene:{...source.scene,mapAsset:'replacement',tags:[],pings:[]}});h.flush();assert.equal(b.tagNodes.size,0);assert.equal(b.pingNodes.size,0);
  b.setView(source);h.flush();assert.equal(b.tagNodes.size,1);b.destroy();assert.equal(b.tagNodes.size,0);assert.equal(b.pingNodes.size,0);assert.equal(b.conditionHost.parentNode,null);
});

// Break: input/camera/HP/chat/tag changes rebuild casts, a ghost position scouts, or the mask is painted in world transform twice.
test('120 assembled input and unrelated view draws reuse the real mask and committed origins coalesce once',t=>{
  const h=harness(t),layer=assembled(h),source=view();h.board.setView(source);h.flush();const initial=layer.stats();
  for(let i=0;i<120;i++){
    h.board.drag={kind:'pan',x:0,y:0,cx:0,cy:0};h.board.move({clientX:i,clientY:-i});h.board.drag=null;
    h.board.zoom(1.001,60,70);h.board.hovered='own';
    const unrelated=structuredClone(source);unrelated.revision++;unrelated.log=[{text:'Controlled chat '+i}];
    unrelated.scene.tokens[0].hp=i;unrelated.scene.tokens[0].notes='Controlled notes '+i;unrelated.scene.partyReports=[{x:i,y:i,label:'Controlled tag'}];
    h.board.setView(unrelated);
  }
  h.flush();let stats=layer.stats();assert.equal(stats.geometryBuilds,initial.geometryBuilds);assert.equal(stats.maskBuilds,initial.maskBuilds);assert.equal(stats.castBuilds,initial.castBuilds);
  const beforeGhost=structuredClone(h.board.view.scene.vision);h.board.drag={kind:'token',id:'own',x:180,y:180};h.board.draw();h.board.drag=null;
  assert.deepEqual(h.board.view.scene.vision,beforeGhost,'A drag ghost must never change authoritative observer DTO origins.');assert.equal(layer.stats().maskBuilds,initial.maskBuilds);
  const paint=h.maskPaints().at(-1);assert.ok(paint);assert.deepEqual(paint.transform,[2,0,0,2,0,0],'Mask draws after world restore while retaining DPR.');
  assert.deepEqual(paint.args.slice(1),[h.board.camera.x,h.board.camera.y,source.scene.width*h.board.camera.z,source.scene.height*h.board.camera.z]);
  for(let i=0;i<120;i++){const changed=structuredClone(source);changed.scene.vision.observers[0].x=41+i/100;h.board.setView(changed);}
  assert.equal(h.jobs.length,1,'One current semantic origin batch must coalesce into one real renderer job.');assert.equal(layer.stats().maskBuilds,initial.maskBuilds);
  h.flush();stats=layer.stats();assert.equal(stats.maskBuilds,initial.maskBuilds+1);assert.equal(stats.geometryBuilds,initial.geometryBuilds);assert.equal(stats.castBuilds,initial.castBuilds+1);
});

// Break: an abandoned scope/map mask publishes into a replacement context or its ready callback repaints after destroy.
test('assembled scope, map and destroy boundaries ignore late mask work and never repaint an old context',t=>{
  const h=harness(t),layer=assembled(h);let source=view();h.board.setView(source);h.flush();let scope={...h.scope};
  for(const [field,value] of [['server','replacement-server'],['room','replacement-room'],['actor','B'],['generation',2]]){
    source=structuredClone(source);source.scene.vision.observers[0].x++;h.board.setView(source);assert.equal(h.jobs.length,1);const abandoned=h.jobs.shift();
    scope={...scope,[field]:value};h.board.setScope(scope);source={...source,id:scope.room,self:{id:scope.actor,role:'player'}};h.board.setView(source);
    const before=layer.stats().maskBuilds,paints=h.maskPaints().length;abandoned();assert.equal(layer.stats().maskBuilds,before);assert.equal(h.maskPaints().length,paints);
    h.flush();assert.equal(layer.stats().maskBuilds,before+1);
  }
  const oldPaints=h.maskPaints().length;source=structuredClone(source);source.scene.mapAsset='replacement-map';source.scene.vision.observers[0].x=150;h.board.setView(source);
  assert.equal(h.maskPaints().length,oldPaints,'Until the replacement map mask is ready, Board must not paint the previous bright texture.');
  h.flush();assert.ok(h.maskPaints().length>oldPaints);
  source=structuredClone(source);source.scene.vision.observers[0].x=151;h.board.setView(source);const abandoned=h.jobs.shift();assert.equal(typeof abandoned,'function');
  h.board.destroy();const after=h.canvas.calls.length;abandoned();h.flush();assert.equal(h.canvas.calls.length,after);assert.equal(layer.stats().bytes,0);assert.equal(layer.stats().entries,0);
});
