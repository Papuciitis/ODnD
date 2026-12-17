import test from 'node:test';
import assert from 'node:assert/strict';
import {MapBoard} from '../tabletop/web/board.mjs';
import createRenderDom from './helpers/render-dom.cjs';

test('scene previews install no map controls or condition-overlay handlers',()=>{
  const {Node}=createRenderDom(),host=new Node('div');let removed=0;
  host.remove=()=>{removed++;};host.addEventListener=()=>assert.fail('A preview overlay cannot attach interactive controls.');
  const parent=new Node('section');
  const canvas={getContext:()=>({}),addEventListener:()=>assert.fail('A preview cannot attach interactive controls.'),
    ownerDocument:{createElement:tag=>{assert.equal(tag,'div','Only the static overlay host is needed before a preview view.');return host;}},parentElement:parent};
  const board=new MapBoard(canvas,{interactive:false});
  assert.equal(board.enabled,false);assert.equal(board.observer,undefined);assert.equal(board.conditionHost,host);assert.deepEqual(parent.children,[host]);
  assert.equal(host.onclick,undefined);assert.equal(host.onpointerdown,undefined);assert.equal(host.oncontextmenu,undefined);
  assert.equal(board.wallTools,undefined);assert.equal(board.conditionNodes.size,0);assert.equal(board.travelNodes.size,0);
  board.destroy();assert.equal(removed,1);assert.equal(board.tagNodes.size,0);assert.equal(board.pingNodes.size,0);
});

test('a scene preview fits the entire large map inside a small thumbnail',()=>{
  const board=new MapBoard({getContext:()=>({})},{interactive:false});
  board.view={scene:{width:12000,height:8000}};board.width=360;board.height=225;board.draw=()=>{};
  board.fit();
  const {x,y,z}=board.camera;
  assert(z<.08,'A preview must zoom out far enough to show large maps.');
  assert(x>=0 && y>=0);assert(x+12000*z<=360);assert(y+8000*z<=225);
});
