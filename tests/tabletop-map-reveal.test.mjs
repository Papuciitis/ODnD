import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

async function fixture(){
  const storage=new MemoryStore(),service=new RoomService(storage);
  const dm=await service.create('0123456789abcdef','Controlled map reveal','GM'),guestKey='a'.repeat(64);
  const guest=await service.join(guestKey,'Scout');
  return {storage,service,key:dm.key,guestKey,own:guest.scene.tokens.find(token=>token.ownerId===guest.self.id)};
}
const reveal=(h,enabled)=>h.service.command(h.key,{type:'fog.reveal-map',enabled});

test('whole-map reveal is a reversible terrain setting without changing individual entity sight or placement authority',async()=>{
  const h=await fixture();
  await h.service.command(h.key,{type:'scene.ambient',ambient:'darkness'});
  await h.service.command(h.key,{type:'fog.all',reveal:false});
  const before=await h.service.view(h.guestKey),raw=await h.service.read();
  assert.equal(raw.scene.revealMap,false);
  await reveal(h,true);
  const shown=await h.service.view(h.guestKey);
  assert.equal(shown.scene.revealMap,true);
  assert.deepEqual(shown.scene.fog,before.scene.fog);
  assert.deepEqual(shown.scene.vision,before.scene.vision);
  assert.deepEqual(shown.scene.tokens,before.scene.tokens);
  assert.equal(shown.scene.ambient,'darkness');
  await assert.rejects(h.service.command(h.guestKey,{type:'tag.add',x:1200,y:500,kind:'interest',label:'Not sight'}),{status:403});
  await assert.rejects(h.service.command(h.guestKey,{type:'map.ping',x:1200,y:500}),{status:403});
  await h.service.command(h.key,{type:'token.delete',id:h.own.id});
  assert.equal((await h.service.view(h.guestKey)).scene.revealMap,true,'Terrain remains revealed without an observer.');
  await reveal(h,false);
  const restored=await h.service.read();
  assert.equal(restored.scene.revealMap,false);
  assert.deepEqual(restored.scene.fog,raw.scene.fog);
  assert.equal(restored.scene.ambient,raw.scene.ambient);
});

test('legacy reveal-all squares remains separate and reveal mode does not bypass movement walls',async()=>{
  const h=await fixture();
  await h.service.command(h.key,{type:'fog.all',reveal:true});
  assert.equal((await h.service.read()).scene.revealMap,false);
  await h.service.command(h.key,{type:'walls.add',segments:[{a:{x:250,y:0},b:{x:250,y:1000}}]});
  await reveal(h,true);
  const before=await h.storage.get('room');
  await assert.rejects(h.service.command(h.guestKey,{type:'token.move',id:h.own.id,x:325,y:525}),/wall/i);
  assert.deepEqual(await h.storage.get('room'),before);
});

test('whole-map reveal is GM-only and rejects malformed values without saving',async()=>{
  const h=await fixture(),before=await h.storage.get('room');
  await assert.rejects(h.service.command(h.guestKey,{type:'fog.reveal-map',enabled:true}),{status:403});
  for(const enabled of [undefined,null,0,1,'true',[],{}])await assert.rejects(reveal(h,enabled),{status:400});
  assert.deepEqual(await h.storage.get('room'),before);
});

test('backups preserve a valid reveal setting, reject malformed settings, and map replacement clears it',async()=>{
  const h=await fixture();await reveal(h,true);
  const backup=await h.service.exportCampaign(h.key),before=await h.storage.get('room');
  for(const revealMap of [null,1,'true',[],{}]){
    await assert.rejects(h.service.importCampaign(h.key,{...backup,scene:{...backup.scene,revealMap}}),{status:400});
    assert.deepEqual(await h.storage.get('room'),before);
  }
  assert.equal((await h.service.importCampaign(h.key,backup)).scene.revealMap,true);
  const withoutSetting=structuredClone(backup);delete withoutSetting.scene.revealMap;
  assert.equal((await h.service.importCampaign(h.key,withoutSetting)).scene.revealMap,false);
  await reveal(h,true);
  const replaced=await h.service.uploadMap(h.key,{dataUrl:'data:image/png;base64,YQ==',width:800,height:600});
  assert.equal(replaced.scene.revealMap,false);
  assert.equal((await h.service.read()).scene.revealMap,false);
});

test('actual fog controls keep existing selectors and send independent reversible whole-map commands',async()=>{
  const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8'),nodes=new Map(),commands=[];
  const $=id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);};
  vm.runInNewContext(source.slice(source.indexOf("$('apply-grid').onclick="),source.indexOf("$('start-combat').onclick=")),{$,command:input=>commands.push(JSON.parse(JSON.stringify(input)))});
  assert.equal(typeof $('reveal-map').onchange,'function');
  $('reveal-map').checked=true;$('reveal-map').onchange();
  $('reveal-map').checked=false;$('reveal-map').onchange();
  $('reveal-all').onclick();$('conceal-all').onclick();
  assert.deepEqual(commands,[{type:'fog.reveal-map',enabled:true},{type:'fog.reveal-map',enabled:false},{type:'fog.all',reveal:true},{type:'fog.all',reveal:false}]);
  const html=await fs.readFile(new URL('../tabletop/web/index.html',import.meta.url),'utf8');
  assert.match(html,/id="reveal-map"[^>]*aria-describedby="reveal-map-note"/);
  assert.match(html,/Reveal whole map to everyone/);
  assert.match(html,/Turning this off restores/);
  for(const id of ['fog-enabled','reveal-all','conceal-all'])assert.ok(html.includes('id="'+id+'"'));
});
