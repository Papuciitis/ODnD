import {GameClient} from './client.mjs';
import {MapBoard} from './board.mjs';

const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
let serial=0;

export class SavedTablePreview {
  constructor(record,trigger,onOpen) {
    Object.assign(this,{record,trigger});this.generation=0;
    this.element=el('section','saved-table-preview');this.element.hidden=true;this.element.id='saved-table-preview-'+(++serial);
    this.element.setAttribute('aria-label','Scene preview: '+(record.name || 'Saved table'));
    trigger.setAttribute('aria-controls',this.element.id);trigger.setAttribute('aria-expanded','false');
    this.status=el('p','saved-preview-status');this.status.setAttribute('role','status');
    this.canvas=el('canvas','saved-preview-canvas');this.canvas.hidden=true;this.canvas.setAttribute('role','img');
    this.caption=el('div','saved-preview-caption');
    this.open=el('button','button primary','Open table');this.open.type='button';this.open.onclick=onOpen;
    this.element.append(this.status,this.canvas,this.caption,this.open);
  }
  async show() {
    this.hide();const generation=this.generation;
    this.element.hidden=false;this.trigger.setAttribute('aria-expanded','true');
    this.status.hidden=false;this.status.textContent='Loading scene…';this.caption.replaceChildren();
    const current=()=>this.generation===generation && !this.element.hidden;
    try {
      const client=new GameClient({});client.setServer(this.record.server);
      const view=await client.request(`/api/rooms/${this.record.id}/view`,{key:this.record.key});
      if(!current())return;
      const {scene}=view,tokens=scene.tokens,active=tokens.find(token=>token.id===scene.combat.activeId);
      const turn=scene.combat.active?'Round '+scene.combat.round+(active?' · '+active.name+'’s turn':''):'Exploring';
      this.caption.append(el('strong','',scene.name),el('span','',tokens.length+' '+(tokens.length===1?'token':'tokens')+' · '+turn));
      const saved=new Date(view.savedAt);
      if(Number.isFinite(saved.getTime()))this.caption.append(el('small','','Saved '+saved.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})));
      this.canvas.setAttribute('aria-label',scene.name+'. '+turn+'. Visible tokens: '+(tokens.map(token=>token.name).join(', ') || 'none')+'.');
      let url=new URL('./watchtower.svg',import.meta.url).href;
      if(scene.mapAsset!=='sample') {
        const response=await client.request(`/api/rooms/${this.record.id}/assets/${scene.mapAsset}`,{key:this.record.key,raw:true});
        const blob=await response.blob();if(!current())return;
        url=URL.createObjectURL(blob);this.mapUrl=url;
      }
      const image=new Image();
      await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('The map image could not be loaded.'));image.src=url;});
      if(!current())return;
      this.canvas.hidden=false;
      this.board=new MapBoard(this.canvas,{interactive:false});this.board.image=image;
      this.board.setScope({server:this.record.server,room:view.id,actor:view.self.id,generation});
      const resize=()=>{if(!current())return;this.board.resize();this.board.fit();};
      this.board.resize();this.board.setView(view);this.board.fit();
      this.observer=new ResizeObserver(resize);this.observer.observe(this.canvas);
      this.status.hidden=true;
    } catch(error) {
      if(current())this.status.textContent='Preview unavailable. '+error.message;
    }
  }
  hide() {
    this.generation++;this.element.hidden=true;this.trigger.setAttribute('aria-expanded','false');
    this.observer?.disconnect();this.observer=null;this.board?.destroy();this.board=null;
    if(this.mapUrl)URL.revokeObjectURL(this.mapUrl);this.mapUrl=null;
    this.canvas.hidden=true;this.canvas.width=1;this.canvas.height=1;
  }
  destroy() {this.hide();this.element.remove();}
}
