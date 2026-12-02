'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),published=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
function context(){const ctx=vm.createContext({crypto:require('node:crypto').webcrypto});for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-training','character-selections','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),ctx);return ctx;}

test('published Cleric Vigilance records its agreed Sign separately from its borrowable blessing',()=>{
  const ctx=context(),metadata=JSON.parse(JSON.stringify(published)),rules=ctx.CharacterRules.create(metadata,catalog),c=rules.enable(ctx.CharacterState.normalizeCharacter({level:1,abilities:{wis:18}}));
  c.build.classId=metadata.classes.find(row=>row.name==='Cleric').id;c.build.raceId=metadata.races.find(row=>row.name==='Human').id;
  const before=rules.derive(c),group=before.choices.find(row=>row.options.some(option=>option.name==='Oath of vigilance')),option=group.options.find(row=>row.name==='Oath of vigilance');
  assert.ok(metadata.automation.sources[option.id].facets.blessing);c.build.choices[group.id]=[option.id];
  c.abilities.wis=24;
  let d=rules.derive(c);assert.equal(d.restMaximum,before.restMaximum);
  const source=d.featPlan.sources.find(row=>row.optionId===option.id),key='agreed-rest-dice',spec=d.featPlan.specs[source.id];
  assert.ok(spec.fields.some(row=>row.key===key && row.type==='text' && row.optional));
  assert.ok(spec.notes.some(note=>/fraction.*Table adjustments/.test(note)));
  assert.ok(!spec.notes.some(note=>/30 feet/.test(note)));
  c.build.featChoices[source.id]={[key]:['Table agrees on 2']};
  const restored=ctx.CharacterState.importCharacter(ctx.CharacterState.exportCharacter(c));
  d=rules.derive(restored);assert.deepEqual(Array.from(d.featPlan.specs[source.id].values[key]),['Table agrees on 2']);
  assert.equal(d.restMaximum,before.restMaximum);
  restored.build.health.restAdjustment=2;assert.equal(rules.derive(restored).restMaximum,before.restMaximum+2);
  restored.build.choices[group.id]=[];restored.build.health.restAdjustment=0;
  d=rules.derive(restored);assert.equal(d.restMaximum,before.restMaximum);assert.equal(d.featPlan.specs[source.id],undefined);
});

test('unregistered facet metadata preserves direct effects and leaves prose and blessing mechanics inactive',()=>{
  const ctx=context(),option={id:'local-origin',name:'Unregistered origin',details:'Your rest dice maximum is increased by 1.',effects:{hpFlat:4}};
  const metadata={races:[],classes:[{id:'local-class',name:'Unregistered class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[{id:'origin-feature',name:'Origin',level:1,details:'Choose one origin.',choices:[{id:'origin-list',label:'Origin',count:1,options:[option]}]}]}],archetypes:[]};
  metadata.automation={sources:{'local-origin':{facets:{blessing:{effects:[{add:{hpFlat:20}}]}}}}};
  const rules=ctx.CharacterRules.create(metadata,[]),c=rules.enable(ctx.CharacterState.normalizeCharacter({level:1}));c.build.classId='local-class';const before=rules.derive(c);c.build.choices['origin-list']=[option.id];
  const d=rules.derive(c);assert.equal(d.hpMaximum,before.hpMaximum+4);assert.equal(d.restMaximum,before.restMaximum);assert.equal(ctx.CharacterAutomation.ruleFor(option,{metadata,catalog:[]}),null);assert.ok(ctx.CharacterAutomation.facetFor(option,'blessing',{metadata,catalog:[]}));
});
