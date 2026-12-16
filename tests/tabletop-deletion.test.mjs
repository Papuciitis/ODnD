import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';
import {roomRequest} from '../tabletop/server/protocol.mjs';
import {createLocalServer,FileStore} from '../tabletop/server/local.mjs';
import worker,{TabletopRoom} from '../tabletop/server/worker.mjs';
import {GameClient} from '../tabletop/web/client.mjs';
import {socketServer} from './helpers/tabletop-runtime.mjs';

const id='0123456789abcdef',guestKey='b'.repeat(64),root=fileURLToPath(new URL('../.test-temp/',import.meta.url));
async function fixture(storage=new MemoryStore()) {
  const service=new RoomService(storage),created=await service.create(id,'Deletion test','DM');
  await service.join(guestKey,'Player');
  const uploaded=await service.uploadMap(created.key,{dataUrl:'data:image/png;base64,iVBORw0KGgo=',width:800,height:600});
  return {storage,service,created,asset:uploaded.scene.mapAsset};
}
const request=key=>new Request(`https://table.test/api/rooms/${id}/campaign`,{method:'DELETE',headers:key?{Authorization:`Bearer ${key}`}:{}});

test('only the DM can delete a campaign; deletion removes all stored assets and queued edits cannot restore it',async()=>{
  const {storage,service,created,asset}=await fixture();
  await storage.put('asset:unused','old uploaded image');
  await assert.rejects(service.deleteCampaign(guestKey),error=>error.status===403);
  await assert.rejects(service.deleteCampaign('f'.repeat(64)),error=>error.status===401);
  assert.equal((await service.view(created.key)).name,'Deletion test');
  const deletion=service.deleteCampaign(created.key);
  const queued=service.command(created.key,{type:'game.rename',name:'Resurrected'});
  assert.deepEqual(await deletion,{deleted:true});
  await assert.rejects(queued,error=>error.status===404);
  assert.equal(await storage.get('room'),undefined);
  assert.equal(await storage.get(`asset:${asset}`),undefined);
  assert.equal(await storage.get('asset:unused'),undefined);
  await assert.rejects(new RoomService(storage).view(created.key),error=>error.status===404);
  await assert.rejects(service.mapAsset(guestKey,asset),error=>error.status===404);
});

test('deletion endpoint requires authentication and notifies connected clients only after persistence succeeds',async()=>{
  const {storage,service,created}=await fixture(),changes=[];
  const onChange=value=>changes.push(value);
  assert.equal((await roomRequest(service,request(),'campaign',onChange)).status,401);
  assert.equal((await roomRequest(service,request(guestKey),'campaign',onChange)).status,403);
  storage.deleteAll=async()=>{throw new Error('Disk unavailable');};
  assert.equal((await roomRequest(service,request(created.key),'campaign',onChange)).status,500);
  assert.deepEqual(changes,[]);
  assert.equal((await service.view(created.key)).name,'Deletion test');
  storage.deleteAll=MemoryStore.prototype.deleteAll;
  const response=await roomRequest(service,request(created.key),'campaign',onChange);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{deleted:true});
  assert.deepEqual(changes,[{deleted:true}]);
});

test('local deletion closes room sockets and remains deleted when the server restarts',{timeout:20000},async()=>{
  await fs.mkdir(root,{recursive:true});const directory=await fs.mkdtemp(path.join(root,'tabletop-deletion-'));
  let app;
  try {
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const created=await (await fetch(app.url+'/api/rooms',{method:'POST',body:JSON.stringify({name:'Delete locally',ownerName:'DM'})})).json();
    const roomId=created.view.id,headers={Authorization:`Bearer ${created.key}`};
    const uploaded=await (await fetch(`${app.url}/api/rooms/${roomId}/map`,{method:'POST',headers,
      body:JSON.stringify({dataUrl:'data:image/png;base64,iVBORw0KGgo=',width:800,height:600})})).json();
    const folder=path.join(directory,roomId),abandonedRoom='room.json.'+crypto.randomUUID()+'.tmp';
    const abandonedAsset=encodeURIComponent('asset:'+uploaded.scene.mapAsset)+'.json.'+crypto.randomUUID()+'.tmp';
    await fs.writeFile(path.join(folder,abandonedRoom),'interrupted room write');
    await fs.writeFile(path.join(folder,abandonedAsset),'interrupted map write');
    const ws=new WebSocket(`${app.url.replace('http:','ws:')}/api/rooms/${roomId}/socket`);
    await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
    // Unauthenticated room connections must close after deletion too.
    const closed=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Deleted room socket remained open.')),5000);
      ws.addEventListener('close',event=>{clearTimeout(timer);resolve(event);},{once:true});
    });
    const response=await fetch(`${app.url}/api/rooms/${roomId}/campaign`,{method:'DELETE',headers});
    assert.equal(response.status,200);assert.equal((await closed).code,1008);
    assert.equal(await new FileStore(path.join(directory,roomId)).get(`asset:${uploaded.scene.mapAsset}`),undefined);
    assert.deepEqual(await fs.readdir(folder),[],'Campaign deletion also removes abandoned room and map writes.');
    await app.close();app=null;
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    assert.equal((await fetch(`${app.url}/api/rooms/${roomId}/view`,{headers})).status,404);
  } finally {
    if(app)await app.close();
    assert(path.resolve(directory).startsWith(path.resolve(root)+path.sep));
    await fs.rm(directory,{recursive:true,force:true});
  }
});

test('Cloudflare deletion clears durable storage, closes all sockets and permits DELETE from an allowed origin',async()=>{
  const {storage,created}=await fixture(),closed=[];
  storage.alarmAt=null;
  storage.setAlarm=async at=>{storage.alarmAt=at;};
  storage.deleteAlarm=async()=>{storage.alarmAt=null;};
  const sockets=Array.from({length:2},()=>({readyState:1,attachment:{},
    deserializeAttachment(){return structuredClone(this.attachment);},
    serializeAttachment(value){this.attachment=structuredClone(value);},
    close(...args){closed.push(args);this.readyState=2;}}));
  const env={ALLOWED_ORIGINS:'https://table.test',ROOMS:{getByName:()=>new TabletopRoom({storage,getWebSockets:()=>sockets},{})}};
  const preflight=await worker.fetch(new Request(`https://worker.test/api/rooms/${id}/campaign`,{
    method:'OPTIONS',headers:{Origin:'https://table.test','Access-Control-Request-Method':'DELETE'}}),env);
  assert.match(preflight.headers.get('Access-Control-Allow-Methods'),/DELETE/);
  const response=await worker.fetch(new Request(`https://worker.test/api/rooms/${id}/campaign`,{
    method:'DELETE',headers:{Origin:'https://table.test',Authorization:`Bearer ${created.key}`}}),env);
  assert.equal(response.status,200);assert.equal(storage.values.size,0);
  assert.equal(closed.length,2);assert(closed.every(([code])=>code===1008));
  assert(sockets.every(ws=>ws.attachment.closed));assert.equal(storage.alarmAt,null);
  const fresh=new TabletopRoom({storage,getWebSockets:()=>[]},{});
  assert.equal((await fresh.fetch(new Request(`https://worker.test/api/rooms/${id}/view`,{headers:{Authorization:`Bearer ${created.key}`}}))).status,404);
});

test('browser client sends authenticated DELETE without a request body',async()=>{
  const original=globalThis.fetch,requests=[];
  globalThis.fetch=async(...args)=>{requests.push(args);return new Response('{"deleted":true}',{headers:{'Content-Type':'application/json'}});};
  try {
    const client=new GameClient({});client.setServer('https://table.test');
    assert.deepEqual(await client.request(`/api/rooms/${id}/campaign`,{method:'DELETE',key:'a'.repeat(64)}),{deleted:true});
    assert.equal(requests[0][1].method,'DELETE');assert.equal(requests[0][1].body,undefined);
    assert.equal(requests[0][1].headers.Authorization,'Bearer '+'a'.repeat(64));
  } finally {globalThis.fetch=original;}
});
