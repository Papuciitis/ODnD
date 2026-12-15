'use strict';
// These named rendering examples use the fixed source corpus, not the live rules.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const sections=require('./helpers/catalog.cjs')();
class Node{
 constructor(tag,className='',text=''){this.tag=tag;this.className=className;this.text=String(text??'');this.children=[];this.attributes={};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(k,v){this.attributes[k]=String(v);}
 getAttribute(k){return this.attributes[k]??null;}
 addEventListener(){}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 byClass(name){return this.children.flatMap(n=>[...(n.className.split(' ').includes(name)?[n]:[]),...n.byClass(name)]);}
 all(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.all(tag)]);}
}
test('all twenty-four researched ocular creatures render source limits and current spell links',()=>{
 const batch=sections.find(s=>s.key==='monsters').entries.filter(e=>e.details.source_addition_batch?.id==='2026-12-06-contents-creatures');
 assert.equal(batch.length,24);assert.equal(new Set(batch.map(e=>e.name)).size,24);
 const context=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/monster-views.js'),'utf8'),context);
 const spells=sections.find(s=>s.key==='spells').entries;
 for(const entry of batch){
  assert.equal(Number(entry.details.source_addition_batch.order),19);
  assert.equal(entry.sourceRecord.reference,entry.monsterSource.reference);
  assert.equal(entry.sourceRecord.name,entry.name);assert.equal(entry.sourceRecord.original_contents,undefined);
  assert.equal(entry.details.original_5e,undefined);
  const sheet=context.MonsterViews.statblock(entry,{el:(t,c,s)=>new Node(t,c,s),link:(t,p)=>{const a=new Node('a','',t);a.href='#'+new URLSearchParams(p);return a;}});
  const source=sheet.byClass('monster-source-notes')[0];assert(source,entry.name);
  assert.match(source.textContent,/authored/i);assert.match(source.textContent,/contents/i);
  assert.equal(sheet.byClass('monster-score-status').length,0);
  for(const a of sheet.all('a')){const p=new URLSearchParams(a.href.slice(1));if(p.get('section')==='spells')assert(spells.some(s=>s.name===p.get('entry')&&s.group===p.get('group')),a.href);}
 }
});
