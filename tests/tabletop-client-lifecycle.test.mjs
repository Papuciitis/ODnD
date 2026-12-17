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
