import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryStore,RoomService} from '../tabletop/server/room-service.mjs';
import {roomRequest} from '../tabletop/server/protocol.mjs';

const image='data:image/png;base64,YQ==';
const card={image,kicker:'The northern road',title:'A traveller at dusk',position:68};
const guest='a'.repeat(64);

async function fixture(){
  const storage=new MemoryStore();
  const service=new RoomService(storage);
  const {key,view}=await service.create('0123456789abcdef','Lantern','Keeper');
  await service.join(guest,'Guide');
  const post=(artwork,expectedId=null,actor=key)=>roomRequest(service,new Request('https://example.test/artwork',{
    method:'POST',headers:{Authorization:'Bearer '+actor},body:JSON.stringify({artwork,expectedId})
  }),'artwork');
  return {service,storage,key,view,post};
}
test('only the GM can publish artwork and all players see the same crop without receiving image bytes on every update',async()=>{
  const {service,storage,key,post}=await fixture();
  const before=await service.read();
  assert.equal((await post(card,null,guest)).status,403);
  const reply=await post(card);
  assert.equal(reply.status,200);
  const {artwork}=await reply.json();
  const player=await service.view(guest);
  assert.deepEqual(player.artwork,artwork);
  assert.equal(artwork.title,card.title);
  assert.equal(artwork.position,68);
  assert.equal(artwork.custom,true);
  assert.equal(JSON.stringify(player).includes(image),false);
  assert.equal(await service.mapAsset(guest,artwork.id),image);
  assert.deepEqual((await service.read()).scene,before.scene);
  const get=storage.get.bind(storage),reads=[];
  storage.get=async k=>{reads.push(k);return get(k);};
  await service.command(guest,{type:'chat.send',text:'Hi'});
  assert.equal(reads.includes('asset:'+artwork.id),false);
  assert.equal((await post(card)).status,409);
  assert.equal((await post(null,artwork.id)).status,200);
  assert.equal((await service.view(key)).artwork,undefined);
  await assert.rejects(service.mapAsset(guest,artwork.id),{status:404});
  assert.equal(await get('asset:'+artwork.id),undefined);
});

test('illustration and optional captions survive restart, campaign backup and restore, including text-only customisation',async()=>{
  const {service,storage,key,post}=await fixture();
  assert.equal((await post(card)).status,200);
  const backup=await new RoomService(storage).exportCampaign(key);
  assert.deepEqual(backup.artwork,card);
  const id=(await service.view(guest)).artwork.id;
  const text={...card,image:null,kicker:'',title:''};
  assert.equal((await post(text,id)).status,200);
  assert.deepEqual((await service.exportCampaign(key)).artwork,text);
  const view=await service.importCampaign(key,backup);
  assert.notEqual(view.artwork.id,id);
  assert.equal(await service.mapAsset(guest,view.artwork.id),image);
  delete backup.artwork;
  const older=await service.importCampaign(key,backup);
  assert.equal(older.artwork,undefined);
  await assert.rejects(service.mapAsset(guest,view.artwork.id),{status:404});
});

test('invalid images, long captions, failed writes and malformed restores leave the previous cover available',async()=>{
  const {service,storage,key,post}=await fixture();
  assert.equal((await post(card)).status,200);
  const previous=await service.view(guest);
  const before=[...storage.values];
  const id=previous.artwork.id;
  for(const change of [{position:101},{position:-1},{title:'x'.repeat(81)},{kicker:'x'.repeat(41)},{image:'https://example.org/a.png'}]){
    assert.equal((await post({...card,...change},id)).status,400);
  }
  const backup=await service.exportCampaign(key);
  backup.artwork.image='data:text/plain;base64,YQ==';
  await assert.rejects(service.importCampaign(key,backup));
  const put=storage.put.bind(storage);
  storage.put=async(k,v)=>{if(k==='room')throw Error('failed write');return put(k,v);};
  assert.equal((await post({...card,title:'Replacement'},id)).status,500);
  assert.deepEqual([...storage.values],before);
  assert.equal(await service.mapAsset(guest,id),image);
});
