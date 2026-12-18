import test from 'node:test';
import assert from 'node:assert/strict';
import {traceRoom} from '../tabletop/web/room-trace.mjs';

const floor=[200,200,200,255],wall=[12,12,12,255];
function image(width,height,colorAt){
  const data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set(colorAt(x,y),4*(y*width+x));
  return {data,width,height};
}
function box(left,top,right,bottom){
  return [{x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom}];
}

test('the outside pixel edges form one clockwise closed room, ignoring islands and detached floor',()=>{
  const map=image(28,21,(x,y)=>{
    if(x>=23)return floor;
    if(x<3 || x>=20 || y<2 || y>=17)return wall;
    return x>=6 && x<11 && y>=5 && y<12?wall:floor;
  });
  const original=map.data.slice();
  const expected={points:box(3,2,20,17),area:17*15-5*7,touchesEdge:false};
  for(const [x,y] of [[4,3],[19.9,16.9],[13,5]])assert.deepEqual(traceRoom({...map,x,y}),expected);
  assert.deepEqual(map.data,original);
});

test('a four-connected doorway reaches the next room, and a real opening on the far edge warns',()=>{
  function rooms(open,exit){
    return image(23,13,(x,y)=>{
      if(x===11 && open && y===6)return floor;
      if(x===22 && exit && y===6)return floor;
      return x===0 || x===11 || x===22 || y===0 || y===12?wall:floor;
    });
  }
  const trace=(open,exit)=>traceRoom({...rooms(open,exit),x:3,y:6,simplify:0});
  assert.deepEqual(trace(false,true),{points:box(1,1,11,12),area:110,touchesEdge:false});
  const joined=trace(true,false);
  assert.equal(joined.area,221);
  assert.equal(joined.touchesEdge,false);
  assert.equal(joined.points.length,12);
  assert.ok(joined.points.some(p=>p.x===22));
  assert.equal(trace(true,true).touchesEdge,true);
  assert.equal(trace(true,true).area,222);
});

test('a diagonal wall never leaks through its corners and can be simplified to a sloping edge',()=>{
  const map=image(48,48,(x,y)=>x===y?wall:floor);
  const exact=traceRoom({...map,x:1,y:30,simplify:0});
  assert.equal(exact.area,48*47/2);
  assert.equal(exact.points.length,96);
  const simplified=traceRoom({...map,x:1,y:30});
  assert.equal(simplified.area,exact.area);
  assert.equal(simplified.touchesEdge,true);
  assert.equal(simplified.points.length,3);
  assert.ok(simplified.points.every(p=>p.x<p.y));
});

test('concave walls stay concave and an island meeting the outside at a single corner is ignored',()=>{
  const map=image(20,20,(x,y)=>x>=8 && y<10 || x===7 && y===10?wall:floor);
  assert.deepEqual(traceRoom({...map,x:4,y:3,simplify:0}),{
    points:[{x:0,y:0},{x:8,y:0},{x:8,y:10},{x:20,y:10},{x:20,y:20},{x:0,y:20}],
    area:279,touchesEdge:true
  });
});

test('RGB distance is relative to the original seed, never a drifting neighbor or the average brightness',()=>{
  const map=image(24,12,x=>x<6?floor:x<12?[236,236,236,255]:x<18?[245,245,245,255]:[150,250,200,255]);
  const seed={...map,x:1,y:4};
  assert.deepEqual(traceRoom({...seed,tolerance:0}).points,box(0,0,6,12));
  assert.deepEqual(traceRoom({...seed,tolerance:35}).points,box(0,0,6,12));
  assert.deepEqual(traceRoom(seed).points,box(0,0,12,12));
  assert.deepEqual(traceRoom({...map,x:23,y:7,tolerance:36}).points,box(18,0,24,12));
  assert.deepEqual(traceRoom({...seed,tolerance:255}).points,box(0,0,24,12));
});

test('transparent pixels cannot bridge rooms or provide a seed',()=>{
  const map=image(15,9,x=>x===7?[200,200,200,0]:floor);
  assert.deepEqual(traceRoom({...map,x:4,y:4,tolerance:255}).points,box(0,0,7,9));
  assert.throws(()=>traceRoom({...map,x:7,y:4}),/transparent|visible/i);
});

test('one-pixel jaggies simplify, exact outlines over 128 corners are never silently truncated',()=>{
  const map=image(160,20,(x,y)=>y>=1+x%2?floor:wall);
  const seed={...map,x:80,y:8};
  assert.throws(()=>traceRoom({...seed,simplify:0}),/128/);
  const result=traceRoom(seed);
  assert.equal(result.points.length,4);
  assert.equal(result.area,160*18+80);
});

test('small color specks and one-pixel strips cannot produce degenerate walls',()=>{
  for(const [width,height] of [[1,1],[2,2],[20,1],[1,20]]){
    assert.throws(()=>traceRoom({...image(width,height,()=>floor),x:0,y:0,simplify:0}),/small|thin/i);
  }
  const smallest=image(3,3,()=>floor);
  assert.deepEqual(traceRoom({...smallest,x:1,y:1}).points,box(0,0,3,3));
});

test('a shortcut across an inward notch that would cross the opposite wall is rejected',()=>{
  // The simplified top from (0,0) to (20,3) cuts the inward tip at (9,1).
  const map=image(20,20,(x,y)=>x>=11 && y<3 || x>=7 && x<9 && y>=1?wall:floor);
  const seed={...map,x:3,y:9};
  const exact=traceRoom({...seed,simplify:0});
  assert.equal(exact.points.length,10);
  assert.throws(()=>traceRoom(seed),/cross/i);
  assert.throws(()=>traceRoom({...seed,simplify:100}),/few corners/i);
});

test('the 128-corner limit is inclusive and applies after simplification',()=>{
  const diagonal=image(64,64,(x,y)=>x===y?wall:floor);
  assert.equal(traceRoom({...diagonal,x:1,y:61,simplify:0}).points.length,128);
  const teeth=image(400,32,(x,y)=>x%10<5 && y<12?wall:floor);
  assert.throws(()=>traceRoom({...teeth,x:5,y:20}),/128/);
});

test('invalid inputs are rejected before indexing or allocating image-sized work buffers',()=>{
  const seed={...image(10,8,()=>floor),x:0,y:0};
  assert.throws(()=>traceRoom(null),/image/i);
  for(const bad of [{width:0},{height:-1},{width:4097},{height:4097},{width:5.1},{height:Infinity},
    {data:null},{data:[]},{data:new Uint8ClampedArray(321)},{data:new Uint8ClampedArray(319)},
    {x:10},{y:8},{x:-0.1},{y:NaN},{x:'0'},{y:Infinity},{tolerance:-1},{tolerance:256},{tolerance:NaN},
    {tolerance:'30'},{simplify:-1},{simplify:4097},{simplify:NaN},{simplify:null}]){
    assert.throws(()=>traceRoom({...seed,...bad}),/map|image|pixel|tolerance|simplif/i);
  }
});

test('many tiny interior islands fit the frontier budget without changing the rectangular outside',()=>{
  const size=1031;
  const map=image(size,size,(x,y)=>x%2 && y%2?wall:floor);
  assert.deepEqual(traceRoom({...map,x:0,y:0}),{
    points:box(0,0,size,size),area:size*size-515*515,touchesEdge:true
  });
});

test('the full 4096-square map fills iteratively and reduces to four border segments',()=>{
  const width=4096,height=4096,data=new Uint8ClampedArray(4*width*height).fill(255);
  assert.deepEqual(traceRoom({data,width,height,x:4095,y:4095}),{
    area:width*height,touchesEdge:true,points:box(0,0,width,height)
  });
});
