'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),plain=value=>JSON.parse(JSON.stringify(value));
const output=path.resolve(process.env.VARA_MONSTER_TEST_OUTPUT || path.join(root,'site')),manifest=JSON.parse(fs.readFileSync(path.join(output,'data/catalog-manifest.json'),'utf8')),compiled=JSON.parse(fs.readFileSync(path.join(output,manifest.builder),'utf8'));
const names=['Expanded metamagic','Grudgebearer','Extra fighting skills','Extra Ranger training','Hand to hand combat','Shield-brother','Great determination','Heavy wielding','High metabolism','Pilgrims cantrip','Bowmanship','Eviscerate','Improved sneak attack'];
function published(name){const entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name);assert.ok(entry?.automation,name+' must declare its supported mechanics');const rule=compiled.automation.sources[entry.entryId];assert.ok(rule,name+' must publish its resolved mechanics');return plain(rule);}
function setup(rule,{count=1,dex=10,withList=false}={}){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const entry={entryId:'fixture-gift',name:'Unregistered gift',group:'Fixtures',details:{description:'Fixture rules.',requirements:'none'},automation:rule};
  const features=[{id:'grant',name:'Fixture gift',level:1,details:'',choices:[],grantsFeat:count}];
  if(withList)features.push({id:'local-training',name:'Unregistered training',level:1,details:'Choose one feature.',choices:[{id:'local-list',label:'Local choices',count:1,options:['first','second','third','fourth'].map(id=>({id,name:id,details:'Fixture.'}))}]});
  const metadata={races:[],classes:[{id:'class',name:'Unregistered class',hitDie:'d8',saves:[],proficiencies:{armor:'Light shields'},castingAbilities:[],archetypeLevels:[],features}],archetypes:[]};
  const data=[catalog.find(section=>section.key==='items'),{key:'feats',entries:[entry]}],State=context.CharacterState,engine=context.CharacterRules.create(metadata,data),c=engine.enable(State.normalizeCharacter({level:3,abilities:{dex}}));c.build.classId='class';c.build.choices['grant:granted-feat']=Array(count).fill(entry.entryId);
  const derive=()=>engine.derive(c),source=()=>derive().featPlan.sources.find(source=>source.entryId===entry.entryId),decide=(key,values)=>{(c.build.featChoices[source().id] ||= {})[key]=Array.isArray(values)?values:[values];};
  const equip=name=>{const item=data[0].entries.find(item=>item.name===name);assert.ok(item);c.inventory=[{id:'gear',entryId:item.entryId,name:item.name,quantity:1,equipped:true}];};
  return {context,State,engine,c,entry,derive,source,decide,equip};
}

test('published basic feats retain historical fields, repeat limits and manual source notes',()=>{
  const expected={'Expanded metamagic':['metamagic'],'Grudgebearer':['grudge'],'Extra fighting skills':['ability'],'Extra Ranger training':['ability'],'Hand to hand combat':['ability'],'Shield-brother':[],'Great determination':['ability'],'Heavy wielding':['ability'],'High metabolism':['ability'],'Pilgrims cantrip':[],'Bowmanship':[],'Eviscerate':[],'Improved sneak attack':[]};
  for(const name of names){const rule=published(name);assert.deepEqual((rule.choices || []).map(field=>field.key),expected[name]);assert.ok(rule.notes?.length,name+' must keep its remaining printed powers visible');assert.equal(rule.repeatLimit,{'Bowmanship':3,'Eviscerate':2,'Improved sneak attack':2}[name] || 1);}
  assert.deepEqual(published('Bowmanship').repeatRequirements,['Dexterity 14','Dexterity 18','Dexterity 22']);
  assert.deepEqual(published('Eviscerate').repeatRequirements,['Dexterity 16','Dexterity 18']);
  for(const [name,owner,feature] of [['Extra fighting skills','Fighter','Fighting skills'],['Extra Ranger training','Ranger','Ranger training']]){
    const grant=published(name).grants[0];assert.equal(grant.count,2);assert.ok(grant.groupId.includes(owner));assert.ok(grant.groupId.includes(feature));assert.ok(grant.allowed.length);
  }
});

test('renamed passive declarations preserve selected ability restrictions and round-trip saved decisions',()=>{
  for(const [name,allowed] of [['Great determination',['str','dex','con','int','wis','cha']],['Heavy wielding',['str','con']],['High metabolism',['str','cha','con']]]){
    const h=setup(published(name)),source=h.source();let spec=h.derive().featPlan.specs[source.id];
    assert.deepEqual(plain(spec.fields[0].options.map(option=>option.id)),allowed);h.decide('ability',allowed.at(-1));assert.equal(h.derive().abilities[allowed.at(-1)],11);
    const saved=h.State.importCharacter(h.State.exportCharacter(h.c));saved.build.choices['grant:granted-feat']=[];assert.equal(h.engine.derive(saved).abilities[allowed.at(-1)],10);assert.deepEqual(plain(saved.build.featChoices[source.id].ability),[allowed.at(-1)]);
    saved.build.choices['grant:granted-feat']=[h.entry.entryId];assert.equal(h.engine.derive(saved).abilities[allowed.at(-1)],11);
    h.entry.automation.effects.find(effect=>effect.target==='abilities').amount=2;assert.equal(h.derive().abilities[allowed.at(-1)],12);
  }
  const pilgrim=setup(published('Pilgrims cantrip'));assert.equal(pilgrim.derive().abilities.wis,11);assert.deepEqual(plain(pilgrim.derive().featPlan.spells),[]);
});

test('renamed optional grudge and metamagic controls use saved keys and declared counts',()=>{
  const grudge=setup(published('Grudgebearer'));let spec=grudge.derive().featPlan.specs[grudge.source().id];assert.deepEqual(plain(spec.missing),[]);assert.equal(spec.fields[0].optional,true);
  grudge.decide('grudge','The bronze guardian');assert.deepEqual(plain(grudge.derive().featPlan.specs[grudge.source().id].values.grudge),['The bronze guardian']);
  const h=setup(published('Expanded metamagic'));h.decide('metamagic',['First effect','Second effect']);let d=h.derive();spec=d.featPlan.specs[h.source().id];assert.deepEqual(plain(spec.missing),[]);assert.deepEqual(plain(spec.values.metamagic),['First effect','Second effect']);assert.equal(d.effects.metamagicMaximum,1);
  h.entry.automation.choices[0].count=1;h.entry.automation.effects[0].add.metamagicMaximum=3;d=h.derive();assert.deepEqual(plain(d.featPlan.specs[h.source().id].values.metamagic),['First effect']);assert.equal(d.effects.metamagicMaximum,3);assert.deepEqual(plain(h.c.build.featChoices[h.source().id].metamagic),['First effect','Second effect']);
});

test('renamed equipment declarations update AC as weapon and shield equipment changes',()=>{
  const h=setup(published('Hand to hand combat'));h.decide('ability','dex');assert.equal(h.derive().abilities.dex,11);assert.equal(h.derive().armorClass,11);
  h.equip('Dagger');assert.equal(h.derive().armorClass,10);h.c.inventory=[];assert.equal(h.derive().armorClass,11);
  h.entry.automation.effects.find(effect=>effect.add?.equipmentRules).add.equipmentRules[0].effects.ac=3;assert.equal(h.derive().armorClass,13);
  const shield=setup(published('Shield-brother'));assert.equal(shield.derive().armorClass,10);shield.equip('Round shield');assert.equal(shield.derive().armorClass,13);shield.c.inventory=[];assert.equal(shield.derive().armorClass,10);
  assert.ok(shield.derive().featPlan.specs[shield.source().id].notes.some(note=>/adjacent|ally/i.test(note)));
});

test('renamed static list grants extend an unregistered core list and revoke cleanly',()=>{
  for(const name of ['Extra fighting skills','Extra Ranger training']){
    const rule=published(name);rule.grants[0].groupId='local-list';rule.grants[0].allowed=['first','second','third','fourth'];const h=setup(rule,{withList:true});h.decide('ability','cha');
    let d=h.derive();assert.equal(d.abilities.cha,11);assert.equal(d.choices.find(group=>group.id==='local-list').count,3);h.c.build.choices['local-list']=['first','second','third'];assert.equal(h.derive().choices.find(group=>group.id==='local-list').selected.length,3);
    h.entry.automation.grants[0].count=3;assert.equal(h.derive().choices.find(group=>group.id==='local-list').count,4);h.c.build.choices['grant:granted-feat']=[];d=h.derive();assert.equal(d.choices.find(group=>group.id==='local-list').count,1);assert.equal(d.choices.find(group=>group.id==='local-list').selected.length,1);assert.deepEqual(plain(h.c.build.choices['local-list']),['first','second','third']);
  }
});

test('published static selectors add two selections to the real Fighter and Ranger lists',()=>{
  for(const [name,className,featureName,level,expected] of [['Extra fighting skills','Fighter','Fighting skills',1,4],['Extra Ranger training','Ranger','Ranger training',3,5]]){
    published(name);const context=vm.createContext({crypto:require('node:crypto').webcrypto});
    for(const file of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',file+'.js'),'utf8'),context);
    const metadata=plain(compiled),cls=metadata.classes.find(owner=>owner.name===className),entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name);
    cls.features.push({id:'fixture-grant',name:'Fixture gift',level,details:'',choices:[],grantsFeat:1});
    const engine=context.CharacterRules.create(metadata,catalog),c=engine.enable(context.CharacterState.normalizeCharacter({level}));c.build.classId=cls.id;c.build.raceId=metadata.races.find(race=>race.name==='Human').id;c.build.choices['fixture-grant:granted-feat']=[entry.entryId];
    let d=engine.derive(c),source=d.featPlan.sources.find(source=>source.entryId===entry.entryId);assert.ok(source);c.build.featChoices[source.id]={ability:['str']};d=engine.derive(c);
    assert.equal(d.choices.find(group=>group.featureName===featureName).count,expected);assert.equal(d.abilities.str,11);assert.deepEqual(plain(d.featPlan.specs[source.id].values.ability),['str']);
  }
});

test('renamed repeated declarations enforce their caps and per-copy Dexterity thresholds',()=>{
  for(const [name,tiers] of [['Bowmanship',[[14,1],[18,2],[22,3]]],['Eviscerate',[[16,1],[18,2]]],['Improved sneak attack',[[10,2]]]]){
    const h=setup(published(name),{count:4,dex:tiers[0][0]});assert.equal(h.context.CharacterFeats.grantsAbility(h.entry),false);
    for(const [dex,count] of tiers){h.c.abilities.dex=dex;assert.equal(h.derive().featPlan.sources.length,count,name+' at Dexterity '+dex);}
    h.entry.automation.repeatLimit=1;assert.equal(h.derive().featPlan.sources.length,1);assert.equal(h.c.build.choices['grant:granted-feat'].length,4);
  }
});
