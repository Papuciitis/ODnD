'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os');
const assets=require('./helpers/compiled-assets.cjs'),catalog=require('./helpers/catalog.cjs'),vm=require('./helpers/context.cjs');
const plain=value=>JSON.parse(JSON.stringify(value));

test('fixture catalog, metadata and VM configuration come from the same compiled source bundle',()=>{
  const bundle=assets.fixture(),context=vm.createContext({});
  assert.deepEqual(catalog(),bundle.catalog);
  assert.deepEqual(plain(context.DND_RULES_CONFIG),bundle.configuration);
  const entries=new Set(bundle.catalog.flatMap(section=>section.entries.map(entry=>entry.entryId)));
  for(const owner of [...bundle.metadata.classes,...bundle.metadata.races,...bundle.metadata.archetypes]){
    assert.ok(entries.has(owner.entryId),owner.name+' must have a matching fixture catalog entry');
  }
});

test('separate fixture loads keep test mutations local',()=>{
  const first=assets.fixture(),second=assets.fixture();
  const original=second.catalog[0].entries.length;
  first.catalog[0].entries.length=0;
  first.metadata.classes.length=0;
  first.configuration.levels.defaultMaximum=999;
  assert.equal(second.catalog[0].entries.length,original);
  assert.ok(second.metadata.classes.length);
  assert.notEqual(second.configuration.levels.defaultMaximum,999);
});

test('the live output override cannot redirect fixture catalogs or fixture VM configuration',()=>{
  const previous=process.env.VARA_MONSTER_TEST_OUTPUT;
  process.env.VARA_MONSTER_TEST_OUTPUT=path.join(os.tmpdir(),'vara-no-test-build-'+require('node:crypto').randomUUID());
  try{
    assert.deepEqual(catalog(),assets.fixture().catalog);
    assert.deepEqual(plain(vm.createContext({}).DND_RULES_CONFIG),assets.fixture().configuration);
    assert.throws(()=>assets.live(),{code:'ENOENT'});
  }finally{
    if(previous===undefined)delete process.env.VARA_MONSTER_TEST_OUTPUT;
    else process.env.VARA_MONSTER_TEST_OUTPUT=previous;
  }
});
