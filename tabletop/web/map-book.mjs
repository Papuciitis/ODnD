// The server sends only a short directory to the GM. Keep this panel stable
// during unrelated room updates so keyboard selection and name drafts survive.
const $=id=>document.getElementById(id);

export class MapBook {
  constructor(command){
    this.command=command;
    $('map-previous').onclick=()=>this.step(-1);
    $('map-next').onclick=()=>this.step(1);
    $('map-picker').onchange=event=>{
      const id=event.target.value;
      event.target.value=this.book.activeId;
      this.send('map.switch',id);
    };
    $('map-rename').onclick=()=>{
      const title=$('map-title');
      title.value=title.value.trim();
      if(title.reportValidity())this.send('map.rename',this.book.activeId,title.value);
    };
  }
  step(offset){
    const map=this.book?.maps[this.index+offset];
    if(map)this.send('map.switch',map.id);
  }
  async send(type,id,name){
    if(!this.connected || this.pending || !this.book)return;
    const pending=this.pending={};
    this.controls();
    try{await this.command({type,id,name,expectedMapId:this.book.activeId});}
    finally{if(this.pending===pending){this.pending=null;this.controls();}}
  }
  controls(){
    const busy=!this.connected || !!this.pending || !this.book;
    const total=this.book?.maps.length ?? 0;
    $('map-previous').disabled=busy || this.index===0;
    $('map-next').disabled=busy || this.index===total-1;
    $('map-picker').disabled=busy || total<2;
    $('map-add').disabled=busy || total>=12;
    $('map-blank').disabled=busy || total>=12;
    $('map-upload').disabled=busy;
    $('map-rename').disabled=busy;
    for(const button of $('map-remove-list').children)button.disabled=busy;
  }
  render(view,connected){
    const book=view?.mapBook;
    const key=JSON.stringify([view?.id,view?.self.id,book]);
    const changed=this.key!==key;
    if(!changed && connected===this.connected)return;
    this.connected=connected;
    if(changed){
      this.pending=null;
      this.key=key;this.book=book;
      const maps=book?.maps || [];
      this.index=maps.findIndex(map=>map.id===book.activeId);
      $('map-picker').replaceChildren(...maps.map(map=>new Option(map.name,map.id)));
      $('map-picker').value=book?.activeId || '';
      $('map-title').value=maps[this.index]?.name || '';
      $('map-count').textContent=maps.length?(this.index+1)+' / '+maps.length:'';
      const inactive=maps.filter(map=>map.id!==book.activeId);
      $('map-remove-list').replaceChildren(...inactive.map(map=>{
        const remove=document.createElement('button');
        remove.type='button';remove.className='text-button danger';
        remove.textContent='Delete “'+map.name+'”';
        remove.onclick=()=>{
          if(this.key===key && confirm('Delete “'+map.name+'” and all its tokens, walls and exploration? This cannot be undone.'))
            this.send('map.delete',map.id);
        };
        return remove;
      }));
    }
    this.controls();
  }
}
