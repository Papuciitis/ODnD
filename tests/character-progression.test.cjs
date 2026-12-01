'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
function setup(className='Fighter',raceName='Human',level=1){const context=vm.createContext({crypto:require('node:crypto').webcrypto});for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation', 'character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);const rules=context.CharacterRules.create(metadata,catalog),c=rules.enable(context.CharacterState.normalizeCharacter({level}));c.build.classId=metadata.classes.find(cls=>cls.name===className).id;c.build.raceId=metadata.races.find(race=>race.name===raceName).id;return {context,rules,c};}
function learn(h,name){const entry=catalog.find(section=>section.key==='spells').entries.find(entry=>entry.name===name),entryId=JSON.stringify(['spells',entry.group,entry.name]);h.c.spells.push({id:name,entryId,name,prepared:true,classId:''});return entryId;}
function choose(h,name){const group=h.rules.derive(h.c).choices.find(group=>group.options.some(item=>item.name===name));assert.ok(group,name+' must be selectable');const item=group.options.find(item=>item.name===name),selected=[];function add(option){for(const id of option.requires || [])add(group.options.find(item=>item.id===id));if(!selected.includes(option.id))selected.push(option.id);}add(item);h.c.build.choices[group.id]=selected;return group;}
function decisions(h,source,values){h.c.build.featChoices[source.id]=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value:[value]]));}
function takeFeat(h,name){const group=h.rules.derive(h.c).choices.find(group=>group.kind==='feat'),item=group.options.find(item=>item.name===name);assert.ok(item,name+' must be offered');h.c.build.choices[group.id]=[item.id];return h.rules.derive(h.c).features.find(feature=>feature.parent==='Feat' && feature.entryId===item.id);}
function builder(h){vm.runInContext(fs.readFileSync(path.join(root,'web/character-builder.js'),'utf8'),h.context);return h.context.CharacterBuilder.create({rules:h.rules,show:()=>{},onFinish:saved=>{h.saved=saved;}});}
function archetype(h,name,slot=0){while(h.c.build.archetypes.length<=slot)h.c.build.archetypes.push('');h.c.build.archetypes[slot]=metadata.archetypes.find(owner=>owner.name===name).id;}

test('removing Deep past leaves the Bard trait picker usable for another choice',()=>{
 const h=setup('Bard','elf',3),group=h.rules.derive(h.c).choices.find(group=>group.featureName==='Bardic traits'),deep=group.options.find(option=>option.name==='Deep past'),presence=group.options.find(option=>option.name==='Presence'),ui=builder(h);ui.start(h.c);ui.handleAction('builder-choose-option',{dataset:{choiceId:group.id,optionId:deep.id}});ui.handleAction('builder-remove-choice',{dataset:{choiceId:group.id,choiceSlot:'0'}});ui.handleAction('builder-choose-option',{dataset:{choiceId:group.id,optionId:presence.id}});ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});assert.deepEqual(Array.from(h.rules.derive(h.saved).choices.find(item=>item.id===group.id).selected),[presence.id]);
});





test('self-extending class lists can be unchosen and restored with their dependent saved picks',()=>{
 for(const [cls,owner,level,slot,name] of [['Fighter','Guardian',9,1,'Security'],['Monk','Martial artist',7,1,'Wind-walker'],['Alchemist','Brewer',6,0,'Dilute product'],['Occultist','Schemer',7,0,'Underling master']]){
  const h=setup(cls,'Human',level);archetype(h,owner,slot);const group=choose(h,name),source=group.options.find(option=>option.name===name);let d=h.rules.derive(h.c),current=d.choices.find(item=>item.id===group.id);assert.ok(current.count>group.count || current.count>1,name);h.c.build.choices[group.id]=[source.id,...current.options.filter(option=>option.id!==source.id && !option.unavailableReason && !option.requires?.length).slice(0,current.count-1).map(option=>option.id)];d=h.rules.derive(h.c);const expected=d.choices.find(item=>item.id===group.id).selected.length;assert.ok(expected>1);const ui=builder(h);ui.start(h.c);ui.handleAction('builder-remove-choice',{dataset:{choiceId:group.id,choiceSlot:'0'}});ui.handleAction('builder-choose-option',{dataset:{choiceId:group.id,optionId:source.id}});ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});current=h.rules.derive(h.saved).choices.find(item=>item.id===group.id);assert.ok(current.selected.includes(source.id),name+' must be selectable again');assert.equal(current.selected.length,expected,name+' must restore its saved extra choices');
 }
});


for(const [className,raceName,featName,fieldKey,featureName] of [['Alchemist','elf','Expanded alchemy','alchemy-tool','Tool of choice'],['Fighter','Ginasi','Mixed elemental descendant','lineage','']])test('removing a feat-provided '+className+' pick clears its source choice and keeps ordinary picks',()=>{
 const h=setup(className,raceName,3);let d=h.rules.derive(h.c),asi=d.choices.find(group=>group.label==='Ability score improvement');h.c.build.choices[asi.id]=[asi.featureId+':feat'];const feat=takeFeat(h,featName);d=h.rules.derive(h.c);let field=d.featPlan.specs[feat.id].fields.find(field=>field.key===fieldKey);assert.ok(field?.options.length);const group=d.choices.find(group=>group.options.some(option=>option.id===field.options[0].id) && (!featureName || group.featureName===featureName)),base=group.options.find(option=>!option.grantsFeat && !option.requires?.length);h.c.build.choices[group.id]=[base.id];d=h.rules.derive(h.c);field=d.featPlan.specs[feat.id].fields.find(field=>field.key===fieldKey);const extra=field.options.find(option=>option.id!==base.id);assert.ok(extra);decisions(h,feat,{[fieldKey]:extra.id,ability:'str','training-kind':'skill',training:'Arcana'});d=h.rules.derive(h.c);const current=d.choices.find(item=>item.id===group.id);assert.ok(current.selected.includes(extra.id));const ui=builder(h);ui.start(h.c);ui.handleAction('builder-remove-choice',{dataset:{choiceId:group.id,choiceSlot:String(current.selectedSlots.indexOf(extra.id))}});ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});d=h.rules.derive(h.saved);assert.equal(d.featPlan.specs[feat.id].values[fieldKey].length,0,featName+' must release the removed choice');assert.ok(!d.choices.find(item=>item.id===group.id).selected.includes(extra.id));assert.ok(d.choices.find(item=>item.id===group.id).selected.includes(base.id));assert.ok(d.features.some(source=>source.id===feat.id),'the feat itself stays selected');
});


test('a feat-granted cantrip upgrade can actually be selected before its first normal upgrade level',()=>{
 const h=setup('Druid','Human',1),entryId=learn(h,'Soulfire'),feat=takeFeat(h,'Extra cantrip upgrade');decisions(h,feat,{cantrip:entryId,ability:'wis'});const group=h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId),ui=builder(h);assert.equal(group.count,1);ui.start(h.c);ui.handleAction('builder-choose-option',{dataset:{choiceId:group.id,optionId:group.options[1].id}});ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});assert.equal(h.saved.build.choices[group.id]?.[0],group.options[1].id);
});



test('Truly Inspiring grants a usable Bard upgrade outside the ASI schedule and revokes it with its source',()=>{
 const h=setup('Bard','Human',2),source=choose(h,'Truly Inspiring');let d=h.rules.derive(h.c),group=d.choices.find(group=>group.featureName==='Inspiration dice upgrade');assert.equal(group.count,2);h.c.build.choices[group.id]=[group.options[0].id,group.options[0].id];d=h.rules.derive(h.c);assert.equal(d.choices.find(item=>item.id===group.id).selected.length,2);h.c.build.choices[source.id]=[];assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,1);h.c.build.choices[source.id]=[source.options.find(item=>item.name==='Truly Inspiring').id];assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,2);
});

test('cantrip repeats share one cap across normal, feat and class grants and survive backups',()=>{
 const h=setup('Druid','Human',7),entryId=learn(h,'Soulfire'),feat=takeFeat(h,'Extra cantrip upgrade');decisions(h,feat,{cantrip:entryId,ability:'wis'});let group=h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId),repeat=group.options[1].id;h.c.build.choices[group.id]=[repeat,repeat,repeat];group=h.rules.derive(h.c).choices.find(item=>item.id===group.id);assert.equal(group.count,3);assert.equal(group.selected.length,2);assert.ok(group.invalid);h.c.build.choices[group.id][2]=group.options[0].id;const State=h.context.CharacterState,saved=State.importCharacter(State.exportCharacter(h.rules.reconcile(h.c)));assert.equal(h.rules.derive(saved).choices.find(item=>item.id===group.id).selected.length,3);assert.equal(h.rules.derive(saved).spellProgressions.find(profile=>profile.entryId===entryId).selected.filter(id=>id===repeat).length,2);
});

test('an explicitly repeatable hex target can receive both upgrades, including two identical upgrades',()=>{
 const h=setup('Rogue','Human',6);archetype(h,'Shadow');const entryId=learn(h,'Disruption');choose(h,'Special darkness');let d=h.rules.derive(h.c),target=d.choices.find(group=>group.label==='Choose hex to upgrade' && group.count===2);assert.ok(target);h.c.build.choices[target.id]=[entryId,entryId];d=h.rules.derive(h.c);let group=d.choices.find(group=>group.spellEntryId===entryId);assert.equal(group.count,2);h.c.build.choices[group.id]=[group.options[0].id,group.options[0].id];d=h.rules.derive(h.c);assert.equal(d.choices.find(item=>item.id===group.id).selected.length,2);assert.ok(!d.warnings.some(warning=>/did not reach a stable/.test(warning)));
});

test('separate level grants can target the same hex again and retain its repeated upgrade choices',()=>{
 const h=setup('Rogue','Human',6);archetype(h,'Shadow');const entryId=learn(h,'Disruption');choose(h,'Specialized hexes');let d=h.rules.derive(h.c),target=d.choices.find(group=>group.label==='Choose hex to upgrade' && group.count===3);assert.ok(target);h.c.build.choices[target.id]=[entryId,entryId,entryId];d=h.rules.derive(h.c);const group=d.choices.find(group=>group.spellEntryId===entryId);assert.equal(group.count,3);h.c.build.choices[group.id]=Array(3).fill(group.options[0].id);assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,3);
});

test('a saved spell-upgrade target stays bound when its granting class choice moves to another slot',()=>{
 const h=setup('Fighter','Human',6),entryId=learn(h,'Disruption'),source=choose(h,'Hex training III');let d=h.rules.derive(h.c),target=d.choices.find(group=>group.label==='Choose hex to upgrade');h.c.build.choices[target.id]=[entryId];h.c.build.choices[source.id]=['',...h.c.build.choices[source.id]];d=h.rules.derive(h.c);assert.equal(d.choices.find(group=>group.label==='Choose hex to upgrade').id,target.id);assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,1);
});

test('Bounty hunter repeats keep independent decisions when an earlier copy is removed and restored',()=>{
 const h=setup('Ranger','Human',4);archetype(h,'Bounty hunter');let d=h.rules.derive(h.c),group=d.choices.find(group=>group.parent==='Bounty hunter' && group.featureName==='Experience'),item=group.options[0];h.c.build.choices[group.id]=[item.id,item.id,item.id];d=h.rules.derive(h.c);const sources=d.featPlan.sources.filter(source=>source.groupId===group.id);assert.equal(new Set(sources.map(source=>source.id)).size,3);for(const [index,source] of sources.entries())decisions(h,source,{skills:['Arcana','History','Medicine'][index],language:'Language '+index});d=h.rules.derive(h.c);assert.equal(d.skillRanks.Arcana,1);assert.equal(d.skillRanks.History,1);assert.equal(d.skillRanks.Medicine,1);h.c.build.choices[group.id][0]='';d=h.rules.derive(h.c);assert.equal(d.skillRanks.Arcana || 0,0);assert.equal(d.skillRanks.History,1);assert.equal(d.skillRanks.Medicine,1);h.c.build.choices[group.id][0]=item.id;const saved=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(h.rules.reconcile(h.c)));assert.equal(h.rules.derive(saved).featPlan.specs[sources[2].id].values.language[0],'Language 2');
});

test('Stormblade and Scholar upgrade lists enforce the corresponding invocation or school',()=>{
 for(const [cls,owner,level,slot,sourceName,pick,targetName] of [['Barbarian','Stormblade',11,1,'Storm aspect invocation','Weapon invocation','Greater invocations'],['Wizard','Scholar',4,0,'Arcane school','Abjuration','Arcane school secret']]){
  const h=setup(cls,'Human',level);archetype(h,owner,slot);choose(h,pick);let d=h.rules.derive(h.c),group=d.choices.find(group=>group.featureName===targetName),unlocked=group.options.filter(option=>!option.unavailableReason),locked=group.options.find(option=>option.unavailableReason);assert.ok(unlocked.length && locked);h.c.build.choices[group.id]=[locked.id];assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,0);h.c.build.choices[group.id]=[unlocked[0].id];assert.equal(h.rules.derive(h.c).choices.find(item=>item.id===group.id).selected.length,1);
 }
});

test('automatic class upgrades follow owned abilities instead of offering every upgraded ability',()=>{
 const h=setup('Sorcerer','Human',7);archetype(h,'Warmage');const source=choose(h,'Arcane blink');let d=h.rules.derive(h.c),group=d.choices.find(group=>group.featureName==='Improved warmage method');assert.ok(group.automatic);assert.equal(group.selected.length,1);assert.equal(group.options.find(option=>option.id===group.selected[0]).name,'Arcane blink+');h.c.build.choices[source.id]=[source.options.find(item=>item.name==='Magebow').id];d=h.rules.derive(h.c);group=d.choices.find(item=>item.id===group.id);assert.equal(group.selected.length,1);assert.equal(group.options.find(option=>option.id===group.selected[0]).name,'Magebow+');
});

test('Parody and Cantrip mastery open their own lists and grant real extra cantrip upgrades',()=>{
 const h=setup('Bard','Human',6);archetype(h,'Fool');let d=h.rules.derive(h.c),parody=d.featPlan.sources.find(source=>source.choiceModel==='parody'),group=d.choices.find(group=>group.featureName==='Parody'),entryId=metadata.spellProgressions.find(profile=>profile.name==='Soulfire').entryId;assert.equal(group.count,6);decisions(h,parody,{'learn-cantrip':entryId,'casting-ability':'wis'});const extra=group.options.find(option=>/upgrade the cantrip an additional time/i.test(option.name));h.c.build.choices[group.id]=[extra.id];d=h.rules.derive(h.c);assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,2);
 const s=setup('Sorcerer','Human',10);archetype(s,'Ascended sorcerer',1);const arcane=learn(s,'Minor telekinesis');choose(s,'Cantrip mastery');d=s.rules.derive(s.c);const mastery=d.featPlan.sources.find(source=>source.choiceModel==='cantrip-mastery');decisions(s,mastery,{cantrip:arcane});group=d.choices.find(group=>group.label==='Special cantrip upgrades');const repeat=group.options.find(option=>/Upgrade the cantrip an additional time/i.test(option.name));assert.ok(repeat);s.c.build.choices[group.id]=[repeat.id,repeat.id];d=s.rules.derive(s.c);assert.equal(d.choices.find(group=>group.spellEntryId===arcane).count,7);assert.equal(d.choices.find(item=>item.id===group.id).selected.length,2);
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
 const h=setup('Sorcerer','Human',2),entryId=learn(h,'Minor telekinesis'),source=choose(h,'Arcane ascension');let d=h.rules.derive(h.c);const target=d.choices.find(group=>group.label==='Choose cantrip to upgrade');assert.ok(target);h.c.build.choices[target.id]=[entryId];d=h.rules.derive(h.c);assert.equal(d.choices.find(group=>group.spellEntryId===entryId).count,3);
 h.c.build.choices[source.id]=[];assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId).count,1);
});
test('hex upgrade lists receive only explicit feature grants and dormant sources cannot inflate them',()=>{
 const h=setup('Fighter','Human',6),entryId=learn(h,'Disruption'),group=choose(h,'Hex training III');let d=h.rules.derive(h.c);const target=d.choices.find(group=>group.label==='Choose hex to upgrade');assert.ok(target);h.c.build.choices[target.id]=[entryId];d=h.rules.derive(h.c);const upgrade=d.choices.find(group=>group.spellEntryId===entryId);assert.equal(upgrade.count,1);assert.ok(upgrade.options[0].name.includes('Double range'),'the first bullet is retained for hex lists');
 h.c.build.choices[group.id]=[];assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===entryId).count,0);
});
test('Arcane intuition learns its own cantrip and tracks separate ancestry upgrades at levels 1, 5 and 9',()=>{
 const h=setup('Fighter','elf',1);h.c.abilities.int=16;const group=choose(h,'Arcane intuition');let d=h.rules.derive(h.c),source=d.featPlan.sources.find(source=>source.name==='Arcane intuition');assert.ok(source);const profile=metadata.spellProgressions.find(profile=>profile.name==='Minor telekinesis');decisions(h,source,{'learn-cantrip':profile.entryId,'racial-upgrades':'own'});d=h.rules.derive(h.c);assert.equal(d.choices.find(group=>group.spellEntryId===profile.entryId).count,1);let saved=h.rules.reconcile(h.c);assert.ok(saved.spells.some(row=>row.entryId===profile.entryId && row.castingAbility==='int'));
 h.c.level=5;decisions(h,source,{'learn-cantrip':profile.entryId,'racial-upgrades':['own','attack']});d=h.rules.derive(h.c);assert.equal(d.choices.find(group=>group.spellEntryId===profile.entryId).count,3);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,{entryId:profile.entryId}).attack,1);
 h.c.level=9;decisions(h,source,{'learn-cantrip':profile.entryId,'racial-upgrades':['own','attack','own']});assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===profile.entryId).count,5);
 h.c.build.choices[group.id]=[];saved=h.rules.reconcile(h.c);assert.ok(!saved.spells.some(row=>row.featSource===source.id));
});
test('the Outcast house minor hex gains its ancestry upgrade at level 2, not level 1',()=>{
 const h=setup('Fighter','elf',1);choose(h,'Outcast house descendant');let d=h.rules.derive(h.c);const source=d.featPlan.sources.find(source=>source.name==='Outcast house descendant'),profile=metadata.spellProgressions.find(profile=>profile.name==='Disruption');decisions(h,source,{'learn-hex':profile.entryId});assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===profile.entryId).count,0);h.c.level=2;assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===profile.entryId).count,1);
});
test('Ward’s selected death-save bonus scales to +2 at level 9',()=>{
 const h=setup('Wizard','Human',5),entryId=learn(h,'ward');let d=h.rules.derive(h.c),group=d.choices.find(group=>group.spellEntryId===entryId);h.c.build.choices[group.id]=[group.options.find(option=>/bonus to death saves/.test(option.name)).id];assert.equal(h.rules.derive(h.c).deathSaveBonus,1);h.c.level=9;assert.equal(h.rules.derive(h.c).deathSaveBonus,2);
});


test('Arcane ascension adds metamagic capacity only at its printed levels',()=>{
 const h=setup('Sorcerer','Human',4),before=h.rules.derive(h.c).casting.pools.find(pool=>pool.label==='Metamagic points');assert.ok(before);choose(h,'Arcane ascension');let d=h.rules.derive(h.c);assert.equal(d.casting.pools.find(pool=>pool.label==='Metamagic points').max,before.max+1);h.c.level=8;d=h.rules.derive(h.c);assert.equal(d.casting.pools.find(pool=>pool.label==='Metamagic points').max,h.context.CharacterState.abilityModifier(d.abilities.cha)+d.proficiency+4);
});


test('cryptic cyphers uses recorded insight progress instead of the normal character-level schedule',()=>{
 const h=setup('Occultist','Human',4);choose(h,'cryptic cyphers');let d=h.rules.derive(h.c);const source=d.featPlan.sources.find(source=>source.name==='cryptic cyphers');assert.ok(source);const profile=metadata.spellProgressions.find(profile=>profile.name==='Eldritch blast');decisions(h,source,{'insights':'6','learn-cantrip':profile.entryId});d=h.rules.derive(h.c);assert.equal(d.choices.find(group=>group.spellEntryId===profile.entryId).count,1);h.c.level=12;assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===profile.entryId).count,1);decisions(h,source,{'insights':'18','learn-cantrip':profile.entryId});assert.equal(h.rules.derive(h.c).choices.find(group=>group.spellEntryId===profile.entryId).count,5);const saved=h.rules.reconcile(h.c);assert.equal(saved.spells.find(row=>row.entryId===profile.entryId).progressionMode,'cypher');
});

for(const [className,raceName,level,archetypeName,optionName,key] of [['Bard','elf',3,'','Deep past','additional-ability'],['Ranger','Human',8,'Seeker','New tricks','additional-upgrade']])test(optionName+' accepts an optional source record and keeps it when temporarily unchosen',()=>{
 const h=setup(className,raceName,level);if(archetypeName)archetype(h,archetypeName,1);const group=choose(h,optionName);let d=h.rules.derive(h.c),source=d.featPlan.sources.find(source=>source.name===optionName),spec=d.featPlan.specs[source.id];assert.equal(spec.fields[0].type,'text');assert.equal(spec.fields[0].optional,true);assert.equal(spec.missing.length,0);
 const counts=Object.fromEntries(d.choices.map(group=>[group.id,group.count]));decisions(h,source,{[key]:'Owned handwritten source: additional table-resolved choice'});d=h.rules.derive(h.c);assert.deepEqual(Object.fromEntries(d.choices.map(group=>[group.id,group.count])),counts);assert.equal(d.featPlan.extraLists.length,0);assert.ok(d.featPlan.notes[source.id].some(note=>note.includes('handwritten')));
 h.c.build.choices[group.id]=[];assert.ok(!h.rules.derive(h.c).featPlan.specs[source.id]);h.c.build.choices[group.id]=[group.options.find(option=>option.name===optionName).id];assert.equal(h.rules.derive(h.c).featPlan.specs[source.id].values[key][0],'Owned handwritten source: additional table-resolved choice');
});
