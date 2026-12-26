import {SHEETS_KEY,MONSTERS_KEY,characterStats,monsterStats,monsterId,updateCharacterResources} from './resources.mjs';

const LINKS_KEY='vara.tabletop.links.v1';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)) ?? fallback;}catch{return fallback;}};
const request=async path=>{
  const response=await fetch(new URL('../'+path,import.meta.url));
  if(!response.ok)throw new Error('The rules could not be loaded. Rebuild the preview and try again.');
  return response.json();
};
const sameValue=(a,b)=>{
  if(a===b)return true;if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length && keys.every(key=>Object.hasOwn(b,key) && sameValue(a[key],b[key]));
};
const sameSource=(a,b)=>!!a && !!b && a.kind===b.kind && a.id===b.id;
let references;
export function loadReferences() {
  if(!references)references=(async()=>{
    const manifest=await request('data/catalog-manifest.json');
    for(const path of manifest.tabletopHelpers){
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src=new URL('../'+path,import.meta.url);
        script.onload=resolve;script.onerror=()=>reject(new Error('Character helpers could not load. Rebuild the preview.'));document.head.append(script);
      });
    }
    const [metadata,...sections]=await Promise.all([request(manifest.builder),...manifest.sections.map(section=>request(section.url))]);
    for(const section of sections)globalThis.MagicItems.apply(section);
    return {
      rules:globalThis.CharacterRules.create(metadata,sections),
      catalog:sections,
      monsters:sections.find(section=>section.key==='monsters')?.entries || [],
      monsterViews:manifest.tabletopMonsterViews,
      entityLibrary:manifest.tabletopEntities
    };
  })().catch(error=>{references=null;throw error;});
  return references;
}

export class LocalSources {
  constructor({getView,getServer,onPull,onConditions,notify,onChange}) {
    Object.assign(this,{getView,getServer,onPull,onConditions,notify,onChange});this.tail=Promise.resolve();
    window.addEventListener('storage',event=>{
      if(event.key===null || [MONSTERS_KEY,'vara.magic-items.v1'].includes(event.key))references=null;
      if([SHEETS_KEY,MONSTERS_KEY,'vara.magic-items.v1'].includes(event.key)){this.onChange?.();this.pull();}
    });
    window.addEventListener('focus',()=>{this.onChange?.();this.pull();});
  }
  key(id) {const view=this.getView();return this.getServer()+'|'+view.id+'|'+view.self.id+'|'+id;}
  scope() {const view=this.getView();return view?this.getServer()+'|'+view.id+'|'+view.self.id:null;}
  intent(id,bump=false) {
    const scope=this.scope();if(this.intentScope!==scope){this.intentScope=scope;this.intents=new Map();this.adoptions=new Map();}
    this.intents ??= new Map();this.adoptions ??= new Map();
    if(bump){const present=new Set(this.getView()?.scene.tokens.map(token=>token.id));for(const key of this.intents.keys())if(key!==id && !present.has(key)){this.intents.delete(key);this.adoptions.delete(key);}}
    const value=(this.intents.get(id) || 0)+(bump?1:0);if(bump)this.intents.set(id,value);return value;
  }
  linkFor(id) {return this.getView()?read(LINKS_KEY,{})[this.key(id)]:null;}
  characters() {const list=read(SHEETS_KEY,{}).characters;return Array.isArray(list)?list.filter(character=>character && typeof character.id==='string'):[];}
  async fieldGuide() {
    const [references, monsters] = await Promise.all([loadReferences(), this.monsters()]);
    if (!references.monsterViews) throw new Error('Rebuild the preview to load the field guide.');
    await import(new URL('../' + references.monsterViews, import.meta.url));
    // Only the GM's field guide needs the local entity library. A missing
    // optional asset must leave the published templates available.
    let entities;
    if (references.entityLibrary) {
      try {
        await import(new URL('../' + references.entityLibrary, import.meta.url));
        entities = globalThis.EntityLibrary;
      } catch { /* The guide explains how to recover on the Saved entities tab. */ }
    }
    return {references, monsters, views: globalThis.MonsterViews, entities};
  }
  async monsters() {
    const base=(await loadReferences()).monsters;
    if(globalThis.MonsterEditor)return globalThis.MonsterEditor.apply({key:'monsters',entries:base}).entries;
    const entries=new Map(base.map(entry=>[monsterId(entry),entry]));
    for(const change of read(MONSTERS_KEY,{}).changes || [])if(change.entry)entries.set(change.key,{...change.entry,_monsterEditorKey:change.key});
    return [...entries.values()];
  }
  async link(id,kind,sourceId) {
    const session=this.getView(),token=session?.scene.tokens.find(token=>token.id===id);
    if(!token?.canEditStats)throw new Error('Only the token owner can link a sheet.');
    const targetKey=this.key(id),intent=this.intent(id,true);
    await loadReferences();
    if(!this.getView() || this.key(id)!==targetKey || this.intent(id)!==intent || !this.getView().scene.tokens.find(row=>row.id===id)?.canEditStats)throw new Error('Your table changed. Link the sheet again.');
    const links=read(LINKS_KEY,{});links[targetKey]={kind,id:sourceId};
    try{localStorage.setItem(LINKS_KEY,JSON.stringify(links));}
    catch{throw new Error('This browser cannot remember the link. Enable local storage first.');}
    // Only an adopted local binding change supersedes a queued source revocation.
    this.adoptions.set(id,intent);
    await this.pull();
  }
  async unlink(id) {
    const scope=this.scope();if(!scope)return false;
    const key=this.key(id),links=read(LINKS_KEY,{}),previous=links[key],adoption=this.intent(id,true);
    delete links[key];
    try{localStorage.setItem(LINKS_KEY,JSON.stringify(links));}
    catch{this.notify('This browser could not remove the local link.',true);return false;}
    this.adoptions.set(id,adoption);
    const current=()=>this.scope()===scope && (this.adoptions.get(id) || 0)===adoption && !this.linkFor(id);
    // Revoke local intent immediately; serialize the server barrier after any issued source update.
    const clear=this.tail.then(async()=>{
      if(!current())return false;
      const token=this.getView()?.scene.tokens.find(row=>row.id===id);if(!token?.canEditStats)return true;
      const next=await this.onPull(id,{type:'spatial.clear',expectedSpatialProfileRevision:token.spatialProfileRevision});
      if(!next)throw new Error('The source could not be cleared. Check the connection and unlink again.');return true;
    });
    this.tail=clear.catch(()=>{});
    try{return await clear;}
    catch(error){
      if(current() && this.getView()?.scene.tokens.find(row=>row.id===id)?.canEditStats){
        if(previous){const latest=read(LINKS_KEY,{});latest[key]=previous;try{localStorage.setItem(LINKS_KEY,JSON.stringify(latest));}catch{}}
        this.notify('The source could not be unlinked: '+error.message,true);
      }
      return false;
    }finally{if(this.scope()===scope && (this.adoptions.get(id) || 0)===adoption)this.onChange?.();}
  }
  pull() {
    const scope=this.scope(),watch=(this.getView()?.scene.tokens || []).filter(token=>token.canEditStats && this.linkFor(token.id))
      .map(token=>({id:token.id,link:this.linkFor(token.id),intent:this.intent(token.id)}));
    const next=this.tail.then(()=>this.doPull());
    this.tail=next.catch(error=>{if(this.scope()===scope && watch.some(row=>sameSource(this.linkFor(row.id),row.link) && this.intent(row.id)===row.intent))this.notify(error.message,true);});return next;
  }
  observeConditions() {
    const view=this.getView();if(!view)return;
    const links=read(LINKS_KEY,{});
    const linked=view.scene.tokens.filter(token=>token.canEditStats && links[this.key(token.id)]?.kind==='character');
    const signature=JSON.stringify([view.id,view.self.id,linked.map(token=>[token.id,token.conditionsRevision,token.resourceRevision])]);
    if(signature!==this.conditionSignature){this.conditionSignature=signature;if(linked.length)this.pull();}
  }
  async syncConditions(token,source) {
    if(!Array.isArray(token.conditions) || !Number.isInteger(token.conditionsRevision))return source;
    const conditions=globalThis.CharacterConditions,key=this.key(token.id),links=read(LINKS_KEY,{}),link=links[key];
    if(!link || link.kind!=='character')return null;
    const own=conditions.forCharacter(source),ownSignature=conditions.signature(own);
    const initial=link.conditionsRevision===undefined && token.conditionsRevision===0 && !token.conditions.length;
    const edited=link.conditionsRevision===token.conditionsRevision && ownSignature!==link.conditionsSignature;
    let sent=false;
    if((initial && own.length || edited) && this.onConditions){
      const next=await this.onConditions(token.id,token.conditionsRevision,own);if(!next)return null;
      token=next.scene.tokens.find(row=>row.id===token.id);if(!token)return null;sent=true;
    }
    const current=this.getView(),latestToken=current?.scene.tokens.find(row=>row.id===token.id);
    if(!current || this.key(token.id)!==key || !latestToken?.canEditStats)return null;
    if(latestToken.conditionsRevision>token.conditionsRevision)token=latestToken;
    const saved=read(SHEETS_KEY,null),index=saved?.characters?.findIndex(row=>row.id===source.id);
    const currentLinks=read(LINKS_KEY,{}),currentLink=currentLinks[key];
    if(index===undefined || index<0 || currentLink?.kind!=='character' || currentLink.id!==source.id)return null;
    let latest=saved.characters[index];
    // A second local edit made during the request is sent on the queued pull.
    if(!sent || conditions.signature(conditions.forCharacter(latest))===ownSignature){
      const updated=conditions.applyToCharacter(latest,token.conditions);
      if(JSON.stringify(updated)!==JSON.stringify(latest)){
        updated.updatedAt=new Date().toISOString();saved.characters[index]=updated;
        localStorage.setItem(SHEETS_KEY,JSON.stringify(saved));latest=updated;
      }
    }
    currentLinks[key]={...currentLink,conditionsRevision:token.conditionsRevision,conditionsSignature:conditions.signature(token.conditions)};
    localStorage.setItem(LINKS_KEY,JSON.stringify(currentLinks));
    return latest;
  }
  async doPull() {
    const initial=this.getView();if(!initial)return;
    const initialScope=this.scope();
    const links=read(LINKS_KEY,{});
    const linked=initial.scene.tokens.filter(token=>token.canEditStats && links[this.key(token.id)]).map(token=>({id:token.id,intent:this.intent(token.id),link:links[this.key(token.id)]}));
    if(!linked.length)return;
    const {rules,catalog}=await loadReferences();
    for(const original of linked){
      const current=this.getView();
      if(!current || this.scope()!==initialScope)return;
      let token=current.scene.tokens.find(token=>token.id===original.id);const link=this.linkFor(original.id);
      const owns=()=>this.scope()===initialScope && this.intent(original.id)===original.intent && sameSource(this.linkFor(original.id),link)
        && this.getView()?.scene.tokens.some(row=>row.id===original.id && row.canEditStats);
      if(!token?.canEditStats || !link || !sameSource(link,original.link) || !owns())continue;
      const missing=async message=>{
        if(!owns())return;
        const latest=this.getView()?.scene.tokens.find(row=>row.id===original.id);if(!latest?.canEditStats)return;
        const profile=latest.spatialProfile;
        if(['automaticSenses','activatableSenses','lightSources','unresolved'].some(key=>profile?.[key]?.length) || latest.activeSpatialSources?.length || Object.keys(latest.spatialRangeOverrides || {}).length){
          const next=await this.onPull(latest.id,{type:'spatial.clear',expectedSpatialProfileRevision:latest.spatialProfileRevision});
          if(!next && owns())throw new Error('The missing source could not clear its token. Check the connection and try again.');
        }
        if(owns())this.notify(message,true);
      };
      let patch,name;
      if(link.kind==='character'){
        const key=this.key(token.id);
        let source=this.characters().find(character=>character.id===link.id);
        if(!source){await missing('A linked character is missing from this browser. Relink it in the token statblock.');continue;}
        source=await this.syncConditions(token,source);if(!source)continue;
        token=this.getView()?.scene.tokens.find(row=>row.id===original.id);
        if(!token?.canEditStats || this.key(token.id)!==key)continue;
        source=this.syncServerResources(token,source,rules,catalog);if(!source)continue;
        const normalized=rules.reconcile(source);
        patch=characterStats(normalized,rules.derive(normalized),catalog,rules.metadata);name=source.name || token.name;
      }else{
        const source=(await this.monsters()).find(entry=>monsterId(entry)===link.id);
        if(!owns())continue;
        token=this.getView()?.scene.tokens.find(row=>row.id===original.id);if(!token?.canEditStats)continue;
        if(!source){await missing('A linked monster is missing. Relink it in the token statblock.');continue;}
        patch=monsterStats(source,token);name=source.name;
        // Encounter resources stay per token; source edits update their maxima.
        for(const [key,pool] of Object.entries(patch.resources)){
          if(key!=='armorClass' && token.statblock?.sourceId===link.id && token.resources?.[key]) {
            pool.current=Math.min(token.resources[key].current,pool.max ?? 999999);
          }
        }
      }
      if(!owns())continue;
      token=this.getView()?.scene.tokens.find(row=>row.id===original.id);if(!token?.canEditStats)continue;
      patch.resources={...token.resources,...patch.resources};
      if(Object.entries({...patch,name}).some(([key,value])=>!sameValue(token[key],value))){
        try{
          const updated=await this.onPull(token.id,{...patch,name,expectedResourceRevision:token.resourceRevision ?? 0,expectedSpatialProfileRevision:token.spatialProfileRevision});
          if(!updated && owns())throw new Error('The sheet could not update its token. Check the connection and try again.');
        }catch(error){if(owns())throw error;}
      }
    }
  }
  syncServerResources(token,source,rules,catalog){
    if(!Number.isInteger(token.resourceRevision))return source;
    const links=read(LINKS_KEY,{}),key=this.key(token.id),link=links[key];if(link?.kind!=='character' || link.id!==source.id)return null;
    const previous=link.resourceRevision ?? 0;if(previous>token.resourceRevision)return null;
    const saved=read(SHEETS_KEY,null),index=saved?.characters?.findIndex(character=>character.id===source.id);if(index===undefined || index<0)return null;
    source=saved.characters[index];
    if(token.resourceRevision>previous && token.statblock?.type==='character' && token.statblock.sourceId===source.id){
      const before=characterStats(source,rules.derive(source),catalog,rules.metadata);
      const updated=rules.reconcile(updateCharacterResources(source,before,token));saved.characters[index]=updated;
      localStorage.setItem(SHEETS_KEY,JSON.stringify(saved));source=updated;
    }
    links[key]={...link,resourceRevision:token.resourceRevision};localStorage.setItem(LINKS_KEY,JSON.stringify(links));return source;
  }
  async push(before,after) {
    const link=this.linkFor(after.id);if(link?.kind!=='character')return;
    const token=this.getView()?.scene.tokens.find(token=>token.id===after.id);if(!token?.canEditStats)return;
    const key=this.key(after.id);
    const {rules}=await loadReferences();
    const current=this.getView()?.scene.tokens.find(token=>token.id===after.id);
    if(!current?.canEditStats || this.key(after.id)!==key)return;
    const links=read(LINKS_KEY,{}),latestLink=links[key];if(latestLink?.kind!=='character' || latestLink.id!==link.id)return;
    if(latestLink.resourceRevision>current.resourceRevision)return;
    if(current.resourceRevision!==after.resourceRevision){await this.pull();return;}
    const saved=read(SHEETS_KEY,null),index=saved?.characters?.findIndex(character=>character.id===link.id);
    if(index===undefined || index<0)return;
    const updated=updateCharacterResources(saved.characters[index],before,after);
    const changed=JSON.stringify({...updated,updatedAt:null})!==JSON.stringify({...saved.characters[index],updatedAt:null}),acknowledge=latestLink.resourceRevision!==after.resourceRevision;
    if(!changed && !acknowledge)return;
    if(changed)saved.characters[index]=rules.reconcile(updated);
    try{
      if(changed)localStorage.setItem(SHEETS_KEY,JSON.stringify(saved));
      // The resource diff already applied this revision; do not replay its whole snapshot on pull.
      if(acknowledge){links[key]={...latestLink,resourceRevision:after.resourceRevision};localStorage.setItem(LINKS_KEY,JSON.stringify(links));}
    }
    catch{throw new Error('The token saved, but this browser could not update the linked character sheet.');}
    // Re-read derived maxima after changing a manual resource.
    await this.pull();
  }
}
