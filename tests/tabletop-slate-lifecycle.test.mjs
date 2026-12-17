import test from 'node:test';
import assert from 'node:assert/strict';
import createRenderDom from './helpers/render-dom.cjs';
import {Slates} from '../tabletop/web/slates.mjs';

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
