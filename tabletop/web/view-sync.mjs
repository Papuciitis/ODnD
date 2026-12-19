// The only inputs here are the recipient's two authorized views. Nothing in
// this module sees a raw room, authentication keys or another actor's data.
const object=value=>value!==null && typeof value==='object';
const sameActor=(a,b)=>a.id===b.id && a.self.id===b.self.id && a.self.role===b.self.role;
const mapId=view=>view.mapBook?.activeId ?? view.activeMapId;

function difference(before,after){
  if(before===after)return null;
  if(!object(before) || !object(after) || Array.isArray(before)!==Array.isArray(after))return {put:after};
  if(Array.isArray(after)){
    // An insertion, deletion or rotation of the log must not resend the
    // other rows. Refer to positions in this recipient's previous list.
    const keyed=after.length && after.every(row=>typeof row?.id==='string');
    const slots=keyed?new Map(before.map((row,i)=>[row?.id,i])):null;
    const order=[],edits=[];
    let moved=false;
    for(let i=0;i<after.length;i++){
      const index=keyed?(slots.get(after[i].id) ?? (i>=before.length?i:-1)):i;
      if(index!==i)moved=true;
      order.push(index);
      const change=difference(before[index],after[i]);
      if(change)edits.push([i,change]);
    }
    if(!moved && !edits.length && after.length===before.length)return null;
    if(!keyed && edits.length>8 && edits.length>after.length/3)return {put:after};
    return {length:after.length,...(moved?{order}:{}),edits};
  }
  const fields=Object.create(null),drop=[];
  let changed=false;
  for(const key of Object.keys(after)){
    if(after[key]===undefined)continue;
    const edit=difference(Object.hasOwn(before,key)?before[key]:undefined,after[key]);
    if(edit){fields[key]=edit;changed=true;}
  }
  for(const key of Object.keys(before))if(before[key]!==undefined && (!Object.hasOwn(after,key) || after[key]===undefined))drop.push(key);
  return changed || drop.length?{fields,...(drop.length?{drop}:{})}:null;
}

export function updateFrame(previous,view,online){
  if(!previous || !sameActor(previous,view) || mapId(previous)!==mapId(view) ||
     previous.scene.mapAsset!==view.scene.mapAsset || previous.revision>view.revision)
    return {type:'state',view,online,updates:true};
  if(previous.revision===view.revision)return {type:'presence',online};
  return {type:'delta',id:view.id,base:previous.revision,revision:view.revision,change:difference(previous,view)};
}

function apply(before,change){
  if(Object.hasOwn(change,'put'))return change.put;
  if(Array.isArray(before)){
    const list=change.order?change.order.map(i=>before[i]):before.slice();
    list.length=change.length;
    for(const [i,edit] of change.edits)list[i]=apply(list[i],edit);
    return list;
  }
  const result={...before};
  for(const key of change.drop || [])delete result[key];
  for(const [key,edit] of Object.entries(change.fields)){
    const value=apply(Object.hasOwn(before,key)?before[key]:undefined,edit);
    Object.defineProperty(result,key,{value,enumerable:true,writable:true,configurable:true});
  }
  return result;
}

export function applyDelta(previous,frame){
  if(!previous || frame.id!==previous.id || frame.base!==previous.revision || !(frame.revision>frame.base))throw new Error('Missing table update.');
  const view=apply(previous,frame.change);
  if(!sameActor(previous,view) || mapId(previous)!==mapId(view) || view.revision!==frame.revision)throw new Error('Table changed.');
  return view;
}
