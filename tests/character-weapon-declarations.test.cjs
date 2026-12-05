'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const id=(section,group,name)=>JSON.stringify([section,group,name]);
function weapon(name,group,profile,extra={}){return {name,group,entryId:id('items',group,name),details:{type:'martial',group:profile,damage:'1d6s',properties:'',...extra}};}
function items(){return [
  weapon('Long pike','martial polearms','polearms',{maneuvers:[{Cut:'First cut description.'},{Hook:'Hook description.'}]}),
  weapon('Spear','simple polearms','polearms',{type:'simple',properties:'Light, Throw 20 ft',maneuvers:[{cut:'Other cut description.'},{Jab:'Jab description.'}]}),
  weapon('Fist weapon','fist weapons','fist-weapons',{maneuvers:[{Punch:'Punch description.'}]}),
  weapon('Bow','simple bows','bows',{type:'simple',properties:'Range 60 ft'}),
  weapon('Crossbow','martial crossbows','crossbows',{properties:'Range 60 ft',maneuvers:[{Aim:'Aim description.'}]}),
  weapon('Sling','thrown & other','thrown & other',{type:'simple',properties:'Range 30 ft'}),
  {name:'Armor',group:'Light armor',entryId:id('items','Light armor','Armor'),details:{'Base AC':13,properties:'Bulk 3'}}
];}
function prowess(){return {repeatLimit:1,abilityIncrease:false,choices:[{key:'weapon-groups',label:'Weapon group',type:'weapon-group',groupSource:'profile',trainedOnly:true,weaponTypes:['martial']}],effects:[{target:'weaponGroupAttack',choice:'weapon-groups',amount:1},{target:'weaponGroupDamage',choice:'weapon-groups',amount:1}]};}
function veteran(){return {repeatLimit:1,abilityIncrease:false,choices:[{key:'weapon-groups',label:'Weapon group',type:'weapon-group',groupSource:'catalog',excludeGroupTerms:['bow','firearm','launcher'],allowGroupTerms:['crossbow']}],effects:[{add:{armorBulkReduction:1}}]};}
function maneuver(count=1){return {repeatLimit:1,abilityIncrease:false,choices:[{key:'maneuvers',label:'Named maneuvers',type:'maneuver',trainedOnly:true,count}]};}
function context(){
  const result=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),result);
  return result;
}
function fixture(automation,saved={}){
  const browser=context(),weapons=items().filter(entry=>entry.details.damage),source={id:'unregistered-weapon-gift',name:'Unregistered weapon gift',parent:'Feat',automation};
  const c=browser.CharacterState.normalizeCharacter({level:6,abilities:{str:16,dex:16,con:16},restDice:{current:3,max:6},build:{enabled:true,featChoices:{[source.id]:saved}}});
  const ctx={c,d:{abilities:c.abilities,proficiency:3,skillRanks:{},proficiencies:{weapons:'Long pike, Crossbow'},weaponGroups:[]},metadata:{},catalog:[{key:'items',entries:items()}],weapons,weaponGroups:[...new Set(weapons.map(entry=>entry.group))].sort(),spells:[],knownSpellRows:[]};
  return {browser,source,c,ctx,spec:()=>browser.CharacterFeats.specification(source,ctx),project:()=>browser.CharacterAutomation.project(source,browser.CharacterFeats.specification(source,ctx),ctx,{})};
}
function engineSetup(automation=prowess(),{level=6,training='Simple weapons, martial weapons',giftLevel=1}={}){
  const browser=context(),entries=items(),gift={name:'Unregistered weapon gift',group:'Weapon fixtures',entryId:id('feats','Weapon fixtures','Unregistered weapon gift'),details:{description:'Fixture rules.',requirements:'none'},automation};
  const metadata={races:[],classes:[{id:'class',name:'Unregistered class',hitDie:'d8',saves:[],proficiencies:{weapons:training},castingAbilities:[],archetypeLevels:[],features:[{id:'gift',name:'Fixture gift',level:giftLevel,details:'',choices:[],grantsFeat:1}]}],archetypes:[]};
  const magic={name:'Enchanted pike',group:'Magic weapons',entryId:id('magic-items','Magic weapons','Enchanted pike'),details:{base_item:'Long pike',magic_bonus:1}};
  const data=[{key:'items',entries},{key:'feats',entries:[gift]},{key:'magic-items',entries:[magic]}],rules=browser.CharacterRules.create(metadata,data);
  const c=rules.enable(browser.CharacterState.normalizeCharacter({level,abilities:{str:16,dex:16,con:16},restDice:{current:3,max:level},attacks:[{id:'manual',name:'Manual attack',bonus:99,damage:'custom'}]}));c.build.classId='class';c.build.choices['gift:granted-feat']=[gift.entryId];
  const sourceId='gift:granted-feat:'+gift.entryId,decide=(key,value)=>{(c.build.featChoices[sourceId] ||= {})[key]=Array.isArray(value)?value:[value];};
  const carry=(entry,extra={})=>({id:entry.name,entryId:entry.entryId,name:entry.name,quantity:1,equipped:true,...extra});
  return {browser,rules,c,metadata,data,entries,magic,gift,sourceId,decide,carry};
}

test('weapon groups retain catalog versus profile identities and refresh source-scoped training',()=>{
  const h=fixture(prowess()),options=()=>h.spec().fields[0].options.map(row=>row.id);
  assert.deepEqual(plain(options()),['polearms','crossbows']);
  h.ctx.d.proficiencies.weapons='Fist weapon';assert.deepEqual(plain(options()),['fist-weapons']);
  h.ctx.d.proficiencies.weapons='';h.ctx.d.weaponGroups=['martial polearms'];assert.deepEqual(plain(options()),['polearms']);
  const dwarf=fixture(veteran());assert.deepEqual(plain(dwarf.spec().fields[0].options.map(row=>row.id)),['fist weapons','martial crossbows','martial polearms','simple polearms','thrown & other']);
  dwarf.source.automation.choices[0].allowGroupTerms=[];assert.ok(!dwarf.spec().fields[0].options.some(row=>row.id==='martial crossbows'));
});

test('maneuver IDs retain lowercase names and the first proficient weapon description',()=>{
  const h=fixture(maneuver(2),{maneuvers:['cut','hook']});h.ctx.d.proficiencies.weapons='Long pike, Spear, Crossbow';
  let field=h.spec().fields[0];assert.deepEqual(plain(field.options.map(row=>row.id)),['cut','hook','jab','aim']);assert.equal(field.options[0].details,'First cut description.');
  assert.deepEqual(plain(h.spec().values.maneuvers),['cut','hook']);
  h.ctx.d.proficiencies.weapons='Spear';field=h.spec().fields[0];assert.equal(field.options.find(row=>row.id==='cut').details,'Other cut description.');
  assert.deepEqual(plain(h.spec().values.maneuvers),['cut']);assert.deepEqual(plain(h.spec().inactive.maneuvers),['hook']);
  h.ctx.d.proficiencies.weapons='Long pike, Spear';assert.deepEqual(plain(h.spec().values.maneuvers),['cut','hook']);
});

test('later multiclass weapon training cannot authorize an earlier maneuver selection',()=>{
  const h=engineSetup(maneuver(),{level:4,training:'Simple weapons'});
  h.metadata.classes.push({id:'late',name:'Later class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[],multiclassTraining:{weapons:'Martial weapons'}});
  h.c.build.classOrder=['class','class','late','class'];h.decide('maneuvers','hook');
  let d=h.rules.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values.maneuvers),[]);
  h.metadata.classes[0].features[0].level=3;d=h.rules.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values.maneuvers),['hook']);
  h.c.build.classOrder=['class','class','class','class'];d=h.rules.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values.maneuvers),[]);
  assert.deepEqual(plain(h.c.build.featChoices[h.sourceId].maneuvers),['hook']);
});

test('declared group bonuses affect matching base, thrown, off-hand and inherited magic attacks',()=>{
  const h=engineSetup();h.c.inventory=[h.carry(h.entries[0]),h.carry(h.entries[1],{offHand:true}),h.carry(h.entries[4]),h.carry(h.magic,{magicBonusMode:'source'})];
  const before=h.rules.derive(h.c);h.decide('weapon-groups','polearms');let after=h.rules.derive(h.c);
  for(const attack of before.attacks){const changed=after.attacks.find(row=>row.inventoryId===attack.inventoryId&&row.name===attack.name),matches=attack.inventoryId!=='Crossbow';assert.equal(changed.bonus,attack.bonus+(matches?1:0));assert.equal(changed.damage,attack.damage+(matches?' + 1':''));}
  assert.equal(h.c.attacks[0].bonus,99);assert.equal(h.c.attacks[0].damage,'custom');
  h.gift.name='Renamed weapon gift';h.gift.automation.effects.forEach(effect=>effect.amount=2);after=h.rules.derive(h.c);assert.equal(after.attacks.find(row=>row.inventoryId==='Long pike').bonus,before.attacks.find(row=>row.inventoryId==='Long pike').bonus+2);
  h.magic.details.weapon_group='crossbows';after=h.rules.derive(h.c);assert.equal(after.attacks.find(row=>row.inventoryId==='Enchanted pike').bonus,before.attacks.find(row=>row.inventoryId==='Enchanted pike').bonus);
  assert.ok(after.featPlan.specs[h.sourceId].notes.some(note=>/\+2 polearms weapon attacks/.test(note)));
});

test('armor Bulk reductions remain automatic while selected group answers and spending survive restoration',()=>{
  const h=engineSetup(veteran());h.c.inventory=[h.carry(h.entries.at(-1))];h.decide('weapon-groups','martial polearms');
  let d=h.rules.derive(h.c);assert.equal(d.gear.armorCalculation.bulk,2);
  h.gift.automation.effects[0].add.armorBulkReduction=2;assert.equal(h.rules.derive(h.c).gear.armorCalculation.bulk,1);
  const saved=h.browser.CharacterState.importCharacter(h.browser.CharacterState.exportCharacter(h.c));saved.build.choices['gift:granted-feat']=[];d=h.rules.derive(saved);assert.equal(d.gear.armorCalculation.bulk,3);
  assert.deepEqual(plain(saved.build.featChoices[h.sourceId]['weapon-groups']),['martial polearms']);saved.build.choices['gift:granted-feat']=[h.gift.entryId];assert.equal(h.rules.derive(saved).gear.armorCalculation.bulk,1);assert.equal(saved.restDice.current,3);
});

for(const name of ['Dwarven veteran','Weapon prowess','Mastered maneuver','Weapon technique']){
  test('published '+name+' retains historical controls, answers and source-removal behavior',()=>{
    const browser=context(),catalog=plain(require('./helpers/catalog.cjs')()),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
    const metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8')),entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name);
    assert.ok(entry.automation,name+' must declare its complete supported controls');
    const rules=browser.CharacterRules.create(metadata,catalog);let c=rules.enable(browser.CharacterState.normalizeCharacter({level:6,abilities:{str:16,dex:16,con:16,int:16,wis:16,cha:16},restDice:{current:3,max:6}}));
    c.build.classId=metadata.classes.find(row=>row.name==='Fighter').id;c.build.raceId=metadata.races.find(row=>row.name===(name==='Dwarven veteran'?'Dwarf':'Human')).id;c.build.weaponGroups=['axes'];
    let d=rules.derive(c),group=d.choices.find(group=>group.kind==='feat');
    if(name==='Dwarven veteran'){
      const asi=d.choices.find(group=>group.label==='Ability score improvement');assert.ok(asi);c.build.choices[asi.id]=[asi.featureId+':feat'];
      group=rules.derive(c).choices.find(group=>group.kind==='feat'&&group.featureId===asi.featureId);
    }
    assert.ok(group.options.some(option=>option.id===entry.entryId),name+' must remain eligible');c.build.choices[group.id]=[entry.entryId];
    const sourceId=group.id+':'+entry.entryId,spec=rules.derive(c).featPlan.specs[sourceId],key=['Mastered maneuver','Weapon technique'].includes(name)?'maneuvers':'weapon-groups',field=spec.fields.find(field=>field.key===key);
    assert.ok(field);assert.equal(field.count,name==='Weapon technique'?2:1);assert.ok(field.options.length>=field.count);
    const answers=plain({[key]:field.options.slice(0,field.count).map(option=>option.id)});c.build.featChoices[sourceId]=plain(answers);
    if(key==='maneuvers')assert.ok(answers[key].every(value=>value===value.toLowerCase()));
    const weapons=catalog.find(section=>section.key==='items').entries.filter(entry=>entry.details?.damage);
    if(name==='Weapon prowess'){
      const selected=answers[key][0],weapon=weapons.find(entry=>(entry.details.group || entry.group)===selected);assert.ok(weapon);
      c.inventory=[{id:'actual-weapon',entryId:weapon.entryId,name:weapon.name,quantity:1,equipped:true}];
      c.build.featChoices[sourceId][key]=[];const before=rules.derive(c);c.build.featChoices[sourceId][key]=answers[key];
      const after=rules.derive(c);assert.equal(after.attacks[0].bonus,before.attacks[0].bonus+1);assert.equal(after.attacks[0].damage,before.attacks[0].damage+' + 1');
    }
    d=rules.derive(c);assert.deepEqual(plain(d.featPlan.specs[sourceId].values[key]),answers[key]);assert.deepEqual(plain(d.featPlan.specs[sourceId].missing),[]);
    if(name==='Dwarven veteran')assert.equal(d.effects.armorBulkReduction,1);
    c=browser.CharacterState.importCharacter(browser.CharacterState.exportCharacter(c));c.build.choices[group.id]=[];d=rules.derive(c);
    assert.ok(!d.featPlan.sources.some(source=>source.id===sourceId));assert.deepEqual(plain(c.build.featChoices[sourceId]),answers);
    c.build.choices[group.id]=[entry.entryId];d=rules.derive(c);assert.deepEqual(plain(d.featPlan.specs[sourceId].values[key]),answers[key]);assert.equal(c.restDice.current,3);
  });
}
