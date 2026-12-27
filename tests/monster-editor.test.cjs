'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
const guards='monsters/guards.yaml', wolves='monsters/wolves.yaml', newCreatures='monsters/new-creatures.yaml';
const creature=(name='Guard',group='Humanoids')=>({name,group,source:guards,details:{id:'guard',meta:'Medium humanoid',ac:'12',hp:'20 (3d8 + 6)',block:'2 / +3',speed:'30 ft.',abilities:{str:'12–13 (modifier +1; score not recorded)'},actions:[{name:'Spear',description:'Melee attack +3; 1d6 + 1 piercing damage.',block_dc:'11'}],original_5e:{hp:20},source_ref:'Imported source',conversion_notes:['Converted block rules']}});
const peer={name:'Watch captain',group:'Humanoids',source:guards,details:{id:'captain',hp:25,conversion_notes:['Captain notes']}};
const wolf={name:'Wolf',group:'Beasts',source:wolves,details:{id:'wolf',hp:12}};
const inline={name:'Lantern sprite',group:'Summoned creatures',source:'draft-spells/lvl-1-arcane-spells.yaml',details:{hp:4,source_ref:'Notes from the author'}};
function boot(storage=new Map(),throws=false,withViews=false){const context=vm.createContext({localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>{if(throws)throw new Error('Quota');storage.set(key,value);}}});if(withViews)vm.runInContext(fs.readFileSync(path.join(__dirname,'..','web','monster-views.js'),'utf8'),context);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','web','monster-editor.js'),'utf8'),context);return context.MonsterEditor;}
function compactCreature(){
  return {name:'Guard',group:'Humanoids',source:guards,monsterSource:{reference:'archive:guard'},details:{id:'mon-compiled-guard',hp:'20',ac:'12',abilities:{str:'16',dex:'12'},
    actions:[{name:'Spear',description:'Digs in.',block_dc:'12'}],source_ref:'Archived guard',source_page:7,original_5e:{hp:15},conversion_notes:['Historical conversion'],replacement_sources:['Old donor'],fallback_reference:{hp:13},ability_score_sources:{str:'Imported evidence'}},
    sourceRecord:{name:'Guard',group:'Humanoids',reference:'archive:guard',hp:20,ac:12,abilities:{str:16,dex:12},actions:[{name:'Spear',description:'Digs in.',block_dc:12}]}};
}

// Small native-dialog boundary; the real editor owns draft collection and save.
function popupEditor(entry=creature(),withViews=false){
  let document;const storage=new Map(),created=[];
  class Node{
    constructor(tag){this.localName=tag;this.children=[];this.listeners={};this.attributes={};this.className='';this.value='';this.open=false;this._text='';}
    get ownerDocument(){return document;}get firstChild(){return this.children[0];}get isConnected(){return this===document || !!this.parentNode?.isConnected;}
    append(...nodes){for(const node of nodes){node.remove();node.parentNode=this;this.children.push(node);}}
    replaceChildren(...nodes){this.children=[];this.append(...nodes);}set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(node=>node.textContent).join('');}
    setAttribute(key,value){this.attributes[key]=String(value);}getAttribute(key){return this.attributes[key]??null;}
    get classList(){return {add:name=>{this.className+=' '+name;},contains:name=>this.className.split(/\s+/).includes(name)};}
    matches(selector){const tag=selector.match(/^[\w-]+/)?.[0];return (!tag || tag===this.localName) && [...selector.matchAll(/\.([\w-]+)/g)].every(match=>this.classList.contains(match[1])) && (!selector.includes('[open]') || this.open);}
    querySelectorAll(selector){return this.children.flatMap(node=>[...(node.matches(selector)?[node]:[]),...node.querySelectorAll(selector)]);}querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
    contains(target){return target===this || this.children.some(child=>child.contains(target));}
    closest(selector){for(let node=this;node;node=node.parentNode)if(node.matches(selector))return node;return null;}
    addEventListener(type,handler){(this.listeners[type]??=[]).push(handler);}
    removeEventListener(type,handler){this.listeners[type]=(this.listeners[type] || []).filter(value=>value!==handler);}
    dispatchEvent(event){Object.defineProperty(event,'target',{value:this,configurable:true});for(const handler of this.listeners[event.type] || [])handler(event);return !event.defaultPrevented;}
    dispatch(type,extra={}){const event={type,target:this,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...extra};for(const handler of document.listeners[type] || [])handler(event);for(let current=this;current && current!==document && !event.stopped;current=current.parentNode)for(const handler of current.listeners[type] || [])handler(event);return event;}
    click(){this.dispatch('click');}focus(){document.activeElement=this;}
    getBoundingClientRect(){return {left:10,top:10,right:210,bottom:210};}
    remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(node=>node!==this);this.parentNode=null;}
    showModal(){this.opener=document.activeElement;this.open=true;}close(){this.open=false;this.dispatchEvent(new Event('close'));this.opener?.focus();}
  }
  document=new Node('document');document.body=new Node('body');document.append(document.body);document.createElement=tag=>{const node=new Node(tag);created.push(node);return node;};document.createTextNode=text=>{const node=new Node('#text');node.textContent=text;return node;};
  const context=vm.createContext({document,Event,localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}});
  for(const name of ['popup-dismissal.js',...(withViews?['monster-views.js']:[]),'monster-editor.js']){const file=path.join(__dirname,'..','web',name);if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:name});}
  const section={key:'monsters',entries:[entry]},editor=context.MonsterEditor;editor.apply(section);
  const opener=document.createElement('button');opener.textContent='Edit statblock';document.body.append(opener);opener.focus();let changes=0;
  const open=(original=section.entries[0],duplicate=false)=>{editor.open(section,original,()=>changes++,duplicate);return document.querySelector('dialog.monster-editor-dialog');};
  return {context,document,storage,section,editor,opener,open,created,changes:()=>changes};
}
function popupGesture(target,start={clientX:0,clientY:0},end=start){target.dispatch('pointerdown',{button:0,pointerId:1,...start});target.dispatch('pointerup',{button:0,pointerId:1,...end});target.dispatch('click',{button:0,...end});}
const editorField=(dialog,title)=>dialog.querySelectorAll('label').find(node=>node._text===title).querySelector('input');
test('monster preview saves spell effect choices and infusion changes through a redraw and source export',()=>{
  const source=creature(),ref={name:'Wind',group:'Sky',known_effects:['Cone'],current_rule:'Blow dust.'};
  Object.assign(source.details,{spell_references:[ref],material_options:[{id:'ice',name:'Ice'}]});
  const h=popupEditor(source,true);
  h.context.DND_CATALOG=[{key:'monsters',spellEffectLists:[{name:'Wind',group:'Sky',effects:['Cone','Wave']}]}];
  const dialog=h.open(),preview=()=>dialog.querySelector('.monster-editor-preview');
  const choices=()=>preview().querySelector('.spell-effect-choices').querySelectorAll('input');
  assert.ok(preview().querySelector('.spell-effect-choices'));
  const wave=choices()[1];wave.checked=true;wave.dispatch('change');
  const ice=preview().querySelector('input.monster-infusion-choice');ice.checked=true;ice.dispatch('change');
  const hp=editorField(dialog,'Hit points');hp.value='23';hp.dispatch('input');
  assert.deepEqual(choices().map(n=>n.checked),[true,true]);
  const cone=choices()[0];cone.checked=false;cone.dispatch('change');
  dialog.querySelector('form').dispatch('submit');
  assert.equal(h.changes(),1);
  const exported=copy(h.editor.sourceCollection(h.section,guards).entries[0]);
  assert.deepEqual(exported.spell_references,[{...ref,known_effects:['Wave']}]);
  assert.deepEqual(exported.material_selection,['ice']);
  assert.deepEqual(ref.known_effects,['Cone']);
});

test('known spell effects must be a list of distinct nonempty names',()=>{
  const editor=boot(),sample=creature();
  for(const value of [null,false,'Gust',{},[{}],[2],[' '],['Gust','Gust']]){
    sample.details.spell_references=[{name:'Wind',known_effects:value}];
    assert.throws(()=>editor.validate(sample),/known.*effects/i,JSON.stringify(value));
  }
  sample.details.spell_references=[{name:'Wind',known_effects:[]}];
  assert.deepEqual(copy(editor.validate(sample).details.spell_references),sample.details.spell_references);
});
function assertStaleEditorRejected(h,dialog,draftHp){
  const entries=copy(h.section.entries),backup=copy(h.editor.backup()),stored=[...h.storage];
  dialog.querySelector('form').dispatch('submit');
  assert.equal(dialog.open,true,'a conflicting save keeps the draft dialog open');assert.equal(dialog.isConnected,true);
  assert.equal(editorField(dialog,'Hit points').value,draftHp,'the unsaved field stays available');
  assert.deepEqual(copy(h.section.entries),entries,'a stale draft must not replace the current monster');
  assert.deepEqual(copy(h.editor.backup()),backup);assert.deepEqual([...h.storage],stored,'the latest persisted edits remain intact');
  assert.equal(h.changes(),0,'a rejected save does not publish an editor change');
  assert.match(dialog.querySelector('.monster-editor-message').textContent,/changed|newer/i);
  assert.match(dialog.querySelector('.monster-editor-message').textContent,/draft|kept/i);
}

for(const kind of ['source','backup'])test('monster editor rejects a same-entry '+kind+' import completed after opening',()=>{
  const h=popupEditor(),dialog=h.open();editorField(dialog,'Hit points').value='30';
  if(kind==='source')h.editor.importCollection({section:'monsters',entries:[{id:'guard',name:'Guard',group:'Humanoids',hp:99,ac:18,notes:'New imported rule.'}]},h.section,guards);
  else h.editor.importBackup({kind:'vara.monster-browser-edits',version:1,changes:[{key:'id:guard',mode:'override',entry:{...creature(),details:{...creature().details,hp:99,ac:18,notes:'New imported rule.'}}}]},h.section);
  assert.equal(h.section.entries[0].details.ac,18);assert.equal(h.section.entries[0].details.notes,'New imported rule.');
  assertStaleEditorRejected(h,dialog,'30');
});

test('monster editor rejects a same-entry reset after opening an edited version',()=>{
  const h=popupEditor();h.editor.save(h.section,h.section.entries[0],{...creature(),details:{...creature().details,hp:'55',ac:'16'}});
  const dialog=h.open();editorField(dialog,'Hit points').value='30';h.editor.reset(h.section,h.section.entries[0]);
  assert.equal(h.section.entries[0].details.hp,'20 (3d8 + 6)');assertStaleEditorRejected(h,dialog,'30');
});

test('monster editor cannot recreate a browser monster removed after opening',()=>{
  const h=popupEditor(),added=h.editor.save(h.section,null,{name:'Local wisp',group:'Custom monsters',details:{hp:'8'}}),dialog=h.open(added);
  editorField(dialog,'Hit points').value='30';h.editor.reset(h.section,added);
  assert.equal(h.section.entries.some(row=>row.name==='Local wisp'),false);assertStaleEditorRejected(h,dialog,'30');
});

test('monster editor accepts an entry restored to its opening values after an import',()=>{
  const h=popupEditor(),opening=copy(h.editor.sourceCollection(h.section,guards)),dialog=h.open();editorField(dialog,'Hit points').value='30';
  h.editor.importCollection({section:'monsters',entries:[{id:'guard',name:'Guard',group:'Humanoids',hp:99}]},h.section,guards);
  h.editor.importCollection(opening,h.section,guards);dialog.querySelector('form').dispatch('submit');
  assert.equal(dialog.open,false);assert.equal(h.changes(),1);assert.equal(h.section.entries[0].details.hp,'30');assert.equal(h.section.entries[0].details.ac,'12');
});

test('monster editor accepts a semantic no-op compact source reimport with reordered properties',()=>{
  const h=popupEditor(compactCreature()),dialog=h.open();editorField(dialog,'Hit points').value='30';
  const reverse=value=>Array.isArray(value)?value.map(reverse):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).reverse().map(([key,row])=>[key,reverse(row)])):value;
  h.editor.importCollection(reverse(copy(h.editor.sourceCollection(h.section,guards))),h.section,guards);
  dialog.querySelector('form').dispatch('submit');
  assert.equal(dialog.open,false,'unchanged source semantics must not cause an editor conflict');assert.equal(h.changes(),1);
  const raw=copy(h.editor.sourceCollection(h.section,guards).entries[0]);assert.equal(raw.hp,'30');assert.equal(raw.ac,12);assert.equal(raw.abilities.str,16);
});

for(const kind of ['import','reset'])test('monster editor accepts an unrelated peer '+kind+' while its own draft is open',()=>{
  const h=popupEditor();h.section.entries.push(copy(peer));h.editor.apply(h.section);
  if(kind==='reset')h.editor.save(h.section,h.section.entries[1],{...peer,details:{...peer.details,hp:55}});
  const dialog=h.open();editorField(dialog,'Hit points').value='30';
  if(kind==='import')h.editor.importCollection({section:'monsters',entries:[{id:'captain',name:'Watch captain',group:'Humanoids',hp:55}]},h.section,guards);
  else h.editor.reset(h.section,h.section.entries[1]);
  dialog.querySelector('form').dispatch('submit');
  assert.equal(dialog.open,false);assert.equal(h.changes(),1);assert.equal(h.section.entries[0].details.hp,'30');assert.equal(h.section.entries[1].details.hp,kind==='import'?55:25);
});

for(const duplicate of [false,true])test('monster editor '+(duplicate?'duplicate':'new')+' drafts survive an existing entry import',()=>{
  const h=popupEditor(),dialog=h.open(duplicate?h.section.entries[0]:null,duplicate);editorField(dialog,'Name').value=duplicate?'Guard copy':'New watcher';editorField(dialog,'Hit points').value='30';
  h.editor.importCollection({section:'monsters',entries:[{id:'guard',name:'Guard',group:'Humanoids',hp:99,ac:18}]},h.section,guards);
  dialog.querySelector('form').dispatch('submit');
  assert.equal(dialog.open,false);assert.equal(h.changes(),1);assert.equal(h.section.entries[0].details.hp,99);assert.equal(h.section.entries[0].details.ac,18);
  assert.equal(h.section.entries.find(row=>row.name===(duplicate?'Guard copy':'New watcher')).details.hp,'30');
});

test('monster-editor renders one complete initial preview after populating every action field',()=>{
  const source=creature();Object.assign(source.details,{cr:'7',traits:[{name:'Alert',description:'Cannot be surprised.'},{name:'Steady',description:'Holds the line.'}],reactions:[{name:'Parry',description:'Raises its shield.'}],legendary_actions:[{name:'Advance',description:'Moves 10 feet.'}]});
  const before=copy(source),h=popupEditor(source),dialog=h.open(),previews=h.created.filter(node=>node.classList.contains('monster-editor-preview'));
  assert.equal(previews.length,1,'initial row population must not rebuild partial statblocks');
  const preview=dialog.querySelector('.monster-editor-preview');
  for(const text of ['Alert','Steady','Spear','Parry','Advance','Challenge7'])assert.ok(preview.textContent.includes(text),text);
  assert.deepEqual(source,before);assert.equal(dialog.querySelectorAll('.monster-action-row').length,5);
});

test('monster-editor keeps preview updates fresh for field input and interactive action additions and removals',()=>{
  const h=popupEditor(),dialog=h.open(),preview=()=>dialog.querySelector('.monster-editor-preview'),count=()=>h.created.filter(node=>node.classList.contains('monster-editor-preview')).length;
  const basics=dialog.querySelectorAll('fieldset').find(node=>node.firstChild.textContent==='Basics'),name=basics.querySelectorAll('label').find(node=>node.textContent==='Name').querySelector('input');
  const initial=count();name.value='Veteran guard';name.dispatch('input');assert.equal(count(),initial+1);assert.match(preview().textContent,/Veteran guard/);
  const actions=dialog.querySelectorAll('fieldset').find(node=>node.firstChild.textContent==='Actions');actions.querySelectorAll('button').find(node=>node.textContent==='Add action').click();assert.equal(count(),initial+2);
  const row=actions.querySelectorAll('.monster-action-row')[1];row.querySelector('input').value='Shield bash';row.querySelector('textarea').value='Pushes the target 5 feet.';row.querySelector('textarea').dispatch('input');assert.equal(count(),initial+3);assert.match(preview().textContent,/Shield bash/);assert.match(preview().textContent,/Pushes the target 5 feet/);
  row.querySelector('button').click();assert.equal(count(),initial+4);assert.doesNotMatch(preview().textContent,/Shield bash/);assert.match(preview().textContent,/Spear/);assert.equal(actions.querySelectorAll('.monster-action-row').length,1);
  dialog.querySelector('form').dispatch('submit');assert.equal(h.section.entries[0].name,'Veteran guard');assert.equal(h.section.entries[0].details.actions.length,1);assert.equal(h.changes(),1);
});

test('monster-editor retains preview configuration callbacks and authored challenge after initialization',()=>{
  const source=creature();Object.assign(source.details,{cr:'7',material_options:[{id:'material:iron',name:'Iron',cost_gp:300,effects:{ac:2},effect:'Increase Armor Class by 2.'}],material_selection:[]});
  const h=popupEditor(source,true),dialog=h.open(),preview=()=>dialog.querySelector('.monster-editor-preview'),choice=preview().querySelector('input.monster-infusion-choice');
  assert.match(preview().textContent,/CR 7/);choice.checked=true;choice.dispatch('change');assert.match(preview().textContent,/Configured Armor Class 14/);
  const basics=dialog.querySelectorAll('fieldset').find(node=>node.firstChild.textContent==='Basics'),name=basics.querySelectorAll('label').find(node=>node.textContent==='Name').querySelector('input');name.value='Iron guard';name.dispatch('input');
  assert.equal(preview().querySelector('input.monster-infusion-choice').checked,true);assert.match(preview().textContent,/Configured Armor Class 14/);assert.match(preview().textContent,/CR 7/);
  dialog.querySelector('form').dispatch('submit');assert.deepEqual(copy(h.section.entries[0].details.material_selection),['material:iron']);assert.equal(h.section.entries[0].details.cr,'7');assert.equal(h.changes(),1);
});

test('monster-editor backdrop dismissal discards edits through Close and restores its opener',()=>{
  const h=popupEditor(),before=copy(h.section.entries),dialog=h.open(),basics=dialog.querySelectorAll('fieldset').find(node=>node.firstChild.textContent==='Basics'),name=basics.querySelectorAll('label').find(node=>node.textContent==='Name').querySelector('input');
  name.value='Unsaved new name';name.dispatch('input');popupGesture(dialog);
  assert.equal(dialog.open,false);assert.equal(dialog.isConnected,false);assert.equal(h.document.activeElement,h.opener);
  assert.deepEqual(copy(h.section.entries),before);assert.equal(h.storage.size,0);assert.equal(h.changes(),0);
});
test('monster-editor inside and drag-across gestures retain edits and cancellation can be prevented',()=>{
  const h=popupEditor(),dialog=h.open();popupGesture(dialog,{clientX:50,clientY:50});assert.equal(dialog.open,true);
  popupGesture(dialog,{clientX:50,clientY:50},{clientX:0,clientY:0});assert.equal(dialog.open,true);
  const prevent=event=>event.preventDefault();dialog.addEventListener('cancel',prevent);popupGesture(dialog);assert.equal(dialog.open,true);
  dialog.listeners.cancel=dialog.listeners.cancel.filter(handler=>handler!==prevent);popupGesture(dialog);assert.equal(dialog.open,false);assert.equal(h.changes(),0);
});
test('inline monster tool disclosures stay open after outside clicks and Escape',()=>{
  const h=popupEditor(),outside=h.document.createElement('button');outside.textContent='Other page action';h.document.body.append(outside);
  const toolbar=h.editor.toolbar(h.section,()=>{}),tools=h.editor.editor(h.section,h.section.entries[0],()=>{});h.document.body.append(toolbar,tools);
  const menus=h.document.querySelectorAll('details.utility-menu');assert.equal(menus.length,2);
  for(const menu of menus){
    const inside=menu.querySelector('button');menu.open=true;inside.focus();popupGesture(menu.querySelector('div.utility-menu-content'),{clientX:50,clientY:50});assert.equal(menu.open,true);
    outside.focus();popupGesture(outside);assert.equal(menu.open,true);assert.equal(h.document.activeElement,outside);
    inside.focus();const escape=inside.dispatch('keydown',{key:'Escape'});assert.ok(!escape.defaultPrevented);assert.equal(menu.open,true);assert.equal(h.document.activeElement,inside);
  }
});
test('inline monster tools stay open beneath their modal editor',()=>{
  const h=popupEditor(),tools=h.editor.editor(h.section,h.section.entries[0],()=>{});h.document.body.append(tools);
  const menu=tools.querySelector('details.utility-menu');menu.open=true;const inside=menu.querySelector('button');inside.focus();
  popupGesture(h.opener);assert.equal(menu.open,true);
  const dialog=h.open();popupGesture(dialog);assert.equal(dialog.open,false);assert.equal(menu.open,true,'dismissing the covering editor must not dismiss its underlying menu');assert.equal(h.changes(),0);
});

test('a stale tab cannot overwrite another tabs creature additions or removals',()=>{
  const storage=new Map(),a=boot(storage),b=boot(storage),sa={key:'monsters',entries:[creature()]},sb=copy(sa);a.apply(sa);b.apply(sb);
  b.save(sb,null,{name:'Other tab creature',group:'Custom monsters',details:{hp:10}});
  assert.throws(()=>a.save(sa,null,{name:'Stale dwarf',group:'Custom monsters',details:{hp:20}}),/another tab|changed.*reload/i);
  const fresh=boot(storage),section={key:'monsters',entries:[creature()]};fresh.apply(section);
  assert.ok(section.entries.some(e=>e.name==='Other tab creature'));assert.ok(!section.entries.some(e=>e.name==='Stale dwarf'));
  const c=boot(storage),sc={key:'monsters',entries:[creature()]};c.apply(sc);
  fresh.reset(section,section.entries.find(e=>e.name==='Other tab creature'));
  assert.throws(()=>c.save(sc,null,{name:'Late dwarf',group:'Custom monsters',details:{hp:30}}),/another tab|changed.*reload/i);
  const after=boot(storage),last={key:'monsters',entries:[creature()]};after.apply(last);assert.equal(last.entries.length,1);
});

test('new statblocks persist across reloads, enter the catalog once, and can be removed',()=>{
  const storage=new Map(),editor=boot(storage),section={key:'monsters',entries:[creature()]};editor.apply(section);
  const added=editor.save(section,null,{name:'Custom wisp',group:'Custom monsters',details:{hp:'8',block:'0 / +2',actions:[{name:'Lightning Mote',description:'2 lightning damage.'}]}});
  assert.equal(section.entries.length,2);assert.match(added.details.id,/^custom-/);assert.equal(added.source,newCreatures);editor.apply(section);assert.equal(section.entries.length,2);
  const second=boot(storage),fresh={key:'monsters',entries:[creature()]};second.apply(fresh);assert.equal(fresh.entries.length,2);second.reset(fresh,fresh.entries.find(row=>row.name==='Custom wisp'));assert.equal(fresh.entries.length,1);
});

test('renamed edits retain their family, original name alias, and reset the original monster',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature()]};editor.apply(section);const original=section.entries[0];
  editor.save(section,original,{...copy(original),name:'Veteran guard',group:'Town guards',details:{...original.details,hp:'42'}});
  const exported=copy(editor.sourceCollection(section,guards));assert.equal(exported.entries.length,1);assert.equal(exported.entries[0].id,'guard');assert.equal(exported.entries[0].group,'Town guards');assert.equal(exported.entries[0].name,'Veteran guard');
  assert.equal(section.entries[0].details.hp,'42');assert.equal(editor.originalName(section.entries[0]),'Guard');editor.save(section,section.entries[0],{...copy(section.entries[0]),name:'Guard captain',source:wolves});assert.equal(section.entries[0].source,guards);assert.equal(editor.originalName(section.entries[0]),'Guard');editor.reset(section,section.entries[0]);assert.equal(section.entries[0].name,'Guard');assert.equal(section.entries[0].details.hp,'20 (3d8 + 6)');
});

test('compiled additions and renames survive rebuilding without duplicating entries',()=>{
  const storage=new Map(),editor=boot(storage),section={key:'monsters',entries:[creature()]};editor.apply(section);
  editor.save(section,section.entries[0],{...copy(section.entries[0]),name:'Renamed guard'});
  const added=editor.save(section,null,{name:'New beast',group:'Beasts',details:{hp:'10'}});
  const compiledGuard=creature('Renamed guard');
  const compiledAddition=copy(added);delete compiledAddition._monsterEditorKey;
  const fresh={key:'monsters',entries:[compiledGuard,compiledAddition]},second=boot(storage);second.apply(fresh);assert.equal(fresh.entries.length,2);assert.equal(fresh.entries[0].name,'Renamed guard');
});

test('YAML serialization roundtrips dice, hashes, Unicode, multiline text and original nested fields',()=>{
  const editor=boot(),collection={section:'monsters',entries:[{name:'Mārtiņa monster',group:'Custom monsters',cr:'1/4',hp:'3d8 + 2',note:'yes: true # not a comment',description:'First line\nSecond line',traits:[{name:'Odd trait',description:'Text: with colon'}],original_5e:{abilities:{str:12},enabled:false},empty:[]}],monster_overrides:[]};
  assert.deepEqual(copy(editor.parseYaml(editor.stringifyYaml(collection))),collection);
  const ordinary='section: monsters\nentries:\n  - name: Goblin\n    group: Humanoids\n    hp: 2d6 + 2\n    description: |-\n      First line\n      Second line\nmonster_overrides: []\n';
  const parsed=editor.parseYaml(ordinary);assert.equal(parsed.entries[0].description,'First line\nSecond line');assert.equal(parsed.entries[0].hp,'2d6 + 2');
});

test('invalid family imports leave the catalog, browser backup, and stored edits unchanged',()=>{
  const storage=new Map(),editor=boot(storage),section={key:'monsters',entries:[creature(),peer,wolf,inline]};editor.apply(section);
  editor.save(section,section.entries[2],{...wolf,details:{...wolf.details,hp:18}});
  const before=copy(section.entries),stored=[...storage],backup=copy(editor.backup());
  const valid={id:'guard',name:'Veteran guard',group:'Humanoids',hp:38};
  const reject=(row,pattern)=>assert.throws(()=>editor.importCollection({section:'monsters',entries:[valid,row]},section,guards),pattern);
  reject({id:'wolf',name:'New name',group:'Beasts'},/another source/i);
  reject({id:'guard',name:'One',group:'Humanoids'},/repeats/);
  reject({id:'different',name:'Watch captain',group:'Humanoids'},/ID cannot change/);
  reject({name:'Wolf',group:'Beasts'},/another source/i);
  reject({name:'Lantern sprite',group:'Summoned creatures'},/another source/i);
  reject({name:'Broken',group:'Beasts',actions:[{description:'Missing a name'}]},/named descriptions/);
  assert.throws(()=>editor.importCollection({section:'monsters',entries:[],monster_overrides:[]},section,guards),/family collection/i);
  assert.deepEqual(copy(section.entries),before);assert.deepEqual([...storage],stored);assert.deepEqual(copy(editor.backup()),backup);
  assert.throws(()=>editor.save(section,null,{name:'Guard',group:'Humanoids',details:{hp:'5'}}),/already/);
});

test('a same-family import merges a renamed native ID and new creature, retaining omitted peers and other edits',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature(),peer,wolf]};editor.apply(section);
  editor.save(section,section.entries[2],{...wolf,details:{...wolf.details,hp:18}});
  const incoming={section:'monsters',entries:[{id:'guard',name:'Campaign guard',group:'City',hp:42,encounter_theme:'City watch',source_ref:'Incorrect'},{id:'local-imp',name:'Campaign imp',group:'Fiends',hp:12}]};
  editor.importCollection(editor.parseYaml(editor.stringifyYaml(incoming)),section,guards);
  const family=copy(editor.sourceCollection(section,guards));
  assert.deepEqual(family.entries.map(row=>[row.id,row.name,row.hp]),[['guard','Campaign guard',42],['captain','Watch captain',25],['local-imp','Campaign imp',12]]);
  assert.equal(family.entries[0].encounter_theme,'City watch');assert.equal(family.entries[0].source_ref,'Imported source');
  assert.equal(editor.sourceCollection(section,wolves).entries[0].hp,18);
});

test('a portable browser backup restores family and embedded edits without becoming a compiler collection',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature(),inline]};editor.apply(section);
  editor.save(section,section.entries[0],{...creature('Campaign guard')});
  editor.save(section,section.entries[1],{...inline,details:{hp:10}});
  editor.save(section,null,{name:'Campaign imp',group:'Fiends',source:guards,details:{hp:12}});
  const backup=copy(editor.backup()),freshEditor=boot(),fresh={key:'monsters',entries:[creature(),inline]};freshEditor.apply(fresh);
  assert.throws(()=>freshEditor.importCollection(backup,fresh,guards),/family collection/i);
  freshEditor.importBackup(backup,fresh);
  assert.equal(fresh.entries[0].name,'Campaign guard');assert.equal(fresh.entries[1].details.hp,10);
  assert.equal(fresh.entries[1].source,inline.source);assert.equal(fresh.entries[2].name,'Campaign imp');assert.equal(fresh.entries[2].source,guards);
  assert.deepEqual(copy(freshEditor.backup()),backup);
});

test('storage failure preserves an exportable in-memory statblock and reports its status',()=>{
  const editor=boot(new Map(),true),section={key:'monsters',entries:[]};editor.apply(section);editor.save(section,null,{name:'Unsaved monster',group:'Custom monsters',details:{hp:'20'}});
  assert.match(editor.storageError,/could not save/);assert.equal(editor.sourceCollection(section,newCreatures).entries[0].name,'Unsaved monster');
});

test('editor keeps text scores and filters obsolete source mechanics out of search',()=>{
  const editor=boot(),entry=creature();assert.equal(editor.validate(entry).details.abilities.str,entry.details.abilities.str);
  assert.equal(editor.searchable(entry).original_5e,undefined);assert.equal(editor.searchable(entry).source_ref,undefined);assert.equal(editor.searchable(entry).conversion_notes,undefined);
});

test('duplicating a converted monster keeps donor attribution under a new identity in the chosen family',()=>{
  const editor=boot(),original=creature(); original.details.replacement_sources=['Existing donor rule'];
  original.details.source_naming={original_name:'Old guard',previous_names:['Town sentry']};
  const section={key:'monsters',entries:[original,wolf]};editor.apply(section);
  const draft=copy(section.entries[0]);draft.name='Guard variant';draft.source=wolves;delete draft.details.id;
  const added=editor.save(section,section.entries[0],draft,true);
  assert.notEqual(added.details.id,original.details.id);
  assert.equal(added.source,wolves);
  assert.deepEqual(copy(added.details.replacement_sources),['Existing donor rule']);
  assert.deepEqual(copy(added.details.original_5e),{hp:20});
  assert.equal(added.details.source_ref,'Imported source');
  assert.equal(added.details.source_naming,undefined);
  assert.deepEqual(copy(added.details.source_template_naming),original.details.source_naming);
  editor.save(section,added,{...added,source:guards,name:'Wilderness sentry'});
  assert.equal(editor.sourceCollection(section,wolves).entries[1].name,'Wilderness sentry');
  assert.throws(()=>editor.save(section,null,{...draft,source:'monsters/missing.yaml'}),/source file/i);
});

test('YAML parser rejects tags, duplicate keys and prototype pollution',()=>{
  const editor=boot();assert.throws(()=>editor.parseYaml('section: monsters\nsection: spells'),/invalid YAML/);assert.throws(()=>editor.parseYaml('value: !!js/function dangerous'),/invalid YAML/);assert.throws(()=>editor.parseYaml('__proto__: malicious'),/invalid YAML/);
});

test('two family exports include untouched peers, retain other edits, and exclude embedded statblocks',()=>{
  const compiledAddition={name:'Homebrew imp',group:'Fiends',source:guards,details:{id:'custom-imp',hp:12}};
  const editor=boot(),section={key:'monsters',entries:[creature('City guard'),peer,wolf,inline,compiledAddition]};editor.apply(section);
  const family=()=>copy(editor.sourceCollection(section,guards));
  assert.deepEqual(copy(editor.sourceChoices(section)),[guards,newCreatures,wolves]);
  assert.deepEqual(family().entries.map(row=>row.name),['City guard','Watch captain','Homebrew imp']);
  editor.save(section,section.entries[4],{...compiledAddition,details:{...compiledAddition.details,hp:18}});
  editor.save(section,section.entries[2],{...wolf,details:{...wolf.details,hp:90}});
  assert.deepEqual(Object.keys(family()),['section','entries']);
  assert.deepEqual(family().entries[1],{name:'Watch captain',group:'Humanoids',id:'captain',hp:25,conversion_notes:['Captain notes']});
  assert.equal(family().entries[2].hp,18);assert.deepEqual(copy(editor.sourceCollection(section,wolves)).entries,[{name:'Wolf',group:'Beasts',id:'wolf',hp:90}]);
  editor.reset(section,section.entries[4]);assert.equal(family().entries[2].hp,12);
  assert.throws(()=>editor.sourceCollection(section,inline.source),/source file/i);
  assert.throws(()=>editor.sourceCollection(section),/source file/i);
});

test('ordinary nested and underscore family paths with either YAML extension stay standalone',()=>{
  const deep='monsters/coastal/deep_sea.yml', river='monsters/river_sharks.yaml';
  const editor=boot(),section={key:'monsters',entries:[{...wolf,source:deep},{...peer,source:river},inline]};editor.apply(section);
  assert.deepEqual(copy(editor.sourceChoices(section)),[deep,newCreatures,river]);
  assert.deepEqual(copy(editor.sourceCollection(section,deep)).entries,[{name:'Wolf',group:'Beasts',id:'wolf',hp:12}]);
  assert.throws(()=>editor.inlineFragment(section.entries[0]),/embedded/i);
  const added=editor.save(section,null,{name:'Lantern shark',group:'Beasts',source:river,details:{hp:15}});
  assert.equal(added.source,river);
  assert.throws(()=>editor.save(section,null,{name:'Another shark',group:'Beasts',source:'monsters/coastal/../foreign.yml',details:{hp:15}}),/source file/i);
});

test('a renamed ID-less export carries its original title and imports as an edit to the same entry',()=>{
  const source='monsters/dragons.yaml';
  const dragon={name:'Adult Steel Dragon',group:'Steel dragons',source,details:{hp:196,source_naming:{original_name:'Steel patriarch',previous_names:['Adult Chrome Dragon'],note:'Authored naming notes'}}};
  const editor=boot(),section={key:'monsters',entries:[dragon,wolf]};editor.apply(section);
  editor.save(section,section.entries[0],{...dragon,name:'Mercury Dragon',group:'Campaign dragons'});
  const exported=copy(editor.sourceCollection(section,source));
  assert.deepEqual(exported.entries[0].source_naming,{original_name:'Steel patriarch',previous_names:['Adult Chrome Dragon','Adult Steel Dragon'],note:'Authored naming notes'});
  const fresh=boot(),reloaded={key:'monsters',entries:[dragon,wolf]};fresh.apply(reloaded);
  fresh.importCollection(exported,reloaded,source);
  assert.deepEqual(copy(reloaded.entries.map(entry=>entry.name)),['Mercury Dragon','Wolf']);
  assert.equal(reloaded.entries[0].details.id,undefined);
  assert.equal(fresh.originalName(reloaded.entries[0]),'Adult Steel Dragon');
});

test('family imports reject cross-family and ambiguous rename aliases before applying anything',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature(),peer,wolf]};editor.apply(section);
  const valid={id:'guard',name:'Veteran guard',group:'Humanoids',hp:38};
  const row=aliases=>({name:'New name',group:'Humanoids',source_naming:{previous_names:aliases}});
  const incoming=aliases=>({section:'monsters',entries:[valid,row(aliases)]});
  assert.throws(()=>editor.importCollection(incoming(['Wolf']),section,guards),/another source/i);
  assert.throws(()=>editor.importCollection(incoming(['Guard','Watch captain']),section,guards),/ambiguous/i);
  assert.deepEqual(copy(section.entries.map(entry=>entry.name)),['Guard','Watch captain','Wolf']);
  assert.deepEqual(copy(editor.backup().changes),[]);
});

test('family export preserves the raw types of untouched peers and fields within an edited statblock',()=>{
  const typed={name:'Armored Guard',group:'Humanoids',source:guards,details:{id:'armored',hp:'42',ac:'14',amphibious:'False',abilities:{str:'16',dex:'12'},
    original_5e:{spells:['before build']},actions:[{name:'Spear',description:'Digs in.',block_dc:'12',attack_bonus:'3'}],compiled_only:'reader metadata'},
    sourceRecord:{name:'Armored Guard',group:'Humanoids',id:'armored',hp:42,ac:14,amphibious:false,abilities:{str:16,dex:12},original_5e:{spells:['before build'],hp:33},
      actions:[{name:'Spear',description:'Digs in.',block_dc:12,attack_bonus:3}]}};
  const untouched={...peer,details:{...peer.details,hp:'25'},sourceRecord:{name:peer.name,group:peer.group,...peer.details}};
  const editor=boot(),section={key:'monsters',entries:[typed,untouched]};editor.apply(section);
  const read=()=>copy(editor.parseYaml(editor.stringifyYaml(editor.sourceCollection(section,guards))).entries);
  assert.deepEqual(read(),[typed.sourceRecord,untouched.sourceRecord]);
  const draft=copy(section.entries[0]);draft.details.hp=54;draft.details.abilities.str=18;draft.details.actions[0].description='Holds the gate.';
  editor.save(section,section.entries[0],draft);
  assert.deepEqual(read(),[{...typed.sourceRecord,hp:54,abilities:{str:18,dex:12},actions:[{name:'Spear',description:'Holds the gate.',block_dc:12,attack_bonus:3}]},untouched.sourceRecord]);
  assert.equal(editor.backup().changes[0].entry.sourceRecord,undefined);
});

test('inserting and reordering actions preserves the source types of surviving action rows',()=>{
  const source={...creature(),details:{id:'guard',actions:[{name:'Spear',description:'Digs in.',block_dc:'12'},{name:'Slash',description:'Strike.',block_dc:'8'}]},
    sourceRecord:{name:'Guard',group:'Humanoids',id:'guard',actions:[{name:'Spear',description:'Digs in.',block_dc:12},{name:'Slash',description:'Strike.',block_dc:8}]}};
  const editor=boot(),section={key:'monsters',entries:[source]};editor.apply(section);
  const draft=copy(section.entries[0]);draft.details.actions=[{name:'Taunt',description:'Shouts.'},draft.details.actions[0]];
  editor.save(section,section.entries[0],draft);
  assert.deepEqual(copy(editor.sourceCollection(section,guards).entries[0].actions),[{name:'Taunt',description:'Shouts.'},{name:'Spear',description:'Digs in.',block_dc:12}]);
});

test('an embedded export describes the exact replacement and only contains the editable summons mapping',()=>{
  const original={...inline,details:{...inline.details,ac:'14'},sourceRecord:{name:inline.name,group:inline.group,...inline.details,ac:14}};
  const editor=boot(),section={key:'monsters',entries:[creature(),original]};editor.apply(section);
  const updated=editor.save(section,section.entries[1],{...original,name:'Rekindled sprite',details:{...original.details,hp:7,source_ref:'Incorrect'}});
  const text=editor.inlineFragment(updated);
  assert.match(text,/#.*data\/draft-spells\/lvl-1-arcane-spells\.yaml/);
  assert.match(text,/#.*Lantern sprite/);assert.match(text,/#.*summons\[\]\.monster/);
  const fragment=copy(editor.parseYaml(text));
  assert.deepEqual(fragment,{name:'Rekindled sprite',group:'Summoned creatures',hp:7,ac:14,source_ref:'Notes from the author',source_naming:{previous_names:['Lantern sprite']}});
  assert.throws(()=>editor.importCollection(fragment,section,guards),/family collection/i);
  assert.throws(()=>editor.inlineFragment(section.entries[0]),/embedded/i);
  assert.equal(editor.sourceCollection(section,guards).entries.length,1);
});

test('monster names are unique across collections and renamed original aliases stay reserved',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature()]};editor.apply(section);
  assert.throws(()=>editor.save(section,null,{name:'Guard',group:'Other collection',details:{hp:'10'}}),/already/);
  editor.save(section,section.entries[0],{...copy(section.entries[0]),name:'Veteran'});
  assert.throws(()=>editor.save(section,null,{name:'Guard',group:'Other collection',details:{hp:'10'}}),/reserved/);
});

test('provenance survives direct and imported edits, and reserved metadata cannot become monster fields',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature()]};editor.apply(section);const original=section.entries[0];
  editor.save(section,original,{...copy(original),details:{...original.details,original_5e:'Changed source',source_ref:'Wrong source'}});
  const exported=editor.sourceCollection(section,guards).entries[0];
  assert.deepEqual(copy(exported.original_5e),{hp:20});assert.equal(exported.source_ref,'Imported source');
  assert.equal(exported.actions[0].block_dc,'11');
  assert.throws(()=>editor.validate({...creature(),details:{source:'arbitrary.yaml'}}),/reserved/);
});

test('browser edits preserve explicit encounter themes through exports and reloads and allow clearing',()=>{
 const storage=new Map(),editor=boot(storage),source=creature();source.details.encounter_theme='Cities, guards & outlaws';const section={key:'monsters',entries:[source]};editor.apply(section);
 const draft=copy(section.entries[0]);draft.details.hp='50';editor.save(section,section.entries[0],draft);
 const fresh=boot(storage),reloaded={key:'monsters',entries:[copy(source)]};fresh.apply(reloaded);assert.equal(reloaded.entries[0].details.encounter_theme,'Cities, guards & outlaws');assert.equal(reloaded.entries[0].details.hp,'50');
 fresh.save(reloaded,reloaded.entries[0],{...copy(reloaded.entries[0]),details:{...copy(reloaded.entries[0].details),encounter_theme:'Frozen wastes'}});
 const exported=copy(fresh.sourceCollection(reloaded,guards));assert.equal(exported.entries[0].encounter_theme,'Frozen wastes');assert.equal(exported.entries[0].group,'Humanoids');
 const cleared=copy(reloaded.entries[0]);delete cleared.details.encounter_theme;fresh.save(reloaded,reloaded.entries[0],cleared);assert.equal(Object.hasOwn(fresh.sourceCollection(reloaded,guards).entries[0],'encounter_theme'),false);
 assert.throws(()=>fresh.validate({...creature(),details:{encounter_theme:[]}}),/Theme/);
});

test('theme arrays survive family imports backups and untouched source exports',()=>{
 const source=creature();source.details.encounter_theme=['Seas & coasts','Night encounters'];source.sourceRecord={name:source.name,group:source.group,...copy(source.details)};
 const storage=new Map(),editor=boot(storage),section={key:'monsters',entries:[source]};editor.apply(section);
 const edited=copy(section.entries[0]);edited.details.hp=42;editor.save(section,section.entries[0],edited);
 assert.deepEqual(copy(editor.sourceCollection(section,guards).entries[0]),{...source.sourceRecord,hp:42});
 const fresh=boot(storage),reloaded={key:'monsters',entries:[copy(source)]};fresh.apply(reloaded);
 assert.deepEqual(copy(reloaded.entries[0].details.encounter_theme),['Seas & coasts','Night encounters']);
 const payload=copy(fresh.sourceCollection(reloaded,guards));payload.entries[0].encounter_theme=['Night encounters'];
 fresh.importCollection(fresh.parseYaml(fresh.stringifyYaml(payload)),reloaded,guards);
 assert.deepEqual(copy(fresh.sourceCollection(reloaded,guards).entries[0].encounter_theme),['Night encounters']);
 const restored=boot(),target={key:'monsters',entries:[copy(source)]};restored.apply(target);restored.importBackup(copy(fresh.backup()),target);
 assert.deepEqual(copy(target.entries[0].details.encounter_theme),['Night encounters']);
});

test('theme validation accepts individual labels and rejects malformed or repeated labels',()=>{
 const editor=boot();
 for(const value of ['Night encounters',['Night encounters'],['Seas & coasts','Night encounters']])assert.deepEqual(copy(editor.validate({...creature(),details:{encounter_theme:value}}).details.encounter_theme),value);
 for(const value of ['', ' ', [], [''], ['Night',null], ['Night',4], ['Night',{}], ['Night',' night '],['Seas & coasts','Seas  & coasts'], ['Wilderness','\uFEFFWilderness'], null, {}, 4])assert.throws(()=>editor.validate({...creature(),details:{encounter_theme:value}}),/Theme/,JSON.stringify(value));
});

test('compact edits retain protected archive metadata through save backup import and typed family export',()=>{
  const source=compactCreature(),untouched={name:'Young guard',group:'Humanoids',source:guards,monsterSource:{reference:'archive:young-guard'},
    details:{id:'mon-compiled-young-guard',hp:'8',amphibious:'False',source_ref:'Archived peer'},sourceRecord:{name:'Young guard',group:'Humanoids',reference:'archive:young-guard',hp:8,amphibious:false}};
  source.details.source_naming={note:'Live naming note'};source.sourceRecord.source_naming=copy(source.details.source_naming);
  const editor=boot(),section={key:'monsters',entries:[source,untouched]};editor.apply(section);
  const draft=copy(section.entries[0]);draft.name='Veteran guard';draft.details.hp=42;draft.details.source_naming={note:'Wrong naming note'};
  draft.monsterSource={reference:'wrong:reference',authoredId:'wrong-id'};draft.details.reference='wrong:reference';
  editor.save(section,section.entries[0],draft);
  assert.deepEqual(copy(section.entries[0].monsterSource),{reference:'archive:guard'});
  const expected={section:'monsters',entries:[{name:'Veteran guard',group:'Humanoids',reference:'archive:guard',hp:42,ac:12,abilities:{str:16,dex:12},
    actions:[{name:'Spear',description:'Digs in.',block_dc:12}],source_naming:{note:'Live naming note',previous_names:['Guard']}},untouched.sourceRecord]};
  assert.deepEqual(copy(editor.sourceCollection(section,guards)),expected);
  assert.deepEqual(Object.keys(editor.sourceCollection(section,guards).entries[0]).slice(0,3),['name','group','reference']);
  const backup=copy(editor.backup());assert.deepEqual(backup.changes[0].entry.monsterSource,{reference:'archive:guard'});assert.equal(backup.changes[0].entry.sourceRecord,undefined);
  const restored=boot(),reloaded={key:'monsters',entries:[copy(source),copy(untouched)]};restored.apply(reloaded);restored.importBackup(backup,reloaded);
  assert.deepEqual(copy(restored.sourceCollection(reloaded,guards)),expected);
  const imported=boot(),target={key:'monsters',entries:[copy(source),copy(untouched)]};imported.apply(target);
  imported.importCollection(imported.parseYaml(imported.stringifyYaml(expected)+'\n'),target,guards);
  assert.equal(target.entries.length,2);assert.equal(target.entries[0].details.id,'mon-compiled-guard');
  assert.deepEqual(copy(target.entries[0].monsterSource),{reference:'archive:guard'});assert.deepEqual(copy(imported.sourceCollection(target,guards)),expected);
  assert.throws(()=>imported.validate({...source,details:{monsterSource:{reference:'nested'}}}),/reserved/);
});

test('compact exports omit derived IDs and root archive fields without sourceRecord while retaining authored IDs and live nested fields',()=>{
  const source=compactCreature();delete source.sourceRecord;source.details.source_naming={original_name:'Old guard'};
  source.details.material_options=[{id:'material:iron',name:'Iron',source_ref:'Live option attribution',original_rule:{id:'rule:iron'},effects:{ac:2}}];
  source.details.material_selection=['material:iron','retired:option'];
  source.details.material_configuration={maxChoices:4,minimumCostGp:1000,surcharges:[{count:3,gp:400}]};
  source.details.source_template={name:'Copied profile',id:'profile:iron',choices:[true,2]};
  const authored={...copy(source),name:'Authored guard',monsterSource:{reference:'archive:authored-guard',authoredId:'named-guard'},details:{id:'named-guard',hp:22,source_ref:'Archived evidence'}};
  const legacy={name:'Legacy guard',group:'Humanoids',source:guards,details:{id:'mon-authored-legacy',source_ref:'Authored attribution',hp:18}};
  const editor=boot(),section={key:'monsters',entries:[source,authored,legacy]};editor.apply(section);
  const rows=copy(editor.sourceCollection(section,guards).entries);
  assert.deepEqual(rows[0],{name:'Guard',group:'Humanoids',reference:'archive:guard',hp:'20',ac:'12',abilities:{str:'16',dex:'12'},actions:[{name:'Spear',description:'Digs in.',block_dc:'12'}],
    source_naming:{original_name:'Old guard'},source_template:{name:'Copied profile',id:'profile:iron',choices:[true,2]},material_options:source.details.material_options,material_selection:['material:iron','retired:option'],material_configuration:source.details.material_configuration});
  assert.deepEqual(rows[1],{name:'Authored guard',group:'Humanoids',reference:'archive:authored-guard',id:'named-guard',hp:22});
  assert.deepEqual(rows[2],{name:'Legacy guard',group:'Humanoids',id:'mon-authored-legacy',source_ref:'Authored attribution',hp:18});
});

test('compact imports use known immutable references for renames and reject missing archive records or family moves atomically',()=>{
  const source=compactCreature(),other={name:'Wolf',group:'Beasts',source:wolves,monsterSource:{reference:'archive:wolf'},details:{id:'mon-compiled-wolf',hp:'12'}};
  const editor=boot(),section={key:'monsters',entries:[source,other]};editor.apply(section);
  editor.importCollection({section:'monsters',entries:[{reference:'archive:guard',name:'Northern guard',group:'City watch',hp:31}]},section,guards);
  assert.equal(section.entries.length,2);assert.equal(section.entries[0].details.id,'mon-compiled-guard');assert.equal(editor.originalName(section.entries[0]),'Guard');
  assert.deepEqual(copy(editor.sourceCollection(section,guards).entries[0]),{name:'Northern guard',group:'City watch',reference:'archive:guard',hp:31,source_naming:{previous_names:['Guard']}});
  const before=copy(section.entries),backup=copy(editor.backup()),row=(reference,name='Another guard')=>({reference,name,group:'Humanoids',hp:20});
  assert.throws(()=>editor.importCollection({section:'monsters',entries:[row('archive:unknown')]},section,guards),/unknown.*reference|reference.*unknown/i);
  assert.throws(()=>editor.importCollection({section:'monsters',entries:[row('archive:wolf')]},section,guards),/another source/i);
  assert.throws(()=>editor.importCollection({section:'monsters',entries:[row('archive:guard'),row('archive:guard','Repeated guard')]},section,guards),/repeats/);
  assert.deepEqual(copy(section.entries),before);assert.deepEqual(copy(editor.backup()),backup);
});

test('new and duplicated compact creatures detach donor references and archive metadata without changing nested material identities',()=>{
  const source=compactCreature();source.details.material_options=[{id:'material:iron',name:'Iron',source_ref:'Option rule'}];source.details.material_selection=['material:iron'];
  const editor=boot(),section={key:'monsters',entries:[source]};editor.apply(section);
  for(const [name,duplicate]of [['Guard variant',true],['New guard',false]]){
    const draft=copy(section.entries[0]);draft.name=name;draft.details.reference='archive:guard';
    const added=editor.save(section,duplicate?section.entries[0]:null,draft,duplicate),raw=copy(editor.sourceCollection(section,guards).entries.find(row=>row.name===name));
    assert.equal(added.monsterSource,undefined);assert.equal(added.details.reference,undefined);assert.equal(raw.reference,undefined);assert.notEqual(added.details.id,'mon-compiled-guard');
    assert.equal(raw.source_ref,undefined);assert.equal(raw.original_5e,undefined);assert.equal(raw.ability_score_sources,undefined);
    assert.deepEqual(raw.material_options,[{id:'material:iron',name:'Iron',source_ref:'Option rule'}]);assert.deepEqual(raw.material_selection,['material:iron']);
  }
});

test('golem compact edits preserve every material ID selection and typed configuration through YAML and backup imports',()=>{
  const source=compactCreature();source.name=source.sourceRecord.name='Geochemical Golem';source.monsterSource.reference=source.sourceRecord.reference='archive:golem';source.details.id='mon-compiled-golem';
  const options=[{id:'material:iron',name:'Iron',aliases:['Old iron'],cost_gp:300,effects:{ac:2},effect:'Increase Armor Class by 2.'},{id:'material:crystal',name:'Crystal',cost_gp:400,effects:{meleeAttack:2},effect:'Improve melee attacks.'}],policy={maxChoices:4,minimumCostGp:1000,surcharges:[{count:3,gp:400},{count:4,gp:2000}]};
  Object.assign(source.sourceRecord,{material_options:copy(options),material_configuration:copy(policy),material_selection:['material:iron','retired:material']});
  Object.assign(source.details,{material_options:copy(options),material_configuration:copy(policy),material_selection:['material:iron','retired:material']});
  const editor=boot(new Map(),false,true),section={key:'monsters',entries:[source]};editor.apply(section);const draft=copy(section.entries[0]);draft.details.material_selection.push('material:crystal');editor.save(section,section.entries[0],draft);
  const expected={...source.sourceRecord,material_selection:['material:iron','material:crystal','retired:material']},raw=copy(editor.parseYaml(editor.stringifyYaml(editor.sourceCollection(section,guards))).entries[0]);
  assert.deepEqual(raw,expected);assert.deepEqual(copy(section.entries[0].details.material_options),options);
  const fresh=boot(new Map(),false,true),reloaded={key:'monsters',entries:[copy(source)]};fresh.apply(reloaded);fresh.importBackup(copy(editor.backup()),reloaded);fresh.importCollection({section:'monsters',entries:[raw]},reloaded,guards);
  assert.deepEqual(copy(fresh.sourceCollection(reloaded,guards).entries[0]),expected);assert.deepEqual(copy(reloaded.entries[0].details.material_configuration),policy);
});

test('readable YAML uses compact rows and mappings and literal prose without losing blank lines trailing newlines or escaped controls',()=>{
  const editor=boot(),long='A long rule description explains how the creature holds the gate and keeps all of its current rules together for the person editing the family file.';
  const options='Action; choose two different rays.\n\n* Freeze: DC 16 Dexterity save.\n* Ice: Snared for up to 1 minute.\n  Repeat the check before acting.\n\nThese rays cannot be Blocked.';
  const values=['',long,options,'First line\nSecond line','First line\n','First line\n\n','\n','\n\n','\n  Indented line\n\n','  First line\n    Second line\n  \n','\tIndented\n\tAgain','Only spaces follow\n   ','carriage\rreturn','NEL\u0085 separator','line\u2028 separator','paragraph\u2029 separator','nul\0 and bell\x07','DEL\x7f and C1\x9f'];
  for(const description of values){
    const value={section:'monsters',entries:[{name:'Guard',group:'Humanoids',abilities:{str:16,dex:12},description,traits:[{name:'Rule',description}],material_selection:['material:iron','retired:option'],number:1e21,empty:{}}]},yaml=editor.stringifyYaml(value);
    assert.deepEqual(copy(editor.parseYaml(yaml)),value,JSON.stringify(description));assert.deepEqual(copy(editor.parseYaml(yaml+'\n')),value,JSON.stringify(description)+' with final newline');
    assert.match(yaml,/  - name: Guard\n/);assert.match(yaml,/abilities: \{str: 16, dex: 12\}/);
    if(description===long)assert.match(yaml,/description: \|-\n/);
    if(/[\r\x7f-\x9f\u2028\u2029\0\x07]/.test(description))assert.doesNotMatch(yaml,/description: \|/);
    assert.doesNotMatch(yaml,/[\x7f-\x9f]/);
  }
  const unusual={'quoted: key':{'odd key':true},rows:[{'quoted: key':'value\n\n'}],primitiveRows:['one\ntwo',false,null,2],prose:long};
  assert.deepEqual(copy(editor.parseYaml(editor.stringifyYaml(unusual)+'\n')),unusual);
});

test('compact flow values preserve commas apostrophes whitespace and quoted keys',()=>{
  const editor=boot(),value={labels:['First, second',"Marty's guard",' leading ',"'quoted'",'true'],configuration:{languages:'Common, Draconic',owner:"Marty's guard"},'odd: key':{'odd, key':'yes: no',enabled:false}};
  assert.deepEqual(copy(editor.parseYaml(editor.stringifyYaml(value)+'\n')),value);
});

test('family YAML imports accept canonical indentless entry and action sequences',()=>{
  const editor=boot(),yaml='section: monsters\nentries:\n- name: Guard\n  group: Humanoids\n  reference: archive:guard\n  actions:\n  - name: Spear\n    description: |-\n      Holds the gate.\n';
  assert.deepEqual(copy(editor.parseYaml(yaml)),{section:'monsters',entries:[{name:'Guard',group:'Humanoids',reference:'archive:guard',actions:[{name:'Spear',description:'Holds the gate.'}]}]});
});

test('quoted scalar list notes containing colons stay text beside compact quoted mapping keys',()=>{
  const editor=boot(),value={notes:['Source review: its intended subject is unresolved.','Second source: rule remains unchanged.','Third source: its original rule is preserved.'],rows:[{'quoted: key':'Value'}]};
  assert.deepEqual(copy(editor.parseYaml(editor.stringifyYaml(value)+'\n')),value);
});

test('compact browser saves and imports preserve protected live source names and copying profiles',()=>{
  const source=compactCreature(),naming={original_name:'Rockplica duplicate',previous_names:['Stone guardian']},template={name:'Generic rock profile',id:'profile:rock',choices:[true,2]};
  Object.assign(source.details,{source_naming:copy(naming),source_template:copy(template)});Object.assign(source.sourceRecord,{source_naming:copy(naming),source_template:copy(template)});
  const editor=boot(),section={key:'monsters',entries:[source]};editor.apply(section);
  const draft=copy(section.entries[0]);draft.name='Stoneform Duplicate';delete draft.details.source_naming;draft.details.source_template='Replacement profile';editor.save(section,section.entries[0],draft);
  assert.deepEqual(copy(section.entries[0].details).source_naming,naming);assert.deepEqual(copy(section.entries[0].details).source_template,template);
  editor.importCollection({section:'monsters',entries:[{name:'Stoneform Duplicate',group:'Humanoids',reference:'archive:guard',hp:30}]},section,guards);
  const exported=copy(editor.sourceCollection(section,guards).entries[0]);
  assert.deepEqual(exported.source_naming,{original_name:'Rockplica duplicate',previous_names:['Stone guardian','Guard']});assert.deepEqual(exported.source_template,template);
});
