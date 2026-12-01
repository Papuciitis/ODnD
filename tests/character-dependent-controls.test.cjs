'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const types={choice:'training-kind',types:{skill:'skill',weapon:'weapon-group',tool:'text',language:'text',instrument:'text'}};
function trainingRule(){return {choices:[
  {key:'training-kind',label:'Proficiency type',type:'select',count:1,options:['skill','weapon','tool','language','instrument'].map(id=>({id,name:id}))},
  {key:'training',label:'New proficiency',type:'text',count:1,typeByChoice:types}],effects:[
  {target:'skills',choice:'training',amount:1,when:{choice:'training-kind',includes:'skill'}},
  {target:'weaponGroups',choice:'training',amount:1,when:{choice:'training-kind',includes:'weapon'}},
  {target:'proficiencies.languages',choice:'training',amount:1,when:{choice:'training-kind',includes:'language'}},
  {target:'proficiencies.tools',choice:'training',amount:1,when:{any:[{choice:'training-kind',includes:'tool'},{choice:'training-kind',includes:'instrument'}]}}]};}
function setup(rule=trainingRule(),aliases={}){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-builder'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const entry={entryId:'fixture-dependent',name:'Unregistered decisions',group:'Fixtures',details:{requirements:'none',description:'Fixture'},automation:rule};
  const metadata={identities:{aliases},automation:{sources:{[entry.entryId]:rule}},races:[],classes:[{id:'class',name:'Fixture class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[{id:'gift',name:'Gift',level:1,details:'',choices:[],grantsFeat:1}]}],archetypes:[]};
  const item={entryId:'fixture-blade',name:'Fixture blade',group:'new-group',details:{type:'simple',damage:'1d4',maneuvers:[{'new-maneuver':'Perform the named maneuver.'}]}},catalog=[{key:'items',entries:[item]},{key:'feats',entries:[entry]}],State=context.CharacterState,engine=context.CharacterRules.create(metadata,catalog);
  const c=engine.enable(State.normalizeCharacter({level:1,proficiencies:{weapons:'all weapons'}}));c.build.classId='class';c.build.choices['gift:granted-feat']=[entry.entryId];
  const source=()=>engine.derive(c).featPlan.sources.find(source=>source.entryId===entry.entryId),decide=(key,value)=>{(c.build.featChoices[source().id] ||= {})[key]=Array.isArray(value)?value:[value];};
  return {context,metadata,catalog,entry,item,State,engine,c,source,decide};
}
function builder(h){const shown=[],ui=h.context.CharacterBuilder.create({rules:h.engine,show:(...args)=>shown.push(args),onFinish:saved=>{h.saved=saved;}});return {ui,html:()=>shown.at(-1)?.[1] || '',change:(key,value,slot=0)=>ui.handleChange({dataset:{builderFeatChoice:'',featId:h.source().id,choiceKey:key,choiceSlot:String(slot)},value})};}

test('one historical training field switches between skill, weapon and free text without replacing stored answers',()=>{
  const h=setup();h.decide('training-kind','skill');h.decide('training','Arcana');let d=h.engine.derive(h.c),spec=d.featPlan.specs[h.source().id];
  assert.equal(spec.fields.find(field=>field.key==='training').type,'select');assert.equal(d.skillRanks.Arcana,1);
  h.decide('training-kind','tool');d=h.engine.derive(h.c);assert.match(d.proficiencies.tools,/Arcana/);assert.equal(d.skillRanks.Arcana || 0,0);
  h.decide('training','Smith tools');h.decide('training-kind','weapon');d=h.engine.derive(h.c);spec=d.featPlan.specs[h.source().id];assert.deepEqual(plain(spec.values.training),[]);assert.deepEqual(plain(spec.inactive.training),['Smith tools']);assert.ok(!d.weaponGroups.includes('Smith tools'));
  h.decide('training','new-group');d=h.engine.derive(h.c);assert.ok(d.weaponGroups.includes('new-group'));h.decide('training-kind','skill');d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[h.source().id].values.training),[]);
  h.decide('training-kind','language');d=h.engine.derive(h.c);assert.match(d.proficiencies.languages,/new-group/);assert.deepEqual(plain(h.c.build.featChoices[h.source().id].training),['new-group']);
});

test('missing or invalid controlling choices hide the followup without erasing its answer',()=>{
  const h=setup();h.decide('training','Smith tools');const source=h.source();
  for(const mode of ['', 'unknown']){h.decide('training-kind',mode);const d=h.engine.derive(h.c);assert.ok(!d.featPlan.specs[source.id].fields.some(field=>field.key==='training'));assert.deepEqual(plain(h.c.build.featChoices[source.id].training),['Smith tools']);assert.doesNotMatch(d.proficiencies.tools,/Smith tools/);}
  h.decide('training-kind','tool');assert.deepEqual(plain(h.engine.derive(h.c).featPlan.specs[source.id].values.training),['Smith tools']);
});

test('a valid unmapped controller option cannot materialize an inherited object property as a field type',()=>{
  const rule=trainingRule();rule.choices[0].options.push({id:'toString',name:'Unmapped option'});
  const h=setup(rule);h.decide('training-kind','toString');h.decide('training','Smith tools');const source=h.source(),spec=h.engine.derive(h.c).featPlan.specs[source.id];
  assert.deepEqual(plain(spec.values['training-kind']),['toString']);assert.ok(!spec.fields.some(field=>field.key==='training'));assert.deepEqual(plain(h.c.build.featChoices[source.id].training),['Smith tools']);
});

test('includeChoices uses the union of active answers and invalidates a removed adaptation until restored',()=>{
  const h=setup({choices:[
    {key:'adaptations',label:'Adaptations',type:'ability',count:3,abilities:['str','dex','con','int','wis','cha']},
    {key:'other',label:'Other permission',type:'ability',count:1,optional:true,abilities:['str','dex','con','int','wis','cha']},
    {key:'active',label:'Active adaptation',type:'ability',count:1,includeChoices:['adaptations','other']}],effects:[{target:'abilities',choice:'active',amount:1}]});
  h.decide('adaptations',['str','dex','con']);h.decide('other','wis');h.decide('active','dex');let d=h.engine.derive(h.c),source=h.source();assert.equal(d.abilities.dex,11);assert.deepEqual(plain(d.featPlan.specs[source.id].fields.find(field=>field.key==='active').options.map(item=>item.id)),['str','dex','con','wis']);
  h.decide('adaptations',['str','int','con']);d=h.engine.derive(h.c);assert.equal(d.abilities.dex,10);assert.deepEqual(plain(d.featPlan.specs[source.id].inactive.active),['dex']);assert.deepEqual(plain(h.c.build.featChoices[source.id].active),['dex']);
  h.decide('other','invalid');h.decide('active','wis');d=h.engine.derive(h.c);assert.equal(d.abilities.wis,10,'inactive answers cannot permit an active adaptation');
  h.decide('adaptations',[]);d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].fields.find(field=>field.key==='active').options),[]);
  const saved=h.State.importCharacter(h.State.exportCharacter(h.c));saved.build.featChoices[source.id].adaptations=['wis','dex','con'];d=h.engine.derive(saved);assert.equal(d.abilities.wis,11);assert.deepEqual(plain(d.featPlan.specs[source.id].values.active),['wis']);
});

test('text followups enforce includeChoices membership as well as select controls',()=>{
  const h=setup({choices:[{key:'allowed',label:'Allowed names',type:'text',count:2},{key:'chosen',label:'Chosen name',type:'text',count:1,includeChoices:['allowed']}],effects:[{target:'proficiencies.tools',choice:'chosen',amount:1}]});
  h.decide('allowed',['Smith tools','Lute']);h.decide('chosen','Other tools');let d=h.engine.derive(h.c),source=h.source();assert.deepEqual(plain(d.featPlan.specs[source.id].values.chosen),[]);assert.doesNotMatch(d.proficiencies.tools,/Other tools/);
  h.decide('chosen','Lute');d=h.engine.derive(h.c);assert.match(d.proficiencies.tools,/Lute/);h.decide('allowed',[]);d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[source.id].values.chosen),[]);assert.deepEqual(plain(h.c.build.featChoices[source.id].chosen),['Lute']);
});

test('builder switches the same training key between input and select, restores raw text and keeps cancel isolated',()=>{
  const h=setup();h.decide('training-kind','tool');h.decide('training','Smith tools');const before=plain(h.c),b=builder(h);b.ui.start(h.c);b.ui.handleAction('builder-step',{dataset:{builderStep:'Feats'}});
  assert.match(b.html(),/<input[^>]*data-choice-key="training"[^>]*value="Smith tools"/);
  b.change('training-kind','weapon');assert.match(b.html(),/<select[^>]*data-choice-key="training"/);assert.doesNotMatch(b.html(),/<input[^>]*data-choice-key="training"/);
  b.change('training-kind','tool');assert.match(b.html(),/<input[^>]*data-choice-key="training"[^>]*value="Smith tools"/);b.ui.cancel();assert.deepEqual(plain(h.c),before);assert.equal(h.saved,undefined);
  b.ui.start(h.c);b.ui.handleAction('builder-step',{dataset:{builderStep:'Feats'}});b.change('training-kind','weapon');b.ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});b.ui.handleAction('builder-finish',{});
  const source=h.source();assert.deepEqual(plain(h.saved.build.featChoices[source.id].training),['Smith tools']);assert.deepEqual(plain(h.engine.derive(h.saved).featPlan.specs[source.id].values.training),[]);
  h.saved=h.State.importCharacter(h.State.exportCharacter(h.saved));h.saved.build.featChoices[source.id]['training-kind']=['tool'];assert.deepEqual(plain(h.engine.derive(h.saved).featPlan.specs[source.id].values.training),['Smith tools']);
});

test('dynamic training answers remain literal across mode changes, identity aliases and backups',()=>{
  const h=setup(trainingRule(),{'old-group':'new-group'});h.decide('training-kind','tool');h.decide('training','old-group');const source=h.source();
  let saved=h.engine.reconcile(h.c);assert.deepEqual(plain(saved.build.featChoices[source.id].training),['old-group']);
  saved.build.featChoices[source.id]['training-kind']=['weapon'];saved=h.engine.reconcile(saved);assert.deepEqual(plain(saved.build.featChoices[source.id].training),['old-group']);assert.deepEqual(plain(h.engine.derive(saved).featPlan.specs[source.id].values.training),[]);
  saved=h.State.importCharacter(h.State.exportCharacter(saved));saved.build.featChoices[source.id]['training-kind']=['instrument'];assert.deepEqual(plain(h.engine.derive(saved).featPlan.specs[source.id].values.training),['old-group']);
  saved.build.choices['gift:granted-feat']=[];saved=h.engine.reconcile(saved);assert.deepEqual(plain(saved.build.featChoices[source.id].training),['old-group']);saved.build.choices['gift:granted-feat']=[h.entry.entryId];saved=h.engine.reconcile(saved);assert.match(h.engine.derive(saved).proficiencies.tools,/old-group/);
});

for(const kind of ['weapon-group','maneuver'])test(kind+' answers remain literal when an identity alias collides with an offered option',()=>{
  const alias=kind==='weapon-group'?'old-group':'old-maneuver',canonical=kind==='weapon-group'?'new-group':'new-maneuver',h=setup({choices:[{key:'literal',label:'Literal value',type:kind,count:1}]},{[alias]:canonical});
  h.decide('literal',alias);const source=h.source(),d=h.engine.derive(h.c);assert.ok(d.featPlan.specs[source.id].fields[0].options.some(option=>option.id===canonical));
  const saved=h.engine.reconcile(h.c);assert.deepEqual(plain(saved.build.featChoices[source.id].literal),[alias]);assert.deepEqual(plain(h.engine.derive(saved).featPlan.specs[source.id].values.literal),[]);
});
