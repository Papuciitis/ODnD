import test from 'node:test';
import assert from 'node:assert/strict';
import {GameClient} from '../tabletop/web/client.mjs';

function fixture(t) {
  const original=globalThis.WebSocket,sockets=[],statuses=[],states=[];
  class Socket {
    static OPEN=1;
    constructor(url){this.url=url;this.readyState=0;this.sent=[];sockets.push(this);}
    send(message){this.sent.push(message);}
    close(){this.readyState=3;}
    open(){this.readyState=1;this.onopen();}
    state(view,online){this.onmessage({data:JSON.stringify({type:'state',view,online})});}
  }
  globalThis.WebSocket=Socket;
  const client=new GameClient({onStatus:status=>statuses.push(status),onState:(view,online)=>states.push({view,online})});
  client.setServer('https://table.example');
  t.after(()=>{client.disconnect();globalThis.WebSocket=original;});
  return {client,sockets,statuses,states};
}

test('ordinary state and presence updates do not repeat the ready transition',t=>{
  const h=fixture(t),view={id:'first',revision:1};
  h.client.connect('first','key');const socket=h.sockets[0];socket.open();
  socket.state(view,['dm']);socket.state(view,['dm','guest']);socket.state({...view,revision:2},['dm','guest']);
  assert.deepEqual(h.statuses,['connecting','ready']);
  assert.equal(h.states.length,3,'Every authorized scene/presence payload still reaches the app.');
  assert.deepEqual(h.states[1].online,['dm','guest']);
  h.client.connect('first','key');h.sockets[1].open();h.sockets[1].state(view,['dm']);
  assert.deepEqual(h.statuses,['connecting','ready','connecting','ready']);
});

test('a late socket open after switching cannot send old credentials or replace the new heartbeat',t=>{
  const h=fixture(t);
  h.client.connect('first','first-key');const old=h.sockets[0];
  h.client.connect('second','second-key');h.sockets[1].open();const heartbeat=h.client.heartbeat;
  old.open();
  assert.deepEqual(old.sent,[]);
  assert.equal(h.client.heartbeat,heartbeat);
});

test('a missing update requests one private snapshot, drops duplicates and ignores late recovery across sessions',async t=>{
  const h=fixture(t),v={id:'a',self:{id:'dm',role:'dm'},revision:10,scene:{tokens:[]}};
  h.client.connect('a','first');const ws=h.sockets[0];ws.open();
  const send=message=>ws.onmessage({data:JSON.stringify(message)});
  send({type:'state',view:v,updates:true,online:['dm']});
  let calls=0,resolve;
  h.client.request=async (route,{key})=>{assert.equal(route,'/api/rooms/a/view');assert.equal(key,'first');calls++;return new Promise(done=>resolve=done);};
  const frame=(base,revision)=>({type:'delta',id:'a',base,revision,change:{fields:{revision:{put:revision}}}});
  send(frame(11,12));send(frame(12,13));
  assert.equal(calls,1);assert.equal(h.states.length,1);
  resolve({...v,revision:13});await new Promise(done=>setImmediate(done));
  assert.equal(h.states.at(-1).view.revision,13);
  send(frame(12,13));assert.equal(h.states.length,2);
  send({...frame(13,14),online:['dm','guest']});
  assert.equal(h.states.at(-1).view.revision,14);
  assert.deepEqual(h.states.at(-1).online,['dm','guest']);
  send(frame(19,20));assert.equal(calls,2);
  h.client.connect('b','second');resolve({...v,revision:20});await new Promise(done=>setImmediate(done));
  assert.equal(h.states.at(-1).view.revision,14);
});

test('a command conflict fetches only my current view and never repeats my action',async t=>{
  const h=fixture(t),view={id:'a',self:{id:'guest',role:'player'},revision:7,scene:{tokens:[]}};
  h.client.connect(view.id,'private');const ws=h.sockets[0];ws.open();
  ws.onmessage({data:JSON.stringify({type:'state',view,updates:true,online:['guest']})});
  const calls=[];
  h.client.request=async(route,options)=>{
    calls.push(route);
    assert.equal(options.key,'private');
    if(route.endsWith('/command')){
      assert.equal(options.ack,true);
      throw Object.assign(new Error('The active map changed.'),{status:409});
    }
    return {...view,revision:9};
  };
  await assert.rejects(h.client.room('command',{body:{type:'token.move'}}),{status:409});
  assert.deepEqual(calls,['/api/rooms/a/command','/api/rooms/a/view']);
  assert.equal(h.states.at(-1).view.revision,9);
});
