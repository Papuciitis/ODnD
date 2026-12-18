import test from 'node:test';
import assert from 'node:assert/strict';
import {MapBoard} from '../tabletop/web/board.mjs';

const tick=async()=>{await Promise.resolve();await Promise.resolve();};

test('rapid approved steps keep the current position and the corner instead of teleporting to the previous destination',t=>{
  const {board}=fixture(t),move=(id,x,y)=>{
    const view=structuredClone(board.view),token=view.scene.tokens[0],from={x:token.x,y:token.y,z:0},to={x,y,z:0};
    Object.assign(token,to,{motion:{id,from,to,points:[from,to],duration:800}});board.setView(view);
  };
  move('east',412.5,512.5);board.animations.get('tiny').start=performance.now()-200;
  move('south',412.5,612.5);const token=board.view.scene.tokens[0],shown=board.displayToken(token);
  assert.ok(shown.x>335 && shown.x<345);assert.equal(shown.y,512.5);
  const animation=board.animations.get('tiny');animation.start=performance.now()-animation.duration*.75;
  const turned=board.displayToken(token);assert.equal(turned.x,412.5);assert.ok(turned.y>512.5 && turned.y<612.5);
});
function fixture(t) {
  const previous=globalThis.ResizeObserver,listeners=new Map(),moves=[],pending=[],errors=[];
  globalThis.ResizeObserver=class {observe(){} disconnect(){}};
  t.after(()=>{globalThis.ResizeObserver=previous;});
  const board=new MapBoard({getContext:()=>({}),addEventListener:(name,fn)=>listeners.set(name,fn)},
    {onMove:(id,x,y)=>{moves.push({id,x,y});return new Promise(resolve=>pending.push(resolve));},onError:text=>errors.push(text)});
  board.draw=()=>{};board.camera={z:1};board.enabled=true;board.selected='tiny';
  board.setView({id:'room',self:{role:'player',id:'actor'},scene:{width:1600,height:1000,gridSize:50,tokens:[{id:'tiny',ownerId:'actor',x:312.5,y:512.5,size:.5,sizeCategory:'Tiny'}]}});
  const key=(name,repeat=false)=>listeners.get('keydown')({key:name,repeat,preventDefault(){}});
  const release=name=>listeners.get('keyup')?.({key:name});
  const ack=(update={},success=true)=>{
    const resolve=pending.shift();
    if(success){const last=moves.at(-1),token={...board.view.scene.tokens[0],x:last.x,y:last.y,...update};board.setView({...board.view,scene:{...board.view.scene,tokens:[token]}});resolve(board.view);}
    else resolve(null);
  };
  return {board,listeners,moves,pending,errors,key,release,ack};
}

test('three discrete arrow presses wait for acknowledgements and move three Tiny half-squares',async t=>{
  const f=fixture(t);f.key('ArrowRight');f.key('ArrowRight');f.key('ArrowRight');
  assert.deepEqual(f.moves,[{id:'tiny',x:337.5,y:512.5}]);assert.equal(f.board.view.scene.tokens[0].x,312.5);
  f.ack();await tick();assert.equal(f.moves[1].x,362.5);
  f.ack();await tick();assert.equal(f.moves[2].x,387.5);
  f.ack();await tick();assert.equal(f.moves.length,3);assert.equal(f.board.view.scene.tokens[0].x,387.5);
});

test('queued movement rechecks changed conditions after the preceding acknowledgement',async t=>{
  const f=fixture(t);f.key('ArrowRight');f.key('ArrowRight');f.ack({conditionState:{blocked:true,reason:'restrained'}});await tick();
  assert.equal(f.moves.length,1);assert.match(f.errors[0],/restrained/);
});

for(const change of ['selection','disabled','room','actor','explicit same-room session'])test('queued arrows cancel after '+change,async t=>{
  const f=fixture(t);f.key('ArrowRight');f.key('ArrowRight');
  if(change==='selection')f.board.selected='other';
  if(change==='disabled'){f.board.enabled=false;f.board.enabled=true;}
  if(change==='room')f.board.setView({...f.board.view,id:'other-room'});
  if(change==='actor')f.board.setView({...f.board.view,self:{role:'player',id:'other-actor'}});
  if(change==='explicit same-room session')f.board.cancelKeyboardMoves(true);
  f.ack();await tick();assert.equal(f.moves.length,1);
});

test('server rejection clears queued arrows without sending another move',async t=>{
  const f=fixture(t);f.key('ArrowRight');f.key('ArrowRight');f.ack({},false);await tick();assert.equal(f.moves.length,1);
});

test('held-key repeats stay bounded and keyup removes their unsent backlog',async t=>{
  const f=fixture(t);f.key('ArrowRight');for(let i=0;i<120;i++)f.key('ArrowRight',true);
  f.release('ArrowRight');f.ack();await tick();assert.equal(f.moves.length,1);
});

test('a rejected onMove promise is handled and cancels pending intents',async t=>{
  const f=fixture(t);let reject;f.board.onMove=()=>new Promise((resolve,failure)=>{reject=failure;});
  f.key('ArrowRight');f.key('ArrowDown');reject(new Error('Cannot enter concealed fog.'));await tick();
  assert.equal(f.board.keyboardMove,null);assert.equal(f.board.keyboardQueue.length,0);assert.match(f.errors[0],/concealed fog/);
});

test('blur and refocus retain the same-token transport guard until its acknowledgement',async t=>{
  const f=fixture(t);f.key('ArrowRight');f.key('ArrowDown');f.listeners.get('blur')();f.key('ArrowRight');
  assert.deepEqual(f.moves,[{id:'tiny',x:337.5,y:512.5}]);
  f.ack();await tick();assert.deepEqual(f.moves[1],{id:'tiny',x:362.5,y:512.5});
  f.ack();await tick();assert.equal(f.moves.length,2,'The pre-blur queued ArrowDown must remain cancelled.');
});

test('a connection pause retains the transport guard when the same session resumes before acknowledgement',async t=>{
  const f=fixture(t);f.key('ArrowRight');f.key('ArrowDown');f.board.enabled=false;f.board.enabled=true;f.key('ArrowRight');
  assert.deepEqual(f.moves,[{id:'tiny',x:337.5,y:512.5}]);
  f.ack();await tick();assert.deepEqual(f.moves[1],{id:'tiny',x:362.5,y:512.5});
  f.ack();await tick();assert.equal(f.moves.length,2);
});

for(const replacement of ['room','actor'])test('a pending request does not block or cancel replacement-'+replacement+' arrows',async t=>{
  const f=fixture(t);f.key('ArrowRight');
  const actor=replacement==='actor'?'replacement-actor':'actor';
  f.board.setView({...f.board.view,id:replacement==='room'?'replacement':'room',self:{role:'player',id:actor},scene:{...f.board.view.scene,tokens:[{...f.board.view.scene.tokens[0],ownerId:actor,x:712.5}]}});
  f.key('ArrowRight');f.key('ArrowRight');assert.equal(f.moves.length,2);assert.equal(f.moves[1].x,737.5);
  f.pending.shift()(null);await tick();assert.equal(f.moves.length,2);
  f.ack();await tick();assert.equal(f.moves[2].x,762.5);f.ack();await tick();assert.equal(f.moves.length,3);
});
