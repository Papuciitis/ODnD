import {normalizeWalls,wallPoint} from './spatial-geometry.mjs';

const MODES=new Set(['line','room','polyline','edit','erase','door','place-door']);
const copy=value=>structuredClone(value);
const same=(a,b)=>a?.x===b?.x && a?.y===b?.y;
const wallCopy=wall=>wall?{id:wall.id,...(wall.groupId!==undefined?{groupId:wall.groupId}:{}),a:{x:wall.a.x,y:wall.a.y},b:{x:wall.b.x,y:wall.b.y}}:null;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const fraction=(point,wall)=>{
  if(!Number.isFinite(point?.x) || !Number.isFinite(point?.y))return NaN;
  const dx=wall.b.x-wall.a.x,dy=wall.b.y-wall.a.y;
  return Math.max(0,Math.min(1,((point.x-wall.a.x)*dx+(point.y-wall.a.y)*dy)/(dx*dx+dy*dy)));
};
function edgeDistance(point,wall){
  const dx=wall.b.x-wall.a.x,dy=wall.b.y-wall.a.y,t=Math.max(0,Math.min(1,((point.x-wall.a.x)*dx+(point.y-wall.a.y)*dy)/(dx*dx+dy*dy)));
  return distance(point,{x:wall.a.x+t*dx,y:wall.a.y+t*dy});
}

/** Local wall gestures only. The caller retains authoritative views and notification ownership. */
export class WallTools {
  constructor({command,onPreview=()=>{},onChange=()=>{}}){
    this.command=command;this.onPreview=onPreview;this.onChange=onChange;
    this.view=null;this.mode=null;this.selectedId=null;this.points=[];this.cursor=null;this.gesture=false;this.pending=null;this.overflow=false;
    this.epoch=0;this.destroyed=false;this.context=null;this.geometry=null;
  }
  setView(view,scope){
    if(this.destroyed)return;
    const scene=view?.scene;
    const context=JSON.stringify([scope?.server,scope?.generation,view?.id,view?.self?.id,view?.self?.role]);
    const geometry=JSON.stringify([scene?.mapAsset,scene?.width,scene?.height,scene?.gridSize,scene?.distancePerSquare,scene?.distanceUnit,scene?.spatialRevision]);
    const contextChanged=context!==this.context,geometryChanged=geometry!==this.geometry;
    this.view=view;this.context=context;this.geometry=geometry;
    if(contextChanged || geometryChanged){
      this.epoch++;this.pending=null;this.resetDraft();
      if(contextChanged || !this.allowed()){this.mode=null;this.selectedId=null;}
      if(!this.wall())this.selectedId=null;
      this.emit();
    }
  }
  allowed(){
    const scene=this.view?.scene;
    return !this.destroyed && this.view?.self?.role==='dm' && Array.isArray(scene?.walls) &&
      Number.isFinite(scene.width) && scene.width>0 && Number.isFinite(scene.height) && scene.height>0 && Number.isFinite(scene.gridSize) && scene.gridSize>0;
  }
  setMode(mode){
    if(this.destroyed)return;
    this.mode=this.allowed() && MODES.has(mode)?mode:null;this.resetDraft();this.selectedId=null;this.emit();
  }
  point(raw,{free=false,tolerance=0}={}){
    const scene=this.view.scene;
    if(free || !Number.isFinite(raw?.x) || !Number.isFinite(raw?.y) || raw.x<0 || raw.y<0 || raw.x>scene.width || raw.y>scene.height)return {x:raw?.x,y:raw?.y};
    if(this.mode==='place-door'){
      const snap=this.hit(raw,tolerance);
      if(snap?.endpoint)return copy(snap.wall[snap.endpoint]);
    }
    return {x:Math.min(scene.width,Math.round(raw.x/scene.gridSize)*scene.gridSize),y:Math.min(scene.height,Math.round(raw.y/scene.gridSize)*scene.gridSize)};
  }
  draft(points=this.points){
    if(this.mode==='door')return this.doorDraft();
    if(!points.length)return null;
    let segments=[];
    if(this.mode==='room' && points.length>1){
      const [a,b]=points,c={x:b.x,y:a.y},d={x:a.x,y:b.y};
      segments=[{a,b:c},{a:c,b},{a:b,b:d},{a:d,b:a}];
    }else segments=points.slice(1).map((b,index)=>({a:points[index],b}));
    let reason=null;
    try{
      if(!segments.length)throw new RangeError('Draw a wall with length.');
      if(this.overflow || segments.length>32)throw new RangeError('Draw at most 32 wall segments at a time.');
      if(this.mode!=='edit' && this.view.scene.walls.length+(this.view.scene.doors?.length || 0)+segments.length>512)throw new RangeError('Use at most 512 wall and door segments.');
      normalizeWalls({walls:segments.map((row,index)=>({id:String(index),...row})),bounds:this.view.scene});
    }catch(error){reason=error.message;}
    return copy({points,segments,valid:reason===null,reason});
  }
  doorDraft(){
    const wall=this.wall(),gesture=this.cutGesture;if(!wall || !gesture)return null;
    const length=distance(wall.a,wall.b);let from=gesture.from,to=this.cutTo ?? from,reason=null;
    if(Math.abs(to-from)*length<=gesture.threshold){
      let center=from;
      if(!this.cutFree){
        const axis=wall.a.y===wall.b.y?'x':wall.a.x===wall.b.x?'y':null;
        if(axis){const value=wall.a[axis]+(wall.b[axis]-wall.a[axis])*center,grid=this.view.scene.gridSize;
          center=((Math.floor(value/grid)+.5)*grid-wall.a[axis])/(wall.b[axis]-wall.a[axis]);}
      }
      const width=Math.min(1,this.view.scene.gridSize/length);from=Math.max(0,Math.min(1-width,center-width/2));to=from+width;
    }else [from,to]=[Math.min(from,to),Math.max(from,to)];
    const a=wallPoint(wall,from),b=wallPoint(wall,to),segments=[];
    if(!same(wall.a,a))segments.push({a:copy(wall.a),b:a});
    if(!same(b,wall.b))segments.push({a:b,b:copy(wall.b)});
    try{
      if(!Number.isFinite(from) || !Number.isFinite(to) || same(a,b))throw new RangeError('Choose an opening with length.');
      if(this.view.scene.walls.length+(this.view.scene.doors?.length || 0)+segments.length>512)throw new RangeError('Delete an edge before splitting a 512-edge scene.');
      normalizeWalls({walls:segments.map((row,index)=>({id:String(index),...row})),bounds:this.view.scene});
    }catch(error){reason=error.message;}
    return copy({points:[a,b],segments,cut:{id:wall.id,from,to,a,b},valid:reason===null,reason});
  }
  getState(){
    const selectedWall=wallCopy(this.wall());
    const points=this.mode==='polyline' && this.cursor && !same(this.points.at(-1),this.cursor)?[...this.points,this.cursor]:this.points;
    const confirmed=this.mode==='polyline'?this.draft():null;
    const draft=points===this.points?(confirmed || this.draft(points)):this.draft(points);
    if(draft)draft.committedPoints=this.mode==='polyline'?copy(this.points):[];
    const pending=!!this.pending && !this.destroyed,canFinish=!pending && !!confirmed?.valid;
    return copy({mode:this.mode,selectedWall,pending,canFinish,draft});
  }
  emit(){
    if(this.destroyed)return;
    const state=this.getState();
    this.onPreview(state.draft || state.selectedWall?copy({mode:state.mode,selectedWall:state.selectedWall,draft:state.draft}):null);
    this.onChange(state);
  }
  down(raw,options){
    if(!this.allowed() || !this.mode || this.pending)return;
    if(this.mode==='erase' || this.mode==='door'){
      const hit=this.hitEdge(raw,options?.tolerance);this.selectedId=hit?.wall.id || null;this.resetDraft();this.gesture=!!hit;
      if(hit && this.mode==='door'){
        this.cutGesture={from:fraction(raw,hit.wall),threshold:Math.max(1e-6,(options?.tolerance || 0)/3)};this.cutFree=!!options?.free;
      }
      this.emit();return;
    }
    if(this.mode==='edit'){
      const hit=this.hit(raw,options?.tolerance);this.selectedId=hit?.wall.id || null;this.editEndpoint=hit?.endpoint || null;
      this.points=hit?.endpoint?[copy(hit.wall.a),copy(hit.wall.b)]:[];this.cursor=null;this.gesture=!!hit?.endpoint;this.emit();return;
    }
    const point=this.point(raw,options);this.gesture=true;
    if(this.mode==='polyline'){
      this.appendPoint(point);
      this.cursor=null;
    }else this.points=[point,point];
    this.emit();
  }
  move(raw,options){
    if(!this.allowed() || this.pending)return;
    if(this.mode==='erase' || this.mode==='door'){
      if(!this.gesture){this.resetDraft();this.selectedId=this.hitEdge(raw,options?.tolerance)?.wall.id || null;}
      else if(this.mode==='door'){this.cutTo=fraction(raw,this.wall());this.cutFree=this.cutFree || !!options?.free;}
      this.emit();return;
    }
    if(!this.points.length)return;
    const point=this.point(raw,options);
    if(this.mode==='polyline')this.cursor=point;
    else if(this.gesture)this.points[this.mode==='edit' && this.editEndpoint==='a'?0:1]=point;
    this.emit();
  }
  async up(raw,options){
    if(!this.allowed() || this.pending || !this.gesture)return null;
    if(this.mode==='erase'){
      this.gesture=false;const wall=this.wall(),hit=this.hitEdge(raw,options?.tolerance);this.cancel();
      if(!wall || hit?.wall.id!==wall.id)return null;
      return this.submit({type:'wall.delete',id:wall.id,expectedSpatialRevision:this.view.scene.spatialRevision});
    }
    if(this.mode==='door'){
      this.cutTo=fraction(raw,this.wall());this.cutFree=this.cutFree || !!options?.free;this.gesture=false;
      const draft=this.draft();if(!draft?.valid){this.emit();return null;}
      return this.submit({type:'wall.cut',id:draft.cut.id,from:draft.cut.from,to:draft.cut.to,asDoor:true,expectedSpatialRevision:this.view.scene.spatialRevision});
    }
    if(this.mode==='edit'){
      const endpoint=this.editEndpoint;this.gesture=false;this.editEndpoint=null;
      return this.editSelectedEndpoint(endpoint,raw,options);
    }
    const point=this.point(raw,options);this.gesture=false;
    if(this.mode==='polyline'){
      this.appendPoint(point);
      this.cursor=null;this.emit();return null;
    }
    this.points[1]=point;
    const draft=this.draft();
    if(!draft?.valid){this.cancel();return null;}
    if(this.mode==='place-door')return this.submit({type:'door.add',...draft.segments[0],expectedSpatialRevision:this.view.scene.spatialRevision});
    return this.submit({type:'walls.add',segments:draft.segments});
  }
  async finish(){
    if(!this.allowed() || this.pending || this.mode!=='polyline')return null;
    const draft=this.draft();
    if(!draft?.valid)return null;
    return this.submit({type:'walls.add',segments:draft.segments});
  }
  appendPoint(point){
    if(same(this.points.at(-1),point))return;
    if(this.points.length<33)this.points.push(point);else this.overflow=true;
  }
  resetDraft(){this.points=[];this.cursor=null;this.gesture=false;this.editEndpoint=null;this.overflow=false;this.cutGesture=null;this.cutTo=null;this.cutFree=false;}
  cancel(){if(this.destroyed)return;this.resetDraft();this.emit();}
  wall(){return this.view?.scene?.walls?.find(wall=>wall.id===this.selectedId) || null;}
  selectWall(id){
    if(!this.allowed() || this.mode!=='edit' || this.pending)return null;
    this.selectedId=this.view.scene.walls.some(wall=>wall.id===id)?id:null;this.cancel();return wallCopy(this.wall());
  }
  hit(point,tolerance=0){
    if(!Number.isFinite(point?.x) || !Number.isFinite(point?.y))return null;
    tolerance=Number.isFinite(tolerance)?Math.max(0,tolerance):0;
    let hit=null,best=Infinity;
    for(const wall of this.view.scene.walls)for(const endpoint of ['a','b']){
      const d=distance(point,wall[endpoint]);if(d<=tolerance && d<best){hit={wall,endpoint};best=d;}
    }
    if(hit)return hit;
    return this.hitEdge(point,tolerance);
  }
  hitEdge(point,tolerance=0){
    if(!Number.isFinite(point?.x) || !Number.isFinite(point?.y))return null;
    tolerance=Number.isFinite(tolerance)?Math.max(0,tolerance):0;let hit=null,best=Infinity;
    for(const wall of this.view.scene.walls){const d=edgeDistance(point,wall);if(d<=tolerance && d<best){hit={wall,endpoint:null};best=d;}}
    return hit;
  }
  async editSelectedEndpoint(endpoint,raw,options){
    const wall=this.wall();
    if(!this.allowed() || this.mode!=='edit' || this.pending || !wall || !['a','b'].includes(endpoint))return null;
    const next=this.point(raw,options);
    if(same(wall[endpoint],next)){this.cancel();return null;}
    this.points=[copy(wall.a),copy(wall.b)];this.points[endpoint==='a'?0:1]=next;this.cursor=null;
    const draft=this.draft();
    if(!draft.valid){this.emit();return null;}
    return this.submit({type:'wall.update',id:wall.id,...draft.segments[0],expectedSpatialRevision:this.view.scene.spatialRevision});
  }
  async deleteSelected(){
    const wall=this.wall();
    if(!this.allowed() || this.mode!=='edit' || this.pending || !wall)return null;
    return this.submit({type:'wall.delete',id:wall.id,expectedSpatialRevision:this.view.scene.spatialRevision});
  }
  async submit(command){
    if(this.pending)return null;
    const request={epoch:this.epoch};this.pending=request;this.cancel();
    try{
      const result=await this.command(copy(command));
      return !this.destroyed && request.epoch===this.epoch?result:null;
    }catch(error){if(!this.destroyed && request.epoch===this.epoch)throw error;return null;}
    finally{if(this.pending===request){this.pending=null;this.emit();}}
  }
  destroy(){
    if(this.destroyed)return;
    this.destroyed=true;this.epoch++;this.pending=null;this.mode=null;this.selectedId=null;this.resetDraft();this.view=null;
    this.onPreview(null);this.onChange(this.getState());
  }
}
