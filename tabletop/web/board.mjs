import {auxiliaryReadings,healthSummary,tokenBarsVisible,distanceLabel,tokenRadius} from './resources.mjs';
import {templateGeometry,templateLabel,templateContains} from './templates.mjs';
import {snapToken,tokenGridStep,fogLookup,fogPath,paintCells} from './grid.mjs';
import {conditionMarkerLayout,conditionColor,conditionAbbreviation} from './condition-markers.mjs';
import {travelLabel} from './travel.mjs';
import {normalizeRoute,evaluateRoute,routeCells,routeTiles} from './route-preview.mjs';
import {planRoute} from './route-planner.mjs';
import {sceneIndex} from './spatial-geometry.mjs';
import {WallTools} from './wall-tools.mjs';
import {VisionLayer} from './vision-layer.mjs';
import {beginLight,lightDraft,LightOverlay} from './map-lights.mjs';
import {senseLabels} from './spatial-sources.mjs';

const outlineColours={aurasight:'#d19aff',lifesight:'#77efb0',bloodsense:'#ff828c',heatvision:'#ffac62',
  websense:'#e5efff',woodsense:'#cced78',etherealsight:'#9bc9ff',movement:'#ffdf77',
  undeadsense:'#bfd7f2',electrolocation:'#79e2ff',weakness:'#ff9480'};
function perceptionKey(key,view){
  if(!key)return;
  const {vision,perception,revealMap}=view.scene;
  if(view.self.role!=='player' || !vision){key.hidden=true;return;}
  const labels=[],modes=new Set(vision.senses.map(row=>row.mode || 'gray'));
  if(!revealMap){
    labels.push([{daylight:'Daylight',dim:'Dim light',darkness:'Darkness',magical:'Magical darkness'}[vision.ambient]]);
    if(modes.has('gray'))labels.push(['Night sight','#d9e0e5']);
    if(modes.has('sonar'))labels.push(['Sonar','#74dfde']);
    if(modes.has('true'))labels.push(['Truesight','#ffec98']);
  }
  for(const kind of new Set(perception?.outlines.map(row=>row.kind)))labels.push([senseLabels[kind],outlineColours[kind]]);
  for(const kind of perception?.nearby || [])labels.push([senseLabels[kind]+' nearby','#ffdf77']);
  const signature=JSON.stringify(labels);key.hidden=!labels.length;
  if(signature===key.dataset.labels)return;
  key.dataset.labels=signature;
  key.replaceChildren(...labels.map(([label,colour])=>{
    const span=key.ownerDocument.createElement('span');span.textContent=label;
    if(colour)span.style.color=colour;
    return span;
  }));
}

export class MapBoard {
  constructor(canvas,{onSelect,onMove,onRouteMove,onWallCommand,onFog,onError,onContext,interactive=true}) {
    this.canvas=canvas;this.ctx=canvas.getContext('2d');Object.assign(this,{onSelect,onMove,onRouteMove,onFog,onError,onContext});
    this.measureUnit='ft';
    this.templateConfig={shape:'circle',size:20,width:5,coneAngle:60,unit:'ft'};
    this.tool='select';this.brush=1;this.enabled=false;this.camera=null;this.selected=null;
    this.conditionNodes=new Map();this.travelNodes=new Map();this.pingNodes=new Map();this.tagNodes=new Map();this.animations=new Map();
    this.doorNodes=new Map();
    this.interactive=interactive;this.destroyed=false;
    this.visionLayer=new VisionLayer({interactive,onReady:()=>this.requestDraw()});
    const styles=canvas.ownerDocument?.defaultView?.getComputedStyle?.(canvas);
    this.fontFamily=styles?.fontFamily || 'system-ui, sans-serif';
    this.fonts=canvas.ownerDocument?.fonts;
    this.redrawWithFonts=()=>{if(!this.destroyed && canvas.isConnected)this.draw();};
    this.fonts?.ready?.then(this.redrawWithFonts);
    this.fonts?.addEventListener?.('loadingdone',this.redrawWithFonts);
    if(canvas.parentElement && canvas.ownerDocument){
      this.conditionHost=canvas.ownerDocument.createElement('div');this.conditionHost.className='map-conditions';
      this.conditionHost.setAttribute('aria-label','Map markers');canvas.parentElement.append(this.conditionHost);
    }
    if(!interactive)return;
    this.perceptionKey=canvas.ownerDocument?.getElementById?.('perception-key');
    this.flushExploration=()=>this.visionLayer.flushExploration();
    this.canvas.ownerDocument?.defaultView?.addEventListener?.('pagehide',this.flushExploration);
    this.lightRange=20;this.lightOverlay=new LightOverlay();
    this.wallTools=new WallTools({command:onWallCommand,onPreview:preview=>{this.wallPreview=preview;this.requestDraw();},onChange:state=>this.onWallChange?.(state)});
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);
    canvas.addEventListener('pointerdown',e=>this.down(e));
    canvas.addEventListener('pointermove',e=>this.move(e));
    canvas.addEventListener('pointerleave',()=>{if(!this.drag){this.hovered=null;this.requestDraw();}});
    canvas.addEventListener('pointerup',e=>this.up(e));
    canvas.addEventListener('pointercancel',()=>this.cancelGesture());
    canvas.addEventListener('lostpointercapture',event=>{if(event && this.releasedPointer===event.pointerId){this.releasedPointer=null;return;}this.cancelGesture();});
    canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoom(e.deltaY>0 ? .9 : 1.1,e.offsetX,e.offsetY);},{passive:false});
    canvas.addEventListener('contextmenu',e=>{e.preventDefault();this.context(e);});
    canvas.addEventListener('keydown',e=>this.keyboard(e));
    canvas.addEventListener('keyup',e=>{this.keyboardQueue=this.keyboardQueue.filter(intent=>!intent.repeat || intent.key!==e.key);});
    canvas.addEventListener('blur',()=>this.cancelKeyboardMoves());
  }
  get enabled(){return this._enabled;}
  set enabled(value){if(!value){this.cancelKeyboardMoves();this.cancelGesture();this.wallTools?.setMode(null);if(this.tool==='lights')this.tool='select';}this._enabled=value;}
  get selected(){return this._selected;}
  set selected(value){if(this._selected!==value){this.cancelKeyboardMoves();this.cancelRoute();}this._selected=value;}
  get tool(){return this._tool;}
  set tool(value){this.cancelGesture();this.wallTools?.setMode(null);this._tool=value;this.onToolChange?.(value);this.onEditChange?.();}
  get forceMovement(){return this._forceMovement;}
  set forceMovement(value){this._forceMovement=value;this.routeChanged();}
  setScope(scope=null){
    this.visionLayer.setScope(scope);
    const key=JSON.stringify(scope);if(this.scopeKey!==key){this.clearPartyMarkers();this.clearDoors();this.scopeKey=key;this.scope=scope;this.routePending=null;this.cancelGesture();this.cancelKeyboardMoves(true);}
    this.wallTools?.setView(this.view,scope);
  }
  cancelGesture(){clearTimeout(this.longPress);this.drag=null;this.lightPreview=null;this.stroke=null;this.touchStart=null;this.cancelRoute();this.wallTools?.cancel();this.requestDraw();}
  cancelRoute(){this.routeDraft=null;if(this.drag?.kind==='token')this.drag=null;this.routeChanged();}
  routeKey(token){
    const s=this.view?.scene;return JSON.stringify([this.scopeKey,this.view?.id,this.view?.self.id,this.view?.self.role,s?.mapAsset,s?.width,s?.height,s?.gridSize,s?.distancePerSquare,s?.distanceUnit,s?.spatialRevision,token?.id,token?.ownerId,token?.x,token?.y,token?.mobility?.z || 0,token?.size]);
  }
  beginRoute(id=this.selected){
    const token=this.view?.scene.tokens.find(row=>row.id===id);
    if(this.interactive===false || this.routePending || !token || !this.canMove(token))return false;
    this.tool='select';this.wallTools?.setMode(null);this.selected=id;this.cancelKeyboardMoves();
    this.canvas.focus({preventScroll:true});
    const start={x:token.x,y:token.y,z:token.mobility?.z || 0};
    this.routeDraft={kind:'plan',id,start,points:[start],key:this.routeKey(token)};this.routeChanged();return true;
  }
  routeEvaluation(includeCandidate=true){
    const draft=this.routeDraft,scene=this.view?.scene,token=scene?.tokens.find(row=>row.id===draft?.id);
    if(!draft || !token || !this.canMove(token) || this.routeKey(token)!==draft.key)return null;
    try{
      const hovering=!!(includeCandidate && draft.candidate);
      const anchors=normalizeRoute({scene,token,start:draft.start,points:hovering?[...draft.points,draft.candidate]:draft.points});
      const force=!!this.forceMovement && this.view.self.role==='dm',known=Number.isFinite(token.travelState?.multiplier),multiplier=known?token.travelState.multiplier:1;
      const slot=hovering?'hover':'confirmed',cacheKey=JSON.stringify([anchors,force]);
      if(draft[slot]?.scene===scene && draft[slot].key===cacheKey)return draft[slot].result;
      const geometryKey=JSON.stringify([this.scopeKey,this.view.id,this.view.self.id,this.view.self.role,scene.mapAsset,scene.width,scene.height,scene.spatialRevision]);
      if(this.routeIndexKey!==geometryKey){this.routeIndex=sceneIndex(scene);this.routeIndexKey=geometryKey;}
      const traversal={scene,token,metric:scene.adventure?.metric || 'straight',footprint:tokenRadius(scene,token),force,wallPassage:token.conditions?.some(row=>row.id==='ethereal'),dm:this.view.self.role==='dm',index:this.routeIndex};
      const points=planRoute({...traversal,points:anchors});
      const input={...traversal,start:draft.start,points,multiplier,remaining:known && scene.combat?.active && scene.adventure?.limitDistance?token.travelState.remaining ?? null:null},result=evaluateRoute(input);
      const uncertainWall=!known && !force && this.view.self.role==='dm' && scene.combat?.active && scene.adventure?.limitDistance && result.stop?.reason==='wall';
      let reason=result.stop?.reason==='wall' && !uncertainWall?'A wall blocks this route.':null;
      if(!traversal.dm){
        const revealed=scene.fog?.enabled?fogLookup(scene.fog):null;
        if(token.hidden || revealed && points.some((point,i)=>routeCells(i?points[i-1]:point,point,scene).some(cell=>!revealed.has(cell))))reason='Keep the whole route within the revealed map.';
      }
      if(result.stop?.reason==='range' && result.cost<=1e-8)reason='No movement remains for this turn.';
      const cost=uncertainWall?evaluateRoute({...input,wallPassage:true}).cost:result.cost;
      const distance=Math.round(cost*10)/10,label=reason || (points.length===1 && draft.kind==='plan'?'Click the map to add waypoints.':distance+' ft'+(!known && !force?' distance · movement cost is private'+(uncertainWall?' · wall ahead; move needs confirmation':''):result.stop?.reason==='range'?' · stops at remaining movement':' movement'));
      const tiles=routeTiles(result.points,scene,tokenGridStep(scene,token));
      const evaluated={points,accepted:result.points,tiles,cost,stop:result.stop,canSubmit:points.length>1 && !reason,label};
      draft[slot]={scene,key:cacheKey,result:evaluated};return evaluated;
    }catch(error){return {points:draft.points,accepted:[],cost:null,stop:null,canSubmit:false,label:error.message};}
  }
  getRouteState(){
    const result=this.routeEvaluation(),confirmed=this.routeDraft?.candidate?this.routeEvaluation(false):result;
    return {active:!!result,planning:!!result && this.routeDraft.kind==='plan',pending:!!this.routePending,...(result || {points:[],accepted:[],canSubmit:false,label:''}),canSubmit:!this.routePending && !!confirmed?.canSubmit};
  }
  routeChanged(){if(this.destroyed)return;this.onRouteChange?.(this.getRouteState());this.requestDraw();}
  async submitRoute(){
    const draft=this.routeDraft,result=this.routeEvaluation(false);
    if(this.routePending || !draft || !result?.canSubmit)return null;
    const request={};this.routePending=request;this.routeDraft=null;this.routeChanged();
    try{
      const payload={id:draft.id,points:result.points,expectedSpatialRevision:this.view.scene.spatialRevision,expectedStart:{...draft.start}};
      const next=await (this.onRouteMove?this.onRouteMove(payload):this.onMove?.(draft.id,result.points.at(-1).x,result.points.at(-1).y));
      return !this.destroyed && draft.key===this.routeKey(this.view?.scene.tokens.find(row=>row.id===draft.id))?next:null;
    }catch(error){if(!this.destroyed && draft.key===this.routeKey(this.view?.scene.tokens.find(row=>row.id===draft.id)))this.onError?.(error.message || String(error));return null;}
    finally{if(this.routePending===request){this.routePending=null;this.routeChanged();}}
  }
  setWallMode(mode){
    if(this.interactive===false || !this.enabled)return;
    this.cancelGesture();this.tool='select';this.wallTools?.setMode(mode);
  }
  wallOptions(event){return {free:!!event.altKey || !!this.wallFree,tolerance:8/this.camera.z};}
  wallResult(result){Promise.resolve(result).catch(error=>this.onError?.(error.message || String(error)));}
  cancelKeyboardMoves(resetSession=false){this.keyboardQueue=[];this.keyboardMove=null;if(resetSession)this.keyboardRequests?.clear();}
  keyboard(e) {
    if(this.enabled && this.wallTools?.mode && (e.ctrlKey || e.metaKey) && ['z','y'].includes(e.key.toLowerCase())){
      e.preventDefault();
      this.wallResult(e.shiftKey || e.key.toLowerCase()==='y'?this.wallTools.redo():this.wallTools.undo());
      return;
    }
    if(e.key==='Escape'){e.preventDefault();if(this.tool==='lights')this.tool='select';else {this.cancelGesture();this.wallTools?.setMode(null);}return;}
    if(e.key==='Delete' && this.enabled && this.wallTools?.getState().mode==='edit'){
      e.preventDefault();if(!e.repeat)this.wallResult(this.wallTools.deleteSelected());return;
    }
    if(this.routeDraft?.kind==='plan' || this.tool==='lights' || this.wallTools?.mode)return;
    const vectors={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]},vector=vectors[e.key];
    const token=this.view?.scene.tokens.find(token=>token.id===this.selected);
    if(!vector || !token)return;
    e.preventDefault();
    this.cancelRoute();this.wallTools?.setMode(null);
    if(!this.canMove(token)){this.cancelKeyboardMoves();this.movementBlocked(token);return;}
    if(!e.repeat || !this.keyboardQueue.some(intent=>intent.repeat && intent.key===e.key))this.keyboardQueue.push({key:e.key,vector,repeat:!!e.repeat});
    this.drainKeyboardMoves();
  }
  movementBlocked(token) {
    if(token.ownerId===this.view?.self.id && (token.conditionState?.blocked || token.travelState?.turnLocked))this.onError?.(token.travelState?.turnLocked?'Wait for this token’s initiative turn.':'Cannot move: '+token.conditionState.reason+'.');
  }
  drainKeyboardMoves() {
    if(!this.keyboardQueue.length || this.destroyed)return;
    const token=this.view?.scene.tokens.find(token=>token.id===this.selected);
    if(!token || !this.canMove(token)){this.cancelKeyboardMoves();if(token)this.movementBlocked(token);return;}
    const requests=this.keyboardRequests ||= new Map(),pending=requests.get(token.id);
    if(pending && pending.room===this.view.id && pending.actor===this.view.self.id)return;
    const {vector:[x,y]}=this.keyboardQueue.shift(),scene=this.view.scene,step=tokenGridStep(scene,token);
    const session={room:this.view.id,actor:this.view.self.id,token:token.id};this.keyboardMove=session;requests.set(token.id,session);
    const finish=(next,error)=>{
      const active=requests.get(session.token)===session;
      if(active)requests.delete(session.token);
      if(this.keyboardMove===session)this.keyboardMove=null;
      if(!active || !this.enabled || this.view?.id!==session.room || this.view?.self.id!==session.actor || this.selected!==session.token)return;
      if(error || !next){this.cancelKeyboardMoves();if(error)this.onError?.(error.message || String(error));return;}
      this.drainKeyboardMoves();
    };
    try {
      const result=this.onMove(token.id,Math.max(0,Math.min(scene.width-1,token.x+x*step)),Math.max(0,Math.min(scene.height-1,token.y+y*step)));
      if(result?.then)Promise.resolve(result).then(next=>finish(next),error=>finish(null,error));
      else {if(requests.get(session.token)===session)requests.delete(session.token);if(this.keyboardMove===session)this.cancelKeyboardMoves();}
    }catch(error){finish(null,error);}
  }
  destroy() {
    this.destroyed=true;this.enabled=false;this.cancelKeyboardMoves(true);this.observer?.disconnect();
    this.fonts?.removeEventListener?.('loadingdone',this.redrawWithFonts);
    if(this.frame)cancelAnimationFrame(this.frame);this.frame=null;
    clearTimeout(this.longPress);this.animations.clear();
    this.wallTools?.destroy();
    if(this.flushExploration)this.canvas.ownerDocument?.defaultView?.removeEventListener?.('pagehide',this.flushExploration);
    this.visionLayer.destroy();
    this.clearDoors();
    this.clearPartyMarkers();
    this.conditionHost?.remove();this.conditionNodes.clear();this.travelNodes.clear();this.pingNodes.clear();
    this.view=null;this.image=null;
  }
  setView(view) {
    const old=this.view?.scene;
    const changedSession=this.view?.id!==view.id || this.view?.self.id!==view.self.id;
    if(old && old.mapAsset!==view.scene.mapAsset && this.interactive){
      this.cancelGesture();this.cancelKeyboardMoves(true);
      this.measure=null;this.templatePreview=null;this.tool='select';
    }
    if(changedSession || old?.mapAsset!==view.scene.mapAsset){this.clearPartyMarkers();this.clearDoors();}
    if(changedSession)this.cancelKeyboardMoves(true);
    const currentIds=new Set(view.scene.tokens.map(token=>token.id));
    if(changedSession || old?.mapAsset!==view.scene.mapAsset)this.animations.clear();
    else {
      const previousById=new Map(old.tokens.map(token=>[token.id,token]));
      for(const token of view.scene.tokens){
        const previous=previousById.get(token.id);
        if(previous && token.motion?.id!==previous.motion?.id){
          // A lighting or wall change can make an old path visible again.
          // Replaying it here would teleport the stationary token backwards.
          const origin=token.motion?.from;
          const stale=origin && previous.x===token.x && previous.y===token.y &&
            (previous.mobility?.z || 0)===(token.mobility?.z || 0) && (origin.x!==token.x || origin.y!==token.y || (origin.z || 0)!==(token.mobility?.z || 0));
          if(token.motion?.duration>0 && !stale){
            const from=token.motion.from || {x:previous.x,y:previous.y,z:previous.mobility?.z || 0},to=token.motion.to || {x:token.x,y:token.y,z:token.mobility?.z || 0};
            const prior=this.animations.get(token.id),now=performance.now();
            const feet=(view.scene.distancePerSquare ?? 5)*(view.scene.distanceUnit==='m'?1/.3048:1)/(view.scene.gridSize || 50);
            let points=token.motion.points || [from,to],duration=token.motion.duration;
            // Chain rapid own steps through the accepted corners. Starting
            // a new straight tween here would cut through walls or teleport.
            if(prior && this.interactive && token.ownerId===view.self.id && token.ownerId===previous.ownerId &&
               old.spatialRevision===view.scene.spatialRevision && prior.points.length+points.length<=256 &&
               prior.to.x===from.x && prior.to.y===from.y && prior.to.z===from.z && now<prior.start+prior.duration){
              const {point,index}=this.sampleMotion(prior,now);
              points=[point,...prior.points.slice(index+1),...points.slice(1)];
              duration+=Math.min(120,prior.start+prior.duration-now);
            }
            const lengths=points.slice(1).map((point,i)=>Math.hypot((point.x-points[i].x)*feet,(point.y-points[i].y)*feet,(point.z || 0)-(points[i].z || 0)));
            this.animations.set(token.id,{from,to,points,lengths,length:lengths.reduce((sum,value)=>sum+value,0),start:now,duration});
          }
          else this.animations.delete(token.id);
        }
      }
    }
    for(const id of this.animations.keys())if(!currentIds.has(id))this.animations.delete(id);
    this.view=view;
    if(this.tool==='lights' && (changedSession || view.self.role!=='dm' || old?.mapAsset!==view.scene.mapAsset || old?.spatialRevision!==view.scene.spatialRevision))this.tool='select';
    this.lightOverlay?.update(view);
    this.visionLayer.update(view,changedSession?null:old);
    perceptionKey(this.perceptionKey,view);
    const draftedToken=view.scene.tokens.find(token=>token.id===this.routeDraft?.id);
    if(this.routeDraft && (!draftedToken || this.routeKey(draftedToken)!==this.routeDraft.key || !this.canMove(draftedToken)))this.cancelRoute();
    else if(this.routeDraft)this.routeChanged();
    this.wallTools?.setView(view,this.scope);
    if(!this.camera || old?.mapAsset!==view.scene.mapAsset || old?.width!==view.scene.width || old?.height!==view.scene.height)this.initialPosition();
    this.draw();
  }
  sampleMotion(animation,now){
    const fraction=Math.min(1,Math.max(0,(now-animation.start)/animation.duration));
    let remaining=animation.length*fraction,index=0;
    while(index<animation.lengths.length-1 && remaining>animation.lengths[index])remaining-=animation.lengths[index++];
    const from=animation.points[index],to=animation.points[index+1] || from,portion=animation.lengths[index]?remaining/animation.lengths[index]:1,point={};
    for(const key of ['x','y','z'])point[key]=(from[key] || 0)+((to[key] || 0)-(from[key] || 0))*portion;
    return {point,index};
  }
  displayToken(token){
    const animation=this.animations?.get(token.id);if(!animation)return token;
    const now=performance.now();
    if(now>=animation.start+animation.duration){this.animations.delete(token.id);return token;}
    const {point}=this.sampleMotion(animation,now);
    return {...token,x:point.x,y:point.y,mobility:{...token.mobility,z:point.z}};
  }
  setImage(url) {
    const image=new Image();this.image=image;
    const current=()=>!this.destroyed && this.image===image;
    image.onload=()=>{if(current())this.draw();};image.onerror=()=>{if(current())this.onError('The map image could not be loaded.');};image.src=url;
  }
  resize() {
    const r=this.canvas.getBoundingClientRect();if(!r.width || !r.height)return;
    const oldWidth=this.width,oldHeight=this.height;
    this.width=r.width;this.height=r.height;this.dpr=Math.min(devicePixelRatio || 1,2);
    if(this.interactive===false && this.conditionHost){
      Object.assign(this.conditionHost.style,{inset:'auto',left:(this.canvas.offsetLeft || 0)+'px',top:(this.canvas.offsetTop || 0)+'px',width:r.width+'px',height:r.height+'px'});
    }
    this.canvas.width=Math.round(r.width*this.dpr);this.canvas.height=Math.round(r.height*this.dpr);
    if(this.view && (!this.camera || !oldWidth || !oldHeight))this.initialPosition();
    else {if(this.camera){this.camera.x+=(r.width-oldWidth)/2;this.camera.y+=(r.height-oldHeight)/2;}this.draw();}
  }
  initialPosition() {
    const token=this.view?.scene.tokens.find(t=>t.ownerId===this.view.self.id) || this.view?.scene.tokens[0];
    if(this.width<600 && token){const z=.9;this.camera={z,x:this.width/2-token.x*z,y:this.height/2-token.y*z};this.draw();}
    else this.fit();
  }
  fit() {
    if(!this.view || !this.width || !this.height)return;
    const s=this.view.scene,preview=this.interactive===false;
    const z=preview?Math.min((this.width-24)/s.width,(this.height-24)/s.height):Math.max(.08,Math.min((this.width-40)/s.width,(this.height-110)/s.height));
    this.camera={z,x:(this.width-s.width*z)/2,y:(this.height-s.height*z)/2+(preview?0:10)};this.draw();
  }
  zoom(factor,x=this.width/2,y=this.height/2) {
    if(!this.camera)return;
    const c=this.camera,z=Math.min(Math.max(4,80/(this.view?.scene.gridSize || 50)),Math.max(.08,c.z*factor)),k=z/c.z;
    c.x=x-(x-c.x)*k;c.y=y-(y-c.y)*k;c.z=z;this.requestDraw();
  }
  point(e) {
    const r=this.canvas.getBoundingClientRect(),c=this.camera;
    return {x:(e.clientX-r.left-c.x)/c.z,y:(e.clientY-r.top-c.y)/c.z};
  }
  center(point) {this.camera.x=this.width/2-point.x*this.camera.z;this.camera.y=this.height/2-point.y*this.camera.z;this.draw();}
  measureFrom(point) {this.tool='measure';this.measure={start:point,end:point};this.measureAnchor=point;this.draw();}
  context(e) {
    if(!this.view || !this.camera)return;
    this.cancelGesture();
    const point=this.point(e),token=this.hit(point);
    if(this.enabled && this.view.self.role==='dm' && this.wallTools && !this.wallTools.pending){
      const hit=this.wallTools.hitEdge(point,8/this.camera.z);
      if(hit && (!this.bodyAt(point) || this.wallTools.mode)){
        this.setWallMode('edit');
        this.wallTools.selectWall(hit.wall.id,point);
        this.onWallContext?.();
        return;
      }
    }
    if(token){this.selected=token.id;this.onSelect(token.id);}
    const templateIds=[...(this.view.scene.templates || [])].reverse().filter(area=>templateContains(area,point,this.view.scene)).map(area=>area.id);
    const trapIds=[...(this.view.scene.traps || [])].reverse().filter(area=>templateContains(area,point,this.view.scene)).map(area=>area.id);
    const preview=!!this.templatePreview && templateContains(this.templatePreview,point,this.view.scene);
    this.onContext?.({tokenId:token?.id || null,templateIds,trapIds,preview,x:e.clientX,y:e.clientY,point});this.draw();
  }
  canMove(t) {return this.enabled && (!t.travelState?.paused || this.forceMovement && this.view.self.role==='dm') && (this.view.self.role==='dm' || t.ownerId===this.view.self.id && !t.conditionState?.blocked && !t.travelState?.turnLocked);}
  bodyAt(p) {
    const tokens=this.view.scene.tokens;
    for(let i=tokens.length-1;i>=0;i--){const token=tokens[i],point=this.displayToken(token);if(Math.hypot(point.x-p.x,point.y-p.y)<tokenRadius(this.view.scene,token)*1.3)return token;}
  }
  hit(p) {
    const tokens=this.view.scene.tokens;
    const body=this.bodyAt(p);
    if(body)return body;
    for(let i=tokens.length-1;i>=0;i--){const original=tokens[i];
      if(!tokenBarsVisible(original,this.selected,this.hovered))continue;
      const token=this.displayToken(original);
      const r=tokenRadius(this.view.scene,token);
      const bars=1+auxiliaryReadings(token).length,z=this.camera.z;
      const offset=conditionMarkerLayout(this.view.scene,token,this.camera)?.offset || 0;
      const halfWidth=(token.id===this.selected?78:72)/z,top=token.y+r+(6+offset)/z;
      if(Math.abs(p.x-token.x)<=halfWidth && p.y>=top && p.y<=top+bars*26/z)return original;
    }
  }
  down(e) {
    if(this.destroyed || this.interactive===false || !this.view || !this.camera || e.button>1)return;
    this.releasedPointer=null;this.cancelKeyboardMoves();
    this.canvas.focus({preventScroll:true});this.canvas.setPointerCapture(e.pointerId);
    const p=this.point(e);
    if(this.tool==='lights' && e.button===0){
      if(this.enabled && this.view.self.role==='dm'){
        this.drag=beginLight(this.view.scene,p,this.camera.z,this.lightRange);
        this.lightPreview=lightDraft(this.view.scene,this.drag,p,this.camera.z);this.requestDraw();
      }
      return;
    }
    if(this.enabled && this.wallTools?.getState().mode && e.button===0){this.wallTools.down(p,this.wallOptions(e));this.drag={kind:'wall'};return;}
    if(this.routeDraft?.kind==='plan' && e.button===0){
      if(this.enabled && !this.routePending){
        const draft=this.routeDraft,token=this.view.scene.tokens.find(row=>row.id===draft.id);
        try{draft.points=normalizeRoute({scene:this.view.scene,token,start:draft.start,points:[...draft.points,p]});draft.candidate=null;}
        catch(error){this.onError?.(error.message);}
        this.routeChanged();
      }return;
    }
    if(e.shiftKey && e.button===0 && this.enabled){this.onPing?.(p);return;}
    if(e.pointerType==='touch'){
      this.touchStart={x:e.clientX,y:e.clientY};this.longPressed=false;
      this.longPress=setTimeout(()=>{this.longPressed=true;this.context(e);},550);
    }
    if(['reveal','conceal'].includes(this.tool) && this.view.self.role==='dm' && this.enabled) {
      this.stroke={cells:new Set(),reveal:this.tool==='reveal'};this.paint(p);return;
    }
    if(this.tool==='template'){
      const origin=this.templateAnchor || {x:Math.max(0,Math.min(this.view.scene.width-1,p.x)),y:Math.max(0,Math.min(this.view.scene.height-1,p.y))};
      this.templatePreview={...this.templateConfig,...origin,angle:0};this.templateAnchor=null;
      this.drag={kind:'template'};this.onTemplate?.();this.draw();return;
    }
    if(this.tool==='measure') {this.measure={start:this.measureAnchor || p,end:p};this.measureAnchor=null;this.drag={kind:'measure'};this.draw();return;}
    const token=this.tool==='select' && e.button===0 ? this.hit(p) : null;
    if(token) {
      this.selected=token.id;this.onSelect(token.id);
      if(this.canMove(token) && !this.routePending){
        const displayed=this.displayToken(token),start={x:token.x,y:token.y,z:token.mobility?.z || 0};
        this.routeDraft={kind:'drag',id:token.id,start,points:[start],key:this.routeKey(token)};
        this.drag={kind:'token',id:token.id,x:token.x,y:token.y,pointerX:e.clientX,pointerY:e.clientY,moved:false,offsetX:p.x-displayed.x,offsetY:p.y-displayed.y};this.routeChanged();
      }
      else if(token.ownerId===this.view.self.id && (token.conditionState?.blocked || token.travelState?.turnLocked))this.onError(token.travelState?.turnLocked?'Wait for this token’s initiative turn.':'Cannot move: '+token.conditionState.reason+'.');
      this.draw();return;
    }
    this.drag={kind:'pan',x:e.clientX,y:e.clientY,cx:this.camera.x,cy:this.camera.y};
  }
  move(e) {
    if(!this.view || !this.camera)return;
    if(this.touchStart && Math.hypot(e.clientX-this.touchStart.x,e.clientY-this.touchStart.y)>8)clearTimeout(this.longPress);
    if(this.longPressed)return;
    if(this.drag?.kind==='pan'){
      this.camera.x=this.drag.cx+e.clientX-this.drag.x;this.camera.y=this.drag.cy+e.clientY-this.drag.y;
      this.requestDraw();return;
    }
    if(this.drag?.kind==='light'){
      this.lightPreview=lightDraft(this.view.scene,this.drag,this.point(e),this.camera.z);this.requestDraw();return;
    }
    if(this.enabled && this.wallTools?.getState().mode){this.wallTools.move(this.point(e),this.wallOptions(e));return;}
    if(this.routeDraft?.kind==='plan'){
      const p=this.point(e),s=this.view.scene;this.routeDraft.candidate={x:Math.max(0,Math.min(s.width-1,p.x)),y:Math.max(0,Math.min(s.height-1,p.y))};this.routeChanged();return;
    }
    if(this.stroke){this.paint(this.point(e));return;}
    if(!this.drag){const hovered=this.hit(this.point(e))?.id;if(hovered!==this.hovered){this.hovered=hovered;this.requestDraw();}return;}
    if(this.drag.kind==='measure')this.measure.end=this.point(e);
    else if(this.drag.kind==='template'){
      const p=this.point(e),area=this.templatePreview;
      area.angle=Math.atan2(p.y-area.y,p.x-area.x)*180/Math.PI;
    }
    else {
      if(!this.drag.moved && Math.hypot(e.clientX-this.drag.pointerX,e.clientY-this.drag.pointerY)<4)return;
      this.drag.moved=true;
      const p=this.point(e),s=this.view.scene,token=s.tokens.find(token=>token.id===this.drag.id);
      const position={x:Math.max(0,Math.min(s.width-1,p.x-this.drag.offsetX)),y:Math.max(0,Math.min(s.height-1,p.y-this.drag.offsetY))};
      Object.assign(this.drag,token?.size<1?snapToken(s,token,position):position);
      if(this.routeDraft?.kind==='drag'){this.routeDraft.points=[this.routeDraft.start,{...position,z:this.routeDraft.start.z}];this.routeChanged();}
    }
    this.requestDraw();
  }
  up(e) {
    clearTimeout(this.longPress);this.touchStart=null;
    if(this.longPressed){this.longPressed=false;return;}
    const drag=this.drag,stroke=this.stroke;this.drag=null;this.stroke=null;
    if(drag?.kind==='light'){
      this.lightPreview=null;
      const drop=lightDraft(this.view.scene,drag,this.point(e),this.camera.z);
      if(drop && this.enabled && this.tool==='lights' && this.view.self.role==='dm'){
        const {id,x,y,range,moved}=drop;
        if(id && !moved)this.onLightSelect?.(id);
        else this.onLightDrop?.(id,id?{x,y}:{x,y,range});
      }
    }else if(drag?.kind==='wall' && this.enabled)this.wallResult(this.wallTools.up(this.point(e),this.wallOptions(e)));
    else if(drag?.kind==='token'){if(drag.moved)this.submitRoute();this.cancelRoute();}
    // Clear the gesture first: releasing capture also fires lostpointercapture.
    this.releasedPointer=e.pointerId;
    if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId);
    if(stroke?.cells.size)this.onFog([...stroke.cells],stroke.reveal);
    if(drag?.kind==='template')this.onTemplate?.();
    this.draw();
  }
  paint(p) {
    const s=this.view.scene,cols=Math.ceil(s.width/s.gridSize),rows=Math.ceil(s.height/s.gridSize),radius=Math.floor(this.brush/2);
    const previousSize=this.stroke.cells.size;
    const x=Math.floor(p.x/s.gridSize),y=Math.floor(p.y/s.gridSize);
    for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++) {
      const a=x+dx,b=y+dy;if(a>=0 && a<cols && b>=0 && b<rows)this.stroke.cells.add(b*cols+a);
    }
    if(this.stroke.cells.size!==previousSize)this.requestDraw();
  }
  requestDraw() {
    if(this.destroyed || this.frame)return;
    if(typeof requestAnimationFrame!=='function'){this.draw();return;}
    this.frame=requestAnimationFrame(()=>{this.frame=null;this.draw();});
  }
  draw() {
    if(this.destroyed)return;
    if(this.frame){cancelAnimationFrame(this.frame);this.frame=null;}
    const ctx=this.ctx;if(!this.width || !this.height)return;
    ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.clearRect(0,0,this.width,this.height);
    if(!this.view || !this.camera){this.clearPartyMarkers();this.clearDoors();this.conditionHost?.replaceChildren();this.conditionNodes?.clear();this.travelNodes?.clear();return;}
    const s=this.view.scene,c=this.camera,dm=this.view.self.role==='dm';
    ctx.save();ctx.translate(c.x,c.y);ctx.scale(c.z,c.z);
    ctx.fillStyle='#314735';ctx.fillRect(0,0,s.width,s.height);
    if(this.image?.complete && this.image.naturalWidth)ctx.drawImage(this.image,0,0,s.width,s.height);
    if(s.showGrid && s.gridSize*c.z>=5){ctx.lineWidth=2.5/c.z;ctx.strokeStyle='rgba(8,20,14,'+(s.gridOpacity ?? .6)+')';ctx.beginPath();
      for(let x=0;x<=s.width;x+=s.gridSize){ctx.moveTo(x,0);ctx.lineTo(x,s.height);}
      for(let y=0;y<=s.height;y+=s.gridSize){ctx.moveTo(0,y);ctx.lineTo(s.width,y);}ctx.stroke();
      ctx.lineWidth=1/c.z;ctx.strokeStyle='rgba(248,246,221,'+(s.gridOpacity ?? .6)+')';ctx.stroke();}
    this.drawWalls();
    for(const template of s.templates || [])this.drawTemplate(template,false);
    for(const trap of s.traps || [])this.drawTemplate(trap,false,true);
    if(this.templatePreview)this.drawTemplate(this.templatePreview,true);
    if(dm && s.fog.enabled && !s.revealMap && s.fog.pages){
      const fog=this.stroke?paintCells(s.fog,this.stroke.cells,this.stroke.reveal):s.fog;
      ctx.save();fogPath(ctx,fog,s.width,s.height,s.gridSize,false);
      ctx.fillStyle='#101f19a8';ctx.fill('evenodd');ctx.restore();
    }else if(dm && s.fog.enabled && !s.revealMap){const cols=Math.ceil(s.width/s.gridSize),rows=Math.ceil(s.height/s.gridSize);
      const revealed=new Set(s.fog.revealed);
      if(this.stroke)for(const cell of this.stroke.cells)this.stroke.reveal?revealed.add(cell):revealed.delete(cell);
      ctx.save();ctx.beginPath();ctx.rect(0,0,s.width,s.height);ctx.clip();ctx.fillStyle=dm?'#101f19a8':'#14251e';
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(!revealed.has(y*cols+x))ctx.fillRect(x*s.gridSize,y*s.gridSize,s.gridSize+.5,s.gridSize+.5);ctx.restore();}
    ctx.strokeStyle='#8e977450';ctx.lineWidth=2/c.z;ctx.strokeRect(0,0,s.width,s.height);
    ctx.restore();
    if(!this.visionLayer.draw(ctx,c,this.image) && !dm){ctx.fillStyle='#000';ctx.fillRect(c.x,c.y,s.width*c.z,s.height*c.z);}
    ctx.save();ctx.translate(c.x,c.y);ctx.scale(c.z,c.z);
    this.drawRouteTiles();
    if(dm)this.lightOverlay?.draw(ctx,s,c.z,this.tool==='lights',this.lightPreview);
    for(const token of s.tokens) {
      const t=this.displayToken(token);
      const r=tokenRadius(s,t);
      ctx.save();ctx.globalAlpha=t.hidden ? .55 : 1;
      if(t.id===s.combat.activeId || t.id===this.selected){ctx.beginPath();ctx.arc(t.x,t.y,r+7/c.z,0,Math.PI*2);ctx.strokeStyle=t.id===this.selected?'#e1c47e':'#9abf8c';ctx.lineWidth=2/c.z;ctx.stroke();}
      ctx.shadowColor='#07160c99';ctx.shadowBlur=10/c.z;ctx.shadowOffsetY=3/c.z;
      ctx.beginPath();ctx.arc(t.x,t.y,r,0,Math.PI*2);ctx.fillStyle=t.color;ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
      ctx.strokeStyle=t.kind==='monster'?'#c08a6c':'#d0b87c';ctx.lineWidth=3/c.z;if(t.hidden)ctx.setLineDash([4/c.z,3/c.z]);ctx.stroke();ctx.setLineDash([]);
      if(t.conditions?.length){
        const ring=r+Math.min(4/c.z,r*.22),step=Math.PI*2/t.conditions.length,gap=t.conditions.length>1?Math.min(.12,step*.15):0;
        t.conditions.forEach((condition,index)=>{ctx.beginPath();ctx.arc(t.x,t.y,ring,-Math.PI/2+index*step+gap/2,-Math.PI/2+(index+1)*step-gap/2);ctx.strokeStyle=conditionColor(condition);ctx.lineWidth=Math.min(3/c.z,r*.25);ctx.stroke();});
      }
      ctx.fillStyle='#fff5d9';ctx.font=`bold ${Math.max(s.gridSize*.36*t.size,13/c.z)}px ${this.fontFamily}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(t.name.slice(0,1).toUpperCase(),t.x,t.y+1/c.z);
      if(t.id===this.selected || t.id===this.hovered || t.id===s.combat.activeId){
        const label=t.name+(t.hidden?' · hidden':'');ctx.font=`${13/c.z}px ${this.fontFamily}`;
        const width=ctx.measureText(label).width+12/c.z,y=t.y-r-16/c.z;
        ctx.fillStyle='#14251cf0';ctx.fillRect(t.x-width/2,y-11/c.z,width,22/c.z);ctx.fillStyle='#f6f2dc';ctx.fillText(label,t.x,y);
      }
      ctx.restore();
    }
    for(const row of s.perception?.outlines || []){
      // Leave a constant screen-space gap around the base at every zoom.
      const radius=row.radius==null?s.gridSize*.38:row.radius+4/c.z;
      ctx.save();ctx.beginPath();ctx.arc(row.x,row.y,radius,0,Math.PI*2);
      ctx.lineWidth=5/c.z;ctx.strokeStyle='#121c25';ctx.stroke();
      ctx.lineWidth=3/c.z;ctx.strokeStyle=outlineColours[row.kind] || '#fff';ctx.stroke();ctx.restore();
    }
    this.drawRoute();
    if(this.measure){const {start,end}=this.measure;ctx.strokeStyle='#e8d194';ctx.lineWidth=2/c.z;ctx.setLineDash([5/c.z,4/c.z]);ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);ctx.stroke();ctx.setLineDash([]);
      const text=distanceLabel(s,start,end,this.measureUnit);ctx.font=`bold ${12/c.z}px ${this.fontFamily}`;ctx.textAlign='center';ctx.fillStyle='#f0dfae';ctx.fillText(text,(start.x+end.x)/2,(start.y+end.y)/2-10/c.z);}
    ctx.restore();
    this.drawConditionMarkers();
    this.drawTravelMarkers();
    this.drawPartyMarkers();
    this.drawDoors();
    this.drawPings();
    this.drawResources();
    this.onMeasure?.(this.measure?distanceLabel(s,this.measure.start,this.measure.end,this.measureUnit):'');
    this.canvas.style.cursor=this.tool==='pan'?'grab':this.wallTools?.mode || ['lights','reveal','conceal','measure'].includes(this.tool)?'crosshair':'default';
    if(this.animations.size)this.requestDraw();
  }
  drawWalls(){
    const ctx=this.ctx,c=this.camera,preview=this.wallPreview;
    const stroke=(segments,color,width,dashed=false)=>{ctx.strokeStyle=color;ctx.lineWidth=width/c.z;ctx.setLineDash(dashed?[6/c.z,4/c.z]:[]);ctx.beginPath();for(const wall of segments){ctx.moveTo(wall.a.x,wall.a.y);ctx.lineTo(wall.b.x,wall.b.y);}ctx.stroke();};
    const walls=this.view.scene.walls || [],ordinary=walls.filter(w=>!w.hidden);
    ctx.save();stroke(ordinary,'#101f19',6);stroke(ordinary,'#dfc995',2);
    if(this.view.self.role==='dm'){
      const hidden=walls.filter(w=>w.hidden),trapped=walls.filter(w=>w.trapped);
      if(hidden.length){stroke(hidden,'#251935',7,true);stroke(hidden,'#e1b5ff',3,true);}
      if(trapped.length)stroke(trapped,'#fb643f',4,true);
    }
    if(this.view.self.role==='dm' && this.view.scene.doors?.length){
      const doors=this.view.scene.doors;
      stroke(doors.filter(door=>door.open),'#9cf1d8',3,true);
      const closed=doors.filter(door=>!door.open);
      stroke(closed,'#201e19',8);stroke(closed,'#f1b269',4);
    }
    if(preview?.draft)stroke(preview.draft.segments,preview.draft.valid?'#a4dcdf':'#f2a16f',3,true);
    if(preview?.selectedWall){const wall=preview.selectedWall;stroke([wall],preview.mode==='erase'?'#ff876f':'#a4dcdf',4);ctx.fillStyle='#fff5d9';for(const p of [wall.a,wall.b]){ctx.beginPath();ctx.arc(p.x,p.y,5/c.z,0,Math.PI*2);ctx.fill();}}
    if(preview?.draft?.cut){
      const gap=preview.draft.cut;stroke([gap],'#15352b',10);stroke([gap],preview.draft.valid?'#82f6c2':'#ff876f',6,true);
    }
    const draft=preview?.draft;
    if(draft?.box || draft?.outline){
      ctx.setLineDash([]);ctx.beginPath();
      const [a,b]=draft.points;
      if(draft.box)ctx.rect(a.x,a.y,b.x-a.x,b.y-a.y);
      else {for(const p of draft.points)ctx.lineTo(p.x,p.y);ctx.closePath();}
      ctx.fillStyle=draft.box?'#ff957a38':'#5ee6cb30';ctx.fill();
      ctx.lineWidth=1/c.z;ctx.strokeStyle=draft.box?'#ffb088':'#9efadd';ctx.stroke();
      if(draft.outline){
        ctx.fillStyle='#ffefb3';
        for(const p of draft.points)ctx.fillRect(p.x-3/c.z,p.y-3/c.z,6/c.z,6/c.z);
      }
      stroke(draft.seams,'#ff9779',5,true);
      if(draft.seams[draft.active])stroke([draft.seams[draft.active]],'#ffe474',6,true);
      if(draft.doors?.length)stroke(draft.doors,'#74fbd5',6);
    }
    ctx.restore();
  }
  clearDoors(){
    this.doorLayout=null;
    for(const node of this.doorNodes.values())node.remove();
    this.doorNodes.clear();
  }
  doorMode(){
    if(!this.interactive || !this.enabled || this.destroyed || this.view?.self.role!=='dm' || this.tool!=='select' || this.routeDraft)return null;
    const mode=this.wallTools?.mode;
    return mode==='erase'?'erase':!mode || mode==='door'?'toggle':null;
  }
  drawDoors(){
    const mode=this.doorMode(),doors=this.view.scene.doors;
    if(!this.conditionHost || !mode || !doors?.length){this.clearDoors();return;}
    const c=this.camera,scene=this.view.scene,pending=!!this.wallTools.pending,layout=this.doorLayout;
    if(layout?.scene===scene && layout.revision===scene.spatialRevision && layout.mode===mode && layout.pending===pending &&
       c.x===layout.x && c.y===layout.y && c.z===layout.z)return;
    this.doorLayout={scene,revision:scene.spatialRevision,mode,pending,x:c.x,y:c.y,z:c.z};
    const active=new Set();
    for(const door of doors){
      const {id,a,b,open}=door,x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      let node=this.doorNodes.get(id);
      active.add(id);
      if(!node){
        node=this.canvas.ownerDocument.createElement('button');node.type='button';node.className='map-door';node.dataset.doorId=id;
        node.onkeydown=e=>{if(e.key==='Escape'){this.keyboard(e);this.canvas.focus({preventScroll:true});}};
        node.onclick=()=>{
          const current=this.view?.scene.doors?.find(row=>row.id===id);
          if(!current || this.doorNodes.get(id)!==node || this.wallTools.pending || !this.doorMode() ||
             node.action!==this.doorMode() || current.open!==node.isOpen || node.revision!==this.view.scene.spatialRevision)return;
          const edit=node.action==='erase'?{type:'door.delete'}:{type:'door.set',open:!current.open};
          this.wallResult(this.wallTools.submit({...edit,id,expectedSpatialRevision:node.revision}));
        };
        this.doorNodes.set(id,node);this.conditionHost.append(node);
      }
      if(node.action!==mode || node.isOpen!==open){
        node.action=mode;node.isOpen=open;node.dataset.state=mode==='erase'?'erase':open?'open':'closed';
        node.title=mode==='erase'?'Remove door':open?'Close door':'Open door';
        node.setAttribute('aria-label',node.title);
      }
      node.revision=this.view.scene.spatialRevision;
      node.setAttribute('aria-disabled',String(pending));
      // An open doorway can be a valid token destination. Keep the token's
      // centre available for selection and dragging, including on touch.
      const occupied=(dx,dy)=>scene.tokens.some(t=>Math.abs((t.x-x)*c.z-dx)<20 && Math.abs((t.y-y)*c.z-dy)<20);
      let dx=0,dy=0;
      if(occupied(0,0)){
        const horizontal=Math.abs(b.x-a.x)>Math.abs(b.y-a.y);
        for(const offset of [24,-24]){
          const ox=horizontal?offset:0,oy=horizontal?0:offset;
          if(!occupied(ox,oy)){dx=ox;dy=oy;break;}
        }
      }
      node.style.left=(c.x+x*c.z+dx)+'px';node.style.top=(c.y+y*c.z+dy)+'px';
    }
    for(const [id,node] of this.doorNodes)if(!active.has(id)){node.remove();this.doorNodes.delete(id);}
  }
  drawRouteTiles(){
    if(!this.routeDraft)return;
    const state=this.routeEvaluation();if(!state?.tiles?.length)return;
    const ctx=this.ctx,s=this.view.scene,z=this.camera.z;
    ctx.save();ctx.beginPath();ctx.rect(0,0,s.width,s.height);ctx.clip();
    ctx.fillStyle=state.canSubmit?'#69e7da55':'#f9996255';
    ctx.strokeStyle=state.canSubmit?'#b8fff5':'#ffd1af';ctx.lineWidth=1/z;
    for(const {x,y,size} of state.tiles){
      const pad=Math.min(size*.12,2/z),width=size-pad*2;
      ctx.fillRect(x+pad,y+pad,width,width);ctx.strokeRect(x+pad,y+pad,width,width);
    }
    ctx.restore();
  }
  drawRoute(){
    const state=this.routeEvaluation(),draft=this.routeDraft,token=this.view.scene.tokens.find(row=>row.id===draft?.id);if(!state || !token)return;
    const ctx=this.ctx,c=this.camera,target=state.accepted.at(-1) || state.points.at(-1);
    const path=(points,color,dashed)=>{ctx.strokeStyle=color;ctx.lineWidth=2/c.z;ctx.setLineDash(dashed?[5/c.z,5/c.z]:[]);ctx.beginPath();points.forEach((point,i)=>i?ctx.lineTo(point.x,point.y):ctx.moveTo(point.x,point.y));ctx.stroke();};
    const color=state.canSubmit && state.stop?.reason!=='wall'?'#a4dcdf':'#f2a16f';
    ctx.save();path(state.points,'#8e9774',true);path(state.accepted,color,false);ctx.strokeStyle=color;ctx.fillStyle=ctx.strokeStyle;
    ctx.beginPath();ctx.arc(target.x,target.y,tokenRadius(this.view.scene,token),0,Math.PI*2);ctx.stroke();
    for(const point of draft.points.slice(1)){ctx.beginPath();ctx.arc(point.x,point.y,3/c.z,0,Math.PI*2);ctx.fill();}
    const radius=tokenRadius(this.view.scene,token),captionFont=`600 ${12/c.z}px ${this.fontFamily}`;
    ctx.font=captionFont;ctx.textAlign='center';ctx.textBaseline='alphabetic';
    let captionY=target.y-radius-12/c.z;
    if(token.id===this.selected || token.id===this.hovered || token.id===this.view.scene.combat.activeId){
      const metrics=ctx.measureText(state.label),ascent=metrics.actualBoundingBoxAscent ?? 12/c.z,descent=metrics.actualBoundingBoxDescent ?? 3/c.z;
      const origin=this.displayToken(token),nameY=origin.y-radius-16/c.z;
      ctx.font=`${13/c.z}px ${this.fontFamily}`;
      const nameWidth=ctx.measureText(token.name+(token.hidden?' · hidden':'')).width+12/c.z;
      // Short drags can put both labels in the committed token's name band.
      // Move only that caption above the name, away from the HP/Block strips.
      if(target.x-metrics.width/2<origin.x+nameWidth/2 && target.x+metrics.width/2>origin.x-nameWidth/2 && captionY-ascent<nameY+11/c.z && captionY+descent>nameY-11/c.z)captionY=nameY-11/c.z-descent-6/c.z;
      ctx.font=captionFont;
    }
    const half=ctx.measureText(state.label).width/2+6/c.z;
    const captionX=Math.max(half-c.x/c.z,Math.min(target.x,(this.width-c.x)/c.z-half));
    captionY=Math.max((17-c.y)/c.z,Math.min(captionY,(this.height-c.y-6)/c.z));
    ctx.fillStyle='#10241fef';ctx.fillRect(captionX-half,captionY-15/c.z,half*2,20/c.z);
    ctx.fillStyle=color;ctx.fillText(state.label,captionX,captionY);ctx.restore();
  }
  drawConditionMarkers(){
    if(this.interactive===false)return;
    if(!this.conditionHost)return;
    const scene=this.view.scene,active=new Set();
    for(const original of scene.tokens){
      const token=this.displayToken(original);
      const layout=conditionMarkerLayout(scene,token,this.camera);if(!layout)continue;active.add(token.id);
      let entry=this.conditionNodes.get(token.id);
      if(!entry){const node=this.canvas.ownerDocument.createElement('div');node.className='map-token-conditions';node.dataset.tokenId=token.id;this.conditionHost.append(node);entry={node};this.conditionNodes.set(token.id,entry);}
      const {node}=entry;node.style.left=layout.x+'px';node.style.top=layout.y+'px';node.style.width=layout.width+'px';
      node.style.gridTemplateColumns='repeat('+layout.columns+', '+layout.size+'px)';node.style.gap=layout.gap+'px';
      node.style.setProperty('--marker-size',layout.size+'px');node.style.setProperty('--marker-font',Math.max(7,Math.round(layout.size*.47))+'px');node.style.opacity=token.hidden?'.6':'1';
      const signature=JSON.stringify([token.name,layout.visible,layout.overflow]);if(signature===entry.signature)continue;entry.signature=signature;
      const make=(condition,overflow=0)=>{
        const marker=this.canvas.ownerDocument.createElement('button');marker.type='button';marker.className='map-condition-marker';marker.dataset.tokenId=token.id;
        if(condition){marker.dataset.conditionId=condition.id;marker.style.setProperty('--marker-color',conditionColor(condition));marker.textContent=condition.stacks>1?'×'+condition.stacks:conditionAbbreviation(condition);}
        else {marker.dataset.overflow=overflow;marker.textContent='+'+overflow;}
        const label=condition?condition.name+' ×'+condition.stacks:overflow+' more conditions';
        marker.title=token.name+': '+label+' — show condition details';marker.setAttribute('aria-label',label+' for '+token.name);
        marker.onpointerdown=event=>{
          event.stopPropagation();const body=this.bodyAt(this.point(event));marker.ignoreClick=!!body && body.id!==token.id;
          if(marker.ignoreClick){event.preventDefault();this.down(event);}
        };
        marker.onclick=event=>{event.stopPropagation();if(marker.ignoreClick){marker.ignoreClick=false;return;}this.selected=token.id;this.onSelect(token.id);this.onConditions?.(token.id);this.draw();};
        marker.oncontextmenu=event=>{event.preventDefault();event.stopPropagation();const point=this.point(event),body=this.bodyAt(point);
          if(body && body.id!==token.id){this.context(event);return;}this.selected=token.id;this.onSelect(token.id);this.onContext?.({tokenId:token.id,x:event.clientX,y:event.clientY,point});this.draw();};
        marker.onpointerenter=()=>{this.hovered=token.id;this.draw();};marker.onpointerleave=()=>{this.hovered=null;this.draw();};
        return marker;
      };
      node.replaceChildren(...layout.visible.map(condition=>make(condition)),...(layout.overflow?[make(null,layout.overflow)]:[]));
    }
    for(const [id,entry] of this.conditionNodes)if(!active.has(id)){entry.node.remove();this.conditionNodes.delete(id);}
  }
  drawTravelMarkers(){
    if(this.interactive===false)return;
    if(!this.conditionHost)return;const scene=this.view.scene,active=new Set();
    for(const original of scene.tokens){const token=this.displayToken(original),mode=token.mobility?.mode || 'walk',paused=token.travelState?.paused;
      if(mode==='walk' && !token.mobility?.z && !paused)continue;active.add(token.id);
      let node=this.travelNodes.get(token.id);if(!node){node=this.canvas.ownerDocument.createElement('button');node.type='button';node.dataset.tokenId=token.id;this.conditionHost.append(node);this.travelNodes.set(token.id,node);
        node.onclick=()=>{this.selected=token.id;this.onSelect(token.id);this.onTravel?.(token.id);};}
      node.className='map-travel-marker travel-'+mode+(paused?' travel-paused':'');node.textContent=(paused?'Paused · ':'')+travelLabel(token);
      node.title=token.name+': '+node.textContent;node.style.left=(this.camera.x+token.x*this.camera.z)+'px';node.style.top=(this.camera.y+token.y*this.camera.z-tokenRadius(scene,token)*this.camera.z-53)+'px';node.style.opacity=token.hidden?'.6':'1';
    }
    for(const [id,node] of this.travelNodes)if(!active.has(id)){node.remove();this.travelNodes.delete(id);}
  }
  clearPartyMarkers(){
    clearTimeout(this.pingTimeout);this.pingTimeout=null;
    for(const nodes of [this.tagNodes,this.pingNodes]){for(const node of nodes.values())node.remove();nodes.clear();}
  }
  drawPartyMarkers(){
    if(!this.conditionHost)return;const active=new Set();
    for(const marker of this.view.scene.tags || []){
      active.add(marker.id);let node=this.tagNodes.get(marker.id);
      if(!node){node=this.canvas.ownerDocument.createElement('span');node.dataset.tagId=marker.id;node.style.pointerEvents='none';this.conditionHost.append(node);this.tagNodes.set(marker.id,node);}
      node.className='map-party-marker party-'+marker.kind;node.textContent=marker.label || marker.kind;
      node.style.left=(this.camera.x+marker.x*this.camera.z)+'px';node.style.top=(this.camera.y+marker.y*this.camera.z)+'px';
    }
    for(const [id,node] of this.tagNodes)if(!active.has(id)){node.remove();this.tagNodes.delete(id);}
  }
  drawPings(){
    if(!this.conditionHost)return;clearTimeout(this.pingTimeout);const active=new Set(),now=Date.now();let next=Infinity;
    for(const ping of this.view.scene.pings || []){if(ping.expires<=now)continue;active.add(ping.id);next=Math.min(next,ping.expires-now);
      let node=this.pingNodes.get(ping.id);if(!node){node=this.canvas.ownerDocument.createElement('span');node.className='map-ping-marker';node.dataset.pingId=ping.id;node.textContent=ping.name;node.setAttribute('role','status');this.conditionHost.append(node);this.pingNodes.set(ping.id,node);}
      node.style.left=(this.camera.x+ping.x*this.camera.z)+'px';node.style.top=(this.camera.y+ping.y*this.camera.z)+'px';}
    for(const [id,node] of this.pingNodes)if(!active.has(id)){node.remove();this.pingNodes.delete(id);}
    if(next<Infinity)this.pingTimeout=setTimeout(()=>this.draw(),next+20);
  }
  drawResources() {
    const ctx=this.ctx,c=this.camera,s=this.view.scene;
    for(const original of s.tokens){
      const token=this.displayToken(original);
      if(!tokenBarsVisible(token,this.selected,this.hovered))continue;
      const health=healthSummary(token),bars=auxiliaryReadings(token);
      const conditionOffset=conditionMarkerLayout(s,token,c)?.offset || 0;
      const x=c.x+token.x*c.z,r=tokenRadius(s,token)*c.z,y=c.y+token.y*c.z+r+6+conditionOffset;
      const width=token.id===this.selected?156:144,left=x-width/2;
      ctx.save();ctx.globalAlpha=token.hidden ? .6 : 1;
      ctx.strokeStyle='#d4c18c';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y-6);ctx.lineTo(x,y);ctx.stroke();
      ctx.fillStyle='#183227';ctx.strokeStyle='#d4c18c';ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(left+26,y);ctx.lineTo(left+26,y+16);ctx.lineTo(left+13,y+26);ctx.lineTo(left,y+16);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#fffce9';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`700 13px ${this.fontFamily}`;ctx.fillText(health.armorClass,left+13,y+9);
      ctx.font=`8px ${this.fontFamily}`;ctx.fillText('AC',left+13,y+20);
      const trackLeft=left+30,trackWidth=width-30;ctx.fillStyle='#102019';ctx.fillRect(trackLeft,y,trackWidth,21);
      let offset=0;
      for(const segment of health.segments){const size=trackWidth*segment.fraction;ctx.fillStyle=segment.color;ctx.fillRect(trackLeft+offset,y,size,21);offset+=size;}
      ctx.strokeStyle='#d3d9bd';ctx.strokeRect(trackLeft,y,trackWidth,21);
      ctx.font=`600 12px ${this.fontFamily}`;ctx.lineWidth=3;ctx.strokeStyle='#102019';ctx.fillStyle='#fffce9';
      const total=health.current+' / '+health.max;ctx.strokeText(total,trackLeft+trackWidth/2,y+10.5);ctx.fillText(total,trackLeft+trackWidth/2,y+10.5);ctx.lineWidth=1;
      bars.forEach((bar,index)=>{
        const top=y+29+index*23;
        ctx.fillStyle='#0f211bf2';ctx.fillRect(left,top,width,19);
        const ratio=bar.max?Math.min(1,bar.current/bar.max):bar.current?1:0;
        ctx.fillStyle=index===0 && ratio<.3?'#a34e40':bar.color;
        ctx.globalAlpha=token.hidden ? .4 : .75;ctx.fillRect(left+1,top+1,(width-2)*ratio,17);
        ctx.globalAlpha=token.hidden ? .6 : 1;ctx.strokeStyle='#d3d9bd88';ctx.strokeRect(left,top,width,19);
        const value=bar.max===null?String(bar.current):bar.current+' / '+bar.max;
        ctx.font=`600 12px ${this.fontFamily}`;ctx.textBaseline='middle';ctx.textAlign='left';
        let label=bar.label;
        while(label && ctx.measureText(label+'…').width>width-ctx.measureText(value).width-14)label=label.slice(0,-1);
        if(label!==bar.label)label+='…';
        ctx.fillStyle='#fffce9';ctx.shadowColor='#000';ctx.shadowBlur=3;ctx.fillText(label,left+4,top+9.5);
        ctx.textAlign='right';ctx.fillText(value,left+width-4,top+9.5);ctx.shadowBlur=0;
      });
      ctx.restore();
    }
  }
  drawTemplate(template,preview,trap=false) {
    const ctx=this.ctx,c=this.camera,geometry=templateGeometry(template,this.view.scene);
    ctx.save();ctx.translate(geometry.x,geometry.y);
    if(template.shape!=='circle' && template.shape!=='square')ctx.rotate(geometry.angle);
    ctx.beginPath();
    if(template.shape==='circle')ctx.arc(0,0,geometry.length,0,Math.PI*2);
    else if(template.shape==='square')ctx.rect(-geometry.length/2,-geometry.length/2,geometry.length,geometry.length);
    else if(template.shape==='line')ctx.rect(0,-geometry.width/2,geometry.length,geometry.width);
    else {ctx.moveTo(0,0);ctx.arc(0,0,geometry.length,-geometry.halfAngle,geometry.halfAngle);ctx.closePath();}
    ctx.fillStyle=preview?'#ecc76b38':trap?'#c2873c33':'#b08bc344';ctx.strokeStyle=preview?'#ffe09a':trap?'#f3b96e':'#d0a5e4';
    if(trap && !template.armed)ctx.globalAlpha=.5;
    ctx.lineWidth=2/c.z;if(preview || trap && (template.hidden || !template.armed))ctx.setLineDash([6/c.z,4/c.z]);ctx.fill();ctx.stroke();ctx.setLineDash([]);
    ctx.restore();ctx.save();
    ctx.font=`600 ${13/c.z}px ${this.fontFamily}`;ctx.textAlign='center';ctx.textBaseline='middle';
    const text=trap?template.name+(template.pending?' · proposed':!template.armed?' · disarmed':''):templateLabel(template),width=ctx.measureText(text).width+14/c.z;
    const y=template.y-(template.shape==='circle'?geometry.length:0)-16/c.z;
    ctx.fillStyle='#13251bed';ctx.fillRect(template.x-width/2,y-11/c.z,width,22/c.z);
    ctx.fillStyle=preview?'#ffe09a':'#e6c4f4';ctx.fillText(text,template.x,y);ctx.restore();
  }
}
