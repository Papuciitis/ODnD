import {VERSION,LIMITS,RoomError,copy,uid,secret,label,whole,hashKey,initialScene,
  project,requireDM,applyCommand,validateImage,importedScene,addLog,tokenFrom,Adventure,spatialDefaults,advanceSpatialRevision} from '../shared/state.mjs';
import {campaignBackupJSON} from '../web/campaign-backup.mjs';
import {blockingWalls,createSpatialIndex} from '../web/spatial-geometry.mjs';
import {createVisibilityCache} from '../web/spatial-visibility.mjs';

const explorationKey=(epoch,actor)=>`exploration:${epoch}:${actor}`;
const explorationEpoch=room=>room.scene.explorationId ?? 'initial';
const explorationPlayers=room=>room.players.map(player=>player.id).filter(id=>Object.values(room.auth.guests).some(guest=>guest.id===id));
function explorationShape(scene){
  const width=whole(scene.width,100,4096,'Map width'),height=whole(scene.height,100,4096,'Map height'),scale=Math.min(1,512/Math.max(width,height));
  const bits=Math.ceil(width*scale)*Math.ceil(height*scale),bytes=Math.ceil(bits/8);return {bits,bytes,encoded:Math.ceil(bytes/3)*4};
}
function explorationBinary(value,max){
  if(typeof value!=='string' || value.length>Math.ceil(max/3)*4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))throw new RoomError('Choose a valid packed exploration mask.');
  let binary;try{binary=atob(value);}catch{throw new RoomError('Choose a valid packed exploration mask.');}
  if(binary.length>max || btoa(binary)!==value)throw new RoomError('Choose a canonical packed exploration mask.');return binary;
}
function explorationPadding(binary,shape){
  if(binary.length!==shape.bytes || shape.bits%8 && binary.charCodeAt(binary.length-1) & ~((1<<(shape.bits%8))-1))throw new RoomError('Exploration mask dimensions do not match this map.');
  return binary;
}
function explorationMask(value,shape){return explorationPadding(explorationBinary(value,shape.bytes),shape);}
function explorationRuns(value,shape){
  const binary=explorationBinary(value,shape.bytes+4),bytes=new Uint8Array(shape.bytes);let offset=0,end=0;
  if(!binary.length)throw new RoomError('Choose a nonempty exploration update.');
  while(offset<binary.length){
    if(offset+4>binary.length)throw new RoomError('Incomplete exploration byte run.');
    const start=binary.charCodeAt(offset)|(binary.charCodeAt(offset+1)<<8),length=binary.charCodeAt(offset+2)|(binary.charCodeAt(offset+3)<<8);offset+=4;
    if(!length || start<end || start+length>shape.bytes || offset+length>binary.length)throw new RoomError('Invalid exploration byte run.');
    for(let i=0;i<length;i++)bytes[start+i]=binary.charCodeAt(offset+i);offset+=length;end=start+length;
  }
  return explorationPadding(String.fromCharCode(...bytes),shape);
}
function explorationRows(value,scene){
  if(value===undefined)return {};
  if(!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).length>LIMITS.players)throw new RoomError('Exploration backup must contain at most 12 player masks.');
  const shape=explorationShape(scene),rows={};
  for(const [id,mask] of Object.entries(value)){
    if(!/^[a-z0-9-]{1,80}$/i.test(id))throw new RoomError('Invalid exploration player ID.');
    if(mask!=='')explorationMask(mask,shape);rows[id]=mask;
  }return rows;
}

export class MemoryStore {
  constructor() { this.values=new Map(); }
  async get(key) { return copy(this.values.get(key)); }
  async put(key,value) { this.values.set(key,copy(value)); }
  async delete(key) { this.values.delete(key); }
  async deleteAll() { this.values.clear(); }
}

// Every adapter shares this service. Queue mutations so reads, validation and
// persistence form one ordered operation even when several players act together.
export class RoomService {
  constructor(storage) { this.storage=storage; this.tail=Promise.resolve(); }
  project(room,actor) {
    if(actor.role!=='dm')this.visibilityCache ??= createVisibilityCache();
    return project(room,actor,{spatialIndex:scene=>this.spatialIndex(scene),visibilityCache:this.visibilityCache});
  }
  spatialIndex(scene) {
    const walls=blockingWalls(scene);
    const key=JSON.stringify([scene.mapAsset,scene.width,scene.height,scene.gridSize,scene.distancePerSquare,scene.distanceUnit,scene.spatialRevision,walls]);
    if(this.geometry?.key!==key)this.geometry={key,index:createSpatialIndex({walls,bounds:scene,revision:scene.spatialRevision})};
    return this.geometry.index;
  }
  run(fn) {
    const next=this.tail.then(fn);
    this.tail=next.catch(()=>{});
    return next;
  }
  async read() {
    const room=await this.storage.get('room');
    if (!room) throw new RoomError('Game not found. Check the invitation link.',404);
    room.scene.gridOpacity ??= .6;
    room.scene.distancePerSquare ??= 5;
    room.scene.distanceUnit ??= 'ft';
    room.scene.templates ??= [];
    room.scene.notes ??= [];
    spatialDefaults(room.scene);
    Adventure.sceneDefaults(room.scene);
    room.scene.tokens=room.scene.tokens.map(token=>tokenFrom(token,room.scene));
    return room;
  }
  async actor(room,key) {
    const hash=await hashKey(room.id,key);
    if (hash===room.auth.ownerHash) return {id:'dm',name:room.auth.ownerName,role:'dm'};
    const guest=room.auth.guests[hash];
    if (!guest) throw new RoomError('Join this game to get access.',401);
    return {...guest,role:'player'};
  }
  async save(room) {
    // Reject a growing campaign before committing a state that cannot be restored.
    this.validateBackup(await this.campaignBackup(room),room);
    room.revision++;
    room.savedAt=new Date().toISOString();
    await this.storage.put('room',room);
  }
  async campaignBackup(room) {
    const mapDataUrl=room.scene.mapAsset==='sample' ? null : await this.storage.get(`asset:${room.scene.mapAsset}`);
    return {format:'vara-tabletop',version:VERSION,exportedAt:new Date().toISOString(),name:room.name,
      scene:this.backupScene(room),mapDataUrl};
  }
  reserveExploration(backup,room){
    const ids=explorationPlayers(room),shape=explorationShape(backup.scene);
    const maximum=2+ids.reduce((sum,id)=>sum+JSON.stringify(id).length+3+shape.encoded,0)+Math.max(0,ids.length-1);
    const present=Object.hasOwn(backup,'exploration'),current=present?new TextEncoder().encode(JSON.stringify(backup.exploration)).byteLength:0;
    const reserve=ids.length?Math.max(0,maximum-current+(present?0:'"exploration":'.length+1)):0;
    campaignBackupJSON(backup,reserve);
  }
  backupScene(room) {
    const scene=this.project(room,{id:'dm',role:'dm'}).scene;delete scene.vision;return scene;
  }
  validateBackup(backup,room) {
    try {
      const exploration=explorationRows(backup.exploration,backup.scene);
      this.reserveExploration(backup,room);
      // Private player snapshots become unowned default-stat tokens on restore.
      // Reserve that normalized size without changing the exported private view.
      const scene=importedScene(copy(backup.scene));
      if(backup.mapDataUrl)scene.mapAsset='00000000-0000-0000-0000-000000000000';
      const restored={...backup,scene:this.backupScene({...room,scene})};this.reserveExploration(restored,room);
      return exploration;
    }catch(error){throw new RoomError(error.message);}
  }
  create(id,name,ownerName) {
    return this.run(async()=>{
      if (await this.storage.get('room')) throw new RoomError('This game already exists.',409);
      const key=secret();
      const room={version:VERSION,id,name:label(name,'Untitled game'),revision:0,savedAt:new Date().toISOString(),
        auth:{ownerHash:await hashKey(id,key),ownerName:label(ownerName,'DM',32),guests:{}},
        players:[],scene:Adventure.sceneDefaults(initialScene()),log:[],recent:[]};
      room.scene.name=room.name;
      addLog(room,{kind:'system',text:'The table is ready. Invite your party.'});
      await this.storage.put('room',room);
      return {key,view:this.project(room,{id:'dm',name:room.auth.ownerName,role:'dm'})};
    });
  }
  join(key,name) {
    return this.run(async()=>{
      const room=await this.read(),hash=await hashKey(room.id,key);
      if (hash===room.auth.ownerHash) return this.project(room,await this.actor(room,key));
      let guest=room.auth.guests[hash];
      if (!guest) {
        if (room.players.length>=LIMITS.players) throw new RoomError('A table supports up to 12 players.',409);
        if (room.scene.tokens.length>=LIMITS.tokens) throw new RoomError('This scene is full. Ask the DM to remove a token.',409);
        guest={id:uid(),name:label(name,'Adventurer',32)};
        room.auth.guests[hash]=guest;
        room.players.push(copy(guest));
        const y=Math.min(room.scene.height-25,525+(room.players.length-1)%4*50);
        const x=Math.min(room.scene.width-25,225+Math.floor((room.players.length-1)/4)*50);
        room.scene.tokens.push(tokenFrom({name:guest.name,kind:'hero',color:'#33838d',x,y,ownerId:guest.id},room.scene));
        addLog(room,{kind:'system',text:`${guest.name} joined the table.`});
        await this.save(room);
      }
      return this.project(room,{...guest,role:'player'});
    });
  }
  view(key) { return this.run(async()=>{const room=await this.read();return this.project(room,await this.actor(room,key));}); }
  async explorationContext(key){
    // This private endpoint deliberately skips scene normalization/projection.
    const room=await this.storage.get('room');if(!room)throw new RoomError('Game not found. Check the invitation link.',404);
    const actor=await this.actor(room,key);if(actor.role!=='player' || !room.players.some(player=>player.id===actor.id))throw new RoomError('Exploration belongs to the authenticated player.',403);
    if(room.scene.rememberTerrain===false)throw new RoomError('Remembered terrain is disabled for this map.',409);
    return {room,actor,epoch:explorationEpoch(room),shape:explorationShape(room.scene)};
  }
  getExploration(key){
    return this.run(async()=>{const {actor,epoch}=await this.explorationContext(key);return {explorationId:epoch,mask:await this.storage.get(explorationKey(epoch,actor.id)) || ''};});
  }
  updateExploration(key,input){
    return this.run(async()=>{
      const {actor,epoch,shape}=await this.explorationContext(key);
      if(!input || typeof input!=='object' || Array.isArray(input) || Object.keys(input).some(field=>!['explorationId','mask','runs'].includes(field)) || typeof input.explorationId!=='string' || !/^[a-z0-9-]{1,80}$/i.test(input.explorationId) || Object.hasOwn(input,'mask')===Object.hasOwn(input,'runs'))throw new RoomError('Choose one packed exploration update.');
      if(input.explorationId!==epoch)throw new RoomError('Exploration was reset. Refresh this map first.',409);
      const added=Object.hasOwn(input,'mask')?explorationMask(input.mask,shape):explorationRuns(input.runs,shape),storeKey=explorationKey(epoch,actor.id),saved=await this.storage.get(storeKey),previous=saved?explorationMask(saved,shape):'';
      const bytes=new Uint8Array(shape.bytes);let changed=false;
      for(let i=0;i<shape.bytes;i++){const old=previous?previous.charCodeAt(i):0;bytes[i]=old|added.charCodeAt(i);changed ||= bytes[i]!==old;}
      if(changed)await this.storage.put(storeKey,btoa(String.fromCharCode(...bytes)));
      return {explorationId:epoch};
    });
  }
  async clearExploration(epoch,players){
    // Called after the new map or player list is committed. Old keys are
    // unreachable and a cleanup failure must not suppress the room update.
    for(const id of players){
      try{await this.storage.delete(explorationKey(epoch,id));}
      catch{console.warn('Could not remove an obsolete exploration mask.');}
    }
  }
  deleteCampaign(key) {
    return this.run(async()=>{
      const room=await this.read();requireDM(await this.actor(room,key));
      await this.storage.deleteAll();
      return {deleted:true};
    });
  }
  command(key,command) {
    return this.run(async()=>{
      const room=await this.read(), actor=await this.actor(room,key);
      const previousEpoch=explorationEpoch(room),previousPlayers=explorationPlayers(room);
      const requestId=command?.requestId;
      if (requestId!==undefined && (typeof requestId!=='string' || !/^[a-z0-9-]{6,64}$/i.test(requestId))) throw new RoomError('Invalid action ID.');
      if (requestId && room.recent.some(r=>r.id===requestId && r.actor===actor.id)) return this.project(room,actor);
      if(actor.role!=='dm')this.visibilityCache ??= createVisibilityCache();
      applyCommand(room,actor,command,{spatialIndex:scene=>this.spatialIndex(scene),visibilityCache:this.visibilityCache});
      if (requestId) room.recent=[...room.recent,{id:requestId,actor:actor.id}].slice(-80);
      await this.save(room);
      if(explorationEpoch(room)!==previousEpoch)await this.clearExploration(previousEpoch,previousPlayers);
      else if(command.type==='player.remove')await this.clearExploration(previousEpoch,[command.id]);
      return this.project(room,actor);
    });
  }
  uploadMap(key,input) {
    return this.run(async()=>{
      const room=await this.read(),actor=await this.actor(room,key);
      const previousEpoch=explorationEpoch(room),previousPlayers=explorationPlayers(room);
      requireDM(actor);
      validateImage(input?.dataUrl);
      const width=whole(input.width,100,4096,'Map width'),height=whole(input.height,100,4096,'Map height');
      const assetId=uid(),oldAsset=room.scene.mapAsset;
      await this.storage.put(`asset:${assetId}`,input.dataUrl);
      room.scene.mapAsset=assetId;
      room.scene.width=width;room.scene.height=height;room.scene.fog.revealed=[];
      room.scene.revealMap=false;
      room.scene.explorationId=uid();
      room.scene.walls=[];room.scene.doors=[];room.scene.lights=[];advanceSpatialRevision(room.scene);
      room.scene.templates=[];
      room.scene.traps=[];room.scene.pings=[];room.scene.tags=[];room.scene.events=room.scene.events.filter(event=>event.status!=='pending');
      for(const token of room.scene.tokens){token.pendingMove=null;token.motion=null;token.positionFree=false;}
      if(Math.ceil(width/room.scene.gridSize)*Math.ceil(height/room.scene.gridSize)>LIMITS.cells)room.scene.gridSize=50;
      for (const t of room.scene.tokens) {
        t.x=Math.min(t.x,width-25);t.y=Math.min(t.y,height-25);
        if(t.size<1)Object.assign(t,tokenFrom(t,room.scene));
      }
      addLog(room,{kind:'system',text:'The DM changed the map. Areas are concealed until revealed.'});
      try {await this.save(room);}catch(error){await this.storage.delete(`asset:${assetId}`);throw error;}
      await this.clearExploration(previousEpoch,previousPlayers);
      if (oldAsset!=='sample') await this.storage.delete(`asset:${oldAsset}`);
      return this.project(room,actor);
    });
  }
  mapAsset(key,id) {
    return this.run(async()=>{
      const room=await this.read();await this.actor(room,key);
      if (id!==room.scene.mapAsset) throw new RoomError('Map not found.',404);
      const data=await this.storage.get(`asset:${id}`);
      if (!data) throw new RoomError('Map not found.',404);
      return data;
    });
  }
  exportCampaign(key) {
    return this.run(async()=>{
      const room=await this.read();requireDM(await this.actor(room,key));
      const backup=await this.campaignBackup(room),ids=explorationPlayers(room);
      if(ids.length)backup.exploration={};
      for(const id of ids){const mask=await this.storage.get(explorationKey(explorationEpoch(room),id));if(mask)backup.exploration[id]=mask;}
      this.validateBackup(backup,room);return backup;
    });
  }
  importCampaign(key,backup) {
    return this.run(async()=>{
      const room=await this.read(),actor=await this.actor(room,key);requireDM(actor);
      if (!backup || backup.format!=='vara-tabletop' || backup.version!==VERSION) throw new RoomError('Choose a version 1 ODnD tabletop campaign backup.');
      const exploration=this.validateBackup(backup,room),previousEpoch=explorationEpoch(room),previousPlayers=explorationPlayers(room);
      const scene=importedScene(backup.scene);
      scene.spatialRevision=room.scene.spatialRevision;advanceSpatialRevision(scene);
      if (backup.mapDataUrl) validateImage(backup.mapDataUrl);
      const oldAsset=room.scene.mapAsset;
      if (backup.mapDataUrl) {scene.mapAsset=uid();await this.storage.put(`asset:${scene.mapAsset}`,backup.mapDataUrl);}
      room.scene=scene;room.name=label(backup.name,'Imported game');room.recent=[];
      addLog(room,{kind:'system',text:'Campaign restored. The DM can reassign tokens to the current players.'});
      const staged=[];
      try {
        for(const id of explorationPlayers(room))if(exploration[id]){const key=explorationKey(explorationEpoch(room),id);staged.push(key);await this.storage.put(key,exploration[id]);}
        await this.save(room);
      }catch(error){for(const key of staged)await this.storage.delete(key);if(backup.mapDataUrl)await this.storage.delete(`asset:${scene.mapAsset}`);throw error;}
      await this.clearExploration(previousEpoch,previousPlayers);
      if (oldAsset!=='sample') await this.storage.delete(`asset:${oldAsset}`);
      return this.project(room,actor);
    });
  }
}
