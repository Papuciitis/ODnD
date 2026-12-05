'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=x=>JSON.parse(JSON.stringify(x));
const sourceFeats=require('./helpers/catalog.cjs')().find(section=>section.key==='feats').entries;
const sourceRequirements=name=>sourceFeats.find(entry=>entry.name===name).details.requirements;
function fixture(level=3){
 const b=vm.createContext({crypto:require('node:crypto').webcrypto});
 for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),b);
 const profile=(tradition,kind='spell')=>({tradition,mode:'leveled',progression:[{level:1,cantrips:kind==='spell'?0:1,knownSpells:kind==='cantrip'?0:1,slots:kind==='cantrip'?[]:[{level:1,max:1}]},{level:3,cantrips:1,knownSpells:2,slots:[{level:1,max:2},{level:2,max:1}]}]});
 const cls={id:'renamed-class',name:'Renamed owner',hitDie:'d8',saves:[],proficiencies:{},archetypeLevels:[],features:[],casting:profile('arcane')};
 const metadata={classes:[cls],races:[],archetypes:[],spellProgressions:[]},catalog=[{key:'classes',entries:[{name:cls.name}]},{key:'feats',entries:[]},{key:'spells',entries:[]},{key:'items',entries:[]}];
 const rules=b.CharacterRules.create(metadata,catalog),c=rules.enable(b.CharacterState.normalizeCharacter({level}));c.build.classId=cls.id;
 const derive=()=>rules.derive(c),facts=(at=level,d=derive())=>b.CharacterPrerequisites.context(c,d,catalog,at,d.abilities,metadata),evaluate=(requirements,at=level,d)=>b.CharacterPrerequisites.evaluate({details:{requirements}},facts(at,d));
 return {b,c,cls,metadata,catalog,rules,derive,facts,evaluate,profile};
}
const casting=(kind='spell',traditions=[])=>({text:'Original casting requirement.',casting:{kind,traditions}});

test('typed casting keeps kind and tradition while unknown casting prose stays unresolved',()=>{
 const h=fixture(1);
 assert.equal(h.evaluate(casting('spell',['arcane'])).eligible,true);
 assert.equal(h.evaluate(casting('cantrip',['arcane'])).eligible,false);
 assert.equal(h.evaluate(casting('spell',['occult'])).eligible,false);
 h.cls.casting=h.profile('occult','cantrip');
 assert.equal(h.evaluate(casting('either',['occult'])).eligible,true);
 assert.equal(h.evaluate(casting('spell',['occult'])).eligible,false);
 for(const text of ['Ability to cast 9th-level occult spells','Ability to cast stellar spells','Ability to cast occult spells while petrified','Ability to summon or conjure creatures','A damage-dealing ability with a rest die cost or a per rest or long rest use count.']){
  const result=h.evaluate(text);assert.equal(result.eligible,false,text);assert.deepEqual(plain(result.unresolved),[text]);
 }
});

test('nested declared alternatives display the original sentence once and confirmations authorize only their own clause',()=>{
 const h=fixture(1),label='One qualifying damage ability.',text='13 Intelligence and either training or one qualifying ability.';
 const req={text,all:['13 Intelligence',{any:['proficiency with Arcana',{confirm:label}]}]};
 assert.deepEqual(plain(h.b.CharacterPrerequisites.confirmations({details:{requirements:[req]}})),[label]);
 h.c.build.qualifications=[label];assert.equal(h.evaluate(req).eligible,false);
 h.c.abilities.int=13;let result=h.evaluate(req);assert.equal(result.eligible,true);assert.deepEqual(plain(result.requirements),[text]);
 h.c.build.qualifications=[];assert.equal(h.evaluate(req).eligible,false);
 h.c.training.skills.Arcana=1;assert.equal(h.evaluate(req).eligible,true);
 h.c.abilities.int=12;assert.equal(h.evaluate(req).eligible,false);
 assert.equal(h.evaluate(label).eligible,false);
 for(const bad of [{text,casting:{kind:'spell',traditions:['stellar']}},{text,casting:{kind:'spell',traditions:[],damage:'cold'}},{text,all:[]},{text,all:['None'],any:['None']},{text,any:['None'],unexpected:true},{confirm:' '}])assert.equal(h.evaluate(bad).eligible,false,JSON.stringify(bad));
 assert.equal(h.evaluate(Array(101).fill('None')).eligible,false,'oversized root lists fail closed');
});

test('a casting profile with no capacity at the cutoff cannot authorize its future spellbook',()=>{
 const h=fixture(3);h.cls.casting={...h.profile('arcane'),startingSpellbook:{base:2,ability:'int',spellLevel:1},progression:[{level:3,knownSpells:2,cantrips:1,slots:[{level:1,max:1}]}]};
 assert.equal(h.evaluate(casting('spell',['arcane']),1).eligible,false);
 assert.equal(h.evaluate(casting('spell',['arcane']),3).eligible,true);
});

test('class spell ownership and per-owner spell limits use the prerequisite cutoff',()=>{
 const h=fixture(5),later={...h.cls,id:'later',name:'Renamed secondary',casting:h.profile('mystic')};h.metadata.classes.push(later);h.catalog[0].entries.push({name:later.name});
 h.c.build.classOrder=[h.cls.id,later.id,later.id,later.id,later.id];
 const spell={entryId:'secondary-spell',name:'Renamed secondary spell',group:'Mystic spells',details:{lvl:2,effect:'Fixture.'}};h.catalog[2].entries.push(spell);h.c.spells=[{id:'owned',entryId:spell.entryId,name:spell.name,classId:later.id}];
 assert.equal(h.evaluate(casting('spell',['mystic']),1).eligible,false);
 assert.equal(h.evaluate(casting('spell',['mystic']),2).eligible,true);
 assert.deepEqual(plain(h.facts(1).spells),[]);
 assert.deepEqual(plain(h.facts(5).spells.map(x=>x.entryId)),['secondary-spell']);
 assert.deepEqual(plain(h.facts(2).spells),[],'secondary class still has only level-one spells');
 h.c.spells[0].classId='missing';assert.deepEqual(plain(h.facts().spells),[]);
 h.c.spells[0].classId='';assert.deepEqual(plain(h.facts(1).spells),[],'manual classless rows have no past ownership');
});

test('native option grants honor slot origins, pair completion and the caller acquisition boundary',()=>{
 const h=fixture(3);h.cls.casting=null;const d=h.derive();
 const entry={entryId:'gift-spell',name:'Renamed gift',group:'Arcane cantrips',details:{effect:'Fixture.'}};h.catalog[2].entries.push(entry);
 const group={id:'native',kind:'select',level:1,parent:'Renamed owner',selected:['ordinary','future'],selectedSlots:['ordinary','future'],sourceSlots:[0,1],slotOrigins:[{level:1,source:''},{level:3,source:''}],options:[{id:'ordinary',name:'Ordinary',ownDetails:'Remember routes.'},{id:'future',name:'Renamed gift',ownDetails:'Gain an arcane cantrip.'}]};d.choices.push(group);
 const source={id:'native:future',name:'Renamed gift',parent:'Feature',groupId:'native',optionId:'future',level:3};d.featPlan={sources:[source],spells:[{id:'gift-row',entryId:entry.entryId,featSource:source.id}]};
 assert.equal(h.evaluate(casting('cantrip',['arcane']),1,d).eligible,false);
 assert.equal(h.evaluate(casting('cantrip',['arcane']),3,d).eligible,true);
 group.pairComplete=false;assert.equal(h.evaluate(casting('cantrip',['arcane']),3,d).eligible,false);
 group.pairComplete=true;
 const scoped=h.b.CharacterPrerequisites.context(h.c,d,h.catalog,3,d.abilities,h.metadata,()=>false);
 assert.equal(h.b.CharacterPrerequisites.evaluate({details:{requirements:casting('cantrip',['arcane'])}},scoped).eligible,false);
 d.features.push({id:'own-feat',name:'Own feat',parent:'Feat',level:3,details:{description:'Gain a cantrip.'}});d.featPlan.spells[0].featSource='unavailable-own-feat';
 assert.equal(h.evaluate(casting('cantrip',['arcane']),3,d).eligible,false);
});

test('native cantrip upgrade eligibility requires an owned selectable unsacrificed profile',()=>{
 const h=fixture(3);h.cls.casting=null;
 const entry={entryId:'native-cantrip',name:'Renamed native cantrip',group:'Arcane cantrips',details:{effect:'Fixture.',upgrades:'* Arbitrary text.'}};h.catalog[2].entries.push(entry);h.c.spells=[{id:'manual-current',entryId:entry.entryId,name:entry.name}];
 const requirement={text:'upgradeable cantrip',nativeUpgrade:'cantrip'};
 assert.equal(h.evaluate(requirement).eligible,false,'asterisks alone are not native upgrades');
 const profile={entryId:entry.entryId,kind:'cantrip',options:[{id:'native-option'}],automatic:[],levels:[1]};h.metadata.spellProgressions.push(profile);
 assert.equal(h.evaluate(requirement).eligible,true);
 profile.kind='hex';assert.equal(h.evaluate(requirement).eligible,false);profile.kind='cantrip';
 entry.group='Occult hexes';assert.equal(h.evaluate(requirement).eligible,false,'an owned hex cannot become a cantrip through a mismatched profile');entry.group='Arcane cantrips';
 profile.options=[];assert.equal(h.evaluate(requirement).eligible,false);profile.options=[{id:'native-option'}];
 let d=h.derive();d.featPlan.sacrificedSpells=[entry.entryId];assert.equal(h.evaluate(requirement,3,d).eligible,false);
 h.c.spells=[];assert.equal(h.evaluate(requirement).eligible,false);
});

test('authored complex capability confirmations preserve their own independent ability and level requirements',()=>{
 const cases=[['Necromantic circle','Ability to cast necromancy spells',null,5],['Summoner specialization','ability to summon or conjure creatures','int',15],['Great warrior','A damage-dealing ability with a rest die cost or a per rest or long rest use count.'],['Greater summoning','ability to summon or bind a creature or object.','int',14],['Ice magic','ability to cast a cold damage-dealing spell or cantrip.','int',13],['Offering','Ability to cast a spell or cantrip with an HP cost as a component.'],['Offensive magic','ability to cast a cantrip or spell that has a spell attack or save.','int',13],['Stable magic','ability to cast a cantrip or spell that has a duration, or has a concentration requirement.','int',13],['Toxomancy','Ability to cast poison damage-dealing spells or cantrips.'],['Violent magic','ability to cast a cantrip or spell that deals damage.','cha',14]];
 for(const [name,label,ability,minimum] of cases){
  const h=fixture(6),req=sourceRequirements(name);h.c.abilities.int=20;h.c.abilities.cha=20;
  assert.equal(h.evaluate(req).eligible,false,name+' requires its confirmation');
  h.c.build.qualifications=['A different capability'];assert.equal(h.evaluate(req).eligible,false,name);
  h.c.build.qualifications=[label];assert.equal(h.evaluate(req).eligible,true,name+' accepts its exact confirmation');
  if(ability){h.c.abilities[ability]=minimum-1;assert.equal(h.evaluate(req).eligible,false,name+' still needs its ability minimum');}
  else if(minimum)assert.equal(h.evaluate(req,minimum-1).eligible,false,name+' still needs its level');
  h.c.build.qualifications=[];assert.equal(h.evaluate(req).eligible,false,name+' deactivates when unchecked');
 }
});

test('authored OR prerequisites preserve every alternative and independent numeric constraints',()=>{
 const h=fixture(3);h.cls.casting=null;
 h.catalog.push({key:'races',entries:['Human','Ginasi','Dwarf','Kobold','Goblin'].map(name=>({name}))},{key:'backgrounds',entries:['Cave dweller','Delver','Lurker','Mountain dweller','Underdark traveler','Unrelated'].map(name=>({name}))});
 const invoke=sourceRequirements('Invoke dark powers');h.c.abilities.int=13;
 assert.equal(h.evaluate(invoke).eligible,false);
 for(const skill of ['Arcana','Religion']){h.c.training.skills={[skill]:1};assert.equal(h.evaluate(invoke).eligible,true,skill+' is an independent route');h.c.abilities.int=12;assert.equal(h.evaluate(invoke).eligible,false,'mental score still required');h.c.abilities.int=13;}
 h.c.training.skills={};h.cls.casting=h.profile('occult');assert.equal(h.evaluate(invoke).eligible,true,'actual casting is the third route');h.c.abilities.int=12;assert.equal(h.evaluate(invoke).eligible,false);h.c.abilities.int=13;
 const sigils=sourceRequirements('Elemental sigils');h.cls.casting=null;h.c.ancestry='Ginasi';assert.equal(h.evaluate(sigils).eligible,true);h.c.ancestry='Human';assert.equal(h.evaluate(sigils).eligible,false);
 for(const tradition of ['arcane','mystic','occult']){h.cls.casting=h.profile(tradition);assert.equal(h.evaluate(sigils).eligible,true,tradition+' is an independent route');}h.cls.casting=h.profile('oath');assert.equal(h.evaluate(sigils).eligible,false);
 h.cls.casting=null;const cave=sourceRequirements('Cave explorer');
 for(const ancestry of ['Dwarf','Kobold','Goblin']){h.c.ancestry=ancestry;h.c.background='Unrelated';assert.equal(h.evaluate(cave).eligible,true,ancestry);}
 h.c.ancestry='Human';for(const background of ['Cave dweller','Delver','Lurker','Mountain dweller','Underdark traveler']){h.c.background=background;assert.equal(h.evaluate(cave).eligible,true,background);}
 h.c.background='Unrelated';assert.equal(h.evaluate(cave).eligible,false);
});

test('published casting declarations preserve excluded traditions and the printed occult requirement of More mystic spells known',()=>{
 const h=fixture(3);h.c.abilities.int=20;h.c.abilities.cha=20;
 const forbidden=sourceRequirements('Forbidden magic'),mystic=sourceRequirements('More mystic spells known');
 h.cls.casting=h.profile('occult');assert.equal(h.evaluate(forbidden).eligible,false);assert.equal(h.evaluate(mystic).eligible,true);
 for(const tradition of ['arcane','mystic','oath']){h.cls.casting=h.profile(tradition);assert.equal(h.evaluate(forbidden).eligible,true);assert.equal(h.evaluate(mystic).eligible,false);}
 h.c.abilities.int=11;assert.equal(h.evaluate(forbidden).eligible,false);
});

test('an earlier granted spell in the same feat group qualifies a later slot while its own grant cannot qualify itself',()=>{
 const h=fixture(3);h.cls.casting=null;h.cls.features.push({id:'gifts',name:'Renamed grants',level:1,details:'',choices:[],grantsFeat:2});
 const entry={entryId:'fixture-cantrip',name:'Renamed cantrip',group:'Arcane cantrips',details:{effect:'Fixture.'}};h.catalog[2].entries.push(entry);
 const grant={name:'Renamed provider',entryId:'provider',group:'Fixtures',details:{requirements:'None'},automation:{repeatLimit:1,abilityIncrease:false,choices:[{key:'learn',label:'Cantrip',type:'spell',count:1,level:0,traditions:['arcane'],grantSpell:{ability:'int',resource:'free'}}]}};
 const dependent={name:'Renamed followup',entryId:'followup',group:'Fixtures',details:{requirements:casting('cantrip',['arcane'])},automation:{repeatLimit:1,abilityIncrease:false,choices:[],effects:[{add:{hpFlat:2}}]}};
 h.catalog[1].entries.push(grant,dependent);h.c.build.choices['gifts:granted-feat']=['provider','followup'];h.c.build.featChoices['gifts:granted-feat:provider']={learn:[entry.entryId]};
 let d=h.derive();assert.ok(d.features.some(source=>source.entryId==='followup'),'earlier same-group provider qualifies the next slot');assert.equal(d.effects.hpFlat,2);
 h.c.build.choices['gifts:granted-feat']=['followup','provider'];d=h.derive();assert.ok(!d.features.some(source=>source.entryId==='followup'),'later slot cannot qualify an earlier acquisition');
 h.c.build.choices['gifts:granted-feat']=['provider'];grant.details.requirements=casting('cantrip',['arcane']);d=h.derive();assert.ok(!d.features.some(source=>source.entryId==='provider'),'own saved grant cannot authorize its prerequisite');
});
