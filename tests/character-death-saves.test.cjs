'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const context=vm.createContext({});vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../web/character-checks.js'),'utf8'),context,{filename:'character-checks.js'});
const checks=context.CharacterChecks,plain=value=>JSON.parse(JSON.stringify(value));
const rule={successThreshold:10,successesOnSuccess:1,failuresOnFailure:1,naturalOneFailures:2,naturalTwentyHealing:1};
const state={successes:1,failures:1,slots:3,hp:0,hpMaximum:12};
const outcome=(roll,stats=state,settings=rule)=>plain(checks.deathSaveOutcome(roll,stats,settings));

test('ordinary death saves use the final total and record one bounded mark',()=>{
  assert.deepEqual(outcome({face:8,total:10}),{available:true,kind:'success',successes:2,failures:1,hp:0,healing:0});
  assert.deepEqual(outcome({face:15,total:9}),{available:true,kind:'failure',successes:1,failures:2,hp:0,healing:0});
  assert.equal(outcome({face:10,total:-2}).kind,'failure','penalties are part of the final displayed total');
});
test('natural one overrides a successful modified total and records two failures',()=>{
  assert.deepEqual(outcome({face:1,total:30}),{available:true,kind:'natural-one',successes:1,failures:3,hp:0,healing:0});
});
test('natural twenty overrides a failed total, clears both tracks and restores one HP',()=>{
  assert.deepEqual(outcome({face:20,total:-4}),{available:true,kind:'natural-twenty',successes:0,failures:0,hp:1,healing:1});
  assert.equal(outcome({face:20,total:20},{...state,hp:5}).hp,6,'positive HP does not prevent the authored death-save result');
});
test('natural twenty respects derived HP maximum without reducing existing HP',()=>{
  for(const [hp,hpMaximum,expected,healing] of [[11,12,12,1],[12,12,12,0],[15,12,15,0],[0,0,0,0]]){
    const result=outcome({face:20,total:20},{...state,hp,hpMaximum});
    assert.equal(result.hp,expected);assert.equal(result.healing,healing);assert.equal(result.successes,0);assert.equal(result.failures,0);
  }
});
test('ordinary and natural-one marks cap independently at the supplied active slots',()=>{
  for(const slots of [1,2,4,5,7]){
    const full={...state,slots,successes:slots,failures:slots,hp:8};
    for(const roll of [{face:10,total:10},{face:9,total:9},{face:1,total:25}]){
      const result=outcome(roll,full);assert.equal(result.successes,slots);assert.equal(result.failures,slots);assert.equal(result.hp,8);
    }
  }
});
test('a reduced active slot limit caps both tracks without changing HP',()=>{
  for(const roll of [{face:10,total:10},{face:9,total:9},{face:1,total:20}]){
    const result=outcome(roll,{...state,successes:5,failures:4,slots:2,hp:7});
    assert.equal(result.successes,2);assert.equal(result.failures,2);assert.equal(result.hp,7);assert.equal(result.healing,0);
  }
});
test('death-save operations follow explicit synthetic thresholds, increments and healing',()=>{
  const custom={successThreshold:13,successesOnSuccess:2,failuresOnFailure:3,naturalOneFailures:4,naturalTwentyHealing:2},stats={...state,slots:8,hp:4};
  assert.equal(outcome({face:12,total:12},stats,custom).failures,4);
  assert.equal(outcome({face:8,total:13},stats,custom).successes,3);
  assert.equal(outcome({face:1,total:30},stats,custom).failures,5);
  assert.equal(outcome({face:20,total:-9},stats,custom).hp,6);
});
test('the retained advantage or disadvantage face determines natural results',()=>{
  const sequence=values=>()=>values.shift();
  const advantage=checks.d20({mode:'advantage',bonus:0},{randomFace:sequence([1,20])});
  const disadvantage=checks.d20({mode:'disadvantage',bonus:0},{randomFace:sequence([20,1])});
  assert.equal(outcome(advantage).kind,'natural-twenty');assert.equal(outcome(disadvantage).kind,'natural-one');
});
test('a missing optional rule leaves both counters and HP unchanged for manual tracking',()=>{
  const result=plain(checks.deathSaveOutcome({face:20,total:20},state));
  assert.equal(result.available,false);assert.equal(result.kind,'manual');assert.equal(result.successes,state.successes);assert.equal(result.failures,state.failures);assert.equal(result.hp,state.hp);assert.equal(result.healing,0);assert.match(result.notice,/manual/i);
});
test('outcomes never mutate roll, state or supplied rules',()=>{
  const roll=Object.freeze({face:20,total:7}),stats=Object.freeze({...state}),settings=Object.freeze({...rule});
  const before=JSON.stringify([roll,stats,settings]);outcome(roll,stats,settings);assert.equal(JSON.stringify([roll,stats,settings]),before);
});
test('invalid roll faces, totals and state values cannot produce a partial outcome',()=>{
  for(const face of [0,21,1.5,true,'20'])assert.throws(()=>outcome({face,total:10}));
  for(const total of [NaN,Infinity,-Infinity,true,'10'])assert.throws(()=>outcome({face:10,total}));
  for(const [key,value] of [['successes',-1],['failures',1.5],['slots',0],['slots',true],['hp',-1],['hpMaximum',Infinity]])assert.throws(()=>outcome({face:10,total:10},{...state,[key]:value}));
});
test('provided death-save settings require their exact numeric shape',()=>{
  for(const settings of [null,{},[],{...rule,execute:'anything'}])assert.throws(()=>outcome({face:10,total:10},state,settings));
  for(const key of Object.keys(rule)){
    const missing={...rule};delete missing[key];assert.throws(()=>outcome({face:10,total:10},state,missing));
    for(const value of [true,'1',1.5,-1,1000001])assert.throws(()=>outcome({face:10,total:10},state,{...rule,[key]:value}));
  }
  for(const key of ['successesOnSuccess','failuresOnFailure','naturalOneFailures'])assert.throws(()=>outcome({face:10,total:10},state,{...rule,[key]:0}));
});
