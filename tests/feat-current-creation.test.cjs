'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
const copy=value=>JSON.parse(JSON.stringify(value)),number=value=>value || 0;
function setup(race='Gnome',rank=0,level=2,names=['Power source','Small infiltrator','Child of Og','Wildspeech','Expertise']) {
  const data=copy(catalog),compiled=copy(metadata);
  data.find(section=>section.key==='feats').entries=data.find(section=>section.key==='feats').entries.filter(entry=>names.includes(entry.name));
  // The printed remnant prerequisite remains unresolved; test its bonus with
  // literal qualifying facts, without redirecting the published Relic ancestry.
  if(race==='Remnant')compiled.races.push({id:'literal-remnant',entryId:'literal-remnant',name:'Remnant',traits:[],speed:30,size:'medium',abilityChoices:[],proficiencies:[]});
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const State=context.CharacterState,rules=context.CharacterRules.create(compiled,data),c=rules.enable(State.normalizeCharacter({level,abilities:Object.fromEntries(['str','dex','con','int','wis','cha'].map(code=>[code,20])),training:{skills:rank?{'Animal Handling':rank}:{}}}));
  c.build.classId=compiled.classes.find(owner=>owner.name==='Fighter').id;c.build.raceId=compiled.races.find(owner=>owner.name.toLowerCase()===race.toLowerCase()).id;
  return {context,State,rules,c,data,compiled,derive(){return this.rules.derive(this.c);}};
}
function picker(h,level=2) {
  const asi=h.derive().choices.find(group=>group.label==='Ability score improvement' && group.level===level);assert.ok(asi,'Fighter ASI at '+level);
  h.c.build.choices[asi.id]=[asi.featureId+':feat'];return h.derive().choices.find(group=>group.kind==='feat' && group.featureId===asi.featureId);
}
function take(h,name,level=2) {
  const group=picker(h,level),option=group.options.find(option=>option.name===name);assert.ok(option,name+' is eligible');h.c.build.choices[group.id]=[option.id];
  const feat=h.derive().features.find(feature=>feature.parent==='Feat' && feature.entryId===option.id && feature.groupId===group.id);assert.ok(feat);
  return {feat,groupId:group.id,entryId:option.id};
}
function remove(h,source){h.c.build.choices[source.groupId]=[];}
function restore(h,source){h.c.build.choices[source.groupId]=[source.entryId];}
function projected(h,source){return h.derive().featPlan.effects.find(effect=>effect.sourceFeat===source.feat.id)?.effect || {};}

test('all current feats supply authoritative ability and repeat metadata to fresh creation',()=>{
  const h=setup(),Feats=h.context.CharacterFeats,entries=catalog.find(section=>section.key==='feats').entries;
  const repeats={'Eviscerate':2,'Hex casting':100,'Meta-break: Greater chance':100,'Armor proficiency':100,'Bowmanship':3,'Improved sneak attack':2,'Dual wielding':3,'Rapid reload':100};
  assert.ok(entries.length>0);
  for(const entry of entries){
    assert.equal(typeof entry.automation.abilityIncrease,'boolean',entry.name);assert.ok(Number.isSafeInteger(entry.automation.repeatLimit) && entry.automation.repeatLimit>=1,entry.name);
    const compiled=metadata.automation.sources[entry.entryId];assert.ok(compiled,entry.name+' compiles as a current source');assert.equal(compiled.abilityIncrease,entry.automation.abilityIncrease);assert.equal(compiled.repeatLimit,entry.automation.repeatLimit);
    assert.equal(Feats.grantsAbility(entry),compiled.abilityIncrease,entry.name);assert.equal(Feats.repeatLimit(entry),compiled.repeatLimit,entry.name);
    assert.ok(!metadata.automation.coverage.some(row=>row.source===entry.entryId && row.status==='legacy'),entry.name);
  }
  for(const [name,limit] of Object.entries(repeats)){const entry=entries.find(entry=>entry.name===name);assert.ok(entry,name);assert.equal(Feats.repeatLimit(entry),limit,name);}
  assert.equal(Feats.grantsAbility(entries.find(entry=>entry.name==='Wildspeech')),true);
});
test('feat creation rejects uncompiled entries instead of inferring flags from their prose',()=>{
  const {CharacterFeats:Feats}=setup().context;
  for(const entry of [{name:'Raw feat',details:{description:'Gain +1 to strength. Can be taken multiple times.'}},{name:'Partial definition',automation:{effects:[{add:{abilities:{str:1}}}]}}]){
    assert.throws(()=>Feats.grantsAbility(entry),/compiled feat/i);assert.throws(()=>Feats.repeatLimit(entry),/compiled feat/i);
  }
  const declared={name:'Current rules',details:{description:'Gain +1 to strength. Can be taken multiple times.'},automation:{abilityIncrease:false,repeatLimit:1}};
  assert.equal(Feats.grantsAbility(declared),false);assert.equal(Feats.repeatLimit(declared),1);
});
test('feat requirements read the current property without the retired source alias',()=>{
  const Prerequisites=setup().context.CharacterPrerequisites;
  assert.deepEqual(copy(Prerequisites.requirements({details:{requires:['99 Intelligence']}})),[]);
  assert.deepEqual(copy(Prerequisites.requirements({details:{requirements:['13 Intelligence'],requires:['99 Intelligence']}})),['13 Intelligence']);
});
test('fresh character state uses source choices without a retired feat benefit store',()=>{
  const h=setup(),fresh=h.State.normalizeCharacter({build:{enabled:true}});
  assert.deepEqual(copy(fresh.build.featChoices),{});assert.equal(Object.hasOwn(fresh.build,'featBenefits'),false);
});
test('unused retired fields do not invalidate a current casting resource snapshot',()=>{
  const h=setup(),Casting=h.context.CharacterCasting,cls=h.compiled.classes.find(owner=>owner.name==='Wizard');h.c.build.classId=cls.id;
  const casting=Casting.derive(h.c,cls,{abilities:h.c.abilities,classLevel:2}),pool=casting.pools.find(pool=>pool.max>0);assert.ok(pool);
  h.c.build.featBenefits={'unused':['rest-die']};
  const spent=Casting.change(h.c,casting,pool.id,-1);assert.equal(spent.build.casting.spent[pool.id],1);
});

test('Power source grants its printed permanent two maximum rest dice and retains its upgrade choice',()=>{
  const h=setup('Remnant'),before=h.derive(),source=take(h,'Power source'),after=h.derive();
  assert.equal(after.restMaximum-before.restMaximum,2);assert.ok(after.featPlan.specs[source.feat.id].fields.some(field=>field.key==='upgrade'));
  remove(h,source);assert.equal(h.derive().restMaximum,before.restMaximum);restore(h,source);assert.equal(h.derive().restMaximum,after.restMaximum);
  const relic=setup('Relic');assert.ok(!picker(relic).options.some(option=>option.name==='Power source'));
});
test('Small infiltrator grants permanent Stealth three while retaining Dexterity one',()=>{
  const h=setup('Dwarf'),before=h.derive(),source=take(h,'Small infiltrator'),after=h.derive();
  assert.equal(number(after.skillBonuses.Stealth)-number(before.skillBonuses.Stealth),3);assert.equal(after.abilities.dex-before.abilities.dex,1);
  remove(h,source);assert.equal(number(h.derive().skillBonuses.Stealth),number(before.skillBonuses.Stealth));assert.equal(h.derive().abilities.dex,before.abilities.dex);
  restore(h,source);assert.equal(h.derive().abilities.dex,after.abilities.dex);assert.equal(h.derive().skillBonuses.Stealth,after.skillBonuses.Stealth);
});
test('Child of Og grants permanent Intimidation two and Block checks two',()=>{
  const h=setup('Half-orc'),before=h.derive(),source=take(h,'Child of Og'),after=h.derive();
  assert.equal(number(after.skillBonuses.Intimidation)-number(before.skillBonuses.Intimidation),2);assert.equal(after.blockCheck-before.blockCheck,2);
  remove(h,source);assert.equal(h.derive().blockCheck,before.blockCheck);assert.equal(number(h.derive().skillBonuses.Intimidation),number(before.skillBonuses.Intimidation));
  restore(h,source);assert.equal(h.derive().blockCheck,after.blockCheck);
});
test('Wildspeech grants only the permanent tier established by training before acquisition',()=>{
  for(const [rank,wanted,wisdom] of [[0,1,0],[1,2,0],[2,2,1]]){
    const h=setup('Gnome',rank),before=h.derive(),source=take(h,'Wildspeech');
    for(let pass=0;pass<3;pass++){
      h.c=h.rules.reconcile(h.c);const d=h.derive();assert.equal(d.skillRanks['Animal Handling'],wanted);assert.equal(d.abilities.wis-before.abilities.wis,wisdom);assert.equal(number(h.c.training.skills['Animal Handling']),rank);
      assert.ok(!d.warnings.some(warning=>warning.includes('did not reach a stable result')));
    }
    remove(h,source);assert.equal(number(h.derive().skillRanks['Animal Handling']),rank);assert.equal(h.derive().abilities.wis,before.abilities.wis);
    restore(h,source);assert.equal(h.derive().skillRanks['Animal Handling'],wanted);assert.equal(h.derive().abilities.wis-before.abilities.wis,wisdom);
    h.c.level=1;assert.equal(number(h.derive().skillRanks['Animal Handling']),rank);h.c.level=2;assert.equal(h.derive().skillRanks['Animal Handling'],wanted);
  }
});
test('Wildspeech reads selected class training and excludes later expertise from its tier',()=>{
  const trained=setup();trained.c.build.skills=['Animal Handling'];const before=trained.derive();assert.equal(before.skillRanks['Animal Handling'],1);
  take(trained,'Wildspeech');assert.equal(trained.derive().skillRanks['Animal Handling'],2);assert.equal(trained.derive().abilities.wis,before.abilities.wis);
  const h=setup('Gnome',0,5),base=h.derive(),wild=take(h,'Wildspeech',2),expertise=take(h,'Expertise',5);
  h.c.build.featChoices[expertise.feat.id]={expertise:['Animal Handling']};assert.equal(h.derive().skillRanks['Animal Handling'],2);assert.equal(h.derive().abilities.wis,base.abilities.wis);assert.equal(projected(h,wild).skills['Animal Handling'],1);
  remove(h,expertise);assert.equal(h.derive().skillRanks['Animal Handling'],1);restore(h,expertise);assert.equal(h.derive().skillRanks['Animal Handling'],2);assert.equal(number(projected(h,wild).abilities?.wis),0);
});
test('removing earlier Expertise recalculates the later Wildspeech tier without using its own benefit',()=>{
  const h=setup('Gnome',1,5),base=h.derive(),expertise=take(h,'Expertise',2);h.c.build.featChoices[expertise.feat.id]={expertise:['Animal Handling']};
  const wild=take(h,'Wildspeech',5);assert.equal(h.derive().abilities.wis-base.abilities.wis,1);assert.equal(projected(h,wild).abilities.wis,1);
  remove(h,expertise);assert.equal(h.derive().skillRanks['Animal Handling'],2);assert.equal(h.derive().abilities.wis,base.abilities.wis);assert.equal(projected(h,wild).skills['Animal Handling'],2);
  restore(h,expertise);assert.equal(h.derive().abilities.wis-base.abilities.wis,1);h.c.level=4;assert.equal(h.derive().abilities.wis,base.abilities.wis);h.c.level=5;assert.equal(h.derive().abilities.wis-base.abilities.wis,1);
});
test('fresh selected feat choices apply their declared bonuses once and revoke with the source',()=>{
  const h=setup('Gnome',0,2,['Skilled']),before=h.derive(),source=take(h,'Skilled');h.c.build.featChoices[source.feat.id]={skills:['Nature','Arcana'],ability:['int']};
  const d=h.derive();assert.equal(d.skillRanks.Nature,1);assert.equal(d.skillRanks.Arcana,1);assert.equal(d.abilities.int-before.abilities.int,1);assert.deepEqual(copy(d.featPlan.specs[source.feat.id].missing),[]);
  remove(h,source);assert.equal(number(h.derive().skillRanks.Nature),number(before.skillRanks.Nature));assert.equal(h.derive().abilities.int,before.abilities.int);
  restore(h,source);assert.equal(h.derive().skillRanks.Arcana,1);assert.equal(h.derive().abilities.int,d.abilities.int);
});
