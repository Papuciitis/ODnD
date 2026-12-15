'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const catalog=require('./helpers/catalog.cjs');
class Node{
 constructor(tag,className='',text=''){this.tag=tag;this.className=className;this.text=String(text??'');this.children=[];this.attributes={};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(key,value){this.attributes[key]=String(value);}
 getAttribute(key){return this.attributes[key]??null;}
 addEventListener(){}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 all(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.all(tag)]);}
 byClass(name){return this.children.flatMap(n=>[...(n.className.split(' ').includes(name)?[n]:[]),...n.byClass(name)]);}
}
test('Cursecaster uses existing compendium spells and exposes shared casting costs',()=>{
 const sections=catalog(),entry=sections.find(s=>s.key==='monsters').entries.find(e=>e.name==='Mistfolk Cursecaster');assert(entry);
 const context=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/monster-views.js'),'utf8'),context);
 const helpers={el:(t,c,s)=>new Node(t,c,s),link(text,params,className){const n=new Node('a',className,text);n.href='#'+new URLSearchParams(params);return n;}};
 const sheet=context.MonsterViews.statblock(entry,helpers),casting=sheet.byClass('monster-stat-spellcasting')[0];
 assert.match(casting.textContent,/one shared slot/);assert.match(casting.textContent,/long rest \(1 week\)/);assert.match(casting.textContent,/Concentration also ends/);
 assert.equal(entry.details.spell_references.length,17);
 assert.deepEqual(entry.details.actions.map(a=>a.name),['Staff']);
 assert.equal(entry.details.reactions,undefined);
 const spells=sections.find(s=>s.key==='spells').entries;
 for(const a of sheet.all('a')){const p=new URLSearchParams(a.href.slice(1));if(p.get('section')==='spells')assert(spells.some(s=>s.name===p.get('entry')&&s.group===p.get('group')),a.href);}
});

test('the ten named source proposals render their class and type as drafts awaiting V.',()=>{
 const sections=catalog(),reviews=sections.find(s=>s.key==='geomancy-review').entries.filter(e=>e.details.review_kind==='source-spell');
 const names=['Ghostly Grasp','Thunder Pulse','Crippling Hex','Searing Retort','Heat Clamp','Private Phantasm','Lightning Line','Withering Gaze','Revealing Glow','Fey Glamour'];
 assert.deepEqual(reviews.map(e=>e.name).sort(),names.sort());
 const context=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/geomancy-review.js'),'utf8'),context);
 for(const entry of reviews){
  const host=new Node('div'),draft=entry.details.review_conversion;
  context.GeomancyReview.renderEntry(entry,host,{el:(t,c,s)=>new Node(t,c,s),link:t=>new Node('a','',t),renderOriginal:()=>{}});
  assert.match(host.textContent,/Proposed conversion · awaiting V\./);
  assert(host.textContent.includes(entry.name));assert.equal(draft.name,entry.name);
  assert(host.textContent.includes(draft.magic_class));assert(host.textContent.includes(draft.design_notes));
  assert.match(draft.design_notes,/Proposed type:/);
  for(const key of ['review','review_author_verdict','review_author_response','review_conversion_verdict'])assert.equal(entry.details[key],undefined);
  assert(!sections.find(s=>s.key==='spells').entries.some(s=>s.name===entry.name));
 }
});
