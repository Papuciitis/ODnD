// Tiny footprints use a half-square grid: its centres are the four quarters
// of each normal square. Other token sizes keep the normal grid step.
// A Tiny token in the final half-square may be less than one image
// pixel from the far edge. Coordinate validation must admit that centre.
export const edgeInset=scene=>Math.min(1,scene.gridSize/4);
export const tokenGridStep=(scene,token)=>scene.gridSize*(token.size<1?.5:1);

// The disk you see is the clearance needed at a wall. Bases, selection
// rings and larger hit targets are HUD, not extra collision geometry.
export const tokenRadius=(scene,token)=>scene.gridSize*token.size*(token.sizeCategory==='Small'?.28:.35);

export function snapToken(scene,token,point) {
  const step=tokenGridStep(scene,token);
  const axis=(value,extent)=>{
    const cell=Math.floor(value/step);
    if(token.size<1)return (Math.max(0,Math.min(Math.floor(extent/step)-1,cell))+.5)*step;
    return Math.max(0,Math.min(extent-1,(cell+.5)*step));
  };
  return {x:axis(point.x,scene.width),y:axis(point.y,scene.height)};
}

// For large grids, the default is common to the entire map. Allocate a
// page of 32 words only where painted squares differ from that default.
export const MAX_CELLS=1024*1024;
export const SMALL_GRID=10000;
export function fogHas(fog,id){
  if(!fog.pages)return fog.revealed.includes(id);
  const word=fog.pages[id>>>10]?.[(id>>>5)&31] || 0;
  return !!fog.open!==!!(word & (1<<(id&31)));
}
export function fogLookup(fog){
  return fog.pages?{has:id=>fogHas(fog,id)}:new Set(fog.revealed);
}
export function paintCells(fog,cells,reveal){
  const pages={...fog.pages},changed=new Set();
  for(const id of cells){
    const page=id>>>10,index=(id>>>5)&31,bit=1<<(id&31);
    if(!changed.has(page)){
      pages[page]=pages[page]?.slice() ?? Array(32).fill(0);
      changed.add(page);
    }
    const row=pages[page];
    row[index]=reveal===!!fog.open?row[index]&~bit:row[index]|bit;
  }
  for(const page of changed)if(!pages[page].some(Boolean))delete pages[page];
  return {...fog,pages};
}

// Emit horizontal runs of exceptions. The renderer can fill or erase
// these runs without scanning every cell in an otherwise empty map.
function fogRuns(fog,columns,emit){
  for(const [page,words] of Object.entries(fog.pages)){
    for(let i=0;i<words.length;i++){
      let word=words[i]>>>0;
      while(word){
        const bit=31-Math.clz32(word & -word);
        const id=Number(page)*1024+i*32+bit;
        const x=id%columns;
        let size=1;
        while(x+size<columns && bit+size<32 && (word & (1<<(bit+size))))size++;
        emit(x,Math.floor(id/columns),size);
        word &= ~((2**size-1)<<bit);
      }
    }
  }
}

// Keep the GM's paint exact even when several tiles share one lighting
// pixel. Use even-odd fill for hidden tiles or clip for remembered terrain.
export function fogPath(ctx,fog,width,height,step,visible){
  ctx.beginPath();
  if(fog.open===visible)ctx.rect(0,0,width,height);
  fogRuns(fog,Math.ceil(width/step),(x,y,n)=>{
    const left=x*step,top=y*step;
    ctx.rect(left,top,Math.min(width-left,n*step),Math.min(height-top,step));
  });
}
