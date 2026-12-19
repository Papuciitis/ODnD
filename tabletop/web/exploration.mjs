import {fogPath} from './grid.mjs';
import {explorationDelta,binaryString} from './campaign-backup.mjs';

// Remember terrain only. The tile canvas samples the live silhouette at square centres.
const prefix='vara.tabletop.explored.v1:',recent=prefix+'recent',limit=8;
const maskLength=canvas=>Math.ceil(canvas.width*canvas.height/8);

const same=(a,b)=>a && b && a.x===b.x && a.y===b.y;
function radiusAt(model,point,other,end){
  const radius=rows=>rows.find(p=>same(p,point))?.radius || 0;
  let r=0;
  for(const row of model.senses)if(row.mode!=='dim' && same(row,point))r=Math.max(r,row.radius);
  if(radius(model.observers)){
    if(['daylight','dim'].includes(model.ambient))r=Math.max(r,radius(model.observers));
    else if(model.ambient!=='magical')for(const light of model.lights){
      if(same(light,point) && other.lights.some(p=>p.id===light.id && same(p,end)))r=Math.max(r,light.radius);
    }
  }
  return r;
}

// For long moves, remember ground along the accepted legs. Only continuous
// personal sight or a light following this token can contribute. Never use a
// drag, an animation frame, a teleport or a persisted route replayed at login.
export function exploredSteps(scene,old,model,previous){
  if(!old || !model.remember || !previous?.remember || previous.revealMap || previous.dark ||
     previous.explorationId!==model.explorationId || previous.mapAsset!==model.mapAsset ||
     previous.spatialRevision!==model.spatialRevision || previous.ambient!==model.ambient ||
     previous.identity.some((part,i)=>part!==model.identity[i]))return [];
  const steps=[];
  for(const token of scene.tokens){
    const motion=token.motion,points=motion?.points;
    if(token.hidden || token.ownerId!==model.identity[1] || !motion?.id || !(motion.duration>0) ||
       !Array.isArray(points) || points.length<2 || points.length>64 || !same(points.at(-1),token))continue;
    const prior=old.tokens.find(t=>t.id===token.id && t.ownerId===token.ownerId && !t.hidden);
    if(!same(points[0],prior) || prior.motion?.id===motion.id || same(prior,token))continue;
    const radius=Math.min(model.gridSize*2,radiusAt(previous,prior,model,token),radiusAt(model,token,previous,prior));
    if(!radius || points.some(p=>!Number.isFinite(p?.x) || !Number.isFinite(p.y) || p.x<0 || p.y<0 || p.x>model.width || p.y>model.height))continue;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],dx=points[i].x-a.x,dy=points[i].y-a.y;
      const count=Math.ceil(Math.hypot(dx,dy)/Math.max(1,radius/3));
      for(let j=1;j<=count;j++){
        if(j===count && i===points.length-1)break;
        steps.push({x:a.x+dx*j/count,y:a.y+dy*j/count,radius});
        if(steps.length===48)return steps;
      }
    }
  }
  return steps;
}

// Shrink each sample to the nearest wall. This conservative approximation
// avoids any additional visibility casts and never marks through a barrier.
export function paintSteps(ctx,steps,index){
  ctx.beginPath();
  for(const {x,y,radius} of steps){
    let r=radius;
    for(const {a,b} of index.query({minX:x-r,minY:y-r,maxX:x+r,maxY:y+r})){
      const dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
      r=Math.min(r,Math.hypot(x-a.x-t*dx,y-a.y-t*dy));
    }
    if(r>0){ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2);}
  }
  ctx.fill();
}
function decode(storage,key,length){
  const text=storage.getItem(key);
  if(!text || text.length!==Math.ceil(length/3)*4)return '';
  try{const packed=atob(text);return packed.length===length?packed:'';}catch{return '';}
}

export class Exploration {
  constructor(canvas,key,onSave,storage){
    this.canvas=canvas;this.key=prefix+key;this.onSave=onSave;
    try{
      this.storage=storage ?? globalThis.localStorage;
      if(!this.storage)return;
      const packed=decode(this.storage,this.key,maskLength(canvas));
      if(!packed)return;
      this.paint(packed,false);
    }catch{this.storage=null;}
  }
  paint(packed,merge){
    const {width,height}=this.canvas,ctx=this.canvas.getContext('2d');
    const image=merge?ctx.getImageData(0,0,width,height):ctx.createImageData(width,height);
    for(let pixel=0;pixel<width*height;pixel++){
      if(packed.charCodeAt(pixel>>3)&(1<<(pixel&7)))image.data[4*pixel+3]=255;
    }
    ctx.putImageData(image,0,0);
  }
  async connect(request,explorationId,redraw){
    if(!request || this.closed)return;
    this.request=request;this.explorationId=explorationId;
    try{
      const saved=await request();
      if(this.closed || this.request!==request || saved.explorationId!==explorationId)return;
      const bits=atob(saved.mask);
      if(bits && bits.length!==maskLength(this.canvas))return;
      this.ack=bits;
      if(bits){this.paint(bits,true);redraw();}
      // Upload progress from earlier browser-only sessions, even when idle.
      this.schedule();
    }catch{ /* Local memory still works. Reconnect will try again. */ }
  }
  close({upload=true}={}){
    this.closed=true;
    if(!upload)this.request=null;
    this.flush();
  }
  include(visible,scale){
    const ctx=this.canvas.getContext('2d');
    if(scale){
      const clip=scale.fog?.enabled && scale.fog.pages;
      if(clip){
        ctx.save();
        fogPath(ctx,scale.fog,this.canvas.width,this.canvas.height,1,true);
        ctx.clip('evenodd');
      }
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(visible,0,0,scale.width,scale.height);
      if(clip)ctx.restore();
    }else ctx.drawImage(visible,0,0);
    this.schedule();
  }
  schedule(){
    if(this.closed || (!this.storage && !this.request) || this.timer!=null)return;
    this.timer=setTimeout(()=>{
      if(globalThis.requestIdleCallback)this.idle=globalThis.requestIdleCallback(()=>this.flush(),{timeout:2000});
      else this.flush();
    },1500);
  }
  flush(){
    if(this.timer==null)return;
    clearTimeout(this.timer);this.timer=null;
    if(this.idle!=null){globalThis.cancelIdleCallback?.(this.idle);this.idle=null;}
    const {key,canvas}=this,length=maskLength(canvas);
    let old='';
    try{if(this.storage)old=decode(this.storage,key,length);}catch{this.storage=null;}
    let data;
    try{data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;}catch{return;}
    const bytes=new Uint8Array(length);
    for(let i=0;i<length;i++){
      let bits=old.charCodeAt(i) || 0;
      for(let bit=0;bit<8;bit++)if(data[(i*8+bit)*4+3]>=128)bits|=1<<bit;
      bytes[i]=bits;
    }
    const tail=canvas.width*canvas.height%8;
    if(tail)bytes[length-1]&=(1<<tail)-1;
    const packed=binaryString(bytes);
    if(this.storage && packed!==old && (old || bytes.some(Boolean)))this.cache(packed);
    if(!this.request)return;
    const delta=explorationDelta(packed,this.ack || '');
    if(!delta)return;
    // At most one idle upload in flight. A departing page can still dispatch
    // its last cumulative addition. OR on the server makes replays harmless.
    if(this.sending && !this.closed){this.schedule();return;}
    this.sending=true;
    return this.request({explorationId:this.explorationId,...delta}).then(()=>{
      this.ack=packed;
    }).catch(()=>{ /* The local copy is retried on further progress or re-entry. */ })
      .finally(()=>{this.sending=false;});
  }
  cache(packed){
    const {storage,key}=this;
    try{
      let keys;
      try{keys=JSON.parse(storage.getItem(recent));}catch{}
      const others=Array.isArray(keys)?keys.filter(k=>typeof k==='string' && k.startsWith(prefix+'[') && k!==key):[];
      storage.setItem(key,btoa(packed));
      storage.setItem(recent,JSON.stringify([key,...others.slice(0,limit-1)]));
      for(const stale of others.slice(limit-1))storage.removeItem(stale);
      this.onSave();
    }catch{
      // Blocked or full browser storage must not interrupt the live map.
      this.storage=null;
    }
  }
}
