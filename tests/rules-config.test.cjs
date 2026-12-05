'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('./helpers/context.cjs'),root=path.resolve(__dirname,'..');
const plain=value=>JSON.parse(JSON.stringify(value));
function boot(config){
  const context=vm.createContext(config?{DND_RULES_CONFIG:plain(config)}:{});
  for(const name of ['entry-order','geomancy-review','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])
    vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  return context;
}
test('default configuration preserves abilities, skill mapping, proficiency and both magic orders',()=>{
  const c=boot();assert.equal(c.CharacterRules.skillAbilities.Instinct,'con');assert.equal(c.CharacterRules.skillAbilities.Nature,'int');
  assert.equal(c.CharacterState.proficiencyBonus(1),2);assert.equal(c.CharacterState.proficiencyBonus(4),3);
  assert.equal(c.RulesConfig.defaultMaximum,12);assert.deepEqual(plain(c.EntryOrder.magicClasses),['Arcane','Oath','Occult','Mystic']);
  assert.ok(c.EntryOrder.compareGroups('spells','Mystic spells','Oath spells')<0);
});
test('a configured skill and proficiency schedule reach the sheet rules without registering names',()=>{
  const config=plain(boot().RulesConfig.values);config.skills.Astronomy='int';config.skills.Nature='wis';config.proficiency={base:5,levelsPerIncrease:2};
  const c=boot(config),character=c.CharacterState.normalizeCharacter({level:3,abilities:{wis:18,int:14},training:{skills:{Nature:1,Astronomy:1}}});
  const d=c.CharacterRules.create({},[]).derive(character);
  assert.equal(c.CharacterRules.skillAbilities.Nature,'wis');assert.equal(c.CharacterRules.skillAbilities.Astronomy,'int');assert.equal(d.proficiency,6);
  assert.equal(d.skillRanks.Astronomy,1);assert.equal(c.CharacterState.importCharacter(c.CharacterState.exportCharacter(character)).training.skills.Astronomy,1);
});
test('configured magic traditions reach reader recognition and casting',()=>{
  const config=plain(boot().RulesConfig.values);config.magicTraditions.push({id:'astral',name:'Astral'});config.magicSortOrder.push('astral');
  const c=boot(config),entry={name:'Astral bolt',group:'Astral spells',details:{lvl:1}};
  assert.equal(c.EntryOrder.magicClass(entry),'Astral');assert.equal(c.CharacterCasting.spellInfo(entry).tradition,'astral');
  assert.ok(c.EntryOrder.magicClasses.includes('Astral'));assert.ok(c.GeomancyReview.classes.includes('Astral'));
});
test('configured ability math and default bounds reach state, resource capacities and casting caps',()=>{
  const config=plain(boot().RulesConfig.values);config.abilityModifiers.pointsPerModifier=3;config.levels.defaultMaximum=20;
  const c=boot(config),character=c.CharacterState.normalizeCharacter({level:20,abilities:{cha:16},build:{enabled:true}});
  assert.equal(c.CharacterState.abilityModifier(16),2);
  const cls={id:'new-caster',name:'New caster',casting:{mode:'occult',tradition:'occult',slotLevelRule:{basis:'characterLevel',divisor:2,rounding:'up'},
    progression:[{level:20,slotCount:2}],pointResources:[{id:'focus',name:'Focus',capacity:{ability:'cha'}}]}};
  const d=c.CharacterCasting.derive(character,cls);
  assert.equal(d.maxCastLevel,10);assert.equal(d.pools.find(pool=>pool.kind==='points').max,2);
});

test('condition healing and fatigue use declared parameters and keep unresolved levels explicit',()=>{
  const config=plain(boot().RulesConfig.values);config.conditions.healing=[{name:'Unknown affliction',numerator:1,divisor:4,rounding:'down'}];
  config.conditions.fatigue.penalties['2']={die:6};config.conditions.fatigue.shortRest.minimum=3;
  const c=boot(config),rules=c.CharacterRules.create({},[]),character=c.CharacterState.normalizeCharacter({conditions:['Unknown affliction (mundane)'],resources:{hp:{current:1,max:20}},build:{enabled:true,health:{fatigue:7}}});
  assert.equal(rules.heal(character,11).resources.hp.current,3);
  character.conditions=[];assert.equal(rules.heal(character,11).resources.hp.current,12);
  character.build.health.fatigue=2;assert.equal(rules.fatiguePenalty(character,sides=>sides).amount,6);
  character.build.health.fatigue=7;assert.equal(rules.fatiguePenalty(character).unresolved,true);
  assert.equal(rules.rest(character,'short').build.health.fatigue,4);assert.equal(rules.rest(character,'long').build.health.fatigue,0);
});

test('equipment Bulk, Slow and reach follow shared parameters rather than fixed numbers',()=>{
  const config=plain(boot().RulesConfig.values);config.equipment.armor.bulkDexterityPerPoint=2;config.equipment.armor.slowFeetPerPoint=8;config.equipment.weapons.reachTiers.I=12;
  const c=boot(config),entry={name:'Test armor',group:'Medium armor',details:{'Base AC':14,properties:'Bulk 2, Slow 2'}},weapon={name:'Test blade',group:'Weapons',details:{type:'Sword',damage:'1d6s',properties:'Reach I'}};
  const id=entry=>JSON.stringify(['items',entry.group,entry.name]);
  const character=c.CharacterState.normalizeCharacter({abilities:{str:10,dex:18},inventory:[entry,weapon].map((entry,index)=>({id:'gear'+index,name:entry.name,entryId:id(entry),quantity:1,equipped:true}))});
  const gear=c.CharacterEquipment.derive(character,[{key:'items',entries:[entry,weapon]}],{abilities:character.abilities,proficiency:2,proficiencies:{armor:'all armor',weapons:'all weapons'},speed:30});
  assert.equal(gear.armorCalculation.dexterity,0);assert.equal(gear.speedPenalty,16);assert.match(gear.attacks[0].notes,/Melee reach 17 ft/);
});
