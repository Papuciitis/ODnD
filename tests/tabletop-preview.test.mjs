import test from 'node:test';
import assert from 'node:assert/strict';
import {MapBoard} from '../tabletop/web/board.mjs';

test('scene previews install no map controls or condition-overlay handlers',()=>{
  const canvas={getContext:()=>({}),addEventListener:()=>assert.fail('A preview cannot attach interactive controls.'),
    ownerDocument:{createElement:()=>assert.fail('A preview cannot attach interactive overlays.')},parentElement:{}};
  const board=new MapBoard(canvas,{interactive:false});
  assert.equal(board.enabled,false);assert.equal(board.observer,undefined);assert.equal(board.conditionHost,undefined);
});

test('a scene preview fits the entire large map inside a small thumbnail',()=>{
  const board=new MapBoard({getContext:()=>({})},{interactive:false});
  board.view={scene:{width:12000,height:8000}};board.width=360;board.height=225;board.draw=()=>{};
  board.fit();
  const {x,y,z}=board.camera;
  assert(z<.08,'A preview must zoom out far enough to show large maps.');
  assert(x>=0 && y>=0);assert(x+12000*z<=360);assert(y+8000*z<=225);
});
