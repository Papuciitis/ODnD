import {snapToken,tokenRadius} from './grid.mjs';
import {createSpatialIndex,firstWallContact,clipPath} from './spatial-geometry.mjs';

const MAX_POINTS=256;
const finite=(value,name)=>{if(!Number.isFinite(value))throw new TypeError(name+' must be finite.');return value;};
const same=(a,b)=>a.x===b.x && a.y===b.y && a.z===b.z;

// Keep the authoritative movement metric here so previews and trap replay share it.
export const routePoint=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:(a.z || 0)+((b.z || 0)-(a.z || 0))*t});
export function routeDistance(a,b,scene,metric='straight'){
  const feet=(scene.distancePerSquare ?? 5)*(scene.distanceUnit==='m'?1/.3048:1)/scene.gridSize;
  const x=Math.abs(b.x-a.x)*feet,y=Math.abs(b.y-a.y)*feet,z=Math.abs((b.z || 0)-(a.z || 0));
  return metric==='grid'?Math.max(x,y,z):Math.hypot(x,y,z);
}

/** Return at most 256 start-inclusive vertices; preserve exact starts and same-XY heights. */
export function normalizeRoute({scene,token,start,points,altitudeOnly=false}){
  for(const key of ['width','height','gridSize'])if(finite(scene?.[key],key)<=0)throw new RangeError(key+' must be positive.');
  if(finite(token?.size,'Token size')<=0)throw new RangeError('Token size must be positive.');
  if(!Array.isArray(points) || points.length>MAX_POINTS)throw new RangeError('Use at most 256 route points, including the start.');
  const read=(raw,previous)=>{
    const p={x:finite(raw?.x ?? (altitudeOnly?previous?.x:undefined),'Route X'),y:finite(raw?.y ?? (altitudeOnly?previous?.y:undefined),'Route Y'),z:finite(raw?.z ?? previous?.z ?? 0,'Route height')};
    if(p.x<0 || p.y<0 || p.x>scene.width-1 || p.y>scene.height-1)throw new RangeError('Route centres must lie within the map.');return p;
  };
  const first=read(start),result=[first];let previous=first;
  for(const raw of points){
    const next=read(raw,previous),sameXY=next.x===previous.x && next.y===previous.y;
    if(altitudeOnly && !sameXY)throw new RangeError('Altitude-only routes cannot change horizontal position.');
    const canonical={...(sameXY?next:snapToken(scene,token,next)),z:next.z};
    if(!same(previous,canonical)){result.push(canonical);previous=canonical;}
    if(result.length>MAX_POINTS)throw new RangeError('Use at most 256 route points, including the start.');
  }return result;
}

/**
 * Pure preview prefix. A wall stop is not permission to move: authoritative callers
 * must reject it atomically. Ownership, fog, events and traps remain caller checks.
 * Caller-owned semantic caches may supply an immutable index; no global cache exists.
 */
export function evaluateRoute({scene,token,start,points,footprint=tokenRadius(scene,token),metric=scene?.adventure?.metric ?? 'straight',multiplier=1,remaining=null,force=false,wallPassage=false,index}){
  const path=normalizeRoute({scene,token,start,points});
  if(!['straight','grid'].includes(metric))throw new RangeError('Choose straight or grid distance.');
  if(finite(scene.distancePerSquare ?? 5,'Map scale')<=0)throw new RangeError('Map scale must be positive.');
  if(finite(multiplier,'Movement multiplier')<=0)throw new RangeError('Movement multiplier must be positive.');
  if(finite(footprint,'Footprint radius')<0)throw new RangeError('Footprint radius must be nonnegative.');
  if(remaining!==null && finite(remaining,'Movement remaining')<0)throw new RangeError('Movement remaining must be nonnegative.');
  const geometry=force || wallPassage?null:index ?? createSpatialIndex({walls:scene.walls ?? [],bounds:scene,revision:scene.geometryRevision ?? 0});
  let cost=0;
  for(let segmentIndex=0;segmentIndex<path.length-1;segmentIndex++){
    const from=path[segmentIndex],to=path[segmentIndex+1],legCost=finite(force?0:routeDistance(from,to,scene,metric)*multiplier,'Movement cost');
    let t=!force && remaining!==null && legCost>0?Math.min(1,Math.max(0,remaining-cost)/legCost):1,reason=t<1?'range':null;
    const contact=geometry?firstWallContact(geometry,{from,to,radius:footprint}):null;
    if(contact && contact.t<=t){t=contact.t;reason='wall';}
    if(reason){const stopPoint=routePoint(from,to,t);return {points:clipPath(path,{segmentIndex,t}),cost:finite(cost+legCost*t,'Route cost'),stop:{segmentIndex,t,point:stopPoint,reason}};}
    cost=finite(cost+legCost,'Route cost');
  }return {points:path,cost,stop:null};
}

const EPS=1e-8;
// Traverse every grid boundary crossed by the route. Supercover corner checks
// prevent a player dragging across a concealed tile between visible endpoints.
export function routeCells(a,b,scene,supercover=true){
  const grid=scene.gridSize,dx=b.x-a.x,dy=b.y-a.y,times=[0,1];
  for(const [start,delta] of [[a.x,dx],[a.y,dy]])if(Math.abs(delta)>EPS){
    const low=Math.min(start,start+delta),high=Math.max(start,start+delta);
    for(let edge=(Math.floor(low/grid)+1)*grid;edge<high;edge+=grid)times.push((edge-start)/delta);
  }
  times.sort((x,y)=>x-y);const cells=new Set(),cols=Math.ceil(scene.width/grid);
  const add=p=>{const x=Math.floor(p.x/grid),y=Math.floor(p.y/grid);if(x>=0 && y>=0 && x<cols && y<Math.ceil(scene.height/grid))cells.add(y*cols+x);};
  for(let i=0;i<times.length;i++){
    if(i && times[i]>times[i-1])add(routePoint(a,b,(times[i]+times[i-1])/2));
    if(!supercover && i && i<times.length-1)continue;
    const p=routePoint(a,b,times[i]);add(p);
    if(i && i<times.length-1){add({x:p.x-EPS,y:p.y+EPS});add({x:p.x+EPS,y:p.y-EPS});}
  }return [...cells];
}

// Show cells entered by the centre, omitting cells only grazed at a corner.
// The stricter, full-size fog check above is independent of this overlay.
export function routeTiles(points,scene,size){
  if(points.length<2)return [];
  const grid={width:scene.width,height:scene.height,gridSize:size},cols=Math.ceil(scene.width/size);
  const ids=new Set();
  for(let i=1;i<points.length;i++)for(const id of routeCells(points[i-1],points[i],grid,false))ids.add(id);
  ids.delete(Math.floor(points[0].y/size)*cols+Math.floor(points[0].x/size));
  return Array.from(ids,id=>({x:id%cols*size,y:Math.floor(id/cols)*size,size}));
}
