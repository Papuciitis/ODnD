import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8');
const room=(id='first')=>({id,revision:1,self:{id:'dm'},scene:{tokens:[]}});
function fixture() {
  let resolve,reject;const response=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const received=[],notifications=[],scope={view:room(),pending:0,crypto:{randomUUID:()=> 'request-id'},saveStatus(){},notify:text=>notifications.push(text),
    client:{id:'first',key:'key',api:'https://table.example',generation:1,ready:true,room:()=>response}};
  scope.receive=next=>{if(next.id!==scope.client.id || scope.view && next.revision<scope.view.revision)return;received.push(next);scope.view=next;};
  scope.beginPending=()=>{scope.pending++;return ()=>{scope.pending--;};};
  vm.createContext(scope);vm.runInContext(source.slice(source.indexOf('async function command('),source.indexOf('function avatar(')),scope);
  return {scope,resolve,reject,received,notifications};
}
test('player map hints distinguish no observer from a controlled blind or nonvisual-only token without private identifiers',()=>{
  const assignment=source.match(/\$\('board-hint'\)\.textContent=.*;/)[0];
  const node={},scope={$:()=>node,next:{self:{id:'A',role:'player'},scene:{tokens:[],vision:{observers:[],senses:[]}}}};vm.createContext(scope);
  vm.runInContext(assignment,scope);assert.match(node.textContent,/assign.*token/);assert.equal(node.textContent.includes('hidden'),false);
  scope.next.scene.tokens=[{id:'controlled-private-id',ownerId:'A',hidden:false}];vm.runInContext(assignment,scope);assert.match(node.textContent,/conditions and senses/);assert.equal(node.textContent.includes('controlled-private-id'),false);
  scope.next.scene.vision.senses=[{x:20,y:20,radius:100}];vm.runInContext(assignment,scope);assert.match(node.textContent,/Drag/);
  scope.next.self.role='dm';vm.runInContext(assignment,scope);assert.match(node.textContent,/Select or drag/);
});
test('player commands send the current map ID without needing the GM directory',async()=>{
  const {scope}=fixture();
  scope.view={...room(),self:{id:'scout',role:'player'},activeMapId:'ruins'};
  let sent;
  scope.client.room=async(path,{body})=>{sent=body;return scope.view;};
  await scope.command({type:'map.ping',x:225,y:525});
  assert.equal(sent.expectedMapId,'ruins');
});
test('current command acknowledgements reach their active scene',async()=>{
  const f=fixture(),request=f.scope.command({type:'token.add'}),next={...room(),revision:2};f.resolve(next);
  assert.equal(await request,next);assert.equal(f.received.length,1);assert.equal(f.scope.pending,0);
});
for(const transition of ['leave','switch','reopen','key','server'])test(`command success cannot continue after ${transition}`,async()=>{
  const f=fixture(),request=f.scope.command({type:'token.add'});
  if(transition==='leave'){f.scope.client.id=null;f.scope.client.key=null;f.scope.view=null;}
  if(transition==='switch'){f.scope.client.id='second';f.scope.view=room('second');}
  if(transition==='reopen')f.scope.client.generation++;
  if(transition==='key')f.scope.client.key='replacement-key';
  if(transition==='server')f.scope.client.api='https://other.example';
  f.resolve({...room(),revision:2});assert.equal(await request,null);
  assert.equal(f.received.length,0);assert.deepEqual(f.notifications,[]);assert.equal(f.scope.pending,0);
});
test('an old command error does not notify a replacement session',async()=>{
  const f=fixture(),request=f.scope.command({type:'token.add'});f.scope.client.generation++;f.reject(new Error('Old failure'));
  assert.equal(await request,null);assert.deepEqual(f.notifications,[]);
});
test('continuations use the newest scene when an older acknowledgement is ignored',async()=>{
  const f=fixture(),request=f.scope.command({type:'token.add'}),latest={...room(),revision:3};f.scope.view=latest;
  f.resolve({...room(),revision:2});assert.equal(await request,latest);assert.equal(f.received.length,0);
});
