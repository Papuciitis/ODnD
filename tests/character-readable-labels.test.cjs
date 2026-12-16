'use strict';

const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')();
const published=require('./helpers/compiled-assets.cjs').fixture().metadata;
const clone=value=>JSON.parse(JSON.stringify(value));
const visible=html=>html.replace(/<[^>]*>/g,' ').replace(/&(amp|quot|#39|lt|gt);/g,(_,key)=>({amp:'&',quot:'"','#39':"'",lt:'<',gt:'>'}[key])).replace(/\s+/g,' ');
function taskHeading(html) {
  const headings=Array.from(html.matchAll(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/g)).filter(([,attributes])=>/(?:^|\s)data-builder-task-heading(?:\s|=|$)/.test(attributes));
  assert.equal(headings.length,1,'the focused task has one identified heading');
  return visible(headings[0][2]).trim();
}

function setup(metadata,character={}) {
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-builder'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const rules=context.CharacterRules.create(metadata,catalog),c=rules.enable(context.CharacterState.normalizeCharacter(character));
  c.build.classId ||= metadata.classes[0]?.id || '';
  c.build.raceId ||= metadata.races[0]?.id || '';
  const h={context,rules,c,html:'',saved:null};
  h.ui=context.CharacterBuilder.create({rules,show:(_title,html)=>{h.html=html;},onFinish:saved=>{h.saved=saved;}});
  h.step=name=>h.ui.handleAction('builder-step',{dataset:{builderStep:name}});
  return h;
}

function local(groups) {
  return {classes:[{id:'owner',name:'Unregistered traveller',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],features:[{id:'trail',name:'Trail lessons',level:1,details:'Choose the printed lessons.',choices:groups}]}],races:[],archetypes:[]};
}

const choices=(id,label,extra={})=>({id,label,count:2,options:[{id:id+'-listen',name:'Listen',details:'Remember a route.'},{id:id+'-look',name:'Look',details:'Find a route.'}],...extra});

test('Dwarf trait navigation and review stay readable while selections save and reopen',()=>{
  const metadata=clone(published),dwarf=metadata.races.find(race=>race.name==='Dwarf'),fighter=metadata.classes.find(cls=>cls.name==='Fighter');
  const h=setup(metadata,{build:{classId:fighter.id,raceId:dwarf.id}}),group=h.rules.derive(h.c).choices.find(group=>group.featureName==='Dwarven traits');
  const fortitude=group.options.find(option=>option.name==='Dwarven fortitude');
  h.ui.start(h.c);h.step('Features');
  assert.match(visible(h.html),/Dwarven traits/);
  assert.doesNotMatch(visible(h.html),/minitrait_list/);
  h.ui.handleAction('builder-task',{dataset:{taskId:group.id}});
  h.ui.handleAction('builder-choose-option',{dataset:{choiceId:group.id,optionId:fortitude.id}});
  h.step('Review');
  assert.match(visible(h.html),/choose 2 for Dwarven traits/);
  assert.doesNotMatch(visible(h.html),/minitrait_list/);
  h.ui.handleAction('builder-finish',{});
  assert.deepEqual(Array.from(h.saved.build.choices[group.id]),[fortitude.id]);
  assert.equal(h.rules.derive(h.saved).hpMaximum,h.rules.derive(h.c).hpMaximum+1);
  h.ui.start(h.saved);h.step('Features');
  h.ui.handleAction('builder-task',{dataset:{taskId:group.id}});
  assert.match(visible(h.html),/Dwarven fortitude/);
  assert.doesNotMatch(visible(h.html),/minitrait_list/);
});

test('unfamiliar single schema-key lists use the feature title in navigation and invalid-choice warnings',()=>{
  const h=setup(local([choices('routes','route_picks')]));
  h.c.build.choices.routes=['routes-listen','routes-listen'];
  const d=h.rules.derive(h.c),warnings=d.warnings.join(' ');
  assert.match(warnings,/choose 2 for Trail lessons/);
  assert.match(warnings,/review unavailable or repeated selections for Trail lessons/);
  assert.doesNotMatch(warnings,/route_picks/);
  assert.equal(d.choices.find(group=>group.id==='routes').label,'route_picks','raw selectors remain references rather than player labels');
  h.ui.start(h.c);h.step('Features');
  assert.match(visible(h.html),/Trail lessons/);
  assert.doesNotMatch(visible(h.html),/route_picks|Trail lessons · Trail lessons/);
  h.step('Review');assert.doesNotMatch(visible(h.html),/route_picks/);
});

test('multiple meaningful list labels remain distinct within one feature',()=>{
  const h=setup(local([choices('costs','Costs'),choices('benefits','Benefits')]));
  h.ui.start(h.c);h.step('Features');
  assert.match(visible(h.html),/Trail lessons · Costs/);
  assert.match(visible(h.html),/Trail lessons · Benefits/);
  h.ui.handleAction('builder-task',{dataset:{taskId:'costs'}});
  assert.equal(taskHeading(h.html),'Trail lessons · Costs');
  h.ui.handleAction('builder-task',{dataset:{taskId:'benefits'}});
  assert.equal(taskHeading(h.html),'Trail lessons · Benefits');
  const warnings=h.rules.derive(h.c).warnings.join(' ');
  assert.match(warnings,/choose 2 for Costs/);assert.match(warnings,/choose 2 for Benefits/);
});

test('an explicit group display label stays literal in navigation and completion warnings',()=>{
  const h=setup(local([choices('routes','route_picks',{displayLabel:'Routes <chosen> & paths'})]));
  h.ui.start(h.c);h.step('Features');
  assert.match(h.html,/Routes &lt;chosen&gt; &amp; paths/);
  assert.match(visible(h.html),/Trail lessons · Routes <chosen> & paths/);
  const warnings=h.rules.derive(h.c).warnings.join(' ');
  assert.match(warnings,/choose 2 for Routes <chosen> & paths/);
  assert.doesNotMatch(warnings,/route_picks/);
  h.step('Review');
  assert.match(h.html,/Routes &lt;chosen&gt; &amp; paths/);
  assert.doesNotMatch(visible(h.html),/route_picks/);
});

test('a borrowed single schema-key list retains a readable title and its selected effect',()=>{
  const group=choices('foreign-routes','foreign_route_picks',{options:[{id:'foreign-listen',name:'Listen',details:'Remember a route.',effects:{hpFlat:2}}]});
  const core={groupId:group.id,parent:'Foreign teacher',featureId:'foreign-feature',featureName:'Foreign lessons',ownerId:'foreign-owner',ownerKind:'class',level:1,details:'Learn a route or benefit.',options:group.options};
  const metadata=local([]);
  metadata.classes[0].features=[{id:'borrower',name:'Borrow a lesson',level:1,details:'Choose a foreign lesson.',choices:[],automation:{
    choices:[{key:'lesson',label:'Lesson',type:'core-option',count:1,availability:'catalog',groups:[core]}],
    grants:[{from:'lesson',count:1,select:true}]
  }}];
  metadata.classes.push({id:'foreign-owner',name:'Foreign teacher',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],features:[{id:'foreign-feature',name:'Foreign lessons',level:1,details:'Choose a lesson.',choices:[group]}]});
  const h=setup(metadata);
  h.c.build.featChoices.borrower={lesson:['foreign-listen']};
  const derived=h.rules.derive(h.c),borrowed=derived.choices.find(item=>item.id===group.id);
  assert.equal(borrowed.borrowed,true);
  assert.equal(borrowed.label,'foreign_route_picks');
  assert.deepEqual(Array.from(borrowed.selected),['foreign-listen']);
  h.ui.start(h.c);h.step('Features');
  assert.match(visible(h.html),/Foreign lessons/);
  assert.doesNotMatch(visible(h.html),/foreign_route_picks/);
  h.step('Review');h.ui.handleAction('builder-finish',{});
  assert.equal(h.rules.derive(h.saved).hpMaximum,derived.hpMaximum);
  assert.deepEqual(Array.from(h.rules.derive(h.saved).choices.find(item=>item.id===group.id).selected),['foreign-listen']);
});

test('a feature display title reaches the focused task heading and its allowance explanation',()=>{
  const metadata=local([choices('routes','route_picks')]);
  metadata.classes[0].features[0].displayName='Wayfinding lessons';
  const h=setup(metadata);h.ui.start(h.c);h.step('Features');
  assert.equal(taskHeading(h.html),'Wayfinding lessons');
  assert.match(visible(h.html),/grants 2 choices for Wayfinding lessons/);
  assert.doesNotMatch(visible(h.html),/Trail lessons|route_picks|Wayfinding lessons · Wayfinding lessons/);
});

test('an explicit Choose features label is shown while the implicit default stays concise',()=>{
  const explicit=setup(local([choices('routes','route_picks',{displayLabel:'Choose features'})]));
  explicit.ui.start(explicit.c);explicit.step('Features');
  assert.match(visible(explicit.html),/Trail lessons · Choose features/);
  assert.equal(taskHeading(explicit.html),'Trail lessons · Choose features');
  assert.match(explicit.rules.derive(explicit.c).warnings.join(' '),/choose 2 for Choose features/);
  const implicit=setup(local([choices('routes','Choose features')]));
  implicit.ui.start(implicit.c);implicit.step('Features');
  assert.doesNotMatch(visible(implicit.html),/Trail lessons · Choose features/);
  assert.equal(taskHeading(implicit.html),'Trail lessons');
});

test('feat task headings keep the granting feature while navigation names the owner',()=>{
  const metadata=clone(published),human=metadata.races.find(race=>race.name==='Human'),fighter=metadata.classes.find(cls=>cls.name==='Fighter');
  const h=setup(metadata,{build:{classId:fighter.id,raceId:human.id}});
  h.ui.start(h.c);h.step('Feats');
  assert.match(visible(h.html),/Human: Bonus feat/);
  assert.equal(taskHeading(h.html),'Extra Feat');
  assert.notEqual(taskHeading(h.html),'Human: Bonus feat');
});

for(const fixture of [
  {label:'Routes',sibling:'Benefits',title:'Foreign lessons · Routes'},
  {label:'Upgrade list',title:'Foreign lessons · Upgrade list'},
  {label:'Choose features',title:'Foreign lessons'},
  {label:'route_picks',displayLabel:'Recorded routes',title:'Foreign lessons · Recorded routes'},
  {label:'',title:'Foreign lessons'}
])test('compiled borrowed descriptors recover the native '+JSON.stringify(fixture.label)+' label',()=>{
  const group=choices('foreign-routes',fixture.label,{...(fixture.displayLabel?{displayLabel:fixture.displayLabel}:{}),options:[{id:'foreign-listen',name:'Listen',details:'Remember a route.',effects:{hpFlat:2}}]});
  // character_selections.compile_groups intentionally emits no label field.
  const core={groupId:group.id,parent:'Foreign teacher',featureId:'foreign-feature',featureName:'Foreign lessons',ownerId:'foreign-owner',ownerKind:'class',level:1,details:'Learn a route or benefit.',options:group.options};
  const metadata=local([]);
  metadata.classes[0].features=[{id:'borrower',name:'Borrow a lesson',level:1,details:'Choose a foreign lesson.',choices:[],automation:{
    choices:[{key:'lesson',label:'Lesson',type:'core-option',count:1,availability:'catalog',groups:[core]}],
    grants:[{from:'lesson',count:1,select:true}]
  }}];
  const groups=[group,...(fixture.sibling?[choices('foreign-benefits',fixture.sibling)]:[])];
  metadata.classes.push({id:'foreign-owner',name:'Foreign teacher',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],features:[{id:'foreign-feature',name:'Foreign lessons',level:1,details:'Choose a lesson.',choices:groups}]});
  const h=setup(metadata);h.c.build.featChoices.borrower={lesson:['foreign-listen']};
  const d=h.rules.derive(h.c),borrowed=d.choices.find(item=>item.id===group.id);
  assert.equal(borrowed.label,fixture.label);
  assert.deepEqual(Array.from(borrowed.selected),['foreign-listen']);
  h.ui.start(h.c);h.step('Features');
  assert.ok(h.html.includes('<span>'+fixture.title+'</span>'),visible(h.html));
  assert.equal(taskHeading(h.html),fixture.title);
  assert.doesNotMatch(visible(h.html),/Foreign lessons · (?=Optional|Foreign lessons|Next unfinished)/);
  h.step('Review');h.ui.handleAction('builder-finish',{});
  assert.equal(h.rules.derive(h.saved).hpMaximum,d.hpMaximum);
  assert.deepEqual(Array.from(h.rules.derive(h.saved).choices.find(item=>item.id===group.id).selected),['foreign-listen']);
});
