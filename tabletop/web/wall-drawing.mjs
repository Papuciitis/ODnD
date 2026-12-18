import {wallPoint} from './spatial-geometry.mjs';

// Each edit is a small replacement list. Retain the first surviving piece's
// identity, and let the server issue IDs for the rest of the same group.
const EPS=1e-7;
const length=({a,b})=>Math.hypot(b.x-a.x,b.y-a.y);
const edges=points=>points.map((a,i)=>({a,b:points[(i+1)%points.length]}));
const empty=()=>({remove:[],walls:[],doors:[],seams:[]});

function piece(wall,from,to) {
  return {...wall,a:wallPoint(wall,from),b:wallPoint(wall,to)};
}

function replaceRuns(edit,wall,runs) {
  edit.remove.push(wall.id);
  let kept=false;
  for(const [from,to] of runs){
    if(to-from<=EPS)continue;
    const row=piece(wall,from,to);
    if(kept)delete row.id;
    kept=true;
    edit.walls.push(row);
  }
}

// Clip the segment's parameter interval against the horizontal and vertical
// slabs. A single point of contact must never nick a neighbouring wall.
export function cutBox(scene,start,end) {
  const edit=empty();
  if(start.x===end.x || start.y===end.y)return edit;
  for(const wall of scene.walls){
    let from=0,to=1;
    for(const axis of ['x','y']){
      const origin=wall.a[axis],delta=wall.b[axis]-origin;
      const lo=Math.min(start[axis],end[axis]),hi=Math.max(start[axis],end[axis]);
      if(delta===0){
        if(origin<lo || origin>hi)to=-1;
        continue;
      }
      const a=(lo-origin)/delta,b=(hi-origin)/delta;
      from=Math.max(from,Math.min(a,b));
      to=Math.min(to,Math.max(a,b));
    }
    if(to-from<=EPS)continue;
    edit.seams.push(piece(wall,from,to));
    replaceRuns(edit,wall,[[0,from],[to,1]]);
  }
  return edit;
}

export function splitAt(wall,position) {
  const edit=empty();
  if(position>EPS && position<1-EPS)replaceRuns(edit,wall,[[0,position],[position,1]]);
  return edit;
}

function along({a,b},point) {
  const dx=b.x-a.x,dy=b.y-a.y;
  return ((point.x-a.x)*dx+(point.y-a.y)*dy)/(dx*dx+dy*dy);
}

function interval(edge,wall) {
  const a=along(edge,wall.a),b=along(edge,wall.b);
  return [Math.max(0,Math.min(a,b)),Math.min(1,Math.max(a,b))];
}

// Printed walls have thickness. Bring a parallel traced edge onto the
// nearest existing centre line before deciding which portion is shared.
function separation(edge,wall) {
  const dx=wall.b.x-wall.a.x,dy=wall.b.y-wall.a.y;
  const offset=p=>((p.y-wall.a.y)*dx-(p.x-wall.a.x)*dy)/length(wall);
  const a=offset(edge.a),b=offset(edge.b);
  if(Math.abs(a-b)>length(edge)*.04)return Infinity;
  return Math.max(Math.abs(a),Math.abs(b));
}

function align(points,boundaries,distance) {
  const snapped=structuredClone(points);
  if(!distance)return snapped;
  for(const [i,edge] of edges(points).entries()){
    let closest=null,best=distance+EPS;
    for(const wall of boundaries){
      const offset=separation(edge,wall);
      if(offset>=best)continue;
      const [from,to]=interval(edge,wall);
      if((to-from)*length(edge)<=Math.max(EPS,offset))continue;
      closest=wall;best=offset;
    }
    if(!closest)continue;
    for(const index of [i,(i+1)%points.length]){
      const p=snapped[index];
      snapped[index]=wallPoint(closest,along(closest,p));
    }
  }
  return snapped;
}

function connect(edit,wall,spans,gridSize) {
  let cursor=0;
  const runs=[];
  for(const {from,to,join} of spans.sort((a,b)=>a.from-b.from)){
    if(join==='keep' || to<=cursor+EPS)continue;
    let left=Math.max(cursor,from),right=to;
    if(join==='door'){
      const middle=(left+right)/2;
      const half=Math.min((right-left)/2,gridSize/(2*length(wall)));
      left=middle-half;right=middle+half;
      edit.doors.push({a:wallPoint(wall,left),b:wallPoint(wall,right),open:true});
    }
    runs.push([cursor,left]);
    if(join==='split')runs.push([left,right]);
    cursor=right;
  }
  if(cursor>0)replaceRuns(edit,wall,[...runs,[cursor,1]]);
}

// Skip every existing boundary, including open doors. Only the wall spans
// chosen by the GM are replaced. A shared door is never bricked over.
export function outline(scene,points,{distance=0,join='keep',joins=[]}={}) {
  const edit=empty(),byWall=new Map();
  const boundaries=scene.walls.concat(scene.doors || []);
  edit.points=align(points,boundaries,distance);
  if(edit.points.some(p=>p.x<0 || p.y<0 || p.x>scene.width || p.y>scene.height))
    throw new Error('Joining would extend outside the map. Reduce the join distance.');
  for(const edge of edges(edit.points)){
    if(length(edge)<EPS)throw new Error('Two corners coincide. Reduce the join distance.');
    const occupied=[];
    for(const wall of boundaries){
      if(separation(edge,wall)>EPS)continue;
      const span=interval(edge,wall);
      if(span[1]-span[0]<=EPS)continue;
      occupied.push(span);
      if('open' in wall)continue;
      const [from,to]=interval(wall,edge);
      const choice=joins[edit.seams.length] || join;
      edit.seams.push({...piece(wall,from,to),join:choice});
      if(!byWall.has(wall))byWall.set(wall,[]);
      byWall.get(wall).push({from,to,join:choice});
    }
    let cursor=0;
    for(const [from,to] of occupied.sort((a,b)=>a[0]-b[0])){
      if(from>cursor+EPS)edit.walls.push(piece(edge,cursor,from));
      cursor=Math.max(cursor,to);
    }
    if(cursor<1-EPS)edit.walls.push(piece(edge,cursor,1));
  }
  for(const [wall,spans] of byWall)connect(edit,wall,spans,scene.gridSize);
  return edit;
}

export function wallCommand(scene,{remove,walls,doors}) {
  if(!remove.length && !walls.length && !doors.length)throw new Error('No wall would change.');
  if(scene.walls.length+(scene.doors?.length || 0)-remove.length+walls.length+doors.length>512)
    throw new Error('This edit exceeds 512 edges. Simplify the outline first.');
  const action={type:'walls.patch',expectedSpatialRevision:scene.spatialRevision,remove,walls,doors};
  if(JSON.stringify(action).length>69000)throw new Error('This edit is too large. Work on a smaller area.');
  return action;
}

function difference(before,after) {
  const all=scene=>new Map([...scene.walls,...(scene.doors || [])].map(w=>[w.id,JSON.stringify(w)]));
  const old=all(before),next=all(after);
  const changed=w=>old.get(w.id)!==next.get(w.id);
  return {remove:[...old.keys()].filter(id=>old.get(id)!==next.get(id)),
    walls:after.walls.filter(changed),doors:(after.doors || []).filter(changed)};
}

// Local and bounded. A fresh edit elsewhere invalidates both stacks.
// Only geometry goes into undo, never token, fog or campaign state.
export class WallHistory {
  back=[];
  forward=[];
  revision=null;

  available(scene,direction) {
    return this.revision===scene?.spatialRevision && this[direction].length>0;
  }
  record(before,after,direction) {
    if(after.spatialRevision!==before.spatialRevision+1)return;
    if(this.revision!==before.spatialRevision){this.back=[];this.forward=[];}
    this.revision=after.spatialRevision;
    if(direction){
      const item=this[direction].pop();
      if(item)this[direction==='back'?'forward':'back'].push(item);
      return;
    }
    this.forward=[];
    const back=difference(after,before),forward=difference(before,after);
    try{wallCommand(after,back);wallCommand(before,forward);}
    catch{this.back=[];return;}
    this.back.push({back,forward});
    if(this.back.length>20)this.back.shift();
  }
}
