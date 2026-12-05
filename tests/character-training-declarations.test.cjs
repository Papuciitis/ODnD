'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),plain=value=>JSON.parse(JSON.stringify(value));
const identity=name=>JSON.stringify(['feats','Training fixtures',name]);
const skill=(key,label,extra={})=>({key,label,type:'skill',count:1,rankAtLeast:1,...extra});
function expertiseRule(extreme=false){return {
  repeatLimit:1,abilityIncrease:extreme,
  choices:[...(extreme?[{key:'ability',label:'Ability',type:'ability',count:1},skill('lose-skill','Lose training')]:[]),
    skill('expertise','Expertise',{excludeChoices:extreme?['lose-skill']:[],satisfiedBy:['expert-tool']}),
    {key:'expert-tool',label:'Tool expertise',type:'text',count:1,optional:true}],
  effects:[...(extreme?[{target:'abilities',choice:'ability',amount:1},{target:'removedSkills',choice:'lose-skill'}]:[]),
    {target:'skills',choice:'expertise',amount:2},...(!extreme?[{target:'skillBonuses',choice:'expertise',amount:1}]:[]),
    {target:'proficiencies.tools',choice:'expert-tool',suffix:' (expertise)'}]};}
function weaponRule(){return {repeatLimit:1,abilityIncrease:true,choices:[{key:'ability',label:'Physical ability',type:'ability',abilities:['str','dex','con'],count:1},{key:'weapon-groups',label:'Two groups',type:'weapon-group',count:2}],effects:[{target:'abilities',choice:'ability',amount:1},{target:'weaponGroups',choice:'weapon-groups'}]};}
function setup({rules=[['Unregistered expert',expertiseRule()]],grants=null,level=3,skills={Arcana:1,Nature:1}}={}){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const allItems=catalog.find(section=>section.key==='items').entries,items=[allItems.find(entry=>entry.name==='Dagger'),allItems.find(entry=>entry.details?.damage&&entry.details.type==='martial')];
  const entries=rules.map(([name,automation,requirements='none'])=>({name,group:'Training fixtures',details:{description:'Fixture rules',requirements},automation:{repeatLimit:1,abilityIncrease:false,...automation}}));
  const features=(grants || [{id:'grant',level:1,count:entries.length,names:entries.map(entry=>entry.name)}]).map(grant=>({id:grant.id,name:'Fixture grants',level:grant.level,details:'',choices:[],grantsFeat:grant.count}));
  const metadata={races:[],classes:[{id:'class',name:'Unregistered class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features}],archetypes:[]};
  const data=[{key:'items',entries:items},{key:'feats',entries}],State=context.CharacterState,engine=context.CharacterRules.create(metadata,data),c=engine.enable(State.normalizeCharacter({level,training:{skills}}));c.build.classId='class';
  for(const grant of grants || [{id:'grant',names:entries.map(entry=>entry.name)}])c.build.choices[grant.id+':granted-feat']=grant.names.map(identity);
  const source=name=>engine.derive(c).featPlan.sources.find(source=>source.name===name),decide=(source,key,value)=>{(c.build.featChoices[source.id] ||= {})[key]=Array.isArray(value)?value:[value];};
  return {context,State,engine,c,metadata,data,items,source,decide};
}

test('generic expertise accepts trained skills, tool alternatives and the existing simultaneous answers',()=>{
  const h=setup(),source=h.source('Unregistered expert');h.decide(source,'expertise','Athletics');
  let d=h.engine.derive(h.c),spec=d.featPlan.specs[source.id];assert.deepEqual(plain(spec.values.expertise),[]);assert.deepEqual(plain(spec.inactive.expertise),['Athletics']);assert.ok(spec.missing.includes('Expertise'));
  h.decide(source,'expert-tool','Smith tools');d=h.engine.derive(h.c);spec=d.featPlan.specs[source.id];assert.deepEqual(plain(spec.missing),[]);assert.match(d.proficiencies.tools,/Smith tools \(expertise\)/);
  h.decide(source,'expertise','Arcana');d=h.engine.derive(h.c);assert.equal(d.skillRanks.Arcana,2);assert.equal(d.skillBonuses.Arcana,1);assert.match(d.proficiencies.tools,/Smith tools \(expertise\)/);
  h.c.training.skills.Arcana=0;d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values.expertise),[]);assert.equal(d.skillRanks.Arcana || 0,0);
  assert.deepEqual(plain(h.c.build.featChoices[source.id].expertise),['Arcana']);
});

test('generic choice alternatives require complete active answers and exclusions preserve inactive decisions',()=>{
  const rule=expertiseRule(true);rule.choices.find(field=>field.key==='expert-tool').count=2;
  const h=setup({rules:[['Unregistered exchange',rule]],skills:{Arcana:2,Nature:1}}),source=h.source('Unregistered exchange');
  h.decide(source,'ability','wis');h.decide(source,'lose-skill','Arcana');h.decide(source,'expertise','Arcana');h.decide(source,'expert-tool',['First tool']);
  let d=h.engine.derive(h.c),spec=d.featPlan.specs[source.id];assert.deepEqual(plain(spec.values.expertise),[]);assert.deepEqual(plain(spec.inactive.expertise),['Arcana']);assert.ok(spec.missing.includes('Expertise'));assert.equal(d.skillRanks.Arcana,0);
  h.decide(source,'expert-tool',['First tool','Second tool']);d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].missing),[]);
  h.decide(source,'lose-skill','Nature');d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values.expertise),['Arcana']);assert.equal(d.skillRanks.Arcana,2);assert.equal(d.skillRanks.Nature,0);assert.equal(d.abilities.wis,11);
  const ledger=d.featPlan.training.find(item=>item.source===source.id);assert.deepEqual(plain(ledger.removedSkills),['Nature']);assert.deepEqual(plain(d.featPlan.removedSkills),['Nature']);
});

test('generic weapon training drives attacks and chronological prerequisites and keeps group answer identities',()=>{
  const h=setup({rules:[['Unregistered arms training',weaponRule()],['Unregistered martial followup',{choices:[]},'proficiency with a martial weapon']],grants:[{id:'early',level:1,count:1,names:['Unregistered arms training']},{id:'later',level:3,count:1,names:['Unregistered martial followup']}]}),source=h.source('Unregistered arms training');
  const [simple,martial]=h.items;h.c.inventory=h.items.map((entry,index)=>({id:'gear-'+index,entryId:entry.entryId,name:entry.name,equipped:true,quantity:1}));
  h.decide(source,'ability','str');h.decide(source,'weapon-groups',[simple.group,martial.group]);
  let d=h.engine.derive(h.c),spec=d.featPlan.specs[source.id];assert.deepEqual(plain(spec.values['weapon-groups']),[simple.group,martial.group]);assert.ok(d.attacks.every(attack=>attack.trained));assert.ok(d.features.some(feature=>feature.name==='Unregistered martial followup'));
  assert.deepEqual(plain(d.featPlan.training.find(item=>item.source===source.id).weaponGroups),[simple.group,martial.group]);
  const rule=h.data.find(section=>section.key==='feats').entries[0].automation;rule.choices[1].count=1;d=h.engine.derive(h.c);assert.equal(d.attacks.find(attack=>attack.inventoryId==='gear-1').trained,false);assert.ok(!d.features.some(feature=>feature.name==='Unregistered martial followup'));
  const saved=h.State.importCharacter(h.State.exportCharacter(h.c));assert.deepEqual(plain(saved.build.featChoices[source.id]['weapon-groups']),[simple.group,martial.group]);
  rule.choices[1].count=2;assert.ok(h.engine.derive(saved).features.some(feature=>feature.name==='Unregistered martial followup'));
});

test('generic skill loss reaches chronological eligibility without allowing future training to qualify an earlier feat',()=>{
  const h=setup({rules:[['Unregistered exchange',expertiseRule(true)],['Unregistered arcane followup',{choices:[]},'proficiency with Arcana']],grants:[{id:'early',level:1,count:1,names:['Unregistered exchange']},{id:'later',level:3,count:1,names:['Unregistered arcane followup']}]}),source=h.source('Unregistered exchange');
  h.decide(source,'ability','wis');h.decide(source,'lose-skill','Arcana');h.decide(source,'expertise','Nature');
  let d=h.engine.derive(h.c);assert.equal(d.skillRanks.Arcana,0);assert.equal(d.skillRanks.Nature,2);assert.ok(!d.features.some(feature=>feature.name==='Unregistered arcane followup'));
  h.c.build.choices['early:granted-feat']=[];d=h.engine.derive(h.c);assert.equal(d.skillRanks.Arcana,1);assert.ok(d.features.some(feature=>feature.name==='Unregistered arcane followup'));
  const future=setup({rules:[['Unregistered arms training',weaponRule()],['Unregistered martial followup',{choices:[]},'proficiency with a martial weapon']],grants:[{id:'early',level:1,count:1,names:['Unregistered martial followup']},{id:'later',level:3,count:1,names:['Unregistered arms training']}]}),trainer=future.source('Unregistered arms training');
  future.decide(trainer,'weapon-groups',future.items.map(entry=>entry.group));future.decide(trainer,'ability','str');d=future.engine.derive(future.c);assert.ok(!d.features.some(feature=>feature.name==='Unregistered martial followup'));
});

test('generic expertise deactivates and restores a borrowed skill without qualifying itself or using future training',()=>{
  const teaching={choices:[{key:'learned',label:'Learned skill',type:'skill',count:1}],effects:[{target:'skills',choice:'learned',amount:1}]};
  const h=setup({rules:[['Unregistered tutor',teaching],['Unregistered expert',expertiseRule()]],skills:{},grants:[{id:'early',level:1,count:1,names:['Unregistered tutor']},{id:'later',level:3,count:1,names:['Unregistered expert']}]}),tutor=h.source('Unregistered tutor'),expert=h.source('Unregistered expert');
  h.decide(tutor,'learned','Arcana');h.decide(expert,'expertise','Arcana');let d=h.engine.derive(h.c);assert.equal(d.skillRanks.Arcana,2);assert.equal(d.skillBonuses.Arcana,1);
  h.c.build.choices['early:granted-feat']=[];d=h.engine.derive(h.c);assert.equal(d.skillRanks.Arcana || 0,0);assert.equal(d.skillBonuses.Arcana,0);assert.deepEqual(plain(d.featPlan.specs[expert.id].values.expertise),[]);
  assert.deepEqual(plain(h.c.build.featChoices[expert.id].expertise),['Arcana']);
  const saved=h.State.importCharacter(h.State.exportCharacter(h.c));saved.build.choices['early:granted-feat']=[identity('Unregistered tutor')];d=h.engine.derive(saved);assert.equal(d.skillRanks.Arcana,2);assert.deepEqual(plain(d.featPlan.specs[expert.id].values.expertise),['Arcana']);
  h.c.build.choices['early:granted-feat']=[identity('Unregistered tutor')];h.metadata.classes[0].features[0].level=3;h.metadata.classes[0].features[1].level=1;d=h.engine.derive(h.c);
  assert.equal(d.skillRanks.Arcana,1);assert.equal(d.skillBonuses.Arcana,0);assert.deepEqual(plain(d.featPlan.specs[expert.id].values.expertise),[]);
});

test('multiclass training gained at level three cannot qualify expertise chosen at level one',()=>{
  const h=setup({level:4,skills:{Nature:1},grants:[{id:'early',level:1,count:1,names:['Unregistered expert']}]});
  h.metadata.classes.push({id:'late',name:'Later class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[],multiclassTraining:{skills:1,skillOptions:['Arcana']}});
  h.c.build.classOrder=['class','class','late','class'];h.c.build.classSkills.late=['Arcana'];
  const expert=h.source('Unregistered expert');h.decide(expert,'expertise','Arcana');
  let d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[expert.id].values.expertise),[]);assert.ok(d.featPlan.specs[expert.id].missing.includes('Expertise'));assert.equal(d.skillRanks.Arcana,1);assert.equal(d.skillBonuses.Arcana,0);assert.equal(d.skillRanks.Nature,1);
  h.metadata.classes[0].features[0].level=3;d=h.engine.derive(h.c);assert.equal(d.featPlan.sources.find(source=>source.id===expert.id).level,4);assert.deepEqual(plain(d.featPlan.specs[expert.id].values.expertise),['Arcana']);assert.equal(d.skillRanks.Arcana,2);assert.equal(d.skillBonuses.Arcana,1);
  h.c.build.classSkills.late=[];d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[expert.id].values.expertise),[]);assert.equal(d.skillRanks.Arcana || 0,0);assert.deepEqual(plain(h.c.build.featChoices[expert.id].expertise),['Arcana']);
  const saved=h.State.importCharacter(h.State.exportCharacter(h.c));saved.build.classSkills.late=['Arcana'];d=h.engine.derive(saved);assert.deepEqual(plain(d.featPlan.specs[expert.id].values.expertise),['Arcana']);assert.equal(d.skillRanks.Arcana,2);assert.equal(d.skillRanks.Nature,1);
});

function actualSetup(name){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});for(const file of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',file+'.js'),'utf8'),context);
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8')),entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name);
  assert.ok(entry.automation,'the actual '+name+' source must declare its complete controls');
  const State=context.CharacterState,engine=context.CharacterRules.create(metadata,catalog),c=engine.enable(State.normalizeCharacter({level:1,abilities:{int:18},training:{skills:{Arcana:1,Nature:1}}}));c.build.raceId=metadata.races.find(race=>race.name==='Human').id;c.build.classId=metadata.classes.find(cls=>cls.name==='Fighter').id;
  const group=engine.derive(c).choices.find(group=>group.kind==='feat');assert.ok(group.options.some(option=>option.id===entry.entryId));c.build.choices[group.id]=[entry.entryId];const sourceId=group.id+':'+entry.entryId;
  return {context,State,engine,c,entry,sourceId,groupId:group.id};
}

for(const [name,answers] of [['Expertise',{expertise:['Arcana'],'expert-tool':['Smith tools']}],['Extreme training',{ability:['wis'],'lose-skill':['Arcana'],expertise:['Nature'],'expert-tool':['Smith tools']}],['weapon proficiency',{ability:['dex'],'weapon-groups':['simple crossbows','martial crossbows']}],['Worldly',{languages:['First language','Second language','Third language'],'worldly-skills':['History','Nature']}]]){
  test('migrated '+name+' retains historical fields, saved answers and source-removal behavior',()=>{
    const h=actualSetup(name);h.c.build.featChoices[h.sourceId]=plain(answers);let d=h.engine.derive(h.c),spec=d.featPlan.specs[h.sourceId];assert.ok(spec.automation);assert.deepEqual(plain(spec.missing),[]);
    for(const [key,value] of Object.entries(answers))assert.deepEqual(plain(spec.values[key]),value);
    if(name==='Expertise'){assert.equal(d.skillRanks.Arcana,2);assert.equal(d.skillBonuses.Arcana,1);assert.match(d.proficiencies.tools,/Smith tools \(expertise\)/);}
    if(name==='Extreme training'){assert.equal(d.skillRanks.Arcana,0);assert.equal(d.skillRanks.Nature,2);assert.equal(d.abilities.wis,11);}
    if(name==='weapon proficiency'){assert.ok(d.weaponGroups.includes('simple crossbows'));assert.ok(d.weaponGroups.includes('martial crossbows'));assert.equal(d.abilities.dex,11);}
    if(name==='Worldly'){assert.equal(d.skillBonuses.History,1);assert.equal(d.skillBonuses.Nature,1);assert.match(d.proficiencies.languages,/Third language/);}
    const saved=h.State.importCharacter(h.State.exportCharacter(h.c));saved.build.choices[h.groupId]=[];d=h.engine.derive(saved);assert.ok(!d.featPlan.sources.some(source=>source.id===h.sourceId));assert.deepEqual(plain(saved.build.featChoices[h.sourceId]),answers);
    saved.build.choices[h.groupId]=[h.entry.entryId];assert.deepEqual(plain(h.engine.derive(saved).featPlan.specs[h.sourceId].values),plain(spec.values));
  });
}
