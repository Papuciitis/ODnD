// Pure world-pixel geometry shared by browser previews and authoritative replay.
const EPS=1e-8,MAX_WALLS=512;
// UUID-sized ASCII identities keep the retained semantic key within 512 bytes/wall.
const wallIdentity=value=>typeof value==='string' && value.length>0 && value.length<=36 && /^[a-z0-9_-]+$/i.test(value);
const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
const finite=(value,name)=>{if(!Number.isFinite(value))throw new TypeError(name+' must be finite.');return value;};
const point=(value,name='Point')=>({x:finite(value?.x,name+' X'),y:finite(value?.y,name+' Y'),z:finite(value?.z ?? 0,name+' Z')});
const at=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const intersects=(a,b)=>a.minX<=b.maxX && a.maxX>=b.minX && a.minY<=b.maxY && a.maxY>=b.minY;
const box=wall=>({minX:Math.min(wall.a.x,wall.b.x),minY:Math.min(wall.a.y,wall.b.y),maxX:Math.max(wall.a.x,wall.b.x),maxY:Math.max(wall.a.y,wall.b.y)});
function tree(rows){
  if(!rows.length)return null;
  const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
  for(const row of rows){bounds.minX=Math.min(bounds.minX,row.bounds.minX);bounds.minY=Math.min(bounds.minY,row.bounds.minY);bounds.maxX=Math.max(bounds.maxX,row.bounds.maxX);bounds.maxY=Math.max(bounds.maxY,row.bounds.maxY);}
  if(rows.length<=4)return {bounds,rows};
  const axis=bounds.maxX-bounds.minX>=bounds.maxY-bounds.minY?'X':'Y';
  rows.sort((a,b)=>(a.bounds['min'+axis]+a.bounds['max'+axis])-(b.bounds['min'+axis]+b.bounds['max'+axis]));
  const middle=Math.floor(rows.length/2);return {bounds,left:tree(rows.slice(0,middle)),right:tree(rows.slice(middle))};
}

/** Validate/copy persisted geometry without building an index on unrelated room saves. */
export function normalizeWalls({walls=[],bounds}){
  if(!Array.isArray(walls) || walls.length>MAX_WALLS)throw new RangeError('Use at most 512 wall segments.');
  const width=finite(bounds?.width,'Map width'),height=finite(bounds?.height,'Map height');
  if(width<=0 || height<=0)throw new RangeError('Map bounds must be positive.');
  const ids=new Set(),copied=walls.map(wall=>{
    if(!wallIdentity(wall?.id) || ids.has(wall.id))throw new TypeError('Wall IDs must be unique, using 1–36 letters, numbers, underscores or hyphens.');ids.add(wall.id);
    if(wall.groupId!==undefined && !wallIdentity(wall.groupId))throw new TypeError('Wall group IDs must use 1–36 letters, numbers, underscores or hyphens.');
    const a=point(wall.a,'Wall start'),b=point(wall.b,'Wall end');
    if([a,b].some(p=>p.x<0 || p.y<0 || p.x>width || p.y>height))throw new RangeError('Walls must lie within the map.');
    if(a.x===b.x && a.y===b.y)throw new RangeError('Walls must have length.');
    for(const key of ['hidden','trapped'])if(wall[key]!==undefined && typeof wall[key]!=='boolean')throw new TypeError('Wall traits must be true or false.');
    return Object.freeze({id:wall.id,...(wall.groupId!==undefined?{groupId:wall.groupId}:{}),
      a:Object.freeze({x:a.x,y:a.y}),b:Object.freeze({x:b.x,y:b.y}),
      ...(wall.hidden?{hidden:true}:{}),...(wall.trapped?{trapped:true}:{})});
  });
  return Object.freeze(copied);
}

// A snapped opening can land a few floating-point units short of a grid
// line after conversion to a fraction and back. Keep real free placement.
export function wallPoint({a,b},t){
  if(t===0 || t===1)return {...(t===0?a:b)};
  const axis=(start,end)=>{
    const value=start+(end-start)*t,nearest=Math.round(value);
    const tolerance=4*Number.EPSILON*Math.max(1,Math.abs(start),Math.abs(end));
    return Math.abs(value-nearest)<=tolerance?nearest:value;
  };
  return {x:axis(a.x,b.x),y:axis(a.y,b.y)};
}

// Project a closed door as an ordinary segment. Openings have no collision,
// sight or light geometry. Only the GM needs the interactive door records.
export function blockingWalls(scene){
  const walls=scene.walls ?? [];
  if(!scene.doors?.length)return walls;
  return walls.concat(scene.doors.filter(door=>!door.open).map(({id,a,b})=>({id,a,b})));
}

export function sceneIndex(scene){
  return createSpatialIndex({walls:blockingWalls(scene),bounds:scene,revision:scene.spatialRevision ?? 0});
}

/** An immutable copied wall set with an AABB-tree broad phase. No cache or scene mutation. */
export function createSpatialIndex({walls=[],bounds,revision=0}){
  const copied=normalizeWalls({walls,bounds}),{width,height}=bounds;
  const root=tree(copied.map(wall=>({wall,bounds:box(wall)})));
  const query=input=>{
    const area={};for(const key of ['minX','minY','maxX','maxY'])area[key]=finite(input?.[key],'Query '+key);
    if(area.minX>area.maxX || area.minY>area.maxY)throw new RangeError('Query bounds are inverted.');
    const result=[],visit=node=>{if(!node || !intersects(node.bounds,area))return;if(node.rows){for(const row of node.rows)if(intersects(row.bounds,area))result.push(row.wall);}else{visit(node.left);visit(node.right);}};
    visit(root);return result;
  };
  return Object.freeze({walls:copied,bounds:Object.freeze({width,height}),revision,query});
}

function segmentHit(a,b,p,q){
  const dx=b.x-a.x,dy=b.y-a.y,ex=q.x-p.x,ey=q.y-p.y,px=p.x-a.x,py=p.y-a.y,den=cross(dx,dy,ex,ey);
  if(Math.abs(den)>EPS){const t=cross(px,py,ex,ey)/den,u=cross(px,py,dx,dy)/den;return t>=-EPS && t<=1+EPS && u>=-EPS && u<=1+EPS?Math.max(0,Math.min(1,t)):null;}
  if(Math.abs(cross(px,py,dx,dy))>EPS)return null;
  const length=dx*dx+dy*dy;if(length<EPS)return null;
  const first=(px*dx+py*dy)/length,last=((q.x-a.x)*dx+(q.y-a.y)*dy)/length,lo=Math.max(0,Math.min(first,last)),hi=Math.min(1,Math.max(first,last));
  return lo<=hi+EPS?lo:null;
}
function circleInterval(a,b,x,y,r){
  const dx=b.x-a.x,dy=b.y-a.y,px=a.x-x,py=a.y-y,A=dx*dx+dy*dy,B=2*(px*dx+py*dy),C=px*px+py*py-r*r,disc=B*B-4*A*C;
  if(disc<=0)return null;
  const root=Math.sqrt(disc),lo=Math.max(0,(-B-root)/(2*A)),hi=Math.min(1,(-B+root)/(2*A));return lo<hi?[lo,hi]:null;
}
function stripInterval(a,b,length,r){
  let lo=0,hi=1;
  for(const [start,delta,min,max] of [[a.x,b.x-a.x,0,length],[a.y,b.y-a.y,-r,r]]){
    if(Math.abs(delta)<EPS){if(start<min || start>max)return null;continue;}
    const first=(min-start)/delta,last=(max-start)/delta;lo=Math.max(lo,Math.min(first,last));hi=Math.min(hi,Math.max(first,last));if(lo>=hi)return null;
  }return [lo,hi];
}
function capsuleContact(a,b,wall,r){
  if(r===0)return segmentHit(a,b,wall.a,wall.b);
  const dx=wall.b.x-wall.a.x,dy=wall.b.y-wall.a.y,length=Math.hypot(dx,dy);
  const local=p=>({x:((p.x-wall.a.x)*dx+(p.y-wall.a.y)*dy)/length,y:(-(p.x-wall.a.x)*dy+(p.y-wall.a.y)*dx)/length});
  const p=local(a),q=local(b);
  // A GM may draw a wall over a token. Distance squared to a segment
  // is convex, so a nonnegative initial slope cannot deepen the overlap.
  const offset=p.x-Math.max(0,Math.min(length,p.x));
  if(offset*offset+p.y*p.y<r*r && offset*(q.x-p.x)+p.y*(q.y-p.y)>=0)return null;
  const intervals=[stripInterval(p,q,length,r),circleInterval(p,q,0,0,r),circleInterval(p,q,length,0,r)].filter(Boolean);
  if(!intervals.length)return null;
  const lo=Math.min(...intervals.map(row=>row[0])),hi=Math.max(...intervals.map(row=>row[1])),mid=(lo+hi)/2,x=p.x+(q.x-p.x)*mid,y=p.y+(q.y-p.y)*mid,nearest=Math.max(0,Math.min(length,x));
  // The capsule interior is blocked. A parallel boundary or a single-point graze is legal.
  return (x-nearest)**2+y*y<r*r*(1-1e-12)?lo:null;
}

/** First penetration of a moving circular footprint; touching without penetration is legal. */
export function firstWallContact(index,{from,to,radius=0,include}){
  const a=point(from),b=point(to);finite(radius,'Footprint radius');if(radius<0)throw new RangeError('Footprint radius must be nonnegative.');
  if(a.x===b.x && a.y===b.y)return null;
  const candidates=index.query({minX:Math.min(a.x,b.x)-radius,minY:Math.min(a.y,b.y)-radius,maxX:Math.max(a.x,b.x)+radius,maxY:Math.max(a.y,b.y)+radius});
  let result=null;
  for(const wall of candidates){
    if(include && !include(wall))continue;
    const t=capsuleContact(a,b,wall,radius);
    if(t!==null && (!result || t<result.t-EPS || Math.abs(t-result.t)<=EPS && wall.id<result.wallId))result={wallId:wall.id,t,point:at(a,b,t)};
  }
  return result;
}

/** Nearest opaque intersection. Direction magnitude does not change world-pixel range. */
export function rayHit(index,{origin,direction,maxDistance}){
  const a=point(origin),dx=finite(direction?.x,'Ray direction X'),dy=finite(direction?.y,'Ray direction Y'),length=Math.hypot(dx,dy);finite(maxDistance,'Ray range');
  if(!length || maxDistance<0)throw new RangeError('Use a nonzero direction and nonnegative range.');
  if(!maxDistance)return null;
  const to={x:a.x+dx/length*maxDistance,y:a.y+dy/length*maxDistance,z:a.z},hit=firstWallContact(index,{from:a,to,radius:0});
  return hit?{wallId:hit.wallId,distance:hit.t*maxDistance,point:hit.point}:null;
}

export function lineOfSight(index,from,to){
  const a=point(from),b=point(to);return firstWallContact(index,{from:a,to:b,radius:0})===null;
}

/** Start-inclusive paths; segmentIndex zero denotes points[0] -> points[1]. */
export function clipPath(points,{segmentIndex,t}){
  if(!Array.isArray(points) || points.length<2 || !Number.isInteger(segmentIndex) || segmentIndex<0 || segmentIndex>=points.length-1)throw new RangeError('Choose an existing route leg.');
  finite(t,'Route fraction');if(t<0 || t>1)throw new RangeError('Route fraction must be between zero and one.');
  const path=points.map(p=>point(p)),result=path.slice(0,segmentIndex+1);if(t>0)result.push(at(path[segmentIndex],path[segmentIndex+1],t));return result;
}
