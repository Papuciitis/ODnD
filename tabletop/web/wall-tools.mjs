import {normalizeWalls,wallPoint} from './spatial-geometry.mjs';
import {WallHistory,cutBox,mergeRoom,outline,splitAt,wallCommand} from './wall-drawing.mjs';

const MODES=new Set(['line','room','polyline','edit','erase','door','place-door','gap','box','fill']);
const copy=value=>structuredClone(value);
const same=(a,b)=>a?.x===b?.x && a?.y===b?.y;
const wallCopy=wall=>wall?copy(wall):null;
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
    this.history=new WallHistory();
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
      if(contextChanged || !this.allowed()){this.mode=null;this.selectedId=null;this.history=new WallHistory();}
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
    if(this.mode==='door' || this.mode==='gap')return this.doorDraft();
    if(this.proposal){
      const {edit,reason,points,active}=this.proposal;
      return {points:edit?.points || points,segments:edit?.walls || [],doors:edit?.doors,
        seams:edit?.seams || [],active,reason,valid:!reason,outline:true};
    }
    if(this.mode==='box' && points.length===2){
      const edit=cutBox(this.view.scene,...points);
      return {points,segments:[],seams:edit.seams,box:true,valid:!!edit.remove.length};
    }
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
    const scene=this.view?.scene;
    return copy({mode:this.mode,selectedWall,pending,canFinish,draft,
      canUndo:this.history.available(scene,'back'),canRedo:this.history.available(scene,'forward')});
  }
  emit(){
    if(this.destroyed)return;
    const state=this.getState();
    this.onPreview(state.draft || state.selectedWall?copy({mode:state.mode,selectedWall:state.selectedWall,draft:state.draft}):null);
    this.onChange(state);
  }
  down(raw,options){
    if(!this.allowed() || !this.mode || this.pending)return;
    if(this.mode==='fill'){
      const index=this.proposal?.points.findIndex(p=>distance(raw,p)<=options?.tolerance) ?? -1;
      this.dragNode=index;this.gesture=true;return;
    }
    if(this.mode==='erase' || this.mode==='door' || this.mode==='gap'){
      const hit=this.hitEdge(raw,options?.tolerance);this.selectedId=hit?.wall.id || null;this.resetDraft();this.gesture=!!hit;
      if(hit && this.mode!=='erase'){
        this.cutGesture={from:fraction(raw,hit.wall),threshold:Math.max(1e-6,(options?.tolerance || 0)/3)};this.cutFree=!!options?.free;
      }
      this.emit();return;
    }
    if(this.mode==='edit'){
      const hit=this.hit(raw,options?.tolerance);this.selectedId=hit?.wall.id || null;this.editEndpoint=hit?.endpoint || null;
      this.position=hit?fraction(raw,hit.wall):null;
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
    if(this.mode==='fill'){
      if(this.gesture && this.dragNode>=0)this.moveCorner(raw);
      return;
    }
    if(this.mode==='erase' || this.mode==='door' || this.mode==='gap'){
      if(!this.gesture){this.resetDraft();this.selectedId=this.hitEdge(raw,options?.tolerance)?.wall.id || null;}
      else if(this.mode!=='erase'){this.cutTo=fraction(raw,this.wall());this.cutFree=this.cutFree || !!options?.free;}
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
    if(this.mode==='fill'){
      this.gesture=false;
      if(this.dragNode>=0)this.moveCorner(raw);
      else this.onFill?.(raw);
      this.dragNode=null;return null;
    }
    if(this.mode==='box'){
      const scene=this.view.scene;
      let [start]=this.points,end=this.point(raw,options);
      if(same(start,end) && !options?.free){
        const g=scene.gridSize;
        start={x:Math.floor(raw.x/g)*g,y:Math.floor(raw.y/g)*g};
        end={x:start.x+g,y:start.y+g};
      }
      this.cancel();
      return this.submit(wallCommand(scene,cutBox(scene,start,end)));
    }
    if(this.mode==='erase'){
      this.gesture=false;const wall=this.wall(),hit=this.hitEdge(raw,options?.tolerance);this.cancel();
      if(!wall || hit?.wall.id!==wall.id)return null;
      return this.submit({type:'wall.delete',id:wall.id,expectedSpatialRevision:this.view.scene.spatialRevision});
    }
    if(this.mode==='door' || this.mode==='gap'){
      this.cutTo=fraction(raw,this.wall());this.cutFree=this.cutFree || !!options?.free;this.gesture=false;
      const draft=this.draft();if(!draft?.valid){this.emit();return null;}
      return this.submit({type:'wall.cut',id:draft.cut.id,from:draft.cut.from,to:draft.cut.to,asDoor:this.mode==='door',expectedSpatialRevision:this.view.scene.spatialRevision});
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
    if(this.mode==='room' && this.view.scene.walls.length+(this.view.scene.doors?.length || 0)){
      const points=draft.segments.map(edge=>edge.a);
      const merged=mergeRoom(this.view.scene,points);
      if(merged?.unchanged){this.cancel();return null;}
      if(merged)return this.submit(wallCommand(this.view.scene,merged));
      if(outline(this.view.scene,points).seams.length){
        this.setMode('fill');this.previewRoom(points);return null;
      }
    }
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
  resetDraft(){
    this.points=[];this.cursor=null;this.gesture=false;this.editEndpoint=null;this.overflow=false;
    this.cutGesture=null;this.cutTo=null;this.cutFree=false;this.proposal=null;this.dragNode=null;
  }
  cancel(){if(this.destroyed)return;this.resetDraft();this.emit();}
  wall(){return this.view?.scene?.walls?.find(wall=>wall.id===this.selectedId) || null;}
  selectWall(id,point){
    if(!this.allowed() || this.mode!=='edit' || this.pending)return null;
    this.selectedId=this.view.scene.walls.some(wall=>wall.id===id)?id:null;
    this.position=this.wall() && point?fraction(point,this.wall()):.5;
    this.cancel();return wallCopy(this.wall());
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
  previewRoom(points,options={}){
    if(!this.allowed() || this.mode!=='fill' || this.pending)return;
    this.proposal={points,active:0,joins:[],...options};
    this.refreshRoom();
  }
  moveCorner(point){
    const plan=this.proposal;
    plan.points[this.dragNode]={x:point.x,y:point.y};
    plan.joins=[];plan.active=0;this.refreshRoom();
  }
  refreshRoom(){
    const plan=this.proposal;
    plan.reason=null;plan.edit=null;
    try{
      plan.edit=outline(this.view.scene,plan.points,plan);
      wallCommand(this.view.scene,plan.edit);
    }catch(error){plan.reason=error.message;}
    this.emit();
  }
  async applyRoom(){
    if(!this.allowed() || !this.proposal || this.proposal.reason || this.pending)return;
    return this.submit(wallCommand(this.view.scene,this.proposal.edit));
  }
  async split(){
    if(!this.allowed() || this.mode!=='edit' || !this.wall() || this.pending)return;
    const at=this.position>0 && this.position<1?this.position:.5;
    return this.submit(wallCommand(this.view.scene,splitAt(this.wall(),at)));
  }
  async toggleTrait(trait){
    const wall=this.wall();
    if(!this.allowed() || this.mode!=='edit' || !wall || this.pending || !['hidden','trapped'].includes(trait))return;
    return this.submit({type:'wall.traits',id:wall.id,hidden:!!wall.hidden,trapped:!!wall.trapped,
      [trait]:!wall[trait],expectedSpatialRevision:this.view.scene.spatialRevision});
  }
  undo(){return this.restore('back');}
  redo(){return this.restore('forward');}
  async restore(direction){
    const scene=this.view?.scene;
    if(!this.allowed() || !this.mode || this.pending || !this.history.available(scene,direction))return;
    return this.submit(wallCommand(scene,this.history[direction].at(-1)[direction]),direction);
  }
  async submit(command,direction){
    if(this.pending)return null;
    const before=this.view.scene,context=this.context;
    const request={epoch:this.epoch};this.pending=request;this.cancel();
    try{
      const result=await this.command(copy(command));
      if(!this.destroyed && context===this.context && result?.scene && result.scene===this.view.scene){
        this.history.record(before,result.scene,direction);this.emit();
      }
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
