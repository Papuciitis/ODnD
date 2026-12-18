import test from 'node:test';
import assert from 'node:assert/strict';
import {Exploration} from '../tabletop/web/exploration.mjs';

function fixture(){
  const entries=new Map(),storage={
    getItem:key=>entries.get(key) ?? null,
    setItem:(key,value)=>entries.set(key,value),
    removeItem:key=>entries.delete(key)
  };
  let saves=0,reads=0;
  const open=(identity,size=5)=>{
    const data=new Uint8ClampedArray(size*size*4),ctx={
      createImageData:()=>({data:new Uint8ClampedArray(data.length)}),
      putImageData:image=>data.set(image.data),drawImage:pixel=>{data[pixel*4+3]=255;},
      getImageData:()=>{reads++;return {data};}
    };
    const entry=new Exploration({width:size,height:size,getContext:()=>ctx},JSON.stringify([identity]),()=>saves++,storage);
    return {entry,known:i=>data[i*4+3]===255};
  };
  return {open,entries,storage,counts:()=>[saves,reads]};
}

test('a remote restore merges with the current view, never rediscovers the same pixels or uploads camera changes',async()=>{
  const {open}=fixture(),a=open('campaign');
  const calls=[];let redrawn=0;
  const link=async body=>{
    calls.push(body);
    if(!body)return {explorationId:'first',mask:btoa('\x01\0\0\0')};
    return {ok:true};
  };
  a.entry.include(23);
  await a.entry.connect(link,'first',()=>redrawn++);
  assert.ok(a.known(0) && a.known(23));assert.equal(redrawn,1);
  for(let i=0;i<120;i++)a.entry.include(23);
  await a.entry.flush();assert.equal(calls.length,2);assert.equal(calls[1].explorationId,'first');
  a.entry.include(23);await a.entry.flush();assert.equal(calls.length,2);
});
test('stale epochs, abandoned instances and blocked local storage stay isolated',async()=>{
  const {open,storage}=fixture(),a=open('other'),b=open('closed');
  const reply={explorationId:'before',mask:btoa('\x02\0\0\0')};
  await a.entry.connect(async()=>reply,'now',()=>assert.fail('stale redraw'));
  const held=b.entry.connect(async()=>reply,'before',()=>assert.fail('late redraw'));
  b.entry.close();await held;assert.ok(!a.known(1) && !b.known(1));
  storage.getItem=()=>{throw Error('disabled');};const offline=open('no-cache');
  const writes=[];
  await offline.entry.connect(async body=>body?writes.push(body):reply,'before',()=>{});
  assert.ok(offline.known(1));offline.entry.include(5);await offline.entry.flush();assert.equal(writes.length,1);
});
test('a failed upload and pre-existing local-only progress are included in the next idle sync',async()=>{
  const {open}=fixture(),a=open('migrate');
  a.entry.include(20);a.entry.flush();
  const b=open('migrate');let tries=0;
  await b.entry.connect(async body=>{
    if(!body)return {explorationId:'same',mask:''};
    if(!tries++)throw new Error('offline');
  },'same',()=>{});
  await b.entry.flush();b.entry.include(20);await b.entry.flush();assert.equal(tries,2);
});

test('one packed bit per pixel, coalesced writes, rounded lengths and same-player tab merge',()=>{
  const {open,entries,counts}=fixture(),a=open('room A'),b=open('room A');
  for(let i=0;i<120;i++)a.entry.include(23);
  assert.deepEqual(counts(),[0,0]);a.entry.flush();a.entry.flush();assert.deepEqual(counts(),[1,1]);
  assert.equal(atob(entries.get(a.entry.key)).length,4);
  a.entry.include(23);a.entry.flush();assert.deepEqual(counts(),[1,2]);
  b.entry.include(24);b.entry.flush();
  const next=open('room A');assert.ok(next.known(23) && next.known(24));assert.ok(!next.known(22));
  assert.equal(open('room B').known(23),false);
  const large=open('full',512);large.entry.include(262143);large.entry.flush();
  assert.equal(atob(entries.get(large.entry.key)).length,32768);assert.ok(open('full',512).known(262143));
});

test('at most eight masks survive, unrelated local data is untouched and bad storage stays usable in memory',()=>{
  const {open,entries,storage}=fixture();
  entries.set('personal','keep');
  for(let i=0;i<12;i++){const {entry}=open('room'+i);entry.include(1);entry.flush();}
  assert.equal(entries.size,10);assert.equal(entries.get('personal'),'keep');
  assert.equal(open('room0').known(1),false);assert.equal(open('room4').known(1),true);
  entries.set(open('room4').entry.key,'!badbits');assert.equal(open('room4').known(1),false);
  storage.setItem=()=>{throw Error('quota');};
  const a=open('nonpersistent');a.entry.include(4);a.entry.flush();assert.ok(a.known(4));
  storage.getItem=()=>{throw Error('disabled');};
  const b=open('disabled');b.entry.include(3);assert.ok(b.known(3));b.entry.flush();
});
