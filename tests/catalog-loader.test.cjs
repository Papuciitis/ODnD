'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = () => fs.readFileSync(path.join(__dirname, '../web/catalog-loader.js'), 'utf8');
function boot(failFirst = false) {
  const requests = [];
  const sections = [{key:'classes',title:'Classes',count:1,url:'data/classes.hash.json'}, {key:'monsters',title:'Monsters',count:1,url:'data/monsters.hash.json'}];
  const data = {'data/catalog-manifest.json':{version:'catalog-test',sections,builder:'data/builder.hash.json'},
    'data/classes.hash.json':{key:'classes',title:'Classes',entries:[{name:'Fighter'}]},
    'data/monsters.hash.json':{key:'monsters',title:'Monsters',entries:[{name:'Imp'}],spellEffectLists:[{name:'Lamp',group:'Arcane spells',effects:['Glow']}]},
    'data/builder.hash.json':{classes:[{name:'Fighter'}]}};
  let failed = false;
  const context = vm.createContext({location:{protocol:'https:'}, fetch:async url => {
    requests.push(url);
    if (failFirst && !failed && url.includes('classes.hash')) {failed=true;return {ok:false,status:503};}
    return {ok:true,json:async()=>JSON.parse(JSON.stringify(data[url]))};
  }});
  vm.runInContext(source(), context);
  return {loader:context.DndCatalog,context,requests};
}

function changingSite(environment={}) {
  const old={version:'old',clientVersion:'client-a',builder:'data/builder.old.json',sections:[
    {key:'classes',title:'Classes',count:1,url:'data/classes.old.json'},
    {key:'geomancy-review',title:'Pending spell reviews',count:1,url:'data/reviews.old.json'}]};
  const next=structuredClone(old);next.version='new';next.sections[1]={...next.sections[1],count:2,url:'data/reviews.new.json'};
  const responses={
    'data/catalog-manifest.json':old,
    'data/classes.old.json':{key:'classes',entries:[{name:'Fighter'}]},
    'data/reviews.old.json':404,
    'data/reviews.new.json':{key:'geomancy-review',entries:[{name:'Golem'},{name:'Bloomguard'}]},
    'data/builder.old.json':{classes:[{name:'Fighter'}]},
    'data/builder.new.json':{classes:[{name:'Updated fighter'}]}
  };
  const requests=[];
  const context=vm.createContext({location:{protocol:'https:'},...environment,fetch:async(url,options)=>{
    requests.push({url,options});let value=responses[url];if(typeof value==='function')value=await value();
    if(value instanceof Error)throw value;
    if(typeof value==='number')return {ok:false,status:value};
    return {ok:true,json:async()=>structuredClone(value)};
  }});
  vm.runInContext(source(),context);
  return {context,loader:context.DndCatalog,requests,responses,old,next,deploy(){responses['data/catalog-manifest.json']=next;}};
}
const count=(site,url)=>site.requests.filter(request=>request.url===url).length;

test('hosted review sections retain spreadsheet coverage alongside their entries', async () => {
  const h = changingSite();
  h.responses['data/reviews.old.json'] = {key: 'geomancy-review', entries: [{name: 'Paper light'}],
    spreadsheet_review: {named: 2, matched: 1, unmatched: 1, rows: [{row: 2, name: 'Paper light'}]}};
  const sections = await h.loader.ready, entries = sections[1].entries;
  const review = await h.loader.loadSection('geomancy-review');
  assert.equal(review.entries, entries);
  assert.ok(review.spreadsheet_review, 'Hosted review data must retain its row coverage metadata');
  assert.deepEqual(JSON.parse(JSON.stringify(review.spreadsheet_review)), h.responses['data/reviews.old.json'].spreadsheet_review);
});

test('initial manifests must match the browser client before any rules are published',async()=>{
  for(const actual of ['client-a','client-b',undefined]){
    const h=changingSite({DND_CLIENT_VERSION:'client-a'});h.old.clientVersion=actual;
    if(actual==='client-a'){await h.loader.ready;assert.equal(h.loader.version,'old');}
    else{
      await assert.rejects(h.loader.ready,error=>error.code==='RULES_UPDATED');
      assert.equal(h.context.DND_CATALOG,undefined);assert.equal(h.loader.version,'');
      assert.equal(h.loader.updateAvailable.requiresReload,true);assert.equal(h.requests.length,1);
    }
  }
});

test('a stale unloaded review URL refreshes the manifest once and adopts its current count',async()=>{
  const h=changingSite(),sections=await h.loader.ready,classes=await h.loader.loadSection('classes'),reviews=sections[1],entries=reviews.entries;
  classes.entries.push({name:'Local saved edit'});h.deploy();
  const result=await h.loader.loadSection('geomancy-review');
  assert.equal(result,reviews);assert.equal(result.entries,entries);assert.equal(result.count,2);assert.equal(result.entries.length,2);
  assert.equal(classes.entries[1].name,'Local saved edit');assert.equal(h.loader.version,'new');
  assert.equal(count(h,'data/catalog-manifest.json'),2);assert.equal(count(h,'data/reviews.new.json'),1);
  assert.equal(h.requests.filter(row=>row.url==='data/catalog-manifest.json').at(-1).options.cache,'no-store');
});

test('distinct missing sections share the same fresh manifest request',async()=>{
  const h=changingSite();await h.loader.ready;h.responses['data/classes.old.json']=404;
  h.next.sections[0].url='data/classes.new.json';h.responses['data/classes.new.json']={key:'classes',entries:[{name:'Current fighter'}]};h.deploy();
  const [classes,reviews]=await Promise.all([h.loader.loadSection('classes'),h.loader.loadSection('geomancy-review')]);
  assert.equal(classes.entries[0].name,'Current fighter');assert.equal(reviews.entries.length,2);assert.equal(count(h,'data/catalog-manifest.json'),2);
});

test('an initially empty section is pinned as loaded and cannot change silently',async()=>{
  const h=changingSite();h.old.sections[0].count=0;await h.loader.ready;
  assert.equal(h.loader.isLoaded('classes'),true);assert.equal((await h.loader.loadSection('classes')).entries.length,0);
  h.next.sections[0].url='data/classes.new.json';h.deploy();
  await assert.rejects(h.loader.loadSection('geomancy-review'),error=>error.code==='RULES_UPDATED');assert.equal(count(h,'data/classes.old.json'),0);
});

test('manifest summaries cannot inject entries over loaded catalog data',async()=>{
  const h=changingSite();await h.loader.ready;const classes=await h.loader.loadSection('classes'),entries=classes.entries;
  h.next.sections[0].entries=[{name:'Forged summary data'}];h.deploy();await h.loader.loadSection('geomancy-review');
  assert.equal(classes.entries,entries);assert.equal(classes.entries[0].name,'Fighter');
});

test('returning to a visible tab checks at most once per minute and never reloads automatically',async()=>{
  let now=0,visible;const document={hidden:false,addEventListener(name,listener){if(name==='visibilitychange')visible=listener;}};
  const h=changingSite({document,Date:{now:()=>now}});await h.loader.ready;const notices=[];h.loader.onUpdate(info=>notices.push(info));h.deploy();
  visible();assert.equal(count(h,'data/catalog-manifest.json'),1);
  now=60001;visible();await new Promise(resolve=>setImmediate(resolve));assert.equal(notices.length,1);assert.equal(h.loader.version,'old');
  visible();assert.equal(count(h,'data/catalog-manifest.json'),2);
  now=120002;document.hidden=true;visible();assert.equal(count(h,'data/catalog-manifest.json'),2);
});

test('concurrent stale requests share a refresh and discard an older successful in-flight response',async()=>{
  const h=changingSite();await h.loader.ready;let release;
  h.responses['data/classes.old.json']=()=>new Promise(resolve=>{release=resolve;});
  h.next.sections[0].url='data/classes.new.json';h.responses['data/classes.new.json']={key:'classes',entries:[{name:'New fighter'}]};h.deploy();
  const pending=h.loader.loadSection('classes');
  await Promise.resolve();
  const [a,b]=await Promise.all([h.loader.loadSection('geomancy-review'),h.loader.loadSection('geomancy-review')]);assert.equal(a,b);
  release({key:'classes',entries:[{name:'Obsolete fighter'}]});
  assert.equal((await pending).entries[0].name,'New fighter');
  assert.equal(count(h,'data/catalog-manifest.json'),2);assert.equal(count(h,'data/classes.new.json'),1);assert.equal(count(h,'data/reviews.old.json'),1);
});

test('changed loaded definitions require reload and retain the original cached entries',async()=>{
  const h=changingSite(),sections=await h.loader.ready,classes=await h.loader.loadSection('classes');h.next.sections[0].url='data/classes.new.json';h.deploy();
  await assert.rejects(h.loader.loadSection('geomancy-review'),error=>error.code==='RULES_UPDATED');
  assert.equal(h.loader.version,'old');assert.equal(sections[0],classes);assert.equal(classes.entries[0].name,'Fighter');
  assert.equal(h.loader.updateAvailable.version,'new');assert.equal(h.loader.updateAvailable.requiresReload,true);
  const before=h.requests.length;await assert.rejects(h.loader.loadSection('geomancy-review'),error=>error.code==='RULES_UPDATED');assert.equal(h.requests.length,before);
});

test('loaded builder metadata, pinned sessions and changed browser clients require a deliberate reload',async()=>{
  for(const kind of ['builder','pinned','client','inventory']){
    const h=changingSite();await h.loader.ready;
    if(kind==='builder'){await h.loader.loadBuilder();h.next.builder='data/builder.new.json';}
    if(kind==='pinned')h.loader.pinVersion();
    if(kind==='client')h.next.clientVersion='client-b';
    if(kind==='inventory')h.next.sections.push({key:'new-section',title:'New section',count:0,url:'data/new.json'});
    h.deploy();await assert.rejects(h.loader.loadSection('geomancy-review'),error=>error.code==='RULES_UPDATED',kind);
    assert.equal(h.loader.version,'old');assert.equal(count(h,'data/reviews.new.json'),0);
  }
});

test('an old builder response cannot overwrite a builder URL adopted during another request',async()=>{
  const h=changingSite();await h.loader.ready;let release;
  h.responses['data/builder.old.json']=()=>new Promise(resolve=>{release=resolve;});
  h.next.builder='data/builder.new.json';h.deploy();const pending=h.loader.loadBuilder();await Promise.resolve();
  await h.loader.loadSection('geomancy-review');release({classes:[{name:'Old fighter'}]});
  assert.equal((await pending).classes[0].name,'Updated fighter');assert.equal(count(h,'data/builder.new.json'),1);
});

test('a missing builder URL receives the same bounded recovery as a section',async()=>{
  const h=changingSite();await h.loader.ready;h.responses['data/builder.old.json']=410;h.next.builder='data/builder.new.json';h.deploy();
  const [a,b]=await Promise.all([h.loader.loadBuilder(),h.loader.loadBuilder()]);assert.equal(a,b);assert.equal(a.classes[0].name,'Updated fighter');
  assert.equal(count(h,'data/catalog-manifest.json'),2);assert.equal(count(h,'data/builder.old.json'),1);
});

test('unchanged or still-missing deployments never start a refresh loop',async()=>{
  const unchanged=changingSite();await unchanged.loader.ready;
  await assert.rejects(unchanged.loader.loadSection('geomancy-review'),/404/);assert.equal(count(unchanged,'data/catalog-manifest.json'),2);assert.equal(count(unchanged,'data/reviews.old.json'),1);
  const broken=changingSite();await broken.loader.ready;broken.deploy();broken.responses['data/reviews.new.json']=404;
  await assert.rejects(broken.loader.loadSection('geomancy-review'),/404/);assert.equal(count(broken,'data/catalog-manifest.json'),2);assert.equal(count(broken,'data/reviews.new.json'),1);
});

test('invalid refreshed manifests do not replace the live manifest and can be retried later',async()=>{
  const h=changingSite();await h.loader.ready;h.responses['data/catalog-manifest.json']={version:'new',builder:'bad',sections:[{key:'classes',count:-1,url:'bad'}]};
  await assert.rejects(h.loader.loadSection('geomancy-review'),/manifest/i);assert.equal(h.loader.version,'old');
  h.deploy();assert.equal((await h.loader.loadSection('geomancy-review')).entries.length,2);
});

test('ordinary server and connection failures do not refresh the manifest',async()=>{
  for(const failure of [503,new Error('Offline')]){
    const h=changingSite();await h.loader.ready;h.responses['data/reviews.old.json']=failure;
    await assert.rejects(h.loader.loadSection('geomancy-review'),/503|Offline/);assert.equal(count(h,'data/catalog-manifest.json'),1);
  }
});

test('checking for updates announces availability without changing loaded definitions or version',async()=>{
  const h=changingSite();await h.loader.ready;await h.loader.loadSection('classes');h.loader.pinVersion();h.deploy();const notices=[];
  h.loader.onUpdate(info=>notices.push(info));
  const update=await h.loader.checkForUpdates();await h.loader.checkForUpdates();
  assert.equal(update.version,'new');assert.equal(h.loader.version,'old');assert.equal(notices.length,1);
  assert.equal(count(h,'data/reviews.new.json'),0);assert.equal((await h.loader.loadSection('classes')).entries[0].name,'Fighter');
});
test('home loads only manifest, section requests deduplicate and preserve shared identity',async()=>{
  const {loader,requests} = boot();
  const sections = await loader.ready;
  assert.deepEqual(requests,['data/catalog-manifest.json']);
  assert.equal(sections[0].entries.length,0);
  const [a,b] = await Promise.all([loader.loadSection('classes'),loader.loadSection('classes')]);
  assert.equal(a,b);assert.equal(a,sections[0]);assert.equal(a.entries[0].name,'Fighter');
  assert.equal(requests.length,2);assert.equal(loader.version,'catalog-test');
  await loader.loadBuilder();await loader.loadBuilder();assert.equal(requests.length,3);
  await loader.loadAll();assert.equal(requests.length,4);
});
test('failed section can be retried, and unknown section is rejected',async()=>{
  const {loader,requests} = boot(true);await loader.ready;
  await assert.rejects(loader.loadSection('classes'),/503/);
  assert.equal((await loader.loadSection('classes')).entries[0].name,'Fighter');
  await assert.rejects(loader.loadSection('missing'),/Unknown section/);
  assert.equal(requests.filter(x=>x.includes('classes.hash')).length,2);
});
test('portable embedded data uses the same API without network requests',async()=>{
  const context=vm.createContext({DND_CATALOG:[{key:'classes',title:'Classes',entries:[{name:'Fighter'}]}],DND_CHARACTER_RULES:{classes:[]},DND_RULES_VERSION:'portable',fetch(){throw Error('Network requested');}});
  vm.runInContext(source(),context);
  assert.equal((await context.DndCatalog.loadSection('classes')).entries.length,1);
  assert.equal((await context.DndCatalog.loadAll()).length,1);
  assert.equal((await context.DndCatalog.loadBuilder()).classes.length,0);
  assert.equal(context.DndCatalog.version,'portable');
});
test('original file URL loads a script fallback and retains the URL for existing saves',async()=>{
  const scripts=[];
  const context=vm.createContext({location:{protocol:'file:',href:'file:///existing/site/character.html'},
    fetch(){throw Error('File URLs must not fetch JSON');},
    document:{createElement:()=>({}),head:{append(script){scripts.push(script.src);context.DND_CATALOG=[{key:'classes',entries:[]}];context.DND_CHARACTER_RULES={classes:[]};context.DND_RULES_VERSION='file-rules';script.onload();}}}});
  vm.runInContext(source(),context);
  const sections=await context.DndCatalog.ready;
  assert.deepEqual(scripts,['data/portable-catalog.js']);
  assert.equal(sections.length,1);assert.equal(context.DndCatalog.version,'file-rules');
  assert.equal(context.location.href,'file:///existing/site/character.html');
  assert.ok(context.DndCatalog.isLoaded('classes'));
  assert.equal((await context.DndCatalog.loadBuilder()).classes.length,0);
});

test('monster effect checklist loads with the manual and does not request the spell catalog',async()=>{
  const {loader,requests}=boot();
  const section=await loader.loadSection('monsters');
  assert.deepEqual(section.spellEffectLists,[{name:'Lamp',group:'Arcane spells',effects:['Glow']}]);
  assert.deepEqual(requests,['data/catalog-manifest.json','data/monsters.hash.json']);
});
