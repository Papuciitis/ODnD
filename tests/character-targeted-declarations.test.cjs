'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const target=(key='spell-target',scope='spells',filter)=>({key,label:'Chosen target',type:'owned-target',scope,...(filter?{filter}:{}),count:1});
function offensive(){return {...publishedRule('Offensive magic'),repeatLimit:100};}
function setup(rule=offensive(),count=1){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const spells=[
    {entryId:'spell-both',name:'Both attacks',group:'Arcane cantrips',details:{lvl:'0',effect:'Make a spell attack, then the target makes a saving throw.',save:'Dexterity',duration:'2 turns'}},
    {entryId:'spell-attack',name:'Only attack',group:'Arcane spells',details:{lvl:'1',effect:'Make a spell attack dealing damage.'}},
    {entryId:'spell-quiet',name:'Quiet effect',group:'Oath spells',details:{lvl:'1',effect:'A gentle glow.',duration:'1 hour'}}];
  const entry={entryId:'fixture-targeted',name:'Unregistered targeted gift',group:'Fixtures',details:{requirements:'none',description:'Fixture'},automation:{repeatLimit:1,abilityIncrease:false,...rule}};
  const metadata={races:[],classes:[{id:'class',name:'Fixture class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[
    {id:'gift',name:'Gift',level:1,details:'',choices:[],grantsFeat:count},
    {id:'breath',name:'Breath',level:1,details:'Spend one rest die to deal 1d8 damage.',choices:[]},
    {id:'chance',name:'Chance trick',level:1,details:'Roll a 1d4 chance die; recharge on a 4.',choices:[]},
    {id:'hidden',name:'Hidden source',level:1,details:'Duration 1 hour, damage, per rest.',targetable:false,choices:[]},
    {id:'opaque',name:'Opaque source',level:1,details:'Damage per rest.',automation:{targetable:false},choices:[]},
    {id:'container',name:'Container',level:1,details:'Damage per rest.',choices:[{id:'selected',label:'Select',kind:'feature',count:1,options:[{id:'option-original',name:'Selected technique',details:'Deal damage once per rest.'}]}]}]}],archetypes:[]};
  const catalog=[{key:'items',entries:[]},{key:'feats',entries:[entry]},{key:'spells',entries:spells}],State=context.CharacterState,engine=context.CharacterRules.create(metadata,catalog);
  const c=engine.enable(State.normalizeCharacter({level:3,features:[{id:'handwritten',name:'Custom ability',notes:'Benefit lasts 1 hour.'}],spells:spells.map(spell=>({id:'row-'+spell.entryId,entryId:spell.entryId,name:spell.name,prepared:true}))}));
  c.build.classId='class';c.build.choices['gift:granted-feat']=Array(count).fill(entry.entryId);c.build.choices.selected=['option-original'];
  const sources=()=>engine.derive(c).featPlan.sources.filter(source=>source.entryId===entry.entryId),decide=(source,key,value)=>{(c.build.featChoices[source.id] ||= {})[key]=Array.isArray(value)?value:[value];};
  return {context,metadata,catalog,entry,spells,State,engine,c,sources,decide};
}

test('incidental rule words cannot authorize removed target capability predicates',()=>{
  for(const capability of ['duration','limited-uses','damage','spell-attack','save','rest-dice-cost']){
    const h=setup({choices:[target('target','sources',capability)]}),source=h.sources()[0];
    h.metadata.classes[0].features.find(item=>item.id==='breath').details='No damage or spell attack, no save, no duration, never spend rest dice; uses per rest are not allowed.';
    const d=h.engine.derive(h.c),ctx={c:h.c,d,catalog:h.catalog,spells:h.spells,knownSpellRows:h.c.spells,metadata:h.metadata};
    assert.deepEqual(plain(d.featPlan.specs[source.id].fields[0].options),[],capability);
    assert.equal(h.context.CharacterAutomation.condition({targetMatches:{choice:'target',capability}},source,ctx,{target:['breath']}),false,capability);
  }
});

const publishedRule=name=>plain(require('./helpers/catalog.cjs')().find(section=>section.key==='feats').entries.find(entry=>entry.name===name).automation);
for(const [mode,confirmation,want] of [
  ['attack','spell-attack-eligibility',{attack:1,save:0,notes:[]}],
  ['save','spell-save-eligibility',{attack:0,save:1,notes:[]}],
  ['both','spell-both-eligibility',{attack:1,save:1,notes:[]}]
])test('published Offensive magic requires its selected target confirmation for '+mode,()=>{
  const h=setup(publishedRule('Offensive magic')),source=h.sources()[0];
  h.spells[0].details={lvl:'0',effect:'An unfamiliar table-defined effect.'};
  h.decide(source,'ability','wis');h.decide(source,'spell-target','spell-both');h.decide(source,'spell-mode',mode);
  let d=h.engine.derive(h.c);
  assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0])),{attack:0,save:0,notes:[]});
  assert.equal(d.abilities.wis,11,'the independent ability bonus remains active');
  h.decide(source,confirmation,'spell-both');d=h.engine.derive(h.c);
  assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0])),want);
  assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1])),{attack:0,save:0,notes:[]});
});

for(const [name,targetKey,confirmation] of [
  ['Great warrior','target','target-eligibility'],
  ['Stable magic','spell-target','spell-eligibility'],
  ['Violent magic','spell-target','spell-eligibility']
])test('published '+name+' requires an explicit target decision even when prose contains qualifying words',()=>{
  const h=setup(publishedRule(name)),source=h.sources()[0];
  h.spells[1].details.effect='No damage or spell attack, no save, no duration, never spend rest dice; uses per rest are not allowed.';
  h.decide(source,targetKey,'spell-attack');if(name==='Violent magic')h.decide(source,'component','somatic');
  let d=h.engine.derive(h.c);
  assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1]).notes),[]);
  h.decide(source,confirmation,'spell-attack');d=h.engine.derive(h.c);
  assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1]).notes.length,1);
  h.decide(source,confirmation,[]);d=h.engine.derive(h.c);
  assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1]).notes),[]);
});

test('published Toxomancy can upgrade an owned utility spell as its printed choice permits',()=>{
  const h=setup(publishedRule('Toxomancy')),source=h.sources()[0];h.decide(source,'spell-target','spell-quiet');
  const d=h.engine.derive(h.c);
  assert.match(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[2]).notes.join(' '),/\+1d4 poison damage/);
});

test('metadata-only class modifier declarations reach the public sheet modifier consumer',()=>{
  const h=setup();h.c.build.choices['gift:granted-feat']=[];
  h.metadata.automation={sources:{breath:offensive()}};h.metadata.classes[0].features.find(feature=>feature.id==='breath').automationId='breath';
  h.c.build.featChoices.breath={ability:['int'],'spell-target':['spell-both'],'spell-mode':['both'],'spell-both-eligibility':['spell-both']};
  const d=h.engine.derive(h.c);assert.ok(d.featPlan.specs.breath.automation);
  assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0])),{attack:1,save:1,notes:[]});
});

test('target eligibility metadata preserves native passive and declared rest-dice effects',()=>{
  const h=setup();h.entry.automation={repeatLimit:1,abilityIncrease:false};
  const withoutPassive=h.engine.derive(h.c),passive=h.metadata.classes[0].features.find(feature=>feature.id==='container').choices[0].options[0];passive.name='Unregistered endurance';passive.effects={hpFlat:2};
  const base=h.engine.derive(h.c);assert.equal(base.hpMaximum,withoutPassive.hpMaximum+2);
  h.entry.details.description='Damage per rest.';h.entry.automation={repeatLimit:1,abilityIncrease:true,effects:[{add:{restDice:2,abilities:{dex:1}}}]};
  const granted=h.engine.derive(h.c);assert.equal(granted.restMaximum,base.restMaximum+2);assert.equal(granted.abilities.dex,base.abilities.dex+1);
  passive.automation={targetable:false};h.entry.automation.targetable=false;
  const d=h.engine.derive(h.c);assert.equal(d.hpMaximum,granted.hpMaximum);assert.equal(d.abilities.dex,granted.abilities.dex);
  const rest=granted.restMaximum;
  assert.equal(d.restMaximum,rest);
  const candidates=h.context.CharacterAutomation.ownedTargets({id:'other'},{c:h.c,d,catalog:h.catalog,spells:h.spells,knownSpellRows:h.c.spells,metadata:h.metadata},'sources');
  assert.ok(!candidates.some(item=>item.id===d.featPlan.sources[0].id));
});

test('migrated feat names alone cannot trigger removed passive adapters',()=>{
  const h=setup();h.entry.automation={repeatLimit:1,abilityIncrease:false};const base=h.engine.derive(h.c);
  for(const name of ['Swift','Grit','Farsight','Occultist knowledge','Mixed elemental descendant','Oathbound']){
    h.entry.name=name;const d=h.engine.derive(h.c);
    assert.equal(d.speed,base.speed);assert.deepEqual(plain(d.abilities),plain(base.abilities));assert.deepEqual(plain(d.saveBonuses),plain(base.saveBonuses));
    assert.equal(d.initiative,base.initiative);assert.equal(d.hpMaximum,base.hpMaximum);assert.equal(d.restMaximum,base.restMaximum);
    assert.equal(d.deathSaveSlots,base.deathSaveSlots);assert.equal(d.deathSaveBonus,base.deathSaveBonus);
    for(const key of ['knownSpells','occultSlots'])assert.equal(d.effects[key],base.effects[key]);
  }
});

test('owned spell confirmations give only their declared numerical bonuses',()=>{
  const h=setup(),source=h.sources()[0];h.decide(source,'ability','wis');h.decide(source,'spell-target','spell-both');h.decide(source,'spell-mode','both');h.decide(source,'spell-both-eligibility','spell-both');
  let d=h.engine.derive(h.c),spec=d.featPlan.specs[source.id];
  assert.deepEqual(plain(spec.fields.find(field=>field.key==='spell-target').options.map(item=>item.id)),['spell-both','spell-attack','spell-quiet']);
  assert.deepEqual(plain(spec.fields.find(field=>field.key==='spell-mode').options.map(item=>item.id)),['attack','save','both']);
  assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0])),{attack:1,save:1,notes:[]});
  assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1])),{attack:0,save:0,notes:[]});assert.equal(d.abilities.wis,11);
  h.entry.name='Another display name';h.entry.automation.spellModifiers.find(row=>row.targetChoice==='spell-both-eligibility').attack=3;d=h.engine.derive(h.c);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).attack,3);
  h.decide(source,'spell-target','spell-attack');d=h.engine.derive(h.c);spec=d.featPlan.specs[source.id];
  assert.deepEqual(plain(spec.values['spell-mode']),['both']);assert.deepEqual(plain(spec.values['spell-both-eligibility']),[]);assert.deepEqual(plain(spec.inactive['spell-both-eligibility']),['spell-both']);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1]).attack,0);
  h.decide(source,'spell-target','spell-both');d=h.engine.derive(h.c);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).attack,3);
});

test('invalid and removed owned targets deactivate modifiers while backups preserve answers for restoration',()=>{
  const h=setup(),source=h.sources()[0],answers={ability:['int'],'spell-target':['spell-both'],'spell-mode':['both'],'spell-both-eligibility':['spell-both']};h.c.build.featChoices[source.id]=plain(answers);
  h.c.spells=h.c.spells.filter(row=>row.entryId!=='spell-both');let d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values['spell-target']),[]);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).attack,0);
  let saved=h.State.importCharacter(h.State.exportCharacter(h.c));assert.deepEqual(plain(saved.build.featChoices[source.id]),answers);
  saved.spells.push({id:'restored',entryId:'spell-both',name:h.spells[0].name,prepared:true});d=h.engine.derive(saved);assert.equal(h.context.CharacterFeats.spellModifiers(saved,d,h.spells[0]).save,1);
  saved.build.choices['gift:granted-feat']=[];d=h.engine.derive(saved);assert.equal(h.context.CharacterFeats.spellModifiers(saved,d,h.spells[0]).attack,0);assert.deepEqual(plain(saved.build.featChoices[source.id]),answers);
  saved.build.choices['gift:granted-feat']=[h.entry.entryId];d=h.engine.derive(saved);assert.equal(h.context.CharacterFeats.spellModifiers(saved,d,h.spells[0]).attack,1);
  h.decide(source,'spell-target','spell-quiet');d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values['spell-target']),['spell-quiet']);assert.deepEqual(plain(d.featPlan.specs[source.id].values['spell-both-eligibility']),[]);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[2]).attack,0);
});

test('repeated declarations keep independent answers and add only modifiers for each chosen spell',()=>{
  const h=setup(offensive(),2),sources=h.sources();assert.equal(sources.length,2);
  h.decide(sources[0],'spell-target','spell-both');h.decide(sources[0],'spell-mode','save');h.decide(sources[1],'spell-target','spell-attack');h.decide(sources[1],'spell-mode','attack');
  h.decide(sources[0],'spell-save-eligibility','spell-both');h.decide(sources[1],'spell-attack-eligibility','spell-attack');
  let d=h.engine.derive(h.c);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).save,1);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).attack,0);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1]).attack,1);
  h.decide(sources[1],'spell-target','spell-both');h.decide(sources[1],'spell-mode','both');d=h.engine.derive(h.c);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).save,1);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).attack,0);
  h.decide(sources[1],'spell-both-eligibility','spell-both');d=h.engine.derive(h.c);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).save,2);
  h.decide(sources[0],'spell-mode','attack');d=h.engine.derive(h.c);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).save,1);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).attack,1);
  const saved=h.State.importCharacter(h.State.exportCharacter(h.c));assert.deepEqual(plain(saved.build.featChoices),plain(h.c.build.featChoices));
});

test('owned source menus retain feature, option, spell and custom identifiers and honor declared exclusions',()=>{
  const h=setup(publishedRule('Great warrior')),source=h.sources()[0],spec=h.engine.derive(h.c).featPlan.specs[source.id],ids=spec.fields[0].options.map(item=>item.id);
  for(const id of ['breath','chance','option-original','spell-both','spell-quiet','custom:handwritten'])assert.ok(ids.includes(id),id);
  for(const id of ['hidden','opaque','container',source.id])assert.ok(!ids.includes(id),id);
  h.c.features[0].notes='A new table-approved technique with no recognized eligibility wording.';
  h.decide(source,'target','custom:handwritten');let d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values['target-eligibility']),[]);
  h.decide(source,'target-eligibility','custom:handwritten');d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values['target-eligibility']),['custom:handwritten']);
});

test('casting ability choices use casting and combat answers with a fallback only when no valid ability exists',()=>{
  const h=setup(),source=h.sources()[0],abilities=()=>h.engine.derive(h.c).featPlan.specs[source.id].fields.find(field=>field.key==='ability').options.map(item=>item.id);
  assert.deepEqual(plain(abilities()),['int','wis','cha']);h.c.combat.spellAbility='dex';assert.deepEqual(plain(abilities()),['dex']);
  h.c.spells[0].castingAbility='con';assert.deepEqual(plain(abilities()),['con','dex']);h.metadata.classes[0].casting={mode:'unsupported',progression:[]};h.metadata.classes[0].castingAbilities=['str'];assert.deepEqual(plain(abilities()),['str','con','dex']);
});

test('conditional target notes are literal declarations and remain scoped to active selected spells',()=>{
  const h=setup({choices:[target(),{key:'component',label:'Component',type:'select',count:1,options:[{id:'verbal',name:'Verbal'},{id:'somatic',name:'Somatic'}]}],spellModifiers:[
    {targetChoice:'spell-target',when:{choice:'component',includes:'verbal'},notes:['Gift: +1d4 damage; remove verbal.']},
    {targetChoice:'spell-target',when:{choice:'component',includes:'somatic'},notes:['Gift: +1d4 damage; remove somatic.']}]}),source=h.sources()[0];
  h.decide(source,'spell-target','spell-attack');h.decide(source,'component','somatic');let d=h.engine.derive(h.c);assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1]).notes),['Gift: +1d4 damage; remove somatic.']);assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[0]).notes),[]);
  h.decide(source,'component','invalid');d=h.engine.derive(h.c);assert.deepEqual(plain(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1]).notes),[]);
});

test('owned upgradeable cantrips use the existing spell progression grant path',()=>{
  const h=setup({choices:[target('cantrip','spells','upgradeable-cantrip')],grants:[{from:'cantrip',count:1}]}),source=h.sources()[0];h.metadata.spellProgressions=[{id:'progression',entryId:'spell-both',name:'Both attacks',kind:'cantrip',source:'Fixture upgrade',levels:[],automatic:[],options:[{id:'upgrade',name:'Upgrade'}]}];
  h.decide(source,'cantrip','spell-both');const d=h.engine.derive(h.c);assert.ok(d.featPlan.grants.some(grant=>grant.groupId==='progression'&&grant.count===1));assert.deepEqual(plain(d.featPlan.specs[source.id].values.cantrip),['spell-both']);
});

test('a mixed native target accepts cantrips and hexes and enforces each hex option cap',()=>{
  const h=setup({choices:[{...target('spell','spells','upgradeable-spell'),count:2}],grants:[{from:'spell',count:6}]}),source=h.sources()[0];
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
  const built=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
  h.metadata.spellProgressions=['ward','Hex of Wotan','Shielding rune'].map((name,index)=>({
    ...built.spellProgressions.find(profile=>profile.name===name),entryId:h.spells[index].entryId
  }));
  h.decide(source,'spell',h.spells.slice(1).map(spell=>spell.entryId));
  let d=h.engine.derive(h.c);
  assert.deepEqual(plain(d.featPlan.specs[source.id].fields[0].options.map(option=>option.id)),h.spells.map(spell=>spell.entryId));
  for(const entry of h.spells.slice(1)){
    const group=d.choices.find(group=>group.spellEntryId===entry.entryId);
    assert.equal(group.count,6);
    h.c.build.choices[group.id]=Array(6).fill(group.options[0].id);
  }
  d=h.engine.derive(h.c);
  assert.deepEqual(plain(h.spells.slice(1).map(entry=>d.choices.find(group=>group.spellEntryId===entry.entryId).selected.length)),[5,2]);
});

test('native target selectors require owned unsacrificed spells of the declared kind with actual upgrade options',()=>{
  const h=setup({choices:[target()]}),source=h.sources()[0],d=h.engine.derive(h.c);
  h.spells.push({entryId:'unowned',name:'Unowned spell',group:'Arcane cantrips',details:{lvl:'0'}});
  h.metadata.spellProgressions=[
    {entryId:'spell-both',kind:'cantrip',options:[{id:'one'}]},
    {entryId:'spell-attack',kind:'hex',options:[{id:'two'}]},
    {entryId:'spell-quiet',kind:'spell',options:[{id:'leveled-upgrade'}]},
    {entryId:'unowned',kind:'cantrip',options:[{id:'three'}]}
  ];
  const ctx={c:h.c,d,catalog:h.catalog,spells:h.spells,knownSpellRows:h.c.spells,metadata:h.metadata};
  const ids=capability=>plain(h.context.CharacterAutomation.ownedTargets(source,ctx,'spells',capability).map(item=>item.id));
  assert.deepEqual(ids('upgradeable-cantrip'),['spell-both']);
  assert.deepEqual(ids('upgradeable-hex'),['spell-attack']);
  assert.deepEqual(ids('upgradeable-spell'),['spell-both','spell-attack','spell-quiet']);
  d.featPlan.sacrificedSpells=['spell-both'];assert.deepEqual(ids('upgradeable-cantrip'),[]);assert.deepEqual(ids('upgradeable-spell'),['spell-attack','spell-quiet']);
  h.metadata.spellProgressions[2].options=[];assert.deepEqual(ids('upgradeable-spell'),['spell-attack']);
  h.metadata.spellProgressions=[];assert.deepEqual(ids('upgradeable-spell'),[]);
  assert.ok(!ids().includes('custom:handwritten'),'custom sources are excluded from spell scope');
  assert.ok(!ids().includes('unowned'),'unowned spells stay excluded even without a filter');
});

test('a saved confirmation cannot authorize an unowned spell or a different selected spell',()=>{
  const h=setup(publishedRule('Offensive magic')),source=h.sources()[0];
  h.spells.push({entryId:'unowned',name:'Unowned spell',group:'Arcane spells',details:{lvl:'1',effect:'A spell attack and save.'}});
  h.decide(source,'spell-target','unowned');h.decide(source,'spell-mode','both');h.decide(source,'spell-both-eligibility','unowned');
  let d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values['spell-target']),[]);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[3]).attack,0);
  h.decide(source,'spell-target','spell-attack');h.decide(source,'spell-both-eligibility','spell-both');d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values['spell-both-eligibility']),[]);assert.equal(h.context.CharacterFeats.spellModifiers(h.c,d,h.spells[1]).save,0);
});

const publishedNames=['Meta-break: Longer','Meta-break: More uses','Meta-break: Greater chance','Great warrior','Offensive magic','Stable magic','Violent magic','Toxomancy','Extra cantrip upgrade'];
test('the nine published targeted feats use declarations with historical choice keys',()=>{
  const catalog=require('./helpers/catalog.cjs')();
  const expected=[['ability','target'],['ability','target'],['ability','target','chance-mode'],['target','target-eligibility'],['ability','spell-target','spell-mode','spell-attack-eligibility','spell-save-eligibility','spell-both-eligibility'],['spell-target','spell-eligibility'],['spell-target','component','spell-eligibility'],['spell-target'],['ability','cantrip']];
  publishedNames.forEach((name,index)=>{const entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name);assert.ok(entry?.automation,name+' must be declared');assert.deepEqual(entry.automation.choices.map(field=>field.key).sort(),expected[index].sort());});
});

for(const name of publishedNames)test('published '+name+' applies its declaration after renaming the source',()=>{
  const catalog=require('./helpers/catalog.cjs')(),entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name);assert.ok(entry?.automation,name+' must be declared');
  const h=setup(plain(entry.automation)),source=h.sources()[0];
  if(name.startsWith('Meta-break:') || name==='Extra cantrip upgrade')h.decide(source,'ability','wis');
  if(name==='Meta-break: Longer')h.decide(source,'target','Unmodeled source: +1d3 duration instances');
  if(name==='Meta-break: More uses')h.decide(source,'target','Unmodeled source: one more use per rest');
  if(name==='Meta-break: Greater chance'){h.decide(source,'target','Unmodeled source: success on 2 or higher');h.decide(source,'chance-mode','success');}
  if(name==='Great warrior'){h.spells[1].details.effect='Spend one rest die to deal damage.';h.decide(source,'target','spell-attack');h.decide(source,'target-eligibility','spell-attack');}
  if(name==='Offensive magic'){h.decide(source,'ability','int');h.decide(source,'spell-target','spell-both');h.decide(source,'spell-mode','both');h.decide(source,'spell-both-eligibility','spell-both');}
  if(name==='Stable magic'){h.decide(source,'spell-target','spell-quiet');h.decide(source,'spell-eligibility','spell-quiet');}
  if(name==='Violent magic'){h.decide(source,'spell-target','spell-attack');h.decide(source,'component','somatic');h.decide(source,'spell-eligibility','spell-attack');}
  if(name==='Toxomancy')h.decide(source,'spell-target','spell-attack');
  if(name==='Extra cantrip upgrade'){
    h.metadata.spellProgressions=[{id:'progression',entryId:'spell-both',name:'Both attacks',kind:'cantrip',source:'Fixture upgrade',levels:[],automatic:[],options:[{id:'upgrade',name:'Upgrade'}]}];h.decide(source,'cantrip','spell-both');
  }
  const d=h.engine.derive(h.c),spec=d.featPlan.specs[source.id],modifications=h.spells.map(spell=>plain(h.context.CharacterFeats.spellModifiers(h.c,d,spell)));assert.deepEqual(plain(spec.missing),[]);
  if(name==='Offensive magic'){assert.deepEqual(modifications[0],{attack:1,save:1,notes:[]});assert.equal(modifications[1].attack,0);assert.equal(d.abilities.int,11);}
  if(name.startsWith('Meta-break:') || name==='Extra cantrip upgrade')assert.equal(d.abilities.wis,11);
  if(name.startsWith('Meta-break:')){assert.ok(d.featPlan.notes[source.id].some(note=>/Unmodeled source/.test(note)));assert.ok(modifications.every(modifier=>modifier.attack===0 && modifier.save===0 && modifier.notes.length===0));}
  if(name==='Great warrior'){assert.match(modifications[1].notes.join(' '),/extra 2 times per rest at no rest dice cost/);assert.doesNotMatch(modifications[1].notes.join(' '),/undefined/);}
  if(name==='Stable magic')assert.match(modifications[2].notes.join(' '),/\+2 turns.*60 feet/);
  if(name==='Violent magic')assert.match(modifications[1].notes.join(' '),/\+1d4 damage.*somatic/);
  if(name==='Toxomancy')assert.match(modifications[1].notes.join(' '),/\+1d4 poison damage/);
  if(name==='Extra cantrip upgrade')assert.ok(d.featPlan.grants.some(grant=>grant.groupId==='progression'&&grant.count===1));
  const saved=h.State.importCharacter(h.State.exportCharacter(h.c));assert.deepEqual(plain(saved.build.featChoices[source.id]),plain(h.c.build.featChoices[source.id]));
});
