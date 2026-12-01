'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')();
const manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
const current=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
const clone=value=>JSON.parse(JSON.stringify(value));

function engine(metadata=clone(current),data=clone(catalog)){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const rules=context.CharacterRules.create(metadata,data),State=context.CharacterState;
  const c=rules.enable(State.normalizeCharacter({level:4,abilities:{str:14,dex:14,con:14,int:14,wis:14,cha:14}}));
  c.build.classId=metadata.classes.find(row=>row.name==='Fighter').id;
  return {context,rules,State,c,metadata,data};
}
function fortitude(h){
  h.c.build.raceId=h.metadata.races.find(row=>row.name==='Dwarf').id;
  const group=h.rules.derive(h.c).choices.find(row=>row.parent==='Dwarf' && row.options.some(option=>option.name==='Dwarven fortitude'));
  const option=group.options.find(row=>row.name==='Dwarven fortitude');
  const rule=h.metadata.automation.sources[option.automationId];
  assert.ok(rule,'Dwarven fortitude must use a declaration');
  return {group,option,rule};
}
function featGrant(h){
  const improvement=h.rules.derive(h.c).choices.find(row=>row.options.some(option=>option.name==='Take a feat'));
  h.c.build.choices[improvement.id]=[improvement.options.find(row=>row.name==='Take a feat').id];
  return h.rules.derive(h.c).choices.find(row=>row.kind==='feat');
}

test('declared equipment conditions follow their current values and deactivate when armor is removed',()=>{
  const h=engine(),group=h.rules.derive(h.c).choices.find(group=>group.featureName==='Fighting skills'),option=group.options.find(option=>option.name==='Armor training');
  const rule=h.metadata.automation.sources[option.automationId];assert.ok(rule,'Armor training must be declared');
  const armor={name:'Test armor',group:'Light armor',details:{'Base AC':12,properties:''}};
  h.data.find(section=>section.key==='items').entries.push(armor);
  h.c.inventory.push({id:'test-armor',name:armor.name,entryId:JSON.stringify(['items',armor.group,armor.name]),equipped:true,quantity:1});
  const base=h.rules.derive(h.c).armorClass;h.c.build.choices[group.id]=[option.id];
  assert.equal(h.rules.derive(h.c).armorClass,base+1);
  rule.effects[0].add.equipmentRules[0].effects.ac=4;option.name='Unregistered armor gift';
  const d=h.rules.derive(h.c);assert.equal(d.armorClass,base+4);
  assert.ok(d.featPlan.notes[d.featPlan.sources.find(source=>source.optionId===option.id).id].some(note=>/\+4 AC while wearing armor/.test(note)));
  h.c.inventory[0].equipped=false;assert.equal(h.rules.derive(h.c).armorClass,12);
  const restored=h.State.importCharacter(h.State.exportCharacter(h.c));assert.deepEqual(clone(restored.build.choices[group.id]),[option.id]);
});

test('changing the declared HP value changes the sheet and its mechanical summary',()=>{
  const h=engine(),{group,option,rule}=fortitude(h),base=h.rules.derive(h.c).hpMaximum;
  h.c.build.choices[group.id]=[option.id];
  assert.equal(h.rules.derive(h.c).hpMaximum-base,4);
  rule.effects.find(row=>row.add?.hpPerLevel).add.hpPerLevel=3;
  const derived=h.rules.derive(h.c);
  assert.equal(derived.hpMaximum-base,12);
  const source=derived.featPlan.sources.find(source=>source.optionId===option.id);
  assert.ok(derived.featPlan.notes[source.id].some(note=>/\+3 HP per level/.test(note)));
});

test('declared passive effects survive an unfamiliar display name and saved choice round trips',()=>{
  const h=engine(),{group,option}=fortitude(h),base=h.rules.derive(h.c).hpMaximum;
  h.c.build.choices[group.id]=[option.id];
  const originalId=option.id;
  const raw=h.metadata.races.find(row=>row.name==='Dwarf').traits.flatMap(row=>row.choices).flatMap(row=>row.options).find(row=>row.id===originalId);
  raw.name='Unregistered resilience';
  const reopened=h.State.importCharacter(h.State.exportCharacter(h.c));
  assert.equal(h.rules.derive(reopened).hpMaximum-base,4);
  reopened.build.choices[group.id]=[];
  assert.equal(h.rules.derive(reopened).hpMaximum,base);
  reopened.build.choices[group.id]=[originalId];
  assert.equal(h.rules.derive(reopened).hpMaximum-base,4);
});

test('Elder blood retains its seventh-class-level increase across multiclassing and level removal',()=>{
  const h=engine(),sorcerer=h.metadata.classes.find(row=>row.name==='Sorcerer'),fighter=h.metadata.classes.find(row=>row.name==='Fighter');
  h.c.build.classId=sorcerer.id;h.c.level=6;
  const group=h.rules.derive(h.c).choices.find(row=>row.parent==='Sorcerer' && row.options.some(option=>option.name==='Elder blood'));
  h.c.build.choices[group.id]=[group.options.find(row=>row.name==='Elder blood').id];
  assert.equal(h.rules.derive(h.c).restMaximum,7);
  h.c.level=7;assert.equal(h.rules.derive(h.c).restMaximum,9);
  h.c.level=12;h.c.build.classOrder=[...Array(6).fill(sorcerer.id),...Array(6).fill(fighter.id)];
  assert.equal(h.rules.derive(h.c).restMaximum,13);
  h.c.level=6;h.c.build.classOrder=[];
  assert.equal(h.rules.derive(h.c).restMaximum,7);
});

test('simple feat controls use the existing saved choice keys and declared counts',()=>{
  const h=engine(),entry=h.data.find(row=>row.key==='feats').entries.find(row=>row.name==='Skilled');
  assert.ok(entry.automation,'Skilled must use a declaration');
  const grant=featGrant(h);
  h.c.build.choices[grant.id]=[h.context.RuleIdentity.entryId('feats',entry)];
  let d=h.rules.derive(h.c),source=d.featPlan.sources.find(row=>row.name==='Skilled');
  h.c.build.featChoices[source.id]={ability:['wis'],skills:['Arcana','Nature','Religion']};
  d=h.rules.derive(h.c);
  assert.equal(d.abilities.wis,15);
  assert.equal(d.featPlan.specs[source.id].values.skills.length,2);
  const declaration=h.metadata.automation.sources[JSON.stringify(['feats',entry.group,entry.name])];
  declaration.choices.find(row=>row.key==='skills').count=3;
  declaration.effects.find(row=>row.target==='abilities').amount=2;
  d=h.rules.derive(h.c);
  assert.equal(d.abilities.wis,16);
  assert.equal(d.featPlan.specs[source.id].values.skills.length,3);
  assert.equal(d.skillRanks.Religion,1);
});

test('declared fixed feat effects follow their data after a display rename',()=>{
  const h=engine(),entry=h.data.find(row=>row.key==='feats').entries.find(row=>row.name==='Swift');
  assert.ok(entry.automation,'Swift must use a declaration');
  entry.name='Unregistered swift feat';
  h.metadata.automation.sources[h.context.RuleIdentity.entryId('feats',entry)].effects.find(row=>row.add?.speed).add.speed=15;
  const grant=featGrant(h),before=h.rules.derive(h.c);
  h.c.build.choices[grant.id]=[h.context.RuleIdentity.entryId('feats',entry)];
  const d=h.rules.derive(h.c);
  assert.equal(d.abilities.dex-before.abilities.dex,1);
  assert.equal(d.speed-before.speed,15);
  h.c.build.choices[grant.id]=[];
  assert.equal(h.rules.derive(h.c).speed,before.speed);
});
