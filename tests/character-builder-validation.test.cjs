'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('./helpers/context.cjs'),root=path.resolve(__dirname,'..');
const plain=value=>JSON.parse(JSON.stringify(value));
function setup({roll=5,level=2,history=['owner','owner']}={}){
  const timers=new Map();let serial=0;
  const context=vm.createContext({crypto:require('node:crypto').webcrypto,setTimeout:callback=>{timers.set(++serial,callback);return serial;},clearTimeout:id=>timers.delete(id)});
  for(const name of ['entry-order','item-views','magic-categories','magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-builder'])
    vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
  const classes=[['owner','d10'],['other','d6']].map(([id,hitDie])=>({id,name:'Fixture '+id,hitDie,saves:[],proficiencies:{},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[]}));
  const engine=context.CharacterRules.create({races:[],archetypes:[],classes},[]),shows=[],snapshots=[],finished=[];
  let calculations=0;
  const rules={...engine,derive(character){calculations++;return engine.derive(character);}};
  const builder=context.CharacterBuilder.create({rules,show:(...args)=>shows.push(args),onDraft:value=>snapshots.push(plain(value.character)),onFinish:value=>finished.push(plain(value))});
  const original=rules.enable(context.CharacterState.createCharacter());original.level=level;original.build.classId='owner';original.build.classOrder=history;
  original.build.health.hpMode='rolled';original.build.health.rolls=roll===null?[]:[roll];
  builder.start(original,false,{stage:'Review'});
  return {context,builder,engine,original,shows,snapshots,finished,html:()=>shows.at(-1)[1],last:()=>snapshots.at(-1),action:(name,dataset={})=>builder.handleAction(name,{dataset}),reset:()=>{calculations=0;},calls:()=>calculations,flush:()=>{for(const [id,callback] of [...timers]){timers.delete(id);callback();}}};
}
const control=(value,index=0)=>({dataset:{builderPath:'build.health.rolls.'+index},type:'number',value:String(value),min:'1',max:'10'});
const change=(h,value,index=0)=>h.builder.handleChange(control(value,index));
const inputTag=(h,index=0)=>h.html().match(new RegExp('<input[^>]*data-builder-path="build.health.rolls.'+index+'"[^>]*>'))?.[0];
const hp=html=>Number(html.match(/Maximum HP<\/span><p><strong>(\d+)<\/strong>/)?.[1]);
for(const value of ['0','11','5.5'])test('invalid HP roll '+value+' stays visible while accepted roll and save remain protected',()=>{
  const h=setup(),before=plain(h.original);h.reset();change(h,value);
  assert.equal(h.last().build.health.rolls[0],5,'invalid entry must never replace the accepted/recoverable roll');
  assert.equal(hp(h.html()),15,'preview uses the accepted d10 roll of 5');
  assert.match(inputTag(h),new RegExp('value="'+value.replace('.','\\.')+'"'));
  assert.match(inputTag(h),/aria-invalid="true"/);
  const errorId=inputTag(h).match(/aria-describedby="([^"]+)"/)?.[1];assert.ok(errorId);
  assert.match(h.html(),new RegExp('id="'+errorId+'"[^>]*>[^<]*whole number[^<]*1[^<]*10'));
  assert.match(h.html(),/role="status"[^>]*aria-live="polite"/);
  assert.equal(h.calls(),1,'validation adds no derivation to the existing blur render');
  h.action('builder-finish');assert.equal(h.finished.length,0);assert.equal(h.builder.isOpen(),true);
  assert.deepEqual(plain(h.original),before,'neither invalid edit nor failed save changes the saved character');
});
test('valid boundary HP rolls are previewed and saved without validation errors',()=>{
  for(const [roll,total] of [[1,11],[10,20]]){
    const h=setup();change(h,roll);assert.equal(hp(h.html()),total);
    assert.doesNotMatch(inputTag(h),/aria-invalid="true"/);h.action('builder-finish');
    assert.equal(h.finished[0].build.health.rolls[0],roll);assert.equal(h.finished[0].resources.hp.max,total);
  }
});
test('clearing an invalid HP roll restores missing-roll fallback and permits incomplete save',()=>{
  const h=setup();change(h,'0');change(h,'');
  assert.equal(h.last().build.health.rolls[0],null);assert.equal(hp(h.html()),16);
  assert.match(h.html(),/Record the level 2 HP roll/);assert.doesNotMatch(inputTag(h),/aria-invalid="true"/);
  h.action('builder-finish');assert.equal(h.finished[0].build.health.rolls[0],null);assert.equal(h.finished[0].resources.hp.max,16);
});
test('unfinished native numeric syntax can be explicitly cleared after rerender makes the control look blank',()=>{
  const h=setup();h.builder.handleChange({...control(''),validity:{badInput:true}});
  assert.equal(h.last().build.health.rolls[0],5);assert.match(inputTag(h),/value=""/);assert.match(inputTag(h),/aria-invalid="true"/);
  assert.match(h.html(),/Complete the number/);h.action('builder-finish');assert.equal(h.finished.length,0);
  assert.match(h.html(),/data-action="builder-clear-roll"[^>]*>Clear invalid roll<\/button>/);
  h.reset();h.action('builder-clear-roll',{builderRollIndex:'0'});assert.equal(h.calls(),1,'clear renders the changed missing roll once');
  assert.equal(h.last().build.health.rolls[0],null);assert.doesNotMatch(inputTag(h),/aria-invalid="true"/);
  h.action('builder-finish');assert.equal(h.finished[0].build.health.rolls[0],null);assert.equal(h.finished[0].resources.hp.max,16);
});
test('the explicit invalid-roll clear action affects only its own level',()=>{
  const h=setup({level:3,history:['owner','owner','owner']});change(h,'0');change(h,'11',1);
  h.action('builder-clear-roll',{builderRollIndex:'1'});
  assert.equal(h.last().build.health.rolls[0],5);assert.equal(h.last().build.health.rolls[1],null);
  assert.match(inputTag(h),/aria-invalid="true"/);assert.doesNotMatch(inputTag(h,1),/aria-invalid="true"/);
  h.action('builder-finish');assert.equal(h.finished.length,0,'the other invalid row still needs correction');
});
test('correcting an invalid HP roll replaces the accepted value and clears the save gate',()=>{
  const h=setup();change(h,'11');h.action('builder-step',{builderStep:'Abilities'});h.action('builder-step',{builderStep:'Review'});
  assert.match(inputTag(h),/value="11"/);assert.equal(h.last().build.health.rolls[0],5);
  change(h,'7');assert.equal(hp(h.html()),17);assert.doesNotMatch(inputTag(h),/aria-invalid="true"/);
  h.action('builder-finish');assert.equal(h.finished[0].build.health.rolls[0],7);assert.equal(h.finished[0].resources.hp.max,17);
});
test('roll validation uses that character level\'s class hit die',()=>{
  const h=setup({roll:4,history:['owner','other']});change(h,'7');
  assert.equal(h.last().build.health.rolls[0],4);assert.match(inputTag(h),/max="6"/);assert.match(inputTag(h),/aria-invalid="true"/);
  h.action('builder-finish');assert.equal(h.finished.length,0);change(h,'6');h.action('builder-finish');
  assert.equal(h.finished[0].build.health.rolls[0],6);assert.equal(h.finished[0].resources.hp.max,16);
});
test('invalid typing preserves the active control during pointer or Tab transfer',()=>{
  const h=setup(),node=control('0'),renders=h.shows.length;h.reset();h.builder.handleInput(node);
  assert.equal(h.shows.length,renders);assert.equal(h.calls(),0);assert.equal(h.last().build.health.rolls[0],5);
  h.builder.handleKeyDown({key:'Tab',target:{closest:()=>true}});h.builder.handleChange(node);
  assert.equal(h.shows.length,renders,'pending Tab focus transfer is not interrupted');h.flush();
  assert.equal(h.shows.length,renders+1);assert.match(inputTag(h),/value="0"/);
  h.builder.handlePointerDown({pointerId:1,button:0,target:{closest:()=>true}});h.builder.handleChange(control('11'));
  const beforeClick=h.shows.length;h.builder.handlePointerEnd({pointerId:1,type:'pointerup'});h.action('builder-step',{builderStep:'Abilities'});h.flush();
  assert.equal(h.shows.length,beforeClick+1);assert.match(h.shows.at(-1)[0],/Abilities/);
});
test('cancel and fresh start clear pending invalid HP input',()=>{
  const h=setup();change(h,'0');h.action('builder-cancel');h.builder.start(h.original,false,{stage:'Review'});
  assert.match(inputTag(h),/value="5"/);assert.doesNotMatch(inputTag(h),/aria-invalid="true"/);
  h.action('builder-finish');assert.equal(h.finished[0].build.health.rolls[0],5);
});

test('invalid roll without an accepted roll keeps the fixed average rather than creating a roll of one',()=>{
  const h=setup({roll:null});change(h,'0');assert.equal(hp(h.html()),16);
  assert.equal(h.last().build.health.rolls.length,0);assert.match(h.html(),/fixed average until a roll is recorded/);
  h.action('builder-finish');assert.equal(h.finished.length,0);
});

for(const changeContext of ['level','class','mode'])test('changing '+changeContext+' discards obsolete invalid text without adopting it',()=>{
  const h=setup({roll:4,history:['owner','other']});change(h,'7');
  if(changeContext==='level')h.builder.handleChange({dataset:{builderPath:'level'},value:'1',type:'number'});
  if(changeContext==='class')h.builder.handleChange({dataset:{builderClassHistory:'1'},value:'owner'});
  if(changeContext==='mode')h.builder.handleChange({dataset:{builderPath:'build.health.hpMode'},value:'average'});
  assert.doesNotMatch(h.html(),/aria-invalid="true"/);h.action('builder-finish');
  assert.equal(h.finished.length,1);assert.equal(h.finished[0].build.health.rolls[0],4,'stale invalid proposal is never adopted');
});
