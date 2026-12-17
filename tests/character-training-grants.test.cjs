'use strict';

// Current source declarations are exercised through the published builder data.
// Frozen and synthetic tests own the mechanics independently of this cohort.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const {metadata,catalog}=require('./helpers/compiled-assets.cjs').live();
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const context=vm.createContextFor('live',{crypto:require('node:crypto').webcrypto});
for(const name of ['entry-order','magic-categories','item-views','magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])
  vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
const State=context.CharacterState,engine=context.CharacterRules.create(metadata,catalog);
const backgrounds=catalog.find(section=>section.key==='backgrounds').entries;
const items=catalog.find(section=>section.key==='items').entries;
const item=name=>{const entry=items.find(entry=>entry.name===name);assert.ok(entry,'Current item '+name);return entry;};
const id=entry=>context.RuleIdentity.entryId('items',entry);
function setup(name,{ancestry=false}={}){
  const c=engine.enable(State.normalizeCharacter({level:1,proficiencies:{weapons:'Custom sabre',armor:'Custom coat',tools:'Custom glass',languages:'Custom speech'}}));
  const entry=ancestry?metadata.races.find(entry=>entry.name===name):backgrounds.find(entry=>entry.name===name);
  assert.ok(entry,'Current source '+name);
  const sourceId=ancestry?entry.id+':automation':context.RuleIdentity.entryId('backgrounds',entry);
  c.build[ancestry?'raceId':'backgroundId']=ancestry?entry.id:sourceId;
  const derive=()=>engine.derive(c),spec=()=>derive().featPlan.specs[sourceId];
  const choose=(key,values)=>{(c.build.featChoices[sourceId] ||= {})[key]=Array.isArray(values)?values:[values];};
  const field=predicate=>{const result=spec()?.fields.find(predicate);assert.ok(result,name+': declared choice');return result;};
  const remove=()=>{c.build[ancestry?'raceId':'backgroundId']='';};
  const restore=()=>{c.build[ancestry?'raceId':'backgroundId']=ancestry?entry.id:sourceId;};
  return {c,entry,sourceId,derive,spec,choose,field,remove,restore};
}
function trained(entry,d){return context.CharacterEquipment.weaponTrained(entry,{}, {proficiencies:d.proficiencies,weaponGroups:d.weaponGroups});}
function assertCustom(d){
  assert.match(d.proficiencies.weapons,/Custom sabre/);assert.match(d.proficiencies.armor,/Custom coat/);
  assert.match(d.proficiencies.tools,/Custom glass/);assert.match(d.proficiencies.languages,/Custom speech/);
}

test('all positive current background training fields own declarations rather than a prose-only promise',t=>{
  let positive=0;
  for(const entry of backgrounds){
    const printed=String(entry.details?.proficiencies || '').trim();
    if(!printed || /^none[.!]?$/i.test(printed))continue;
    positive++;
    const rule=entry.automation;
    assert.ok(rule && (rule.proficiencies || rule.choices?.length || rule.effects?.length),entry.name+': direct training is executable');
  }
  t.diagnostic(positive+' current positive direct fields checked');
});

test('Bounty Hunter fixed armor, crossbows and skill reach equipment and disappear with their source',()=>{
  const h=setup('Bounty Hunter'),crossbow=items.find(entry=>String(entry.details?.group || entry.group).toLowerCase()==='crossbows');
  assert.ok(crossbow);h.c.inventory=[{id:'crossbow',entryId:id(crossbow),name:crossbow.name,equipped:true,quantity:1}];
  let d=h.derive();assert.equal(d.skillRanks.Investigation,1);assert.equal(trained(crossbow,d),true);
  assert.equal(d.attacks.find(attack=>attack.inventoryId==='crossbow').trained,true);
  assert.equal(context.CharacterEquipment.defenseTrained(item('Leather Armor'),{proficiencies:d.proficiencies}),true);assertCustom(d);
  const original=plain(h.c);h.remove();d=h.derive();assert.equal(d.skillRanks.Investigation || 0,0);assert.equal(trained(crossbow,d),false);
  assert.equal(context.CharacterEquipment.defenseTrained(item('Leather Armor'),{proficiencies:d.proficiencies}),false);assertCustom(d);
  h.restore();assert.deepEqual(plain(h.c),original);assert.equal(h.derive().skillRanks.Investigation,1);
});

test('Apprentice Alchemist fixed tools and two legal skills keep custom additions and dormant answers',()=>{
  const h=setup('Apprentice Alchemist');let d=h.derive();assert.match(d.proficiencies.tools,/Alchemist's tools/);
  const f=h.field(field=>field.options.some(option=>option.id==='Arcana'));assert.equal(f.count,2);
  assert.ok(!f.options.some(option=>option.id==='Athletics'));
  h.choose(f.key,['Athletics','Arcana']);d=h.derive();assert.equal(d.skillRanks.Athletics || 0,0);assert.equal(d.skillRanks.Arcana,1);
  h.choose(f.key,['Arcana','Nature','Athletics']);d=h.derive();
  assert.equal(d.skillRanks.Arcana,1);assert.equal(d.skillRanks.Nature,1);assert.equal(d.skillRanks.Athletics || 0,0);assertCustom(d);
  const before=plain(h.c);assert.deepEqual(plain(h.derive().proficiencies),plain(d.proficiencies));assert.deepEqual(plain(h.c),before);
  h.remove();d=h.derive();assert.equal(d.skillRanks.Arcana || 0,0);assert.doesNotMatch(d.proficiencies.tools,/Alchemist's tools/);assertCustom(d);
  assert.deepEqual(plain(h.c.build.featChoices[h.sourceId][f.key]),['Arcana','Nature','Athletics']);
  h.restore();assert.equal(h.derive().skillRanks.Arcana,1);
  const saved=State.importCharacter(State.exportCharacter(h.c));assert.deepEqual(plain(engine.derive(saved).proficiencies),plain(h.derive().proficiencies));
});

test('Arena Fighter names one legal weapon without training its whole family',()=>{
  const h=setup('Arena Fighter'),dagger=item('Dagger'),dirk=item('Dirk');
  const f=h.field(field=>field.choiceType==='weapon');assert.equal(f.count,1);
  assert.ok(f.options.some(option=>option.id===dagger.name));assert.ok(f.options.every(option=>!String(option.id).startsWith('[')));
  h.choose(f.key,[dagger.name,dirk.name]);let d=h.derive();assert.equal(trained(dagger,d),true);assert.equal(trained(dirk,d),false);
  assert.equal(h.spec().values[f.key].length,1);h.remove();d=h.derive();assert.equal(trained(dagger,d),false);assertCustom(d);
  h.restore();assert.equal(trained(dagger,h.derive()),true);
});

test('Elf base language choices derive only entered names and remain separate from custom speech',()=>{
  const h=setup('Elf',{ancestry:true});let d=h.derive();assert.equal(d.proficiencies.languages,'Custom speech');
  const f=h.field(field=>/language/i.test(field.label));assert.equal(f.count,2);assert.equal(f.type,'text');
  h.choose(f.key,['First selected tongue','Second selected tongue','Ignored third tongue']);d=h.derive();
  assert.match(d.proficiencies.languages,/First selected tongue/);assert.match(d.proficiencies.languages,/Second selected tongue/);
  assert.doesNotMatch(d.proficiencies.languages,/Ignored third tongue/);assertCustom(d);
  h.remove();d=h.derive();assert.equal(d.proficiencies.languages,'Custom speech');assertCustom(d);
  h.restore();assert.match(h.derive().proficiencies.languages,/Second selected tongue/);
  assert.equal(h.c.proficiencies.languages,'Custom speech');
});

test('Hunter and Woodsman simple bows and named axes do not train other weapon types or arm groups',()=>{
  const group=entry=>[entry.group,entry.details?.group].filter(Boolean).join(' ').toLowerCase();
  for(const [name,families] of [['Hunter',['bows']],['Woodsman',['bows']]]){
    const h=setup(name),d=h.derive();
    for(const family of families){
      const simple=items.find(entry=>entry.details?.type==='simple' && group(entry).includes(family));
      const martial=items.find(entry=>entry.details?.type==='martial' && group(entry).includes(family));
      assert.ok(simple && martial,name+': current simple/martial '+family+' controls');
      assert.equal(trained(simple,d),true,name+': simple '+simple.name);
      assert.equal(trained(martial,d),false,name+': martial '+martial.name);
      h.remove();assert.equal(trained(simple,h.derive()),false);h.restore();
    }
    if(name==='Woodsman'){
      for(const axe of [item('Hand-Axe'),item("Woodsman's Axe")]){
        assert.equal(trained(axe,h.derive()),true,axe.name);
        const peer=items.find(entry=>entry.details?.damage && entry.details?.group===axe.details.group && entry.name!==axe.name);
        assert.ok(peer,'Named axe arm-group control');assert.equal(trained(peer,h.derive()),false,peer.name);
        h.remove();assert.equal(trained(axe,h.derive()),false);h.restore();
      }
      for(const other of ['Battle Axe','Pick','Two-Handed Pickaxe'])assert.equal(trained(item(other),h.derive()),false,other);
    }
    assertCustom(h.derive());
  }
});

test('author-resolved Miner and Recluse declarations retain exact named reach',()=>{
  const miner=setup('Miner'),names=['Pick','Two-Handed Pickaxe','War Pick'],d=miner.derive();
  for(const name of names)assert.equal(trained(item(name),d),true,name);
  for(const named of names.map(item)){
    const peer=items.find(entry=>entry.name!==named.name && !names.includes(entry.name) && entry.details?.damage && entry.details?.group===named.details?.group);
    if(peer)assert.equal(trained(peer,d),false,'Named pick grant must not train '+peer.name);
  }
  miner.remove();for(const name of names)assert.equal(trained(item(name),miner.derive()),false);assertCustom(miner.derive());
  const recluse=setup('Recluse');assert.doesNotMatch(recluse.derive().proficiencies.tools,/Disguise Kit/i);
  recluse.choose('training','Disguise Kit');assert.match(recluse.derive().proficiencies.tools,/Disguise Kit/i);
  assert.equal(recluse.derive().skillRanks.Disguise,undefined);
  recluse.choose('training','History');assert.doesNotMatch(recluse.derive().proficiencies.tools,/Disguise Kit/i);assert.equal(recluse.derive().skillRanks.History,1);
  recluse.choose('training','Disguise Kit');
  recluse.remove();assert.doesNotMatch(recluse.derive().proficiencies.tools,/Disguise Kit/i);assertCustom(recluse.derive());
});

test('Prisoner has two total mixed skill or language picks and preserves inactive branch answers',()=>{
  const h=setup('Prisoner');assert.equal(h.derive().skillRanks.Survival,1);
  const parent=h.field(field=>field.key==='training-kind');assert.equal(parent.count,2);
  h.choose(parent.key,['skill','language']);h.choose('skills','Arcana');h.choose('languages','Chosen prison tongue');
  let d=h.derive();assert.equal(d.skillRanks.Arcana,1);assert.match(d.proficiencies.languages,/Chosen prison tongue/);
  assert.equal(h.spec().fields.find(field=>field.key==='skills').count,1);assert.equal(h.spec().fields.find(field=>field.key==='languages').count,1);
  h.choose(parent.key,['skill','skill']);h.choose('skills',['Arcana','Nature','Athletics']);d=h.derive();
  assert.equal(d.skillRanks.Nature,1);assert.equal(d.skillRanks.Athletics || 0,0);assert.doesNotMatch(d.proficiencies.languages,/Chosen prison tongue/);
  assert.deepEqual(plain(h.c.build.featChoices[h.sourceId].languages),['Chosen prison tongue']);
  h.choose(parent.key,['skill','language']);assert.match(h.derive().proficiencies.languages,/Chosen prison tongue/);
  h.remove();d=h.derive();assert.equal(d.skillRanks.Survival || 0,0);assert.equal(d.skillRanks.Arcana || 0,0);assertCustom(d);
});

test('Runaway author-approved alternatives are exclusive bundles without an extra skill budget',()=>{
  const h=setup('Runaway'),parent=h.field(field=>field.key==='training');assert.equal(parent.count,1);
  h.choose('training','survival-instrument');h.choose('instruments','Chosen fiddle');let d=h.derive();
  assert.equal(d.skillRanks.Survival,1);assert.match(d.proficiencies.tools,/Chosen fiddle/);assert.equal(d.skillRanks.Stealth || 0,0);
  h.choose('training','Deception');d=h.derive();assert.equal(d.skillRanks.Deception,1);assert.equal(d.skillRanks.Survival || 0,0);
  assert.doesNotMatch(d.proficiencies.tools,/Chosen fiddle/);assert.ok(!h.spec().fields.some(field=>field.key==='instruments'));
  h.choose('training',['Stealth','Athletics']);d=h.derive();assert.equal(d.skillRanks.Stealth,1);assert.equal(d.skillRanks.Athletics || 0,0);
  h.choose('training','survival-instrument');assert.match(h.derive().proficiencies.tools,/Chosen fiddle/);assertCustom(h.derive());
  h.remove();assert.doesNotMatch(h.derive().proficiencies.tools,/Chosen fiddle/);assertCustom(h.derive());
});

test('Sewer Rat adds fixed thieves tools alongside three legal skills',()=>{
  const h=setup('Sewer Rat');assert.match(h.derive().proficiencies.tools,/Thieves' tools/i);
  const f=h.field(field=>field.key==='skills');assert.equal(f.count,3);
  assert.ok(!f.options.some(option=>option.id==='Arcana'));
  h.choose(f.key,['Arcana','Stealth','Survival']);let d=h.derive();assert.equal(d.skillRanks.Arcana || 0,0);assert.equal(d.skillRanks.Stealth,1);assert.equal(d.skillRanks.Survival,1);
  h.choose(f.key,['Stealth','Survival','Animal Handling','Arcana']);d=h.derive();
  for(const name of ['Stealth','Survival','Animal Handling'])assert.equal(d.skillRanks[name],1,name);
  assert.equal(d.skillRanks.Arcana || 0,0);assertCustom(d);
  h.remove();d=h.derive();assert.doesNotMatch(d.proficiencies.tools,/Thieves' tools/i);assert.equal(d.skillRanks.Stealth || 0,0);assertCustom(d);
  h.restore();assert.equal(h.derive().skillRanks.Stealth,1);
});

test('Mercenary and Militia keep three alternatives distinct from their nested weapon counts',()=>{
  for(const name of ['Mercenary','Militia']){
    const h=setup(name),parent=h.field(field=>field.key==='training');assert.equal(parent.count,3);
    h.choose('training',['simple-weapons','martial-weapons','Survival']);
    const simple=h.field(field=>field.key==='simple-weapons'),martial=h.field(field=>field.key==='martial-weapons');
    assert.equal(simple.count,3);assert.equal(martial.count,2);
    h.choose(simple.key,simple.options.slice(0,3).map(option=>option.id));h.choose(martial.key,martial.options.slice(0,2).map(option=>option.id));
    let d=h.derive();assert.equal(d.skillRanks.Survival,1);
    for(const entry of [...simple.options.slice(0,3),...martial.options.slice(0,2)])assert.equal(trained(item(entry.id),d),true,entry.id);
    assert.equal(trained(item(simple.options[3].id),d),false);
    assert.ok(!parent.options.some(option=>option.id==='Heavy armor'));
    h.choose('training',['Heavy armor','Light armor','Medium armor']);d=h.derive();
    assert.doesNotMatch(d.proficiencies.armor,/Heavy armor|Light shields/);assert.match(d.proficiencies.armor,/Light armor/);
    h.choose('training',['Light armor','Medium armor','Light shields','Heavy armor']);d=h.derive();
    assert.equal(d.skillRanks.Survival || 0,0);assert.doesNotMatch(d.proficiencies.armor,/Heavy armor/);
    for(const term of ['Light armor','Medium armor','Light shields'])assert.ok(d.proficiencies.armor.includes(term));
    assert.equal(trained(item(simple.options[0].id),d),false);assertCustom(d);
    h.choose('training',['simple-weapons','martial-weapons','Survival']);assert.equal(trained(item(simple.options[0].id),h.derive()),true);
  }
});

test('Test Subject uses one configured save selection and removes it with its source',()=>{
  const h=setup('Test Subject'),f=h.field(field=>field.key==='save');assert.equal(f.count,1);assert.equal(f.options.length,6);
  h.choose('save',['int','wis']);let d=h.derive();assert.equal(d.saves.int,true);assert.equal(d.saves.wis,false);assertCustom(d);
  h.remove();d=h.derive();assert.equal(d.saves.int,false);assertCustom(d);h.restore();assert.equal(h.derive().saves.int,true);
});

test('Errant Knight shield bundle grants both fixed categories from one alternative',()=>{
  const h=setup('Errant Knight');assert.equal(h.field(field=>field.key==='training').count,1);
  h.choose('training','shields');let d=h.derive();
  for(const name of ['Light shields','Heavy shields','Light armor','Medium armor'])assert.ok(d.proficiencies.armor.includes(name),name);
  assert.doesNotMatch(d.proficiencies.armor,/Heavy armor/);assert.equal(d.skillRanks.History,1);
  h.choose('training','Heavy armor');d=h.derive();assert.match(d.proficiencies.armor,/Heavy armor/);assert.doesNotMatch(d.proficiencies.armor,/shields/);
  h.choose('training','invalid');d=h.derive();assert.doesNotMatch(d.proficiencies.armor,/Heavy armor|shields/);assertCustom(d);
  h.choose('training','shields');h.remove();d=h.derive();assert.doesNotMatch(d.proficiencies.armor,/shields|Light armor|Medium armor/);assertCustom(d);
  h.restore();assert.match(h.derive().proficiencies.armor,/Heavy shields/);
});

test('Servant four alternatives keep language and instrument bundle sizes independent',()=>{
  const h=setup('Servant');assert.equal(h.field(field=>field.key==='training').count,4);
  h.choose('training',["Cook's utensils",'Performance','language-instrument','languages']);
  let spec=h.spec();
  assert.equal(spec.fields.find(field=>field.key==='language').count,1);assert.equal(spec.fields.find(field=>field.key==='languages').count,2);
  h.choose('language','Bundle tongue');h.choose('instruments','Bundle flute');h.choose('languages',['First pair tongue','Second pair tongue']);
  let d=h.derive();assert.equal(d.skillRanks.Performance,1);assert.match(d.proficiencies.tools,/Cook's utensils/);assert.match(d.proficiencies.tools,/Bundle flute/);
  for(const name of ['Bundle tongue','First pair tongue','Second pair tongue'])assert.ok(d.proficiencies.languages.includes(name),name);
  h.choose('training',['Insight','Survival','Animal Handling','Medicine']);d=h.derive();
  assert.equal(d.proficiencies.languages,'Custom speech');assert.equal(d.proficiencies.tools,'Custom glass');assert.equal(d.skillRanks.Performance || 0,0);
  for(const name of ['Insight','Survival','Animal Handling','Medicine'])assert.equal(d.skillRanks[name],1,name);
  h.choose('training',["Cook's utensils",'Performance','language-instrument','languages']);assert.match(h.derive().proficiencies.tools,/Bundle flute/);assertCustom(h.derive());
});

test('Thornlander property and bow alternatives retain distinct legal named selections',()=>{
  const h=setup('Thornlander');h.choose('weapon-kind','agile-balanced');
  const property=h.field(field=>field.key==='weapons');assert.ok(property.options.length);
  for(const option of property.options){
    const raw=item(option.id).details.properties;
    assert.match(Array.isArray(raw)?raw.join(','):String(raw),/\b(?:agile|balanced)\b/i,option.id);
  }
  h.choose('weapons',property.options[0].id);assert.equal(trained(item(property.options[0].id),h.derive()),true);
  h.choose('weapon-kind','bow');const bows=h.field(field=>field.key==='bows');assert.ok(bows.options.length);
  assert.ok(bows.options.every(option=>[item(option.id).group,item(option.id).details.group].some(group=>['bows','light bows','heavy bows'].includes(String(group).toLowerCase()))));
  assert.ok(!bows.options.some(option=>/crossbow/i.test(option.name)));
  const bow=bows.options.find(option=>!property.options.some(row=>row.id===option.id)) || bows.options[0];h.choose('bows',bow.id);
  assert.equal(trained(item(bow.id),h.derive()),true);assert.ok(!h.spec().fields.some(field=>field.key==='weapons'));
  h.remove();assert.equal(trained(item(bow.id),h.derive()),false);assertCustom(h.derive());
});
