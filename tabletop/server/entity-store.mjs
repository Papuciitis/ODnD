import {RoomError,uid} from '../shared/state.mjs';

// Keep templates out of the frequently read room and every public projection.
// Only an authenticated GM loads this collection or includes it in a backup.
export const ENTITY_FILE_BYTES=128*1024;
const MAX_ROWS=256, MAX_BYTES=1536*1024;
const size=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);
const text=value=>typeof value==='string' && value.trim();
const nameKey=row=>row.file.entry.name.trim().normalize('NFKC').toLowerCase();
const invalid=()=>{throw new RoomError('Choose a valid Entity Builder file.');};

function checkTree(value,depth=0){
  if(depth>40 || typeof value==='number' && !Number.isFinite(value))invalid();
  if(value && typeof value==='object'){
    for(const [key,child] of Object.entries(value)){
      if(['__proto__','prototype','constructor','toString','valueOf'].includes(key))invalid();
      checkTree(child,depth+1);
    }
  }
}

// A versioned portable draft, never a browser library row or an override of
// the rules. Check data shapes before persisting, including on backup restore.
function entityFile(value){
  if(value?.kind!=='vara.entity' || value.version!==1)invalid();
  const {entry,baseId='',baseName=''}=value;
  if(!text(entry?.name) || entry.name.length>300 || !text(entry.group) || !object(entry.details)
      || typeof baseId!=='string' || typeof baseName!=='string')invalid();
  const d=entry.details;
  checkTree(d);
  for(const field of ['name','group','source','sourceRecord','monsterSource','section','details','monster_target','monster_overrides','_monsterEditorKey','entryId','builder_recipe'])
    if(Object.hasOwn(d,field))invalid();
  for(const field of ['ac','hp','speed','block','cr'])
    if(d[field]!=null && !['string','number'].includes(typeof d[field]))invalid();
  for(const field of ['abilities','material_configuration'])if(d[field]!=null && !object(d[field]))invalid();
  for(const field of ['traits','actions','bonus_actions','reactions','legendary_actions','mythic_actions','lair_actions','regional_effects'])
    if(d[field]!=null && (!Array.isArray(d[field]) || !d[field].every(r=>text(r?.name) && typeof r.description==='string')))invalid();
  for(const refs of [d.spell_references,d.summoned_by])
    if(refs!=null && (!Array.isArray(refs) || !refs.every(r=>text(r?.name) && (r.source_spell==null || typeof r.source_spell==='string'))))invalid();
  if(d.material_selection!=null && (!Array.isArray(d.material_selection) || !d.material_selection.every(text)))invalid();
  if(d.material_options!=null && (!Array.isArray(d.material_options) || !d.material_options.every(r=>
    text(r?.name) && (r.effects==null || object(r.effects)) && (r.effect==null || typeof r.effect==='string'))))invalid();
  const charges=d.material_configuration?.surcharges;
  if(charges!=null && (!Array.isArray(charges) || !charges.every(object)))invalid();
  if(Array.isArray(d.properties) && !d.properties.every(object))invalid();
  if(Object.hasOwn(d,'encounter_theme')){
    const themes=[].concat(d.encounter_theme);
    if(!themes.length || !themes.every(text) || new Set(themes.map(t=>t.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase())).size!==themes.length)invalid();
  }
  const file={kind:'vara.entity',version:1,entry:{name:entry.name.trim(),group:entry.group.trim(),details:d},baseId,baseName};
  if(size(file)>ENTITY_FILE_BYTES)throw new RoomError('One entity can contain up to 128 KiB.',413);
  return file;
}

export async function readEntities(storage,room){
  if(!room.entityLibrary)return [];
  const rows=await storage.get(room.entityLibrary.key);
  if(!Array.isArray(rows))throw new RoomError('The campaign entity library is unavailable.',409);
  return rows;
}

export function changeEntities(rows,input){
  if(!['save','remove'].includes(input?.action))throw new RoomError('Choose a campaign entity action.');
  const {id,revision}=input;
  if(id!==undefined || revision!==undefined || input.action==='remove'){
    if(!rows.some(row=>row.id===id && row.revision===revision))
      throw new RoomError('This campaign entity changed. Refresh the list and try again.',409);
    rows=rows.filter(row=>row.id!==id);
  }
  if(input.action==='remove')return rows;
  const row={id:id ?? uid(),revision:uid(),updatedAt:Date.now(),file:entityFile(input.file)};
  if(rows.some(other=>nameKey(row)===nameKey(other)))
    throw new RoomError('That name is already in this campaign. Refresh before replacing it.',409);
  return [row,...rows];
}

export function restoredEntities(input=[]){
  if(!Array.isArray(input) || input.length>MAX_ROWS)throw new RoomError('Invalid campaign entity collection.');
  const ids=new Set(),names=new Set();
  return input.map(row=>{
    if(!text(row?.id) || !/^[a-f0-9-]{36}$/.test(row.id) || ids.has(row.id)
      || !Number.isSafeInteger(row.updatedAt) || row.updatedAt<0)invalid();
    // Invalidate edits that started before the restore, even for the same ID.
    const next={id:row.id,updatedAt:row.updatedAt,revision:uid(),file:entityFile(row.file)};
    if(names.has(nameKey(next)))invalid();
    ids.add(next.id);names.add(nameKey(next));
    return next;
  });
}

export async function stageEntities(room,rows,put,obsolete){
  if(room.entityLibrary)obsolete.push(room.entityLibrary.key);
  if(!rows.length){delete room.entityLibrary;return;}
  if(rows.length>MAX_ROWS || size(rows)>MAX_BYTES)
    throw new RoomError('A campaign can hold up to 256 entities and 1.5 MiB. Remove an unused template first.',413);
  const key='entities:'+uid();
  await put(key,rows);
  room.entityLibrary={key,bytes:size({entities:rows})-1};
}
