'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./helpers/context.cjs');
const root = path.resolve(__dirname, '..');
const plain = value => JSON.parse(JSON.stringify(value));

function setup(extraSections = [], metadataOverrides = {}, callbacks = {}) {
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
  const builder=context.CharacterBuilder.create({rules,show:(...args)=>shows.push(args),onFinish:(...args)=>finished.push(args),onCancel:()=>cancelled.push(true),renderRule:value=>'<p>'+String(value).replace(/</g,'&lt;')+'</p>',...callbacks});
  return {builder,rules,State:context.CharacterState,shows,finished,cancelled,catalog,context};
}
const input=(builderPath,value,type='text')=>({dataset:{builderPath},value,type});

test('builder reports isolated recovery snapshots for input and navigation and restores a stage',()=>{
  const snapshots=[],h=setup([],{}, {onDraft:value=>snapshots.push(value)}),original=h.State.createCharacter(),before=plain(original);
  h.builder.start(original,false,{stage:'Class'});
  assert.match(h.shows.at(-1)[0],/Class/);
  assert.equal(snapshots.at(-1).stage,'Class');
  h.builder.handleInput(input('name','Interrupted input'));
  assert.equal(snapshots.at(-1).character.name,'Interrupted input','input is captured before a change/blur event');
  snapshots.at(-1).character.name='External mutation';
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});
  assert.equal(snapshots.at(-1).character.name,'Interrupted input');
  assert.equal(snapshots.at(-1).isNew,false);
  assert.equal(snapshots.at(-1).stage,'Review');
  h.builder.cancel();assert.deepEqual(plain(original),before);
});

test('restoring an existing draft preserves spent rest dice when saved as a recovered copy',()=>{
  const h=setup(),c=h.rules.enable(h.State.createCharacter());c.build.classId='fighter';
  const draft=h.rules.reconcile(c);draft.restDice.current=0;draft.resources.hp.current=1;
  h.builder.start(draft,false,{stage:'Review'});h.builder.handleAction('builder-finish',{});
  assert.equal(h.finished[0][1],false);assert.equal(h.finished[0][0].restDice.current,0);assert.equal(h.finished[0][0].resources.hp.current,1);
});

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

test('starting class replacement labels already included classes as unavailable without changing level order',()=>{
  const h=setup([],{races:[],classes:['first','second','replacement'].map(id=>({id,name:id,hitDie:'d8',features:[],archetypeLevels:[],castingAbilities:[],proficiencies:{},skillChoice:{count:0,options:[]}}))});
  const c=h.rules.enable(h.State.createCharacter());c.level=3;c.build.classId='first';c.build.classOrder=['first','second','first'];
  h.builder.start(c,false,{stage:'Class'});
  const picker=h.shows.at(-1)[1].match(/<select data-builder-path="build.classId">([\s\S]*?)<\/select>/)[1];
  assert.match(picker,/<option value="second" disabled>second — already included<\/option>/);
  assert.match(picker,/<option value="first" selected>first<\/option>/);
  assert.match(picker,/<option value="replacement">replacement<\/option>/);
  h.builder.handleChange(input('build.classId','second'));
  h.builder.handleChange(input('build.classId','replacement'));
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  assert.deepEqual(Array.from(h.State.classHistory(h.finished[0][0])),['replacement','second','replacement']);
  assert.deepEqual(Array.from(h.State.classHistory(c)),['first','second','first'],'the source remains isolated');
});

function spellOwnershipFixture(){
  const casting={tradition:'arcane',mode:'rest-dice',maxCastLevelRule:{basis:'classLevel',divisor:1,rounding:'down'},maxLearnLevelRule:{basis:'classLevel',divisor:1,rounding:'down'},progression:[{level:1,knownSpells:2,cantrips:0}],warnings:[]};
  const gift={id:'fixture-gift',name:'Fixture gift',level:1,details:'Learn one independent spell.',choices:[],automation:{choices:[{key:'learn',label:'Gift spell',type:'spell',count:1,level:1,traditions:['arcane'],grantSpell:{ability:'wis',resource:'free'}}]}};
  const classes=['caster','other-caster'].map(id=>({id,name:id,hitDie:'d8',saves:[],proficiencies:{},skillChoice:{count:0,options:[]},archetypeLevels:[],features:id==='caster'?[gift]:[],castingAbilities:['int'],casting}));
  const spells=['a','b'].map(id=>({entryId:'fixture-spell-'+id,name:'Fixture spell '+id.toUpperCase(),group:'Arcane level 1',details:{level:1,description:'Controlled spell '+id}}));
  const snapshots=[],h=setup([{key:'spells',entries:spells}],{races:[],classes,archetypes:[]},{onDraft:value=>snapshots.push(plain(value.character))});
  return {...h,spells,last:()=>snapshots.at(-1),spell:()=>h.builder.handleAction('builder-preview-spell',{dataset:{entryId:spells[0].entryId}})};
}

test('manual spells already counted by a class cannot be learned twice when entering the builder',()=>{
  const h=spellOwnershipFixture(),c=h.State.normalizeCharacter({spells:[{id:'manual-known',entryId:h.spells[0].entryId,name:h.spells[0].name,prepared:true}]}),before=plain(c);
  h.builder.start(c);h.builder.handleChange(input('build.classId','caster'));h.builder.handleAction('builder-step',{dataset:{builderStep:'Spells'}});h.spell();
  assert.match(h.shows.at(-1)[1],/data-action="builder-learn-spell"[^>]*disabled>Already chosen/);
  assert.match(h.shows.at(-1)[1],/class="builder-picked-badge">Chosen/);
  h.builder.handleAction('builder-learn-spell',{dataset:{entryId:h.spells[0].entryId}});
  assert.equal(h.last().spells.length,1,'programmatic activation also rejects the duplicate');
  h.builder.handleAction('builder-learn-spell',{dataset:{entryId:h.spells[1].entryId}});
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  assert.deepEqual(Array.from(h.finished[0][0].spells,row=>row.entryId),h.spells.map(row=>row.entryId));
  assert.deepEqual(plain(c),before);
});

test('a spell granted by a feature or known by another class still has its independent class learning route',()=>{
  const h=spellOwnershipFixture(),c=h.rules.enable(h.State.createCharacter());c.level=2;c.build.classId='caster';c.build.classOrder=['caster','other-caster'];c.build.featChoices['fixture-gift']={learn:[h.spells[0].entryId]};
  c.spells=[{id:'other-known',entryId:h.spells[0].entryId,name:h.spells[0].name,prepared:true,classId:'other-caster'}];
  const before=h.rules.reconcile(c);assert.equal(before.spells.filter(row=>row.featSource).length,1);
  h.builder.start(before,false,{stage:'Spells'});h.spell();
  assert.match(h.shows.at(-1)[1],/data-action="builder-learn-spell"[^>]*>Learn Fixture spell A/);
  assert.doesNotMatch(h.shows.at(-1)[1],/class="builder-picked-badge">Chosen/);
  h.builder.handleAction('builder-learn-spell',{dataset:{entryId:h.spells[0].entryId}});
  assert.equal(h.last().spells.length,3);assert.equal(h.last().spells.filter(row=>row.classId==='caster' && !row.featSource).length,1);
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  assert.equal(h.finished[0][0].spells.length,3);assert.equal(before.spells.length,2,'the source keeps its original two independent routes');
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

const checklistText=html=>html.replace(/<[^>]*>/g,' ').replace(/&(amp|quot|#39|lt|gt);/g,(_,key)=>({amp:'&',quot:'"','#39':"'",lt:'<',gt:'>'}[key])).replace(/\s+/g,' ').trim();
function checklistHeading(html) {
  const headings=Array.from(html.matchAll(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/g)).filter(([,attributes])=>/(?:^|\s)data-builder-task-heading(?:\s|=|$)/.test(attributes));
  assert.equal(headings.length,1,'the focused task has one identified heading');return checklistText(headings[0][2]);
}
function checklistActions(html) {
  return Array.from(html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g),match=>{
    const data=Object.fromEntries(Array.from(match[1].matchAll(/data-([\w-]+)="([^"]*)"/g),([,key,value])=>[key.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase()),checklistText(value)]));
    return {dataset:data,text:checklistText(match[2])};
  }).filter(button=>button.dataset.action==='builder-review-choice');
}
function checklistFixture(repeated=false) {
  const first={id:'first-feature',name:'First fixture feature',level:1,details:'Choose the printed options.',choices:[{id:'first-picks',label:'Choices',count:2,options:[
    {id:'ready',name:'A ready option',details:'Already complete.'},
    {id:'pending',name:'Z pending option',details:'Choose its required detail.',repeatLimit:repeated?2:1}
  ]}]};
  const second={id:'second-feature',name:'Second fixture feature',level:1,details:'A separate completed choice.',choices:[{id:'second-picks',label:'Choices',count:1,options:[{id:'done',name:'Done option',details:'Complete.'}]}]};
  const h=setup([],{races:[],classes:[localOwner('owner','Fixture owner',[first,second])],automation:{sources:{pending:{choices:[{key:'detail',label:'Required detail',type:'text',count:1}]}}}});
  const c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';c.build.choices={'first-picks':repeated?['pending','pending']:['ready','pending'],'second-picks':['done']};
  return {...h,c,html:()=>h.shows.at(-1)[1],step:stage=>h.builder.handleAction('builder-step',{dataset:{builderStep:stage}})};
}

test('completion checklist Next returns to a full parent and previews its unfinished selected option',()=>{
  const h=checklistFixture(),source=h.rules.derive(h.c).featPlan.sources.find(source=>source.optionId==='pending');
  assert.deepEqual(plain(h.rules.derive(h.c).featPlan.specs[source.id].missing),['Required detail']);
  h.builder.start(h.c);h.step('Features');
  const parent=h.html().match(/<button\b[^>]*data-task-id="first-picks"[^>]*>[\s\S]*?<\/button>/)[0];
  assert.match(checklistText(parent),/2 \/ 2.*1 detail remaining/,'full parent counts must expose their pending detail');
  h.builder.handleAction('builder-next-choice',{});
  assert.equal(checklistHeading(h.html()),'First fixture feature · Choices','the only unfinished task is the current parent');
  assert.ok(h.html().includes('data-feat-id="'+source.id+'"'),'show the selected nonfirst option that can finish the task');
  h.builder.handleAction('builder-task',{dataset:{taskId:'second-picks'}});h.builder.handleAction('builder-next-choice',{});
  assert.equal(checklistHeading(h.html()),'First fixture feature · Choices');
  assert.ok(h.html().includes('data-feat-id="'+source.id+'"'));
});

test('completion checklist Review opens the owning option and clears after its detail is completed',()=>{
  const h=checklistFixture(),before=plain(h.c),source=h.rules.derive(h.c).featPlan.sources.find(source=>source.optionId==='pending');
  h.builder.start(h.c);h.step('Review');
  const link=checklistActions(h.html()).find(button=>button.dataset.sourceId===source.id);assert.ok(link,'Review exposes a route for the missing source detail');
  assert.match(link.text,/Required detail/);assert.equal(link.dataset.builderStage,'Features');assert.equal(link.dataset.taskId,'first-picks');assert.equal(link.dataset.optionId,'pending');
  assert.equal(h.builder.handleAction(link.dataset.action,link),true);
  assert.equal(checklistHeading(h.html()),'First fixture feature · Choices');assert.ok(h.html().includes('data-feat-id="'+source.id+'"'));
  h.builder.handleChange({dataset:{builderFeatChoice:'',featId:source.id,choiceKey:'detail',choiceSlot:'0'},value:'Resolved fixture detail'});
  h.step('Review');assert.ok(!checklistActions(h.html()).some(button=>button.dataset.sourceId===source.id));assert.doesNotMatch(checklistText(h.html()),/finish Required detail/);
  h.builder.handleAction('builder-finish',{});assert.equal(h.finished[0][0].build.featChoices[source.id].detail[0],'Resolved fixture detail');assert.deepEqual(plain(h.c),before,'editing uses an isolated draft');
});

test('completion checklist keeps repeated selected-option sources distinct and still permits incomplete save',()=>{
  const h=checklistFixture(true),sources=h.rules.derive(h.c).featPlan.sources.filter(source=>source.optionId==='pending');assert.equal(sources.length,2);
  h.c.build.featChoices[sources[0].id]={detail:['First occurrence complete']};
  h.builder.start(h.c);h.step('Review');const links=checklistActions(h.html());
  assert.ok(!links.some(button=>button.dataset.sourceId===sources[0].id));const link=links.find(button=>button.dataset.sourceId===sources[1].id);assert.ok(link,'route the exact incomplete occurrence');
  h.builder.handleAction(link.dataset.action,link);assert.ok(h.html().includes('data-feat-id="'+sources[1].id+'"'));
  h.step('Review');h.builder.handleAction('builder-finish',{});assert.equal(h.finished.length,1);assert.deepEqual(plain(h.rules.derive(h.finished[0][0]).featPlan.specs[sources[1].id].missing),['Required detail']);
});

test('completion checklist standalone ancestry sources honor conditional optional and alternative fields',()=>{
  const source={id:'origin-training',name:'Fixture origin training',level:1,details:'Choose the applicable printed details.',choices:[],automation:{choices:[
    {key:'route',label:'Route',type:'select',count:1,options:[{id:'plain',name:'Plain'},{id:'special',name:'Special'}]},
    {key:'conditional',label:'Special detail',type:'text',count:1,when:{choice:'route',includes:'special'}},
    {key:'note',label:'Optional note',type:'text',count:1,optional:true},
    {key:'left',label:'First alternative',type:'text',count:1,satisfiedBy:['right']},
    {key:'right',label:'Second alternative',type:'text',count:1,satisfiedBy:['left']}
  ]}};
  const h=setup([],{races:[{id:'origin',name:'Fixture origin',size:'medium',speed:30,traits:[source]}],classes:[localOwner('owner','Fixture owner')]}),c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';c.build.raceId='origin';c.build.featChoices[source.id]={route:['plain'],right:['Existing alternative']};
  assert.deepEqual(plain(h.rules.derive(c).featPlan.specs[source.id].missing),[]);
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});assert.ok(!checklistActions(h.shows.at(-1)[1]).some(button=>button.dataset.sourceId===source.id));
  h.builder.handleChange({dataset:{builderFeatChoice:'',featId:source.id,choiceKey:'route',choiceSlot:'0'},value:'special'});
  h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});const link=checklistActions(h.shows.at(-1)[1]).find(button=>button.dataset.sourceId===source.id);assert.ok(link);assert.match(link.text,/Special detail/);assert.doesNotMatch(link.text,/Optional note|First alternative/);assert.equal(link.dataset.taskId,'source:'+source.id);
  h.builder.handleAction(link.dataset.action,link);assert.equal(checklistHeading(h.shows.at(-1)[1]),'Fixture origin training');assert.match(h.shows.at(-1)[1],/data-action="builder-next-choice"/,'standalone sources expose the same navigation');h.builder.cancel();assert.equal(h.finished.length,0);
});

test('completion checklist sends a selected feat detail to its own Feats task',()=>{
  const entry={name:'Fixture selected feat',entryId:'fixture-selected-feat',group:'Fixture feats',details:{description:'Choose the printed detail.',requirements:[]},automation:{repeatLimit:1,abilityIncrease:false,choices:[{key:'detail',label:'Feat detail',type:'text',count:1}]}};
  const h=setup([{key:'feats',entries:[entry]}],{races:[],classes:[localOwner('owner','Fixture owner',[{id:'bonus-feat',name:'Fixture feat grant',level:1,details:'Choose one feat.',grantsFeat:1,choices:[]}])]}),c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';
  const group=h.rules.derive(c).choices.find(group=>group.kind==='feat');assert.ok(group);c.build.choices[group.id]=[entry.entryId];
  const source=h.rules.derive(c).featPlan.sources.find(source=>source.entryId===entry.entryId);assert.ok(source);
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});const link=checklistActions(h.shows.at(-1)[1]).find(button=>button.dataset.sourceId===source.id);assert.ok(link);assert.equal(link.dataset.builderStage,'Feats');assert.equal(link.dataset.taskId,group.id);assert.equal(link.dataset.optionId,entry.entryId);
  h.builder.handleAction(link.dataset.action,link);assert.ok(h.shows.at(-1)[1].includes('data-feat-id="'+source.id+'"'));assert.match(h.shows.at(-1)[0],/Feats/);
  h.builder.handleChange({dataset:{builderFeatChoice:'',featId:source.id,choiceKey:'detail',choiceSlot:'0'},value:'Completed feat detail'});h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});assert.ok(!checklistActions(h.shows.at(-1)[1]).some(button=>button.dataset.sourceId===source.id));h.builder.cancel();
});

test('completion checklist selected optional parents still require their active follow-up details',()=>{
  const h=checklistFixture();h.rules.metadata.classes[0].features[0].choices[0].optional=true;h.c.build.choices['first-picks']=[];
  h.builder.start(h.c);h.step('Review');assert.ok(!checklistActions(h.html()).some(button=>button.dataset.taskId==='first-picks'),'an unselected optional parent is not pending');h.builder.cancel();
  h.c.build.choices['first-picks']=['pending'];const source=h.rules.derive(h.c).featPlan.sources.find(source=>source.optionId==='pending');h.builder.start(h.c);h.step('Review');assert.ok(checklistActions(h.html()).some(button=>button.dataset.sourceId===source.id),'choosing the optional parent activates its required detail');
  h.step('Features');h.builder.handleAction('builder-task',{dataset:{taskId:'second-picks'}});h.builder.handleAction('builder-next-choice',{});assert.equal(checklistHeading(h.html()),'First fixture feature · Choices');assert.ok(h.html().includes('data-feat-id="'+source.id+'"'));h.builder.cancel();
});

test('completion checklist linked extra upgrades route a missing base detail to its complete owner controls',()=>{
  const target={id:'target-training',name:'Target fixture training',level:1,details:'Choose the base and granted details.',choices:[],automation:{choices:[{key:'paths',label:'Target upgrade',type:'text',count:1,upgradeable:true}]}};
  const grantor={id:'bonus-training',name:'Bonus fixture training',level:1,details:'Grant an extra choice.',choices:[],automation:{choices:[{key:'reason',label:'Reason',type:'text',count:1}],grants:[{targetSource:target.id,targetChoice:'paths',count:1}]}};
  const h=setup([],{races:[],classes:[localOwner('owner','Fixture owner',[target,grantor])]}),c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';c.build.featChoices[target.id]={paths:['','Extra detail complete']};c.build.featChoices[grantor.id]={reason:['Grant chosen']};
  const derived=h.rules.derive(c);assert.equal(derived.featPlan.extraLists.length,1);assert.deepEqual(plain(derived.featPlan.specs[target.id].slots.paths),['','Extra detail complete']);assert.deepEqual(plain(derived.featPlan.specs[target.id].missing),['Target upgrade']);assert.deepEqual(plain(derived.featPlan.specs[grantor.id].missing),[]);
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});const links=checklistActions(h.shows.at(-1)[1]).filter(button=>button.dataset.sourceId===target.id);assert.equal(links.length,1,'linked presentations do not duplicate the missing source in Review');assert.equal(links[0].dataset.taskId,'source:'+target.id,'the target task exposes the missing base slot');
  h.builder.handleAction(links[0].dataset.action,links[0]);assert.equal(checklistHeading(h.shows.at(-1)[1]),target.name);
  assert.ok(Array.from(h.shows.at(-1)[1].matchAll(/<(?:input|select)\b([^>]*)>/g),match=>match[1]).some(attributes=>/data-choice-key="paths"/.test(attributes) && /data-choice-slot="0"/.test(attributes)),'the missing base control is visible regardless of attribute order');h.builder.cancel();
});

test('completion checklist reports a root feature detail once when several parent lists render its controls',()=>{
  const feature={id:'root-feature',name:'Root fixture feature',level:1,details:'Both lists share the printed root detail.',choices:['first-root-list','second-root-list'].map((id,index)=>({id,label:'List '+(index+1),count:1,options:[{id:id+'-selected',name:'Chosen '+(index+1),details:'Complete.'}]})),automation:{choices:[{key:'root-detail',label:'Root detail',type:'text',count:1}]}};
  const h=setup([],{races:[],classes:[localOwner('owner','Fixture owner',[feature])]}),c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';for(const group of feature.choices)c.build.choices[group.id]=[group.options[0].id];
  assert.deepEqual(plain(h.rules.derive(c).featPlan.specs[feature.id].missing),['Root detail']);h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});
  const links=checklistActions(h.shows.at(-1)[1]).filter(button=>button.dataset.sourceId===feature.id);assert.equal(links.length,1,'one required source remains one checklist entry despite multiple rendered owners');assert.ok(feature.choices.some(group=>group.id===links[0].dataset.taskId));
  h.builder.handleAction(links[0].dataset.action,links[0]);assert.ok(h.shows.at(-1)[1].includes('data-feat-id="'+feature.id+'"'));h.builder.cancel();
});

test('completion checklist disables Next and keeps its current preview when all required choices are complete',()=>{
  const h=checklistFixture(),source=h.rules.derive(h.c).featPlan.sources.find(source=>source.optionId==='pending');h.c.build.featChoices[source.id]={detail:['Completed detail']};h.builder.start(h.c);h.step('Features');
  const before=h.html(),next=Array.from(before.matchAll(/<button\b([^>]*)>/g),match=>match[1]).find(attributes=>/data-action="builder-next-choice"/.test(attributes));assert.ok(next);assert.match(next,/(?:^|\s)disabled(?:\s|=|$)/);assert.match(checklistText(before),/Required selections complete/);
  h.builder.handleAction('builder-next-choice',{});assert.equal(h.html(),before,'programmatic Next also leaves the complete workspace unchanged');h.builder.cancel();
});

for(const stage of ['Feats','Spells'])test('completion checklist routes a non-feat '+stage+' upgrade source to the task that actually renders it',()=>{
  const option={id:'fixture-upgrade',name:'Fixture selected upgrade',details:'Choose one printed detail.',repeatLimit:1};
  const feature={id:'fixture-asi',name:'Ability score improvement',level:1,details:'Choose the printed improvement.',choices:[{id:'fixture-asi-picks',label:'Ability score improvement',count:1,options:[option]}]};
  const profile={id:'fixture-spell-picks',entryId:'fixture-spell',name:'Fixture spell',label:'Fixture spell upgrades',kind:'cantrip',levels:[1],options:[option],automatic:[],source:'Printed fixture spell rules.'};
  const h=setup(stage==='Spells'?[{key:'spells',entries:[{entryId:profile.entryId,name:profile.name,group:'Arcane cantrips',details:{level:0,types:'conjuration, cantrip',description:profile.source}}]}]:[],{races:[],classes:[localOwner('owner','Fixture owner',stage==='Feats'?[feature]:[])],spellProgressions:stage==='Spells'?[profile]:[],automation:{sources:{[option.id]:{choices:[{key:'detail',label:'Upgrade detail',type:'text',count:1}]}}}}),c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';
  const groupId=stage==='Spells'?profile.id:feature.choices[0].id;c.build.choices[groupId]=[option.id];if(stage==='Spells')c.spells=[{id:'owned-fixture-spell',entryId:profile.entryId,name:profile.name,prepared:true}];
  const derived=h.rules.derive(c),source=derived.featPlan.sources.find(source=>source.optionId===option.id);assert.ok(source);assert.notEqual(source.parent,'Feat','stage classification cannot rely on feat source type');assert.deepEqual(plain(derived.featPlan.specs[source.id].missing),['Upgrade detail']);
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});const link=checklistActions(h.shows.at(-1)[1]).find(button=>button.dataset.sourceId===source.id);assert.ok(link);assert.equal(link.dataset.builderStage,stage);assert.equal(link.dataset.taskId,groupId);h.builder.handleAction(link.dataset.action,link);assert.match(h.shows.at(-1)[0],new RegExp(stage));assert.ok(h.shows.at(-1)[1].includes('data-feat-id="'+source.id+'"'));h.builder.cancel();
});

test('completion checklist labels distinct standalone roots without inventing repeated-pick numbers',()=>{
  const features=['first-root','second-root'].map((id,index)=>({id,name:'Standalone fixture '+(index+1),level:1,details:'Supply its detail.',choices:[],automation:{choices:[{key:'detail',label:'Root detail '+(index+1),type:'text',count:1}]}}));
  const h=setup([],{races:[],classes:[localOwner('owner','Fixture owner',features)]}),c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});
  const links=checklistActions(h.shows.at(-1)[1]);assert.equal(links.length,features.length);for(const feature of features){const link=links.find(button=>button.dataset.sourceId===feature.id);assert.ok(link);assert.doesNotMatch(link.text,/\bPick \d+/,'unrelated roots have no occurrence label');assert.equal(link.dataset.taskId,'source:'+feature.id);}h.builder.cancel();
});

test('completion checklist keeps a feat-granting root detail reachable beside its completed granted feat',()=>{
  const rootFeature={id:'root-bonus',name:'Fixture bonus feat source',level:1,details:'Choose the root detail and a feat.',grantsFeat:1,choices:[],automation:{choices:[{key:'root-detail',label:'Root grant detail',type:'text',count:1}]}};
  const feat={entryId:'complete-fixture-feat',name:'Complete fixture feat',group:'Fixture feats',details:{description:'No decisions required.',requirements:[]},automation:{repeatLimit:1,abilityIncrease:false,choices:[]}};
  const h=setup([{key:'feats',entries:[feat]}],{races:[],classes:[localOwner('owner','Fixture owner',[rootFeature])]}),c=h.rules.enable(h.State.createCharacter());c.build.classId='owner';const featGroup=h.rules.derive(c).choices.find(group=>group.kind==='feat');assert.ok(featGroup);c.build.choices[featGroup.id]=[feat.entryId];assert.deepEqual(plain(h.rules.derive(c).featPlan.specs[rootFeature.id].missing),['Root grant detail']);
  h.builder.start(c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});const link=checklistActions(h.shows.at(-1)[1]).find(button=>button.dataset.sourceId===rootFeature.id);assert.ok(link,'the root detail is reachable even though its granted feat group uses a different source type');assert.equal(link.dataset.builderStage,'Feats');assert.equal(link.dataset.taskId,featGroup.id);h.builder.handleAction(link.dataset.action,link);assert.ok(h.shows.at(-1)[1].includes('data-feat-id="'+rootFeature.id+'"'));h.builder.cancel();
});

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
