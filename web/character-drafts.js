"use strict";

(() => {
  const prefix = "vara.character-draft.v1.";
  const limits = Object.freeze({records:8,recordBytes:512*1024,totalBytes:2*1024*1024});
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
  const bytes = value => value.length*2;

  function create({storage = () => globalThis.localStorage,rulesVersion = ""} = {}) {
    function decode(raw) {
      if(bytes(raw)>limits.recordBytes)throw new Error("This recovery draft is too large.");
      const record=JSON.parse(raw);
      if(!record || record.version!==1)throw new Error("This recovery draft uses an unsupported format.");
      if(typeof record.isNew!=="boolean" || typeof record.stage!=="string" || record.stage.length>100 || typeof record.rulesVersion!=="string" || typeof record.updatedAt!=="string")throw new Error("This recovery draft cannot be read.");
      if(!record.character?.id || typeof record.character.id!=="string")throw new Error("This recovery draft has no character identity.");
      return {...record,character:globalThis.CharacterState.normalizeCharacter(record.character)};
    }
    function scan(device) {
      const keys=[];
      for(let index=0;index<device.length;index++){
        const key=device.key(index);
        if(key?.startsWith(prefix))keys.push(key);
      }
      return keys.map(key=>({key,raw:device.getItem(key)})).filter(entry=>entry.raw!==null);
    }
    function list() {
      try {
        const entries=scan(storage()).map(entry=>{
          try{return {...entry,record:decode(entry.raw)};}
          catch(error){return {...entry,error:error.message};}
        });
        entries.sort((a,b)=>(b.record?.updatedAt || "").localeCompare(a.record?.updatedAt || "") || a.key.localeCompare(b.key));
        return {entries};
      } catch {return {entries:[],error:"unavailable"};}
    }
    function write(snapshot,owned = null) {
      try {
        const device=storage(),key=prefix+uid();
        if(device.getItem(key)!==null)return {error:"unavailable"};
        const previous=owned?.key?.startsWith(prefix) && typeof owned.raw==='string'?owned:null;
        const record={version:1,rulesVersion,updatedAt:new Date().toISOString(),isNew:snapshot.isNew,stage:snapshot.stage,character:snapshot.character};
        const raw=JSON.stringify(record);
        if(bytes(raw)>limits.recordBytes)return {error:"too-large"};
        decode(raw);
        const fits=entries=>{
          const others=entries.filter(entry=>entry.key!==key && !(previous && entry.key===previous.key && entry.raw===previous.raw));
          return others.length<limits.records && others.reduce((total,entry)=>total+bytes(entry.key)+bytes(entry.raw),bytes(key)+bytes(raw))<=limits.totalBytes;
        };
        if(!fits(scan(device)))return {error:"capacity"};
        // Published keys are immutable. Persist the replacement first, so a
        // failed write preserves its predecessor and concurrent Resume/Discard
        // can never remove a newer update stored under that predecessor's key.
        device.setItem(key,raw);
        const entry={key,raw,record};
        if(!fits(scan(device))){remove(entry);return {error:"capacity"};}
        const retired=previous?remove(previous):{removed:false};
        if(retired.error){remove(entry);return {error:retired.error};}
        return {entry,forked:!!owned && !retired.removed};
      } catch {return {error:"unavailable"};}
    }
    function remove(entry) {
      if(!entry?.key?.startsWith(prefix) || typeof entry.raw!=="string")return {removed:false};
      try {
        const device=storage();
        if(device.getItem(entry.key)!==entry.raw)return {removed:false};
        device.removeItem(entry.key);
        return {removed:true};
      } catch {return {removed:false,error:"unavailable"};}
    }
    return Object.freeze({list,write,remove});
  }
  globalThis.CharacterDrafts=Object.freeze({create,prefix,limits});
})();
