import {VERSION,LIMITS,RoomError,copy,emptyFog,uid,secret,label,whole,hashKey,initialScene,
  project,projectLog,requireDM,applyCommand,validateImage,importedScene,addLog,tokenFrom,Adventure,spatialDefaults,advanceSpatialRevision} from '../shared/state.mjs';
import {readEntities,changeEntities,restoredEntities,stageEntities} from './entity-store.mjs';
import {snapToken} from '../web/grid.mjs';
import {updateFrame} from '../web/view-sync.mjs';
import {campaignBackupJSON,explorationSize,runFieldSize,binaryString} from '../web/campaign-backup.mjs';
import {blockingWalls,createSpatialIndex} from '../web/spatial-geometry.mjs';
import {createVisibilityCache} from '../web/spatial-visibility.mjs';

const explorationKey=(epoch,actor)=>`exploration:${epoch}:${actor}`;
const explorationEpoch=room=>room.scene.explorationId ?? 'initial';
const explorationPlayers=room=>room.players.map(player=>player.id).filter(id=>Object.values(room.auth.guests).some(guest=>guest.id===id));
function explorationShape(scene){
  const {width,height}=explorationSize(scene);
  const bits=width*height,bytes=Math.ceil(bits/8);return {bits,bytes,encoded:Math.ceil(bytes/3)*4};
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
  const size=runFieldSize(shape.bytes);
  function number(){
    let value=0;
    for(let i=0;i<size;i++)value+=binary.charCodeAt(offset++)*256**i;
    return value;
  }
  while(offset<binary.length){
    if(offset+size*2>binary.length)throw new RoomError('Incomplete exploration byte run.');
    const start=number(),length=number();
    if(!length || start<end || start+length>shape.bytes || offset+length>binary.length)throw new RoomError('Invalid exploration byte run.');
    for(let i=0;i<length;i++)bytes[start+i]=binary.charCodeAt(offset+i);offset+=length;end=start+length;
  }
  return explorationPadding(binaryString(bytes),shape);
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

const MAX_MAPS=12;
const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
const singleMap=(scene,id=uid())=>({activeId:id,maps:[{id,name:scene.name}]});
const summary=book=>({activeId:book.activeId,maps:book.maps.map(({id,name})=>({id,name}))});
const activeRow=room=>room.mapBook.maps.find(row=>row.id===room.mapBook.activeId);
function checkMap(room,expected){
  if(expected!==room.mapBook.activeId)throw new RoomError('The active map changed. Refresh first.',409);
}
function mapName(name){
  if(typeof name!=='string' || name.trim().length>60 || !label(name,''))throw new RoomError('Enter a map name of 1–60 characters.');
  return label(name,'');
}
function maskReserve(ids,encoded,backup={}){
  if(!ids.length)return 0;
  const maximum=2+ids.reduce((sum,id)=>sum+JSON.stringify(id).length+3+encoded,0)+ids.length-1;
  return Object.hasOwn(backup,'exploration')?Math.max(0,maximum-bytes(backup.exploration)):maximum+',"exploration":'.length;
}
// Include the summary and each inactive map's largest restorable payload.
// The active scene is already at the root of the version 1 backup.
function bookReserve(room){
  const book=room.mapBook;
  if(!book || book.maps.length===1)return 0;
  const ids=explorationPlayers(room);
  return bytes({mapBook:summary(book)})-1+book.maps.reduce((sum,row)=>
    row.id===book.activeId?sum:sum+row.payload+maskReserve(ids,row.encoded),0);
}
function newMap(room,name,width,height){
  const scene=Adventure.sceneDefaults(initialScene());
  Object.assign(scene,{name,width,height,spatialRevision:room.scene.spatialRevision});
  // A new piece has no pending events, local links, active items or copied grants.
  scene.tokens=room.scene.tokens.filter(t=>t.ownerId && room.players.some(p=>p.id===t.ownerId)).map(t=>tokenFrom({
    name:t.name,ownerId:t.ownerId,kind:t.kind,color:t.color,normalVision:t.normalVision,size:t.size,sizeCategory:t.sizeCategory,
    x:Math.min(t.x,width-25),y:Math.min(t.y,height-25),hp:t.hp,maxHp:t.maxHp,speed:t.speed,resources:t.resources,
    bars:t.bars,barsCustomized:t.barsCustomized,hidden:t.hidden
  },scene));
  return scene;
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
    const view=project(room,actor,{spatialIndex:scene=>this.spatialIndex(scene),visibilityCache:this.visibilityCache});
    if(actor.role==='dm')view.mapBook=summary(room.mapBook ?? singleMap(room.scene,room.id));
    // Players only need the active ID to bind late clicks to their original map.
    else view.activeMapId=room.mapBook?.activeId ?? room.id;
    if(room.artwork){
      const {id,custom,title,kicker,position}=room.artwork;
      view.artwork={id,custom,title,kicker,position};
    }
    return view;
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
  // One consistent read per broadcast. Baselines live only as long as
  // their sockets. A waking Durable Object starts with full views again.
  baselines=new WeakMap();
  broadcast(peers,online){
    if(!peers.length)return;
    return this.run(async()=>{
      const room=await this.read(),views=new Map();
      for(const {socket,key,close} of peers){
        try{
          if(socket.readyState!==1)continue;
          const baseline=this.baselines.get(socket),previous=baseline?.view;
          if(!views.has(key)){
            const actor=await this.actor(room,key);
            const sameViewer=previous && previous.self.id===actor.id && previous.self.role===actor.role;
            if(sameViewer && previous.revision===room.revision)views.set(key,previous);
            else if(sameViewer && this.chatRevision===room.revision && previous.revision===room.revision-1){
              // Only chat can take this shortcut. Any intervening gameplay
              // change needs fresh sight, log visibility and permissions.
              const ids=new Set(previous.scene.tokens.map(t=>t.id));
              views.set(key,{...previous,revision:room.revision,savedAt:room.savedAt,log:projectLog(room,actor,ids)});
            }else views.set(key,this.project(room,actor));
          }
          const view=views.get(key);
          const frame=updateFrame(previous,view,online);
          // A join and a command can land in the same broadcast.
          if(frame.type==='delta' && (online.length!==baseline.online.length ||
             online.some((id,i)=>baseline.online[i]!==id)))frame.online=online;
          if(socket.readyState!==1)continue;
          socket.send(JSON.stringify(frame));
          this.baselines.set(socket,{view,online});
        }catch{close();}
      }
    });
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
    room.mapBook ??= singleMap(room.scene,room.id);
    return room;
  }
  async actor(room,key) {
    const hash=await hashKey(room.id,key);
    if (hash===room.auth.ownerHash) return {id:'dm',name:room.auth.ownerName,role:'dm'};
    const guest=room.auth.guests[hash];
    if (!guest) throw new RoomError('Join this game to get access.',401);
    return {...guest,role:'player'};
  }
  async save(room,{logOnly=false}={}) {
    // Chat only modifies the bounded event log, which is outside the backup.
    // Avoid loading the map image and projecting two GM scenes per message.
    if(!logOnly)this.validateBackup(await this.campaignBackup(room),room,bookReserve(room)+(room.artwork?.bytes ?? 0)+(room.entityLibrary?.bytes ?? 0));
    room.revision++;
    room.savedAt=new Date().toISOString();
    await this.storage.put('room',room);
  }
  async campaignBackup(room) {
    const mapDataUrl=room.scene.mapAsset==='sample' ? null : await this.storage.get(`asset:${room.scene.mapAsset}`);
    if(room.scene.mapAsset!=='sample' && !mapDataUrl)throw new RoomError('The saved map image is unavailable.',409);
    return {format:'vara-tabletop',version:VERSION,exportedAt:new Date().toISOString(),name:room.name,
      scene:this.backupScene(room),mapDataUrl};
  }
  reserveExploration(backup,room,extra=0){
    campaignBackupJSON(backup,extra+maskReserve(explorationPlayers(room),explorationShape(backup.scene).encoded,backup));
  }
  backupScene(room) {
    const scene=this.project(room,{id:'dm',role:'dm'}).scene;delete scene.vision;return scene;
  }
  validateBackup(backup,room,extra=0) {
    try {
      const exploration=explorationRows(backup.exploration,backup.scene);
      this.reserveExploration(backup,room,extra);
      // Private player snapshots become unowned default-stat tokens on restore.
      // Reserve that normalized size without changing the exported private view.
      const scene=importedScene(copy(backup.scene));
      if(backup.mapDataUrl)scene.mapAsset='00000000-0000-0000-0000-000000000000';
      const restored={...backup,scene:this.backupScene({...room,scene})};this.reserveExploration(restored,room,extra);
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
      room.scene.name=room.name;room.mapBook=singleMap(room.scene);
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
      if(changed)await this.storage.put(storeKey,btoa(binaryString(bytes)));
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
  // Write fresh keys first. The room record is the single publication point.
  // Never delete a referenced snapshot, mask or image on a failed switch.
  async publishMaps(room,edit){
    const staged=[],obsolete=[];
    const put=async(key,value)=>{staged.push(key);await this.storage.put(key,value);};
    const discard=async keys=>{
      for(const key of keys)try{await this.storage.delete(key);}catch{console.warn('Could not remove obsolete map data.');}
    };
    try{
      await edit(put,obsolete);
      await this.save(room);
    }catch(error){await discard(staged);throw error;}
    await discard(obsolete);
  }
  async snapshot(row){
    const scene=await this.storage.get(row.key);
    if(!scene)throw new RoomError('The saved map is unavailable.',409);
    return scene;
  }
  async archive(room,row,scene,put){
    const {mapDataUrl,scene:visible}=await this.campaignBackup({...room,scene});
    const restored=importedScene(copy(visible));
    restored.mapAsset=scene.mapAsset;
    const projected=this.backupScene({...room,scene:restored});
    // Each extra field is appended inside a nonempty summary row.
    const payload=Math.max(bytes(visible),bytes(projected))+bytes(mapDataUrl)+',"scene":,"mapDataUrl":'.length;
    const key='snapshot:'+uid();
    await put(key,scene);
    Object.assign(row,{key,payload,encoded:explorationShape(scene).encoded,asset:scene.mapAsset,epoch:scene.explorationId});
  }
  retire(room,row,obsolete){
    if(row.key)obsolete.push(row.key);
    const asset=row.asset ?? room.scene.mapAsset,epoch=row.epoch ?? room.scene.explorationId;
    if(asset!=='sample')obsolete.push('asset:'+asset);
    for(const id of explorationPlayers(room))obsolete.push(explorationKey(epoch,id));
  }
  async editBook(room,command,put,obsolete){
    const book=room.mapBook,row=book.maps.find(entry=>entry.id===command.id);
    if(!row)throw new RoomError('Map not found.',404);
    const current=activeRow(room);
    if(command.type==='map.rename'){
      row.name=mapName(command.name);
      if(row===current)room.scene.name=row.name;
      else{
        const scene=await this.snapshot(row);scene.name=row.name;
        obsolete.push(row.key);await this.archive(room,row,scene,put);
      }
    }else if(command.type==='map.delete'){
      if(row===current)throw new RoomError('Switch maps before deleting the active map.',409);
      this.retire(room,row,obsolete);
      book.maps.splice(book.maps.indexOf(row),1);
    }else if(row!==current){
      const scene=await this.snapshot(row);
      await this.archive(room,current,room.scene,put);
      obsolete.push(row.key);
      book.maps[book.maps.indexOf(row)]={id:row.id,name:row.name};
      book.activeId=row.id;
      scene.spatialRevision=room.scene.spatialRevision;advanceSpatialRevision(scene);
      room.scene=scene;
    }
  }
  async removeFromSnapshots(room,actor,command,put,obsolete){
    for(const row of room.mapBook.maps)if(row.key){
      const scene=await this.snapshot(row);
      // Reuse the active map's ownership and private-stat cleanup without
      // applying the membership change or writing a log entry twice.
      applyCommand({...room,scene,auth:copy(room.auth),log:[]},actor,command);
      obsolete.push(row.key,explorationKey(scene.explorationId,command.id));
      await this.archive(room,row,scene,put);
    }
  }
  command(key,command,{ack=false}={}) {
    return this.run(async()=>{
      const room=await this.read(), actor=await this.actor(room,key);
      const response=()=>ack?{id:room.id,revision:room.revision}:this.project(room,actor);
      const previousEpoch=explorationEpoch(room),previousPlayers=explorationPlayers(room);
      const requestId=command?.requestId;
      if (requestId!==undefined && (typeof requestId!=='string' || !/^[a-z0-9-]{6,64}$/i.test(requestId))) throw new RoomError('Invalid action ID.');
      if (requestId && room.recent.some(r=>r.id===requestId && r.actor===actor.id)) return response();
      const mapAction=['map.rename','map.switch','map.delete'].includes(command?.type);
      if(mapAction)requireDM(actor);
      if(mapAction || command?.expectedMapId!==undefined){
        checkMap(room,command.expectedMapId);
        command={...command};delete command.expectedMapId;
      }
      if(actor.role!=='dm')this.visibilityCache ??= createVisibilityCache();
      if(requestId)room.recent=[...room.recent,{id:requestId,actor:actor.id}].slice(-80);
      const apply=()=>applyCommand(room,actor,command,{spatialIndex:scene=>this.spatialIndex(scene),visibilityCache:this.visibilityCache});
      if(mapAction){
        await this.publishMaps(room,(put,obsolete)=>this.editBook(room,command,put,obsolete));
      }else{
        if(command?.type==='player.remove' && room.mapBook.maps.length>1){
          requireDM(actor);
          await this.publishMaps(room,async(put,obsolete)=>{
            await this.removeFromSnapshots(room,actor,command,put,obsolete);apply();
          });
        }else{
          apply();
          if(command.type==='room.rename')room.scene.name=activeRow(room).name;
          await this.save(room,{logOnly:command.type==='chat.send'});
          if(command.type==='chat.send')this.chatRevision=room.revision;
        }
        if(explorationEpoch(room)!==previousEpoch)await this.clearExploration(previousEpoch,previousPlayers);
        else if(command.type==='player.remove')await this.clearExploration(previousEpoch,[command.id]);
      }
      return response();
    });
  }
  uploadMap(key,input) {
    return this.run(async()=>{
      const room=await this.read(),actor=await this.actor(room,key);
      requireDM(actor);
      validateImage(input?.dataUrl);
      const width=whole(input.width,100,4096,'Map width'),height=whole(input.height,100,4096,'Map height');
      const grid=input.gridSize===undefined?null:whole(input.gridSize,2,160,'Grid size');
      if(grid && (!input.add || Math.ceil(width/grid)*Math.ceil(height/grid)>LIMITS.cells))throw new RoomError('Choose a smaller battlefield.');
      if(input.add!==undefined && typeof input.add!=='boolean')throw new RoomError('Choose whether to add a map.');
      if(input.add || input.expectedMapId!==undefined)checkMap(room,input.expectedMapId);
      const book=room.mapBook;
      if(input.add && book.maps.length>=MAX_MAPS)throw new RoomError('Use at most 12 maps per game.');
      await this.publishMaps(room,async(put,obsolete)=>{
        const assetId=uid();
        await put('asset:'+assetId,input.dataUrl);
        if(input.add){
          const id=uid(),name=mapName(input.name ?? 'Map '+(book.maps.length+1));
          await this.archive(room,activeRow(room),room.scene,put);
          room.scene=newMap(room,name,width,height);
          book.maps.push({id,name});book.activeId=id;
        }else this.retire(room,activeRow(room),obsolete);
        const scene=room.scene;
        Object.assign(scene,{mapAsset:assetId,width,height,fog:{enabled:true,revealed:[]},revealMap:false,explorationTiles:true,explorationId:uid(),
          walls:[],doors:[],lights:[],templates:[],traps:[],pings:[],tags:[],events:scene.events.filter(event=>event.status!=='pending')});
        advanceSpatialRevision(scene);
        if(grid)scene.gridSize=grid;
        if(Math.ceil(width/scene.gridSize)*Math.ceil(height/scene.gridSize)>LIMITS.cells)scene.gridSize=50;
        scene.fog=emptyFog(scene,false);
        for(const token of scene.tokens){
          token.pendingMove=null;token.motion=null;token.positionFree=false;
          token.x=Math.min(token.x,width-25);token.y=Math.min(token.y,height-25);
          if(grid || token.size<1)Object.assign(token,snapToken(scene,token,token));
        }
        addLog(room,{kind:'system',text:'The DM changed the map. Areas are concealed until revealed.'});
      });
      return this.project(room,actor);
    });
  }
  // Keep the illustration outside normal room reads, socket traffic and the
  // map directory. A single campaign cover can span all of its maps.
  async stageArtwork(room,artwork,put,obsolete){
    if(room.artwork?.custom)obsolete.push('asset:'+room.artwork.id);
    if(artwork===null){delete room.artwork;return;}
    const {image,kicker,title,position}=artwork ?? {};
    if(typeof kicker!=='string' || kicker.length>40 || typeof title!=='string' || title.length>80 ||
        !Number.isInteger(position) || position<0 || position>100){
      throw new RoomError('Check the artwork caption and banner position.');
    }
    const id=uid();
    if(image!==null)await put('asset:'+id,validateImage(image));
    room.artwork={id,kicker,title,position,custom:image!==null,
      bytes:bytes({artwork:{image,kicker,title,position}})-1};
  }
  setArtwork(key,input){
    return this.run(async()=>{
      const room=await this.read(),actor=await this.actor(room,key);
      requireDM(actor);
      if(input?.expectedId!==(room.artwork?.id ?? null))throw new RoomError('Table artwork changed. Reopen the editor.',409);
      await this.publishMaps(room,(put,obsolete)=>this.stageArtwork(room,input.artwork,put,obsolete));
      return this.project(room,actor);
    });
  }
  mapAsset(key,id) {
    return this.run(async()=>{
      const room=await this.read();await this.actor(room,key);
      if(id!==room.scene.mapAsset && !(room.artwork?.custom && room.artwork.id===id))throw new RoomError('Image not found.',404);
      const data=await this.storage.get(`asset:${id}`);
      if (!data) throw new RoomError('Map not found.',404);
      return data;
    });
  }
  async exportMap(room,scene){
    const {mapDataUrl,scene:visible}=await this.campaignBackup({...room,scene});
    const result={scene:visible,mapDataUrl},ids=explorationPlayers(room);
    if(ids.length)result.exploration={};
    for(const id of ids){
      const mask=await this.storage.get(explorationKey(scene.explorationId,id));
      if(mask)result.exploration[id]=mask;
    }
    return result;
  }
  entities(key) {
    return this.run(async()=>{
      const room=await this.read();requireDM(await this.actor(room,key));
      return {rows:await readEntities(this.storage,room)};
    });
  }
  editEntities(key,input) {
    return this.run(async()=>{
      const room=await this.read();requireDM(await this.actor(room,key));
      const rows=changeEntities(await readEntities(this.storage,room),input);
      await this.publishMaps(room,(put,obsolete)=>stageEntities(room,rows,put,obsolete));
      return {rows};
    });
  }
  exportCampaign(key) {
    return this.run(async()=>{
      const room=await this.read();requireDM(await this.actor(room,key));
      const backup={format:'vara-tabletop',version:VERSION,exportedAt:new Date().toISOString(),name:room.name,
        ...await this.exportMap(room,room.scene)};
      if(room.entityLibrary)backup.entities=await readEntities(this.storage,room);
      if(room.artwork){
        const {id,custom,title,kicker,position}=room.artwork;
        const image=custom?await this.storage.get('asset:'+id):null;
        if(custom && !image)throw new RoomError('The table artwork is unavailable.',409);
        backup.artwork={image,title,kicker,position};
      }
      if(room.mapBook.maps.length>1){
        backup.mapBook=summary(room.mapBook);
        for(const [i,row] of room.mapBook.maps.entries())if(row.key)
          Object.assign(backup.mapBook.maps[i],await this.exportMap(room,await this.snapshot(row)));
      }
      this.validateBackup(backup,room);return backup;
    });
  }
  async restoreMap(room,data,put){
    const masks=this.validateBackup(data,room),scene=importedScene(data.scene);
    if(data.mapDataUrl!=null){
      scene.mapAsset=uid();await put('asset:'+scene.mapAsset,validateImage(data.mapDataUrl));
    }
    for(const id of explorationPlayers(room))if(masks[id])await put(explorationKey(scene.explorationId,id),masks[id]);
    return scene;
  }
  importCampaign(key,backup) {
    return this.run(async()=>{
      const room=await this.read(),actor=await this.actor(room,key);requireDM(actor);
      if(!backup || backup.format!=='vara-tabletop' || backup.version!==VERSION)throw new RoomError('Choose a version 1 ODnD tabletop campaign backup.');
      const book=backup.mapBook;
      if(book!==undefined && (!Array.isArray(book?.maps) || !book.maps.length || book.maps.length>MAX_MAPS ||
          book.maps.some(row=>typeof row?.id!=='string' || !/^[a-z0-9-]{1,80}$/i.test(row.id)) ||
          new Set(book.maps.map(row=>row.id)).size!==book.maps.length || !book.maps.some(row=>row.id===book.activeId)))
        throw new RoomError('Choose a valid map book with up to 12 maps.');
      await this.publishMaps(room,async(put,obsolete)=>{
        for(const row of room.mapBook.maps)this.retire(room,row,obsolete);
        await stageEntities(room,restoredEntities(backup.entities),put,obsolete);
        await this.stageArtwork(room,backup.artwork ?? null,put,obsolete);
        const scene=await this.restoreMap(room,backup,put);
        scene.spatialRevision=room.scene.spatialRevision;advanceSpatialRevision(scene);
        const restored=singleMap(scene);
        if(book){
          restored.maps=[];
          for(const data of book.maps){
            const name=mapName(data.name);
            if(data.id===book.activeId){
              if('scene' in data || 'mapDataUrl' in data || 'exploration' in data)throw new RoomError('The active map is stored in the campaign scene.');
              scene.name=name;restored.maps.push({id:restored.activeId,name});
            }else{
              const other=await this.restoreMap(room,data,put),row={id:uid(),name};
              other.name=name;
              await this.archive(room,row,other,put);restored.maps.push(row);
            }
          }
        }
        room.scene=scene;room.mapBook=restored;
        room.name=label(backup.name,'Imported game');room.recent=[];
        addLog(room,{kind:'system',text:'Campaign restored. The DM can reassign tokens to the current players.'});
      });
      return this.project(room,actor);
    });
  }
}
