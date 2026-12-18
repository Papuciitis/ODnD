import test from 'node:test';
import assert from 'node:assert/strict';
import createRenderDom from './helpers/render-dom.cjs';
import '../web/monster-views.js';
import {Compendium} from '../tabletop/web/compendium.mjs';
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
  dom(t);
  const calls = {reconcile: 0, derive: 0};
  let characters = Array.from({length: 40}, (_, i) => ({
    id: 'hero-' + i, name: 'Wizard ' + i,
    resources: {hp: {current: 27, max: 40}}, features: [], spells: [], inventory: []
  }));
  let view = {id: 'table', self: {id: 'dm', role: 'dm'}, scene: {tokens: []}};
  const scope = {server: 'local', generation: 1};
  const references = {
    catalog: [],
    rules: {
      reconcile(source) {
        calls.reconcile++;
        return {...source, name: 'Normalized ' + source.name};
      },
      derive(source) {
        calls.derive++;
        assert.match(source.name, /^Normalized /);
        return {armorClass: 17, attacks: [{name: 'Staff', bonus: 5, damage: '1d6'}]};
      }
    }
  };
  const catalog = monsters => ({monsters, references, views: globalThis.MonsterViews});
  const sources = {characters: () => characters, fieldGuide: async () => catalog([])};
  const placed = [], selected = [];
  const guide = new Compendium({
    getView: () => view, getScope: () => scope, sources,
    place: row => placed.push(row.id), selectToken: id => selected.push(id)
  });
  return {guide, calls, sources, scope, placed, selected, catalog,
    setCharacters: value => { characters = value; }, setView: value => { view = value; }};
}

test('collapsed compendium cards do no character calculations while opening and searching', async t => {
  const {guide, calls} = compendium(t);
  await guide.render(true);
  guide.kind.value = 'character';
  guide.kind.onchange();
  assert.equal(guide.list.childElementCount, 40);
  for (const query of ['W', 'Wiz', 'Wizard 1']) {
    guide.search.value = query;
    guide.search.oninput();
  }
  assert.deepEqual(calls, {reconcile: 0, derive: 0}, 'Collapsed search results need names, not derived character sheets.');
  const details = guide.list.all('details')[0];
  details.toggle(true);
  assert.deepEqual(calls, {reconcile: 1, derive: 1});
  assert.match(details.textContent, /HP 27 \/ 40 · AC 17/);
  assert.match(details.textContent, /Staff · \+5 · 1d6/);
  details.toggle(false);
  details.toggle(true);
  assert.deepEqual(calls, {reconcile: 1, derive: 1}, 'An unchanged open card retains its rendered reference.');
});

test('reopened compendium cards calculate fresh source values and never retain DM records for a player', async t => {
  const {guide, calls, setCharacters, setView, sources, selected, placed} = compendium(t);
  await guide.render(true);
  guide.list.all('details')[0].toggle(true);
  setCharacters([{id: 'hero-0', name: 'Edited Wizard', resources: {hp: {current: 9, max: 40}}}]);
  guide.render();
  const updated = guide.list.all('details')[0];
  updated.toggle(true);
  assert.match(updated.textContent, /HP 9 \/ 40/);
  assert.deepEqual(calls, {reconcile: 2, derive: 2});
  const oldPlace = guide.list.all('button')[0];
  setView({id: 'table', self: {id: 'player', role: 'player'}, scene: {tokens: [
    {id: 'own', name: 'Own summon', ownerId: 'player', kind: 'summon', sizeCategory: 'Small'},
    {id: 'other', name: 'Private rival', ownerId: 'another', kind: 'hero'}
  ]}});
  sources.characters = sources.fieldGuide = () => assert.fail('A player must never read local GM sources');
  guide.render();
  assert.doesNotMatch(guide.list.textContent, /Edited Wizard|Private rival/);
  assert.match(guide.list.textContent, /Own summon/);
  assert.ok(guide.kind.hidden && guide.filters.hidden);
  assert.equal(guide.book, null);
  assert.equal(guide.references, null);
  oldPlace.onclick();
  guide.list.all('button')[0].onclick();
  assert.deepEqual(placed, []);
  assert.deepEqual(selected, ['own']);
});

test('late loads, errors and detached cards cannot cross catalog invalidation or session boundaries', async t => {
  const {guide, sources, scope, catalog, placed, setCharacters} = compendium(t);
  setCharacters([]);
  const held = [];
  sources.fieldGuide = () => new Promise((resolve, reject) => held.push({resolve, reject}));
  const first = guide.render(true);
  guide.render();
  assert.equal(held.length, 1);
  guide.invalidate();
  const second = guide.render();
  scope.generation++;
  const third = guide.render();
  held[2].resolve(catalog([{name: 'New beast', details: {type: 'beast', encounter_theme: 'Woods'}}]));
  await third;
  const card = guide.list.all('article')[0];
  held[1].reject(new Error('Stale failure'));
  held[0].resolve(catalog([{name: 'Discarded monster', details: {encounter_theme: 'Secret'}}]));
  await Promise.all([first, second]);
  assert.equal(guide.list.all('article')[0], card);
  assert.match(guide.element.textContent, /New beast/);
  assert.doesNotMatch(guide.element.textContent, /Stale failure|Discarded monster|Secret/);
  guide.invalidate();
  card.all('button')[0].onclick();
  let canceled = false;
  card.events.dragstart({preventDefault() { canceled = true; }});
  assert.ok(canceled);
  assert.deepEqual(placed, []);
});

test('a GM can narrow the guide, browse another page, then clear without reading character stats', async t => {
  const {guide, sources, catalog, placed, calls} = compendium(t);
  const monsters = Array.from({length: 45}, (_, i) => ({
    name: 'Warden ' + i, _monsterEditorKey: 'key-' + i, source: 'monsters/spirits.yaml',
    details: {size: 'Medium', type: 'undead', cr: i % 2 ? '1/8' : '0', encounter_theme: 'Magic'}
  }));
  let loads = 0;
  sources.fieldGuide = async () => { loads++; return catalog(monsters); };
  await guide.render(true);
  assert.equal(guide.count.textContent, '85');
  assert.equal(guide.list.all('article').length, 40);
  guide.selects.type.value = 'undead';
  guide.selects.type.onchange();
  assert.equal(guide.count.textContent, '45');
  guide.list.all('button').at(-1).onclick();
  assert.equal(guide.list.all('article').length, 45);
  guide.selects.theme.value = 'Magic';
  guide.selects.theme.onchange();
  assert.equal(guide.list.all('article').length, 40);
  guide.selects.sort.value = 'strongest';
  guide.selects.sort.onchange();
  assert.equal(guide.list.byClass('compendium-cr')[0].textContent, 'CR1/8');
  guide.search.value = 'Warden 43 spirits';
  guide.search.oninput();
  assert.equal(guide.list.all('article').length, 1);
  guide.list.all('button')[0].onclick();
  assert.deepEqual(placed, ['key-43']);
  guide.kind.value = 'character';
  guide.kind.onchange();
  assert.ok(guide.filters.hidden);
  assert.equal(guide.count.textContent, '0');
  guide.element.all('button').find(button => button.id === 'compendium-clear').onclick();
  assert.equal(guide.count.textContent, '85');
  assert.equal(guide.search.value, '');
  assert.equal(guide.kind.value, 'all');
  assert.ok(Object.values(guide.selects).every(select => select.value === ''));
  assert.equal(loads, 1);
  assert.deepEqual(calls, {reconcile: 0, derive: 0});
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
