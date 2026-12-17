import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8');
const room=()=>({id:'room',revision:2,name:'Table',self:{id:'dm',role:'dm',name:'DM'},players:[],scene:{name:'Map',mapAsset:'sample',width:1000,height:1000,gridSize:50,showGrid:true,
  fog:{enabled:true},tokens:[{id:'token',ownerId:null,canViewStats:true}]}});
function fixture(){
  const nodes=new Map(),calls={scene:0,players:0,tools:0,slates:0},scope={view:room(),selected:'token',online:['dm'],connected:true,inspectorToken:null,
    client:{id:'room',key:'key'},board:{setScope(){},setView(){calls.scene++;}},tokenTools:{render(){calls.tools++;}},slates:{render(){calls.slates++;}},
    document:{activeElement:null,querySelectorAll:()=>[]},renderTokens(){},renderPlayers(){calls.players++;},renderInspector(){},renderCombat(){},renderLog(){},loadMap(){},clearMap(){},loadedAsset:'sample',remember(){}};
  scope.$=id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);};
  vm.createContext(scope);vm.runInContext(source.slice(source.indexOf('function receive('),source.indexOf('async function enter(')),scope);
  return {scope,calls,nodes};
}
test('duplicate HTTP and socket snapshots do not repeat scene work but still refresh presence',()=>{
  const h=fixture();
  h.scope.receive(structuredClone(h.scope.view),['dm','guest']);
  assert.equal(h.calls.scene,0);assert.equal(h.calls.tools,0);assert.equal(h.calls.slates,0);
  assert.equal(h.calls.players,1);assert.deepEqual(h.scope.online,['dm','guest']);
  h.scope.receive(structuredClone(h.scope.view));assert.equal(h.calls.players,1);
});
test('equal revisions still apply changed permissions and actor projections',()=>{
  const h=fixture(),restricted=room();restricted.scene.tokens[0].canViewStats=false;
  h.scope.receive(restricted);assert.equal(h.calls.scene,1);assert.equal(h.scope.view.scene.tokens[0].canViewStats,false);
  const player=structuredClone(restricted);player.self={id:'guest',role:'player',name:'Guest'};
  h.scope.receive(player);assert.equal(h.calls.scene,2);assert.equal(h.nodes.get('invite-open').hidden,true);
});

test('identical reconnect snapshots retry a failed map load without replaying scene work',()=>{
  const h=fixture();let loads=0;h.scope.loadedAsset='';h.scope.loadMap=()=>{loads++;h.scope.loadedAsset=h.scope.view.scene.mapAsset;};
  h.scope.receive(structuredClone(h.scope.view));h.scope.receive(structuredClone(h.scope.view));
  assert.equal(loads,1);assert.equal(h.calls.scene,0);assert.equal(h.calls.tools,0);assert.equal(h.calls.slates,0);
});
