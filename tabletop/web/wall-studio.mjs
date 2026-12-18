// The studio owns DOM and image sampling. WallTools owns drafts and commands.
const tools=[
  ['edit','Edit','M5 19 18 5M3 16h5v5H3zM16 3h5v5h-5z'],
  ['line','Line','M4 20 20 4M4 17v3h3M17 4h3v3'],
  ['polyline','Path','M2 19 7 6l9 10 5-12M5 4h4v4H5zM14 14h4v4h-4z'],
  ['room','Room','M3 4h18v16H3zM7 16h5M7 16v-4'],
  ['fill','Fill','m4 12 9-9 8 8-9 9zM3 12h17M4 3l8 8M20 16q-4 5 0 5t0-5Z'],
  ['door','Cut door','M4 21V3h16v18M6 4l10 3v15L6 20zM12 13h1'],
  ['place-door','Fit door','M3 9v11M21 9v11M3 15h18M6 15a6 6 0 0 1 12 0'],
  ['gap','Gap','M2 12h6M16 12h6M8 6v12M16 6v12'],
  ['box','Cut box','M3 8V3h5M16 3h5v5M3 16v5h5M21 16v5h-5M8 8l8 8M16 8l-8 8'],
  ['erase','Erase','M2 14 14 2l8 8-11 11H9zM7 9l9 9M9 21h13']
];
const node=(tag,text='')=>{
  const el=document.createElement(tag);el.textContent=text;return el;
};
function button(label,click){
  const el=node('button',label);
  el.type='button';el.onclick=click;return el;
}
function toolButton(name,path,click){
  const el=button(name,click);
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),icon=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class','icon');icon.setAttribute('d',path);svg.append(icon);el.prepend(svg);
  return el;
}
function group(parent,name){
  const row=node('div');row.className=name;parent.append(row);return row;
}

export class WallStudio {
  constructor(board,strip,notify,closeMenu){
    this.board=board;this.tools=board.wallTools;this.notify=notify;
    this.root=node('div');this.root.className='wall-studio';strip.prepend(this.root);
    const toolbar=group(this.root,'drawing-tools');
    toolbar.setAttribute('role','group');toolbar.setAttribute('aria-label','Wall drawing');
    const run=task=>board.wallResult(task);
    for(const [mode,label,path] of tools){
      const el=toolButton(label,path,()=>{board.setWallMode(mode);board.canvas.focus({preventScroll:true});});
      el.dataset.wallTool=mode;toolbar.append(el);
    }
    this.undo=toolButton('Undo','M9 5 3 11l6 6M3 11h11q7 0 7 9',()=>run(this.tools.undo()));
    this.redo=toolButton('Redo','M15 5l6 6-6 6M21 11H10q-7 0-7 9',()=>run(this.tools.redo()));
    toolbar.append(this.undo,this.redo);
    this.toolbar=toolbar;

    this.properties=group(this.root,'wall-properties');
    this.hidden=button('Hidden',()=>run(this.tools.toggleTrait('hidden')));
    this.trapped=button('Trapped',()=>run(this.tools.toggleTrait('trapped')));
    this.split=button('Split here',()=>run(this.tools.split()));
    this.properties.append(this.hidden,this.trapped,this.split);
    board.onWallContext=()=>{
      closeMenu();
      this.properties.scrollIntoView({block:'nearest'});
      this.hidden.focus({preventScroll:true});
    };
    this.mountFill();
  }

  mountFill(){
    const settings=this.settings=group(this.root,'fill-settings');
    const slider=(title,max,value,change)=>{
      const label=node('label',title+' '),readout=node('output',String(value)),input=node('input');
      input.type='range';input.min=0;input.max=max;input.value=value;
      input.oninput=()=>{readout.value=input.value;};
      input.onchange=change;input.setAttribute('aria-label',title);
      label.append(readout,input);settings.append(label);return input;
    };
    const again=()=>{if(this.seed)this.trace(this.seed);};
    this.tolerance=slider('Color tolerance',255,32,again);
    this.detail=slider('Simplify',20,2,again);
    this.distance=slider('Join distance',32,8,()=>{
      const plan=this.tools.proposal;
      if(plan){
        plan.distance=this.distance.valueAsNumber;plan.joins=[];plan.active=0;
        this.tools.refreshRoom();
      }
    });
    this.connection=group(this.root,'wall-connections');
    this.index=node('select');this.index.setAttribute('aria-label','Shared edge');
    this.index.onchange=()=>{
      const plan=this.tools.proposal;if(!plan)return;
      plan.active=Number(this.index.value);this.tools.emit();
    };
    this.join=node('select');this.join.setAttribute('aria-label','Connect rooms');
    for(const [value,title] of [['keep','Keep wall'],['open','Open passage'],['door','Add door'],['split','Split at ends']])
      this.join.append(new Option(title,value));
    this.join.onchange=()=>{
      const plan=this.tools.proposal;if(!plan)return;
      plan.joins[plan.active]=this.join.value;this.tools.refreshRoom();
    };
    this.connection.append(this.index,this.join);
    this.apply=button('Apply outline',()=>this.board.wallResult(this.tools.applyRoom()));
    this.apply.className='button primary';
    this.discard=button('Discard',()=>{this.seed=null;this.tools.cancel();});
    this.applyRow=group(this.root,'wall-properties');
    this.applyRow.append(this.apply,this.discard);
    this.tools.onFill=point=>this.trace(point);
  }

  stop(){
    this.worker?.terminate();this.worker=null;
  }

  trace(point){
    this.stop();
    const image=this.board.image,scene=this.tools.view.scene;
    this.tools.cancel();this.seed=point;
    const context=this.tools.epoch;
    const fail=message=>{this.stop();this.notify(message,true);this.tools.emit();};
    try{
      if(!image?.complete || !image.naturalWidth)throw new Error('Wait for the map image to load.');
      const canvas=document.createElement('canvas');
      const width=canvas.width=scene.width,height=canvas.height=scene.height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(image,0,0,width,height);
      const {data}=ctx.getImageData(0,0,width,height);
      canvas.width=0;
      const worker=this.worker=new Worker(new URL('./room-trace-worker.mjs',import.meta.url),{type:'module'});
      const current=()=>worker===this.worker && context===this.tools.epoch &&
        this.tools.mode==='fill' && image===this.board.image;
      worker.onerror=()=>{if(current())fail('Cannot start room tracing. Try the Room or Path tool.');};
      worker.onmessage=({data:result})=>{
        if(!current())return;
        if(result.error){fail(result.error);return;}
        this.stop();
        this.tools.previewRoom(result.points,{distance:this.distance.valueAsNumber,touchesEdge:result.touchesEdge});
      };
      worker.postMessage({width,height,data,...point,tolerance:this.tolerance.valueAsNumber,
        simplify:this.detail.valueAsNumber},[data.buffer]);
      this.tools.emit();
    }catch(error){fail(error.message);}
  }

  render(state){
    const {mode,pending,selectedWall:wall,draft}=state;
    this.root.hidden=!mode;
    if(mode!=='fill' || this.epoch!==this.tools.epoch){
      this.stop();this.seed=null;this.epoch=this.tools.epoch;
    }
    if(!mode)return;
    for(const el of this.toolbar.children){
      el.disabled=pending;
      if(el.dataset.wallTool)el.setAttribute('aria-pressed',String(mode===el.dataset.wallTool));
    }
    this.undo.disabled=pending || !state.canUndo;this.redo.disabled=pending || !state.canRedo;
    this.properties.hidden=mode!=='edit' || !wall;
    this.hidden.setAttribute('aria-pressed',String(!!wall?.hidden));
    this.trapped.setAttribute('aria-pressed',String(!!wall?.trapped));
    this.settings.hidden=mode!=='fill';
    this.applyRow.hidden=!draft?.outline;
    this.apply.disabled=pending || !draft?.valid;
    for(const el of [this.hidden,this.trapped,this.split,this.tolerance,this.detail,this.distance])el.disabled=pending;
    const seams=draft?.outline?draft.seams:[];
    this.connection.hidden=!seams.length;
    if(this.index.options.length!==seams.length)
      this.index.replaceChildren(...seams.map((_,i)=>new Option('Shared edge '+(i+1),String(i))));
    if(seams.length){
      this.index.value=String(draft.active);
      this.join.value=seams[draft.active]?.join || 'keep';
    }
    if(pending)return 'Saving walls…';
    if(this.worker)return 'Tracing floor…';
    if(mode==='edit' && wall)return 'Hidden removes the line for players. Trapped pauses movement nearby for a GM ruling.';
    if(draft?.outline){
      const warning=this.tools.proposal?.touchesEdge?'Fill reached the map edge. Check for gaps. ':'';
      return warning+(draft.reason || draft.points.length+' corners · Drag the handles to refine.'+(seams.length?' Yellow marks the selected shared edge.':''));
    }
  }
}
