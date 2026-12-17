'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),assets=require('./helpers/compiled-assets.cjs');
const plain=value=>JSON.parse(JSON.stringify(value));
// Deliberately different from authored defaults: UI behavior must follow data.
const config={pointBuy:{budget:3,costs:{5:0,6:1,7:3}},standardArray:[14,14,12,11,10,9],roll:{dice:3,sides:4,dropLowest:1}};
function setup(completeIdentity=false){
  const configuration=assets.fixture().configuration;configuration.abilityScoreGeneration=plain(config);
  const timers=new Map();let timerId=0;
  const context=vm.createContext({DND_RULES_CONFIG:configuration,crypto:require('node:crypto').webcrypto,setTimeout:callback=>{timers.set(++timerId,callback);return timerId;},clearTimeout:id=>timers.delete(id)});
  for(const name of ['rules-config','rule-identities','entry-order','item-views','magic-categories','magic-items','character-ability-scores','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-selections','character-training','character-automation','character-feats','character-rules','character-builder'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
  const classes=completeIdentity?[{id:'owner',name:'Fixture owner',hitDie:'d8',saves:[],proficiencies:{},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[]}]:[];
  const rules=context.CharacterRules.create({races:[{id:'origin',name:'Origin',speed:30,size:'medium',abilityBonuses:{con:2},traits:[]}],classes,archetypes:[]},[]);
  const shows=[],snapshots=[],finished=[],cancelled=[];
  const builder=context.CharacterBuilder.create({rules,show:(...args)=>shows.push(args),onDraft:value=>snapshots.push(plain(value)),onFinish:value=>finished.push(plain(value)),onCancel:()=>cancelled.push(true)});
  const original=rules.enable(context.CharacterState.createCharacter());original.build.raceId='origin';original.abilities.str=18;
  if(completeIdentity)original.build.classId='owner';
  builder.start(original,false,{stage:'Abilities'});
  return {context,rules,builder,original,shows,snapshots,finished,cancelled,flush:()=>{for(const [id,callback] of [...timers]){timers.delete(id);callback();}},last:()=>snapshots.at(-1).character,html:()=>shows.at(-1)[1]};
}
const change=(h,key,value)=>h.builder.handleChange({dataset:{[key]:''},value});
const set=(h,key,code,value)=>h.builder.handleChange({dataset:{[key]:code},value:String(value)});
const action=(h,name)=>h.builder.handleAction(name,{});
const step=(h,stage)=>h.builder.handleAction('builder-step',{dataset:{builderStep:stage}});
const text=html=>html.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();

for(const method of ['standard-array','roll','point-buy'])test('Review exposes the unfinished '+method+' proposal without applying or blocking save',()=>{
  const h=setup(true),before=plain(h.original);change(h,'builderScoreMethod',method);
  if(method==='point-buy'){set(h,'builderScoreValue','str',7);set(h,'builderScoreValue','dex',7);}
  const pending=plain(h.last().build.abilityScoreGeneration),errors=Array.from(h.context.CharacterAbilityScores.preview(pending,config).errors);
  assert.ok(errors.length);step(h,'Review');
  assert.match(h.html(),/class="list-card builder-review-abilities"/);
  assert.match(text(h.html()),/proposal is unfinished/i);
  assert.doesNotMatch(text(h.html()),/No incomplete selections were detected/);
  for(const error of errors)assert.ok(text(h.html()).includes(error));
  const link=h.html().match(/<button[^>]*data-builder-step="Abilities"[^>]*>Review ability scores<\/button>/);assert.ok(link);
  step(h,'Abilities');assert.match(h.shows.at(-1)[0],/Abilities$/);assert.deepEqual(h.last().build.abilityScoreGeneration,pending);
  step(h,'Review');assert.match(h.shows.at(-1)[2],/data-action="builder-finish">Save character/);action(h,'builder-finish');
  assert.deepEqual(h.finished[0].abilities,before.abilities);assert.deepEqual(h.finished[0].build.abilityScoreGeneration,pending);assert.deepEqual(plain(h.original),before);
});

test('Review distinguishes ready proposals from explicitly applied base scores',()=>{
  const h=setup(true);change(h,'builderScoreMethod','point-buy');
  // Matching numeric bases alone do not claim that the user applied a proposal.
  for(const code of Object.keys(h.original.abilities))set(h,'builderPath','abilities.'+code,5);
  step(h,'Review');assert.match(text(h.html()),/Point buy proposal is ready but has not been applied/);
  assert.equal(h.last().build.abilityScoreGeneration.applied,undefined);
  step(h,'Abilities');action(h,'builder-score-apply');step(h,'Review');
  assert.match(text(h.html()),/Point buy base scores are applied/);assert.doesNotMatch(text(h.html()),/has not been applied|proposal is unfinished/);
  assert.match(text(h.html()),/No incomplete selections were detected/);
  step(h,'Abilities');set(h,'builderScoreValue','str',6);step(h,'Review');
  assert.match(text(h.html()),/Point buy proposal is ready but has not been applied/);assert.equal(h.last().abilities.str,5);
  step(h,'Abilities');set(h,'builderScoreValue','str',5);change(h,'builderScoreMethod','manual');set(h,'builderPath','abilities.str',12);change(h,'builderScoreMethod','point-buy');step(h,'Review');
  assert.match(text(h.html()),/Point buy proposal is ready but has not been applied/);assert.equal(h.last().abilities.str,12);
  step(h,'Abilities');change(h,'builderScoreMethod','manual');const work=plain(h.last().build.abilityScoreGeneration);step(h,'Review');
  assert.doesNotMatch(h.html(),/builder-review-abilities/);assert.deepEqual(h.last().build.abilityScoreGeneration,work,'dormant proposals and provenance remain intact');
});

test('method selection preserves base scores and cancel preserves the saved character',()=>{
  const h=setup(),before=plain(h.original);
  assert.match(h.html(),/Ability score method/);
  for(const method of ['point-buy','standard-array','roll','manual']){
    change(h,'builderScoreMethod',method);
    assert.deepEqual(h.last().abilities,before.abilities);
  }
  assert.match(h.html(),/data-builder-path="abilities.str" value="18"/);
  action(h,'builder-cancel');assert.equal(h.cancelled.length,1);assert.deepEqual(plain(h.original),before);
});

test('point buy follows configured costs, blocks overspending, then applies base scores before bonuses',()=>{
  const h=setup();change(h,'builderScoreMethod','point-buy');
  assert.match(h.html(),/0 of 3 points used/);assert.match(h.html(),/7 \(3 points\)/);
  set(h,'builderScoreValue','str',7);set(h,'builderScoreValue','dex',6);
  assert.match(h.html(),/4 of 3 points used/);assert.match(h.html(),/data-action="builder-score-apply" disabled/);
  action(h,'builder-score-apply');assert.equal(h.last().abilities.str,18);
  set(h,'builderScoreValue','dex',5);action(h,'builder-score-apply');
  assert.equal(h.last().abilities.str,7);assert.equal(h.last().abilities.con,5);
  assert.equal(h.rules.derive(h.last()).abilities.con,7,'ancestry bonus remains separate');
  assert.equal(h.last().build.abilityScoreGeneration.applied.method,'point-buy');
  change(h,'builderScoreMethod','manual');set(h,'builderPath','abilities.str',20);
  assert.equal(h.last().abilities.str,20);assert.match(h.html(),/current base scores have since changed/);
});

test('equal array values remain independent slots and all slots are assigned before apply',()=>{
  const h=setup();change(h,'builderScoreMethod','standard-array');
  const pool=h.last().build.abilityScoreGeneration.standardArray.pool;
  assert.equal(pool[0].value,pool[1].value);assert.notEqual(pool[0].id,pool[1].id);
  set(h,'builderScoreAssignment','str',pool[0].id);
  assert.match(h.html(),new RegExp('value="'+pool[0].id+'" disabled'));
  action(h,'builder-score-apply');assert.equal(h.last().abilities.str,18);
  Object.keys(h.original.abilities).forEach((code,index)=>set(h,'builderScoreAssignment',code,pool[index].id));
  action(h,'builder-score-apply');assert.deepEqual(Object.values(h.last().abilities),config.standardArray);
  action(h,'builder-score-reset');assert.deepEqual(h.last().build.abilityScoreGeneration.standardArray.assignments,{});
  assert.deepEqual(Object.values(h.last().abilities),config.standardArray,'reset changes only proposal');
});

test('roll proposal records individual dice and survives method changes without replacing bases',()=>{
  const h=setup();change(h,'builderScoreMethod','roll');assert.match(h.html(),/Roll 3d4/);
  assert.match(h.html(),/data-action="builder-score-apply" disabled/);action(h,'builder-score-roll');
  const rolled=plain(h.last().build.abilityScoreGeneration.roll);
  assert.equal(rolled.pool.length,6);assert.ok(rolled.pool.every(slot=>slot.dice.length===3));
  assert.equal(h.last().abilities.str,18);
  change(h,'builderScoreMethod','standard-array');change(h,'builderScoreMethod','roll');
  assert.deepEqual(h.last().build.abilityScoreGeneration.roll,rolled);
  Object.keys(h.original.abilities).forEach((code,index)=>set(h,'builderScoreAssignment',code,rolled.pool[index].id));
  action(h,'builder-score-apply');const applied=plain(h.last().abilities);
  action(h,'builder-score-roll');assert.deepEqual(h.last().abilities,applied,'reroll keeps applied bases');
  assert.deepEqual(h.last().build.abilityScoreGeneration.roll.assignments,{});
});

const pointer=(type='pointerdown',id=1)=>({type,pointerId:id,button:0,target:{closest:()=>({closest:()=>true})}});
test('blur change preserves a pressed stage button until its first click uses the latest input',()=>{
  const h=setup();h.builder.handleAction('builder-step',{dataset:{builderStep:'Ancestry'}});
  const control={dataset:{builderPath:'level'},value:'2',type:'number'};
  h.builder.handleInput(control);const renders=h.shows.length;
  h.builder.handlePointerDown(pointer());h.builder.handleChange(control);
  assert.equal(h.shows.length,renders,'blur must not detach the pressed navigation button');
  assert.equal(h.last().level,2,'change is captured before the click');
  h.builder.handlePointerEnd(pointer('pointerup'));
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Class'}});
  assert.match(h.shows.at(-1)[0],/Class/);assert.equal(h.last().level,2);
  const afterClick=h.shows.length;h.flush();assert.equal(h.shows.length,afterClick,'action consumed deferred refresh');
});

test('abandoned pointer gesture refreshes, while keyboard and select changes still render immediately',()=>{
  const h=setup(),control={dataset:{builderPath:'abilities.str'},value:'12',type:'number'};
  h.builder.handleInput(control);h.builder.handlePointerDown(pointer());let count=h.shows.length;
  h.builder.handleChange(control);assert.equal(h.shows.length,count);
  h.builder.handlePointerEnd(pointer('pointerup',2));h.flush();assert.equal(h.shows.length,count,'unrelated pointer ignored');
  h.builder.handlePointerEnd(pointer('pointerup'));h.flush();assert.equal(h.shows.length,count+1);
  count=h.shows.length;control.value='13';h.builder.handleInput(control);h.builder.handleChange(control);
  assert.equal(h.shows.length,count+1,'keyboard blur has no pending pointer');
  count=h.shows.length;change(h,'builderScoreMethod','point-buy');assert.equal(h.shows.length,count+1);
  h.builder.handlePointerDown(pointer());h.builder.handleChange(control);count=h.shows.length;
  h.builder.handlePointerEnd(pointer('pointercancel'));assert.equal(h.shows.length,count+1);
});

test('Tab refresh waits for native focus transfer and cancel clears pending gesture work',()=>{
  const h=setup(),control={dataset:{builderPath:'abilities.str'},value:'12',type:'number'};
  const key={key:'Tab',target:{closest:()=>true}};
  h.builder.handleInput(control);h.builder.handleKeyDown(key);const count=h.shows.length;
  h.builder.handleChange(control);assert.equal(h.shows.length,count,'incoming Tab control stays attached');
  h.flush();assert.equal(h.shows.length,count+1);assert.equal(h.last().abilities.str,12);
  h.builder.handleKeyDown({...key,shiftKey:true});h.builder.handleChange(control);
  action(h,'builder-cancel');h.flush();assert.equal(h.shows.length,count+1,'closed draft never reopens');
});
