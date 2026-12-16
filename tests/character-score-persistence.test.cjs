'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const config={pointBuy:{budget:27,costs:{8:0,9:1,10:2,11:3,12:4,13:5,14:7,15:9}},standardArray:[15,14,13,12,10,8],roll:{dice:4,sides:6,dropLowest:1}};
const proposal=()=>({method:'point-buy',pointBuy:{values:{str:15,dex:12,con:14,int:10,wis:13,cha:8},recipe:plain(config.pointBuy)}});
function setup(){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order.js','item-views.js','magic-categories.js','magic-items.js','character-state.js','character-effects.js','character-equipment.js','character-casting.js','character-prerequisites.js','character-automation.js','character-feats.js','character-rules.js','character-builder.js','character-drafts.js'])vm.runInContext(fs.readFileSync(path.join(root,'web',name),'utf8'),context,{filename:name});
  const metadata={races:[{id:'score-ancestry',name:'Score fixture ancestry',speed:30,size:'medium',abilityBonuses:{con:2},abilityChoices:[],traits:[],proficiencies:[]}],classes:[{id:'score-class',name:'Score fixture class',hitDie:'d10',saves:[],proficiencies:{},skillChoice:{count:0,options:[]},castingAbilities:[],archetypeLevels:[],features:[]}],archetypes:[]};
  const rules=context.CharacterRules.create(metadata,[{key:'items',entries:[]}]),State=context.CharacterState,Ability=context.CharacterAbilityScores;
  let character=rules.enable(State.normalizeCharacter({id:'score-sheet',name:'Score fixture',level:3,abilities:{con:12},restDice:{current:3,max:3}}));character.build.classId='score-class';character.build.raceId='score-ancestry';character=rules.reconcile(character);
  assert.equal(character.resources.hp.max,28);character.resources.hp.current=21;character=State.resourceDelta(character,'restDice',-2);
  assert.equal(character.restDice.current,1);
  const data=new Map(),storage={get length(){return data.size;},key:index=>[...data.keys()][index]??null,getItem:key=>data.get(key)??null,setItem:(key,raw)=>data.set(key,raw),removeItem:key=>data.delete(key)},drafts=context.CharacterDrafts.create({storage:()=>storage,rulesVersion:'score-fixture'});
  return {context,rules,State,Ability,character,data,drafts};
}
function unfinishedRoll(applied){
  return {...plain(applied),method:'roll',roll:{pool:Array.from({length:6},(_,index)=>({id:'roll-'+index,value:8,dice:[3,3,2,1]})),assignments:{str:'roll-0'},recipe:plain(config.roll)}};
}

test('applying generated base scores preserves ancestry separation, wounds and spent rest dice through reconciliation',()=>{
  const h=setup(),before=plain(h.character),applied=h.Ability.apply(h.character,proposal(),config);
  assert.deepEqual(plain(h.character),before,'applying returns an isolated character');assert.equal(applied.abilities.con,14);
  assert.equal(applied.resources.hp.max,28);assert.equal(applied.resources.hp.current,21,'the generator does not initialize or refill resources');
  const reconciled=h.rules.reconcile(applied);assert.equal(h.rules.derive(reconciled).abilities.con,16);assert.equal(reconciled.abilities.con,14);
  assert.equal(reconciled.resources.hp.max,31);assert.equal(reconciled.resources.hp.current,24,'seven wounds remain after the CON maximum changes');assert.equal(reconciled.restDice.current,1);
  assert.deepEqual(plain(h.rules.reconcile(reconciled)),plain(reconciled),'repeated rendering cannot apply the proposal or ancestry twice');
});

test('unfinished generation survives real builder Cancel, incomplete Save, backup and recovery without replacing applied abilities',()=>{
  const h=setup();let character=h.rules.reconcile(h.Ability.apply(h.character,proposal(),config));
  character.build.abilityScoreGeneration=unfinishedRoll(character.build.abilityScoreGeneration);const before=plain(character),finished=[],reports=[],cancelled=[];
  const builder=h.context.CharacterBuilder.create({rules:h.rules,show(){},onDraft:snapshot=>reports.push(snapshot),onFinish:(saved,isNew)=>finished.push({saved,isNew}),onCancel:()=>cancelled.push(true)});
  builder.start(character,false,{stage:'Review'});builder.handleInput({dataset:{builderPath:'name'},type:'text',value:'Cancelled generation work'});builder.cancel();
  assert.equal(cancelled.length,1);assert.equal(finished.length,0);assert.deepEqual(plain(character),before,'Cancel leaves the saved generator workspace untouched');
  builder.start(character,false,{stage:'Review'});builder.handleInput({dataset:{builderPath:'name'},type:'text',value:'Interrupted generation work'});
  const captured=reports.at(-1),entry=h.drafts.write(captured).entry;assert.ok(entry);assert.equal(captured.character.build.abilityScoreGeneration.roll.pool.length,6);
  const recovered=h.drafts.list().entries[0].record;assert.deepEqual(plain(recovered.character.build.abilityScoreGeneration),before.build.abilityScoreGeneration);
  const resumed=h.context.CharacterBuilder.create({rules:h.rules,show(){},onFinish:(saved,isNew)=>finished.push({saved,isNew})});
  recovered.character.id='recovered-score-copy';resumed.start(recovered.character,false,{stage:recovered.stage});resumed.handleAction('builder-finish',{});
  assert.equal(finished.length,1);assert.equal(finished[0].isNew,false,'a recovered existing draft retains its resource initialization semantics');
  const saved=h.State.importCharacter(h.State.exportCharacter(finished[0].saved));
  assert.deepEqual(plain(saved.build.abilityScoreGeneration),before.build.abilityScoreGeneration);assert.deepEqual(plain(saved.abilities),before.abilities);
  assert.equal(saved.resources.hp.max,31);assert.equal(saved.resources.hp.current,24);assert.equal(saved.restDice.current,1);assert.equal(saved.id,'recovered-score-copy');assert.deepEqual(plain(character),before);
});

test('recovery lists malformed generator state as unreadable and preserves the raw record for explicit discard',()=>{
  const h=setup(),entry=h.drafts.write({character:h.character,isNew:false,stage:'Abilities'}).entry,raw=JSON.parse(entry.raw);
  raw.character.build.abilityScoreGeneration={method:'invented'};const corrupted=JSON.stringify(raw);h.data.set(entry.key,corrupted);
  const result=h.drafts.list().entries[0];assert.ok(result.error);assert.equal(result.record,undefined);assert.equal(h.data.get(entry.key),corrupted);
  assert.equal(h.drafts.remove(result).removed,true);
});
