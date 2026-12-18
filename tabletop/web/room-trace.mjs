// Browser-side room suggestion. Coordinates are image pixel edges, so a wall
// on the right or bottom border can land exactly at width or height.
const MAX_SIDE=4096,MAX_CORNERS=128;
const tooComplex=()=>new RangeError('This room outline is too complex. Try a different color tolerance or draw the walls by hand.');
const tooMany=()=>new RangeError('This room needs more than 128 corners. Increase simplification or adjust the color tolerance.');
const ambiguous=()=>new RangeError('The outline crosses itself or misses the clicked floor. Reduce simplification or adjust the color tolerance.');

// Flood horizontal spans, marking them when discovered. Queue their left
// endpoints in discovery order so many small islands don't leave a backlog.
// At 4096² the mask uses 16 MiB and the circular queue at most 1 MiB.
function flood(data,width,height,seed,tolerance){
  const count=width*height,mask=new Uint8Array(count);
  const queue=new Uint32Array(Math.min(count,262144));
  const r=data[4*seed],g=data[4*seed+1],b=data[4*seed+2],limit=3*tolerance*tolerance;
  let read=0,write=0,area=0,first=seed,touchesEdge=false,maxSpan=0;
  function matches(i){
    if(mask[i] || !data[4*i+3])return false;
    const dr=data[4*i]-r,dg=data[4*i+1]-g,db=data[4*i+2]-b;
    return dr*dr+dg*dg+db*db<=limit;
  }
  function mark(i){
    const row=i-i%width,end=row+width;
    let left=i,right=i+1;
    while(left>row && matches(left-1))left--;
    while(right<end && matches(right))right++;
    mask.fill(1,left,right);
    if(write-read===queue.length)throw tooComplex();
    queue[write%queue.length]=left;
    write++;
    first=Math.min(first,left);
    maxSpan=Math.max(maxSpan,right-left);
    area+=right-left;
    if(!row || end===count || left===row || right===end)touchesEdge=true;
  }
  mark(seed);
  while(read<write){
    const left=queue[read%queue.length],end=left-left%width+width;
    read++;
    for(let i=left;i<end && mask[i];i++){
      if(i>=width && matches(i-width))mark(i-width);
      if(i+width<count && matches(i+width))mark(i+width);
    }
  }
  if(area<9 || maxSpan===1 || maxSpan===area)throw new RangeError('The selected patch is too small or thin. Click inside the room or increase the color tolerance.');
  return {mask,first,area,touchesEdge};
}

// Walk from the top-left exterior corner, keeping the filled pixel on the
// right. Turning left first at a diagonal saddle stays on the outside loop,
// skipping furniture and other holes even if they touch a corner of the rim.
function outline(mask,width,height,first){
  const dx=[1,0,-1,0],dy=[0,1,0,-1]; // east, south, west, north
  const rightX=[0,-1,-1,0],rightY=[0,0,-1,-1];
  const start={x:first%width,y:Math.floor(first/width)},corners=[start];
  let {x,y}=start,dir=0;
  function filledToRight(d){
    const col=x+rightX[d],row=y+rightY[d];
    return col>=0 && col<width && row>=0 && row<height && mask[row*width+col];
  }
  for(;;){
    x+=dx[dir];y+=dy[dir];
    if(x===start.x && y===start.y)return corners;
    const left=(dir+3)%4;
    if(filledToRight(left))dir=left;
    else if(!filledToRight(dir))dir=(dir+1)%4;
    else continue;
    // Bound raw turns before allocating a large object graph on noisy art.
    if(corners.length===65536)throw tooComplex();
    corners.push({x,y});
  }
}

const squaredDistance=(p,q)=>(p.x-q.x)**2+(p.y-q.y)**2;
function segmentDistanceSquared(p,a,b){
  const x=b.x-a.x,y=b.y-a.y;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y)));
  return (p.x-a.x-t*x)**2+(p.y-a.y-t*y)**2;
}

// Douglas–Peucker on both arcs of a closed ring. Start opposite the first
// corner so the initial chord has length. Each split adds one final vertex.
function simplifyRing(corners,error){
  if(!error){
    if(corners.length>MAX_CORNERS)throw tooMany();
    return corners;
  }
  let pivot=1;
  for(let i=2;i<corners.length;i++){
    if(squaredDistance(corners[i],corners[0])>squaredDistance(corners[pivot],corners[0]))pivot=i;
  }
  const spans=[[pivot,corners.length],[0,pivot]],points=[];
  while(spans.length){
    const [from,to]=spans.pop(),a=corners[from],b=corners[to%corners.length];
    let worst=error*error,split=0;
    for(let i=from+1;i<to;i++){
      const d=segmentDistanceSquared(corners[i],a,b);
      if(d>worst){worst=d;split=i;}
    }
    if(split)spans.push([split,to],[from,split]);
    else points.push(a);
    if(points.length+spans.length>MAX_CORNERS)throw tooMany();
  }
  return points;
}

const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function intersects(a,b,c,d){
  if(Math.max(a.x,b.x)<Math.min(c.x,d.x) || Math.max(c.x,d.x)<Math.min(a.x,b.x) ||
     Math.max(a.y,b.y)<Math.min(c.y,d.y) || Math.max(c.y,d.y)<Math.min(a.y,b.y))return false;
  return side(a,b,c)*side(a,b,d)<=0 && side(c,d,a)*side(c,d,b)<=0;
}

// A shortcut across a narrow inlet can create a crossing, a folded edge, or
// cut off the seed. Check the actual proposed walls before offering them.
function checkRing(points,seed){
  const n=points.length;
  if(n<3)throw new RangeError('Too few corners to form a room. Reduce simplification.');
  let twiceArea=0,inside=false;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n],c=points[(i+2)%n];
    twiceArea+=a.x*b.y-a.y*b.x;
    if(!side(a,b,c) && (b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)<=0)throw ambiguous();
    for(let j=i+2;j<n;j++){
      if(i===0 && j===n-1)continue;
      if(intersects(a,b,points[j],points[(j+1)%n]))throw ambiguous();
    }
    if((a.y>seed.y)!==(b.y>seed.y)){
      const offset=side(a,b,seed);
      if(!offset)throw ambiguous();
      if((offset>0)===(b.y>a.y))inside=!inside;
    }
  }
  if(!inside || twiceArea<=0)throw ambiguous();
}

/** Trace the four-connected floor within the seed's RMS RGB tolerance.
 * area counts filled pixels. The clockwise outer contour closes implicitly. */
export function traceRoom(options){
  const {data,width,height,x,y,tolerance=36,simplify=2}=options ?? {};
  if(![width,height].every(n=>Number.isInteger(n) && n>0 && n<=MAX_SIDE))throw new RangeError('Use a map image up to 4096 × 4096 pixels.');
  if(!(data instanceof Uint8ClampedArray) || data.length!==4*width*height)throw new TypeError('Provide the full RGBA image pixel data.');
  if(!Number.isFinite(x) || !Number.isFinite(y) || x<0 || y<0 || x>=width || y>=height)throw new RangeError('Click inside the map image.');
  if(!Number.isFinite(tolerance) || tolerance<0 || tolerance>255)throw new RangeError('Use a color tolerance from 0 to 255.');
  if(!Number.isFinite(simplify) || simplify<0 || simplify>MAX_SIDE)throw new RangeError('Use a simplification distance from 0 to 4096 pixels.');
  const col=Math.floor(x),row=Math.floor(y),seed=row*width+col;
  if(!data[4*seed+3])throw new RangeError('Click visible room floor instead of transparent pixels.');
  const {mask,first,area,touchesEdge}=flood(data,width,height,seed,tolerance);
  const points=simplifyRing(outline(mask,width,height,first),simplify);
  checkRing(points,{x:col+.5,y:row+.5});
  return {points,area,touchesEdge};
}
