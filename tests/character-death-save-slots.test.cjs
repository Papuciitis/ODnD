'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('./helpers/context.cjs'),root=path.resolve(__dirname,'..');
const plain=value=>JSON.parse(JSON.stringify(value));

function setup(){
 const context=vm.createContext({crypto:require('node:crypto').webcrypto});
 for(const name of ['entry-order','magic-categories','item-views','magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])
  vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
 const feature={id:'fixture-level-slot',name:'Fixture level benefit',level:2,details:'Controlled slot benefit.',choices:[]};
 const choice={id:'fixture-slot-choice',label:'Fixture slot choice',count:1,options:[
  {id:'fixture-slot-gain',name:'Fixture gain',details:'Controlled gain.'},
  {id:'fixture-slot-loss',name:'Fixture loss',details:'Controlled loss.'}
 ]};
 const metadata={classes:[{id:'fixture-owner',name:'Fixture owner',hitDie:'d8',saves:[],proficiencies:{},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[feature]}],archetypes:[],
  races:[{id:'fixture-ancestry',name:'Fixture ancestry',speed:30,size:'medium',abilityBonuses:{},abilityChoices:[],proficiencies:[],traits:[{id:'fixture-trait',name:'Fixture trait',level:1,details:'',choices:[choice]}]}],
  automation:{sources:{
   'fixture-level-slot':{effects:[{add:{deathSaveSlots:3}}]},
   'fixture-slot-gain':{effects:[{add:{deathSaveSlots:1}}]},
   'fixture-slot-loss':{effects:[{add:{deathSaveSlots:-1}}]}
  }}};
 const background={name:'Fixture background',group:'Fixture backgrounds',details:{description:'Controlled background benefit.'},automation:{effects:[{add:{deathSaveSlots:1}}]}};
 const catalog=[{key:'backgrounds',entries:[background]}],State=context.CharacterState,rules=context.CharacterRules.create(metadata,catalog);
 const character=rules.enable(State.normalizeCharacter({id:'fixture-slot-character',level:1}));character.build.classId='fixture-owner';
 return {context,State,rules,character,metadata,choice,backgroundId:context.RuleIdentity.entryId('backgrounds',background)};
}

test('death-save slots follow active class levels without accumulating on repeated derivation',()=>{
 const h=setup(),c=h.character;assert.equal(h.rules.derive(c).deathSaveSlots,3);
 c.level=2;const before=plain(c);assert.equal(h.rules.derive(c).deathSaveSlots,6);assert.equal(h.rules.derive(c).deathSaveSlots,6);
 assert.deepEqual(plain(c),before,'derivation leaves saved state and counters untouched');
 c.level=1;assert.equal(h.rules.derive(c).deathSaveSlots,3);c.level=2;assert.equal(h.rules.derive(c).deathSaveSlots,6);
 c.build.classId='';c.build.classOrder=[];assert.equal(h.rules.derive(c).deathSaveSlots,3);
});

test('selected slot gains and losses replace each other and deactivate when their ancestry is removed',()=>{
 const h=setup(),c=h.character;c.build.raceId='fixture-ancestry';
 c.build.choices[h.choice.id]=['fixture-slot-gain'];assert.equal(h.rules.derive(c).deathSaveSlots,4);
 c.build.choices[h.choice.id]=['fixture-slot-loss'];assert.equal(h.rules.derive(c).deathSaveSlots,2);
 c.build.choices[h.choice.id]=[];assert.equal(h.rules.derive(c).deathSaveSlots,3);
 c.build.choices[h.choice.id]=['fixture-slot-gain'];c.build.raceId='';assert.equal(h.rules.derive(c).deathSaveSlots,3);
 c.build.raceId='fixture-ancestry';assert.equal(h.rules.derive(c).deathSaveSlots,4,'restoring an active choice rederives its one bonus');
});

test('independent level, ancestry and background slot effects stack and withdraw independently',()=>{
 const h=setup(),c=h.character;c.level=2;c.build.raceId='fixture-ancestry';c.build.backgroundId=h.backgroundId;c.build.choices[h.choice.id]=['fixture-slot-gain'];
 assert.equal(h.rules.derive(c).deathSaveSlots,8);
 c.build.choices[h.choice.id]=['fixture-slot-loss'];assert.equal(h.rules.derive(c).deathSaveSlots,6);
 c.build.backgroundId='';assert.equal(h.rules.derive(c).deathSaveSlots,5);
 c.level=1;assert.equal(h.rules.derive(c).deathSaveSlots,2);
 c.build.raceId='';assert.equal(h.rules.derive(c).deathSaveSlots,3);
});

test('gaining slots preserves recorded marks and losing them clamps both counters without restoring lost marks later',()=>{
 const h=setup();let c=h.character;c.deathSaves={successes:3,failures:2};c.level=2;c=h.rules.reconcile(c);
 assert.equal(h.rules.derive(c).deathSaveSlots,6);assert.deepEqual(plain(c.deathSaves),{successes:3,failures:2});
 c.deathSaves={successes:6,failures:5};c.level=1;c=h.rules.reconcile(c);
 assert.equal(h.rules.derive(c).deathSaveSlots,3);assert.deepEqual(plain(c.deathSaves),{successes:3,failures:3});
 c.level=2;c=h.rules.reconcile(c);assert.deepEqual(plain(c.deathSaves),{successes:3,failures:3});
});

test('slot reduction respects the existing minimum and counter bounds',()=>{
 const h=setup(),c=h.character;h.metadata.automation.sources['fixture-level-slot'].effects=[{add:{deathSaveSlots:-7}}];c.level=2;c.deathSaves={successes:3,failures:3};
 const saved=h.rules.reconcile(c);assert.equal(h.rules.derive(saved).deathSaveSlots,1);assert.deepEqual(plain(saved.deathSaves),{successes:1,failures:1});
 saved.level=1;const restored=h.rules.reconcile(saved);assert.equal(h.rules.derive(restored).deathSaveSlots,3);assert.deepEqual(plain(restored.deathSaves),{successes:1,failures:1});
});

test('backup reload rederives active slot modifiers and later removal still clamps current marks',()=>{
 const h=setup(),c=h.character;c.level=2;c.build.raceId='fixture-ancestry';c.build.choices[h.choice.id]=['fixture-slot-gain'];c.deathSaves={successes:5,failures:4};
 const saved=h.rules.reconcile(c),copy=h.State.importCharacter(h.State.exportCharacter(saved));assert.equal(h.rules.derive(copy).deathSaveSlots,7);assert.deepEqual(plain(copy.deathSaves),{successes:5,failures:4});
 copy.level=1;copy.build.raceId='';const reduced=h.rules.reconcile(copy);assert.equal(h.rules.derive(reduced).deathSaveSlots,3);assert.deepEqual(plain(reduced.deathSaves),{successes:3,failures:3});
 assert.deepEqual(plain(saved.deathSaves),{successes:5,failures:4},'editing a reloaded copy leaves the original isolated');
});

// Controlled source-local choices exercise the existing declaration contract,
// independently of changing published classes, names and numeric benefits.
function conditionalSetup(){
 const h=setup(),circle={id:'fixture-circle',label:'Fixture circle',count:1,options:[
  {id:'fixture-eligible-circle',name:'Fixture eligible circle',details:''},
  {id:'fixture-other-circle',name:'Fixture other circle',details:''}
 ]};
 h.metadata.classes[0].features=[];h.metadata.classes[0].archetypeLevels=[2];
 h.metadata.classes.push({id:'fixture-other-class',name:'Fixture other class',hitDie:'d6',saves:[],proficiencies:{},skillChoice:{count:0,options:[]},archetypeLevels:[],features:[]});
 h.metadata.archetypes=[{id:'fixture-archetype',name:'Fixture archetype',className:'Fixture owner',archetypeLevel:2,features:[
  {id:'fixture-circle-feature',name:'Fixture circles',level:2,details:'',choices:[circle]},
  {id:'fixture-patron-feature',name:'Fixture patronage',level:4,details:'',choices:[]}
 ]}];
 h.metadata.automation.sources={
  'fixture-eligible-circle':{choices:[{key:'upgrade',label:'Fixture upgrade',type:'select',count:1,when:{level:4},options:[
   {id:'slots',name:'Fixture slots',effects:{deathSaveSlots:2}},
   {id:'other',name:'Fixture other upgrade'}
  ]}]},
  'fixture-patron-feature':{choices:[
   {key:'patron',label:'Fixture patron',type:'select',count:1,options:[{id:'slot-patron',name:'Fixture slot patron'},{id:'other-patron',name:'Fixture other patron'}]},
   {key:'ritual',label:'Fixture ritual',type:'select',count:1,optional:true,when:{choice:'patron',includes:'slot-patron'},options:[{id:'complete',name:'Fixture ritual completed'}]},
   {key:'gift',label:'Fixture gift',type:'select',count:1,when:{all:[{choice:'patron',includes:'slot-patron'},{choice:'ritual',includes:'complete'}]},options:[{id:'slots',name:'Fixture slot gift',effects:{deathSaveSlots:2}},{id:'other',name:'Fixture other gift'}]}
  ]}
 };
 const rules=h.context.CharacterRules.create(h.metadata,[{key:'backgrounds',entries:[{name:'Fixture background',group:'Fixture backgrounds',details:{description:''},automation:{effects:[{add:{deathSaveSlots:1}}]}}]}]);
 const c=rules.enable(h.State.normalizeCharacter({id:'fixture-conditional-slots',level:8}));c.build.classId='fixture-owner';c.build.archetypes=['fixture-archetype'];
 c.build.classOrder=[...Array(4).fill('fixture-owner'),...Array(4).fill('fixture-other-class')];c.build.choices[circle.id]=['fixture-eligible-circle'];
 const source=name=>rules.derive(c).featPlan.sources.find(source=>source.name===name),decide=(source,key,value)=>{(c.build.featChoices[source.id] ||= {})[key]=value?[value]:[];};
 return {...h,rules,character:c,circle,source,decide};
}

test('a selected-source slot upgrade uses its owner class level rather than the higher character level',()=>{
 const h=conditionalSetup(),c=h.character,source=h.source('Fixture eligible circle');h.decide(source,'upgrade','slots');
 c.build.classOrder=[...Array(3).fill('fixture-owner'),...Array(5).fill('fixture-other-class')];
 let d=h.rules.derive(c);assert.equal(d.deathSaveSlots,3);assert.equal(d.featPlan.specs[source.id].fields.length,0);
 c.build.classOrder[3]='fixture-owner';d=h.rules.derive(c);assert.equal(d.deathSaveSlots,5);assert.deepEqual(plain(d.featPlan.specs[source.id].values.upgrade),['slots']);
 h.decide(source,'upgrade','other');assert.equal(h.rules.derive(c).deathSaveSlots,3);
 h.decide(source,'upgrade','slots');assert.equal(h.rules.derive(c).deathSaveSlots,5);
});

test('wrong parent choices and absent sources disable their saved slot upgrades until reselected',()=>{
 const h=conditionalSetup(),c=h.character,source=h.source('Fixture eligible circle');h.decide(source,'upgrade','slots');
 c.build.choices[h.circle.id]=['fixture-other-circle'];assert.equal(h.rules.derive(c).deathSaveSlots,3);
 assert.deepEqual(plain(c.build.featChoices[source.id].upgrade),['slots'],'inactive saved decisions are preserved');
 c.build.choices[h.circle.id]=['fixture-eligible-circle'];assert.equal(h.rules.derive(c).deathSaveSlots,5);
 c.build.archetypes=[];assert.equal(h.rules.derive(c).deathSaveSlots,3);
 c.build.archetypes=['fixture-archetype'];assert.equal(h.rules.derive(c).deathSaveSlots,5);
});

test('patron slot benefits require explicit ritual confirmation and the matching active gift',()=>{
 const h=conditionalSetup(),c=h.character,source=h.source('Fixture patronage');h.decide(source,'patron','slot-patron');h.decide(source,'gift','slots');
 let d=h.rules.derive(c);assert.equal(d.deathSaveSlots,3);assert.equal(d.featPlan.specs[source.id].fields.some(field=>field.key==='gift'),false);
 h.decide(source,'ritual','complete');assert.equal(h.rules.derive(c).deathSaveSlots,5);
 h.decide(source,'gift','other');assert.equal(h.rules.derive(c).deathSaveSlots,3);
 h.decide(source,'gift','slots');h.decide(source,'ritual','');assert.equal(h.rules.derive(c).deathSaveSlots,3);
 h.decide(source,'ritual','complete');h.decide(source,'patron','other-patron');assert.equal(h.rules.derive(c).deathSaveSlots,3);
 h.decide(source,'patron','slot-patron');assert.equal(h.rules.derive(c).deathSaveSlots,5);
 c.build.classOrder=[...Array(3).fill('fixture-owner'),...Array(5).fill('fixture-other-class')];assert.equal(h.rules.derive(c).deathSaveSlots,3,'a higher total level does not retain an unavailable patron source');
 c.build.classOrder[3]='fixture-owner';assert.equal(h.rules.derive(c).deathSaveSlots,5);
});

test('conditional slot gains stack once and withdrawing either source clamps recorded counters',()=>{
 const h=conditionalSetup();let c=h.character;h.decide(h.source('Fixture eligible circle'),'upgrade','slots');const patron=h.source('Fixture patronage');
 for(const [key,value] of [['patron','slot-patron'],['ritual','complete'],['gift','slots']])h.decide(patron,key,value);
 c.build.backgroundId=h.backgroundId;assert.equal(h.rules.derive(c).deathSaveSlots,8);assert.equal(h.rules.derive(c).deathSaveSlots,8);
 c.deathSaves={successes:8,failures:7};c.build.featChoices[patron.id].ritual=[];c=h.rules.reconcile(c);
 assert.equal(h.rules.derive(c).deathSaveSlots,6);assert.deepEqual(plain(c.deathSaves),{successes:6,failures:6});
 c.build.choices[h.circle.id]=['fixture-other-circle'];c=h.rules.reconcile(c);assert.equal(h.rules.derive(c).deathSaveSlots,4);assert.deepEqual(plain(c.deathSaves),{successes:4,failures:4});
 c.build.backgroundId='';c=h.rules.reconcile(c);assert.equal(h.rules.derive(c).deathSaveSlots,3);assert.deepEqual(plain(c.deathSaves),{successes:3,failures:3});
});

test('backup reload preserves active and dormant conditional answers without requiring completion to save',()=>{
 const h=conditionalSetup(),c=h.character,circle=h.source('Fixture eligible circle'),patron=h.source('Fixture patronage');
 h.decide(circle,'upgrade','slots');for(const [key,value] of [['patron','slot-patron'],['ritual','complete'],['gift','slots']])h.decide(patron,key,value);
 let copy=h.State.importCharacter(h.State.exportCharacter(h.rules.reconcile(c)));assert.equal(h.rules.derive(copy).deathSaveSlots,7);
 copy.build.featChoices[patron.id].ritual=[];copy=h.State.importCharacter(h.State.exportCharacter(h.rules.reconcile(copy)));assert.equal(h.rules.derive(copy).deathSaveSlots,5);
 assert.deepEqual(plain(copy.build.featChoices[patron.id].gift),['slots']);copy.build.featChoices[patron.id].ritual=['complete'];assert.equal(h.rules.derive(copy).deathSaveSlots,7);
 const incomplete=h.rules.enable(h.State.normalizeCharacter({level:4}));incomplete.build.classId='fixture-owner';incomplete.build.archetypes=['fixture-archetype'];
 const reloaded=h.State.importCharacter(h.State.exportCharacter(h.rules.reconcile(incomplete)));assert.equal(h.rules.derive(reloaded).deathSaveSlots,3);assert.ok(h.rules.derive(reloaded).warnings.some(warning=>/Fixture patron/.test(warning)));
});
