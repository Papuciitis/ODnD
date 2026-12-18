import test from 'node:test';
import assert from 'node:assert/strict';
import '../web/monster-views.js';
import {loadReferences} from '../tabletop/web/sources.mjs';
import {readFile} from 'node:fs/promises';

const views=globalThis.MonsterViews;
const testModule=()=>import('../tabletop/web/bestiary.mjs');
const sample=[
  {name:'River warden',source:'monsters/spirits.yaml',details:{id:'river',meta:'Large undead construct, neutral',cr:'1/2',encounter_theme:['Forests','Waters & shores','forests']}},
  {name:'Ash warden',source:'monsters/spirits.yaml',details:{type:'construct',size:'Small',cr:0,encounter_theme:'Forests'}},
  {name:'Hill wolf',details:{type:'beast',size:'Medium',cr:'10',encounter_theme:'Highlands'}},
  {name:'Frost giant',details:{type:'giant',size:'Huge',cr:'2'}},
  {name:'Warden',_monsterEditorKey:'my-custom-creature',details:{type:'Clockwork',size:'Tiny',encounter_theme:'My setting'}}
];

test('the tabletop can load the same classification code as the reader on demand',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../site/data/catalog-manifest.json',import.meta.url)));
  assert.match(manifest.tabletopMonsterViews || '',/^assets\/monster-views\.[a-z0-9]+\.js$/);
  assert.ok(!manifest.tabletopHelpers.includes(manifest.tabletopMonsterViews));
  assert.equal(typeof loadReferences,'function');
});

test('one catalog index supports mixed types, several themes, fallback metadata, custom entries and fractional challenge',async()=>{
  const {Bestiary}=await testModule();
  let classified=0;
  const book=new Bestiary(sample,{...views,metadata(entry){classified++;return views.metadata(entry);}});
  const find=(options,query='')=>book.find(options,query).map(row=>row.name);
  assert.deepEqual(find({type:'construct',theme:'Forests'}),['Ash warden','River warden']);
  assert.deepEqual(find({type:'undead',theme:'Waters & shores',size:'Large',cr:'1/2'}),['River warden']);
  assert.deepEqual(find({type:'beast',theme:'Forests'}),[]);
  assert.deepEqual(find({cr:'0'}),['Ash warden']);
  assert.deepEqual(find({cr:'unrated'}),['Warden']);
  assert.deepEqual(find({},'WARden   waters'),['River warden']);
  assert.deepEqual(find({family:'Spirits'},'ash'),['Ash warden']);
  assert.deepEqual(find({sort:'cr'}),['Ash warden','River warden','Frost giant','Hill wolf','Warden']);
  assert.deepEqual(find({sort:'strongest'}),['Hill wolf','Frost giant','River warden','Ash warden','Warden']);
  assert.equal(book.find({theme:'My setting'})[0].id,'my-custom-creature');
  assert.equal(book.options.theme.filter(([value])=>value==='Forests').length,1);
  assert.equal(classified,sample.length,'Classify each template only once');
});

test('custom sources retain named types, shared unknowns, keywords and equivalent CR spellings', async () => {
  const {Bestiary} = await testModule();
  const custom = [
    {name: 'Clockwork doll', details: {type: 'Clockwork', cr: '1/2', keywords: ['Gear', 'Tinkerer']}},
    {name: 'Tin soldier', details: {type: 'clockwork', cr: '0.5'}},
    {name: 'Mystery', details: {}}
  ];
  const book = new Bestiary(custom, views);
  assert.equal(book.options.type.filter(([id]) => id === 'clockwork').length, 1);
  assert.equal(book.options.cr.length, 2);
  assert.deepEqual(book.find({type: 'clockwork', cr: '0.5'}, 'tinkerer gear').map(row => row.name), ['Clockwork doll']);
  for (const [type] of book.options.type) {
    const expected = custom.filter(entry => views.matches(entry, {type}));
    assert.deepEqual(new Set(book.find({type}).map(row => row.entry)), new Set(expected), type);
  }
  assert.deepEqual(book.find({cr: 'invalid'}), []);
});

test('current filters agree with the reader for every live type and encounter theme',async()=>{
  const {Bestiary}=await testModule();
  const base=new URL('../site/',import.meta.url);
  const manifest=JSON.parse(await readFile(new URL('data/catalog-manifest.json',base)));
  const {entries}=JSON.parse(await readFile(new URL(manifest.sections.find(row=>row.key==='monsters').url,base)));
  const book=new Bestiary(entries,views);
  assert.equal(book.find({}).length,entries.length);
  for(const key of ['type','theme']){
    assert.ok(book.options[key].length>=8);
    for(const [value] of book.options[key]){
      const filter={[key]:value};
      const expected=entries.filter(entry=>views.matches(entry,filter));
      assert.deepEqual(new Set(book.find(filter).map(row=>row.entry)),new Set(expected),value);
    }
  }
});
