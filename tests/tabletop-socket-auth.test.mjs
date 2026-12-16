import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {createLocalServer} from '../tabletop/server/local.mjs';
import {TabletopRoom} from '../tabletop/server/worker.mjs';
import {MemoryStore,RoomService} from '../tabletop/server/room-service.mjs';
import {socketServer} from './helpers/tabletop-runtime.mjs';

const id='0123456789abcdef',hello=key=>JSON.stringify({type:'hello',key});
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(predicate,message='Condition was not reached.',timeout=5000) {
  const end=performance.now()+timeout;
  while(!predicate()){if(performance.now()>=end)throw new Error(message);await delay(5);}
}
async function localFixture(t) {
  const base=fileURLToPath(new URL('../.test-temp/',import.meta.url));
  await fs.mkdir(base,{recursive:true});
  const directory=await fs.mkdtemp(path.join(base,'socket-auth-'));
  const app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
  t.after(async()=>{await app.close();assert(path.resolve(directory).startsWith(path.resolve(base)+path.sep));await fs.rm(directory,{recursive:true,force:true});});
  const created=await (await fetch(app.url+'/api/rooms',{method:'POST',body:JSON.stringify({name:'Socket bounds',ownerName:'DM'})})).json();
  async function connect(key) {
    const ws=new WebSocket(`${app.url.replace('http:','ws:')}/api/rooms/${created.view.id}/socket`),messages=[];
    ws.addEventListener('message',event=>messages.push(event.data));
    await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
    if(key){ws.send(hello(key));await until(()=>messages.some(text=>text.startsWith('{')),'No authenticated view.');}
    return {ws,messages};
  }
  return {app,created,connect,service:app.services.get(created.view.id)};
}

test('local pending sockets have their own bounded pool and a fixed hello deadline despite pings',{timeout:25000},async t=>{
  const h=await localFixture(t),valid=await h.connect(h.created.key),pending=[];
  const view=h.service.view.bind(h.service),gate=deferred();let validating=false;
  h.service.view=async key=>{if(!validating){validating=true;await gate.promise;}return view(key);};
  for(let n=0;n<4;n++)pending.push(await h.connect());
  pending[0].ws.send(hello(h.created.key));
  await until(()=>validating);
  await assert.rejects(h.connect(),undefined,'A fifth unauthenticated socket must be refused.');
  await delay(6000);
  pending[1].ws.send('ping');
  await until(()=>pending[1].messages.includes('pong'));
  await until(()=>pending.every(client=>client.ws.readyState===WebSocket.CLOSED),'Hello deadline was extended or not enforced.',6000);
  gate.resolve();await delay(30);
  assert(!pending[0].messages.some(text=>text.startsWith('{')),'An expired async validation cannot authenticate later.');
  assert.equal(valid.ws.readyState,WebSocket.OPEN,'An authenticated player survives the pending deadline.');
  valid.ws.send('ping');await until(()=>valid.messages.includes('pong'));
  assert.equal((await h.connect()).ws.readyState,WebSocket.OPEN,'Closed pending sockets release their pending slot.');
});

test('local async hellos enforce the authenticated cap and reject duplicate validation',{timeout:25000},async t=>{
  const h=await localFixture(t),valid=[];
  for(let n=0;n<31;n++)valid.push(await h.connect(h.created.key));
  const view=h.service.view.bind(h.service),gates=[deferred(),deferred()];let calls=0;
  h.service.view=async key=>{if(calls<2)await gates[calls++].promise;return view(key);};
  const first=await h.connect(),second=await h.connect();
  first.ws.send(hello(h.created.key));second.ws.send(hello(h.created.key));
  await until(()=>calls===2);gates.forEach(gate=>gate.resolve());
  await until(()=>[first,second].filter(client=>client.ws.readyState===WebSocket.CLOSED).length===1);
  const winner=[first,second].find(client=>client.ws.readyState===WebSocket.OPEN);
  await until(()=>winner.messages.some(text=>text.startsWith('{')));
  assert.equal([first,second].filter(client=>client.messages.some(text=>text.startsWith('{'))).length,1);
  valid[0].ws.close();await until(()=>valid[0].ws.readyState===WebSocket.CLOSED);
  const duplicate=await h.connect(),gate=deferred();let started=false;
  h.service.view=async key=>{if(!started){started=true;await gate.promise;}return view(key);};
  duplicate.ws.send(hello(h.created.key));await until(()=>started);
  duplicate.ws.send(hello(h.created.key));
  await until(()=>duplicate.ws.readyState===WebSocket.CLOSED);gate.resolve();await delay(30);
  assert(!duplicate.messages.some(text=>text.startsWith('{')),'A duplicate hello must not revive its first validation.');
});

test('local deletion rejects an upgrade whose room read completed before deletion',{timeout:10000},async t=>{
  const h=await localFixture(t),gate=deferred(),read=h.service.read.bind(h.service);
  let held=false;
  h.service.read=async()=>{
    const snapshot=await read();
    if(!held){held=true;await gate.promise;}
    return snapshot;
  };
  const connecting=h.connect().then(client=>({client}),error=>({error}));
  try {
    await until(()=>held);
    const response=await fetch(`${h.app.url}/api/rooms/${h.created.view.id}/campaign`,{
      method:'DELETE',headers:{Authorization:'Bearer '+h.created.key}});
    assert.equal(response.status,200);
    gate.resolve();
    const result=await connecting;
    assert(result.error,'The delayed upgrade must be refused after the DM deletes its table.');
    await assert.rejects(read(),error=>error.status===404);
  } finally {gate.resolve();}
});

class Socket {
  constructor(){this.readyState=1;this.attachment={};this.sent=[];this.closes=[];}
  serializeAttachment(value){this.attachment=structuredClone(value);}
  deserializeAttachment(){return structuredClone(this.attachment);}
  send(text){assert.equal(this.readyState,1,'Do not send on closing sockets.');this.sent.push(text);}
  close(code,reason){this.closes.push({code,reason});this.readyState=2;}
}
function cloudFixture(t) {
  let now=100000;
  t.mock.method(Date,'now',()=>now);
  const originalPair=globalThis.WebSocketPair,NativeResponse=globalThis.Response;
  globalThis.WebSocketPair=class {constructor(){this[0]=new Socket();this[1]=new Socket();}};
  globalThis.Response=class extends NativeResponse {constructor(body,options){if(options?.status===101)return {status:101,webSocket:options.webSocket};super(body,options);}};
  t.after(()=>{globalThis.WebSocketPair=originalPair;globalThis.Response=NativeResponse;});
  const sockets=[],storage=new MemoryStore(),operations=[];
  storage.alarmAt=null;
  storage.setAlarm=async at=>{operations.push(['set',at]);storage.alarmAt=at;};
  storage.deleteAlarm=async()=>{operations.push(['delete']);storage.alarmAt=null;};
  const ctx={storage,getWebSockets:()=>sockets.filter(ws=>ws.readyState!==3),acceptWebSocket:ws=>sockets.push(ws)};
  function fresh(){const room=new TabletopRoom(ctx,{});room.service.read=async()=>({});room.service.view=async()=>({self:{id:'dm'}});return room;}
  const room=fresh();
  const request=()=>new Request(`https://table.test/api/rooms/${id}/socket`,{headers:{Upgrade:'websocket'}});
  return {room,ctx,storage,sockets,operations,fresh,request,setNow:value=>{now=value;},async connect(object=room){const response=await object.fetch(request());return {response,ws:sockets.at(-1)};}};
}

test('Cloudflare accepts four pending sockets independently of authenticated room capacity',async t=>{
  const h=cloudFixture(t);
  for(let n=0;n<4;n++){assert.equal((await h.connect()).response.status,101);}
  assert.equal((await h.connect()).response.status,429);
  assert.equal(h.sockets.length,4);
  assert.equal(h.storage.alarmAt,110000);
  assert(h.sockets.every(ws=>ws.attachment.expiresAt===110000));
  await h.room.webSocketMessage(h.sockets[0],hello('valid'));
  assert.equal(h.sockets[0].attachment.key,'valid');
  assert.equal((await h.connect()).response.status,101,'Authenticating releases a pending slot.');
});

test('Cloudflare hibernation keeps deadlines, ping does not extend them, and expired closing sockets stay bounded',async t=>{
  const h=cloudFixture(t),first=(await h.connect()).ws;
  await h.room.webSocketMessage(first,hello('valid'));
  const pending=(await h.connect()).ws;
  h.setNow(105000);await h.room.webSocketMessage(pending,'ping');
  assert.equal(pending.sent.at(-1),'pong');assert.equal(pending.attachment.expiresAt,110000);
  h.setNow(110000);const fresh=h.fresh();await fresh.alarm();
  assert.equal(pending.readyState,2);assert.equal(pending.attachment.expired,true);
  assert.equal(first.readyState,1);assert.equal(h.storage.alarmAt,null);
  const operations=h.operations.length;await fresh.alarm();
  assert.equal(pending.closes.length,1,'An expired closing socket is not expired repeatedly.');
  assert(h.operations.slice(operations).every(([operation])=>operation!=='set'),'Do not rearm an expired alarm.');
  for(let n=0;n<3;n++)assert.equal((await h.connect(fresh)).response.status,101);
  assert.equal((await h.connect(fresh)).response.status,429,'Closing sockets still occupy their pending slot.');
  pending.readyState=3;assert.equal((await h.connect(fresh)).response.status,101);
});

test('Cloudflare alarms expire only due pending sockets and retain the next deadline after hibernation',async t=>{
  const h=cloudFixture(t),first=(await h.connect()).ws;
  h.setNow(102000);const second=(await h.connect()).ws;
  assert.equal(h.storage.alarmAt,110000);
  h.setNow(110000);await h.fresh().alarm();
  assert.equal(first.readyState,2);assert.equal(second.readyState,1);assert.equal(h.storage.alarmAt,112000);
  h.setNow(112000);await h.fresh().alarm();
  assert.equal(second.readyState,2);assert.equal(h.storage.alarmAt,null);
});

test('Cloudflare concurrent validation cannot exceed 32 authenticated sockets or resurrect a duplicate hello',async t=>{
  const h=cloudFixture(t);
  for(let n=0;n<31;n++){const ws=new Socket();ws.serializeAttachment({key:'member-'+n,actorId:'dm'});h.sockets.push(ws);}
  const first=(await h.connect()).ws,second=(await h.connect()).ws,gates=[deferred(),deferred()];let calls=0;
  h.room.service.view=async()=>{if(calls<2)await gates[calls++].promise;return {self:{id:'dm'}};};
  const joining=[h.room.webSocketMessage(first,hello('one')),h.room.webSocketMessage(second,hello('two'))];
  await Promise.resolve();assert.equal(calls,2);gates.forEach(gate=>gate.resolve());await Promise.all(joining);
  assert.equal(h.sockets.filter(ws=>ws.attachment.key).length,32);
  assert.equal([first,second].filter(ws=>ws.readyState===2).length,1);
  h.sockets[0].readyState=2;
  assert.equal((await h.connect()).response.status,429,'Closing authenticated sockets still occupy their authenticated slot.');
  h.sockets[0].readyState=3;
  const duplicate=(await h.connect()).ws,gate=deferred();let started=false;
  h.room.service.view=async()=>{if(!started){started=true;await gate.promise;}return {self:{id:'dm'}};};
  const initial=h.room.webSocketMessage(duplicate,hello('duplicate'));await Promise.resolve();
  await h.room.webSocketMessage(duplicate,hello('duplicate'));gate.resolve();await initial;
  assert.equal(duplicate.readyState,2);assert.equal(duplicate.attachment.key,undefined);assert.deepEqual(duplicate.sent,[]);
});

test('Cloudflare validation completed after expiry or client close cannot restore access',async t=>{
  const h=cloudFixture(t),ws=(await h.connect()).ws,gate=deferred();
  h.room.service.view=async()=>{await gate.promise;return {self:{id:'dm'}};};
  const pending=h.room.webSocketMessage(ws,hello('late'));await Promise.resolve();
  h.setNow(110000);await h.room.alarm();gate.resolve();await pending;
  assert.equal(ws.attachment.key,undefined);assert.deepEqual(ws.sent,[]);
  const closed=(await h.connect()).ws,closingGate=deferred();
  h.room.service.view=async()=>{await closingGate.promise;return {self:{id:'dm'}};};
  const closing=h.room.webSocketMessage(closed,hello('closed'));await Promise.resolve();
  await h.room.webSocketClose(closed,1000);closingGate.resolve();await closing;
  assert.equal(closed.attachment.key,undefined);assert.deepEqual(closed.sent,[]);
});

test('Cloudflare alarm storage writes remain ordered across overlapping upgrades and authentication',async t=>{
  const h=cloudFixture(t),gate=deferred(),setAlarm=h.storage.setAlarm;let held=false;
  h.storage.setAlarm=async at=>{if(!held){held=true;await gate.promise;}await setAlarm(at);};
  const accepting=h.connect();await until(()=>held);
  const first=h.sockets[0],authenticating=h.room.webSocketMessage(first,hello('valid'));
  h.setNow(101000);const second=h.connect();await Promise.resolve();await Promise.resolve();
  gate.resolve();await Promise.all([accepting,authenticating,second]);
  assert.equal(h.storage.alarmAt,111000,'An older alarm write/delete must not overwrite the latest pending deadline.');
  assert.equal(first.attachment.key,'valid');
});


test('Cloudflare deletion cannot leave a pending authentication alarm recreated by an older upgrade',async t=>{
  const h=cloudFixture(t);
  h.room.service.read=RoomService.prototype.read.bind(h.room.service);
  const created=await h.room.service.create(id,'Deleted pending room','DM');
  const gate=deferred(),setAlarm=h.storage.setAlarm,deleteAll=h.storage.deleteAll.bind(h.storage);
  let held=false,deleted=false;
  h.storage.setAlarm=async at=>{held=true;await gate.promise;await setAlarm(at);};
  h.storage.deleteAll=async()=>{await deleteAll();h.storage.alarmAt=null;deleted=true;};
  const accepting=h.connect();await until(()=>held);
  const removing=h.room.fetch(new Request(`https://table.test/api/rooms/${id}/campaign`,{
    method:'DELETE',headers:{Authorization:'Bearer '+created.key}}));
  await until(()=>deleted);
  gate.resolve();
  const [,response]=await Promise.all([accepting,removing]);
  assert.equal(response.status,200);
  assert.equal(h.storage.alarmAt,null,'A late upgrade alarm must be cancelled after the table is deleted.');
  assert.equal(h.sockets[0].attachment.closed,true);
  assert.equal(h.sockets[0].readyState,2);
  assert.equal(await h.storage.get('room'),undefined);
});

test('Cloudflare deletion rejects an upgrade whose room read completed before deletion',async t=>{
  const h=cloudFixture(t);
  h.room.service.read=RoomService.prototype.read.bind(h.room.service);
  const created=await h.room.service.create(id,'Deleted before acceptance','DM');
  const gate=deferred(),read=h.room.service.read.bind(h.room.service),deleteAll=h.storage.deleteAll.bind(h.storage);
  let held=false;
  h.storage.deleteAll=async()=>{await deleteAll();h.storage.alarmAt=null;};
  h.room.service.read=async()=>{
    const snapshot=await read();
    if(!held){held=true;await gate.promise;}
    return snapshot;
  };
  const accepting=h.connect();
  try {
    await until(()=>held);
    const response=await h.room.fetch(new Request(`https://table.test/api/rooms/${id}/campaign`,{
      method:'DELETE',headers:{Authorization:'Bearer '+created.key}}));
    assert.equal(response.status,200);
    gate.resolve();
    const accepted=await accepting;
    assert.equal(accepted.response.status,404,'The stale room read must not allow a new socket after deletion.');
    assert.equal(h.sockets.length,0);
    assert.equal(h.storage.alarmAt,null);
    assert.equal(await h.storage.get('room'),undefined);
  } finally {gate.resolve();}
});
