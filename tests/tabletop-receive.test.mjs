import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {GameClient} from '../tabletop/web/client.mjs';
import {VisionLayer} from '../tabletop/web/vision-layer.mjs';
const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8');
const room=()=>({id:'room',revision:2,name:'Table',self:{id:'dm',role:'dm',name:'DM'},players:[],scene:{name:'Map',mapAsset:'sample',width:1000,height:1000,gridSize:50,showGrid:true,
  fog:{enabled:true,revealed:[]},walls:[],vision:{overview:true,ambient:'daylight',observers:[],senses:[],lights:[]},tokens:[{id:'token',ownerId:null,canViewStats:true}]}});
const playerRoom=()=>{const result=room();result.self={id:'player-A',role:'player',name:'Scout'};result.scene.fog.enabled=false;result.scene.tokens[0].ownerId='player-A';result.scene.tokens[0].hp=12;
  result.scene.vision={overview:false,ambient:'daylight',observers:[{x:225,y:225,radius:1500}],senses:[],lights:[]};return result;};
function fixture(t,{prime=true,initial=room()}={}){
  const nodes=new Map(),calls={scene:0,players:0,tools:0,slates:0},trace=[],jobs=[];
  // Real renderer lifecycle through a scope-clearing Board boundary. The canvas
  // is operation-only; this test does not claim native pixels or browser readiness.
  const layer=new VisionLayer({schedule:callback=>jobs.push(callback),createCanvas:(width,height)=>({width,height,getContext:()=>new Proxy({},{get:()=>()=>{}})})});
  const mask=()=>({builds:layer.stats().maskBuilds,bytes:layer.stats().canvasBytes,ready:!!layer.current?.canvas});
  const board={setScope(next){this.scope=next;layer.setScope(next);trace.push({kind:'scope',scope:structuredClone(next),mask:mask()});},setView(next){this.view=next;calls.scene++;layer.update(next);trace.push({kind:'view',id:next.id,actor:next.self.id,role:next.self.role,revision:next.revision,scope:structuredClone(this.scope)});}};
  const scope={view:null,selected:'token',online:['dm'],connected:true,inspectorToken:null,serverMode:'local',board,artwork:{show(){}},
    client:{id:'room',key:'key',api:'https://table.example',generation:0},tokenTools:{render(){calls.tools++;},setConnected(){}},slates:{render(){calls.slates++;}},saveStatus(){},
    document:{activeElement:null,querySelectorAll:()=>[]},renderTokens(){},renderPlayers(){calls.players++;},renderInspector(){},renderCombat(){},renderLog(){},loadMap(){},clearMap(){},loadedAsset:'sample',remember(){}};
  scope.$=id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);};
  vm.createContext(scope);
  const contextDeclaration=source.match(/^let appliedViewContext=null;$/m);if(contextDeclaration)vm.runInContext(contextDeclaration[0],scope);
  vm.runInContext(source.slice(source.indexOf('function status('),source.indexOf('const client=new GameClient(')),scope);
  vm.runInContext(source.slice(source.indexOf('function receive('),source.indexOf('async function enter(')),scope);
  const flush=()=>{while(jobs.length)jobs.shift()();trace.push({kind:'mask',mask:mask()});};
  if(prime){scope.receive(structuredClone(initial));flush();for(const key of Object.keys(calls))calls[key]=0;trace.length=0;}
  t.after(()=>layer.destroy());return {scope,calls,nodes,trace,layer,flush,mask};
}
function clientFixture(t){
  const previous=globalThis.WebSocket,sockets=[],h=fixture(t,{prime:false}),http=playerRoom();
  class Socket {
    static OPEN=1;
    constructor(url){this.url=url;this.readyState=0;this.sent=[];sockets.push(this);}
    send(value){this.sent.push(value);}
    close(){this.readyState=3;}
    open(){this.readyState=1;this.onopen();}
    state(view,online=[]){this.onmessage({data:JSON.stringify({type:'state',view,online})});}
  }
  globalThis.WebSocket=Socket;
  const client=new GameClient({onStatus:state=>{h.trace.push({kind:'status',state,generation:client.generation});h.scope.status(state);},onState:(view,online)=>{h.trace.push({kind:'state',id:view.id,actor:view.self.id,revision:view.revision,generation:client.generation});h.scope.receive(view,online);}});
  client.setServer('https://table.example');client.id=http.id;client.key='a'.repeat(64);h.scope.client=client;
  h.scope.receive(structuredClone(http));h.flush();assert.equal(h.mask().ready,true,'The real HTTP receive must prime the renderer through its normal path.');
  t.after(()=>{client.disconnect();globalThis.WebSocket=previous;});
  function connect(view=http,key=client.key){client.connect(view.id,key);const socket=sockets.at(-1);socket.open();return socket;}
  return {...h,client,sockets,http,connect};
}
test('duplicate HTTP and socket snapshots do not repeat scene work but still refresh presence',t=>{
  const h=fixture(t);
  h.scope.receive(structuredClone(h.scope.view),['dm','guest']);
  assert.equal(h.calls.scene,0);assert.equal(h.calls.tools,0);assert.equal(h.calls.slates,0);
  assert.equal(h.calls.players,1);assert.deepEqual(h.scope.online,['dm','guest']);
  h.scope.receive(structuredClone(h.scope.view));assert.equal(h.calls.players,1);
});
test('equal revisions still apply changed permissions and actor projections',t=>{
  const h=fixture(t),restricted=room();restricted.scene.tokens[0].canViewStats=false;
  h.scope.receive(restricted);assert.equal(h.calls.scene,1);assert.equal(h.scope.view.scene.tokens[0].canViewStats,false);
  const player=structuredClone(restricted);player.self={id:'guest',role:'player',name:'Guest'};
  h.scope.receive(player);assert.equal(h.calls.scene,2);assert.equal(h.nodes.get('invite-open').hidden,true);
});

test('identical reconnect snapshots retry a failed map load without replaying scene work',t=>{
  const h=fixture(t);let loads=0;h.scope.loadedAsset='';h.scope.loadMap=()=>{loads++;h.scope.loadedAsset=h.scope.view.scene.mapAsset;};
  h.scope.receive(structuredClone(h.scope.view));h.scope.receive(structuredClone(h.scope.view));
  assert.equal(loads,1);assert.equal(h.calls.scene,0);assert.equal(h.calls.tools,0);assert.equal(h.calls.slates,0);
});

test('HTTP receive then actual connect ready-before-identical-state restores the current generation mask once',t=>{
  const h=clientFixture(t),first=h.calls.scene,socket=h.connect();socket.state(h.http,['player-A']);h.flush();
  t.diagnostic(JSON.stringify({scope:'actual app status/receive and GameClient callback order; real VisionLayer scope/update, recording canvas only',trace:h.trace}));
  assert.equal(h.mask().ready,true,'Ready clears the old generation, then the verified equal snapshot must restore the current mask.');
  assert.equal(h.calls.scene,first+1);assert.equal(h.scope.board.scope.generation,h.client.generation);assert.equal(h.scope.board.view.self.id,'player-A');
  const builds=h.mask().builds,scenes=h.calls.scene,players=h.calls.players;
  socket.state(h.http,['player-A','teammate']);socket.state(h.http,['player-A']);h.flush();
  assert.equal(h.calls.scene,scenes);assert.equal(h.mask().builds,builds);assert.equal(h.calls.players,players+2,'Duplicate presence updates still run without scene work.');
  h.scope.loadedAsset='';let loads=0;h.scope.loadMap=()=>{loads++;h.scope.loadedAsset='sample';};socket.state(h.http);socket.state(h.http);h.flush();assert.equal(loads,1);assert.equal(h.calls.scene,scenes);
});

test('new generation rejects older snapshots before restoring an equal current view without resource rollback',t=>{
  const h=clientFixture(t),old=h.connect();old.state(h.http);h.flush();const current=h.scope.view,sceneCount=h.calls.scene;
  const socket=h.connect(),older=structuredClone(h.http);older.revision--;older.scene.tokens[0].hp=1;socket.state(older);h.flush();
  assert.equal(h.scope.view,current);assert.equal(h.calls.scene,sceneCount);assert.equal(h.mask().ready,false,'An older revision must not prime a replacement scope.');
  socket.state(h.http);h.flush();assert.equal(h.mask().ready,true);assert.equal(h.scope.view.scene.tokens[0].hp,12);assert.equal(h.calls.scene,sceneCount+1);
  const applied=h.calls.scene;old.state({...h.http,revision:99});socket.state(older);h.flush();assert.equal(h.calls.scene,applied);assert.equal(h.scope.view.revision,2);assert.equal(h.mask().ready,true);
});

for(const boundary of ['server','room','actor'])test(`late previous ${boundary} frames cannot rebind the replacement render context`,t=>{
  const h=clientFixture(t),old=h.connect();old.state(h.http);h.flush();const replacement=structuredClone(h.http);
  if(boundary==='server')h.client.setServer('https://replacement.example');
  if(boundary==='room')replacement.id='replacement-room';
  if(boundary==='actor'){replacement.self={id:'player-B',role:'player',name:'New owner'};replacement.scene.tokens[0].ownerId='player-B';replacement.scene.vision.observers[0].x=425;}
  const socket=h.connect(replacement,'b'.repeat(64)),before=h.calls.scene;
  old.state({...h.http,revision:99});h.flush();assert.equal(h.calls.scene,before,'GameClient must reject the old generation before it reaches receive.');
  socket.state(replacement);h.flush();assert.equal(h.calls.scene,before+1);assert.equal(h.mask().ready,true);
  assert.equal(h.scope.board.scope.server,h.client.api);assert.equal(h.scope.board.scope.room,replacement.id);assert.equal(h.scope.board.scope.actor,replacement.self.id);assert.equal(h.scope.board.scope.generation,h.client.generation);
  old.state({...h.http,revision:100});h.flush();assert.equal(h.calls.scene,before+1);assert.equal(h.scope.view.self.id,replacement.self.id);
  if(boundary==='room'){socket.state(h.http);h.scope.receive(h.http);assert.equal(h.calls.scene,before+1,'Even direct stale-room delivery cannot bypass the app room check.');}
});

test('a chat-only revision preserves the live board, tools and open panes',t=>{
  const h=fixture(t),current=h.scope.view;let logs=0;h.scope.renderLog=()=>logs++;
  h.scope.receive({...current,revision:current.revision+1,log:[{text:'Roll initiative'}]},['dm']);
  assert.equal(logs,1);assert.equal(h.calls.scene,0);assert.equal(h.calls.slates,0);assert.equal(h.calls.tools,0);
  assert.equal(h.scope.view.revision,3);
  assert.equal(h.scope.board.view.revision,3,'The board must observe the revision even when its scene remains unchanged.');
});
