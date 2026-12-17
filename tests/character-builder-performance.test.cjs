'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('./helpers/context.cjs'),root=path.resolve(__dirname,'..');
const plain=value=>JSON.parse(JSON.stringify(value));

function setup(){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','item-views','magic-categories','magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-builder'])
    vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
  const metadata={races:[],archetypes:[],classes:[{id:'fixture-class',name:'Fixture class',hitDie:'d10',saves:[],proficiencies:{armor:'all armor; all shields'},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[
    {id:'fixture-asi',name:'Ability score improvement',level:2,details:'Increase one score by 2, or two by 1. Alternatively gain a feat.',choices:[]}
  ]}]};
  const catalog=[{key:'items',entries:[
    {entryId:'fixture-tool',name:'A fixture tool',group:'Tools',details:{}},
    {entryId:'fixture-shield',name:'Fixture shield',group:'Light shields',details:{'AC bonus':2}}
  ]}];
  const engine=context.CharacterRules.create(metadata,catalog),calls=[],shows=[],snapshots=[],finished=[];
  const rules={...engine,derive(character){calls.push(plain(character));return engine.derive(character);}};
  const builder=context.CharacterBuilder.create({rules,show:(...args)=>shows.push(args),onDraft:snapshot=>snapshots.push(plain(snapshot.character)),onFinish:character=>finished.push(plain(character))});
  const character=engine.enable(context.CharacterState.normalizeCharacter({id:'performance-fixture',name:'Fixture',level:3,abilities:{dex:14,con:12}}));
  character.build.classId='fixture-class';builder.start(character);
  return {builder,engine,calls,shows,snapshots,finished,character,html:()=>shows.at(-1)[1],action:(name,dataset={})=>builder.handleAction(name,{dataset}),reset:()=>{calls.length=0;}};
}

test('stage and option navigation derive the unchanged draft once per action',()=>{
  const h=setup();
  for(const stage of ['Class','Abilities','Features','Feats','Review']){
    h.reset();h.action('builder-step',{builderStep:stage});
    assert.equal(h.calls.length,1,stage+' navigation must share its current snapshot with rendering');
    assert.match(h.shows.at(-1)[0],new RegExp(stage+'$'));
  }
  h.action('builder-step',{builderStep:'Feats'});
  const group=h.engine.derive(h.snapshots.at(-1)).choices.find(group=>group.featureName==='Ability score improvement');
  const option=group.options.find(option=>option.name==='+2 Dexterity');
  h.reset();h.action('builder-preview-option',{optionId:option.id});
  assert.equal(h.calls.length,1,'Reading an option must reuse the action snapshot');
  assert.match(h.html(),/Choose \+2 Dexterity/);
  for(const [name,dataset] of [
    ['builder-task',{taskId:group.id}],['builder-next-choice',{}],
    ['builder-review-choice',{builderStage:'Feats',taskId:group.id}]
  ]){
    h.reset();h.action(name,dataset);assert.equal(h.calls.length,1,name+' must reuse its unchanged task calculation');
    assert.match(h.html(),/Ability score improvement/);
  }
});

test('armor preview shares current stats but freshly derives the equipped candidate',()=>{
  const h=setup();h.action('builder-step',{builderStep:'Equipment'});h.reset();
  h.action('builder-preview-item',{entryId:'fixture-shield'});
  assert.equal(h.calls.length,2,'Preview needs one current snapshot and one candidate calculation');
  assert.equal(h.calls[0].inventory.length,0);assert.equal(h.calls[1].inventory.length,1);assert.equal(h.calls[1].inventory[0].equipped,true);
  assert.match(h.html(),/If equipped: AC 14<\/strong> \(current 12\)/);
  assert.equal(h.snapshots.at(-1).inventory.length,0,'Preview never equips the real draft');
  h.builder.handleInput({dataset:{builderPath:'abilities.dex'},value:'18',type:'number'});h.reset();
  h.action('builder-preview-item',{entryId:'fixture-shield'});
  assert.equal(h.calls.length,2);assert.match(h.html(),/If equipped: AC 16<\/strong> \(current 14\)/);
});

test('accepted choices and equipment mutations render fresh stats and save the changed draft',()=>{
  const h=setup();h.action('builder-step',{builderStep:'Feats'});
  const group=h.engine.derive(h.snapshots.at(-1)).choices.find(group=>group.featureName==='Ability score improvement'),option=group.options.find(option=>option.name==='+2 Dexterity');
  h.reset();h.action('builder-choose-option',{choiceId:group.id,optionId:option.id});
  assert.ok(h.calls.some(character=>character.build.choices[group.id]?.includes(option.id)),'The changed choice must receive full candidate validation');
  assert.equal(h.engine.derive(h.snapshots.at(-1)).abilities.dex,16);
  h.action('builder-step',{builderStep:'Equipment'});h.action('builder-preview-item',{entryId:'fixture-shield'});h.action('builder-add-equip');
  assert.match(h.html(),/If equipped: AC 15<\/strong> \(current 15\)/,'After equipping, current stats must reflect the mutation');
  h.action('builder-step',{builderStep:'Review'});assert.match(h.html(),/Armor Class<\/span><p><strong>15<\/strong>/);
  h.action('builder-finish');assert.equal(h.finished[0].inventory[0].equipped,true);assert.equal(h.engine.derive(h.finished[0]).armorClass,15);
  assert.equal(h.character.inventory.length,0,'Saving the edited draft leaves the original input isolated');
});
