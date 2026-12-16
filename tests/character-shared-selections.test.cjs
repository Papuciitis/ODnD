'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
function setup(choice={},rules={}){
 const context=vm.createContext();
 for(const name of ['character-selections','character-automation','character-feats']){const file=path.join(root,'web',name+'.js');if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),context);}
 const group={groupId:'core-list',featureId:'core-feature',featureName:'Techniques',parent:'Unregistered owner',ownerId:'owner',ownerKind:'archetype',level:4,options:[
  {id:'ordinary',name:'Ordinary technique'},{id:'extra',name:'Additional technique'},
  {id:'repeat',name:'Repeatable technique',repeatLimit:2},{id:'advanced',name:'Advanced technique',requires:['ordinary']},
  {id:'feat-grant',name:'Ancestor gift',grantsFeat:1}]};
 const definition={repeatLimit:1,abilityIncrease:false,choices:[{key:'selection',label:'Additional technique',type:'core-option',count:1,groups:[group],availability:'owned',excludeOwned:true,...choice}],grants:[{from:'selection',count:1,select:true}],...rules};
 const source={id:'granting-source',name:'Unregistered grant',parent:'Feat',entryId:'granting-entry',automation:definition};
 const c={level:3,build:{featChoices:{}},conditions:[],spells:[],features:[],combat:{spellAbility:'wis'}};
 const ctx={c,d:{abilities:{wis:16,str:10},skillRanks:{},features:[],choices:[{...group,id:'core-list',baseCount:1,count:1,selectedSlots:['ordinary'],selected:['ordinary']}],classProgressions:[]},metadata:{automation:{sources:{}}},catalog:[],spells:[],ownedSources:[source],selectedSources:[]};
 const spec=()=>context.CharacterFeats.specification(source,ctx),project=()=>context.CharacterAutomation.project(source,spec(),ctx,{sources:()=>ctx.ownedSources});
 const decide=values=>{c.build.featChoices[source.id]={...c.build.featChoices[source.id],...values};};
 return {context,c,ctx,source,group,definition,spec,project,decide};
}
function engineSetup(choice={},rules={}){
 const h=setup({availability:'catalog',...choice},rules),context=vm.createContext({crypto:require('node:crypto').webcrypto});
 for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-selections','character-automation','character-feats','character-rules','character-builder']){const file=path.join(root,'web',name+'.js');if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),context);}
 const metadata={classes:[{id:'class',name:'Unregistered class',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],features:[{id:'feat-feature',name:'Gift',level:1,details:'',choices:[],grantsFeat:1}]}],archetypes:[],races:[]};
 const entry={entryId:'granting-entry',name:'Unregistered grant',group:'Fixtures',details:{requirements:'None',description:'Fixture'},automation:h.definition},catalog=[{key:'feats',entries:[entry]},{key:'items',entries:[]},{key:'spells',entries:[]}];
 const engine=context.CharacterRules.create(metadata,catalog),c=engine.enable(context.CharacterState.normalizeCharacter({level:3}));c.build.classId='class';c.build.choices['feat-feature:granted-feat']=['granting-entry'];
 const source=()=>engine.derive(c).featPlan.sources.find(source=>source.entryId==='granting-entry'),decide=values=>{c.build.featChoices[source().id]={...c.build.featChoices[source().id],...values};};
 return {...h,context,metadata,catalog,engine,c,entry,source,decide};
}

test('owned core queries exclude ordinary picks and retain a saved reserved nonrepeat selection',()=>{
 const h=setup();let field=h.spec().fields[0];assert.deepEqual(plain(field.options.map(option=>option.id)),['extra','repeat','advanced']);
 h.decide({selection:['extra']});h.ctx.d.choices[0].selectedSlots=['extra','ordinary'];h.ctx.d.choices[0].selected=['extra','ordinary'];
 assert.deepEqual(plain(h.spec().values.selection),['extra']);
 h.ctx.d.choices=[];assert.deepEqual(plain(h.spec().values.selection),[]);assert.deepEqual(plain(h.spec().inactive.selection),['extra']);
 assert.deepEqual(h.c.build.featChoices[h.source.id].selection,['extra']);
});

test('catalog core queries emit a constrained exact selection for an otherwise unowned group',()=>{
 const h=setup({availability:'catalog'});h.ctx.d.choices=[];h.decide({selection:['extra']});
 const grant=h.project().grants[0];assert.ok(grant);assert.equal(grant.groupId,'core-list');assert.equal(grant.count,1);assert.deepEqual(plain(grant.allowed),['extra']);assert.equal(grant.autoSelect,'extra');assert.equal(grant.choiceKey,'selection');assert.equal(grant.choiceSlot,0);assert.equal(grant.coreGroup.featureId,'core-feature');
 assert.equal(h.spec().fields[0].type,'select');
});

test('a borrowed list cannot authorize an owned-only query after the real owner is removed',()=>{
 const h=setup();h.decide({selection:['extra']});h.ctx.d.choices[0].borrowed=true;
 assert.deepEqual(plain(h.spec().values.selection),[]);assert.deepEqual(plain(h.spec().inactive.selection),['extra']);
 h.definition.choices[0].availability='catalog';assert.deepEqual(plain(h.spec().values.selection),['extra']);
});

test('a filtered follow-up ignores a stale excluded pick and grants an allowed native effect', () => {
 const h=engineSetup({availability:'owned',excludedOptionIds:['extra']});
 h.group.options.find(option=>option.id==='extra').effects={hpFlat:5};
 h.group.options.find(option=>option.id==='repeat').effects={hpFlat:7};
 h.metadata.classes[0].features.push({id:'core-feature',name:'Techniques',level:1,details:'',choices:[{
  id:'core-list',label:'Techniques',count:1,options:h.group.options
 }]});
 h.c.build.choices['core-list']=['ordinary'];
 const before=h.engine.derive(h.c).hpMaximum,sourceId=h.source().id;
 h.decide({selection:['extra']});
 const excluded=h.engine.derive(h.c),spec=excluded.featPlan.specs[sourceId];
 assert.ok(!spec.fields[0].options.some(option=>option.id==='extra'));
 assert.deepEqual(plain(spec.inactive.selection),['extra']);
 assert.deepEqual(plain(h.c.build.featChoices[sourceId].selection),['extra']);
 assert.deepEqual(plain(excluded.choices.find(group=>group.id==='core-list').selected),['ordinary']);
 assert.equal(excluded.hpMaximum,before);

 h.decide({selection:['repeat']});
 const granted=h.engine.derive(h.c);
 assert.deepEqual(plain(granted.choices.find(group=>group.id==='core-list').selected),['ordinary','repeat']);
 assert.equal(granted.hpMaximum,before+7);

 h.decide({selection:[]});
 h.c.build.choices['core-list']=['extra'];
 const native=h.engine.derive(h.c),nativeGroup=native.choices.find(group=>group.id==='core-list');
 assert.ok(nativeGroup.options.some(option=>option.id==='extra'));
 assert.deepEqual(plain(nativeGroup.selected),['extra']);
 assert.equal(native.hpMaximum,before+5);
});

test('a catalog query preserves a borrowed nested list’s group gate', () => {
 const h=engineSetup();
 h.group.requiresChoice={groupId:'local-path',optionId:'opening',onlyChoice:true};
 h.group.options[1].effects={hpFlat:5};
 const pathChoice={id:'local-path',label:'Local path',count:2,options:[
  {id:'opening',name:'Open the path'},{id:'closed',name:'Take a different path'}]};
 h.metadata.classes[0].features.push({id:'available-path',name:'Pick a path',level:1,choices:[pathChoice]});
 const spec=()=>h.engine.derive(h.c).featPlan.specs[h.source().id];
 assert.deepEqual(plain(spec().fields[0].options),[]);
 h.c.build.choices['local-path']=['opening'];
 assert.ok(spec().fields[0].options.some(option=>option.id==='extra'));
 h.decide({selection:['extra']});
 const withGate=h.engine.derive(h.c);
 assert.deepEqual(plain(withGate.choices.find(group=>group.id==='core-list').selected),['extra']);
 h.c.build.choices['local-path'].push('closed');
 const inactive=h.engine.derive(h.c);
 assert.ok(!inactive.choices.some(group=>group.id==='core-list'));
 assert.equal(inactive.hpMaximum,withGate.hpMaximum-5);
 assert.deepEqual(plain(spec().inactive.selection),['extra']);
 h.c.build.choices['local-path']=['opening'];
 const restored=h.engine.derive(h.c);
 assert.deepEqual(plain(restored.choices.find(group=>group.id==='core-list').selected),['extra']);
 assert.equal(restored.hpMaximum,withGate.hpMaximum);
});

test('core selection prerequisites use the native group rather than the follow-up field',()=>{
 const h=setup();h.decide({selection:['advanced']});assert.deepEqual(plain(h.spec().values.selection),['advanced']);assert.equal(h.project().grants[0].autoSelect,'advanced');
 h.ctx.d.choices[0].selectedSlots=['extra'];h.ctx.d.choices[0].selected=['extra'];
 assert.deepEqual(plain(h.spec().values.selection),[]);assert.deepEqual(plain(h.spec().inactive.selection),['advanced']);assert.equal(h.project().grants.length,0);
});

test('core query repeats respect the shared native cap and grants retain their exact answer slot',()=>{
 const h=setup({count:2});h.decide({selection:['repeat','repeat']});
 assert.deepEqual(plain(h.project().grants.map(grant=>grant.choiceSlot)),[0,1]);
 h.ctx.d.choices[0].selectedSlots=['repeat'];h.ctx.d.choices[0].selected=['repeat'];
 assert.deepEqual(plain(h.spec().values.selection),['repeat']);assert.deepEqual(plain(h.spec().inactive.selection),['repeat']);
});

test('feat-granting options require explicit permission on a core query',()=>{
 const h=setup();assert.ok(!h.spec().fields[0].options.some(option=>option.id==='feat-grant'));
 h.definition.choices[0].allowFeatGrants=true;assert.ok(h.spec().fields[0].options.some(option=>option.id==='feat-grant'));
});

test('default core queries exclude indirect native and declared feat grants',()=>{
 const h=setup();h.group.options.push({id:'indirect',name:'Indirect feat',choiceGrants:[{groupId:'intermediate-list',count:1}]},{id:'declared',name:'Declared feat',automation:{featGrants:[{key:'bonus',count:1}]}});
 h.ctx.d.choices.push({id:'intermediate-list',options:[{id:'inner',choiceGrants:[{groupId:'bonus-feat-list',count:1}]}]},{id:'bonus-feat-list',kind:'feat',options:[]});
 assert.ok(!h.spec().fields[0].options.some(option=>['indirect','declared'].includes(option.id)));
 h.definition.choices[0].allowFeatGrants=true;assert.ok(h.spec().fields[0].options.some(option=>option.id==='indirect'));assert.ok(h.spec().fields[0].options.some(option=>option.id==='declared'));
});

test('facet-only declarations leave native mechanics active and project only the requested facet',()=>{
 const h=setup({project:'blessing',projectWhen:{not:{conditionTerms:['broken','oath']}}},{grants:[]});
 const blessing={effects:[{add:{abilities:{str:2}}}],contextRules:[{label:'Illusion check',match:{field:'roll.tags',equals:'illusion'},effects:{advantage:true}}],notes:['Only the blessing.']};
 h.group.options[1].automation={effects:[{add:{skills:{Insight:2}}}],facets:{blessing}};
 assert.equal(h.context.CharacterAutomation.hasMechanics({facets:{blessing}}),false);
 h.decide({selection:['extra']});let projection=h.project();assert.deepEqual(plain(projection.effect),{abilities:{str:2}});assert.equal(projection.contextRules.length,1);assert.equal(projection.contextRules[0].source,h.source.id);assert.ok(h.spec().notes.includes('Only the blessing.'));
 h.c.conditions=['Broken oath'];projection=h.project();assert.deepEqual(plain(projection.effect),{});assert.equal(projection.contextRules.length,0);assert.deepEqual(plain(h.spec().values.selection),['extra']);
});

test('selected facets use the declared amount from the live ability modifier',()=>{
 const h=setup({project:'blessing'},{grants:[]});h.group.options[1].automation={facets:{blessing:{effects:[{target:'weaponDamage',amountFrom:{ability:'wis',basis:'modifier'}}]}}};h.decide({selection:['extra']});
 assert.equal(h.project().effect.weaponDamage,3);h.ctx.d.abilities.wis=8;assert.equal(h.project().effect.weaponDamage,-1);
 h.group.options[1].automation.facets.blessing.effects[0].amountFrom.ability='str';h.ctx.d.abilities.str=18;assert.equal(h.project().effect.weaponDamage,4);
});

test('ability-modifier amounts use current scores when acquisition scores are scoped for prerequisites',()=>{
 const h=setup({project:'blessing'},{grants:[]});h.group.options[1].automation={facets:{blessing:{effects:[{target:'weaponDamage',amountFrom:{ability:'wis',basis:'modifier'}}]}}};h.decide({selection:['extra']});h.ctx.d.abilities.wis=8;h.ctx.d.currentAbilities={wis:18};assert.equal(h.project().effect.weaponDamage,4);
});

test('core group prerequisite edges reject a feat that would grant its own ancestry feat source',()=>{
 const h=setup();const sources=[{id:'descendant-feat',groupId:'descendant-feat-list'}],groups=[{id:'descendant-feat-list',requiresChoice:{groupId:'lineage-list',optionId:'descendant'}}],grant={source:'descendant-feat',groupId:'lineage-list',autoSelect:'descendant'};
 const result=h.context.CharacterAutomation.safeGrants([], [grant],sources,groups);assert.equal(result.grants.length,0);assert.equal(result.warnings.length,1);
 assert.equal(h.context.CharacterAutomation.safeGrants([], [{...grant,source:'ordinary-feat'}],[{id:'ordinary-feat',groupId:'class-feat-list'}],groups).grants.length,1);
});

test('a catalog selection materializes only its original list and revokes its native effects with the source',()=>{
 const h=engineSetup();h.group.options[1].effects={hpFlat:5};const before=h.engine.derive(h.c).hpMaximum;h.decide({selection:['extra']});
 let d=h.engine.derive(h.c),group=d.choices.find(group=>group.id==='core-list');assert.ok(group);assert.equal(group.baseCount,0);assert.equal(group.count,1);assert.deepEqual(plain(group.selected),['extra']);assert.equal(d.hpMaximum,before+5);
 const saved=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(h.engine.reconcile(h.c)));assert.deepEqual(plain(h.engine.derive(saved).choices.find(group=>group.id==='core-list').selected),['extra']);
 h.c.build.choices['feat-feature:granted-feat']=[];d=h.engine.derive(h.c);assert.ok(!d.choices.some(group=>group.id==='core-list'));assert.equal(d.hpMaximum,before);
 h.c.build.choices['feat-feature:granted-feat']=['granting-entry'];assert.deepEqual(plain(h.engine.derive(h.c).choices.find(group=>group.id==='core-list').selected),['extra']);
});

test('removing the second auto-selection clears its own answer without deleting the first',()=>{
 const h=engineSetup({count:2});h.decide({selection:['extra','ordinary']});let saved;const ui=h.context.CharacterBuilder.create({rules:h.engine,show:()=>{},onFinish:c=>{saved=c;}});ui.start(h.c);
 ui.handleAction('builder-remove-choice',{dataset:{choiceId:'core-list',choiceSlot:'1'}});ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});ui.handleAction('builder-finish',{});
 assert.ok(saved);assert.deepEqual(plain(saved.build.featChoices[h.source().id].selection),['extra','']);assert.deepEqual(plain(h.engine.derive(saved).choices.find(group=>group.id==='core-list').selected),['extra']);
});

test('a facet-only option record does not disable the native core option effect',()=>{
 const h=engineSetup();h.group.options[1].effects={hpFlat:5};h.group.options[1].automation={facets:{blessing:{effects:[{add:{hpFlat:99}}]}}};
 const before=h.engine.derive(h.c).hpMaximum;h.decide({selection:['extra']});assert.equal(h.engine.derive(h.c).hpMaximum,before+5);
});

test('a lineage-granted feat cannot turn its granting lineage into a self-supporting bonus',()=>{
 const h=engineSetup({allowFeatGrants:true});h.metadata.classes[0].features.push({id:'core-feature',name:'Techniques',level:1,details:'',choices:[{id:'core-list',label:'Lineage',count:1,options:h.group.options}]});
 h.c.build.choices['feat-feature:granted-feat']=[];h.c.build.choices['core-list']=['feat-grant'];h.c.build.choices['core-list:feat:feat-grant']=['granting-entry'];h.decide({selection:['feat-grant']});
 let d=h.engine.derive(h.c);assert.equal(d.featPlan.grants.length,0);assert.equal(d.choices.find(group=>group.id==='core-list').count,1);assert.ok(d.warnings.some(warning=>/Circular upgrade grants/.test(warning)));
 h.c.build.choices['core-list']=[];d=h.engine.derive(h.c);assert.ok(!d.featPlan.sources.some(source=>source.entryId==='granting-entry'));assert.equal(d.choices.find(group=>group.id==='core-list').selected.length,0);
});

test('a borrowed native option opens only its referenced downstream list and revokes its saved effect',()=>{
 const h=engineSetup();h.group.options[1].choiceGrants=[{groupId:'downstream-list',count:1}];h.metadata.classes.push({id:'foreign-class',name:'Foreign class',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],features:[{id:'foreign-feature',name:'Foreign techniques',level:6,details:'',choices:[{id:'downstream-list',label:'Foreign list',count:3,options:[{id:'downstream-option',name:'Foreign option',effects:{hpFlat:7}}]}]},{id:'foreign-unrelated',name:'Unrelated gift',level:1,details:'',effects:{hpFlat:99},choices:[]}]});
 const before=h.engine.derive(h.c).hpMaximum;h.decide({selection:['extra']});h.c.build.choices['downstream-list']=['downstream-option'];let d=h.engine.derive(h.c),group=d.choices.find(group=>group.id==='downstream-list');
 assert.ok(group);assert.equal(group.count,1);assert.deepEqual(plain(group.selected),['downstream-option']);assert.equal(d.hpMaximum,before+7);assert.ok(!d.features.some(feature=>feature.id==='foreign-unrelated'));
 h.c.build.choices['feat-feature:granted-feat']=[];d=h.engine.derive(h.c);assert.ok(!d.choices.some(group=>['core-list','downstream-list'].includes(group.id)));assert.equal(d.hpMaximum,before);assert.equal(h.c.build.choices['downstream-list'][0],'downstream-option');
 h.c.build.choices['feat-feature:granted-feat']=['granting-entry'];assert.equal(h.engine.derive(h.c).hpMaximum,before+7);
});

test('a borrowed route retains its downstream pick when its auto-choice has a raw slot', () => {
 const h=engineSetup();
 h.group.options[1].choiceGrants=[{groupId:'followup',count:1}];
 h.metadata.classes.push({id:'foreign',name:'Keeper',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],
  features:[{id:'foreign-feature',name:'Foreign training',level:5,details:'',choices:[{
   id:'followup',label:'Follow-up',count:1,options:[{id:'grant-effect',name:'Finish training',effects:{hpFlat:5}}]
  }]}]});
 const baseline=h.engine.derive(h.c).hpMaximum;
 h.decide({selection:['extra']});
 h.c.build.choices.followup=['grant-effect'];
 const saved=h.engine.reconcile(h.c);
 const check=()=>{
  const d=h.engine.derive(saved),group=d.choices.find(group=>group.id==='followup');
  assert.deepEqual(plain(group.selected),['grant-effect']);
  assert.equal(group.slotOrigins[0].source,h.source().id);
  assert.equal(d.hpMaximum,baseline+5);
 };
 check();
 saved.build.choices['core-list']=['extra'];
 check();
});

test('a borrowed paired list needs an actual selection on both sides', () => {
 const h=engineSetup({count:2});
 h.metadata.classes.push({id:'foreign',name:'Keeper',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],
  features:[{id:'pact',name:'Covenant',level:2,details:'Choose one of each.',choices:[
   {id:'pledges',label:'Pledges',pairedSet:'pact',count:1,options:[{id:'pledge',name:'Pledge',effects:{speed:-5}}]},
   {id:'gifts',label:'Gifts',pairedSet:'pact',count:1,options:[{id:'gift',name:'Gift',effects:{hpFlat:5}}]}
  ]}]});
 h.group.options[0].choiceGrants=[{groupId:'pledges',count:1}];
 h.group.options[1].choiceGrants=[{groupId:'gifts',count:1}];
 const base=h.engine.derive(h.c);
 h.decide({selection:['extra']});
 h.c.build.choices.gifts=['gift'];
 const partial=h.engine.derive(h.c);
 assert.equal(partial.choices.find(group=>group.id==='pledges').count,0);
 assert.equal(partial.hpMaximum,base.hpMaximum);
 h.decide({selection:['extra','ordinary']});
 h.c.build.choices.pledges=['pledge'];
 const complete=h.engine.derive(h.c);
 assert.equal(complete.hpMaximum,base.hpMaximum+5);
 assert.equal(complete.speed,base.speed-5);
});

test('withdrawn route picks stay dormant beside a constrained borrowed pick', () => {
 const h=engineSetup();
 h.metadata.classes[0].features.push({id:'core-feature',name:'Techniques',level:1,details:'',choices:[
  {id:'core-list',label:'Techniques',count:1,options:h.group.options}]});
 for(const [id,level] of [['first',2],['second',3]]){
  h.metadata.classes[0].features.push({id:id+'-feature',name:id+' route',level,choices:[{
   id:id+'-route',label:'Route',count:1,options:[{id:id+'-option',name:'Add a technique',choiceGrants:[{groupId:'core-list',count:1}]}]
  }]});
  h.c.build.choices[id+'-route']=[id+'-option'];
 }
 h.decide({selection:['extra']});
 h.c.build.choices['core-list']=['ordinary','repeat','advanced'];
 const saved=h.engine.reconcile(h.c);
 saved.build.choices['first-route']=[];
 const group=()=>h.engine.derive(saved).choices.find(item=>item.id==='core-list');
 assert.deepEqual(plain(group().selected),['ordinary','advanced','extra']);
 assert.equal(group().slotOrigins[1].level,3);
 saved.build.choices['first-route']=['first-option'];
 assert.deepEqual(plain(group().selected),['ordinary','repeat','advanced','extra']);
});

test('a constrained bonus may move an ordinary pick without moving a route pick', () => {
 const h=engineSetup();
 h.entry.automation.choices=[];
 h.entry.automation.grants=[{groupId:'core-list',count:1,allowed:['repeat']}];
 h.metadata.classes[0].features.push({id:'core-feature',name:'Techniques',level:1,details:'',choices:[
  {id:'core-list',label:'Techniques',count:1,options:h.group.options}]},
 {id:'route-feature',name:'Route',level:2,choices:[{
  id:'route',label:'Route',count:1,options:[{id:'add',name:'Add a technique',choiceGrants:[{groupId:'core-list',count:1}]}]
 }]});
 h.c.build.choices.route=['add'];
 h.c.build.choices['core-list']=['ordinary','repeat'];
 const saved=h.engine.reconcile(h.c);
 const group=()=>h.engine.derive(saved).choices.find(item=>item.id==='core-list');
 assert.equal(h.engine.placeChoice(group(),'extra'),null);
 h.entry.automation.grants[0].allowed=['ordinary'];
 assert.deepEqual(plain(h.engine.placeChoice(group(),'extra')),['extra','repeat','ordinary']);
});

test('a renamed inline allowance reaches the native list and the same borrowed follow-up',()=>{
 const interpreters=['.venv/Scripts/python.exe','.venv/bin/python'].map(file=>path.join(root,file));
 const python=process.env.VARA_TEST_PYTHON || interpreters.find(file=>fs.existsSync(file)) || 'python3';
 const script=`
import json
from odnd.character.character_automation import apply, attach
from odnd.sources.feat_source import normalize as normalize_feat

foreign = ["classes", "Base class", "Renamed host"]
source = {"feature": "Renamed entry", "group": "Preparations"}
target = {"feature": "Renamed follow-up", "group": "Finishing choices"}
borrow = {"name": "Borrowing feat", "source": "fixture", "group": "Fixtures", "details": {
    "requirements": "None", "description": "Fixture",
    "choices": [{"key": "pick", "label": "Pick", "type": "core-option",
        "availability": "catalog", "query": [{"entry": foreign, **source}]}],
    "grants": [{"from": "pick", "select": True}]}}
host = {"name": foreign[2], "group": foreign[1], "source": "fixture", "details": {
    "automation_rules": [{**source, "option": "Retitled option", "mechanics": {
        "baseGrants": [{"target": target, "count": 2}]}}]}}
sections = [{"key": "feats", "entries": [borrow]}, {"key": "classes", "entries": [host]}]
metadata = {"classes": [{"id": "borrower", "name": "Borrowing class", "hitDie": "d8",
    "saves": [], "proficiencies": {}, "archetypeLevels": [], "features": [
        {"id": "gift", "name": "Gift", "level": 1, "choices": [], "grantsFeat": 1}]},
    {"id": "host", "entryId": json.dumps(foreign, separators=(",", ":")), "name": host["name"],
        "hitDie": "d8", "saves": [], "proficiencies": {}, "archetypeLevels": [], "features": [
        {"id": "source", "name": source["feature"], "level": 4, "choices": [
            {"id": "source-list", "label": source["group"], "count": 1, "options": [
                {"id": "retitled", "name": "Retitled option"}]}]},
        {"id": "target", "name": target["feature"], "level": 4, "choices": [
            {"id": "target-list", "label": target["group"], "count": 3, "options": [
                {"id": "retained", "name": "Retained choice"}]}]}]}], "archetypes": [], "races": []}
metadata["classes"][0]["entryId"] = '["classes","Base class","Borrowing class"]'
sections[1]["entries"].append({"name": "Borrowing class", "source": "fixture", "group": "Base class", "details": {}})
normalize_feat(borrow)
attach({section["key"]: section for section in sections})
apply(metadata, sections)
print(json.dumps([metadata, sections]))
 `;
 const [metadata,catalog]=JSON.parse(execFileSync(python,['-c',script],{cwd:root,encoding:'utf8'}));
 const {context}=engineSetup(),rules=context.CharacterRules.create(metadata,catalog);
 const setupCharacter=(classId,level)=>{
  const c=rules.enable(context.CharacterState.normalizeCharacter({level}));
  c.build.classId=classId;
  return c;
 };
 const native=setupCharacter('host',4),count=c=>rules.derive(c).choices.find(group=>group.id==='target-list')?.count;
 assert.equal(count(native),3);
 native.build.choices['source-list']=['retitled'];
 assert.equal(count(native),5);
 native.build.choices['source-list']=[];
 assert.equal(count(native),3);

 const borrowed=setupCharacter('borrower',1),featId=JSON.stringify(['feats','Fixtures','Borrowing feat']);
 borrowed.build.choices['gift:granted-feat']=[featId];
 const feat=rules.derive(borrowed).featPlan.sources.find(source=>source.entryId===featId);
 assert.ok(feat);
 borrowed.build.featChoices[feat.id]={pick:['retitled']};
 borrowed.build.choices['target-list']=['retained'];
 let followup=rules.derive(borrowed).choices.find(group=>group.id==='target-list');
 assert.equal(followup?.count,2);
 assert.deepEqual(plain(followup.selected),['retained']);
 assert.equal(followup.slotOrigins[0].level,1);
 borrowed.build.choices['gift:granted-feat']=[];
 assert.equal(count(borrowed),undefined);
 assert.deepEqual(plain(borrowed.build.choices['target-list']),['retained']);
 borrowed.build.choices['gift:granted-feat']=[featId];
 followup=rules.derive(borrowed).choices.find(group=>group.id==='target-list');
 assert.deepEqual(plain(followup.selected),['retained']);
});

const publishedBorrowing=[
 ['classes','Bard','Bardic traits','Truly Inspiring','classes','Bard','Inspiration dice upgrade'],
 ['archetypes','Knight','Knightly circles','Circle of the rose','classes','Fighter','Fighting skills'],
 ['archetypes','Outrider','Outrider experience','Skirmish+','archetypes','Outrider','Skirmish'],
];
for(const [kind,ownerName,featureName,optionName,targetKind,targetOwnerName,targetName] of publishedBorrowing)test(`borrowing ${optionName} exposes its declared ${targetName} allowance`,()=>{
 const published=require('./helpers/compiled-assets.cjs').fixture().metadata;
 const owner=published[kind].find(entry=>entry.name===ownerName),feature=owner.features.find(row=>row.name===featureName);
 const source=feature.choices.find(group=>group.options.some(row=>row.name===optionName));
 const option=source.options.find(row=>row.name===optionName);
 const targetOwner=published[targetKind].find(entry=>entry.name===targetOwnerName);
 const target=targetOwner.features.find(row=>row.name===targetName).choices[0];
 const h=engineSetup({groups:[{groupId:source.id,featureId:feature.id,featureName,parent:ownerName,
  ownerId:owner.id,ownerKind:kind==='classes'?'class':'archetype',level:feature.level,options:source.options}]});
 h.metadata[kind].push(owner);
 if(targetOwner!==owner)h.metadata[targetKind].push(targetOwner);
 h.decide({selection:[option.id]});
 const followup=()=>h.engine.derive(h.c).choices.find(group=>group.id===target.id);
 assert.equal(followup()?.count,1);
 assert.equal(followup()?.borrowed,true);
 h.decide({selection:[]});
 assert.equal(followup(),undefined);
});

test('a declared lineage feat grant cannot authorize borrowing its own granting lineage',()=>{
 const h=engineSetup({allowFeatGrants:true});h.group.options[1].automationId='extra';h.metadata.automation={sources:{extra:{choices:[],featGrants:[{key:'bonus',count:1}]}}};
 h.metadata.classes[0].features.push({id:'core-feature',name:'Techniques',level:1,details:'',choices:[{id:'core-list',label:'Lineage',count:1,options:h.group.options}]});
 h.c.build.choices['feat-feature:granted-feat']=[];h.c.build.choices['core-list']=['extra'];h.c.build.choices['core-list:extra:feat-grant:bonus:choices']=['granting-entry'];h.decide({selection:['extra']});
 let d=h.engine.derive(h.c);assert.equal(d.featPlan.grants.length,0);assert.equal(d.choices.find(group=>group.id==='core-list').count,1);assert.deepEqual(plain(d.choices.find(group=>group.id==='core-list').selected),['extra']);assert.ok(d.warnings.some(warning=>/Circular upgrade grants/.test(warning)));
 h.c.build.choices['core-list']=[];d=h.engine.derive(h.c);assert.ok(!d.featPlan.sources.some(source=>source.entryId==='granting-entry'));assert.equal(d.choices.find(group=>group.id==='core-list').selected.length,0);
});
