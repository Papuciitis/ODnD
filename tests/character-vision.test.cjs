'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=x=>JSON.parse(JSON.stringify(x));
const sight=(key='night',feet=60,extra={})=>({key,kind:'darkvision',range:{mode:'feet',feet},operation:'grant',activation:'automatic',...extra});
const definition=extra=>({choices:[],effects:[],grants:[],baseGrants:[],...extra});
function setup(){
 const browser=vm.createContext({crypto:require('node:crypto').webcrypto});
 for(const name of ['magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-selections','character-training','character-automation','character-feats','character-rules','character-checks','character-vision']){
  const file=path.join(root,'web',name+'.js');if(fs.existsSync(file))vm.runInContext(fs.readFileSync(file,'utf8'),browser);
 }
 return browser;
}
function inventoryHarness(rows,inventory,section='items'){
 const b=setup(),catalog=[{key:section,entries:rows}],c={level:5,conditions:[],inventory,spells:[],features:[]},d={abilities:{wis:16},skillRanks:{},classProgressions:[]};
 return {b,c,d,catalog,derive:()=>b.CharacterVision?.derive(c,d,catalog,{})};
}
function featureHarness(records){
 const b=setup(),feature={id:'gift',name:'A source',level:1,choices:[]},metadata={races:[],archetypes:[],classes:[{id:'class',name:'Class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[feature]}],automation:{sources:{gift:definition({vision:records})}}},catalog=[{key:'items',entries:[]},{key:'spells',entries:[]}];
 const rules=b.CharacterRules.create(metadata,catalog),c=rules.enable(b.CharacterState.normalizeCharacter({level:5}));c.build.classId='class';
 return {b,c,metadata,catalog,feature,rules,derive:()=>b.CharacterVision?.derive(c,rules.derive(c),catalog,metadata)};
}
const feet=result=>result?.automaticSenses && Array.from(result.automaticSenses,sense=>sense.range.feet);

test('all supported sense modalities retain their identity and only full visual channels reveal terrain',()=>{
 const kinds=['darkvision','truesight','blindsight','echosight','tremorsense','lifesight','aurasight','heatvision','lowlight','scent','bloodsense','movement','woodsense','websense','etherealsight','mistsight','darksight','see-invisible'];
 const terrain=new Set(['darkvision','darksight','truesight','blindsight','echosight']),h=featureHarness(kinds.map(kind=>sight(kind,30,{kind}))),result=h.derive();
 assert.deepEqual(plain(result.automaticSenses.map(row=>row.kind)),kinds);assert.equal(result.unresolved.length,0);
 for(const row of result.automaticSenses)assert.equal(row.revealsTerrain,terrain.has(row.kind),row.kind);
 assert.deepEqual(Object.keys(result),['automaticSenses','activatableSenses','lightSources','unresolved']);
});

test('Blind Oracle grows after first character level, including other classes, and requires a current selection',()=>{
 const h=featureHarness([]);h.feature.choices=[{id:'ways',label:'Ways',count:2,options:[{id:'oracle',name:'Blind Oracle',automationId:'oracle'},{id:'other',name:'Other'}]}];
 h.metadata.classes.push({...h.metadata.classes[0],id:'second',name:'Second class',features:[]});
 h.metadata.automation.sources.oracle=definition({vision:[sight('blind-oracle-aura',40,{kind:'aurasight',feetPerCharacterLevel:5}),sight('blind-oracle-echo',120,{kind:'echosight',feetPerCharacterLevel:20,constraints:{hearing:true}})]});
 h.c.level=1;h.c.build.choices.ways=['oracle'];let result=h.derive();assert.deepEqual(feet(result),[40,120]);assert.equal(result.normalVision,false);
 h.c.level=2;assert.deepEqual(feet(h.derive()),[45,140]);
 h.c.level=12;h.c.build.classOrder=['class',...Array(11).fill('second')];
 assert.deepEqual(plain(h.rules.derive(h.c).classProgressions.map(row=>row.level)),[1,11]);
 h.c.build.choices.ways=['oracle','oracle'];result=h.derive();assert.deepEqual(feet(result),[95,340]);assert.equal(result.normalVision,false);
 for(const row of result.automaticSenses){
  assert.equal(row.sources.length,1);assert.equal(row.sources[0].range.feet,row.range.feet);
  assert.ok(!Object.hasOwn(row.sources[0],'feetPerCharacterLevel'));
 }
 assert.deepEqual(plain(result.automaticSenses[1].constraints),{hearing:true});
 const d=h.rules.derive(h.c);d.featPlan.vision.push(...plain(d.featPlan.vision));const before=JSON.stringify(d.featPlan.vision);
 assert.deepEqual(feet(h.b.CharacterVision.derive(h.c,d,h.catalog,h.metadata)),[95,340]);assert.equal(JSON.stringify(d.featPlan.vision),before);
 const restored=h.b.CharacterState.importCharacter(h.b.CharacterState.exportCharacter(h.c));Object.assign(h.c,restored);assert.deepEqual(feet(h.derive()),[95,340]);
 h.c.level=3;h.c.build.choices.ways=['unknown','oracle'];assert.deepEqual(feet(h.derive()),[50,160]);
 h.c.build.choices.ways=['other'];assert.equal(Object.hasOwn(h.derive(),'normalVision'),false);assert.deepEqual(feet(h.derive()),[]);
 h.c.build.choices.ways=['oracle'];h.c.build.classOrder=[];h.c.build.classId='second';assert.equal(Object.hasOwn(h.derive(),'normalVision'),false);assert.deepEqual(feet(h.derive()),[]);
});

test('character level growth cannot stack repeated grants or extend a stronger unrelated grant',()=>{
 const h=featureHarness([sight('other-aura',100,{kind:'aurasight'})]),d=h.rules.derive(h.c);
 d.featPlan.vision.push(...['first','second'].map(source=>({...sight('growing',40,{kind:'aurasight',feetPerCharacterLevel:5}),source,sourceName:'Repeated',declarationEntryId:'growing'})));
 let result=h.b.CharacterVision.derive(h.c,d,h.catalog,h.metadata);assert.deepEqual(feet(result),[100]);
 d.featPlan.vision=d.featPlan.vision.filter(row=>row.key!=='other-aura');result=h.b.CharacterVision.derive(h.c,d,h.catalog,h.metadata);assert.deepEqual(feet(result),[60]);
 assert.deepEqual(plain(result.automaticSenses[0].sources.map(row=>row.range.feet)),[60,60]);
 d.featPlan.vision.reverse();assert.deepEqual(plain(h.b.CharacterVision.derive(h.c,d,h.catalog,h.metadata).automaticSenses.map(row=>row.range)),[{mode:'feet',feet:60}]);
});

test('typed selected feature declarations reach the final plan and range projection',()=>{
 const h=featureHarness([sight()]),d=h.rules.derive(h.c);
 assert.deepEqual(plain(d.featPlan.vision || []),[{...sight(),source:'gift',sourceName:'A source',declarationEntryId:'gift'}]);
 assert.deepEqual(feet(h.derive()),[60]);assert.equal(h.derive().automaticSenses[0].revealsTerrain,true);
});

test('grants use maximum and explicit extensions add once without source-order dependence',()=>{
 const h=featureHarness([sight('one'),sight('two'),sight('extension',30,{operation:'extend'})]);
 assert.deepEqual(feet(h.derive()),[90]);
 const records=h.metadata.automation.sources.gift.vision;records.reverse();assert.deepEqual(feet(h.derive()),[90]);
 h.metadata.automation.sources.gift.vision=[sight('one'),sight('two')];assert.deepEqual(feet(h.derive()),[60]);
});

test('gain-or-extend supplies its printed fallback and extends an existing base',()=>{
 const h=featureHarness([sight('fallback',120,{operation:'gain-or-extend'})]);assert.deepEqual(feet(h.derive()),[120]);
 h.metadata.automation.sources.gift.vision.push(sight('base',30));assert.deepEqual(feet(h.derive()),[150]);
 h.metadata.automation.sources.gift.vision=[sight('one',120,{operation:'gain-or-extend'}),sight('two',60,{operation:'gain-or-extend'}),sight('extra',30,{operation:'extend'})];
 assert.deepEqual(feet(h.derive()),[210]);h.metadata.automation.sources.gift.vision.reverse();assert.deepEqual(feet(h.derive()),[210]);
});

test('distinct selected occurrence owners extend once each and inactive owner answers stay dormant',()=>{
 const h=featureHarness([]),cls=h.metadata.classes[0];
 cls.features.push(...[2,6].map(level=>({id:'benefit-'+level,name:'Repeated benefit',level,choices:[{id:'choice-'+level,label:'Benefit',count:1,options:[{id:'shared-option',name:'The same printed benefit',automationId:'shared-option'}]}]})));
 h.metadata.automation.sources['shared-option']=definition({vision:[sight('night',120,{operation:'gain-or-extend'})]});
 h.c.build.choices['choice-2']=['shared-option'];h.c.build.choices['choice-6']=['shared-option'];
 assert.deepEqual(feet(h.derive()),[120]);h.c.level=6;assert.deepEqual(feet(h.derive()),[240]);
 h.metadata.automation.sources.gift.vision=[sight('base',30)];assert.deepEqual(feet(h.derive()),[270]);
 const before=JSON.stringify(h.c),d=h.rules.derive(h.c);d.featPlan.vision.push(...plain(d.featPlan.vision));
 assert.deepEqual(feet(h.b.CharacterVision.derive(h.c,d,h.catalog,h.metadata)),[270]);assert.deepEqual(feet(h.derive()),[270]);assert.equal(JSON.stringify(h.c),before);
 h.c.level=5;assert.deepEqual(feet(h.derive()),[150]);h.c.build.classId='';assert.deepEqual(feet(h.derive()),[]);
 assert.deepEqual(h.c.build.choices['choice-6'],['shared-option']);h.c.build.classId='class';h.c.level=6;assert.deepEqual(feet(h.derive()),[270]);
});

test('extension-only and unspecified or unknown senses never invent terrain visibility',()=>{
 const h=featureHarness([sight('extension',30,{operation:'extend'}),sight('perfect',60,{kind:'truesight',range:{mode:'unknown'}}),sight('unbounded',60,{kind:'lifesight',range:{mode:'unbounded'}}),sight('aura',30,{kind:'unmapped-sense'})]),result=h.derive();
 assert.deepEqual(feet(result),[]);assert.deepEqual(plain(result?.unresolved?.map(row=>row.reason).sort()),['extension-without-base','unknown-range','unbounded-range','unsupported-sense'].sort());
 assert.ok(result.unresolved.every(row=>row.revealsTerrain===false));
});

test('conditional selections and facets project only current validated answers',()=>{
 const h=featureHarness([]),rule=h.metadata.automation.sources.gift;
 rule.choices=[{key:'mode',label:'Mode',type:'select',count:1,options:[{id:'on',name:'On'}],when:{level:6,basis:'character'}}];
 rule.vision=[sight('gated',30,{when:{choice:'mode',includes:'on'}})];h.c.build.featChoices.gift={mode:['on']};
 assert.deepEqual(feet(h.derive()),[]);h.c.level=6;assert.deepEqual(feet(h.derive()),[30]);h.c.build.featChoices.gift.mode=['removed'];assert.deepEqual(feet(h.derive()),[]);
 // Borrowed facets must use the active spec rather than dormant stored answers.
 const leaf={id:'leaf',name:'Leaf',automation:definition({facets:{sight:definition({vision:[sight('borrowed',45)]})}})};
 const source={id:'borrower',name:'Borrower',automation:definition({choices:[{key:'pick',label:'Pick',type:'core-option',count:1,availability:'catalog',project:'sight',groups:[{groupId:'g',options:[leaf]}]}]})};
 const ctx={c:{level:6,build:{featChoices:{borrower:{pick:['leaf']}}},spells:[]},d:{choices:[],features:[]},metadata:{},catalog:[],spells:[]};
 let spec=h.b.CharacterFeats.specification(source,ctx);assert.equal(h.b.CharacterAutomation.project(source,spec,ctx,{}).vision[0].range.feet,45);
 source.automation.choices[0].when={level:7,basis:'character'};spec=h.b.CharacterFeats.specification(source,ctx);assert.deepEqual(plain(h.b.CharacterAutomation.project(source,spec,ctx,{}).vision),[]);
});

test('repeatable borrowed facets retain each validated occurrence and ignore duplicate traversal',()=>{
 const b=setup(),leaf={id:'leaf',name:'Repeatable leaf',repeatLimit:2,automation:definition({facets:{sight:definition({vision:[sight('night',120,{operation:'gain-or-extend'})]})}})};
 const source={id:'borrower',name:'Borrower',automation:definition({choices:[{key:'pick',label:'Pick',type:'core-option',count:2,availability:'catalog',project:'sight',groups:[{groupId:'g',options:[leaf]}]}]})};
 const c={level:6,build:{featChoices:{borrower:{pick:['leaf','leaf']}}},spells:[],inventory:[],conditions:[]},ctx={c,d:{choices:[],features:[]},metadata:{},catalog:[],spells:[]};
 const projected=()=>b.CharacterAutomation.project(source,b.CharacterFeats.specification(source,ctx),ctx,{});
 const result=()=>b.CharacterVision.derive(c,{featPlan:{vision:projected().vision,spells:[]}},[],{});
 let current=result();assert.deepEqual(feet(current),[240]);assert.equal(current.automaticSenses[0].sources.length,2);
 const ids=Array.from(current.automaticSenses[0].sources,row=>row.id);assert.equal(new Set(ids).size,2);
 const records=projected().vision;current=b.CharacterVision.derive(c,{featPlan:{vision:[...records,...plain(records)],spells:[]}},[],{});assert.deepEqual(feet(current),[240]);
 c.build.featChoices.borrower.pick=['','leaf'];current=result();assert.deepEqual(feet(current),[120]);assert.equal(current.automaticSenses[0].sources[0].id,ids[1]);
 c.build.featChoices.borrower.pick=['unknown','leaf'];assert.deepEqual(feet(result()),[120]);
 source.automation.choices[0].when={level:7,basis:'character'};assert.deepEqual(feet(result()),[]);assert.deepEqual(c.build.featChoices.borrower.pick,['unknown','leaf']);
 delete source.automation.choices[0].when;c.build.featChoices.borrower.pick=['leaf','leaf'];
 const record=leaf.automation.facets.sight.vision[0];record.activation='manual';record.activationKey='same-concept';
 const manual=result().activatableSenses;assert.equal(manual.length,2);assert.equal(new Set(manual.map(row=>row.activationId)).size,2);
 assert.deepEqual(plain(manual.map(row=>JSON.parse(row.sourceId))),[['borrower','projection','pick','g','leaf',0],['borrower','projection','pick','g','leaf',1]]);
 assert.deepEqual(plain(manual.map(row=>row.ownerSourceId)),['borrower','borrower']);
 assert.deepEqual(plain(manual.map(row=>JSON.parse(row.activationId))),[[manual[0].sourceId,'leaf','same-concept'],[manual[1].sourceId,'leaf','same-concept']]);
});

test('definition prerequisites and each record when use current derived context',()=>{
 const h=featureHarness([sight('night',30,{when:{ability:'wis',minimum:14}})]);h.c.abilities.wis=10;assert.deepEqual(feet(h.derive()),[]);
 h.c.abilities.wis=16;assert.deepEqual(feet(h.derive()),[30]);h.metadata.automation.sources.gift.prerequisites={class:'Absent',level:1};assert.deepEqual(feet(h.derive()),[]);
});

test('active source traversal keeps mundane base before unattuned magic and current conditions',()=>{
 const b=setup(),base={entryId:'base',name:'Torch-like base',group:'Tools',details:{},automation:definition({vision:[sight('glow',20,{kind:'light',activation:'manual'})]})},magic={entryId:'magic',name:'Magic torch',group:'Rare',details:{base_item:'Torch-like base',attunement:'Yes'},automation:definition({vision:[sight('glow',60)]})},condition={entryId:'condition',name:'Current state',group:'States',details:{},automation:definition({vision:[sight('state',15)]})};
 const catalog=[{key:'items',entries:[base]},{key:'magic-items',entries:[magic]},{key:'conditions',entries:[condition]}],c={level:1,conditions:['Current state','condition','Current state for a while'],inventory:[{id:'held',entryId:'magic',equipped:true,quantity:1,attuned:false}],spells:[]};
 const before=JSON.stringify({c,catalog}),sources=b.CharacterChecks.activeSources?.(c,catalog);
 assert.deepEqual(plain(sources?.map(row=>[row.declarationEntryId,row.binding?.id])),[['condition',null],['base','held']]);
 let result=b.CharacterVision?.derive(c,{},catalog,{});assert.deepEqual(feet(result),[15]);assert.equal(result.lightSources[0].range.feet,20);
 c.inventory[0].attuned=true;result=b.CharacterVision.derive(c,{},catalog,{});assert.deepEqual(feet(result),[60]);assert.notEqual(result.lightSources[0].id,result.automaticSenses[0].sources.find(row=>row.declarationEntryId==='magic').id);
 c.inventory[0].attuned=false;assert.equal(JSON.stringify({c,catalog}),before);
 c.inventory[0].quantity=0;assert.equal(b.CharacterVision.derive(c,{},catalog,{}).lightSources.length,0);c.inventory[0].quantity=1;c.inventory[0].equipped=false;assert.equal(b.CharacterVision.derive(c,{},catalog,{}).lightSources.length,0);
});

test('manual sheets support equipped lights without acquiring build state or generic effects',()=>{
 const h=inventoryHarness([{entryId:'torch',name:'Torch',group:'Tools',details:{},automation:definition({vision:[sight('light',20,{kind:'light',activation:'manual'})],effects:[{add:{hpFlat:999}}]})}],[{id:'first',entryId:'torch',equipped:true,quantity:1}]);
 const before=JSON.stringify(h.c),result=h.derive();assert.equal(result?.lightSources?.[0]?.range.feet,20);assert.equal(result.automaticSenses.length,0);assert.equal(JSON.stringify(h.c),before);assert.equal(h.c.build,undefined);
});

test('binding plus declaration plus local key distinguish base magic and repeated inventory copies',()=>{
 const h=inventoryHarness([{entryId:'torch',name:'Torch',group:'Tools',details:{},automation:definition({vision:[sight('light',20,{kind:'light',activation:'manual'})]})}],[{id:'first',entryId:'torch',equipped:true},{id:'second',entryId:'torch',equipped:true}]),result=h.derive();
 assert.equal(new Set(result?.lightSources?.map(row=>row.id)).size,2);
 assert.deepEqual(plain(result.lightSources.map(row=>JSON.parse(row.id))),[['first','torch','light'],['second','torch','light']]);
 const d={featPlan:{vision:[{...sight('once',30,{operation:'extend'}),source:'one',sourceName:'One',declarationEntryId:'one'},{...sight('once',30,{operation:'extend'}),source:'one',sourceName:'One',declarationEntryId:'one'},{...sight('base',60),source:'base',sourceName:'Base',declarationEntryId:'base'}]}};
 assert.deepEqual(feet(h.b.CharacterVision.derive(h.c,d,h.catalog,{})),[90]);
});

test('known temporary spell declarations remain manual and disappear when unlearned',()=>{
 const h=inventoryHarness([{entryId:'spell',name:'Temporary sight',group:'Rank',details:{},automation:definition({vision:[sight('magic',120)]})}],[],'spells');
 assert.deepEqual(feet(h.derive()),[]);assert.equal(h.derive().activatableSenses.length,0);
 h.c.spells=[{id:'known',entryId:'spell'}];let result=h.derive();assert.deepEqual(feet(result),[]);assert.equal(result.activatableSenses[0].range.feet,120);assert.equal(result.activatableSenses[0].activation,'manual');
 h.c.spells=[];result=h.derive();assert.equal(result.activatableSenses.length,0);
});

test('a removed class or dormant generated spell cannot expose a temporary capability',()=>{
 const h=inventoryHarness([{entryId:'spell',name:'Temporary sight',group:'Mystic spells',details:{lvl:1},automation:definition({vision:[sight('magic',120)]})}],[],'spells');
 h.c.build={enabled:true,featChoices:{}};h.c.spells=[{id:'old-class',entryId:'spell',classId:'removed'},{id:'old-grant',entryId:'spell',featSource:'dormant'}];
 h.d.featPlan={spells:[]};h.d.classProgressions=[];h.d.castings=[];
 assert.equal(h.derive()?.activatableSenses?.length,0);
 h.d.featPlan.spells=[{id:'current-grant',entryId:'spell',featSource:'current'}];assert.equal(h.derive().activatableSenses.length,1);
 h.d.featPlan.sacrificedSpells=['spell'];assert.equal(h.derive().activatableSenses.length,0);
});

test('current casting eligibility controls class spell capabilities at the current learning level',()=>{
 const h=inventoryHarness([{entryId:'spell',name:'Temporary sight',group:'Mystic spells',details:{lvl:1},automation:definition({vision:[sight('magic',120)]})}],[],'spells');
 h.c.build={enabled:true,featChoices:{}};h.c.spells=[{id:'known',entryId:'spell',classId:'caster'}];
 h.d.castings=[{classId:'caster',profile:{tradition:'mystic'},maxLearnLevel:1,knownSpells:1,spellbookCount:null,cantrips:0}];
 assert.equal(h.derive().activatableSenses.length,1);h.d.castings[0].maxLearnLevel=0;assert.equal(h.derive().activatableSenses.length,0);
 h.d.castings[0].maxLearnLevel=1;h.d.castings[0].classId='replacement';assert.equal(h.derive().activatableSenses.length,0);
});

test('permanent spell upgrades require current owned spell and current selected upgrade',()=>{
 const h=featureHarness([]),entry={entryId:'spell',name:'Lifesight-like spell',group:'Mystic spells',details:{lvl:1},automation:definition({vision:[sight('temporary',60,{activation:'manual'})]})};
 h.catalog[1].entries.push(entry);h.metadata.spellProgressions=[{id:'spell-upgrades',name:'Spell',entryId:'spell',kind:'spell',levels:[1,2],automatic:[],source:'Upgrade text',options:[{id:'permanent',name:'Permanent sight',repeatLimit:null,automationId:'permanent'}]}];
 h.metadata.automation.sources.permanent=definition({vision:[sight('night',60)]});
 h.c.spells=[{id:'known',entryId:'spell'}];h.c.build.choices['spell-upgrades']=['permanent','permanent'];
 // A current feature grant owns this spell without needing a class slot pool.
 h.metadata.automation.sources.gift=definition({choices:[{key:'spell',label:'Spell',type:'spell',level:1,traditions:['mystic'],count:1,grantSpell:{ability:'wis',resource:'manual'}}]});h.c.build.featChoices.gift={spell:['spell']};
 assert.deepEqual(feet(h.derive()),[60]);assert.equal(h.derive().automaticSenses[0].sources.length,2);h.c.build.choices['spell-upgrades']=[];assert.deepEqual(feet(h.derive()),[]);
 h.c.build.choices['spell-upgrades']=['permanent'];h.c.build.featChoices.gift.spell=[];assert.deepEqual(feet(h.derive()),[]);
});

test('unselected native choice leaves never grant a sibling sense',()=>{
 const h=featureHarness([]);h.feature.choices=[{id:'traits',label:'Trait',count:1,options:[{id:'night-leaf',name:'Night',automationId:'night-leaf'},{id:'other',name:'Other'}]}];
 h.metadata.automation.sources['night-leaf']=definition({vision:[sight('leaf',30)]});
 h.c.build.choices.traits=['other'];assert.deepEqual(feet(h.derive()),[]);
 h.c.build.choices.traits=['night-leaf'];assert.deepEqual(feet(h.derive()),[30]);h.c.build.classId='';assert.deepEqual(feet(h.derive()),[]);
});

test('constrained nonvisual senses remain separate from visual terrain ranges',()=>{
 const h=featureHarness([sight('echo',30,{kind:'blindsight',constraints:{hearing:true}}),sight('ground',60,{kind:'tremorsense',constraints:{grounded:true}}),sight('plain',15),sight('limited',90,{constraints:{hearing:true}})]),result=h.derive();
 assert.deepEqual(feet(result),[30,60,15,90]);assert.deepEqual(plain(result.automaticSenses.map(row=>row.revealsTerrain)),[true,false,true,true]);
 assert.equal(result.automaticSenses[0].constraints.hearing,true);assert.equal(result.automaticSenses[1].constraints.grounded,true);
});

test('light bands retain outer boundaries without inventing unspecified intensity',()=>{
 const h=inventoryHarness([{entryId:'lamp',name:'Lamp',group:'Tools',details:{},automation:definition({vision:[sight('lamp',40,{kind:'light',activation:'manual',bands:[{key:'bright',range:{mode:'feet',feet:20}},{key:'dim',range:{mode:'feet',feet:40}}]})]})}],[{id:'lamp',entryId:'lamp',equipped:true}]),result=h.derive();
 assert.equal(result?.lightSources?.[0]?.range.feet,40);assert.deepEqual(plain(result.lightSources[0].bands.map(row=>row.range.feet)),[20,40]);
 delete h.catalog[0].entries[0].automation.vision[0].bands;assert.equal(h.derive().lightSources[0].bands,undefined);
});

test('manual light tier changes retain activation identity while source removal removes availability',()=>{
 const tiers=[
  sight('low',40,{kind:'light',activation:'manual',activationKey:'votive',when:{not:{level:5,basis:'character'}},bands:[{key:'bright',range:{mode:'feet',feet:20}},{key:'dim',range:{mode:'feet',feet:40}}]}),
  sight('middle',60,{kind:'light',activation:'manual',activationKey:'votive',when:{all:[{level:5,basis:'character'},{not:{level:9,basis:'character'}}]},bands:[{key:'bright',range:{mode:'feet',feet:30}},{key:'dim',range:{mode:'feet',feet:60}}]}),
  sight('high',80,{kind:'light',activation:'manual',activationKey:'votive',when:{level:9,basis:'character'},bands:[{key:'bright',range:{mode:'feet',feet:40}},{key:'dim',range:{mode:'feet',feet:80}}]})];
 const h=featureHarness(tiers),snapshots=[];
 for(const level of [1,5,9]){h.c.level=level;const lights=h.derive().lightSources;assert.equal(lights.length,1);snapshots.push(lights[0]);}
 assert.deepEqual(snapshots.map(row=>row.range.feet),[40,60,80]);assert.deepEqual(snapshots.map(row=>plain(row.bands.map(band=>band.range.feet))),[[20,40],[30,60],[40,80]]);
 assert.deepEqual(snapshots.map(row=>row.activationId),['["gift","gift","votive"]','["gift","gift","votive"]','["gift","gift","votive"]']);
 assert.equal(new Set(snapshots.map(row=>row.id)).size,3);
 h.c.level=1;assert.equal(h.derive().lightSources[0].activationId,snapshots[0].activationId);h.c.build.classId='';assert.equal(h.derive().lightSources.length,0);
});

test('manual activation identities isolate inventory instances and base versus magical declarations',()=>{
 const b=setup(),base={entryId:'base',name:'Lamp',group:'Tools',details:{},automation:definition({vision:[sight('low',20,{kind:'light',activation:'manual',activationKey:'glow'})]})},magic={entryId:'magic',name:'Magic lamp',group:'Rare',details:{base_item:'Lamp',attunement:'Yes'},automation:definition({vision:[sight('high',40,{kind:'light',activation:'manual',activationKey:'glow'})]})};
 const catalog=[{key:'items',entries:[base]},{key:'magic-items',entries:[magic]}],c={level:1,spells:[],inventory:[{id:'one',entryId:'magic',equipped:true,quantity:1,attuned:true},{id:'two',entryId:'magic',equipped:true,quantity:1,attuned:true}]};
 let lights=b.CharacterVision.derive(c,{},catalog,{}).lightSources;
 assert.deepEqual(plain(lights.map(row=>JSON.parse(row.activationId))),[['one','base','glow'],['one','magic','glow'],['two','base','glow'],['two','magic','glow']]);
 assert.equal(new Set(lights.map(row=>row.activationId)).size,4);c.inventory[0].attuned=false;lights=b.CharacterVision.derive(c,{},catalog,{}).lightSources;assert.equal(lights.some(row=>row.activationId==='["one","magic","glow"]'),false);
 c.inventory=[];assert.equal(b.CharacterVision.derive(c,{},catalog,{}).lightSources.length,0);
 const h=inventoryHarness([base],[{id:'ordinary',entryId:'base',equipped:true}]);delete base.automation.vision[0].activationKey;
 const single=h.derive().lightSources[0];assert.equal(single.activationId,single.id);
});
