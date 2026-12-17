import test from 'node:test';
import assert from 'node:assert/strict';
import {MapBoard} from '../tabletop/web/board.mjs';

function fixture(t) {
  const savedRAF=globalThis.requestAnimationFrame,savedCancel=globalThis.cancelAnimationFrame,frames=new Map();let serial=0,paints=0;
  globalThis.requestAnimationFrame=callback=>{const id=++serial;frames.set(id,callback);return id;};
  globalThis.cancelAnimationFrame=id=>frames.delete(id);
  t.after(()=>{globalThis.requestAnimationFrame=savedRAF;globalThis.cancelAnimationFrame=savedCancel;});
  const ctx=new Proxy({clearRect(){paints++;},measureText:()=>({width:10})},{get:(target,key)=>target[key] || (()=>{})});
  const canvas={style:{},getContext:()=>ctx,hasPointerCapture:()=>false,focus(){},setPointerCapture(){}};
  const board=new MapBoard(canvas,{interactive:false});
  Object.assign(board,{width:800,height:600,dpr:1,camera:{x:0,y:0,z:1},point:event=>event.position});
  board.view={id:'room',self:{role:'dm',id:'dm'},scene:{width:1600,height:1000,gridSize:50,showGrid:false,tokens:[],fog:{enabled:false,revealed:[]},combat:{}}};
  return {board,frames,paints:()=>paints,reset:()=>{paints=0;},flush(){const pending=[...frames];frames.clear();for(const [,callback] of pending)callback();}};
}
test('a pointer burst paints once while retaining the final pan camera',t=>{
  const f=fixture(t),b=f.board;b.drag={kind:'pan',x:0,y:0,cx:0,cy:0};
  for(let i=0;i<120;i++)b.move({clientX:i,clientY:i*2});
  assert.equal(f.paints(),0,'Input handlers should not synchronously repaint the whole scene.');assert.equal(f.frames.size,1);
  assert.deepEqual(b.camera,{x:119,y:238,z:1});f.flush();assert.equal(f.paints(),1);
});
test('zoom bursts keep the cursor anchor and combine their paints',t=>{
  const f=fixture(t),b=f.board;let expected=1;
  for(let i=0;i<120;i++){b.zoom(1.001,200,100);expected=Math.min(4,Math.max(.08,expected*1.001));}
  assert.equal(b.camera.z,expected);assert(Math.abs((200-b.camera.x)/b.camera.z-200)<1e-9);assert(Math.abs((100-b.camera.y)/b.camera.z-100)<1e-9);
  assert.equal(f.frames.size,1);f.flush();assert.equal(f.paints(),1);
});

test('drag release flushes its final preview and sends one move without changing saved coordinates',t=>{
  const f=fixture(t),b=f.board,moves=[];
  const token={id:'tiny',name:'Scout',x:12.5,y:12.5,size:.5,sizeCategory:'Tiny',kind:'hero',color:'#fff',conditions:[],canViewStats:false,hp:null};
  b.view.scene.tokens=[token];b.interactive=true;b.enabled=true;b.onSelect=()=>{};b.onMove=(...args)=>moves.push(args);
  b.down({position:{x:token.x,y:token.y},clientX:token.x,clientY:token.y,pointerId:1,button:0});
  f.flush();f.reset();
  for(let i=0;i<120;i++)b.move({position:{x:100+i,y:100+i},clientX:100+i,clientY:100+i});
  assert.deepEqual({x:token.x,y:token.y},{x:12.5,y:12.5});assert.equal(moves.length,0);
  const {x,y}=b.drag;b.up({pointerId:1});
  assert.deepEqual(moves,[[token.id,x,y]]);assert.equal(f.paints(),1);assert.equal(f.frames.size,0);
  f.flush();assert.equal(f.paints(),1);
});

test('fog painting skips repeated cells while retaining one authoritative stroke on release',t=>{
  const f=fixture(t),b=f.board,commands=[];b.stroke={cells:new Set(),reveal:true};b.onFog=(...args)=>commands.push(args);
  b.paint({x:1,y:1});f.flush();f.reset();
  for(let i=0;i<120;i++)b.paint({x:2,y:2});
  assert.equal(f.paints(),0);assert.equal(f.frames.size,0);assert.deepEqual(b.view.scene.fog.revealed,[]);
  b.up({pointerId:1});assert.deepEqual(commands,[[[0],true]]);
});

test('empty-space hit tests skip inactive bars and still respect public bodies and private bar access',t=>{
  const {board:b}=fixture(t);let slices=0;
  b.view.scene.tokens=Array.from({length:96},(_,i)=>{
    const conditions=[{id:'condition',name:'Condition',stacks:1}],slice=conditions.slice;
    conditions.slice=(...args)=>{slices++;return slice.apply(conditions,args);};
    return {id:'token-'+i,name:'Scout',x:100+i*10,y:100,size:1,conditions,canViewStats:i%2===0,hp:i%2===0?10:null};
  });
  assert.equal(b.hit({x:1500,y:900}),undefined);assert.equal(slices,0);
  const token=b.view.scene.tokens[0];b.view.scene.tokens=[token];b.selected=token.id;
  assert.equal(b.hit({x:token.x,y:160}),token);
  token.canViewStats=false;assert.equal(b.hit({x:token.x,y:160}),undefined);assert.equal(b.hit({x:token.x,y:token.y}),token);
});

test('view updates match tokens in linear work and retain movement animation origins',t=>{
  const {board:b}=fixture(t),count=96;let reads=0;
  const previous=Array.from({length:count},(_,i)=>({get id(){reads++;return 'token-'+i;},x:i,y:20}));
  b.view.scene.tokens=previous;b.animations.set('removed',{});b.draw=()=>{};
  const tokens=Array.from({length:count},(_,i)=>({id:'token-'+i,x:i+10,y:30,...(i===0?{motion:{id:'new-motion',duration:200}}:{})}));
  b.setView({...b.view,scene:{...b.view.scene,tokens}});
  assert(reads<=2*count,'View refresh should index the previous token IDs once.');assert.equal(b.animations.has('removed'),false);
  assert.deepEqual(b.animations.get('token-0').from,{x:0,y:20,z:0});assert.deepEqual(b.animations.get('token-0').to,{x:10,y:30,z:0});
});

test('destroy cancels a queued input paint',t=>{
  const f=fixture(t),b=f.board;b.drag={kind:'pan',x:0,y:0,cx:0,cy:0};b.move({clientX:1,clientY:1});
  assert.equal(f.frames.size,1);b.destroy();assert.equal(f.frames.size,0);f.flush();assert.equal(f.paints(),0);
});

test('only the current map image can redraw or report a load failure',t=>{
  const {board:b}=fixture(t),previous=globalThis.Image,images=[],errors=[];let draws=0;
  globalThis.Image=class {constructor(){images.push(this);}};
  t.after(()=>{globalThis.Image=previous;});b.draw=()=>draws++;b.onError=text=>errors.push(text);
  b.setImage('old-map');b.setImage('current-map');
  images[0].onload();images[0].onerror();assert.equal(draws,0);assert.deepEqual(errors,[]);
  images[1].onload();images[1].onerror();assert.equal(draws,1);assert.deepEqual(errors,['The map image could not be loaded.']);
  b.image=null;images[1].onload();images[1].onerror();assert.equal(draws,1);assert.equal(errors.length,1);
});

test('map image callbacks after destruction neither redraw nor report errors',t=>{
  const {board:b}=fixture(t),previous=globalThis.Image,images=[],errors=[];let draws=0;
  globalThis.Image=class {constructor(){images.push(this);}};
  t.after(()=>{globalThis.Image=previous;});b.draw=()=>draws++;b.onError=text=>errors.push(text);
  b.setImage('map');b.destroy();images[0].onload();images[0].onerror();assert.equal(draws,0);assert.deepEqual(errors,[]);
});
