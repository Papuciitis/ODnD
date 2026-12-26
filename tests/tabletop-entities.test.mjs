import test from 'node:test';
import assert from 'node:assert/strict';
import createRenderDom from './helpers/render-dom.cjs';
import '../web/monster-views.js';
import {Compendium} from '../tabletop/web/compendium.mjs';
import {Slates} from '../tabletop/web/slates.mjs';
import {RoomService,MemoryStore} from '../tabletop/server/room-service.mjs';

const base={name:'Wax Guard',group:'Soldiers',details:{id:'guard/5&copy',type:'humanoid',size:'Small',hp:12,ac:10}};
const entity=(name='Copper Sentinel',revision=1,hp=34)=>({
  id:'entity-a',revision,name,baseId:'private-origin',entry:{name,group:'Living statues',details:{
    hp,ac:13,type:'construct',size:'Large',cr:'3',speed:'35 ft.',abilities:{str:18},
    senses:'darkvision 60 ft.',actions:[{name:'Slash',description:'Deals damage.'}]
  }}
});
async function fixture(t,rows=[entity()]){
  const original=globalThis.document,oldPrompt=globalThis.prompt,{Node}=createRenderDom();
  Object.defineProperty(Node.prototype,'childElementCount',{get(){return this.children.length;}});
  globalThis.document={createElement:tag=>Object.assign(new Node(tag),{dataset:{}})};
  t.after(()=>{globalThis.document=original;globalThis.prompt=oldPrompt;});
  const service=new RoomService(new MemoryStore());
  const gm=await service.create('0123456789abcdef','Party','GM');
  const player=await service.join('a'.repeat(64),'Scout');
  let view=await service.view(gm.key),pending;
  const actions=[],notices=[],selected=[];
  // Synthetic results at the separate reader's storage boundary. The combat
  // entry has an infusion applied, in contrast to its raw saved template.
  const entities={
    storageKey:'local-entities',list:()=>structuredClone(rows),
    tableEntry:row=>({...row.entry,details:{...row.entry.details,ac:16,traits:[{name:'Iron',description:'+3 AC'}]}})
  };
  const sources={characters:()=>[],fieldGuide:async()=>({references:{},monsters:[base],views:globalThis.MonsterViews,entities})};
  const getView=()=>view,selectToken=id=>selected.push(id);
  const slate=Object.assign(Object.create(Slates.prototype),{
    getView,selectToken,tools:{sources,render(){}},connected:true,board:{width:800,height:600,camera:{x:0,y:0,z:1}},
    command:async action=>{actions.push(action);view=await service.command(gm.key,action);return view;},
    notify:message=>notices.push(message)
  });
  const guide=slate.compendium=new Compendium({getView,getScope:()=>({generation:1,server:'local'}),sources,
    selectToken,place:row=>{pending=slate.place(row);}});
  await guide.render(true);
  function filter(kind){guide.kind.value=kind;guide.kind.onchange();}
  const card=()=>guide.list.all('article').find(c=>c.dataset.sourceKind==='entity');
  const drag=()=>{
    let raw;
    card().events.dragstart({dataTransfer:{setData:(kind,value)=>{raw=value;}}});
    return JSON.parse(raw);
  };
  return {guide,slate,service,gm,player,entities,filter,card,drag,actions,notices,selected,
    click:()=>{card().all('button')[0].onclick();return pending;},
    change:data=>{rows=data;},switchView:next=>{view=next;},get view(){return view;}};
}

test('GM can start with an empty library or a particular published creature',async t=>{
  const {guide,filter}=await fixture(t,[]);
  const builder=guide.element.all('a').find(a=>a.textContent==='Entity Builder');
  assert.equal(builder?.href,'../index.html#section=monsters&view=entities');
  assert.equal(builder.target,'_blank');assert.match(builder.rel,/noopener/);
  guide.list.all('details')[0].toggle(true);
  assert.equal(guide.list.all('a')[0].href,'../index.html#section=monsters&view=entities&base=id%3Aguard%2F5%26copy');
  filter('entity');assert.equal(guide.count.textContent,'0');
  assert.match(guide.list.textContent,/browser/i);assert.equal(builder.hidden,false);
});

test('saved entities share the field guide filters and preview adjusted combat values',async t=>{
  const {guide,filter,card}=await fixture(t);
  assert.equal(guide.count.textContent,'2');
  filter('monster');assert.match(guide.list.textContent,/Wax Guard/);assert.doesNotMatch(guide.list.textContent,/Sentinel/);
  filter('entity');assert.equal(guide.count.textContent,'1');assert.doesNotMatch(guide.list.textContent,/Wax Guard/);
  guide.search.value='copper statues';guide.search.oninput();
  assert.ok(card());guide.selects.type.value='humanoid';guide.selects.type.onchange();assert.equal(guide.count.textContent,'0');
  guide.selects.type.value='construct';guide.selects.type.onchange();assert.ok(card());
  card().all('details')[0].toggle(true);
  assert.match(card().textContent,/HP 34 \/ 34 · AC 16/);assert.match(card().textContent,/Iron: \+3 AC/);
  assert.equal(card().all('a')[0].href,'../index.html#section=monsters&view=entities&entity=entity-a');
});

test('entity click and drag place independent combat copies without a live local link or builder metadata',async t=>{
  const f=await fixture(t);
  assert.ok(f.card());
  await f.click();const payload=f.drag();
  assert.doesNotMatch(JSON.stringify(payload),/Copper|private-origin|Slash/);
  await f.slate.place(payload,{x:296,y:512});
  assert.equal(f.selected.length,2);assert.notEqual(f.selected[0],f.selected[1]);
  const [a,b]=f.selected.map(id=>f.view.scene.tokens.find(token=>token.id===id));
  assert.deepEqual([a.kind,a.size,a.hp,a.speed,a.resources.armorClass.current,a.statblock.abilities.str],['monster',2,34,35,16,18]);
  assert.match(a.statblock.rules,/Slash: Deals damage/);
  assert.equal(a.spatialProfile.automaticSenses[0].range.feet,60);
  assert.deepEqual([b.x,b.y],[275,525]);
  assert.doesNotMatch(JSON.stringify(f.actions),/entity-a|private-origin|material_options|builder_recipe/);
  assert.equal(a.statblock.sourceId,'');assert.ok(f.notices.every(message=>/placed/i.test(message)&&!/linked/.test(message)));
  f.change([]);
  await f.service.command(f.gm.key,{type:'token.stats',id:a.id,hp:3});
  const saved=await f.service.exportCampaign(f.gm.key);
  assert.deepEqual(f.selected.map(id=>saved.scene.tokens.find(token=>token.id===id).hp),[3,34]);
});

test('entity placement requests unresolved encounter HP, respects cancellation and keeps the formula',async t=>{
  const f=await fixture(t,[entity('Brass Sentinel',1,'Your level + 8')]);
  assert.ok(f.card());
  globalThis.prompt=()=>null;await f.click();assert.equal(f.actions.length,0);
  globalThis.prompt=()=>'17';await f.click();assert.equal(f.actions[0].token.maxHp,17);
  assert.equal(f.entities.list()[0].entry.details.hp,'Your level + 8');
});

test('returning from the builder refreshes the list and invalidates outdated cards and drags',async t=>{
  const f=await fixture(t);
  assert.ok(f.card());
  const old=f.card(),payload=f.drag();
  f.change([entity('Revised Sentinel',2,51)]);
  f.guide.activate(true);
  assert.match(f.guide.list.textContent,/Revised Sentinel/);
  old.all('button')[0].onclick();await f.slate.place(payload,{x:10,y:15});
  assert.equal(f.actions.length,0);
  await f.click();assert.equal(f.actions[0].token.maxHp,51);
  f.change([]);await f.click();
  assert.equal(f.actions.length,1,'A missed storage event must not place a deleted template');
  f.guide.activate(true);assert.equal(f.card(),undefined);
});

test('switching GM maps or joining as a player retires GM handles and hides the private shelf',async t=>{
  const f=await fixture(t);
  assert.ok(f.card());
  const payload=f.drag();
  f.view.mapBook.activeId='other-map';
  await f.slate.place(payload,{x:20,y:10});assert.equal(f.actions.length,0);
  f.switchView(f.player);
  f.entities.list=()=>assert.fail('Private library read by player');
  f.guide.render(true);
  assert.equal(f.guide.kind.hidden,true);assert.ok(f.guide.element.all('a').every(a=>a.hidden));
  assert.doesNotMatch(f.guide.list.textContent,/Copper|Wax Guard/);assert.equal(f.guide.book,null);
  await f.slate.place({kind:'entity',id:'entity-a'},{x:20,y:10});
  assert.equal(f.actions.length,0);
});

test('source selection refreshes missed updates while search and room updates reuse the open entity card',async t=>{
  const f=await fixture(t);
  f.change([entity('Bronze Captain',2)]);
  const list=f.entities.list;
  let reads=0;
  f.entities.list=()=>{reads++;return list();};
  f.filter('entity');
  assert.match(f.guide.list.textContent,/Bronze Captain/);
  f.guide.search.value='bronze';f.guide.search.oninput();
  const card=f.card();card.all('details')[0].toggle(true);
  f.switchView(await f.service.command(f.gm.key,{type:'chat.send',text:'Roll initiative'}));
  f.guide.render(true);
  assert.equal(reads,1);
  f.guide.activate(true);
  assert.equal(f.card(),card);assert.equal(card.all('details')[0].open,true);
});

test('unreadable saved entities do not take down published templates and recover on return',async t=>{
  const f=await fixture(t);
  const list=f.entities.list;
  f.entities.list=()=>{throw new Error('Entity storage unavailable.');};
  f.guide.activate(true);
  f.filter('entity');assert.match(f.guide.list.textContent,/Entity storage unavailable/);
  f.filter('monster');assert.match(f.guide.list.textContent,/Wax Guard/);
  f.entities.list=list;
  f.guide.activate(true);f.filter('entity');assert.ok(f.card());
});

test('a simple entity without actions does not imply a linked character sheet',async t=>{
  const f=await fixture(t,[]);
  const npc=entity('Sentinel',1);delete npc.entry.details.actions;
  f.entities.tableEntry=row=>row.entry;
  f.change([npc]);f.filter('entity');
  f.card().all('details')[0].toggle(true);
  assert.match(f.card().textContent,/Edit entity/);
  assert.doesNotMatch(f.card().textContent,/linked sheet/i);
});
