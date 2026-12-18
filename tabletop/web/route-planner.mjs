import {tokenGridStep} from './grid.mjs';
import {createSpatialIndex,firstWallContact} from './spatial-geometry.mjs';
import {routeCells} from './route-preview.mjs';

const EPS=1e-8,MAX_POINTS=256,MAX_VISITS=16384,MAX_EDGES=131072;
const sameXY=(a,b)=>a.x===b.x && a.y===b.y;
const distance=(a,b,metric)=>metric==='grid'?Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y)):Math.hypot(a.x-b.x,a.y-b.y);
const compare=(a,b)=>a.f-b.f || a.h-b.h || a.id-b.id;
function push(heap,row){
  let i=heap.length;heap.push(row);
  while(i){const parent=(i-1)>>1;if(compare(heap[parent],row)<=0)break;heap[i]=heap[parent];i=parent;}heap[i]=row;
}
function pop(heap){
  const first=heap[0],last=heap.pop();if(heap.length){let i=0;
    while(i*2+1<heap.length){let child=i*2+1;if(child+1<heap.length && compare(heap[child+1],heap[child])<0)child++;
      if(compare(last,heap[child])<=0)break;heap[i]=heap[child];i=child;}heap[i]=last;
  }return first;
}

/**
 * Client-only grid A*. Inputs are already normalized, start-inclusive route anchors.
 * Search sees only supplied walls/manual fog, never traps or private scene contents.
 * Exhausted searches keep the direct leg for the authoritative evaluator to reject.
 * The caller caches by committed geometry/fog and snapped destination, not draw frame.
 */
export function planRoute({scene,token,points,index,metric=scene?.adventure?.metric ?? 'straight',footprint,wallPassage=false,force=false,dm=false}){
  if(!['straight','grid'].includes(metric))throw new RangeError('Choose straight or grid distance.');
  if(!Number.isFinite(footprint) || footprint<0)throw new RangeError('Footprint radius must be finite and nonnegative.');
  for(const key of ['width','height','gridSize'])if(!Number.isFinite(scene?.[key]) || scene[key]<=0)throw new RangeError('Map '+key+' must be positive.');
  if(!Number.isFinite(token?.size) || token.size<=0)throw new RangeError('Token size must be positive.');
  if(!Array.isArray(points) || !points.length || points.length>MAX_POINTS)throw new RangeError('Use 1–256 normalized route points.');
  const anchors=points.map(point=>{
    if(!Number.isFinite(point?.x) || !Number.isFinite(point?.y) || !Number.isFinite(point?.z ?? 0) || point.x<0 || point.y<0 || point.x>scene.width-1 || point.y>scene.height-1)throw new RangeError('Route centres must be finite and within the map.');
    return {x:point.x,y:point.y,z:point.z ?? 0};
  });
  if(force || anchors.length===1)return anchors;
  const geometry=wallPassage?null:index ?? createSpatialIndex({walls:scene.walls ?? [],bounds:scene,revision:scene.geometryRevision ?? 0});
  const revealed=!dm && scene.fog?.enabled?new Set(scene.fog.revealed ?? []):null;
  const clear=(a,b)=>!(geometry && firstWallContact(geometry,{from:a,to:b,radius:footprint})) && (!revealed || routeCells(a,b,scene).every(id=>revealed.has(id)));
  const step=tokenGridStep(scene,token),tiny=token.size<1;
  const columns=Math[tiny?'floor':'ceil'](scene.width/step),rows=Math[tiny?'floor':'ceil'](scene.height/step);
  let visits=MAX_VISITS,edges=MAX_EDGES;
  const checked=(a,b)=>edges-- > 0 && clear(a,b);
  const gridPoint=(x,y)=>({x:tiny?(x+.5)*step:Math.min(scene.width-1,(x+.5)*step),y:tiny?(y+.5)*step:Math.min(scene.height-1,(y+.5)*step),z:0});
  function detour(from,to){
    if(!columns || !rows || visits<=0 || edges<=0 || sameXY(from,to))return null;
    if(revealed && !routeCells(to,to,scene).every(id=>revealed.has(id)))return null;
    // Work back from the aimed tile. A closed room or an overlapping
    // destination fails locally instead of flooding the open map. Check
    // each edge in travel order so a token can leave an existing overlap.
    const records=new Map(),heap=[];
    const offer=(id,point,g,parent)=>{
      const old=records.get(id);if(old && old.g<=g+EPS)return;
      const h=distance(point,from,metric),record={id,point,g,parent,closed:false};records.set(id,record);push(heap,{id,g,h,f:g+h});
    };
    const sx=Math.floor(to.x/step),sy=Math.floor(to.y/step);
    for(let y=Math.max(0,sy-1);y<=Math.min(rows-1,sy+1);y++)for(let x=Math.max(0,sx-1);x<=Math.min(columns-1,sx+1);x++){
      const point=gridPoint(x,y);if(checked(point,to))offer(y*columns+x,point,distance(point,to,metric),null);
    }
    let end=null;
    while(heap.length && visits>0 && edges>0){
      const queued=pop(heap),current=records.get(queued.id);if(current.closed || current.g!==queued.g)continue;
      current.closed=true;visits--;
      if(current.id===-1){end=current;break;}
      if(Math.abs(current.point.x-from.x)<=step*1.5 && Math.abs(current.point.y-from.y)<=step*1.5 && checked(from,current.point))offer(-1,from,current.g+distance(from,current.point,metric),current.id);
      const cx=current.id%columns,cy=Math.floor(current.id/columns);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(!dx && !dy)continue;const x=cx+dx,y=cy+dy;if(x<0 || y<0 || x>=columns || y>=rows)continue;
        const id=y*columns+x,point=gridPoint(x,y),g=current.g+distance(current.point,point,metric),old=records.get(id);
        if(old && old.g<=g+EPS)continue;
        if(checked(point,current.point))offer(id,point,g,current.id);
      }
    }
    if(!end)return null;
    const path=[];for(let row=end;row;row=row.parent===null?null:records.get(row.parent))path.push(row.point);
    if(!sameXY(path.at(-1),to))path.push(to);
    const smooth=[from];let previous=path[1],origin=from;
    for(let i=2;i<path.length;i++){
      if(checked(origin,path[i]))previous=path[i];
      else {if(edges<=0)return null;if(!sameXY(origin,previous))smooth.push(previous);origin=previous;previous=path[i];}
    }
    if(!sameXY(smooth.at(-1),to))smooth.push(to);
    const length=smooth.slice(1).reduce((sum,point,i)=>sum+distance(smooth[i],point,metric),0);let travelled=0;
    return smooth.map((point,i)=>{
      if(!i)return from;if(i===smooth.length-1)return to;
      travelled+=distance(smooth[i-1],point,metric);return {...point,z:from.z+(to.z-from.z)*travelled/length};
    });
  }
  const result=[anchors[0]];
  for(let i=1;i<anchors.length;i++){
    const from=anchors[i-1],to=anchors[i];let leg=clear(from,to)?null:detour(from,to);
    // Reserve room for every explicit anchor, even when a detour is too complex.
    if(!leg || result.length+leg.length-1+anchors.length-i-1>MAX_POINTS)leg=[from,to];
    result.push(...leg.slice(1));
  }return result;
}
