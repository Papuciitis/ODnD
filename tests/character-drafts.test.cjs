'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..');
function setup(){
  const data=new Map(),storage={get length(){return data.size;},key:index=>[...data.keys()][index]??null,getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state.js','character-drafts.js'])vm.runInContext(fs.readFileSync(path.join(root,'web',name),'utf8'),context,{filename:name});
  const create=()=>context.CharacterDrafts.create({storage:()=>storage,rulesVersion:'fixture-rules'}),store=create(),snapshot={character:context.CharacterState.createCharacter(),isNew:false,stage:'Class'};
  return {data,storage,context,create,store,snapshot};
}
test('independent draft writers preserve each other and stale cleanup never deletes a changed snapshot',()=>{
  const h=setup(),other=h.create(),a=h.store.write(h.snapshot).entry,b=other.write({...h.snapshot,stage:'Review'}).entry;
  assert.notEqual(a.key,b.key);assert.equal(h.store.list().entries.length,2);
  const revised=h.store.write({...h.snapshot,character:{...h.snapshot.character,name:'First tab edit'}},a).entry;
  assert.notEqual(revised.key,a.key);assert.equal(h.store.remove(a).removed,false);assert.equal(h.data.has(a.key),false);assert.equal(h.data.get(revised.key),revised.raw);
  assert.equal(h.data.get(b.key),b.raw);
  assert.equal(h.store.remove(revised).removed,true);assert.equal(h.data.get(b.key),b.raw);
});
test('removing a recovered snapshot cannot erase its owner update between the read and removal',()=>{
  const h=setup(),source=h.store.write(h.snapshot).entry,other=h.create(),get=h.storage.getItem;let newer,rotated=false;
  h.storage.getItem=key=>{
    const raw=get(key);
    if(key===source.key && !rotated){rotated=true;newer=h.store.write({...h.snapshot,character:{...h.snapshot.character,name:'Newer owner edit'}},source).entry;}
    return raw;
  };
  other.remove(source);
  assert.ok(newer);assert.notEqual(newer.key,source.key);assert.equal(h.data.get(newer.key),newer.raw);
  assert.equal(other.list().entries.find(entry=>entry.key===newer.key).record.character.name,'Newer owner edit');
});
test('snapshot rotation writes a new key before retiring its immutable predecessor',()=>{
  const h=setup(),source=h.store.write(h.snapshot).entry,set=h.storage.setItem,writes=[];
  h.storage.setItem=(key,raw)=>{writes.push(key);assert.notEqual(key,source.key);assert.equal(h.data.get(source.key),source.raw);return set(key,raw);};
  const updated=h.store.write({...h.snapshot,stage:'Review'},source).entry;
  assert.ok(updated);assert.deepEqual(writes,[updated.key]);assert.equal(h.data.has(source.key),false);assert.equal(h.data.size,1);
});
test('writing after ownership changes forks a separate key and preserves the foreign record',()=>{
  const h=setup(),original=h.store.write(h.snapshot).entry;
  h.data.set(original.key,original.raw+' ');
  const result=h.store.write({...h.snapshot,stage:'Review'},original);
  assert.ok(result.entry);assert.equal(result.forked,true);assert.notEqual(result.entry.key,original.key);
  assert.equal(h.data.get(original.key),original.raw+' ');
});
test('corrupt and unsupported records can be listed and explicitly discarded without touching saved sheets',()=>{
  const h=setup(),prefix=h.context.CharacterDrafts.prefix;
  h.data.set('vara.character-sheets.v1','saved sheets');h.data.set(prefix+'corrupt','{broken');h.data.set(prefix+'future',JSON.stringify({version:99}));
  const result=h.store.list();assert.equal(result.entries.length,2);assert.ok(result.entries.every(entry=>entry.error && !entry.record));
  assert.equal(h.store.remove(result.entries[0]).removed,true);assert.equal(h.data.get('vara.character-sheets.v1'),'saved sheets');assert.equal(h.data.size,2);
});
test('storage quota and unavailable storage fail safely and a later write can retry',()=>{
  const h=setup(),entry=h.store.write(h.snapshot).entry;
  h.storage.setItem=()=>{throw new Error('Quota');};
  assert.equal(h.store.write({...h.snapshot,stage:'Review'},entry).error,'unavailable');assert.equal(h.data.get(entry.key),entry.raw);assert.equal(h.data.size,1);
  h.storage.setItem=(key,value)=>h.data.set(key,value);assert.ok(h.store.write({...h.snapshot,stage:'Review'},entry).entry);
  const denied=h.context.CharacterDrafts.create({storage:()=>{throw new Error('Disabled');}});
  assert.equal(denied.list().error,'unavailable');assert.equal(denied.write(h.snapshot).error,'unavailable');assert.equal(denied.remove(entry).error,'unavailable');
});
test('a predecessor retirement failure rolls back only the new snapshot and preserves the previous recovery',()=>{
  const h=setup(),source=h.store.write(h.snapshot).entry,remove=h.storage.removeItem;
  h.storage.removeItem=key=>{if(key===source.key)throw new Error('Cannot remove predecessor');return remove(key);};
  const result=h.store.write({...h.snapshot,stage:'Review'},source);
  assert.equal(result.error,'unavailable');assert.equal(result.entry,undefined);assert.equal(h.data.size,1);assert.equal(h.data.get(source.key),source.raw);
});
test('draft capacity never evicts another draft and permits updates to an owned draft at the count limit',()=>{
  const h=setup(),limit=h.context.CharacterDrafts.limits.records,entries=[];
  for(let i=0;i<limit;i++)entries.push(h.store.write(h.snapshot).entry);
  assert.ok(entries.every(Boolean));const before=[...h.data];
  assert.equal(h.store.write(h.snapshot).error,'capacity');assert.deepEqual([...h.data],before);
  const replacement=h.store.write({...h.snapshot,stage:'Review'},entries[0]).entry;
  assert.ok(replacement);assert.notEqual(replacement.key,entries[0].key);assert.equal(h.data.size,limit);
  assert.equal(h.data.has(entries[0].key),false);for(const entry of entries.slice(1))assert.equal(h.data.get(entry.key),entry.raw);
});
test('aggregate capacity discounts only the exact immutable predecessor during rotation',()=>{
  const h=setup(),limits=h.context.CharacterDrafts.limits,large={...h.snapshot,character:{...h.snapshot.character,notes:'x'.repeat(Math.floor(limits.recordBytes/2)-10000)}},entries=[];
  for(let i=0;i<4;i++)entries.push(h.store.write(large).entry);
  assert.ok(entries.every(Boolean));const before=entries.slice(1).map(entry=>[entry.key,h.data.get(entry.key)]);
  const updated=h.store.write({...large,stage:'Review'},entries[0]).entry;
  assert.ok(updated);assert.notEqual(updated.key,entries[0].key);assert.equal(h.data.size,4);assert.equal(h.data.has(entries[0].key),false);
  for(const [key,raw] of before)assert.equal(h.data.get(key),raw);
  assert.ok([...h.data].reduce((sum,[key,raw])=>sum+2*(key.length+raw.length),0)<=limits.totalBytes);
});
test('record and total size bounds preserve earlier recovery data and count UTF-16 storage bytes',()=>{
  const h=setup(),limits=h.context.CharacterDrafts.limits,entry=h.store.write(h.snapshot).entry;
  const oversized={...h.snapshot,character:{...h.snapshot.character,notes:'x'.repeat(limits.recordBytes/2)}};
  assert.equal(h.store.write(oversized,entry).error,'too-large');assert.equal(h.data.get(entry.key),entry.raw);
  const large={...h.snapshot,character:{...h.snapshot.character,notes:'中'.repeat(Math.floor(limits.recordBytes/2)-10000)}};
  let count=0,last;
  do{last=h.store.write(large);if(last.entry)count++;}while(last.entry && count<limits.records);
  assert.ok(count>0);assert.equal(last.error,'capacity');assert.ok(h.data.size<limits.records,'aggregate bound is reached before the count bound');assert.equal(h.data.get(entry.key),entry.raw);
});
test('invalid character drafts are reported as unreadable and valid reads are normalized independently',()=>{
  const h=setup(),entry=h.store.write(h.snapshot).entry,raw=JSON.parse(entry.raw);
  raw.character.build={enabled:true,classId:'',classOrder:['']};h.data.set(entry.key,JSON.stringify(raw));
  assert.ok(h.store.list().entries[0].error);
  h.data.set(entry.key,entry.raw);const restored=h.store.list().entries[0];restored.record.character.name='External mutation';assert.equal(JSON.parse(h.data.get(entry.key)).character.name,'');
});
