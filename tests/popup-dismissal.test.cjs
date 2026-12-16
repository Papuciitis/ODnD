'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const source=fs.readFileSync(path.join(__dirname,'../web/popup-dismissal.js'),'utf8');

function boot(){
  let document;
  class Node{
    constructor(tag){this.localName=tag;this.children=[];this.listeners={};this.open=false;this.hidden=false;this.parentElement=null;this.ownerDocument=document;this.closeCount=0;}
    get isConnected(){return this===document || !!this.parentElement?.isConnected;}
    append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
    remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(node=>node!==this);this.parentElement=null;}
    contains(target){return target===this || this.children.some(node=>node.contains(target));}
    closest(selector){for(let node=this;node;node=node.parentElement)if(node.localName==='dialog' && node.open && selector==='dialog[open]')return node;return null;}
    querySelectorAll(tag){return this.children.flatMap(node=>[...(node.localName===tag?[node]:[]),...node.querySelectorAll(tag)]);}
    addEventListener(type,handler){(this.listeners[type]??=[]).push(handler);}
    removeEventListener(type,handler){this.listeners[type]=(this.listeners[type] || []).filter(value=>value!==handler);}
    dispatchEvent(event){Object.defineProperty(event,'target',{value:this,configurable:true});for(const handler of [...this.listeners[event.type] || []])handler(event);return !event.defaultPrevented;}
    getBoundingClientRect(){return {left:10,top:10,right:110,bottom:110};}
    close(){this.open=false;this.closeCount++;this.dispatchEvent(new Event('close'));}
  }
  document=new Node('#document');document.ownerDocument=document;document.body=new Node('body');document.append(document.body);
  const context=vm.createContext({document,Event});vm.runInContext(source,context,{filename:'popup-dismissal.js'});
  function node(tag,parent=document.body){const value=new Node(tag);parent?.append(value);return value;}
  function send(target,type,extra={}){const event={type,target,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...extra};for(const handler of [...document.listeners[type] || []])handler(event);for(let current=target;current && current!==document && !event.stopped;current=current.parentElement)for(const handler of [...current.listeners[type] || []])handler(event);return event;}
  function tap(target,from={clientX:0,clientY:0},to=from){send(target,'pointerdown',{button:0,pointerId:1,...from});send(target,'pointerup',{button:0,pointerId:1,...to});return send(target,'click',{button:0,pointerId:1,...to});}
  const open=value=>{value.open=true;send(value,'toggle');};
  const count=()=>Object.values(document.listeners).reduce((sum,list)=>sum+list.length,0);
  return {api:context.PopupDismissal,document,node,send,tap,open,count};
}

async function gcProbe(){
  assert.equal(typeof global.gc,'function');const h=boot(),outside=h.node('button');
  function detached(kind){
    const menu=h.node('details');h.api.bindMenu(menu,{dismiss:()=>{menu.open=false;}});h.open(menu);
    if(kind==='complete')h.tap(outside);
    if(kind==='cancel'){h.send(outside,'pointerdown',{button:0,pointerId:1,clientX:0,clientY:0});h.send(outside,'pointercancel',{pointerId:1});}
    if(kind==='drag'){h.send(outside,'pointerdown',{button:0,pointerId:1,clientX:0,clientY:0});h.send(outside,'pointermove',{pointerId:1,clientX:30,clientY:0});}
    if(kind==='inside'){const child=h.node('button',menu);h.send(child,'pointerdown',{button:0,pointerId:1,clientX:20,clientY:20});h.send(child,'pointerup',{button:0,pointerId:1,clientX:20,clientY:20});}
    menu.remove();return new WeakRef(menu);
  }
  for(const kind of ['unopened','complete','cancel','drag','inside']){
    const reference=detached(kind);let collected=false;
    for(let attempt=0;attempt<30;attempt++){await new Promise(setImmediate);global.gc();await new Promise(setImmediate);if(reference.deref()===undefined){collected=true;break;}}
    assert.ok(collected,'Detached menu retained after '+kind);
  }
  assert.ok(h.count()<=9,'Only one bounded document dispatcher remains');console.log('Detached-menu GC probe passed');
}

if(process.argv.includes('--gc-probe'))gcProbe().catch(error=>{console.error(error);process.exitCode=1;});
else{
  test('native dialogs require a complete outside primary gesture and honor cancellation guards',()=>{
    const h=boot(),dialog=h.node('dialog'),inside=h.node('input',dialog);dialog.open=true;h.api.bind(dialog);
    h.tap(dialog,{clientX:20,clientY:20});assert.equal(dialog.open,true,'padding is inside');
    h.tap(inside);assert.equal(dialog.open,true,'child targets are inside');
    h.tap(dialog,{clientX:0,clientY:0},{clientX:20,clientY:20});assert.equal(dialog.open,true,'cross-boundary drag');
    h.tap(dialog,{clientX:0,clientY:0},{clientX:-20,clientY:0});assert.equal(dialog.open,true,'long outside drag');
    h.send(dialog,'click',{button:0,clientX:0,clientY:0});assert.equal(dialog.open,true,'keyboard-only click');
    h.send(dialog,'pointerdown',{button:2,pointerId:1,clientX:0,clientY:0});h.send(dialog,'pointerup',{button:2,pointerId:1,clientX:0,clientY:0});h.send(dialog,'click',{button:2,clientX:0,clientY:0});assert.equal(dialog.open,true);
    const prevent=event=>{assert.equal(event.cancelable,true);assert.equal(event.bubbles,false);event.preventDefault();};dialog.addEventListener('cancel',prevent);h.tap(dialog);assert.equal(dialog.open,true);
    dialog.removeEventListener('cancel',prevent);h.tap(dialog);assert.equal(dialog.open,false);assert.equal(dialog.closeCount,1);
  });
  test('pointer cancellation, mismatched pointers and disposal never dismiss a dialog',()=>{
    const h=boot(),dialog=h.node('dialog');dialog.open=true;const dispose=h.api.bind(dialog);assert.equal(h.api.bind(dialog),dispose);
    h.send(dialog,'pointerdown',{button:0,pointerId:1,clientX:0,clientY:0});h.send(dialog,'pointercancel',{pointerId:1});h.send(dialog,'click',{button:0,pointerId:1,clientX:0,clientY:0});assert.equal(dialog.open,true);
    h.send(dialog,'pointerdown',{button:0,pointerId:1,clientX:0,clientY:0});h.send(dialog,'pointerup',{button:0,pointerId:2,clientX:0,clientY:0});h.send(dialog,'click',{button:0,pointerId:1,clientX:0,clientY:0});assert.equal(dialog.open,true);
    dispose();h.tap(dialog);assert.equal(dialog.open,true);assert.equal(Object.values(dialog.listeners).flat().length,0);
  });
  test('Chromium click may report isPrimary false after a valid primary pointer gesture',()=>{
    const h=boot(),dialog=h.node('dialog');dialog.open=true;h.api.bind(dialog);
    h.send(dialog,'pointerdown',{button:0,pointerId:1,isPrimary:true,clientX:0,clientY:0});
    h.send(dialog,'pointerup',{button:0,pointerId:1,isPrimary:true,clientX:0,clientY:0});
    h.send(dialog,'click',{button:0,pointerId:1,isPrimary:false,detail:1,clientX:0,clientY:0});
    assert.equal(dialog.open,false);assert.equal(dialog.closeCount,1);
  });
  test('a cancel listener may close its dialog without invoking dismissal twice',()=>{
    const h=boot(),dialog=h.node('dialog');dialog.open=true;let calls=0;h.api.bind(dialog,{dismiss:()=>{calls++;dialog.close();}});dialog.addEventListener('cancel',()=>dialog.close());h.tap(dialog);assert.equal(calls,0);assert.equal(dialog.closeCount,1);
  });
  test('only registered floating menus dismiss; inline disclosures stay open',()=>{
    const h=boot(),inline=h.node('details'),menu=h.node('details'),outside=h.node('button');inline.open=true;h.api.bindMenu(menu);h.open(menu);h.tap(outside);assert.equal(menu.open,false);assert.equal(inline.open,true);
    const escape=h.send(outside,'keydown',{key:'Escape'});assert.ok(!escape.defaultPrevented);assert.equal(inline.open,true);
  });
  test('nested floating menus dismiss one level at a time and preserve inside gestures',()=>{
    const h=boot(),parent=h.node('details'),child=h.node('details',parent),inside=h.node('button',child),outside=h.node('button');h.api.bindMenu(parent);h.api.bindMenu(child);h.open(parent);h.open(child);
    h.tap(inside);assert.equal(child.open,true);h.tap(outside);assert.equal(child.open,false);assert.equal(parent.open,true);h.send(outside,'keydown',{key:'Escape'});assert.equal(parent.open,false);
  });
  test('covering dialogs protect outside menus and dismiss an inner floating menu before their backdrop',()=>{
    const h=boot(),outsideMenu=h.node('details'),dialog=h.node('dialog'),insideMenu=h.node('details',dialog);h.api.bindMenu(outsideMenu);h.open(outsideMenu);dialog.open=true;h.api.bind(dialog);h.api.bindMenu(insideMenu);h.open(insideMenu);
    h.tap(dialog);assert.equal(insideMenu.open,false);assert.equal(dialog.open,true);assert.equal(outsideMenu.open,true);h.tap(dialog);assert.equal(dialog.open,false);assert.equal(outsideMenu.open,true);
  });
  test('menus under closed or hidden ancestors do not intercept dismissal',()=>{
    const h=boot(),fold=h.node('details'),hidden=h.node('section'),first=h.node('details',fold),second=h.node('details',hidden),outside=h.node('button');hidden.hidden=true;for(const menu of [first,second]){h.api.bindMenu(menu);h.open(menu);}h.tap(outside);h.send(outside,'keydown',{key:'Escape'});assert.equal(first.open,true);assert.equal(second.open,true);
  });
  test('repeated rendering keeps one bounded dispatcher and queries only current registered menus',()=>{
    const h=boot(),outside=h.node('button');let listeners;
    for(let index=0;index<300;index++){const menu=h.node('details');h.api.bindMenu(menu);listeners??=h.count();assert.equal(h.count(),listeners);menu.remove();}
    assert.ok(listeners<=9);assert.equal(h.document.querySelectorAll('details').length,0);const inline=h.node('details'),live=h.node('details');inline.open=true;h.api.bindMenu(live);h.open(live);h.tap(outside);assert.equal(live.open,false);assert.equal(inline.open,true);assert.equal(h.count(),listeners);
    const other=boot(),menu=other.node('details');h.api.bindMenu(menu);assert.equal(other.count(),listeners,'one dispatcher per document');
  });
  test('detached menus can be collected after completion, cancellation and drag cleanup',()=>{
    const result=spawnSync(process.execPath,['--expose-gc',__filename,'--gc-probe'],{encoding:'utf8',timeout:15000});assert.equal(result.status,0,result.stdout+result.stderr);assert.match(result.stdout,/Detached-menu GC probe passed/);
  });
}
