// Lobby preferences are private to the browser. Only an explicit GM save
// publishes a cover for the table. The playable scene is never an art source.
const key='vara.tabletop.artwork.v1';
const original={image:null,kicker:'',title:'The old watchtower',position:25};
const $=id=>document.getElementById(id);
const source=card=>card.image || 'watchfire.svg';

function preference(){
  try{
    const card=JSON.parse(localStorage.getItem(key));
    if(card && typeof card.title==='string' && card.title.length<=80 &&
       typeof card.kicker==='string' && card.kicker.length<=40 &&
       Number.isInteger(card.position) && card.position>=0 && card.position<=100 &&
       (card.image===null || (typeof card.image==='string' && /^data:image\/(jpeg|webp|png);base64,/.test(card.image))))return card;
  }catch{ /* Browsing without storage still works. */ }
  return original;
}

async function resized(file){
  if(!['image/png','image/webp','image/jpeg'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP image.');
  if(file.size>25000000)throw Error('Choose an image smaller than 25 MB.');
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement('canvas');
  try{
    const scale=Math.min(1,1440/bitmap.width,1200/bitmap.height);
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  }finally{bitmap.close();}
  for(const quality of [.88,.73,.55,.4]){
    const image=canvas.toDataURL('image/webp',quality);
    if(image.length<=850000 && image.startsWith('data:image/'))return image;
  }
  throw Error('Try a smaller or less detailed picture.');
}

function dataURL(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function renderCard(prefix,card){
  const img=$(prefix+'-art');
  img.src=source(card);
  img.alt=card.image?'':'A pennant flies above the tower overlooking a moonlit mountain lake.';
  $(prefix+'-kicker').textContent=card.kicker;
  $(prefix+'-caption').textContent=card.title;
}

function banner(img,card){
  img.src=source(card);
  img.style.setProperty('--banner-position',card.position+'%');
}

export class Artwork {
  constructor(client,publish,notify){
    this.client=client;
    this.publish=publish;
    this.notify=notify;
    this.local=preference();
    this.dialog=$('art-editor');
    this.form=$('art-form');
    globalThis.PopupDismissal?.bind(this.dialog);
    $('edit-lobby-art').onclick=()=>this.edit(false);
    $('edit-table-art').onclick=()=>this.edit(true);
    $('art-file').onchange=event=>this.choose(event.target);
    $('art-position').oninput=()=>this.preview();
    $('art-default').onclick=()=>this.fill(original);
    $('art-use-local').onclick=()=>this.fill(this.local);
    $('art-cancel').onclick=()=>this.dialog.close();
    this.form.onsubmit=event=>{event.preventDefault();this.save();};
    this.dialog.addEventListener('close',()=>{if(!this.dialog.open)this.editor=null;});
    this.show(null);
  }

  display(card){
    this.card=card;
    renderCard('table',card);
    banner($('banner-art'),card);
  }

  async show(view){
    const art=view?.artwork;
    const identity=JSON.stringify([this.client.api,view?.id,view?.self.id,view?.self.role,art?.id]);
    if(this.current?.identity===identity)return;
    const current=this.current={identity,id:art?.id ?? null,gm:view?.self.role==='dm'};
    if(this.dialog.open)this.dialog.close();
    renderCard('lobby',this.local);
    this.display(this.local);
    $('edit-table-art').disabled=!!art?.custom;
    if(!art)return;
    const card={title:art.title,kicker:art.kicker,position:art.position,image:null};
    this.display(card);
    if(!art.custom)return;
    try{
      const response=await this.client.room('assets/'+art.id,{raw:true});
      const image=await dataURL(await response.blob());
      if(this.current===current)this.display({...card,image});
    }catch{
      if(this.current===current)this.notify('Table artwork unavailable. Reopen the game to retry.',true);
    }finally{if(this.current===current)$('edit-table-art').disabled=false;}
  }

  edit(shared){
    if(shared && !this.current.gm)return;
    this.editor={shared,context:this.current};
    $('art-heading').textContent=shared?'Table artwork':'Lobby artwork';
    $('art-description').textContent=shared?'Players see the banner during play and the caption in Game settings. Restoring the original clears the shared cover.':
      'Saved in this browser. You can share it later from Game settings. Leave either line blank to hide it.';
    $('art-use-local').hidden=!shared;
    $('art-save').textContent=shared?'Save for table':'Save artwork';
    this.busy(false);
    this.fill(shared?this.card:this.local);
    this.dialog.showModal();
  }

  busy(value){
    for(const field of this.form.elements)if(field.id!=='art-cancel')field.disabled=value;
  }
  error(message){
    $('art-error').textContent=message;
    $('art-error').hidden=!message;
  }
  fill(card){
    this.editor.image=card.image;
    $('art-position').value=card.position;
    $('art-caption').value=card.title;
    $('art-kicker').value=card.kicker;
    this.error('');
    this.preview();
  }
  preview(){
    banner($('art-preview'),{image:this.editor.image,position:$('art-position').value});
    $('art-picture').src=this.editor.image || 'watchfire.svg';
  }
  isOpen(editor){
    return this.dialog.open && this.editor===editor && this.current===editor.context;
  }
  async choose(input){
    const file=input.files[0],editor=this.editor;
    input.value='';
    if(!file || !this.isOpen(editor))return;
    this.busy(true);
    try{
      const image=await resized(file);
      if(!this.isOpen(editor))return;
      if(!editor.image && $('art-caption').value===original.title)$('art-caption').value='';
      editor.image=image;
      this.error('');
      this.preview();
    }catch(error){
      if(this.isOpen(editor))this.error(error.name==='InvalidStateError'?'Choose a readable PNG, JPEG or WebP.':error.message);
    }finally{if(this.isOpen(editor))this.busy(false);}
  }
  async save(){
    const editor=this.editor;
    if(!this.isOpen(editor) || $('art-save').disabled)return;
    const card={image:editor.image,kicker:$('art-kicker').value.trim(),title:$('art-caption').value.trim(),position:Number($('art-position').value)};
    const reset=!card.image && !card.kicker && card.title===original.title && card.position===original.position;
    if(editor.shared){
      this.busy(true);
      try{
        await this.publish({expectedId:editor.context.id,artwork:reset?null:card});
        if(this.isOpen(editor))this.dialog.close();
      }catch(error){if(this.isOpen(editor))this.error(error.message);}
      finally{if(this.isOpen(editor))this.busy(false);}
      return;
    }
    try{
      if(reset)localStorage.removeItem(key);
      else localStorage.setItem(key,JSON.stringify(card));
    }catch{
      this.error('Could not save artwork in this browser. Check storage permissions or try a smaller image.');
      return;
    }
    this.local=card;
    renderCard('lobby',card);
    this.display(card);
    this.dialog.close();
  }
}
