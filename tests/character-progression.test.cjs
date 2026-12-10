'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),metadata=require('./helpers/compiled-assets.cjs').fixture().metadata;
function setup(className='Fighter',raceName='Human',level=1){const context=vm.createContext({crypto:require('node:crypto').webcrypto});for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation', 'character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);const rules=context.CharacterRules.create(metadata,catalog),c=rules.enable(context.CharacterState.normalizeCharacter({level}));c.build.classId=metadata.classes.find(cls=>cls.name===className).id;c.build.raceId=metadata.races.find(race=>race.name===raceName).id;return {context,rules,c};}
function learn(h,name,classId=''){const entry=catalog.find(section=>section.key==='spells').entries.find(entry=>entry.name===name),entryId=h.context.RuleIdentity.entryId('spells',entry);h.c.spells.push({id:name,entryId,name,prepared:true,classId});return entryId;}
function choose(h,name){const group=h.rules.derive(h.c).choices.find(group=>group.options.some(item=>item.name===name));assert.ok(group,name+' must be selectable');const item=group.options.find(item=>item.name===name),selected=[];function add(option){for(const id of option.requires || [])add(group.options.find(item=>item.id===id));if(!selected.includes(option.id))selected.push(option.id);}add(item);h.c.build.choices[group.id]=selected;return group;}
function decisions(h,source,values){h.c.build.featChoices[source.id]=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value:[value]]));}
function spellUpgradeControls(d,name){return d.featPlan.sources.filter(source=>source.name===name).flatMap(source=>{
 const field=d.featPlan.specs[source.id]?.fields.find(field=>field.key==='spell-upgrade-target');
 return field?[{source,field}]:[];
});}
function takeFeat(h,name){const group=h.rules.derive(h.c).choices.find(group=>group.kind==='feat'),item=group.options.find(item=>item.name===name);assert.ok(item,name+' must be offered');h.c.build.choices[group.id]=[item.id];return h.rules.derive(h.c).features.find(feature=>feature.parent==='Feat' && feature.entryId===item.id);}
function builder(h){vm.runInContext(fs.readFileSync(path.join(root,'web/character-builder.js'),'utf8'),h.context);return h.context.CharacterBuilder.create({rules:h.rules,show:(_title,html)=>{h.html=html;},onFinish:saved=>{h.saved=saved;}});}
function archetype(h,name,slot=0){while(h.c.build.archetypes.length<=slot)h.c.build.archetypes.push('');h.c.build.archetypes[slot]=metadata.archetypes.find(owner=>owner.name===name).id;}

// Duplicate labels and prerequisite branches are engine scenarios. Their
// declarations are test-owned and do not depend on a published class tree.
function upgradeBranchFixture(){
 const h=setup('Fighter','Human',6),name='Fixture refinement';
 const fixture={classes:[],races:[],archetypes:[],automation:{sources:{}},
  spellProgressions:JSON.parse(JSON.stringify(metadata.spellProgressions.filter(profile=>['Disruption','Hex of Wotan'].includes(profile.name))))};
 const spells=catalog.find(section=>section.key==='spells').entries.filter(entry=>['Disruption','Hex of Wotan'].includes(entry.name));
 const first={id:'fixture-refinement-first',automationId:'fixture-refinement-first',name,details:'Choose one known hex to upgrade.',requires:[]};
 const second={...first,id:'fixture-refinement-second',automationId:'fixture-refinement-second',requires:[first.id]};
 const cls={id:'fixture-refiner',name:'Fixture refiner',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[
  {id:'fixture-refinements',name:'Fixture refinements',level:1,details:'',choices:[{id:'fixture-refinement-list',label:'Refinements',count:2,options:[first,second]}]}
 ]};
 fixture.classes.push(cls);
 for(const option of [first,second])fixture.automation.sources[option.id]={
  choices:[{key:'spell-upgrade-target',label:'Hex to upgrade',type:'owned-target',scope:'spells',filter:'upgradeable-hex',count:1}],
  grants:[{from:'spell-upgrade-target',count:1}]
 };
 h.c.build.classId=cls.id;
 h.c.build.raceId='';
 h.rules=h.context.CharacterRules.create(fixture,[{key:'spells',entries:spells}]);
 return {...h,branchName:name};
}

test('a renamed declared Jack of all trades adds its bonus to currently untrained skills',()=>{
 const h=setup('Bard','Human',4),renamed=JSON.parse(JSON.stringify(metadata));
 const bard=renamed.classes.find(owner=>owner.name==='Bard');
 const traits=bard.features.find(feature=>feature.name==='Bardic traits');
 const option=traits.choices[0].options.find(option=>option.name==='Jack of all trades');
 bard.name='Unregistered travelling performers';
 traits.name='Unregistered performer traits';
 option.name='Resourceful novice';
 delete option.choiceModel;
 h.rules=h.context.CharacterRules.create(renamed,catalog);
 const group=choose(h,option.name);
 let d=h.rules.derive(h.c),source=d.featPlan.sources.find(source=>source.name===option.name);
 assert.ok(source,'a current declaration supplies controls independently of the printed names');
 decisions(h,source,{ability:'dex'});
 d=h.rules.derive(h.c);
 assert.equal(d.abilities.dex,h.c.abilities.dex+1);
 assert.equal(d.skillBonuses.Arcana,1);
 assert.ok(d.featPlan.notes[source.id].some(note=>note.includes('+1 untrained skill checks')));
 h.c.training.skills.Arcana=1;
 assert.equal(h.rules.derive(h.c).skillBonuses.Arcana,0);
 h.c.build.choices[group.id]=[];
 d=h.rules.derive(h.c);
 assert.equal(d.skillBonuses.History,0);
 assert.equal(d.abilities.dex,h.c.abilities.dex);
});

test('removing Deep past leaves the Bard trait picker usable for another choice',()=>{
 const h=setup('Bard','elf',3),group=h.rules.derive(h.c).choices.find(group=>group.featureName==='Bardic traits'),deep=group.options.find(option=>option.name==='Deep past'),presence=group.options.find(option=>option.name==='Presence'),ui=builder(h);ui.start(h.c);ui.handleAction('builder-choose-option',{dataset:{choiceId:group.id,optionId:deep.id}});ui.handleAction('builder-remove-choice',{dataset:{choiceId:group.id,choiceSlot:'0'}});ui.handleAction('builder-choose-option',{dataset:{choiceId:group.id,optionId:presence.id}});ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});assert.deepEqual(Array.from(h.rules.derive(h.saved).choices.find(item=>item.id===group.id).selected),[presence.id]);
});





const classAllowances=[
 ['Alchemist','Brewer',0,'Brewer techniques','Distilled to perfection',[[4,1],[5,2],[6,3]]],
 ['Fighter','Guardian',1,'Guardian traits','Band of sword',[[7,1],[8,2],[9,3]]],
 ['Fighter','Bannerlord',2,'Commanding traits','Siegemaster',[[10,2],[11,2],[12,3]]],
 ['Fighter','Weapon master',1,'Master arts of the arms','Ambidextrous',[[8,2],[9,3]]],
 ['Occultist','Schemer',0,'Dark Schemes','Cold calculation',[[5,1],[6,1],[7,2]]],
];
for(const [className,owner,slot,feature,ordinary,schedule] of classAllowances)test(owner+' increases its whole list allowance at the printed levels',()=>{
 const h=setup(className,'Human',schedule[0][0]-1),current=()=>h.rules.derive(h.c).choices.find(group=>group.parent===owner && group.featureName===feature);
 archetype(h,owner,slot);
 assert.equal(current(),undefined);
 for(const [level,count] of schedule){
  h.c.level=level;
  const group=current();
  assert.equal(group.count,count,`${className} ${level} with no option selected`);
  assert.equal(group.selected.length,0);
  const option=group.options.find(item=>item.name===ordinary);
  h.c.build.choices[group.id]=[option.id];
  const selected=current();
  assert.equal(selected.count,count,`${className} ${level} with ${ordinary} selected`);
  assert.deepEqual(Array.from(selected.selected),[option.id]);
  h.c.build.choices[group.id]=[];
 }
});

for(const [monkLevel,characterLevel,count] of [[4,7,0],[5,5,2],[5,6,2],[5,7,3],[6,6,4],[6,7,5],[7,7,5]])test(`Martial techniques grants ${count} choices at Monk ${monkLevel}, character ${characterLevel}`,()=>{
 const h=setup('Monk','Human',characterLevel),fighter=metadata.classes.find(cls=>cls.name==='Fighter');
 h.c.build.classOrder=[...Array(monkLevel).fill(h.c.build.classId),...Array(characterLevel-monkLevel).fill(fighter.id)];
 archetype(h,'Martial artist');
 const current=()=>h.rules.derive(h.c).choices.find(group=>group.parent==='Martial artist' && group.featureName==='Martial techniques');
 if(!count){
  const d=h.rules.derive(h.c);
  assert.ok(d.eligibleArchetypes.some(owner=>owner.name==='Martial artist' && owner.grantedAt===4));
  assert.ok(!d.choices.some(group=>group.featureName==='Martial techniques'));
  return;
 }
 const group=current();
 assert.equal(group?.count,count);
 assert.equal(group.selected.length,0);
 const option=group.options.find(item=>item.name==='Art of the knee');
 h.c.build.choices[group.id]=[option.id];
 const selected=current();
 assert.equal(selected.count,count);
 assert.deepEqual(Array.from(selected.selected),[option.id]);
});


for(const [className,raceName,featName,fieldKey,featureName] of [['Alchemist','elf','Expanded alchemy','alchemy-tool','Tool of choice'],['Fighter','Ginasi','Mixed elemental descendant','lineage','']])test('removing a feat-provided '+className+' pick clears its source choice and keeps ordinary picks',()=>{
 const h=setup(className,raceName,3);let d=h.rules.derive(h.c),asi=d.choices.find(group=>group.label==='Ability score improvement');h.c.build.choices[asi.id]=[asi.featureId+':feat'];const feat=takeFeat(h,featName);d=h.rules.derive(h.c);let field=d.featPlan.specs[feat.id].fields.find(field=>field.key===fieldKey);assert.ok(field?.options.length);const group=d.choices.find(group=>group.options.some(option=>option.id===field.options[0].id) && (!featureName || group.featureName===featureName)),base=group.options.find(option=>!option.grantsFeat && !option.requires?.length);h.c.build.choices[group.id]=[base.id];d=h.rules.derive(h.c);field=d.featPlan.specs[feat.id].fields.find(field=>field.key===fieldKey);const extra=field.options.find(option=>option.id!==base.id);assert.ok(extra);decisions(h,feat,{[fieldKey]:extra.id,ability:'str','training-kind':'skill',training:'Arcana'});d=h.rules.derive(h.c);const current=d.choices.find(item=>item.id===group.id);assert.ok(current.selected.includes(extra.id));const ui=builder(h);ui.start(h.c);ui.handleAction('builder-remove-choice',{dataset:{choiceId:group.id,choiceSlot:String(current.selectedSlots.indexOf(extra.id))}});ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});d=h.rules.derive(h.saved);assert.equal(d.featPlan.specs[feat.id].values[fieldKey].length,0,featName+' must release the removed choice');assert.ok(!d.choices.find(item=>item.id===group.id).selected.includes(extra.id));assert.ok(d.choices.find(item=>item.id===group.id).selected.includes(base.id));assert.ok(d.features.some(source=>source.id===feat.id),'the feat itself stays selected');
});


test('a feat-granted cantrip upgrade can actually be selected before its first normal upgrade level',()=>{
 const h=setup('Druid','Human',1),entryId=learn(h,'Soulfire'),feat=takeFeat(h,'Extra cantrip upgrade');decisions(h,feat,{cantrip:entryId,ability:'wis'});const group=h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId),ui=builder(h);assert.equal(group.count,1);ui.start(h.c);ui.handleAction('builder-choose-option',{dataset:{choiceId:group.id,optionId:group.options[1].id}});ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});assert.equal(h.saved.build.choices[group.id]?.[0],group.options[1].id);
});

test('a casting-time Arcanist upgrade supplies no permanent cantrip picks',()=>{
 const h=setup('Sorcerer','Human',8),entryId=learn(h,'ward');
 archetype(h,'Arcanist');choose(h,'upgraded cantrip (1)');
 const d=h.rules.derive(h.c);
 assert.ok(d.choices.some(group=>group.featureName==='Secret metamagics' && group.selected.some(id=>group.options.some(option=>option.id===id && option.name==='upgraded cantrip (1)'))));
 assert.ok(!d.choices.some(group=>group.label==='Choose cantrip to upgrade'));
 assert.ok(!d.featPlan.sources.some(source=>source.name==='upgraded cantrip (1)' && d.featPlan.specs[source.id]?.fields.some(field=>field.choiceType==='owned-target')));
 assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,1);
});

test('unregistered feature prose supplies no selected spell targets or universal picks',()=>{
 const h=setup('Fighter','Human',5),entryId=learn(h,'ward'),fixture=JSON.parse(JSON.stringify(metadata));
 fixture.classes.find(owner=>owner.name==='Fighter').features.push(
  {id:'unknown-target',name:'Unregistered target',level:1,details:'Gain a cantrip upgrade.',choices:[]},
  {id:'unknown-global',name:'Unregistered group',level:1,details:'Upgrade every cantrip you know once.',choices:[]});
 h.rules=h.context.CharacterRules.create(fixture,catalog);
 const d=h.rules.derive(h.c);
 assert.ok(!d.choices.some(group=>group.label==='Choose cantrip to upgrade'));
 assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,1);
});

test('a renamed native spell option uses its declared effect at character level 9 and withdraws it when removed',()=>{
 const h=setup('Wizard','Human',8),entryId=learn(h,'ward'),fixture=JSON.parse(JSON.stringify(metadata));
 const profile=fixture.spellProgressions.find(item=>item.entryId===entryId),option=profile.options[3];
 profile.name='Lantern prayer';option.name=option.details=option.ownDetails='Breathe in the light.';
 const fighter=fixture.classes.find(owner=>owner.name==='Fighter');
 h.c.build.classOrder=[...Array(5).fill(h.c.build.classId),...Array(3).fill(fighter.id)];
 h.rules=h.context.CharacterRules.create(fixture,catalog);
 h.c.build.choices[profile.id]=[option.id];
 assert.equal(h.rules.derive(h.c).deathSaveBonus,1);
 h.c.level=9;h.c.build.classOrder.push(fighter.id);
 assert.equal(h.rules.derive(h.c).deathSaveBonus,2);
 h.c.build.choices[profile.id]=[];
 assert.equal(h.rules.derive(h.c).deathSaveBonus,0);
 h.c.build.choices[profile.id]=[option.id];
 h.c.spells=[];
 assert.equal(h.rules.derive(h.c).deathSaveBonus,0);
});

function strengthUpgradeFixture(h,classId=''){
 const entryId=learn(h,'ward',classId),fixture=JSON.parse(JSON.stringify(metadata));
 const profile=fixture.spellProgressions.find(item=>item.entryId===entryId),option=profile.options[3];
 fixture.automation.sources[option.automationId].effects=[{add:{abilities:{str:5}}}];
 h.rules=h.context.CharacterRules.create(fixture,catalog);
 return {profile,option};
}

test('a level-5 native spell choice cannot qualify an ancestry feat acquired at level 1',()=>{
 const h=setup('Fighter','Human',5),{profile,option}=strengthUpgradeFixture(h);
 const trait=metadata.races.find(owner=>owner.id===h.c.build.raceId).traits.find(feature=>feature.name==='Extra Feat');
 const feat=catalog.find(row=>row.key==='feats').entries.find(entry=>entry.name==='Armor proficiency');
 const featId=h.context.RuleIdentity.entryId('feats',feat);
 h.c.build.choices[trait.id+':granted-feat']=[featId];
 h.c.build.choices[profile.id]=[option.id];
 let d=h.rules.derive(h.c);
 assert.equal(d.abilities.str,15);
 assert.ok(!d.features.some(source=>source.entryId===featId));
 assert.equal(d.choices.find(group=>group.id===profile.id).slotOrigins[0].level,5);
 h.c.level=9;h.c.build.choices[profile.id].push(profile.options[0].id);
 d=h.rules.derive(h.c);
 assert.deepEqual(Array.from(d.choices.find(group=>group.id===profile.id).slotOrigins,origin=>origin.level),[5,9]);
});

test('an earlier bonus spell-upgrade pick preserves its source when the level-5 native slot opens',()=>{
 const h=setup('Wizard','Human',1),{profile,option}=strengthUpgradeFixture(h,h.c.build.classId);
 const grantingFeat=takeFeat(h,'Extra cantrip upgrade');
 decisions(h,grantingFeat,{cantrip:profile.entryId,ability:'dex'});
 h.c.build.choices[profile.id]=[option.id];
 let d=h.rules.derive(h.c),upgrades=d.choices.find(group=>group.id===profile.id);
 assert.equal(upgrades.slotOrigins[0].level,1);
 assert.equal(upgrades.slotOrigins[0].source,grantingFeat.id);
 h.c.level=3;
 const asi=h.rules.derive(h.c).choices.find(group=>group.label==='Ability score improvement');
 h.c.build.choices[asi.id]=[asi.featureId+':feat'];
 d=h.rules.derive(h.c);
 const featGroup=d.choices.find(group=>group.kind==='feat' && group.featureId===asi.featureId);
 const armor=featGroup.options.find(item=>item.name==='Armor proficiency');
 assert.ok(armor);
 h.c.build.choices[featGroup.id]=[armor.id];
 h.c.level=5;
 d=h.rules.derive(h.c);upgrades=d.choices.find(group=>group.id===profile.id);
 assert.equal(upgrades.count,2);
 assert.equal(upgrades.slotOrigins[0].source,grantingFeat.id);
 h.c.build.choices[profile.id].push(profile.options[0].id);
 d=h.rules.derive(h.c);upgrades=d.choices.find(group=>group.id===profile.id);
 assert.equal(upgrades.slotOrigins[0].level,1);
 assert.equal(upgrades.slotOrigins[0].source,grantingFeat.id);
 assert.equal(upgrades.slotOrigins[1].level,5);
 assert.ok(d.features.some(source=>source.entryId===armor.id && source.groupId===featGroup.id));
});

test('withdrawing and restoring the early Ward bonus preserves the native choice and its effects',()=>{
 const h=setup('Wizard','Human',1),entryId=learn(h,'ward',h.c.build.classId);
 const feat=takeFeat(h,'Extra cantrip upgrade'),profile=metadata.spellProgressions.find(item=>item.entryId===entryId);
 const bonus=profile.options[3].id,native=profile.options[0].id;
 decisions(h,feat,{cantrip:entryId,ability:'dex'});
 h.c.level=5;h.c.build.choices[profile.id]=[bonus,native];
 const State=h.context.CharacterState;
 h.c=State.importCharacter(State.exportCharacter(h.rules.reconcile(h.c)));
 const spellGroup=d=>d.choices.find(group=>group.id===profile.id);
 let d=h.rules.derive(h.c);
 assert.deepEqual(Array.from(spellGroup(d).slotOrigins,origin=>origin.level),[1,5]);
 assert.deepEqual(Array.from(spellGroup(d).selected),[bonus,native]);
 assert.equal(d.deathSaveBonus,1);
 decisions(h,feat,{cantrip:[],ability:'dex'});
 d=h.rules.derive(h.c);
 assert.equal(spellGroup(d).count,1);
 assert.deepEqual(Array.from(spellGroup(d).selected),[native]);
 assert.equal(d.deathSaveBonus,0);
 h.c=h.rules.reconcile(h.c);
 decisions(h,feat,{cantrip:entryId,ability:'dex'});
 d=h.rules.derive(h.c);
 assert.deepEqual(Array.from(spellGroup(d).selected),[bonus,native]);
 assert.equal(d.deathSaveBonus,1);
 h.c.level=4;
 assert.deepEqual(Array.from(spellGroup(h.rules.derive(h.c)).selected),[bonus]);
 h.c.level=5;
 assert.deepEqual(Array.from(spellGroup(h.rules.derive(h.c)).selected),[bonus,native]);
});

test('the builder writes and removes spell upgrades in the displayed owner slots',()=>{
 const h=setup('Wizard','Human',1),entryId=learn(h,'ward',h.c.build.classId);
 const feat=takeFeat(h,'Extra cantrip upgrade'),profile=metadata.spellProgressions.find(item=>item.entryId===entryId);
 const bonus=profile.options[3].id,native=profile.options[0].id;
 decisions(h,feat,{cantrip:entryId,ability:'dex'});
 h.c.build.choices[profile.id]=[bonus];
 h.c=h.rules.reconcile(h.c);h.c.level=5;
 const ui=builder(h);
 const finish=()=>{ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});};
 ui.start(h.c);
 ui.handleAction('builder-choose-option',{dataset:{choiceId:profile.id,optionId:native}});
 finish();
 const selected=()=>Array.from(h.rules.derive(h.saved).choices.find(group=>group.id===profile.id).selected);
 assert.deepEqual(selected(),[bonus,native]);
 h.c=h.saved;decisions(h,feat,{cantrip:[],ability:'dex'});
 ui.start(h.saved);
 ui.handleAction('builder-remove-choice',{dataset:{choiceId:profile.id,choiceSlot:'0'}});
 finish();
 assert.deepEqual(selected(),[]);
 h.c=h.saved;
 decisions(h,feat,{cantrip:entryId,ability:'dex'});
 assert.deepEqual(selected(),[bonus]);
});

function wardChoiceRules(h,profile,withFeat){
 const fixture={spellProgressions:[profile],automation:metadata.automation};
 if(withFeat){
  fixture.classes=metadata.classes.filter(item=>item.id===h.c.build.classId);
  fixture.races=metadata.races.filter(item=>item.id===h.c.build.raceId);
 }
 const fixtureCatalog=catalog.filter(section=>section.key==='spells' || withFeat && section.key==='feats').map(section=>({
  ...section,entries:section.entries.filter(entry=>entry.name==='ward' || entry.name==='Extra cantrip upgrade')
 }));
 return h.context.CharacterRules.create(fixture,fixtureCatalog);
}

function orderedSpell(level=9,levels=[5,9],withFeat=false){
 const h=setup('Wizard','Human',level),entryId=learn(h,'ward',withFeat?h.c.build.classId:'');
 const profile=structuredClone(metadata.spellProgressions.find(item=>item.entryId===entryId));
 const option=(id,name,extra={})=>({id,name,ownDetails:name+' printed rules.\n\nSecond paragraph.',repeatLimit:1,...extra});
 Object.assign(profile,{label:'Ward refinements',intro:'Printed introductory rules.',levels,options:[
  option('five','Five',{repeatLimit:2,excludes:['six','seven']}),
  option('six','Six'),
  option('seven','Seven',{excludes:['five']}),
  option('dependent','Dependent',{requires:['five']}),
  option('open','Open',{repeatLimit:null})
 ]});
 h.rules=wardChoiceRules(h,profile,withFeat);
 const current=()=>h.rules.derive(h.c).choices.find(item=>item.id===profile.id);
 const ui=builder(h);
 const action=(name,data)=>ui.handleAction('builder-'+name,{dataset:{choiceId:profile.id,...data}});
 const pick=id=>action('choose-option',{optionId:id});
 const remove=index=>action('remove-choice',{choiceSlot:String(index)});
 const indexed=(index,value)=>ui.handleChange({dataset:{builderChoice:profile.id,builderChoiceIndex:String(index)},value});
 function edit(work){
  ui.start(h.c);work();action('step',{builderStep:'Review'});action('finish');h.c=h.saved;
  return Array.from(current().selected);
 }
 return Object.assign(h,{profile,current,edit,action,pick,remove,indexed});
}

test('ordered spell exclusions apply only in the candidate direction, including repeats',()=>{
 const h=orderedSpell(9,[5,5,9,9]);
 assert.deepEqual(h.edit(()=>{h.pick('five');h.pick('five');h.pick('six');h.pick('five');h.pick('seven');}),['five','five','six']);
 assert.deepEqual(Array.from(h.c.build.choices[h.profile.id]),['five','five','six']);
 assert.match(h.current().options.find(item=>item.id==='five').unavailableReason,/Six/);
 const exported=h.context.CharacterState.exportCharacter(h.c);
 h.c=h.context.CharacterState.importCharacter(exported);
 assert.deepEqual(Array.from(h.current().selected),['five','five','six']);
 assert.deepEqual(h.edit(()=>{h.remove(0);h.pick('five');}),['five','six']);
});

for(const [first,blocked] of [['six','five'],['seven','five'],['five','seven']])test(`ordered spell derivation keeps ${first} and rejects later ${blocked} even in an earlier slot`,()=>{
 const h=orderedSpell(),id=h.profile.id;
 h.c.build.choices[id]=[blocked,first];
 h.c.build.choices[id+'-sources']=['level:5:0','level:9:0'];
 h.c.build.choices[id+'-order']=['level:9:0','level:5:0'];
 assert.deepEqual(Array.from(h.current().selected),[first]);
 assert.equal(h.current().invalid,true);
});

test('indexed spell edits cannot acquire a locked option and a renewed prerequisite requires reselection',()=>{
 const h=orderedSpell(9,[5,5,9]);
 assert.deepEqual(h.edit(()=>h.indexed(0,'dependent')),[]);
 assert.ok(!h.c.build.choices[h.profile.id]?.includes('dependent'));
 assert.deepEqual(h.edit(()=>{h.indexed(2,'five');h.indexed(0,'dependent');}),['dependent','five']);
 assert.deepEqual(h.edit(()=>{h.indexed(2,'six');h.indexed(1,'five');}),['six']);
 assert.deepEqual(h.edit(()=>{h.indexed(2,'five');}),['five']);
 assert.deepEqual(h.edit(()=>{h.indexed(0,'dependent');}),['dependent','five']);
});

test('granted spell picks keep their acquisition order while granted or native owners are parked',()=>{
 const h=orderedSpell(5,[5],true),id=h.profile.id,feat=takeFeat(h,'Extra cantrip upgrade');
 decisions(h,feat,{cantrip:[],ability:'dex'});
 assert.deepEqual(h.edit(()=>h.pick('five')),['five']);
 decisions(h,feat,{cantrip:h.profile.entryId,ability:'dex'});
 assert.deepEqual(h.edit(()=>h.pick('six')),['six','five']);
 assert.equal(h.current().slotOrigins[0].source,feat.id);
 const originalOrder=Array.from(h.c.build.choices[id+'-order']);
 decisions(h,feat,{cantrip:[],ability:'dex'});
 assert.deepEqual(h.edit(()=>{}),['five']);
 assert.deepEqual(Array.from(h.c.build.choices[id+'-order']),originalOrder);
 decisions(h,feat,{cantrip:h.profile.entryId,ability:'dex'});
 assert.deepEqual(h.edit(()=>{}),['six','five']);
 h.c.level=4;
 assert.deepEqual(h.edit(()=>{}),['six']);
 h.c.level=5;
 assert.deepEqual(h.edit(()=>{}),['six','five']);
});

test('a restoring grant keeps priority over a later incompatible native pick',()=>{
 const h=orderedSpell(1,[5],true),feat=takeFeat(h,'Extra cantrip upgrade');
 decisions(h,feat,{cantrip:h.profile.entryId,ability:'dex'});
 assert.deepEqual(h.edit(()=>h.pick('six')),['six']);
 h.c.level=5;
 decisions(h,feat,{cantrip:[],ability:'dex'});
 assert.deepEqual(h.edit(()=>h.pick('five')),['five']);
 decisions(h,feat,{cantrip:h.profile.entryId,ability:'dex'});
 assert.deepEqual(Array.from(h.current().selected),['six']);
 assert.equal(h.current().invalid,true);
});

for(const first of ['native','grant'])test(`the earlier ${first} Ward pick keeps its solo upgrade when its slot returns`,()=>{
 const h=setup('Wizard','Human',5),entryId=learn(h,'ward',h.c.build.classId);
 const profile=metadata.spellProgressions.find(item=>item.entryId===entryId);
 h.rules=wardChoiceRules(h,profile,true);
 const feat=takeFeat(h,'Extra cantrip upgrade');
 const option=profile.options.find(item=>/bonus to death saves/.test(item.ownDetails));
 const grant=active=>decisions(h,feat,{cantrip:active?entryId:[],ability:'dex'});
 function pick(index){
  const ui=builder(h);
  ui.start(h.c);
  if(index===undefined)ui.handleAction('builder-choose-option',{dataset:{choiceId:profile.id,optionId:option.id}});
  else ui.handleChange({dataset:{builderChoice:profile.id,builderChoiceIndex:String(index)},value:option.id});
  ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});
  ui.handleAction('builder-finish',{});
  h.c=h.saved;
 }
 function check(expected,expectedLevel,expectedSource){
  const d=h.rules.derive(h.c),group=d.choices.find(item=>item.id===profile.id);
  assert.deepEqual(Array.from(group.selectedSlots),expected);
  const origin=group.slotOrigins[group.selectedSlots.indexOf(option.id)];
  assert.equal(origin.level,expectedLevel);
  assert.equal(origin.source,expectedSource);
  assert.equal(d.deathSaveBonus,1);
 }
 const nativeFirst=first==='native';
 h.c.level=nativeFirst?5:4;
 grant(!nativeFirst);
 pick();
 check([option.id],nativeFirst?5:1,nativeFirst?'':feat.id);
 h.c.level=nativeFirst?4:5;
 grant(nativeFirst);
 pick(0);
 check([option.id],nativeFirst?1:5,nativeFirst?feat.id:'');
 h.c.level=5;
 grant(true);
 const State=h.context.CharacterState;
 h.c=State.importCharacter(State.exportCharacter(h.rules.reconcile(h.c)));
 check(nativeFirst?['',option.id]:[option.id,''],nativeFirst?5:1,nativeFirst?'':feat.id);
});

test('an unrestricted repeat can fill the full spell choice allowance',()=>{
 const h=orderedSpell(5,Array(103).fill(5));
 h.c.build.choices[h.profile.id]=Array(102).fill('open');
 assert.equal(h.current().selected.length,102);
 assert.equal(h.edit(()=>h.pick('open')).length,103);
});

test('the spell upgrade chooser shows the list name and each option’s full printed description',()=>{
 const h=orderedSpell();
 const entryId=learn(h,'arcane inscription');
 h.rules.metadata.spellProgressions.push({...h.profile,id:'other-upgrade-list',entryId,name:'arcane inscription'});
 h.edit(()=>{
  h.action('step',{builderStep:'Spells'});
  h.action('spell-workspace',{spellWorkspace:'upgrades'});
  h.action('preview-option',{optionId:'five'});
  assert.match(h.html,/ward · Ward refinements/i);
  assert.match(h.html,/arcane inscription · Ward refinements/i);
  assert.match(h.html,/Printed introductory rules\./);
  assert.match(h.html,/Five printed rules\.\s+Second paragraph\./);
  assert.doesNotMatch(h.html,/\bexcludes\b|\brepeatLimit\b/);
 });
});

test('leveled spell upgrades use total skill bonuses and remain selectable through save and recovery',()=>{
 const h=setup('Cleric','Human',5),entryId=learn(h,'Seanse of prayer');
 const entry=catalog.find(section=>section.key==='spells').entries.find(entry=>entry.entryId===entryId);
 const profile={id:'prayer-upgrades',entryId,name:entry.name,kind:'spell',label:'Upgrades',intro:entry.spellUpgrades.meta.desc,source:entry.details.upgrades,levels:[],automatic:[],
   skillUnlock:{skill:'Religion',bonuses:[7,10,13]},options:entry.spellUpgrades.items.map(item=>({id:item.id,name:item.name,details:item.desc,ownDetails:item.desc,repeatLimit:1}))};
 h.rules=h.context.CharacterRules.create({spellProgressions:[profile]},catalog);
 h.c.abilities.int=10;h.c.training.skills.Religion=1;h.c.training.skillBonuses.Religion=3;
 const current=()=>h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId);
 for(const [adjustment,count] of [[3,0],[4,1],[6,1],[7,2],[9,2],[10,3]]){
   h.c.training.skillBonuses.Religion=adjustment;assert.equal(current().count,count,'Religion bonus '+(adjustment+3));
 }
 h.c.training.skillBonuses.Religion=4;
 const ui=builder(h);ui.start(h.c);
 ui.handleAction('builder-step',{dataset:{builderStep:'Spells'}});
 ui.handleAction('builder-spell-workspace',{dataset:{spellWorkspace:'upgrades'}});
 assert.match(h.html,/<h2>Spell upgrades<\/h2>/);
 assert.match(h.html,/Seanse of prayer/);
 assert.doesNotMatch(h.html,/Cantrip &amp; hex upgrades/);
 ui.handleAction('builder-choose-option',{dataset:{choiceId:profile.id,optionId:profile.options[0].id}});
 ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});
 h.c=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(h.saved));
 assert.deepEqual(Array.from(current().selected),[profile.options[0].id]);
 h.c.training.skillBonuses.Religion=3;assert.equal(current().selected.length,0);
 h.c.training.skillBonuses.Religion=10;assert.deepEqual(Array.from(current().selected),[profile.options[0].id]);
 assert.equal(current().count,3);
 h.c.spells=[];assert.equal(current(),undefined);
});

test('Truly Inspiring grants a usable Bard upgrade outside the ASI schedule and revokes it with its source',()=>{
 const h=setup('Bard','Human',2),source=choose(h,'Truly Inspiring');let d=h.rules.derive(h.c),group=d.choices.find(group=>group.featureName==='Inspiration dice upgrade');assert.equal(group.count,2);h.c.build.choices[group.id]=[group.options[0].id,group.options[0].id];d=h.rules.derive(h.c);assert.equal(d.choices.find(item=>item.id===group.id).selected.length,2);h.c.build.choices[source.id]=[];assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,1);h.c.build.choices[source.id]=[source.options.find(item=>item.name==='Truly Inspiring').id];assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,2);
});

test('cantrip repeats share one cap across normal, feat and class grants and survive backups',()=>{
 const h=setup('Druid','Human',7),entryId=learn(h,'Soulfire',h.c.build.classId),feat=takeFeat(h,'Extra cantrip upgrade');decisions(h,feat,{cantrip:entryId,ability:'wis'});let group=h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId),repeat=group.options[1].id;h.c.build.choices[group.id]=[repeat,repeat,repeat];group=h.rules.derive(h.c).choices.find(item=>item.id===group.id);assert.equal(group.count,3);assert.equal(group.selected.length,2);assert.ok(group.invalid);h.c.build.choices[group.id][2]=group.options[0].id;const State=h.context.CharacterState,saved=State.importCharacter(State.exportCharacter(h.rules.reconcile(h.c)));assert.equal(h.rules.derive(saved).choices.find(item=>item.id===group.id).selected.length,3);assert.equal(h.rules.derive(saved).spellProgressions.find(profile=>profile.entryId===entryId).selected.filter(id=>id===repeat).length,2);
});

test('an explicitly repeatable hex target can receive both upgrades, including two identical upgrades',()=>{
 const h=setup('Rogue','Human',6),entryId=learn(h,'Disruption');
 archetype(h,'Shadow');const native=choose(h,'Special darkness');
 const [{source,field}]=spellUpgradeControls(h.rules.derive(h.c),'Special darkness');
 assert.equal(field.count,2);assert.equal(field.repeat,true);
 decisions(h,source,{[field.key]:[entryId,entryId]});
 let d=h.rules.derive(h.c),group=d.choices.find(group=>group.spellEntryId===entryId);
 assert.equal(group.count,2);
 h.c.build.choices[group.id]=[group.options[0].id,group.options[0].id];
 d=h.rules.derive(h.c);
 assert.equal(d.choices.find(item=>item.id===group.id).selected.length,2);
 assert.ok(!d.warnings.some(warning=>/did not reach a stable/.test(warning)));
 h.c.build.choices[native.id]=[];
 assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).count,0);
});

test('withdrawing one repeated hex target retains the other target slot’s own pick',()=>{
 const h=setup('Rogue','Human',6),entryId=learn(h,'Disruption');
 archetype(h,'Shadow');choose(h,'Special darkness');
 const [{source,field}]=spellUpgradeControls(h.rules.derive(h.c),'Special darkness');
 decisions(h,source,{[field.key]:[entryId,entryId]});
 const upgrades=d=>d.choices.find(group=>group.spellEntryId===entryId);
 const group=upgrades(h.rules.derive(h.c)),[first,second]=group.options;
 h.c.build.choices[group.id]=[first.id,second.id];
 h.c=h.rules.reconcile(h.c);
 decisions(h,source,{[field.key]:['',entryId]});
 assert.deepEqual(Array.from(upgrades(h.rules.derive(h.c)).selected),[second.id]);
 decisions(h,source,{[field.key]:[entryId,entryId]});
 assert.deepEqual(Array.from(upgrades(h.rules.derive(h.c)).selected),[first.id,second.id]);
});

test('separate level grants can target the same hex again and retain its repeated upgrade choices',()=>{
 const h=setup('Rogue','Human',8),entryId=learn(h,'Disruption'),fighter=metadata.classes.find(owner=>owner.name==='Fighter');
 archetype(h,'Shadow');choose(h,'Specialized hexes');
 const [{source,field}]=spellUpgradeControls(h.rules.derive(h.c),'Specialized hexes');
 decisions(h,source,{[field.key]:Array(3).fill(entryId)});
 for(const [rogueLevel,picks] of [[4,1],[5,2],[6,3]]){
  h.c.build.classOrder=[...Array(rogueLevel).fill(h.c.build.classId),...Array(8-rogueLevel).fill(fighter.id)];
  const d=h.rules.derive(h.c);
  assert.equal(spellUpgradeControls(d,'Specialized hexes')[0].field.count,picks);
  assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,picks);
 }
 const group=h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId);
 h.c.build.choices[group.id]=Array(3).fill(group.options[0].id);
 assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,3);
});

test('a saved spell-upgrade target stays bound when its granting class choice moves to another slot',()=>{
 const h=upgradeBranchFixture(),entryId=learn(h,'Disruption'),native=choose(h,h.branchName);
 const [{source,field}]=spellUpgradeControls(h.rules.derive(h.c),h.branchName);
 decisions(h,source,{[field.key]:entryId});
 h.c.build.choices[native.id]=['',...h.c.build.choices[native.id]];
 const d=h.rules.derive(h.c);
 assert.equal(spellUpgradeControls(d,h.branchName)[0].source.id,source.id);
 assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,1);
});

test('Bounty hunter repeats keep independent decisions when an earlier copy is removed and restored',()=>{
 const h=setup('Ranger','Human',4);archetype(h,'Bounty hunter');let d=h.rules.derive(h.c),group=d.choices.find(group=>group.parent==='Bounty hunter' && group.featureName==='Experience'),item=group.options[0];h.c.build.choices[group.id]=[item.id,item.id,item.id];d=h.rules.derive(h.c);const sources=d.featPlan.sources.filter(source=>source.groupId===group.id);assert.equal(new Set(sources.map(source=>source.id)).size,3);for(const [index,source] of sources.entries())decisions(h,source,{skills:['Arcana','History','Medicine'][index],language:'Language '+index});d=h.rules.derive(h.c);assert.equal(d.skillRanks.Arcana,1);assert.equal(d.skillRanks.History,1);assert.equal(d.skillRanks.Medicine,1);h.c.build.choices[group.id][0]='';d=h.rules.derive(h.c);assert.equal(d.skillRanks.Arcana || 0,0);assert.equal(d.skillRanks.History,1);assert.equal(d.skillRanks.Medicine,1);h.c.build.choices[group.id][0]=item.id;const saved=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(h.rules.reconcile(h.c)));assert.equal(h.rules.derive(saved).featPlan.specs[sources[2].id].values.language[0],'Language 2');
});

test('Bounty hunter records the qualifying WIS cantrip or major hex and withdraws a replaced spell',()=>{
 const h=setup('Ranger','Human',4);archetype(h,'Bounty hunter');
 const group=choose(h,'learn a cantrip of a class of magic that you know the least cantrips from');
 let d=h.rules.derive(h.c);
 const source=d.featPlan.sources.find(source=>source.groupId===group.id);
 const cantrip=metadata.spellProgressions.find(profile=>profile.name==='Soulfire').entryId;
 decisions(h,source,{learning:'cantrip','learn-cantrip':cantrip});
 d=h.rules.derive(h.c);
 assert.ok(d.featPlan.spells.some(row=>row.entryId===cantrip && row.castingAbility==='wis'));
 h.c=h.rules.reconcile(h.c);
 decisions(h,source,{learning:'hex'});
 d=h.rules.derive(h.c);
 const field=d.featPlan.specs[source.id].fields.find(field=>field.key==='learn-hex');
 assert.match(field.label,/all cantrip tradition counts are equal/);
 const major=field.options[0].id;
 decisions(h,source,{learning:'hex','learn-hex':major});
 const saved=h.rules.reconcile(h.c);
 assert.ok(!saved.spells.some(row=>row.entryId===cantrip));
 assert.ok(saved.spells.some(row=>row.entryId===major && row.castingAbility==='wis'));
});

test('Bard Extra proficiencies grants skill, language, instrument and tool pairs from the ordinary follow-up',()=>{
 const h=setup('Bard','Human',2),group=choose(h,'Extra proficiencies');
 const source=h.rules.derive(h.c).featPlan.sources.find(source=>source.groupId===group.id);
 decisions(h,source,{'training-kind':['skill','language'],skills:'Arcana',languages:'Cant'});
 let d=h.rules.derive(h.c);
 assert.equal(d.featPlan.specs[source.id].missing.length,0);
 assert.equal(d.skillRanks.Arcana,1);assert.match(d.proficiencies.languages,/Cant/);
 decisions(h,source,{'training-kind':['instrument','tool'],instruments:'Tabor',tools:'Cartographer’s tools'});
 d=h.rules.derive(h.c);
 assert.equal(d.featPlan.specs[source.id].missing.length,0);
 assert.match(d.proficiencies.tools,/Tabor/);assert.match(d.proficiencies.tools,/Cartographer’s tools/);
 assert.equal(d.skillRanks.Arcana || 0,0);assert.doesNotMatch(d.proficiencies.languages,/Cant/);
});

test('Bard Extra proficiencies counts only distinct new skills and distinct text in each category',()=>{
 const h=setup('Bard','Human',2),group=choose(h,'Extra proficiencies');
 h.c.training.skills.History=1;
 const source=h.rules.derive(h.c).featPlan.sources.find(source=>source.groupId===group.id);
 const resolve=(kind,field,first,second)=>{
  decisions(h,source,{'training-kind':[kind,kind],[field]:[first,second]});
  const d=h.rules.derive(h.c);
  return {d,spec:d.featPlan.specs[source.id]};
 };
 let result=resolve('skill','skills','History','Arcana');
 assert.equal(result.spec.missing.length,1);
 assert.ok(!result.spec.fields.find(field=>field.key==='skills').options.some(option=>option.id==='History'));
 assert.equal(result.d.skillRanks.History,1);
 assert.equal(result.d.skillRanks.Arcana,1);
 result=resolve('skill','skills','Arcana','Arcana');
 assert.equal(result.spec.missing.length,1);
 assert.deepEqual(Array.from(result.spec.values.skills),['Arcana']);
 result=resolve('skill','skills','Arcana','Nature');
 assert.equal(result.spec.missing.length,0);
 assert.equal(result.d.skillRanks.Arcana,1);
 assert.equal(result.d.skillRanks.Nature,1);
 result=resolve('language','languages','Cant','cANT');
 assert.equal(result.spec.missing.length,1);
 assert.match(result.d.proficiencies.languages,/Cant/);
 assert.doesNotMatch(result.d.proficiencies.languages,/cANT/);
 h.c.build.choices[group.id]=[];
 assert.doesNotMatch(h.rules.derive(h.c).proficiencies.languages,/Cant/i);
});

test('Stormblade and Scholar upgrade lists enforce the corresponding invocation or school',()=>{
 for(const [cls,owner,level,slot,sourceName,pick,targetName] of [['Barbarian','Stormblade',11,1,'Storm aspect invocation','Weapon invocation','Greater invocations'],['Wizard','Scholar',4,0,'Arcane school','Abjuration','Arcane school secret']]){
  const h=setup(cls,'Human',level);archetype(h,owner,slot);choose(h,pick);let d=h.rules.derive(h.c),group=d.choices.find(group=>group.featureName===targetName),unlocked=group.options.filter(option=>!option.unavailableReason),locked=group.options.find(option=>option.unavailableReason);assert.ok(unlocked.length && locked);h.c.build.choices[group.id]=[locked.id];assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,0);h.c.build.choices[group.id]=[unlocked[0].id];assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,1);
 }
});

test('automatic class upgrades follow owned abilities instead of offering every upgraded ability',()=>{
 const h=setup('Sorcerer','Human',7);archetype(h,'Warmage');const source=choose(h,'Arcane blink');let d=h.rules.derive(h.c),group=d.choices.find(group=>group.featureName==='Improved warmage method');assert.ok(group.automatic);assert.equal(group.selected.length,1);assert.equal(group.options.find(option=>option.id===group.selected[0]).name,'Arcane blink+');h.c.build.choices[source.id]=[source.options.find(item=>item.name==='Magebow').id];d=h.rules.derive(h.c);group=d.choices.find(item=>item.id===group.id);assert.equal(group.selected.length,1);assert.equal(group.options.find(option=>option.id===group.selected[0]).name,'Magebow+');
});

test('Parody learns a cantrip and both alteration features keep their printed native options and player upgrade records',()=>{
 const h=setup('Bard','Human',6);archetype(h,'Fool');
 let d=h.rules.derive(h.c),parody=d.featPlan.sources.find(source=>source.name==='Parody');
 let group=d.choices.find(group=>group.featureName==='Parody');
 const profile=metadata.spellProgressions.find(profile=>profile.name==='Soulfire');
 assert.equal(group.count,6);
 assert.ok(group.options.some(option=>/semantic component/.test(option.details)));
 decisions(h,parody,{'learn-cantrip':profile.entryId,'casting-ability':'wis','own-list-upgrades':'Extra warmth'});
 const extra=group.options.find(option=>/upgrade the cantrip an additional time/i.test(option.name));
 h.c.build.choices[group.id]=[extra.id];
 d=h.rules.derive(h.c);
 assert.equal(d.choices.find(group=>group.spellEntryId===profile.entryId).count,profile.levels.filter(level=>level<=h.c.level).length);
 assert.equal(d.featPlan.spells.find(row=>row.entryId===profile.entryId).castingAbility,'wis');
 assert.ok(d.featPlan.notes[parody.id].some(note=>note.includes('Extra warmth')));
 const s=setup('Sorcerer','Human',10);archetype(s,'Ascended sorcerer',1);
 const arcane=learn(s,'Minor telekinesis'),ordinary=s.rules.derive(s.c).choices.find(group=>group.spellEntryId===arcane).count;
 const parent=choose(s,'Cantrip mastery');
 d=s.rules.derive(s.c);
 const mastery=d.featPlan.sources.find(source=>source.name==='Cantrip mastery');
 decisions(s,mastery,{cantrip:arcane,'own-list-upgrades':['Push','Range'],'additional-upgrades':['Winch','Weight']});
 group=d.choices.find(group=>group.label==='Special cantrip upgrades');
 const repeat=group.options.find(option=>/Upgrade the cantrip an additional time/i.test(option.name));
 assert.ok(repeat);
 s.c.build.choices[group.id]=[repeat.id,repeat.id];
 d=s.rules.derive(s.c);
 assert.equal(d.choices.find(group=>group.spellEntryId===arcane).count,ordinary);
 assert.equal(d.choices.find(item=>item.id===group.id).selected.length,2);
 assert.ok(d.featPlan.notes[mastery.id].some(note=>note.includes('Winch')));
 assert.ok(!d.featPlan.spells.some(row=>row.featSource===mastery.id));
 s.c.build.choices[parent.id]=[];
 assert.ok(!s.rules.derive(s.c).choices.some(item=>item.id===group.id));
});

test('Fool minor traits are conditional follow-up choices rather than the whole nested list',()=>{
 const h=setup('Bard','Human',5);archetype(h,'Fool');const parent=choose(h,'Mocking tongue');let d=h.rules.derive(h.c),child=d.choices.find(group=>group.label==='Mocking tongue minor trait');assert.ok(child);assert.equal(child.count,1);h.c.build.choices[child.id]=[child.options[0].id];assert.equal(h.rules.derive(h.c).choices.find(group=>group.id===child.id).selected.length,1);h.c.build.choices[parent.id]=[];assert.ok(!h.rules.derive(h.c).choices.some(group=>group.id===child.id));h.c.build.choices[parent.id]=[parent.options.find(item=>item.name==='Mocking tongue').id];assert.equal(h.rules.derive(h.c).choices.find(group=>group.id===child.id).selected.length,1);
});


test('Bard die-size repeats stop at the printed ceiling while preserving inactive answers',()=>{
 const h=setup('Bard','Human',9),group=h.rules.derive(h.c).choices.find(group=>group.featureName==='Inspiration dice upgrade'),size=group.options.find(option=>/increased by 1 size category/.test(option.name));h.c.build.choices[group.id]=[size.id,size.id,size.id];const d=h.rules.derive(h.c),current=d.choices.find(item=>item.id===group.id);assert.equal(current.options.find(item=>item.id===size.id).repeatLimit,2);assert.equal(current.selected.length,2);assert.equal(h.c.build.choices[group.id].length,3);assert.ok(current.invalid);
});

test('Sorcerer Arcane intuition uses its own level-six grant and not elf ancestry upgrades',()=>{
 const h=setup('Sorcerer','Human',2),group=choose(h,'Arcane intuition');let d=h.rules.derive(h.c),source=d.featPlan.sources.find(source=>source.groupId===group.id && source.name==='Arcane intuition'),spec=d.featPlan.specs[source.id];assert.ok(spec.automation);assert.equal(spec.fields.find(field=>field.key==='learn-cantrip').count,1);assert.ok(!spec.fields.some(field=>field.key==='racial-upgrades'));h.c.level=6;d=h.rules.derive(h.c);assert.equal(d.featPlan.specs[source.id].fields.find(field=>field.key==='learn-cantrip').count,2);
});


test('class feature upgrades add real spell-list picks and disappear when their granting choice is removed',()=>{
 const h=setup('Sorcerer','Human',2),entryId=learn(h,'Minor telekinesis'),native=choose(h,'Arcane ascension');
 const [{source,field}]=spellUpgradeControls(h.rules.derive(h.c),'Arcane ascension');
 assert.equal(field.count,1);
 decisions(h,source,{[field.key]:entryId});
 assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId).count,3);
 h.c.build.choices[native.id]=[];
 assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId).count,1);
});

test('duplicate-named prerequisite branches independently grant one hex upgrade',()=>{
 const h=upgradeBranchFixture(),firstHex=learn(h,'Disruption'),secondHex=learn(h,'Hex of Wotan');
 const native=choose(h,h.branchName),[first,second]=native.options.filter(option=>option.name===h.branchName);
 assert.ok(second.requires.includes(first.id));
 h.c.build.choices[native.id].push(second.id);
 let d=h.rules.derive(h.c);
 const controls=spellUpgradeControls(d,h.branchName);
 assert.deepEqual(Array.from(controls,item=>item.source.optionId),[first.id,second.id]);
 decisions(h,controls[0].source,{[controls[0].field.key]:firstHex});
 decisions(h,controls[1].source,{[controls[1].field.key]:secondHex});
 const count=entryId=>d.choices.find(group=>group.spellEntryId===entryId).count;
 d=h.rules.derive(h.c);
 assert.equal(count(firstHex),1);assert.equal(count(secondHex),1);
 assert.match(d.choices.find(group=>group.spellEntryId===firstHex).options[0].name,/Double range/);
 h.c.build.choices[native.id]=h.c.build.choices[native.id].filter(id=>id!==second.id);
 d=h.rules.derive(h.c);
 assert.equal(count(firstHex),1);assert.equal(count(secondHex),0);
});

test('Hex warrior II grants one upgrade from a whole feature at Monk level 6',()=>{
 const h=setup('Monk','Human',5),entryId=learn(h,'Disruption');archetype(h,'Hex warrior');
 assert.equal(spellUpgradeControls(h.rules.derive(h.c),'Hex warrior II').length,0);
 h.c.level=6;
 const [{source,field}]=spellUpgradeControls(h.rules.derive(h.c),'Hex warrior II');
 const ui=builder(h);
 ui.start(h.c);ui.handleAction('builder-step',{dataset:{builderStep:'Features'}});
 ui.handleAction('builder-task',{dataset:{taskId:'source:'+source.id}});
 assert.match(h.html,/Hex to upgrade/);
 assert.ok(ui.handleChange({dataset:{builderFeatChoice:'',featId:source.id,choiceKey:field.key,choiceSlot:'0'},value:entryId}));
 ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});
 assert.equal(h.rules.derive(h.saved).choices.find(group=>group.spellEntryId===entryId).count,1);
 h.c=h.saved;h.c.build.archetypes=[];
 assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId).count,0);
});

test('the Ascended sorcerer automatic Arcane ascension has an independent builder control',()=>{
 const h=setup('Sorcerer','Human',9),entryId=learn(h,'Minor telekinesis');archetype(h,'Ascended sorcerer',1);
 const native=choose(h,'Arcane ascension'),d=h.rules.derive(h.c);
 const [base,later]=spellUpgradeControls(d,'Arcane ascension');
 assert.equal(base.source.groupId,native.id);
 assert.ok(d.choices.some(group=>group.id===later.source.groupId && group.automatic));
 decisions(h,base.source,{[base.field.key]:entryId});
 const ui=builder(h);ui.start(h.c);ui.handleAction('builder-step',{dataset:{builderStep:'Features'}});
 ui.handleAction('builder-task',{dataset:{taskId:'source:'+later.source.id}});
 assert.match(h.html,/Cantrip to upgrade/);
 assert.ok(ui.handleChange({dataset:{builderFeatChoice:'',featId:later.source.id,choiceKey:later.field.key,choiceSlot:'0'},value:entryId}));
 ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});
 const count=character=>h.rules.derive(character).choices.find(group=>group.spellEntryId===entryId).count;
 const ordinary=metadata.spellProgressions.find(profile=>profile.entryId===entryId).levels.filter(level=>level<=9).length;
 assert.equal(count(h.saved),ordinary+3);
 h.saved.build.archetypes=[];
 assert.equal(count(h.saved),ordinary+2);
});

test('Fundamentals mastery accepts one cantrip and rejects repeating the same target',()=>{
 const h=setup('Wizard','Human',5),entryId=learn(h,'ward'),other=learn(h,'Minor telekinesis');
 archetype(h,'Scholar');choose(h,'Fundamentals mastery');
 let d=h.rules.derive(h.c);
 const [{source,field}]=spellUpgradeControls(d,'Fundamentals mastery');
 assert.equal(field.count,2);assert.equal(field.optional,true);
 decisions(h,source,{[field.key]:[entryId,entryId]});
 d=h.rules.derive(h.c);
 assert.deepEqual(Array.from(d.featPlan.specs[source.id].values[field.key]),[entryId]);
 assert.equal(d.featPlan.specs[source.id].missing.length,0);
 assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,2);
 decisions(h,source,{[field.key]:[entryId,other]});
 d=h.rules.derive(h.c);
 assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,2);
 assert.equal(d.choices.find(group=>group.spellEntryId===other).count,3);
});
test('Arcane intuition learns its own cantrip and tracks separate ancestry upgrades at levels 1, 5 and 9',()=>{
 const h=setup('Fighter','elf',1);h.c.abilities.int=16;
 const group=choose(h,'Arcane intuition'),source=h.rules.derive(h.c).featPlan.sources.find(source=>source.name==='Arcane intuition');
 assert.ok(source);
 const profile=metadata.spellProgressions.find(profile=>profile.name==='Minor telekinesis');
 const answers={'learn-cantrip':profile.entryId,'racial-upgrades':['own','attack','own'],'own-list-upgrades':['Push','Weight']};
 for(const [level,count] of [[1,1],[5,2],[9,3]]){
  h.c.level=level;decisions(h,source,answers);
  const d=h.rules.derive(h.c),spec=d.featPlan.specs[source.id];
  assert.equal(spec.fields.find(field=>field.key==='racial-upgrades').count,count);
  assert.deepEqual(Array.from(spec.values['racial-upgrades']),answers['racial-upgrades'].slice(0,count));
  assert.deepEqual(Array.from(spec.values['own-list-upgrades']),level<9?['Push']:['Push','Weight']);
  assert.equal(d.choices.find(group=>group.spellEntryId===profile.entryId).count,profile.levels.filter(required=>required<=level).length);
  assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,{entryId:profile.entryId}).attack,0);
 }
 h.c=h.rules.reconcile(h.c);assert.ok(h.c.spells.some(row=>row.entryId===profile.entryId && row.castingAbility==='int' && row.ruleCasting.resource==='manual'));
 h.c.build.choices[group.id]=[];assert.ok(!h.rules.reconcile(h.c).spells.some(row=>row.featSource===source.id));
});
test('Outcast house learns a minor hex and training and opens its player upgrade record at character level 2',()=>{
 const h=setup('Fighter','elf',1),group=choose(h,'Outcast house descendant');
 let d=h.rules.derive(h.c);
 const source=d.featPlan.sources.find(source=>source.name==='Outcast house descendant'),profile=metadata.spellProgressions.find(profile=>profile.name==='Disruption');
 const weapon=d.featPlan.specs[source.id].fields.find(field=>field.key==='weapon-group').options[0].id;
 decisions(h,source,{'learn-hex':profile.entryId,skills:['Arcana','History'],'weapon-group':weapon,tool:'Navigator’s tools','racial-upgrade':'Double range'});
 d=h.rules.derive(h.c);
 assert.equal(d.skillRanks.Arcana,1);assert.equal(d.skillRanks.History,1);
 assert.ok(d.weaponGroups.includes(weapon));assert.match(d.proficiencies.tools,/Navigator’s tools/);
 assert.equal(d.featPlan.spells.find(row=>row.entryId===profile.entryId).castingAbility,'wis');
 assert.ok(!d.featPlan.specs[source.id].fields.some(field=>field.key==='racial-upgrade'));
 h.c.level=2;d=h.rules.derive(h.c);
 assert.equal(d.featPlan.specs[source.id].values['racial-upgrade'][0],'Double range');
 assert.equal(d.choices.find(group=>group.spellEntryId===profile.entryId).count,0);
 h.c.build.choices[group.id]=[];d=h.rules.derive(h.c);
 assert.equal(d.skillRanks.Arcana || 0,0);assert.ok(!d.featPlan.spells.some(row=>row.featSource===source.id));
});
test('Noble-line grants ordinary proficiencies, a chosen CHA cantrip and a single Persuasion bonus',()=>{
 const h=setup('Fighter','elf',1),group=choose(h,'Noble-line');
 let d=h.rules.derive(h.c);
 const source=d.featPlan.sources.find(source=>source.name==='Noble-line');
 const spec=d.featPlan.specs[source.id],schools=/divination|illusion|enchantment/i;
 assert.match(spec.fields.find(field=>field.key==='learn-cantrip').label,schools);
 const entry=catalog.find(section=>section.key==='spells').entries.find(entry=>schools.test(entry.details.types) && h.context.CharacterCasting.spellInfo(entry).cantrip);
 const spell=h.context.CharacterCasting.spellId(entry);
 const weaponGroups=spec.fields.find(field=>field.key==='weapon-groups').options.slice(0,2).map(option=>option.id);
 decisions(h,source,{'weapon-groups':weaponGroups,language:'Sylvan',tool:'Tinker’s tools',game:'Backgammon',instrument:'Harp','learn-cantrip':spell});
 d=h.rules.derive(h.c);
 assert.equal(d.skillBonuses.Persuasion,1);
 assert.match(d.proficiencies.languages,/Sylvan/);
 for(const proficiency of ['Tinker’s tools','Backgammon','Harp'])assert.ok(d.proficiencies.tools.includes(proficiency));
 assert.ok(weaponGroups.every(id=>d.weaponGroups.includes(id)));
 assert.ok(d.featPlan.spells.some(row=>row.entryId===spell && row.castingAbility==='cha'));
 h.c.build.choices[group.id]=[];
 d=h.rules.derive(h.c);assert.equal(d.skillBonuses.Persuasion,0);assert.doesNotMatch(d.proficiencies.languages,/Sylvan/);
});

test('Enchanted birth opens each printed spell tier and casts with a manual cost',()=>{
 const h=setup('Fighter','Ginasi',1);choose(h,'Enchanted birth');
 const source=h.rules.derive(h.c).featPlan.sources.find(source=>source.name==='Enchanted birth');
 for(const [level,count] of [[1,2],[3,3],[5,4],[7,5]]){
  h.c.level=level;const spec=h.rules.derive(h.c).featPlan.specs[source.id];
  assert.equal(spec.fields.length,count);assert.match(spec.notes[0],/two rest dice per spell level/);
 }
 let d=h.rules.derive(h.c);
 const spec=d.featPlan.specs[source.id],last=spec.fields.find(field=>field.key==='learn-seventh'),entryId=last.options[0].id;
 const Casting=h.context.CharacterCasting,entry=catalog.find(section=>section.key==='spells').entries.find(entry=>Casting.spellId(entry)===entryId);
 decisions(h,source,{'learn-seventh':entryId});h.c=h.rules.reconcile(h.c);d=h.rules.derive(h.c);
 const row=h.c.spells.find(row=>row.entryId===entryId);
 assert.deepEqual(Array.from(Casting.castOptions(h.c,d,entry,row),option=>option.id),['feat:manual']);
 const cast=Casting.castSpell(h.c,d,catalog,row.id,'feat:manual');
 assert.equal(cast.character.restDice.current,h.c.restDice.current);
 assert.match(cast.cost,/Resolve the granting rule’s costs/);
});

for(const [ancestry,option,ability,traditions,modifiers] of [
 ['Gnome','Magical gift','wis',null,false],
 ['Shadowling','Occult birth','con',['occult','mystic'],false],
 ['Shadowling','Saved by order','wis',['oath'],true],
])test(option+' learns its ancestry magic with the printed ability',()=>{
 const h=setup('Fighter',ancestry,1),group=choose(h,option);
 let d=h.rules.derive(h.c);
 const source=d.featPlan.sources.find(source=>source.name===option),Casting=h.context.CharacterCasting;
 if(option==='Magical gift'){
  decisions(h,source,{'gift-kind':'hex'});
  const field=h.rules.derive(h.c).featPlan.specs[source.id].fields.find(field=>field.key==='learn-hex'),entryId=field.options[0].id;
  decisions(h,source,{'gift-kind':'hex','learn-hex':entryId});
  assert.ok(h.rules.derive(h.c).featPlan.spells.some(row=>row.entryId===entryId && row.castingAbility==='wis'));
  decisions(h,source,{'gift-kind':'cantrip'});
  d=h.rules.derive(h.c);
 }
 const field=d.featPlan.specs[source.id].fields.find(field=>field.key==='learn-cantrip'),spells=catalog.find(section=>section.key==='spells').entries;
 assert.ok(field.options.length);
 if(traditions)assert.ok(field.options.every(option=>traditions.includes(Casting.spellInfo(spells.find(entry=>Casting.spellId(entry)===option.id)).tradition)));
 const spell=field.options[0].id;
 decisions(h,source,{'gift-kind':'cantrip','learn-cantrip':spell,language:'Abyssal'});
 d=h.rules.derive(h.c);
 assert.ok(d.featPlan.spells.some(row=>row.entryId===spell && row.castingAbility===ability));
 if(option==='Occult birth')assert.match(d.proficiencies.languages,/Abyssal/);
 if(modifiers){
  const bonus=h.context.CharacterFeats.spellModifiers(h.c,d,{entryId:spell});
  assert.equal(bonus.attack,1);assert.equal(bonus.save,1);
 }
 h.c.build.choices[group.id]=[];assert.ok(!h.rules.derive(h.c).featPlan.spells.some(row=>row.featSource===source.id));
});

test('Bolt-stacking records a crossbow and benefit independently of the equipment name',()=>{
 const h=setup();h.c.abilities.dex=14;h.c.abilities.int=14;
 const source=takeFeat(h,'Bolt-stacking');
 decisions(h,source,{crossbow:'Trusty striker','bolt-benefit':'capacity'});
 const d=h.rules.derive(h.c);
 assert.equal(d.featPlan.specs[source.id].fields.find(field=>field.key==='crossbow').type,'text');
 assert.ok(d.featPlan.notes[source.id].some(note=>note.includes('Trusty striker')));
 assert.ok(d.featPlan.notes[source.id].some(note=>note.includes('Capacity +3')));
 assert.equal(d.restMaximum,1);
});

test('Ward’s selected death-save bonus scales to +2 at level 9',()=>{
 const h=setup('Wizard','Human',5),entryId=learn(h,'ward');let d=h.rules.derive(h.c),group=d.choices.find(group=>group.spellEntryId===entryId);h.c.build.choices[group.id]=[group.options.find(option=>/bonus to death saves/.test(option.ownDetails)).id];assert.equal(h.rules.derive(h.c).deathSaveBonus,1);h.c.level=9;assert.equal(h.rules.derive(h.c).deathSaveBonus,2);
});


test('Arcane ascension adds metamagic capacity only at its printed levels',()=>{
 const h=setup('Sorcerer','Human',4),before=h.rules.derive(h.c).casting.pools.find(pool=>pool.label==='Metamagic points');assert.ok(before);choose(h,'Arcane ascension');let d=h.rules.derive(h.c);assert.equal(d.casting.pools.find(pool=>pool.label==='Metamagic points').max,before.max+1);h.c.level=8;d=h.rules.derive(h.c);assert.equal(d.casting.pools.find(pool=>pool.label==='Metamagic points').max,h.context.CharacterState.abilityModifier(d.abilities.cha)+d.proficiency+4);
});


test('cryptic cyphers records the insights, cantrip and upgrades without normal spell progression',()=>{
 const h=setup('Occultist','Human',4);choose(h,'cryptic cyphers');
 const source=h.rules.derive(h.c).featPlan.sources.find(source=>source.name==='cryptic cyphers'),profile=metadata.spellProgressions.find(profile=>profile.name==='Eldritch blast');
 assert.ok(source);
 decisions(h,source,{'insights':'6','learn-cantrip':profile.entryId,'cypher-upgrades':'First insight upgrade'});
 for(const level of [4,12]){
  h.c.level=level;const d=h.rules.derive(h.c),spec=d.featPlan.specs[source.id];
  assert.equal(spec.values.insights[0],'6');
  assert.equal(spec.values['learn-cantrip'][0],profile.entryId);
  assert.equal(spec.values['cypher-upgrades'][0],'First insight upgrade');
  assert.equal(spec.fields.find(field=>field.key==='cypher-upgrades').count,5);
  assert.ok(!d.choices.some(group=>group.spellEntryId===profile.entryId));
 }
 assert.ok(!h.rules.reconcile(h.c).spells.some(row=>row.entryId===profile.entryId));
});

for(const [className,raceName,level,archetypeName,optionName,key] of [['Bard','elf',3,'','Deep past','additional-ability'],['Ranger','Human',8,'Seeker','New tricks','additional-upgrade']])test(optionName+' accepts an optional source record and keeps it when temporarily unchosen',()=>{
 const h=setup(className,raceName,level);if(archetypeName)archetype(h,archetypeName,1);const group=choose(h,optionName);let d=h.rules.derive(h.c),source=d.featPlan.sources.find(source=>source.name===optionName),spec=d.featPlan.specs[source.id];assert.equal(spec.fields[0].type,'text');assert.equal(spec.fields[0].optional,true);assert.equal(spec.missing.length,0);
 const counts=Object.fromEntries(d.choices.map(group=>[group.id,group.count]));decisions(h,source,{[key]:'Owned handwritten source: additional table-resolved choice'});d=h.rules.derive(h.c);assert.deepEqual(Object.fromEntries(d.choices.map(group=>[group.id,group.count])),counts);assert.equal(d.featPlan.extraLists.length,0);assert.ok(d.featPlan.notes[source.id].some(note=>note.includes('handwritten')));
 h.c.build.choices[group.id]=[];assert.ok(!h.rules.derive(h.c).featPlan.specs[source.id]);h.c.build.choices[group.id]=[group.options.find(option=>option.name===optionName).id];assert.equal(h.rules.derive(h.c).featPlan.specs[source.id].values[key][0],'Owned handwritten source: additional table-resolved choice');
});
