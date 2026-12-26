import {loadReferences} from './sources.mjs';
import {Compendium} from './compendium.mjs';
import {characterStats,monsterStats,monsterId,monsterHP,SHEETS_KEY,MONSTERS_KEY} from './resources.mjs';
import {snapToken,tokenRadius} from './grid.mjs';
import {planRoute} from './route-planner.mjs';
import {PanelLayout} from './panel-layout.mjs';
import {AdventureTools} from './adventure-tools.mjs';
import {LightTools} from './light-tools.mjs';
import {PartyReports} from './party-reports.mjs';
import {WallStudio} from './wall-studio.mjs';
import {MapBook} from './map-book.mjs';
import {senseLabels,traitLabels,targetTraits} from './spatial-sources.mjs';

const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const button=(label,action,cls='button secondary')=>{const node=el('button',cls,label);node.type='button';node.onclick=action;return node;};

export class Slates {
  constructor({getView,getScope=()=>board.scope,command,tools,board,selectToken,notify,requestEntities}) {
    Object.assign(this,{getView,getScope,command,tools,board,selectToken,notify});this.groups=new Map();this.connected=false;
    const party=document.querySelector('.party-panel'),table=el('div');
    table.append(...party.childNodes);party.classList.add('campaign-slate');party.id='campaign-slate';party.setAttribute('aria-label','Campaign');
    this.mountPartyReports(table);
    const log=document.querySelector('.dice-section'),turns=document.querySelector('.initiative-section');
    const areas=document.querySelector('.placed-areas');if(areas)turns.append(areas);
    const notes=this.mountNotes();
    this.adventure=new AdventureTools({tools,getView,getSelected:tools.getSelected,command,selectToken,board,notify,showEvents:()=>this.showEvents()});
    this.tabs('campaign','Campaign',party,[['table','Table',table],['log','Log',log],['notes','Notes',notes],['turns','Turns',turns],['events','Events',this.adventure.eventsPane]],'table');
    this.mountChat(log);
    const inspector=$('inspector'),token=inspector.querySelector('.inspector-section'),scene=$('show-grid').closest('details');
    inspector.querySelector('.mobile-party').hidden=true;
    this.compendium=new Compendium({getView,getScope,requestEntities,sources:tools.sources,place:row=>this.place(row),selectToken});
    this.tabs('data','Reference',inspector,[['token','Token',token],['compendium','Compendium',this.compendium.element],['scene','Scene',scene]],'token');
    this.mountSpatialControls(this.groups.get('data').panels.get('scene'));
    this.mountLightControls(token,this.groups.get('data').panels.get('scene'));
    this.mountMapTools();
    this.maps=new MapBook(command);
    this.groups.get('data').buttons.get('scene').setAttribute('data-dm','');
    this.campaignTrigger=button('Campaign',()=>{
      document.body.classList.toggle('campaign-open');document.body.classList.remove('panels-open');
      this.campaignTrigger.setAttribute('aria-expanded',String(document.body.classList.contains('campaign-open')));
    },'button subtle campaign-trigger');
    this.campaignTrigger.id='mobile-campaign';this.campaignTrigger.hidden=true;this.campaignTrigger.setAttribute('aria-controls','campaign-slate');this.campaignTrigger.setAttribute('aria-expanded','false');
    $('mobile-tools').before(this.campaignTrigger);
    const close=button('Close campaign',()=>{document.body.classList.remove('campaign-open');this.campaignTrigger.setAttribute('aria-expanded','false');},'campaign-close');
    party.prepend(close);
    this.layout=new PanelLayout({tools});
    board.canvas.addEventListener('dragover',event=>{
      if(!this.connected || !event.dataTransfer.types.includes('application/x-vara-source'))return;
      event.preventDefault();event.dataTransfer.dropEffect=this.getView()?.self.role==='dm'?'copy':'move';board.canvas.classList.add('drop-ready');
    });
    board.canvas.addEventListener('dragleave',()=>board.canvas.classList.remove('drop-ready'));
    board.canvas.addEventListener('drop',event=>{
      board.canvas.classList.remove('drop-ready');if(!this.connected)return;
      const data=event.dataTransfer.getData('application/x-vara-source');if(!data)return;event.preventDefault();
      try{if(data.length>4000)throw new Error('Choose an entry from the compendium.');this.place(JSON.parse(data),board.point(event));}
      catch(error){notify(error.message,true);}
    });
    this.refreshCompendium=event=>{
      if(event.type==='focus' || (event.key && event.key===this.compendium.catalog?.entities?.storageKey)){
        if(this.groups.get('data').active==='compendium')this.compendium.activate(this.connected);
        return;
      }
      if(event.key!==null && ![SHEETS_KEY,MONSTERS_KEY,'vara.magic-items.v1'].includes(event.key))return;
      if(event.key!==SHEETS_KEY)this.compendium.invalidate();
      if(this.groups.get('data').active==='compendium')this.compendium.render(this.connected);
    };
    window.addEventListener('storage',this.refreshCompendium);
    window.addEventListener('focus',this.refreshCompendium);
  }
  tabs(id,title,host,entries,active) {
    const header=el('div','slate-heading');header.append(el('h2','',title));
    const tabs=el('div','slate-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',title+' views');
    const group={active,buttons:new Map(),panels:new Map()};this.groups.set(id,group);
    for(const [key,label,content] of entries){
      const tab=button(label,()=>this.show(id,key),'slate-tab');tab.id=id+'-tab-'+key;tab.setAttribute('role','tab');tab.setAttribute('aria-controls',id+'-'+key);
      const panel=el('div','slate-content');panel.id=id+'-'+key;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',tab.id);panel.append(content);
      group.buttons.set(key,tab);group.panels.set(key,panel);tabs.append(tab);host.append(panel);
      tab.onkeydown=event=>{
        const available=[...group.buttons].filter(([,node])=>!node.hidden),index=available.findIndex(([name])=>name===key);
        const next=event.key==='Home'?0:event.key==='End'?available.length-1:event.key==='ArrowRight'?(index+1)%available.length:event.key==='ArrowLeft'?(index+available.length-1)%available.length:-1;
        if(next<0)return;event.preventDefault();this.show(id,available[next][0]);available[next][1].focus();
      };
    }
    host.prepend(header,tabs);this.show(id,active);
  }
  show(id,key) {
    const group=this.groups.get(id);if(!group?.panels.has(key))return;group.active=key;
    for(const [name,node] of group.buttons){node.setAttribute('aria-selected',String(name===key));node.tabIndex=name===key?0:-1;group.panels.get(name).hidden=name!==key;}
    if(id==='data' && key==='compendium')this.compendium.activate(this.connected);
  }
  showEvents(){
    this.layout?.setCollapsed('left',false);this.show('campaign','events');
    if(window.innerWidth<=900){document.body.classList.add('campaign-open');document.body.classList.remove('panels-open');this.campaignTrigger?.setAttribute('aria-expanded','true');}
  }
  resetSession({preserveDrafts=false}={}) {
    this.chatBusy=null;this.noteBusy=null;this.notesSignature='';
    this.partyReports?.resetSession();
    this.compendium?.resetSession();
    this.lightTools?.setView(null,this.board?.scope);this.lightTools?.setConnected(false);
    if(!preserveDrafts)this.notesRoom=null;
  }
  mountPartyReports(table){
    this.partyReports=new PartyReports({getView:this.getView,getScope:this.getScope,command:this.command,
      center:point=>this.board.center(point),notify:this.notify});table.append(this.partyReports.element);
  }
  destroy(){
    this.partyReports?.destroy();
    this.studio?.stop();
    this.compendium?.resetSession();
    if(this.refreshCompendium){
      window.removeEventListener('storage',this.refreshCompendium);
      window.removeEventListener('focus',this.refreshCompendium);
    }
  }
  mountSpatialControls(scene){
    const walls=el('details','inspector-section wall-controls');walls.setAttribute('data-dm','');this.wallsSection=walls;
    walls.append(el('summary','','Walls'));
    const label=el('label','field','Wall tool');this.wallMode=el('select');this.wallMode.id='wall-mode';
    const choices=[['','Select (locked)'],['line','Line'],['room','Room'],['polyline','Polyline'],['fill','Fill room from map'],
      ['edit','Edit'],['erase','Erase wall'],['gap','Cut opening'],['box','Cut rectangle'],['door','Cut door'],['place-door','Place door in gap']];
    for(const [value,title] of choices){const option=el('option','',title);option.value=value;this.wallMode.append(option);}label.append(this.wallMode);walls.append(label);
    this.wallMode.onchange=()=>{this.board.setWallMode(this.wallMode.value || null);};
    const edits=el('div','button-row');this.wallErase=button('Erase wall',()=>this.board.setWallMode('erase'));this.wallDoor=button('Cut door',()=>this.board.setWallMode('door'));edits.append(this.wallErase,this.wallDoor);walls.append(edits);
    const free=el('label','check-field');this.wallFree=el('input');this.wallFree.type='checkbox';this.wallFree.id='wall-free';free.append(this.wallFree,document.createTextNode('Free placement (or Alt)'));walls.append(free);
    this.wallFree.onchange=()=>{this.board.wallFree=this.wallFree.checked;};
    const actions=el('div','button-row');this.wallFinish=button('Finish',()=>this.board.wallResult(this.board.wallTools.finish()));this.wallCancel=button('Cancel',()=>this.board.setWallMode(null));
    actions.append(this.wallFinish,this.wallCancel);walls.append(actions);this.wallSelection=el('p','field-note');this.wallStatus=el('p','field-note');this.wallStatus.setAttribute('role','status');
    this.wallDelete=button('Delete selected edge',()=>this.board.wallResult(this.board.wallTools.deleteSelected()),'text-button danger');walls.append(this.wallSelection,this.wallDelete,this.wallStatus);scene.append(walls);
    walls.addEventListener('toggle',()=>{if(!walls.open)this.board.setWallMode(null);});
    this.board.onWallChange=state=>{this.renderWallControls(state);this.renderMapTools(state);};
    this.routeStrip=el('div','route-strip');this.routeStrip.hidden=true;this.routeStrip.setAttribute('aria-label','Planned route');
    this.routeStatus=el('span');this.routeStatus.setAttribute('role','status');this.routeMove=button('Move',()=>this.board.submitRoute(),'button primary');this.routeCancel=button('Cancel',()=>{this.board.cancelRoute();this.board.canvas.focus();});
    this.routeStrip.append(this.routeStatus,this.routeMove,this.routeCancel);this.board.canvas.parentElement.append(this.routeStrip);
    this.routeStrip.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();this.board.cancelRoute();this.board.canvas.focus();}});
    this.board.onRouteChange=state=>this.renderRouteControls(state);this.renderWallControls();this.renderRouteControls();
  }
  renderWallControls(state=this.board?.wallTools?.getState()){
    if(!this.wallsSection)return;const dm=this.getView()?.self.role==='dm',disabled=!dm || !this.connected || !!state?.pending;
    this.wallsSection.hidden=!dm;this.wallMode.value=state?.mode || '';this.wallMode.disabled=disabled;this.wallFree.disabled=disabled;
    for(const [node,mode] of [[this.wallErase,'erase'],[this.wallDoor,'door']]){node.disabled=disabled;node.setAttribute('aria-pressed',String(state?.mode===mode));}
    this.wallFinish.hidden=state?.mode!=='polyline';this.wallFinish.disabled=disabled || !state?.canFinish;this.wallCancel.disabled=disabled || !state?.mode;
    const wall=state?.selectedWall;this.wallSelection.textContent=wall?'Selected edge: '+wall.a.x+', '+wall.a.y+' → '+wall.b.x+', '+wall.b.y:'';
    this.wallDelete.hidden=!wall;this.wallDelete.disabled=disabled || state?.mode!=='edit';
    const hints={
      room:'Drag a rectangle. Overlapping rooms merge. Use Line for partitions or Cut rectangle for openings.',
      edit:'Select an edge, then drag an endpoint.',
      fill:'Click the floor to trace connected pixels. Adjust color tolerance to include more or less.',
      gap:'Click for a one-square opening or drag along a wall to cut a wider gap.',
      box:'Drag a rectangle to cut through walls. Alt allows free placement. Doors stay in place.',
      erase:'Click a wall or door to remove it. Removing a door leaves an opening.',
      door:'Tap a wall for a one-cell door or drag along it for a wider door. Click its icon to close or open.',
      'place-door':'Drag between the ends of an existing gap. Hold Alt for free placement.',
      polyline:'Click to add corners, then Finish.'
    };
    this.wallStatus.textContent=state?.pending?'Saving map…':state?.draft?.reason || hints[state?.mode] || 'Click a door icon on the map to open or close it. Use Place door in gap for older openings.';
  }
  renderRouteControls(state=this.board?.getRouteState?.()){
    if(!this.routeStrip)return;this.routeStrip.hidden=!state?.planning && !state?.pending;this.routeStatus.textContent=state?.pending?'Moving…':state?.label || 'Click the map to add waypoints.';
    this.routeMove.disabled=!this.connected || !state?.canSubmit;this.routeCancel.disabled=!!state?.pending;
  }
  mountMapTools(){
    const board=this.board;
    this.editStrip=el('div','map-edit-strip');this.editStrip.hidden=true;
    board.canvas.parentElement.parentElement.append(this.editStrip);
    const row=el('div','map-edit-row');
    this.quickWall=button('Snap to grid',()=>{
      this.wallFree.checked=!this.wallFree.checked;
      this.wallFree.onchange();this.renderMapTools();
    });
    this.quickWall.title='Toggle grid snapping or hold Alt while drawing';
    this.quickFinish=button('Finish line',()=>board.wallResult(board.wallTools.finish()));
    this.quickDelete=button('Delete edge',()=>board.wallResult(board.wallTools.deleteSelected()));
    const lamp=this.quickLamp=el('label','map-lamp-range','Click radius');
    const input=el('input');input.type='number';input.min='0.1';input.max='999999';input.step='any';input.value=String(board.lightRange);input.required=true;
    input.onchange=()=>{if(input.checkValidity())board.lightRange=input.valueAsNumber;else input.value=String(board.lightRange);};
    lamp.append(input,document.createTextNode('ft'));
    const done=()=>{board.tool='select';board.canvas.focus({preventScroll:true});};
    row.append(this.quickWall,this.quickFinish,this.quickDelete,lamp,button('Done',done,'button primary'));
    this.editHint=el('div','map-edit-hint');this.editStrip.append(row,this.editHint);
    this.studio=new WallStudio(board,this.editStrip,this.notify,()=>this.tools.hideMenu?.());
    this.editStrip.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();done();}});
    $('map-wall-tool').onclick=()=>board.wallTools.mode?done():board.setWallMode('line');
    board.onEditChange=()=>this.renderMapTools();
  }
  renderMapTools(wall=this.board?.wallTools?.getState()){
    if(!this.editStrip)return;
    const gm=this.getView()?.self.role==='dm' && this.connected,lighting=this.board.tool==='lights',mode=wall?.mode;
    const walls=$('map-wall-tool');walls.disabled=$('map-light-tool').disabled=!gm;
    walls.setAttribute('aria-pressed',String(!!mode));walls.classList.toggle('active',!!mode);
    this.editStrip.hidden=!gm || !(lighting || mode);
    const hint=this.studio?.render(wall);
    if(this.editStrip.hidden)return;
    this.quickWall.hidden=!mode || mode==='fill';this.quickWall.disabled=!!wall?.pending;
    this.quickWall.setAttribute('aria-pressed',String(!this.wallFree.checked));
    this.quickFinish.hidden=mode!=='polyline';this.quickFinish.disabled=!wall?.canFinish;
    this.quickDelete.hidden=mode!=='edit' || !wall?.selectedWall;this.quickDelete.disabled=!!wall?.pending;
    this.quickLamp.hidden=!lighting;
    this.editHint.textContent=hint || (lighting?'Click to place or drag for a custom radius. Click a pin to edit or drag it to move.':
      mode==='line'?'Drag between two points. Hold Alt for free placement.':
      this.wallStatus.textContent);
  }
  lightContext(){
    const view=this.getView(),scene=view?.scene,id=this.tools.getSelected(),token=scene?.tokens?.find(t=>t.id===id);
    return JSON.stringify([this.board?.scopeKey,view?.id,view?.self.id,id,scene?.mapAsset,scene?.width,scene?.height,
      scene?.gridSize,scene?.distancePerSquare,scene?.distanceUnit,scene?.spatialRevision,token?.grantedSenses,token?.senseTraits,
      token?.movementProfile?.traits?.creatureType,token?.mobility?.mode,token?.normalVision]);
  }
  updateLightControls(){
    if(!this.lightTools)return;
    this.lightTools.setView(this.getView(),this.board?.scope);this.lightTools.setConnected(this.connected);this.lightTools.selectToken(this.tools.getSelected());
    // The controller intentionally deduplicates copied control state. Geometry
    // still owns form coordinates even when empty-light state looks identical.
    if(this.lightRenderedContext!==this.lightContext())this.renderLightControls();
  }
  async lightAction(context,action){
    if(context!==this.lightContext() || !this.connected)return;
    try{return await action();}catch(error){if(context===this.lightContext())this.notify(error.message,true);}
  }
  mountLightControls(token,scene){
    this.tokenLights=el('details','inspector-section light-controls');this.tokenLights.id='token-light-controls';
    this.tokenLights.append(el('summary','','Lights & senses'));this.tokenLightRows=el('div');this.tokenLights.append(this.tokenLightRows);token.append(this.tokenLights);
    this.sceneLights=el('details','inspector-section light-controls');this.sceneLights.id='scene-light-controls';this.sceneLights.setAttribute('data-dm','');
    this.sceneLights.append(el('summary','','Scene lighting'));this.sceneLightRows=el('div');this.sceneLights.append(this.sceneLightRows);scene.append(this.sceneLights);
    this.lightTools=new LightTools({command:this.command,onChange:state=>this.renderLightControls(state)});
    this.board.onLightDrop=(id,fields)=>this.lightAction(this.lightContext(),()=>id?this.lightTools.updateLight(id,fields):this.lightTools.addLight(fields));
    this.board.onLightSelect=id=>{
      if(!this.connected || this.getView()?.self.role!=='dm' || this.lightRenderedContext!==this.lightContext())return;
      const form=[...this.sceneLightRows.querySelectorAll('.scene-light-form')].find(row=>row.dataset.lightId===id);
      if(!form)return;
      this.tools.revealReference?.();this.show('data','scene');this.sceneLights.open=true;
      if(window.innerWidth<=900){
        document.body.classList.remove('campaign-open');document.body.classList.add('panels-open');
        $('mobile-tools').setAttribute('aria-expanded','true');this.campaignTrigger?.setAttribute('aria-expanded','false');
      }
      form.scrollIntoView({block:'nearest'});
      const range=form.querySelector('input[name="range"]');range.focus({preventScroll:true});range.select();
    };
  }
  renderLightControls(state=this.lightTools.getState()){
    const disabled=!state.connected || state.pending,context=this.lightContext();
    const keepPrecise=this.lightRenderedContext===context && this.preciseLight?.open;
    this.lightRenderedContext=context;
    const number=(parent,title,value,{min=0,max=999999}={})=>{
      const label=el('label','field',title),input=el('input');input.type='number';input.min=min;input.max=max;input.step='any';input.value=value==null?'':String(value);input.required=true;
      input.setAttribute('aria-label',title);input.disabled=disabled;label.append(input);parent.append(label);return input;
    };
    const owned=[];
    const view=this.getView(),selected=view?.scene.tokens?.find(row=>row.id===this.tools.getSelected());
    if(!state.selectedToken && !(state.canManageScene && selected))owned.push(el('p','field-note','Select a token you can edit to manage its lights and senses.'));
    if(selected && (state.selectedToken || state.canManageScene)){
      if(selected.normalVision===false)owned.push(el('p','field-note','No ordinary sight. Other senses still apply.'));
      for(const [kind,feet] of Object.entries(selected.grantedSenses || {})){
        const row=el('div','spatial-source-row');row.append(el('span','',senseLabels[kind]+' · '+feet+' ft · GM'));
        if(state.canManageScene){
          const remove=button('Remove',()=>{
            const grants={...selected.grantedSenses};delete grants[kind];
            return this.lightAction(context,()=>this.command({type:'token.update',id:selected.id,grantedSenses:grants}));
          },'text-button');
          remove.disabled=disabled;remove.setAttribute('aria-label','Remove '+senseLabels[kind]);row.append(remove);
        }
        owned.push(row);
      }
    }
    for(const row of state.automaticSenses)owned.push(el('p','field-note',(senseLabels[row.kind] || row.label)+' · '+row.range.feet+' ft'));
    for(const row of state.capabilities){
      const line=el('div','spatial-source-row'),label=el('span','',row.label+' · '+(senseLabels[row.kind] || row.kind)+' · '+row.range.feet+' ft');line.append(label);
      if(row.canToggle){
        const action=row.torch?(row.active?'Extinguish':'Light'):(row.active?'Deactivate':'Activate');
        const toggle=button(action,()=>this.lightAction(context,()=>this.lightTools.activate(row.activationId,!row.active)));
        toggle.dataset.spatialSource=row.activationId;toggle.setAttribute('aria-label',action+' '+row.label);toggle.disabled=disabled;line.append(toggle);}
      else line.append(el('small','field-note','Automatic'));
      owned.push(line);
    }
    if(state.capabilities.some(row=>row.torch))owned.push(el('p','field-note','Equipping a torch lights it. Track 10 minutes of burn time and subtract 1 minute per attack.'));
    for(const row of state.unresolved){
      const section=el('div','spatial-source-row');section.append(el('p','field-note',row.label+' · '+(row.canSetRange?'Enter the range agreed at the table.':'This source needs a table ruling before it can affect vision.')));
      if(row.canSetRange){
        const form=el('form','spatial-range-form'),input=number(form,'Range for '+row.label+' (ft)',row.currentRange);
        const actions=el('div','button-row'),save=el('button','button secondary','Set range');save.type='submit';save.disabled=disabled;
        const clear=button('Clear range',()=>this.lightAction(context,()=>this.lightTools.setRange(row.activationId,null)),'text-button');clear.disabled=disabled || row.currentRange===null;
        actions.append(save,clear);form.append(actions);section.append(form);
        form.onsubmit=event=>{event.preventDefault();if(!input.reportValidity() || input.value.trim()==='')return;return this.lightAction(context,()=>this.lightTools.setRange(row.activationId,Number(input.value)));};
      }owned.push(section);
    }
    if(state.selectedToken && !owned.length)owned.push(el('p','field-note','No declared light or special-sense sources. Link a character or creature with eligible sources.'));
    if(state.canManageScene && selected){
      const edit=fields=>this.lightAction(context,()=>this.command({type:'token.update',id:selected.id,...fields}));
      const settings=el('details','sense-settings');settings.id='sense-settings';
      settings.open=!!this.senseSettings?.open && this.senseOwner===this.board.scopeKey+selected.id;
      this.senseOwner=this.board.scopeKey+selected.id;this.senseSettings=settings;
      settings.append(el('summary','','GM senses & target traits'),el('p','field-note','Add a temporary or custom sense. The longest range for each sense applies.'));
      const form=el('form','sense-form'),select=el('select');select.id='grant-sense';select.setAttribute('aria-label','Sense');select.disabled=disabled;
      for(const [kind,title] of Object.entries(senseLabels)){
        const option=el('option','',title);option.value=kind;select.append(option);
      }
      form.append(select);
      const feet=number(form,'Range (ft)',null,{min:.01});feet.id='grant-feet';
      const submit=el('button','button secondary','Add sense');submit.type='submit';submit.disabled=disabled;form.append(submit);
      form.onsubmit=event=>{
        event.preventDefault();if(!feet.reportValidity() || !feet.value.trim())return;
        return edit({grantedSenses:{...selected.grantedSenses,[select.value]:Number(feet.value)}});
      };
      settings.append(form,el('p','field-note','What can other creatures detect about this token?'));
      const targets=el('div','target-traits'),traits=targetTraits(selected);
      for(const [kind,title] of Object.entries(traitLabels)){
        const label=el('label','check-field'),input=el('input');input.type='checkbox';input.id='trait-'+kind;
        input.checked=traits[kind];input.disabled=disabled;
        input.onchange=()=>edit({senseTraits:{...selected.senseTraits,[kind]:input.checked}});
        label.append(input,el('span','',title));targets.append(label);
      }
      settings.append(targets);
      if(selected.senseTraits && Object.keys(selected.senseTraits).length){
        const reset=button('Restore trait defaults',()=>edit({senseTraits:{}}),'text-button');reset.disabled=disabled;settings.append(reset);
      }
      owned.push(settings);
    }else this.senseSettings=null;
    this.tokenLightRows.replaceChildren(...owned);this.sceneLights.hidden=!state.canManageScene;
    if(!state.canManageScene){this.sceneLightRows.replaceChildren();return;}
    const ambientLabel=el('label','field','Ambient light'),ambient=el('select');ambient.id='light-ambient';ambient.disabled=disabled;
    for(const [value,title] of [['daylight','Daylight'],['dim','Dim light'],['darkness','Darkness'],['magical','Magical darkness']]){const option=el('option','',title);option.value=value;ambient.append(option);}ambient.value=state.ambient;
    ambient.onchange=()=>{const value=ambient.value;return this.lightAction(context,()=>this.lightTools.setAmbient(value));};ambientLabel.append(ambient);
    const forms=state.lights.map((light,index)=>{
      const form=el('form','scene-light-form');form.dataset.lightId=light.id;form.append(el('h4','','Scene light '+(index+1)));
      const precision=el('details','precise-coordinates'),position=el('div','field-row');
      precision.append(el('summary','','Exact position'),position);form.append(precision);
      const x=number(position,'Light '+(index+1)+' X (px)',light.x,{max:this.getView().scene.width-1}),y=number(position,'Light '+(index+1)+' Y (px)',light.y,{max:this.getView().scene.height-1}),range=number(form,'Light '+(index+1)+' range (ft)',light.range,{min:.000001});
      range.name='range';
      const save=el('button','button secondary','Update light');save.type='submit';save.disabled=disabled;
      const remove=button('Delete light',()=>this.lightAction(context,()=>this.lightTools.deleteLight(light.id)),'text-button danger');remove.disabled=disabled;form.append(save,remove);
      form.onsubmit=event=>{event.preventDefault();if(![x,y,range].every(input=>input.reportValidity() && input.value.trim()!==''))return;return this.lightAction(context,()=>this.lightTools.updateLight(light.id,{x:Number(x.value),y:Number(y.value),range:Number(range.value)}));};return form;
    });
    const add=el('form','scene-light-form');add.id='add-light-form';add.append(el('h4','','Place a scene light'));
    const position=el('div','field-row');add.append(position);const scene=this.getView().scene;
    const x=number(position,'New light X (px)',Math.floor(scene.width/2),{max:scene.width-1}),y=number(position,'New light Y (px)',Math.floor(scene.height/2),{max:scene.height-1}),range=number(add,'New light range (ft)',null,{min:.000001});
    const submit=el('button','button secondary','Place light');submit.type='submit';submit.disabled=disabled;add.append(submit);
    add.onsubmit=event=>{event.preventDefault();if(![x,y,range].every(input=>input.reportValidity() && input.value.trim()!==''))return;return this.lightAction(context,()=>this.lightTools.addLight({x:Number(x.value),y:Number(y.value),range:Number(range.value)}));};
    const precise=el('details','precise-coordinates');precise.id='light-precise';
    precise.open=!!keepPrecise;this.preciseLight=precise;
    precise.append(el('summary','','Place by coordinates'),add);
    const place=button('Place on map',()=>{
      if(context!==this.lightContext() || !this.connected)return;
      this.board.tool='lights';document.body.classList.remove('panels-open');
      $('mobile-tools').setAttribute('aria-expanded','false');this.board.canvas.focus({preventScroll:true});
    },'button primary full');place.disabled=disabled;
    const tip={daylight:'Normal sight reaches the map edge unless blocked by walls or square fog.',dim:'Dim terrain stays visible. Low-light vision or a light restores brightness.',darkness:'Lights restore colour. Darkvision shows unlit terrain in grey.',magical:'Ordinary light and darkvision cannot pierce magical darkness. Use darksight, truesight or sonar.'};
    this.sceneLightRows.replaceChildren(ambientLabel,el('p','field-note',tip[state.ambient]+' Walls block light and sight.'),
      place,el('p','field-note','Click for a light or drag to choose its radius. Click a pin to edit or delete the light. Drag a pin to move it.'),precise,...forms);
  }
  mountChat(log) {
    const form=el('form','chat-form'),label=el('label','field','Message the table'),input=el('textarea');
    input.id='chat-message';input.rows=2;input.maxLength=1000;input.placeholder='Write a message…';label.htmlFor=input.id;label.append(input);
    log.querySelector('h3').textContent='Dice & messages';
    this.chatSend=el('button','button primary','Send');this.chatSend.type='submit';form.append(label,this.chatSend);log.insertBefore(form,$('game-log'));
    this.chatInput=input;form.onsubmit=async event=>{
      event.preventDefault();if(!input.value.trim() || !this.connected || this.chatBusy)return;
      const request={},room=this.getView()?.id,text=input.value;this.chatBusy=request;this.chatSend.disabled=true;
      try{if(await this.command({type:'chat.send',text}) && this.chatBusy===request && this.getView()?.id===room && input.value===text)input.value='';}
      finally{if(this.chatBusy===request){this.chatBusy=null;this.chatSend.disabled=!this.connected;}}
    };
  }
  mountNotes() {
    const section=el('section','campaign-notes');section.append(el('h3','','Campaign notes'),el('p','slate-note','The GM can share handouts and keep private drafts.'));
    this.notesList=el('div','campaign-note-list');this.notesList.id='campaign-note-list';section.append(this.notesList);
    this.noteEditor=el('form','note-editor');this.noteEditor.id='note-editor';
    this.noteEditor.append(el('h3','','Write a note'));
    const input=(title,id,textarea=false)=>{
      const label=el('label','field',title),node=el(textarea?'textarea':'input');node.id=id;
      if(textarea){node.rows=7;node.maxLength=8000;}else node.maxLength=80;label.append(node);this.noteEditor.append(label);return node;
    };
    this.noteTitle=input('Title','note-title');this.noteText=input('Note','note-text',true);
    const share=el('label','check-field');this.noteShare=el('input');this.noteShare.type='checkbox';this.noteShare.id='note-shared';
    share.append(this.noteShare,document.createTextNode('Share with players'));this.noteEditor.append(share);
    const actions=el('div','button-row');this.noteSave=el('button','button primary','Save note');this.noteSave.type='submit';
    actions.append(this.noteSave,button('New note',()=>this.editNote(null)));this.noteEditor.append(actions);section.append(this.noteEditor);
    this.noteEditor.onsubmit=async event=>{
      event.preventDefault();if(!this.connected || this.noteBusy)return;
      const request={},room=this.getView()?.id;this.noteBusy=request;this.render(this.connected);
      try{
        const next=await this.command({type:'note.save',...(this.editingNote?{id:this.editingNote}:{}),title:this.noteTitle.value,text:this.noteText.value,shared:this.noteShare.checked});
        if(next && this.noteBusy===request && this.getView()?.id===room)this.editNote(null);
      }finally{if(this.noteBusy===request){this.noteBusy=null;this.render(this.connected);}}
    };
    return section;
  }
  editNote(note) {
    this.editingNote=note?.id || null;this.noteTitle.value=note?.title || '';this.noteText.value=note?.text || '';this.noteShare.checked=!!note?.shared;
  }
  async place(source,point=null) {
    const revision=source.revision ?? this.compendium?.revision;
    const current=()=>this.connected && (!this.compendium || this.compendium.current(revision));
    if(!current())return;
    try{
      const view=this.getView(),scene=view.scene,position=point || {x:(this.board.width/2-this.board.camera.x)/this.board.camera.z,y:(this.board.height/2-this.board.camera.y)/this.board.camera.z};
      if(source.kind==='token'){
        const token=scene.tokens.find(token=>token.id===source.id);
        if(!token || (view.self.role!=='dm' && token.ownerId!==view.self.id))throw new Error('This token is no longer available to you.');
        if(view.self.role!=='dm' && token.travelState?.turnLocked)throw new Error('Wait for this token’s initiative turn.');
        if(view.self.role!=='dm' && token.conditionState?.blocked)throw new Error('Cannot move: '+token.conditionState.reason+'.');
        const {x,y}=snapToken(scene,token,position);
        const dm=view.self.role==='dm',force=dm && this.board?.forceMovement;
        let destination={x,y};
        if(!force && (scene.walls?.length || scene.doors?.some(door=>!door.open) || scene.fog?.enabled || ['darkness','magical'].includes(scene.ambient))){
          const start={x:token.x,y:token.y,z:token.mobility?.z || 0};
          const points=planRoute({scene,token,points:[start,{x,y,z:start.z}],dm,footprint:tokenRadius(scene,token),wallPassage:token.conditions?.some(row=>row.id==='ethereal')});
          destination={points,expectedStart:start,expectedSpatialRevision:scene.spatialRevision};
        }
        const moved=await this.command({type:'token.move',id:source.id,...destination,...(force?{force:true}:{})});
        if(moved && current())this.selectToken(source.id);
        return;
      }
      if(view.self.role!=='dm')throw new Error('The GM places compendium templates.');
      const entity=source.kind==='entity' || source.kind==='campaign',monster=entity || source.kind==='monster';
      let stats,name;
      if(monster){
        const entry=entity?this.compendium.entityEntry(source):(await this.tools.sources.monsters()).find(entry=>monsterId(entry)===source.id);
        if(!current())return;
        if(!entry)throw new Error('This monster is no longer in the compendium.');
        if(monsterHP(entry.details.hp))stats=monsterStats(entry);
        else{
          const input=prompt(entry.name+' HP: '+(entry.details.hp || 'unknown')+'\nEnter maximum HP for this encounter:','');
          if(input===null)return;
          const hp=Number(input);if(!Number.isInteger(hp) || hp<1 || hp>999999)throw new Error('Enter maximum HP as a whole number from 1 to 999999.');
          stats=monsterStats({...entry,details:{...entry.details,hp}});stats.statblock.encounterOverrides=['maxHp'];
        }
        // A saved entity is a combat snapshot. Keep its browser key and recipe
        // out of the room and never let later edits replace encounter stats.
        if(entity)stats.statblock.sourceId='';
        name=entry.name;
      }else if(source.kind==='character'){
        const references=await loadReferences();if(!current())return;
        const entry=this.tools.sources.characters().find(entry=>entry.id===source.id);
        if(!entry)throw new Error('This saved character is no longer available.');
        const normalized=references.rules.reconcile(entry);stats=characterStats(normalized,references.rules.derive(normalized),references.catalog,references.rules.metadata);name=entry.name;
      }else throw new Error('Choose a character or monster from the compendium.');
      if(!current())return;
      const {x,y}=snapToken(scene,stats,position);
      const id=crypto.randomUUID(),next=await this.command({type:'token.add',token:{...stats,id,name,x,y,kind:monster?'monster':'hero',color:monster?'#a35450':'#337c89'}});
      if(!next || !current())return;
      this.selectToken(id);
      if(entity){this.notify(name+' placed as an independent copy.');return;}
      await this.tools.sources.link(id,source.kind,source.id);
      if(!current())return;
      this.tools.render();this.notify(name+' placed and linked.');
    }catch(error){if(current())this.notify(error.message,true);}
  }
  render(connected) {
    this.maps?.render(this.getView(),connected);
    const view=this.getView();this.connected=connected;if(!view){this.compendium?.resetSession();this.partyReports?.render(false);this.lightTools?.setView(null,this.board?.scope);this.lightTools?.setConnected(false);return;}
    const scope=JSON.stringify([view.id,view.self.id,view.scene.mapAsset]);
    if(this.compendium?.session && !this.compendium.current(this.compendium.revision))this.compendium.resetSession();
    if(this.notesRoom!==scope){this.resetSession();this.notesRoom=scope;this.editNote(null);this.chatInput.value='';}
    this.partyReports?.render(connected);
    this.updateLightControls();
    const dm=view.self.role==='dm';this.chatInput.disabled=!connected;this.chatSend.disabled=!connected || !!this.chatBusy;
    this.renderWallControls();this.renderRouteControls();this.renderMapTools();
    this.noteEditor.hidden=!dm;this.noteSave.disabled=!connected || !!this.noteBusy;
    for(const node of this.noteEditor.querySelectorAll('input,textarea,button'))node.disabled=!connected || !!this.noteBusy;
    const signature=JSON.stringify([dm,connected,this.noteBusy,view.scene.notes]);
    if(signature!==this.notesSignature){
      this.notesSignature=signature;this.notesList.replaceChildren(...(view.scene.notes || []).map(note=>{
        const article=el('article','campaign-note'),heading=el('div','campaign-note-heading');
        heading.append(el('h4','',note.title),el('span','',note.shared?'Shared':'Private draft'));article.append(heading,el('p','campaign-note-text',note.text));
        if(dm){
          const actions=el('div','button-row'),edit=button('Edit',()=>this.editNote(note)),remove=button('Remove',()=>this.command({type:'note.delete',id:note.id}),'text-button danger');
          edit.disabled=remove.disabled=!connected || !!this.noteBusy;actions.append(edit,remove);article.append(actions);
        }return article;
      }));
      if(!this.notesList.childElementCount)this.notesList.append(el('p','slate-note',dm?'No notes yet. Write a private draft or share one with the party.':'The GM has not shared any notes.'));
    }
    if(!dm && this.groups.get('data').active==='scene')this.show('data','token');
    if(this.groups.get('data').active==='compendium' || (!connected && this.compendium?.campaign?.pending))this.compendium.render(this.connected);
    this.adventure.render(connected);
  }
}
