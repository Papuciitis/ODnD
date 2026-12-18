import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

async function fixture(){
  const storage=new MemoryStore(),service=new RoomService(storage);
  const dm=await service.create('0123456789abcdef','Controlled exploration','GM'),guestKey='a'.repeat(64);
  await service.join(guestKey,'Scout');return {storage,service,key:dm.key,guestKey};
}
const toggle=(h,enabled)=>h.service.command(h.key,{type:'fog.remember-terrain',enabled});

test('new scenes remember terrain by default with unique opaque reset identities while missing legacy fields stay stable',async()=>{
  const h=await fixture(),other=await fixture(),scene=(await h.service.read()).scene;
  assert.equal(scene.rememberTerrain,true);assert.match(scene.explorationId,/^[a-f0-9-]{36}$/i);
  assert.notEqual(scene.explorationId,(await other.service.read()).scene.explorationId);
  const raw=await h.storage.get('room');delete raw.scene.rememberTerrain;delete raw.scene.explorationId;await h.storage.put('room',raw);
  const reopened=new RoomService(h.storage),first=await reopened.read(),second=await reopened.read();
  assert.equal(first.scene.rememberTerrain,true);assert.equal(first.scene.explorationId,'initial');assert.equal(second.scene.explorationId,'initial');
  assert.deepEqual(await h.storage.get('room'),raw,'Ordinary legacy reads do not persist a fresh reset or erase local exploration.');
});

test('GM remembering toggles only the preference without resetting identity, manual fog, current sight or whole-map reveal',async()=>{
  const h=await fixture();await h.service.command(h.key,{type:'scene.ambient',ambient:'darkness'});await h.service.command(h.key,{type:'fog.reveal-map',enabled:true});
  const before=await h.service.read(),vision=(await h.service.view(h.guestKey)).scene.vision;
  await toggle(h,false);const disabled=await h.service.read();assert.equal(disabled.scene.rememberTerrain,false);
  assert.deepEqual({...disabled.scene,rememberTerrain:before.scene.rememberTerrain},before.scene);
  assert.deepEqual((await h.service.view(h.guestKey)).scene.vision,vision);
  await toggle(h,true);assert.deepEqual((await h.service.read()).scene,before.scene);
});

test('only the GM can toggle or reset exploration and malformed requests leave durable state unchanged',async()=>{
  const h=await fixture(),before=await h.storage.get('room');
  for(const command of [{type:'fog.remember-terrain',enabled:false},{type:'fog.reset-exploration'}])await assert.rejects(h.service.command(h.guestKey,command),{status:403});
  for(const enabled of [undefined,null,0,1,'true',[],{}])await assert.rejects(toggle(h,enabled),{status:400});
  for(const command of [{type:'fog.remember-terrain',enabled:true,explorationId:'forged'},{type:'fog.reset-exploration',explorationId:'forged'}])await assert.rejects(h.service.command(h.key,command),{status:400});
  assert.deepEqual(await h.storage.get('room'),before);
});

test('an exploration reset changes only its opaque identity and existing request replay applies it once',async()=>{
  const h=await fixture();await toggle(h,false);const before=await h.service.read();
  await h.service.command(h.key,{type:'fog.reset-exploration',requestId:'reset-once'});const reset=await h.service.read();
  assert.notEqual(reset.scene.explorationId,before.scene.explorationId);assert.match(reset.scene.explorationId,/^[a-f0-9-]{36}$/i);
  assert.deepEqual({...reset.scene,explorationId:before.scene.explorationId},before.scene);
  await h.service.command(h.key,{type:'fog.reset-exploration',requestId:'reset-once'});assert.deepEqual(await h.service.read(),reset);
  await h.service.command(h.key,{type:'fog.reset-exploration'});assert.notEqual((await h.service.read()).scene.explorationId,reset.scene.explorationId);
});

test('sample backup imports ignore supplied reset identities, retain a valid preference, and strictly reject malformed preferences',async()=>{
  const h=await fixture();await toggle(h,false);const backup=await h.service.exportCampaign(h.key),original=(await h.service.read()).scene.explorationId;
  assert.equal(backup.mapDataUrl,null);
  const restored=await h.service.importCampaign(h.key,{...backup,scene:{...backup.scene,explorationId:'caller-supplied'}});
  assert.equal(restored.scene.rememberTerrain,false);assert.notEqual(restored.scene.explorationId,original);assert.notEqual(restored.scene.explorationId,'caller-supplied');assert.match(restored.scene.explorationId,/^[a-f0-9-]{36}$/i);
  const again=await h.service.importCampaign(h.key,{...backup,scene:{...backup.scene,explorationId:{ignored:true}}});assert.notEqual(again.scene.explorationId,restored.scene.explorationId);
  const before=await h.storage.get('room');for(const rememberTerrain of [null,1,'true',[],{}]){
    await assert.rejects(h.service.importCampaign(h.key,{...backup,scene:{...backup.scene,rememberTerrain}}),{status:400});assert.deepEqual(await h.storage.get('room'),before);
  }
  const missing=structuredClone(backup);delete missing.scene.rememberTerrain;delete missing.scene.explorationId;
  const defaults=await h.service.importCampaign(h.key,missing);assert.equal(defaults.scene.rememberTerrain,true);assert.match(defaults.scene.explorationId,/^[a-f0-9-]{36}$/i);
});

test('each map upload obtains a new exploration identity without re-enabling a disabled preference',async()=>{
  const h=await fixture();await toggle(h,false);let previous=(await h.service.read()).scene.explorationId;
  for(let i=0;i<2;i++){
    const view=await h.service.uploadMap(h.key,{dataUrl:'data:image/png;base64,YQ==',width:800,height:600});assert.notEqual(view.scene.explorationId,previous);assert.equal(view.scene.rememberTerrain,false);previous=view.scene.explorationId;
  }
});

test('actual GM controls confirm clearing and send only preference/reset commands with device-scoped guidance',async()=>{
  const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8'),nodes=new Map(),commands=[],confirmations=[];let accepted=false;
  const $=id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);};
  vm.runInNewContext(source.slice(source.indexOf("$('apply-grid').onclick="),source.indexOf("$('start-combat').onclick=")),{$,command:value=>commands.push(JSON.parse(JSON.stringify(value))),confirm:message=>{confirmations.push(message);return accepted;}});
  assert.equal(typeof $('remember-terrain').onchange,'function');assert.equal(typeof $('clear-exploration').onclick,'function');
  $('remember-terrain').checked=false;$('remember-terrain').onchange();$('remember-terrain').checked=true;$('remember-terrain').onchange();
  $('clear-exploration').onclick();assert.equal(commands.length,2,'Cancel must not submit or clear anything.');accepted=true;$('clear-exploration').onclick();
  assert.deepEqual(commands,[{type:'fog.remember-terrain',enabled:false},{type:'fog.remember-terrain',enabled:true},{type:'fog.reset-exploration'}]);assert.equal(confirmations.length,2);
  const html=await fs.readFile(new URL('../tabletop/web/index.html',import.meta.url),'utf8');
  assert.match(html,/id="remember-terrain"/);assert.match(html,/id="clear-exploration"[^>]*>Clear exploration</);assert.match(html,/each player.{0,30}device/);assert.match(html,/Unseen terrain stays black/);assert.match(html,/dim/);
});

test('actual player hint explains explored dim terrain without replacing reveal/no-observer restrictions',async()=>{
  const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8'),line=source.split('\n').find(line=>line.includes("$('board-hint').textContent="));
  const next={self:{id:'A',role:'player'},scene:{rememberTerrain:true,tokens:[{ownerId:'A'}],vision:{observers:[{}],senses:[]}}},node={};
  const render=()=>{vm.runInNewContext(line,{next,$:()=>node});return node.textContent;};
  assert.match(render(),/dim.*(?:visited|explored)|(?:visited|explored).*dim/i);assert.match(render(),/unseen.*black/i);
  next.scene.rememberTerrain=false;assert.doesNotMatch(render(),/dim.*(?:visited|explored)|(?:visited|explored).*dim/i);
  next.scene.rememberTerrain=true;next.scene.tokens=[];assert.match(render(),/assign.*token/);
  next.scene.revealMap=true;assert.match(render(),/Whole map revealed/);
});

test('actual connection status disables remembering and clearing until the table reconnects',async()=>{
  const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8'),nodes=new Map();
  const $=id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);};
  const scope={$,connected:true,board:{enabled:true},view:null,serverMode:'local',tokenTools:null,slates:null,saveStatus(){}};vm.createContext(scope);
  vm.runInContext(source.slice(source.indexOf('function status(state)'),source.indexOf('const client=new GameClient')),scope);
  scope.status('offline');assert.equal($('remember-terrain').disabled,true);assert.equal($('clear-exploration').disabled,true);
  scope.status('ready');assert.equal($('remember-terrain').disabled,false);assert.equal($('clear-exploration').disabled,false);
});
