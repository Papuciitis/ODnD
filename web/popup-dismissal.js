"use strict";

// A native backdrop targets the dialog, including its padding. Require a whole
// outside gesture so text selection and drags cannot accidentally cancel work.
(() => {
  const bindings = new WeakMap(), tolerance = 8;
  const primary = e => e.isPrimary !== false && (e.button === undefined || e.button === 0);
  const point = e => Number.isFinite(e.clientX) && Number.isFinite(e.clientY);
  const same = (start, e) => e.pointerId === undefined || start.id === e.pointerId;
  function gesture(host, {open, outside, dismiss, begin = () => {}, finish = () => {}, blockClick = false}) {
    let start = null;
    function down(e) { begin(e); start = open() && primary(e) && point(e) && outside(e)
      ? {id:e.pointerId,x:e.clientX,y:e.clientY,ready:false} : null; }
    function move(e) {
      if (start && same(start,e) && (!outside(e) || !point(e)
        || Math.hypot(e.clientX-start.x,e.clientY-start.y)>tolerance)){start=null;finish();}
    }
    function up(e) {
      if (!start || !same(start,e)) { reset(); return; }
      move(e);
      if(start)start.ready=primary(e) && outside(e);
    }
    function reset() { start=null;finish(); }
    function click(e) {
      const completed=start;
      try {
        // Chromium click events can be non-primary; down/up already establish the primary pointer.
        if(!completed?.ready || !open() || (e.button !== undefined && e.button !== 0) || !point(e) || !same(completed,e)
          || !outside(e) || Math.hypot(e.clientX-completed.x,e.clientY-completed.y)>tolerance)return;
        if(blockClick){e.preventDefault();e.stopPropagation();}
        dismiss(e);
      } finally { reset(); }
    }
    const listeners={pointerdown:down,pointermove:move,pointerup:up,pointercancel:reset,close:reset,toggle:reset,click};
    for(const [type,fn] of Object.entries(listeners))host.addEventListener(type,fn,true);
    return ()=>{for(const [type,fn] of Object.entries(listeners))host.removeEventListener(type,fn,true);};
  }
  function cancel(target,dismiss,event) {
    const request=new Event("cancel",{cancelable:true});
    if(target.dispatchEvent(request) && !request.defaultPrevented && target.open)dismiss(event);
  }
  function bind(dialog,{dismiss=()=>dialog.close()}={}) {
    if(bindings.has(dialog))return bindings.get(dialog);
    const unbind=gesture(dialog,{open:()=>dialog.open && dialog.isConnected!==false,
      outside:e=>{
        if(e.target!==dialog)return false;
        const box=dialog.getBoundingClientRect();
        return e.clientX<box.left || e.clientX>=box.right || e.clientY<box.top || e.clientY>=box.bottom;
      },dismiss:e=>cancel(dialog,dismiss,e),blockClick:true});
    const dispose=()=>{unbind();bindings.delete(dialog);};
    bindings.set(dialog,dispose);return dispose;
  }
  const menus=new WeakMap(), documents=new WeakSet();
  let sequence=0;
  function setupMenus(doc) {
    if(documents.has(doc))return;
    {
      documents.add(doc);
      let selected=null;
      const covered=(event,item)=>{const modal=event.target?.closest?.("dialog[open]");return modal && !modal.contains(item);};
      function candidates(event) {
        return [...doc.querySelectorAll("details")].filter(item=>{
          if(!item.open || !menus.has(item) || covered(event,item))return false;
          for(let parent=item.parentElement;parent;parent=parent.parentElement) {
            if(parent.hidden || ["details","dialog"].includes(parent.localName) && !parent.open)return false;
          }
          return true;
        }).sort((a,b)=>a.contains(b)?1:b.contains(a)?-1:
          Number(b.contains(event.target))-Number(a.contains(event.target)) || menus.get(b).order-menus.get(a).order);
      }
      gesture(doc,{begin:event=>{selected=candidates(event)[0] || null;},finish:()=>{selected=null;},
        open:()=>selected?.open && menus.has(selected) && selected.isConnected!==false,
        outside:event=>!covered(event,selected) && !selected.contains(event.target),
        dismiss:event=>{
          const item=selected, modal=item.closest?.("dialog[open]");selected=null;
          // A menu above an editor consumes its backdrop activation so the same
          // click cannot also dismiss the editor beneath it.
          if(modal && event.target===modal)event.stopPropagation();
          cancel(item,menus.get(item).dismiss,event);
        }});
      doc.addEventListener("toggle",event=>{const state=menus.get(event.target);if(state && event.target.open)state.order=++sequence;},true);
      doc.addEventListener("keydown",event=>{
        if(event.key!=="Escape")return;
        const item=candidates(event)[0];if(!item)return;
        event.preventDefault();event.stopPropagation();cancel(item,menus.get(item).dismiss,event);
      },true);
    }
  }
  function bindMenu(menu,{dismiss=()=>{menu.open=false;}}={}) {
    if(bindings.has(menu))return bindings.get(menu);
    const doc=menu.ownerDocument || document;
    menus.set(menu,{dismiss,order:++sequence});
    setupMenus(doc);
    const dispose=()=>{menus.delete(menu);bindings.delete(menu);};
    bindings.set(menu,dispose);return dispose;
  }
  globalThis.PopupDismissal=Object.freeze({bind,bindMenu});
})();
