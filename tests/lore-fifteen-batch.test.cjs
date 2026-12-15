'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const sections=require('./helpers/catalog.cjs')();
const names=['Purple Skullback Spider','Great Pox Rat','Primeval Storm Ogre','Elder Furnace Bull','Pale Polar Sea Wyrm','Black Trench Sea Wyrm','Foul-Gas Barking Toad','War-Bound Toad Behemoth','Undead-Quelling Crystal Breather','Sentient Toll Bridge','Lure-Stump Ambusher','Bedsheet Phantom','Armor-Eating Tree Bear','Bedsheet Ghoul','Famine Spirit'];
class Node{
 constructor(tag,className='',text=''){this.tag=tag;this.className=className;this.text=String(text??'');this.children=[];this.attributes={};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(k,v){this.attributes[k]=String(v);}
 getAttribute(k){return this.attributes[k]??null;}
 addEventListener(){}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 byClass(name){return this.children.flatMap(n=>[...(n.className.split(' ').includes(name)?[n]:[]),...n.byClass(name)]);}
}
test('all fifteen lore adaptations render with honest authored-source panels and compact export seeds',()=>{
 const monsters=sections.find(s=>s.key==='monsters').entries;
 const batch=monsters.filter(e=>e.details.source_addition_batch?.id==='2026-12-06-lore-fifteen');
 assert.deepEqual(batch.map(e=>e.name).sort(),[...names].sort());
 const context=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/monster-views.js'),'utf8'),context);
 for(const entry of batch){
  assert.equal(Number(entry.details.source_addition_batch.order),18);
  assert.equal(entry.sourceRecord.reference,entry.monsterSource.reference);
  assert.equal(entry.sourceRecord.name,entry.name);assert.equal(entry.sourceRecord.original_lore,undefined);
  assert.equal(entry.details.original_5e,undefined);
  const sheet=context.MonsterViews.statblock(entry,{el:(t,c,s)=>new Node(t,c,s),link:t=>new Node('a','',t)});
  const source=sheet.byClass('monster-source-notes')[0];assert(source,entry.name);
  assert.match(source.textContent,/authored/i);assert.match(source.textContent,/https:\/\//);
  assert.equal(sheet.byClass('monster-score-status').length,0);
 }
});
