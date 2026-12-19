import {damagePlan} from '../web/damage.mjs';
import {snapToken,edgeInset,MAX_CELLS,SMALL_GRID,paintCells,fogHas} from '../web/grid.mjs';
import Conditions from '../../web/character-conditions.js';
import {createAdventure} from './adventure.mjs';
import {BACKUP_BYTES} from '../web/campaign-backup.mjs';
import {blockingWalls,normalizeWalls,wallPoint} from '../web/spatial-geometry.mjs';
import {normalizeSpatialProfile,normalizeSpatialRangeOverrides,effectiveSpatialProfile,isTorch,senseLabels,traitLabels} from '../web/spatial-sources.mjs';
import {createVisibilityContext,visionForActor} from '../web/spatial-visibility.mjs';

export const VERSION = 1;
export const LIMITS = Object.freeze({players:12, tokens:128, cells:MAX_CELLS, image:1500000, backup:BACKUP_BYTES,command:70000});

export class RoomError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export const copy = value => structuredClone(value);
export const uid = () => crypto.randomUUID();
export function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2,'0')).join('');
}
export function label(value, fallback = '', max = 60) {
  if (value !== undefined && typeof value !== 'string') throw new RoomError('Names must be text.');
  return (value || fallback).replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,max) || fallback;
}
export function numeric(value, min, max, name = 'Value') {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new RoomError(`${name} must be a number between ${min} and ${max}.`);
  }
  return value;
}
export function whole(value, min, max, name) {
  const n = numeric(value,min,max,name);
  if (!Number.isInteger(n)) throw new RoomError(`${name || 'Value'} must be a whole number.`);
  return n;
}
export function flag(value) {
  if (typeof value !== 'boolean') throw new RoomError('Expected true or false.');
  return value;
}
export async function hashKey(roomId, key) {
  if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key)) throw new RoomError('Invalid room access key.',401);
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${roomId}:${key}`));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
}
export const columns = scene => Math.ceil(scene.width / scene.gridSize);
export const cellCount = scene => columns(scene) * Math.ceil(scene.height / scene.gridSize);
export function cellAt(scene,x,y) {
  return Math.floor(y/scene.gridSize)*columns(scene)+Math.floor(x/scene.gridSize);
}
export function emptyFog(scene,open){
  const enabled=scene.fog.enabled,count=cellCount(scene);
  if(count>SMALL_GRID)return {enabled,revealed:[],open,pages:{}};
  return {enabled,revealed:open?Array.from({length:count},(_,i)=>i):[]};
}
export function isRevealed(scene,x,y) {
  return !scene.fog.enabled || fogHas(scene.fog,cellAt(scene,x,y));
}
export function requireDM(actor) {
  if (actor.role !== 'dm') throw new RoomError('Only the DM can change this.',403);
}
export function wallsFrom(raw,scene){
  try{return normalizeWalls({walls:raw,bounds:scene});}catch(error){throw new RoomError(error.message);}
}
// Reserve a segment even for an open door, so it can always be closed.
// Validate the full geometry before changing either collection.
function setBoundaries(scene,walls=[],doors=[]){
  if(!Array.isArray(walls) || !Array.isArray(doors))throw new RoomError('Walls and doors must be lists.');
  if(walls.length+doors.length>512)throw new RoomError('Use at most 512 wall and door segments.');
  const all=wallsFrom(doors.length?[...walls,...doors]:walls,scene);
  const normalized=doors.map((door,i)=>{
    const {id,a,b}=all[walls.length+i];
    return {id,a,b,open:flag(door.open)};
  });
  scene.walls=doors.length?all.slice(0,walls.length):all;
  scene.doors=normalized;
}
export function spatialDefaults(scene){
  setBoundaries(scene,scene.walls,scene.doors);
  scene.spatialRevision=whole(scene.spatialRevision ?? 0,0,Number.MAX_SAFE_INTEGER,'Spatial revision');
  if(scene.ambient!==undefined && !['daylight','dim','darkness','magical'].includes(scene.ambient))throw new RoomError('Choose a listed ambient light.');
  scene.ambient ??= 'daylight';
  scene.revealMap=scene.revealMap===undefined?false:flag(scene.revealMap);
  scene.rememberTerrain=scene.rememberTerrain===undefined?true:flag(scene.rememberTerrain);
  scene.explorationId ??= 'initial';
  if(typeof scene.explorationId!=='string' || !/^[a-z0-9-]{1,80}$/i.test(scene.explorationId))throw new RoomError('Invalid exploration reset ID.');
  if(scene.lights!==undefined && !Array.isArray(scene.lights))throw new RoomError('Scene lights must be a list.');
  if((scene.lights?.length || 0)>64)throw new RoomError('A scene supports up to 64 active lights.');
  scene.lights=(scene.lights || []).map(raw=>{
    if(!raw || typeof raw!=='object' || Array.isArray(raw) || typeof raw.id!=='string' || !raw.id || raw.id.length>80)throw new RoomError('Invalid scene light.');
    return {id:raw.id,x:numeric(raw.x,0,scene.width-1,'Light X'),y:numeric(raw.y,0,scene.height-1,'Light Y'),range:numeric(raw.range,Number.MIN_VALUE,999999,'Light range')};
  });
  if(new Set(scene.lights.map(light=>light.id)).size!==scene.lights.length)throw new RoomError('Duplicate scene light IDs.');
  return scene;
}
export function advanceSpatialRevision(scene){
  scene.spatialRevision=whole(scene.spatialRevision+1,0,Number.MAX_SAFE_INTEGER,'Spatial revision');
}
const spatialCall=fn=>{try{return fn();}catch(error){throw new RoomError(error.message);}};
const sameSpatial=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function manualSpatialIds(profile,overrides){
  const effective=spatialCall(()=>effectiveSpatialProfile(profile,overrides));
  return new Set([...effective.activatableSenses,...effective.lightSources.filter(row=>row.activation==='manual')].map(row=>row.activationId));
}
function senseSettings(raw){
  const result={};
  for(const [key,allowed] of [['senseTraits',traitLabels],['grantedSenses',senseLabels]]){
    if(raw[key]===undefined)continue;
    const values=raw[key];
    if(!values || typeof values!=='object' || Array.isArray(values))throw new RoomError('Invalid sense settings.');
    result[key]={};
    for(const [name,value] of Object.entries(values)){
      if(!Object.hasOwn(allowed,name))throw new RoomError('Unknown sense or target trait.');
      result[key][name]=key==='senseTraits'?flag(value):numeric(value,.01,999999,'Sense range');
    }
  }
  return result;
}
function spatialTokenFields(raw){
  const spatialProfile=spatialCall(()=>normalizeSpatialProfile(raw.spatialProfile===undefined?{normalVision:raw.normalVision===undefined?true:raw.normalVision}:raw.spatialProfile));
  const spatialRangeOverrides=spatialCall(()=>normalizeSpatialRangeOverrides(raw.spatialRangeOverrides===undefined?{}:raw.spatialRangeOverrides,spatialProfile));
  const supplied=raw.activeSpatialSources===undefined?spatialProfile.lightSources.filter(isTorch).map(row=>row.activationId):raw.activeSpatialSources;
  if(!Array.isArray(supplied) || supplied.length>64 || supplied.some(id=>typeof id!=='string' || !id || id.length>2048 || /[\u0000-\u001f]/.test(id)))throw new RoomError('Use up to 64 current manual spatial sources.');
  const eligible=manualSpatialIds(spatialProfile,spatialRangeOverrides);
  if(supplied.some(id=>!eligible.has(id)))throw new RoomError('An active spatial source is no longer available.');
  return {normalVision:spatialProfile.normalVision,spatialProfile,spatialRangeOverrides,activeSpatialSources:[...new Set(supplied)],
    spatialProfileRevision:whole(raw.spatialProfileRevision ?? 0,0,Number.MAX_SAFE_INTEGER,'Spatial profile revision')};
}
function advanceProfile(token){token.spatialProfileRevision=whole(token.spatialProfileRevision+1,0,Number.MAX_SAFE_INTEGER,'Spatial profile revision');}
function clearSpatial(token){
  const normalVision=token.spatialProfile?.normalVision ?? token.normalVision ?? true;
  Object.assign(token,{normalVision,spatialProfile:normalizeSpatialProfile({normalVision}),spatialRangeOverrides:{},activeSpatialSources:[]});advanceProfile(token);
}
function checkProfileRevision(token,command){
  if(command.expectedSpatialProfileRevision!==token.spatialProfileRevision)throw new RoomError('The light or sense sources changed. Refresh the token first.',409);
}
function checkLightLimit(scene){
  const count=scene.tokens.reduce((total,token)=>{
    const profile=spatialCall(()=>effectiveSpatialProfile(token.spatialProfile,token.spatialRangeOverrides));
    return total+profile.lightSources.filter(source=>source.activation==='automatic' || token.activeSpatialSources.includes(source.activationId)).length;
  },scene.lights.length);
  if(count>64)throw new RoomError('A scene supports up to 64 active lights, including carried lights.');
}
function updateSpatialProfile(token,raw){
  const profile=spatialCall(()=>normalizeSpatialProfile(raw)),overrides=spatialCall(()=>normalizeSpatialRangeOverrides(token.spatialRangeOverrides,profile));
  const eligible=manualSpatialIds(profile,overrides),active=token.activeSpatialSources.filter(id=>eligible.has(id));
  // A new equipment binding lights once. Refreshing other sheet fields must
  // never undo the player's decision to extinguish this particular torch.
  const previous=new Set(token.spatialProfile.lightSources.filter(isTorch).map(row=>row.activationId));
  for(const row of profile.lightSources)if(isTorch(row) && !previous.has(row.activationId) && !active.includes(row.activationId))active.push(row.activationId);
  if(!sameSpatial(profile,token.spatialProfile) || !sameSpatial(overrides,token.spatialRangeOverrides) || !sameSpatial(active,token.activeSpatialSources)){
    Object.assign(token,{normalVision:profile.normalVision,spatialProfile:profile,spatialRangeOverrides:overrides,activeSpatialSources:active});advanceProfile(token);
  }
}
function checkSpatialRevision(scene,command){
  if(command.expectedSpatialRevision!==scene.spatialRevision)throw new RoomError('The map geometry changed. Refresh the wall edit first.',409);
}
export const RESOURCE_KEYS = ['tempHP','arcaneHealth','armorClass','block','tempBlock','custom1','custom2'];
export const defaultBars = (kind='hero') => kind==='hero' ? [
  {enabled:true,label:'Block',resource:'block',valueOnly:false},
  {enabled:true,label:'Temp HP',resource:'tempHP',valueOnly:true}
] : [
  {enabled:true,label:'Block',resource:'block',valueOnly:false},
  {enabled:true,label:'AC',resource:'armorClass',valueOnly:true}
];
const legacyBars = bars => Array.isArray(bars) && bars.length===2 &&
  bars.every(bar=>bar && typeof bar==='object') &&
  !bars[0].enabled && bars[0].resource==='tempHP' && bars[0].label==='Temp HP' &&
  !bars[1].enabled && bars[1].resource==='arcaneHealth' && bars[1].label==='Arcane Health';
export function resourcesFrom(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RoomError('Resources must be an object.');
  return Object.fromEntries(RESOURCE_KEYS.map(key => {
    const pool=raw[key] ?? {};
    let max=pool.max === null || key==='armorClass' ? null : whole(pool.max ?? 0,0,999999,'Resource maximum');
    if(['tempHP','arcaneHealth'].includes(key) && max===0 && typeof pool.current==='number' && pool.current>0)max=whole(pool.current,0,999999,'Resource value');
    return [key,{current:whole(pool.current ?? (key==='armorClass'?10:0),0,max ?? 999999,'Resource value'),max}];
  }));
}
export function barsFrom(raw = defaultBars()) {
  if (!Array.isArray(raw) || raw.length!==2) throw new RoomError('Use two optional resource bars.');
  return raw.map(bar => {
    if (!bar || !RESOURCE_KEYS.includes(bar.resource)) throw new RoomError('Choose a valid resource for each bar.');
    return {enabled:flag(bar.enabled),label:label(bar.label,'Resource',24),resource:bar.resource,
      valueOnly:bar.valueOnly===undefined?false:flag(bar.valueOnly)};
  });
}
const MONSTER_OVERRIDES=['maxHp','speed','armorClass','blockMax','tempBlockMax','ability.str','ability.dex','ability.con','ability.int','ability.wis','ability.cha','initiativeBonus','notes','rules'];
function conditionsFrom(raw=[]){
  try{return Conditions.normalize(raw,{strict:true});}catch(error){throw new RoomError(error.message);}
}
function statblockFrom(raw) {
  if (raw == null) return null;
  if (typeof raw!=='object' || Array.isArray(raw)) throw new RoomError('Invalid statblock.');
  const abilities={};
  for (const key of ['str','dex','con','int','wis','cha']) {
    if (raw.abilities?.[key]!==undefined) abilities[key]=whole(raw.abilities[key],0,999,'Ability score');
  }
  const prose=(value,max)=>{
    if(value!==undefined && typeof value!=='string')throw new RoomError('Statblock text must be text.');
    return (value || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'').slice(0,max);
  };
  if(raw.attacks!==undefined && (!Array.isArray(raw.attacks) || raw.attacks.length>64))throw new RoomError('Use up to 64 attacks per sheet.');
  const attacks=(raw.attacks || []).map(attack=>{
    if(!attack || typeof attack!=='object')throw new RoomError('Invalid attack.');
    return {name:label(attack.name,'Attack',80),bonus:whole(attack.bonus ?? 0,-999,999,'Attack bonus'),
      damage:prose(attack.damage,240),notes:prose(attack.notes,800),
      blockDC:attack.blockDC==null?null:whole(attack.blockDC,0,999999,'Block DC')};
  });
  const result={type:['character','monster','custom'].includes(raw.type)?raw.type:'custom',
    sourceId:label(raw.sourceId,'',512),abilities,attacks,initiativeBonus:whole(raw.initiativeBonus ?? 0,-99,99,'Initiative bonus'),
    notes:prose(raw.notes,4000),rules:prose(raw.rules,12000)};
  if(result.type==='monster'){
    const overrides=raw.encounterOverrides ?? [];
    if(!Array.isArray(overrides) || overrides.length>MONSTER_OVERRIDES.length || overrides.some(key=>!MONSTER_OVERRIDES.includes(key)))throw new RoomError('Invalid monster encounter overrides.');
    result.encounterOverrides=[...new Set(overrides)];
  }
  return result;
}
function markMonsterEdits(before,next) {
  if(before.statblock?.type!=='monster' || !before.statblock.sourceId || next.statblock?.type!=='monster' || before.statblock.sourceId!==next.statblock.sourceId)return next;
  const overrides=new Set(before.statblock.encounterOverrides || []);
  if(before.maxHp!==next.maxHp)overrides.add('maxHp');
  if(before.speed!==next.speed)overrides.add('speed');
  for(const key of ['str','dex','con','int','wis','cha'])if(before.statblock.abilities?.[key]!==next.statblock.abilities?.[key])overrides.add('ability.'+key);
  for(const key of ['initiativeBonus','notes','rules'])if(before.statblock[key]!==next.statblock[key])overrides.add(key);
  if(before.resources.armorClass.current!==next.resources?.armorClass?.current && next.resources?.armorClass)overrides.add('armorClass');
  for(const [key,label] of [['block','blockMax'],['tempBlock','tempBlockMax']])if(next.resources?.[key] && before.resources[key].max!==next.resources[key].max)overrides.add(label);
  return {...next,statblock:{...next.statblock,encounterOverrides:[...overrides]}};
}
export const canEditStats = (token,actor) => token.ownerId ? token.ownerId===actor.id : actor.role==='dm';
export const canViewStats = (token,actor) => canEditStats(token,actor) || (actor.role==='dm' && token.shareWithDM===true);
export function clearPrivateStats(token) {
  Object.assign(token,{hp:20,maxHp:20,speed:null,resources:resourcesFrom(),bars:defaultBars(token.kind),barsCustomized:false,statblock:null,shareWithDM:false});
  Object.assign(token,{movementProfile:{},movementOverrides:{},mobilityGrantTimer:null,mobility:{mode:'walk',z:0,spent:0,extra:0,dashed:false},resourceRevision:0,pendingMove:null,motion:null});
  clearSpatial(token);
}
export function templateFrom(raw,scene,ownerId) {
  if(!raw || !['circle','cone','line','square'].includes(raw.shape))throw new RoomError('Choose a circle, cone, line or square.');
  if(!['ft','m','squares'].includes(raw.unit))throw new RoomError('Choose a unit for the spell area.');
  return {id:uid(),ownerId,name:label(raw.name,'Spell area',40),shape:raw.shape,unit:raw.unit,
    x:numeric(raw.x,0,scene.width-1,'Area X'),y:numeric(raw.y,0,scene.height-1,'Area Y'),
    angle:numeric(raw.angle ?? 0,-36000,36000,'Area direction')%360,
    size:numeric(raw.size,.01,1000,'Area size'),width:numeric(raw.width ?? 5,.01,1000,'Line width'),
    coneAngle:numeric(raw.coneAngle ?? 60,10,180,'Cone angle')};
}
function noteFrom(raw) {
  if(!raw || typeof raw!=='object' || Array.isArray(raw))throw new RoomError('Invalid campaign note.');
  if(typeof raw.text!=='string' || raw.text.length>8000)throw new RoomError('A note can contain up to 8,000 characters.');
  return {id:typeof raw.id==='string' && /^[a-z0-9-]{6,64}$/i.test(raw.id)?raw.id:uid(),
    title:label(raw.title,'Untitled note',80),text:raw.text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,''),
    shared:raw.shared===undefined?false:flag(raw.shared)};
}
export function tokenFrom(raw,scene) {
  if (!raw || typeof raw !== 'object') throw new RoomError('A token must be an object.');
  const color = raw.color ?? '#337c89';
  if (!/^#[a-f0-9]{6}$/i.test(color)) throw new RoomError('Choose a valid token color.');
  const maxHp = whole(raw.maxHp ?? 20,1,999999,'Maximum HP');
  const kind = ['hero','monster','npc','summon'].includes(raw.kind) ? raw.kind : 'hero';
  const barsCustomized=raw.barsCustomized===undefined ? !!raw.bars && !legacyBars(raw.bars) : flag(raw.barsCustomized);
  const barKind=raw.statblock?.type==='character'?'hero':raw.statblock?.type==='monster'?'monster':kind;
  const size=numeric(raw.size ?? 1,.25,6,'Token size');
  const sizeCategory=['Tiny','Small','Medium','Large','Huge','Gargantuan','Colossal'].includes(raw.sizeCategory)?raw.sizeCategory:
    size<1?'Tiny':size<2?'Medium':size<3?'Large':size<4?'Huge':size<6?'Gargantuan':'Colossal';
  const position={x:numeric(raw.x ?? 325,0,scene.width-edgeInset(scene),'Token X'),y:numeric(raw.y ?? 525,0,scene.height-edgeInset(scene),'Token Y')};
  if(size<1 && !raw.positionFree)Object.assign(position,snapToken(scene,{size},position));
  return {
    id: typeof raw.id === 'string' && /^[a-z0-9-]{6,64}$/i.test(raw.id) ? raw.id : uid(),
    name:label(raw.name,'New token',40), kind, color,
    ...position,...Adventure.tokenFields(raw),...spatialTokenFields(raw),...senseSettings(raw),
    size,sizeCategory,initiative:raw.initiative==null?null:whole(raw.initiative,-999,999,'Initiative'),
    speed:raw.speed==null?null:numeric(raw.speed,0,999999,'Speed'),
    conditions:conditionsFrom(raw.conditions),conditionsRevision:whole(raw.conditionsRevision ?? 0,0,999999999,'Condition revision'),
    hp:whole(raw.hp ?? maxHp,0,maxHp,'HP'), maxHp,
    hidden:raw.hidden === undefined ? false : flag(raw.hidden),
    ownerId:typeof raw.ownerId === 'string' ? raw.ownerId : null,
    resources:resourcesFrom(raw.resources),bars:barsFrom(barsCustomized?raw.bars:defaultBars(barKind)),barsCustomized,statblock:statblockFrom(raw.statblock),
    shareWithDM:raw.shareWithDM===undefined ? false : flag(raw.shareWithDM)
  };
}
export function initialScene() {
  const scene = {name:'The old watchtower',width:1600,height:1000,gridSize:50,showGrid:true,gridOpacity:.6,
    distancePerSquare:5,distanceUnit:'ft',mapAsset:'sample',walls:[],doors:[],spatialRevision:0,lights:[],ambient:'daylight',revealMap:false,rememberTerrain:true,explorationTiles:true,explorationId:uid(),
    fog:{enabled:true,revealed:[]},tokens:[],templates:[],notes:[],combat:{active:false,order:[],index:0,round:1}};
  for (let y=7;y<18;y++) for (let x=0;x<14;x++) scene.fog.revealed.push(y*32+x);
  scene.tokens = [
    tokenFrom({name:'Wayfarer',x:325,y:525,color:'#c39b54',kind:'hero',maxHp:24},scene),
    tokenFrom({name:'Camp companion',x:475,y:625,color:'#69845d',kind:'npc',maxHp:18},scene),
    tokenFrom({name:'Watchtower guardian',x:1175,y:375,color:'#a35450',kind:'monster',maxHp:38,hidden:true,size:2},scene)
  ];
  return scene;
}
function actorVisibility(scene,actor,runtime){
  return visionForActor(actor.role==='dm'?{scene}:createVisibilityContext({scene,index:runtime.spatialIndex?.(scene),cache:runtime.visibilityCache}),actor);
}
export function project(room,actor,runtime={}) {
  const scene = copy(room.scene);
  const dm = actor.role === 'dm';
  if(!dm){
    scene.walls=blockingWalls(scene);delete scene.doors;
    // Hidden ink still blocks movement and light. Only the GM sees traps.
    for(const wall of scene.walls)delete wall.trapped;
  }
  const visibility=actorVisibility(room.scene,actor,runtime);
  const routeVisible=dm?null:Adventure.routeVisibility(room.scene,visibility);
  scene.vision=visibility.dto;
  scene.notes=(scene.notes || []).filter(note=>dm || note.shared);
  scene.templates=(scene.templates || []).filter(area=>dm || area.ownerId===actor.id || visibility.canSeePoint(area));
  if(!dm && visibility.perception)scene.perception=visibility.perception();
  scene.tokens = scene.tokens.filter(t => dm || visibility.canSeeEntity(t));
  scene.tokens = scene.tokens.map(t => {
    const visible=canViewStats(t,actor),editable=canEditStats(t,actor);
    t.conditionState=Conditions.status(t.conditions,{speed:t.speed,abilities:t.statblock?.abilities,size:t.sizeCategory});
    Adventure.projectToken(t,actor,visible,room.scene,routeVisible);
    if(!editable)for(const field of ['spatialProfile','spatialRangeOverrides','activeSpatialSources','spatialProfileRevision'])delete t[field];
    if(!dm){delete t.senseTraits;if(t.ownerId!==actor.id)delete t.grantedSenses;}
    if (!visible) {Object.assign(t,{hp:null,maxHp:null,speed:null,resources:{},bars:[],barsCustomized:false,statblock:null,shareWithDM:false});t.conditionState.speed=null;}
    t.canViewStats=visible;t.canEditStats=editable;return t;
  });
  const visibleIds = new Set(scene.tokens.map(t => t.id));
  Adventure.projectScene(scene,actor,visibleIds,visibility);
  const activeId = scene.combat.active ? scene.combat.order[scene.combat.index] || null : null;
  scene.combat = {...scene.combat,order:scene.combat.order.filter(id => visibleIds.has(id)),
    activeId:visibleIds.has(activeId) ? activeId : null};
  if (!dm) delete scene.combat.index;
  return {version:VERSION,id:room.id,name:room.name,revision:room.revision,savedAt:room.savedAt,
    self:{id:actor.id,name:actor.name,role:actor.role},players:copy(room.players),scene,
    log:projectLog(room,actor,visibleIds)};
}
export function projectLog(room,actor,visibleIds){
  return copy(room.log.filter(event=>(!event.privateTo || event.privateTo===actor.id) &&
    (actor.role==='dm' || !event.tokenId || visibleIds.has(event.tokenId))));
}
function tokenById(room,id) {
  const token = room.scene.tokens.find(t => t.id === id);
  if (!token) throw new RoomError('That token is no longer in this scene.',404);
  return token;
}
export function addLog(room,event) {
  room.log.push({id:uid(),at:new Date().toISOString(),...event});
  room.log = room.log.slice(-60);
}
function orderCombat(scene) {
  const combat=scene.combat,active=combat.order[combat.index];
  const previous=new Map(combat.order.map((id,index)=>[id,index]));
  const tokens=scene.tokens.filter(token=>!token.hidden);
  tokens.sort((a,b)=>{
    const clarity=Number(Conditions.has(b.conditions,'clarity'))-Number(Conditions.has(a.conditions,'clarity'));
    if(clarity)return clarity;
    const score=(b.initiative ?? -Infinity)-(a.initiative ?? -Infinity);
    return score || (previous.get(a.id) ?? scene.tokens.indexOf(a)+scene.tokens.length)-
      (previous.get(b.id) ?? scene.tokens.indexOf(b)+scene.tokens.length);
  });
  combat.order=tokens.map(token=>token.id);
  combat.index=active && combat.order.includes(active)?combat.order.indexOf(active):Math.min(combat.index,Math.max(0,combat.order.length-1));
  if(!combat.order.length)combat.active=false;
}
function roll(formula,limit=20) {
  if (typeof formula !== 'string') throw new RoomError('Enter dice such as 1d20 or 2d6+3.');
  const pattern=limit>20?/^(\d{1,3})d(2|3|4|6|8|10|12|20|100)([+-]\d{1,4})?$/:/^(\d{1,2})d(4|6|8|10|12|20|100)([+-]\d{1,2})?$/;
  const match = pattern.exec(formula.replace(/\s/g,''));
  if (!match || +match[1]<1 || +match[1]>limit) throw new RoomError('Choose a supported dice expression within the dice limit.');
  const count=+match[1], sides=+match[2], modifier=+(match[3] || 0), rolls=[];
  // Rejection sampling avoids modulo bias in dice results.
  const cutoff = Math.floor(4294967296/sides)*sides;
  for (let i=0;i<count;i++) {
    let n; do {n=crypto.getRandomValues(new Uint32Array(1))[0];} while (n>=cutoff);
    rolls.push(n%sides+1);
  }
  return {formula:match[0],rolls,modifier,total:rolls.reduce((a,b)=>a+b,modifier)};
}
export const Adventure=createAdventure({RoomError,numeric,whole,label,flag,uid,addLog,canEditStats,tokenById,roll,damagePlan,templateFrom,isRevealed,orderCombat});
function checkResourceRevision(token,command){
  if(['hp','maxHp','resources'].some(key=>key in command) && (command.expectedResourceRevision ?? 0)!==token.resourceRevision)throw new RoomError('Health changed at the table. Apply the newer resource revision first.',409);
}
export function applyCommand(room,actor,command,runtime={}) {
  if (!command || typeof command !== 'object' || Array.isArray(command)) throw new RoomError('Invalid game action.');
  const scene=room.scene;
  if(['spatial.activate','spatial.range','spatial.clear'].includes(command.type)){
    const token=tokenById(room,command.id);
    if(!canEditStats(token,actor))throw new RoomError('Only the token owner can edit these light and sense sources.',403);
    checkProfileRevision(token,command);
    if(command.type==='spatial.clear')clearSpatial(token);
    else if(command.type==='spatial.activate'){
      const eligible=manualSpatialIds(token.spatialProfile,token.spatialRangeOverrides);
      if(!eligible.has(command.activationId))throw new RoomError('Choose a current manual light or sense source.');
      const active=flag(command.active),ids=new Set(token.activeSpatialSources);
      active?ids.add(command.activationId):ids.delete(command.activationId);token.activeSpatialSources=[...ids];
    }else{
      const id=command.activationId;
      if(typeof id!=='string' || !Object.hasOwn(spatialCall(()=>normalizeSpatialRangeOverrides({[id]:0},token.spatialProfile)),id))throw new RoomError('Choose a current source with an unknown range.');
      const overrides={...token.spatialRangeOverrides};
      if(command.range===null)delete overrides[id];else overrides[id]=numeric(command.range,0,999999,'Sense or light range');
      const normalized=spatialCall(()=>normalizeSpatialRangeOverrides(overrides,token.spatialProfile));
      const eligible=manualSpatialIds(token.spatialProfile,normalized);
      if(!sameSpatial(normalized,token.spatialRangeOverrides)){
        token.spatialRangeOverrides=normalized;token.activeSpatialSources=token.activeSpatialSources.filter(value=>eligible.has(value));advanceProfile(token);
      }
    }
    checkLightLimit(scene);return;
  }
  let visibility;
  if(Adventure.handle(room,actor,command,{...runtime,canSeePoint:point=>(visibility ??= actorVisibility(scene,actor,runtime)).canSeePoint(point)}))return;
  if(command.type==='chat.send'){
    if(typeof command.text!=='string' || !command.text.trim() || command.text.length>1000)throw new RoomError('Enter a message of 1-1,000 characters.');
    const text=command.text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'').trim();
    if(!text)throw new RoomError('Enter a message.');
    addLog(room,{kind:'chat',name:actor.name,actorId:actor.id,text});return;
  }
  if (command.type === 'token.move') {
    Adventure.move(room,actor,command,false,runtime);
    return;
  }
  if (command.type === 'dice.roll') {
    addLog(room,{kind:'roll',name:actor.name,...roll(command.formula)});
    return;
  }
  if(command.type==='combat.set' || command.type==='combat.roll'){
    const t=tokenById(room,command.id);
    if(actor.role!=='dm' && t.ownerId!==actor.id)throw new RoomError('You can only change initiative for your own tokens.',403);
    if(command.type==='combat.set'){
      t.initiative=command.value===null?null:whole(command.value,-999,999,'Initiative');
    }else{
      const modifier=whole(command.modifier ?? 0,-99,99,'Initiative bonus');
      t.initiative=roll('1d20'+(modifier>=0?'+':'')+modifier).total;
      addLog(room,{kind:'system',tokenId:t.id,text:t.name+' rolled initiative: '+t.initiative});
    }
    orderCombat(scene);return;
  }
  if (command.type === 'token.share') {
    const t=tokenById(room,command.id);
    if (!t.ownerId || t.ownerId!==actor.id) throw new RoomError('Only the player who owns this token can share its stats.',403);
    t.shareWithDM=flag(command.enabled);return;
  }
  if (command.type === 'template.add') {
    if((scene.templates || []).length>=32)throw new RoomError('Remove a spell area before adding more (32 per scene).');
    const area=templateFrom(command.template,scene,actor.id);
    if(actor.role!=='dm' && !isRevealed(scene,area.x,area.y))throw new RoomError('Place spell areas inside the revealed map.',403);
    scene.templates ??= [];scene.templates.push(area);return;
  }
  if (command.type === 'template.delete') {
    const area=scene.templates?.find(area=>area.id===command.id);
    if(!area)throw new RoomError('That spell area has already been removed.',404);
    if(actor.role!=='dm' && area.ownerId!==actor.id)throw new RoomError('You can only remove your own spell areas.',403);
    scene.templates=scene.templates.filter(area=>area.id!==command.id);return;
  }
  if (command.type === 'token.stats') {
    const t=tokenById(room,command.id);
    if (!canEditStats(t,actor)) throw new RoomError('Only the token owner can edit these private stats.',403);
    checkResourceRevision(t,command);
    const before=copy(t);
    const fields={};
    for (const key of ['hp','maxHp','speed','movementProfile','resources','bars','barsCustomized','statblock','size','sizeCategory']) if (key in command) fields[key]=command[key];
    if('bars' in fields && !('barsCustomized' in fields))fields.barsCustomized=true;
    if('speed' in fields && !fields.movementProfile)fields.movementProfile={...t.movementProfile,speeds:{...t.movementProfile.speeds,walk:fields.speed}};
    Object.assign(t,tokenFrom(markMonsterEdits(t,{...t,...fields}),scene));Adventure.afterStats(room,t,before);return;
  }
  if (command.type === 'token.update') {
    const t=tokenById(room,command.id),dm=actor.role==='dm',fields={};
    const before=copy(t);
    if (!dm && t.ownerId!==actor.id) throw new RoomError('You can only edit your own tokens.',403);
    const structural=['kind','hidden','ownerId','senseTraits','grantedSenses'];
    if (!dm && structural.some(key => key in command)) throw new RoomError('Only the DM can change token ownership and visibility.',403);
    const stats=['hp','maxHp','speed','movementProfile','resources','bars','barsCustomized','statblock','spatialProfile'];
    if (stats.some(key => key in command) && !canEditStats(t,actor)) throw new RoomError('Only the token owner can edit these private stats.',403);
    checkResourceRevision(t,command);
    if('spatialProfile' in command)checkProfileRevision(t,command);
    for (const key of ['name','color','size','sizeCategory',...(dm?structural:[]),...stats]) if (key in command) fields[key]=command[key];
    if('bars' in fields && !('barsCustomized' in fields))fields.barsCustomized=true;
    if (fields.ownerId && !room.players.some(p=>p.id===fields.ownerId)) throw new RoomError('Select a player who has joined the game.');
    // Reassignment must never expose the previous player's private character.
    const next={...t,...fields};
    // Profile changes prune selections before the strict persisted-token boundary.
    next.spatialProfile=t.spatialProfile;
    if('spatialProfile' in fields)updateSpatialProfile(next,fields.spatialProfile);
    if('speed' in fields && !fields.movementProfile)next.movementProfile={...t.movementProfile,speeds:{...t.movementProfile.speeds,walk:fields.speed}};
    if('size' in fields && !('sizeCategory' in fields))delete next.sizeCategory;
    if (t.ownerId && 'ownerId' in fields && fields.ownerId!==t.ownerId) clearPrivateStats(next);
    else if('ownerId' in fields && fields.ownerId!==t.ownerId)clearSpatial(next);
    if('ownerId' in fields && fields.ownerId!==t.ownerId){next.pendingMove=null;next.motion=null;}
    Object.assign(t,tokenFrom(next,scene));checkLightLimit(scene);Adventure.afterStats(room,t,before);orderCombat(scene);return;
  }
  if(command.type==='token.conditions.sync'){
    const t=tokenById(room,command.id);
    if(!canEditStats(t,actor))throw new RoomError('Only the token owner can sync character conditions.',403);
    if(command.expectedRevision!==t.conditionsRevision)throw new RoomError('Conditions changed at the table. Apply the newer condition revision first.',409);
    const before=copy(t.conditions);t.conditions=conditionsFrom(command.conditions);t.conditionsRevision++;Adventure.afterConditions(room,t,before);orderCombat(scene);return;
  }
  requireDM(actor);
  switch (command.type) {
    case 'scene.ambient':
      if(!['daylight','dim','darkness','magical'].includes(command.ambient))throw new RoomError('Choose a listed ambient light.');
      scene.ambient=command.ambient;break;
    case 'light.add': {
      const light={id:uid(),x:numeric(command.x,0,scene.width-1,'Light X'),y:numeric(command.y,0,scene.height-1,'Light Y'),range:numeric(command.range,Number.MIN_VALUE,999999,'Light range')};
      scene.lights.push(light);checkLightLimit(scene);break;
    }
    case 'light.update': {
      const light=scene.lights.find(row=>row.id===command.id);if(!light)throw new RoomError('That scene light was removed.',404);
      if(!['x','y','range'].some(key=>key in command))throw new RoomError('Choose light coordinates or range to update.');
      if('x' in command)light.x=numeric(command.x,0,scene.width-1,'Light X');
      if('y' in command)light.y=numeric(command.y,0,scene.height-1,'Light Y');
      if('range' in command)light.range=numeric(command.range,Number.MIN_VALUE,999999,'Light range');break;
    }
    case 'light.delete':
      if(!scene.lights.some(row=>row.id===command.id))throw new RoomError('That scene light was removed.',404);
      scene.lights=scene.lights.filter(row=>row.id!==command.id);break;
    // One gesture can split many walls. Validate the complete replacement
    // before publishing anything, including when restoring an earlier edit.
    case 'walls.patch': {
      checkSpatialRevision(scene,command);
      const {remove,walls,doors}=command;
      if(![remove,walls,doors].every(Array.isArray) || remove.length>512 ||
          walls.length+doors.length>512 || !remove.length && !walls.length && !doors.length)
        throw new RoomError('Choose a wall edit within the 512-edge limit.');
      const discard=new Set(remove);
      const keepWalls=scene.walls.filter(w=>!discard.has(w.id));
      const keepDoors=scene.doors.filter(d=>!discard.has(d.id));
      if(discard.size!==remove.length || scene.walls.length+scene.doors.length-keepWalls.length-keepDoors.length!==remove.length)
        throw new RoomError('The selected edges have changed. Select them again.',409);
      const groupId=uid();
      const identified=row=>({...row,id:row?.id===undefined?uid():row.id});
      const additions=walls.map(row=>identified(row?.id===undefined?{groupId,...row}:row));
      setBoundaries(scene,keepWalls.concat(additions),keepDoors.concat(doors.map(identified)));
      advanceSpatialRevision(scene);break;
    }
    case 'walls.add': {
      if(!Array.isArray(command.segments) || !command.segments.length || command.segments.length>32)throw new RoomError('Draw between 1 and 32 wall segments at a time.');
      const groupId=uid(),rows=command.segments.map(segment=>({id:uid(),groupId,a:segment?.a,b:segment?.b}));
      setBoundaries(scene,[...scene.walls,...rows],scene.doors);advanceSpatialRevision(scene);break;
    }
    case 'wall.traits': {
      checkSpatialRevision(scene,command);
      if(Object.keys(command).some(key=>!['type','id','hidden','trapped','expectedSpatialRevision','requestId'].includes(key)))throw new RoomError('Unexpected wall trait field.');
      const current=scene.walls.find(wall=>wall.id===command.id);
      if(!current)throw new RoomError('That wall has already been removed.',404);
      const hidden=flag(command.hidden),trapped=flag(command.trapped);
      if(!!current.hidden===hidden && !!current.trapped===trapped)break;
      scene.walls=wallsFrom(scene.walls.map(wall=>wall===current?{...wall,hidden,trapped}:wall),scene);
      advanceSpatialRevision(scene);break;
    }
    case 'wall.update': {
      checkSpatialRevision(scene,command);
      const index=scene.walls.findIndex(wall=>wall.id===command.id);
      if(index<0)throw new RoomError('That wall has already been removed.',404);
      const before=scene.walls[index],walls=wallsFrom(scene.walls.map((wall,i)=>i===index?{...wall,a:command.a,b:command.b}:wall),scene),after=walls[index];
      if(before.a.x!==after.a.x || before.a.y!==after.a.y || before.b.x!==after.b.x || before.b.y!==after.b.y){scene.walls=walls;advanceSpatialRevision(scene);}
      break;
    }
    case 'wall.delete': {
      checkSpatialRevision(scene,command);
      if(!scene.walls.some(wall=>wall.id===command.id))throw new RoomError('That wall has already been removed.',404);
      scene.walls=scene.walls.filter(wall=>wall.id!==command.id);advanceSpatialRevision(scene);break;
    }
    case 'wall.cut': {
      checkSpatialRevision(scene,command);
      if(Object.keys(command).some(key=>!['type','id','from','to','asDoor','expectedSpatialRevision','requestId'].includes(key)))throw new RoomError('A wall cut accepts only its edge and opening.');
      const index=scene.walls.findIndex(wall=>wall.id===command.id);if(index<0)throw new RoomError('That wall has already been removed.',404);
      const from=numeric(command.from,0,1,'Opening start'),to=numeric(command.to,0,1,'Opening end');
      if(from>=to)throw new RoomError('Choose an opening with length.');
      const wall=scene.walls[index],a=wallPoint(wall,from),b=wallPoint(wall,to);
      const same=(a,b)=>a.x===b.x && a.y===b.y,pieces=[];
      if(same(a,b))throw new RoomError('Choose an opening with length.');
      if(!same(wall.a,a))pieces.push({...wall,b:a});
      if(!same(b,wall.b))pieces.push({...wall,id:pieces.length?uid():wall.id,a:b});
      const doors=command.asDoor!==undefined && flag(command.asDoor)?[...scene.doors,{id:uid(),a,b,open:true}]:scene.doors;
      setBoundaries(scene,[...scene.walls.slice(0,index),...pieces,...scene.walls.slice(index+1)],doors);
      advanceSpatialRevision(scene);break;
    }
    case 'door.add':
    case 'door.set':
    case 'door.delete': {
      checkSpatialRevision(scene,command);
      const {type}=command;
      const fields=type==='door.add'?['a','b']:type==='door.set'?['id','open']:['id'];
      if(Object.keys(command).some(key=>!['type','expectedSpatialRevision','requestId',...fields].includes(key)))throw new RoomError('Unexpected door field.');
      if(type==='door.add'){
        setBoundaries(scene,scene.walls,[...scene.doors,{id:uid(),a:command.a,b:command.b,open:true}]);
      }else{
        const door=scene.doors.find(d=>d.id===command.id);
        if(!door)throw new RoomError('That door has been removed.',404);
        if(type==='door.delete')scene.doors=scene.doors.filter(d=>d!==door);
        else {
          const open=flag(command.open);if(door.open===open)break;
          door.open=open;
        }
      }
      advanceSpatialRevision(scene);break;
    }
    case 'token.condition': {
      const token=tokenById(room,command.id),action=command.action || 'add';
      if(action==='clear-all'){const before=copy(token.conditions);token.conditions=[];token.conditionsRevision++;Adventure.afterConditions(room,token,before);orderCombat(scene);break;}
      if(!['add','remove','clear','set'].includes(action))throw new RoomError('Choose a condition action.');
      const raw=command.condition;
      if(!raw || typeof raw!=='object' || Array.isArray(raw))throw new RoomError('Choose a condition.');
      const parsed=conditionsFrom([{...raw,stacks:action==='clear' || action==='remove'?1:raw.stacks ?? 1}])[0];
      const before=copy(token.conditions),rows=copy(token.conditions),index=rows.findIndex(row=>row.id===parsed.id),previous=index<0?null:rows[index];
      if(action==='add' && ['charmed','hypnotized','enraged'].includes(parsed.id) && Conditions.has(rows,'clarity'))throw new RoomError('Clarity prevents becoming '+parsed.name+'.');
      const stacks=action==='clear'?0:action==='remove'?(previous?.stacks || 0)-1:action==='set'?parsed.stacks:(previous?.stacks || 0)+parsed.stacks;
      if(stacks<=0){if(index>=0)rows.splice(index,1);}
      else {const next=conditionsFrom([{...previous,...parsed,blocksMovement:raw.blocksMovement ?? previous?.blocksMovement ?? parsed.blocksMovement,notes:raw.notes ?? previous?.notes ?? parsed.notes,stacks}])[0];if(index<0)rows.push(next);else rows[index]=next;}
      token.conditions=conditionsFrom(rows);token.conditionsRevision++;Adventure.afterConditions(room,token,before);orderCombat(scene);break;
    }
    case 'token.damage': {
      const token=tokenById(room,command.id);
      const before=copy(token);
      if(!canEditStats(token,actor))throw new RoomError('Apply automatic damage to a GM-controlled token. Players adjust their own tokens.',403);
      const amount=whole(command.amount,1,999999,'Damage'),plan=damagePlan(token,amount);
      for(const pool of plan.pools)if(pool.key==='hp')token.hp=pool.after;else token.resources[pool.key].current=pool.after;
      token.resourceRevision++;Adventure.afterStats(room,token,before);
      const spent=plan.pools.map(pool=>pool.label+' '+pool.spent).join(', ');
      addLog(room,{kind:'damage',privateTo:actor.id,tokenId:token.id,text:token.name+': '+amount+' damage ('+spent+')'+(plan.remaining?'; '+plan.remaining+' excess damage.':'.')});
      break;
    }
    case 'note.save': {
      scene.notes ??= [];
      const index=command.id===undefined?-1:scene.notes.findIndex(note=>note.id===command.id);
      if(command.id!==undefined && index<0)throw new RoomError('That note has already been removed.',404);
      if(index<0 && scene.notes.length>=20)throw new RoomError('Use up to 20 campaign notes.');
      const note=noteFrom(command);
      if(index<0)scene.notes.push(note);else scene.notes[index]=note;
      break;
    }
    case 'note.delete': {
      if(!(scene.notes || []).some(note=>note.id===command.id))throw new RoomError('That note has already been removed.',404);
      scene.notes=scene.notes.filter(note=>note.id!==command.id);break;
    }
    case 'room.rename': room.name=label(command.name,'Untitled game'); scene.name=room.name; break;
    case 'player.remove': {
      const player=room.players.find(p=>p.id===command.id);
      if(!player)throw new RoomError('That guest is no longer at this table.',404);
      room.players=room.players.filter(p=>p.id!==command.id);
      for(const [hash,guest] of Object.entries(room.auth.guests))if(guest.id===command.id)delete room.auth.guests[hash];
      for(const token of scene.tokens)if(token.ownerId===command.id){clearPrivateStats(token);token.ownerId=null;}
      scene.templates=(scene.templates || []).filter(area=>area.ownerId!==command.id);
      for(const trap of scene.traps)if(trap.ownerId===command.id)trap.ownerId='dm';
      for(const effect of scene.effects)if(effect.ownerId===command.id)effect.ownerId='dm';
      addLog(room,{kind:'system',text:`${player.name} was removed from the guest list. Their tokens remain on the map.`});
      break;
    }
    case 'token.add': {
      if (scene.tokens.length>=LIMITS.tokens) throw new RoomError('A scene supports up to 128 tokens.');
      const t=tokenFrom(command.token || command,scene);
      if (scene.tokens.some(existing=>existing.id === t.id)) t.id=uid();
      if (t.ownerId && !room.players.some(p=>p.id===t.ownerId)) throw new RoomError('Select a player who has joined the game.');
      if(t.ownerId)clearSpatial(t);
      scene.tokens.push(t);checkLightLimit(scene);orderCombat(scene);break;
    }
    case 'token.delete': {
      tokenById(room,command.id);
      scene.tokens=scene.tokens.filter(t=>t.id!==command.id);
      scene.effects=scene.effects.filter(effect=>effect.tokenId!==command.id);
      scene.events=scene.events.filter(event=>event.tokenId!==command.id);
      for(const trap of scene.traps)if(trap.tokenId===command.id){trap.tokenId='';trap.ignoreOwner=false;if(trap.pending){trap.pending=false;trap.armed=false;}}
      for(const token of scene.tokens){for(const [id,timer] of Object.entries(token.conditionTimers))if(timer.anchorId===command.id)delete token.conditionTimers[id];if(token.mobilityGrantTimer?.anchorId===command.id)token.mobilityGrantTimer=null;}
      const active=scene.combat.order[scene.combat.index];
      scene.combat.order=scene.combat.order.filter(id=>id!==command.id);
      scene.combat.index=Math.max(0,scene.combat.order.indexOf(active));
      if (!scene.combat.order.length) scene.combat.active=false;
      break;
    }
    case 'fog.set': scene.fog.enabled=flag(command.enabled); break;
    case 'fog.reveal-map': scene.revealMap=flag(command.enabled); break;
    case 'fog.remember-terrain':
      if(Object.keys(command).some(key=>!['type','enabled','requestId'].includes(key)))throw new RoomError('Remember terrain accepts only its enabled setting.');
      scene.rememberTerrain=flag(command.enabled);break;
    case 'fog.reset-exploration':
      if(Object.keys(command).some(key=>!['type','requestId'].includes(key)))throw new RoomError('Clear exploration accepts no additional settings.');
      scene.explorationTiles=true;scene.explorationId=uid();break;
    case 'fog.paint': {
      if (!Array.isArray(command.cells) || command.cells.length>SMALL_GRID) throw new RoomError('Invalid fog brush stroke.');
      const reveal=flag(command.reveal);
      if(scene.fog.pages){
        for(const c of command.cells)whole(c,0,cellCount(scene)-1,'Map cell');
        scene.fog=paintCells(scene.fog,command.cells,reveal);break;
      }
      const cells=new Set(scene.fog.revealed);
      for (const c of command.cells) { whole(c,0,cellCount(scene)-1,'Map cell'); reveal ? cells.add(c) : cells.delete(c); }
      scene.fog.revealed=[...cells].sort((a,b)=>a-b); break;
    }
    case 'fog.all':
      scene.fog=emptyFog(scene,flag(command.reveal));break;
    case 'scene.grid': {
      const before=[scene.gridSize,scene.distancePerSquare,scene.distanceUnit];
      const grid=whole(command.gridSize ?? scene.gridSize,2,160,'Grid size');
      if (Math.ceil(scene.width/grid)*Math.ceil(scene.height/grid)>LIMITS.cells) throw new RoomError('Choose a larger grid size.');
      if (grid!==scene.gridSize) {
        scene.gridSize=grid;scene.fog=emptyFog(scene,false);scene.explorationTiles=true;scene.explorationId=uid();
        for(const token of scene.tokens)if(!token.positionFree)Object.assign(token,snapToken(scene,token,token));
      }
      if (command.showGrid!==undefined) scene.showGrid=flag(command.showGrid);
      if (command.gridOpacity!==undefined) scene.gridOpacity=numeric(command.gridOpacity,.2,.9,'Grid contrast');
      if (command.distancePerSquare!==undefined) scene.distancePerSquare=numeric(command.distancePerSquare,.01,10000,'Distance per square');
      if (command.distanceUnit!==undefined) {
        if (!['ft','m'].includes(command.distanceUnit)) throw new RoomError('Choose feet or meters for the map scale.');
        scene.distanceUnit=command.distanceUnit;
      }
      if(before.some((value,i)=>value!==[scene.gridSize,scene.distancePerSquare,scene.distanceUnit][i]))advanceSpatialRevision(scene);
      break;
    }
    case 'combat.start': {
      if(scene.combat.active)throw new RoomError('Initiative is already running.',409);
      orderCombat(scene);
      if(!scene.combat.order.length)throw new RoomError('Add a visible token before starting initiative.');
      Object.assign(scene.combat,{active:true,index:0,round:1});break;
    }
    case 'combat.next': {
      Adventure.nextTurn(room);
      break;
    }
    case 'combat.end': scene.combat.active=false; break;
    default: throw new RoomError('Unknown game action.');
  }
  if(command.type==='combat.start'){
    addLog(room,{kind:'event',text:'Round 1 begins.'});
    for(const token of scene.tokens)Adventure.hooks(room,'round-start',token);
    Adventure.startTurn(room);
  }
}

export function validateImage(data) {
  if (typeof data !== 'string' || data.length>LIMITS.image || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new RoomError('Use a PNG, JPEG or WebP image under 1 MB after compression.');
  }
  return data;
}
export function importedScene(raw) {
  if (!raw || typeof raw !== 'object' || !raw.fog || !Array.isArray(raw.tokens)) throw new RoomError('The campaign has no valid scene.');
  const scene={name:label(raw.name,'Imported scene'),width:whole(raw.width,100,4096,'Map width'),
    height:whole(raw.height,100,4096,'Map height'),gridSize:whole(raw.gridSize,2,160,'Grid size'),
    showGrid:flag(raw.showGrid),gridOpacity:numeric(raw.gridOpacity ?? .6,.2,.9,'Grid contrast'),
    distancePerSquare:numeric(raw.distancePerSquare ?? 5,.01,10000,'Distance per square'),
    distanceUnit:raw.distanceUnit==='m'?'m':'ft',mapAsset:'sample',fog:{enabled:flag(raw.fog.enabled),revealed:[]},tokens:[],
    templates:[],notes:[],walls:[],spatialRevision:0,lights:raw.lights,ambient:raw.ambient,revealMap:raw.revealMap,rememberTerrain:raw.rememberTerrain,explorationId:uid(),combat:{active:false,order:[],index:0,round:1}};
  if (cellCount(scene)>LIMITS.cells || raw.tokens.length>LIMITS.tokens || !Array.isArray(raw.fog.revealed) || raw.fog.revealed.length>SMALL_GRID) {
    throw new RoomError('The imported scene exceeds the table limits.');
  }
  scene.fog.revealed=[...new Set(raw.fog.revealed.map(c=>whole(c,0,cellCount(scene)-1,'Map cell')))];
  if(raw.explorationTiles!==undefined)scene.explorationTiles=flag(raw.explorationTiles);
  if(cellCount(scene)>SMALL_GRID){
    if(!scene.explorationTiles || !raw.fog.pages || typeof raw.fog.pages!=='object' || Array.isArray(raw.fog.pages) || scene.fog.revealed.length)
      throw new RoomError('Invalid large map fog.');
    scene.fog=emptyFog(scene,flag(raw.fog.open));
    for(const [key,row] of Object.entries(raw.fog.pages)){
      if(!/^(0|[1-9][0-9]{0,3})$/.test(key) || +key*1024>=cellCount(scene) || !Array.isArray(row) || row.length!==32)
        throw new RoomError('Invalid fog page.');
      scene.fog.pages[key]=row.map((value,i)=>{
        const bits=Math.max(0,cellCount(scene)-(+key*1024+i*32));
        return whole(value,bits>=32?-2147483648:0,bits>=32?2147483647:2**bits-1,'Fog word');
      });
    }
  }
  scene.walls=raw.walls;scene.doors=raw.doors;
  spatialDefaults(scene);
  scene.tokens=raw.tokens.map(t=>{
    const source=t.hp===null && t.maxHp===null
      ? {...t,hp:20,maxHp:20,bars:undefined,barsCustomized:false,resources:undefined,statblock:null,resourceRevision:0}
      : t;
    return tokenFrom(source,scene);
  });
  checkLightLimit(scene);
  for(const token of scene.tokens){if(token.ownerId)clearSpatial(token);token.ownerId=null;token.shareWithDM=false;}
  if (new Set(scene.tokens.map(t=>t.id)).size!==scene.tokens.length) throw new RoomError('The campaign has duplicate token IDs.');
  if(raw.templates!==undefined){
    if(!Array.isArray(raw.templates) || raw.templates.length>32)throw new RoomError('The campaign has too many spell areas.');
    scene.templates=raw.templates.map(area=>templateFrom(area,scene,'dm'));
  }
  if(raw.notes!==undefined){
    if(!Array.isArray(raw.notes) || raw.notes.length>20)throw new RoomError('Use up to 20 campaign notes.');
    scene.notes=raw.notes.map(noteFrom);
    if(new Set(scene.notes.map(note=>note.id)).size!==scene.notes.length)throw new RoomError('Duplicate campaign note IDs.');
  }
  Adventure.importScene(scene,raw);return scene;
}
