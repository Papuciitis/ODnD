import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryStore,RoomService} from '../tabletop/server/room-service.mjs';
import {WallTools} from '../tabletop/web/wall-tools.mjs';

const pt=(x,y)=>({x,y});
const edge=(ax,ay,bx,by)=>({a:pt(ax,ay),b:pt(bx,by)});
const room=[pt(50,100),pt(250,100),pt(250,250),pt(50,250)];
const wall={...edge(0,100,300,100),id:'old',groupId:'original',hidden:true,trapped:true};
const scene={width:500,height:500,gridSize:50,walls:[wall],doors:[],spatialRevision:1};
const edits=()=>import('../tabletop/web/wall-drawing.mjs');

test('rectangular cut crops diagonal and straight edges, leaves touching corners and doors alone',async()=>{
  const {cutBox}=await edits();
  const draft=cutBox({...scene,walls:[wall,{id:'slope',...edge(200,200,0,0)},{id:'touch',...edge(0,100,100,0)}]},
    pt(150,150),pt(50,50));
  assert.deepEqual(draft.remove,['old','slope']);
  assert.deepEqual(draft.walls.map(({a,b})=>({a,b})),[edge(0,100,50,100),edge(150,100,300,100),edge(200,200,150,150),edge(50,50,0,0)]);
  assert.ok(draft.walls.slice(0,2).every(w=>w.hidden && w.trapped && w.groupId==='original'));
  assert.equal(draft.doors.length,0);
  assert.equal(cutBox(scene,pt(0,0),pt(400,200)).walls.length,0);
});

test('one shared boundary, four explicit outcomes, no doubled walls or dangling ends',async()=>{
  const {outline}=await edits();
  for(const join of ['keep','open','door','split']){
    const draft=outline(scene,room,{join});
    assert.equal(draft.seams.length,1);
    assert.deepEqual(draft.remove,join==='keep'?[]:['old']);
    const horizontal=draft.walls.filter(w=>w.a.y===100 && w.b.y===100);
    const runs=horizontal.map(w=>[w.a.x,w.b.x]);
    assert.deepEqual(runs,{keep:[],open:[[0,50],[250,300]],door:[[0,125],[175,300]],split:[[0,50],[50,250],[250,300]]}[join]);
    assert.ok(horizontal.every(w=>w.trapped && w.hidden));
    assert.deepEqual(draft.doors,join==='door'?[{...edge(125,100,175,100),open:true}]:[]);
    assert.equal(draft.walls.length-horizontal.length,3);
  }
  const adjacent=room.map(p=>pt(p.x,p.y+5)).reverse();
  const draft=outline(scene,adjacent,{distance:6,join:'open'});
  assert.equal(draft.seams.length,1);
  assert.equal(draft.walls.filter(w=>w.a.y===100 || w.b.y===100).length,4);
  assert.equal(outline(scene,adjacent,{distance:2}).seams.length,0);
});

test('existing door gaps survive room fills and two sides of a single outline can have different joins',async()=>{
  const {outline}=await edits();
  const current={...scene,walls:[{id:'one',...edge(0,100,125,100)},{id:'two',...edge(175,100,300,100)},{id:'three',...edge(250,250,250,100)}],
    doors:[{id:'exit',open:true,...edge(125,100,175,100)}]};
  const draft=outline(current,room,{joins:['open','keep','door']});
  assert.equal(draft.seams.length,3);
  assert.ok(!draft.remove.includes('exit'));
  assert.equal(draft.doors.length,1);
  assert.equal(draft.doors[0].a.x,250);
  assert.ok(!draft.walls.some(w=>w.a.y===100 && w.b.y===100 && Math.min(w.a.x,w.b.x)<175 && Math.max(w.a.x,w.b.x)>125));
});

async function fixture(){
  const service=new RoomService(new MemoryStore());
  const dm=await service.create('abcdef0123456789','Ink','Anna');
  const scope={generation:1,server:'local'};
  const tools=new WallTools({command:async action=>{
    const view=await service.command(dm.key,action);tools.setView(view,scope);return view;
  }});
  tools.setView(await service.command(dm.key,{type:'walls.add',segments:[edge(0,100,300,100)]}),scope);
  return {service,tools,dm,scope};
}

test('wall drawing publishes a single verified change, can undo and redo with no old-map overwrite',async()=>{
  const {service,dm,tools,scope}=await fixture();
  const old=tools.view.scene.walls;
  tools.setMode('box');tools.down(pt(50,50));tools.move(pt(200,150));await tools.up(pt(200,150));
  assert.equal(tools.view.scene.walls.length,2);
  assert.equal(tools.view.scene.spatialRevision,2);
  await tools.undo();
  assert.deepEqual(tools.view.scene.walls,old);
  await tools.redo();
  assert.equal(tools.view.scene.walls.length,2);
  const external=await service.command(dm.key,{type:'walls.add',segments:[edge(310,200,400,300)]});
  tools.setView(external,scope);await tools.undo();
  assert.equal((await service.read()).scene.walls.length,3);
});

test('server rejects stale, missing, oversized or malformed edits before committing any changes',async()=>{
  const {service,dm,tools}=await fixture();
  const {walls,spatialRevision}=tools.view.scene;
  const patch={type:'walls.patch',expectedSpatialRevision:spatialRevision,remove:[walls[0].id],walls:[],doors:[]};
  for(const bad of [{expectedSpatialRevision:0},{remove:['gone']},{remove:[...patch.remove,...patch.remove]},
    {walls:[edge(-1,20,20,20)]},{doors:[{...edge(1,1,1,30),open:1}]},{walls:Array(513).fill(edge(10,10,20,20))}]){
    await assert.rejects(service.command(dm.key,{...patch,...bad}));
    assert.deepEqual((await service.read()).scene.walls,walls);
  }
  const result=await service.command(dm.key,{...patch,doors:[{...edge(0,100,300,100),open:true}]});
  assert.equal(result.scene.doors.length,1);
  assert.equal(result.scene.walls.length,0);
});
