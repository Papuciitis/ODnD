import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWalls,createSpatialIndex,firstWallContact,rayHit,lineOfSight,clipPath} from '../tabletop/web/spatial-geometry.mjs';

const point=(x,y,z=0)=>({x,y,z});
const wall=(id,ax,ay,bx,by)=>({id,a:{x:ax,y:ay},b:{x:bx,y:by}});
const index=(walls,bounds={width:100,height:100})=>createSpatialIndex({walls,bounds,revision:7});
const near=(actual,want)=>assert.ok(Math.abs(actual-want)<1e-8,`${actual} should equal ${want}`);

// Break: persistence validation needs immutable bounded wall rows without constructing the query index.
test('wall normalization alone copies valid geometry and rejects malformed persisted rows',()=>{
  const source=[{...wall('edge',0,0,100,100),groupId:'room'}];
  const normalized=normalizeWalls({walls:source,bounds:{width:100,height:100}});
  assert.deepEqual(normalized,[{id:'edge',groupId:'room',a:{x:0,y:0},b:{x:100,y:100}}]);
  source[0].a.x=80;assert.equal(normalized[0].a.x,0);
  assert.ok(Object.isFrozen(normalized));assert.ok(Object.isFrozen(normalized[0].a));
  assert.throws(()=>normalizeWalls({walls:[wall('outside',-1,0,10,10)],bounds:{width:100,height:100}}),/within/);
  assert.throws(()=>normalizeWalls({walls:[wall('same',0,0,1,1),wall('same',2,2,3,3)],bounds:{width:100,height:100}}),/unique/);
});

// Break: imported identity strings escape the charged semantic geometry key,
// or rejection silently truncates/rebinds valid UUID/group identity.
test('wall identities have a UUID-sized ASCII boundary without truncation or escaped key growth',()=>{
  const id='12345678-1234-1234-1234-123456789abc',groupId='G'.repeat(36),bounds={width:100,height:100};
  assert.deepEqual(normalizeWalls({walls:[{...wall(id,0,0,100,100),groupId}],bounds}),[{id,groupId,a:{x:0,y:0},b:{x:100,y:100}}]);
  for(const field of ['id','groupId'])for(const invalid of ['', 'x'.repeat(37),'has space','has:colon','quote"','back\\slash','line\nbreak','é']){
    assert.throws(()=>normalizeWalls({walls:[{...wall('valid',0,0,100,100),[field]:invalid}],bounds}),/Wall.*ID/i,field+' '+JSON.stringify(invalid));
  }
});

// Break: centre-only collision would let a body enter the wall before its centre crosses.
test('a moving circular footprint stops at its first wall clearance',()=>{
  const geometry=index([wall('partition',20,0,20,40)]);
  const hit=firstWallContact(geometry,{from:point(10,10),to:point(30,10),radius:2});
  assert.equal(hit.wallId,'partition');near(hit.t,.4);assert.deepEqual(hit.point,point(18,10));
  assert.equal(lineOfSight(geometry,point(10,10),point(30,10)),false);
  assert.equal(lineOfSight(geometry,point(10,50),point(30,50)),true);
});

// Break: inclusive capsule contact would prevent travel along a wall or through an exact-width doorway.
test('parallel tangency and an exactly footprint-wide gap remain traversable',()=>{
  assert.equal(firstWallContact(index([wall('side',20,0,20,40)]),{from:point(18,5),to:point(18,35),radius:2}),null);
  const doorway=index([wall('upper',20,0,20,18),wall('lower',20,22,20,40)]);
  assert.equal(firstWallContact(doorway,{from:point(10,20),to:point(30,20),radius:2}),null);
  const hit=firstWallContact(doorway,{from:point(10,20),to:point(30,20),radius:2.01});
  near(hit.point.x,20-Math.sqrt(.0401));
});

test('a wall drawn over an existing footprint permits escape but no crossing or deeper entry',()=>{
  const geometry=index([wall('partition',20,0,20,40)]);
  assert.equal(firstWallContact(geometry,{from:point(19,5),to:point(10,5),radius:3}),null);
  assert.equal(firstWallContact(geometry,{from:point(19,5),to:point(19,35),radius:3}),null);
  assert.equal(firstWallContact(geometry,{from:point(19,5),to:point(19.5,5),radius:3}).t,0);
  assert.equal(firstWallContact(geometry,{from:point(19,5),to:point(30,5),radius:3}).t,0);
  assert.equal(firstWallContact(geometry,{from:point(19,41),to:point(25,41),radius:3}).t,0);
  assert.equal(lineOfSight(geometry,point(19,5),point(30,5)),false);
});

// Break: an absolute squared-distance epsilon erases sufficiently small nonzero footprints.
test('a small positive footprint still collides and touching can move away safely',()=>{
  const geometry=index([wall('partition',20,0,20,40)]);
  const hit=firstWallContact(geometry,{from:point(10,10),to:point(30,10),radius:.00001});
  assert.ok(hit);near(hit.point.x,19.99999);
  assert.equal(firstWallContact(geometry,{from:point(18,10),to:point(10,10),radius:2}),null);
  assert.equal(firstWallContact(geometry,{from:point(10,10),to:point(18,10),radius:2}),null);
  assert.equal(firstWallContact(geometry,{from:point(20,10),to:point(20,10,5),radius:2}),null);
});

// Break: checking only the infinite wall plane or endpoints misses joined-corner penetration.
test('joined corners block a Large footprint but allow a Tiny footprint at clearance',()=>{
  const geometry=index([wall('vertical',40,0,40,40),wall('horizontal',40,40,80,40)]);
  assert.equal(firstWallContact(geometry,{from:point(20,50),to:point(60,50),radius:5}),null);
  const hit=firstWallContact(geometry,{from:point(20,50),to:point(60,50),radius:12});
  near(hit.point.x,40-Math.sqrt(44));near(hit.point.y,50);
});

// Break: using a direction vector as an endpoint or failing to normalize it gives incorrect range limits.
test('rays return the nearest opaque boundary within physical range',()=>{
  const geometry=index([wall('far',60,0,60,40),wall('near',20,0,20,40)]);
  assert.equal(rayHit(geometry,{origin:point(10,10),direction:{x:2,y:0},maxDistance:9}),null);
  const hit=rayHit(geometry,{origin:point(10,10),direction:{x:2,y:0},maxDistance:80});
  assert.deepEqual(hit,{wallId:'near',distance:10,point:point(20,10)});
  assert.equal(lineOfSight(geometry,point(20,5),point(20,35)),false,'Collinear walls are opaque.');
});

// Break: losing the interpolation fraction changes exact trap-stop/altitude coordinates.
test('clipping keeps earlier route vertices and interpolates a three-dimensional stop',()=>{
  const points=[point(3,7,2),point(13,7,2),point(13,27,10),point(50,27,10)];
  assert.deepEqual(clipPath(points,{segmentIndex:1,t:.25}),[point(3,7,2),point(13,7,2),point(13,12,4)]);
  assert.deepEqual(points[2],point(13,27,10),'Inputs stay untouched.');
  assert.deepEqual(clipPath(points,{segmentIndex:0,t:0}),[point(3,7,2)]);
});

// Break: an unindexed scan would return all 512 walls for every local pointer update.
test('the immutable index narrows local candidate work under the 512-wall scene limit',()=>{
  const walls=Array.from({length:512},(_,i)=>wall(String(i),i%32*100+10,Math.floor(i/32)*100+10,i%32*100+30,Math.floor(i/32)*100+30));
  const geometry=index(walls,{width:3200,height:1600});
  assert.ok(geometry.query({minX:0,minY:0,maxX:40,maxY:40}).length<=2);
  assert.equal(firstWallContact(geometry,{from:point(0,20),to:point(40,20),radius:1}).wallId,'0');
  walls[0].a.x=1000;
  assert.equal(firstWallContact(geometry,{from:point(0,20),to:point(40,20),radius:1}).wallId,'0','Source mutations cannot alter the built index.');
  assert.ok(Object.isFrozen(geometry));assert.ok(Object.isFrozen(geometry.walls));
});

// Break: malformed/unbounded geometry can defeat indexing or turn collision into NaN comparisons.
test('invalid walls, bounds and nonfinite queries are rejected before evaluation',()=>{
  for(const walls of [[wall('nan',NaN,0,10,10)],[wall('zero',10,10,10,10)],[wall('outside',-1,0,10,10)],[{...wall('group',1,1,2,2),groupId:{mutable:true}}],Array.from({length:513},(_,i)=>wall(String(i),1,1,2,2))])assert.throws(()=>index(walls));
  assert.throws(()=>index([],{width:Infinity,height:100}));
  const geometry=index([]);
  assert.throws(()=>firstWallContact(geometry,{from:point(0,0),to:point(Infinity,1),radius:1}));
  assert.throws(()=>firstWallContact(geometry,{from:point(0,0),to:point(1,1),radius:-1}));
  assert.throws(()=>rayHit(geometry,{origin:point(1,1),direction:{x:0,y:0},maxDistance:5}));
});
