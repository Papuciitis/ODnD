'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),plain=value=>JSON.parse(JSON.stringify(value));
const codes=['str','dex','con','int','wis','cha'],ready={all:[{choice:'from',minimumSelected:1},{choice:'to',minimumSelected:1}]},is=(choice,includes)=>({choice,includes});
function retrain(){return {repeatLimit:1,abilityIncrease:true,choices:[{key:'from',label:'Move from',type:'ability',count:1},{key:'to',label:'Move to',type:'ability',count:1,excludeChoices:['from']},{key:'bonus',label:'Additional bonus',type:'ability',count:1,excludeChoices:['to']},{key:'training-kind',label:'Training kind',type:'select',count:1,options:['skill','tool','language','weapon','instrument'].map(id=>({id,name:id}))},{key:'training',label:'New training',type:'text',count:1,typeByChoice:{choice:'training-kind',types:{skill:'skill',weapon:'weapon-group',tool:'text',language:'text',instrument:'text'}}}],effects:[{target:'abilities',choice:'from',amount:-1,when:ready},{target:'abilities',choice:'to',amount:1,when:ready},{target:'abilities',choice:'bonus',amount:1,when:ready},{target:'skills',choice:'training',amount:1,when:is('training-kind','skill')},{target:'weaponGroups',choice:'training',when:is('training-kind','weapon')},{target:'proficiencies.languages',choice:'training',when:is('training-kind','language')},{target:'proficiencies.tools',choice:'training',when:{any:[is('training-kind','tool'),is('training-kind','instrument')]}}]};}
function symbiosis(){return {repeatLimit:1,abilityIncrease:true,choices:[{key:'adaptations',label:'Three scores',type:'ability',count:3},{key:'active',label:'Active adaptation',type:'ability',count:1,includeChoices:['adaptations'],optional:true}],effects:[{target:'abilities',choice:'active',amount:1}]};}
function warpath(){return {repeatLimit:1,abilityIncrease:true,choices:[{key:'warpath-mode',label:'Benefit',type:'select',count:1,options:[{id:'strength',name:'Strength'},{id:'training',name:'Training'}]},{key:'training',label:'Weapon and shield groups',type:'text',count:2,slotLabels:['Weapon group','Shield group'],when:is('warpath-mode','training')}],effects:[{add:{abilities:{str:1}},when:is('warpath-mode','strength')},{target:'weaponGroups',choice:'training',slot:0,when:is('warpath-mode','training')},{target:'proficiencies.armor',choice:'training',slot:1,when:is('warpath-mode','training')}]};}
function setup(name='Unregistered exchange',rule=retrain(),actual=false){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});for(const file of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',file+'.js'),'utf8'),context);
  const items=catalog.find(section=>section.key==='items').entries,weapon=items.find(entry=>entry.name==='Dagger'),shield=items.find(entry=>/^light shields?$/i.test(entry.group));assert.ok(shield);
  const entry=actual?plain(catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name)):{name,group:'Fixtures',entryId:'fixture-exchange',details:{description:'Fixture exchange'},automation:rule};
  if(actual)assert.ok(entry.automation,name+' must declare its complete controls');entry.details.requirements='none';
  const metadata={races:[],classes:[{id:'class',name:'Fixture class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[{id:'grant',name:'Feat',level:1,details:'',choices:[],grantsFeat:1}]}],archetypes:[]},data=[{key:'items',entries:[weapon,shield]},{key:'feats',entries:[entry]}],State=context.CharacterState,engine=context.CharacterRules.create(metadata,data),c=engine.enable(State.normalizeCharacter({level:3}));
  c.build.classId='class';c.build.choices['grant:granted-feat']=[entry.entryId];c.inventory=[weapon,shield].map((item,index)=>({id:'gear-'+index,entryId:item.entryId,name:item.name,equipped:true,quantity:1}));
  const sourceId='grant:granted-feat:'+entry.entryId,decide=(key,value)=>{(c.build.featChoices[sourceId] ||= {})[key]=Array.isArray(value)?value:[value];};
  return {context,State,engine,c,metadata,data,entry,sourceId,decide,weapon,shield};
}
function transfer(h){h.decide('from','str');h.decide('to','int');h.decide('bonus','dex');}

test('generic ability transfers require valid endpoints and allow the additional bonus on the donor',()=>{
  const h=setup();transfer(h);let d=h.engine.derive(h.c);assert.equal(d.abilities.str,9);assert.equal(d.abilities.int,11);assert.equal(d.abilities.dex,11);assert.ok(codes.every(code=>h.c.abilities[code]===10));
  h.decide('bonus','str');d=h.engine.derive(h.c);assert.equal(d.abilities.str,10);assert.equal(d.abilities.int,11);
  h.decide('to','str');h.decide('training-kind','skill');h.decide('training','Arcana');d=h.engine.derive(h.c);assert.ok(codes.every(code=>d.abilities[code]===10));assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values.to),[]);assert.equal(d.skillRanks.Arcana,1);
  h.decide('from','');d=h.engine.derive(h.c);assert.ok(codes.every(code=>d.abilities[code]===10));assert.equal(d.skillRanks.Arcana,1);
});

test('generic proficiency variants use the original shared answer key for all five categories',()=>{
  const h=setup();for(const [kind,value] of [['skill','Arcana'],['weapon',h.weapon.group],['tool','Smith tools'],['language','Test language'],['instrument','Test lute']]){
    h.decide('training-kind',kind);h.decide('training',value);const d=h.engine.derive(h.c),spec=d.featPlan.specs[h.sourceId];assert.deepEqual(plain(spec.values.training),[value]);
    if(kind==='skill')assert.equal(d.skillRanks.Arcana,1);if(kind==='weapon'){assert.ok(d.weaponGroups.includes(value));assert.ok(d.attacks.find(attack=>attack.inventoryId==='gear-0').trained);}if(['tool','instrument'].includes(kind))assert.ok(d.proficiencies.tools.includes(value));if(kind==='language')assert.ok(d.proficiencies.languages.includes(value));
  }
  h.decide('training-kind','skill');h.decide('training','Not a skill');let d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values.training),[]);assert.deepEqual(plain(h.c.build.featChoices[h.sourceId].training),['Not a skill']);
  h.decide('training-kind','unknown');d=h.engine.derive(h.c);assert.ok(!d.featPlan.specs[h.sourceId].fields.some(field=>field.key==='training'));assert.ok(!d.proficiencies.tools.includes('Not a skill'));
});

test('generic adaptations restrict the active score and represent the printed hidden state without a bonus',()=>{
  const h=setup('Unregistered adaptation',symbiosis());h.decide('adaptations',['str','dex','con']);h.decide('active','cha');let d=h.engine.derive(h.c);assert.equal(d.abilities.cha,10);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values.active),[]);
  h.decide('active','dex');d=h.engine.derive(h.c);assert.equal(d.abilities.dex,11);assert.equal(d.featPlan.specs[h.sourceId].missing.length,0);
  h.decide('active','');d=h.engine.derive(h.c);assert.ok(codes.every(code=>d.abilities[code]===10));assert.equal(d.featPlan.specs[h.sourceId].missing.length,0);
  h.decide('active','dex');h.decide('adaptations',['str','wis','con']);d=h.engine.derive(h.c);assert.equal(d.abilities.dex,10);assert.deepEqual(plain(h.c.build.featChoices[h.sourceId].active),['dex']);h.decide('adaptations',['str','dex','con']);assert.equal(h.engine.derive(h.c).abilities.dex,11);
});

test('generic slot-specific training keeps sparse weapon and shield answers in their own categories',()=>{
  const h=setup('Unregistered path',warpath());h.decide('warpath-mode','training');h.decide('training',['','light shields']);let d=h.engine.derive(h.c);assert.deepEqual(plain(d.weaponGroups),[]);assert.ok(d.proficiencies.armor.includes('light shields'));assert.ok(d.gear.blockProficient);assert.equal(d.abilities.str,10);
  h.decide('training',[h.weapon.group,'']);d=h.engine.derive(h.c);assert.deepEqual(plain(d.weaponGroups),[h.weapon.group]);assert.ok(!d.proficiencies.armor.includes(h.weapon.group));assert.ok(d.attacks.find(attack=>attack.inventoryId==='gear-0').trained);assert.equal(d.gear.blockProficient,false);
  h.decide('training',[h.weapon.group,'light']);d=h.engine.derive(h.c);assert.equal(d.gear.blockProficient,false);assert.equal(d.proficiencies.armor,'light');
  h.decide('warpath-mode','strength');d=h.engine.derive(h.c);assert.equal(d.abilities.str,11);assert.deepEqual(plain(d.weaponGroups),[]);assert.ok(!d.proficiencies.armor.includes('light'));assert.deepEqual(plain(h.c.build.featChoices[h.sourceId].training),[h.weapon.group,'light']);
});

for(const [name,rule,answers] of [['Retrain',retrain,{from:['str'],to:['int'],bonus:['str'],'training-kind':['language'],training:['Test language']}],['Symbiosis',symbiosis,{adaptations:['str','dex','con'],active:['dex']}],['Warpath',warpath,{'warpath-mode':['training'],training:['daggers & knives','light shields']}]]){
  test('published '+name+' keeps historical answers and removes/restores its declared effects',()=>{
    const h=setup(name,rule(),true);h.c.build.featChoices[h.sourceId]=plain(answers);let d=h.engine.derive(h.c);assert.ok(d.featPlan.specs[h.sourceId].automation);assert.equal(d.featPlan.specs[h.sourceId].missing.length,0);assert.ok(h.context.CharacterFeats.grantsAbility(h.entry));
    if(name==='Retrain'){assert.equal(d.abilities.str,10);assert.equal(d.abilities.int,11);assert.ok(d.proficiencies.languages.includes('Test language'));}if(name==='Symbiosis')assert.equal(d.abilities.dex,11);if(name==='Warpath'){assert.ok(d.attacks.find(attack=>attack.inventoryId==='gear-0').trained);assert.ok(d.gear.blockProficient);}
    let c=h.engine.reconcile(h.c);c=h.State.resourceDelta(c,'restDice',-1);const spent=c.restDice.max-c.restDice.current;c=h.State.importCharacter(h.State.exportCharacter(c));c.build.choices['grant:granted-feat']=[];d=h.engine.derive(c);assert.ok(codes.every(code=>d.abilities[code]===10));assert.ok(!d.gear.blockProficient);assert.deepEqual(plain(c.build.featChoices[h.sourceId]),answers);
    c.build.choices['grant:granted-feat']=[h.entry.entryId];d=h.engine.derive(c);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values),plain(h.engine.derive(h.c).featPlan.specs[h.sourceId].values));assert.equal(c.restDice.max-c.restDice.current,spent);
  });
}
