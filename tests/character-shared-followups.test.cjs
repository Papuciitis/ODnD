'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),published=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
const plain=value=>JSON.parse(JSON.stringify(value));
function setup(className,level=4,skills={}){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const metadata=plain(published),State=context.CharacterState,rules=context.CharacterRules.create(metadata,catalog),c=rules.enable(State.normalizeCharacter({level,training:{skills}}));
  c.build.classId=metadata.classes.find(row=>row.name===className).id;c.build.raceId=metadata.races.find(row=>row.name==='Human').id;
  if(className==='Ranger')c.build.archetypes=[metadata.archetypes.find(row=>row.name==='Bounty hunter').id];
  return {context,metadata,State,rules,c};
}
function choose(h,name){
  const group=h.rules.derive(h.c).choices.find(row=>row.options.some(item=>item.name===name));assert.ok(group,'source option must exist: '+name);
  const item=group.options.find(row=>row.name===name);h.c.build.choices[group.id]=[item.id];
  const source=h.rules.derive(h.c).featPlan.sources.find(row=>row.entryId===item.id);assert.ok(source);
  return {group,item,source};
}
function answer(h,source,values){h.c.build.featChoices[source.id]=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value:[value]]));}
function spec(h,source){const value=h.rules.derive(h.c).featPlan.specs[source.id];assert.ok(value?.automation,source.name+' must use declarations');return value;}
function spellId(name){const entry=catalog.find(row=>row.key==='spells').entries.find(row=>row.name===name);assert.ok(entry);return entry.entryId || JSON.stringify(['spells',entry.group,entry.name]);}
const cases=[
  {className:'Bard',name:'Expertise',skills:{Arcana:1},answers:{expertise:['Arcana'],'expert-tool':['Smith tools']},active:{expertise:['Arcana']},check(d){assert.equal(d.skillRanks.Arcana,2);assert.doesNotMatch(d.proficiencies.tools,/Smith tools/);}},
  {className:'Bard',name:'Magical aptitude',answers:{'learn-cantrip':[spellId('Soulfire')]},check(d,source){assert.equal(d.skillBonuses.Arcana,1);const row=d.featPlan.spells.find(row=>row.featSource===source.id);assert.equal(row.entryId,spellId('Soulfire'));assert.equal(row.castingAbility,'cha');assert.equal(row.ruleCasting.resource,'manual');}},
  {className:'Bard',name:'Persona insight',skills:{Insight:2},answers:{'learn-cantrip':[spellId('Soulfire')]},check(d,source){assert.equal(d.skillRanks.Insight,2);assert.equal(d.featPlan.spells.find(row=>row.featSource===source.id).castingAbility,'cha');}},
  {className:'Sorcerer',name:'Arcane intuition',answers:{'learn-cantrip':[spellId('Minor telekinesis')]},check(d,source){assert.equal(d.abilities.str,9);assert.equal(d.skillBonuses.Arcana,1);assert.equal(d.featPlan.spells.find(row=>row.featSource===source.id).castingAbility,'cha');}},
  {className:'Ranger',name:'proficiency with skill of choice and 1 language of choice',answers:{skills:['Arcana'],language:['Old speech']},check(d){assert.equal(d.skillRanks.Arcana,1);assert.match(d.proficiencies.languages,/Old speech/);}},
  {className:'Ranger',name:'proficiency with 1 weapon group of choice',answers:{'weapon-groups':['martial crossbows']},check(d){assert.ok(d.weaponGroups.includes('martial crossbows'));}},
  {className:'Ranger',name:'proficiency with 1 tool of choice and a +1 bonus to that tools checks',answers:{tool:['Smith tools']},check(d){assert.match(d.proficiencies.tools,/Smith tools \(\+1 to checks\)/);}},
];

for(const fixture of cases)test('declared '+fixture.name+' preserves historical answers through renames and backup restoration',()=>{
  const h=setup(fixture.className,4,fixture.skills),{group,item,source}=choose(h,fixture.name);answer(h,source,fixture.answers);
  const selected=spec(h,source);assert.deepEqual(plain(selected.missing),[]);
  for(const [key,value] of Object.entries(fixture.active || fixture.answers))assert.deepEqual(plain(selected.values[key]),value);
  fixture.check(h.rules.derive(h.c),source);
  const owner=[...h.metadata.classes,...h.metadata.archetypes].find(row=>row.features.some(feature=>feature.choices?.some(group=>group.options.some(option=>option.id===item.id))));
  const option=owner.features.flatMap(feature=>feature.choices || []).flatMap(group=>group.options).find(row=>row.id===item.id);option.name='Unregistered renamed teaching';option.details='Unrelated presentation text.';delete option.choiceModel;
  h.c=h.State.importCharacter(h.State.exportCharacter(h.c));fixture.check(h.rules.derive(h.c),source);assert.ok(spec(h,source).automation);
  h.c.build.choices[group.id]=[];let d=h.rules.derive(h.c);assert.ok(!d.featPlan.sources.some(row=>row.id===source.id));assert.ok(!d.featPlan.spells.some(row=>row.featSource===source.id));assert.deepEqual(plain(h.c.build.featChoices[source.id]),fixture.answers);
  h.c=h.State.importCharacter(h.State.exportCharacter(h.c));h.c.build.choices[group.id]=[item.id];fixture.check(h.rules.derive(h.c),source);assert.deepEqual(plain(spec(h,source).missing),[]);
});

test('declared Bard expertise uses skill priority and reactivates a saved tool alternative after skill loss',()=>{
  const h=setup('Bard',4,{Arcana:1}),{source}=choose(h,'Expertise');answer(h,source,{expertise:'Arcana','expert-tool':'Smith tools'});assert.deepEqual(plain(spec(h,source).values.expertise),['Arcana']);
  h.c.training.skills.Arcana=0;let d=h.rules.derive(h.c),current=spec(h,source);assert.deepEqual(plain(current.values.expertise),[]);assert.match(d.proficiencies.tools,/Smith tools \(expertise\)/);assert.equal(d.skillRanks.Arcana || 0,0);assert.deepEqual(plain(current.missing),[]);
  h.c.training.skills.Arcana=1;d=h.rules.derive(h.c);assert.equal(d.skillRanks.Arcana,2);assert.doesNotMatch(d.proficiencies.tools,/Smith tools/);assert.deepEqual(plain(h.c.build.featChoices[source.id]),{expertise:['Arcana'],'expert-tool':['Smith tools']});
});

test('declared Persona insight progresses from proficiency to expertise to its saved mystic cantrip',()=>{
  const h=setup('Bard',4),{source}=choose(h,'Persona insight');answer(h,source,{'learn-cantrip':'not-a-cantrip'});spec(h,source);
  let d=h.rules.derive(h.c);assert.equal(d.skillRanks.Insight,1);assert.ok(!d.featPlan.spells.some(row=>row.featSource===source.id));
  h.c.training.skills.Insight=1;d=h.rules.derive(h.c);assert.equal(d.skillRanks.Insight,2);assert.ok(!spec(h,source).fields.some(row=>row.key==='learn-cantrip'));
  h.c.training.skills.Insight=2;assert.ok(spec(h,source).missing.length);answer(h,source,{'learn-cantrip':spellId('Soulfire')});d=h.rules.derive(h.c);assert.equal(d.featPlan.spells.find(row=>row.featSource===source.id).entryId,spellId('Soulfire'));
  h.c.training.skills.Insight=0;assert.equal(h.rules.derive(h.c).skillRanks.Insight,1);assert.ok(!h.rules.derive(h.c).featPlan.spells.some(row=>row.featSource===source.id));assert.deepEqual(plain(h.c.build.featChoices[source.id]['learn-cantrip']),[spellId('Soulfire')]);
});

test('declared Arcane intuition deactivates its level-six spell while retaining its saved position',()=>{
  const h=setup('Sorcerer',6),{source}=choose(h,'Arcane intuition'),current=spec(h,source),first=spellId('Minor telekinesis'),second=current.fields.find(row=>row.key==='learn-cantrip').options.find(row=>row.id!==first).id;
  answer(h,source,{'learn-cantrip':[first,second]});assert.equal(spec(h,source).fields.find(row=>row.key==='learn-cantrip').count,2);assert.equal(h.rules.derive(h.c).featPlan.spells.filter(row=>row.featSource===source.id).length,2);
  h.c.level=5;assert.deepEqual(plain(spec(h,source).values['learn-cantrip']),[first]);assert.equal(h.rules.derive(h.c).featPlan.spells.filter(row=>row.featSource===source.id).length,1);assert.deepEqual(plain(h.c.build.featChoices[source.id]['learn-cantrip']),[first,second]);
  h.c=h.State.importCharacter(h.State.exportCharacter(h.c));h.c.level=6;assert.deepEqual(plain(spec(h,source).values['learn-cantrip']),[first,second]);
});

test('published Arcane intuition exposes only spell field slots available at the prerequisite cutoff',()=>{
  const h=setup('Sorcerer',6),{source}=choose(h,'Arcane intuition'),field=spec(h,source).fields.find(row=>row.key==='learn-cantrip');
  const selectable=new Set(h.metadata.spellProgressions.filter(profile=>profile.kind==='cantrip'&&profile.options.length).map(profile=>profile.entryId));
  const first=field.options.find(option=>!selectable.has(option.id)).id,second=field.options.find(option=>selectable.has(option.id)).id;
  answer(h,source,{'learn-cantrip':[first,second]});const rule=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name==='Extra cantrip upgrade');
  let d=h.rules.derive(h.c);const evaluate=at=>h.context.CharacterPrerequisites.evaluate(rule,h.context.CharacterPrerequisites.context(h.c,d,catalog,at,d.abilities,h.metadata));
  assert.equal(evaluate(2).eligible,false,'the selectable cantrip is the future level-six field slot');assert.equal(evaluate(6).eligible,true);
  assert.deepEqual(plain(h.c.build.featChoices[source.id]['learn-cantrip']),[first,second]);
  answer(h,source,{'learn-cantrip':[second,first]});d=h.rules.derive(h.c);assert.equal(evaluate(2).eligible,true,'moving that cantrip into the actual first slot qualifies');
});

test('declared Bounty hunter repeated skill grants keep their saved source positions',()=>{
  const h=setup('Ranger',4),{group,item}=choose(h,'proficiency with skill of choice and 1 language of choice');h.c.build.choices[group.id]=[item.id,item.id,item.id];
  const sources=h.rules.derive(h.c).featPlan.sources.filter(row=>row.groupId===group.id);assert.equal(new Set(sources.map(row=>row.id)).size,3);
  sources.forEach((source,index)=>{answer(h,source,{skills:['Arcana','History','Medicine'][index],language:'Language '+index});spec(h,source);});
  h.c.build.choices[group.id][0]='';let d=h.rules.derive(h.c);assert.equal(d.skillRanks.Arcana || 0,0);assert.equal(d.skillRanks.History,1);assert.equal(d.skillRanks.Medicine,1);
  h.c=h.State.importCharacter(h.State.exportCharacter(h.c));h.c.build.choices[group.id][0]=item.id;d=h.rules.derive(h.c);assert.equal(d.skillRanks.Arcana,1);assert.equal(spec(h,sources[2]).values.language[0],'Language 2');
});
