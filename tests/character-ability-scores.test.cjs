'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),codes=['str','dex','con','int','wis','cha'],plain=value=>JSON.parse(JSON.stringify(value));
const configuration=()=>({pointBuy:{budget:5,costs:{4:0,5:1,6:3}},standardArray:[9,9,7,6,5,4],roll:{dice:3,sides:4,dropLowest:1}});
function setup(abilityCodes=codes){const context=vm.createContext({RulesConfig:{abilityCodes}});vm.runInContext(fs.readFileSync(path.join(root,'web/character-ability-scores.js'),'utf8'),context);return context.CharacterAbilityScores;}
function assigned(api,work,config){for(const [index,code] of codes.entries())work=api.assign(work,code,api.preview(work,config).pool[index].id,config);return work;}
const uid=()=>{let index=0;return()=>String(++index);};

test('manual selection is inert and absent configuration adds no numeric rule defaults',()=>{
  const api=setup();assert.deepEqual(plain(api.normalize()),{method:'manual'});const preview=api.preview({method:'manual'},undefined);assert.equal(preview.ready,false);assert.deepEqual(plain(preview.errors),[]);assert.deepEqual(plain(preview.scores),{});
  for(const method of ['point-buy','standard-array','roll']){assert.throws(()=>api.select({},method,undefined),/configur/i);assert.equal(api.preview({method},undefined).ready,false);}
});

test('point buy follows injected costs, accepts unspent points and applies only explicit proposals',()=>{
  const api=setup(),config=configuration();let work=api.select({},'point-buy',config);assert.deepEqual(plain(work.pointBuy.values),Object.fromEntries(codes.map(code=>[code,4])));assert.deepEqual(plain(work.pointBuy.recipe),config.pointBuy);
  const initial=plain(work);work=api.setPointBuy(work,'str',6,config);work=api.setPointBuy(work,'dex',5,config);const preview=api.preview(work,config);assert.equal(preview.spent,4);assert.equal(preview.remaining,1);assert.equal(preview.ready,true,'spending every point is not required');assert.equal(initial.pointBuy.values.str,4);
  const character={name:'Fixture',abilities:Object.fromEntries(codes.map(code=>[code,10])),resources:{hp:{current:3,max:9}},build:{enabled:true,choices:{keep:['yes']}},inventory:[{id:'unchanged'}]},before=plain(character),result=plain(api.apply(character,work,config));
  assert.deepEqual(character,before);assert.equal(result.abilities.str,6);assert.deepEqual(result.resources,character.resources);assert.deepEqual(result.inventory,character.inventory);assert.deepEqual(result.build.choices,character.build.choices);assert.deepEqual(result.build.abilityScoreGeneration.applied,{method:'point-buy',scores:plain(preview.scores)});
  work=api.setPointBuy(work,'con',6,config);assert.equal(api.preview(work,config).remaining,-2);assert.equal(api.preview(work,config).ready,false);assert.throws(()=>api.apply(character,work,config),/budget|point/i);assert.deepEqual(character,before);
});

test('point buy supports sparse nonmonotonic tables and rejects unsupported values atomically',()=>{
  const api=setup(),config=configuration();config.pointBuy={budget:12,costs:{2:2,7:0,12:1}};let work=api.select({},'point-buy',config);assert.equal(api.preview(work,config).spent,12);work=api.setPointBuy(work,'str',7,config);assert.equal(api.preview(work,config).remaining,2);const before=plain(work);
  for(const value of [3,6.5,NaN,Infinity,'7'])assert.throws(()=>api.setPointBuy(work,'str',value,config));assert.throws(()=>api.setPointBuy(work,'unknown',7,config));assert.deepEqual(plain(work),before);
});

test('switching methods preserves pending proposals and duplicate array values have independent IDs',()=>{
  const api=setup(),config=configuration();let work=api.select({},'point-buy',config);work=api.setPointBuy(work,'str',6,config);work=api.select(work,'standard-array',config);const pool=api.preview(work,config).pool;assert.equal(new Set(pool.map(row=>row.id)).size,codes.length);assert.equal(pool.filter(row=>row.value===9).length,2);
  work=api.assign(work,'str',pool[0].id,config);work=api.assign(work,'dex',pool[1].id,config);assert.throws(()=>api.assign(work,'con',pool[0].id,config),/assign|used/i);assert.equal(api.preview(work,config).ready,false);work=assigned(api,work,config);assert.equal(api.preview(work,config).ready,true);assert.equal(api.preview(work,config).scores.str,9);assert.equal(api.preview(work,config).scores.dex,9);
  const array=plain(work.standardArray);work=api.select(work,'manual',config);assert.equal(api.preview(work,config).ready,false);work=api.select(work,'point-buy',config);assert.equal(work.pointBuy.values.str,6);assert.deepEqual(plain(work.standardArray),array);work=api.select(work,'standard-array',config);work=api.assign(work,'cha','',config);assert.equal(api.preview(work,config).ready,false);assert.equal(array.assignments.cha,pool[5].id);
});

test('changed array and point-buy configuration require explicit reset without discarding earlier proposals',()=>{
  const api=setup(),config=configuration();let work=assigned(api,api.select({},'standard-array',config),config),before=plain(work);const changed=configuration();changed.standardArray=[8,8,7,6,5,4];assert.equal(api.preview(work,changed).ready,false);assert.match(api.preview(work,changed).errors.join(' '),/chang|reset/i);assert.deepEqual(plain(api.select(work,'standard-array',changed)),before);work=api.reset(work,changed);assert.deepEqual(plain(work.standardArray.pool.map(row=>row.value)),changed.standardArray);assert.equal(api.preview(work,changed).ready,false);assert.deepEqual(before.standardArray.assignments,Object.fromEntries(codes.map((code,index)=>[code,'array-'+index])));
  let point=api.select({},'point-buy',config);const changedPoint=configuration();changedPoint.pointBuy.budget=7;assert.equal(api.preview(point,changedPoint).ready,false);point=api.reset(point,changedPoint);assert.equal(api.preview(point,changedPoint).remaining,7);assert.equal(api.preview(point,changedPoint).ready,true);const older={method:'point-buy',pointBuy:{values:Object.fromEntries(codes.map(code=>[code,4]))}};assert.equal(api.preview(older,config).ready,true);assert.deepEqual(plain(api.normalize(older)),older);
});

test('roll records deterministic dice and recipe while duplicate totals remain separately assignable',()=>{
  const api=setup(),config=configuration();let calls=0,work=api.select({},'roll',config);assert.equal(api.preview(work,config).ready,false);assert.equal(work.roll.pool.length,0);work=api.roll(work,config,{random:()=>[0,.25,.999][calls++%3],uid:uid()});assert.equal(calls,18);assert.deepEqual(plain(work.roll.recipe),config.roll);assert.equal(work.roll.pool.length,codes.length);assert.ok(work.roll.pool.every(row=>row.value===6));assert.deepEqual(plain(work.roll.pool[0].dice),[1,2,4]);assert.equal(new Set(work.roll.pool.map(row=>row.id)).size,codes.length);work=assigned(api,work,config);assert.equal(api.preview(work,config).ready,true);assert.deepEqual(plain(api.preview(work,config).scores),Object.fromEntries(codes.map(code=>[code,6])));
  const before=plain(work),changed=configuration();changed.roll.sides=6;assert.equal(api.preview(work,changed).ready,false);assert.match(api.preview(work,changed).errors.join(' '),/recipe|chang|roll/i);assert.deepEqual(plain(api.select(work,'roll',changed)),before);work=api.reset(work,changed);assert.equal(work.roll.pool.length,0);assert.deepEqual(plain(work.roll.recipe),changed.roll);assert.deepEqual(before.roll.pool[0].dice,[1,2,4]);
});

test('bad entropy, duplicate generated IDs and invalid roll configurations leave the workspace unchanged',()=>{
  const api=setup(),config=configuration(),work=api.select({},'roll',config),before=plain(work);
  for(const random of [()=>1,()=>-1,()=>NaN,()=>Infinity])assert.throws(()=>api.roll(work,config,{random}));assert.throws(()=>api.roll(work,config,{random:()=>0,uid:()=> 'repeated'}),/unique|duplicate/i);assert.deepEqual(plain(work),before);
  for(const recipe of [{dice:0,sides:6,dropLowest:0},{dice:101,sides:6,dropLowest:0},{dice:4,sides:1,dropLowest:0},{dice:4,sides:6,dropLowest:4},{dice:100,sides:1000000,dropLowest:0}])assert.throws(()=>api.roll(work,{...config,roll:recipe},{random:()=>0}));
});

test('normalization is configuration independent and rejects malformed or tampered storage',()=>{
  const api=setup(),config=configuration(),valid=api.roll(api.select({},'roll',config),config,{random:()=>0,uid:uid()});assert.deepEqual(plain(api.normalize(valid)),plain(valid));const copied=api.normalize(valid);copied.roll.pool[0].dice[0]=4;assert.equal(valid.roll.pool[0].dice[0],1);
  const invalid=[null,[],{method:null},{method:'unknown'},{method:'point-buy',pointBuy:{values:null}},{method:'point-buy',pointBuy:{values:{str:NaN}}},{method:'point-buy',pointBuy:{values:{unknown:4}}},{method:'standard-array',standardArray:{pool:null}},{method:'standard-array',standardArray:{assignments:null}},{method:'standard-array',standardArray:{pool:[{id:'same',value:9},{id:'same',value:9}],assignments:{}}},{method:'standard-array',standardArray:{pool:[{id:'one',value:9}],assignments:{str:'one',dex:'one'}}},{...plain(valid),roll:{...plain(valid.roll),pool:[{...plain(valid.roll.pool[0]),value:999}]}}];
  for(const value of invalid){assert.throws(()=>api.normalize(value));const result=api.preview(value,config);assert.equal(result.ready,false);assert.ok(result.errors.length);}assert.throws(()=>api.apply({abilities:{}},{method:'manual'},config),/manual|method|proposal/i);
});

test('pending edits retain the last applied provenance until another explicit apply',()=>{
  const api=setup(),config=configuration(),base={abilities:Object.fromEntries(codes.map(code=>[code,10])),build:{enabled:true}};let work=api.select({},'point-buy',config),applied=api.apply(base,work,config);work=api.select(applied.build.abilityScoreGeneration,'standard-array',config);assert.equal(work.applied.method,'point-buy');assert.deepEqual(plain(work.applied.scores),plain(applied.abilities));assert.deepEqual(plain(applied.abilities),Object.fromEntries(codes.map(code=>[code,4])));assert.equal(api.preview(work,config).ready,false);
});

test('array reordering preserves the same score pool and ability IDs come from configuration',()=>{
  const api=setup(),config=configuration(),work=assigned(api,api.select({},'standard-array',config),config),reordered={...config,standardArray:[...config.standardArray].reverse()};assert.equal(api.preview(work,reordered).ready,true);assert.deepEqual(plain(api.preview(work,reordered).scores),plain(api.preview(work,config).scores));
  const custom=setup(['grit','poise']),customConfig={...configuration(),standardArray:[7,7]};let proposed=custom.select({},'standard-array',customConfig);const pool=custom.preview(proposed,customConfig).pool;proposed=custom.assign(proposed,'grit',pool[0].id,customConfig);proposed=custom.assign(proposed,'poise',pool[1].id,customConfig);assert.deepEqual(plain(custom.apply({abilities:{grit:3,poise:4}},proposed,customConfig).abilities),{grit:7,poise:7});
});

test('bounded deterministic malformed-workspace fuzz never applies invalid proposals or mutates callers',()=>{
  const api=setup(),config=configuration(),base={abilities:Object.fromEntries(codes.map(code=>[code,10])),build:{enabled:true,choices:{keep:['yes']}},resources:{hp:{current:3,max:9}}},baseBefore=plain(base);let seed=17;const next=limit=>{seed=(seed*1664525+1013904223)>>>0;return seed%limit;};
  for(let index=0;index<120;index++){
    let work;
    if(index%3===0){work=plain(api.select({},'point-buy',config));for(const code of codes)work.pointBuy.values[code]=[4,5,6,7,null,'4'][next(6)];}
    else if(index%3===1){work=plain(assigned(api,api.select({},'standard-array',config),config));if(next(2))work.standardArray.pool[next(codes.length)].value=next(12);else work.standardArray.assignments[codes[next(codes.length)]]=['missing',null,work.standardArray.pool[0].id][next(3)];}
    else {work=plain(assigned(api,api.roll({},config,{random:()=>0,uid:uid()}),config));work.roll.pool[next(codes.length)].dice[next(config.roll.dice)]=[-1,0,1,4,5,null][next(6)];}
    const before=plain(work),result=api.preview(work,config);assert.equal(typeof result.ready,'boolean');assert.ok(Array.isArray(result.errors));if(result.ready){const applied=api.apply(base,work,config);assert.deepEqual(plain(applied.abilities),plain(result.scores));assert.equal(Object.keys(applied.abilities).length,codes.length);}else assert.throws(()=>api.apply(base,work,config));assert.deepEqual(plain(work),before);assert.deepEqual(base,baseBefore);
  }
});
