import {worldDistance} from './templates.mjs';
import {createSpatialIndex} from './spatial-geometry.mjs';
import {castVisibility} from './spatial-visibility.mjs';

const inside=(s,p)=>p.x>=0 && p.y>=0 && p.x<s.width && p.y<s.height;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const lightAt=(scene,point,z)=>scene.lights?.findLast(light=>distance(point,light)*z<=14);

// Free scene lights only. A carried torch belongs to its character and can
// never be grabbed, revealed or moved as an independent light here.
export function beginLight(scene,point,z,range){
  if(!inside(scene,point))return null;
  const light=lightAt(scene,point,z);
  return {kind:'light',point,range,light,geometry:scene.spatialRevision,map:scene.mapAsset};
}

export function lightDraft(scene,drag,point,z){
  if(!drag || drag.map!==scene.mapAsset || drag.geometry!==scene.spatialRevision || !inside(scene,point))return null;
  const {light}=drag,d=distance(drag.point,point),moved=d*z>=5;
  if(light){
    const now=scene.lights?.find(row=>row.id===light.id);
    if(!now || now.x!==light.x || now.y!==light.y || now.range!==light.range)return null;
    const x=Math.round(light.x+point.x-drag.point.x),y=Math.round(light.y+point.y-drag.point.y);
    return inside(scene,{x,y})?{id:light.id,x,y,range:light.range,moved}:null;
  }
  const range=moved?Math.max(.1,Math.min(999999,Math.round(10*d/worldDistance(1,'ft',scene))/10)):drag.range;
  return {id:null,x:Math.floor(drag.point.x),y:Math.floor(drag.point.y),range,moved};
}

export class LightOverlay {
  // Only rebuild the changed outlines on a committed light or geometry edit.
  update(view){
    const scene=view.scene,lights=view.self.role==='dm'?scene.lights || []:[];
    if(!lights.length){this.cache=null;this.index=null;this.paths=null;this.key=null;return;}
    const key=JSON.stringify([view.id,view.self.id,scene.mapAsset,scene.width,scene.height,scene.spatialRevision]);
    if(this.key!==key){
      this.index=createSpatialIndex({walls:scene.walls || [],bounds:scene});
      this.key=key;this.cache=new Map();
    }
    const next=new Map();
    this.paths=lights.map(light=>{
      const radius=Math.min(worldDistance(light.range,'ft',scene),Math.hypot(scene.width,scene.height));
      const id=JSON.stringify([light.x,light.y,radius]);
      const points=this.cache.get(id) || castVisibility(this.index,{origin:light,radius,bounds:scene}).points;
      next.set(id,points);return {light,points};
    });
    this.cache=next;
  }
  draw(ctx,scene,z,active,draft){
    if(!this.paths?.length && !draft)return;
    ctx.save();ctx.beginPath();ctx.rect(0,0,scene.width,scene.height);ctx.clip();
    for(const {light,points} of this.paths || []){
      if(light.id===draft?.id && draft.moved)continue;
      if((active || scene.ambient==='darkness') && points.length){
        ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
        for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
        ctx.closePath();ctx.fillStyle='#ffcb572e';ctx.fill();
        ctx.strokeStyle='#ffdc87ad';ctx.lineWidth=1/z;ctx.stroke();
      }
      this.pin(ctx,light,z,active);
    }
    if(draft){
      const radius=Math.min(worldDistance(draft.range,'ft',scene),Math.hypot(scene.width,scene.height));
      ctx.beginPath();ctx.arc(draft.x,draft.y,radius,0,Math.PI*2);ctx.setLineDash([6/z,4/z]);
      ctx.strokeStyle='#ffe499';ctx.lineWidth=2/z;ctx.stroke();ctx.setLineDash([]);
      this.pin(ctx,draft,z,true);
      ctx.translate(draft.x,draft.y);ctx.scale(1/z,1/z);ctx.font='600 13px system-ui';ctx.textAlign='center';
      const label=draft.range+' ft',w=ctx.measureText(label).width+14;
      ctx.fillStyle='#132b24';ctx.fillRect(-w/2,-40,w,22);ctx.fillStyle='#ffedb9';ctx.fillText(label,0,-24);
    }
    ctx.restore();
  }
  pin(ctx,p,z,active){
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(1/z,1/z);
    ctx.beginPath();ctx.arc(0,0,active?11:7,0,Math.PI*2);ctx.fillStyle='#27332b';ctx.fill();
    ctx.lineWidth=1.5;ctx.strokeStyle='#ffde89';ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,4,0,Math.PI*2);ctx.fillStyle='#ffd16a';ctx.fill();
    if(active)for(let i=0;i<8;i++){
      ctx.rotate(Math.PI/4);ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(9,0);ctx.stroke();
    }
    ctx.restore();
  }
}
