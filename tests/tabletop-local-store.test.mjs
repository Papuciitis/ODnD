import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {FileStore,createLocalServer} from '../tabletop/server/local.mjs';
import {RoomService} from '../tabletop/server/room-service.mjs';
import {socketServer} from './helpers/tabletop-runtime.mjs';

const root=fileURLToPath(new URL('../.test-temp/',import.meta.url));
const deferred=()=>{let resolve;const promise=new Promise(yes=>{resolve=yes;});return {promise,resolve};};
async function fixture(t){
  await fs.mkdir(root,{recursive:true});const folder=await fs.mkdtemp(path.join(root,'tabletop-store-'));
  t.after(async()=>{assert.equal(path.dirname(folder),path.resolve(root));await fs.rm(folder,{recursive:true,force:true});});
  const store=new FileStore(folder),service=new RoomService(store),created=await service.create('0123456789abcdef','Synthetic persistence','DM');
  return {folder,store,service,key:created.key,before:await store.get('room')};
}
function boundary(t,folder,{rename,writeFile,unlink}={}){
  const actual={rename:fs.rename,writeFile:fs.writeFile,unlink:fs.unlink},calls={rename:[],writeFile:[],unlink:[]};
  for(const name of Object.keys(actual))t.mock.method(fs,name,async(...args)=>{
    if(path.dirname(String(args[0]))!==folder)return actual[name](...args);
    calls[name].push(args);
    return ({rename,writeFile,unlink}[name] || actual[name])(...args);
  });
  return {actual,calls};
}
const fault=code=>Object.assign(new Error('Controlled atomic replacement '+code),{code});
const chats=room=>room.log.filter(row=>row.kind==='chat').map(row=>row.text);

// Break: acknowledging before atomic replacement, rewriting/replaying a command,
// or retrying a different temporary payload loses durable command identity.
for(const failures of [0,1,2,3])test(`real FileStore commits one command after ${failures} retryable rename failures`,async t=>{
  const h=await fixture(t),actualRename=fs.rename,actualRead=fs.readFile;let attempts=0;
  const temporaryBytes=[];
  const {calls}=boundary(t,h.folder,{rename:async(from,to)=>{
    temporaryBytes.push(await actualRead(from,'utf8'));
    if(attempts++<failures)throw fault(['EPERM','EBUSY','EACCES'][attempts-1]);
    return actualRename(from,to);
  }});
  try{
    const view=await h.service.command(h.key,{type:'chat.send',text:'One durable message',requestId:'durable-once'});
    assert.equal(view.revision,h.before.revision+1);
    const reopened=await new RoomService(new FileStore(h.folder)).view(h.key),raw=await h.store.get('room');
    assert.equal(reopened.revision,view.revision);assert.deepEqual(chats(raw),['One durable message']);
    assert.equal(raw.recent.filter(row=>row.id==='durable-once').length,1);
    assert.equal(calls.rename.length,failures+1);assert.equal(calls.writeFile.length,1);
    assert.equal(new Set(calls.rename.map(([from])=>from)).size,1);assert.equal(new Set(temporaryBytes).size,1);
    assert.ok(calls.rename.every(([,to])=>to===h.store.filename('room')));assert.deepEqual(calls.unlink,[]);
    assert.deepEqual(await fs.readdir(h.folder),['room.json']);
  }finally{t.mock.restoreAll();}
});

// Break: retrying forever, deleting the committed target, or cleanup masking the
// original error acknowledges a mutation that never reached durable storage.
for(const code of ['EPERM','EACCES','EINVAL'])test(`failed ${code} replacement preserves the room and cleans only its own temporary file`,async t=>{
  const h=await fixture(t),error=fault(code),other=path.join(h.folder,'room.json.other.tmp');await fs.writeFile(other,'unrelated');
  const {calls}=boundary(t,h.folder,{rename:async()=>{throw error;}});
  try{
    await assert.rejects(h.service.command(h.key,{type:'chat.send',text:'Must not commit'}),caught=>caught===error);
    assert.equal(calls.rename.length,code==='EINVAL'?1:4);assert.equal(calls.writeFile.length,1);
    assert.equal(calls.unlink.length,1);assert.equal(calls.unlink[0][0],calls.rename[0][0]);
    assert.notEqual(calls.unlink[0][0],h.store.filename('room'));assert.notEqual(calls.unlink[0][0],other);
    assert.deepEqual(await h.store.get('room'),h.before);assert.equal((await h.service.view(h.key)).revision,h.before.revision);
    assert.deepEqual((await fs.readdir(h.folder)).sort(),['room.json','room.json.other.tmp']);
  }finally{t.mock.restoreAll();}
});

test('cleanup failure preserves the original replacement error and write failure never replaces the target',async t=>{
  const h=await fixture(t),error=fault('EINVAL'),cleanup=fault('EACCES');
  const {calls}=boundary(t,h.folder,{rename:async()=>{throw error;},unlink:async()=>{throw cleanup;}});
  try{
    await assert.rejects(h.store.put('room',{not:'a room'}),caught=>caught===error);
    assert.equal(calls.rename.length,1);assert.equal(calls.unlink.length,1);assert.deepEqual(await h.store.get('room'),h.before);
    t.mock.restoreAll();await fs.unlink(calls.rename[0][0]);
    const writeError=fault('ENOSPC'),actualWrite=fs.writeFile;
    const write=boundary(t,h.folder,{writeFile:async(...args)=>{await actualWrite(...args);throw writeError;}});
    await assert.rejects(h.store.put('room',{partial:'must not replace'}),caught=>caught===writeError);
    assert.equal(write.calls.rename.length,0);assert.equal(write.calls.unlink.length,1);
    assert.deepEqual(await h.store.get('room'),h.before);assert.deepEqual(await fs.readdir(h.folder),['room.json']);
  }finally{t.mock.restoreAll();}
});

test('directory creation failure leaves the existing committed room untouched',async t=>{
  const h=await fixture(t),error=fault('EACCES'),actualMkdir=fs.mkdir;
  const {calls}=boundary(t,h.folder);
  t.mock.method(fs,'mkdir',async(...args)=>{if(args[0]===h.folder)throw error;return actualMkdir(...args);});
  try{
    await assert.rejects(h.store.put('room',{not:'committed'}),caught=>caught===error);
    assert.equal(calls.writeFile.length,0);assert.equal(calls.rename.length,0);assert.equal(calls.unlink.length,0);
    assert.deepEqual(await h.store.get('room'),h.before);assert.deepEqual(await fs.readdir(h.folder),['room.json']);
  }finally{t.mock.restoreAll();}
});

test('RoomService queues the next mutation and view behind a pending durable replacement',async t=>{
  const h=await fixture(t),entered=deferred(),release=deferred(),actualRename=fs.rename;let attempts=0,firstSettled=false,secondSettled=false,viewSettled=false;
  // A real file lock can add retries on top of the injected failure.
  // Count successful replacements separately so a duplicate commit still fails.
  const committed=[],systemFailures=[];
  const {calls}=boundary(t,h.folder,{rename:async(from,to)=>{
    if(attempts++===0){entered.resolve();await release.promise;throw fault('EPERM');}
    try{await actualRename(from,to);}
    catch(error){systemFailures.push(error.code);throw error;}
    committed.push(from);
  }});
  try{
    const first=h.service.command(h.key,{type:'chat.send',text:'First'}).then(view=>{firstSettled=true;return view;});await entered.promise;
    const second=h.service.command(h.key,{type:'chat.send',text:'Second'}).then(view=>{secondSettled=true;return view;});
    const viewing=h.service.view(h.key).then(view=>{viewSettled=true;return view;});
    try{
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(firstSettled,false);assert.equal(secondSettled,false);assert.equal(viewSettled,false);
      assert.equal(calls.writeFile.length,1);assert.deepEqual(await h.store.get('room'),h.before);
    }finally{release.resolve();}
    const [a,b,view]=await Promise.all([first,second,viewing]);
    assert.equal(a.revision,h.before.revision+1);assert.equal(b.revision,a.revision+1);assert.equal(view.revision,b.revision);
    assert.equal(calls.writeFile.length,2);
    const files=calls.writeFile.map(([file])=>file);
    assert.notEqual(files[0],files[1]);
    assert.deepEqual(committed,files);
    assert.ok(systemFailures.every(code=>['EPERM','EBUSY','EACCES'].includes(code)));
    assert.equal(calls.rename.length,3+systemFailures.length);
    assert.ok(calls.rename.every(([from,to])=>files.includes(from)&&to===h.store.filename('room')));
    for(const file of files)assert.ok(calls.rename.filter(([from])=>from===file).length<=4);
    if(systemFailures.length)t.diagnostic('Filesystem retries: '+systemFailures.join(', '));
    const raw=await h.store.get('room');assert.deepEqual(chats(raw),['First','Second']);assert.equal(raw.revision,b.revision);
  }finally{release.resolve();t.mock.restoreAll();}
});

test('actual local HTTP failure gives no success acknowledgement or private stack and readback keeps old state',async t=>{
  await fs.mkdir(root,{recursive:true});const folder=await fs.mkdtemp(path.join(root,'tabletop-store-http-'));
  let app;
  try{
    app=await createLocalServer({port:0,dataDir:folder,WebSocketServer:socketServer()});
    const createdResponse=await fetch(app.url+'/api/rooms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Atomic HTTP',ownerName:'DM'})});
    assert.equal(createdResponse.status,201);const created=await createdResponse.json(),roomFolder=path.join(folder,created.view.id),store=new FileStore(roomFolder),before=await store.get('room');
    const error=fault('EPERM'),{calls}=boundary(t,roomFolder,{rename:async()=>{throw error;}});
    const response=await fetch(app.url+`/api/rooms/${created.view.id}/command`,{method:'POST',headers:{Authorization:'Bearer '+created.key,'Content-Type':'application/json'},body:JSON.stringify({type:'map.ping',x:200,y:200})});
    assert.equal(response.status,500);assert.deepEqual(await response.json(),{error:'The game server could not complete that action.'});
    assert.equal(calls.rename.length,4);assert.equal(calls.unlink.length,1);assert.deepEqual(await store.get('room'),before);
    const view=await (await fetch(app.url+`/api/rooms/${created.view.id}/view`,{headers:{Authorization:'Bearer '+created.key}})).json();
    assert.equal(view.revision,before.revision);assert.deepEqual(view.scene.pings,before.scene.pings);assert.deepEqual(await fs.readdir(roomFolder),['room.json']);
  }finally{t.mock.restoreAll();if(app)await app.close();assert.equal(path.dirname(folder),path.resolve(root));await fs.rm(folder,{recursive:true,force:true});}
});
