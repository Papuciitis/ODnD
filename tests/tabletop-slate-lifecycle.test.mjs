import test from 'node:test';
import assert from 'node:assert/strict';
import createRenderDom from './helpers/render-dom.cjs';
import {Slates} from '../tabletop/web/slates.mjs';
import {normalizeSpatialProfile} from '../tabletop/web/spatial-sources.mjs';

function fixture(t) {
  const original=globalThis.document,{Node}=createRenderDom();
  class Element extends Node {
    get childElementCount(){return this.children.length;}
    querySelector(selector){return this.all(selector)[0];}
    querySelectorAll(selector){return selector.split(',').flatMap(tag=>this.all(tag));}
    insertBefore(node){this.append(node);}
  }
  globalThis.document={createElement:tag=>new Element(tag),createTextNode:text=>new Element('#text','',text),getElementById:()=>null};
  const initial={id:'table-a',self:{id:'dm',role:'dm'},scene:{notes:[]}},requests=[],pending=[];
  let view=initial;
  const slate=Object.assign(Object.create(Slates.prototype),{getView:()=>view,connected:true,groups:new Map([['data',{active:'token'}]]),adventure:{render(){}},
    command(action){let resolve;const promise=new Promise(done=>{resolve=done;});requests.push({action,resolve});return promise;}});
  slate.mountNotes();const log=new Element('section');log.append(new Element('h3'));slate.mountChat(log);slate.render(true);
  const chat=log.all('form')[0];
  t.after(async()=>{for(const request of requests)request.resolve(null);await Promise.all(pending);globalThis.document=original;});
  function submit(kind,text) {
    if(kind==='chat')slate.chatInput.value=text;else {slate.noteTitle.value='Handout';slate.noteText.value=text;}
    const operation=(kind==='chat'?chat:slate.noteEditor).onsubmit({preventDefault(){}});pending.push(operation);return operation;
  }
  return {slate,requests,submit,setView(next){view=next;},initial,button:kind=>kind==='chat'?slate.chatSend:slate.noteSave,
    draft:kind=>kind==='chat'?slate.chatInput.value:slate.noteText.value};
}

function lightingFixture(t,{dm=false,dispatch=async()=>({accepted:true})}={}){
  const previous=globalThis.document,{Node}=createRenderDom();
  class Element extends Node {constructor(tag,...args){super(tag,...args);this.dataset={};}reportValidity(){return true;}}
  globalThis.document={createElement:tag=>new Element(tag),createTextNode:text=>new Element('#text','',text)};
  const range={id:'unknown',activationId:'unknown-selection',kind:'darkvision',range:{mode:'unknown'},operation:'grant',activation:'automatic',sourceName:'Unknown sight',sourceType:'feature',label:'Unknown sight',reason:'unknown-range'};
  const lamp={id:'lamp',activationId:'lamp-selection',kind:'light',range:{mode:'feet',feet:20},operation:'grant',activation:'manual',sourceName:'Carried lamp',sourceType:'inventory',binding:{id:'private-row',entryId:'private-entry'}};
  const profile=normalizeSpatialProfile({unresolved:[range],lightSources:[lamp],automaticSenses:[{kind:'darkvision',range:{mode:'feet',feet:120},terms:[{id:'gain',operation:'gain-or-extend',range:{mode:'feet',feet:120}}]}]});
  let selected='own',view={id:'A',self:{id:dm?'dm':'player',role:dm?'dm':'player'},scene:{mapAsset:'map',width:1000,height:800,gridSize:50,distancePerSquare:5,distanceUnit:'ft',spatialRevision:1,ambient:'daylight',lights:[],tokens:[{id:'own',name:'Controlled owner',ownerId:dm?null:'player',canEditStats:true,spatialProfileRevision:3,spatialProfile:profile,spatialRangeOverrides:{},activeSpatialSources:[]}]}};
  const commands=[],notices=[],token=new Element('section'),scene=new Element('section');
  const slate=Object.assign(Object.create(Slates.prototype),{getView:()=>view,connected:true,board:{scope:{server:'local',generation:1},scopeKey:'local-A-1'},tools:{getSelected:()=>selected},notify:(...args)=>notices.push(args),command:async action=>{commands.push(action);return dispatch(action);}});
  slate.mountLightControls(token,scene);
  function sync(){slate.updateLightControls();}
  sync();t.after(()=>{slate.lightTools.destroy();globalThis.document=previous;});
  return {slate,token,scene,commands,notices,sync,get view(){return view;},setView(next){view=next;},select(id){selected=id;sync();},replace(){view=structuredClone(view);view.id='B';slate.board.scope={server:'other',generation:2};slate.board.scopeKey='other-B-2';sync();},rangeInput:()=>token.all('input').find(row=>row.getAttribute('aria-label')==='Range for Unknown sight (ft)'),rangeForm:()=>token.all('form')[0]};
}

test('owner light slate exposes explicit finite range entry/clear and manual activation independently of GM Scene tab',async t=>{
  const f=lightingFixture(t);assert.equal(f.slate.sceneLights.hidden,true);assert.match(f.token.textContent,/120 ft/);
  const input=f.rangeInput();assert.ok(input);assert.equal(input.value,'');assert.equal(input.required,true);
  input.value='30';await f.rangeForm().onsubmit({preventDefault(){}});
  assert.deepEqual(f.commands.at(-1),{type:'spatial.range',id:'own',activationId:'unknown-selection',range:30,expectedSpatialProfileRevision:3});
  f.view.scene.tokens[0].spatialRangeOverrides={'unknown-selection':30};f.view.scene.tokens[0].spatialProfileRevision++;f.sync();assert.match(f.token.textContent,/150 ft/);
  const clear=f.token.all('button').find(row=>row.textContent==='Clear range');await clear.onclick();assert.equal(f.commands.at(-1).range,null);
  assert.deepEqual(f.view.scene.tokens[0].activeSpatialSources,[],'Entering a range does not autoactivate manual capabilities.');
  const toggle=f.token.all('button').find(row=>row.getAttribute('aria-label')==='Activate Carried lamp');assert.ok(toggle);await toggle.onclick();assert.equal(f.commands.at(-1).type,'spatial.activate');assert.equal(f.commands.at(-1).active,true);
  f.select(null);assert.equal(f.token.all('input').length,0);assert.equal(f.token.textContent.includes('Carried lamp'),false,'Detached selection must not retain private controls.');
});

test('dropping a scene light goes through the current GM controls and never treats a move as a second lamp',async t=>{
  const f=lightingFixture(t,{dm:true}),board=f.slate.board;
  assert.equal(typeof board.onLightDrop,'function');
  await board.onLightDrop(null,{x:135,y:154,range:20});
  f.view.scene.lights=[{id:'one',x:135,y:154,range:20}];f.sync();
  await board.onLightDrop('one',{x:220,y:155});
  assert.deepEqual(f.commands,[{type:'light.add',x:135,y:154,range:20},{type:'light.update',id:'one',x:220,y:155}]);
  f.slate.connected=false;f.sync();await board.onLightDrop(null,{x:12,y:12,range:10});assert.equal(f.commands.length,2);
});
test('a late ambient update does not close the open coordinates while the GM is placing a light',t=>{
  const f=lightingFixture(t,{dm:true}),details=()=>f.scene.all('details').find(node=>node.id==='light-precise');
  details().open=true;f.view.scene.ambient='darkness';f.sync();assert.equal(details().open,true);
  f.replace();assert.ok(!details().open);
});
test('GM slate requires an explicit scene-light range and dispatches ambient/add/edit/delete through reviewed controls',async t=>{
  const f=lightingFixture(t,{dm:true});assert.equal(f.slate.sceneLights.hidden,false);
  let ambient=f.scene.all('select')[0];ambient.value='darkness';await ambient.onchange();assert.deepEqual(f.commands.at(-1),{type:'scene.ambient',ambient:'darkness'});
  let form=f.scene.all('form').find(row=>row.id==='add-light-form');assert.equal(form.all('input').at(-1).value,'');
  await form.onsubmit({preventDefault(){}});assert.equal(f.commands.length,1,'Blank range must never become an inferred light radius.');
  form.all('input')[0].value='100';form.all('input')[1].value='150';form.all('input')[2].value='20';await form.onsubmit({preventDefault(){}});
  assert.deepEqual(f.commands.at(-1),{type:'light.add',x:100,y:150,range:20});
  f.view.scene.lights=[{id:'free-current',x:100,y:150,range:20}];f.sync();form=f.scene.all('form').find(row=>row.dataset.lightId==='free-current');form.all('input')[2].value='35';await form.onsubmit({preventDefault(){}});assert.equal(f.commands.at(-1).type,'light.update');assert.equal(f.commands.at(-1).range,35);
  await f.scene.all('button').find(row=>row.textContent==='Delete light').onclick();assert.deepEqual(f.commands.at(-1),{type:'light.delete',id:'free-current'});
});

test('detached light rows cannot target another selection or replacement room and held old failures cannot affect current controls',async t=>{
  const held=[];const f=lightingFixture(t,{dispatch:()=>new Promise((resolve,reject)=>held.push({resolve,reject}))});
  const old=f.token.all('button').find(row=>row.getAttribute('aria-label')==='Activate Carried lamp'),first=old.onclick();assert.equal(f.slate.lightTools.getState().pending,true);
  f.replace();await old.onclick();assert.equal(f.commands.length,1,'An old DOM callback cannot act against replacement context.');
  const current=f.token.all('button').find(row=>row.getAttribute('aria-label')==='Activate Carried lamp'),second=current.onclick();assert.equal(f.commands.length,2);
  held[0].reject(new Error('Abandoned light request'));await first;assert.equal(f.slate.lightTools.getState().pending,true);assert.deepEqual(f.notices,[]);
  held[1].resolve({accepted:true});await second;assert.equal(f.slate.lightTools.getState().pending,false);
  f.select(null);await current.onclick();assert.equal(f.commands.length,2,'A row captured for another selection cannot dispatch.');
});

for(const boundary of ['map replacement','geometry revision'])test(`same-room ${boundary} invalidates the old light form and refreshes a usable current form`,async t=>{
  const f=lightingFixture(t,{dm:true}),old=f.scene.all('form').find(row=>row.id==='add-light-form');
  old.all('input')[0].value='100';old.all('input')[1].value='150';old.all('input')[2].value='20';
  const context=f.slate.lightContext();f.view.revision=2;f.view.log=[{text:'HP/chat only'}];f.view.scene.tokens[0].hp=4;f.sync();
  assert.equal(f.scene.all('form').find(row=>row.id==='add-light-form'),old,'HP/chat preserves current placement input.');assert.equal(f.slate.lightContext(),context);
  const next=structuredClone(f.view);if(boundary==='map replacement')next.scene.mapAsset='replacement-map';next.scene.spatialRevision++;f.setView(next);f.sync();
  const current=f.scene.all('form').find(row=>row.id==='add-light-form');
  await old.onsubmit({preventDefault(){}});assert.deepEqual(f.commands,[],'A retained old callback cannot place its old coordinates into current geometry.');
  assert.notEqual(f.slate.lightContext(),context);assert.notEqual(current,old,'An otherwise identical empty map must still refresh its connected form.');
  assert.equal(current.all('input')[2].value,'');current.all('input')[0].value='200';current.all('input')[1].value='250';current.all('input')[2].value='30';
  await current.onsubmit({preventDefault(){}});assert.deepEqual(f.commands,[{type:'light.add',x:200,y:250,range:30}]);
});

for(const kind of ['chat','note']) {
  test(`a pending ${kind} in another table does not disable the new table form`,async t=>{
    const f=fixture(t);f.submit(kind,'Old draft');assert.equal(f.button(kind).disabled,true);
    f.setView({...f.initial,id:'table-b'});f.slate.render(true);
    assert.equal(f.button(kind).disabled,false,'The replacement table has no pending form request.');
    assert.equal(f.draft(kind),'');
  });
  test(`an old ${kind} completion cannot unlock or clear a newer table submission`,async t=>{
    const f=fixture(t),old=f.submit(kind,'Old draft');
    f.setView({...f.initial,id:'table-b'});f.slate.render(true);const current=f.submit(kind,'Current draft');
    assert.equal(f.requests.length,2,'The new table must accept its own submission while the old request waits.');
    f.requests[0].resolve(null);await old;
    assert.equal(f.button(kind).disabled,true,'Only the current submission may release its busy state.');assert.equal(f.draft(kind),'Current draft');
    f.requests[1].resolve({...f.initial,id:'table-b'});await current;
    assert.equal(f.button(kind).disabled,false);assert.equal(f.draft(kind),'');
  });
  test(`leaving and reopening the same table invalidates its pending ${kind} form`,async t=>{
    const f=fixture(t),old=f.submit(kind,'Repeated draft');
    f.setView(null);f.slate.resetSession?.();f.setView(f.initial);f.slate.render(true);
    assert.equal(f.button(kind).disabled,false,'Same-room reentry is a new form session.');
    const current=f.submit(kind,'Repeated draft');assert.equal(f.requests.length,2);
    f.requests[0].resolve(f.initial);await old;assert.equal(f.draft(kind),'Repeated draft');assert.equal(f.button(kind).disabled,true);
    f.requests[1].resolve(f.initial);await current;assert.equal(f.draft(kind),'');
  });
  test(`an explicit reconnect releases stale ${kind} requests without discarding the draft`,async t=>{
    const f=fixture(t),old=f.submit(kind,'Reconnect draft');
    f.slate.resetSession({preserveDrafts:true});f.slate.render(true);
    assert.equal(f.button(kind).disabled,false);assert.equal(f.draft(kind),'Reconnect draft');
    const current=f.submit(kind,'Reconnect draft');assert.equal(f.requests.length,2);
    f.requests[0].resolve(null);await old;assert.equal(f.button(kind).disabled,true);assert.equal(f.draft(kind),'Reconnect draft');
    f.requests[1].resolve(f.initial);await current;assert.equal(f.button(kind).disabled,false);assert.equal(f.draft(kind),'');
  });
  test(`an automatic same-session socket retry keeps the valid pending ${kind} request`,async t=>{
    const f=fixture(t),current=f.submit(kind,'Valid pending draft');
    f.slate.render(false);f.slate.render(true);
    assert.equal(f.button(kind).disabled,true);assert.equal(f.draft(kind),'Valid pending draft');
    f.requests[0].resolve(f.initial);await current;assert.equal(f.button(kind).disabled,false);assert.equal(f.draft(kind),'');
  });
}
