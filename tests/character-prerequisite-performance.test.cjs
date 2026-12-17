'use strict';

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));

function fixture(items,{weapons='',armor='',groups=[]}={}) {
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules']) {
    vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
  }
  const owner={id:'training-owner',name:'Training fixture owner',hitDie:'d8',saves:[],proficiencies:{weapons,armor},skillChoice:null,archetypeLevels:[],features:[]};
  const metadata={classes:[owner],races:[],archetypes:[]},catalog=[{key:'items',entries:items},{key:'feats',entries:[]}];
  const rules=context.CharacterRules.create(metadata,catalog),character=rules.enable(context.CharacterState.createCharacter());
  character.build.classId=owner.id;character.build.weaponGroups=groups;
  const facts=()=>{
    const derived=rules.derive(character);
    return context.CharacterPrerequisites.context(character,derived,catalog,character.level,derived.abilities,metadata);
  };
  const evaluate=(requirement,current=facts())=>context.CharacterPrerequisites.evaluate({details:{requirements:[requirement]}},current);
  function equipment(entry) {
    const current=facts(),row={id:'actual-equipment',entryId:context.RuleIdentity.entryId('items',entry),name:entry.name,quantity:1,equipped:true};
    return context.CharacterEquipment.derive({...character,inventory:[row]},catalog,{abilities:current.abilities,proficiencies:current.derived.proficiencies,weaponGroups:current.derived.weaponGroups || character.build.weaponGroups,proficiency:current.derived.proficiency});
  }
  return {context,owner,character,rules,catalog,facts,evaluate,equipment};
}

const weapon=(name,group='Practice blades',details={})=>({name,group,details:{damage:'1d6 piercing',type:'martial',properties:'',...details}});

test('checking an untrained weapon requirement does not recalculate equipment for every catalog weapon',()=>{
  for(const count of [1,64]) {
    const h=fixture(Array.from({length:count},(_,index)=>weapon('Practice weapon '+index))),facts=h.facts();
    let calculations=0;const derive=h.context.CharacterEquipment.derive;
    h.context.CharacterEquipment.derive=(...args)=>{calculations++;return derive(...args);};
    const result=h.evaluate('Proficiency with martial weapons.',facts);
    assert.equal(result.eligible,false);assert.deepEqual(plain(result.unresolved),[]);
    assert.ok(calculations<=1,`${count} weapons required ${calculations} full equipment calculations`);
  }
});

test('checking untrained shield requirements does not recalculate equipment for every shield',()=>{
  for(const count of [1,64]) {
    const h=fixture(Array.from({length:count},(_,index)=>({name:'Practice shield '+index,group:'Light shields',details:{'AC bonus':1,properties:'Block 2'}}))),facts=h.facts();
    let calculations=0;const derive=h.context.CharacterEquipment.derive;
    h.context.CharacterEquipment.derive=(...args)=>{calculations++;return derive(...args);};
    const result=h.evaluate('Proficiency with shields.',facts);
    assert.equal(result.eligible,false);assert.deepEqual(plain(result.unresolved),[]);
    assert.ok(calculations<=1,`${count} shields required ${calculations} full equipment calculations`);
  }
});

test('one prerequisite facts context reads its catalog identities only once across clauses',()=>{
  const h=fixture([]);let reads=0;
  const entries=Array.from({length:32},(_,index)=>({get name(){reads++;return 'Practice lineage '+index;}}));
  h.catalog.push({key:'races',entries});const facts=h.facts();reads=0;
  for(const requirement of ['Practice lineage 0','Practice lineage 1','Practice lineage 2']) {
    const result=h.evaluate(requirement,facts);
    assert.equal(result.eligible,false);assert.deepEqual(plain(result.unresolved),[]);
  }
  assert.ok(reads<=entries.length,`${entries.length} identities required ${reads} name reads for three clauses`);
});

test('new prerequisite facts contexts observe catalog identity changes',()=>{
  const h=fixture([]),lineage={name:'Previous lineage'};h.catalog.push({key:'races',entries:[lineage]});
  assert.deepEqual(plain(h.evaluate('Previous lineage').unresolved),[]);
  lineage.name='Current lineage';
  assert.deepEqual(plain(h.evaluate('Current lineage').unresolved),[]);
  assert.deepEqual(plain(h.evaluate('Previous lineage').unresolved),['Previous lineage']);
});

const cases=[
  {name:'martial class training',item:weapon('Practice spear'),training:{weapons:'martial weapons'},requirement:'Proficiency with martial weapons.',want:true},
  {name:'named crossbow training',item:weapon('Practice crossbow'),training:{weapons:'Practice crossbow'},requirement:'Proficiency with a crossbow.',want:true},
  {name:'crossbow group training',item:weapon('Practice crossbow','Practice bows'),training:{groups:['Practice bows']},requirement:'Proficiency with crossbows.',want:true},
  {name:'untrained crossbow',item:weapon('Practice crossbow'),requirement:'Proficiency with crossbows.',want:false},
  {name:'bow training',item:weapon('Practice bow'),training:{weapons:'Practice bow'},requirement:'Proficiency with bows.',want:true},
  {name:'named numbered Throw property',item:weapon('Practice edge','Practice blades',{type:'simple',properties:'Light, Throw 20/40'}),training:{weapons:'Practice edge'},requirement:'Proficiency with a throwing weapon.',thrown:true,want:true},
  {name:'group numbered Throw property array',item:weapon('Practice edge','Practice blades',{type:'simple',properties:['Light','Throw 20/40']}),training:{groups:['Practice blades']},requirement:'Proficiency with a throwing weapon.',thrown:true,want:true},
  {name:'untrained Throw property',item:weapon('Practice edge','Practice blades',{type:'simple',properties:'Throw 20/40'}),requirement:'Proficiency with a throwing weapon.',thrown:true,want:false},
  {name:'trained weapon without Throw',item:weapon('Practice edge','Practice blades',{type:'simple'}),training:{weapons:'Practice edge'},requirement:'Proficiency with a throwing weapon.',thrown:true,want:false},
  {name:'crossbow missing its type',item:weapon('Practice crossbow','Practice blades',{type:undefined}),training:{weapons:'all weapons'},requirement:'Proficiency with crossbows.',want:false},
  {name:'crossbow with an empty type',item:weapon('Practice crossbow','Practice blades',{type:''}),training:{weapons:'all weapons'},requirement:'Proficiency with crossbows.',want:false},
  {name:'crossbow missing damage',item:weapon('Practice crossbow','Practice blades',{damage:undefined}),training:{weapons:'all weapons'},requirement:'Proficiency with crossbows.',want:false},
  {name:'armor statistics take precedence over a weapon profile',item:weapon('Practice martial armor','Practice plates',{'Base AC':14}),training:{weapons:'all weapons',armor:'all armor'},requirement:'Proficiency with martial weapons.',want:false},
  {name:'armor group takes precedence over a weapon profile',item:weapon('Practice martial armor','Heavy armor'),training:{weapons:'all weapons',armor:'all armor'},requirement:'Proficiency with martial weapons.',want:false},
  {name:'shield Bash uses shield training for a martial-looking item',item:weapon('Practice shield','Light shields',{'AC bonus':1,properties:'Bash 1d4'}),training:{armor:'light shields'},requirement:'Proficiency with martial weapons.',want:true},
  {name:'shield statistics take precedence with a missing weapon type',item:weapon('Practice bow shield','Practice guards',{'AC bonus':1,type:undefined,properties:'Bash 1d4'}),training:{armor:'Practice bow shield'},requirement:'Proficiency with bows.',want:true},
  {name:'shield group takes precedence with an empty weapon type',item:weapon('Practice bow shield','Light shields',{type:'',properties:'Bash 1d4'}),training:{armor:'light shields'},requirement:'Proficiency with bows.',want:true},
  {name:'trained shield requirement',item:{name:'Practice shield',group:'Light shields',details:{'AC bonus':1,properties:'Block 2'}},training:{armor:'light shields'},requirement:'Proficiency with shields.',shield:true,want:true},
  {name:'untrained shield requirement',item:{name:'Practice shield',group:'Light shields',details:{'AC bonus':1,properties:'Block 2'}},requirement:'Proficiency with shields.',shield:true,want:false},
  {name:'shield name without a defensive profile',item:{name:'Practice shield',group:'Practice gear'},training:{armor:'all shields'},requirement:'Proficiency with shields.',shield:true,want:false},
  {name:'shield-named armor retains its existing Block training',item:{name:'Practice shield armor',group:'Light shields',details:{'Base AC':0,'AC bonus':1}},training:{armor:'Practice shield armor'},requirement:'Proficiency with shields.',shield:true,want:true},
  {name:'a trained shield name alone grants no defensive profile',item:{name:'Practice shield ornament',group:'Practice gear'},training:{armor:'Practice shield ornament'},requirement:'Proficiency with shields.',shield:true,want:false},
  {name:'zero shield AC still has a shield profile',item:{name:'Practice zero shield',group:'Practice guards',details:{'AC bonus':0}},training:{armor:'Practice zero shield'},requirement:'Proficiency with shields.',shield:true,want:true},
  {name:'shield group without AC or weapon type',item:{name:'Practice group shield',group:'Heavy shields',details:{properties:'Block 2'}},training:{armor:'heavy shields'},requirement:'Proficiency with heavy shields.',shield:true,want:true},
  {name:'shield without Bash has no trained weapon attack',item:weapon('Practice bow shield','Light shields',{'AC bonus':1,properties:'Block 2'}),training:{armor:'light shields',weapons:'all weapons'},requirement:'Proficiency with bows.',want:false},
];

for(const example of cases)test('weapon prerequisite agrees with equipped behavior: '+example.name,()=>{
  const h=fixture([example.item],example.training),before=plain(example.item),gear=h.equipment(example.item);
  const actual=example.shield?gear.blockProficient:gear.attacks.some(attack=>attack.trained && (!example.thrown || attack.name.endsWith(' (thrown)')));
  assert.equal(actual,example.want,'independent equipped behavior matches the hand-checked fixture');
  const result=h.evaluate(example.requirement);
  assert.equal(result.eligible,example.want);assert.deepEqual(plain(result.unresolved),[]);
  assert.deepEqual(plain(example.item),before,'checking training must not change its source item');
});

test('weapon requirements follow new training contexts without borrowing an inventory override or previous result',()=>{
  const item=weapon('Practice crossbow'),h=fixture([item]);
  h.character.inventory=[{id:'owned',entryId:h.context.RuleIdentity.entryId('items',item),name:item.name,quantity:1,equipped:true,weaponTraining:'proficient'}];
  assert.equal(h.evaluate('Proficiency with crossbows.').eligible,false,'an owned item override does not train its source category');
  h.owner.proficiencies.weapons=item.name;
  assert.equal(h.evaluate('Proficiency with crossbows.').eligible,true);
  h.owner.proficiencies.weapons='';h.character.build.weaponGroups=[item.group];
  assert.equal(h.evaluate('Proficiency with crossbows.').eligible,true);
  h.character.build.weaponGroups=[];
  assert.equal(h.evaluate('Proficiency with crossbows.').eligible,false);
});
