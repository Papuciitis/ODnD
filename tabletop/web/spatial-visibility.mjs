import {sceneIndex,lineOfSight,rayHit} from './spatial-geometry.mjs';
import {tokenRadius} from './grid.mjs';
import {effectiveSpatialProfile,activeSpatialSenses,targetTraits} from './spatial-sources.mjs';

const PHYSICAL_LOS=Symbol('physical point LOS');
const ILLUMINATION=Symbol('illumination'),LIGHT_ID=Symbol('opaque light identity'),LIGHT_SOURCES=Symbol('current opaque light sources');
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

/** Caller-owned bounded LRU: physical answers, complete-set illumination and opaque identities. */
export function createVisibilityCache({maxBytes=8*1024*1024,maxEntries=24576}={}){
  for(const [name,value] of Object.entries({maxBytes,maxEntries}))if(!Number.isSafeInteger(value) || value<0)throw new RangeError(name+' must be a nonnegative safe integer.');
  const entries=new Map();let indexIdentity=null,bytes=0,hits=0,misses=0,lightHits=0,lightMisses=0,serial=0,geometryBytes=0;
  const empty=()=>{entries.clear();bytes=0;};
  const remove=key=>{bytes-=entries.get(key).cost;entries.delete(key);};
  const trim=()=>{
    while(entries.size && (entries.size>maxEntries || bytes+geometryBytes>maxBytes)){
      // Current identities share the same accounting, but expendable physical answers go first.
      // Explicitly tiny caller budgets still win if even the live identities cannot fit.
      let oldest=entries.keys().next().value;
      for(const [key,row] of entries)if(row.type!=='identity'){oldest=key;break;}
      remove(oldest);
    }
  };
  const read=key=>{const row=entries.get(key);if(row){entries.delete(key);entries.set(key,row);}return row;};
  const put=(key,value,type)=>{
    const cost=256+key.length*2+(typeof value==='string'?value.length*2:0);
    if(!maxEntries || cost+geometryBytes>maxBytes)return value;
    if(entries.has(key))remove(key);
    entries.set(key,{value,type,cost});bytes+=cost;trim();return value;
  };
  const use=index=>{
    if(index===indexIdentity)return;
    // Opaque identities survive geometry edits; physical and illumination answers do not.
    for(const [key,row] of entries)if(row.type!=='identity')remove(key);
    indexIdentity=index;
    // Conservatively reserve geometry payload while leaving tiny explicitly configured memo budgets usable.
    geometryBytes=Math.min(Math.floor(maxBytes/10),1024+(index.walls?.length || 0)*512);trim();
  };
  return Object.freeze({
    clear(){empty();indexIdentity=null;geometryBytes=0;hits=0;misses=0;lightHits=0;lightMisses=0;},
    stats(){let physicalEntries=0,physicalBytes=0;for(const row of entries.values())if(row.type==='physical'){physicalEntries++;physicalBytes+=row.cost;}return {entries:physicalEntries,bytes:physicalBytes,hits,misses};},
    metrics(){
      const byType={physical:0,illumination:0,signature:0,identity:0};for(const row of entries.values())byType[row.type]++;
      return {entries:entries.size,bytes,geometryBytes,totalBytes:bytes+geometryBytes,maxBytes,maxEntries,byType,lightHits,lightMisses};
    },
    [PHYSICAL_LOS](index,from,to){
      use(index);const a=from.x+','+from.y,b=to.x+','+to.y,key='p:'+(a<b?a+'|'+b:b+'|'+a),row=read(key);
      if(row){hits++;return row.value;}
      misses++;return put(key,lineOfSight(index,from,to),'physical');
    },
    [ILLUMINATION](index,signature){
      use(index);const signatureKey='s:'+signature;
      let group=read(signatureKey)?.value;
      if(group===undefined){group=++serial;put(signatureKey,group,'signature');}
      // Intern the complete set once per ephemeral query, rather than hashing its long key for each entity.
      return (point,compute)=>{
        use(index);const key='l:'+group+'|'+point.x+','+point.y,row=read(key);
        if(row){lightHits++;return row.value;}
        lightMisses++;return put(key,compute(),'illumination');
      };
    },
    [LIGHT_SOURCES](index,keys){
      use(index);if(keys.length>64)throw new RangeError('Use at most 64 active lights.');
      const current=new Set(keys.map(key=>'i:'+key));
      for(const [key,row] of entries)if(row.type==='identity' && !current.has(key))remove(key);
    },
    [LIGHT_ID](key){
      const name='i:'+key,row=read(name);return row?row.value:put(name,globalThis.crypto.randomUUID(),'identity');
    }
  });
}

/** Keep live authorization inputs separate from immutable physical geometry and its memo. */
export function createVisibilityContext({scene,index,cache}={}){
  mapBounds(scene);finite(scene.gridSize,'Grid size');if(scene.gridSize<=0)throw new RangeError('Grid size must be positive.');
  index=validIndex(index ?? sceneIndex(scene));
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

const visualKinds=new Set(['darkvision','darksight','truesight','lowlight','see-invisible','mistsight']);
const sonar=new Set(['blindsight','echosight']);
const terrain=new Set(['darkvision','darksight','truesight',...sonar]);
const targetKeys={aurasight:'aura',lifesight:'living',heatvision:'warm',bloodsense:'blood',
  movement:'moving',woodsense:'vegetation',websense:'web',scent:'scented',
  undeadsense:'undead',metalsense:'metal',electrolocation:'living',weakness:'wounded'};
const hasCondition=(token,id)=>(token.conditions || []).some(row=>row?.id===id);
// Earth contact is explicit: walk/climb at altitude zero, or burrowing. Flying/hovering/swimming never qualify.
const grounded=token=>token.mobility?.mode==='burrow' || ['walk','climb'].includes(token.mobility?.mode ?? 'walk') && (token.mobility?.z ?? token.z ?? 0)===0;
const constraintsAllow=(row,observer,target)=>!row.constraints?.imprecise &&
  (!(row.constraints?.hearing || row.kind==='echosight') || !hasCondition(observer,'deafened')) &&
  (!(row.constraints?.underwater || row.kind==='electrolocation') || targetTraits(observer).underwater) &&
  (!(row.constraints?.grounded || row.kind==='tremorsense') || grounded(observer) && (!target || grounded(target)));
const within=(a,b,radius)=>Math.hypot(a.x-b.x,a.y-b.y)<=radius;
const ambientFor=scene=>['darkness','dim','magical'].includes(scene.ambient)?scene.ambient:'daylight';
function pixelScale(scene){
  const scale=finite(scene.distancePerSquare ?? 5,'Map scale');if(scale<=0)throw new RangeError('Map scale must be positive.');
  return scene.gridSize/scale*(scene.distanceUnit==='m'?.3048:1);
}

function lightQuery(index,lights,ambient,cache){
  validIndex(index);
  if(!Array.isArray(lights) || lights.length>64)throw new RangeError('Use at most 64 active lights.');
  const copied=lights.map(row=>{
    const x=finite(row?.x,'Light X'),y=finite(row?.y,'Light Y'),radius=finite(row?.radius,'Light radius');
    if(radius<0)throw new RangeError('Light radius must be nonnegative.');
    return {id:String(row.id ?? ''),x,y,radius};
  });
  // All current permitted emitters and ambient are part of the final-answer key; never cache an actor decision.
  const signature=JSON.stringify([ambient,copied.map(row=>[row.id,row.x,row.y,row.radius]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]);
  const memo=ambient!=='daylight' && cache?cache[ILLUMINATION](index,signature):null;
  return point=>{
    if(!Number.isFinite(point?.x) || !Number.isFinite(point?.y))return false;
    if(ambient==='daylight' || ambient==='dim')return true;
    if(ambient==='magical')return false;
    const compute=()=>copied.some(light=>within(light,point,light.radius) && (cache?cache[PHYSICAL_LOS](index,light,point):lineOfSight(index,light,point)));
    return memo?memo(point,compute):compute();
  };
}

/** Physical world-pixel illumination only. Callers must supply the recipient's permitted emitter set. */
export function lightAtPoint(index,lights,point,ambient,cache){return lightQuery(index,lights,ambient,cache)(point);}

/** Ephemeral current-policy projection. Prepare once for one ordered actor read; never retain across views. */
export function visionForActor(context,actor){
  const {scene,index,cache}=context,ambient=ambientFor(scene),overview=actor?.role==='dm';
  const dto={overview,ambient,observers:[],senses:[],lights:[]};
  if(overview)return {dto,canSeePoint:p=>validPoint(p,scene),canSeeEntity:entity=>!!entity && typeof entity==='object'};
  if(!player(actor))return {dto,canSeePoint:()=>false,canSeeEntity:()=>false};
  if(!Array.isArray(scene.tokens || []) || (scene.tokens || []).length>128)throw new RangeError('Use at most 128 tokens.');
  const scale=pixelScale(scene),radius=Math.hypot(scene.width,scene.height),profiles=new Map();
  const getProfile=token=>{
    if(!profiles.has(token))profiles.set(token,effectiveSpatialProfile(token.spatialProfile ?? {},token.spatialRangeOverrides ?? {}));
    return profiles.get(token);
  };
  const observers=(scene.tokens || []).filter(t=>!t.hidden && t.ownerId===actor.id && validPoint(t,scene)).map(token=>{
    const profile=getProfile(token),blinded=hasCondition(token,'blinded');
    const active=activeSpatialSenses(profile,token.activeSpatialSources ?? []);
    for(const [kind,feet] of Object.entries(token.grantedSenses || {}))active.push({kind,range:{feet}});
    const senses=active.map(row=>({...row,radius:row.range.feet*scale})).filter(row=>row.radius>0 &&
      !(blinded && visualKinds.has(row.kind)) && !(ambient==='magical' && ['darkvision','lowlight'].includes(row.kind)) &&
      constraintsAllow({...row,constraints:{...row.constraints,imprecise:false}},token));
    return {token,normal:!blinded && token.normalVision!==false && profile.normalVision!==false,senses};
  });
  const los=(from,to)=>cache[PHYSICAL_LOS](index,from,to);
  const visualDomain=(observer,point)=>observer.normal || observer.senses.some(row=>terrain.has(row.kind) && constraintsAllow(row,observer.token,point) && within(observer.token,point,row.radius));
  const emitters=[];
  const add=light=>{if(emitters.length>=64)throw new RangeError('Use at most 64 active lights.');emitters.push(light);};
  for(const light of ambient==='magical'?[]:scene.lights || []){
    if(!validPoint(light,scene))continue;
    const range=finite(light.range,'Light range');if(range<0)throw new RangeError('Light range must be nonnegative.');
    add({id:String(light.id),x:light.x,y:light.y,radius:range*scale});
  }
  const carried=[];
  for(const carrier of scene.tokens || []){
    if(carrier.hidden || !validPoint(carrier,scene))continue;
    // Profiles without any finite or unresolved light operand cannot emit; avoid re-normalizing their senses for every recipient.
    if((carrier.spatialProfile?.lightSources ?? []).length===0 && !(carrier.spatialProfile?.unresolved ?? []).some(row=>row.kind==='light'))continue;
    const profile=getProfile(carrier),selected=new Set(carrier.activeSpatialSources || []),byActivation=new Map();
    for(const source of profile.lightSources){
      if(source.activation!=='automatic' && !selected.has(source.activationId) || !constraintsAllow(source,carrier))continue;
      const previous=byActivation.get(source.activationId);if(!previous || previous.range.feet<source.range.feet)byActivation.set(source.activationId,source);
    }
    if(byActivation.size)carried.push({carrier,sources:[...byActivation.values()].map(source=>({source,key:JSON.stringify([scene.mapAsset ?? null,scene.width,scene.height,carrier.id,carrier.ownerId ?? null,source.activationId])}))});
  }
  // Reconcile all live sources, not this recipient's subset; retained keys carry no authorization.
  cache[LIGHT_SOURCES](index,carried.flatMap(row=>row.sources.map(row=>row.key)));
  for(const {carrier,sources} of carried){
    if(ambient==='magical' || carrier.ownerId!==actor.id && (!manuallyRevealed(scene,carrier) || !observers.some(observer=>visualDomain(observer,carrier) && los(observer.token,carrier))))continue;
    for(const {source,key} of sources)add({id:cache[LIGHT_ID](key),x:carrier.x,y:carrier.y,radius:source.range.feet*scale,
      ...(source.bands?.length?{bands:source.bands.map(band=>({key:band.key,radius:band.range.feet*scale}))}:{})});
  }
  for(const observer of observers){
    if(observer.normal)dto.observers.push({x:observer.token.x,y:observer.token.y,radius});
    const domains=new Map();
    for(const row of observer.senses){
      if(!constraintsAllow(row,observer.token) || !terrain.has(row.kind) && !(row.kind==='lowlight' && observer.normal))continue;
      const mode=sonar.has(row.kind)?'sonar':row.kind==='truesight'?'true':row.kind==='lowlight'?'dim':'gray';
      domains.set(mode,Math.max(domains.get(mode) || 0,row.radius));
    }
    for(const [mode,range] of domains)dto.senses.push({x:observer.token.x,y:observer.token.y,radius:range,...(mode==='gray'?{}:{mode})});
  }
  dto.lights=emitters.map(row=>({...row,...(row.bands?{bands:row.bands.map(band=>({...band}))}:{})}));
  const illuminated=lightQuery(index,emitters,ambient,cache);
  const canSeePoint=point=>validPoint(point,scene) && manuallyRevealed(scene,point) && observers.some(observer=>
    (observer.normal && illuminated(point) || observer.senses.some(row=>terrain.has(row.kind) && constraintsAllow(row,observer.token,point) && within(observer.token,point,row.radius))) && los(observer.token,point));
  const canSeeEntity=entity=>{
    if(!entity || typeof entity!=='object' || entity.hidden || !validPoint(entity,scene))return false;
    if(entity.ownerId===actor.id)return true;
    if(!manuallyRevealed(scene,entity))return false;
    const invisible=hasCondition(entity,'invisible');
    return observers.some(observer=>{
      const reaches=row=>constraintsAllow(row,observer.token,entity) && within(observer.token,entity,row.radius);
      const special=kind=>observer.senses.some(row=>row.kind===kind && reaches(row));
      const visible=(!entity.senseTraits?.mist || special('mistsight')) && (!invisible || special('see-invisible')) &&
        (observer.normal && illuminated(entity) || special('darkvision') || special('darksight'));
      return (visible || special('truesight') || special('blindsight') || special('echosight') || special('tremorsense')) && los(observer.token,entity);
    });
  };
  // Detection without sight is deliberately a separate, anonymous overlay.
  // No token identifiers, paths, actions, names or counts for imprecise cues.
  const detectors=observers.flatMap(({token,senses})=>senses.filter(row=>row.constraints?.imprecise || targetKeys[row.kind] || row.kind==='etherealsight').map(row=>({token,row})));
  const perception=detectors.length?()=>{
    const nearby=new Set(),outlines=[];
    for(const entity of scene.tokens){
      if(entity.hidden || entity.ownerId===actor.id || !validPoint(entity,scene) || !manuallyRevealed(scene,entity))continue;
      const traits=targetTraits(entity);
      // Aura contact uses the closest edge of the actual base. Keep the
      // existing centre-based wall and fog checks on the reported position.
      const radius=traits.aura?tokenRadius(scene,entity.size==null?{...entity,size:1}:entity):0;
      let kind;
      for(const {token,row} of detectors){
        if(!within(token,entity,row.radius+(row.kind==='aurasight'?radius:0)))continue;
        if(targetKeys[row.kind] && !traits[targetKeys[row.kind]])continue;
        if(row.kind==='etherealsight' && !hasCondition(entity,'ethereal'))continue;
        if(row.kind==='woodsense' && !token.senseTraits?.vegetation || row.kind==='websense' && !token.senseTraits?.web)continue;
        if((row.constraints?.underwater || row.kind==='electrolocation') && !traits.underwater || (row.constraints?.grounded || row.kind==='tremorsense') && !grounded(entity))continue;
        if(!los(token,entity))continue;
        if(row.constraints?.imprecise || row.kind==='scent' || row.kind==='metalsense'){nearby.add(row.kind);continue;}
        if(!kind || row.kind==='aurasight')kind=row.kind;
      }
      if(kind)outlines.push({x:entity.x,y:entity.y,kind,...(kind==='aurasight'?{radius}:{})});
    }
    return {outlines,nearby:[...nearby]};
  }:null;
  // A single observer and a single lit disk covering the full polyline
  // suffice if both sight cones are clear. A wall in either bounding box
  // makes the proof inconclusive. Never infer visibility from endpoints alone.
  const canSeeMotion=points=>{
    if(!points.length || !dto.observers.length)return false;
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const p of points){
      if(!validPoint(p,scene))return false;
      minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);
    }
    const clear=origin=>!index.query({
      minX:Math.min(minX,origin.x),minY:Math.min(minY,origin.y),
      maxX:Math.max(maxX,origin.x),maxY:Math.max(maxY,origin.y)
    }).length;
    return dto.observers.some(clear) && (ambient==='daylight' || ambient==='dim' || emitters.some(light=>points.every(p=>within(light,p,light.radius)) && clear(light)));
  };
  return {dto,canSeePoint,canSeeEntity,canSeeMotion,perception};
}

/** Rebuild current authorization around immutable physical geometry; ordinary live mutations stay fresh. */
export function canActorSeePoint(context,actor,point){return visionForActor(context,actor).canSeePoint(point);}
export function canActorSeeEntity(context,actor,entity){return visionForActor(context,actor).canSeeEntity(entity);}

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
