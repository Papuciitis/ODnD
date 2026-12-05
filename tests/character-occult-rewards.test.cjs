'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
function setup(level=1){const context=vm.createContext({crypto:require('node:crypto').webcrypto});for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation', 'character-feats','character-rules','character-builder'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);const rules=context.CharacterRules.create(metadata,catalog),c=rules.enable(context.CharacterState.normalizeCharacter({level}));c.build.classId=metadata.classes.find(cls=>cls.name==='Occultist').id;c.build.raceId=metadata.races.find(race=>race.name==='Human').id;c.abilities.int=15;c.build.skills=['Arcana','Religion'];const base=rules.derive(c),mark=base.choices.find(group=>group.label==='Mark'),reward=base.choices.find(group=>group.label==='Reward');return {context,rules,c,mark,reward};}
function pick(h,group,name){const item=group.options.find(item=>item.name.includes(name));assert.ok(item,name);h.c.build.choices[group.id]=[item.id];return item;}
function source(h,group=h.reward){return h.rules.derive(h.c).featPlan.sources.find(source=>source.groupId===group.id);}
function decide(h,s,key,values){(h.c.build.featChoices[s.id] ||= {})[key]=Array.isArray(values)?values:[values];}

test('the level-one reward requires its paired mark, including slot and rest-dice rewards',()=>{
 const h=setup(),base=h.rules.derive(h.c);pick(h,h.reward,'+2 max occult');assert.equal(h.rules.derive(h.c).casting.pools[0].max,2);pick(h,h.mark,'-5 ft');let d=h.rules.derive(h.c);assert.equal(d.casting.pools[0].max,4);assert.equal(d.speed,base.speed-5);pick(h,h.reward,'rest dice maximum');assert.equal(h.rules.derive(h.c).restMaximum,3);h.c.build.choices[h.mark.id]=[];d=h.rules.derive(h.c);assert.equal(d.restMaximum,1);assert.equal(d.speed,base.speed);
});
for(const level of [1,3,7,11])test(`Occultist level ${level} applies the original resistance and expertise declarations to a complete pair`,()=>{
 const h=setup(level);
 if(level>1){
  const gate=h.rules.derive(h.c).choices.find(group=>group.level===level&&group.label==='Extra mark and reward (optional)');
  if(gate)h.c.build.choices[gate.id]=[gate.options[0].id];
  const d=h.rules.derive(h.c);
  h.mark=d.choices.find(group=>group.level===level&&group.label==='Extra Mark');
  h.reward=d.choices.find(group=>group.level===level&&group.label==='Extra Reward');
 }
 pick(h,h.reward,'Resistance to two');assert.equal(source(h),undefined);
 pick(h,h.mark,'-1 to AC');let s=source(h);assert.ok(s);
 decide(h,s,'resistances',['fire','cold']);
 let d=h.rules.derive(h.c);
 assert.ok(d.resistances.includes('fire')&&d.resistances.includes('cold'));
 pick(h,h.reward,'Expertise');s=source(h);decide(h,s,'expertise','Arcana');
 d=h.rules.derive(h.c);
 assert.equal(d.skillRanks.Arcana,2);assert.equal(d.skillRanks.Religion,1);
 h.c.build.choices[h.mark.id]=[];
 d=h.rules.derive(h.c);
 assert.equal(d.skillRanks.Arcana,1);assert.equal(source(h),undefined);
});
test('the feat reward opens a prerequisite-filtered picker excluding ability-score increases',()=>{
 const h=setup();pick(h,h.mark,'-1 to physical saves');pick(h,h.reward,'Gain a feat');let d=h.rules.derive(h.c);const group=d.choices.find(group=>group.kind==='feat'&&group.parent==='Occultist');assert.ok(group);assert.ok(group.options.some(item=>item.name==='Combat experience'));assert.ok(!group.options.some(item=>['Skilled','Swift','Meta-break: More uses','Innate magic','Arcane insight','Mutant kobold'].includes(item.name)));const feat=group.options.find(item=>item.name==='Combat experience');h.c.build.choices[group.id]=[feat.id];assert.ok(h.rules.derive(h.c).features.some(item=>item.parent==='Feat'&&item.entryId===feat.id));h.c.build.choices[h.mark.id]=[];assert.ok(!h.rules.derive(h.c).features.some(item=>item.parent==='Feat'&&item.entryId===feat.id));
});
test('damage reward records the printed permanent extra damage type for table use',()=>{
 const h=setup();pick(h,h.mark,'-1 to spell attack rolls');pick(h,h.reward,'All your damage-dealing');
 const s=source(h);decide(h,s,'damage-type','cold');
 const d=h.rules.derive(h.rules.reconcile(h.c));
 assert.equal(d.effects.spellAttack,-1);
 assert.equal(d.effects.extraDamage,undefined);
 assert.ok(d.featPlan.notes[s.id].some(note=>note.includes('extra 1d4: cold')));
 assert.match(s.details,/The type chosen cannot be changed/);
});
test('GM-dependent skill marks retain the table’s recorded classification',()=>{
 const h=setup();pick(h,h.reward,'rest dice maximum');pick(h,h.mark,'-1 to social skill');
 const s=source(h,h.mark);decide(h,s,'mark-skills','Arcana, Investigation');
 const d=h.rules.derive(h.c);
 assert.equal(d.skillBonuses.Arcana,0);assert.equal(d.skillBonuses.Persuasion,0);
 assert.ok(d.featPlan.notes[s.id].some(note=>note.includes('Arcana, Investigation')));
 assert.match(s.details,/Subject to GM/);
});
