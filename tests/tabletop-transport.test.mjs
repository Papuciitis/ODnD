import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createLocalServer} from '../tabletop/server/local.mjs';
import {socketServer} from './helpers/tabletop-runtime.mjs';
import worker,{TabletopRoom} from '../tabletop/server/worker.mjs';
import {MemoryStore} from '../tabletop/server/room-service.mjs';
import {SavedTablePreview} from '../tabletop/web/saved-table-preview.mjs';

const root=fileURLToPath(new URL('../.test-temp/',import.meta.url));
async function api(base,route,{key,body}={}) {
  return fetch(base+route,{method:body===undefined ? 'GET':'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
}
async function connect(base,id,key,updates=false) {
  const ws=new WebSocket(base.replace(/^http/,'ws')+`/api/rooms/${id}/socket`),messages=[],waiters=[];
  ws.addEventListener('message',event=>{
    const message=JSON.parse(event.data);messages.push(message);
    for(const wake of waiters.splice(0))wake();
  });
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  ws.send(JSON.stringify({type:'hello',key,updates}));
  async function until(predicate) {
    for(let i=0;i<30;i++) {
      const found=messages.find(predicate);if(found)return found;
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(new Error('Game update was not received.')),5000);
        waiters.push(()=>{clearTimeout(timer);resolve();});
      });
    }
    throw new Error('Missing game update.');
  }
  await until(m=>m.type==='state');
  return {ws,messages,until};
}

test('two real WebSocket clients receive authorized moves and persisted games reopen', {timeout:20000}, async(t)=>{
  await fs.mkdir(root,{recursive:true});const directory=await fs.mkdtemp(path.join(root,'tabletop-'));
  let app;
  try {
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const created=await (await api(app.url,'/api/rooms',{body:{name:'Transport test',ownerName:'DM'}})).json();
    const id=created.view.id,key=created.key,guestKey='b'.repeat(64);
    const guest=await (await api(app.url,`/api/rooms/${id}/join`,{body:{key:guestKey,name:'Player'}})).json();
    const dmSocket=await connect(app.url,id,key),guestSocket=await connect(app.url,id,guestKey);
    const own=guest.scene.tokens.find(t=>t.ownerId===guest.self.id);
    const moved=await api(app.url,`/api/rooms/${id}/command`,{key:guestKey,body:{type:'token.move',id:own.id,x:425,y:575}});
    assert.equal(moved.status,200);
    const updated=await guestSocket.until(m=>m.view.scene.tokens.some(t=>t.id===own.id && t.x===425));
    await dmSocket.until(m=>m.view.revision>=updated.view.revision);
    assert(!JSON.stringify(guestSocket.messages).includes(key));
    const forbidden=await api(app.url,`/api/rooms/${id}/backup`,{key:guestKey});
    assert.equal(forbidden.status,403);
    const secretToken=created.view.scene.tokens.find(t=>t.hidden);
    assert(!JSON.stringify(guestSocket.messages).includes(secretToken.id));
    await app.close();app=null;
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const restored=await (await api(app.url,`/api/rooms/${id}/view`,{key})).json();
    assert.equal(restored.scene.tokens.find(t=>t.id===own.id).x,425);
    assert.equal(restored.name,'Transport test');
  } catch (error) {
    if (error.cause?.code==='EACCES') t.skip('This host blocks loopback networking; run this transport test on an unrestricted host.');
    else throw error;
  } finally {
    if(app) await app.close();
    assert(directory.startsWith(root));await fs.rm(directory,{recursive:true,force:true});
  }
});

test('Cloudflare adapter restores stored state in a fresh object and enforces allowed origins', async()=>{
  const stores=new Map();
  const env={ALLOWED_ORIGINS:'https://example.test',ROOMS:{getByName(id){
    if(!stores.has(id))stores.set(id,new MemoryStore());
    const ctx={storage:stores.get(id),getWebSockets:()=>[],blockConcurrencyWhile:fn=>fn()};
    return new TabletopRoom(ctx,env);
  }}};
  const make=(url,method='GET',body,key,origin='https://example.test')=>new Request('https://worker.test'+url,{
    method,headers:{Origin:origin,...(key?{Authorization:'Bearer '+key}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const createResponse=await worker.fetch(make('/api/rooms','POST',{name:'Sleeping game',ownerName:'DM'}),env);
  assert.equal(createResponse.status,201);
  const created=await createResponse.json();
  assert.equal(createResponse.headers.get('Access-Control-Allow-Origin'),'https://example.test');
  const reopened=await worker.fetch(make(`/api/rooms/${created.view.id}/view`,'GET',null,created.key),env);
  assert.equal((await reopened.json()).name,'Sleeping game');
  assert.equal((await worker.fetch(make('/api/health','GET',null,null,'https://other.test'),env)).status,403);
  assert.equal((await worker.fetch(make('/_internal/create','POST',{id:'anything'}),env)).status,404);
  const noKey=await worker.fetch(make(`/api/rooms/${created.view.id}/view`),env);
  assert.equal(noKey.status,401);
  assert.equal((await worker.fetch(make('/api/health','GET',null,null,'https://worker.test'),env)).status,200);
});

// Break: a token entering revealed space discloses its concealed origin/remainder
// through one adapter or through the saved preview's ordinary view request.
test('HTTP, real WebSocket and saved preview redact an entering token’s hidden motion and private continuation',{timeout:20000},async t=>{
  await fs.mkdir(root,{recursive:true});const directory=await fs.mkdtemp(path.join(root,'tabletop-route-'));
  let app,preview;const saved={document:globalThis.document,Image:globalThis.Image,ResizeObserver:globalThis.ResizeObserver};
  try{
    app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
    const created=await (await api(app.url,'/api/rooms',{body:{name:'Synthetic privacy',ownerName:'DM'}})).json(),id=created.view.id,key=created.key,guestKey='d'.repeat(64);
    await api(app.url,`/api/rooms/${id}/join`,{body:{key:guestKey,name:'Scout'}});
    const command=async body=>{const response=await api(app.url,`/api/rooms/${id}/command`,{key,body}),text=await response.text();assert.equal(response.status,200,text);return JSON.parse(text);};
    const npc=created.view.scene.tokens.find(token=>token.y===625),point=(x,y)=>({x,y,z:0});
    await command({type:'fog.all',reveal:true});await command({type:'fog.paint',cells:[12*32+9],reveal:false});
    const trapped=await command({type:'trap.save',trap:{shape:'circle',x:675,y:625,size:2.5,unit:'ft',name:'Private route hazard',hidden:true,revealOnTrigger:false,action:{type:'message',text:'Resolved'}}});
    const trapId=trapped.scene.traps[0].id,socket=await connect(app.url,id,guestKey);
    assert(!socket.messages[0].view.scene.tokens.some(token=>token.id===npc.id));
    const moved=await command({type:'token.move',id:npc.id,points:[point(475,625),point(775,625),point(775,525)],expectedStart:point(475,625),expectedSpatialRevision:0});
    const broadcast=await socket.until(message=>message.view?.revision===moved.revision),http=await (await api(app.url,`/api/rooms/${id}/view`,{key:guestKey})).json();
    const {Node}=createRequire(import.meta.url)('./helpers/render-dom.cjs')();
    globalThis.document={createElement(tag){const node=new Node(tag);node.getContext=()=>({});node.getBoundingClientRect=()=>({width:0,height:0});node.remove=()=>{};return node;}};
    globalThis.Image=class {set src(value){queueMicrotask(()=>this.onload?.());}};
    globalThis.ResizeObserver=class {observe(){}disconnect(){}};
    preview=new SavedTablePreview({id,key:guestKey,server:app.url,name:'Synthetic privacy'},new Node('button'),()=>{});await preview.show();
    assert(preview.board,'The actual saved-preview request must finish successfully.');
    for(const view of [http,broadcast.view,preview.board.view]){
      const token=view.scene.tokens.find(token=>token.id===npc.id);assert.equal(token.x,625);assert.equal(token.motion,null);
      assert.equal(token.pendingMove.paused,true);assert.equal(token.pendingMove.points,undefined);assert.equal(token.pendingMove.destination,undefined);assert.equal(token.pendingMove.ignored,undefined);
      assert(!JSON.stringify(view).includes(trapId));assert(!JSON.stringify(view).includes('Private route hazard'));
    }
    assert.deepEqual(moved.scene.tokens.find(token=>token.id===npc.id).motion.points,[point(475,625),point(625,625)]);
    // The same real HTTP/socket/preview seam now also crosses opaque geometry
    // and exercises indirect IDs plus an invisible carried-light proxy.
    const pending=moved.scene.events.find(row=>row.tokenId===npc.id && row.status==='pending');
    await command({type:'event.resolve',id:pending.id,resolution:'dismiss',continue:false});
    await command({type:'fog.set',enabled:false});
    await command({type:'scene.ambient',ambient:'darkness'});
    await command({type:'walls.add',segments:[{a:{x:800,y:0},b:{x:800,y:1000}}]});
    await command({type:'token.condition',id:npc.id,condition:{id:'ethereal'}});
    await command({type:'token.move',id:npc.id,x:1125,y:425,force:true});
    await command({type:'light.add',x:225,y:425,range:80});
    const added=await command({type:'token.add',token:{name:'Controlled far transport body',x:1175,y:725}}),far=added.scene.tokens.at(-1);
    await command({type:'combat.roll',id:far.id,modifier:0});
    await command({type:'template.add',template:{shape:'circle',x:1175,y:725,size:5,unit:'ft'}});
    await command({type:'trap.save',trap:{shape:'circle',x:1325,y:725,size:2.5,unit:'ft',hidden:false,name:'Controlled far transport hazard',action:{type:'message',text:'Far event'}}});
    await command({type:'token.move',id:far.id,x:1425,y:725});
    const lamp={id:'transport-private-record',activationId:'transport-private-activation',kind:'light',range:{mode:'feet',feet:20},operation:'grant',activation:'automatic',sourceName:'Transport private lamp',sourceType:'inventory',binding:{id:'transport-private-item',entryId:'transport-private-entry'}};
    const carrierAdded=await command({type:'token.add',token:{name:'Transport invisible carrier',x:325,y:425,conditions:[{id:'invisible'}],spatialProfile:{lightSources:[lamp]}}}),carrier=carrierAdded.scene.tokens.at(-1);
    const hiddenAdded=await command({type:'token.add',token:{name:'Transport withheld area source',x:425,y:225,hidden:true}}),withheldSource=hiddenAdded.scene.tokens.at(-1);
    const publicAdded=await command({type:'trap.save',trap:{name:'Transport public area',shape:'circle',x:325,y:225,size:5,unit:'ft',hidden:false,tokenId:withheldSource.id,sourceId:'TRANSPORT-PRIVATE-SOURCE',sourceName:'TRANSPORT-PRIVATE-SOURCE-NAME',action:{type:'message',text:'Transport public area description'}}}),publicArea=publicAdded.scene.traps.at(-1);
    const entryHazard=await command({type:'trap.save',trap:{shape:'circle',x:625,y:425,size:2.5,unit:'ft',hidden:true,revealOnTrigger:false,name:'Transport hidden entry hazard',action:{type:'message',text:'Private entry'}}}),entryTrap=entryHazard.scene.traps.at(-1);
    const entered=await command({type:'token.move',id:npc.id,x:525,y:425});
    const wsEntered=await socket.until(message=>message.view?.revision===entered.revision),httpEntered=await (await api(app.url,`/api/rooms/${id}/view`,{key:guestKey})).json();
    preview.destroy();preview=new SavedTablePreview({id,key:guestKey,server:app.url,name:'Synthetic lighting'},new Node('button'),()=>{});await preview.show();assert(preview.board);
    assert.equal(entered.scene.tokens.find(row=>row.id===npc.id).motion.from.x,1125);
    for(const result of [httpEntered,wsEntered.view,preview.board.view]){
      assert.equal(result.scene.vision.overview,false);assert.equal(result.scene.vision.ambient,'darkness');
      const visible=result.scene.tokens.find(row=>row.id===npc.id);assert(visible);assert.equal(visible.motion,null);assert.equal(visible.pendingMove.paused,true);assert.equal(visible.pendingMove.points,undefined);
      assert(!result.scene.tokens.some(row=>row.id===carrier.id || row.id===far.id));assert(!result.scene.templates.some(row=>row.x>800));
      const text=JSON.stringify(result);for(const secret of [far.id,carrier.id,entryTrap.id,withheldSource.id,'TRANSPORT-PRIVATE-SOURCE','TRANSPORT-PRIVATE-SOURCE-NAME','Transport hidden entry hazard'])assert(!text.includes(secret),secret);
      const area=result.scene.traps.find(row=>row.id===publicArea.id);assert(area);assert.equal(area.name,'Transport public area');assert.equal(area.action.text,'Transport public area description');
      const dto=JSON.stringify(result.scene.vision);for(const secret of [carrier.id,lamp.id,lamp.activationId,lamp.binding.id,lamp.binding.entryId,lamp.sourceName])assert(!dto.includes(secret),secret);
      assert(result.scene.vision.lights.some(row=>row.x===325 && row.y===425 && row.radius===200));
    }
    // A shared last-known report crosses the same real transports without
    // carrying its unseen target, expanding vision, or following later motion.
    const marked=await command({type:'tag.add',x:1175,y:725,kind:'creature',label:'Reported beyond the wall'}),marker=marked.scene.tags.at(-1);
    const pinged=await command({type:'map.ping',x:1175,y:725}),reportedPing=pinged.scene.pings.at(-1);
    const afterTargetMove=await command({type:'token.move',id:far.id,x:1525,y:775,force:true});
    const wsReported=await socket.until(message=>message.view?.revision===afterTargetMove.revision);
    const httpReported=await (await api(app.url,`/api/rooms/${id}/view`,{key:guestKey})).json();
    preview.destroy();preview=new SavedTablePreview({id,key:guestKey,server:app.url,name:'Synthetic shared reports'},new Node('button'),()=>{});await preview.show();assert(preview.board);
    for(const result of [httpReported,wsReported.view,preview.board.view]){
      assert.deepEqual(result.scene.tags.find(row=>row.id===marker.id),marker);
      assert.deepEqual(result.scene.pings.find(row=>row.id===reportedPing.id),reportedPing);
      assert.deepEqual(result.scene.vision,httpEntered.scene.vision,'Static reports and unseen target movement do not grant any additional terrain/observer inputs.');
      assert(!result.scene.tokens.some(row=>row.id===far.id));assert(!JSON.stringify(result).includes(far.id));
      assert.equal(result.scene.tags[0].x,1175);assert.equal(result.scene.tags[0].y,725);
    }
  }finally{
    preview?.destroy();Object.assign(globalThis,saved);if(app)await app.close();assert(directory.startsWith(root));await fs.rm(directory,{recursive:true,force:true});
  }
});

test('Cloudflare hibernation restores authenticated per-player views from socket attachments',async()=>{
  const storage=new MemoryStore(),service=(await import('../tabletop/server/room-service.mjs')).RoomService;
  const initial=new service(storage),created=await initial.create('0123456789abcdef','Dormant table','DM'),guestKey='e'.repeat(64);
  const guest=await initial.join(guestKey,'Player'),messages=[];
  const ws={deserializeAttachment:()=>({key:guestKey,actorId:guest.self.id}),send:text=>messages.push(JSON.parse(text)),close:()=>{}};
  const fresh=new TabletopRoom({storage,getWebSockets:()=>[ws]},{});
  await fresh.broadcast();
  assert.equal(messages[0].view.self.role,'player');
  assert(messages[0].view.scene.tokens.every(t=>!t.hidden));
  assert(!JSON.stringify(messages).includes(created.key));
});

test('Cloudflare preview serves browser assets without exposing server endpoints',async()=>{
  const seen=[];
  const response=await worker.fetch(new Request('https://prototype.test/tabletop/'),{ASSETS:{fetch:request=>{seen.push(new URL(request.url).pathname);return new Response('preview html');}}});
  assert.equal(await response.text(),'preview html');assert.deepEqual(seen,['/tabletop/']);
});

test('incremental subscribers get small private updates, presence only and command acknowledgements',async()=>{
  await fs.mkdir(root,{recursive:true});
  const directory=await fs.mkdtemp(path.join(root,'tabletop-sync-'));
  const app=await createLocalServer({port:0,dataDir:directory,WebSocketServer:socketServer()});
  const sockets=[];
  try{
    const {view,key}=await (await api(app.url,'/api/rooms',{body:{name:'Sync',ownerName:'DM'}})).json();
    const id=view.id,url=app.url+'/api/rooms/'+id,guest='a'.repeat(64);
    await api(app.url,'/api/rooms/'+id+'/join',{body:{name:'Scout',key:guest}});
    const a=await connect(app.url,id,key,true);sockets.push(a.ws);
    const b=await connect(app.url,id,guest,true);sockets.push(b.ws);
    assert.equal(a.messages[0].updates,true);
    const first=a.messages[0].view;
    const presence=await a.until(m=>m.type==='presence');
    assert.equal(presence.view,undefined);assert.equal(presence.online.length,2);
    const post=async body=>{
      const response=await fetch(url+'/command',{method:'POST',headers:{Authorization:'Bearer '+key,Accept:'application/vnd.odnd.ack+json'},body:JSON.stringify(body)});
      assert.equal(response.status,200);return response.json();
    };
    const ack=await post({type:'chat.send',text:'Roll initiative'});
    assert.deepEqual(ack,{id,revision:first.revision+1});
    const frame=await a.until(m=>m.type==='delta' && m.revision===ack.revision);
    assert.equal(frame.base,first.revision);assert.equal(frame.view,undefined);
    assert.ok(JSON.stringify(frame).length<JSON.stringify(first).length/3);
    const {applyDelta}=await import('../tabletop/web/view-sync.mjs');
    const changed=applyDelta(first,frame);
    assert.equal(changed.scene,first.scene);assert.equal(changed.log.at(-1).text,'Roll initiative');
    assert.deepEqual(changed,await (await api(app.url,'/api/rooms/'+id+'/view',{key})).json());
    const hidden=await post({type:'token.add',token:{name:'Secret target',kind:'npc',hidden:true,x:125,y:525}});
    const message=await b.until(m=>m.revision===hidden.revision);
    assert.doesNotMatch(JSON.stringify(message),/Secret target/);
    const prior=applyDelta(b.messages[0].view,await b.until(m=>m.revision===ack.revision));
    assert.deepEqual(applyDelta(prior,message),await (await api(app.url,'/api/rooms/'+id+'/view',{key:guest})).json());
  }finally{for(const socket of sockets)socket.close();await app.close();await fs.rm(directory,{recursive:true,force:true});}
});

test('worker includes a simultaneous presence change with the delta and restores a full baseline on wake',async()=>{
  const sockets=[],ctx={storage:new MemoryStore(),getWebSockets:()=>sockets};
  const worker=new TabletopRoom(ctx,{});
  function peer(key,actorId){
    const frames=[];
    sockets.push({readyState:1,deserializeAttachment:()=>({key,actorId,updates:true}),send:m=>frames.push(JSON.parse(m))});
    return frames;
  }
  const gm=await worker.service.create('0123456789abcdef','Party','GM');
  const first=peer(gm.key,'dm');
  await worker.broadcast();
  const key='e'.repeat(64),player=await worker.service.join(key,'Knight');
  const second=peer(key,player.self.id);
  await worker.broadcast();
  assert.equal(first[1].type,'delta');
  assert.deepEqual(first[1].online,['dm',player.self.id]);
  assert.equal(second[0].view.self.id,player.self.id);
  await worker.service.command(key,{type:'chat.send',text:'Hi'},{ack:true});
  await worker.broadcast();
  assert.equal(first[2].online,undefined,'Unchanged presence needs no extra bytes');
  assert.equal(second[1].type,'delta');
  await new TabletopRoom(ctx,{}).broadcast();
  assert.equal(first[3].type,'state');
  assert.deepEqual(second[2].view,JSON.parse(JSON.stringify(await worker.service.view(key))));
});
