import {explorationSize} from './campaign-backup.mjs';
import {fogPath} from './grid.mjs';
import {createSpatialIndex} from './spatial-geometry.mjs';
import {castVisibility} from './spatial-visibility.mjs';
import {Exploration,exploredSteps,paintSteps} from './exploration.mjs';

const MAX_SIDE=512,MAX_CASTS=256,MAX_POLYGON_BYTES=8*1024*1024,MAX_BYTES=16*1024*1024;
const canonical=rows=>[...new Map(rows.map(row=>[JSON.stringify(row),row]))].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,row])=>row);
const defaultCanvas=(width,height)=>{
  const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(width,height):globalThis.document?.createElement('canvas');
  if(!canvas)throw new Error('Canvas2D is unavailable.');
  canvas.width=width;canvas.height=height;return canvas;
};
const origins=(rows,model,limit=128)=>{
  if(!Array.isArray(rows))return [];
  return canonical(rows.slice(0,limit).filter(row=>Number.isFinite(row?.x) && Number.isFinite(row.y) && Number.isFinite(row.radius) && row.radius>0 && row.x>=0 && row.y>=0 && row.x<=model.width && row.y<=model.height)
    .map(({x,y,radius})=>({x,y,radius:Math.min(radius,Math.hypot(model.width,model.height))})));
};
function snapshot(view){
  const scene=view?.scene || {},vision=scene.vision || {};
  const width=scene.width,height=scene.height,gridSize=scene.gridSize;
  const model={width:Number.isFinite(width) && width>0?width:1,height:Number.isFinite(height) && height>0?height:1,
    identity:[view?.id,view?.self?.id,view?.self?.role],mapAsset:typeof scene.mapAsset==='string'?scene.mapAsset:null,
    spatialRevision:scene.spatialRevision,gridSize,overview:view?.self?.role==='dm',revealMap:scene.revealMap===true};
  if(!Number.isFinite(width) || !Number.isFinite(height) || width<=0 || height<=0 || !Number.isFinite(Math.hypot(width,height)) || !Number.isFinite(gridSize) || gridSize<=0){model.dark=true;return model;}
  model.explorationId=scene.explorationId;model.explorationTiles=scene.explorationTiles===true;
  model.remember=scene.rememberTerrain===true && view?.self?.role==='player' && !!scene.tokens?.some(t=>t.ownerId===view.self.id && !t.hidden);
  try {
    if(!Array.isArray(scene.walls ?? []) || (scene.walls?.length || 0)>512)throw new Error('Invalid walls.');
    model.walls=canonical((scene.walls || []).map(({id,a,b})=>({id,a:{x:a.x,y:a.y},b:{x:b.x,y:b.y}})));
  }catch{model.dark=true;return model;}
  const columns=Math.ceil(width/gridSize),rows=Math.ceil(height/gridSize),cells=columns*rows;
  model.fog={enabled:!!scene.fog?.enabled,revealed:Array.isArray(scene.fog?.revealed)?[...new Set(scene.fog.revealed.filter(cell=>Number.isSafeInteger(cell) && cell>=0 && cell<cells))].sort((a,b)=>a-b):[]};
  if(scene.fog?.pages){model.fog.pages=scene.fog.pages;model.fog.open=scene.fog.open===true;}
  model.observers=origins(vision.observers,model);
  const senses=Array.isArray(vision.senses)?vision.senses.slice(0,512):[];
  model.senses=['true','gray','sonar','dim'].flatMap(mode=>origins(senses.filter(row=>(row?.mode ?? 'gray')===mode),model).map(row=>({...row,mode})));
  model.ambient=['daylight','dim','magical'].includes(vision.ambient)?vision.ambient:'darkness';
  model.lights=[];
  for(const light of Array.isArray(vision.lights)?vision.lights.slice(0,64):[]){
    const origin=origins([light],model,1)[0];if(!origin || typeof light.id!=='string')continue;
    const result={id:light.id,...origin};
    if(light.bands!==undefined){
      if(!Array.isArray(light.bands) || !light.bands.length || light.bands.length>8)continue;
      let previous=0,valid=true;result.bands=[];
      for(const band of light.bands){
        if(!['bright','dim'].includes(band?.key) || !Number.isFinite(band.radius) || band.radius<=previous || band.radius>light.radius){valid=false;break;}
        result.bands.push({key:band.key,radius:Math.min(band.radius,origin.radius)});previous=band.radius;
      }
      if(!valid)continue;
    }
    model.lights.push(result);
  }
  model.lights=canonical(model.lights);
  return model;
}
function path(ctx,points){
  if(points.length<3)return;
  ctx.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
  ctx.closePath();
}
function polygon(ctx,points){ctx.beginPath();path(ctx,points);ctx.fill();}

/** A visual approximation only. Entity visibility is authorized by the server. */
export class VisionLayer {
  constructor({createCanvas=defaultCanvas,onReady,schedule=callback=>globalThis.queueMicrotask(callback),interactive=true}={}){
    Object.assign(this,{createCanvas,onReady,schedule});this.counts={geometryBuilds:0,maskBuilds:0,castBuilds:0,castHits:0,evictions:0,errors:0,maxRays:0};this.surfaces=[];this.casts=new Map();this.polygonBytes=0;this.epoch=0;
    this.interactive=interactive;this.counts.explorationUpdates=0;this.counts.explorationSaves=0;
  }
  setScope(scope){
    if(this.destroyed)return;
    const parts=[scope?.server,scope?.room,scope?.actor,scope?.generation];
    const valid=parts.every(value=>value==null || typeof value==='string' && value.length<=16384 || typeof value==='number' && Number.isFinite(value));
    const key=valid?JSON.stringify(parts):'!invalid-scope';
    if(this.scope===key)return;
    this.viewer=valid?parts.slice(0,3):null;
    this.scope=key;this.scopeInvalid=!valid;this.epoch++;this.pending=null;this.job=null;this.requestedKey=null;this.model=null;this.current=null;this.release();
  }
  update(view,oldScene){
    if(this.destroyed)return;
    let model=snapshot(view),key=JSON.stringify([this.scope,model]);
    // Keep an oversized malformed payload out of all retained composite/geometry keys.
    if(this.scopeInvalid || key.length*2>MAX_BYTES/16){model={width:model.width,height:model.height,dark:true};key=JSON.stringify([this.scope,model]);}
    if(this.requestedKey===key)return;
    // A reset invalidates the previous campaign mask immediately, even when
    // whole-map reveal would otherwise skip the next mask build.
    if(this.explored && (!model.remember || model.explorationId!==this.model?.explorationId ||
       model.mapAsset!==this.model?.mapAsset || model.width!==this.model?.width || model.height!==this.model?.height)){
      this.explored.close({upload:false});
      this.explored=null;this.exploredKey=null;this.terrainImage=null;
    }
    const steps=this.interactive && !model.revealMap?exploredSteps(view?.scene,oldScene,model,this.model):[];
    this.requestedKey=key;this.model=model;this.current=null;this.pending={model,key,steps,epoch:this.epoch};
    if(this.job)return;
    const job={};this.job=job;this.schedule(()=>{
      if(this.destroyed || this.job!==job)return;
      this.job=null;const request=this.pending;this.pending=null;if(!request)return;
      let result;
      try{result=this.build(request.model,request.steps);}catch{this.counts.errors++;result={...request.model,dark:true};}
      if(this.destroyed || request.epoch!==this.epoch || request.key!==this.requestedKey)return;
      this.current=result;this.counts.maskBuilds++;this.onReady?.();
    });
  }
  release(){
    this.explored?.close();this.explored=null;this.exploredKey=null;this.terrainImage=null;
    this.index=null;this.geometryKey=null;this.casts.clear();this.polygonBytes=0;
    for(const canvas of this.surfaces)if(canvas){canvas.width=0;canvas.height=0;}this.surfaces=[];
  }
  surface(slot,width,height){
    const canvas=this.surfaces[slot] ||= this.createCanvas(width,height);
    if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
    const ctx=canvas.getContext('2d',slot===3?{willReadFrequently:true}:undefined);ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,width,height);
    return {canvas,ctx};
  }
  build(model,steps=[]){
    if(model.overview)return {overview:true};
    if(model.dark)return model;
    if(model.revealMap)return {revealed:true};
    const {width,height}=model,scale=Math.min(1,MAX_SIDE/Math.max(width,height)),pixels={width:Math.max(1,Math.ceil(width*scale)),height:Math.max(1,Math.ceil(height*scale))};
    if(this.surfaces[0] && (this.surfaces[0].width!==pixels.width || this.surfaces[0].height!==pixels.height))this.release();
    const geometryKey=JSON.stringify([width,height,model.mapAsset,model.spatialRevision,model.walls]);
    if(geometryKey!==this.geometryKey){this.index=createSpatialIndex({walls:model.walls,bounds:model,revision:model.spatialRevision});this.geometryKey=geometryKey;this.casts.clear();this.polygonBytes=0;this.counts.geometryBuilds++;}
    const visible=this.surface(0,pixels.width,pixels.height),scratch=this.surface(1,pixels.width,pixels.height),dark=this.surface(2,pixels.width,pixels.height);
    const [server,room,actor]=this.viewer || [];
    const remember=this.interactive && model.remember && !!server && room===model.identity[0] && actor===model.identity[1] &&
      [room,actor,model.mapAsset,model.explorationId].every(value=>typeof value==='string' && value.length>0 && value.length<=128);
    const scaleToGrid=model.explorationTiles?{
      width:width/model.gridSize,height:height/model.gridSize,fog:model.fog
    }:null;
    if(remember){
      const key=JSON.stringify([server,room,actor,model.mapAsset,width,height,model.explorationId]);
      if(this.exploredKey!==key){
        this.explored?.close();
        const size=explorationSize(model);
        const memory=this.surface(3,size.width,size.height);
        this.explored=new Exploration(memory.canvas,key,()=>this.counts.explorationSaves++);
        this.exploredKey=key;this.terrainImage=null;
        this.syncExploration();
      }
    }
    visible.ctx.scale(pixels.width/width,pixels.height/height);
    const cast=origin=>this.cast(origin,model);
    for(const origin of model.observers)polygon(visible.ctx,cast(origin));
    if(model.ambient!=='daylight' && model.observers.length){
      if(model.ambient==='dim'){
        scratch.ctx.globalAlpha=.55;scratch.ctx.fillRect(0,0,pixels.width,pixels.height);scratch.ctx.globalAlpha=1;
      }
      scratch.ctx.scale(pixels.width/width,pixels.height/height);
      for(const light of model.ambient==='magical'?[]:model.lights){
        if(!light.bands?.length){polygon(scratch.ctx,cast(light));continue;}
        let inner=null;
        for(const band of light.bands){
          const outer=cast({...light,radius:band.radius});scratch.ctx.globalAlpha=band.key==='bright'?1:.55;
          scratch.ctx.beginPath();path(scratch.ctx,outer);if(inner)path(scratch.ctx,inner);scratch.ctx.fill('evenodd');inner=outer;
        }
        scratch.ctx.globalAlpha=1;
      }
      // Low-light vision upgrades existing dim light only. It never creates
      // a lit patch where no emitter reaches.
      const dim=model.senses.filter(row=>row.mode==='dim');
      if(dim.length && model.ambient!=='magical'){
        dark.ctx.save();dark.ctx.scale(pixels.width/width,pixels.height/height);
        for(const origin of dim)polygon(dark.ctx,cast(origin));
        dark.ctx.restore();
        if(model.ambient!=='dim'){
          const lit=this.surface(7,pixels.width,pixels.height);
          lit.ctx.scale(pixels.width/width,pixels.height/height);
          for(const light of model.lights)polygon(lit.ctx,cast(light));
          dark.ctx.globalCompositeOperation='destination-in';dark.ctx.drawImage(lit.canvas,0,0);
        }
        scratch.ctx.setTransform(1,0,0,1,0,0);scratch.ctx.drawImage(dark.canvas,0,0);
        this.surface(2,pixels.width,pixels.height);
      }
      visible.ctx.setTransform(1,0,0,1,0,0);visible.ctx.globalCompositeOperation='destination-in';visible.ctx.drawImage(scratch.canvas,0,0);
    }
    visible.ctx.setTransform(pixels.width/width,0,0,pixels.height/height,0,0);visible.ctx.globalCompositeOperation='source-over';
    // Work in priority order. A torch keeps its colour inside darkvision.
    // A longer echo range only tints the part beyond ordinary or night sight.
    for(const origin of model.senses)if(origin.mode==='true')polygon(visible.ctx,cast(origin));
    const effects=[];
    for(const [mode,slot] of [['gray',5],['sonar',6]]){
      const sources=model.senses.filter(row=>row.mode===mode);if(!sources.length)continue;
      const effect=this.surface(slot,pixels.width,pixels.height);
      if(mode==='sonar')effect.ctx.fillStyle='#267e85';
      effect.ctx.save();effect.ctx.scale(pixels.width/width,pixels.height/height);
      for(const origin of sources)polygon(effect.ctx,cast(origin));
      effect.ctx.restore();
      effect.ctx.globalCompositeOperation='destination-out';effect.ctx.drawImage(visible.canvas,0,0);
      for(const origin of sources)polygon(visible.ctx,cast(origin));
      effects.push({mode,canvas:effect.canvas});
    }
    if(model.fog.enabled && !model.fog.pages){
      this.surface(1,pixels.width,pixels.height);
      scratch.ctx.scale(pixels.width/width,pixels.height/height);const columns=Math.ceil(width/model.gridSize);
      for(const cell of model.fog.revealed)scratch.ctx.fillRect(cell%columns*model.gridSize,Math.floor(cell/columns)*model.gridSize,model.gridSize,model.gridSize);
      visible.ctx.setTransform(1,0,0,1,0,0);visible.ctx.globalCompositeOperation='destination-in';visible.ctx.drawImage(scratch.canvas,0,0);
    }
    if(remember){
      if(steps.length){
        // Borrow the unused dark-mask surface before composing the live view.
        dark.ctx.save();dark.ctx.scale(pixels.width/width,pixels.height/height);
        paintSteps(dark.ctx,steps,this.index);dark.ctx.restore();
        if(model.fog.enabled && !model.fog.pages){
          dark.ctx.globalCompositeOperation='destination-in';dark.ctx.drawImage(scratch.canvas,0,0);
          dark.ctx.globalCompositeOperation='source-over';
        }
        this.explored.include(dark.canvas,scaleToGrid);
      }
      this.explored.include(visible.canvas,scaleToGrid);
      this.counts.explorationUpdates++;
    }
    dark.ctx.fillRect(0,0,pixels.width,pixels.height);dark.ctx.globalCompositeOperation='destination-out';dark.ctx.drawImage(visible.canvas,0,0);
    return {canvas:dark.canvas,width,height,remember,effects};
  }
  applyExploration(image){
    // Sample the original map once per image. Never capture the board, which
    // contains current doors, creatures, areas, markers and other live data.
    const [visible,fog,mask,known]=this.surfaces,{width,height}=mask;
    if(this.terrainImage!==image){
      const {ctx}=this.surface(4,width,height);
      ctx.fillStyle='#101a22';ctx.fillRect(0,0,width,height);
      ctx.globalAlpha=.32;ctx.drawImage(image,0,0,width,height);
      this.terrainImage=image;
    }
    const ctx=mask.getContext('2d');
    ctx.globalCompositeOperation='copy';ctx.drawImage(this.surfaces[4],0,0);
    ctx.globalCompositeOperation='destination-in';
    if(this.model.explorationTiles){
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(known,0,0,known.width*this.model.gridSize*width/this.model.width,known.height*this.model.gridSize*height/this.model.height);
    }else ctx.drawImage(known,0,0);
    if(this.model.fog.enabled && !this.model.fog.pages)ctx.drawImage(fog,0,0);
    ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
    ctx.globalCompositeOperation='destination-out';ctx.drawImage(visible,0,0);
    this.current.image=image;
  }
  cast(origin,model){
    const key=JSON.stringify([origin.x,origin.y,origin.radius]),cached=this.casts.get(key);
    if(cached){this.casts.delete(key);this.casts.set(key,cached);this.counts.castHits++;return cached.points;}
    const result=castVisibility(this.index,{origin,radius:origin.radius,bounds:model}),points=result.points.map(({x,y})=>({x,y}));
    this.counts.castBuilds++;this.counts.maxRays=Math.max(this.counts.maxRays,result.rayCount);
    const bytes=128+key.length*2+points.length*32;
    const budget=Math.min(MAX_POLYGON_BYTES,MAX_BYTES-this.canvasBytes()-this.keyBytes());
    if(bytes<=budget){
      while(this.casts.size>=MAX_CASTS || this.polygonBytes+bytes>budget){const oldest=this.casts.keys().next().value;this.polygonBytes-=this.casts.get(oldest).bytes;this.casts.delete(oldest);this.counts.evictions++;}
      this.casts.set(key,{points,bytes});this.polygonBytes+=bytes;
    }
    return points;
  }
  draw(ctx,camera,image){
    if(this.destroyed || !this.model || this.model.overview)return false;
    const {width,height}=this.model,{x,y,z}=camera || {};
    if(![x,y,z].every(Number.isFinite) || z<=0)return false;
    if(this.model.revealMap && !this.model.dark)return true;
    if(this.current?.remember && image?.complete && image.naturalWidth && this.current.image!==image)this.applyExploration(image);
    ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    for(const {mode,canvas} of image?.naturalWidth && this.current?.effects || []){
      if(mode==='gray')ctx.globalCompositeOperation='saturation';
      else ctx.globalAlpha=.58;
      ctx.drawImage(canvas,x,y,width*z,height*z);
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    }
    if(this.current?.canvas)ctx.drawImage(this.current.canvas,x,y,width*z,height*z);
    else {ctx.fillStyle='#000';ctx.fillRect(x,y,width*z,height*z);}
    const fog=this.model.fog;
    if(fog?.enabled && fog.pages){
      ctx.translate(x,y);ctx.scale(z,z);
      fogPath(ctx,fog,width,height,this.model.gridSize,false);
      ctx.fillStyle='#000';ctx.fill('evenodd');
    }
    ctx.restore();return true;
  }
  flushExploration(){this.explored?.flush();}
  syncExploration(){
    const memory=this.explored;
    if(!memory || !this.model?.remember || this.model.revealMap || memory.explorationId && memory.explorationId!==this.model.explorationId)return;
    memory.connect(this.explorationRequest?.(),this.model.explorationId,()=>{
      if(this.explored!==memory)return;
      if(this.current)delete this.current.image;
      this.onReady?.();
    });
  }
  destroy(){this.destroyed=true;this.epoch++;this.job=null;this.pending=null;this.current=null;this.model=null;this.requestedKey=null;this.scope=null;this.viewer=null;this.release();}
  canvasBytes(){return this.surfaces.reduce((sum,canvas)=>sum+canvas.width*canvas.height*4,0);}
  keyBytes(){return ((this.geometryKey?.length || 0)+(this.requestedKey?.length || 0)+(this.scope?.length || 0))*2;}
  stats(){
    const canvasBytes=this.canvasBytes(),keyBytes=this.keyBytes();
    return {...this.counts,bytes:canvasBytes+this.polygonBytes+keyBytes,canvasBytes,polygonBytes:this.polygonBytes,keyBytes,entries:this.surfaces.filter(Boolean).length+this.casts.size+(this.index?1:0),castEntries:this.casts.size,maxBytes:MAX_BYTES,maxCastEntries:MAX_CASTS};
  }
}
