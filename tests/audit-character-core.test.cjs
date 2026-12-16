'use strict';

const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('./helpers/context.cjs'),root=path.resolve(__dirname,'..');
const plain=value=>JSON.parse(JSON.stringify(value));
const id=(section,entry)=>JSON.stringify([section,entry.group,entry.name]);
const spark={name:'Test spark',group:'Arcane spells',details:{lvl:1,effect:'A controlled test spell.'}};
const dagger={name:'Dagger',group:'Test blades',details:{type:'simple melee weapon',group:'Test blades',damage:'1d4 piercing',properties:['Light','Agile','Throw 20/40']}};
const sword={name:'Test sword',group:'Test swords',details:{type:'martial melee weapon',group:'Test swords',damage:'1d6 slashing',properties:[]}};
const grant={name:'Borrowed spark',group:'Test feats',details:{},automation:{repeatLimit:1,abilityIncrease:false,choices:[{key:'spell',label:'Granted spell',type:'spell',count:1,level:1,traditions:['arcane'],grantSpell:{ability:'cha',resource:'restDice',manualAlternative:true,notes:'Spend one rest die or apply the printed alternative cost.'}}]}};
const training={choices:[
  {key:'training-kind',label:'Training kind',type:'select',count:1,options:[{id:'skill',name:'Skill'},{id:'tool',name:'Tool'},{id:'weapon-group',name:'Weapon group'}]},
  {key:'training',label:'Training proficiency',type:'text',count:1,typeByChoice:{choice:'training-kind',types:{skill:'skill',tool:'text','weapon-group':'weapon-group'}}}
],effects:[
  {choice:'training',target:'skills',amount:1,when:{choice:'training-kind',includes:'skill'}},
  {choice:'training',target:'proficiencies.tools',when:{choice:'training-kind',includes:'tool'}},
  {choice:'training',target:'weaponGroups',when:{choice:'training-kind',includes:'weapon-group'}}
]};
function caster(classId,ability='int'){
  return {id:classId,name:'Test '+classId,hitDie:'d8',saves:[],proficiencies:{},skillChoice:null,castingAbilities:[ability],archetypeLevels:[],features:[],casting:{mode:'leveled',tradition:'arcane',preparationRequired:true,progression:[{level:1,slots:[{level:1,max:2}],cantrips:0,knownSpells:2}],recovery:[],warnings:[]}};
}
function setup({upgrades=false,ancestry=false}={}){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
  const alpha=caster('alpha'),beta=caster('beta','wis');
  alpha.features=[{id:'test-feat',name:'Test feat',level:1,grantsFeat:1,choices:[],details:''}];
  const metadata={races:ancestry?[{id:'test-relic',name:'Test construct',speed:30,size:'medium',abilityBonuses:{},abilityChoices:[],proficiencies:['1 skill, tool, or weapon group of choice'],traits:[{id:'test-training',name:'Training',level:1,choices:[],details:''}]}]:[],classes:[alpha,beta],archetypes:[],automation:{sources:ancestry?{'test-training':training}:{}}};
  if(upgrades)metadata.spellProgressions=[{id:'spark-upgrades',name:spark.name,entryId:id('spells',spark),kind:'spell',levels:[1],automatic:[],options:[{id:'test-upgrade',name:'Test upgrade'}]}];
  const catalog=[{key:'spells',entries:[spark]},{key:'feats',entries:[grant]},{key:'items',entries:[dagger,sword]}];
  const rules=context.CharacterRules.create(metadata,catalog),State=context.CharacterState;
  const c=rules.enable(State.normalizeCharacter({level:2,abilities:{int:16,wis:14,cha:18,dex:14},restDice:{current:2,max:2}}));c.build.classId='alpha';
  return {context,State,rules,c,metadata,catalog};
}
function takeGrant(h){
  const group=h.rules.derive(h.c).choices.find(group=>group.kind==='feat');
  h.c.build.choices[group.id]=[id('feats',grant)];
  const source=h.rules.derive(h.c).featPlan.sources.find(source=>source.entryId===id('feats',grant));
  h.c.build.featChoices[source.id]={spell:[id('spells',spark)]};
  return source;
}

test('F01 manual sheets derive owned spell upgrades through addition, import and reload without enabling a build',()=>{
  const h=setup({upgrades:true}),manual=h.State.normalizeCharacter({name:'Manual sheet'});
  assert.equal(manual.build,undefined);
  assert.doesNotThrow(()=>h.rules.derive(manual));
  manual.spells.push({id:'manual-spark',entryId:id('spells',spark),name:spark.name,prepared:true});
  for(const c of [manual,h.State.importCharacter(h.State.exportCharacter(manual)),h.State.normalizeCharacter(plain(manual))]){
    const derived=h.rules.derive(c),group=derived.choices.find(group=>group.spellEntryId===id('spells',spark));
    assert.ok(group,'an owned manual spell exposes its upgrade choices');assert.equal(group.count,1);assert.equal(group.selected.length,0);
    assert.equal(c.build,undefined);assert.equal(derived.enabled,false);
  }
});

for(const grantFirst of [false,true])test('F05 independent spell routes survive '+(grantFirst?'grant then class':'class then grant')+' acquisition, spending and selective removal',()=>{
  const h=setup();
  const classRow={id:'class-spark',entryId:id('spells',spark),name:spark.name,classId:'alpha',prepared:true};
  if(!grantFirst)h.c.spells.push(classRow);
  const source=takeGrant(h);
  if(grantFirst){h.c=h.rules.reconcile(h.c);h.c.spells.push(classRow);}
  const saved=h.rules.reconcile(h.c),rows=saved.spells.filter(row=>row.entryId===id('spells',spark)),d=h.rules.derive(saved),Casting=h.context.CharacterCasting;
  assert.equal(rows.length,2,'class ownership and a feature grant have different row identities');
  const classSpell=rows.find(row=>row.id==='class-spark'),granted=rows.find(row=>row.featSource===source.id);
  assert.equal(classSpell.prepared,true);assert.equal(granted.prepared,true);assert.equal(Casting.spellAbility(d,classSpell),'int');assert.equal(Casting.spellAbility(d,granted),'cha');
  assert.deepEqual(plain(Casting.castOptions(saved,d,spark,classSpell).map(option=>option.poolId)),['class:alpha:slot:1']);
  assert.deepEqual(plain(Casting.castOptions(saved,d,spark,granted).map(option=>option.poolId)),['feat:rest','feat:manual']);
  assert.match(granted.notes,/printed alternative cost/);assert.equal(d.featPlan.spells.find(row=>row.id===granted.id).ruleCasting.manualAlternative,true);
  const spent=Casting.castSpell(saved,d,h.catalog,granted.id,'feat:rest').character;assert.equal(spent.restDice.current,saved.restDice.current-1);
  assert.equal(Casting.castSpell(saved,d,h.catalog,granted.id,'feat:manual').character.restDice.current,saved.restDice.current);
  assert.deepEqual(plain(h.rules.reconcile(saved).spells),plain(saved.spells),'repeated reconciliation preserves each source');
  const noClass=plain(saved);noClass.spells=noClass.spells.filter(row=>row.id!==classSpell.id);assert.ok(h.rules.reconcile(noClass).spells.some(row=>row.id===granted.id));
  const noGrant=plain(saved);noGrant.build.choices[source.groupId]=[];const removed=h.rules.reconcile(noGrant);assert.deepEqual(plain(removed.spells.map(row=>row.id)),['class-spark']);
});

test('F05 the same spell learned by two classes keeps each class ability, preparation and slots',()=>{
  const h=setup();h.c.build.classOrder=['alpha','beta'];h.c.spells=['alpha','beta'].map(classId=>({id:classId+'-spark',entryId:id('spells',spark),name:spark.name,classId,prepared:classId==='alpha'}));
  const saved=h.rules.reconcile(h.c),d=h.rules.derive(saved),Casting=h.context.CharacterCasting;
  assert.equal(saved.spells.length,2);assert.equal(Casting.spellAbility(d,saved.spells[0]),'int');assert.equal(Casting.spellAbility(d,saved.spells[1]),'wis');
  assert.deepEqual(plain(Casting.castOptions(saved,d,spark,saved.spells[0]).map(option=>option.poolId)),['class:alpha:slot:1']);assert.equal(Casting.castOptions(saved,d,spark,saved.spells[1]).length,0);
  saved.spells[1].prepared=true;assert.deepEqual(plain(Casting.castOptions(saved,h.rules.derive(saved),spark,saved.spells[1]).map(option=>option.poolId)),['class:beta:slot:1']);
});

test('F05 two independent feature grants keep different ability and cost routes when either is removed',()=>{
  const h=setup(),source=takeGrant(h),gift=plain(grant.automation);
  gift.choices[0].grantSpell={ability:'wis',resource:'free'};
  h.metadata.classes[0].features.push({id:'second-gift',name:'Second gift',level:1,choices:[],details:'',automation:gift});
  h.c.build.featChoices['second-gift']={spell:[id('spells',spark)]};
  const saved=h.rules.reconcile(h.c),rows=saved.spells.filter(row=>row.entryId===id('spells',spark)),d=h.rules.derive(saved),Casting=h.context.CharacterCasting;
  assert.equal(rows.length,2);assert.notEqual(rows[0].id,rows[1].id);
  const rest=rows.find(row=>row.featSource===source.id),free=rows.find(row=>row.featSource==='second-gift');
  assert.equal(Casting.spellAbility(d,rest),'cha');assert.equal(Casting.spellAbility(d,free),'wis');
  assert.deepEqual(plain(Casting.castOptions(saved,d,spark,rest).map(option=>option.poolId)),['feat:rest','feat:manual']);
  assert.deepEqual(plain(Casting.castOptions(saved,d,spark,free).map(option=>option.poolId)),['free']);
  const withoutFeat=plain(saved);withoutFeat.build.choices[source.groupId]=[];assert.deepEqual(plain(h.rules.reconcile(withoutFeat).spells.map(row=>row.id)),[free.id]);
  saved.build.featChoices['second-gift'].spell=[];assert.deepEqual(plain(h.rules.reconcile(saved).spells.map(row=>row.id)),[rest.id]);
});

for(const [label,weapons,groups,expected] of [['named dagger','Dagger',[],true],['weapon group','',['Test blades'],true],['untrained dagger','',[],false],['nonthrowable weapon','Test sword',[],false]])test('F06 throwing proficiency recognizes canonical Throw properties: '+label,()=>{
  const h=setup();h.c.proficiencies.weapons=weapons;h.c.build.weaponGroups=groups;
  const entry=label==='nonthrowable weapon'?sword:dagger;h.c.inventory=[{id:'test-weapon',entryId:id('items',entry),name:entry.name,quantity:1,equipped:true}];
  const d=h.rules.derive(h.c),facts=h.context.CharacterPrerequisites.context(h.c,d,h.catalog,h.c.level,d.abilities,h.metadata);
  assert.equal(d.attacks.some(attack=>attack.name==='Dagger (thrown)' && attack.trained),expected,'the prerequisite agrees with the equipment engine’s thrown route');
  const eligibility=h.context.CharacterPrerequisites.evaluate({details:{requirements:['proficiency with throwing weapons']}},facts);
  assert.equal(eligibility.eligible,expected);assert.equal(eligibility.unresolved.length,0);
});

for(const [kind,value] of [['skill','Arcana'],['tool','Test artisan tools'],['weapon-group','Test blades']])test('F08 a declared cross-type ancestry choice grants only its selected '+kind,()=>{
  const h=setup({ancestry:true});h.c.build.raceId='test-relic';h.c.build.raceSkills=['Nature'];
  let d=h.rules.derive(h.c);assert.equal(d.raceSkillCount,0,'cross-type prose must not add a separate compulsory skill');
  assert.deepEqual(plain(d.featPlan.specs['test-training'].missing),['Training kind']);
  h.c.build.featChoices['test-training']={'training-kind':[kind],training:[value]};d=h.rules.derive(h.c);
  assert.equal(d.featPlan.specs['test-training'].missing.length,0);assert.equal(d.skillRanks.Nature || 0,0,'the legacy ancestry skill selection grants no extra benefit');
  assert.equal(d.skillRanks.Arcana || 0,kind==='skill'?1:0);assert.equal(d.weaponGroups.includes('Test blades'),kind==='weapon-group');
  assert.equal(d.proficiencies.tools.includes('Test artisan tools'),kind==='tool');
  h.c.build.raceId='';d=h.rules.derive(h.c);assert.equal(d.skillRanks.Arcana || 0,0);assert.equal(d.weaponGroups.includes('Test blades'),false);assert.equal(d.proficiencies.tools.includes('Test artisan tools'),false);
});

for(const [kind,value] of [['skill','Arcana'],['tool','Test artisan tools'],['weapon-group','Test blades']])test('F08 builder source controls complete the ancestry '+kind+' alternative without another skill task',()=>{
  const h=setup({ancestry:true});h.c.build.raceId='test-relic';
  for(const name of ['entry-order','character-builder'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),h.context,{filename:name+'.js'});
  let html='',saved;
  const builder=h.context.CharacterBuilder.create({rules:h.rules,show:(_title,body)=>{html=body;},onFinish:c=>{saved=c;}});
  const stage=name=>builder.handleAction('builder-step',{dataset:{builderStep:name}});
  const task=()=>builder.handleAction('builder-task',{dataset:{taskId:'source:test-training'}});
  const choose=(key,value)=>builder.handleChange({dataset:{builderFeatChoice:'',featId:'test-training',choiceKey:key,choiceSlot:'0'},value});
  builder.start(h.c);stage('Features');task();
  assert.match(html,/<span>Training kind<\/span>/);assert.match(html,/data-choice-key="training-kind"/);
  for(const option of ['skill','tool','weapon-group'])assert.ok(html.includes('value="'+option+'"'));
  assert.doesNotMatch(html,/data-choice-key="training"/);assert.doesNotMatch(html,/data-task-id="race-skills"/);
  choose('training-kind',kind);
  assert.match(html,/<span>Training proficiency<\/span>/);
  assert.match(html,new RegExp('<'+(kind==='tool'?'input':'select')+'[^>]*data-choice-key="training"'));
  stage('Review');assert.match(html,/Training: finish Training proficiency/);assert.doesNotMatch(html,/choose 1 ancestry skill/);
  stage('Features');task();choose('training',value);stage('Review');
  assert.doesNotMatch(html,/Training: finish/);assert.doesNotMatch(html,/choose 1 ancestry skill/);
  builder.handleAction('builder-finish',{});assert.ok(saved);assert.equal(h.c.build.featChoices['test-training'],undefined,'the builder keeps the original isolated');
  const restored=h.State.importCharacter(h.State.exportCharacter(saved)),d=h.rules.derive(restored);
  assert.equal(d.featPlan.specs['test-training'].missing.length,0);assert.equal(d.raceSkillCount,0);assert.deepEqual(plain(restored.build.featChoices['test-training']),{'training-kind':[kind],training:[value]});
  assert.equal(d.skillRanks.Arcana || 0,kind==='skill'?1:0);assert.equal(d.weaponGroups.includes('Test blades'),kind==='weapon-group');assert.equal(d.proficiencies.tools.includes('Test artisan tools'),kind==='tool');
});
