import test from 'node:test';
import assert from 'node:assert/strict';
import {MapBoard} from '../tabletop/web/board.mjs';
import {normalizeRoute} from '../tabletop/web/route-preview.mjs';
import {Slates} from '../tabletop/web/slates.mjs';
import {TokenTools} from '../tabletop/web/token-tools.mjs';
import createRenderDom from './helpers/render-dom.cjs';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

const point=(x,y,z=0)=>({x,y,z});
function fixture(t,{role='player',tiny=false,interactive=true}={}){
  const saved=globalThis.ResizeObserver;globalThis.ResizeObserver=class{observe(){} disconnect(){}};t.after(()=>{globalThis.ResizeObserver=saved;});
  const listeners=new Map(),commands=[],walls=[],errors=[],statuses=[];let captured=false;
  const ctx=new Proxy({measureText:()=>({width:10})},{get:(target,key)=>target[key] || (()=>{})});
  const canvas={style:{},getContext:()=>ctx,addEventListener:(name,fn)=>listeners.set(name,fn),focus(){},setPointerCapture(){captured=true;},hasPointerCapture:()=>captured,releasePointerCapture(){captured=false;}};
  const board=new MapBoard(canvas,{interactive,onSelect(){},onError:text=>errors.push(text),onRouteMove:payload=>{commands.push(payload);return Promise.resolve(board.view);},onWallCommand:payload=>{walls.push(payload);return Promise.resolve(board.view);}});
  Object.assign(board,{width:500,height:400,dpr:1,camera:{x:0,y:0,z:1},point:event=>({x:event.clientX,y:event.clientY})});
  board.draw=()=>{};board.onRouteChange=state=>statuses.push(state);board.enabled=true;
  board.setScope?.({server:'server-a',room:'room',actor:'actor',generation:1});
  const token={id:'token',ownerId:'actor',name:'Scout',x:tiny?13.2:25,y:tiny?17.4:25,size:tiny?.5:1,mobility:{z:tiny?10:0,mode:tiny?'fly':'walk'},travelState:{remaining:30,multiplier:1},conditions:[]};
  const view={id:'room',self:{role,id:'actor'},scene:{width:500,height:400,gridSize:50,distancePerSquare:5,distanceUnit:'ft',spatialRevision:2,mapAsset:'map',walls:[],tokens:[token],fog:{enabled:false,revealed:[]},combat:{active:true},adventure:{metric:'straight',limitDistance:true}}};
  board.setView(view);board.selected=token.id;
  const event=(x,y,extra={})=>({clientX:x,clientY:y,pointerId:1,button:0,preventDefault(){},...extra});
  return {board,commands,walls,errors,statuses,listeners,token,view,event,drag(x=125,y=25){board.down(event(token.x,token.y));board.move(event(x,y));board.up(event(x,y));},update(change){const next=structuredClone(board.view);change(next);board.setView(next);}};
}
test('door controls are GM-only, stay focused across updates and ignore stale or double activations',async t=>{
  const f=fixture(t,{role:'dm'}),b=f.board,{Node}=createRenderDom();
  const host=b.conditionHost=new Node('div');
  b.canvas.ownerDocument={createElement(tag){
    const node=new Node(tag);node.style={};node.dataset={};
    node.remove=()=>{host.children=host.children.filter(n=>n!==node);};return node;
  }};
  f.update(v=>{v.scene.doors=[{id:'gate',a:point(100,100),b:point(100,150),open:true}];});
  const draw=()=>{b.drawDoors();return host.children.find(n=>n.dataset.doorId==='gate');};
  const node=draw();assert.equal(node.getAttribute('aria-label'),'Close door');
  let writes=0;const set=node.setAttribute.bind(node);node.setAttribute=(...args)=>{writes++;set(...args);};
  for(let i=0;i<60;i++)draw();
  assert.equal(writes,0,'Animation frames with an unchanged map do not update door controls');
  f.update(v=>Object.assign(v.scene.tokens[0],{x:100,y:125}));
  assert.equal(draw(),node);
  const centreX=b.camera.x+100*b.camera.z,centreY=b.camera.y+125*b.camera.z;
  assert.ok(Math.max(Math.abs(parseFloat(node.style.left)-centreX),Math.abs(parseFloat(node.style.top)-centreY))>=20,'A token in the doorway stays draggable at its centre');
  f.update(v=>Object.assign(v.scene.tokens[0],{x:25,y:25}));draw();
  assert.equal(parseFloat(node.style.top),centreY);
  b.camera.y+=10;draw();assert.equal(parseFloat(node.style.top),centreY+10);
  node.onclick();node.onclick();await Promise.resolve();
  assert.deepEqual(f.walls,[{type:'door.set',id:'gate',open:false,expectedSpatialRevision:2}]);
  f.update(v=>{v.scene.doors[0].open=false;v.scene.spatialRevision++;});
  assert.equal(draw(),node);assert.equal(node.getAttribute('aria-label'),'Open door');
  b.beginRoute();assert.equal(draw(),undefined,'A marker must not catch waypoint clicks.');
  node.onclick();assert.equal(f.walls.length,1);b.cancelRoute();
  b.setWallMode('erase');const erase=draw();assert.equal(erase.getAttribute('aria-label'),'Remove door');
  erase.onclick();await Promise.resolve();
  assert.deepEqual(f.walls[1],{type:'door.delete',id:'gate',expectedSpatialRevision:3});
  f.update(v=>{v.self.role='player';});assert.equal(draw(),undefined);erase.onclick();assert.equal(f.walls.length,2);
  f.update(v=>{v.self.role='dm';});b.interactive=false;assert.equal(draw(),undefined);
});
test('middle-drag pans while cutting a door or planning a route without editing the map or drafting a waypoint',t=>{
  const f=fixture(t,{role:'dm'}),b=f.board;
  for(const tool of ['door','route']){
    if(tool==='door')b.setWallMode('door');else b.beginRoute('token');
    const start=b.camera.x;
    b.down(f.event(200,150,{button:1}));b.move(f.event(225,150,{button:1}));b.up(f.event(225,150,{button:1}));
    assert.equal(b.camera.x,start+25);assert.equal(f.walls.length,0);assert.equal(f.commands.length,0);
    if(tool==='door')assert.equal(b.wallTools.mode,'door');else assert.equal(b.routeDraft.candidate,undefined);
  }
});
test('dragging across a partition previews and submits the same open detour and lights only its travelled squares',async t=>{
  const f=fixture(t),b=f.board;
  f.update(v=>{v.scene.spatialRevision++;v.scene.walls=[{id:'door',a:{x:100,y:0},b:{x:100,y:100}}];v.scene.combat.active=false;});
  b.down(f.event(25,25));b.move(f.event(175,25));
  const route=b.getRouteState();assert.ok(route.canSubmit);assert.ok(route.points.some(p=>p.y>=125));
  assert.ok(route.tiles.some(p=>p.x===100 && p.y===100));assert.ok(!route.tiles.some(p=>p.x===100 && p.y===0));
  const dots=[];b.ctx.fillRect=(...values)=>dots.push(values);b.drawRouteTiles();
  assert.ok(dots.some(([x,y])=>x>=100 && x<150 && y>=100 && y<150));
  const index=b.routeIndex,query=index.query;let queries=0;
  b.routeIndex={...index,query(...args){queries++;return query(...args);}};
  for(let i=0;i<80;i++){b.move(f.event(175+i%10,25));b.drawRouteTiles();b.drawRoute();}
  assert.equal(queries,0,'One snapped hover must not repeat pathfinding for each pointer event or paint.');
  b.up(f.event(175,25));await Promise.resolve();assert.equal(f.commands.length,1);assert.deepEqual(f.commands[0].points,route.points);
});
test('dragging a listed token from the compendium into the same square uses the same legal detour',async t=>{
  const f=fixture(t),b=f.board;
  f.update(v=>{v.scene.spatialRevision++;v.scene.walls=[{id:'door',a:{x:100,y:0},b:{x:100,y:100}}];v.scene.combat.active=false;});
  b.beginRoute();b.down(f.event(175,25));const preview=b.getRouteState();b.cancelRoute();
  await Slates.prototype.place.call({connected:true,board:b,getView:()=>b.view,command:async action=>{f.commands.push(action);return b.view;},selectToken(){},notify:message=>f.errors.push(message)},{kind:'token',id:'token'},{x:175,y:25});
  assert.deepEqual(f.errors,[]);assert.deepEqual(f.commands[0].points,preview.points);assert.equal(f.commands[0].expectedSpatialRevision,3);
});
test('arrow keys during wall or light editing leave the selected token and tool alone',t=>{
  const f=fixture(t,{role:'dm'}),b=f.board,moves=[];b.onMove=(...args)=>moves.push(args);
  b.setWallMode('door');b.keyboard(f.event(0,0,{key:'ArrowRight'}));
  assert.equal(b.wallTools.mode,'door');b.tool='lights';b.keyboard(f.event(0,0,{key:'ArrowRight'}));
  assert.equal(moves.length,0);
});
test('tile overlay follows the affordable prefix, skips diagonal grazes and uses half-size Tiny tiles',t=>{
  const f=fixture(t),b=f.board;
  f.update(v=>{v.scene.tokens[0].travelState.remaining=8;});
  b.beginRoute();b.down(f.event(225,225));
  assert.deepEqual(b.getRouteState().tiles,[{x:50,y:50,size:50}]);
  const tiny=fixture(t,{tiny:true});tiny.board.beginRoute();tiny.board.down(tiny.event(62,17));
  assert.deepEqual(tiny.board.getRouteState().tiles,[{x:25,y:0,size:25},{x:50,y:0,size:25}]);
});
test('Escape leaves a map editing mode and Delete acts only on a selected GM wall',async t=>{
  const f=fixture(t,{role:'dm'}),b=f.board;
  f.update(v=>{v.scene.spatialRevision++;v.scene.walls=[{id:'edge',a:{x:100,y:0},b:{x:100,y:200}}];});
  b.setWallMode('edit');b.down(f.event(100,75));b.up(f.event(100,75));
  b.keyboard(f.event(0,0,{key:'Delete'}));await Promise.resolve();assert.equal(f.walls.length,1);
  b.keyboard(f.event(0,0,{key:'Escape'}));assert.equal(b.wallTools.getState().mode,null);
  b.keyboard(f.event(0,0,{key:'Delete'}));assert.equal(f.walls.length,1);
});
test('ordinary drag previews canonical route without optimistic movement and submits once',async t=>{
  const f=fixture(t),b=f.board;b.down(f.event(25,25));b.move(f.event(124,29));
  assert.equal(f.commands.length,0);assert.equal(f.token.x,25);assert.equal(b.getRouteState().canSubmit,true);
  assert.deepEqual(b.getRouteState().points,[point(25,25),point(125,25)]);
  b.up(f.event(124,29));b.up(f.event(124,29));await Promise.resolve();
  assert.deepEqual(f.commands,[{id:'token',points:[point(25,25),point(125,25)],expectedSpatialRevision:2,expectedStart:point(25,25)}]);
});
test('only a connected GM can click for a light, drag out a radius, or drag an existing light',t=>{
  const f=fixture(t,{role:'dm'}),b=f.board,actions=[],edits=[];
  b.onLightSelect=id=>edits.push(id);
  b.onLightDrop=(id,fields)=>actions.push({id,fields});b.tool='lights';
  b.down(f.event(125,75));b.up(f.event(125,75));
  assert.deepEqual(actions,[{id:null,fields:{x:125,y:75,range:20}}]);
  b.down(f.event(225,175));b.move(f.event(325,175));assert.equal(actions.length,1);
  b.up(f.event(325,175));assert.deepEqual(actions[1],{id:null,fields:{x:225,y:175,range:10}});
  f.update(v=>{v.scene.lights=[{id:'one',x:125,y:75,range:20}];});
  b.down(f.event(126,75));b.move(f.event(176,125));b.up(f.event(176,125));
  assert.deepEqual(actions[2],{id:'one',fields:{x:175,y:125}});
  assert.deepEqual(edits,[],'Dragging a light must not open the inspector.');
  b.down(f.event(125,75));b.up(f.event(125,75));assert.equal(actions.length,3);
  assert.deepEqual(edits,['one'],'A tap opens the existing light without creating another one.');
  b.down(f.event(175,125));b.move(f.event(255,175));b.keyboard(f.event(0,0,{key:'Escape'}));b.up(f.event(255,175));
  assert.equal(b.tool,'select');assert.equal(actions.length,3);assert.equal(f.commands.length,0);
  for(const [role,enabled] of [['player',true],['dm',false]]){
    const g=fixture(t,{role});g.board.onLightDrop=b.onLightDrop;g.board.onLightSelect=b.onLightSelect;g.board.enabled=enabled;g.board.tool='lights';
    g.update(v=>{v.scene.lights=[{id:'one',x:125,y:75,range:20}];});
    g.board.down(g.event(125,75));g.board.up(g.event(125,75));
  }
  assert.equal(actions.length,3);assert.deepEqual(edits,['one']);
});
test('light gestures convert metres and abandon replaced scenes, changed origins and off-map clicks',t=>{
  const f=fixture(t,{role:'dm'}),b=f.board,actions=[];
  f.update(v=>{v.scene.distanceUnit='m';v.scene.distancePerSquare=1.524;});
  b.onLightDrop=(id,fields)=>actions.push({id,fields});b.tool='lights';
  b.down(f.event(125,75));b.up(f.event(325,75));assert.equal(actions[0].fields.range,20);
  b.down(f.event(-25,75));b.up(f.event(-25,75));
  b.down(f.event(125,75));f.update(v=>{v.scene.mapAsset='next';v.scene.lights=[{id:'lamp',x:125,y:75,range:15}];});
  b.up(f.event(175,75));b.tool='lights';
  b.down(f.event(125,75));f.update(v=>{v.scene.lights[0].x=155;});b.up(f.event(225,75));
  assert.equal(actions.length,1);
});
test('stationary click and a drag within the original canonical cell select without movement',t=>{
  const f=fixture(t);f.board.down(f.event(25,25));f.board.up(f.event(25,25));f.drag(29,28);assert.deepEqual(f.commands,[]);
});
test('a sub-threshold Tiny pointer tremor never snaps an exact start into an unintended move',t=>{
  const f=fixture(t,{tiny:true});f.drag(f.token.x+1,f.token.y+1);assert.deepEqual(f.commands,[]);
});
for(const cancel of ['Escape','pointercancel','lostpointercapture','disable','tool','destroy'])test(cancel+' discards an ordinary drag without movement',t=>{
  const f=fixture(t),b=f.board;b.down(f.event(25,25));b.move(f.event(125,25));
  if(cancel==='Escape')b.keyboard({key:'Escape',preventDefault(){}});
  else if(cancel==='disable')b.enabled=false;else if(cancel==='tool')b.tool='pan';else if(cancel==='destroy')b.destroy();else f.listeners.get(cancel)();
  b.up(f.event(125,25));assert.deepEqual(f.commands,[]);
});
test('plan route confirms two waypoints and Move excludes the hover candidate',async t=>{
  const f=fixture(t),b=f.board;assert.equal(b.beginRoute('token'),true);
  for(const [x,y] of [[125,25],[125,125]]){b.down(f.event(x,y));b.up(f.event(x,y));}
  f.listeners.get('lostpointercapture')({pointerId:1});
  b.move(f.event(225,125));assert.equal(f.commands.length,0);assert.equal(b.getRouteState().active,true);
  await b.submitRoute();assert.deepEqual(f.commands[0].points,normalizeRoute({scene:f.view.scene,token:f.token,start:point(25,25),points:[point(125,25),point(125,125)]}));
});
test('planned Tiny route preserves exact off-grid committed start and altitude',async t=>{
  const f=fixture(t,{tiny:true}),b=f.board;b.beginRoute('token');b.down(f.event(62,37));b.up(f.event(62,37));await b.submitRoute();
  assert.deepEqual(f.commands[0].expectedStart,point(13.2,17.4,10));assert.deepEqual(f.commands[0].points,[point(13.2,17.4,10),point(62.5,37.5,10)]);
});
test('Cancel and Escape clear confirmed plans without movement',t=>{
  const f=fixture(t),b=f.board;for(const method of ['cancelRoute','escape']){b.beginRoute('token');b.down(f.event(125,25));if(method==='escape')b.keyboard({key:'Escape',preventDefault(){}});else b.cancelRoute();}assert.deepEqual(f.commands,[]);assert.equal(b.getRouteState().active,false);
});
for(const change of ['geometry','start','altitude','owner','size','map','room','actor','server','generation'])test('draft invalidates after '+change,t=>{
  const f=fixture(t),b=f.board;b.beginRoute('token');b.down(f.event(125,25));
  if(change==='server' || change==='generation')b.setScope({server:change==='server'?'server-b':'server-a',room:'room',actor:'actor',generation:change==='generation'?2:1});
  else f.update(view=>{const token=view.scene.tokens[0];if(change==='geometry')view.scene.spatialRevision++;if(change==='start')token.x+=50;if(change==='altitude')token.mobility.z=10;if(change==='owner')token.ownerId='other';if(change==='size')token.size=.5;if(change==='map')view.scene.mapAsset='other';if(change==='room')view.id='other';if(change==='actor')view.self.id='other';});
  assert.equal(b.getRouteState().active,false);
});
test('HP/chat updates retain a draft while changed allowance reevaluates its accepted prefix',t=>{
  const f=fixture(t),b=f.board;b.beginRoute('token');b.down(f.event(225,25));
  f.update(view=>{view.scene.tokens[0].hp=7;view.log=[{text:'hello'}];});assert.equal(b.getRouteState().active,true);
  f.update(view=>{view.scene.tokens[0].travelState.remaining=5;});const state=b.getRouteState();assert.equal(state.canSubmit,true);assert.equal(state.stop.reason,'range');assert.equal(state.accepted.at(-1).x,75);assert.equal(state.points.at(-1).x,225);
});
test('walls reject a draft, Ethereal keeps cost and force bypasses cost separately',t=>{
  const f=fixture(t,{role:'dm'}),b=f.board;f.update(v=>{v.scene.walls=[{id:'wall',a:{x:100,y:0},b:{x:100,y:400}}];v.scene.spatialRevision++;});
  b.beginRoute('token');b.down(f.event(225,25));assert.equal(b.getRouteState().canSubmit,false);assert.equal(b.getRouteState().stop.reason,'wall');
  f.update(v=>{v.scene.tokens[0].conditions=[{id:'ethereal'}];});assert.equal(b.getRouteState().canSubmit,true);assert.equal(b.getRouteState().cost,20);
  b.forceMovement=true;assert.equal(b.getRouteState().cost,0);
});
test('the whole requested route cannot cross a concealed intermediate grid cell',t=>{
  const f=fixture(t),b=f.board;f.update(v=>{v.scene.fog={enabled:true,revealed:[0,2]};});b.beginRoute('token');b.down(f.event(125,25));assert.equal(b.getRouteState().canSubmit,false);assert.match(b.getRouteState().label,/revealed/i);
});
test('a GM sees geometric distance when another player private cost is unavailable',t=>{
  const f=fixture(t,{role:'dm'}),b=f.board;f.update(v=>{Object.assign(v.scene.tokens[0],{ownerId:'other',travelState:{remaining:null}});});b.beginRoute('token');b.down(f.event(125,25));assert.match(b.getRouteState().label,/distance.*cost.*private/i);assert.equal(b.getRouteState().canSubmit,true);
});
test('pending route blocks repeated submissions and ignores abandoned failure',async t=>{
  const f=fixture(t),b=f.board;let reject;b.onRouteMove=payload=>{f.commands.push(payload);return new Promise((_,no)=>{reject=no;});};b.beginRoute('token');b.down(f.event(125,25));const pending=b.submitRoute();b.submitRoute();assert.equal(f.commands.length,1);
  b.setScope({server:'other',generation:1});reject(new Error('old error'));await pending;assert.deepEqual(f.errors,[]);
});
test('a destroyed Board never emits route updates from a deferred command',async t=>{
  const f=fixture(t),b=f.board;let reject;b.onRouteMove=()=>new Promise((_,no)=>{reject=no;});b.beginRoute();b.down(f.event(125,25));const pending=b.submitRoute();b.destroy();const count=f.statuses.length;reject(new Error('late error'));await pending;assert.equal(f.statuses.length,count);assert.deepEqual(f.errors,[]);
});
test('walls stay locked in Select and explicit GM mode delegates exact gestures and mode switches cancel routes',async t=>{
  const f=fixture(t,{role:'dm'}),b=f.board;b.down(f.event(250,250));b.move(f.event(350,250));b.up(f.event(350,250));assert.equal(f.walls.length,0);
  b.beginRoute('token');b.setWallMode('line');assert.equal(b.getRouteState().active,false);b.down(f.event(101,101));b.move(f.event(201,101));b.up(f.event(201,101));await Promise.resolve();assert.deepEqual(f.walls[0],{type:'walls.add',segments:[{a:{x:100,y:100},b:{x:200,y:100}}]});
  b.beginRoute('token');assert.equal(b.wallTools.getState().mode,null);
});
test('player and read-only previews attach no wall editing controls or route authority',t=>{
  const f=fixture(t);f.board.setWallMode('line');assert.equal(f.board.wallTools.getState().mode,null);
  const preview=fixture(t,{role:'dm',interactive:false});assert.equal(preview.listeners.size,0);assert.equal(preview.board.beginRoute('token'),false);preview.board.setWallMode('line');assert.equal(preview.board.wallTools,undefined);
});
function slateFixture(t,options={}){
  const f=fixture(t,options),original=globalThis.document,{Node}=createRenderDom();
  globalThis.document={createElement:tag=>new Node(tag),createTextNode:text=>new Node('#text','',text)};t.after(()=>{globalThis.document=original;});
  f.board.canvas.parentElement=new Node('div');const host=new Node('section');
  const slate=Object.assign(Object.create(Slates.prototype),{getView:()=>f.board.view,board:f.board,connected:true});slate.mountSpatialControls(host);
  return {...f,slate,host};
}
test('actual Scene wall controls are GM-only and wire Finish, Cancel, free placement and Delete',async t=>{
  const f=slateFixture(t,{role:'dm'}),s=f.slate,b=f.board;assert.equal(s.wallsSection.hidden,false);
  s.wallMode.value='polyline';s.wallMode.onchange();b.down(f.event(100,100));b.up(f.event(100,100));b.down(f.event(200,100));b.up(f.event(200,100));
  assert.equal(s.wallFinish.disabled,false);await s.wallFinish.onclick();assert.equal(f.walls.length,1);
  s.wallCancel.onclick();assert.equal(s.wallMode.value,'');s.wallFree.checked=true;s.wallFree.onchange();assert.equal(b.wallFree,true);
  f.update(v=>{v.scene.spatialRevision++;v.scene.walls=[{id:'saved-edge',a:{x:100,y:100},b:{x:200,y:100}}];});
  s.wallMode.value='edit';s.wallMode.onchange();b.down(f.event(150,100));b.up(f.event(150,100));assert.equal(s.wallDelete.hidden,false);assert.equal(s.wallDelete.disabled,false);
  await s.wallDelete.onclick();assert.deepEqual(f.walls[1],{type:'wall.delete',id:'saved-edge',expectedSpatialRevision:3});
  f.update(v=>{v.self.role='player';});assert.equal(s.wallsSection.hidden,true);assert.equal(s.wallMode.disabled,true);assert.equal(b.wallTools.getState().mode,null);
});
test('actual route strip Move sends confirmed points and Cancel restores canvas focus without a move',async t=>{
  const f=slateFixture(t),s=f.slate,b=f.board;let focused=0;b.canvas.focus=()=>focused++;
  b.beginRoute('token');assert.equal(s.routeStrip.hidden,false);assert.equal(s.routeMove.disabled,true);b.down(f.event(125,25));b.up(f.event(125,25));assert.equal(s.routeMove.disabled,false);
  const before=focused;s.routeCancel.onclick();assert.equal(focused,before+1);assert.equal(s.routeStrip.hidden,true);assert.equal(f.commands.length,0);
  b.beginRoute('token');b.down(f.event(125,25));b.up(f.event(125,25));await s.routeMove.onclick();assert.equal(f.commands.length,1);assert.equal(s.routeStrip.hidden,true);
});
test('saved preview wall painting uses world geometry without mutation handlers',t=>{
  const f=fixture(t,{role:'dm',interactive:false}),lines=[];f.board.ctx.moveTo=(...args)=>lines.push(['from',...args]);f.board.ctx.lineTo=(...args)=>lines.push(['to',...args]);
  f.view.scene.walls=[{id:'edge',a:{x:0,y:50},b:{x:500,y:50}}];f.board.drawWalls();assert.deepEqual(lines,[['from',0,50],['to',500,50],['from',0,50],['to',500,50]]);assert.equal(f.listeners.size,0);
});
test('a replaced session releases its pending route without letting the old failure alter the new one',async t=>{
  const f=fixture(t),b=f.board,rejects=[];b.onRouteMove=()=>new Promise((_,no)=>rejects.push(no));b.beginRoute();b.down(f.event(125,25));const old=b.submitRoute();
  b.setScope({server:'other',room:'room',actor:'actor',generation:2});assert.equal(b.getRouteState().pending,false);assert.equal(b.beginRoute(),true);b.down(f.event(125,25));const current=b.submitRoute();
  rejects[0](new Error('old error'));await old;assert.equal(b.getRouteState().pending,true);assert.deepEqual(f.errors,[]);rejects[1](new Error('current error'));await current;assert.deepEqual(f.errors,['current error']);
});
test('actual app route callback derives force only from the current DM setting',async()=>{
  const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8'),commands=[],scope={MapBoard:class{constructor(canvas,callbacks){this.callbacks=callbacks;}},$:()=>({}),command:payload=>commands.push(payload),selectToken(){},notify(){},view:{self:{role:'player'}}};
  vm.createContext(scope);vm.runInContext(source.slice(source.indexOf('const board=new MapBoard('),source.indexOf('tokenTools=new TokenTools(')),scope);const board=vm.runInContext('board',scope),route={id:'token',points:[point(25,25),point(75,25)],expectedSpatialRevision:2,expectedStart:point(25,25),force:true};
  board.forceMovement=true;board.callbacks.onRouteMove(route);assert.equal(commands[0].force,undefined);scope.view.self.role='dm';board.forceMovement=false;board.callbacks.onRouteMove(route);assert.equal(commands[1].force,undefined);board.forceMovement=true;board.callbacks.onRouteMove(route);assert.equal(commands[2].force,true);
});
test('actual token menu Plan route action enters the current token plan and stale menu actions stay inert',t=>{
  const f=fixture(t),original={document:globalThis.document,innerWidth:globalThis.innerWidth,innerHeight:globalThis.innerHeight},{Node}=createRenderDom();
  class Element extends Node{constructor(...args){super(...args);this.style={};this.offsetWidth=200;this.offsetHeight=300;this.classList={add(){}};}}
  globalThis.document={createElement:tag=>new Element(tag)};globalThis.innerWidth=800;globalThis.innerHeight=600;t.after(()=>Object.assign(globalThis,original));
  const tools=Object.assign(Object.create(TokenTools.prototype),{menu:new Element('div'),board:f.board,getSelected:()=>f.board.selected,getView:()=>f.board.view,selectToken:id=>{f.board.selected=id;},connected:true});
  tools.showMenu({tokenId:'token',x:10,y:10,point:point(25,25)});const plan=tools.menu.all('button').find(node=>node.textContent==='Plan route');assert(plan);plan.onclick();assert.equal(f.board.getRouteState().planning,true);assert.equal(tools.menu.hidden,true);
  f.board.cancelRoute();plan.onclick();assert.equal(f.board.getRouteState().planning,false);
});
test('confirmed routes stay bounded to 256 canonical vertices',t=>{
  const f=fixture(t),b=f.board;b.beginRoute();for(let i=0;i<255;i++)b.down(f.event(i%2?25:75,25));
  assert.equal(b.getRouteState().points.length,256);b.down(f.event(25,25));assert.equal(b.getRouteState().points.length,256);assert.match(f.errors.at(-1),/256/);assert.equal(f.commands.length,0);
});
test('route index is reused for pointer and HP/chat changes but never across replacement scopes',t=>{
  const f=fixture(t),b=f.board;b.beginRoute();b.down(f.event(125,25));const index=b.routeIndex;
  for(let i=0;i<20;i++)b.move(f.event(126+i,25));f.update(v=>{v.scene.tokens[0].hp=4;v.log=[{text:'chat'}];});assert.equal(b.routeIndex,index);
  b.setScope({server:'other',room:'room',actor:'actor',generation:2});f.update(v=>{v.scene.walls=[{id:'other-wall',a:{x:100,y:0},b:{x:100,y:400}}];});b.beginRoute();b.down(f.event(225,25));assert.notEqual(b.routeIndex,index);assert.equal(b.getRouteState().stop.reason,'wall');
});
test('real RoomService accepts the two-waypoint payload from the actual Move handler',async t=>{
  const f=slateFixture(t),service=new RoomService(new MemoryStore()),dm=await service.create('0123456789abcdef','Draft route','GM'),key='a'.repeat(64),player=await service.join(key,'Scout');
  await service.command(dm.key,{type:'fog.all',reveal:true});const view=await service.view(key),token=view.scene.tokens.find(row=>row.ownerId===player.self.id),b=f.board;
  b.setScope({server:'memory',room:view.id,actor:view.self.id,generation:2});b.setView(view);b.selected=token.id;f.slate.getView=()=>b.view;
  b.onRouteMove=async payload=>{const next=await service.command(key,{type:'token.move',...payload});b.setView(next);return next;};
  b.beginRoute(token.id);b.down(f.event(token.x+100,token.y));b.up(f.event(token.x+100,token.y));b.down(f.event(token.x+100,token.y+100));b.up(f.event(token.x+100,token.y+100));await f.slate.routeMove.onclick();
  const actual=(await service.read()).scene.tokens.find(row=>row.id===token.id);assert.deepEqual(actual.motion.points,[point(token.x,token.y),point(token.x+100,token.y),point(token.x+100,token.y+100)]);assert.equal(actual.mobility.spent,20);
});
async function privateWallFixture(t,{speed=1,shared=false,combat=true}={}){
  const f=slateFixture(t,{role:'dm'}),storage=new MemoryStore(),service=new RoomService(storage),dm=await service.create('0123456789abcdef','Private route','GM'),key='a'.repeat(64),player=await service.join(key,'Scout');
  const id=player.scene.tokens.find(row=>row.ownerId===player.self.id).id;
  await service.command(dm.key,{type:'token.move',id,x:25,y:25,force:true});
  await service.command(key,{type:'token.stats',id,speed,movementProfile:{speeds:{walk:speed}}});
  await service.command(dm.key,{type:'walls.add',segments:[{a:{x:100,y:0},b:{x:100,y:1000}}]});
  if(shared)await service.command(key,{type:'token.share',id,enabled:true});
  if(combat){await service.command(key,{type:'combat.set',id,value:20});await service.command(dm.key,{type:'combat.start'});}
  const view=await service.view(dm.key),b=f.board;b.setScope({server:'private-memory',room:view.id,actor:view.self.id,generation:2});b.setView(view);b.selected=id;
  b.onRouteMove=async payload=>{f.commands.push(payload);const next=await service.command(dm.key,{type:'token.move',...payload});b.setView(next);return next;};
  b.beginRoute(id);b.down(f.event(225,25));b.up(f.event(225,25));return {...f,service,storage,id};
}
test('a GM private-allowance wall warning permits authoritative range clipping from the actual Move handler',async t=>{
  const f=await privateWallFixture(t),b=f.board,privateToken=()=>b.view.scene.tokens.find(row=>row.id===f.id);
  assert.equal(privateToken().canViewStats,false);assert.equal(privateToken().speed,null);assert.equal(privateToken().travelState.multiplier,undefined);assert.equal(privateToken().travelState.remaining,null);
  assert.equal(b.getRouteState().canSubmit,true);assert.match(b.getRouteState().label,/20 ft distance.*private.*wall/i);
  await f.slate.routeMove.onclick();assert.equal(f.commands.length,1);const actual=(await f.service.read()).scene.tokens.find(row=>row.id===f.id);
  assert.deepEqual(actual.motion.points,[point(25,25),point(35,25)]);assert.equal(actual.mobility.spent,1);assert.equal(privateToken().speed,null);assert.equal(privateToken().travelState.multiplier,undefined);assert.deepEqual(f.errors,[]);
});
test('unknown private allowance never bypasses an actually reachable wall on the server',async t=>{
  const f=await privateWallFixture(t,{speed:30});assert.equal(f.board.getRouteState().canSubmit,true);const before=await f.storage.get('room');
  await f.slate.routeMove.onclick();assert.equal(f.commands.length,1);assert.deepEqual(await f.storage.get('room'),before);assert.match(f.errors[0],/wall/i);
});
test('known shared allowance and unrestricted exploration retain blocking wall validation',async t=>{
  for(const options of [{speed:30,shared:true},{speed:30,combat:false}]){
    const f=await privateWallFixture(t,options);assert.equal(f.board.getRouteState().canSubmit,false);assert.match(f.board.getRouteState().label,/wall blocks/i);await f.slate.routeMove.onclick();assert.equal(f.commands.length,0);
  }
});
