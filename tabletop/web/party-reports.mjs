const kinds=['interest','creature','trap','danger'];
const names={interest:'Interest',creature:'Creature',trap:'Trap',danger:'Danger'};
const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
const button=(text,action,className='button secondary')=>{const node=el('button',className,text);node.type='button';node.onclick=action;return node;};
const identifier=value=>typeof value==='string' && value.length>0;
const markerCopy=marker=>({id:marker.id,authorId:marker.authorId,x:marker.x,y:marker.y,kind:marker.kind,label:marker.label});

/** Static reported locations. Only later authoritative renders replace saved markers. */
export class PartyReports {
  constructor({getView,getScope,command,center,notify}){
    Object.assign(this,{getView,getScope,command,center,notify});
    this.connected=false;this.destroyed=false;this.context=null;this.epoch=0;this.selected=null;this.editor=null;this.pending=null;this.focusRequest=null;this.closeOwners=[];
    this.element=el('section','party-markers');this.element.id='party-markers';
    const heading=el('div','slate-heading');this.count=el('span','section-count','0');this.count.id='party-marker-count';
    heading.append(el('h3','','Party markers'),this.count);this.list=el('div','party-marker-list');this.list.id='party-marker-list';this.element.append(heading,this.list);
    this.mountEditor();
  }
  mountEditor(){
    this.dialog=el('dialog');this.dialog.id='party-marker-dialog';this.dialog.setAttribute('aria-labelledby','party-marker-dialog-title');
    const heading=el('div','dialog-heading');this.title=el('h2');this.title.id='party-marker-dialog-title';
    const close=button('Close',()=>this.closeEditor(),'text-button');close.id='party-marker-close';heading.append(this.title,close);
    const body=el('div','dialog-body');this.form=el('form');this.form.id='party-marker-form';
    const kindField=el('label','field','Kind');this.kind=el('select');this.kind.id='party-marker-kind';
    for(const kind of kinds){const option=el('option','',names[kind]);option.value=kind;this.kind.append(option);}kindField.append(this.kind);
    const labelField=el('label','field','Label');this.label=el('input');this.label.id='party-marker-label';this.label.type='text';this.label.maxLength=120;labelField.append(this.label);
    const actions=el('div','dialog-actions');this.cancel=button('Cancel',()=>this.closeEditor());this.cancel.id='party-marker-cancel';
    this.save=el('button','button','Save marker');this.save.id='party-marker-save';this.save.type='submit';actions.append(this.cancel,this.save);
    this.form.append(kindField,labelField,actions);this.form.onsubmit=event=>{event.preventDefault();return this.submit();};body.append(this.form);this.dialog.append(heading,body);document.body.append(this.dialog);
    this.cancelListener=event=>{if(event.defaultPrevented)return;event.preventDefault();this.closeEditor();};
    this.closeListener=()=>{
      const owner=this.closeOwners.shift();
      if(owner){if(this.editor===owner)this.editor=null;if(!this.editor && !this.dialog.open)this.restoreFocus(owner);return;}
      if(!this.dialog.open)this.closeEditor();
    };
    this.dialog.addEventListener('cancel',this.cancelListener);this.dialog.addEventListener('close',this.closeListener);
    this.unbind=globalThis.PopupDismissal?.bind(this.dialog,{dismiss:()=>this.closeEditor()});
  }
  contextKey(){
    const view=this.getView(),scene=view?.scene,scope=this.getScope();
    if(!identifier(view?.id) || !identifier(view?.self?.id) || !scene)return null;
    return JSON.stringify([scope?.server,scope?.generation,view.id,view.self.id,view.self.role,
      scene.mapAsset,scene.width,scene.height,scene.gridSize,scene.distancePerSquare,scene.distanceUnit]);
  }
  markers(){
    const tags=this.getView()?.scene?.tags;
    return (Array.isArray(tags)?tags:[]).filter(marker=>identifier(marker?.id) && identifier(marker?.authorId) && kinds.includes(marker.kind)
      && typeof marker.label==='string' && marker.label.length<=120 && this.validPoint({x:marker.x,y:marker.y})).slice(0,64);
  }
  marker(id){return this.markers().find(marker=>marker.id===id);}
  canEdit(marker){const actor=this.getView()?.self;return !!marker && !!actor && (actor.role==='dm' || marker.authorId===actor.id);}
  validPoint(point){
    const scene=this.getView()?.scene;
    return !!point && typeof point==='object' && !Array.isArray(point) && [Object.prototype,null].includes(Object.getPrototypeOf(point))
      && Reflect.ownKeys(point).length===2 && Object.hasOwn(point,'x') && Object.hasOwn(point,'y')
      && Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(scene?.width) && Number.isFinite(scene?.height)
      && point.x>=0 && point.x<=scene.width-1 && point.y>=0 && point.y<=scene.height-1;
  }
  sync(){
    if(this.destroyed)return false;
    const context=this.contextKey();
    if(context!==this.context){this.context=context;this.invalidate();}
    if(this.selected && !this.marker(this.selected))this.selected=null;
    if(this.editor?.targetId && !this.canEdit(this.marker(this.editor.targetId)))this.closeEditor();
    if(this.pending?.targetId && !this.canEdit(this.marker(this.pending.targetId)))this.pending=null;
    return context!==null;
  }
  validCapture(context,epoch){return this.sync() && context===this.context && epoch===this.epoch;}
  render(connected){
    if(this.destroyed)return;
    this.sync();
    const next=connected===true;if(next!==this.connected){this.connected=next;this.pending=null;this.focusRequest=null;}
    this.renderRows();this.renderEditor();
  }
  renderRows(){
    if(this.destroyed)return;
    const markers=this.markers(),context=this.context,epoch=this.epoch;
    const signature=JSON.stringify([context,epoch,this.connected,!!this.pending,markers]);
    if(signature===this.rowsSignature){
      for(const jump of this.list.querySelectorAll('.party-marker-jump'))jump.setAttribute('aria-pressed',String(jump.getAttribute('data-marker-id')===this.selected));
      return;
    }
    this.rowsSignature=signature;this.count.textContent=String(markers.length);
    this.list.replaceChildren(...markers.map(marker=>{
      const row=el('div','party-marker-row');row.setAttribute('data-marker-id',marker.id);
      const jump=button(marker.label || names[marker.kind],()=>{if(this.validCapture(context,epoch))this.select(marker.id);},'button subtle party-marker-jump');
      jump.setAttribute('data-marker-id',marker.id);jump.setAttribute('aria-label','Jump to '+(marker.label || names[marker.kind]));
      jump.setAttribute('aria-pressed',String(this.selected===marker.id));row.append(el('span','access-label',names[marker.kind]),jump);
      if(this.canEdit(marker)){
        const edit=button('Edit',()=>{if(this.validCapture(context,epoch))this.openEdit(marker.id);},'button secondary party-marker-edit');
        const remove=button('Remove',()=>{if(this.validCapture(context,epoch))return this.remove(marker.id);},'button secondary party-marker-remove');
        for(const node of [edit,remove]){node.setAttribute('data-marker-id',marker.id);node.disabled=!this.connected || !!this.pending;}row.append(edit,remove);
      }
      return row;
    }));
    if(!markers.length)this.list.append(el('p','muted','No party markers.'));
  }
  renderEditor(){if(!this.destroyed){this.save.disabled=!this.connected || !this.editor || !!this.pending;this.kind.disabled=!!this.pending;this.label.disabled=!!this.pending;}}
  select(id){
    if(!this.sync())return;
    const marker=id===null?null:this.marker(id);this.selected=marker?.id || null;this.renderRows();
    if(marker)this.center({x:marker.x,y:marker.y});
  }
  getSelected(){
    if(!this.sync())return null;
    const marker=this.marker(this.selected);return marker?{marker:markerCopy(marker),canEdit:this.canEdit(marker)}:null;
  }
  openAdd(point){
    if(!this.sync() || !this.connected || this.pending || !this.validPoint(point))return false;
    return this.openEditor({point:{x:point.x,y:point.y},targetId:null,kind:'interest',label:''});
  }
  openEdit(id,{point}={}){
    if(!this.sync() || !this.connected || this.pending)return false;
    const marker=this.marker(id);if(!this.canEdit(marker) || point!==undefined && !this.validPoint(point))return false;
    return this.openEditor({point:point===undefined?null:{x:point.x,y:point.y},targetId:id,kind:marker.kind,label:marker.label});
  }
  openEditor(fields){
    this.closeEditor();
    this.editor={...fields,context:this.context,epoch:this.epoch,returnFocus:document.activeElement};
    this.title.textContent=fields.targetId?'Edit party marker':'Add party marker';this.kind.value=fields.kind;this.label.value=fields.label;
    this.renderEditor();this.dialog.showModal();this.label.focus();return true;
  }
  visible(node){
    if(!node || node===document.body || !node.isConnected || node.disabled)return false;
    for(let ancestor=node;ancestor;ancestor=ancestor.parentElement)if(ancestor.hidden || ancestor.localName==='dialog' && !ancestor.open)return false;
    return typeof node.getClientRects!=='function' || node.getClientRects().length>0;
  }
  restoreFocus(editor){
    if(this.destroyed || this.editor || this.dialog.open)return;
    if(this.visible(document.activeElement))return;
    const target=this.visible(editor?.returnFocus)?editor.returnFocus:document.getElementById('map-canvas');
    if(this.visible(target))target.focus();
  }
  closeEditor(){
    const editor=this.editor;this.editor=null;if(this.pending?.editor===editor)this.pending=null;
    if(this.dialog.open){this.closeOwners.push(editor || {});this.dialog.close();}
    if(editor)this.restoreFocus(editor);this.renderEditor();this.renderRows();
  }
  async submit(){
    if(!this.sync() || !this.connected || this.pending || !this.editor)return null;
    const editor=this.editor,kind=this.kind.value,label=this.label.value;
    if(!kinds.includes(kind) || typeof label!=='string' || label.length>120 || editor.point && !this.validPoint(editor.point)){
      this.notify('Use a valid marker kind, map point and label up to 120 characters.',true);return null;
    }
    if(editor.targetId && !this.canEdit(this.marker(editor.targetId)))return null;
    const payload={type:editor.targetId?'tag.update':'tag.add',...(editor.targetId?{id:editor.targetId}:{}),kind,label,...(editor.point || {})};
    return this.send(payload,editor);
  }
  async remove(id){
    if(!this.sync() || !this.connected || this.pending || !this.canEdit(this.marker(id)))return null;
    return this.send({type:'tag.delete',id},null);
  }
  async send(payload,editor){
    const active=document.activeElement,returnFocus=payload.type==='tag.delete' && typeof active?.className==='string' && active.className.split(/\s+/).includes('party-marker-remove') && active.getAttribute('data-marker-id')===payload.id?active:null;
    const request={context:this.context,epoch:this.epoch,editor,targetId:payload.id || null,returnFocus};this.pending=request;this.focusRequest=request;this.renderRows();this.renderEditor();
    const current=()=>this.validCapture(request.context,request.epoch) && this.pending===request && (!editor || this.editor===editor);
    try{
      const result=await this.command(payload);if(!current())return null;
      if(result && editor)this.closeEditor();return result || null;
    }catch(error){if(current())this.notify(error?.message || 'The party marker could not be saved.',true);return null;}
    finally{
      if(this.pending===request){this.pending=null;this.renderRows();this.renderEditor();}
      if(this.focusRequest===request){this.focusRequest=null;this.restoreActionFocus(request);}
    }
  }
  restoreActionFocus(request){
    if(!request.returnFocus || !this.validCapture(request.context,request.epoch) || !this.connected || this.editor || this.dialog.open)return;
    if(document.activeElement!==document.body && this.visible(document.activeElement))return;
    const jumps=[...this.list.querySelectorAll('.party-marker-jump')],target=jumps.find(node=>node.getAttribute('data-marker-id')===request.targetId && this.visible(node)) || jumps.find(node=>this.visible(node)) || document.getElementById('map-canvas');
    if(this.visible(target))target.focus();
  }
  invalidate(){this.epoch++;this.pending=null;this.focusRequest=null;this.selected=null;this.closeEditor();}
  resetSession(){if(!this.destroyed)this.invalidate();}
  destroy(){
    if(this.destroyed)return;
    this.invalidate();this.destroyed=true;this.unbind?.();this.dialog.removeEventListener('cancel',this.cancelListener);this.dialog.removeEventListener('close',this.closeListener);
    this.closeOwners=[];this.dialog.remove();this.element.remove();
  }
}
