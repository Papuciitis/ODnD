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
