import test from 'node:test';
import assert from 'node:assert/strict';
import createRenderDom from './helpers/render-dom.cjs';
import {Slates} from '../tabletop/web/slates.mjs';
import {QuickSheet} from '../tabletop/web/quick-sheet.mjs';
import {LocalSources} from '../tabletop/web/sources.mjs';

function dom(t) {
  const original=globalThis.document,{Node}=createRenderDom();
  Object.defineProperty(Node.prototype,'childElementCount',{get(){return this.children.length;}});
  const node=tag=>Object.assign(new Node(tag),{dataset:{}});
  globalThis.document={createElement:node};
  t.after(()=>{globalThis.document=original;});
  return node;
}
function compendium(t) {
  const node=dom(t),calls={reconcile:0,derive:0};
  let characters=Array.from({length:40},(_,i)=>({id:'hero-'+i,name:'Wizard '+i,resources:{hp:{current:27,max:40}},features:[],spells:[],inventory:[]}));
  let view={id:'table',self:{id:'dm',role:'dm'},scene:{tokens:[]}};
  const slate=Object.assign(Object.create(Slates.prototype),{getView:()=>view,connected:true,limit:40,catalog:[],catalogVersion:1,
    tools:{sources:{characters:()=>characters}},references:{catalog:[],rules:{
      reconcile(source){calls.reconcile++;return {...source,name:'Normalized '+source.name};},
      derive(source){calls.derive++;assert.match(source.name,/^Normalized /);return {armorClass:17,attacks:[{name:'Staff',bonus:5,damage:'1d6'}]};}}},
    compendiumHint:node('p'),compendiumKind:{value:'character'},compendiumSearch:{value:''},compendiumStatus:node('p'),compendiumList:node('div')});
  return {slate,calls,setCharacters:value=>{characters=value;},setView:value=>{view=value;}};
}

test('collapsed compendium cards do no character calculations while opening and searching',t=>{
  const {slate,calls}=compendium(t);
  slate.renderCompendium();assert.equal(slate.compendiumList.childElementCount,40);
  for(const query of ['W','Wiz','Wizard 1']){slate.compendiumSearch.value=query;slate.renderCompendium();}
  assert.deepEqual(calls,{reconcile:0,derive:0},'Collapsed search results need names, not derived character sheets.');
  const details=slate.compendiumList.all('details')[0];details.toggle(true);
  assert.deepEqual(calls,{reconcile:1,derive:1});
  assert.match(details.textContent,/HP 27 \/ 40 · AC 17/);assert.match(details.textContent,/Staff · \+5 · 1d6/);
  details.toggle(false);details.toggle(true);assert.deepEqual(calls,{reconcile:1,derive:1},'An unchanged open card retains its rendered reference.');
});

test('reopened compendium cards calculate fresh source values and never retain DM records for a player',t=>{
  const {slate,calls,setCharacters,setView}=compendium(t);slate.renderCompendium();
  slate.compendiumList.all('details')[0].toggle(true);
  setCharacters([{id:'hero-0',name:'Edited Wizard',resources:{hp:{current:9,max:40}}}]);slate.renderCompendium();
  const updated=slate.compendiumList.all('details')[0];updated.toggle(true);
  assert.match(updated.textContent,/HP 9 \/ 40/);assert.deepEqual(calls,{reconcile:2,derive:2});
  setView({id:'table',self:{id:'player',role:'player'},scene:{tokens:[{id:'own',name:'Own summon',ownerId:'player',kind:'summon',sizeCategory:'Small'}]}});
  slate.renderCompendium();assert.doesNotMatch(slate.compendiumList.textContent,/Edited Wizard/);assert.match(slate.compendiumList.textContent,/Own summon/);
});

test('health-only quick-sheet refreshes preserve the ability and attack DOM while updating readings',t=>{
  dom(t);const sheet=new QuickSheet({onLink(){},onEdit(){},getLink:()=>null});
  const token={id:'hero',name:'Wizard',canViewStats:true,canEditStats:true,hp:27,maxHp:40,resources:{armorClass:{current:17},block:{current:4}},
    statblock:{type:'character',abilities:{int:18},attacks:[{name:'Staff',bonus:5,damage:'1d6'}],rules:'Arcane study: Choose a spell.\n\nWard: Resist an attack.',notes:'Keep my notes'},conditionState:{flags:{},speed:30}};
  sheet.render(token,true);const rule=sheet.ruleList.children[0],attack=sheet.attackList.children[0],ability=sheet.abilities.children[0];
  sheet.render({...token,hp:9,resources:{...token.resources,block:{current:2}}},true);
  assert.match(sheet.stats.textContent,/HP9 \/ 40/);assert.match(sheet.stats.textContent,/Block2/);
  assert.equal(sheet.ruleList.children[0],rule,'Editing HP must preserve expanded rules and selection.');
  assert.equal(sheet.attackList.children[0],attack);assert.equal(sheet.abilities.children[0],ability);
  sheet.render({...token,statblock:{...token.statblock,rules:'New rule: Fresh content.'}},true);assert.match(sheet.ruleList.textContent,/Fresh content/);
  const empty={...token,statblock:{...token.statblock,rules:'',notes:''}};sheet.render(empty,true);sheet.render({...empty,hp:8},true);
  assert.equal(sheet.searchLabel.hidden,true);assert.equal(sheet.notes.hidden,true);
  sheet.render({...token,canViewStats:false,hp:null,statblock:null},true);assert.equal(sheet.ruleList.children.length,0);assert.equal(sheet.attackList.children.length,0);
});

test('condition observation reads the links map once per scene and still notices revisions and permission loss',t=>{
  const previous=globalThis.localStorage;let reads=0,pulls=0;
  const view={id:'table',self:{id:'dm'},scene:{tokens:Array.from({length:100},(_,i)=>({id:'token-'+i,canEditStats:i!==99,conditionsRevision:0,resourceRevision:0}))}};
  const sources=Object.assign(Object.create(LocalSources.prototype),{getView:()=>view,getServer:()=>'server',pull(){pulls++;}});
  const links={'server|table|dm|token-1':{kind:'character'},'server|table|dm|token-99':{kind:'character'}};
  globalThis.localStorage={getItem(){reads++;return JSON.stringify(links);}};t.after(()=>{globalThis.localStorage=previous;});
  sources.observeConditions();assert.equal(reads,1);assert.equal(pulls,1);
  sources.observeConditions();assert.equal(reads,2);assert.equal(pulls,1);
  view.scene.tokens[1].resourceRevision++;sources.observeConditions();assert.equal(pulls,2);
  view.scene.tokens[1].canEditStats=false;sources.observeConditions();assert.equal(pulls,2,'A private token must not start a source pull.');
});

test('an unlinked scene checks the links map once before skipping its source pull',async t=>{
  const previous=globalThis.localStorage;let reads=0;
  globalThis.localStorage={getItem(){reads++;return '{}';}};t.after(()=>{globalThis.localStorage=previous;});
  const view={id:'table',self:{id:'dm'},scene:{tokens:Array.from({length:100},(_,i)=>({id:'token-'+i,canEditStats:true}))}};
  const sources=Object.assign(Object.create(LocalSources.prototype),{getView:()=>view,getServer:()=>'server'});
  await sources.doPull();assert.equal(reads,1,'An unrelated focus should not parse the same links map for every token.');
});
