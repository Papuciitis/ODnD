import test from 'node:test';
import assert from 'node:assert/strict';
import createRenderDom from './helpers/render-dom.cjs';
import '../web/popup-dismissal.js';
import {Slates} from '../tabletop/web/slates.mjs';

const {PartyReports}=await import('../tabletop/web/party-reports.mjs').catch(error=>{
  if(error.code==='ERR_MODULE_NOT_FOUND' && error.message.includes('party-reports.mjs'))return {};
  throw error;
});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const marker=(id='own',authorId='player',extra={})=>({id,authorId,x:75,y:125,kind:'interest',label:'Reported place',...extra});
const initial=()=>({id:'roomA',self:{id:'player',role:'player'},revision:1,scene:{mapAsset:'mapA',width:1600,height:1000,gridSize:50,
  distancePerSquare:5,distanceUnit:'ft',tokens:[],tags:[marker(),marker('other','teammate',{kind:'danger',label:'Other report'})]}});

function fixture(t,{dispatch=async()=>({accepted:true}),queuedClose=true}={}){
  assert.equal(typeof PartyReports,'function','The static party-report UI is not implemented.');
  const previous=globalThis.document,{Node:RenderNode}=createRenderDom(),closeQueue=[],notifications=[],commands=[],centers=[];
  let view=initial(),scope={server:'https://synthetic.invalid',generation:1};
  const doc={};
  class Node extends RenderNode {
    constructor(tag){super(tag);this.localName=tag;this.listeners=new Map();this.value='';this.disabled=false;this.hidden=false;this.id='';}
    get parentElement(){return this.parentNode;}
    get isConnected(){return this===doc.body || !!this.parentNode?.isConnected;}
    get childNodes(){return this.children;}
    querySelectorAll(selector){assert.equal(selector,'.party-marker-jump');return walk(this).filter(node=>node.className.split(/\s+/).includes('party-marker-jump'));}
    append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
    replaceChildren(...nodes){for(const node of this.children)node.parentNode=null;this.children=[];this.text='';this.append(...nodes);}
    remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(node=>node!==this);this.parentNode=null;}}
    setAttribute(name,value){super.setAttribute(name,value);if(name==='id')this.id=String(value);}
    addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
    removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
    dispatchEvent(event){if(!event.target)Object.defineProperty(event,'target',{value:this});for(const fn of [...this.listeners.get(event.type)||[]])fn(event);return !event.defaultPrevented;}
    focus(){doc.activeElement=this;}
    getClientRects(){for(let node=this;node;node=node.parentElement)if(node.hidden || node.localName==='dialog' && !node.open)return [];return this.isConnected?[{}]:[];}
    getBoundingClientRect(){return {left:20,top:20,right:220,bottom:220};}
    showModal(){if(this.open)throw new Error('Already open');this.returnFocus=doc.activeElement;this.open=true;}
    close(){if(!this.open)return;this.open=false;if(this.returnFocus?.isConnected)this.returnFocus.focus();const close=()=>this.dispatchEvent(new Event('close'));if(queuedClose)closeQueue.push(close);else close();}
    click(){if(!this.disabled)return this.onclick?.({target:this,preventDefault(){},stopPropagation(){}});}
  }
  doc.createElement=tag=>new Node(tag);doc.body=new Node('body');doc.activeElement=doc.body;
  doc.getElementById=id=>[doc.body,...walk(doc.body)].find(node=>node.id===id)||null;
  globalThis.document=doc;
  const board=new Node('canvas');board.id='map-canvas';doc.body.append(board);
  const opener=new Node('button');doc.body.append(opener);opener.focus();
  const tools=new PartyReports({getView:()=>view,getScope:()=>scope,command:payload=>{commands.push(structuredClone(payload));return dispatch(payload);},
    center:point=>centers.push(structuredClone(point)),notify:(...args)=>notifications.push(args)});
  doc.body.append(tools.element);tools.render(true);
  t.after(()=>{tools.destroy();globalThis.document=previous;});
  const q=id=>doc.getElementById(id),all=cls=>[tools.element,...walk(tools.element)].filter(node=>node.className.split(/\s+/).includes(cls));
  const button=(cls,id)=>all(cls).find(node=>id===undefined || node.getAttribute('data-marker-id')===id);
  const submit=()=>q('party-marker-form').onsubmit({preventDefault(){}});
  const flushClose=()=>{while(closeQueue.length)closeQueue.shift()();};
  return {tools,doc,board,opener,q,all,button,submit,flushClose,closeQueue,notifications,commands,centers,
    getView:()=>view,setView:next=>{view=next;},getScope:()=>scope,setScope:next=>{scope=next;},render:connected=>tools.render(connected)};
}
function walk(node){return node.children.flatMap(child=>[child,...walk(child)]);}
function fill(h,kind,label){h.q('party-marker-kind').value=kind;h.q('party-marker-label').value=label;}

test('Campaign Table mounts the real marker controller after existing content and resets its editor/selection',t=>{
  const h=fixture(t);h.tools.destroy();
  const table=h.doc.createElement('div'),existing=h.doc.createElement('p');existing.textContent='Existing party content';table.append(existing);h.doc.body.append(table);
  const slate=Object.assign(Object.create(Slates.prototype),{getView:h.getView,getScope:h.getScope,board:{center:point=>h.centers.push(point)},command:action=>h.commands.push(action),notify:()=>{}});
  assert.equal(typeof slate.mountPartyReports,'function','Slates must mount the reviewed PartyReports in its Table content.');
  slate.mountPartyReports(table);const reports=slate.partyReports;t.after(()=>reports.destroy());reports.render(true);
  assert.ok(reports instanceof PartyReports);assert.equal(table.children[0],existing);assert.equal(table.children.at(-1),reports.element);
  reports.select('own');assert.equal(h.centers.length,1);assert.deepEqual(h.commands,[]);reports.openEdit('own');
  slate.resetSession();assert.equal(reports.dialog.open,false);assert.equal(reports.getSelected(),null);assert.equal(reports.pending,null);
  slate.destroy();assert.equal(reports.destroyed,true);assert.equal(reports.element.parentNode,null);
});

// Break: reports vanish without an observer, labels become HTML, or jumping mutates a marker.
test('public markers show a count and plain text and jump only the camera',t=>{
  const h=fixture(t),view=h.getView();view.scene.tags[0].label='<img src=x onerror=alert(1)>';h.render(true);
  assert.match(h.tools.element.textContent,/Party markers/);assert.equal(h.q('party-marker-count').textContent,'2');
  assert.match(h.tools.element.textContent,/<img src=x onerror=alert\(1\)>/);assert.equal(h.all('party-marker-row').length,2);
  assert.equal(h.button('party-marker-jump','own').getAttribute('aria-label'),'Jump to <img src=x onerror=alert(1)>');
  h.button('party-marker-jump','own').click();assert.deepEqual(h.centers,[{x:75,y:125}]);assert.deepEqual(h.commands,[]);
  assert.deepEqual(h.tools.getSelected(),{marker:view.scene.tags[0],canEdit:true});
  const selected=h.tools.getSelected();selected.marker.x=999;selected.marker.targetId='forged';assert.equal(h.tools.getSelected().marker.x,75);
  assert.equal(Object.hasOwn(h.tools.getSelected().marker,'targetId'),false);h.tools.select(null);assert.equal(h.tools.getSelected(),null);
});

test('HP and chat retain focused marker rows while marker and action state changes refresh them',t=>{
  const h=fixture(t),jump=h.button('party-marker-jump','own');jump.focus();
  const next=structuredClone(h.getView());next.revision++;next.scene.tokens=[{id:'controlled',hp:4}];next.log=[{text:'Ordinary chat'}];h.setView(next);h.render(true);
  assert.equal(h.button('party-marker-jump','own'),jump,'Unrelated receive updates must not replace the first-action target.');
  assert.equal(h.doc.activeElement,jump);assert.equal(jump.isConnected,true);
  next.scene.tags[0].label='Updated static report';h.render(true);assert.notEqual(h.button('party-marker-jump','own'),jump);assert.equal(h.button('party-marker-jump','own').textContent,'Updated static report');
  h.tools.select('own');assert.equal(h.button('party-marker-jump','own').getAttribute('aria-pressed'),'true');
  h.render(false);assert.equal(h.button('party-marker-edit','own').disabled,true);
  h.setView({...next,self:{id:'other',role:'player'}});h.render(true);assert.equal(h.button('party-marker-edit','own'),undefined);
});

for(const activation of ['keyboard','pointer'])test(`first ${activation} marker Jump retains its focused button and updates pressed state without a command`,t=>{
  const h=fixture(t),jump=h.button('party-marker-jump','own'),other=h.button('party-marker-jump','other');
  jump.focus();
  // Native keyboard activation dispatches click on the focused button; a
  // pointer activation focuses that button before its click handler runs.
  if(activation==='keyboard')h.doc.activeElement.click();else jump.click();
  assert.equal(h.button('party-marker-jump','own'),jump,'Selection must update the existing action target.');
  assert.equal(h.doc.activeElement,jump);assert.equal(jump.isConnected,true);
  assert.equal(jump.getAttribute('aria-pressed'),'true');assert.equal(other.getAttribute('aria-pressed'),'false');
  assert.deepEqual(h.centers,[{x:75,y:125}]);assert.deepEqual(h.commands,[]);assert.equal(h.tools.getSelected().marker.id,'own');
  h.tools.select('other');assert.equal(h.button('party-marker-jump','other'),other);assert.equal(jump.getAttribute('aria-pressed'),'false');assert.equal(other.getAttribute('aria-pressed'),'true');
  assert.equal(h.doc.activeElement,jump);assert.equal(jump.isConnected,true);assert.equal(h.centers.length,2);assert.deepEqual(h.commands,[]);
  h.tools.select(null);assert.equal(jump.getAttribute('aria-pressed'),'false');assert.equal(other.getAttribute('aria-pressed'),'false');assert.equal(h.centers.length,2);
});

// Break: another player's marker becomes editable or a GM cannot manage public reports.
test('only the current author and GM receive edit and remove actions',t=>{
  const h=fixture(t);assert.ok(h.button('party-marker-edit','own'));assert.ok(h.button('party-marker-remove','own'));
  assert.equal(h.button('party-marker-edit','other'),undefined);assert.equal(h.button('party-marker-remove','other'),undefined);
  h.tools.select('other');assert.equal(h.tools.getSelected().canEdit,false);assert.equal(h.tools.openEdit('other'),false);
  h.setView({...h.getView(),self:{id:'dm',role:'dm'}});h.render(true);
  assert.ok(h.button('party-marker-edit','other'));assert.ok(h.button('party-marker-remove','other'));h.tools.select('other');assert.equal(h.tools.getSelected().canEdit,true);
});

// Break: a client-supplied identity/target gets sent, or adding optimistically mutates public data.
test('add submits only a copied static point kind and label and awaits authoritative render',async t=>{
  const h=fixture(t),before=structuredClone(h.getView()),point={x:100,y:200};assert.equal(h.tools.openAdd(point),true);point.x=999;
  fill(h,'creature','Last reported body');await h.submit();
  assert.deepEqual(h.commands,[{type:'tag.add',x:100,y:200,kind:'creature',label:'Last reported body'}]);
  assert.deepEqual(h.getView(),before);assert.equal(h.q('party-marker-count').textContent,'2');assert.equal(h.q('party-marker-dialog').open,false);
});

// Break: metadata editing overwrites a newer position, or fog loss incorrectly removes author controls.
test('editing metadata after sight loss never resends captured coordinates',async t=>{
  const h=fixture(t);h.button('party-marker-edit','own').click();fill(h,'trap','Old sighting');
  const next=structuredClone(h.getView());next.scene.tags[0].x=425;next.scene.vision={mode:'individual',observers:[]};next.revision++;h.setView(next);h.render(true);
  assert.equal(h.q('party-marker-label').value,'Old sighting','Unrelated render must preserve the open draft.');
  await h.submit();assert.deepEqual(h.commands,[{type:'tag.update',id:'own',kind:'trap',label:'Old sighting'}]);
  h.flushClose();h.tools.openEdit('own',{point:{x:700,y:800}});fill(h,'danger','Moved report');await h.submit();
  assert.deepEqual(h.commands[1],{type:'tag.update',id:'own',kind:'danger',label:'Moved report',x:700,y:800});
});

// Break: a removed or reassigned report is changed through a saved detached row handler.
test('remove uses a current owned ID and stale row handlers cannot affect a replacement actor',async t=>{
  const h=fixture(t),remove=h.button('party-marker-remove','own'),edit=h.button('party-marker-edit','own'),jump=h.button('party-marker-jump','own');
  await remove.click();assert.deepEqual(h.commands,[{type:'tag.delete',id:'own'}]);assert.equal(h.getView().scene.tags.length,2);
  h.setView({...h.getView(),self:{id:'replacement',role:'player'}});h.render(true);
  await remove.click();edit.click();jump.click();assert.equal(h.commands.length,1);assert.deepEqual(h.centers,[]);assert.equal(h.q('party-marker-dialog').open,false);
});

// Break: pending row replacement detaches the Remove control and completion
// leaves no connected focus, or steals focus after a user/context change.
for(const remaining of [false,true])test(`current removal restores ${remaining?'a surviving marker action':'the board after the last marker'}`,async t=>{
  const gate=deferred();let h;
  h=fixture(t,{dispatch:async()=>{await gate.promise;const next=structuredClone(h.getView());next.scene.tags=remaining?[next.scene.tags[1]]:[];h.setView(next);h.render(true);return {accepted:true};}});
  const remove=h.button('party-marker-remove','own');remove.focus();const pending=remove.click();assert.equal(remove.isConnected,false);
  if(!remaining)h.doc.activeElement=h.doc.body; // Native removal commonly leaves focus on the document body.
  gate.resolve();await pending;
  assert.equal(h.doc.activeElement,remaining?h.button('party-marker-jump','other'):h.board);
  assert.equal(h.doc.activeElement.isConnected,true);assert.deepEqual(h.commands,[{type:'tag.delete',id:'own'}]);
});

test('current failed removal restores its surviving marker action and reports the failure',async t=>{
  const gate=deferred(),h=fixture(t,{dispatch:()=>gate.promise}),remove=h.button('party-marker-remove','own');
  remove.focus();const pending=remove.click();gate.reject(new Error('Current remove failed'));await pending;
  assert.equal(h.doc.activeElement,h.button('party-marker-jump','own'));assert.equal(h.doc.activeElement.isConnected,true);
  assert.deepEqual(h.notifications,[['Current remove failed',true]]);assert.equal(h.button('party-marker-remove','own').disabled,false);
});

test('failed removal falls back to the visible board when its surviving marker controls are hidden',async t=>{
  const gate=deferred(),h=fixture(t,{dispatch:()=>gate.promise}),remove=h.button('party-marker-remove','own');
  remove.focus();const pending=remove.click();h.tools.element.hidden=true;gate.reject(new Error('Current remove failed'));await pending;
  assert.equal(h.doc.activeElement,h.board);assert.equal(h.board.isConnected,true);
});

test('removal completion preserves a visible focus chosen while the request was pending',async t=>{
  const gate=deferred(),h=fixture(t,{dispatch:()=>gate.promise}),remove=h.button('party-marker-remove','own');
  remove.focus();const pending=remove.click();h.opener.focus();gate.resolve({accepted:true});await pending;
  assert.equal(h.doc.activeElement,h.opener);assert.equal(h.opener.isConnected,true);
});

for(const replacement of ['room','actor','map'])test(`abandoned ${replacement} removal cannot focus over a newer request`,async t=>{
  const a=deferred(),b=deferred();let calls=0;const h=fixture(t,{dispatch:()=>++calls===1?a.promise:b.promise});
  const old=h.button('party-marker-remove','own');old.focus();const requestA=old.click();
  const next=initial();if(replacement==='room')next.id='roomB';if(replacement==='actor'){next.self.id='new-player';next.scene.tags[0].authorId='new-player';}if(replacement==='map')next.scene.mapAsset='mapB';
  h.setView(next);h.render(true);const current=h.button('party-marker-remove','own');current.focus();const requestB=current.click();
  a.resolve({accepted:true});await requestA;assert.equal(h.doc.activeElement,current,'Old completion must not focus the new scope.');assert.equal(h.tools.pending!==null,true);
  b.resolve({accepted:true});await requestB;assert.equal(h.doc.activeElement,h.button('party-marker-jump','own'));assert.equal(h.doc.activeElement.isConnected,true);
});

// Break: invalid raw input becomes a clipped/rounded legal placement or carries a target association.
test('malformed points kinds and labels are rejected locally without a command',async t=>{
  const h=fixture(t);
  for(const point of [null,{},[],{x:-1,y:20},{x:1600,y:0},{x:0,y:1000},{x:NaN,y:0},{x:0,y:Infinity},{x:'1',y:2},{x:1,y:2,targetId:'body'}]){
    assert.equal(h.tools.openAdd(point),false);assert.equal(h.q('party-marker-dialog').open,false);
  }
  h.tools.openAdd({x:1599,y:999});fill(h,'enemy','Valid text');await h.submit();assert.deepEqual(h.commands,[]);
  fill(h,'interest','x'.repeat(121));await h.submit();assert.deepEqual(h.commands,[]);assert.equal(h.q('party-marker-dialog').open,true);
  fill(h,'interest','x'.repeat(120));await h.submit();assert.equal(h.commands.length,1);assert.equal(h.commands[0].label.length,120);
});

// Break: an active request allows duplicate submissions and removed connection still mutates data.
test('disconnected actions are disabled and same-context pending actions dispatch once',async t=>{
  const gate=deferred(),h=fixture(t,{dispatch:()=>gate.promise});h.render(false);
  assert.equal(h.tools.openAdd({x:100,y:200}),false);assert.equal(h.button('party-marker-edit','own').disabled,true);
  await h.button('party-marker-remove','own').click();assert.deepEqual(h.commands,[]);
  h.render(true);h.tools.openAdd({x:100,y:200});fill(h,'interest','Held');const pending=h.submit();
  assert.equal(h.q('party-marker-save').disabled,true);await h.submit();await h.button('party-marker-remove','own').click();assert.equal(h.commands.length,1);
  gate.resolve({accepted:true});await pending;assert.equal(h.q('party-marker-dialog').open,false);
});

// Break: an old request retains global busy or its finally unlocks the newer room's request.
for(const oldOutcome of ['success','failure'])test(`room B dispatches while A is held and ignores A's late ${oldOutcome}`,async t=>{
  const a=deferred(),b=deferred();let count=0;const h=fixture(t,{dispatch:()=>++count===1?a.promise:b.promise});
  h.tools.openAdd({x:100,y:200});fill(h,'interest','A');const requestA=h.submit();
  h.setView({...initial(),id:'roomB'});h.setScope({...h.getScope(),generation:2});h.render(true);
  h.tools.openAdd({x:300,y:400});fill(h,'danger','B');const requestB=h.submit();assert.equal(h.commands.length,2);assert.equal(h.q('party-marker-save').disabled,true);
  if(oldOutcome==='success')a.resolve({room:'A'});else a.reject(new Error('Abandoned room A failure'));
  await requestA;h.flushClose();assert.equal(h.q('party-marker-dialog').open,true);assert.equal(h.q('party-marker-label').value,'B');
  assert.equal(h.q('party-marker-save').disabled,true);await h.submit();assert.equal(h.commands.length,2);assert.deepEqual(h.notifications,[]);
  b.resolve({room:'B'});await requestB;assert.equal(h.q('party-marker-dialog').open,false);
});

// Break: an already queued native close consumes a reopened editor or an abandoned result closes it.
test('same-room Cancel and reopen own their queued closes and pending identities',async t=>{
  const a=deferred(),b=deferred();let count=0;const h=fixture(t,{dispatch:()=>++count===1?a.promise:b.promise});
  h.tools.openAdd({x:100,y:200});fill(h,'interest','A');const requestA=h.submit();h.q('party-marker-cancel').click();
  h.tools.openAdd({x:300,y:400});fill(h,'danger','B');const requestB=h.submit();assert.equal(h.commands.length,2);
  h.flushClose();assert.equal(h.q('party-marker-dialog').open,true);assert.equal(h.q('party-marker-label').value,'B');
  a.reject(new Error('Canceled editor failure'));await requestA;assert.equal(h.q('party-marker-save').disabled,true);assert.deepEqual(h.notifications,[]);
  b.resolve({accepted:true});await requestB;h.flushClose();assert.equal(h.q('party-marker-dialog').open,false);
});

const replacements=[
  ['room',h=>h.setView({...h.getView(),id:'roomB'})],
  ['actor',h=>h.setView({...h.getView(),self:{id:'other',role:'player'}})],
  ['role',h=>h.setView({...h.getView(),self:{id:'player',role:'dm'}})],
  ['server',h=>h.setScope({...h.getScope(),server:'https://other.invalid'})],
  ['generation',h=>h.setScope({...h.getScope(),generation:2})],
  ['map',h=>h.setView({...h.getView(),scene:{...h.getView().scene,mapAsset:'mapB'}})],
  ['bounds',h=>h.setView({...h.getView(),scene:{...h.getView().scene,width:800}})],
  ['view loss',h=>h.setView(null)]
];
// Break: a stale handler submits into a changed map/authority before the caller's next render.
for(const [name,replace] of replacements)test(`${name} invalidates draft selection and late errors even before another render`,async t=>{
  const gate=deferred(),h=fixture(t,{dispatch:()=>gate.promise});h.tools.select('own');h.tools.openAdd({x:100,y:200});fill(h,'interest','Old');const request=h.submit();
  replace(h);gate.reject(new Error('Old scope failure'));await request;assert.equal(h.tools.getSelected(),null);assert.equal(h.q('party-marker-dialog').open,false);assert.deepEqual(h.notifications,[]);
  await h.submit();assert.equal(h.commands.length,1);
});

// Break: a deleted/unauthorized editor target survives render while normal HP/chat overwrites draft text.
test('HP and chat retain an editor but lost target permission invalidates it',t=>{
  const h=fixture(t);h.tools.openEdit('own');fill(h,'danger','Unsaved report');
  const next=structuredClone(h.getView());next.revision++;next.log=[{text:'Chat'}];next.scene.tokens=[{id:'body',hp:4}];h.setView(next);h.render(true);
  assert.equal(h.q('party-marker-dialog').open,true);assert.equal(h.q('party-marker-label').value,'Unsaved report');
  next.scene.tags[0].authorId='other';h.render(true);assert.equal(h.q('party-marker-dialog').open,false);
});

// Break: null response is optimistically adopted or current failures are swallowed as stale ones.
test('current null and error results leave a usable editor with truthful error feedback',async t=>{
  let outcome='null';const h=fixture(t,{dispatch:async()=>{if(outcome==='error')throw new Error('Current report failed');return null;}});
  h.tools.openAdd({x:100,y:200});fill(h,'interest','Still here');await h.submit();
  assert.equal(h.q('party-marker-dialog').open,true);assert.equal(h.q('party-marker-save').disabled,false);assert.deepEqual(h.notifications,[]);
  outcome='error';await h.submit();assert.deepEqual(h.notifications,[['Current report failed',true]]);assert.equal(h.q('party-marker-dialog').open,true);assert.equal(h.q('party-marker-save').disabled,false);
});

// Break: close routes strand focus on a detached/hidden opener or backdrop wiring is omitted.
test('Close Cancel Escape and canonical backdrop dismissal preserve visible focus fallback',t=>{
  const h=fixture(t);
  for(const method of ['close','cancel','escape','backdrop']){
    h.opener.focus();h.tools.openAdd({x:100,y:200});h.opener.hidden=method!=='close';
    const dialog=h.q('party-marker-dialog');
    if(method==='close')h.q('party-marker-close').click();
    if(method==='cancel')h.q('party-marker-cancel').click();
    if(method==='escape')dialog.dispatchEvent(new Event('cancel',{cancelable:true}));
    if(method==='backdrop')for(const type of ['pointerdown','pointerup','click']){
      const event=new Event(type,{cancelable:true});for(const [key,value] of Object.entries({clientX:0,clientY:0,button:0,pointerId:1,isPrimary:true}))Object.defineProperty(event,key,{value});dialog.dispatchEvent(event);
    }
    assert.equal(dialog.open,false,method);h.flushClose();assert.equal(h.doc.activeElement,method==='close'?h.opener:h.board,method);h.opener.hidden=false;
  }
});

// Break: reset/destroy revives a removed UI through a late request or owned dialog listeners remain live.
test('reset and destroy invalidate work and destroy removes all owned DOM permanently',async t=>{
  const gate=deferred(),h=fixture(t,{dispatch:()=>gate.promise});h.tools.select('own');h.tools.openAdd({x:100,y:200});fill(h,'interest','Old');const pending=h.submit();
  h.tools.resetSession();assert.equal(h.tools.getSelected(),null);assert.equal(h.q('party-marker-dialog').open,false);
  h.tools.openAdd({x:300,y:400});h.tools.destroy();gate.reject(new Error('Destroyed error'));await pending;h.flushClose();
  h.render(true);h.tools.select('own');assert.equal(h.tools.openAdd({x:1,y:1}),false);assert.equal(h.tools.getSelected(),null);
  assert.equal(h.tools.element.isConnected,false);assert.equal(h.q('party-marker-dialog'),null);assert.deepEqual(h.notifications,[]);assert.equal(h.commands.length,1);
});
