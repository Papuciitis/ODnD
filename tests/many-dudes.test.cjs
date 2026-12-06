'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const vm=require('./helpers/context.cjs'),root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const localPython=path.join(root,'.venv','Scripts','python.exe'),python=process.env.PYTHON||(fs.existsSync(localPython)?localPython:'python');
const fixture=JSON.parse(cp.execFileSync(python,['-c',[
  'import json', 'from pathlib import Path', 'from odnd.catalog.compiler import compile_data',
  "c={s['key']:s['entries'] for s in compile_data(Path('data'))}",
  "d=next((x['details']['builder'] for x in c['rules'] if x['name']=='Many Dudes — Dwarf builder'),None)",
  "print(json.dumps({'definition':d,'catalog':{k:c[k] for k in ['items','races','spells','monsters']}}))"
].join('\n')],{cwd:root,encoding:'utf8',maxBuffer:30*1024*1024}));
function setup(){
  const context=vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root,'web/creature-cr.js'),'utf8'),context);
  const abilities=path.join(root,'web/creature-abilities.js');if(fs.existsSync(abilities))vm.runInContext(fs.readFileSync(abilities,'utf8'),context);
  const file=path.join(root,'web/many-dudes.js');if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),context);
  assert.ok(context.ManyDudes,'ManyDudes must expose its pure builder API');
  assert.ok(fixture.definition,'The editable dwarf definition must be part of the ordinary rules catalog');
  return {api:context.ManyDudes,cr:context.CreatureCR,def:plain(fixture.definition),catalog:plain(fixture.catalog)};
}
const resolve=(h,selection)=>h.api.resolve(h.def,selection,h.catalog);

test('score arrows use tier points and a one-for-one trade ledger',()=>{
  const h=setup();
  for(const [tier,budget]of[['recruit',2],['trained',4],['veteran',8]]){
    const result=resolve(h,{tier});assert.equal(result.breakdown.abilityAdjustments.budget,budget);assert.equal(result.breakdown.abilityAdjustments.remaining,budget);
  }
  const traded=resolve(h,{abilityAdjustments:{str:3,cha:-1}}),points=traded.breakdown.abilityAdjustments;
  assert.equal(traded.entry.details.abilities.str,18);assert.equal(traded.entry.details.abilities.cha,9);
  assert.equal(points.increased,3);assert.equal(points.refunded,1);assert.equal(points.remaining,0);
  assert.deepEqual(plain(traded.selection.abilityAdjustments),{str:3,cha:-1});
  const restored=resolve(h,{abilityAdjustments:{str:1}});assert.equal(restored.breakdown.abilityAdjustments.remaining,1,'Refunds are derived from current scores, never banked between clicks.');
});

test('point edits enforce floor, cap, whole numbers and net budget before deriving stats',()=>{
  const h=setup(),over=resolve(h,{abilityAdjustments:{str:99,dex:0.5,con:-99,cha:-99,invented:3}});
  assert.equal(over.entry.details.abilities.str,20);assert.equal(over.entry.details.abilities.con,8);assert.equal(over.entry.details.abilities.cha,8);assert.equal(over.entry.details.abilities.dex,12);
  assert.ok(over.breakdown.abilityAdjustments.remaining>=0);assert.ok(over.notes.some(note=>/minimum|maximum|cap|limit/i.test(note)));
  const overspent=resolve(h,{abilityAdjustments:{str:3,dex:3}});
  assert.equal(overspent.entry.details.abilities.str,17);assert.equal(overspent.entry.details.abilities.dex,12);assert.equal(overspent.breakdown.abilityAdjustments.remaining,0);
  const invalid=resolve(h,{abilityAdjustments:{str:true,con:'garbage',cha:null}});assert.deepEqual(plain(invalid.selection.abilityAdjustments),{});
  const odd=resolve(h,{tier:'veteran',role:'caster',abilityAdjustments:{int:1}}),normal=resolve(h,{tier:'veteran',role:'caster'});
  assert.equal(odd.entry.details.abilities.int,20);assert.equal(odd.facts.saveDC,normal.facts.saveDC+1);assert.equal(odd.facts.attackBonus,normal.facts.attackBonus+1);
});

test('archetypes expose distinct magic and martial permissions rather than universal runes',()=>{
  const h=setup(),mage=h.api.options(h.def,{role:'caster',tier:'trained'}),priest=h.api.options(h.def,{role:'priest',tier:'trained'}),guard=h.api.options(h.def,{role:'melee',tier:'trained',magic:['heal']});
  assert.equal(mage.magicLimit,5);assert.ok(mage.magic.some(row=>row.id==='frost-spike'));
  assert.ok(priest.magic.some(row=>row.id==='heal'));assert.ok(!priest.magic.some(row=>row.id==='frost-spike'));
  assert.equal(guard.magic.length,0);assert.deepEqual(plain(guard.selection.magic),[]);
  assert.ok(!guard.features.some(row=>['ward-rune','healing-rune','battle-call'].includes(row.id)));
});

test('real mage spells share slots with one Shield reaction and persist their selections',()=>{
  const h=setup(),result=resolve(h,{role:'caster',tier:'recruit',magic:['force-strike','shield','flash-freeze'],areaTargets:2,useShield:true});
  assert.deepEqual(plain(result.entry.details.spell_slots),{'1':2});
  assert.equal(result.breakdown.magic.slotsRemaining['1'],0);
  assert.equal(result.breakdown.magic.used.includes('shield'),true);
  assert.equal(result.breakdown.routine.filter(row=>/Flash freeze/i.test(row)).length,1);
  assert.match(result.entry.details.reactions.map(row=>row.description).join(' '),/temporary Block/);
  assert.deepEqual(plain(result.entry.details.builder_recipe.selection.magic),['force-strike','shield','flash-freeze']);
});

test('Brew priest casts with Wisdom and recovery consumes an action and a shared slot',()=>{
  const h=setup(),result=resolve(h,{role:'priest',tier:'recruit',magic:['heal','harm','bless'],routine:'recovery'});
  assert.match(result.entry.details.spellcasting,/Wisdom/);
  assert.equal(result.facts.rounds[0],0);assert.equal(result.facts.healing,7.5);
  assert.deepEqual(plain(result.breakdown.magic.slotsRemaining),{'1':0});
  assert.ok(result.entry.details.actions.some(row=>row.name==='Heal'));
});

test('Firecracker wave has one comparison use and includes its own typed damage',()=>{
  const h=setup(),base={role:'firecracker',tier:'veteran',magic:['fire-blast','combustion-wave'],areaTargets:2,features:[]},plainFire=resolve(h,base),hardened=resolve(h,{...base,features:['fire-hardened']});
  assert.equal(plainFire.breakdown.baseline.name,'Dwarven Firecracker');
  assert.deepEqual(plain(plainFire.facts.rounds).sort((a,b)=>a-b),[25,25,42]);
  assert.ok(plainFire.facts.selfDamage>hardened.facts.selfDamage);
  assert.ok(Math.abs(hardened.facts.selfDamage-10.2375)<1e-10);
  assert.equal(plainFire.entry.details.spell_slots,undefined);
  assert.equal(resolve(h,{role:'firecracker',tier:'recruit'}).selection.role,'melee');
});

test('jobs start from published statblocks rather than invented tier score increases',()=>{
  const h=setup(),guard=resolve(h,{features:[]}),veteran=resolve(h,{tier:'veteran',features:[]});
  assert.equal(guard.breakdown.baseline.name,'Guard');
  assert.deepEqual(plain(guard.breakdown.baseline.abilities),{str:13,dex:12,con:12,int:10,wis:11,cha:10});
  assert.equal(guard.entry.details.abilities.str,15);assert.equal(guard.entry.details.abilities.con,14);
  assert.equal(veteran.breakdown.baseline.name,'Veteran');
  assert.equal(veteran.entry.details.abilities.str,18);assert.equal(veteran.entry.details.abilities.dex,13);
  assert.equal(veteran.breakdown.proficiency,2,'retain the donor proficiency; do not infer a player level progression');
  assert.equal(veteran.breakdown.hp.hitDice,9);
  assert.match(guard.entry.details.skills,/Perception \+2/);assert.match(guard.entry.details.senses,/passive Perception 12/);
});

test('published dwarf baselines retain printed ability totals without double ancestry bonuses',()=>{
  const h=setup(),pike=resolve(h,{tier:'trained',ancestry:['table-manners','tunnel-sighted']}),mage=resolve(h,{role:'caster',ancestry:['table-manners','tunnel-sighted']});
  assert.equal(pike.breakdown.baseline.name,'Dwarf Pike Guard');
  assert.deepEqual(plain(pike.entry.details.abilities),{str:14,dex:9,con:16,int:10,wis:13,cha:9});
  assert.equal(pike.facts.hp,30);assert.equal(pike.breakdown.hp.hitDice,4);
  assert.deepEqual(plain(mage.entry.details.abilities),{str:14,dex:8,con:16,int:15,wis:13,cha:10});
  assert.equal(mage.facts.hp,15);assert.equal(mage.entry.details.spell_slots['1'],2);
  assert.match(mage.entry.details.notes.join(' '),/already.*dwarf|dwarf.*already/i);
});

test('baseline evidence follows each job and missing sources fail clearly',()=>{
  const h=setup(),scout=resolve(h,{role:'ranged',tier:'trained'}),warden=resolve(h,{role:'caster',tier:'veteran',ancestry:['table-manners','tunnel-sighted']});
  assert.equal(scout.breakdown.baseline.name,'Scout');assert.equal(scout.breakdown.hp.hitDice,3);
  assert.match(scout.entry.details.skills,/Stealth \+6/);
  assert.equal(warden.breakdown.hp.hitDice,16);assert.equal(warden.facts.hp,120);
  assert.equal(warden.entry.details.abilities.int,19);assert.equal(warden.entry.details.spell_slots['1'],4);
  assert.match(warden.breakdown.baseline.url,/koboldpress/);assert.equal(warden.breakdown.baseline.cr,'6');
  delete h.def.roles[0].baselines.recruit;
  assert.throws(()=>resolve(h,{}),/baseline/i);
});

test('source CR is provenance and cannot change the built combat facts',()=>{
  const h=setup(),before=resolve(h,{role:'caster',tier:'veteran'});
  h.def.roles.find(row=>row.id==='caster').baselines.veteran.cr='30';
  const after=resolve(h,{role:'caster',tier:'veteran'});
  assert.deepEqual(plain(after.facts),plain(before.facts));
  assert.equal(after.entry.details.cr,undefined);assert.equal(after.breakdown.baseline.cr,'30');
});

test('score points can reach Strength 20 and update attacks Block and comparison facts',()=>{
  const h=setup(),base={tier:'veteran',role:'melee',weapon:'Battle axe',armor:'Metal breastplate',shield:'Round shield',ancestry:['sturdiness','tunnel-sighted'],features:[]};
  const ordinary=resolve(h,base),strong=resolve(h,{...base,abilityAdjustments:{str:2}});
  assert.equal(ordinary.entry.details.abilities.str,18);assert.equal(strong.entry.details.abilities.str,20);
  assert.equal(strong.facts.attackBonus,ordinary.facts.attackBonus+1);
  assert.equal(strong.facts.block.check,ordinary.facts.block.check+1);
  assert.deepEqual(plain(strong.facts.rounds),plain(ordinary.facts.rounds).map(n=>n+2));
  const sturdy=resolve(h,{...base,abilityAdjustments:{str:2,con:4,dex:2}});
  assert.equal(sturdy.entry.details.abilities.con,20);assert.equal(sturdy.facts.hp-strong.facts.hp,18);
  assert.equal(sturdy.facts.block.pool,strong.facts.block.pool+1);
});

test('tier changes trim overspending and leave unspecified points unspent',()=>{
  const h=setup(),ordinary=resolve(h,{tier:'veteran'});
  assert.deepEqual(plain(ordinary.selection.abilityAdjustments),{});assert.equal(ordinary.breakdown.abilityAdjustments.remaining,8);
  const downgraded=resolve(h,{tier:'recruit',abilityAdjustments:{str:2,con:4,dex:2}});
  assert.deepEqual(plain(downgraded.selection.abilityAdjustments),{str:2});assert.equal(downgraded.entry.details.abilities.str,17);assert.equal(downgraded.entry.details.abilities.con,14);
  assert.ok(downgraded.notes.some(note=>/budget/i.test(note)));
  const invalid=resolve(h,{abilityAdjustments:['str']});assert.deepEqual(plain(invalid.selection.abilityAdjustments),{});
});

test('Siegebreaker is an ordinary editable recipe with source-backed Iron Stance',()=>{
  const h=setup(),example=h.def.examples.find(row=>row.selection.features.includes('iron-stance'));
  assert.ok(example,'A buildable Siegebreaker recipe is needed');
  const before=JSON.stringify(h.catalog),result=resolve(h,{...example.selection,name:example.name}),d=result.entry.details;
  assert.equal(d.abilities.str,20);assert.equal(result.selection.weapon,'Battle axe');assert.equal(result.selection.shield,'Round shield');
  const donor=h.catalog.monsters.find(row=>row.name==='Dwarf Axe Siegebreaker'),stance=donor.details.traits.find(row=>row.name==='Iron Stance');
  assert.deepEqual(plain(d.traits.find(row=>row.name==='Iron Stance')),plain(stance));
  assert.ok(result.facts.flags.includes('stability'));assert.equal(JSON.stringify(h.catalog),before);
  const recruit=resolve(h,{tier:'recruit',features:['iron-stance']});assert.ok(!recruit.entry.details.traits.some(row=>row.name==='Iron Stance'));
  assert.equal(result.entry.details.builder_recipe.selection.abilityAdjustments.str,2);
});

test('boosted Dexterity and casting abilities reach all affected stats and roll facts',()=>{
  const h=setup(),caster=resolve(h,{role:'caster'}),clever=resolve(h,{role:'caster',abilityAdjustments:{int:2}});
  assert.equal(clever.facts.attackBonus,caster.facts.attackBonus+1);assert.equal(clever.facts.saveDC,caster.facts.saveDC+1);
  assert.deepEqual(plain(clever.facts.rounds),plain(caster.facts.rounds).map(value=>value+1));
  const ranged=resolve(h,{role:'ranged',ancestry:['table-manners','tunnel-sighted']}),quick=resolve(h,{role:'ranged',ancestry:['table-manners','tunnel-sighted'],abilityAdjustments:{dex:2}});
  assert.equal(quick.facts.ac,ranged.facts.ac+1);assert.equal(quick.facts.block.pool,ranged.facts.block.pool+1);assert.equal(quick.facts.attackBonus,ranged.facts.attackBonus+1);
});

test('default dwarf resolves current ancestry and Vara equipment into a complete monster',()=>{
  const h=setup(),result=resolve(h,h.api.defaults(h.def)),d=result.entry.details;
  assert.equal(result.selection.tier,'recruit');assert.equal(result.selection.role,'melee');
  assert.equal(d.abilities.str,15);assert.equal(d.abilities.con,14);
  assert.equal(result.facts.hp,15);assert.equal(result.facts.ac,15);
  assert.deepEqual(plain(result.facts.block),{pool:2,check:3});
  assert.equal(d.speed,'25 ft.');assert.equal(d.senses,'passive Perception 12');
  assert.deepEqual(plain(result.facts.rounds),[4.5,4.5,4.5]);
  assert.equal(result.entry.source,'monsters/new-creatures.yaml');
  assert.equal(d.builder_recipe.selection.tier,'recruit');
});

test('tier downgrade replaces martial equipment, armor and excess signatures before resolution',()=>{
  const h=setup(),selection={tier:'recruit',role:'melee',weapon:'Greataxe',armor:'Plated armor suit',shield:'Tower shield',features:['ward-rune','healing-rune']};
  const result=resolve(h,selection),choices=h.api.options(h.def,selection);
  assert.equal(result.selection.weapon,'club');assert.equal(result.selection.armor,'Leather armor');assert.equal(result.selection.shield,'Buckler');
  assert.equal(result.selection.features.length,0);assert.equal(choices.featureLimit,1);
  assert.ok(!choices.weapons.some(row=>row.id==='Battle axe'));
  assert.ok(result.notes.some(note=>/Greataxe/.test(note)));assert.ok(result.notes.some(note=>/signature/i.test(note)));
});

test('two-handed weapons remove shields instead of retaining their AC or Block',()=>{
  const h=setup(),result=resolve(h,{tier:'veteran',role:'melee',weapon:'Greataxe',armor:'Leather armor',shield:'Kite shield',ancestry:['fortitude','tunnel-sighted']});
  assert.equal(result.selection.shield,'None');assert.equal(result.facts.ac,14);
  assert.equal(result.facts.block.pool,1);assert.doesNotMatch(result.entry.details.equipment,/Kite shield/);
  assert.match(result.entry.details.actions.find(row=>row.name==='Greataxe').description,/two-handed/i);
});

test('ancestry repairs to exactly two distinct supported choices and respects conditional armor',()=>{
  const h=setup(),repair=resolve(h,{ancestry:['ironbeard','ironbeard','invented']}),unarmored=resolve(h,{armor:'Unarmored',shield:'None',ancestry:['ironbeard','sturdiness']});
  assert.equal(repair.selection.ancestry.length,2);assert.equal(new Set(repair.selection.ancestry).size,2);
  assert.equal(unarmored.facts.ac,11);assert.equal(unarmored.facts.block.pool,1);assert.equal(unarmored.facts.block.check,1);
  const dark=resolve(h,{ancestry:['tunnel-sighted','table-manners']});
  assert.match(dark.entry.details.senses,/darkvision 30 ft/);assert.doesNotMatch(dark.entry.details.senses,/60 ft/);
  assert.match(dark.entry.details.skills,/Insight \+1/);assert.match(dark.entry.details.skills,/Persuasion \+1/);
});

test('sturdiness adds one armor Block only while the explicit finite rest dice remain',()=>{
  const h=setup(),base={tier:'trained',armor:'Chain shirt',ancestry:['sturdiness','table-manners']},rested=resolve(h,{...base,rested:true}),spent=resolve(h,{...base,rested:false});
  assert.equal(rested.facts.block.pool-spent.facts.block.pool,1);
  assert.equal(rested.breakdown.restDice.remaining,4);assert.equal(spent.breakdown.restDice.remaining,0);
  assert.match(rested.entry.details.block_rules,/4 rest dice/);assert.match(spent.entry.details.block_rules,/0 rest dice/);
});

test('caster fortitude uses the printed caster level rather than its higher hit-dice count',()=>{
  const h=setup(),base={tier:'veteran',role:'caster',ancestry:['table-manners','tunnel-sighted']},without=resolve(h,base),withTrait=resolve(h,{...base,ancestry:['fortitude','tunnel-sighted']});
  assert.equal(withTrait.facts.hp-without.facts.hp,9);assert.equal(withTrait.breakdown.hp.hitDice,16);assert.match(withTrait.entry.details.damage_resistances,/poison/);
  assert.ok(withTrait.facts.flags.includes('resistance'));
});

test('Heavy hauling follows current Bulk and Slow rules while Ironbeard uses worn armor',()=>{
  const h=setup(),base={tier:'trained',role:'caster',armor:'Chain shirt',shield:'None',ancestry:['table-manners','tunnel-sighted']};
  // Exercise an authored weaker variation: the published dwarf has enough STR to avoid these penalties.
  Object.assign(h.def.roles.find(row=>row.id==='caster').baselines.trained.abilities,{str:8,dex:10});
  const ordinary=resolve(h,base),hauling=resolve(h,{...base,ancestry:['heavy-hauling','ironbeard']});
  assert.equal(ordinary.facts.ac,11);assert.equal(ordinary.entry.details.speed,'15 ft.');
  assert.equal(hauling.facts.ac,14);assert.equal(hauling.entry.details.speed,'25 ft.');
  assert.equal(hauling.facts.block.check-ordinary.facts.block.check,1);
});

test('a negative Strength modifier does not reduce movement without a Slow armor property',()=>{
  const h=setup();h.def.roles.find(row=>row.id==='caster').baselines.recruit.abilities.str=8;
  const result=resolve(h,{role:'caster',armor:'Unarmored',ancestry:['table-manners','tunnel-sighted']});
  assert.equal(result.entry.details.speed,'25 ft.');
  const woven=resolve(h,{role:'caster',armor:'Woven armor',ancestry:['table-manners','tunnel-sighted']});
  assert.equal(woven.entry.details.speed,'25 ft.');
});

test('current compiled dwarf mechanics drive trait bonuses instead of frozen prototype copies',()=>{
  const h=setup(),dwarf=h.catalog.races.find(row=>row.name==='Dwarf');
  dwarf.automationRules.find(row=>row.select.option==='Dwarven fortitude').mechanics.effects[0].add.hpPerLevel=2;
  dwarf.automationRules.find(row=>row.select.option==='Ironbeard').mechanics.effects[0].add.equipmentRules[0].effects.ac=3;
  const result=resolve(h,{ancestry:['fortitude','ironbeard']});
  assert.equal(result.facts.hp,17);assert.equal(result.facts.ac,18);
});

test('equipment catalog edits change derived stats without changing unrelated options',()=>{
  const h=setup(),base=resolve(h,{});
  h.catalog.items.find(row=>row.name==='Leather armor').details['Base AC']='16';
  h.catalog.items.find(row=>row.name==='club').details.damage='2d6b';
  const changed=resolve(h,{});assert.equal(changed.facts.ac-base.facts.ac,3);
  assert.deepEqual(plain(changed.facts.rounds),[9,9,9]);
  assert.equal(changed.selection.weapon,'club');
});

test('one ranged three-round routine pays Reload III instead of firing every round',()=>{
  const h=setup(),result=resolve(h,{tier:'trained',role:'ranged',weapon:'Light crossbow',shield:'None',features:[]});
  assert.deepEqual(plain(result.facts.rounds),[5.5,0,5.5]);
  assert.match(result.entry.details.actions.find(row=>row.name==='Light crossbow').description,/reload III/i);
  assert.ok(result.facts.flags.includes('reload-check'));
  assert.match(result.breakdown.routine.join(' '),/reload/i);
});

test('veteran multiattack does not bypass a two-handed crossbow reload cost',()=>{
  const h=setup(),result=resolve(h,{tier:'veteran',role:'ranged',weapon:'Heavy crossbow',features:[]});
  assert.deepEqual(plain(result.facts.rounds),[17,8.5,8.5]);
  assert.match(result.breakdown.routine.join(' '),/bonus.*move/i);
  assert.equal(result.selection.shield,'None');
});

test('empty magic remains empty and source slots never grant unselected spells',()=>{
  const h=setup(),result=resolve(h,{role:'caster',magic:[],useShield:false});
  assert.deepEqual(plain(result.selection.magic),[]);assert.equal(result.entry.details.spell_references,undefined);
  assert.deepEqual(plain(result.breakdown.magic.slotsRemaining),{'1':2});
  assert.ok(result.entry.details.actions.some(row=>row.name==='Quarterstaff'));
  assert.equal(result.entry.details.reactions,undefined);
});

test('half-save area spells use explicit save accuracy after their slots run out',()=>{
  const h=setup(),result=resolve(h,{role:'caster',magic:['force-strike','flash-freeze'],useShield:false});
  assert.deepEqual(plain(result.facts.rounds).sort((a,b)=>a-b),[7,14,14]);
  const saves=result.facts.accuracyByRound.filter(row=>row.usesSaves);
  assert.equal(saves.length,2);assert.ok(saves.every(row=>row.saveDC===12&&row.saveSuccessFraction===0.5));
  assert.deepEqual(plain(result.breakdown.magic.slotsRemaining),{'1':0});
});

test('Bonded Staff adds damage once per spell cast and cannot attach to martial weapons',()=>{
  const h=setup(),base={role:'caster',tier:'veteran',magic:['fireball'],areaTargets:3,useShield:false,features:[]},ordinary=resolve(h,base),bonded=resolve(h,{...base,features:['bonded-focus']});
  assert.deepEqual(plain(bonded.facts.rounds),plain(ordinary.facts.rounds).map(value=>value+3));
  assert.ok(bonded.entry.details.traits.some(row=>row.name==='Bonded Staff'));
  const rejected=resolve(h,{role:'melee',tier:'veteran',features:['bonded-focus'],magic:['fireball']});
  assert.deepEqual(plain(rejected.selection.features),[]);assert.deepEqual(plain(rejected.selection.magic),[]);
});

test('pike and demolition riders require their equipment and never grant an extra action',()=>{
  const h=setup(),pike=resolve(h,{tier:'veteran',weapon:'pike',features:['brace-pike','formation-cover']}),axe=resolve(h,{tier:'trained',weapon:'Battle axe',features:['brace-pike','formation-cover']});
  assert.ok(pike.entry.details.reactions.some(row=>row.name==='Brace Pike'));
  assert.ok(pike.entry.details.traits.some(row=>row.name==='Forest of Pikes'));
  assert.deepEqual(plain(axe.selection.features),[]);
  const fire=resolve(h,{tier:'veteran',role:'firecracker',magic:[],features:['explosive-maul']}),plainFire=resolve(h,{tier:'veteran',role:'firecracker',magic:[],features:[]});
  assert.deepEqual(plain(fire.facts.rounds),plain(plainFire.facts.rounds).map(value=>value+7));
  assert.match(fire.entry.details.traits.find(row=>row.name==='Explosive Maul').description,/Strength save DC 13/);
});

test('Round shield and Kite shield expose their current Bolster action without free Block recovery',()=>{
  const h=setup();
  for(const [tier,shield,damage,pool] of [['trained','Round shield',5.5,0],['veteran','Kite shield',15,2]]){
    const result=resolve(h,{tier,role:'melee',weapon:'Battle axe',armor:'Leather armor',shield,ancestry:['table-manners','tunnel-sighted'],features:[]});
    const action=result.entry.details.actions.find(row=>/bolster/i.test(row.name));
    assert.ok(action,shield+' must retain its authored bolster:1');
    assert.match(action.description,/action/i);assert.match(action.description,/1 (?:temporary|Temp) Block/i);
    assert.match(action.description,/start of (?:your|its|the dwarf.s) next turn/i);assert.match(action.description,/does not stack/i);
    assert.equal(result.facts.block.pool,pool,'Bolster is an optional paid action, not an automatic extra pool');
    assert.deepEqual(plain(result.facts.rounds),[damage,damage,damage],'baseline attacks cannot also Bolster for free');
    assert.equal(result.breakdown.routine.some(row=>/bolster/i.test(row)),false);
  }
});

test('Bolster reads the selected shield catalog rather than a fixed shield-name bonus',()=>{
  const h=setup();h.catalog.items.find(row=>row.name==='Round shield').details.bolster='2';
  const result=resolve(h,{tier:'trained',shield:'Round shield',features:[]}),action=result.entry.details.actions.find(row=>/bolster/i.test(row.name));
  assert.ok(action);assert.match(action.description,/2 (?:temporary|Temp) Block/i);
  const buckler=resolve(h,{shield:'Buckler'});assert.equal(buckler.entry.details.actions.some(row=>/bolster/i.test(row.name)),false);
});

test('resolved entry survives the real monster validator and YAML export without changing catalogs',()=>{
  const h=setup(),before=JSON.stringify({def:h.def,catalog:h.catalog}),name='<img src=x onerror=alert(1)>',result=resolve(h,{name,tier:'veteran',role:'caster',features:['bonded-focus'],magic:['frost-spike','shield'],abilityAdjustments:{int:1,con:2}});
  const context=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,'web/monster-editor.js'),'utf8'),context);
  const valid=context.MonsterEditor.validate(result.entry),yaml=context.MonsterEditor.stringifyYaml({section:'monsters',entries:[{name:valid.name,group:valid.group,...valid.details}]}),loaded=context.MonsterEditor.parseYaml(yaml).entries[0];
  assert.equal(loaded.name,name);assert.deepEqual(plain(loaded.builder_recipe.selection),plain(result.selection));
  assert.equal(JSON.stringify({def:h.def,catalog:h.catalog}),before);assert.equal(h.catalog.monsters.filter(row=>row.name===name).length,0);
});

test('missing catalog references fail clearly instead of inventing gear or spell mechanics',()=>{
  const h=setup();h.catalog.items=h.catalog.items.filter(row=>row.name!=='Leather armor');
  assert.throws(()=>resolve(h,{}),/Leather armor.*catalog|catalog.*Leather armor/i);
  const spells=setup();spells.catalog.spells=spells.catalog.spells.filter(row=>row.name!=='Minor telekinesis');
  assert.throws(()=>resolve(spells,{role:'caster'}),/Minor telekinesis.*catalog|catalog.*Minor telekinesis/i);
});


test('every legal archetype magic combination resolves with finite resources and no foreign powers',t=>{
  const h=setup();let checked=0;
  const costs=new Set(['actions','bonus_actions','reactions']);
  for(const tier of h.def.tiers)for(const role of h.api.options(h.def,{tier:tier.id}).roles){
    const base={tier:tier.id,role:role.id,features:[]},choices=h.api.options(h.def,base),cards=choices.magic;
    for(let bits=0;bits<2**cards.length;bits++){
      const magic=cards.filter((_,index)=>bits&(2**index)).map(row=>row.id);
      if(magic.length>choices.magicLimit)continue;
      const result=resolve(h,{...base,magic}),label=tier.id+'/'+role.id+'/'+magic.join(',');checked++;
      assert.notEqual(h.cr.estimate(result.facts).rating,null,label+' must retain a numeric CR.');
      assert.deepEqual(plain(result.selection.magic),magic,label);
      assert.equal(result.facts.rounds.length,3,label);assert.equal(result.facts.accuracyByRound.length,3,label);
      assert.ok(result.facts.rounds.every(value=>Number.isFinite(value)&&value>=0),label);
      assert.ok(Number.isFinite(result.facts.selfDamage)&&result.facts.selfDamage>=0,label);
      for(const field of costs)for(const card of cards.filter(row=>magic.includes(row.id))){
        const expected=card.action==='reaction'?'reactions':card.action==='bonus'?'bonus_actions':'actions';
        if(field===expected)assert.ok(result.entry.details[field]?.some(row=>row.name===card.name),label+' missing '+card.name);
      }
      if(result.breakdown.magic)for(const count of Object.values(result.breakdown.magic.slotsRemaining))assert.ok(Number.isInteger(count)&&count>=0,label);
      else assert.equal(magic.length,0,label);
    }
  }
  assert.ok(checked>1000,'Exercise real legal subsets across all available tier/archetype pairs.');t.diagnostic(checked+' legal magic combinations');
});

test('every offered weapon and armor combination preserves feature prerequisites and two-hand restrictions',t=>{
  const h=setup();let checked=0;
  for(const tier of h.def.tiers)for(const role of h.api.options(h.def,{tier:tier.id}).roles){
    const base={tier:tier.id,role:role.id,magic:[]},options=h.api.options(h.def,base);
    for(const weapon of options.weapons)for(const armor of options.armors){
      const choices=h.api.options(h.def,{...base,weapon:weapon.id,armor:armor.id});
      for(const shield of choices.shields){
        const result=resolve(h,{...base,weapon:weapon.id,armor:armor.id,shield:shield.id,features:choices.features.map(row=>row.id)});checked++;
        assert.ok(Number.isFinite(result.facts.ac)&&Number.isFinite(result.facts.hp));
        assert.notEqual(h.cr.estimate(result.facts).rating,null,'Legal loadouts retain a numeric CR.');
        if(Number(weapon.hands||1)===2)assert.equal(result.selection.shield,'None');
        for(const id of result.selection.features){const feature=choices.features.find(row=>row.id===id);assert.ok(feature);if(feature.weapons)assert.ok(feature.weapons.includes(weapon.id));}
      }
    }
  }
  assert.ok(checked>200);t.diagnostic(checked+' legal loadouts');
});


test('Divine Strike changes the comparison whenever the priest uses its weapon routine',()=>{
  const h=setup(),base={role:'priest',tier:'veteran',magic:[],features:[]},ordinary=resolve(h,base),striking=resolve(h,{...base,features:['divine-strike']});
  assert.deepEqual(plain(striking.facts.rounds),plain(ordinary.facts.rounds).map(value=>value+18),'Two weapon hits each gain 2d8 radiant.');
});
