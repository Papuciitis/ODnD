'use strict';

// Current author data supplies the cases, never fixed names/counts or expected
// game numbers. Detailed mechanics remain in frozen/synthetic engine tests.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const {metadata,catalog,configuration}=require('./helpers/compiled-assets.cjs').live();
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const context=vm.createContextFor('live',{crypto:require('node:crypto').webcrypto});
for(const name of ['entry-order','magic-categories','item-views','magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])
  vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
const State=context.CharacterState,rules=context.CharacterRules.create(metadata,catalog);

function exercise(character,label){
  const before=plain(character),derived=rules.derive(character),saved=rules.reconcile(character);
  assert.deepEqual(plain(character),before,label+': deriving/reconciling mutates the input');
  assert.ok(Number.isFinite(derived.hpMaximum),label+': finite HP maximum');
  assert.ok(Number.isFinite(derived.restMaximum),label+': finite rest maximum');
  assert.equal(saved.resources.hp.max,derived.hpMaximum,label+': reconciled HP matches preview');
  assert.equal(saved.restDice.max,derived.restMaximum,label+': reconciled rest dice match preview');
  const imported=State.importCharacter(State.exportCharacter(saved));
  assert.deepEqual(plain(imported),plain(saved),label+': backup roundtrip preserves current build');
  const spent=State.resourceDelta(State.resourceDelta(saved,'hp',-1),'restDice',-1),again=rules.reconcile(spent);
  assert.equal(again.resources.hp.current,spent.resources.hp.current,label+': same build preserves wounds');
  assert.equal(again.restDice.current,spent.restDice.current,label+': same build preserves spent rest dice');
}

test('current classes reconcile and roundtrip at starting and configured final levels',t=>{
  const levels=[...new Set([1,configuration.levels.defaultMaximum])];
  let cases=0;
  for(const cls of metadata.classes)for(const level of levels){
    const character=rules.enable(State.normalizeCharacter({level}));character.build.classId=cls.id;
    exercise(character,cls.id+' level '+character.level);cases++;
  }
  t.diagnostic(cases+' current class/level cases; incomplete choices are allowed');
});

test('current ancestries reconcile without requiring complete player choices',t=>{
  for(const ancestry of metadata.races){
    const character=rules.enable(State.createCharacter());character.build.raceId=ancestry.id;
    if(metadata.classes[0])character.build.classId=metadata.classes[0].id;
    exercise(character,ancestry.id);
  }
  t.diagnostic(metadata.races.length+' current ancestry cases');
});

test('current classes can form incomplete multiclass drafts without breaking save calculations',t=>{
  let cases=0;
  for(let index=1;index<metadata.classes.length;index++){
    const first=metadata.classes[index-1],second=metadata.classes[index];
    const character=rules.enable(State.normalizeCharacter({level:2}));
    character.build.classId=first.id;character.build.classOrder=[first.id,second.id];
    exercise(character,first.id+' + '+second.id);cases++;
  }
  t.diagnostic(cases+' current multiclass pairs');
});

test('manual sheets can own current spells with upgrade metadata without entering builder mode',t=>{
  const entries=new Map(catalog.filter(section=>section.key==='spells').flatMap(section=>section.entries.map(entry=>[context.RuleIdentity.entryId(section.key,entry),entry])));
  const ids=[...new Set((metadata.spellProgressions || []).map(profile=>profile.entryId))];
  for(const id of ids){
    const entry=entries.get(id);assert.ok(entry,'Current upgrade metadata resolves to its published spell: '+id);
    const character=State.normalizeCharacter({spells:[{id:'live-upgrade-spell',entryId:id,name:entry.name,prepared:true}]});
    const before=plain(character),saved=rules.reconcile(character);
    assert.doesNotThrow(()=>rules.derive(saved),id);
    assert.equal(saved.build,undefined,'Manual sheet remains manual: '+id);
    assert.deepEqual(plain(character),before,'Manual spell derivation is isolated: '+id);
    assert.deepEqual(plain(State.importCharacter(State.exportCharacter(saved))),plain(saved),id);
  }
  t.diagnostic(ids.length+' current upgrade-bearing spells');
});
