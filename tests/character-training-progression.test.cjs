'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const armor=()=>({key:'armor',proficiency:'armor',rebase:'current-class',tiers:[
  {id:'light',label:'Light armor',matches:['light armor'],proficiencies:['light armor'],requires:{ability:'str',minimum:12}},
  {id:'medium',label:'Medium armor',matches:['medium armor'],proficiencies:['medium armor'],requires:{ability:'str',minimum:13}},
  {id:'heavy',label:'Heavy armor',matches:['heavy armor','all armor'],proficiencies:['heavy armor'],requires:{ability:'str',minimum:14}}],terminal:{id:'block',label:'Block bonus',effects:{blockCheck:2}}});
const shield=()=>({key:'shield',proficiency:'armor',tiers:[
  {id:'light',label:'Light shields',matches:['light shields','shields'],proficiencies:['light shields']},
  {id:'heavy',label:'Heavy shields',matches:['heavy shields','all shields','all armor and shields'],proficiencies:['heavy shields']}],terminal:{id:'block',label:'Shield block bonus',effects:{equipmentRules:[{source:'Fixture shield',when:'shield',effects:{blockCheck:2}}]}}});
const experience=()=>({key:'armor',proficiency:'armor',choice:{key:'armor',label:'Next armor training benefit'},tiers:[
  {id:'medium',label:'Medium armor',matches:['medium armor'],proficiencies:['medium armor']},
  {id:'heavy',label:'Heavy armor and heavy shields',matches:['heavy armor','all armor'],proficiencies:['heavy armor and heavy shields']}],terminal:{id:'block',label:'Temporary combat block',effects:{combatBlock:1}}});
function browser(){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-training','character-automation','character-feats','character-rules']){
    const file=path.join(root,'web',name+'.js');if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),context);
  }
  return context;
}
function setup({rules={},features=[],proficiencies={},level=5,abilities={str:14},classes=[]}={}){
  const context=browser(),entries=Object.entries(rules).map(([id,rule])=>({entryId:id,name:'Renamed '+id,group:'Fixture',details:{requirements:'none'},automation:rule}));
  const metadata={races:[],archetypes:[],classes:[{id:'class',name:'Fixture class',hitDie:'d8',saves:[],proficiencies,archetypeLevels:[],features},...classes]};
  const State=context.CharacterState,engine=context.CharacterRules.create(metadata,[{key:'feats',entries}]),c=engine.enable(State.normalizeCharacter({level,abilities}));c.build.classId='class';
  const grant=(id,entry)=>{c.build.choices[id+':granted-feat']=[entry];return id+':granted-feat:'+entry;};
  return {context,State,engine,c,metadata,grant,decide:(id,key,value)=>{(c.build.featChoices[id] ||= {})[key]=Array.isArray(value)?value:[value];}};
}
const feat=(id,level=1,count=1)=>({id,name:'Feat grant '+id,level,details:'',choices:[],grantsFeat:count});

test('a generic resolver follows declared matches, ability thresholds and terminal effects',()=>{
  const context=browser();assert.ok(context.CharacterTraining,'a shared training resolver is required');
  const resolve=context.CharacterTraining.resolve,rule=armor();
  for(const [text,str,id,eligible] of [['',11,'light',false],['',12,'light',true],['light armour',12,'medium',false],['medium armor',14,'heavy',true],['all armor',8,'block',true]]){
    const actual=resolve(rule,{proficiencies:{armor:text},abilities:{str}});assert.equal(actual.id,id);assert.equal(actual.eligible,eligible);
  }
  const terminal=resolve(rule,{proficiencies:{armor:'heavy armor'},abilities:{}});assert.deepEqual(plain(terminal.effect),{blockCheck:2});
  const arbitrary={key:'craft',proficiency:'tools',tiers:[{id:'first',label:'First',matches:['apprentice kit'],proficiencies:['apprentice kit']},{id:'second',label:'Second',matches:['master kit'],proficiencies:['master kit']}],terminal:{id:'bonus',label:'Mastery',effects:{restDice:1}}};
  assert.equal(resolve(arbitrary,{proficiencies:{tools:'Master kit'},abilities:{}}).effect.restDice,1);
  assert.equal(resolve(arbitrary,{proficiencies:{tools:'Fakemaster kit'},abilities:{}}).id,'first');
});

test('earlier declared proficiency and class features advance later training regardless of source category',()=>{
  const h=setup({rules:{upgrade:{trainingProgressions:[shield()]}},features:[feat('later',3),{id:'earlier',name:'Renamed earlier feature',level:1,details:'',choices:[],automation:{proficiencies:{armor:['light shields']}}}]});
  h.grant('later','upgrade');let d=h.engine.derive(h.c);assert.match(d.proficiencies.armor,/heavy shields/);
  assert.deepEqual(plain(d.featPlan.sources.map(source=>source.id)),['earlier','later:granted-feat:upgrade']);
});

test('Warpath-style declared answers advance a later shield tier but cannot advance an earlier one',()=>{
  const training={choices:[{key:'training',label:'Training',type:'text',count:1}],effects:[{target:'proficiencies.armor',choice:'training'}]};
  const h=setup({rules:{training,upgrade:{trainingProgressions:[shield()]}},features:[feat('first',1),feat('second',3)]});
  const source=h.grant('first','training');h.decide(source,'training','light shields');h.grant('second','upgrade');assert.match(h.engine.derive(h.c).proficiencies.armor,/heavy shields/);
  h.grant('first','upgrade');const later=h.grant('second','training');h.decide(later,'training','light shields');const d=h.engine.derive(h.c);assert.doesNotMatch(d.proficiencies.armor,/heavy shields/);
});

test('sequential repeated training applies each tier once and retains stable occurrence source IDs',()=>{
  const h=setup({rules:{upgrade:{repeatLimit:100,trainingProgressions:[armor()]}},features:[feat('many',1,5)]});
  h.c.build.choices['many:granted-feat']=Array(5).fill('upgrade');const d=h.engine.derive(h.c);
  assert.match(d.proficiencies.armor,/light armor.*medium armor.*heavy armor/);assert.equal(d.effects.blockCheck,4);
  assert.deepEqual(plain(d.features.filter(row=>row.parent==='Feat').map(row=>row.id)),['many:granted-feat:upgrade','many:granted-feat:upgrade:slot:1','many:granted-feat:upgrade:slot:2','many:granted-feat:upgrade:slot:3','many:granted-feat:upgrade:slot:4']);
  h.c.abilities.str=13;const limited=h.engine.derive(h.c);assert.equal(limited.features.filter(row=>row.parent==='Feat').length,2);assert.doesNotMatch(limited.proficiencies.armor,/heavy armor/);assert.equal(h.c.build.choices['many:granted-feat'].length,5);
});

test('training ability requirements exclude their own and future ability bonuses',()=>{
  const h=setup({abilities:{str:11},rules:{upgrade:{trainingProgressions:[armor()],effects:[{add:{abilities:{str:1}}}]},later:{effects:[{add:{abilities:{str:3}}}]}},features:[feat('early',1),feat('late-grant',3)]});
  h.grant('early','upgrade');h.grant('late-grant','later');const d=h.engine.derive(h.c);assert.equal(d.abilities.str,14);assert.ok(!d.features.some(row=>row.entryId==='upgrade'));assert.doesNotMatch(d.proficiencies.armor,/light armor/);
});

test('a later acquisition at the same level cannot qualify an earlier training feat',()=>{
  const h=setup({abilities:{str:11},rules:{upgrade:{trainingProgressions:[armor()]},strength:{effects:[{add:{abilities:{str:1}}}]}},features:[feat('early',1),feat('late-grant',1)]});
  h.grant('early','upgrade');h.grant('late-grant','strength');const d=h.engine.derive(h.c);assert.equal(d.abilities.str,12);assert.ok(!d.features.some(row=>row.entryId==='upgrade'));assert.doesNotMatch(d.proficiencies.armor,/light armor/);
});

test('earlier slots in one feat grant can qualify later slots without future or self bonuses',()=>{
  const h=setup({abilities:{str:11},rules:{strength:{effects:[{add:{abilities:{str:1}}}]},upgrade:{trainingProgressions:[armor()]}},features:[feat('many',1,2)]});
  h.c.build.choices['many:granted-feat']=['strength','upgrade'];let d=h.engine.derive(h.c);assert.match(d.proficiencies.armor,/light armor/);assert.equal(d.abilities.str,12);assert.deepEqual(plain(d.choices.find(group=>group.id==='many:granted-feat').selected),['strength','upgrade']);
  h.c.build.choices['many:granted-feat']=['upgrade','strength'];d=h.engine.derive(h.c);assert.doesNotMatch(d.proficiencies.armor,/light armor/);assert.ok(!d.features.some(row=>row.entryId==='upgrade'));assert.deepEqual(plain(h.c.build.choices['many:granted-feat']),['upgrade','strength']);
});

test('same-level native declared training precedes feat acquisitions',()=>{
  const h=setup({rules:{upgrade:{trainingProgressions:[shield()]}},features:[{id:'native',name:'Native shield training',level:1,details:'',choices:[],automation:{proficiencies:{armor:['light shields']}}},feat('grant',1)]});h.grant('grant','upgrade');
  const d=h.engine.derive(h.c);assert.match(d.proficiencies.armor,/heavy shields/);assert.deepEqual(plain(d.featPlan.sources.map(source=>source.id)),['native','grant:granted-feat:upgrade']);
});

test('explicit borrowed native choices take effect at their granting acquisition instead of the native level',()=>{
  const core={groupId:'foreign-list',featureId:'foreign-feature',featureName:'Foreign choice',parent:'Foreign',ownerId:'foreign',ownerKind:'class',level:6,options:[{id:'boost',name:'Borrowed Strength',effects:{abilities:{str:1}}}]};
  const borrow={choices:[{key:'pick',label:'Borrowed choice',type:'core-option',count:1,groups:[core],availability:'catalog'}],grants:[{from:'pick',count:1,select:true}]};
  const h=setup({level:3,abilities:{str:11},rules:{borrow,upgrade:{trainingProgressions:[armor()]}},features:[feat('early',1),feat('later',3)]});h.grant('early','borrow');h.decide('early:granted-feat:borrow','pick','boost');h.grant('later','upgrade');
  let d=h.engine.derive(h.c);assert.equal(d.abilities.str,12);assert.match(d.proficiencies.armor,/light armor/);assert.equal(d.trainingBase.effects.find(item=>item.effect.abilities?.str===1).level,1);
  h.c.build.choices['early:granted-feat']=[];d=h.engine.derive(h.c);assert.ok(!d.features.some(row=>row.entryId==='upgrade'));assert.doesNotMatch(d.proficiencies.armor,/light armor/);assert.deepEqual(plain(h.c.build.featChoices['early:granted-feat:borrow'].pick),['boost']);
});

test('repeatable borrowed followups have stable grant ownership when another grant is removed',()=>{
  const core={groupId:'foreign-list',featureId:'foreign-feature',featureName:'Foreign choice',parent:'Foreign',ownerId:'foreign',ownerKind:'class',level:6,options:[{id:'repeat',name:'Repeatable tools',repeatLimit:2,automationId:'repeat'}]};
  const borrow={repeatLimit:2,choices:[{key:'pick',label:'Borrowed choice',type:'core-option',count:1,groups:[core],availability:'catalog'}],grants:[{from:'pick',count:1,select:true}]};
  const h=setup({rules:{borrow},features:[feat('early',1),feat('later',3)]});h.metadata.automation={sources:{repeat:{choices:[{key:'tool',label:'Tool',type:'text',count:1}],effects:[{target:'proficiencies.tools',choice:'tool'}]}}};
  h.grant('early','borrow');h.grant('later','borrow');h.decide('early:granted-feat:borrow','pick','repeat');h.decide('later:granted-feat:borrow','pick','repeat');let d=h.engine.derive(h.c),sources=d.featPlan.sources.filter(source=>source.optionId==='repeat');
  assert.equal(new Set(sources.map(source=>source.id)).size,2);assert.deepEqual(plain(sources.map(source=>source.slot)),[0,1]);h.decide(sources[0].id,'tool','Hammer');h.decide(sources[1].id,'tool','Saw');d=h.engine.derive(h.c);assert.match(d.proficiencies.tools,/Hammer.*Saw/);
  const survivor=sources[1].id;h.c.build.choices['early:granted-feat']=[];d=h.engine.derive(h.c);assert.equal(d.featPlan.sources.find(source=>source.optionId==='repeat').id,survivor);assert.match(d.proficiencies.tools,/Saw/);assert.doesNotMatch(d.proficiencies.tools,/Hammer/);
  h.c.build.choices['early:granted-feat']=['borrow'];assert.match(h.engine.derive(h.c).proficiencies.tools,/Hammer.*Saw/);
});

test('declared borrowed effects follow their granting slot and cannot qualify an earlier slot',()=>{
  const core={groupId:'foreign-list',featureId:'foreign-feature',featureName:'Foreign choice',parent:'Foreign',ownerId:'foreign',ownerKind:'class',level:6,options:[{id:'boost',name:'Borrowed Strength',automationId:'boost'}]};
  const borrow={choices:[{key:'pick',label:'Borrowed choice',type:'core-option',count:1,groups:[core],availability:'catalog'}],grants:[{from:'pick',count:1,select:true}]};
  const h=setup({level:3,abilities:{str:11},rules:{borrow,upgrade:{trainingProgressions:[armor()]}},features:[feat('many',1,2)]});h.metadata.automation={sources:{boost:{effects:[{add:{abilities:{str:1}}}]}}};h.decide('many:granted-feat:borrow','pick','boost');
  h.c.build.choices['many:granted-feat']=['upgrade','borrow'];let d=h.engine.derive(h.c);assert.equal(d.abilities.str,12);assert.ok(!d.features.some(row=>row.entryId==='upgrade'));
  h.c.build.choices['many:granted-feat']=['borrow','upgrade'];d=h.engine.derive(h.c);assert.match(d.proficiencies.armor,/light armor/);
});

test('a single legacy auto followup stays readable while ambiguous legacy repeated answers remain inactive',()=>{
  const core={groupId:'foreign-list',featureId:'foreign-feature',featureName:'Foreign choice',parent:'Foreign',ownerId:'foreign',ownerKind:'class',level:6,options:[{id:'repeat',name:'Repeatable tools',repeatLimit:2,automationId:'repeat'}]};
  const borrow={choices:[{key:'pick',label:'Borrowed choice',type:'core-option',count:2,groups:[core],availability:'catalog'}],grants:[{from:'pick',count:1,select:true}]};
  const h=setup({rules:{borrow},features:[feat('early',1)]});h.metadata.automation={sources:{repeat:{choices:[{key:'tool',label:'Tool',type:'text',count:1}],effects:[{target:'proficiencies.tools',choice:'tool'}]}}};h.grant('early','borrow');h.decide('early:granted-feat:borrow','pick',['repeat']);h.decide('foreign-list:repeat:slot:-1','tool','Old tool');
  let d=h.engine.derive(h.c);assert.match(d.proficiencies.tools,/Old tool/);h.decide('early:granted-feat:borrow','pick',['repeat','repeat']);d=h.engine.derive(h.c);assert.doesNotMatch(d.proficiencies.tools,/Old tool/);assert.equal(new Set(d.featPlan.sources.filter(source=>source.optionId==='repeat').map(source=>source.id)).size,2);assert.deepEqual(plain(h.c.build.featChoices['foreign-list:repeat:slot:-1'].tool),['Old tool']);
});

test('ordinary future native picks and borrowed picks keep separate acquisition dates in the same list',()=>{
  const options=[{id:'boost',name:'Strength training',repeatLimit:2,effects:{abilities:{str:1}}}],core={groupId:'native-list',featureId:'native-feature',featureName:'Native choice',parent:'Fixture class',ownerId:'class',ownerKind:'class',level:6,options};
  const borrow={choices:[{key:'pick',label:'Borrowed choice',type:'core-option',count:1,groups:[core],availability:'catalog'}],grants:[{from:'pick',count:1,select:true}]};
  const h=setup({level:6,abilities:{str:11},rules:{borrow,upgrade:{trainingProgressions:[armor()]}},features:[feat('early',1),feat('middle',3),{id:'native-feature',name:'Native choice',level:6,details:'',choices:[{id:'native-list',label:'Native choices',count:1,options}]}]});h.c.build.choices['native-list']=['boost'];h.grant('early','borrow');h.decide('early:granted-feat:borrow','pick','boost');h.grant('middle','upgrade');
  let d=h.engine.derive(h.c);assert.equal(d.abilities.str,13);assert.match(d.proficiencies.armor,/light armor/);assert.deepEqual(plain(d.trainingBase.effects.filter(item=>item.effect.abilities?.str===1).map(item=>item.level).sort()),[1,6]);
  h.c.build.choices['early:granted-feat']=[];d=h.engine.derive(h.c);assert.equal(d.abilities.str,12);assert.ok(!d.features.some(row=>row.entryId==='upgrade'));assert.doesNotMatch(d.proficiencies.armor,/light armor/);
});

test('current-class rebasing upgrades an old benefit while acquisition eligibility stays historical',()=>{
  const other={id:'other',name:'Later class',hitDie:'d8',saves:[],proficiencies:{armor:'heavy armor'},multiclassTraining:{armor:'heavy armor'},archetypeLevels:[],features:[]};
  const h=setup({rules:{upgrade:{trainingProgressions:[armor()]}},classes:[other],features:[feat('early',1)]});h.grant('early','upgrade');h.c.build.classOrder=['class','class','other','class','class'];
  const d=h.engine.derive(h.c);assert.equal(d.effects.blockCheck,2);assert.ok(d.features.some(row=>row.entryId==='upgrade'));assert.doesNotMatch(d.featPlan.proficiencies.armor.join(';'),/light armor/);
  h.c.abilities.str=11;const invalid=h.engine.derive(h.c);assert.ok(!invalid.features.some(row=>row.entryId==='upgrade'));assert.equal(invalid.effects.blockCheck || 0,0);
});

test('a rebased armor benefit uses current Strength while its original prerequisite stays historical',()=>{
  const other={id:'other',name:'Later class',hitDie:'d8',saves:[],proficiencies:{armor:'medium armor'},multiclassTraining:{armor:'medium armor'},archetypeLevels:[],features:[]};
  const h=setup({abilities:{str:12},rules:{upgrade:{trainingProgressions:[armor()]},strength:{effects:[{add:{abilities:{str:2}}}]}},classes:[other],features:[feat('early',1),feat('late-grant',4)]});h.grant('early','upgrade');h.c.build.classOrder=['class','class','other','class','class'];
  let d=h.engine.derive(h.c);assert.ok(d.features.some(row=>row.entryId==='upgrade'));assert.doesNotMatch(d.featPlan.proficiencies.armor.join(';'),/heavy armor/);
  h.grant('late-grant','strength');d=h.engine.derive(h.c);assert.equal(d.abilities.str,14);assert.match(d.featPlan.proficiencies.armor.join(';'),/heavy armor/);assert.ok(d.features.some(row=>row.entryId==='upgrade'));
  h.c.abilities.str=11;d=h.engine.derive(h.c);assert.ok(!d.features.some(row=>row.entryId==='upgrade'));
});

test('historical armor tokens advance repeated Experience grants and survive inactive choices and backups',()=>{
  const option={id:'exp',name:'Renamed armor experience',repeatLimit:100,automationId:'exp'};
  const h=setup({features:[{id:'experience',name:'Experience',level:1,details:'',choices:[{id:'experience:list',label:'Experience',count:3,options:[option]}]}]});h.metadata.automation={sources:{exp:{trainingProgressions:[experience()]}}};
  h.c.build.choices['experience:list']=['exp','exp','exp'];const sources=['experience:list:exp','experience:list:exp:slot:1','experience:list:exp:slot:2'];
  for(const [index,id] of sources.entries())h.decide(id,'armor',['medium','heavy','block'][index]);let d=h.engine.derive(h.c);assert.match(d.proficiencies.armor,/medium armor.*heavy armor and heavy shields/);assert.equal(d.effects.combatBlock,1);
  h.c.proficiencies.armor='medium armor';d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[sources[0]].inactive.armor),['medium']);assert.deepEqual(plain(h.c.build.featChoices[sources[0]].armor),['medium']);
  const saved=h.State.importCharacter(h.State.exportCharacter(h.c));saved.proficiencies.armor='';assert.equal(h.engine.derive(saved).effects.combatBlock,1);
});
