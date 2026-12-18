import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8');
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};

test('a previous server health failure cannot disable the newer ready server',async()=>{
  const first=deferred(),second=deferred(),nodes=new Map(),scope={serverCheck:0,serverReady:false,lobbyBusy:null,
    client:{api:'https://first.example',request:()=>first.promise}};
  scope.$=id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);};vm.createContext(scope);
  vm.runInContext(source.slice(source.indexOf('function lobbyControls('),source.indexOf('function newLobbyIntent(')),scope);
  vm.runInContext(source.slice(source.indexOf('async function checkServer('),source.indexOf('function receive(')),scope);
  const old=scope.checkServer();scope.client.api='https://second.example';scope.client.request=()=>second.promise;const current=scope.checkServer();
  second.resolve({service:'vara-tabletop',mode:'local'});assert.equal(await current,true);
  first.reject(new Error('Old server offline'));assert.equal(await old,false);
  assert.equal(nodes.get('server-dot').className,'status-dot ready');assert.equal(nodes.get('create-game').disabled,false);
  assert.equal(nodes.get('server-status').textContent,'Local preview · games save on this computer');
});

test('a lost write response leaves a durable refresh action and never resends the command',async()=>{
  const node={},received=[],requests=[];
  const scope={client:{id:'first',key:'key',api:'https://table.example',generation:1,
    room:async path=>{requests.push(path);return {id:'first',revision:4,self:{id:'dm'}};}},
    receive:view=>received.push(view),view:{self:{id:'dm'}},pendingWork:new Set(),connected:true,$:()=>node};
  vm.createContext(scope);vm.runInContext(source.slice(source.indexOf('function currentSession('),source.indexOf('function lobbyControls(')),scope);
  const finish=scope.beginPending(scope.currentSession());
  finish(new Error('Server response lost'));
  assert.match(node.textContent,/unconfirmed/i);
  scope.beginPending(scope.currentSession())();
  assert.match(node.textContent,/unconfirmed/i,'An unrelated write cannot certify the earlier one');
  await node.onclick();
  assert.deepEqual(requests,['view']);
  assert.equal(received[0].revision,4);
  assert.equal(node.textContent,'Server state loaded');
  scope.beginPending(scope.currentSession())(new Error('Network failed'));
  const old=node.onclick;
  scope.client.id='second';scope.client.generation++;scope.saveStatus();
  assert.equal(node.textContent,'All changes saved');
  await old();
  assert.deepEqual(requests,['view']);
});

test('old pending work neither dirties nor unlocks the new session saving operation',()=>{
  const node={},scope={client:{id:'first',key:'key',api:'https://table.example',generation:1},view:{self:{id:'dm'}},pendingWork:new Set(),connected:true,$:()=>node};
  vm.createContext(scope);vm.runInContext(source.slice(source.indexOf('function currentSession('),source.indexOf('function lobbyControls(')),scope);
  const finishOld=scope.beginPending(scope.currentSession());assert.equal(node.textContent,'Saving changes…');
  scope.client.id='second';scope.client.generation++;scope.saveStatus();assert.equal(node.textContent,'All changes saved');
  const finishCurrent=scope.beginPending(scope.currentSession());finishOld();assert.equal(node.textContent,'Saving changes…');
  finishCurrent();assert.equal(node.textContent,'All changes saved');
});

test('only an explicit offline reconnect resets form requests while preserving drafts',()=>{
  const resets=[],connections=[],moves=[],scope={view:{id:'room'},client:{key:'key',ready:false,connect:(...args)=>connections.push(args)},board:{cancelKeyboardMoves:reset=>moves.push(reset)},
    slates:{resetSession:options=>resets.push(options)},window:{addEventListener:(type,handler)=>{if(type==='online')scope.online=handler;}}};
  vm.createContext(scope);vm.runInContext(source.slice(source.indexOf("window.addEventListener('online'"),source.indexOf("window.addEventListener('beforeunload'")),scope);
  scope.online();assert.equal(resets.length,1);assert.equal(resets[0].preserveDrafts,true);assert.equal(connections.length,1);
  assert.deepEqual(moves,[true],'A new transport generation must release obsolete movement guards.');
  scope.client.ready=true;scope.online();assert.equal(resets.length,1);
  scope.client.ready=false;scope.view=null;scope.online();assert.equal(resets.length,1);
  assert.deepEqual(moves,[true]);
});
