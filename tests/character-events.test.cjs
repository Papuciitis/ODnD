'use strict';

// Delegated-event DOM simulation. This does not replace real-browser or layout QA.
const test = require('node:test');
const fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs'),assert=require('node:assert/strict');
const crypto=require('node:crypto').webcrypto;
const root=path.resolve(__dirname,'..');
const web=path.join(root,'web');
const catalog=require('./helpers/catalog.cjs')();
const source=fs.readFileSync(path.join(web,'character.html'),'utf8');
const decode=s=>s.replace(/&(amp|quot|#39|lt|gt);/g,(_,v)=>({amp:'&',quot:'"', '#39':"'", lt:'<',gt:'>'}[v]));
const storage=new Map();const key='vara.character-sheets.v1';const saved=()=>JSON.parse(storage.get(key));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const voids=new Set('img br hr input area base col embed link meta param source track wbr'.split(' '));
function boot(options={}){
 const fixtureCatalog=options.catalog || catalog;
 let downloads=[],blobData=new Map(),timers=new Map(),serial=0,document,replacingDialogBody=false;
 const nativeSelectChanges=[];
 const context={console,crypto:options.crypto || crypto,URLSearchParams,Blob,Date,Uint32Array,confirm:options.confirm || (()=>true),
  Event:class {constructor(type,options={}){this.type=type;this.bubbles=!!options.bubbles;this.cancelable=!!options.cancelable;this.defaultPrevented=false;}},
  URL:{createObjectURL(blob){const u='blob:'+crypto.randomUUID();blobData.set(u,blob);return u;},revokeObjectURL(u){blobData.delete(u);}},
  setTimeout(fn,ms){const id=++serial;timers.set(id,{fn,ms});return id;},
  clearTimeout(id){timers.delete(id);},
  localStorage:{get length(){return storage.size;},key:index=>[...storage.keys()][index]??null,getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  DND_CATALOG:fixtureCatalog,DND_CHARACTER_RULES:options.metadata||{},DND_RULES_VERSION:'test-rules',DND_RULES_CONFIG:options.configuration};
 function fire(target,type,extra={}){
  const path=[];for(let node=target;node;node=node.parent)path.push(node);
  const e={target,type,bubbles:true,cancelable:true,defaultPrevented:false,preventDefault(){if(this.cancelable)this.defaultPrevented=true;},stopPropagation(){this.propagationStopped=true;},stopImmediatePropagation(){this.propagationStopped=true;this.immediateStopped=true;},composedPath:()=>path,...extra};
  const invoke=(node,capture)=>{e.currentTarget=node;for(const listener of node.listeners?.[type] || [])if(listener.capture===capture){listener.fn.call(node,e);if(e.immediateStopped)break;}};
  for(const node of path.slice(1).reverse()){invoke(node,true);if(e.propagationStopped)return e;}
  invoke(target,true);if(!e.immediateStopped)invoke(target,false);
  if(e.bubbles && !e.propagationStopped)for(const node of path.slice(1)){invoke(node,false);if(e.propagationStopped)break;}
  return e;
 }
 function camel(s){return s.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());}
 class E{
  constructor(tag,a={}){this.localName=tag;this.tagName=tag.toUpperCase();this.attrs=a;this.children=[];this.listeners={};this.parent=null;this.dataset={};
   for(const[k,v]of Object.entries(a))if(k.startsWith('data-'))this.dataset[camel(k.slice(5))]=v;
   this.id=a.id||'';this.checked='checked' in a;this.hidden='hidden' in a;this.open='open' in a;this.min=a.min??'';this.max=a.max??'';this.type=a.type??'';this._value=a.value??null;this.className=a.class??'';}
  get parentNode(){return this.parent}get parentElement(){return this.parent}get isConnected(){return this===document||!!this.parent?.isConnected}
  get open(){return 'open' in this.attrs;}set open(value){if(value)this.attrs.open='';else delete this.attrs.open;}
  get disabled(){return 'disabled' in this.attrs;}set disabled(value){if(value)this.attrs.disabled='';else delete this.attrs.disabled;}
  addEventListener(k,f,options=false){(this.listeners[k]??=[]).push({fn:f,capture:typeof options==='boolean'?options:!!options.capture})}
  removeEventListener(k,f,options=false){const capture=typeof options==='boolean'?options:!!options.capture;this.listeners[k]=(this.listeners[k] || []).filter(listener=>listener.fn!==f || listener.capture!==capture);}
  dispatchEvent(event){return !fire(this,event.type,event).defaultPrevented;}
  get ownerDocument(){return document;}
  contains(node){for(let current=node;current;current=current.parent)if(current===this)return true;return false;}
  getBoundingClientRect(){return this.rect || {left:100,top:100,right:700,bottom:500,width:600,height:400};}
  setAttribute(k,v){this.attrs[k]=String(v);if(k.startsWith('data-'))this.dataset[camel(k.slice(5))]=String(v);}
  getAttribute(k){return this.attrs[k]??null;}
  append(n){n.parent=this;this.children.push(n)}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}
  set innerHTML(s){
   const nativeReplacement=options.nativeSelectChangeOnRemoval && this.id==='dialog-body';
   if(nativeReplacement && replacingDialogBody){const error=new Error("Failed to set 'innerHTML': the child can not be found in the parent during nested replacement.");error.name='NotFoundError';throw error;}
   const focused=document?.activeElement;
   const pendingChange=nativeReplacement && focused?.localName==='select' && focused.isConnected && focused.closest('#dialog-body')===this;
   if(pendingChange)replacingDialogBody=true;
   try{
    // Native select removal can commit a pending change before detaching its old
    // node. Replacing the same body recursively then fails inside the browser.
    if(pendingChange){
     const value=focused.value;if(options.nativeSelectChangeValue!==undefined)focused.value=options.nativeSelectChangeValue;
     nativeSelectChanges.push({connected:focused.isConnected,value:focused.value});
     try{fire(focused,'change');}finally{focused.value=value;}
    }
    for(const c of this.children)c.parent=null;this.children=[];this._text='';parse(s,this);
   }finally{if(pendingChange)replacingDialogBody=false;}
  }
  get textContent(){return (this._text||'')+this.children.map(n=>n.textContent).join('');}set textContent(t){this._text=String(t);this.children=[];}
  get value(){if(this._value!==null)return this._value;if(this.localName==='select'){const o=this.children.find(e=>'selected' in e.attrs)||this.children[0];return o?.attrs.value??o?.textContent??'';}return this.localName==='textarea'?this.textContent:'';}set value(v){this._value=String(v);}
  get style(){return this._style??={};}
  matches(s){if(s==='option:checked')return this.localName==='option'&&this.parent?.localName==='select'&&this.parent.value===(this.attrs.value??this.textContent);if(s.includes(','))return s.split(',').some(x=>this.matches(x.trim()));const tag=s.match(/^[a-z]+/i)?.[0];if(tag&&tag!==this.localName)return false;
   for(const m of s.matchAll(/#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)){if(m[1]&&m[1]!==this.id)return false;if(m[2]&&!this.className.split(/\s+/).includes(m[2]))return false;if(m[3]&&(!(m[3]in this.attrs)||(m[4]!==undefined&&m[4]!==this.attrs[m[3]])))return false;}return true;}
  closest(sel){for(let n=this;n;n=n.parent)if(n.matches(sel))return n;return null;}
  find(f){for(const n of this.children){if(f(n))return n;const b=n.find(f);if(b)return b;}return null;}
  querySelector(s){return this.find(n=>n.matches(s));}
  querySelectorAll(s){const all=[];for(const c of this.children){if(c.matches(s))all.push(c);all.push(...c.querySelectorAll(s));}return all;}
  getElementById(id){return this.find(n=>n.id===id);}
  focus(){document.activeElement=this;}setSelectionRange(start,end,direction='none'){this.selectionStart=start;this.selectionEnd=end;this.selectionDirection=direction;}
  showModal(){this.returnFocus=document.activeElement;this.open=true;}
  close(){const wasOpen=this.open;this.open=false;if(this.returnFocus?.isConnected)this.returnFocus.focus();if(options.queuedDialogClose){if(wasOpen)context.setTimeout(()=>fire(this,'close',{bubbles:false}),0);}else fire(this,'close',{bubbles:false});}
  click(){if(this.localName==='a')downloads.push({name:this.download,blob:blobData.get(this.href)});fire(this,'click');}
 }
 function parse(src,root){const stack=[root];for(const match of src.matchAll(/<[^>]+>|[^<]+/gs)){const v=match[0];if(v.startsWith('<!'))continue;if(v.startsWith('</')){stack.pop();continue;}if(v[0]!=='<'){stack.at(-1)._text=(stack.at(-1)._text||'')+decode(v);continue;}const tag=v.match(/^<([\w-]+)/)[1].toLowerCase(),attrs={};for(const m of v.slice(tag.length+1,-1).matchAll(/([-\w:]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g)){attrs[m[1]]=decode(m[2]??m[3]??m[4]??'');}const n=new E(tag,attrs);stack.at(-1).append(n);if(!voids.has(tag)&&!v.endsWith('/>'))stack.push(n);}}
 document=new E('document');parse(source,document);document.body=document.querySelector('body');document.createElement=t=>new E(t);document.activeElement=document.body;context.document=document;context.window=new E('window');context.window.print=()=>{};context.window.Event=context.Event;document.defaultView=context.window;
 const requests=[];
 if(options.lazy){
  const sections=fixtureCatalog.map(section=>({...section,entries:[]}));const loaded=new Set();
  context.DND_CATALOG=sections;
  context.DndCatalog={ready:Promise.resolve(sections),version:'test-rules',isLoaded:key=>loaded.has(key),
   async loadBuilder(){requests.push('builder');return options.metadata||{};},
   async loadSection(key){requests.push(key);if(options.delay)await options.delay(key);const section=sections.find(item=>item.key===key);section.entries=fixtureCatalog.find(item=>item.key===key).entries;loaded.add(key);return section;}};
 }
 if(options.updates){
  context.location={reloads:0,reload(){this.reloads++;}};
  context.DndCatalog={ready:Promise.resolve(catalog),version:'test-rules',isLoaded:()=>true,
   async loadSection(key){return catalog.find(section=>section.key===key);},
   async loadBuilder(){return options.metadata||{};},pinVersion(){this.pinned=true;},onUpdate(listener){this.announceUpdate=listener;}};
 }
 const g=vm.createContext(context);for(const name of ['entry-order.js','magic-categories.js','item-views.js','magic-items.js','rule-presentation.js','character-state.js','character-effects.js','character-equipment.js','character-casting.js','character-prerequisites.js','character-automation.js', 'character-feats.js','character-rules.js','character-checks.js','character-actions.js','character-builder.js','character-drafts.js','popup-dismissal.js'])vm.runInContext(fs.readFileSync(path.join(web,name),'utf8'),g,{filename:name});
 const ruleCalculations={derive:0,reconcile:0};
 const proficiencyChecks={weapon:0,armor:0};
 if(options.trackProficiencyChecks){
  const module=g.CharacterEquipment,chooser=context=>context && Object.keys(context).length===1 && context.proficiencies && Object.keys(context.proficiencies).length===1;
  g.CharacterEquipment={...module,weaponTrained(entry,row,context){if(chooser(context))proficiencyChecks.weapon++;return module.weaponTrained(entry,row,context);},defenseTrained(entry,context){if(chooser(context))proficiencyChecks.armor++;return module.defenseTrained(entry,context);}};
 }
 if(options.trackRuleCalculations){
  const module=g.CharacterRules;
  g.CharacterRules={...module,create(...args){const rules=module.create(...args);return {...rules,
   derive(...values){ruleCalculations.derive++;return rules.derive(...values);},
   reconcile(...values){ruleCalculations.reconcile++;return rules.reconcile(...values);}};}};
 }
 vm.runInContext(fs.readFileSync(path.join(web,'character.js'),'utf8'),g,{filename:'character.js'});
 const q=(selector)=>{const n=document.querySelector(selector);assert(n,'missing control '+selector);return n;};
 const field=p=>q('[data-path="'+p+'"]');const action=(act,extra='')=>q('[data-action="'+act+'"]'+extra);
 function set(n,v,change=true){if(n.type==='checkbox')n.checked=v;else n.value=v;fire(n,'input');if(change)fire(n,'change');}
 function flush(){for(const [k,t] of [...timers])if(t.ms<=500){timers.delete(k);t.fn();}}
 return {q,field,action,fire,set,flush,downloads,document,context,requests,nativeSelectChanges,ruleCalculations,proficiencyChecks};
}

function descriptiveTypingSheet(){
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,seed=boot({metadata});
 const State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,catalog);
 let c=rules.enable(State.normalizeCharacter({id:'descriptive-typing',name:'Before typing',level:3,abilities:{str:14,dex:12,con:14,int:16,wis:12,cha:12}}));
 c.build.classId=metadata.classes.find(cls=>cls.name==='Wizard').id;
 const item=catalog.find(section=>section.key==='items').entries.find(entry=>entry.details.damage);
 const spell=catalog.find(section=>section.key==='spells').entries.find(entry=>seed.context.CharacterCasting.spellInfo(entry).level===1);
 c.inventory=[{id:'typing-item',entryId:item.entryId,name:item.name,quantity:1,equipped:false,notes:''}];
 c.spells=[{id:'typing-spell',entryId:seed.context.CharacterCasting.spellId(spell),name:spell.name,prepared:true,notes:''}];
 c.features=[{id:'typing-feature',entryId:'',name:'Manual feature note',notes:''}];
 c.attacks=[{id:'typing-attack',name:'Manual attack',bonus:3,damage:'1d6',notes:''}];
 c=rules.reconcile(c);c.resources.hp.current=7;
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 return boot({metadata,trackRuleCalculations:true});
}

for(const path of ['notes','name','maneuvers','inventory.0.notes','spells.0.notes','features.0.notes','attacks.0.notes'])test('descriptive typing saves '+path+' without recalculating mechanics per key',()=>{
 const h=descriptiveTypingSheet();
 if(path.startsWith('attacks.'))h.action('edit-attack','[data-index="0"]').click();
 else if(path.includes('.')){const [list,index]=path.split('.');h.action('edit-item','[data-list="'+list+'"][data-index="'+index+'"]').click();}
 const input=h.field(path),ac=h.q('[data-combat-value="armorClass"]').textContent;
 input.focus();h.ruleCalculations.derive=0;h.ruleCalculations.reconcile=0;
 for(const value of ['A','Ab','Abc'])h.set(input,value,false);
 assert.deepEqual(h.ruleCalculations,{derive:0,reconcile:0},'descriptive keystrokes must not run the character engine');
 assert.equal(h.document.activeElement,input);assert.equal(input.isConnected,true);assert.equal(input.value,'Abc');
 assert.equal(h.q('[data-combat-value="armorClass"]').textContent,ac);assert.equal(h.field('resources.hp.current').value,'7');
 if(path==='name'){assert.equal(h.document.title,'Abc · ODnD');assert.equal(h.q('#character-picker').querySelector('option:checked').textContent,'Abc');}
 h.flush();const c=saved().characters.find(c=>c.id===saved().activeId);
 assert.equal(path.split('.').reduce((value,key)=>value[key],c),'Abc');assert.equal(c.resources.hp.current,7);
 assert.equal(h.ruleCalculations.reconcile,1,'normal autosave still reconciles the complete saved sheet once');
 assert.equal(h.document.activeElement,input);
});

test('descriptive typing keeps subsequent mechanical edits and skill totals fresh',()=>{
 const h=descriptiveTypingSheet(),notes=h.field('notes');notes.focus();h.set(notes,'Preserve this note',false);
 const skill=h.q('[data-skill-roll="Arcana"]'),before=Number(skill.dataset.bonus);
 h.ruleCalculations.derive=0;h.ruleCalculations.reconcile=0;
 h.set(h.field('training.skillBonuses.Arcana'),3);h.flush();
 assert.equal(Number(h.q('[data-skill-roll="Arcana"]').dataset.bonus),before+3);
 const c=saved().characters.find(c=>c.id===saved().activeId);assert.equal(c.notes,'Preserve this note');
 assert.equal(c.training.skillBonuses.Arcana,3);assert.equal(c.resources.hp.current,7);
 assert.ok(h.ruleCalculations.derive>0);assert.ok(h.ruleCalculations.reconcile>0);
});

test('character naming keeps ODnD in the page title and masthead',()=>{
 storage.clear();const h=boot();
 const mark=h.q('.brand-mark'),masthead=h.q('.brand').textContent;
 assert.equal(mark.localName,'img');
 assert.equal(mark.getAttribute('alt'),'');
 assert.equal(mark.getAttribute('aria-hidden'),'true');
 assert.ok(fs.existsSync(path.join(web,mark.getAttribute('src'))),'The masthead logo must use an existing local asset');
 assert.match(h.q('.brand').textContent,/ODnD/);
 h.set(h.field('name'),'Naura of Druva');
 assert.equal(h.document.title,'Naura of Druva · ODnD');
 assert.equal(h.q('.brand').textContent,masthead);
 h.set(h.field('name'),'');
 assert.equal(h.document.title,'Character sheet · ODnD');
 h.flush();const reloaded=boot();
 assert.equal(reloaded.document.title,'Character sheet · ODnD');
 storage.clear();
});

test('unnamed and non-filename character names export ODnD backups with the existing format',async()=>{
 storage.clear();const h=boot();
 for(const name of ['', '⚔️']){
  h.set(h.field('name'),name);h.action('export').click();
  const download=h.downloads.at(-1);
  assert.equal(download.name,'ODnD-character.json');
  const backup=JSON.parse(await download.blob.text());
  assert.equal(backup.format,'vara-character-sheet');
  assert.equal(h.context.CharacterState.importCharacter(JSON.stringify(backup)).name,name);
 }
 storage.clear();
});

test('rules updates pin the sheet and save ordinary pending edits before an explicit reload',async()=>{
 storage.clear();const h=boot({updates:true});await delay(0);
 assert.equal(h.context.DndCatalog.pinned,true);
 h.set(h.field('name'),'Saved before rule update',false);
 h.context.DndCatalog.announceUpdate({version:'new',requiresReload:true});
 assert.equal(h.q('#rules-update').hidden,false);assert.equal(h.context.location.reloads,0);
 h.action('reload-rules').click();assert.equal(h.context.location.reloads,1);assert.equal(saved().characters[0].name,'Saved before rule update');
});

function contextualSheet(contextRules,character={}){
 storage.clear();const seed=boot(),condition={entryId:'test-context-condition',name:'Unfamiliar circumstance',group:'Test',details:{desc:'Fixture rules.'},automation:{contextRules}};
 const fixtureCatalog=JSON.parse(JSON.stringify(catalog)),section=fixtureCatalog.find(section=>section.key==='conditions');section.entries.push(condition);
 const c=seed.context.CharacterState.normalizeCharacter({id:'context-sheet',conditions:[condition.name],...character});
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 metadata.automation.sources[condition.entryId]=condition.automation;
 return boot({catalog:fixtureCatalog,metadata});
}

test('sheet rule views and builder review display original requirement text without typed evaluator fields',()=>{
 storage.clear();const seed=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const fixtureCatalog=JSON.parse(JSON.stringify(catalog)),feat=fixtureCatalog.find(section=>section.key==='feats').entries.find(entry=>entry.name==='Arcane ritual circle'),literal='ability to cast arcane or occult spells';
 const single={name:'Renamed single-root reader fixture',entryId:'reader-single',group:'Reader fixtures',source:'reader.yaml',details:{requirements:{text:'Original single-root requirement.',casting:{kind:'spell',traditions:['arcane']}},description:'Fixture rules.'},automation:{repeatLimit:1,abilityIncrease:false}};fixtureCatalog.find(section=>section.key==='feats').entries.push(single);
 const State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixtureCatalog);let c=rules.enable(State.normalizeCharacter({id:'requirements-reader',level:1}));c.build.classId=metadata.classes.find(cls=>cls.name==='Sorcerer').id;c.build.raceId=metadata.races.find(race=>race.name==='Human').id;
 const group=rules.derive(c).choices.find(group=>group.kind==='feat');c.build.choices[group.id]=[feat.entryId];c.features=[{id:'manual-reader',entryId:single.entryId,name:single.name}];storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const h=boot({catalog:fixtureCatalog,metadata}),card=h.q('#pane-features').querySelectorAll('.list-card').find(node=>node.querySelector('summary')?.textContent.includes(feat.name));assert.ok(card);assert.equal(card.textContent.split(literal).length-1,1);assert.doesNotMatch(card.textContent,/Traditions|Kind|Casting|Text/);
 h.q('[data-tab="features"]').click();h.action('read-rule','[data-entry-id="reader-single"]').click();assert.equal(h.q('#dialog-body').textContent.split(single.details.requirements.text).length-1,1);assert.doesNotMatch(h.q('#dialog-body').textContent,/Traditions|Kind|Casting|Text/);h.action('close-dialog').click();
 h.action('builder').click();h.q('[data-builder-step="Review"]').click();assert.equal(h.q('#dialog-body').textContent.split(literal).length-1,1);assert.doesNotMatch(h.q('#dialog-body').textContent,/Traditions|Kind|Casting|Text/);
});

function actionSheet({match={field:'roll.kind',equals:'skill'},contextRules=[],choices=[],character={}}={}){
 storage.clear();const seed=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const cls=metadata.classes.find(item=>item.name==='Fighter');
 cls.features.push({id:'fixture-paid-feature',entryId:'fixture-entry',name:'Unregistered focus',level:1,details:'Fixture focus rules.',choices:[]});
 metadata.automation.sources['fixture-paid-feature']={contextRules,choices,resources:[{key:'focus',label:'Focus charges',maximum:2,restoreOn:['long']}],actions:[{key:'boost',label:'Focused effort',costs:[{resource:{kind:'declared',key:'focus'},amount:1},{resource:{kind:'restDice'},amount:1}],roll:{match,effects:{rollDice:[{count:1,sides:6}]}}}]};
 const c=seed.context.CharacterState.normalizeCharacter({id:'paid-ui',level:4,restDice:{current:3,max:4},...character,build:{enabled:true,classId:cls.id,...character.build}});
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 return boot({metadata,crypto:{randomUUID:()=>crypto.randomUUID(),getRandomValues:array=>{array.fill(0);return array;}}});
}

test('declared actions charge once only when their next qualifying roll resolves and show bonus dice',()=>{
 const h=actionSheet();const before=saved().characters[0].restDice.current;
 h.action('use-declared-action').click();assert.equal(saved().characters[0].restDice.current,before,'arming does not pay');
 h.q('[data-ability-roll="str"]').click();assert.equal(saved().characters[0].restDice.current,before,'unrelated rolls do not pay');
 h.q('[data-skill-roll="Athletics"]').click();
 assert.equal(saved().characters[0].restDice.current,before-1);assert.equal(saved().characters[0].build.actions.spent['fixture-paid-feature:resource:focus'],1);
 assert.match(h.q('#toast').textContent,/1d6.*1/);assert.match(h.q('#toast').textContent,/Focused effort/);
 assert.match(h.q('#toast').textContent,/ = 2(?:\D|$)/,'one d20 and one bonus die each rolled 1, without double adding the bonus die');
 h.q('[data-skill-roll="Athletics"]').click();assert.equal(saved().characters[0].restDice.current,before-1,'the paid benefit is consumed once');assert.doesNotMatch(h.q('#toast').textContent,/1d6/);
});

test('cancelled and unresolved paid checks retain resources and cannot execute from stale dialogs',()=>{
 const h=actionSheet({match:{all:[{field:'roll.kind',equals:'ability'},{field:'target.magical',equals:false}]}}),before=saved().characters[0].restDice.current;
 h.action('use-declared-action').click();h.q('[data-ability-roll="str"]').click();const stale=h.action('resolve-check');
 stale.click();assert.equal(saved().characters[0].restDice.current,before);assert.match(h.q('#dialog-message').textContent,/context|facts|unresolved/i);
 h.action('close-dialog').click();stale.click();assert.equal(saved().characters[0].restDice.current,before);
 h.q('[data-ability-roll="str"]').click();assert.equal(h.q('#editor-dialog').open,false,'cancellation clears the paid selection');
});

test('paid roll conflicts and changed resources do not spend until a fresh valid roll',()=>{
 const h=actionSheet({contextRules:[{label:'Conflicting normal rule',match:{field:'roll.kind',equals:'skill'},effects:{advantage:true}},{label:'Conflicting other rule',match:{field:'roll.kind',equals:'skill'},effects:{disadvantage:true}}]}),before=saved().characters[0].restDice.current;
 h.action('use-declared-action').click();h.q('[data-skill-roll="Athletics"]').click();h.action('resolve-check').click();assert.equal(saved().characters[0].restDice.current,before);
 h.set(h.q('#check-mode'),'normal');const resolve=h.action('resolve-check');resolve.click();resolve.click();assert.equal(saved().characters[0].restDice.current,before-1);
 h.action('use-declared-action').click();h.q('[data-skill-roll="Athletics"]').click();h.action('declared-resource','[data-delta="-1"]').click();h.set(h.q('#check-mode'),'normal');h.action('resolve-check').click();assert.equal(saved().characters[0].restDice.current,before-1,'stale plans do not pay the rest-die cost');
});

test('builder writes source-owned selections and preserves bounded inactive positions',()=>{
 const h=actionSheet({choices:[{key:'benefits',label:'Two benefits',type:'select',count:2,options:['spell','occult-slot','death-bonus'].map(id=>({id,name:id}))}],character:{build:{featChoices:{'fixture-paid-feature':{benefits:['spell','occult-slot','rest-die']}}}}});
 h.action('builder').click();h.q('[data-builder-step="Features"]').click();h.q('[data-task-id="source:fixture-paid-feature"]').click();const field=h.q('[data-choice-key="benefits"][data-choice-slot="0"]');assert.equal(field.value,'spell');h.set(field,'death-bonus');h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();
 assert.deepEqual(saved().characters[0].build.featChoices['fixture-paid-feature'].benefits,['death-bonus','occult-slot','rest-die']);h.action('builder').click();h.q('[data-builder-step="Features"]').click();h.q('[data-task-id="source:fixture-paid-feature"]').click();h.set(h.q('[data-choice-key="benefits"][data-choice-slot="0"]'),'');h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();assert.deepEqual(saved().characters[0].build.featChoices['fixture-paid-feature'].benefits,['','occult-slot','rest-die']);
});

test('exhausted actions and character switches cannot authorize an armed payment',()=>{
 let h=actionSheet({character:{restDice:{current:0,max:4}}});h.action('use-declared-action').click();h.q('[data-skill-roll="Athletics"]').click();
 assert.equal(saved().characters[0].restDice.current,0);assert.doesNotMatch(h.q('#toast').textContent,/1d6/);
 const seed=actionSheet({match:{all:[{field:'roll.kind',equals:'ability'},{field:'target.magical',equals:false}]}}),library=saved(),other=seed.context.CharacterState.normalizeCharacter({id:'another-ui-character',name:'Another character'});
 library.characters.push(other);storage.set(key,JSON.stringify(library));h=boot({metadata:seed.context.DND_CHARACTER_RULES});
 h.action('use-declared-action').click();h.q('[data-ability-roll="str"]').click();const stale=h.action('resolve-check');h.set(h.q('#character-picker'),other.id);stale.click();
 assert.equal(saved().activeId,other.id);assert.equal(saved().characters.find(row=>row.id==='paid-ui').restDice.current,3);assert.equal(saved().characters.find(row=>row.id===other.id).restDice.current,other.restDice.current);
 h.q('[data-skill-roll="Athletics"]').click();assert.doesNotMatch(h.q('#toast').textContent,/1d6/);
});

test('granted skill casting uses the complete current skill bonus on both the spell card and actual attack',()=>{
 const seed=actionSheet(),metadata=seed.context.DND_CHARACTER_RULES,Casting=seed.context.CharacterCasting;
 const entry=catalog.find(section=>section.key==='spells').entries.find(entry=>{const info=Casting.spellInfo(entry);return info.level===0 && info.tradition==='mystic' && info.simpleAttack && /spell attack/i.test(entry.details.effect || '');});assert.ok(entry);
 metadata.automation.sources['fixture-paid-feature']={choices:[{key:'song-skill',label:'Casting skill',type:'select',count:1,options:[{id:'Performance',name:'Performance'},{id:'Insight',name:'Insight'}]},{key:'learn-song',label:'Spell',type:'spell',count:1,level:0,traditions:['mystic'],grantSpell:{skillChoice:'song-skill',resource:'free'}}]};
 const library=saved(),c=library.characters[0];c.level=1;c.abilities.cha=14;c.training.skills.Performance=2;c.training.skillBonuses.Performance=1;c.build.featChoices['fixture-paid-feature']={'song-skill':['Performance'],'learn-song':[entry.entryId]};storage.set(key,JSON.stringify(library));
 const h=boot({metadata});assert.match(h.q('[data-spell-card]').textContent,/Spell attack \+9/);h.action('cast-known-spell').click();assert.match(h.q('#toast').textContent,/\+ 9 =/);
});

test('a paid action and attack spell sharing the last rest die cannot partially pay either cost',()=>{
 const seed=boot(),Casting=seed.context.CharacterCasting,entry=catalog.find(section=>section.key==='spells').entries.find(entry=>{const info=Casting.spellInfo(entry);return info.level===1 && info.simpleAttack && /spell attack/i.test(entry.details.effect || '');});assert.ok(entry);
 const h=actionSheet({match:{field:'roll.kind',equals:'attack'},choices:[{key:'learn-paid',label:'Spell',type:'spell',count:1,level:1,traditions:['arcane','mystic','oath','occult'],grantSpell:{ability:'int',resource:'restDice'}}],character:{restDice:{current:1,max:4},build:{featChoices:{'fixture-paid-feature':{'learn-paid':[entry.entryId]}}}}});
 assert.equal(h.action('cast-known-spell').getAttribute('disabled'),null,'the spell alone can use the last die');h.action('use-declared-action').click();h.action('cast-known-spell').click();const c=saved().characters[0];assert.equal(c.restDice.current,1);assert.equal(c.build.actions.spent['fixture-paid-feature:resource:focus'] ?? 0,0);assert.match(h.q('#toast').textContent,/unavailable|rest di(?:e|ce)|resource/i);
});

test('real skill rolls resolve owned contextual advantage and retain fatigue',()=>{
 const h=contextualSheet([{label:'Unfamiliar skill rule',match:{field:'roll.kind',equals:'skill'},effects:{advantage:true,rollBonus:3}}],{build:{health:{fatigue:1}}});
 h.q('[data-skill-roll="Athletics"]').click();
 assert.match(h.q('#toast').textContent,/advantage.*d20.*,/i);
 assert.match(h.q('#toast').textContent,/Unfamiliar skill rule/);
 assert.match(h.q('#toast').textContent,/− 1 Fatigue/);
 assert.equal(h.q('#editor-dialog').open,false,'fully known rules do not open a context form');
});

test('a roll gathers only unresolved relevant facts and distinguishes unknown from nonmagical',()=>{
 const h=contextualSheet([{label:'Object check',match:{all:[{field:'roll.kind',equals:'ability'},{field:'target.kind',equals:'object'},{field:'target.magical',equals:false}]},effects:{advantage:true}}]);
 h.q('[data-ability-roll="str"]').click();
 assert.equal(h.q('#editor-dialog').open,true);
 assert.ok(h.q('[data-check-field="target.kind"]'));assert.ok(h.q('[data-check-field="target.magical"]'));
 assert.equal(h.q('#dialog-body').querySelector('[data-check-field="target.attended"]'),null);
 assert.match(h.q('#dialog-body').textContent,/Unresolved.*Object check/);
 h.set(h.q('[data-check-field="target.kind"]'),'object');h.set(h.q('[data-check-field="target.magical"]'),'false');
 h.action('resolve-check').click();assert.match(h.q('#toast').textContent,/advantage/);
});

test('opposing roll modes require a table ruling and plain rolls retain compact controls',()=>{
 const h=contextualSheet([{label:'Advantage source',match:{field:'roll.kind',equals:'save'},effects:{advantage:true}},{label:'Disadvantage source',match:{field:'roll.kind',equals:'save'},effects:{disadvantage:true}}]);
 h.q('[data-save-roll="dex"]').click();assert.equal(h.q('#editor-dialog').open,true);
 h.action('resolve-check').click();assert.match(h.q('#dialog-message').textContent,/ruling|choose/i);
 h.set(h.q('#check-mode'),'normal');h.action('resolve-check').click();assert.match(h.q('#toast').textContent,/normal/);
 h.q('[data-ability-roll="str"]').click();assert.equal(h.q('#editor-dialog').open,false);
 h.action('roll-options').click();h.q('[data-ability-roll="str"]').click();assert.equal(h.q('#editor-dialog').open,true);
 assert.equal(h.q('#dialog-body').querySelectorAll('[data-check-field]').length,0);
});

test('block and death save rolls carry their types through the real controls',()=>{
 const h=contextualSheet([{label:'Block circumstance',match:{field:'roll.kind',equals:'block'},effects:{rollBonus:2}},{label:'Death circumstance',match:{field:'roll.kind',equals:'death-save'},effects:{rollBonus:3}}]);
 h.q('[data-roll-kind="block"]').click();assert.match(h.q('#toast').textContent,/Applied:.*Block circumstance/);assert.doesNotMatch(h.q('#toast').textContent,/Death circumstance/);
 h.q('[data-roll-kind="death-save"]').click();assert.match(h.q('#toast').textContent,/Applied:.*Death circumstance/);assert.doesNotMatch(h.q('#toast').textContent,/Block circumstance/);
});

test('generated attack damage resolves typed bonuses and object multipliers without changing health',()=>{
 const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const entry=catalog.find(section=>section.key==='items').entries.find(entry=>entry.details.damage && /hammer/i.test(entry.name));assert.ok(entry);
 const h=contextualSheet([{label:'Unfamiliar damage rule',match:{all:[{field:'roll.kind',equals:'attack'},{field:'target.kind',equals:'object'},{field:'target.magical',equals:false}]},effects:{damageBonus:{amount:2,type:'force'},damageMultiplier:{factor:2,scope:'total'}}}],{resources:{hp:{current:9,max:9}},build:{enabled:true,classId:metadata.classes.find(cls=>cls.name==='Fighter').id},inventory:[{id:'hammer-fixture',name:entry.name,entryId:entry.entryId,quantity:1,equipped:true}]});
 const before=saved().characters[0].resources.hp.current;
 h.action('resolve-attack-damage').click();h.set(h.q('#check-damage'),'10');h.set(h.q('[data-check-field="target.kind"]'),'object');h.set(h.q('[data-check-field="target.magical"]'),'false');h.action('resolve-check').click();
 assert.match(h.q('#toast').textContent,/force.*12 × 2 = 24 before target reductions/);assert.equal(saved().characters[0].resources.hp.current,before);
});

test('newly matched multiple damage multipliers expose an explicit ruling',()=>{
 const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const entry=catalog.find(section=>section.key==='items').entries.find(entry=>entry.details.damage && /hammer/i.test(entry.name));
 const h=contextualSheet([2,3].map(factor=>({label:'Multiplier '+factor,match:{field:'target.kind',equals:'object'},effects:{damageMultiplier:{factor,scope:'total'}}})),{build:{enabled:true,classId:metadata.classes.find(cls=>cls.name==='Fighter').id},inventory:[{id:'hammer-fixture',name:entry.name,entryId:entry.entryId,quantity:1,equipped:true}]});
 h.action('resolve-attack-damage').click();h.set(h.q('#check-damage'),'10');h.set(h.q('[data-check-field="target.kind"]'),'object');
 h.action('resolve-check').click();assert.match(h.q('#dialog-message').textContent,/multiplier ruling/i);
 h.set(h.q('#check-multiplier'),'3');h.action('resolve-check').click();assert.match(h.q('#toast').textContent,/10 × 3 = 30/);
});

test('contextual spell attack rolls keep manual attack overrides and spend the chosen slot',()=>{
 const seed=boot(),Casting=seed.context.CharacterCasting,entry=catalog.find(section=>section.key==='spells').entries.find(entry=>Casting.spellInfo(entry).level===1 && Casting.spellInfo(entry).simpleAttack && /\bspell attack\b/i.test(entry.details.effect || ''));assert.ok(entry);
 const h=contextualSheet([{label:'Spell-only circumstance',match:{all:[{field:'roll.kind',equals:'attack'},{field:'attack.mode',equals:'spell'}]},effects:{rollBonus:3}}],{combat:{spellAttackOverride:7},spells:[{id:'context-spell',entryId:entry.entryId,name:entry.name,prepared:true}],spellSlots:[{level:1,current:2,max:2}]});
 h.action('cast-known-spell').click();assert.match(h.q('#toast').textContent,/\+ 10.*Spell-only circumstance/);assert.equal(saved().characters[0].spellSlots[0].current,1);
});

test('cancelling an attack spell context keeps its slot and a resolved retry spends it once',()=>{
 const seed=boot(),Casting=seed.context.CharacterCasting,entry=catalog.find(section=>section.key==='spells').entries.find(entry=>Casting.spellInfo(entry).level===1 && Casting.spellInfo(entry).simpleAttack && /\bspell attack\b/i.test(entry.details.effect || ''));assert.ok(entry);
 const h=contextualSheet([{label:'Spell target circumstance',match:{all:[{field:'attack.mode',equals:'spell'},{field:'target.magical',equals:false}]},effects:{rollBonus:1}}],{spells:[{id:'pending-spell',entryId:entry.entryId,name:entry.name,prepared:true}],spellSlots:[{level:1,current:2,max:2}]});
 h.action('cast-known-spell').click();assert.equal(h.q('#editor-dialog').open,true);assert.equal(saved().characters[0].spellSlots[0].current,2);h.action('close-dialog').click();assert.equal(saved().characters[0].spellSlots[0].current,2);
 h.action('cast-known-spell').click();h.set(h.q('[data-check-field="target.magical"]'),'false');const resolve=h.action('resolve-check');resolve.click();resolve.click();assert.equal(saved().characters[0].spellSlots[0].current,1);
});

test('saved condition names load their mechanics before the sheet accepts rolls',async()=>{
 storage.clear();const seed=boot(),c=seed.context.CharacterState.normalizeCharacter({id:'lazy-condition',conditions:['Poisoned']});storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const h=boot({lazy:true});await delay(0);assert.ok(h.requests.includes('conditions'));
});

test('context tags offer choices from matching rules and explicit none remains a known empty list',()=>{
 const h=contextualSheet([{label:'Circumstance rule',match:{all:[{field:'roll.kind',equals:'ability'},{field:'roll.tags',equals:'break-object'}]},effects:{advantage:true}}]);
 h.q('[data-ability-roll="str"]').click();
 const suggestions=h.q('[data-check-suggestion="roll.tags"]');assert.match(suggestions.textContent,/Break object/);
 h.set(suggestions,'break-object');h.action('resolve-check').click();assert.match(h.q('#toast').textContent,/advantage/);
 h.q('[data-ability-roll="str"]').click();h.set(h.q('[data-check-field="roll.tags"]'),'none');h.action('resolve-check').click();
 assert.match(h.q('#toast').textContent,/normal/);assert.doesNotMatch(h.q('#toast').textContent,/Unresolved/);
});

test('an announced rules update keeps an unfinished builder draft open until saved or cancelled',async()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,h=boot({updates:true,metadata});await delay(0);
 h.action('new').click();h.set(h.q('[data-builder-path="name"]'),'Unfinished builder draft',false);
 const before=storage.get(key);h.context.DndCatalog.announceUpdate({version:'new',requiresReload:true});h.action('reload-rules').click();
 assert.equal(h.context.location.reloads,0);assert.equal(h.q('#editor-dialog').open,true);assert.equal(h.q('[data-builder-path="name"]').value,'Unfinished builder draft');
 assert.equal(storage.get(key),before);assert.match(h.q('#toast').textContent,/finish|save|cancel|close/i);
 h.action('builder-cancel').click();h.action('reload-rules').click();assert.equal(h.context.location.reloads,1);
});

test('rules reload is blocked when a pending character edit cannot be stored',async()=>{
 storage.clear();const h=boot({updates:true});await delay(0);const before=storage.get(key);
 h.set(h.field('name'),'Retain this unsaved character',false);h.context.localStorage.setItem=()=>{throw new Error('Quota exceeded');};
 h.context.DndCatalog.announceUpdate({version:'new',requiresReload:true});h.action('reload-rules').click();
 assert.equal(h.context.location.reloads,0);assert.equal(storage.get(key),before);assert.equal(h.field('name').value,'Retain this unsaved character');
 assert.match(h.q('#toast').textContent,/backup/i);
});

const recoveryDrafts=()=>[...storage].filter(([key])=>key.startsWith('vara.character-draft.v1.'));
const recoveryMetadata=()=>({classes:[{id:'recovery-owner',name:'Recovery fixture class',hitDie:'d8',features:[],archetypeLevels:[],castingAbilities:[],proficiencies:{},skillChoice:{count:0,options:[]}}]});

function pointerGesture(h,downTarget,from=[20,20],upTarget=downTarget,to=from){
 const pointer={pointerId:1,pointerType:'mouse',isPrimary:true,button:0};
 h.fire(downTarget,'pointerdown',{...pointer,buttons:1,clientX:from[0],clientY:from[1]});
 h.fire(upTarget,'pointerup',{...pointer,buttons:0,clientX:to[0],clientY:to[1]});
 h.fire(upTarget,'click',{...pointer,detail:1,clientX:to[0],clientY:to[1]});
}

for(const action of ['builder','new'])test(`outside dismissal cancels ${action} through its draft route and preserves unrelated recovery`,()=>{
 storage.clear();const h=boot({metadata:recoveryMetadata()}),before=storage.get(key),store=h.context.CharacterDrafts.create({storage:()=>h.context.localStorage}),unrelated=store.write({character:h.context.CharacterState.createCharacter(),isNew:true,stage:'Class'}).entry;
 const opener=h.action(action);opener.focus();opener.click();h.set(h.q('[data-builder-path="name"]'),'Only an isolated draft',false);assert.equal(recoveryDrafts().length,2);
 const dialog=h.q('#editor-dialog');pointerGesture(h,dialog,[150,150]);assert.equal(dialog.open,true,'dialog padding is inside');
 pointerGesture(h,h.q('[data-builder-path="name"]'),[200,200],dialog,[20,20]);assert.equal(dialog.open,true,'selection dragging from inside does not dismiss');
 pointerGesture(h,dialog);assert.equal(dialog.open,false);assert.equal(storage.get(key),before);assert.deepEqual(recoveryDrafts(),[[unrelated.key,unrelated.raw]]);
 assert.equal(h.document.activeElement,action==='new'?h.q('.sheet-menu').querySelector('summary'):opener);
});

test('outside dismissal commits ordinary pending numeric edits and returns focus to their trigger',()=>{
 storage.clear();const h=boot(),opener=h.action('identity');opener.focus();opener.click();const level=h.field('level');level.focus();h.set(level,'4',false);assert.equal(saved().characters[0].level,1);
 pointerGesture(h,h.q('#editor-dialog'));assert.equal(h.q('#editor-dialog').open,false);assert.equal(saved().characters[0].level,4);assert.equal(h.document.activeElement,opener);
});

test('outside dismissal keeps recovery candidates and cancels an unfinished asynchronous Resume',async()=>{
 storage.clear();const metadata=recoveryMetadata(),owner=boot({metadata});owner.action('new').click();owner.set(owner.q('[data-builder-path="name"]'),'Recover later',false);const before=recoveryDrafts();let resolve;
 const pending=new Promise(done=>{resolve=done;}),h=boot({metadata,lazy:true,delay:key=>key==='spells'?pending:Promise.resolve()});await delay(0);
 assert.match(h.q('#dialog-title').textContent,/Interrupted/);h.action('resume-builder-draft').click();pointerGesture(h,h.q('#editor-dialog'));assert.equal(h.q('#editor-dialog').open,false);assert.deepEqual(recoveryDrafts(),before);
 resolve();await delay(0);assert.equal(h.q('#editor-dialog').open,false,'the dismissed Resume request cannot reopen the builder');assert.deepEqual(recoveryDrafts(),before);
});

test('outside dismissal of paid roll context keeps resources and restores a replacement trigger after render',()=>{
 const h=actionSheet({match:{all:[{field:'roll.kind',equals:'ability'},{field:'target.magical',equals:false}]}}),before=saved().characters[0].restDice.current;
 h.action('use-declared-action').click();const opener=h.q('[data-ability-roll="str"]');opener.focus();opener.click();const stale=h.action('resolve-check');
 pointerGesture(h,h.q('#editor-dialog'));assert.equal(h.q('#editor-dialog').open,false);assert.equal(saved().characters[0].restDice.current,before);assert.equal(h.document.activeElement,h.q('[data-ability-roll="str"]'));assert.equal(opener.isConnected,false);
 stale.click();assert.equal(saved().characters[0].restDice.current,before);h.q('[data-ability-roll="str"]').click();assert.equal(h.q('#editor-dialog').open,false,'the abandoned paid selection is cleared');
});

test('More outside dismissal keeps inside clicks and drag selection open and returns hidden menu focus to summary',()=>{
 storage.clear();const h=boot(),menu=h.q('.sheet-menu'),summary=menu.querySelector('summary');menu.open=true;summary.focus();
 pointerGesture(h,h.q('.sheet-menu-content'),[800,200]);assert.equal(menu.open,true,'absolute-positioned menu content belongs to the menu');
 pointerGesture(h,h.q('.sheet-menu-content'),[800,200],h.document.body,[20,20]);assert.equal(menu.open,true,'a gesture that started inside is retained');
 h.action('new').focus();pointerGesture(h,h.document.body);assert.equal(menu.open,false);assert.equal(h.document.activeElement,summary);
});

test('More outside dismissal preserves external button focus and its normal click action',()=>{
 storage.clear();const h=boot(),menu=h.q('.sheet-menu'),opener=h.action('identity');menu.open=true;opener.focus();pointerGesture(h,opener);
 assert.equal(menu.open,false);assert.equal(h.q('#editor-dialog').open,true);assert.equal(h.q('#dialog-title').textContent,'Edit character');pointerGesture(h,h.q('#editor-dialog'));assert.equal(h.document.activeElement,opener);
});

test('More dismissal leaves a covering native modal alone and Escape returns menu focus to summary',()=>{
 storage.clear();const h=boot(),menu=h.q('.sheet-menu'),summary=menu.querySelector('summary');menu.open=true;h.action('identity').click();
 pointerGesture(h,h.q('#dialog-body'),[150,150]);assert.equal(menu.open,true);assert.equal(h.q('#editor-dialog').open,true);
 pointerGesture(h,h.q('#editor-dialog'));assert.equal(menu.open,true,'dismissing the covering modal leaves the underlying menu');assert.equal(h.q('#editor-dialog').open,false);
 const item=h.action('new');item.focus();h.fire(item,'keydown',{key:'Escape'});assert.equal(menu.open,false);assert.equal(h.document.activeElement,summary);
});

test('interrupted new builder drafts require explicit recovery and resume their stage as a separate saved character',()=>{
 storage.clear();const metadata=recoveryMetadata(),first=boot({metadata}),before=storage.get(key);
 first.action('new').click();first.set(first.q('[data-builder-path="name"]'),'Interrupted new character',false);first.q('[data-builder-step="Class"]').click();
 assert.equal(storage.get(key),before,'draft edits never save a sheet');assert.equal(recoveryDrafts().length,1);
 const reopened=boot({metadata});assert.match(reopened.q('#dialog-title').textContent,/interrupted|draft/i);assert.match(reopened.q('#dialog-body').textContent,/recovered copy|separate copy/i);
 assert.notEqual(reopened.q('#character-name').value,'Interrupted new character');assert.equal(storage.get(key),before);
 reopened.action('resume-builder-draft').click();assert.match(reopened.q('#dialog-title').textContent,/Class/);assert.equal(recoveryDrafts().length,1);
 reopened.q('[data-builder-step="Ancestry"]').click();assert.equal(reopened.q('[data-builder-path="name"]').value,'Interrupted new character');
 reopened.q('[data-builder-step="Review"]').click();reopened.action('builder-finish').click();
 assert.equal(saved().characters.length,2);assert.equal(saved().characters.find(c=>c.id===saved().activeId).name,'Interrupted new character');assert.equal(recoveryDrafts().length,0);
});

test('recovered existing drafts preserve wounds and rest spending and never overwrite a newer saved sheet',()=>{
 storage.clear();const metadata=recoveryMetadata(),seed=boot({metadata}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,catalog);
 let c=rules.enable(State.normalizeCharacter({id:'recovery-original',name:'Original sheet'}));c.build.classId='recovery-owner';c=rules.reconcile(c);c.resources.hp.current=1;c.restDice.current=0;
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const first=boot({metadata});first.action('builder').click();first.set(first.q('[data-builder-path="name"]'),'Recovered edits',false);
 c.notes='Newer edit in another tab';storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const reopened=boot({metadata});reopened.action('resume-builder-draft').click();reopened.q('[data-builder-step="Review"]').click();reopened.action('builder-finish').click();
 const result=saved(),original=result.characters.find(item=>item.id===c.id),copy=result.characters.find(item=>item.id===result.activeId);
 assert.equal(original.name,'Original sheet');assert.equal(original.notes,'Newer edit in another tab');assert.notEqual(copy.id,c.id);assert.equal(copy.name,'Recovered edits');assert.equal(copy.resources.hp.current,1);assert.equal(copy.restDice.current,0);assert.equal(result.characters.length,2);
});

test('two tabs resuming one recovery snapshot create independent drafts and cancel removes only its owned draft',()=>{
 storage.clear();const metadata=recoveryMetadata(),seed=boot({metadata});seed.action('new').click();seed.set(seed.q('[data-builder-path="name"]'),'Shared interrupted draft',false);
 const left=boot({metadata}),right=boot({metadata});left.action('resume-builder-draft').click();right.action('resume-builder-draft').click();assert.equal(recoveryDrafts().length,2);
 left.set(left.q('[data-builder-path="name"]'),'Left recovery',false);right.set(right.q('[data-builder-path="name"]'),'Right recovery',false);
 left.action('builder-cancel').click();assert.equal(recoveryDrafts().length,1);assert.equal(JSON.parse(recoveryDrafts()[0][1]).character.name,'Right recovery');
 right.q('[data-builder-step="Review"]').click();right.action('builder-finish').click();assert.equal(recoveryDrafts().length,0);assert.equal(saved().characters.find(c=>c.id===saved().activeId).name,'Right recovery');
});

for(const action of ['resume-builder-draft','discard-builder-draft'])test(`recovery ${action} preserves a source owner's simultaneous newer snapshot`,()=>{
 storage.clear();const metadata=recoveryMetadata(),owner=boot({metadata});owner.action('new').click();owner.set(owner.q('[data-builder-path="name"]'),'Original snapshot',false);
 const [sourceKey]=recoveryDrafts()[0],other=boot({metadata}),get=other.context.localStorage.getItem;let changed=false;
 other.context.localStorage.getItem=name=>{const raw=get(name);if(name===sourceKey && !changed){changed=true;owner.set(owner.q('[data-builder-path="name"]'),'Newer owner snapshot',false);}return raw;};
 other.action(action).click();assert.equal(changed,true);const latest=recoveryDrafts().find(([,raw])=>JSON.parse(raw).character.name==='Newer owner snapshot');assert.ok(latest,'the original tab recovery survives an interleaved read/remove');assert.notEqual(latest[0],sourceKey);
 if(action==='resume-builder-draft')other.action('builder-cancel').click();
 assert.deepEqual(recoveryDrafts(),[latest]);owner.action('builder-cancel').click();assert.equal(recoveryDrafts().length,0);
});

test('resuming a draft at the recovery count limit replaces only its immutable source slot',()=>{
 storage.clear();const metadata=recoveryMetadata(),owner=boot({metadata});owner.action('new').click();owner.set(owner.q('[data-builder-path="name"]'),'At capacity recovery',false);
 const [sourceKey,raw]=recoveryDrafts()[0],record=JSON.parse(raw),store=owner.context.CharacterDrafts.create({storage:()=>owner.context.localStorage,rulesVersion:'test-rules'}),others=[];
 for(let index=1;index<owner.context.CharacterDrafts.limits.records;index++)others.push(store.write({...record,character:{...record.character,name:'Unrelated recovery '+index}}).entry);
 assert.ok(others.every(Boolean));const h=boot({metadata});h.action('resume-builder-draft','[aria-label="Resume At capacity recovery"]').click();assert.equal(recoveryDrafts().length,owner.context.CharacterDrafts.limits.records);assert.equal(storage.has(sourceKey),false);
 h.action('builder-cancel').click();assert.equal(recoveryDrafts().length,others.length);for(const entry of others)assert.equal(storage.get(entry.key),entry.raw);
});

test('corrupt recovery drafts can only be explicitly discarded and Later retains recovery data',()=>{
 storage.clear();const metadata=recoveryMetadata(),seed=boot({metadata}),prefix=seed.context.CharacterDrafts.prefix;
 storage.set(prefix+'broken','{bad');storage.set(prefix+'future',JSON.stringify({version:99}));const before=storage.get(key),h=boot({metadata});
 assert.equal(h.document.querySelector('[data-action="resume-builder-draft"]'),null);assert.match(h.q('#dialog-body').textContent,/cannot be read|unsupported/i);
 h.action('later-builder-drafts').click();assert.equal(recoveryDrafts().length,2);assert.equal(h.q('#editor-dialog').open,false);
 const reopened=boot({metadata});reopened.action('discard-builder-draft').click();assert.equal(recoveryDrafts().length,1);reopened.action('discard-builder-draft').click();assert.equal(recoveryDrafts().length,0);assert.equal(storage.get(key),before);
});

test('recovery storage failure keeps builder edits usable and cancellation preserves unrelated recovery drafts',()=>{
 storage.clear();const metadata=recoveryMetadata(),other=boot({metadata});other.action('new').click();other.set(other.q('[data-builder-path="name"]'),'Unrelated tab draft',false);const prior=recoveryDrafts()[0];
 const h=boot({metadata});h.action('later-builder-drafts').click();h.context.localStorage.setItem=()=>{throw new Error('Quota');};h.action('new').click();
 h.set(h.q('[data-builder-path="name"]'),'Unstored draft',false);assert.match(h.q('#toast').textContent,/draft recovery.*unavailable|cannot.*recover/i);
 h.action('builder-cancel').click();assert.deepEqual(recoveryDrafts(),[prior]);
});

test('a failed sheet save retains its recovery draft and can be resumed after reloading',()=>{
 storage.clear();const metadata=recoveryMetadata(),h=boot({metadata}),before=storage.get(key);h.action('new').click();h.set(h.q('[data-builder-path="name"]'),'Keep after failed save',false);h.q('[data-builder-step="Review"]').click();
 h.context.localStorage.setItem=(name,value)=>{if(name===key)throw new Error('Sheet quota');storage.set(name,value);};h.action('builder-finish').click();
 assert.equal(storage.get(key),before);assert.equal(recoveryDrafts().length,1);assert.equal(h.q('#editor-dialog').open,false);assert.equal(h.q('#character-name').value,'Keep after failed save');
 const reopened=boot({metadata});reopened.action('resume-builder-draft').click();reopened.action('builder-finish').click();assert.equal(recoveryDrafts().length,0);assert.equal(saved().characters.find(c=>c.id===saved().activeId).name,'Keep after failed save');
});

test('removed rules leave recovery choices dormant without preventing a separate incomplete save',()=>{
 storage.clear();const metadata=recoveryMetadata(),h=boot({metadata});h.action('new').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-path="build.classId"]'),'recovery-owner');h.q('[data-builder-step="Review"]').click();
 const [draftKey,raw]=recoveryDrafts()[0],record=JSON.parse(raw);record.rulesVersion='earlier-rules';storage.set(draftKey,JSON.stringify(record));
 const reopened=boot({metadata:{classes:[]}});reopened.action('resume-builder-draft').click();assert.match(reopened.q('#dialog-body').textContent,/Choose a class/);reopened.action('builder-finish').click();
 const result=saved().characters.find(c=>c.id===saved().activeId);assert.equal(result.build.classId,'recovery-owner');assert.equal(recoveryDrafts().length,0);assert.equal(saved().characters.length,2);
});

test('older-rule recovery loads its referenced rules before opening and permits retry after a failed download',async()=>{
 storage.clear();const metadata=recoveryMetadata(),seed=boot({metadata});seed.action('new').click();seed.q('[data-builder-step="Review"]').click();
 const [draftKey,raw]=recoveryDrafts()[0],record=JSON.parse(raw);record.rulesVersion='earlier-rules';storage.set(draftKey,JSON.stringify(record));
 let fail=true;const h=boot({metadata,lazy:true,delay:key=>key==='spells' && fail?Promise.reject(new Error('Recovery spell download failed')):Promise.resolve()});await delay(0);
 assert.match(h.q('#dialog-body').textContent,/earlier rules|rules changed/i);h.action('resume-builder-draft').click();await delay(0);
 assert.match(h.q('#toast').textContent,/Recovery spell download failed/);assert.equal(recoveryDrafts()[0][0],draftKey);assert.ok(h.action('resume-builder-draft'));
 fail=false;h.action('resume-builder-draft').click();await delay(0);assert.match(h.q('#dialog-title').textContent,/Review/);assert.ok(h.requests.includes('spells'));assert.notEqual(recoveryDrafts()[0][0],draftKey);h.action('builder-cancel').click();
});

test('configured skills, ability labels and condition recovery appear in the actual sheet controls',()=>{
 storage.clear();const seed=boot(),config=JSON.parse(JSON.stringify(seed.context.RulesConfig.values));
 config.skills.Astronomy='int';config.skills.Nature='wis';config.abilities.int='Intellect';config.proficiency={base:5,levelsPerIncrease:2};config.conditions.fatigue={...config.conditions.fatigue,name:'Weariness',maximum:11,longRestClears:false};
 storage.clear();const h=boot({configuration:config});assert.match(h.q('#pane-sheet').textContent,/Astronomy/);assert.match(h.q('#pane-sheet').textContent,/Intellect/);
 h.set(h.field('training.skills.Astronomy'),'1');h.flush();assert.equal(saved().characters[0].training.skills.Astronomy,1);
 assert.equal(h.context.CharacterRules.skillAbilities.Nature,'wis');assert.equal(h.context.CharacterState.proficiencyBonus(3),6);
 const character=seed.context.CharacterState.normalizeCharacter({id:'configured-recovery',build:{enabled:true,health:{fatigue:3}}});storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));
 const active=boot({configuration:config});assert.equal(active.field('build.health.fatigue').max,'11');assert.match(active.q('#pane-sheet').textContent,/Weariness/);
 active.action('long-rest').click();assert.equal(active.field('build.health.fatigue').value,'3');assert.match(active.q('#toast').textContent,/Weariness retained/);
});

test('configured display labels remain literal text in every ability control',()=>{
 storage.clear();const seed=boot(),config=JSON.parse(JSON.stringify(seed.context.RulesConfig.values));config.abilities.int='<img src=x onerror=alert(1)>';
 storage.clear();const h=boot({configuration:config});assert.match(h.q('#pane-sheet').textContent,/<img src=x onerror=alert\(1\)>/);
 assert.equal(h.q('#pane-sheet').querySelectorAll('img').length,0);
});

test('breastplate AC and its visible Bulk explanation update on equip, ability changes and reload',()=>{
 storage.clear();const init=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,State=init.context.CharacterState,rules=init.context.CharacterRules.create(metadata,catalog);
 let c=rules.enable(State.normalizeCharacter({id:'armor-ui',abilities:{str:10,dex:14},inventory:[{id:'breastplate',name:'Plated leather breastplate',entryId:JSON.stringify(['items','Medium armor','Plated leather breastplate']),quantity:1,equipped:true}]}));
 c.build.classId=metadata.classes.find(cls=>cls.name==='Fighter').id;c=rules.reconcile(c);storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 let h=boot({metadata});const ac=()=>h.q('[data-combat-value="armorClass"]').textContent;
 assert.equal(ac(),'11');assert.equal(h.q('[data-block-check]').textContent,'+5');assert.match(h.q('#armor-defence').textContent,/Bulk 3: removes 2 Dexterity AC; Strength modifier \+0.*-3 AC/);
 assert.equal(h.q('#armor-defence').querySelector('details').open,false,'the penalty is visible even with the breakdown closed');
 h.q('[data-tab="gear"]').click();h.set(h.field('inventory.0.equipped'),false);assert.equal(ac(),'12');assert.doesNotMatch(h.q('#armor-defence').textContent,/Strength modifier \+0/);
 h.set(h.field('inventory.0.equipped'),true);assert.equal(ac(),'11');h.flush();h=boot({metadata});assert.equal(ac(),'11');
 h.set(h.field('abilities.str'),'16');assert.equal(ac(),'14');assert.equal(h.q('[data-block-check]').textContent,'+6');assert.equal(h.q('[data-block-ability]').textContent,'STR');assert.match(h.q('#armor-defence').textContent,/Strength covers the Bulk penalty/);
 h.set(h.field('abilities.dex'),'20');assert.equal(ac(),'16');assert.equal(h.q('[data-block-check]').textContent,'+8');h.flush();h=boot({metadata});assert.equal(ac(),'16');
});

function spellEffectSheet(){
 storage.clear();
 const init=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const {CharacterState:State,CharacterRules,CharacterCasting:Casting}=init.context;
 const fixture=JSON.parse(JSON.stringify(catalog)),spells=fixture.find(section=>section.key==='spells').entries;
 const entry=spells.find(item=>Casting.spellInfo(item).tradition==='arcane' && Casting.spellInfo(item).level===1);
 const hostile='Rain & "wind" <img src=x>';
 entry.effectChoices=['Echo',hostile];
 const before=JSON.stringify(entry),rules=CharacterRules.create(metadata,fixture);
 const wizard=metadata.classes.find(cls=>cls.name==='Wizard'),sorcerer=metadata.classes.find(cls=>cls.name==='Sorcerer');
 const row={entryId:Casting.spellId(entry),name:entry.name,prepared:true,onBar:true};
 let c=rules.enable(State.normalizeCharacter({id:'books',level:3}));
 c.build.classId=wizard.id;c.build.classOrder=[wizard.id,sorcerer.id,sorcerer.id];
 c.spells=[{...row,id:'first',classId:wizard.id,knownEffects:['Echo','Retired choice']},{...row,id:'second',classId:sorcerer.id}];
 c=rules.reconcile(c);
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const open=()=>{const h=boot({metadata,catalog:fixture,trackRuleCalculations:true});h.q('[data-tab="spells"]').click();return h;};
 return {open,entry,before,hostile};
}

test('known spell effects use the spellbook owner, keep focus and casting level and survive edits and reload',()=>{
 const {open,entry,before,hostile}=spellEffectSheet();let h=open();
 const card=(id,pane='spells')=>h.q('#pane-'+pane).querySelector('[data-spell-card="'+id+'"]');
 const first=card('first'),second=card('second'),field=second.querySelector('fieldset.spell-effect-choices');
 assert.ok(field,'the opted-in spell has a checklist');
 assert.equal(field.querySelectorAll('label.spell-effect-choice').length,2);
 assert.match(field.querySelector('legend').textContent,/Known effects.*0 of 2/);
 assert.deepEqual(first.querySelectorAll('[data-spell-effect]').map(input=>input.checked),[true,false]);
 assert.doesNotMatch(first.textContent+card('first','sheet').textContent,/Retired choice/);
 const select=second.querySelector('[data-spell-option]'),upcast=select.querySelectorAll('option').find(option=>/^Level 2/.test(option.textContent));
 h.set(select,upcast.value);
 const checkbox=field.querySelectorAll('input[type="checkbox"]')[1];
 assert.equal(checkbox.value,hostile);assert.ok(field.textContent.includes(hostile));assert.equal(field.querySelector('img'),null);
 checkbox.focus();h.set(checkbox,true);
 assert.equal(h.document.activeElement,checkbox);assert.ok(checkbox.isConnected && select.isConnected);
 assert.equal(select.value,upcast.value);assert.match(field.querySelector('legend').textContent,/1 of 2/);
 assert.deepEqual(saved().characters[0].spells.map(row=>row.knownEffects),[['Echo','Retired choice'],[hostile]]);
 assert.ok(card('second','sheet').textContent.includes(hostile));assert.equal(card('second','sheet').querySelector('fieldset.spell-effect-choices'),null);
 assert.equal(card('first','sheet').textContent.includes(hostile),false);
 const reconciled=h.ruleCalculations.reconcile;h.fire(checkbox,'change');assert.equal(h.ruleCalculations.reconcile,reconciled);
 const other=field.querySelector('[data-spell-effect]');h.set(other,true);
 assert.match(field.querySelector('legend').textContent,/2 of 2/);
 assert.ok(card('second','sheet').textContent.includes('Echo, '+hostile));
 h.set(other,false);
 h.action('edit-item','[data-list="spells"][data-index="1"]').click();h.set(h.field('spells.1.notes'),'My notes');h.action('done').click();
 h=open();
 assert.equal(saved().characters[0].spells[1].notes,'My notes');
 assert.equal(card('second','sheet').querySelector('img'),null);assert.ok(card('second','sheet').textContent.includes(hostile));
 const boxes=card('second').querySelectorAll('[data-spell-effect]');
 assert.deepEqual(boxes.map(input=>input.checked),[false,true]);
 h.set(boxes[1],false);assert.equal(card('second','sheet').textContent.includes(hostile),false);
 assert.deepEqual(saved().characters[0].spells[1].knownEffects,[]);
 h.set(card('first').querySelector('[data-spell-effect]'),false);
 assert.deepEqual(saved().characters[0].spells[0].knownEffects,['Retired choice']);
 assert.equal(JSON.stringify(entry),before);
});

test('known spell effects ignore stale or forged changes and stay hidden for spells without current choices',()=>{
 const {open,entry}=spellEffectSheet();let h=open();
 const box=h.q('#pane-spells').querySelector('[data-spell-card="second"]').querySelector('[data-spell-effect]');
 assert.ok(box,'checkbox exists for the declared option');
 const original=storage.get(key);box.value='Unlisted option';h.set(box,true);h.flush();assert.equal(storage.get(key),original);
 box.value='Echo';h.set(h.q('#spell-filter'),'');assert.equal(box.isConnected,false);
 h.fire(h.document,'change',{target:box});h.flush();assert.equal(storage.get(key),original);
 delete entry.effectChoices;
 h=open();assert.equal(h.document.querySelector('.spell-effect-choices'),null);assert.equal(h.document.querySelector('[data-known-effects]'),null);
 assert.ok(h.q('#pane-spells').querySelector('[data-spell-option]'));
});

test('spell actions on the main sheet spend the selected upcast slot, persist and can be pinned or hidden',()=>{
 storage.clear();const init=boot();
  const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const State=init.context.CharacterState,Rules=init.context.CharacterRules.create(metadata,catalog),Casting=init.context.CharacterCasting;
 const entry=catalog.find(section=>section.key==='spells').entries.find(entry=>Casting.spellInfo(entry).tradition==='arcane' && Casting.spellInfo(entry).level===1 && Casting.spellInfo(entry).simpleAttack);
 assert.ok(entry,'the real catalog needs a simple level-one arcane attack');
 let c=Rules.enable(State.normalizeCharacter({id:'spell-ui',level:3,spells:[{id:'known',entryId:Casting.spellId(entry),name:entry.name,prepared:true}]}));
 c.build.classId=metadata.classes.find(cls=>cls.name==='Sorcerer').id;c=Rules.reconcile(c);
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const h=boot({metadata});
 const options=Casting.castOptions(c,Rules.derive(c),entry,c.spells[0]),upcast=options.find(option=>option.level===2),first=Rules.derive(c).casting.pools.find(pool=>pool.level===1).current;
 const card=h.q('#pane-sheet').querySelector('[data-spell-card]');assert.ok(card);
 h.set(card.querySelector('[data-spell-option]'),upcast.id);card.querySelector('[data-action="cast-known-spell"]').click();
 const savedCharacter=saved().characters[0],after=Rules.derive(savedCharacter);
 assert.equal(after.casting.pools.find(pool=>pool.level===2).current,Rules.derive(c).casting.pools.find(pool=>pool.level===2).current-1);
 assert.equal(after.casting.pools.find(pool=>pool.level===1).current,first);
 const upperPool=after.casting.pools.find(pool=>pool.level===2);
 for(let index=0;index<upperPool.current;index++)h.q('#pane-sheet').querySelector('[data-action="cast-known-spell"]').click();
 assert.equal(h.q('#pane-sheet').querySelector('[data-action="cast-known-spell"]').getAttribute('disabled'),'','exhausting the selected level must not silently switch to a different slot level');
 assert.equal(Rules.derive(saved().characters[0]).casting.pools.find(pool=>pool.level===1).current,first);
 const pin=h.q('#pane-sheet').querySelector('[data-path="spells.0.onBar"]');h.set(pin,false);
 assert.equal(h.q('#pane-sheet').querySelector('[data-spell-card]'),null);
 const reloaded=boot({metadata});assert.equal(reloaded.q('#pane-sheet').querySelector('[data-spell-card]'),null);
 reloaded.q('[data-tab="spells"]').click();assert.ok(reloaded.q('#pane-spells').querySelector('[data-action="cast-known-spell"]'));
});

test('spell summaries include off-schedule bonus picks and repeated upgrades, with compact current feature rules',()=>{
 storage.clear();const init=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,State=init.context.CharacterState,rules=init.context.CharacterRules.create(metadata,catalog),profile=metadata.spellProgressions.find(profile=>profile.name==='Soulfire');
 let c=rules.enable(State.normalizeCharacter({id:'upgrade-summary',level:1,spells:[{id:'soul',entryId:profile.entryId,name:profile.name,prepared:true,onBar:true}]}));c.build.classId=metadata.classes.find(cls=>cls.name==='Bard').id;c.build.raceId=metadata.races.find(race=>race.name==='Human').id;let d=rules.derive(c),featGroup=d.choices.find(group=>group.kind==='feat'),featOption=featGroup.options.find(option=>option.name==='Extra cantrip upgrade');c.build.choices[featGroup.id]=[featOption.id];d=rules.derive(c);const feat=d.features.find(feature=>feature.parent==='Feat' && feature.entryId===featOption.id);c.build.featChoices[feat.id]={cantrip:[profile.entryId],ability:['cha']};c=rules.reconcile(c);storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));let h=boot({metadata});assert.match(h.q('#pane-spells').textContent,/Current upgrades.*1 to choose/);
 c.level=7;c.build.choices[profile.id]=[profile.options[1].id,profile.options[1].id];d=rules.derive(c);const bard=d.choices.find(group=>group.featureName==='Inspiration dice upgrade'),size=bard.options.find(option=>/increased by 1 size category/.test(option.name));c.build.choices[bard.id]=[size.id,size.id];c=rules.reconcile(c);storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));h=boot({metadata});assert.equal(h.q('#pane-spells').querySelectorAll('.spell-progression').flatMap(node=>node.querySelectorAll('p')).filter(node=>node.textContent.startsWith('Whenever you deal fire or radiant damage')).length,2);assert.ok(h.q('#pane-features').querySelectorAll('.selected-feature-rule').some(node=>/Taken 2 times/.test(node.textContent)));assert.ok(h.q('#pane-features').querySelectorAll('summary').some(node=>node.textContent==='Full feature rules'));
});

test('multiclass creation saves another class and its own archetype slot through the real delegated controls',()=>{
 storage.clear();const init=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,State=init.context.CharacterState,rules=init.context.CharacterRules.create(metadata,catalog),bard=metadata.classes.find(cls=>cls.name==='Bard'),fighter=metadata.classes.find(cls=>cls.name==='Fighter');let c=rules.enable(State.normalizeCharacter({id:'multiclass-ui',level:4}));c.build.classId=bard.id;c=rules.reconcile(c);storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const h=boot({metadata});h.action('builder').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-add-class]'),fighter.id);const input=h.q('#dialog-body').querySelectorAll('[data-builder-class-level]').find(node=>node.dataset.builderClassLevel===fighter.id);h.set(input,'4');const select=h.q('#dialog-body').querySelectorAll('[data-builder-class-archetype]').find(node=>node.dataset.builderClassArchetype===fighter.id),entry=metadata.archetypes.find(item=>item.className==='Fighter' && item.archetypeLevel===4);assert.ok(select);h.set(select,entry.id);h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();let result=saved().characters[0];assert.equal(result.level,8);assert.ok(rules.derive(result).eligibleArchetypes.some(item=>item.id===entry.id));assert.match(result.className,/Bard 4 \/ Fighter 4/);h.action('builder').click();h.q('[data-builder-step="Class"]').click();h.q('#dialog-body').querySelectorAll('[data-action="builder-remove-class"]').find(node=>node.dataset.classId===fighter.id).click();h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();result=saved().characters[0];assert.equal(result.level,4);assert.ok(!rules.derive(result).classProgressions.some(owner=>owner.id===fighter.id));
});

test('mixed rest-dice pools spend and recover their own dice and retain the selected die after reload',()=>{
 storage.clear();const init=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,State=init.context.CharacterState,rules=init.context.CharacterRules.create(metadata,catalog),fighter=metadata.classes.find(cls=>cls.name==='Fighter'),sorcerer=metadata.classes.find(cls=>cls.name==='Sorcerer');let c=rules.enable(State.normalizeCharacter({id:'rest-pools-ui',level:5,restDice:{max:5,current:5}}));c.build.classId=fighter.id;c.build.classOrder=[fighter.id,fighter.id,fighter.id,sorcerer.id,sorcerer.id];c=rules.reconcile(c);const target=c.restDice.pools.find(row=>row.classId===sorcerer.id);storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));let h=boot({metadata});h.set(h.q('[data-rest-dice-pool]'),target.id);h.q('.rest-dice-pools').querySelectorAll('[data-action="resource"]').find(node=>node.dataset.key==='rest-pool:'+target.id && node.dataset.delta==='-1').click();let result=saved().characters[0];assert.equal(result.restDice.current,4);assert.equal(result.restDice.pools.find(row=>row.id===target.id).current,1);assert.equal(result.restDice.die,'d4');h=boot({metadata});assert.equal(h.q('[data-rest-dice-pool]').value,target.id);h.q('.rest-dice-pools').querySelectorAll('[data-action="resource"]').find(node=>node.dataset.key==='rest-pool:'+target.id && node.dataset.delta==='1').click();result=saved().characters[0];assert.equal(result.restDice.current,5);assert.equal(result.restDice.pools.find(row=>row.id===target.id).current,2);
});

test('the spell-sheet class selector preserves a multiclass spell’s own casting pool',()=>{
 storage.clear();const init=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,State=init.context.CharacterState,rules=init.context.CharacterRules.create(metadata,catalog),wizard=metadata.classes.find(cls=>cls.name==='Wizard'),sorcerer=metadata.classes.find(cls=>cls.name==='Sorcerer'),Casting=init.context.CharacterCasting,entry=catalog.find(section=>section.key==='spells').entries.find(item=>Casting.spellInfo(item).tradition==='arcane' && Casting.spellInfo(item).level===1);let c=rules.enable(State.normalizeCharacter({id:'casting-classes-ui',level:3}));c.build.classId=wizard.id;c.build.classOrder=[wizard.id,sorcerer.id,sorcerer.id];c.spells=[{id:'wizard-source',name:entry.name,entryId:Casting.spellId(entry),classId:wizard.id,prepared:true},{id:'sorcerer-source',name:entry.name,entryId:Casting.spellId(entry),classId:sorcerer.id,prepared:true}];c=rules.reconcile(c);storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));let h=boot({metadata});h.set(h.q('[data-casting-class]'),sorcerer.id);h=boot({metadata});assert.equal(h.q('[data-casting-class]').value,sorcerer.id);let card=h.q('#pane-spells').querySelector('[data-spell-card="sorcerer-source"]'),select=card.querySelector('[data-spell-option]'),option=select.querySelectorAll('option').find(option=>/^Level 2/.test(option.textContent));assert.ok(option);h.set(select,option.value);card=h.q('#pane-spells').querySelector('[data-spell-card="sorcerer-source"]');card.querySelector('[data-action="cast-known-spell"]').click();const result=saved().characters[0],d=rules.derive(result);assert.equal(d.castings.find(item=>item.classId===sorcerer.id).pools.find(pool=>pool.level===2).current,0);assert.equal(d.castings.find(item=>item.classId===wizard.id).pools.find(pool=>pool.level===1).current,1);
});

test('Deep past can be removed through the picker and replaced without leaving stale controls',()=>{
 storage.clear();const init=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,State=init.context.CharacterState,rules=init.context.CharacterRules.create(metadata,catalog);let c=rules.enable(State.normalizeCharacter({id:'deep-past-ui',level:3}));c.build.classId=metadata.classes.find(cls=>cls.name==='Bard').id;c.build.raceId=metadata.races.find(race=>race.name==='elf').id;c=rules.reconcile(c);const group=rules.derive(c).choices.find(group=>group.featureName==='Bardic traits'),deep=group.options.find(option=>option.name==='Deep past'),presence=group.options.find(option=>option.name==='Presence');storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const h=boot({metadata});h.action('builder').click();h.q('[data-builder-step="Features"]').click();h.q('#dialog-body').querySelectorAll('[data-action="builder-task"]').find(node=>node.dataset.taskId===group.id).click();h.q('#dialog-body').querySelectorAll('[data-action="builder-preview-option"]').find(node=>node.dataset.optionId===deep.id).click();h.action('builder-choose-option').click();const followUp=h.q('[data-builder-feat-choice]');assert.equal(followUp.attrs.type,'text');h.set(followUp,'Owned ancestral list: recorded additional ability');h.action('builder-remove-choice').click();assert.equal(h.q('#dialog-body').querySelectorAll('[data-builder-feat-choice]').length,0);h.q('#dialog-body').querySelectorAll('[data-action="builder-preview-option"]').find(node=>node.dataset.optionId===presence.id).click();h.action('builder-choose-option').click();h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();const d=rules.derive(saved().characters[0]);assert.deepEqual(Array.from(d.choices.find(item=>item.id===group.id).selected),[presence.id]);assert.ok(!d.featPlan.sources.some(source=>source.choiceModel==='bard:Deep past'));
});

test('Deep past keeps an optional player record without opening another feat upgrade',()=>{
 storage.clear();const init=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,State=init.context.CharacterState,rules=init.context.CharacterRules.create(metadata,catalog);let c=rules.enable(State.normalizeCharacter({id:'deep-past-record-ui',level:3}));c.build.classId=metadata.classes.find(cls=>cls.name==='Bard').id;c.build.raceId=metadata.races.find(race=>race.name==='elf').id;c=rules.reconcile(c);const traits=rules.derive(c).choices.find(group=>group.featureName==='Bardic traits'),deep=traits.options.find(option=>option.name==='Deep past');storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const h=boot({metadata});h.action('builder').click();h.q('[data-builder-step="Features"]').click();h.q('#dialog-body').querySelectorAll('[data-action="builder-task"]').find(node=>node.dataset.taskId===traits.id).click();h.q('#dialog-body').querySelectorAll('[data-action="builder-preview-option"]').find(node=>node.dataset.optionId===deep.id).click();h.action('builder-choose-option').click();const field=h.q('[data-choice-key="additional-ability"]');assert.equal(field.attrs.type,'text');h.set(field,'Owned custom list: a player-resolved ability');assert.doesNotMatch(h.q('#dialog-body').textContent,/Extra upgrade ·/);h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();const result=saved().characters[0],d=rules.derive(result),source=d.featPlan.sources.find(source=>source.name==='Deep past');assert.equal(d.featPlan.specs[source.id].values['additional-ability'][0],'Owned custom list: a player-resolved ability');assert.equal(d.featPlan.extraLists.length,0);
});

test('death saves use independent, accessible clickable dots and persist through reload',()=>{
 storage.clear();const h=boot();
 const success=()=>h.q('#pane-sheet').querySelectorAll('[data-save-kind="successes"]');
 const failure=()=>h.q('#pane-sheet').querySelectorAll('[data-save-kind="failures"]');
 assert.equal(success().length,3);assert.equal(failure().length,3);
 assert.equal(h.document.querySelector('[data-path="deathSaves.successes"]'),null,'there is no death-save dropdown');
 success()[1].click();assert.equal(saved().characters[0].deathSaves.successes,2);
 assert.equal(success().filter(dot=>dot.getAttribute('aria-pressed')==='true').length,2);
 success()[1].click();assert.equal(saved().characters[0].deathSaves.successes,1);
 failure()[2].click();assert.equal(saved().characters[0].deathSaves.failures,3);assert.equal(saved().characters[0].deathSaves.successes,1);
 const reloaded=boot();assert.equal(reloaded.q('#pane-sheet').querySelectorAll('[data-save-kind="failures"]').filter(dot=>dot.getAttribute('aria-pressed')==='true').length,3);
});

test('automatic rest-dice maximum is readonly, follows level and exposes its source breakdown',()=>{
 storage.clear();const init=boot();
 const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const State=init.context.CharacterState,Rules=init.context.CharacterRules.create(metadata,catalog);
 let c=Rules.enable(State.normalizeCharacter({id:'rest-ui',level:3,restDice:{current:1,max:3}}));
 c.build.classId=metadata.classes.find(cls=>cls.name==='Fighter').id;c=Rules.reconcile(c);
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const h=boot({metadata});
 assert.equal(h.field('restDice.max').getAttribute('readonly'),'readonly');
 assert.match(h.q('#pane-sheet').textContent,/Character level: \+3/);
 h.action('builder').click();h.set(h.q('[data-builder-path="level"]'),4);
 h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();
 assert.equal(saved().characters[0].restDice.max,4);assert.equal(saved().characters[0].restDice.current,1);
});

test('spell views and slot rows sort by numeric level without changing saved edit targets',()=>{
 storage.clear();const base=boot();
 const all=catalog.find(s=>s.key==='spells').entries;
 const inferred=e=>e.details.lvl??(/cantrip/i.test(e.group)?0:null);
 const chosen=[all.find(e=>String(inferred(e))==='6'),all.find(e=>String(inferred(e))==='0'),all.find(e=>String(inferred(e))==='1')];
 const seed=base.context.CharacterState.normalizeCharacter({id:'ordered',spells:chosen.map((e,i)=>({id:'spell'+i,name:e.name,entryId:base.context.CharacterCasting.spellId(e)})),spellSlots:[{level:3,current:1,max:2},{level:1,current:2,max:4},{level:2,current:3,max:3}]});
 storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));const h=boot();
 const names=()=>h.q('#pane-spells').querySelectorAll('.list-card-title').map(e=>e.textContent);
 assert.deepEqual(names(),[chosen[1].name,chosen[2].name,chosen[0].name]);
 assert.deepEqual(h.q('#pane-spells').querySelectorAll('[data-slot-index]').map(e=>Number(e.dataset.slotIndex)),[1,2,0]);
 h.set(h.q('#spell-sort'),'name');assert.deepEqual(names(),chosen.map(e=>e.name).sort((a,b)=>a.localeCompare(b)));
 h.set(h.field('spellSlots.1.current'),1);h.flush();assert.equal(saved().characters[0].spellSlots.find(s=>s.level===1).current,1);
 assert.deepEqual(saved().characters[0].spells.map(e=>e.id),['spell0','spell1','spell2']);
 storage.clear();
});

test('play values stay readable while secondary ability and training adjustments remain functional',()=>{
 storage.clear();const h=boot();
 assert.equal(h.q('.ability').querySelector('input'),null);
 assert(h.field('abilities.str').closest('details'));
 assert(h.field('training.skills.Athletics').closest('details'));
 assert(h.field('resources.hp.max').closest('details'));
 h.set(h.field('abilities.str'),18);h.set(h.field('training.skills.Athletics'),2);h.flush();
 assert.equal(h.q('[data-effective-score="str"]').textContent,'18');
 assert.equal(h.q('[data-training-skill="Athletics"]').getAttribute('aria-label'),'Expertise');
 assert.equal(Number(h.q('[data-skill-roll="Athletics"]').dataset.bonus),8);
 assert.equal(saved().characters[0].abilities.str,18);
 storage.clear();
});

test('owned equipment search groups rows without changing their saved edit targets',()=>{
 storage.clear();const base=boot();const dagger=catalog.find(section=>section.key==='items').entries.find(entry=>entry.name==='Dagger');assert(dagger);
 const seed=base.context.CharacterState.normalizeCharacter({id:'grouped-gear',inventory:[
  {id:'bedroll',name:'Bedroll',quantity:1,notes:'Dry canvas'},
  {id:'dagger',name:dagger.name,entryId:JSON.stringify(['items',dagger.group,dagger.name]),quantity:1}
 ]});storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));const h=boot();
 assert.deepEqual(h.q('#owned-gear-groups').querySelectorAll('.list-card-title').map(node=>node.textContent),['Dagger','Bedroll']);
 const search=h.q('#owned-gear-search');h.set(search,'weapon',false);
 assert.deepEqual(h.q('#owned-gear-groups').querySelectorAll('.list-card-title').map(node=>node.textContent),['Dagger']);
 h.set(h.field('inventory.1.quantity'),3);h.flush();
 assert.deepEqual(saved().characters[0].inventory.map(item=>[item.id,item.quantity]),[['bedroll',1],['dagger',3]]);
 h.set(h.q('#owned-gear-search'),'not present',false);assert.match(h.q('#owned-gear-groups').textContent,/No equipment matches/);
 h.set(h.q('#owned-gear-search'),'',false);assert.equal(h.q('#owned-gear-groups').querySelectorAll('.gear-item').length,2);
 storage.clear();
});

test('changing sheet tabs starts at the content while routine redraws preserve the reading position',()=>{
 storage.clear();const h=boot();const positions=[];h.q('#sheet-content').scrollIntoView=options=>positions.push(options.block);
 h.q('[data-tab="gear"]').click();assert.deepEqual(positions,['start']);
 h.set(h.field('coins.gold'),4);h.flush();assert.deepEqual(positions,['start']);
 h.q('[data-tab="sheet"]').click();assert.deepEqual(positions,['start','start']);
 storage.clear();
});

test('printing includes all owned equipment and notes independently of search and closed item rows',()=>{
 storage.clear();const base=boot();
 const seed=base.context.CharacterState.normalizeCharacter({id:'print-pack',inventory:[
  {id:'bedroll',name:'Bedroll',quantity:1,notes:'Keep the dry canvas folded.'},
  {id:'potion',name:'Custom potion',quantity:3,notes:'Use only after resting.'}
 ]});storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));const h=boot();
 h.set(h.q('#owned-gear-search'),'bedroll',false);
 assert.equal(h.q('#owned-gear-groups').querySelectorAll('.gear-item').length,1);
 assert.equal(h.q('.gear-item').open,false);
 h.fire(h.context.window,'beforeprint');
 const printed=h.q('#print-inventory');
 assert.deepEqual(printed.querySelectorAll('.gear-print-name').map(node=>node.textContent),['Custom potion','Bedroll']);
 assert(printed.textContent.includes('Quantity 3'));
 assert(printed.textContent.includes('Keep the dry canvas folded.'));
 assert(printed.textContent.includes('Use only after resting.'));
 assert.equal(printed.querySelectorAll('details').length,0,'print notes must not depend on disclosure state');
 h.fire(h.context.window,'afterprint');
 assert.equal(h.q('#owned-gear-search').value,'bedroll');
 assert.equal(h.q('#owned-gear-groups').querySelectorAll('.gear-item').length,1);
 assert.deepEqual(saved().characters[0].inventory.map(item=>item.id),['bedroll','potion']);
 storage.clear();
});

test('owned catalog equipment shares compendium categories including Vial of mosa and source materials',()=>{
 storage.clear();const base=boot();const items=catalog.find(section=>section.key==='items').entries;
 const category=entry=>base.context.ItemViews.category(entry);
 const mosa=items.find(entry=>entry.name.toLowerCase()==='vial of mosa');assert(mosa);
 const samples=[[mosa,'Consumables'],...[
  ['weapons','Weapons'],['armor-shields','Armor & shields'],['items','Miscellaneous'],['materials','Miscellaneous'],['plants-fungi','Miscellaneous']
 ].map(([key,group])=>{const entry=items.find(item=>category(item)===key);assert(entry,key);return [entry,group];})];
 const seed=base.context.CharacterState.normalizeCharacter({id:'catalog-groups',inventory:samples.map(([entry],index)=>({id:'category-'+index,name:entry.name,entryId:base.context.RuleIdentity.entryId('items',entry),quantity:1}))});
 storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));const h=boot();
 for(const [index,[entry,expected]] of samples.entries()){
  const row=h.q('[data-expanded="gear-category-'+index+'"]');
  assert.equal(row.closest('.gear-group').querySelector('.gear-group-title').textContent.replace(/\d+$/,''),expected,entry.name);
 }
 storage.clear();
});

test('sheet lists alphabetize names while inventory edits keep their saved indexes',()=>{
 storage.clear();const seed=boot(),State=seed.context.CharacterState;
 const c=State.normalizeCharacter({id:'sorted-sheet',inventory:[{id:'z',name:'Z rope',quantity:1},{id:'a',name:'A rope',quantity:1}],features:[{id:'fz',name:'Z feature'},{id:'fa',name:'A feature'}]});
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const fixtureCatalog=[
  {key:'races',entries:[{name:'Z ancestry',group:'Races',details:{}},{name:'A ancestry',group:'Races',details:{}}]},
  {key:'classes',entries:[{name:'Z class',group:'Base class',details:{}},{name:'A class',group:'Base class',details:{}}]},
  {key:'backgrounds',entries:[{name:'Z background',group:'Backgrounds',details:{}},{name:'A background',group:'Backgrounds',details:{}}]},
  {key:'conditions',entries:[{name:'Z condition',group:'Conditions',details:{}},{name:'A condition',group:'Conditions',details:{}}]}
 ];
 const h=boot({catalog:fixtureCatalog});
 assert.deepEqual(h.q('#owned-gear-groups').querySelectorAll('.list-card-title').map(node=>node.textContent),['A rope','Z rope']);
 assert.deepEqual(h.q('#print-inventory').querySelectorAll('.gear-print-name').map(node=>node.textContent),['A rope','Z rope']);
 assert.deepEqual(h.q('#pane-features').querySelectorAll('.list-card-title').map(node=>node.textContent),['A feature','Z feature']);
 const first=h.q('#owned-gear-groups').querySelector('.gear-item');assert.equal(first.querySelector('[data-path="inventory.1.quantity"]').value,'1');
 h.set(first.querySelector('[data-path="inventory.1.quantity"]'),'3');h.flush();
 assert.deepEqual(saved().characters[0].inventory.map(row=>[row.id,row.quantity]),[['z',1],['a',3]]);
 h.action('identity').click();
 for(const [id,expected] of [['ancestry-options',['A ancestry','Z ancestry']],['class-options',['A class','Z class']],['background-options',['A background','Z background']]])assert.deepEqual(h.q('#'+id).querySelectorAll('option').map(node=>node.value),expected);
 h.action('done').click();h.action('condition').click();
 assert.deepEqual(h.q('#condition-options').querySelectorAll('option').map(node=>node.value),['A condition','Z condition']);
 storage.clear();
});

test('spell picker defaults to level order and supports level filters and A-Z',()=>{
 const spells=[
  {name:'Alpha seal',group:'Arcane spells',details:{lvl:'2',effect:'Seal the gate.'}},
  {name:'Zeta spark',group:'Arcane cantrips',details:{lvl:'0',effect:'Create a spark.'}},
  {name:'Beta ward',group:'Arcane spells',details:{lvl:'1',effect:'Ward the gate.'}}
 ];
 storage.clear();const h=boot({catalog:[{key:'spells',title:'Spells',entries:spells}]});h.action('catalog','[data-kind="spells"]').click();
 const byId=new Map(spells.map(entry=>[h.context.RuleIdentity.entryId('spells',entry),entry.name]));
 const names=()=>h.q('#catalog-results').querySelectorAll('[data-action="add-catalog"]').map(node=>byId.get(node.dataset.entryId));
 assert.equal(h.q('#catalog-sort').value,'level-asc');assert.ok(h.q('#catalog-level'));
 assert.deepEqual(names(),['Zeta spark','Beta ward','Alpha seal']);
 h.set(h.q('#catalog-level'),'2');
 assert.deepEqual(names(),['Alpha seal']);
 assert.equal(h.q('#catalog-results').querySelector('[data-action="add-catalog"]').dataset.entryId,h.context.RuleIdentity.entryId('spells',spells[0]));
 h.set(h.q('#catalog-sort'),'name');assert.equal(h.q('#catalog-level').value,'2');
 h.set(h.q('#catalog-level'),'');assert.deepEqual(names(),['Alpha seal','Beta ward','Zeta spark'],'Name sorting must order spells across levels');
 storage.clear();
});

test('a growing spell catalog keeps later results accessible through pagination and filtered search',()=>{
 const spell=(name,level)=>({name,group:level?'Arcane spells':'Arcane cantrips',details:{lvl:String(level),effect:name+' rules.'}});
 const target=spell('Zeta beacon',2),levelTwo=[...Array.from({length:75},(_,index)=>spell('Page spell '+String(index+1).padStart(3,'0'),2)),target];
 const spells=[spell('Alpha cantrip',0),...levelTwo,spell('Beta ward',1)];
 storage.clear();const h=boot({catalog:[{key:'spells',title:'Spells',entries:spells}]});h.action('catalog','[data-kind="spells"]').click();
 h.set(h.q('#catalog-level'),'2');
 const rows=()=>h.q('#catalog-results').querySelectorAll('[data-action="add-catalog"]'),id=entry=>h.context.RuleIdentity.entryId('spells',entry);
 const expected=new Set(levelTwo.map(id));let shown=rows().length;
 assert.ok(shown>0 && shown<expected.size);assert.ok(!rows().some(row=>row.dataset.entryId===id(target)));
 for(let page=0;h.document.querySelector('[data-action="catalog-more"]');page++){
  assert.ok(page<expected.size,'pagination must finish');h.action('catalog-more').click();
  const next=rows();assert.ok(next.length>shown,'Show more must reveal additional entries');shown=next.length;
  assert.ok(next.every(row=>expected.has(row.dataset.entryId)),'pagination must retain the level filter');
 }
 assert.deepEqual(rows().map(row=>row.dataset.entryId).sort(),[...expected].sort());
 h.set(h.q('#catalog-query'),target.name,false);assert.deepEqual(rows().map(row=>row.dataset.entryId),[id(target)],'Search must find a later spell without including unrelated results');
 h.set(h.q('#catalog-query'),'Beta ward',false);assert.equal(rows().length,0,'search must retain the level filter');
 storage.clear();
});

test('saved equipment can adopt the source bonus or preserve an explicit override',()=>{
 storage.clear();const initial=boot(),entry=catalog.find(section=>section.key==='magic-items').entries.find(entry=>entry.details.base_item && Number(entry.details.magic_bonus)>0);assert(entry);
 const seed=initial.context.CharacterState.normalizeCharacter({id:'bonus-modes',build:{enabled:true},inventory:[{id:'owned',name:entry.name,entryId:initial.context.MagicItems.entryId('magic-items',entry),quantity:1,magicBonus:-1}]});
 storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));const h=boot();
 h.q('[data-tab="gear"]').click();h.action('edit-item','[data-list="inventory"][data-index="0"]').click();
 assert.equal(h.field('inventory.0.magicBonusMode').value,'');
 h.set(h.field('inventory.0.magicBonusMode'),'source');h.flush();
 assert.equal(saved().characters[0].inventory[0].magicBonusMode,'source');
 assert.equal(h.q('#dialog-body').querySelector('input[disabled]').value,String(Number(entry.details.magic_bonus)));
 h.set(h.field('inventory.0.magicBonusMode'),'override');
 h.set(h.field('inventory.0.magicBonus'),'0');h.flush();
 assert.equal(saved().characters[0].inventory[0].magicBonus,0);
 assert.equal(saved().characters[0].inventory[0].magicBonusMode,'override');
 storage.clear();
});

test('inventory magic categories combine with rarity and category search while preserving stable saved identity',()=>{
 storage.clear();const h=boot();h.action('catalog','[data-kind="inventory"]').click();
 const category=h.q('#catalog-magic-category');
 const categories=h.context.MagicCategories.categories;
 assert.deepEqual(category.querySelectorAll('option').map(node=>node.value),['','all-magic',...categories.map(item=>item.key)]);
 assert.equal(category.querySelectorAll('option')[0].textContent,'All equipment');
 const magic=catalog.find(section=>section.key==='magic-items').entries;
 assert.ok(magic.length>=300);
 const identity=entry=>h.context.MagicItems.entryId('magic-items',entry);
 const byIdentity=new Map(magic.map(entry=>[identity(entry),entry]));
 const visible=()=>h.q('#catalog-results').querySelectorAll('[data-action="add-catalog"]');
 h.set(category,'all-magic');
 assert.equal(h.q('#catalog-count').textContent,`${magic.length} matching rules`);
 assert(visible().every(button=>byIdentity.has(button.dataset.entryId)));
 h.set(category,'weapons');
 assert(visible().length);
 assert(visible().every(button=>h.context.MagicCategories.category(byIdentity.get(button.dataset.entryId))==='weapons'));
 assert(!visible().some(button=>JSON.parse(button.dataset.entryId)[0]==='items'));
 h.set(category,'wearables');h.set(h.q('#catalog-query'),'jewellery',false);
 const wearables=magic.filter(entry=>h.context.MagicCategories.category(entry)==='wearables');
 assert.equal(h.q('#catalog-count').textContent,`${wearables.length} matching rules`);
 assert(visible().every(button=>h.context.MagicCategories.category(byIdentity.get(button.dataset.entryId))==='wearables'));
 const rarity=wearables[0].group;h.set(h.q('#catalog-group'),rarity);
 const matching=wearables.filter(entry=>entry.group===rarity);
 assert.equal(h.q('#catalog-count').textContent,`${matching.length} matching ${matching.length===1?'rule':'rules'}`);
 assert(h.q('#catalog-results').querySelectorAll('.list-card-meta').every(node=>node.textContent===`Wearables & jewelry · ${rarity}`));
 const selected=byIdentity.get(visible()[0].dataset.entryId),selectedId=identity(selected);
 visible()[0].click();h.action('close-dialog').click();
 assert.equal(saved().characters[0].inventory[0].entryId,selectedId);
 assert.deepEqual(JSON.parse(selectedId),['magic-items','',selected.details.id]);
 const reopened=boot();
 assert.equal(saved().characters[0].inventory[0].entryId,selectedId);
 assert(reopened.q('#pane-gear').textContent.includes(selected.name));
 reopened.action('catalog','[data-kind="spells"]').click();
 assert.equal(reopened.document.getElementById('catalog-magic-category'),null);
 storage.clear();
});

test('hosted inventory lazily loads all magic items before its category filter is used',async()=>{
 storage.clear();const h=boot({lazy:true});await delay(0);
 assert(!h.requests.includes('magic-items'));
 h.action('catalog','[data-kind="inventory"]').click();await delay(0);
 assert(h.requests.includes('magic-items'));
 h.set(h.q('#catalog-magic-category'),'all-magic');
 const magic=catalog.find(section=>section.key==='magic-items').entries;
 assert.equal(h.q('#catalog-count').textContent,`${magic.length} matching rules`);
 assert(h.q('#catalog-results').querySelectorAll('[data-action="add-catalog"]').every(button=>JSON.parse(button.dataset.entryId)[0]==='magic-items'));
 h.set(h.q('#catalog-query'),'potions',false);
 assert(h.q('#catalog-results').querySelectorAll('.list-card-meta').some(node=>node.textContent.startsWith('Potions & consumables · ')));
 storage.clear();
});

test('Read spell rules formats authored bold labels and preserves literal markup in personal spell notes',()=>{
 storage.clear();
 const base=boot(), fixtureCatalog=JSON.parse(JSON.stringify(catalog));
 const spell={name:'Fixture reader spell',group:'Arcane spells',entryId:'reader-bold',source:'spells/fixture.yaml',
   details:{level:'1',effect:'* <b>First & Second</b> - Choose. <b title="tip">Literal</b> <i>Italic</i>.'}};
 fixtureCatalog.find(section=>section.key==='spells').entries.push(spell);
 const seed=base.context.CharacterState.normalizeCharacter({id:'bold-reader',spells:[{
   id:'known-bold',entryId:spell.entryId,name:spell.name,prepared:true,onBar:true,notes:'<b>Personal</b>',
 }]});
 storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));
 const h=boot({catalog:fixtureCatalog}),row=h.q('#pane-spells').querySelector('.list-card');
 assert.match(row.textContent,/<b>Personal<\/b>/);
 assert.equal(row.querySelectorAll('b').length,0);
 h.action('read-rule','[data-entry-id="reader-bold"]').click();
 const body=h.q('#dialog-body');
 assert.deepEqual(body.querySelectorAll('b').map(node=>node.textContent),['First & Second']);
 assert.match(body.textContent,/<b title="tip">Literal<\/b> <i>Italic<\/i>/);
 assert.equal(body.querySelectorAll('i').length,0);
});

test('spell groups agree with the reader and zero-level hexes are not labelled cantrips',()=>{
 storage.clear();const base=boot();const spells=catalog.find(section=>section.key==='spells').entries;
 const selected=[spells.find(rule=>rule.group==='Greater hexes'),spells.find(rule=>rule.group==='Arcane cantrips')];assert(selected.every(Boolean));
 const seed=base.context.CharacterState.normalizeCharacter({id:'zero-labels',spells:selected.map((rule,index)=>({id:'zero'+index,name:rule.name,entryId:base.context.CharacterCasting.spellId(rule)}))});
 storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));const h=boot();
 const meta=h.q('#pane-spells').querySelectorAll('.list-card-meta').map(node=>node.textContent);
 assert(meta.some(text=>text.includes('Greater hexes · Level 0')));assert(meta.some(text=>text.includes('Arcane cantrips · Cantrip')));
 assert.equal(h.q('#spell-filter').querySelectorAll('option').find(node=>node.value==='0').textContent,'Level 0 / cantrips');
 h.action('catalog','[data-kind="spells"]').click();
 assert.deepEqual(h.q('#catalog-group').querySelectorAll('option').slice(1).map(node=>node.textContent),['Arcane cantrips','Arcane spells','Mystic cantrips','Mystic spells','Oath cantrips','Oath spells','Occult cantrips','Occult spells','Minor hexes','Major hexes','Greater hexes']);
 assert.equal(h.q('#catalog-level').querySelectorAll('option').find(node=>node.value==='0').textContent,'Level 0 / cantrips');
 h.set(h.q('#catalog-group'),'Greater hexes');
 const hexMeta=h.q('#catalog-results').querySelectorAll('.list-card-meta');assert(hexMeta.length);assert(hexMeta.every(node=>node.textContent==='Greater hexes · Level 0'));
 h.set(h.q('#catalog-group'),'Arcane cantrips');assert(h.q('#catalog-results').querySelectorAll('.list-card-meta').every(node=>node.textContent==='Arcane cantrips · Cantrip'));
 storage.clear();
});

test('class summary uses the singular label for one cantrip',()=>{
 storage.clear();const base=boot();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;const occultist=metadata.classes.find(row=>row.name==='Occultist');assert(occultist);
 const seed=base.context.CharacterState.normalizeCharacter({id:'one-cantrip',level:1,build:{enabled:true,classId:occultist.id}});
 storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));const h=boot({metadata});
 const summary=h.q('#class-casting').querySelector('.section-note').textContent;assert.match(summary,/\b1 cantrip\b/);assert.doesNotMatch(summary,/\b1 cantrips\b/);
 storage.clear();
});

test('class slots are initialized from real progression, spend safely and keep legacy manual rows',()=>{
 storage.clear();const base=boot();
  const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const wizard=metadata.classes.find(c=>c.name==='Wizard');
 const seed=base.context.CharacterState.normalizeCharacter({id:'caster',level:5,build:{enabled:true,classId:wizard.id}});
 storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));let h=boot({metadata});
 const pools=()=>h.q('#class-casting').querySelectorAll('.casting-pool');
 assert.deepEqual(pools().map(n=>n.querySelector('[data-casting-current]').textContent),['3','2','1']);
 const firstId=pools()[0].dataset.poolId;h.action('casting-spend').click();
 assert.equal(saved().characters[0].build.casting.spent[firstId],1);assert.equal(pools()[0].querySelector('[data-casting-current]').textContent,'2');
 h=boot({metadata});assert.equal(pools()[0].querySelector('[data-casting-current]').textContent,'2');
 const legacy=base.context.CharacterState.normalizeCharacter({id:'legacy',level:5,build:{enabled:true,classId:wizard.id},spellSlots:[{level:1,current:1,max:2}]});
 storage.set(key,JSON.stringify({version:1,activeId:legacy.id,characters:[legacy]}));h=boot({metadata});
 assert.equal(h.q('#class-casting').querySelectorAll('.casting-pool').length,0);h.action('enable-casting').click();
 assert.equal(pools()[0].querySelector('[data-casting-current]').textContent,'2');
 assert.equal(saved().characters[0].spellSlots[0].current,1);assert.equal(saved().characters[0].spellSlots[0].max,2);
 storage.clear();
});

test('Cleric whole-slot casting respects the chosen spell level and features sort by grant level',()=>{
 storage.clear();const base=boot();
  const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const cleric=metadata.classes.find(c=>c.name==='Cleric');
 const seed=base.context.CharacterState.normalizeCharacter({id:'cleric',level:5,build:{enabled:true,classId:cleric.id,casting:{maxSlotLevel:3}}});
 storage.set(key,JSON.stringify({version:1,activeId:seed.id,characters:[seed]}));const h=boot({metadata});
 h.action('casting-spend').click();
 const available=()=>h.q('#class-casting').querySelector('[data-casting-current]').textContent;
 assert.equal(available(),'2');h.q('#class-casting').querySelector('[data-cast-level]').value='3';h.action('casting-whole').click();
 assert.equal(available(),'2');assert.match(h.q('#toast').textContent,/Not enough/);
 const levels=h.q('#pane-features').querySelectorAll('summary').map(n=>n.textContent.match(/· level (\d+)/)?.[1]).filter(Boolean).map(Number);
 assert.ok(levels.length);assert.deepEqual(levels,[...levels].sort((a,b)=>a-b));assert.equal(h.q('#feature-sort').value,'level-asc');
 storage.clear();
});

function grantedFixtureCharacter(h,metadata,kind='ancestry') {
 const rules=h.context.CharacterRules.create(metadata,catalog),State=h.context.CharacterState;
 let c=rules.enable(State.normalizeCharacter({id:'hosted-'+kind,level:3,abilities:{int:16}}));
 c.build.classId=metadata.classes.find(cls=>cls.name===(kind==='ancestry'?'Fighter':'Wizard')).id;
 c.build.raceId=metadata.races.find(race=>race.name===(kind==='ancestry'?'elf':'Human')).id;
 let d=rules.derive(c),group=kind==='ancestry'?d.choices.find(group=>/elven traits/i.test(group.featureName)):d.choices.find(group=>group.kind==='feat');
 const selected=group.options.find(option=>new RegExp(kind==='ancestry'?'^Arcane intuition$':'^Arcane insight$','i').test(option.name));
 assert.ok(selected,'the frozen fixture contains the spell-granting option');c.build.choices[group.id]=[selected.id];
 d=rules.derive(c);const source=d.featPlan.sources.find(source=>source.name===selected.name),spec=d.featPlan.specs[source.id];
 c.build.featChoices[source.id]=Object.fromEntries(spec.fields.filter(field=>field.options?.length).map(field=>[field.key,[field.options[0].id]]));
 c=rules.reconcile(c);assert.ok(c.spells.some(row=>row.featSource===source.id));
 return {character:c,rules,source};
}

test('manual sheets add, reload and import upgrade spells with the full fixture metadata',async()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,profile=metadata.spellProgressions.find(profile=>profile.levels?.includes(1) && profile.options?.length);
 assert.ok(profile);let h=boot({metadata});
 h.action('catalog','[data-kind="spells"]').click();h.set(h.q('#catalog-query'),profile.name,false);
 const add=h.q('#catalog-results').querySelectorAll('[data-action="add-catalog"]').find(node=>node.dataset.entryId===profile.entryId);assert.ok(add);add.click();h.action('close-dialog').click();
 assert.equal(saved().characters[0].build,undefined);assert.equal(saved().characters[0].spells[0].entryId,profile.entryId);
 h=boot({metadata});assert.ok(h.q('#pane-spells').textContent.includes(profile.name));assert.match(h.q('#pane-spells').textContent,/Current upgrades/);
 h.action('export').click();const text=await h.downloads.at(-1).blob.text(),backup=h.q('#backup-input');backup.files=[{size:text.length,text:async()=>text}];h.fire(backup,'change');await delay(0);
 assert.equal(saved().characters.length,2);const imported=saved().characters.find(character=>character.id===saved().activeId);
 assert.equal(imported.build,undefined);assert.equal(imported.spells[0].entryId,profile.entryId);assert.ok(h.q('#pane-spells').textContent.includes(profile.name));
 h=boot({metadata});assert.ok(h.q('#pane-spells').textContent.includes(profile.name));storage.clear();
});

test('hosted reconciliation waits for ancestry and feat grants, including choices with no saved spell rows',async()=>{
 const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 for(const kind of ['ancestry','feat'])for(const savedRows of [true,false]){
  storage.clear();const seed=boot({metadata}),{character:c}=grantedFixtureCharacter(seed,metadata,kind),names=c.spells.map(row=>row.name);
  if(!savedRows)c.spells=[];
  storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
  let release;const pending=new Promise(resolve=>{release=resolve;});
  const h=boot({metadata,lazy:true,delay:key=>key==='spells'?pending:Promise.resolve()});await delay(0);
  assert.ok(h.requests.includes('spells'),'builder spell choices require the spell section even without saved projection rows');
  assert.equal(h.q('.sheet-shell').inert,true,'the sheet stays unavailable while required rules load');
  release();await delay(0);assert.equal(h.q('.sheet-shell').inert,false);
  for(const name of names)assert.ok(h.q('#pane-spells').textContent.includes(name),kind+' grants appear on the first render');
 }
 storage.clear();
});

test('failed hosted spell references preserve the save and retry before reconciliation',async()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,seed=boot({metadata}),{character:c}=grantedFixtureCharacter(seed,metadata);
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const before=storage.get(key);
 const failed=boot({metadata,lazy:true,delay:key=>key==='spells'?Promise.reject(new Error('Spell download failed')):Promise.resolve()});await delay(0);
 assert.match(failed.q('.sheet-shell').textContent,/Character rules could not load.*Spell download failed/s);
 assert.ok(failed.q('#retry-rules'));assert.equal(storage.get(key),before);
 const retry=boot({metadata,lazy:true});await delay(0);
 assert.equal(retry.q('.sheet-shell').inert,false);assert.ok(retry.q('#pane-spells').textContent.includes(c.spells[0].name));
 storage.clear();
});

test('Review reports every casting class and independently granted spells without requiring completion to save',()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,h=boot({metadata}),{character:c,rules}=grantedFixtureCharacter(h,metadata);
 const sorcerer=metadata.classes.find(cls=>cls.name==='Sorcerer'),druid=metadata.classes.find(cls=>cls.name==='Druid'),Casting=h.context.CharacterCasting;
 c.level=2;c.build.classId=sorcerer.id;c.build.classOrder=[sorcerer.id,druid.id];
 const d=rules.derive(c),selection=Casting.spellSelection(c,Casting.classView(d,sorcerer.id),catalog);
 const chosen=[...selection.eligible.filter(entry=>Casting.spellInfo(entry).cantrip).slice(0,selection.cantripLimit),...selection.eligible.filter(entry=>!Casting.spellInfo(entry).cantrip).slice(0,selection.spellLimit)];
 c.spells.push(...chosen.map((entry,index)=>({id:'class-spell-'+index,entryId:Casting.spellId(entry),name:entry.name,classId:sorcerer.id,prepared:true})));
 const grantName=c.spells.find(row=>row.featSource).name;
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const ui=boot({metadata});ui.action('builder').click();ui.q('[data-builder-step="Review"]').click();
 const text=ui.q('#dialog-body').textContent;
 assert.match(text,/Druid: Choose \d+ more spells/);assert.match(text,/Druid: Choose \d+ more cantrips/);assert.doesNotMatch(text,/Sorcerer: Choose \d+ more (?:spells|cantrips)/);
 assert.match(text,/Sorcerer.*casting capacity/);assert.match(text,/Druid.*casting capacity/);assert.ok(text.includes(grantName));
 const first=text;ui.q('[data-builder-step="Spells"]').click();ui.set(ui.q('[data-builder-casting-class]'),druid.id);ui.q('[data-builder-step="Review"]').click();assert.equal(ui.q('#dialog-body').textContent,first,'Review is independent of the selected casting workspace');
 ui.action('builder-finish').click();assert.equal(saved().characters[0].build.classId,sorcerer.id);
 storage.clear();
});

test('builder rerenders preserve the focused control and selection while navigation focuses its heading',()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,h=boot({metadata});h.action('builder').click();
 const ancestry=h.q('[data-builder-path="build.raceId"]');ancestry.focus();h.set(ancestry,metadata.races.find(race=>race.name==='elf').id);
 assert.equal(ancestry.isConnected,false);assert.ok(h.document.activeElement===h.q('[data-builder-path="build.raceId"]'),'restore the focused ancestry select');
 const name=h.q('[data-builder-path="name"]');name.focus();name.value='A selected name';name.setSelectionRange(2,7,'backward');h.fire(name,'change');
 const replacement=h.q('[data-builder-path="name"]');assert.ok(h.document.activeElement===replacement,'restore the focused name input');assert.equal(replacement.value,'A selected name');
 assert.deepEqual([replacement.selectionStart,replacement.selectionEnd,replacement.selectionDirection],[2,7,'backward']);
 h.q('[data-builder-step="Class"]').click();assert.ok(h.document.activeElement===h.q('[data-builder-stage-heading]'),'stage navigation focuses the stage heading');
 assert.equal(h.document.activeElement.textContent,'Class');
 h.set(h.q('[data-builder-path="build.classId"]'),metadata.classes.find(cls=>cls.name==='Bard').id);
 h.q('[data-builder-step="Features"]').click();const task=h.q('[data-action="builder-task"]');task.click();assert.ok(h.document.activeElement===h.q('[data-builder-task-heading]'),'task navigation focuses the task heading');
 h.q('#dialog-body').querySelectorAll('[data-action="builder-task"]').find(node=>/Elven traits/i.test(node.textContent)).click();
 const search=h.q('[data-builder-feature-query]');search.focus();search.value='trait';search.setSelectionRange(1,4,'backward');h.fire(search,'input');
 assert.deepEqual([h.document.activeElement.selectionStart,h.document.activeElement.selectionEnd,h.document.activeElement.selectionDirection],[1,4,'backward']);
 h.q('[data-action="close-dialog"]').focus();h.set(h.q('[data-builder-feature-query]'),'traits');assert.ok(h.document.activeElement===h.q('[data-action="close-dialog"]'),'pointer changes do not steal focus from outside the replaced content');
 storage.clear();
});

test('builder tolerates a native pending select change during replacement and keeps the draft cancellable',()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,fighter=metadata.classes.find(cls=>cls.name==='Fighter');
 const h=boot({metadata,nativeSelectChangeOnRemoval:true,nativeSelectChangeValue:fighter.id});h.flush();const before=storage.get(key);
 h.action('builder').click();h.q('[data-builder-step="Class"]').click();
 h.set(h.q('[data-builder-path="build.classId"]'),fighter.id);
 const startingClass=h.q('[data-builder-path="build.classId"]');startingClass.focus();
 assert.doesNotThrow(()=>h.set(startingClass,''),'clearing the focused starting class must not recursively replace the dialog');
 assert.equal(h.nativeSelectChanges.length,1,'deliver exactly one pending native change while removing the focused select');
 assert.equal(h.nativeSelectChanges[0].connected,true,'the native event reaches the real delegated dispatcher before detachment');
 assert.equal(h.nativeSelectChanges[0].value,fighter.id,'the outgoing control reports a stale selection during the outer clear');
 assert.equal(startingClass.isConnected,false);
 const cleared=h.q('[data-builder-path="build.classId"]');assert.equal(cleared.value,'','the stale nested change must not reverse the class removal');assert.equal(h.document.activeElement,cleared);
 h.q('[data-builder-step="Review"]').click();assert.match(h.q('#dialog-body').textContent,/Choose a class/,'Review reads the cleared draft rather than the stale outgoing selection');
 h.q('[data-builder-step="Class"]').click();const usable=h.q('[data-builder-path="build.classId"]');assert.equal(usable.value,'');usable.focus();
 assert.doesNotThrow(()=>h.set(usable,fighter.id),'the replacement select remains usable');
 assert.equal(h.nativeSelectChanges.length,3);assert.ok(h.nativeSelectChanges.every(event=>event.connected));
 const reselected=h.q('[data-builder-path="build.classId"]');assert.equal(reselected.value,fighter.id);assert.equal(h.document.activeElement,reselected);
 h.action('builder-cancel').click();assert.equal(h.q('#editor-dialog').open,false);assert.equal(storage.get(key),before,'cancel keeps the original saved library byte-identical');
 storage.clear();
});

test('completion checklist Review navigation reaches the missing option with keyboard focus and preserves cancel and incomplete save',()=>{
 storage.clear();
 const metadata={races:[],archetypes:[],classes:[{id:'checklist-owner',name:'Checklist fixture owner',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],features:[{id:'checklist-feature',name:'Checklist fixture feature',level:1,details:'Choose the printed options.',choices:[{id:'checklist-picks',label:'Choices',count:2,options:[{id:'ready-choice',name:'A ready choice',details:'Ready.'},{id:'pending-choice',name:'Z pending choice',details:'Choose its detail.'}]}]}]}],automation:{sources:{'pending-choice':{choices:[{key:'detail',label:'Pending fixture detail',type:'text',count:1}]}}}};
 const seed=boot({metadata}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,catalog),c=rules.enable(State.createCharacter());c.id='checklist-event-fixture';c.name='Checklist event fixture';c.build.classId='checklist-owner';c.build.choices['checklist-picks']=['ready-choice','pending-choice'];
 const source=rules.derive(c).featPlan.sources.find(source=>source.optionId==='pending-choice');assert.deepEqual(Array.from(rules.derive(c).featPlan.specs[source.id].missing),['Pending fixture detail']);
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const h=boot({metadata});h.flush();const before=storage.get(key);
 h.action('builder').click();h.q('[data-builder-step="Review"]').click();
 const link=h.q('[data-action="builder-review-choice"][data-source-id="'+source.id+'"]');assert.match(link.textContent,/Pending fixture detail/);link.click();
 assert.match(h.q('[data-builder-task-heading]').textContent,/Checklist fixture feature/);assert.equal(h.document.activeElement,h.q('[data-builder-task-heading]'),'Review navigation focuses the owning task heading');
 const detail=h.q('[data-builder-feat-choice][data-feat-id="'+source.id+'"][data-choice-key="detail"]');detail.focus();h.set(detail,'Completed fixture detail');assert.equal(h.document.activeElement,h.q('[data-builder-feat-choice][data-feat-id="'+source.id+'"][data-choice-key="detail"]'),'editing the detail preserves its control focus');
 h.q('[data-builder-step="Review"]').click();assert.equal(h.document.querySelector('[data-action="builder-review-choice"][data-source-id="'+source.id+'"]'),null);
 h.action('builder-cancel').click();assert.equal(storage.get(key),before,'cancel leaves saved bytes unchanged');
 h.action('builder').click();h.q('[data-builder-step="Review"]').click();assert.ok(h.q('[data-action="builder-review-choice"][data-source-id="'+source.id+'"]'),'cancelled edits do not mark the saved choice complete');h.action('builder-finish').click();
 const persisted=saved().characters.find(character=>character.id===c.id);assert.deepEqual(Array.from(rules.derive(persisted).featPlan.specs[source.id].missing),['Pending fixture detail'],'an incomplete supported build can still be saved');storage.clear();
});

test('hosted character starts with core rules, lazily opens spells, and restores saved rule references',async()=>{
 storage.clear();
 const h=boot({lazy:true});await delay(0);
 assert.deepEqual(h.requests,['builder','classes','races','items','feats','backgrounds']);
 assert.equal(h.q('.sheet-shell').inert,false);
 h.action('catalog','[data-kind="spells"]').click();await delay(0);
 assert.equal(h.requests.at(-1),'spells');assert.match(h.q('#catalog-count').textContent,/matching/);
 h.document.querySelector('[data-action="add-catalog"]').click();h.action('close-dialog').click();
 assert.equal(saved().characters[0].spells.length,1);
 const reopened=boot({lazy:true});await delay(0);
 assert.ok(reopened.requests.includes('spells'));
 assert.doesNotMatch(reopened.q('#pane-spells').textContent,/missing from this rules snapshot|has not loaded/);
 assert.ok(!reopened.requests.includes('monsters'));
 storage.clear();
});

test('a delayed rule picker cannot replace a newer character dialog',async()=>{
 storage.clear();let resolve;
 const pending=new Promise(done=>{resolve=done;});
 const h=boot({lazy:true,delay:key=>key==='spells'?pending:Promise.resolve()});await delay(0);
 h.action('catalog','[data-kind="spells"]').click();
 h.action('identity').click();assert.equal(h.q('#dialog-title').textContent,'Edit character');
 resolve();await delay(0);
 assert.equal(h.q('#dialog-title').textContent,'Edit character');
 storage.clear();
});
test('character controls, backups and concurrent saves (DOM simulation)', {timeout:30000}, async()=>{
 let h=boot();const set=(p,v)=>h.set(h.field(p),v),act=(...args)=>h.action(...args).click(),direct=(name,v)=>h.set(h.q('#'+name),v);const cur=()=>{const s=saved();return s.characters.find(x=>x.id===s.activeId);};
 h.set(h.q('#character-name'),'Naura of Druva',false);h.flush();assert.equal(cur().name,'Naura of Druva');h=boot();assert.equal(h.q('#character-name').value,'Naura of Druva');
 for(const [k,v] of Object.entries({hp:20,tempHP:4,arcaneHealth:8,block:5,tempBlock:1})){set('resources.'+k+'.max',v);set('resources.'+k+'.current',v);}
 act('resource','[data-key="block"][data-delta="-2"]');assert.equal(cur().resources.tempBlock.current,0);assert.equal(cur().resources.block.current,4);
 act('grant-temp');h.q('#temp-grant').value='3';act('apply-temp');act('grant-temp');h.q('#temp-grant').value='2';act('apply-temp');assert.equal(cur().resources.tempBlock.current,3);
 h.q('#health-pool').value='hp';h.q('#health-amount').value='6';act('health','[data-sign="-1"]');assert.equal(cur().resources.hp.current,14);assert.equal(cur().resources.tempHP.current,4);assert.equal(cur().resources.arcaneHealth.current,8);
 direct('health-pool','arcaneHealth');direct('health-amount','2');const impendingClick=h.action('health','[data-sign="-1"]');h.fire(h.field('resources.arcaneHealth.current'),'change');assert(impendingClick.isConnected);impendingClick.click();assert.equal(cur().resources.arcaneHealth.current,6);assert.equal(cur().resources.hp.current,14);assert.equal(h.q('#health-pool').value,'arcaneHealth');assert.equal(h.q('#health-amount').value,'2');
 set('abilities.str',16);set('training.skills.Athletics','2');set('training.skillBonuses.Athletics',1);h.flush();
 assert.equal(h.action('roll','[data-label="Strength check"]').dataset.bonus,'3');assert.equal(h.action('roll','[data-label="Athletics"]').dataset.bonus,'8');
 for(const [kind,sec,word]of [['spells','spells','arcane hex'],['inventory','items','Dagger'],['features','feats','Agile']]){
  act('catalog','[data-kind="'+kind+'"]');const entry=catalog.find(x=>x.key===sec).entries.find(x=>x.name.toLowerCase()===word.toLowerCase())||catalog.find(x=>x.key===sec).entries[0];
  h.set(h.q('#catalog-query'),entry.name,false);const id=h.context.RuleIdentity.entryId(sec,entry);
  const choose=()=>{const b=h.document.querySelectorAll('[data-action="add-catalog"]').find(n=>n.dataset.entryId===id);assert(b,entry.name);b.click();};choose();choose();act('close-dialog');
  const records=cur()[kind];assert.equal(records.length,kind==='inventory'?2:1);assert.equal(new Set(records.map(i=>i.id)).size,records.length);assert(records.every(i=>i.entryId===id));
 }
 set('spells.0.prepared',true);set('inventory.0.equipped',true);h.flush();const original=cur();assert(original.spells[0].prepared);assert(original.inventory[0].equipped);assert(!original.inventory[1].equipped);
 act('export');const [download]=h.downloads;assert.equal(download.name,'Naura-of-Druva.json');const text=await download.blob.text();assert(JSON.parse(text).character.spells[0].prepared);
 const backup=h.q('#backup-input'),beforeInvalid=storage.get(key),invalidNumber=JSON.parse(text);invalidNumber.character.resources.hp.current=1.25;
 for(const invalid of ['{}','{',JSON.stringify({...JSON.parse(text),version:2}),JSON.stringify(invalidNumber)]){
  backup.files=[{size:invalid.length,text:async()=>invalid}];h.fire(backup,'change');await delay(5);
  assert.equal(storage.get(key),beforeInvalid,'invalid import changed existing saves');assert.equal(saved().characters.length,1);assert.equal(cur().id,original.id);assert.equal(h.q('#character-name').value,original.name);assert.match(h.q('#toast').textContent,/backup|file|format|version|number/i);
 }
 backup.files=[{size:text.length,text:async()=>text}];h.fire(backup,'change');await delay(5);assert.equal(saved().characters.length,2);assert.notEqual(cur().id,original.id);assert.equal(cur().spells[0].entryId,original.spells[0].entryId);assert(cur().inventory[0].equipped);h=boot();assert.equal(h.q('#character-name').value,original.name);assert(h.field('spells.0.prepared').checked);
 {
  act('add-slot');act('add-slot');set('spellSlots.1.level',1);h.flush();
  assert.equal(new Set(cur().spellSlots.map(s=>s.level)).size,cur().spellSlots.length,'duplicate slot levels persisted');h=boot();assert.equal(h.q('#character-name').value,original.name);
 }
 const idle=boot(), active=boot();const beforeEdit=cur().id;
 active.set(active.q('#character-name'),'Newer in active tab');active.flush();assert.equal(cur().id,beforeEdit);
 const latest=storage.get(key);idle.fire(idle.context.window,'pagehide');assert.equal(storage.get(key),latest,'idle closing tab overwrote newer changes');
 const typing=boot();const max=typing.field('resources.hp.max'),current=typing.field('resources.hp.current');
 typing.set(max,'100');typing.set(current,'100');typing.flush();assert.equal(cur().resources.hp.current,100);
 max.focus();for(const digits of ['2','20','200']){typing.set(max,digits,false);typing.flush();assert.equal(cur().resources.hp.current,100);assert.equal(cur().resources.hp.max,100);}
 typing.fire(max,'change');typing.flush();assert.equal(cur().resources.hp.current,100);assert.equal(cur().resources.hp.max,200);
 current.focus();typing.set(current,'87',false);assert.equal(cur().resources.hp.current,100);typing.fire(typing.context.window,'pagehide');assert.equal(cur().resources.hp.current,87);assert.equal(boot().field('resources.hp.current').value,'87');
 const hidden=boot();const hiddenCurrent=hidden.field('resources.hp.current');hiddenCurrent.focus();hidden.set(hiddenCurrent,86,false);hidden.document.hidden=true;hidden.fire(hidden.document,'visibilitychange');assert.equal(cur().resources.hp.current,86);
 const exportNumeric=boot();const pending=exportNumeric.field('resources.hp.current');pending.focus();exportNumeric.set(pending,85,false);exportNumeric.action('export').click();assert.equal(JSON.parse(await exportNumeric.downloads[0].blob.text()).character.resources.hp.current,85);
 console.log('PASS — typing 2, 20, 200 without change never clamps 100 current HP; committing saves maximum 200; pagehide, hidden and backup export flush the pending numeric input.');
 {
  for(const fieldName of ['resources.hp.current','training.skillBonuses.Perception']){
   const staleNumber=boot(),editor=boot();staleNumber.field(fieldName).focus();editor.set(editor.q('#character-name'),'Newer after focus on '+fieldName);editor.flush();
   const beforeIdle=storage.get(key);staleNumber.fire(staleNumber.context.window,'pagehide');assert(storage.get(key)===beforeIdle,'Closing a tab with an unchanged, focused '+fieldName+' wrote to storage after another tab edited that character');
  }
  console.log('PASS — stale tab pagehide with focused untouched HP or an absent skill-bonus field displayed at 0 leaves newer storage byte-identical.');
 }
 const left=boot(),right=boot(),beforeNames=saved().characters.length;
 for(const [tab,name]of [[left,'Independent tab A'],[right,'Independent tab B']]){
   tab.action('new').click();tab.set(tab.field('name'),name);tab.flush();tab.action('done').click();
 }
 const both=saved().characters;assert.equal(both.length,beforeNames+2);assert(both.some(c=>c.name==='Independent tab A'));assert(both.some(c=>c.name==='Independent tab B'));
 console.log("PASS — markup-backed delegated UI harness: autosave/reload; 2-block cross-pool spend; max grant; HP/Arcane/temp HP independence; health choices retained; blur retains button; ability and skill bonuses; catalog IDs, duplicates and equipment copies; backup export, invalid and valid file imports; idle tab cannot overwrite a newer save; two independently created sheets coexist.");
 {const first=both.find(c=>c.name==='Independent tab A');const chooser=boot();chooser.set(chooser.q('#character-picker'),first.id);const reopened=boot();assert.equal(reopened.q('#character-name').value,first.name,'last selected character did not survive reload');}
 const originalForConflict=cur(),beforeConflict=saved().characters.length,writer=boot(),stale=boot();
 writer.set(writer.field('notes'),'Independent first edit');writer.flush();
 stale.set(stale.q('#character-name'),'Conflicting name');stale.flush();
 const conflicted=saved(),firstWriter=conflicted.characters.find(c=>c.id===originalForConflict.id),copy=cur();
 assert.equal(conflicted.characters.length,beforeConflict+1);assert.equal(firstWriter.notes,'Independent first edit');assert.equal(firstWriter.name,originalForConflict.name);
 assert.notEqual(copy.id,firstWriter.id);assert.equal(copy.name,'Conflicting name (local copy)');assert.equal(copy.notes,originalForConflict.notes);
 assert.equal(stale.q('#character-picker').value,copy.id,'conflict copy must be selected in the character picker');
 assert.equal(stale.q('#character-name').value,copy.name,'header must show the conflict copy name');
 assert.match(stale.q('#toast').textContent,/another tab.+separate copy/);
 stale.set(stale.field('notes'),'Second edit on local copy');stale.flush();
 assert.equal(saved().characters.length,beforeConflict+1);assert.equal(cur().id,copy.id);assert.equal(cur().notes,'Second edit on local copy');

 const unavailable=boot(),beforeFailure=storage.get(key);let failedAttempts=0;
 unavailable.context.localStorage.setItem=()=>{failedAttempts++;throw new Error('Quota exceeded');};
 unavailable.set(unavailable.q('#character-name'),'Unsaved but exportable');unavailable.flush();
 assert.equal(failedAttempts,1);assert.equal(storage.get(key),beforeFailure);assert.match(unavailable.q('#save-status').textContent,/backup/i);
 unavailable.action('export').click();assert.equal(JSON.parse(await unavailable.downloads[0].blob.text()).character.name,'Unsaved but exportable');
 assert.equal(failedAttempts,1);assert.equal(storage.get(key),beforeFailure);

 const good=[structuredClone(firstWriter),structuredClone(copy)];const broken={id:'broken-id',name:'Broken',abilities:{str:[]}};
 const damagedBytes=JSON.stringify({version:1,activeId:broken.id,characters:[broken,...good]},null,2)+'\n';storage.set(key,damagedBytes);
 const recovery=boot();assert.equal(recovery.q('#character-name').value,good[0].name);assert.equal(recovery.q('#character-picker').children.length,2);assert.match(recovery.q('#toast').textContent,/Some device saves/);
 recovery.set(recovery.q('#character-picker'),good[1].id);assert.equal(recovery.q('#character-name').value,good[1].name);
 recovery.set(recovery.q('#character-name'),'Recovered with changes');recovery.flush();recovery.fire(recovery.context.window,'pagehide');
 recovery.action('export').click();assert.equal(JSON.parse(await recovery.downloads[0].blob.text()).character.name,'Recovered with changes');assert.equal(storage.get(key),damagedBytes);
 console.log('PASS — colliding same-character edits are preserved separately, subsequent edits target the copy, quota failure preserves prior bytes and supports export, partially invalid roster allows navigation/export and preserves original storage bytes.');
});


test('Druid can choose a third cantrip from the level selector, preview the next unchosen option and save it',()=>{
 storage.clear();const base=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,State=base.context.CharacterState,Rules=base.context.CharacterRules.create(metadata,catalog),Casting=base.context.CharacterCasting;
 let c=Rules.enable(State.normalizeCharacter({id:'druid-third',level:8}));c.build.classId=metadata.classes.find(cls=>cls.name==='Druid').id;c.build.raceId=metadata.races.find(race=>race.name==='Human').id;
 const cantrips=Casting.spellSelection(c,Rules.derive(c),catalog).eligible.filter(entry=>Casting.spellInfo(entry).cantrip);assert.ok(cantrips.length>2);c.spells=cantrips.slice(0,2).map((entry,index)=>({id:'starting'+index,entryId:Casting.spellId(entry),name:entry.name,classId:c.build.classId,prepared:true}));c=Rules.reconcile(c);storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));const h=boot({metadata});
 h.action('builder').click();h.q('[data-builder-step="Spells"]').click();assert.ok(h.q('[data-builder-spell-level]').querySelectorAll('option').some(item=>item.value==='0'));
 h.set(h.q('[data-builder-spell-level]'),'0');assert.equal(h.q('[data-spell-kind="cantrips"]').getAttribute('aria-pressed'),'true');const learn=h.action('builder-learn-spell');assert.equal(learn.getAttribute('disabled'),null);assert.ok(!c.spells.some(row=>row.entryId===learn.dataset.entryId));const picked=learn.dataset.entryId;learn.click();assert.match(h.q('#dialog-body').textContent,/Cantrips.*3 \/ 3/);
 h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();assert.ok(saved().characters[0].spells.some(row=>row.entryId===picked));
 const reopened=boot({metadata});reopened.action('builder').click();reopened.q('[data-builder-step="Spells"]').click();reopened.q('[data-spell-kind="cantrips"]').click();assert.match(reopened.q('#dialog-body').textContent,/3 \/ 3/);reopened.action('builder-cancel').click();
});

test('equipment catalog and owned-item editor stay compact and edit the correct duplicate item',()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,h=boot({metadata});h.action('new').click();h.q('[data-builder-step="Equipment"]').click();h.set(h.q('[data-builder-item-query]'),'Dagger',false);const preview=h.q('[data-action="builder-preview-item"]');preview.click();h.action('builder-add-item').click();h.action('builder-add-item').click();h.q('[data-equipment-view="inventory"]').click();const rows=h.q('[aria-label="Your equipment"]').querySelectorAll('[data-action="builder-edit-item"]');assert.equal(rows.length,2);rows[0].click();assert.equal(h.q('#dialog-body').querySelectorAll('[data-builder-gear="quantity"]').length,1);h.set(h.q('[data-builder-gear="quantity"]'),4);h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();assert.deepEqual(saved().characters.find(c=>c.inventory.length===2).inventory.map(row=>row.quantity),[4,1]);
});


test('spell-level improvements follow the selected casting level rather than character level',()=>{
 storage.clear();
 const seed=boot(),entries=catalog.find(section=>section.key==='spells').entries;
 const spells=['Call order','Thornmantle'].map(name=>({id:name,name,entryId:seed.context.CharacterCasting.spellId(entries.find(entry=>entry.name===name)),prepared:true}));
 const c=seed.context.CharacterState.normalizeCharacter({id:'call-order-levels',level:12,spells,spellSlots:[{level:2,current:1,max:1},{level:3,current:1,max:1}]});
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const h=boot();h.q('[data-tab="spells"]').click();
 const card=h.q('[data-spell-card="Call order"]');
 assert.equal(card.querySelector('[data-current-upcast]').textContent,'');
 h.set(card.querySelector('[data-spell-option]'),'manual:3');
 assert.match(card.querySelector('[data-current-upcast]').textContent,/3rd spell level/);
 assert.doesNotMatch(card.querySelector('[data-current-upcast]').textContent,/4th spell level/);
 assert.equal(h.q('[data-spell-card="Thornmantle"]').querySelector('[data-current-upcast]'),null);
});

test('spell rule dialogs and selected upgrades show full named option rules',()=>{
 storage.clear();
 const fixture=structuredClone(catalog),seed=boot({catalog:fixture});
 const entry=fixture.find(section=>section.key==='spells').entries.find(entry=>entry.name==='ward');
 const entryId=seed.context.RuleIdentity.entryId('spells',entry);
 const option={id:'hidden-option-id',name:'Radiant reach',ownDetails:'Printed first paragraph.\n\nPrinted second paragraph.',repeatLimit:1};
 const profile={id:'hidden-list-id',entryId,name:entry.name,label:'Protective variations',intro:'Printed introductory rules.',kind:'cantrip',levels:[5],options:[option],automatic:[]};
 entry.spellUpgrades={meta:{id:profile.id,name:profile.label,desc:profile.intro},items:[{id:option.id,name:option.name,desc:option.ownDetails}]};
 const c=seed.context.CharacterState.normalizeCharacter({id:'named-upgrades',level:5,spells:[{id:'ward-use',name:entry.name,entryId,prepared:true}],build:{enabled:true,choices:{[profile.id]:[option.id]}}});
 storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const h=boot({catalog:fixture,metadata:{spellProgressions:[profile]}});
 h.q('[data-tab="spells"]').click();
 const card=h.q('[data-spell-card="ward-use"]');
 assert.match(card.querySelector('.spell-progression').textContent,/Radiant reach.*Printed first paragraph\.\s+Printed second paragraph\./s);
 card.closest('.list-card').querySelector('[data-action="read-rule"]').click();
 const visible=h.q('#dialog-body').textContent;
 assert.match(visible,/Protective variations.*Printed introductory rules.*Radiant reach.*Printed first paragraph\.\s+Printed second paragraph\./s);
 assert.doesNotMatch(visible,/hidden-option-id|hidden-list-id/);
});

test('renamed class and feature labels appear in builder controls without changing saved choice IDs',()=>{
 storage.clear();const seed=boot(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const cls=metadata.classes.find(row=>row.name==='Fighter'),feature=cls.features.find(row=>row.name==='Fighting skills'),group=feature.choices[0],option=group.options.find(row=>row.name==='Armor training');
 cls.displayName='Vanguard';feature.displayName='Combat disciplines';group.displayLabel='Training choices';option.displayName='Armored poise';
 const c=seed.context.CharacterState.normalizeCharacter({id:'stable-labels',build:{enabled:true,classId:cls.id,choices:{[group.id]:[option.id]}}});storage.set(key,JSON.stringify({version:1,activeId:c.id,characters:[c]}));
 const h=boot({metadata});h.action('builder').click();h.q('[data-builder-step="Class"]').click();assert.match(h.q('#dialog-body').textContent,/Vanguard/);
 h.q('[data-builder-step="Features"]').click();assert.match(h.q('#dialog-body').textContent,/Combat disciplines/);assert.match(h.q('#dialog-body').textContent,/Training choices/);h.document.querySelectorAll('[data-action="builder-task"]').find(node=>node.dataset.taskId===group.id).click();assert.match(h.q('#dialog-body').textContent,/Armored poise/);
 h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();assert.deepEqual(saved().characters[0].build.choices[group.id],[option.id]);assert.match(h.q('#character-subtitle').textContent,/Vanguard/);
});

const lifecycleCatalog=(spells=[])=>['classes','races','items','feats','backgrounds','spells'].map(key=>({key,title:key,entries:key==='spells'?spells:[]}));

test('a failed required backup download preserves the current sheet and retries with its granted spell intact',async()=>{
 storage.clear();
 const spell={name:'Fixture beacon',group:'Arcane cantrips',details:{lvl:'0',description:'Controlled import spell.'}},spellId=JSON.stringify(['spells',spell.group,spell.name]);spell.entryId=spellId;
 const fixture=lifecycleCatalog([spell]),metadata=recoveryMetadata(),feature={id:'fixture-import-gift',name:'Fixture gift',level:1,details:'Choose the controlled spell.',choices:[]};
 metadata.classes[0].features.push(feature);metadata.automation={sources:{[feature.id]:{choices:[{key:'learn',label:'Gift spell',type:'spell',count:1,level:0,traditions:['arcane'],grantSpell:{ability:'int',resource:'free'}}]}}};
 const seed=boot({catalog:fixture,metadata}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixture);
 const original=State.normalizeCharacter({id:'current-import-sheet',name:'Current sheet',notes:'Retain this sheet.'});
 let imported=rules.enable(State.normalizeCharacter({id:'backup-import-sheet',name:'Imported gift'}));imported.build.classId=metadata.classes[0].id;imported.build.featChoices[feature.id]={learn:[spellId]};imported=rules.reconcile(imported);
 assert.deepEqual(Array.from(imported.spells,row=>row.entryId),[spellId],'the controlled backup starts with its active feature grant');
 const backup=State.exportCharacter(imported);storage.set(key,JSON.stringify({version:1,activeId:original.id,characters:[original]}));
 let fail=true;const h=boot({catalog:fixture,metadata,lazy:true,delay:key=>key==='spells' && fail?Promise.reject(new Error('Controlled import download failed')):Promise.resolve()});await delay(0);
 const before=storage.get(key),input=h.q('#backup-input');input.files=[{size:backup.length,text:async()=>backup}];h.fire(input,'change');await delay(0);
 assert.equal(storage.get(key),before,'a failed required download cannot commit a partial import');assert.equal(h.q('#character-name').value,original.name);assert.equal(h.q('#character-picker').children.length,1);assert.match(h.q('#toast').textContent,/Controlled import download failed/);
 fail=false;h.fire(input,'change');await delay(0);
 const result=saved(),copy=result.characters.find(character=>character.id===result.activeId);
 assert.equal(result.characters.length,2);assert.notEqual(copy.id,imported.id);assert.notEqual(copy.id,original.id);assert.equal(copy.name,imported.name);
 assert.deepEqual(copy.spells.map(row=>({entryId:row.entryId,featSource:row.featSource,castingAbility:row.castingAbility,ruleCasting:row.ruleCasting})),JSON.parse(JSON.stringify(imported.spells.map(row=>({entryId:row.entryId,featSource:row.featSource,castingAbility:row.castingAbility,ruleCasting:row.ruleCasting})))));
 assert.deepEqual(result.characters.find(character=>character.id===original.id),JSON.parse(JSON.stringify(original)));assert.match(h.q('#toast').textContent,/Backup loaded as a separate character/);
 storage.clear();
});

for(const request of ['builder','new'])test(`switching sheets cancels a pending ${request} request and permits a fresh builder`,async()=>{
 storage.clear();const metadata=recoveryMetadata(),fixture=lifecycleCatalog(),seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState;
 const first=State.normalizeCharacter({id:'pending-builder-first',name:'First sheet'}),second=State.normalizeCharacter({id:'pending-builder-second',name:'Second sheet'});
 storage.set(key,JSON.stringify({version:1,activeId:first.id,characters:[first,second]}));
 let release;const pending=new Promise(resolve=>{release=resolve;}),h=boot({metadata,catalog:fixture,lazy:true,delay:key=>key==='spells'?pending:Promise.resolve()});await delay(0);
 h.action(request).click();h.set(h.q('#character-picker'),second.id);const switched=storage.get(key);
 assert.equal(h.q('#character-name').value,second.name);assert.equal(h.q('#editor-dialog').open,false);
 release();await delay(0);
 assert.equal(h.q('#editor-dialog').open,false,'completion of the old request must not open a builder after a sheet switch');assert.equal(recoveryDrafts().length,0);assert.equal(storage.get(key),switched);
 h.action('builder').click();assert.equal(h.q('#editor-dialog').open,true);assert.equal(h.q('[data-builder-path="name"]').value,second.name);h.action('builder-cancel').click();assert.equal(storage.get(key),switched);assert.equal(recoveryDrafts().length,0);
 storage.clear();
});

test('builder choice actions keep keyboard focus on a usable related option after selection and removal',()=>{
 storage.clear();const metadata=recoveryMetadata();metadata.classes[0].features=[{id:'keyboard-feature',name:'Keyboard fixture feature',level:1,details:'Choose one option.',choices:[{id:'keyboard-picks',label:'Fixture choice',count:1,options:[{id:'keyboard-option',name:'Keyboard option',details:'Controlled option rules.'}]}]}];
 const h=boot({metadata,catalog:lifecycleCatalog()});h.action('new').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-path="build.classId"]'),metadata.classes[0].id);h.q('[data-builder-step="Features"]').click();
 const choose=h.action('builder-choose-option');choose.focus();choose.click();
 assert.equal(choose.isConnected,false);assert.equal(h.action('builder-choose-option').getAttribute('disabled'),'');
 let focused=h.document.activeElement;assert.equal(focused.isConnected,true);assert.equal(focused.getAttribute('disabled'),null);assert.equal(focused.dataset.action,'builder-preview-option');assert.equal(focused.dataset.optionId,'keyboard-option');assert.ok(focused.closest('.builder-chosen'),'selection moves to its chosen summary');
 const remove=h.action('builder-remove-choice');remove.focus();remove.click();
 focused=h.document.activeElement;assert.equal(remove.isConnected,false);assert.equal(focused.isConnected,true);assert.equal(focused.getAttribute('disabled'),null);assert.equal(focused.dataset.optionId,'keyboard-option');assert.ok(focused.closest('.builder-option-list'),'removal returns to the available option');
 h.action('builder-cancel').click();storage.clear();
});

test('the final builder equipment page focuses its first newly revealed item',()=>{
 storage.clear();const entries=Array.from({length:49},(_,index)=>({name:'Keyboard item '+String(index).padStart(2,'0'),group:'Other gear',details:{cost:'1 gp'}})),fixture=lifecycleCatalog();fixture.find(section=>section.key==='items').entries=entries;
 const h=boot({metadata:recoveryMetadata(),catalog:fixture,trackRuleCalculations:true});h.action('new').click();h.q('[data-builder-step="Equipment"]').click();
 const shown=h.q('#builder-equipment-options').querySelectorAll('[data-action="builder-preview-item"]').length,more=h.action('builder-more-items');assert.ok(shown>0 && shown<entries.length);more.focus();h.ruleCalculations.derive=0;more.click();
 const cards=h.q('#builder-equipment-options').querySelectorAll('[data-action="builder-preview-item"]');assert.equal(cards.length,entries.length);assert.equal(h.document.querySelector('[data-action="builder-more-items"]'),null);assert.equal(more.isConnected,false);assert.equal(h.document.activeElement,cards[shown],'pagination continues at the first new result');assert.equal(h.document.activeElement.getAttribute('disabled'),null);assert.equal(h.ruleCalculations.derive,1,'focus routing reuses the action calculation');
 h.action('builder-cancel').click();storage.clear();
});

test('removing builder equipment focuses the next owned item or the empty Equipment stage',()=>{
 storage.clear();const fixture=lifecycleCatalog();fixture.find(section=>section.key==='items').entries=[{name:'Keyboard rope',group:'Other gear',details:{cost:'1 gp'}}];
 const h=boot({metadata:recoveryMetadata(),catalog:fixture});h.action('new').click();h.q('[data-builder-step="Equipment"]').click();h.action('builder-add-item').click();h.action('builder-add-item').click();h.action('builder-equipment-view','[data-equipment-view="inventory"]').click();
 const remove=h.action('builder-remove-item');remove.focus();remove.click();
 const remaining=h.q('[data-action="builder-edit-item"][aria-pressed="true"]');assert.equal(h.document.activeElement,remaining);assert.equal(remaining.isConnected,true);assert.equal(remaining.getAttribute('disabled'),null);
 const last=h.action('builder-remove-item');last.focus();last.click();assert.equal(h.document.querySelector('[data-action="builder-edit-item"]'),null);assert.equal(h.document.activeElement,h.q('[data-builder-stage-heading]'));assert.equal(h.document.activeElement.textContent,'Equipment');
 h.action('builder-cancel').click();storage.clear();
});

test('learning and removing a builder spell keep keyboard focus on that spell',()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,h=boot({metadata}),wizard=metadata.classes.find(cls=>cls.name==='Wizard');
 h.action('new').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-path="build.classId"]'),wizard.id);h.q('[data-builder-step="Spells"]').click();
 const learn=h.action('builder-learn-spell'),entryId=learn.dataset.entryId;assert.equal(learn.getAttribute('disabled'),null);learn.focus();learn.click();
 let focused=h.document.activeElement;assert.equal(focused.isConnected,true);assert.equal(focused.getAttribute('disabled'),null);assert.equal(focused.dataset.action,'builder-preview-spell');assert.equal(focused.dataset.entryId,entryId);assert.ok(focused.closest('.builder-chosen'));
 const remove=h.action('builder-remove-spell');remove.focus();remove.click();
 focused=h.document.activeElement;assert.equal(focused.isConnected,true);assert.equal(focused.getAttribute('disabled'),null);assert.equal(focused.dataset.action,'builder-preview-spell');assert.equal(focused.dataset.entryId,entryId);assert.ok(focused.closest('.builder-option-list'));
 h.action('builder-cancel').click();storage.clear();
});

test('each explicit builder Save reports unavailable device storage after the previous failure toast expires',()=>{
 storage.clear();const h=boot({metadata:recoveryMetadata(),catalog:lifecycleCatalog()}),before=storage.get(key),setTimer=h.context.setTimeout;
 let expireToast,attempts=0;
 h.context.setTimeout=(callback,ms)=>{if(ms===6500)expireToast=callback;return setTimer(callback,ms);};
 h.action('new').click();h.set(h.q('[data-builder-path="name"]'),'First unsaved draft',false);h.q('[data-builder-step="Review"]').click();
 h.context.localStorage.setItem=(name,value)=>{if(name===key){attempts++;throw new Error('Controlled sheet quota');}storage.set(name,value);};
 h.action('builder-finish').click();
 assert.equal(attempts,1);assert.equal(storage.get(key),before);assert.equal(h.q('#editor-dialog').open,false);assert.equal(h.q('#character-name').value,'First unsaved draft');
 assert.equal(h.q('#toast').hidden,false);assert.match(h.q('#toast').textContent,/not saved|could not save/i);assert.match(h.q('#toast').textContent,/backup/i);assert.match(h.q('#save-status').textContent,/Use Save backup/);
 const first=recoveryDrafts();assert.equal(first.length,1);assert.equal(JSON.parse(first[0][1]).character.name,'First unsaved draft');
 assert.equal(typeof expireToast,'function');expireToast();assert.equal(h.q('#toast').hidden,true,'run the real toast expiry callback');
 h.action('builder').click();h.set(h.q('[data-builder-path="name"]'),'Second unsaved draft',false);h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();
 assert.equal(attempts,1,'known-unavailable storage keeps its existing no-retry behavior');assert.equal(storage.get(key),before);assert.equal(h.q('#editor-dialog').open,false);assert.equal(h.q('#character-name').value,'Second unsaved draft');
 assert.equal(h.q('#toast').hidden,false,'this explicit Save must show a fresh failure notice');assert.match(h.q('#toast').textContent,/not saved|could not save/i);assert.match(h.q('#toast').textContent,/backup/i);assert.match(h.q('#save-status').textContent,/Use Save backup/);
 assert.equal(recoveryDrafts().length,2);assert.equal(storage.get(first[0][0]),first[0][1]);assert.ok(recoveryDrafts().some(([,raw])=>JSON.parse(raw).character.name==='Second unsaved draft'));
 storage.clear();
});

test('a successful explicit builder Save clears recovery without reporting a device-save failure',()=>{
 storage.clear();const h=boot({metadata:recoveryMetadata(),catalog:lifecycleCatalog()});h.action('new').click();h.set(h.q('[data-builder-path="name"]'),'Saved feedback control',false);h.q('[data-builder-step="Review"]').click();assert.equal(recoveryDrafts().length,1);
 h.action('builder-finish').click();
 assert.equal(saved().characters.find(character=>character.id===saved().activeId).name,'Saved feedback control');assert.equal(h.q('#editor-dialog').open,false);assert.equal(recoveryDrafts().length,0);assert.equal(h.q('#save-status').textContent,'Saved on this device');
 assert.doesNotMatch(h.q('#toast').textContent,/not saved|could not save|backup/i);assert.equal(h.q('#toast').hidden,true);
 storage.clear();
});

function recordedRollSheet(roll=5){
 storage.clear();const metadata=recoveryMetadata(),fixture=lifecycleCatalog(),seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixture);
 let character=rules.enable(State.normalizeCharacter({id:'recorded-roll',name:'Recorded HP fixture',level:2}));character.build.classId='recovery-owner';character.build.classOrder=['recovery-owner','recovery-owner'];character.build.health.hpMode='rolled';character.build.health.rolls=[roll];character=rules.reconcile(character);
 storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));const h=boot({metadata,catalog:fixture,trackRuleCalculations:true});h.action('builder').click();h.q('[data-builder-step="Review"]').click();return h;
}

test('invalid recorded roll feedback is associated and live, protects recovery, and Save focuses the connected field',()=>{
 const h=recordedRollSheet(),before=storage.get(key),input=h.q('[data-builder-path="build.health.rolls.0"]');input.focus();h.ruleCalculations.derive=0;h.set(input,'0',false);
 assert.equal(input.isConnected,true);assert.equal(h.document.activeElement,input);assert.equal(input.value,'0');assert.equal(input.getAttribute('aria-invalid'),'true');assert.equal(h.ruleCalculations.derive,0,'typing errors adds no rule calculation');
 const error=h.q('#'+input.getAttribute('aria-describedby'));assert.equal(error.hidden,false);assert.match(error.textContent,/whole number from 1 to 8/);assert.match(error.textContent,/last accepted roll of 5/);
 const live=h.q('#builder-hp-roll-status');assert.equal(live.getAttribute('role'),'status');assert.equal(live.getAttribute('aria-live'),'polite');assert.match(live.textContent,/last accepted roll of 5/);
 assert.equal(JSON.parse(recoveryDrafts()[0][1]).character.build.health.rolls[0],5);
 const save=h.action('builder-finish');save.focus();save.click();
 const focused=h.document.activeElement;assert.equal(h.q('#editor-dialog').open,true);assert.equal(focused,h.q('[data-builder-path="build.health.rolls.0"]'));assert.equal(focused.isConnected,true);assert.equal(focused.value,'0');assert.equal(storage.get(key),before);assert.equal(h.ruleCalculations.derive,1,'failed Save reuses its action snapshot');
 h.set(focused,'6');assert.equal(h.q('[data-builder-path="build.health.rolls.0"]').getAttribute('aria-invalid'),null);h.action('builder-finish').click();
 assert.equal(h.q('#editor-dialog').open,false);assert.equal(saved().characters[0].build.health.rolls[0],6);assert.equal(saved().characters[0].resources.hp.max,14);assert.equal(recoveryDrafts().length,0);storage.clear();
});

test('clearing an invalid recorded roll remains an incomplete save with its fixed average',()=>{
 const h=recordedRollSheet(4);h.set(h.q('[data-builder-path="build.health.rolls.0"]'),'0');h.action('builder-finish').click();
 h.set(h.q('[data-builder-path="build.health.rolls.0"]'),'');assert.match(h.q('#dialog-body').textContent,/Record the level 2 HP roll/);assert.equal(h.q('[data-builder-path="build.health.rolls.0"]').getAttribute('aria-invalid'),null);
 h.action('builder-finish').click();assert.equal(h.q('#editor-dialog').open,false);assert.equal(saved().characters[0].build.health.rolls[0],null);assert.equal(saved().characters[0].resources.hp.max,13);storage.clear();
});

test('invalid recorded roll blur preserves the first navigation click and Tab transfer',()=>{
 const h=recordedRollSheet(),input=h.q('[data-builder-path="build.health.rolls.0"]');input.focus();h.set(input,'0',false);
 const ancestry=h.q('[data-builder-step="Ancestry"]');h.fire(ancestry,'pointerdown',{pointerId:1,button:0});h.fire(input,'change');
 assert.equal(ancestry.isConnected,true);h.fire(ancestry,'pointerup',{pointerId:1,type:'pointerup'});ancestry.click();h.flush();assert.equal(h.q('[data-builder-stage-heading]').textContent,'Ancestry');
 h.q('[data-builder-step="Review"]').click();const roll=h.q('[data-builder-path="build.health.rolls.0"]'),next=h.q('[data-builder-path="build.health.restAdjustment"]');roll.focus();
 h.fire(roll,'keydown',{key:'Tab'});h.fire(roll,'change');assert.equal(roll.isConnected,true);next.focus();h.flush();
 assert.equal(h.document.activeElement,h.q('[data-builder-path="build.health.restAdjustment"]'));assert.equal(h.document.activeElement.isConnected,true);
 h.action('builder-cancel').click();storage.clear();
});

async function deferredOwnedImport(barrier='file',start=true){
 storage.clear();const metadata=recoveryMetadata(),fixture=lifecycleCatalog(),spell={name:'Ownership fixture light',group:'Arcane cantrips',details:{lvl:'0',description:'Controlled import reference.'}};
 spell.entryId=JSON.stringify(['spells',spell.group,spell.name]);fixture.find(section=>section.key==='spells').entries=[spell];
 const seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState;
 const original=State.normalizeCharacter({id:'import-owner-original',name:'Original sheet',inventory:[{id:'original-rope',name:'Original rope',quantity:1,notes:'Original note'}]}),other=State.normalizeCharacter({id:'import-owner-other',name:'Other sheet'});
 const imported=State.normalizeCharacter({id:'import-owner-backup',name:'Backup sheet',inventory:[{id:'backup-lantern',name:'Backup lantern',quantity:1,notes:'Backup note'}],spells:[{id:'backup-light',entryId:spell.entryId,name:spell.name,prepared:true}]}),text=State.exportCharacter(imported);
 storage.set(key,JSON.stringify({version:1,activeId:original.id,characters:[original,other]}));let release,rejectLoad,fileRead=false;const pending=new Promise((resolve,reject)=>{release=resolve;rejectLoad=reject;});
 const h=boot({metadata,catalog:fixture,lazy:true,delay:key=>key==='spells' && barrier==='section'?pending:Promise.resolve()});await delay(0);
 const input=h.q('#backup-input'),before=storage.get(key);input.files=[{size:text.length,text:()=>{fileRead=true;return barrier==='file'?pending.then(()=>text):Promise.resolve(text);}}];
 const begin=()=>h.fire(input,'change');if(start){begin();await delay(0);assert.equal(fileRead,true);if(barrier==='section'){assert.ok(h.requests.includes('spells'));assert.equal(h.context.DndCatalog.isLoaded('spells'),false);}assert.equal(storage.get(key),before,'neither await barrier changes the saved library');}
 return {h,before,original,other,imported,input,begin,release:async()=>{release();await delay(0);},fail:async()=>{rejectLoad(new Error('Stale ownership download failed'));await delay(0);}};
}

for(const barrier of ['file','section'])test(`an import waiting for ${barrier} completion cannot take ownership from a newer row editor`,async()=>{
 const {h,before,original,release}=await deferredOwnedImport(barrier);h.action('edit-item','[data-list="inventory"][data-index="0"]').click();const name=h.field('inventory.0.name'),title=h.q('#dialog-title').textContent;
 assert.equal(name.value,'Original rope');await release();
 assert.equal(h.q('#character-name').value,original.name,'the stale import must not activate its backup behind the editor');assert.equal(h.q('#editor-dialog').open,true);assert.equal(h.q('#dialog-title').textContent,title);assert.equal(name.isConnected,true);assert.equal(storage.get(key),before);
 h.set(name,'Original rope edited in its own dialog');h.flush();
 assert.equal(saved().characters.length,2);assert.equal(saved().characters.find(character=>character.id===original.id).inventory[0].name,'Original rope edited in its own dialog');assert.equal(saved().activeId,original.id);
 h.action('close-dialog').click();storage.clear();
});

test('switching sheets while a backup file is being read cancels its pending activation',async()=>{
 const {h,other,release}=await deferredOwnedImport();h.set(h.q('#character-picker'),other.id);const switched=storage.get(key);await release();
 assert.equal(saved().activeId,other.id);assert.equal(h.q('#character-name').value,other.name);assert.equal(storage.get(key),switched);assert.equal(h.q('#editor-dialog').open,false);assert.equal(recoveryDrafts().length,0);
 storage.clear();
});

for(const barrier of ['file','section'])test(`a newer builder request owns the workflow while an import waits for ${barrier}`,async()=>{
 const {h,before,original,release}=await deferredOwnedImport(barrier);h.action('builder').click();await delay(0);
 if(barrier==='file'){assert.equal(h.q('#editor-dialog').open,true);h.set(h.q('[data-builder-path="name"]'),'Keep the active builder draft',false);}
 else assert.equal(h.q('#editor-dialog').open,false,'the newer builder can still be waiting for its own rules');
 const drafts=recoveryDrafts();await release();assert.equal(h.q('#editor-dialog').open,true);assert.equal(h.q('[data-builder-path="name"]').value,barrier==='file'?'Keep the active builder draft':original.name);assert.equal(h.q('#character-name').value,original.name);assert.equal(storage.get(key),before);
 if(barrier==='file')assert.deepEqual(recoveryDrafts(),drafts,'import completion cannot replace or retire the active draft');
 h.action('builder-cancel').click();assert.equal(recoveryDrafts().length,0);assert.equal(storage.get(key),before);storage.clear();
});

test('a newer New request supersedes an import even while both wait for the same required section',async()=>{
 const {h,before,original,release}=await deferredOwnedImport('section');h.action('new').click();await delay(0);assert.equal(h.q('#editor-dialog').open,false);await release();
 assert.equal(h.q('#editor-dialog').open,true);assert.equal(h.q('[data-builder-path="name"]').value,'');assert.equal(h.q('#character-name').value,original.name);assert.equal(storage.get(key),before);assert.equal(recoveryDrafts().length,1);assert.equal(JSON.parse(recoveryDrafts()[0][1]).isNew,true);
 h.action('builder-cancel').click();assert.equal(storage.get(key),before);assert.equal(recoveryDrafts().length,0);storage.clear();
});

test('an owned import closes and flushes its existing editor before swapping and ignores late old-row events',async()=>{
 const {h,original,imported,begin,release}=await deferredOwnedImport('file',false);h.action('edit-item','[data-list="inventory"][data-index="0"]').click();
 const oldName=h.field('inventory.0.name'),quantity=h.field('inventory.0.quantity'),remove=h.action('remove','[data-list="inventory"][data-index="0"]');quantity.focus();h.set(quantity,'3',false);begin();await release();
 assert.equal(h.q('#editor-dialog').open,false,'the ordinary editor closes through its normal route before the active sheet changes');
 const result=saved(),copy=result.characters.find(character=>character.id===result.activeId);assert.notEqual(copy.id,imported.id);assert.notEqual(copy.id,original.id);assert.equal(copy.name,imported.name);assert.equal(copy.inventory[0].name,'Backup lantern');assert.equal(result.characters.find(character=>character.id===original.id).inventory[0].quantity,3,'normal close flushes the old focused numeric edit');
 const after=storage.get(key);oldName.value='Late original editor text';
 // Deliver an already-bubbling outgoing event at the real delegated listener,
 // even if closing the dialog detached its old target in the meantime.
 h.fire(h.document,'input',{target:oldName});h.fire(h.document,'change',{target:oldName});h.fire(h.document,'click',{target:remove});h.flush();
 assert.equal(storage.get(key),after,'outgoing old-editor input and Remove cannot mutate the imported sheet');assert.equal(saved().characters.find(character=>character.id===copy.id).inventory[0].name,'Backup lantern');storage.clear();
});

test('an import resets its consumed file selection immediately and permits the same file after cancellation',async()=>{
 const {h,before,imported,input,begin,release}=await deferredOwnedImport('file',false);input.value='chosen-backup.json';begin();
 assert.equal(input.value,'','the File object is captured before its consumed selection is reset');
 h.action('edit-item','[data-list="inventory"][data-index="0"]').click();await release();assert.equal(storage.get(key),before);h.action('close-dialog').click();
 input.value='chosen-backup.json';begin();assert.equal(input.value,'','the same native file can trigger a fresh selection');await delay(0);
 const result=saved(),copy=result.characters.find(character=>character.id===result.activeId);assert.equal(copy.name,imported.name);assert.notEqual(copy.id,imported.id);assert.equal(result.characters.length,3);assert.equal(h.q('#editor-dialog').open,false);storage.clear();
});

for(const outcome of ['success','failure'])test(`a stale import section ${outcome} leaves newer dialog and toast status untouched`,async()=>{
 const {h,before,release,fail}=await deferredOwnedImport('section');h.action('edit-item','[data-list="inventory"][data-index="0"]').click();
 const message=h.q('#dialog-message'),toast=h.q('#toast');message.textContent='Newer editor status';toast.textContent='Newer visible status';toast.hidden=false;
 await (outcome==='success'?release():fail());
 assert.equal(message.isConnected,true);assert.equal(message.textContent,'Newer editor status');assert.equal(toast.textContent,'Newer visible status');assert.equal(toast.hidden,false);assert.equal(storage.get(key),before);assert.equal(h.q('#dialog-title').textContent,'Edit Original rope');h.action('close-dialog').click();storage.clear();
});

test('an older import completion cannot erase a newer queued selection or supersede its pending import',async()=>{
 const {h,before,imported,input,begin,release}=await deferredOwnedImport('file',false);input.value='older-backup.json';begin();
 const State=h.context.CharacterState,newer=State.normalizeCharacter({...imported,id:'newer-backup-source',name:'Newer backup',inventory:[{id:'newer-backup-item',name:'Newer backpack',quantity:1}]}),text=State.exportCharacter(newer);
 let finishNewer;const pending=new Promise(resolve=>{finishNewer=resolve;});input.files=[{size:text.length,text:()=>pending}];input.value='newer-backup.json';h.fire(input,'change');assert.equal(input.value,'');
 // Model the next native selection waiting for its change handler. Completion
 // of an already-consumed import must never reset this newer input value.
 input.value='queued-next-selection.json';await release();assert.equal(input.value,'queued-next-selection.json');assert.equal(storage.get(key),before,'the older request cannot apply while the newer one reads');
 finishNewer(text);await delay(0);
 const result=saved(),copy=result.characters.find(character=>character.id===result.activeId);assert.equal(result.characters.length,3);assert.equal(copy.name,newer.name);assert.equal(copy.inventory[0].name,'Newer backpack');assert.equal(input.value,'queued-next-selection.json');storage.clear();
});

test('a fresh spell picker sees a section loaded by a stale import without another download',async()=>{
 const {h,before,original,release}=await deferredOwnedImport('section');h.action('edit-item','[data-list="inventory"][data-index="0"]').click();const name=h.field('inventory.0.name');await release();
 assert.equal(h.q('#character-name').value,original.name);assert.equal(h.q('#editor-dialog').open,true);assert.equal(h.q('#dialog-title').textContent,'Edit Original rope');assert.equal(name.isConnected,true);assert.equal(storage.get(key),before);
 const section=h.context.DND_CATALOG.find(section=>section.key==='spells'),spell=section.entries[0],requests=h.requests.filter(key=>key==='spells').length;assert.equal(h.context.DndCatalog.isLoaded('spells'),true);assert.ok(spell);
 h.action('close-dialog').click();h.action('catalog','[data-kind="spells"]').click();
 assert.ok(h.q('#catalog-results').textContent.includes(spell.name),'the legitimate picker indexes the newly loaded section');assert.equal(h.q('#catalog-count').textContent,'1 matching rule');assert.equal(h.requests.filter(key=>key==='spells').length,requests,'already-loaded rules need no second download');
 const read=h.q('#catalog-results').querySelectorAll('[data-action="catalog-read"]').find(node=>node.dataset.entryId===spell.entryId);assert.ok(read);read.click();assert.equal(h.q('#dialog-title').textContent,spell.name,'the entry lookup is synchronized with its catalog row');assert.equal(storage.get(key),before);h.action('close-dialog').click();storage.clear();
});

for(const order of ['item-first','failure-first'])test(`partial import sections refresh each successful model when ${order}`,async()=>{
 storage.clear();const metadata=recoveryMetadata(),fixture=lifecycleCatalog(),spell={name:'Partial fixture spell',group:'Arcane cantrips',details:{lvl:'0',description:'Controlled partial spell.'}},item={name:'Partial fixture lantern',group:'Fixture magic',details:{id:'partial-lantern',category:'misc',description:'Controlled partial item.'}};
 spell.entryId=JSON.stringify(['spells',spell.group,spell.name]);fixture.find(section=>section.key==='spells').entries=[spell];fixture.push({key:'magic-items',title:'Fixture magic',entries:[item]});
 const seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState,itemId=seed.context.RuleIdentity.entryId('magic-items',item),original=State.normalizeCharacter({id:'partial-original',name:'Partial original',inventory:[{id:'original-rope',name:'Original rope',quantity:1}]}),imported=State.normalizeCharacter({id:'partial-backup',name:'Partial backup',spells:[{id:'partial-spell',entryId:spell.entryId,name:spell.name}],inventory:[{id:'partial-item',entryId:itemId,name:item.name,quantity:1}]}),text=State.exportCharacter(imported);
 storage.set(key,JSON.stringify({version:1,activeId:original.id,characters:[original]}));let rejectSpell,finishItem;const spellWait=new Promise((_,reject)=>{rejectSpell=reject;}),itemWait=new Promise(resolve=>{finishItem=resolve;});
 const h=boot({metadata,catalog:fixture,lazy:true,delay:key=>key==='spells'?spellWait:key==='magic-items'?itemWait:Promise.resolve()});await delay(0);const before=storage.get(key),input=h.q('#backup-input');input.files=[{size:text.length,text:async()=>text}];h.fire(input,'change');await delay(0);
 assert.ok(h.requests.includes('spells'));assert.ok(h.requests.includes('magic-items'));
 if(order==='item-first'){finishItem();await delay(0);assert.equal(h.context.DndCatalog.isLoaded('spells'),false);}
 else {rejectSpell(new Error('Controlled partial spell failure'));await delay(0);assert.match(h.q('#toast').textContent,/Controlled partial spell failure/,'failed imports report promptly while another section is still pending');assert.equal(h.context.DndCatalog.isLoaded('magic-items'),false);}
 h.action('edit-item','[data-list="inventory"][data-index="0"]').click();const name=h.field('inventory.0.name');h.q('#dialog-message').textContent='Newer partial-load editor';
 if(order==='failure-first'){finishItem();await delay(0);}
 assert.equal(h.context.DndCatalog.isLoaded('magic-items'),true);assert.equal(name.isConnected,true);assert.equal(h.q('#dialog-message').textContent,'Newer partial-load editor');assert.equal(storage.get(key),before);
 h.action('close-dialog').click();h.action('catalog','[data-kind="inventory"]').click();assert.ok(h.q('#catalog-results').textContent.includes(item.name),'each fulfilled section is indexed without waiting for the whole import');assert.equal(h.requests.filter(key=>key==='magic-items').length,1);
 if(order==='item-first'){h.q('#dialog-message').textContent='Newer equipment picker';h.q('#toast').textContent='Newer picker status';rejectSpell(new Error('Controlled late spell failure'));await delay(0);assert.equal(h.q('#dialog-message').textContent,'Newer equipment picker');assert.equal(h.q('#toast').textContent,'Newer picker status');}
 const read=h.q('#catalog-results').querySelectorAll('[data-action="catalog-read"]').find(node=>node.dataset.entryId===itemId);assert.ok(read);read.click();assert.equal(h.q('#dialog-title').textContent,item.name);assert.equal(storage.get(key),before);h.action('close-dialog').click();storage.clear();
});

for(const queued of [false,true])test(`an import-owned ${queued?'queued':'synchronous'} close cannot cancel the next delayed import or disturb its editor`,async()=>{
 storage.clear();const h=boot({metadata:recoveryMetadata(),catalog:lifecycleCatalog(),queuedDialogClose:queued}),State=h.context.CharacterState;h.set(h.field('name'),'Close-event original');h.flush();const originalId=saved().activeId;
 const first=State.normalizeCharacter({id:'close-backup-a',name:'Close backup A'}),second=State.normalizeCharacter({id:'close-backup-b',name:'Close backup B'}),firstText=State.exportCharacter(first),secondText=State.exportCharacter(second),input=h.q('#backup-input');
 h.action('identity').click();input.files=[{size:firstText.length,text:async()=>firstText}];h.fire(input,'change');await delay(0);assert.equal(h.q('#editor-dialog').open,false);assert.equal(h.q('#character-name').value,first.name);const firstId=saved().activeId;
 h.action('identity').click();const name=h.field('name');name.focus();h.set(name,'Close backup A revised',false);h.q('#dialog-message').textContent='Newer import editor';
 let finishSecond;const pending=new Promise(resolve=>{finishSecond=resolve;});input.files=[{size:secondText.length,text:()=>pending}];h.fire(input,'change');h.flush();
 assert.equal(h.q('#editor-dialog').open,true);assert.equal(name.isConnected,true);assert.equal(h.document.activeElement,name);assert.equal(h.q('#dialog-message').textContent,'Newer import editor');
 finishSecond(secondText);await delay(0);
 const result=saved(),copy=result.characters.find(character=>character.id===result.activeId);assert.equal(copy.name,second.name,'an old native close event cannot cancel a later import');assert.equal(h.q('#editor-dialog').open,false);assert.equal(result.characters.find(character=>character.id===firstId).name,'Close backup A revised');assert.ok(result.characters.some(character=>character.id===originalId));assert.equal(result.characters.length,3);h.flush();assert.equal(saved().activeId,copy.id);storage.clear();
});

test('an earlier ordinary queued close cannot consume an import-owned close record',async()=>{
 storage.clear();const h=boot({metadata:recoveryMetadata(),catalog:lifecycleCatalog(),queuedDialogClose:true}),State=h.context.CharacterState,input=h.q('#backup-input');h.set(h.field('name'),'FIFO original');h.flush();
 h.action('identity').click();h.action('close-dialog').click();assert.equal(h.q('#editor-dialog').open,false);
 h.action('identity').click();const first=State.normalizeCharacter({id:'fifo-a',name:'FIFO backup A'}),firstText=State.exportCharacter(first);input.files=[{size:firstText.length,text:async()=>firstText}];h.fire(input,'change');await delay(0);assert.equal(h.q('#character-name').value,first.name);
 h.action('identity').click();const name=h.field('name');name.focus();h.q('#dialog-message').textContent='FIFO newer editor';
 const second=State.normalizeCharacter({id:'fifo-b',name:'FIFO backup B'}),secondText=State.exportCharacter(second);let release;const pending=new Promise(resolve=>{release=resolve;});input.files=[{size:secondText.length,text:()=>pending}];h.fire(input,'change');h.flush();
 assert.equal(h.q('#editor-dialog').open,true);assert.equal(name.isConnected,true);assert.equal(h.document.activeElement,name);assert.equal(h.q('#dialog-message').textContent,'FIFO newer editor');
 release(secondText);await delay(0);const result=saved(),copy=result.characters.find(character=>character.id===result.activeId);assert.equal(copy.name,second.name,'both earlier close events belong to their original owners');assert.equal(result.characters.length,3);h.flush();assert.equal(saved().activeId,copy.id);storage.clear();
});

test('a vetoed native cancel leaves no close record for a later actual native cancel to consume',async()=>{
 storage.clear();const h=boot({metadata:recoveryMetadata(),catalog:lifecycleCatalog(),queuedDialogClose:true}),State=h.context.CharacterState,input=h.q('#backup-input'),dialog=h.q('#editor-dialog');h.set(h.field('name'),'Veto original');h.flush();h.action('identity').click();
 const accepted=State.normalizeCharacter({id:'veto-accepted',name:'Backup after veto'}),acceptedText=State.exportCharacter(accepted);let finishAccepted;const pending=new Promise(resolve=>{finishAccepted=resolve;});input.files=[{size:acceptedText.length,text:()=>pending}];h.fire(input,'change');
 const veto=event=>event.preventDefault();dialog.addEventListener('cancel',veto);const canceled=h.fire(dialog,'cancel',{isTrusted:true});assert.equal(canceled.defaultPrevented,true);await delay(0);h.flush();assert.equal(dialog.open,true,'a veto has no native close event to queue');
 finishAccepted(acceptedText);await delay(0);assert.equal(h.q('#character-name').value,accepted.name);h.flush();dialog.removeEventListener('cancel',veto);
 h.action('identity').click();const before=storage.get(key),rejected=State.normalizeCharacter({id:'veto-later',name:'Must remain canceled'}),rejectedText=State.exportCharacter(rejected);let finishRejected;const later=new Promise(resolve=>{finishRejected=resolve;});input.files=[{size:rejectedText.length,text:()=>later}];h.fire(input,'change');
 const actual=h.fire(dialog,'cancel',{isTrusted:true});assert.equal(actual.defaultPrevented,false);dialog.close();h.flush();assert.equal(dialog.open,false,'perform the native default close after the unvetoed cancel');finishRejected(rejectedText);await delay(0);
 assert.equal(storage.get(key),before,'the actual newer cancel must invalidate its pending import');assert.equal(h.q('#character-name').value,accepted.name);storage.clear();
});

test('a pinned spell from an active secondary class appears on the sheet and spends its own casting pool',()=>{
 storage.clear();const metadata=require('./helpers/compiled-assets.cjs').fixture().metadata,seed=boot({metadata}),State=seed.context.CharacterState,Casting=seed.context.CharacterCasting,rules=seed.context.CharacterRules.create(metadata,catalog);
 const fighter=metadata.classes.find(cls=>cls.name==='Fighter'),sorcerer=metadata.classes.find(cls=>cls.name==='Sorcerer'),wizard=metadata.classes.find(cls=>cls.name==='Wizard'),entry=catalog.find(section=>section.key==='spells').entries.find(entry=>Casting.spellInfo(entry).tradition==='arcane' && Casting.spellInfo(entry).level===1 && Casting.spellInfo(entry).simpleAttack);
 let character=rules.enable(State.normalizeCharacter({id:'daily-secondary-pin',level:3}));character.build.classId=fighter.id;character.build.classOrder=[fighter.id,sorcerer.id,sorcerer.id];
 character.spells=[{id:'secondary-pin',entryId:Casting.spellId(entry),name:entry.name,classId:sorcerer.id,prepared:true,onBar:false},{id:'inactive-pin',entryId:Casting.spellId(entry),name:entry.name,classId:wizard.id,prepared:true,onBar:true},{id:'manual-pin',entryId:Casting.spellId(entry),name:entry.name,prepared:true,onBar:true}];character=rules.reconcile(character);
 storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));let h=boot({metadata});h.q('[data-tab="spells"]').click();
 const secondary=h.q('#pane-spells').querySelector('[data-spell-card="secondary-pin"]');assert.ok(secondary);assert.equal(secondary.querySelector('[data-action="cast-known-spell"]').getAttribute('disabled'),null);
 h.set(secondary.querySelector('[data-path="spells.0.onBar"]'),true);h.q('[data-tab="sheet"]').click();
 const quick=h.q('#pane-sheet').querySelector('[data-spell-card="secondary-pin"]');assert.ok(quick,'an explicitly pinned spell belongs on the main sheet for every active class');
 assert.ok(h.q('#pane-sheet').querySelector('[data-spell-card="manual-pin"]'));assert.equal(h.q('#pane-sheet').querySelector('[data-spell-card="inactive-pin"]'),null,'inactive prior-class spells stay hidden');
 const before=rules.derive(saved().characters[0]).castings.find(owner=>owner.classId===sorcerer.id).pools.find(pool=>pool.level===1).current;quick.querySelector('[data-action="cast-known-spell"]').click();
 const after=saved().characters[0];assert.equal(rules.derive(after).castings.find(owner=>owner.classId===sorcerer.id).pools.find(pool=>pool.level===1).current,before-1);assert.equal(after.spells[0].onBar,true);
 h=boot({metadata});assert.ok(h.q('#pane-sheet').querySelector('[data-spell-card="secondary-pin"]'));assert.equal(h.q('#pane-sheet').querySelector('[data-spell-card="inactive-pin"]'),null);storage.clear();
});

function dailyGearSheet(items,options={}){
 storage.clear();const metadata={races:[],archetypes:[],classes:[{id:'daily-owner',name:'Daily fixture class',hitDie:'d8',saves:[],proficiencies:{armor:'all armor; all shields'},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[]}]},fixture=lifecycleCatalog(),shield={name:'Daily shield',group:'Light shields',details:{'AC bonus':2}};fixture.find(section=>section.key==='items').entries=[shield];
 const seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixture),entryId=seed.context.RuleIdentity.entryId('items',shield);
 const inventory=items || [{id:'zebra',name:'Zebra rope',quantity:1},{id:'alpha',name:'Alpha rope',quantity:1},{id:'middle',name:'Middle rope',quantity:1}];
 let character=rules.enable(State.normalizeCharacter({id:'daily-gear',abilities:{dex:14},inventory:inventory.map(item=>({...item,...item.shield?{entryId,name:shield.name,equipped:true}:{}}))}));character.build.classId='daily-owner';character=rules.reconcile(character);storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));
 const h=boot({metadata,catalog:fixture,...options});h.q('[data-tab="gear"]').click();return {h,metadata,fixture,rules};
}
function openDailyGear(h,id){const row=h.q('[data-expanded="gear-'+id+'"]');row.open=true;h.fire(row,'toggle');return row;}

test('switching sheets resets damage amount and restores the new character’s automatic defences',()=>{
 const {metadata,fixture}=dailyGearSheet(),built=saved().characters[0];
 built.resources.arcaneHealth={current:4,max:4};built.resources.tempHP={current:2,max:2};
 const manual=boot().context.CharacterState.createCharacter();
 storage.set(key,JSON.stringify({version:1,activeId:manual.id,characters:[manual,built]}));
 const h=boot({metadata,catalog:fixture});
 h.set(h.q('#health-amount'),'27');h.set(h.q('#character-picker'),built.id);
 assert.equal(h.q('#health-pool').value,'auto');assert.equal(String(h.q('#health-amount').value),'1');
 const damage=()=>h.action('health','[data-sign="-1"]');damage().focus();damage().click();
 assert.ok(h.document.activeElement===damage() && damage().isConnected);
 const after=saved().characters.find(c=>c.id===built.id);
 assert.equal(after.resources.arcaneHealth.current,3);assert.equal(after.resources.hp.current,built.resources.hp.current);
 h.set(h.q('#health-pool'),'tempHP');h.set(h.q('#health-amount'),'4');h.set(h.q('#character-picker'),manual.id);
 assert.equal(h.q('#health-pool').value,'hp');assert.equal(String(h.q('#health-amount').value),'1');storage.clear();
});

test('switching sheets removes the previous pack filter and same-sheet changes keep it',()=>{
 const {metadata,fixture}=dailyGearSheet(),first=saved().characters[0],other=boot().context.CharacterState.createCharacter();
 other.inventory=[{id:'tent',name:'Canvas tent',quantity:1}];
 storage.set(key,JSON.stringify({version:1,activeId:first.id,characters:[first,other]}));
 const h=boot({metadata,catalog:fixture});h.q('[data-tab="gear"]').click();
 h.set(h.q('#owned-gear-search'),'Alpha',false);h.set(h.field('inventory.1.equipped'),true);
 assert.equal(h.q('#owned-gear-search').value,'Alpha');
 h.set(h.q('#character-picker'),other.id);assert.equal(h.q('#owned-gear-search').value,'');assert.match(h.q('#owned-gear-groups').textContent,/Canvas tent/);storage.clear();
});

test('repeated keyboard changes keep focus on the same health counter, Block action or death save dot',()=>{
 storage.clear();const h=boot();h.set(h.field('resources.block.max'),'4');h.set(h.field('resources.block.current'),'3');
 const death=h.q('[data-expanded="death-saves"]');death.open=true;h.fire(death,'toggle');
 for(const [name,extra] of [['resource','[data-key="hp"][data-delta="1"]'],['resource','[data-key="block"][data-delta="-1"]'],['death-save-dot','[data-save-kind="successes"][data-save-count="2"]']]){
   const before=h.action(name,extra);before.focus();before.click();const after=h.action(name,extra);
   assert.ok(h.document.activeElement===after && after.isConnected,'Keyboard focus was lost after '+name+extra);
 }
 assert.equal(h.document.activeElement.getAttribute('aria-pressed'),'true');h.document.activeElement.click();
 assert.equal(saved().characters[0].deathSaves.successes,1);storage.clear();
});

test('adding custom equipment reveals the new item instead of hiding it behind an old pack search',()=>{
 const {h}=dailyGearSheet();h.set(h.q('#owned-gear-search'),'Alpha',false);assert.equal(h.q('#owned-gear-groups').querySelectorAll('.gear-item').length,1);
 h.action('add-item','[data-list="inventory"]').click();h.set(h.field('inventory.3.name'),'Camp lantern');h.action('done').click();
 const item=saved().characters[0].inventory.at(-1);assert.equal(item.name,'Camp lantern');assert.equal(saved().characters[0].inventory.length,4);
 assert.equal(h.q('#owned-gear-search').value,'','A successful addition clears the previous pack-only filter.');
 const row=h.q('[data-expanded="gear-'+item.id+'"]');assert.equal(row.open,true,'The exact newly added item is expanded for immediate review.');assert.match(row.textContent,/Camp lantern/);
 assert.ok(h.document.activeElement===row.querySelector('[data-action="edit-item"]'));assert.equal(h.document.activeElement.isConnected,true);
 assert.equal(h.q('#owned-gear-groups').querySelectorAll('.gear-item').length,4);storage.clear();
});

test('adding equipment copies from rules reveals each actual addition without merging duplicate items',()=>{
 const {h}=dailyGearSheet();h.set(h.q('#owned-gear-search'),'Alpha',false);h.action('catalog','[data-kind="inventory"]').click();h.set(h.q('#catalog-group'),'Light shields');h.set(h.q('#catalog-query'),'Daily',false);
 const add=h.q('#catalog-results').querySelector('[data-action="add-catalog"]');assert.ok(add);add.click();
 assert.equal(h.q('#catalog-group').value,'Light shields');assert.equal(h.q('#catalog-query').value,'Daily','Pack search reset does not alter catalog filters.');
 h.q('#catalog-results').querySelector('[data-action="add-catalog"]').click();h.action('close-dialog').click();
 const inventory=saved().characters[0].inventory,copies=inventory.slice(-2);assert.equal(inventory.length,5);assert.notEqual(copies[0].id,copies[1].id);assert.equal(copies[0].entryId,copies[1].entryId);
 assert.equal(h.q('#owned-gear-search').value,'');
 for(const item of copies){const row=h.q('[data-expanded="gear-'+item.id+'"]');assert.equal(row.open,true);assert.match(row.textContent,/Daily shield/);assert.equal(item.quantity,1);}
 assert.ok(h.document.activeElement===h.q('[data-expanded="gear-'+copies[1].id+'"]').querySelector('[data-action="edit-item"]'));assert.equal(h.document.activeElement.isConnected,true);
 assert.equal(h.q('#owned-gear-groups').querySelectorAll('.gear-item').length,5);storage.clear();
});

test('canceling an equipment catalog preserves the pack filter and existing open item',()=>{
 const {h}=dailyGearSheet();h.set(h.q('#owned-gear-search'),'Alpha',false);openDailyGear(h,'alpha');const before=storage.get(key);
 h.action('catalog','[data-kind="inventory"]').click();h.action('close-dialog').click();
 assert.equal(h.q('#owned-gear-search').value,'Alpha');assert.equal(h.q('[data-expanded="gear-alpha"]').open,true);assert.equal(h.q('#owned-gear-groups').querySelectorAll('.gear-item').length,1);assert.equal(storage.get(key),before);storage.clear();
});

test('adding a custom spell preserves an unrelated owned-equipment search',()=>{
 const {h}=dailyGearSheet();h.set(h.q('#owned-gear-search'),'Alpha',false);h.q('[data-tab="spells"]').click();h.action('add-item','[data-list="spells"]').click();h.action('done').click();h.q('[data-tab="gear"]').click();
 assert.equal(saved().characters[0].spells.length,1);assert.equal(saved().characters[0].inventory.length,3);assert.equal(h.q('#owned-gear-search').value,'Alpha');assert.equal(h.q('#owned-gear-groups').querySelectorAll('.gear-item').length,1);storage.clear();
});

test('new equipment focus survives the browser queued close event after Done or catalog Close',()=>{
 for(const source of ['custom','catalog']){
  const {h}=dailyGearSheet(undefined,{queuedDialogClose:true});h.set(h.q('#owned-gear-search'),'Alpha',false);
  if(source==='custom'){h.action('add-item','[data-list="inventory"]').click();h.set(h.field('inventory.3.name'),'Queued lantern');h.action('done').click();}
  else{h.action('catalog','[data-kind="inventory"]').click();h.q('#catalog-results').querySelector('[data-action="add-catalog"]').click();h.action('close-dialog').click();}
  h.flush();const item=saved().characters[0].inventory.at(-1),row=h.q('[data-expanded="gear-'+item.id+'"]');
  assert.equal(row.open,true);assert.ok(h.document.activeElement===row.querySelector('[data-action="edit-item"]'),source+' returns to the actual new row after the native close task.');assert.equal(h.document.activeElement.isConnected,true);storage.clear();
 }
});

test('committing gear quantity during a pointer press keeps the first Edit click and updated quantity badge',()=>{
 const {h,metadata,fixture}=dailyGearSheet(),row=openDailyGear(h,'alpha'),quantity=row.querySelector('[data-path="inventory.1.quantity"]'),edit=row.querySelector('[data-action="edit-item"]');quantity.focus();h.set(quantity,'3',false);
 h.fire(edit,'pointerdown',{pointerId:1,button:0});h.fire(quantity,'change');
 assert.equal(edit.isConnected,true,'numeric blur must not detach the already pressed Edit button');assert.equal(quantity.isConnected,true);assert.equal(row.querySelector('.gear-quantity').textContent,'×3');assert.equal(row.querySelector('.gear-quantity').getAttribute('aria-label'),'Quantity 3');
 h.fire(edit,'pointerup',{pointerId:1,button:0});edit.click();assert.equal(h.q('#editor-dialog').open,true);assert.match(h.q('#dialog-title').textContent,/Alpha rope/);assert.equal(h.field('inventory.1.quantity').value,'3');h.action('close-dialog').click();
 const reloaded=boot({metadata,catalog:fixture});reloaded.q('[data-tab="gear"]').click();assert.equal(reloaded.q('[data-expanded="gear-alpha"]').querySelector('.gear-quantity').textContent,'×3');assert.equal(saved().characters[0].inventory[1].quantity,3);storage.clear();
});

test('committing gear quantity preserves the incoming keyboard Tab target and pending value',()=>{
 const {h}=dailyGearSheet(),row=openDailyGear(h,'alpha'),quantity=row.querySelector('[data-path="inventory.1.quantity"]'),edit=row.querySelector('[data-action="edit-item"]');quantity.focus();h.set(quantity,'4',false);h.fire(quantity,'keydown',{key:'Tab'});h.fire(quantity,'change');
 assert.equal(edit.isConnected,true,'the next native Tab target must remain attached through blur');edit.focus();h.flush();assert.equal(h.document.activeElement,edit);assert.equal(edit.isConnected,true);assert.equal(quantity.isConnected,true);assert.equal(row.querySelector('.gear-quantity').textContent,'×4');assert.equal(saved().characters[0].inventory[1].quantity,4);
 edit.click();assert.equal(h.q('#editor-dialog').open,true);assert.match(h.q('#dialog-title').textContent,/Alpha rope/);h.action('close-dialog').click();storage.clear();
});

test('direct gear Delete removes the sorted displayed row and keeps focus on a usable nearby control after reload',()=>{
 const {h,metadata,fixture}=dailyGearSheet(),row=openDailyGear(h,'alpha'),remove=row.querySelector('[data-action="remove"][data-list="inventory"]');
 assert.ok(remove,'gear rows provide Delete beside their Read/Edit actions');assert.equal(remove.textContent,'Delete');assert.equal(remove.dataset.index,'1','displayed alphabetical order must not replace the storage index');remove.focus();remove.click();
 assert.deepEqual(saved().characters[0].inventory.map(item=>item.id),['zebra','middle']);assert.equal(h.q('#editor-dialog').open,false);assert.equal(h.document.querySelector('[data-expanded="gear-alpha"]'),null);
 const focused=h.document.activeElement;assert.equal(focused.isConnected,true);assert.equal(focused.getAttribute('disabled'),null);assert.ok(focused.closest('[data-expanded="gear-middle"]'),'keyboard deletion continues with the next displayed item');
 const reloaded=boot({metadata,catalog:fixture});reloaded.q('[data-tab="gear"]').click();assert.equal(reloaded.document.querySelector('[data-expanded="gear-alpha"]'),null);assert.ok(reloaded.q('[data-expanded="gear-middle"]'));assert.ok(reloaded.q('[data-expanded="gear-zebra"]'));storage.clear();
});

test('direct gear Delete reconciles equipped defence and focuses Add custom when the pack becomes empty',()=>{
 const {h}=dailyGearSheet([{id:'shield',name:'Shield placeholder',quantity:1,shield:true}]),row=openDailyGear(h,'shield');assert.equal(h.q('[data-combat-value="armorClass"]').textContent,'14');const remove=row.querySelector('[data-action="remove"][data-list="inventory"]');assert.ok(remove);remove.focus();remove.click();
 assert.equal(saved().characters[0].inventory.length,0);assert.equal(h.q('[data-combat-value="armorClass"]').textContent,'12');assert.match(h.q('#owned-gear-groups').textContent,/Your pack is empty/);assert.equal(h.document.activeElement,h.action('add-item','[data-list="inventory"]'));assert.equal(h.document.activeElement.isConnected,true);storage.clear();
});

const approvedDeathSettings={successThreshold:10,successesOnSuccess:1,failuresOnFailure:1,naturalOneFailures:2,naturalTwentyHealing:1};
function dailyDeathSheet({faces=[10],bonus=0,fatigue=0,hp=5,successes=1,failures=1,configured=true}={}){
 storage.clear();const configuration=JSON.parse(JSON.stringify(require('./helpers/compiled-assets.cjs').fixture().configuration));
 if(configured)configuration.deathSaves={...approvedDeathSettings};else delete configuration.deathSaves;
 const feature={id:'daily-death-feature',name:'Controlled endurance',level:1,choices:[]},metadata={races:[],archetypes:[],classes:[{id:'daily-death-owner',name:'Death fixture class',hitDie:'d8',saves:[],proficiencies:{},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[feature]}],automation:{sources:{[feature.id]:{effects:[{add:{deathSaveSlots:1,deathSaveBonus:bonus}}]}}}},fixture=lifecycleCatalog();
 metadata.classes.push({...metadata.classes[0],id:'daily-death-plain',name:'Plain fixture class',features:[]});
 const seed=boot({configuration,metadata,catalog:fixture}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixture);let character=rules.enable(State.normalizeCharacter({id:'daily-death',resources:{hp:{current:hp,max:10}},deathSaves:{successes,failures}}));
 character.build.classId='daily-death-owner';character.build.health.hpMode='manual';character.build.health.baseHP=10;character.build.health.fatigue=fatigue;character=rules.reconcile(character);assert.equal(rules.derive(character).deathSaveSlots,4);
 storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));let used=0;const random={randomUUID:()=>crypto.randomUUID(),getRandomValues:array=>{assert.ok(used<faces.length,'only the intended roll may draw a die');array.fill(faces[used++]-1);return array;}};
 const h=boot({configuration,metadata,catalog:fixture,crypto:random});return {h,configuration,metadata,fixture,rules,used:()=>used};
}

test('a configured death save applies its final bonus and fatigue total once and persists at positive HP',()=>{
 const {h,configuration,metadata,fixture,used}=dailyDeathSheet({faces:[9],bonus:2,fatigue:1,hp:5});h.q('[data-roll-kind="death-save"]').click();
 assert.deepEqual(saved().characters[0].deathSaves,{successes:2,failures:1});assert.equal(saved().characters[0].resources.hp.current,5);assert.equal(used(),1);assert.match(h.q('#toast').textContent,/\+ 2.*− 1.*= 10/);
 const reloaded=boot({configuration,metadata,catalog:fixture});assert.equal(reloaded.q('[data-save-kind="successes"][data-save-count="2"]').getAttribute('aria-pressed'),'true');assert.equal(reloaded.q('[data-save-kind="failures"][data-save-count="1"]').getAttribute('aria-pressed'),'true');assert.equal(reloaded.q('[data-save-kind="successes"][data-save-count="4"]').getAttribute('aria-pressed'),'false');storage.clear();
});

test('a selected natural one under disadvantage records two failures despite a passing modified total and uses derived slots',()=>{
 const {h,used}=dailyDeathSheet({faces:[20,1],bonus:20,successes:2,failures:3});h.action('roll-options').click();h.q('[data-roll-kind="death-save"]').click();h.set(h.q('#check-mode'),'disadvantage');h.action('resolve-check').click();
 assert.deepEqual(saved().characters[0].deathSaves,{successes:2,failures:4});assert.equal(saved().characters[0].resources.hp.current,5);assert.equal(used(),2);assert.match(h.q('#toast').textContent,/20, 1 → 1/);assert.equal(h.q('[data-save-kind="failures"][data-save-count="4"]').getAttribute('aria-pressed'),'true');storage.clear();
});

test('a selected natural twenty under advantage heals to the derived maximum and clears both death-save tracks',()=>{
 const {h,configuration,metadata,fixture,used}=dailyDeathSheet({faces:[1,20],hp:9,successes:2,failures:3});h.action('roll-options').click();h.q('[data-roll-kind="death-save"]').click();h.set(h.q('#check-mode'),'advantage');h.action('resolve-check').click();
 assert.deepEqual(saved().characters[0].deathSaves,{successes:0,failures:0});assert.equal(saved().characters[0].resources.hp.current,10);assert.equal(used(),2);assert.match(h.q('#toast').textContent,/1, 20 → 20/);
 const reloaded=boot({configuration,metadata,catalog:fixture});assert.equal(reloaded.q('[data-save-kind="successes"][data-save-count="1"]').getAttribute('aria-pressed'),'false');assert.equal(reloaded.q('[data-save-kind="failures"][data-save-count="1"]').getAttribute('aria-pressed'),'false');storage.clear();
});

test('cancelled and stale death-save requests change no counters and a resolved request cannot apply twice',()=>{
 const {h,used}=dailyDeathSheet({faces:[12]});const before=storage.get(key);h.action('roll-options').click();h.q('[data-roll-kind="death-save"]').click();const canceled=h.action('resolve-check');h.action('close-dialog').click();canceled.click();assert.equal(storage.get(key),before);assert.equal(used(),0);
 h.action('roll-options').click();h.q('[data-roll-kind="death-save"]').click();h.action('death-save-dot','[data-save-kind="successes"][data-save-count="2"]').click();const corrected=storage.get(key);h.action('resolve-check').click();assert.equal(storage.get(key),corrected);assert.equal(used(),0);assert.match(h.q('#dialog-message').textContent,/stale/i);h.action('close-dialog').click();
 h.action('roll-options').click();h.q('[data-roll-kind="death-save"]').click();const resolve=h.action('resolve-check');resolve.click();assert.deepEqual(saved().characters[0].deathSaves,{successes:3,failures:1});const after=storage.get(key);resolve.click();assert.equal(storage.get(key),after);assert.equal(used(),1);storage.clear();
});

test('a frozen rules configuration without death settings keeps rolls manual and preserves editable death-save dots',()=>{
 const {h,configuration,metadata,fixture,used}=dailyDeathSheet({configured:false,faces:[20],hp:5,successes:1,failures:2});h.q('[data-roll-kind="death-save"]').click();assert.deepEqual(saved().characters[0].deathSaves,{successes:1,failures:2});assert.equal(saved().characters[0].resources.hp.current,5);assert.equal(used(),1);assert.match(h.q('#toast').textContent,/manual|not configured/i);
 h.action('death-save-dot','[data-save-kind="successes"][data-save-count="4"]').click();assert.deepEqual(saved().characters[0].deathSaves,{successes:4,failures:2});const reloaded=boot({configuration,metadata,catalog:fixture});assert.equal(reloaded.q('[data-save-kind="successes"][data-save-count="4"]').getAttribute('aria-pressed'),'true');storage.clear();
});

test('death-save rolls use the current derived slots after class-source loss and gain through Save and reload',()=>{
 const {h,configuration,metadata,fixture,used}=dailyDeathSheet({faces:[12],successes:3,failures:3});h.action('death-save-dot','[data-save-kind="successes"][data-save-count="4"]').click();h.action('death-save-dot','[data-save-kind="failures"][data-save-count="4"]').click();assert.deepEqual(saved().characters[0].deathSaves,{successes:4,failures:4});
 const chooseClass=id=>{h.action('builder').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-path="build.classId"]'),id);h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();};
 chooseClass('daily-death-plain');assert.deepEqual(saved().characters[0].deathSaves,{successes:3,failures:3});const lower=boot({configuration,metadata,catalog:fixture});assert.equal(lower.document.querySelector('[data-save-kind="successes"][data-save-count="4"]'),null);
 chooseClass('daily-death-owner');assert.deepEqual(saved().characters[0].deathSaves,{successes:3,failures:3});assert.equal(h.q('[data-save-kind="successes"][data-save-count="4"]').getAttribute('aria-pressed'),'false');h.q('[data-roll-kind="death-save"]').click();assert.deepEqual(saved().characters[0].deathSaves,{successes:4,failures:3});assert.equal(used(),1);
 const higher=boot({configuration,metadata,catalog:fixture});assert.equal(higher.q('[data-save-kind="successes"][data-save-count="4"]').getAttribute('aria-pressed'),'true');storage.clear();
});

function dailyProficiencySheet(){
 storage.clear();const cls=(id,name,proficiencies)=>({id,name,hitDie:'d8',saves:[],proficiencies,skillChoice:{count:0,options:[]},archetypeLevels:[],features:[]}),metadata={races:[],archetypes:[],classes:[cls('armored','Armored fixture',{weapons:'simple weapons',armor:'light armor; light shields',tools:"Smith's tools"}),cls('studious','Studious fixture',{weapons:'dagger',armor:'',tools:"Calligrapher's supplies"})]},fixture=lifecycleCatalog();fixture.find(section=>section.key==='items').entries=[{name:'Practice blade',group:'Light blades',details:{damage:'1d4',type:'simple'}}];
 const seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixture);let character=rules.enable(State.normalizeCharacter({id:'daily-training',proficiencies:{weapons:'Custom blade training',armor:'Custom quilt training',tools:'Custom glass tools',languages:'Common; Elvish'}}));character.build.classId='armored';character.build.weaponGroups=['Light blades'];character=rules.reconcile(character);storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));
 const h=boot({metadata,catalog:fixture});h.q('[data-tab="gear"]').click();const disclosure=h.q('[data-expanded="gear-training"]');disclosure.open=true;h.fire(disclosure,'toggle');return {h,metadata,fixture,rules};
}

test('proficiencies show current canonical training read-only beside editable additional text and custom languages',()=>{
 const {h}=dailyProficiencySheet();
 for(const [key,derived,custom] of [['weapons','simple weapons','Custom blade training'],['armor','light armor','Custom quilt training'],['tools',"Smith's tools",'Custom glass tools']]){
  const current=h.q('[data-proficiency-current="'+key+'"]');assert.ok(current.textContent.includes(derived));assert.ok(current.textContent.includes(custom));assert.equal(current.dataset.path,undefined,'derived training is not saved through the manual additions field');assert.equal(current.querySelector('[data-path]'),null);
  const additional=h.field('proficiencies.'+key);assert.equal(additional.value,custom);assert.match(additional.closest('label').querySelector('span').textContent,/additional|custom/i);
 }
 assert.match(h.q('[data-proficiency-current="weapons"]').textContent,/Light blades/);assert.equal(h.field('proficiencies.languages').value,'Common; Elvish');assert.equal(h.field('proficiencies.languages').closest('label').querySelector('span').textContent,'Custom languages');storage.clear();
});

test('proficiency class gain and loss reflect Save while Cancel and reload preserve only manual additions',()=>{
 const {h,metadata,fixture}=dailyProficiencySheet(),before=storage.get(key);const choose=id=>{h.action('builder').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-path="build.classId"]'),id);};
 choose('studious');h.action('builder-cancel').click();assert.equal(storage.get(key),before);assert.match(h.q('[data-proficiency-current="weapons"]').textContent,/simple weapons/);assert.equal(h.field('proficiencies.weapons').value,'Custom blade training');
 choose('studious');h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();assert.match(h.q('[data-proficiency-current="weapons"]').textContent,/dagger/);assert.doesNotMatch(h.q('[data-proficiency-current="weapons"]').textContent,/simple weapons/);assert.doesNotMatch(h.q('[data-proficiency-current="tools"]').textContent,/Smith/);assert.match(h.q('[data-proficiency-current="tools"]').textContent,/Calligrapher/);
 assert.deepEqual(saved().characters[0].proficiencies,{weapons:'Custom blade training',armor:'Custom quilt training',tools:'Custom glass tools',languages:'Common; Elvish'});
 const reloaded=boot({metadata,catalog:fixture});reloaded.q('[data-tab="gear"]').click();assert.match(reloaded.q('[data-proficiency-current="weapons"]').textContent,/dagger/);assert.doesNotMatch(reloaded.q('[data-proficiency-current="weapons"]').textContent,/simple weapons/);assert.equal(reloaded.field('proficiencies.weapons').value,'Custom blade training');storage.clear();
});

test('additional proficiency edits retain typing focus and display literal custom text in the read-only summary',()=>{
 const {h,metadata,fixture}=dailyProficiencySheet(),input=h.field('proficiencies.tools'),literal='<img src=x onerror="fixture"> & custom training';input.focus();h.set(input,literal);
 assert.equal(input.isConnected,true);assert.equal(h.document.activeElement,input);assert.equal(input.value,literal);const current=h.q('[data-proficiency-current="tools"]');assert.ok(current.textContent.includes(literal));assert.equal(current.querySelector('img'),null);h.flush();assert.equal(saved().characters[0].proficiencies.tools,literal);
 const reloaded=boot({metadata,catalog:fixture});assert.equal(reloaded.field('proficiencies.tools').value,literal);assert.ok(reloaded.q('[data-proficiency-current="tools"]').textContent.includes(literal));assert.equal(reloaded.q('[data-proficiency-current="tools"]').querySelector('img'),null);storage.clear();
});

test('current proficiency summaries support a manual sheet without build state',()=>{
 storage.clear();const seed=boot({metadata:recoveryMetadata(),catalog:lifecycleCatalog()}),character=seed.context.CharacterState.normalizeCharacter({id:'manual-training',proficiencies:{weapons:'A manual weapon',armor:'A manual armor',tools:'A manual tool',languages:'Common'}});assert.equal(character.build,undefined);storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));
 const h=boot({metadata:recoveryMetadata(),catalog:lifecycleCatalog()});for(const [key,text] of [['weapons','A manual weapon'],['armor','A manual armor'],['tools','A manual tool'],['languages','Common']])assert.ok(h.q('[data-proficiency-current="'+key+'"]').textContent.includes(text));assert.equal(h.field('proficiencies.languages').value,'Common');storage.clear();
});

function dailyLanguageSheet({pending=false}={}){
 storage.clear();const feature={id:'known-language-grant',name:'Known language grant',level:1,details:'Speak the two declared languages.',choices:[]},grant={id:'pending-language-grant',name:'Additional language choices',level:1,details:'Choose the declared languages.',choices:[],grantsFeat:1};
 const cls=(id,features)=>({id,name:id,hitDie:'d8',saves:[],proficiencies:{},skillChoice:{count:0,options:[]},archetypeLevels:[],features}),metadata={races:[],archetypes:[],classes:[cls('linguist',[feature,...(pending?[grant]:[])]),cls('quiet',[])],automation:{sources:{[feature.id]:{effects:[{add:{languages:['Draconic','Sylvan']}}]}}}},fixture=lifecycleCatalog();
 fixture.find(section=>section.key==='items').entries=[{name:'Dagger',group:'Light blades',details:{type:'simple',damage:'1d4'}}];
 const choice={name:'Pending languages',group:'Training fixtures',details:{description:'Choose two languages.'},automation:{repeatLimit:1,abilityIncrease:false,choices:[{key:'languages',label:'Choose 2 languages',type:'text',count:2}],effects:[{target:'proficiencies.languages',choice:'languages'}]}};
 if(pending)fixture.find(section=>section.key==='feats').entries=[choice];
 const seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixture);let character=rules.enable(State.normalizeCharacter({id:'language-sheet',proficiencies:{languages:'Common; Elvish'}}));character.build.classId='linguist';
 if(pending){choice.entryId=seed.context.RuleIdentity.entryId('feats',choice);character.build.choices[grant.id+':granted-feat']=[choice.entryId];}
 character=rules.reconcile(character);assert.match(rules.derive(character).proficiencies.languages,/Draconic/);storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));
 const h=boot({metadata,catalog:fixture});h.q('[data-tab="gear"]').click();return {h,metadata,fixture,rules};
}

test('current languages show automatic named grants beside a separate editable Custom languages field',()=>{
 const {h,metadata,fixture}=dailyLanguageSheet(),current=h.document.querySelector('[data-proficiency-current="languages"]');assert.ok(current,'derived languages need a read-only current summary');
 for(const name of ['Common','Elvish','Draconic','Sylvan'])assert.ok(current.textContent.includes(name),name+' is a current language');assert.equal(current.querySelector('[data-path]'),null);
 const custom=h.field('proficiencies.languages');assert.equal(custom.closest('label').querySelector('span').textContent,'Custom languages');assert.equal(custom.value,'Common; Elvish');assert.equal(h.document.querySelector('[data-proficiency-picker="languages"]'),null,'no canonical language catalog is invented');
 const literal='Local <img src=x> cant';custom.focus();h.set(custom,literal);assert.equal(custom.isConnected,true);assert.equal(h.document.activeElement,custom);assert.ok(current.textContent.includes(literal));assert.equal(current.querySelector('img'),null);assert.match(current.textContent,/Draconic/);h.flush();
 assert.equal(saved().characters[0].proficiencies.languages,literal,'automatic names never copy into stored custom text');const reloaded=boot({metadata,catalog:fixture});assert.equal(reloaded.field('proficiencies.languages').value,literal);assert.match(reloaded.q('[data-proficiency-current="languages"]').textContent,/Sylvan/);storage.clear();
});

test('removing an automatic language source changes current display while Save Cancel and reload retain custom text',()=>{
 const {h,metadata,fixture}=dailyLanguageSheet(),before=storage.get(key),choose=()=>{h.action('builder').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-path="build.classId"]'),'quiet');};
 choose();h.action('builder-cancel').click();assert.equal(storage.get(key),before);assert.match(h.q('[data-proficiency-current="languages"]').textContent,/Draconic/);
 choose();h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();
 const current=h.q('[data-proficiency-current="languages"]');assert.match(current.textContent,/Common/);assert.match(current.textContent,/Elvish/);assert.doesNotMatch(current.textContent,/Draconic|Sylvan/);assert.equal(saved().characters[0].proficiencies.languages,'Common; Elvish');
 const reloaded=boot({metadata,catalog:fixture});assert.equal(reloaded.field('proficiencies.languages').value,'Common; Elvish');assert.doesNotMatch(reloaded.q('[data-proficiency-current="languages"]').textContent,/Draconic|Sylvan/);storage.clear();
});

test('a pending declared language choice remains incomplete and manual proficiency exceptions consume no answers',()=>{
 const {h,rules}=dailyLanguageSheet({pending:true}),before=saved().characters[0],derived=rules.derive(before),source=derived.featPlan.sources.find(source=>source.name==='Pending languages');assert.ok(source,'the actual declared pending source is active');
 const spec=derived.featPlan.specs[source.id];assert.ok(spec.missing.includes('Choose 2 languages'));assert.deepEqual(Array.from(spec.values.languages),[]);
 assert.doesNotMatch(h.q('[data-proficiency-current="languages"]').textContent,/Choose 2 languages/);assert.equal(h.field('proficiencies.languages').value,'Common; Elvish');
 selectProficiency(h,'weapons','Dagger');addProficiency(h,'weapons').click();const after=saved().characters[0],pending=rules.derive(after).featPlan.specs[source.id];
 assert.equal(after.proficiencies.weapons,'Dagger');assert.equal(after.proficiencies.languages,'Common; Elvish');assert.deepEqual(after.build.choices,before.build.choices);assert.deepEqual(after.build.featChoices,before.build.featChoices);assert.deepEqual(Array.from(pending.values.languages),[]);assert.ok(pending.missing.includes('Choose 2 languages'));storage.clear();
});

function dailyProficiencyChooser({automatic=false,compounds=false,hierarchy=false}={}){
 storage.clear();const cls=(id,weapons)=>({id,name:id,hitDie:'d8',saves:[],proficiencies:{weapons,armor:'',tools:''},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[]}),metadata={races:[],archetypes:[],classes:[cls('untrained',''),cls('automatic','All weapons')]},fixture=lifecycleCatalog(),items=[
  {name:'Dagger',group:'Light blades',details:{type:'simple',damage:'1d4',properties:'light, throw'}},{name:'Longsword',group:'Heavy blades',details:{type:'martial',damage:'1d8'}},{name:'Shortbow',group:'Bows',details:{type:'simple',damage:'1d6',properties:'range 80'}},
  {name:'Quilt armor',group:'Light armor',details:{'Base AC':12}},{name:'Training shield',group:'Light shields',details:{'AC bonus':2}},{name:'Glass <img src=x> tools',group:'Tools',details:{}},{name:'Decorative tool',group:'Supplies',details:{}},{name:'Pebbles',group:'Ammunition',details:{type:'ammunition',damage:'1'}}];
 if(compounds)items.push({name:'Dagger and Axe',group:'Heavy blades',details:{type:'martial',damage:'1d8'}},{name:'Light armor and shield',group:'Unusual armor',details:{'Base AC':12}});
 if(hierarchy)items.push({name:'Martial knife',group:'Light blades',details:{type:'martial',damage:'1d6'}},{name:'Clockwork claw',group:'Claws',details:{type:'weapon',damage:'1d4'}},{name:'Heavy harness',group:'Heavy armor',details:{'Base AC':16}});
 fixture.find(section=>section.key==='items').entries=items;
 const seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixture);for(const item of items)item.entryId=seed.context.RuleIdentity.entryId('items',item);
 let character=rules.enable(State.normalizeCharacter({id:'daily-proficiency-chooser',inventory:[{id:'dagger',name:items[0].name,entryId:items[0].entryId,quantity:1,equipped:true}]}));character.build.classId=automatic?'automatic':'untrained';character=rules.reconcile(character);storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));
 const h=boot({metadata,catalog:fixture});h.q('[data-tab="gear"]').click();const disclosure=h.q('[data-expanded="gear-training"]');disclosure.open=true;h.fire(disclosure,'toggle');return {h,metadata,fixture,rules,items};
}
function selectProficiency(h,key,term){const picker=h.q('[data-proficiency-picker="'+key+'"]'),option=picker.querySelectorAll('option').find(option=>option.value.toLowerCase()===term.toLowerCase());assert.ok(option,'missing canonical '+key+' option '+term);assert.equal(option.disabled,false);h.set(picker,option.value);return picker;}
const addProficiency=(h,key)=>h.action('add-proficiency','[data-proficiency-kind="'+key+'"]');

const proficiencyOption=(h,key,term)=>h.q('[data-proficiency-picker="'+key+'"]').querySelectorAll('option').find(node=>node.value===term);
const proficiencyContext=option=>(option.closest('optgroup').getAttribute('label')+' '+option.textContent).replace(/\s*\/\s*/g,' / ');

test('weapon proficiency choices show the actual item hierarchy and the full scope of a shared family grant',()=>{
 const {h,items}=dailyProficiencyChooser({hierarchy:true}),picker=h.q('[data-proficiency-picker="weapons"]');
 for(const [name,context] of [['Dagger','Simple weapons / Melee / Light blades'],['Shortbow','Simple weapons / Ranged / Bows'],['Longsword','Martial weapons / Melee / Heavy blades'],['Martial knife','Martial weapons / Melee / Light blades'],['Clockwork claw','Other weapons / Melee / Claws']]){
  const option=proficiencyOption(h,'weapons',name);assert.ok(option,name+' remains a canonical selectable item');assert.ok(proficiencyContext(option).includes(context),name+' must show its actual category, range and family');
  assert.equal(option.disabled,false);const item=items.find(item=>item.name===name);assert.equal(h.context.CharacterEquipment.weaponTrained(item,{}, {proficiencies:{weapons:option.value}}),true,name+' must train its own item');
 }
 const families=picker.querySelectorAll('option').filter(node=>node.value==='Light blades');assert.equal(families.length,1,'one family grant keeps its original canonical value');
 const scope=proficiencyContext(families[0]);assert.ok(scope.includes('Simple weapons / Melee'));assert.ok(scope.includes('Martial weapons / Melee'),'a shared family is not presented as only one weapon category');storage.clear();
});

test('named armor proficiency choices stay in their actual armor groups apart from broad grants',()=>{
 const {h}=dailyProficiencyChooser({hierarchy:true});
 for(const [name,group] of [['Quilt armor','Light armor'],['Training shield','Light shields'],['Heavy harness','Heavy armor']]){
  const option=proficiencyOption(h,'armor',name),broad=proficiencyOption(h,'armor',group);assert.ok(option);assert.ok(proficiencyContext(option).includes(group),name+' must show its owning armor group');
  assert.notEqual(option.closest('optgroup'),broad.closest('optgroup'),'named items and broad category grants have different scope');assert.equal(option.disabled,false);
 }storage.clear();
});

test('current proficiency coverage comes first while partially covered families and categories stay enabled exceptions',()=>{
 const {h}=dailyProficiencyChooser({hierarchy:true});h.set(h.field('proficiencies.weapons'),'Dagger');h.flush();
 const picker=h.q('[data-proficiency-picker="weapons"]'),dagger=proficiencyOption(h,'weapons','Dagger');
 assert.match(dagger.closest('optgroup').getAttribute('label'),/^Current training — /);assert.equal(dagger.className.includes('proficiency-exception'),false);
 for(const name of ['Light blades','Simple weapons','Longsword']){const option=proficiencyOption(h,'weapons',name);assert.match(option.closest('optgroup').getAttribute('label'),/^Custom exception — /,name+' is not fully covered by a single trained Dagger');assert.equal(option.disabled,false);assert.ok(option.className.split(/\s+/).includes('proficiency-exception'),'exceptions have the muted presentation marker');}
 const groups=picker.querySelectorAll('optgroup').map(node=>node.getAttribute('label')),firstException=groups.findIndex(label=>label.startsWith('Custom exception — '));assert.ok(firstException>0);
 assert.ok(groups.slice(0,firstException).every(label=>label.startsWith('Current training — ')));assert.ok(groups.slice(firstException).every(label=>label.startsWith('Custom exception — ')));storage.clear();
});

test('cancelling a proficiency exception keeps the selected term custom text storage and focus',()=>{
 const {h}=dailyProficiencyChooser();h.set(h.field('proficiencies.weapons'),'Dagger');h.flush();const picker=selectProficiency(h,'weapons','Longsword'),add=addProficiency(h,'weapons');add.focus();
 const before=storage.get(key),custom=h.field('proficiencies.weapons').value;let prompt='';h.context.confirm=message=>{prompt=message;return false;};add.click();
 assert.match(prompt,/Longsword/);assert.match(prompt,/custom|exception/i);assert.equal(storage.get(key),before);assert.equal(h.field('proficiencies.weapons').value,custom);assert.equal(picker.value,'Longsword');assert.equal(h.document.activeElement,add);assert.equal(picker.isConnected,true);storage.clear();
});

test('confirming a cross-category proficiency exception stores only its canonical manual term',()=>{
 const {h,rules,items}=dailyProficiencyChooser({hierarchy:true});h.set(h.field('proficiencies.weapons'),'Dagger');h.flush();const before=JSON.parse(JSON.stringify(saved().characters[0].build));let count=0;
 h.context.confirm=()=>{count++;return true;};selectProficiency(h,'weapons','Light blades');addProficiency(h,'weapons').click();
 const character=saved().characters[0];assert.equal(count,1);assert.equal(character.proficiencies.weapons,'Dagger; Light blades');assert.deepEqual(character.build,before,'manual training consumes no feature or feat choice budget');
 assert.equal(rules.derive(character).attacks[0].trained,true);assert.equal(h.context.CharacterEquipment.weaponTrained(items.find(item=>item.name==='Martial knife'),{},rules.derive(character)),true);
 assert.doesNotMatch(character.proficiencies.weapons,/Custom exception|Current training|Simple weapons|Martial weapons/);storage.clear();
});

test('adding already covered training keeps the explicit manual term without an exception prompt',()=>{
 const {h}=dailyProficiencyChooser({automatic:true});let prompts=0;h.context.confirm=()=>{prompts++;return false;};selectProficiency(h,'weapons','Dagger');addProficiency(h,'weapons').click();
 assert.equal(prompts,0);assert.equal(saved().characters[0].proficiencies.weapons,'Dagger','an intentional narrow manual grant is retained without copying automatic All weapons');storage.clear();
});

test('a proficiency confirmation cannot append an old term after its custom source changes',()=>{
 const {h}=dailyProficiencyChooser();selectProficiency(h,'weapons','Longsword');h.context.confirm=()=>{h.set(h.field('proficiencies.weapons'),'Changed during confirmation');h.flush();return true;};addProficiency(h,'weapons').click();
 assert.equal(saved().characters[0].proficiencies.weapons,'Changed during confirmation');assert.equal(h.field('proficiencies.weapons').value,'Changed during confirmation');storage.clear();
});

test('a proficiency confirmation cannot add to either character after an active-character change',()=>{
 const setup=dailyProficiencyChooser(),first=saved().characters[0],second=JSON.parse(JSON.stringify(first));second.id='other-training-character';second.name='Other training character';
 storage.set(key,JSON.stringify({version:1,activeId:first.id,characters:[first,second]}));const h=boot({metadata:setup.metadata,catalog:setup.fixture});h.q('[data-tab="gear"]').click();selectProficiency(h,'weapons','Longsword');
 h.context.confirm=()=>{h.set(h.q('#character-picker'),second.id);return true;};addProficiency(h,'weapons').click();
 assert.equal(saved().activeId,second.id);for(const character of saved().characters)assert.equal(character.proficiencies.weapons,'');storage.clear();
});

test('weapon proficiency choices contain canonical broad groups and named items and immediately train equipped weapons',()=>{
 const {h,rules}=dailyProficiencyChooser(),picker=h.q('[data-proficiency-picker="weapons"]'),add=addProficiency(h,'weapons');assert.equal(add.disabled,true);
 const terms=picker.querySelectorAll('option').filter(option=>!option.disabled).map(option=>option.value.toLowerCase());for(const term of ['all weapons','simple weapons','martial weapons','thrown weapons','light blades','heavy blades','bows','dagger','longsword'])assert.ok(terms.includes(term),term);
 assert.ok(!terms.includes('melee') && !terms.includes('ranged') && !terms.includes('pebbles'),'headings and ammunition are not weapon-training grants');assert.equal(rules.derive(saved().characters[0]).attacks[0].trained,false);
 selectProficiency(h,'weapons','Simple weapons');assert.equal(add.disabled,false);add.click();const savedCharacter=saved().characters[0];assert.match(savedCharacter.proficiencies.weapons,/^simple weapons$/i);assert.equal(rules.derive(savedCharacter).attacks[0].trained,true);assert.match(h.q('[data-proficiency-current="weapons"]').textContent,/simple weapons/i);assert.equal(h.q('[data-proficiency-picker="weapons"]').value,'');assert.equal(addProficiency(h,'weapons').disabled,true);assert.equal(h.document.activeElement,h.q('[data-proficiency-picker="weapons"]'));storage.clear();
});

test('armor chooser canonical groups and broad grants reach the existing defense matcher',()=>{
 const {h,rules,items}=dailyProficiencyChooser(),Equipment=h.context.CharacterEquipment,picker=h.q('[data-proficiency-picker="armor"]');const terms=picker.querySelectorAll('option').map(option=>option.value.toLowerCase());for(const term of ['all armor','all shields','light armor','light shields','quilt armor','training shield'])assert.ok(terms.includes(term),term);
 assert.equal(Equipment.defenseTrained(items[3],rules.derive(saved().characters[0])),false);selectProficiency(h,'armor','Light armor');addProficiency(h,'armor').click();assert.equal(Equipment.defenseTrained(items[3],rules.derive(saved().characters[0])),true);assert.equal(Equipment.defenseTrained(items[4],rules.derive(saved().characters[0])),false);
 selectProficiency(h,'armor','All shields');addProficiency(h,'armor').click();assert.equal(Equipment.defenseTrained(items[4],rules.derive(saved().characters[0])),true);assert.equal(typeof saved().characters[0].proficiencies.armor,'string');storage.clear();
});

test('tool chooser offers exact ordinary Tools names and escapes their literal text',()=>{
 const {h,rules,items}=dailyProficiencyChooser(),picker=h.q('[data-proficiency-picker="tools"]'),terms=picker.querySelectorAll('option').filter(option=>option.value).map(option=>option.value);assert.deepEqual(terms,[items[5].name]);assert.ok(!terms.some(term=>/all tools|decorative tool/i.test(term)));assert.equal(picker.querySelector('img'),null);
 selectProficiency(h,'tools',items[5].name);addProficiency(h,'tools').click();assert.equal(saved().characters[0].proficiencies.tools,items[5].name);assert.equal(rules.derive(saved().characters[0]).proficiencies.tools,items[5].name);assert.ok(h.q('[data-proficiency-current="tools"]').textContent.includes(items[5].name));assert.equal(h.q('[data-proficiency-current="tools"]').querySelector('img'),null);storage.clear();
});

function expertToolProficiencyChooser(custom=''){
 storage.clear();const cls=(id,tools)=>({id,name:id,hitDie:'d8',saves:[],proficiencies:{weapons:'',armor:'',tools},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[]}),metadata={races:[],archetypes:[],classes:[cls('expert-tools',"Alchemist's supplies (expertise); Carpenter's tools; Herbalism kit (ritual)"),cls('untrained-tools','')]},fixture=lifecycleCatalog();
 fixture.find(section=>section.key==='items').entries=catalog.find(section=>section.key==='items').entries.filter(entry=>["Alchemist's supplies","Carpenter's tools",'Herbalism kit','Disguise kit'].includes(entry.name));
 const seed=boot({metadata,catalog:fixture}),State=seed.context.CharacterState,rules=seed.context.CharacterRules.create(metadata,fixture);let character=rules.enable(State.normalizeCharacter({id:'expert-tool-chooser',proficiencies:{tools:custom}}));character.build.classId='expert-tools';character=rules.reconcile(character);storage.set(key,JSON.stringify({version:1,activeId:character.id,characters:[character]}));
 const h=boot({metadata,catalog:fixture});h.q('[data-tab="gear"]').click();return {h,metadata,fixture,rules};
}

test('tool expertise coverage recognizes only the authored trailing suffix without changing displayed training',()=>{
 const {h,rules}=expertToolProficiencyChooser(),current=h.q('[data-proficiency-current="tools"]'),derived=rules.derive(saved().characters[0]).proficiencies.tools;
 assert.match(derived,/Alchemist's supplies \(expertise\)/);assert.ok(current.textContent.includes("Alchemist's supplies (expertise)"));
 for(const name of ["Alchemist's supplies","Carpenter's tools"])assert.match(proficiencyOption(h,'tools',name).closest('optgroup').getAttribute('label'),/^Current training — /,name+' is current training');
 for(const name of ['Herbalism kit','Disguise kit'])assert.match(proficiencyOption(h,'tools',name).closest('optgroup').getAttribute('label'),/^Custom exception — /,name+' is not covered by an unrelated parenthetical or another tool');
 assert.equal(saved().characters[0].proficiencies.tools,'','derived expertise is not copied into custom text');storage.clear();
});

test('adding a tool already granted with expertise skips exception confirmation while an untrained tool still asks',()=>{
 const {h}=expertToolProficiencyChooser('Table-approved glass tools');let prompts=[];h.context.confirm=message=>{prompts.push(message);return false;};
 const picker=selectProficiency(h,'tools',"Alchemist's supplies");addProficiency(h,'tools').click();assert.deepEqual(prompts,[]);assert.equal(saved().characters[0].proficiencies.tools,"Table-approved glass tools; Alchemist's supplies");assert.ok(h.q('[data-proficiency-current="tools"]').textContent.includes("Alchemist's supplies (expertise)"));assert.equal(h.document.activeElement,picker);
 selectProficiency(h,'tools','Disguise kit');const add=addProficiency(h,'tools');add.focus();const before=storage.get(key);add.click();assert.equal(prompts.length,1);assert.match(prompts[0],/Disguise kit.*custom exception/);assert.equal(storage.get(key),before);assert.equal(picker.value,'Disguise kit');assert.equal(h.document.activeElement,add);storage.clear();
});

test('removing a tool expertise source changes coverage and preserves independently saved expertise text',()=>{
 const custom='Disguise kit (expertise); Table-approved glass tools', {h,metadata,fixture}=expertToolProficiencyChooser(custom);
 assert.match(proficiencyOption(h,'tools',"Alchemist's supplies").closest('optgroup').getAttribute('label'),/^Current training — /);assert.match(proficiencyOption(h,'tools','Disguise kit').closest('optgroup').getAttribute('label'),/^Current training — /);
 h.action('builder').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-path="build.classId"]'),'untrained-tools');h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();
 assert.match(proficiencyOption(h,'tools',"Alchemist's supplies").closest('optgroup').getAttribute('label'),/^Custom exception — /);assert.match(proficiencyOption(h,'tools','Disguise kit').closest('optgroup').getAttribute('label'),/^Current training — /);assert.equal(saved().characters[0].proficiencies.tools,custom);assert.equal(h.field('proficiencies.tools').value,custom);assert.ok(h.q('[data-proficiency-current="tools"]').textContent.includes('Disguise kit (expertise)'));assert.ok(!h.q('[data-proficiency-current="tools"]').textContent.includes("Alchemist's supplies"));
 const reloaded=boot({metadata,catalog:fixture});assert.equal(reloaded.field('proficiencies.tools').value,custom);assert.match(proficiencyOption(reloaded,'tools','Disguise kit').closest('optgroup').getAttribute('label'),/^Current training — /);storage.clear();
});

test('a narrow custom weapon choice is retained despite automatic broad training and remains after class loss',()=>{
 const {h,metadata,fixture,rules}=dailyProficiencyChooser({automatic:true});selectProficiency(h,'weapons','Dagger');addProficiency(h,'weapons').click();assert.equal(saved().characters[0].proficiencies.weapons,'Dagger','automatic All weapons must not suppress an explicit manual addition');
 h.set(h.field('proficiencies.weapons'),'dAgGeR, Longsword and Thrown weapons');const before=saved().characters[0].proficiencies.weapons;selectProficiency(h,'weapons','Dagger');addProficiency(h,'weapons').click();assert.equal(saved().characters[0].proficiencies.weapons,before,'existing manual clauses deduplicate case-insensitively without rewriting their text');
 h.set(h.field('proficiencies.weapons'),'Dagger');h.action('builder').click();h.q('[data-builder-step="Class"]').click();h.set(h.q('[data-builder-path="build.classId"]'),'untrained');h.q('[data-builder-step="Review"]').click();h.action('builder-finish').click();assert.equal(saved().characters[0].proficiencies.weapons,'Dagger');assert.doesNotMatch(rules.derive(saved().characters[0]).proficiencies.weapons,/all weapons/i);assert.equal(rules.derive(saved().characters[0]).attacks[0].trained,true);
 const reloaded=boot({metadata,catalog:fixture});assert.equal(reloaded.field('proficiencies.weapons').value,'Dagger');assert.equal(reloaded.context.CharacterEquipment.weaponTrained({name:'Longsword',group:'Heavy blades',details:{type:'martial',damage:'1d8'}},{},rules.derive(saved().characters[0])),false);storage.clear();
});

for(const target of ['picker','add','delete','tab'])test('custom proficiency blur preserves the first '+target+' target and additional text',()=>{
 const {h}=dailyProficiencyChooser();selectProficiency(h,'weapons','Dagger');const picker=h.q('[data-proficiency-picker="weapons"]'),add=addProficiency(h,'weapons'),row=openDailyGear(h,'dagger'),remove=row.querySelector('[data-action="remove"][data-list="inventory"]'),input=h.field('proficiencies.weapons');input.focus();h.set(input,'Custom blade',false);
 const incoming=target==='add'?add:target==='delete'?remove:picker;if(target==='tab')h.fire(input,'keydown',{key:'Tab'});else h.fire(incoming,'pointerdown',{pointerId:1,button:0});h.fire(input,'change');assert.equal(incoming.isConnected,true,target+' must stay attached during custom-text blur');
 if(target==='tab'){incoming.focus();h.flush();assert.equal(h.document.activeElement,picker);assert.equal(picker.isConnected,true);}
 else {h.fire(incoming,'pointerup',{pointerId:1,button:0});if(target==='picker'){incoming.focus();h.set(picker,'');selectProficiency(h,'weapons','Dagger');add.click();}else incoming.click();}
 if(target==='add' || target==='picker'){assert.match(saved().characters[0].proficiencies.weapons,/Custom blade.*Dagger/);assert.equal(h.document.activeElement,h.q('[data-proficiency-picker="weapons"]'));}
 else {h.flush();assert.equal(saved().characters[0].proficiencies.weapons,'Custom blade');if(target==='delete')assert.equal(saved().characters[0].inventory.length,0);}
 storage.clear();
});

test('proficiency chooser validation work grows linearly with supplied weapon and armor names',()=>{
 const letters=index=>{let result='';do{result=String.fromCharCode(97+index%26)+result;index=Math.floor(index/26)-1;}while(index>=0);return result;};
 const measure=count=>{
  storage.clear();const fixture=lifecycleCatalog(),weapons=Array.from({length:count},(_,index)=>({name:'Practice '+letters(index)+' blade',group:'Training '+letters(index)+' blades',details:{type:'simple',damage:'1d4'}})),armor=Array.from({length:count},(_,index)=>({name:'Quilt '+letters(index)+' armor',group:'Light armor',details:{'Base AC':12}}));fixture.find(section=>section.key==='items').entries=[...weapons,...armor];
  const h=boot({metadata:recoveryMetadata(),catalog:fixture,trackProficiencyChecks:true});
  for(const [kind,entries] of [['weapons',weapons],['armor',armor]]){const options=new Set(h.q('[data-proficiency-picker="'+kind+'"]').querySelectorAll('option').map(option=>option.value));for(const entry of entries)assert.ok(options.has(entry.name),'every valid supplied '+kind+' name remains selectable');}
  const result={...h.proficiencyChecks};storage.clear();return result;
 };
 const small=measure(100),large=measure(200);for(const key of ['weapon','armor']){assert.ok(small[key]>0,'the guard must observe actual '+key+' chooser checks');assert.ok(large[key]<=small[key]*2.5,`${key} chooser checks must scale with entries, not entry pairs: ${small[key]} → ${large[key]}`);}
});

test('offered individual proficiency names train their own item rather than only a different matching item',()=>{
 const {h,items}=dailyProficiencyChooser({compounds:true}),Equipment=h.context.CharacterEquipment;
 for(const [key,accepted,excluded] of [['weapons','Dagger','Dagger and Axe'],['armor','Quilt armor','Light armor and shield']]){
  const options=new Set(h.q('[data-proficiency-picker="'+key+'"]').querySelectorAll('option').map(option=>option.value));assert.ok(options.has(accepted));assert.equal(options.has(excluded),false,'a compound name that only trains another item is not an individual grant');
  for(const entry of items.filter(entry=>options.has(entry.name)))assert.equal(key==='weapons'?Equipment.weaponTrained(entry,{}, {proficiencies:{weapons:entry.name}}):Equipment.defenseTrained(entry,{proficiencies:{armor:entry.name}}),true,entry.name+' must train itself');
 }
 storage.clear();
});
