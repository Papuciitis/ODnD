'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')();
const manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
const built=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
const plain=value=>JSON.parse(JSON.stringify(value));
function setup(raceName='Human',className='Fighter',level=1){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const metadata=plain(built),State=context.CharacterState,rules=context.CharacterRules.create(metadata,catalog),c=rules.enable(State.normalizeCharacter({level}));
  c.build.classId=metadata.classes.find(owner=>owner.name===className).id;c.build.raceId=metadata.races.find(owner=>owner.name===raceName).id;
  return {context,metadata,State,rules,c};
}
function selectSkilled(h,group){
  const entry=group.options.find(option=>option.name==='Skilled');assert.ok(entry);
  const id=group.id+':'+entry.id;
  h.c.build.choices[group.id]=[entry.id];h.c.build.featChoices[id]={ability:['int'],skills:['Arcana','Nature']};
  const d=h.rules.derive(h.c);assert.ok(d.features.some(source=>source.id===id));assert.equal(d.skillRanks.Arcana,1);assert.equal(d.abilities.int,11);
  return id;
}

test('Human starting feat retains its saved picker and nested answers through ancestry changes and backups',()=>{
  const h=setup(),raceId=h.c.build.raceId,trait=h.metadata.races.find(owner=>owner.id===raceId).traits.find(source=>source.name==='Extra Feat');
  const group=h.rules.derive(h.c).choices.find(group=>group.id===trait.id+':granted-feat');assert.ok(group);assert.equal(group.count,1);
  const sourceId=selectSkilled(h,group),answers=plain(h.c.build.featChoices[sourceId]);
  h.c.build.raceId=h.metadata.races.find(owner=>owner.name==='Dragonborn').id;
  let d=h.rules.derive(h.c);assert.ok(!d.features.some(source=>source.id===sourceId));assert.equal(d.skillRanks.Arcana || 0,0);assert.equal(d.abilities.int,10);
  assert.deepEqual(plain(h.c.build.featChoices[sourceId]),answers);
  h.c=h.State.importCharacter(h.State.exportCharacter(h.c));h.c.build.raceId=raceId;
  d=h.rules.derive(h.c);assert.ok(d.features.some(source=>source.id===sourceId));assert.equal(d.skillRanks.Arcana,1);assert.equal(d.abilities.int,11);
  assert.deepEqual(plain(h.c.build.featChoices[sourceId]),answers);
});

for(const [raceName,featureName,optionName] of [['Ginasi','Ginasi lineage','Distant descendant'],['Shadowling','Shadowling origin','Shadowling descendant']]){
  test(raceName+' descendant feat keeps historical option picker IDs and restores inactive nested answers',()=>{
    const h=setup(raceName),origin=h.rules.derive(h.c).choices.find(group=>group.featureName===featureName),selected=origin.options.find(option=>option.name===optionName);
    assert.ok(selected);h.c.build.choices[origin.id]=[selected.id];
    const pickerId=origin.id+':feat:'+selected.id,group=h.rules.derive(h.c).choices.find(group=>group.id===pickerId);assert.ok(group);assert.equal(group.count,1);
    const sourceId=selectSkilled(h,group),answers=plain(h.c.build.featChoices[sourceId]);
    h.c.build.choices[origin.id]=[];let d=h.rules.derive(h.c);
    assert.ok(!d.choices.some(group=>group.id===pickerId));assert.equal(d.skillRanks.Arcana || 0,0);assert.equal(d.abilities.int,10);
    h.c=h.State.importCharacter(h.State.exportCharacter(h.c));h.c.build.choices[origin.id]=[selected.id];d=h.rules.derive(h.c);
    assert.ok(d.features.some(source=>source.id===sourceId));assert.equal(d.skillRanks.Arcana,1);assert.equal(d.abilities.int,11);
    assert.deepEqual(plain(h.c.build.featChoices[sourceId]),answers);
  });
}

test('changing a compiled starting grant count changes the existing picker without changing its identity',()=>{
  const h=setup(),race=h.metadata.races.find(owner=>owner.id===h.c.build.raceId),trait=race.traits.find(source=>source.name==='Extra Feat');
  const pickerId=trait.id+':granted-feat';assert.equal(h.rules.derive(h.c).choices.find(group=>group.id===pickerId).count,1);
  trait.grantsFeat=2;race.name='Unregistered ancestry';trait.name='Unregistered starting grant';
  assert.equal(h.rules.derive(h.c).choices.find(group=>group.id===pickerId).count,2);
  trait.grantsFeat=1;assert.equal(h.rules.derive(h.c).choices.find(group=>group.id===pickerId).count,1);
});

test('all four Occultist reward copies retain restricted feat pickers and paired mark gating',()=>{
  const h=setup('Dragonborn','Occultist',11),expected=[1,3,7,11],owner=h.metadata.classes.find(owner=>owner.id===h.c.build.classId),features=owner.features;
  h.c.abilities.con=16;
  for(const level of expected){
    owner.features=features.filter(feature=>feature.level===level&&feature.choices.some(group=>group.options.some(option=>option.grantsFeat)));
    h.c.level=level;h.c.build.choices={};
    let d=h.rules.derive(h.c),reward=d.choices.find(group=>group.level===level&&/^(?:Extra )?Reward$/.test(group.label));
    if(!reward){const gate=d.choices.find(group=>group.level===level&&group.label==='Extra mark and reward (optional)');assert.ok(gate);h.c.build.choices[gate.id]=[gate.options[0].id];d=h.rules.derive(h.c);reward=d.choices.find(group=>group.level===level&&/^(?:Extra )?Reward$/.test(group.label));}
    const mark=d.choices.find(group=>group.level===level&&/^(?:Extra )?Mark$/.test(group.label)),selected=reward.options.find(option=>option.name==='Gain a feat that does not grant an increase to ability scores.');assert.ok(selected);
    h.c.build.choices[mark.id]=[mark.options[0].id];h.c.build.choices[reward.id]=[selected.id];
    const pickerId=reward.id+':feat:'+selected.id,picker=h.rules.derive(h.c).choices.find(group=>group.id===pickerId);assert.ok(picker,'reward at level '+level);
    assert.ok(picker.options.some(option=>option.name==='Grit'));assert.ok(!picker.options.some(option=>option.name==='Skilled'));
    h.c.build.choices[mark.id]=[];assert.ok(!h.rules.derive(h.c).choices.some(group=>group.id===pickerId),'incomplete mark/reward pair deactivates the feat picker');
    h.c.build.choices[mark.id]=[mark.options[0].id];assert.ok(h.rules.derive(h.c).choices.some(group=>group.id===pickerId));
  }
});
