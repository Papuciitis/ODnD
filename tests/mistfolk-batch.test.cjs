'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const catalog=require('./helpers/catalog.cjs');
class Node{
 constructor(tag,className='',text=''){this.tag=tag;this.className=className;this.text=String(text??'');this.children=[];this.attributes={};}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(key,value){this.attributes[key]=String(value);}
 addEventListener(){}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 all(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.all(tag)]);}
 byClass(name){return this.children.flatMap(n=>[...(n.className.split(' ').includes(name)?[n]:[]),...n.byClass(name)]);}
}
test('Mistfolk exposes shared casting costs and all local powers with valid spell routes',()=>{
 const sections=catalog(),entry=sections.find(s=>s.key==='monsters').entries.find(e=>e.name==='Mistfolk Cursecaster');assert(entry);
 const context=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/monster-views.js'),'utf8'),context);
 const helpers={el:(t,c,s)=>new Node(t,c,s),link(text,params,className){const n=new Node('a',className,text);n.href='#'+new URLSearchParams(params);return n;}};
 const sheet=context.MonsterViews.statblock(entry,helpers),casting=sheet.byClass('monster-stat-spellcasting')[0];
 assert.match(casting.textContent,/one shared slot/);assert.match(casting.textContent,/long rest \(1 week\)/);assert.match(casting.textContent,/Concentration also ends/);
 const actions=sheet.byClass('monster-stat-actions')[0].textContent,reactions=sheet.byClass('monster-stat-reactions')[0]?.textContent||'';
 for(const name of ['Ghostly Grasp','Thunder Pulse','Crippling Hex','Heat Clamp','Private Phantasm','Lightning Line','Withering Gaze'])assert(actions.includes(name),name+' missing from actions');
 assert.match(reactions,/Searing Retort/);assert.match(reactions,/Minimum slot 1/);
 const spells=sections.find(s=>s.key==='spells').entries;
 for(const a of sheet.all('a')){const p=new URLSearchParams(a.href.slice(1));if(p.get('section')==='spells')assert(spells.some(s=>s.name===p.get('entry')&&s.group===p.get('group')),a.href);}
});
