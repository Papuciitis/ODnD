import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {Slates} from '../tabletop/web/slates.mjs';
import createRenderDom from './helpers/render-dom.cjs';

const {WallTools}=await import('../tabletop/web/wall-tools.mjs').catch(error=>{
  if(error.code!=='ERR_MODULE_NOT_FOUND')throw error;
  return {};
});
const point=(x,y)=>({x,y});
const segment=(ax,ay,bx,by)=>({a:point(ax,ay),b:point(bx,by)});
const scope={server:'https://synthetic.invalid',generation:1};
async function fixture({dispatch}={}){
  assert.equal(typeof WallTools,'function','The wall interaction controller is not implemented.');
  const storage=new MemoryStore(),service=new RoomService(storage);
  const dm=await service.create('0123456789abcdef','Synthetic wall tools','DM');
  const commands=[],previews=[],changes=[];
  const tools=new WallTools({command:async command=>{commands.push(structuredClone(command));return dispatch?dispatch(command):service.command(dm.key,command);},
    onPreview:preview=>previews.push(preview),onChange:state=>changes.push(state)});
  const view=await service.view(dm.key);tools.setView(view,scope);
  return {storage,service,key:dm.key,tools,view,commands,previews,changes};
}

// Break: enabling wall editing in ordinary token mode or for a player writes unauthorized geometry.
test('ordinary mode and a player role never submit wall edits',async()=>{
  const {tools,view,commands,service}=await fixture();
  tools.down(point(10,10));tools.move(point(80,80));await tools.up(point(80,80));
  assert.equal(tools.getState().mode,null);assert.deepEqual(commands,[]);
  tools.setView({...view,self:{...view.self,role:'player'}},scope);tools.setMode('line');
  tools.down(point(10,10));await tools.up(point(80,80));
  tools.setMode('edit');tools.selectWall('missing');await tools.deleteSelected();
  assert.equal(tools.getState().mode,null);assert.deepEqual((await service.read()).scene.walls,[]);
});

// Break: snapping to token centres or optimistically appending saved walls would corrupt drawn boundaries.
test('a line snaps to grid edges and submits only endpoint geometry without mutating its view',async()=>{
  const {tools,view,commands,service}=await fixture(),before=structuredClone(view);
  tools.setMode('line');tools.down(point(23,26));tools.move(point(124,76));
  assert.deepEqual(tools.getState().draft.segments,[segment(0,50,100,100)]);
  assert.equal(tools.getState().draft.valid,true);
  await tools.up(point(124,76));await tools.up(point(124,76));
  assert.deepEqual(commands,[{type:'walls.add',segments:[segment(0,50,100,100)]}]);
  assert.deepEqual(view,before);
  const [wall]=(await service.read()).scene.walls;
  assert.deepEqual({a:wall.a,b:wall.b},segment(0,50,100,100));assert.ok(wall.id);assert.ok(wall.groupId);
});

// Break: treating a room as a solid obstacle, diagonal pair, or snapped free draw loses its four hollow edges.
test('a free rectangle submits four hollow axis-aligned edges including outer map boundaries',async()=>{
  const {tools,commands}=await fixture();tools.setMode('room');
  tools.down(point(1600,1000),{free:true});tools.move(point(1303.5,804.25),{free:true});
  await tools.up(point(1303.5,804.25),{free:true});
  assert.deepEqual(commands,[{type:'walls.add',segments:[
    segment(1600,1000,1303.5,1000),segment(1303.5,1000,1303.5,804.25),
    segment(1303.5,804.25,1600,804.25),segment(1600,804.25,1600,1000)
  ]}]);
});

// Break: submitting each waypoint or including an unconfirmed hover would add unintended walls.
test('a polyline confirms click and drag vertices then finishes exactly once',async()=>{
  const {tools,commands}=await fixture();tools.setMode('polyline');
  tools.down(point(0,0));await tools.up(point(0,0));
  tools.down(point(104,0));await tools.up(point(104,0));
  tools.down(point(104,0));tools.move(point(100,100));await tools.up(point(100,100));
  tools.move(point(200,100));assert.deepEqual(commands,[]);
  await tools.finish();await tools.finish();
  assert.deepEqual(commands,[{type:'walls.add',segments:[segment(0,0,100,0),segment(100,0,100,100)]}]);
});

// Break: rounding invalid raw coordinates onto a legal edge silently accepts an outside-map gesture.
test('out-of-map and nonfinite gestures never become legal by snapping',async()=>{
  const {tools,commands}=await fixture();
  for(const [a,b] of [[point(-1,0),point(100,100)],[point(0,0),point(1601,100)],
    [point(0,0),point(100,1001)],[point(NaN,0),point(100,100)],[point(0,0),point(Infinity,100)]]){
    tools.setMode('line');tools.down(a);tools.move(b);assert.equal(tools.getState().draft.valid,false);await tools.up(b);
  }
  assert.deepEqual(commands,[]);
});

// Break: dropping a partial outer grid cell makes the actual map border impossible to draw on.
test('snapping retains a non-grid-aligned outer map boundary',async()=>{
  const {tools,view,commands}=await fixture();tools.setView({...view,scene:{...view.scene,width:1575,height:975}},scope);
  tools.setMode('line');tools.down(point(1575,975));await tools.up(point(1540,925));
  assert.deepEqual(commands,[{type:'walls.add',segments:[segment(1575,975,1550,950)]}]);
});

// Break: canceled or stationary drawing manufactures zero edges or sends a remembered old draft.
test('stationary line and collapsed room gestures cancel without a command',async()=>{
  const {tools,commands}=await fixture();
  for(const mode of ['line','room']){
    tools.setMode(mode);tools.down(point(100,100));await tools.up(point(100,100));
    tools.down(point(100,100));tools.move(point(200,200));tools.cancel();await tools.up(point(200,200));
    assert.equal(tools.getState().draft,null);
  }
  tools.setMode('room');tools.down(point(100,100));await tools.up(point(200,100));
  tools.setMode('polyline');tools.down(point(100,100));await tools.up(point(100,100));await tools.finish();tools.setMode(null);
  assert.equal(tools.getState().draft,null);assert.deepEqual(commands,[]);
});

// Break: an unbounded point accumulator or a 33-edge command bypasses the fixed per-draw batch limit.
test('a polyline accepts 32 edges and rejects an overlong draft without unbounded point growth',async()=>{
  const {tools,commands}=await fixture();tools.setMode('polyline');
  for(let i=0;i<=32;i++){const p=point(i*20,0);tools.down(p,{free:true});await tools.up(p,{free:true});}
  assert.equal(tools.getState().draft.valid,true);await tools.finish();assert.equal(commands[0].segments.length,32);
  for(let i=0;i<1000;i++){const p=point(i%2?100:0,100);tools.down(p,{free:true});await tools.up(p,{free:true});}
  assert.equal(tools.getState().draft.valid,false);assert.ok(tools.getState().draft.points.length<=34);
  await tools.finish();assert.equal(commands.length,1);
});

// Break: ignoring already-saved walls lets a locally valid batch exceed the complete scene limit.
test('the scene wall limit blocks a batch and permits the final available edge',async()=>{
  const {tools,view,commands}=await fixture();
  const walls=Array.from({length:511},(_,index)=>({id:String(index),...segment(0,0,100,100)}));
  tools.setView({...view,scene:{...view.scene,walls}},scope);tools.setMode('room');
  tools.down(point(100,100));tools.move(point(200,200));assert.equal(tools.getState().draft.valid,false);await tools.up(point(200,200));
  tools.setMode('line');tools.down(point(100,100));await tools.up(point(200,200));assert.equal(commands.length,1);
  tools.setView({...view,scene:{...view.scene,walls:[...walls,{id:'last',...segment(0,0,100,100)}]}},scope);
  tools.down(point(100,100));tools.move(point(200,200));assert.equal(tools.getState().draft.valid,false);await tools.up(point(200,200));
  assert.equal(commands.length,1);
});

async function wallFixture(){
  const context=await fixture();
  const view=await context.service.command(context.key,{type:'walls.add',segments:[segment(100,100,300,100)]});
  context.tools.setView(view,scope);
  return {...context,view,wall:view.scene.walls[0]};
}

test('erase highlights and deletes one clicked segment with current CAS without changing its local view',async()=>{
  const {tools,wall,view,commands,service}=await wallFixture();tools.setMode('erase');
  tools.move(point(200,104),{tolerance:6});assert.equal(tools.getState().selectedWall?.id,wall.id);
  tools.down(point(200,104),{tolerance:6});await tools.up(point(200,104),{tolerance:6});await tools.up(point(200,104),{tolerance:6});
  assert.deepEqual(commands,[{type:'wall.delete',id:wall.id,expectedSpatialRevision:1}]);
  assert.deepEqual(view.scene.walls,[wall]);assert.deepEqual((await service.read()).scene.walls,[]);
});

test('door tap creates a one-cell opening centered on the axis grid cell and clamps it at either end',async()=>{
  for(const [x,a,b] of [[201,200,250],[104,100,150],[298,250,300]]){
    const {tools,wall,commands}=await wallFixture();tools.setMode('door');tools.down(point(x,100));
    const draft=tools.getState().draft;assert.equal(draft.valid,true);assert.deepEqual(draft.cut.a,point(a,100));assert.deepEqual(draft.cut.b,point(b,100));
    const cut=await tools.up(point(x,100));assert.deepEqual(commands,[{type:'wall.cut',id:wall.id,from:(a-100)/200,to:(b-100)/200,asDoor:true,expectedSpatialRevision:1}]);
    assert.equal(cut.scene.doors.length,1);assert.equal(cut.scene.doors[0].open,true);
  }
});

test('one-cell cut on a twelve-cell edge lands exactly on both grid lines in preview and persisted geometry',async()=>{
  const {tools,service,key}=await fixture();
  const view=await service.command(key,{type:'walls.add',segments:[segment(350,0,350,600)]});
  tools.setView(view,scope);tools.setMode('door');tools.down(point(350,325));
  const draft=tools.getState().draft;
  assert.deepEqual(draft.points,[point(350,300),point(350,350)]);
  const next=await tools.up(point(350,325));
  assert.deepEqual([next.scene.doors[0].a,next.scene.doors[0].b],draft.points);
  assert.deepEqual([next.scene.walls[0].b,next.scene.walls[1].a],draft.points);
});
test('free door taps and dragged angled gaps project along the original segment and retain copied preview geometry',async()=>{
  const f=await wallFixture();f.tools.setMode('door');f.tools.down(point(203,100),{free:true});
  assert.deepEqual(f.tools.getState().draft.cut.a,point(178,100));assert.deepEqual(f.tools.getState().draft.cut.b,point(228,100));
  const view=await f.service.command(f.key,{type:'wall.update',id:f.wall.id,...segment(100,100,300,300),expectedSpatialRevision:1});f.tools.setView(view,scope);
  f.tools.down(point(150,150),{tolerance:8});f.tools.move(point(250,250),{tolerance:8});
  const draft=f.tools.getState().draft;assert.deepEqual(draft.cut.a,point(150,150));assert.deepEqual(draft.cut.b,point(250,250));assert.equal(draft.segments.length,2);
  draft.cut.a.x=999;f.previews.at(-1).draft.cut.b.x=999;
  await f.tools.up(point(250,250),{tolerance:8});assert.deepEqual(f.commands,[{type:'wall.cut',id:f.wall.id,from:.25,to:.75,asDoor:true,expectedSpatialRevision:2}]);
});

test('Place door bridges an existing gap, snapping to free wall endpoints, without changing either wall',async()=>{
  const {tools,service,key,commands}=await fixture();
  const view=await service.command(key,{type:'walls.add',segments:[segment(100,50,128,112),segment(183,125,240,135)]});
  tools.setView(view,scope);tools.setMode('place-door');const options={tolerance:8};
  tools.down(point(130,113),options);tools.move(point(181,128),options);
  assert.deepEqual(tools.getState().draft.segments,[segment(128,112,183,125)]);
  const placed=await tools.up(point(181,128),options);
  assert.deepEqual(commands,[{type:'door.add',...segment(128,112,183,125),expectedSpatialRevision:1}]);
  assert.deepEqual(placed.scene.walls,view.scene.walls);
  tools.setView(placed,scope);tools.down(point(0,0));tools.cancel();await tools.up(point(100,100));
  assert.equal(commands.length,1);
});

test('wall erase and cut ignore misses and canceled or replaced gestures and reject a stale real cut atomically',async()=>{
  for(const mode of ['erase','door']){
    const {tools,view,commands}=await wallFixture();tools.setMode(mode);tools.down(point(200,200),{tolerance:8});await tools.up(point(200,200),{tolerance:8});assert.deepEqual(commands,[]);
    tools.down(point(200,100));tools.cancel();await tools.up(point(200,100));assert.deepEqual(commands,[]);
    tools.down(point(200,100));tools.setView({...view,scene:{...view.scene,mapAsset:'replacement'}},scope);await tools.up(point(200,100));assert.deepEqual(commands,[]);
  }
  const f=await wallFixture();f.tools.setMode('door');f.tools.down(point(200,100));
  await f.service.command(f.key,{type:'walls.add',segments:[segment(400,400,500,500)]});const before=await f.storage.get('room');
  await assert.rejects(f.tools.up(point(200,100)),{status:409});assert.deepEqual(await f.storage.get('room'),before);assert.equal(f.tools.getState().pending,false);
});

test('the wall section exposes named erase and door buttons with current mode hints and authority locks',async t=>{
  const f=await wallFixture(),previous=globalThis.document,{Node}=createRenderDom();
  globalThis.document={createElement:tag=>new Node(tag),createTextNode:text=>new Node('#text','',text)};t.after(()=>{globalThis.document=previous;});
  let view=f.view;const board={wallTools:f.tools,canvas:{parentElement:new Node('section'),focus(){}},setWallMode(mode){f.tools.setMode(mode);this.onWallChange(f.tools.getState());}};
  const slate=Object.assign(Object.create(Slates.prototype),{board,getView:()=>view,connected:true});slate.mountSpatialControls(new Node('section'));
  const erase=slate.wallsSection.all('button').find(node=>node.textContent==='Erase wall'),door=slate.wallsSection.all('button').find(node=>node.textContent==='Cut door');
  assert.ok(erase,'Erase must be directly visible, not only a selector option.');assert.ok(door);
  erase.onclick();assert.equal(f.tools.getState().mode,'erase');assert.equal(erase.getAttribute('aria-pressed'),'true');assert.match(slate.wallStatus.textContent,/click|tap/i);
  door.onclick();assert.equal(f.tools.getState().mode,'door');assert.equal(erase.getAttribute('aria-pressed'),'false');assert.equal(door.getAttribute('aria-pressed'),'true');assert.match(slate.wallStatus.textContent,/cell|drag/i);
  slate.renderWallControls({...f.tools.getState(),pending:true});assert.equal(erase.disabled,true);assert.equal(door.disabled,true);
  view={...view,self:{...view.self,role:'player'}};slate.renderWallControls();assert.equal(slate.wallsSection.hidden,true);assert.equal(erase.disabled,true);
});

test('door taps cover a short edge, vertical and reversed edges, and keep an angled opening one cell wide',async()=>{
  for(const [edge,p] of [[segment(100,100,120,100),point(111,100)],[segment(100,300,100,100),point(100,201)],
    [segment(300,100,100,100),point(201,100)],[segment(100,100,300,300),point(200,200)]]){
    const f=await wallFixture(),view=await f.service.command(f.key,{type:'wall.update',id:f.wall.id,...edge,expectedSpatialRevision:1});
    f.tools.setView(view,scope);f.tools.setMode('door');f.tools.down(p);const draft=f.tools.getState().draft;
    assert.ok(Math.abs(Math.hypot(draft.cut.b.x-draft.cut.a.x,draft.cut.b.y-draft.cut.a.y)-Math.min(50,Math.hypot(edge.b.x-edge.a.x,edge.b.y-edge.a.y)))<1e-10);
    const next=await f.tools.up(p);assert.ok(next.scene.walls.every(row=>row.a.x!==row.b.x || row.a.y!==row.b.y));
    if(edge.b.x===120)assert.deepEqual(next.scene.walls,[]);
    if(edge.a.x===edge.b.x)assert.deepEqual(draft.cut,{id:f.wall.id,from:.25,to:.5,a:point(100,250),b:point(100,200)});
  }
});

// Break: a scene-panel endpoint change lacking current geometry CAS can overwrite another GM's edit.
test('scene-panel edits and deletion use the selected server identity and current spatial revision',async()=>{
  const {tools,wall,view,commands,service,key}=await wallFixture();tools.setMode('edit');tools.selectWall(wall.id);
  assert.equal(typeof tools.editSelectedEndpoint,'function','Endpoint editing is not implemented.');
  assert.deepEqual(tools.getState().selectedWall,wall);
  const changed=await tools.editSelectedEndpoint('b',point(224,74));
  assert.deepEqual(commands,[{type:'wall.update',id:wall.id,a:point(100,100),b:point(200,50),expectedSpatialRevision:1}]);
  assert.deepEqual(view.scene.walls,[wall],'Only a later authoritative setView replaces the saved wall.');
  assert.equal(changed.scene.walls[0].groupId,wall.groupId);
  tools.setView(changed,scope);await tools.deleteSelected();
  assert.deepEqual(commands[1],{type:'wall.delete',id:wall.id,expectedSpatialRevision:2});
  assert.deepEqual((await service.read()).scene.walls,[]);
  tools.setView(await service.view(key),scope);assert.equal(tools.getState().selectedWall,null);
});

// Break: inspecting a wall outside edit mode or editing a missing/invalid endpoint sends an unintended command.
test('scene-panel changes require explicit edit mode, a current wall and valid nonzero endpoints',async()=>{
  const {tools,wall,commands}=await wallFixture();
  assert.equal(typeof tools.editSelectedEndpoint,'function','Endpoint editing is not implemented.');
  tools.selectWall(wall.id);await tools.editSelectedEndpoint('a',point(50,50));await tools.deleteSelected();
  assert.equal(tools.getState().selectedWall,null);assert.deepEqual(commands,[]);
  tools.setMode('edit');tools.selectWall(wall.id);
  for(const [endpoint,p] of [['c',point(50,50)],['a',point(-1,0)],['a',point(300,100)],['a',point(100,100)]]){
    await tools.editSelectedEndpoint(endpoint,p,{free:true});
  }
  tools.selectWall('gone');await tools.deleteSelected();assert.deepEqual(commands,[]);
});

// Break: treating an edge hit as a drag handle moves a complete wall when the GM only selected it.
test('pointer edit selects an edge but moves only an explicitly hit endpoint',async()=>{
  const {tools,wall,commands}=await wallFixture();
  tools.down(point(100,100),{tolerance:8});tools.move(point(150,150));await tools.up(point(150,150));
  assert.equal(tools.getState().selectedWall,null);tools.setMode('edit');
  tools.down(point(200,106),{tolerance:6});tools.move(point(250,250));await tools.up(point(250,250));
  assert.equal(tools.getState().selectedWall?.id,wall.id);assert.deepEqual(commands,[]);
  tools.down(point(95,104),{tolerance:7});tools.move(point(126,127));
  assert.deepEqual(tools.getState().draft.segments,[segment(150,150,300,100)]);
  await tools.up(point(126,127));
  assert.deepEqual(commands,[{type:'wall.update',id:wall.id,a:point(150,150),b:point(300,100),expectedSpatialRevision:1}]);
});

// Break: the controller swallowing a real stale-write rejection conceals a failed endpoint change.
test('a stale endpoint edit rejects without changing authoritative walls',async()=>{
  const {tools,wall,commands,service,key}=await wallFixture();tools.setMode('edit');tools.selectWall(wall.id);
  assert.equal(typeof tools.editSelectedEndpoint,'function','Endpoint editing is not implemented.');
  await service.command(key,{type:'walls.add',segments:[segment(400,400,500,500)]});
  const before=await service.read();
  await assert.rejects(tools.editSelectedEndpoint('a',point(50,50)),{status:409});
  assert.equal(commands[0].expectedSpatialRevision,1);assert.deepEqual(await service.read(),before);
  assert.equal(tools.getState().pending,false);
});

// Break: returning internal selection/draft objects lets a consumer mutate subsequent command coordinates.
test('preview and control snapshots contain copied local geometry without view or session data',async()=>{
  const {tools,wall,view,commands,previews,changes}=await wallFixture();tools.setMode('edit');tools.selectWall(wall.id);
  const state=tools.getState();assert.ok(state.selectedWall,'Selection is not implemented.');
  state.selectedWall.a.x=999;changes.at(-1).selectedWall.b.x=888;previews.at(-1).selectedWall.a.y=777;
  assert.deepEqual(tools.getState().selectedWall,wall);
  assert.deepEqual(Object.keys(previews.at(-1)).sort(),['draft','mode','selectedWall']);
  tools.setMode('line');tools.down(point(0,0));tools.move(point(100,100));
  const preview=previews.at(-1);preview.draft.points[0].x=666;preview.draft.segments[0].b.y=555;
  await tools.up(point(100,100));
  assert.deepEqual(commands,[{type:'walls.add',segments:[segment(0,0,100,100)]}]);
  assert.deepEqual(view.scene.walls,[wall]);
});

const deferred=()=>{
  let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};
};

// Break: allowing another release/finish/edit while a command is pending duplicates saved geometry.
test('one pending submission blocks duplicate gestures and finish calls until settlement',async()=>{
  const gate=deferred(),{tools,commands,view}=await fixture({dispatch:()=>gate.promise});tools.setMode('polyline');
  tools.down(point(0,0));await tools.up(point(100,0));const submission=tools.finish();
  assert.equal(tools.getState().pending,true);await tools.finish();await tools.up(point(200,0));
  tools.setMode('line');tools.down(point(100,100));await tools.up(point(200,200));
  assert.equal(commands.length,1);assert.deepEqual(view.scene.walls,[]);
  gate.resolve({accepted:true});assert.deepEqual(await submission,{accepted:true});assert.equal(tools.getState().pending,false);
  tools.down(point(100,100));assert.equal(tools.getState().draft.valid,false);
});

// Break: treating every room object/revision as a new geometry session discards a valid draft on HP/chat.
test('HP and chat updates retain draft geometry and keep same-scope failures visible to the caller',async()=>{
  const gate=deferred(),{tools,view,commands}=await fixture({dispatch:()=>gate.promise});tools.setMode('line');
  tools.down(point(0,0));tools.move(point(100,100));const draft=tools.getState().draft;
  const next=structuredClone(view);next.revision++;next.scene.tokens[0].hp--;next.log.push({id:'chat',text:'Unrelated message'});
  tools.setView(next,scope);assert.deepEqual(tools.getState().draft,draft);
  const submission=tools.up(point(100,100));tools.setView({...next,revision:next.revision+1},scope);
  gate.reject(new Error('Synthetic command failure'));await assert.rejects(submission,/Synthetic command failure/);
  assert.equal(tools.getState().pending,false);assert.equal(commands.length,1);assert.deepEqual(view.scene.walls,[]);
});

const replacements=[
  ['room',view=>({...view,id:'another-room'}),scope],
  ['server',view=>view,{...scope,server:'https://replacement.invalid'}],
  ['generation',view=>view,{...scope,generation:2}],
  ['actor',view=>({...view,self:{...view.self,id:'replacement-actor'}}),scope],
  ['role',view=>({...view,self:{...view.self,role:'player'}}),scope],
  ['map',view=>({...view,scene:{...view.scene,mapAsset:'replacement-map'}}),scope],
  ['revision',view=>({...view,scene:{...view.scene,spatialRevision:view.scene.spatialRevision+1}}),scope],
  ['bounds',view=>({...view,scene:{...view.scene,width:800}}),scope],
  ['grid',view=>({...view,scene:{...view.scene,gridSize:25}}),scope],
  ['view loss',()=>null,scope]
];

// Break: reusing captured geometry after a semantic/session change submits a draft against the wrong map.
test('geometry, bounds, grid and session/control changes cancel an unfinished gesture',async()=>{
  for(const [name,replace,nextScope] of replacements){
    const {tools,view,commands}=await fixture();tools.setMode('line');tools.down(point(0,0));tools.move(point(100,100));
    tools.setView(replace(view),nextScope);assert.equal(tools.getState().draft,null,name);await tools.up(point(100,100));
    assert.deepEqual(commands,[],name);
  }
});

// Break: stale success/error completion repaints old geometry or notifies a replacement session.
test('abandoned submissions ignore both success and failure and paint no stale preview',async()=>{
  for(const [name,replace,nextScope] of replacements)for(const outcome of ['success','failure']){
    const gate=deferred(),{tools,view,commands,previews}=await fixture({dispatch:()=>gate.promise});
    tools.setMode('line');tools.down(point(0,0));const submission=tools.up(point(100,100));
    tools.setView(replace(view),nextScope);const boundary=previews.length;
    tools.setMode('line');assert.equal(commands.length,1,`${name} ${outcome}: only the abandoned command was dispatched`);
    if(outcome==='success')gate.resolve({privateOldResponse:true});else gate.reject(new Error('Abandoned failure'));
    assert.equal(await submission,null,`${name} ${outcome}`);
    assert.ok(previews.slice(boundary).every(preview=>preview===null),`${name} ${outcome}: old preview remains cleared`);
    assert.equal(tools.getState().pending,false);
  }
});

// Break: room A's busy flag blocks usable room B, or A's finally clears B's newer request identity.
for(const oldOutcome of ['success','failure'])test(`room B can submit while room A is held and ignores A's late ${oldOutcome}`,async()=>{
  const gateA=deferred(),gateB=deferred();let dispatches=0;
  const {tools,view,commands,previews,changes}=await fixture({dispatch:()=>++dispatches===1?gateA.promise:gateB.promise});
  const {view:roomB}=await fixture();
  tools.setMode('line');tools.down(point(0,0));const submissionA=tools.up(point(100,100));
  assert.equal(tools.getState().pending,true);
  tools.setView(roomB,{...scope,generation:2});
  assert.equal(tools.getState().pending,false,'A replacement context must release the old local busy state.');
  tools.setMode('line');tools.down(point(200,200));const submissionB=tools.up(point(300,300));
  assert.deepEqual(commands,[
    {type:'walls.add',segments:[segment(0,0,100,100)]},
    {type:'walls.add',segments:[segment(200,200,300,300)]}
  ]);
  assert.equal(tools.getState().pending,true);const stateB=tools.getState(),previewCount=previews.length,changeCount=changes.length;
  if(oldOutcome==='success')gateA.resolve({room:'A'});else gateA.reject(new Error('Abandoned room A error'));
  assert.equal(await submissionA,null);
  assert.deepEqual(tools.getState(),stateB,'A late settlement must not unlock or change B.');
  assert.equal(previews.length,previewCount);assert.equal(changes.length,changeCount);
  tools.down(point(400,400));assert.equal(await tools.up(point(500,500)),null);assert.equal(commands.length,2,'Same-context B duplicates remain blocked.');
  if(oldOutcome==='success'){
    gateB.resolve({room:'B'});assert.deepEqual(await submissionB,{room:'B'});
  }else{
    gateB.reject(new Error('Current room B error'));await assert.rejects(submissionB,/Current room B error/);
  }
  assert.equal(tools.getState().pending,false);assert.deepEqual(view.scene.walls,[]);assert.deepEqual(roomB.scene.walls,[]);
});

// Break: a destroyed controller accepting new views or emitting on delayed settlement revives a removed screen.
test('destroy clears preview and permanently disables methods and delayed callbacks',async()=>{
  const gate=deferred(),{tools,view,commands,previews,changes}=await fixture({dispatch:()=>gate.promise});
  tools.setMode('line');tools.down(point(0,0));const submission=tools.up(point(100,100));
  assert.equal(typeof tools.destroy,'function','Controller destruction is not implemented.');tools.destroy();
  assert.equal(previews.at(-1),null);const previewCount=previews.length,changeCount=changes.length;
  tools.setView(view,scope);tools.setMode('line');tools.down(point(200,200));tools.move(point(300,300));await tools.up(point(300,300));
  gate.reject(new Error('Destroyed failure'));assert.equal(await submission,null);
  assert.equal(commands.length,1);assert.equal(previews.length,previewCount);assert.equal(changes.length,changeCount);
  assert.equal(tools.getState().mode,null);assert.equal(tools.getState().draft,null);
});

// Break: deriving Finish from a hovering leg disables a confirmed route or submits unconfirmed pointer movement.
test('polyline Finish availability and copied committed vertices are independent of its hover leg',async()=>{
  const gate=deferred(),{tools,commands}=await fixture({dispatch:()=>gate.promise});tools.setMode('polyline');
  tools.down(point(0,0));await tools.up(point(100,0));tools.move(point(1601,0));
  const state=tools.getState();assert.equal(state.draft.valid,false);assert.equal(state.canFinish,true);
  assert.deepEqual(state.draft.committedPoints,[point(0,0),point(100,0)]);
  state.draft.committedPoints[1].x=666;const submission=tools.finish();
  assert.deepEqual(commands,[{type:'walls.add',segments:[segment(0,0,100,0)]}]);assert.equal(tools.getState().canFinish,false);
  gate.resolve(null);await submission;assert.equal(tools.getState().canFinish,false);
});

test('overlapping Room drags make one walkable outline, preserve partitions and undo in one step',async()=>{
  const f=await fixture(), t=f.tools;
  t.command=async action=>{
    f.commands.push(action);
    const next=await f.service.command(f.key,action);t.setView(next,scope);return next;
  };
  const drag=async (x,y,u,v)=>{t.down(point(x,y));await t.up(point(u,v));};
  t.setMode('room');await drag(50,50,250,200);
  t.setMode('line');await drag(150,100,150,150);
  const original=(await f.service.read()).scene.walls;
  t.setMode('room');await drag(250,300,100,100);
  const read=async()=> (await f.service.read()).scene.walls;
  const lines=async()=> (await read()).map(({a,b})=>[a.x+','+a.y,b.x+','+b.y].sort().join('-')).sort();
  const want=['50,50-250,50','250,50-250,300','250,300-100,300','100,300-100,200','100,200-50,200','50,200-50,50','150,100-150,150']
    .map(line=>line.split('-').sort().join('-')).sort();
  assert.deepEqual(await lines(),want);
  assert.equal(f.commands.length,3);assert.equal(t.mode,'room');
  const byId=(a,b)=>a.id.localeCompare(b.id);
  await t.restore('back');assert.deepEqual((await read()).toSorted(byId),original.toSorted(byId));
  await t.restore('forward');assert.deepEqual(await lines(),want);
  await drag(150,250,350,400);
  assert.equal((await read()).filter(w=>w.a.y===300 && w.b.y===300 && Math.max(w.a.x,w.b.x)>150).length,0);
  const before=await lines();await drag(150,150,200,200);assert.deepEqual(await lines(),before);
});
