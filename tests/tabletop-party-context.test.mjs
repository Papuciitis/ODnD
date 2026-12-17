import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import createRenderDom from './helpers/render-dom.cjs';

const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8');
function fixture(){
  const {Node}=createRenderDom(),opened=[],original=[];
  let marker={marker:{id:'tagA',authorId:'A',x:10,y:20,kind:'interest',label:'Reported'},canEdit:true};
  const menu=new Node('div');menu.style={};menu.offsetWidth=220;menu.offsetHeight=300;
  const reports={getSelected:()=>marker,openAdd:point=>opened.push({add:structuredClone(point)}),openEdit:(id,options)=>opened.push({id,...structuredClone(options)})};
  const scope={view:{id:'roomA',self:{id:'A',role:'player'},scene:{mapAsset:'mapA',width:1000,height:800,gridSize:50,distancePerSquare:5,distanceUnit:'ft',tokens:[{id:'bodyA'}],tags:[marker.marker]}},
    client:{id:'roomA',key:'keyA',api:'https://synthetic.invalid',generation:1,ready:true},connected:true,selected:'bodyA',slates:{partyReports:reports},innerWidth:1000,innerHeight:800,
    element(tag,cls,text){const node=new Node(tag,cls,text);return node;}};
  scope.tokenTools={menu,menuGeneration:0,showMenu(context){this.menuGeneration++;menu.hidden=false;menu.replaceChildren(new Node('button','','Existing token action'));original.push(context);},hideMenu(){this.menuGeneration++;menu.hidden=true;menu.replaceChildren();}};
  vm.createContext(scope);
  const begin=source.indexOf('function partyMenuContext('),end=source.indexOf('function saveStatus(');
  if(begin>=0)vm.runInContext(source.slice(begin,end),scope);
  assert.equal(typeof scope.showMapContext,'function','The actual app must wire captured party-report menu actions.');
  const show=(extra={})=>scope.showMapContext({x:20,y:30,point:{x:75,y:125},tokenId:'bodyA',...extra});
  const action=text=>menu.children.find(node=>node.textContent===text);
  return {scope,menu,opened,original,show,action,setMarker:next=>{marker=next;}};
}
test('actual map menu retains token actions and opens literal static add/move editors without a command',()=>{
  const h=fixture();h.show();assert.equal(h.original.length,1);assert.ok(h.action('Existing token action'));
  h.action('Mark for party').onclick();assert.deepEqual(h.opened,[{add:{x:75,y:125}}]);assert.equal(h.menu.hidden,true);
  h.show();h.action('Move selected marker here').onclick();assert.deepEqual(h.opened.at(-1),{id:'tagA',point:{x:75,y:125}});
});
test('move is absent without current editable marker and disconnected menus add no mutation actions',()=>{
  const h=fixture();h.setMarker(null);h.show();assert.equal(h.action('Move selected marker here'),undefined);
  h.setMarker({marker:{id:'tagA'},canEdit:false});h.show();assert.equal(h.action('Move selected marker here'),undefined);
  h.scope.connected=false;h.show();assert.equal(h.action('Mark for party'),undefined);
});
for(const transition of ['room','server','generation','actor','role','map','token selection','target removal','menu replacement'])test(`detached party context actions cannot run after ${transition}`,()=>{
  const h=fixture();h.show();const add=h.action('Mark for party'),move=h.action('Move selected marker here');
  if(transition==='room'){h.scope.client.id='roomB';h.scope.view.id='roomB';}
  if(transition==='server')h.scope.client.api='https://replacement.invalid';
  if(transition==='generation')h.scope.client.generation++;
  if(transition==='actor')h.scope.view.self.id='B';
  if(transition==='role')h.scope.view.self.role='dm';
  if(transition==='map')h.scope.view.scene.mapAsset='mapB';
  if(transition==='token selection')h.scope.selected='bodyB';
  if(transition==='target removal')h.scope.view.scene.tokens=[];
  if(transition==='menu replacement')h.show();
  add.onclick();move.onclick();assert.deepEqual(h.opened,[]);
});
test('move rereads marker selection, permission and existence while unrelated HP/chat retain the menu',()=>{
  for(const transition of ['selection','permission','removal']){
    const h=fixture();h.show();const move=h.action('Move selected marker here');
    if(transition==='selection')h.setMarker({marker:{id:'tagB'},canEdit:true});
    if(transition==='permission')h.setMarker({marker:{id:'tagA'},canEdit:false});
    if(transition==='removal')h.scope.view.scene.tags=[];
    move.onclick();assert.deepEqual(h.opened,[]);
  }
  const h=fixture();h.show();h.scope.view.revision=12;h.scope.view.log=[{text:'Unrelated chat'}];h.scope.view.scene.tokens[0].hp=4;
  h.action('Move selected marker here').onclick();assert.deepEqual(h.opened,[{id:'tagA',point:{x:75,y:125}}]);
});
