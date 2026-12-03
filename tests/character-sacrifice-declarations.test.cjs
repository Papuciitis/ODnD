'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),plain=value=>JSON.parse(JSON.stringify(value));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),built=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
const present=choice=>({choice,minimumSelected:1}),ready=()=>({all:[present('sacrificed-cantrip'),present('sacrificed-upgrades')]}),upgrade=id=>({choice:'mana-upgrades',includes:id});
function refusalRule(){return {repeatLimit:1,abilityIncrease:false,choices:[
  {key:'sacrificed-cantrip',label:'Sacrificed cantrip',type:'spell',count:1,level:0,traditions:['arcane','occult'],knownOnly:true},
  {key:'sacrificed-upgrades',label:'Historical upgrade count',type:'select',count:1,options:Array.from({length:21},(_,n)=>({id:String(n),name:String(n)}))},
  {key:'mana-upgrades',label:'Sacrifice upgrades',type:'select',countFrom:{choice:'sacrificed-upgrades',offset:1,minimum:1,maximum:4},options:['ally-save','defensive-rest','saves','spell-sacrifice'].map(id=>({id,name:id}))},
  {key:'sacrificed-spell',label:'Sacrificed spell',type:'spell',count:1,level:1,traditions:['arcane','occult','oath','mystic'],knownOnly:true,when:upgrade('spell-sacrifice')}
],effects:[
  {target:'sacrificedSpells',choice:'sacrificed-cantrip',when:ready()},
  {add:{hpFlat:-2,deathSaveSlots:1,restDice:1},when:{all:[ready(),upgrade('defensive-rest')]}},
  {target:'sacrificedSpells',choice:'sacrificed-spell',when:{all:[ready(),upgrade('spell-sacrifice')]}},
  {add:{restDice:2},when:{all:[ready(),upgrade('spell-sacrifice'),present('sacrificed-spell')]}}
]};}
function setup(actual=false){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-builder'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const spells=catalog.find(section=>section.key==='spells').entries,cantrip=spells.find(entry=>entry.name==='ward'),giftCantrip=spells.find(entry=>entry.name==='arcane inscription'),first=spells.find(entry=>entry.group==='Arcane spells'&&String(entry.details.lvl)==='1'),unknown=spells.find(entry=>entry.group==='Arcane spells'&&String(entry.details.lvl)==='1'&&entry!==first);
  const main=actual?plain(catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name==='Mana-refusal')):{name:'Unregistered sacrifice',group:'Fixtures',entryId:'fixture-sacrifice',details:{description:'Fixture sacrifice'},automation:refusalRule()};
  if(actual)assert.ok(main.automation,'Mana-refusal must declare all sacrifice controls');
  const gift={name:'Unregistered gift',group:'Fixtures',entryId:'fixture-gift',details:{description:'Fixture gift'},automation:{repeatLimit:1,abilityIncrease:false,choices:[{key:'learn',label:'Granted cantrip',type:'spell',count:1,level:0,traditions:['arcane'],grantSpell:{ability:'int',resource:'free'}}]}};
  const cls=plain(built.classes.find(owner=>owner.name==='Wizard'));cls.features=[{id:'fixture-feats',name:'Fixture feats',level:1,grantsFeat:2,details:'',choices:[]}];cls.archetypeLevels=[];
  const metadata={classes:[cls],races:[],archetypes:[],spellProgressions:plain(built.spellProgressions.filter(profile=>[cantrip.entryId,giftCantrip.entryId].includes(profile.entryId)))};
  const data=[{key:'spells',entries:[cantrip,giftCantrip,first,unknown]},{key:'feats',entries:[main,gift]}],State=context.CharacterState,engine=context.CharacterRules.create(metadata,data),c=engine.enable(State.normalizeCharacter({level:3,abilities:{con:11,int:16}}));c.build.classId=cls.id;
  c.build.choices['fixture-feats:granted-feat']=[main.entryId,gift.entryId];
  c.spells=[cantrip,first].map((entry,index)=>({id:'class-spell-'+index,entryId:entry.entryId,name:entry.name,classId:cls.id,prepared:true}));
  const sourceId='fixture-feats:granted-feat:'+main.entryId,giftId='fixture-feats:granted-feat:'+gift.entryId,decide=(key,value)=>{(c.build.featChoices[sourceId] ||= {})[key]=Array.isArray(value)?value:[value];};
  return {context,State,engine,c,metadata,data,main,gift,cantrip,giftCantrip,first,unknown,sourceId,giftId,decide};
}
function choose(h,count='0',upgrades=['defensive-rest']){h.decide('sacrificed-cantrip',h.cantrip.entryId);h.decide('sacrificed-upgrades',count);h.decide('mana-upgrades',upgrades);}

test('generic sacrifice counts use the recorded zero and stay fixed across levels and stale history',()=>{
  const h=setup();choose(h);let d=h.engine.derive(h.c),spec=d.featPlan.specs[h.sourceId];assert.equal(spec.fields.find(field=>field.key==='mana-upgrades').count,1);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[h.cantrip.entryId]);assert.equal(d.restMaximum,4);assert.equal(d.deathSaveSlots,4);assert.equal(d.effects.hpFlat,-2);
  h.c.level=9;d=h.engine.derive(h.c);assert.equal(d.featPlan.specs[h.sourceId].fields.find(field=>field.key==='mana-upgrades').count,1);assert.equal(d.restMaximum,10);
  h.main.automation.choices[2].countFrom.offset=2;d=h.engine.derive(h.c);assert.equal(d.featPlan.specs[h.sourceId].fields.find(field=>field.key==='mana-upgrades').count,2);h.main.automation.choices[2].countFrom.offset=1;
  h.decide('sacrificed-upgrades','99');d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[]);assert.equal(d.restMaximum,9);assert.equal(d.deathSaveSlots,3);assert.equal(d.featPlan.specs[h.sourceId].fields.find(field=>field.key==='mana-upgrades').count,1);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].inactive['sacrificed-upgrades']),['99']);
});

test('generic sacrifices require valid known choices and a historical answer before granting effects',()=>{
  const h=setup();h.decide('mana-upgrades','defensive-rest');let d=h.engine.derive(h.c);assert.equal(d.restMaximum,3);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[]);
  h.decide('sacrificed-upgrades','0');h.decide('sacrificed-cantrip',h.giftCantrip.entryId);d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values['sacrificed-cantrip']),[]);assert.equal(d.restMaximum,3);
  h.c.build.featChoices[h.giftId]={learn:[h.giftCantrip.entryId]};d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[h.giftCantrip.entryId]);assert.equal(d.restMaximum,4);assert.ok(!d.warnings.some(warning=>/stable result/.test(warning)));
  assert.ok(d.featPlan.specs[h.sourceId].fields.find(field=>field.key==='sacrificed-cantrip').options.some(option=>option.id===h.giftCantrip.entryId));
  h.c.build.choices['fixture-feats:granted-feat']=[h.main.entryId];d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[]);assert.equal(d.restMaximum,3);
});

test('generic conditional spell sacrifice grants two rest dice only after a valid level-one sacrifice',()=>{
  const h=setup();choose(h,'20',['ally-save','defensive-rest','saves','spell-sacrifice']);let d=h.engine.derive(h.c);assert.equal(d.featPlan.specs[h.sourceId].fields.find(field=>field.key==='mana-upgrades').count,4);assert.equal(d.restMaximum,4);
  h.decide('sacrificed-spell',h.unknown.entryId);d=h.engine.derive(h.c);assert.deepEqual(plain(d.featPlan.specs[h.sourceId].values['sacrificed-spell']),[]);assert.equal(d.restMaximum,4);
  h.decide('sacrificed-spell',h.first.entryId);d=h.engine.derive(h.c);assert.equal(d.restMaximum,6);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[h.cantrip.entryId,h.first.entryId]);assert.equal(d.effects.spellSave || 0,0);assert.ok(Object.values(d.saveBonuses).every(value=>value===0));
  h.decide('mana-upgrades',['defensive-rest','defensive-rest','defensive-rest','defensive-rest']);d=h.engine.derive(h.c);assert.equal(d.featPlan.specs[h.sourceId].values['mana-upgrades'].length,1);assert.equal(d.restMaximum,4);assert.ok(!d.featPlan.specs[h.sourceId].fields.some(field=>field.key==='sacrificed-spell'));assert.deepEqual(plain(h.c.build.featChoices[h.sourceId]['sacrificed-spell']),[h.first.entryId]);
});

test('generic sacrifices block every casting row and cantrip upgrades without deleting known spell records',()=>{
  const h=setup();choose(h);h.c.spells.push({...h.c.spells[0],id:'second-copy'});const d=h.engine.derive(h.c);
  assert.equal(h.context.CharacterCasting.castOptions(h.c,d,h.cantrip,h.c.spells[0]).length,0);assert.equal(h.context.CharacterCasting.castOptions(h.c,d,h.cantrip,h.c.spells[2]).length,0);assert.ok(!d.choices.some(group=>group.spellEntryId===h.cantrip.entryId));
  assert.ok(h.engine.reconcile(h.c).spells.some(row=>row.id==='class-spell-0'));assert.ok(!d.warnings.some(warning=>/stable result/.test(warning)));
});

test('native upgrade controls withdraw a sacrificed spell without dropping it from other owned targets',()=>{
  const h=setup(),sourceId='upgrade-fixture',targetKey='upgrade-target';
  h.metadata.classes[0].features.push({id:sourceId,automationId:sourceId,name:'Upgrade fixture',level:1,choices:[]});
  h.metadata.automation={sources:{[sourceId]:{choices:[
    {key:targetKey,label:'Upgrade',type:'owned-target',scope:'spells',filter:'upgradeable-spell',count:1},
    {key:'other-target',label:'Owned spell',type:'owned-target',scope:'spells',count:1,optional:true}
  ],grants:[{from:targetKey,count:1}]}}};
  h.c.spells.push({id:'other-known',entryId:h.giftCantrip.entryId,name:h.giftCantrip.name,prepared:true});
  h.c.build.featChoices[sourceId]={[targetKey]:[h.cantrip.entryId]};
  let d=h.engine.derive(h.c);
  assert.equal(d.choices.find(group=>group.spellEntryId===h.cantrip.entryId).count,1);
  choose(h);
  d=h.engine.derive(h.c);
  const spec=d.featPlan.specs[sourceId];
  assert.deepEqual(plain(spec.fields.find(field=>field.key===targetKey).options.map(option=>option.id)),[h.giftCantrip.entryId]);
  assert.ok(spec.fields.find(field=>field.key==='other-target').options.some(option=>option.id===h.cantrip.entryId));
  assert.deepEqual(plain(spec.values[targetKey]),[]);
  assert.deepEqual(plain(spec.inactive[targetKey]),[h.cantrip.entryId]);
  assert.ok(!d.featPlan.grants.some(grant=>grant.source===sourceId));
  assert.ok(!d.choices.some(group=>group.spellEntryId===h.cantrip.entryId));
});

test('generic sacrifice backups and source restoration retain choices and spent resources',()=>{
  const h=setup();choose(h,'1',['defensive-rest','spell-sacrifice']);h.decide('sacrificed-spell',h.first.entryId);
  let c=h.engine.reconcile(h.c);c=h.State.resourceDelta(c,'restDice',-1);const spent=c.restDice.max-c.restDice.current,answers=plain(c.build.featChoices[h.sourceId]);c=h.State.importCharacter(h.State.exportCharacter(c));
  let d=h.engine.derive(c);assert.equal(d.restMaximum,6);assert.equal(c.restDice.max-c.restDice.current,spent);
  c.build.choices['fixture-feats:granted-feat']=[];c=h.engine.reconcile(c);d=h.engine.derive(c);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[]);assert.equal(d.restMaximum,3);assert.ok(h.context.CharacterCasting.castOptions(c,d,h.cantrip,c.spells[0]).length);assert.deepEqual(plain(c.build.featChoices[h.sourceId]),answers);
  c.build.choices['fixture-feats:granted-feat']=[h.main.entryId];c=h.engine.reconcile(c);d=h.engine.derive(c);assert.equal(d.restMaximum,6);assert.equal(c.restDice.max-c.restDice.current,spent);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[h.cantrip.entryId,h.first.entryId]);
});

test('published Mana-refusal retains every historical field and replaces passive adapters without duplicate effects',()=>{
  const h=setup(true);choose(h,'1',['defensive-rest','spell-sacrifice']);h.decide('sacrificed-spell',h.first.entryId);const d=h.engine.derive(h.c),spec=d.featPlan.specs[h.sourceId];assert.ok(spec.automation);assert.equal(spec.missing.length,0);assert.equal(d.restMaximum,6);assert.equal(d.deathSaveSlots,4);assert.equal(d.effects.hpFlat,-2);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[h.cantrip.entryId,h.first.entryId]);
  assert.deepEqual(Object.keys(h.c.build.featChoices[h.sourceId]),['sacrificed-cantrip','sacrificed-upgrades','mana-upgrades','sacrificed-spell']);
});

test('published Mana-refusal can sacrifice an earlier granted cantrip without invalidating its own acquisition',()=>{
  const h=setup(true);h.metadata.classes[0].casting=null;h.c.spells=[];
  h.c.build.choices['fixture-feats:granted-feat']=[h.gift.entryId,h.main.entryId];h.c.build.featChoices[h.giftId]={learn:[h.giftCantrip.entryId]};
  h.decide('sacrificed-cantrip',h.giftCantrip.entryId);h.decide('sacrificed-upgrades','0');h.decide('mana-upgrades','defensive-rest');
  for(let pass=0;pass<2;pass++){
    const d=h.engine.derive(h.c);assert.ok(d.features.some(source=>source.entryId===h.main.entryId),'sacrificing its prerequisite does not undo acquisition');assert.equal(d.effects.hpFlat,-2);assert.equal(d.restMaximum,4);assert.ok(!d.warnings.some(warning=>/stable result/.test(warning)));
    h.c=h.State.importCharacter(h.State.exportCharacter(h.engine.reconcile(h.c)));
  }
  let d=h.engine.derive(h.c),facts=h.context.CharacterPrerequisites.context(h.c,d,h.data,3,d.abilities,h.metadata);
  assert.equal(h.context.CharacterPrerequisites.evaluate({details:{requirements:{text:'A cantrip available after prior sacrifice',casting:{kind:'cantrip',traditions:['arcane']}}}},facts).eligible,false,'the actual completed sacrifice remains unavailable to later acquisitions');
  h.c.build.choices['fixture-feats:granted-feat']=[h.main.entryId,h.gift.entryId];d=h.engine.derive(h.c);assert.ok(!d.features.some(source=>source.entryId===h.main.entryId));assert.equal(d.effects.hpFlat,undefined);
  h.c.build.choices['fixture-feats:granted-feat']=[];d=h.engine.derive(h.c);assert.equal(d.effects.hpFlat,undefined);assert.deepEqual(plain(d.featPlan.sacrificedSpells),[]);
});
