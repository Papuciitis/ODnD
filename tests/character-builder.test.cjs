'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./helpers/context.cjs');
const root = path.resolve(__dirname, '..');
const plain = value => JSON.parse(JSON.stringify(value));

function setup(extraSections = [], metadataOverrides = {}) {
  const file = path.join(root, 'web/character-builder.js');
  assert.ok(fs.existsSync(file), 'The character creator must provide a six-step draft wizard');
  const context = vm.createContext({crypto:require('node:crypto').webcrypto});
  for (const name of ['entry-order.js','item-views.js','magic-categories.js','magic-items.js','character-state.js','character-effects.js','character-equipment.js','character-casting.js','character-prerequisites.js','character-automation.js', 'character-feats.js','character-rules.js','character-builder.js']) {
    vm.runInContext(fs.readFileSync(path.join(root,'web',name),'utf8'),context);
  }
  const metadata = {
    races:[{id:'race"<&',name:'Ancestry <script>',speed:25,size:'medium',description:'Ancestry prose',abilityBonuses:{con:2},abilityChoices:[{id:'allocation',count:1,amount:2,options:['str','dex'],repeat:false,label:'Choose an ability'}],traits:[{id:'trait',name:'Trait',level:1,details:'Readable trait',choices:[{id:'feature-choice',label:'Origin',count:1,options:[{id:'a',name:'Origin A',details:'Origin A rules'},{id:'b',name:'Origin B',details:'Origin B rules'}]}]}],proficiencies:['1 skill of choice']}],
    classes:[{id:'fighter',name:'Fighter',hitDie:'d10',description:'Fighter prose',saves:['str','dex'],proficiencies:{armor:'all armor',weapons:'simple weapons',tools:''},skillChoice:{count:1,options:['Athletics','Perception']},castingAbilities:[],archetypeLevels:[4,7],features:[]}],
    archetypes:[{id:'arch4',name:'Early archetype',className:'Fighter',archetypeLevel:4,features:[]},{id:'arch7',name:'Later archetype',className:'Fighter',archetypeLevel:7,features:[]}]
  };
  Object.assign(metadata,metadataOverrides);
  const catalog=[{key:'items',entries:[{name:'Dagger',group:'Light blades',details:{damage:'1d4',type:'simple',properties:'light, versatile'}}]},...extraSections];
  const rules=context.CharacterRules.create(metadata,catalog),shows=[],finished=[],cancelled=[];
  const builder=context.CharacterBuilder.create({rules,show:(...args)=>shows.push(args),onFinish:(...args)=>finished.push(args),onCancel:()=>cancelled.push(true),renderRule:value=>'<p>'+String(value).replace(/</g,'&lt;')+'</p>'});
  return {builder,rules,State:context.CharacterState,shows,finished,cancelled,catalog,context};
}
const input=(builderPath,value,type='text')=>({dataset:{builderPath},value,type});

test('clearing a starting class after editing levels leaves a valid draft and can be cancelled',()=>{
  const h=setup(),original=h.State.createCharacter(),before=plain(original);
  h.builder.start(original);h.builder.handleChange(input('build.classId','fighter'));
  h.builder.handleChange({dataset:{builderClassLevel:'fighter'},value:'2'});
  assert.doesNotThrow(()=>h.builder.handleChange(input('build.classId','')));
  assert.doesNotThrow(()=>h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}}));
  assert.match(h.shows.at(-1)[1],/Choose a class/);
  h.builder.cancel();assert.deepEqual(plain(original),before);
  h.builder.start(original);h.builder.handleChange(input('build.classId','fighter'));
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  assert.deepEqual(Array.from(h.State.classHistory(h.finished[0][0])),['fighter']);
});

test('replacing a starting multiclass owner preserves level order and clearing keeps remaining classes',()=>{
  const h=setup([],{classes:['fighter','mage','scout'].map(id=>({id,name:id,hitDie:'d8',features:[],archetypeLevels:[],castingAbilities:[],proficiencies:{},skillChoice:{count:0,options:[]}}))});
  const c=h.rules.enable(h.State.createCharacter());c.level=3;c.build.classId='fighter';c.build.classOrder=['fighter','mage','fighter'];
  h.builder.start(c);h.builder.handleChange(input('build.classId','scout'));
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  const replaced=h.finished[0][0];assert.deepEqual(Array.from(h.State.classHistory(replaced)),['scout','mage','scout']);
  h.builder.start(replaced);assert.doesNotThrow(()=>h.builder.handleChange(input('build.classId','')));
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  assert.equal(h.finished[1][0].build.classId,'mage');assert.equal(h.finished[1][0].level,1);
  assert.deepEqual(Array.from(h.State.classHistory(h.finished[1][0])),['mage']);
});

test('owned equipment exposes source inheritance and an explicit editable bonus',()=>{
  const entry={name:'Declared blade',group:'Rare',source:'magic-items/test.yaml',details:{id:'declared-blade',base_item:'Dagger',magic_bonus:3}};
  const h=setup([{key:'magic-items',entries:[entry]}]),c=h.rules.enable(h.State.createCharacter());
  c.build.classId='fighter';c.inventory=[{id:'owned',name:entry.name,entryId:h.context.MagicItems.entryId('magic-items',entry),quantity:1,equipped:true,...h.context.MagicItems.inventoryFields(entry)}];
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'4'}});
  h.builder.handleAction('builder-equipment-view',{dataset:{equipmentView:'inventory'}});
  assert.match(h.shows.at(-1)[1],/Follow source/);
  assert.match(h.shows.at(-1)[1],/data-builder-gear="magicBonus"[^>]*disabled/);
  h.builder.handleChange({dataset:{builderGear:'magicBonusMode',builderIndex:'0'},value:'override'});
  assert.doesNotMatch(h.shows.at(-1)[1],/data-builder-gear="magicBonus"[^>]*disabled/);
  h.builder.handleChange({dataset:{builderGear:'magicBonus',builderIndex:'0'},value:'0'});
  assert.match(h.shows.at(-1)[1],/value="0"[^>]*data-builder-gear="magicBonus"/);
  h.builder.handleChange({dataset:{builderGear:'magicBonusMode',builderIndex:'0'},value:'source'});
  assert.match(h.shows.at(-1)[1],/value="3"[^>]*data-builder-gear="magicBonus"[^>]*disabled/);
});

test('feature and eligible archetype views use unlock levels before names',()=>{
  const {builder,rules,State,shows}=setup();
  rules.metadata.classes[0].features=[{id:'late',name:'A later feature',level:4,details:'Later',choices:[]},{id:'early',name:'Z first feature',level:1,details:'Early',choices:[]}];
  rules.metadata.archetypes.reverse();
  const c=rules.enable(State.createCharacter());c.level=7;c.build.classId='fighter';builder.start(c);
  builder.handleAction('builder-step',{dataset:{builderStep:'3'}});
  assert.ok(shows.at(-1)[1].indexOf('Z first feature')<shows.at(-1)[1].indexOf('A later feature'));
  builder.handleAction('builder-step',{dataset:{builderStep:'1'}});
  assert.ok(shows.at(-1)[1].indexOf('Early archetype')<shows.at(-1)[1].indexOf('Later archetype'));
});

test('wizard edits an isolated draft, preserves typing focus and cancels without saving',()=>{
  const {builder,State,shows,finished,cancelled}=setup();const c=State.createCharacter(),before=plain(c);
  builder.start(c,true);assert.equal(builder.isOpen(),true);assert.match(shows.at(-1)[0],/1.*6|Ancestry/);
  const count=shows.length;
  assert.equal(builder.handleInput(input('name','New draft name')),true);
  assert.equal(shows.length,count,'Typing a name must not replace the dialog contents');
  assert.deepEqual(plain(c),before);
  assert.equal(builder.cancel(),true);assert.equal(builder.isOpen(),false);assert.equal(finished.length,0);assert.equal(cancelled.length,1);
  assert.equal(builder.handleInput(input('name','stale')),false);
});

test('six steps finish with the draft selection and preserve the original character',()=>{
  const {builder,State,shows,finished}=setup();const c=State.createCharacter();
  builder.start(c,true);builder.handleInput(input('name','Nori'));
  builder.handleChange(input('build.raceId','race"<&'));builder.handleChange(input('level','4','number'));
  builder.handleAction('builder-next',{});assert.match(shows.at(-1)[0],/Class/);
  builder.handleChange(input('build.classId','fighter'));builder.handleChange(input('build.archetypes.0','arch4'));
  builder.handleAction('builder-next',{});assert.match(shows.at(-1)[0],/Abilit/);
  builder.handleInput(input('abilities.str','16','number'));
  builder.handleChange({dataset:{builderAbility:'allocation',builderChoiceIndex:'0'},value:'dex'});
  builder.handleAction('builder-next',{});assert.match(shows.at(-1)[0],/Features/);
  builder.handleChange({dataset:{builderChoice:'feature-choice',builderChoiceIndex:'0'},value:'b'});
  builder.handleChange({dataset:{builderSkills:'skills',builderChoiceIndex:'0'},value:'Athletics'});
  builder.handleAction('builder-next',{});assert.match(shows.at(-1)[0],/Equipment/);
  builder.handleAction('builder-next',{});assert.match(shows.at(-1)[0],/Review/);
  assert.equal(builder.handleAction('builder-finish',{}),true);
  assert.equal(builder.isOpen(),false);assert.equal(finished.length,1);
  const [draft,isNew]=finished[0];assert.equal(isNew,true);assert.equal(draft.name,'Nori');assert.equal(draft.abilities.str,16);
  assert.equal(draft.build.classId,'fighter');assert.equal(draft.build.archetypes[0],'arch4');assert.equal(draft.build.choices['feature-choice'][0],'b');
  assert.equal(draft.build.abilityChoices.allocation.values[0],'dex');assert.equal(draft.build.skills[0],'Athletics');
  assert.equal(c.name,'');assert.equal(c.build,undefined);
});

test('wizard escapes catalog identities and labels and reports incomplete review choices',()=>{
  const {builder,State,shows}=setup();builder.start(State.createCharacter());
  assert.ok(shows.at(-1)[1].includes('Ancestry &lt;script&gt;'));assert.ok(!shows.at(-1)[1].includes('<script>'));
  assert.ok(shows.at(-1)[1].includes('race&quot;&lt;&amp;'));
  builder.handleAction('builder-step',{dataset:{builderStep:'5'}});
  assert.match(shows.at(-1)[1],/Choose an ancestry/);assert.match(shows.at(-1)[1],/Choose a class/);
  assert.doesNotMatch(shows.at(-1)[1],/All choices complete/);
  assert.equal(builder.handleAction('delete-character',{}),false);assert.equal(builder.handleChange({dataset:{path:'name'},value:'wrong'}),false);
});

test('equipment controls add, equip, configure and remove gear in the draft',()=>{
  const {builder,State,shows,finished,catalog}=setup();builder.start(State.createCharacter());
  builder.handleAction('builder-step',{dataset:{builderStep:'4'}});
  builder.handleChange({dataset:{builderItem:''},value:JSON.stringify(['items',catalog[0].entries[0].group,'Dagger'])});
  builder.handleAction('builder-add-item',{});assert.match(shows.at(-1)[1],/Dagger/);
  builder.handleChange({dataset:{builderGear:'equipped',builderIndex:'0'},checked:true,type:'checkbox'});
  builder.handleChange({dataset:{builderGear:'twoHanded',builderIndex:'0'},checked:true,type:'checkbox'});
  builder.handleChange({dataset:{builderGear:'weaponTraining',builderIndex:'0'},value:'proficient'});
  builder.handleAction('builder-step',{dataset:{builderStep:'5'}});builder.handleAction('builder-finish',{});
  const c=finished[0][0];assert.equal(c.inventory.length,1);assert.equal(c.inventory[0].equipped,true);assert.equal(c.inventory[0].twoHanded,true);assert.equal(c.inventory[0].weaponTraining,'proficient');
  builder.start(c);builder.handleAction('builder-step',{dataset:{builderStep:'4'}});builder.handleAction('builder-remove-item',{dataset:{builderIndex:'0'}});
  builder.handleAction('builder-step',{dataset:{builderStep:'5'}});builder.handleAction('builder-finish',{});assert.equal(finished[1][0].inventory.length,0);assert.equal(c.inventory.length,1);
});

test('equipment search combines with categories and previews the selected item without losing its identity',()=>{
  const extras={key:'magic-items',entries:[
    {name:'Moon knife',group:'Rare',details:{id:'moon-knife',type:'Weapon',base_item:'Dagger',damage:'1d4 force'}},
    {name:'Oak shield',group:'Uncommon',details:{id:'oak-shield',type:'Shield','AC bonus':2}},
    {name:'Amber potion',group:'Common',details:{id:'amber-potion',type:'Potion'}},
    {name:'Rope',group:'Common',details:{id:'rope',type:'Wondrous item'}}
  ]};
  const {builder,State,shows,finished}=setup([extras]);
  builder.start(State.createCharacter());builder.handleAction('builder-step',{dataset:{builderStep:'4'}});
  const html=()=>shows.at(-1)[1];
  const options=()=>html().match(/id="builder-equipment-options"[^>]*>(.*?)<aside/s)[1];
  assert.match(html(),/5 matching items/);
  builder.handleChange({dataset:{builderItemCategory:''},value:'weapons'});
  assert.match(html(),/2 matching items/);assert.match(options(),/Dagger/);assert.match(options(),/Moon knife/);assert.doesNotMatch(options(),/Oak shield/);
  builder.handleChange({dataset:{builderItemQuery:''},value:'moon'});
  assert.match(html(),/1 matching item</);assert.match(options(),/Moon knife/);assert.doesNotMatch(options(),/>Dagger/);
  const id=JSON.stringify(['magic-items','','moon-knife']);
  builder.handleChange({dataset:{builderItem:''},value:id});
  assert.match(html(),/id="builder-equipment-preview"[^>]*><h3>Moon knife<\/h3>/);assert.match(html(),/1d4 force/);
  builder.handleChange({dataset:{builderItemCategory:''},value:'armor'});
  assert.match(html(),/0 matching items/);assert.doesNotMatch(options(),/Moon knife/);builder.handleChange({dataset:{builderItemCategory:''},value:'weapons'});builder.handleChange({dataset:{builderItem:''},value:id});
  builder.handleAction('builder-add-item',{});
  builder.handleAction('builder-step',{dataset:{builderStep:'5'}});builder.handleAction('builder-finish',{});
  assert.equal(finished[0][0].inventory[0].entryId,id);
  assert.equal(finished[0][0].inventory[0].name,'Moon knife');
});

test('equipment picker escapes search text and resets filters when another draft starts',()=>{
  const {builder,State,shows}=setup();builder.start(State.createCharacter());
  builder.handleAction('builder-step',{dataset:{builderStep:'4'}});
  builder.handleChange({dataset:{builderItemQuery:''},value:'"><script>bad</script>'});
  assert.match(shows.at(-1)[1],/value="&quot;&gt;&lt;script&gt;bad&lt;\/script&gt;"/);
  assert.doesNotMatch(shows.at(-1)[1],/<script>/);
  assert.match(shows.at(-1)[1],/No matching equipment/);
  builder.cancel();builder.start(State.createCharacter());builder.handleAction('builder-step',{dataset:{builderStep:'4'}});
  assert.match(shows.at(-1)[1],/1 matching item</);assert.match(shows.at(-1)[1],/data-builder-item-query value=""/);
});

test('equipment filters reuse compendium shelves for ordinary consumables and explicit magic categories',()=>{
  const builtCatalog=require('./helpers/catalog.cjs')();
  const mosa=builtCatalog.find(section=>section.key==='items').entries.find(entry=>entry.name.toLowerCase()==='vial of mosa');
  assert(mosa,'The built ordinary catalog must include Vial of mosa');
  const ordinary={key:'items',entries:[mosa,
    {name:'Component pouch charge',group:'Arcane consumables and magical components',details:{}},
    {name:'Test ammunition',group:'Ammunition',details:{type:'ammunition'}}
  ]};
  const magic={key:'magic-items',entries:[
    {name:'Wearable blade',group:'Rare',details:{id:'wearable-blade',category:'wearables',type:'Weapon',damage:'1d4'}},
    {name:'Protective scroll',group:'Rare',details:{id:'protective-scroll',category:'scrolls',type:'Wondrous item'}}
  ]};
  const {builder,State,shows}=setup([ordinary,magic]);builder.start(State.createCharacter());
  builder.handleAction('builder-step',{dataset:{builderStep:'4'}});
  const options=()=>shows.at(-1)[1].match(/id="builder-equipment-options"[^>]*>(.*?)<aside/s)[1];
  builder.handleChange({dataset:{builderItemCategory:''},value:'consumables'});
  assert.match(options(),/Vial of mosa/i);assert.match(options(),/Component pouch charge/);assert.match(options(),/Protective scroll/);
  assert.doesNotMatch(options(),/Wearable blade|Test ammunition/);
  builder.handleChange({dataset:{builderItemCategory:''},value:'gear'});
  assert.match(options(),/Wearable blade/);assert.match(options(),/Test ammunition/);assert.doesNotMatch(options(),/Vial of mosa|Protective scroll/i);
});

test('live equipment search refreshes only picker results and leaves typing focus intact',()=>{
  const {builder,State,shows,context}=setup();builder.start(State.createCharacter());
  builder.handleAction('builder-step',{dataset:{builderStep:'4'}});
  const query={dataset:{builderItemQuery:''},value:'dag'};
  const nodes={'builder-equipment-results':{}};
  context.document={activeElement:query,getElementById:id=>nodes[id]};
  const count=shows.length;
  assert.equal(builder.handleInput(query),true);
  assert.equal(shows.length,count,'Search must not replace the dialog while typing');
  assert.equal(context.document.activeElement,query);
  assert.match(nodes['builder-equipment-results'].innerHTML,/Dagger/);
  assert.match(nodes['builder-equipment-results'].innerHTML,/1 matching item/);
  query.value='no such equipment';builder.handleInput(query);
  assert.equal(shows.length,count);assert.match(nodes['builder-equipment-results'].innerHTML,/0 matching items/);
  assert.match(nodes['builder-equipment-results'].innerHTML,/No matching equipment/);
  assert.doesNotMatch(nodes['builder-equipment-results'].innerHTML,/id="builder-add-equipment"/);
});

test('weapon proficiency groups use equipment families for embedded and later-loaded magic catalogs',()=>{
  for (const delayed of [false,true]) {
    const magicSection={key:'magic-items',entries:[
      {name:'Dream knife',group:'Rare',details:{id:'knife',type:'Weapon',base_item:'Dagger',damage:'1d4 force'}},
      {name:'Rifle',group:'Legendary',details:{id:'rifle',type:'Weapon',base_item:'Dagger',weapon_type:'martial',weapon_group:'firearms'}}
    ]};
    const {builder,State,shows,finished,catalog}=setup(delayed ? [] : [magicSection]);
    if (delayed) catalog.push(magicSection);
    builder.start(State.createCharacter());
    builder.handleAction('builder-step',{dataset:{builderStep:'4'}});
    const groups=[...shows.at(-1)[1].matchAll(/data-builder-group="([^"]+)"/g)].map(match=>match[1]);
    assert.deepEqual(groups,['firearms','Light blades']);
    builder.handleChange({dataset:{builderGroup:'Rare'},checked:true,type:'checkbox'});
    builder.handleChange({dataset:{builderGroup:'firearms'},checked:true,type:'checkbox'});
    builder.handleAction('builder-step',{dataset:{builderStep:'5'}});
    builder.handleAction('builder-finish',{});
    assert.deepEqual(plain(finished[0][0].build.weaponGroups),['firearms']);
  }
});

test('recorded HP rolls survive wizard navigation and use the actual class die',()=>{
  const {builder,State,shows,finished}=setup();const c=State.createCharacter();c.level=3;
  builder.start(c);builder.handleChange(input('build.classId','fighter'));builder.handleAction('builder-step',{dataset:{builderStep:'5'}});
  builder.handleChange(input('build.health.hpMode','rolled'));
  assert.match(shows.at(-1)[1],/Level 2/);assert.match(shows.at(-1)[1],/max="10"/);
  builder.handleInput(input('build.health.rolls.0','7','number'));builder.handleInput(input('build.health.rolls.1','8','number'));
  builder.handleAction('builder-back',{});builder.handleAction('builder-next',{});builder.handleAction('builder-finish',{});
  assert.deepEqual(plain(finished[0][0].build.health.rolls),[7,8]);assert.equal(finished[0][0].resources.hp.max,25);
});

test('later archetype slots can be filled before earlier slots without sparse save arrays',()=>{
  const {builder,State,shows,finished}=setup();const c=State.createCharacter();c.level=7;
  builder.start(c);builder.handleChange(input('build.classId','fighter'));
  assert.doesNotThrow(()=>builder.handleChange(input('build.archetypes.1','arch7')));
  builder.handleAction('builder-step',{dataset:{builderStep:'5'}});builder.handleAction('builder-finish',{});
  assert.deepEqual(plain(finished[0][0].build.archetypes),['','arch7']);
});

test('HP rolls can be entered out of order or cleared without inventing recorded rolls',()=>{
  const {builder,State,shows,finished}=setup();const c=State.createCharacter();c.level=3;
  builder.start(c);builder.handleChange(input('build.classId','fighter'));
  builder.handleAction('builder-step',{dataset:{builderStep:'5'}});builder.handleChange(input('build.health.hpMode','rolled'));
  assert.doesNotThrow(()=>builder.handleChange(input('build.health.rolls.1','8','number')));
  assert.match(shows.at(-1)[1],/Record the level 2 HP roll/);
  builder.handleAction('builder-finish',{});assert.deepEqual(plain(finished[0][0].build.health.rolls),[null,8]);
  builder.start(finished[0][0]);builder.handleAction('builder-step',{dataset:{builderStep:'5'}});
  builder.handleChange(input('build.health.rolls.1','','number'));builder.handleAction('builder-finish',{});
  assert.deepEqual(plain(finished[1][0].build.health.rolls),[null,null]);
});

test('review calls out unfinished ancestry skill selections',()=>{
  const {builder,State,shows}=setup();builder.start(State.createCharacter());
  builder.handleChange(input('build.raceId','race"<&'));builder.handleAction('builder-step',{dataset:{builderStep:'5'}});
  assert.match(shows.at(-1)[1],/choose 1 ancestry skill/i);
});

test('feature step presents engine-generated ability score improvement selections',()=>{
  const {builder,rules,State,shows,finished}=setup();
  rules.metadata.classes[0].features.push({id:'asi2',name:'Ability score improvement',level:2,details:'Increase one score by 2, or two by 1. Alternatively gain a feat.',choices:[]});
  const c=rules.enable(State.createCharacter());c.level=2;c.build.classId='fighter';
  builder.start(c);builder.handleAction('builder-step',{dataset:{builderStep:'Feats'}});
  assert.match(shows.at(-1)[1],/\+2 Strength/);
  const choice=rules.derive(c).choices.find(group=>group.featureName==='Ability score improvement');
  const strength=choice.options.find(item=>item.name==='+2 Strength');
  builder.handleChange({dataset:{builderChoice:choice.id,builderChoiceIndex:'0'},value:strength.id});
  builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});builder.handleAction('builder-finish',{});
  assert.equal(rules.derive(finished[0][0]).abilities.str,12);
});

const localOwner=(id,name,features=[],extra={})=>({id,name,hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],features,...extra});
const selectValues=(html,attributes)=>Array.from(html.match(new RegExp('<select '+attributes+'[^>]*>(.*?)</select>','s'))[1].matchAll(/<option value="([^"]*)"/g),match=>match[1]);

test('named builder catalogs sort displayed names and archetypes retain level order with natural name ties',()=>{
  const classes=[localOwner('z','A source',[],{displayName:'Zulu',archetypeLevels:[4,7]}),localOwner('a','Z source',[],{displayName:'Alpha'})];
  const races=[{id:'rz',name:'Z ancestry',traits:[]},{id:'ra',name:'A ancestry',traits:[]}];
  const archetypes=[
    {id:'z4',name:'A archetype source',displayName:'Path 10',className:'A source',archetypeLevel:4,features:[]},
    {id:'a4',name:'Z archetype source',displayName:'Path 2',className:'A source',archetypeLevel:4,features:[]},
    {id:'a7',name:'Earlier name, later slot',className:'A source',archetypeLevel:7,features:[]}
  ];
  const backgrounds={key:'backgrounds',entries:[{entryId:'bz',name:'Z background',details:{}},{entryId:'ba',name:'A background',details:{}}]};
  const h=setup([backgrounds],{classes,races,archetypes}),c=h.rules.enable(h.State.createCharacter());c.level=7;c.build.classId='z';
  h.builder.start(c);
  assert.deepEqual(selectValues(h.shows.at(-1)[1],'data-builder-path="build.raceId"'),['','ra','rz']);
  assert.deepEqual(selectValues(h.shows.at(-1)[1],'data-builder-path="build.backgroundId"'),['','ba','bz']);
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Class'}});
  const html=h.shows.at(-1)[1];
  assert.deepEqual(selectValues(html,'data-builder-path="build.classId"'),['','a','z']);
  assert.deepEqual(selectValues(html,'data-builder-path="build.archetypes.0"'),['','a4','z4']);
  assert.deepEqual(selectValues(html,'data-builder-path="build.archetypes.1"'),['','a7']);
  assert.ok(html.indexOf('level 4 archetype')<html.indexOf('level 7 archetype'),'Unlock levels precede alphabetical names across slots');
  assert.deepEqual(classes.map(row=>row.id),['z','a']);assert.deepEqual(races.map(row=>row.id),['rz','ra']);assert.deepEqual(archetypes.map(row=>row.id),['z4','a4','a7']);
});

test('large feature and upgrade lists sort before pagination while saved picks retain acquisition order',()=>{
  const options=Array.from({length:40},(_,index)=>({id:'pick-'+(40-index),name:'Source '+(40-index),displayName:'Technique '+(40-index),details:'Printed rules.'}));
  const group={id:'techniques',label:'Techniques',count:2,options};
  const h=setup([],{races:[],classes:[localOwner('owner','Owner',[{id:'training',name:'Training',level:1,details:'Choose techniques.',choices:[group]}])]});
  const c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Features'}});
  const shown=()=>Array.from(h.shows.at(-1)[1].matchAll(/data-action="builder-preview-option" data-option-id="([^"]+)"/g),match=>match[1]);
  assert.deepEqual(shown(),Array.from({length:36},(_,index)=>'pick-'+(index+1)));
  h.builder.handleAction('builder-more-options',{});
  assert.equal(shown().at(-1),'pick-40');
  h.builder.handleAction('builder-choose-option',{dataset:{choiceId:'techniques',optionId:'pick-40'}});
  h.builder.handleAction('builder-choose-option',{dataset:{choiceId:'techniques',optionId:'pick-1'}});
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  assert.deepEqual(plain(h.finished[0][0].build.choices.techniques),['pick-40','pick-1']);
  assert.deepEqual(options.map(row=>row.id),Array.from({length:40},(_,index)=>'pick-'+(40-index)));
});

test('explicit feature and upgrade levels take priority over displayed name order',()=>{
  const options=[
    {id:'later',name:'A later upgrade',requiredLevel:10},
    {id:'tie10',name:'A source',displayName:'Path 10',minLevel:2},
    {id:'unknown',name:'A level-free upgrade'},
    {id:'first',name:'Z first upgrade',level:1},
    {id:'tie2',name:'Z source',displayName:'Path 2',requiredLevel:2}
  ];
  const h=setup([],{races:[],classes:[localOwner('owner','Owner',[{id:'training',name:'Training',level:1,details:'Choose an upgrade.',choices:[{id:'upgrades',label:'Upgrades',count:1,options}]}])]});
  const c=h.rules.enable(h.State.createCharacter());c.level=12;c.build.classId='owner';
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Features'}});
  assert.deepEqual(Array.from(h.shows.at(-1)[1].matchAll(/data-action="builder-preview-option" data-option-id="([^"]+)"/g),match=>match[1]),['first','tie2','tie10','later','unknown']);
});

test('follow-up named dropdowns sort visible labels and ability menus keep ability order',()=>{
  const feature={id:'gift',name:'Gift',level:1,details:'Choose a gift.',choices:[],automation:{choices:[
    {key:'upgrade',label:'Upgrade',type:'select',count:1,options:[{id:'z',name:'A source',displayName:'Zulu upgrade'},{id:'a',name:'Z source',displayName:'Alpha upgrade'}]},
    {key:'ability',label:'Ability',type:'ability',count:1,abilities:['str','dex','con','int','wis','cha']}
  ]}};
  const h=setup([],{races:[],classes:[localOwner('owner','Owner',[feature])]}),c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Features'}});
  const html=h.shows.at(-1)[1];
  assert.deepEqual(selectValues(html,'data-builder-feat-choice data-feat-id="gift" data-choice-key="upgrade"'),['','a','z']);
  assert.deepEqual(selectValues(html,'data-builder-feat-choice data-feat-id="gift" data-choice-key="ability"'),['','str','dex','con','int','wis','cha']);
  h.builder.handleChange({dataset:{builderFeatChoice:'',featId:'gift',choiceKey:'upgrade',choiceSlot:'0'},value:'z'});
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  assert.deepEqual(plain(h.finished[0][0].build.featChoices.gift.upgrade),['z']);
});

test('equipment catalog and owned rows sort without changing storage indexes used by edits',()=>{
  const h=setup([{key:'items',entries:[{name:'Z rope',group:'Gear',details:{}},{name:'A rope',group:'Gear',details:{}}]}]);
  const c=h.State.createCharacter();c.inventory=[{id:'z',name:'Z rope',quantity:1},{id:'a',name:'A rope',quantity:1}];
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Equipment'}});
  const catalog=Array.from(h.shows.at(-1)[1].matchAll(/data-action="builder-preview-item"[^>]*><strong>([^<]+)<\/strong>/g),match=>match[1]);
  assert.deepEqual(catalog,['A rope','Dagger','Z rope']);
  h.builder.handleAction('builder-equipment-view',{dataset:{equipmentView:'inventory'}});
  const html=h.shows.at(-1)[1];
  assert.deepEqual(Array.from(html.matchAll(/data-action="builder-edit-item" data-item-id="([^"]+)"/g),match=>match[1]),['a','z']);
  assert.match(html,/data-builder-gear="quantity" data-builder-index="1"/);
  h.builder.handleChange({dataset:{builderGear:'quantity',builderIndex:'1'},value:'3'});
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  assert.deepEqual(plain(h.finished[0][0].inventory.map(row=>[row.id,row.quantity])),[['z',1],['a',3]]);
});
