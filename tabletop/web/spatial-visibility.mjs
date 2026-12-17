import {createSpatialIndex,lineOfSight,rayHit} from './spatial-geometry.mjs';

const PHYSICAL_LOS=Symbol('physical point LOS');
const TAU=Math.PI*2,CIRCLE_RAYS=128,ANGLE_OFFSET=1e-7,MAX_RAYS=4096;
const finite=(value,name)=>{if(!Number.isFinite(value))throw new TypeError(name+' must be finite.');return value;};
function mapBounds(bounds){
  const width=finite(bounds?.width,'Map width'),height=finite(bounds?.height,'Map height');
  if(width<=0 || height<=0 || !Number.isFinite(Math.hypot(width,height)))throw new RangeError('Map bounds must be positive and finite.');
  return {width,height};
}
const validPoint=(p,bounds)=>Number.isFinite(p?.x) && Number.isFinite(p?.y) && (p.z===undefined || Number.isFinite(p.z)) && p.x>=0 && p.y>=0 && p.x<=bounds.width && p.y<=bounds.height;
const player=actor=>actor?.role==='player' && typeof actor.id==='string' && actor.id.length>0;
const validIndex=index=>{if(typeof index?.query!=='function')throw new TypeError('Use a spatial index.');return index;};

/** Caller-owned physical-only LRU. Byte charges include UTF-16 keys and a fixed entry allowance. */
export function createVisibilityCache({maxBytes=8*1024*1024,maxEntries=4096}={}){
  for(const [name,value] of Object.entries({maxBytes,maxEntries}))if(!Number.isSafeInteger(value) || value<0)throw new RangeError(name+' must be a nonnegative safe integer.');
  const entries=new Map();let indexIdentity=null,bytes=0,hits=0,misses=0;
  const empty=()=>{entries.clear();bytes=0;};
  return Object.freeze({
    clear(){empty();indexIdentity=null;hits=0;misses=0;},
    stats(){return {entries:entries.size,bytes,hits,misses};},
    [PHYSICAL_LOS](index,from,to){
      if(index!==indexIdentity){empty();indexIdentity=index;}
      const a=from.x+','+from.y,b=to.x+','+to.y,key=a<b?a+'|'+b:b+'|'+a;
      if(entries.has(key)){
        const row=entries.get(key);entries.delete(key);entries.set(key,row);hits++;return row.visible;
      }
      misses++;const visible=lineOfSight(index,from,to),cost=256+key.length*2;
      if(maxEntries && cost<=maxBytes){
        while(entries.size>=maxEntries || bytes+cost>maxBytes){const oldest=entries.keys().next().value;bytes-=entries.get(oldest).cost;entries.delete(oldest);}
        entries.set(key,{visible,cost});bytes+=cost;
      }
      return visible;
    }
  });
}

/** Keep live authorization inputs separate from immutable physical geometry and its memo. */
export function createVisibilityContext({scene,index,cache}={}){
  mapBounds(scene);finite(scene.gridSize,'Grid size');if(scene.gridSize<=0)throw new RangeError('Grid size must be positive.');
  index=validIndex(index ?? createSpatialIndex({walls:scene.walls || [],bounds:scene,revision:scene.spatialRevision ?? 0}));
  cache ??= createVisibilityCache();if(typeof cache[PHYSICAL_LOS]!=='function')throw new TypeError('Use a visibility cache.');
  return Object.freeze({scene,index,cache});
}

function manuallyRevealed(scene,p){
  if(!scene.fog?.enabled)return true;
  const columns=Math.ceil(scene.width/scene.gridSize),rows=Math.ceil(scene.height/scene.gridSize);
  // Inclusive outer map edges belong to their last physical cell, never the next row/column.
  const x=Math.min(columns-1,Math.floor(p.x/scene.gridSize)),y=Math.min(rows-1,Math.floor(p.y/scene.gridSize));
  return Array.isArray(scene.fog.revealed) && scene.fog.revealed.includes(y*columns+x);
}

/** Daylight normal vision: manual fog plus current owned, nonhidden observers and opaque LOS. */
export function canActorSeePoint(context,actor,p){
  const {scene,index,cache}=context;
  if(!validPoint(p,scene))return false;
  if(actor?.role==='dm')return true;
  if(!player(actor) || !manuallyRevealed(scene,p))return false;
  return (scene.tokens || []).some(observer=>!observer.hidden && observer.ownerId===actor.id && validPoint(observer,scene) && cache[PHYSICAL_LOS](index,observer,p));
}

/** Ownership preserves the body itself without turning that exception into terrain visibility. */
export function canActorSeeEntity(context,actor,entity){
  if(!entity || typeof entity!=='object')return false;
  if(actor?.role==='dm')return true;
  if(!player(actor) || entity.hidden || !validPoint(entity,context.scene))return false;
  return entity.ownerId===actor.id || canActorSeePoint(context,actor,entity);
}

/** A bounded visual silhouette; exact entity authorization continues to use physical LOS. */
export function castVisibility(index,{origin,radius,bounds}={}){
  validIndex(index);const rectangle=mapBounds(bounds);finite(radius,'Vision radius');
  if(radius<0 || !validPoint(origin,rectangle))throw new RangeError('Use a nonnegative radius and an origin within the map.');
  const center={x:origin.x,y:origin.y};
  if(!radius)return {points:[center],rayCount:0};
  const angles=new Set();
  const add=angle=>angles.add((angle%TAU+TAU)%TAU);
  const aim=p=>{
    if(p.x===center.x && p.y===center.y)return;
    const angle=Math.atan2(p.y-center.y,p.x-center.x);add(angle-ANGLE_OFFSET);add(angle);add(angle+ANGLE_OFFSET);
  };
  for(let i=0;i<CIRCLE_RAYS;i++)add(i*TAU/CIRCLE_RAYS);
  for(const corner of [{x:0,y:0},{x:rectangle.width,y:0},{x:rectangle.width,y:rectangle.height},{x:0,y:rectangle.height}])aim(corner);
  const candidates=index.query({minX:Math.max(0,center.x-radius),minY:Math.max(0,center.y-radius),maxX:Math.min(rectangle.width,center.x+radius),maxY:Math.min(rectangle.height,center.y+radius)});
  if(candidates.length>512)throw new RangeError('Use at most 512 wall segments.');
  for(const wall of candidates){aim(wall.a);aim(wall.b);}
  // 128 base rays + 12 corner rays + 3072 endpoint rays at the canonical 512-wall limit.
  if(angles.size>MAX_RAYS)throw new RangeError('Visibility ray budget exceeded.');
  const points=[...angles].sort((a,b)=>a-b).map(angle=>{
    let dx=Math.cos(angle),dy=Math.sin(angle);
    if(Math.abs(dx)<1e-14)dx=0;if(Math.abs(dy)<1e-14)dy=0;
    const horizontal=dx>0?(rectangle.width-center.x)/dx:dx<0?-center.x/dx:Infinity;
    const vertical=dy>0?(rectangle.height-center.y)/dy:dy<0?-center.y/dy:Infinity;
    const distance=Math.min(radius,horizontal,vertical);
    const hit=rayHit(index,{origin:center,direction:{x:dx,y:dy},maxDistance:distance});
    const p=hit?.point || {x:center.x+dx*distance,y:center.y+dy*distance};
    return {x:Math.max(0,Math.min(rectangle.width,p.x)),y:Math.max(0,Math.min(rectangle.height,p.y))};
  });
  return {points,rayCount:angles.size};
}
