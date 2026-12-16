import test from 'node:test';
import assert from 'node:assert/strict';
import {AdventureTools} from '../tabletop/web/adventure-tools.mjs';
import {LocalSources} from '../tabletop/web/sources.mjs';
import {MONSTERS_KEY} from '../tabletop/web/resources.mjs';

const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
function fixture(t) {
  const keys=['fetch','window','document','CharacterRules'],original=Object.fromEntries(keys.map(key=>[key,globalThis[key]]));
  const listeners=new Map(),pending=[],gates=[],notifications=[];
  const doc={addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);},
    removeEventListener(type,fn){listeners.get(type)?.delete(fn);},emit(type,event){for(const fn of [...listeners.get(type) || []])fn(event);},
    count(){return [...listeners.values()].reduce((sum,set)=>sum+set.size,0);}};
  globalThis.window=new EventTarget();globalThis.document=doc;globalThis.CharacterRules={create:()=>({})};
  new LocalSources({getView:()=>null,getServer:()=>'',notify(){}});
  let view={id:'room',self:{id:'dm',role:'dm'},scene:{tokens:[],traps:[]}};
  const dialog=()=>({ownerDocument:doc,localName:'dialog',opens:0,showModal(){doc.emit('beforetoggle',{target:this,newState:'open'});this.opens++;}});
  const tools=Object.create(AdventureTools.prototype);
  Object.assign(tools,{getView:()=>view,getSelected:()=>null,notify:message=>notifications.push(message),
    effectsDialog:dialog(),effectTarget:{},effectName:{},effectAction:{load(){}},renderEffects(){},
    trapDialog:dialog(),board:{templatePreview:{shape:'circle',x:100,y:100}},trapTarget:{},trapSource:{},
    trapModes:new Map(),trapTimings:new Map(),trapAction:{load(){}},trapApproval:{},trapSave:{},
    fillTargets(){this.getView().scene.tokens;},fillTrapSources(){this.getView().scene.tokens;}});
  for(const name of 'trapName trapSourceName trapMin trapMax trapHidden trapReveal trapOnce trapTouch trapIgnoreOwner'.split(' '))tools[name]={};
  function catalog(fail=false) {
    const reset=new Event('storage');Object.defineProperty(reset,'key',{value:MONSTERS_KEY});window.dispatchEvent(reset);
    const requested=deferred(),release=deferred();gates.push(release);
    globalThis.fetch=async url=>{
      if(String(url).endsWith('/data/catalog-manifest.json')) {requested.resolve();await release.promise;if(fail)throw new Error('Unavailable catalog');
        return Response.json({tabletopHelpers:[],builder:'data/dialog-metadata.json',sections:[]});}
      return Response.json({});
    };
    return {requested:requested.promise,release:release.resolve};
  }
  const open=method=>{const promise=tools[method]();pending.push(promise);return promise;};
  t.after(async()=>{for(const gate of gates)gate.resolve();await Promise.allSettled(pending);for(const key of keys)globalThis[key]=original[key];});
  return {tools,doc,notifications,catalog,open,dialog,setView:value=>{view=value;},getView:()=>view};
}

for(const method of ['openEffects','openTrap']) {
  test(`${method} does not crash or reopen after leaving during catalog loading`,async t=>{
    const f=fixture(t),gate=f.catalog(),opening=f.open(method);await gate.requested;f.setView(null);gate.release();
    await assert.doesNotReject(opening);assert.equal(f.tools.effectsDialog.opens+f.tools.trapDialog.opens,0);assert.equal(f.doc.count(),0);
  });
  test(`${method} ignores a request from a previous player in the same room`,async t=>{
    const f=fixture(t),gate=f.catalog(),opening=f.open(method);await gate.requested;
    f.setView({...f.getView(),self:{id:'other',role:'player'}});gate.release();await opening;
    assert.equal(f.tools.effectsDialog.opens+f.tools.trapDialog.opens,0);assert.equal(f.doc.count(),0);
  });
  test(`${method} remains cancelled when a replacement dialog opens and closes`,async t=>{
    const f=fixture(t),gate=f.catalog(),opening=f.open(method);await gate.requested;f.dialog().showModal();
    assert.equal(f.doc.count(),0,'Replacement must immediately release pending listeners.');gate.release();await opening;
    assert.equal(f.tools.effectsDialog.opens+f.tools.trapDialog.opens,0);
  });
  test(`${method} still opens when its room and intent remain current`,async t=>{
    const f=fixture(t),gate=f.catalog(),opening=f.open(method);await gate.requested;gate.release();await opening;
    assert.equal(f.tools.effectsDialog.opens+f.tools.trapDialog.opens,1);assert.equal(f.doc.count(),0);
  });
}
test('a later adventure opener replaces the pending effects intent',async t=>{
  const f=fixture(t),gate=f.catalog(),effects=f.open('openEffects');await gate.requested;const trap=f.open('openTrap');gate.release();
  await Promise.all([effects,trap]);assert.equal(f.tools.effectsDialog.opens,0);assert.equal(f.tools.trapDialog.opens,1);assert.equal(f.doc.count(),0);
});
test('session invalidation cancels leaving and reopening the same room',async t=>{
  const f=fixture(t),gate=f.catalog(),opening=f.open('openEffects');await gate.requested;f.tools.cancelPendingDialog();
  assert.equal(f.doc.count(),0);gate.release();await opening;assert.equal(f.tools.effectsDialog.opens,0);
});
test('Escape cancels a pending adventure opener without retained listeners',async t=>{
  const f=fixture(t),gate=f.catalog(),opening=f.open('openTrap');await gate.requested;f.doc.emit('keydown',{key:'Escape'});
  assert.equal(f.doc.count(),0);gate.release();await opening;assert.equal(f.tools.trapDialog.opens,0);
});
test('stale catalog failure does not notify a replacement session',async t=>{
  const f=fixture(t),gate=f.catalog(true),opening=f.open('openEffects');await gate.requested;f.setView(null);gate.release();await opening;
  assert.deepEqual(f.notifications,[]);assert.equal(f.doc.count(),0);
});
