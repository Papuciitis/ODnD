"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('./helpers/context.cjs'),root=path.resolve(__dirname,'..');
const plain=value=>JSON.parse(JSON.stringify(value));
function boot(sandbox={}){
  const c=vm.createContext({crypto:require('node:crypto').webcrypto,...sandbox});
  const identity=path.join(root,'web/rule-identities.js');if(fs.existsSync(identity))vm.runInContext(fs.readFileSync(identity,'utf8'),c);
  for(const name of ['entry-order','magic-categories','item-views','magic-items','monster-editor','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),c);
  return c;
}
const old='["items","Weapons","Old blade"]';

test('renamed and regrouped equipment uses its permanent entry ID in real attack calculations',()=>{
  const c=boot(),entry={name:'Renamed blade',group:'New collection',entryId:old,details:{type:'martial',damage:'1d6s',properties:''}};
  assert.equal(c.MagicItems.entryId('items',entry),old);
  const character=c.CharacterState.normalizeCharacter({abilities:{str:14},inventory:[{id:'copy',name:'Custom nickname',entryId:old,equipped:true,quantity:1,weaponTraining:'proficient',magicBonus:2}]});
  const gear=c.CharacterEquipment.derive(character,[{key:'items',entries:[entry]}],{abilities:character.abilities,proficiency:2,proficiencies:{weapons:'all weapons'}});
  assert.equal(gear.attacks.length,1);assert.equal(gear.attacks[0].bonus,6);assert.equal(gear.attacks[0].entryId,old);
});

test('alias normalization preserves resource spending, inactive answers and arbitrary text',()=>{
  const c=boot(),classId='["classes","Base class","Caster"]',alias='["classes","Base class","Renamed caster"]';
  const group='["group"]',groupAlias='["old-group"]',option='["option"]',optionAlias='["old-option"]';
  const metadata={identities:{version:1,aliases:{[alias]:classId,[groupAlias]:group,[optionAlias]:option}},automation:{sources:{[option]:{choices:[{key:'journal',type:'text'}]}}}};
  const normalize=c.RuleIdentity.create(metadata,[]).normalize;
  const input={id:'my-character',name:alias,notes:optionAlias,updatedAt:'2026-01-01',build:{classId:alias,classOrder:[alias],choices:{[groupAlias]:[optionAlias]},featChoices:{[optionAlias]:{journal:[optionAlias]}},casting:{spent:{[alias+':level:1']:2},exhausted:{[alias+':full:0']:true}}},restDice:{current:1,spent:{[alias]:2},unfilled:{[alias]:1}},inventory:[{id:'copy',name:alias,entryId:'unknown',magicBonus:7}],spells:[{id:'my-spell-copy',classId:alias,entryId:'unknown',featSource:optionAlias}]};
  const output=normalize(input);
  assert.equal(output.build.classId,classId);assert.deepEqual(plain(output.build.choices[group]),[option]);
  assert.equal(output.build.casting.spent[classId+':level:1'],2);assert.equal(output.build.casting.exhausted[classId+':full:0'],true);
  assert.equal(output.restDice.spent[classId],2);assert.equal(output.restDice.unfilled[classId],1);assert.equal(output.restDice.current,1);
  assert.equal(output.id,input.id);assert.equal(output.name,alias);assert.equal(output.notes,optionAlias);assert.equal(output.updatedAt,input.updatedAt);
  assert.equal(output.spells[0].id,'my-spell-copy');assert.equal(output.spells[0].featSource,option);assert.equal(output.spells[0].entryId,'unknown');
  assert.equal(output.inventory[0].name,alias);assert.equal(output.inventory[0].magicBonus,7);
  assert.deepEqual(plain(output.build.featChoices[option].journal),[optionAlias]);
  assert.equal(input.build.classId,alias,'normalization must not mutate the supplied backup');
  assert.deepEqual(plain(normalize(output)),plain(output),'normalization must be idempotent');
});

test('alias and canonical answer conflicts retain both records and explain the conflict',()=>{
  const c=boot(),metadata={identities:{version:1,aliases:{'old-group':'current-group'}}};
  const output=c.RuleIdentity.create(metadata,[]).normalize({build:{choices:{'old-group':['first'],'current-group':['second']}}});
  assert.deepEqual(plain(output.build.choices['old-group']),['first']);assert.deepEqual(plain(output.build.choices['current-group']),['second']);
  assert.ok(output.build.identityWarnings.some(note=>/conflict/i.test(note)));
});

test('rule lookup normalizes a saved class alias before deriving the real character',()=>{
  const c=boot(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
  const metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8')),cls=metadata.classes.find(row=>row.name==='Fighter');
  const alias='["classes","Base class","Renamed fighter"]';metadata.identities={version:1,aliases:{[alias]:cls.id}};
  const rules=c.CharacterRules.create(metadata,require('./helpers/catalog.cjs')()),character=c.CharacterState.normalizeCharacter({level:4,build:{enabled:true,classId:alias,classOrder:[alias,alias,alias,alias]}});
  assert.equal(rules.derive(character).cls?.id,cls.id);
  assert.equal(rules.reconcile(character).build.classId,cls.id);
});


test('unknown reference strings remain byte-identical while recognized nested aliases are normalized',()=>{
  const c=boot(),unknown=' [ "unknown", "custom" ] ',alias='["old-entry"]',current='["current-entry"]';
  const input={build:{choices:{[unknown]:[unknown]},featChoices:{}},inventory:[{entryId:unknown}],spells:[{entryId:unknown}]};
  const identities=c.RuleIdentity.create({identities:{aliases:{[alias]:current}}},[]),output=identities.normalize(input);
  assert.equal(output.inventory[0].entryId,unknown);assert.deepEqual(plain(output.build.choices[unknown]),[unknown]);
  assert.equal(identities.reference(JSON.stringify([alias,'choice','Pick'])),JSON.stringify([current,'choice','Pick']));
});

test('colliding resource aliases never refill spent or exhausted pools',()=>{
  const c=boot(),identities=c.RuleIdentity.create({identities:{aliases:{old:'current'}}},[]);
  const input={build:{casting:{spent:{old:3,current:1},exhausted:{old:true,current:false}}},restDice:{spent:{old:2,current:1},unfilled:{old:1,current:0}}};
  const output=identities.normalize(input);
  assert.equal(output.build.casting.spent.current,3);assert.equal(output.build.casting.spent.old,undefined);
  assert.equal(output.build.casting.exhausted.current,true);assert.equal(output.restDice.spent.current,2);assert.equal(output.restDice.unfilled.current,1);
  assert.ok(output.build.identityWarnings.length);assert.equal(output.build.identityConflicts[0].canonicalValue,1);assert.deepEqual(plain(identities.normalize(output)),plain(output));
});


test('item backups inherit immutable compiled identities and renamed base weapons still supply their profile',()=>{
  const c=boot(),id='["magic-items","","item-one"]',entry={name:'Magic blade',group:'Weapons',source:'magic-items/test.yaml',entryId:id,entryAliases:['old-item'],details:{id:'item-one',base_item:'Old blade',magic_bonus:1}};
  const section={key:'magic-items',entries:[entry]};c.MagicItems.apply(section);
  c.MagicItems.importBackup({kind:'vara.magic-items',version:1,entries:[{id:'item-one',entry:{name:entry.name,group:entry.group,details:{...entry.details},entryId:'forged',entryAliases:['forged']}}]});
  c.MagicItems.apply(section);assert.equal(section.entries[0].entryId,id);assert.deepEqual(plain(section.entries[0].entryAliases),['old-item']);
  const base={name:'New blade',canonicalName:'Old blade',group:'Weapons',entryId:old,details:{type:'martial',damage:'2d6s',properties:'Agile'}};
  assert.equal(c.MagicItems.equipment({...section.entries[0],section:'magic-items'},[{key:'items',entries:[base]}]).details.damage,'2d6s');
});

test('monster overrides keep their editor and rule identities when the source is renamed and moved',()=>{
  const storage=new Map(),localStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  const editorId='["monsters/original.yaml","Beasts","Old beast"]',entryId='["monsters","Beasts","Old beast"]';
  const original={name:'Old beast',group:'Beasts',source:'monsters/original.yaml',editorId,entryId,details:{hp:30}};
  const first=boot({localStorage}),section={key:'monsters',entries:[original]};first.MonsterEditor.apply(section);
  first.MonsterEditor.save(section,section.entries[0],{...section.entries[0],details:{hp:42}});
  const next=boot({localStorage}),updated={key:'monsters',entries:[{...original,name:'New beast',group:'Creatures',source:'monsters/moved.yaml'}]};
  next.MonsterEditor.apply(updated);assert.equal(updated.entries[0].details.hp,42);assert.equal(updated.entries[0].entryId,entryId);
  const duplicate=next.MonsterEditor.save(updated,updated.entries[0],{...updated.entries[0],name:'New duplicate'},true);
  assert.notEqual(duplicate.entryId,entryId);assert.notEqual(duplicate.editorId,editorId);
});


test('repeated feat copies migrate separately while their text answers remain literal',()=>{
  const c=boot(),group='["grant"]',oldGroup='["old-grant"]',feat='["feats","","Current"]',oldFeat='["feats","","Old"]',spell='["spells","Current","Bolt"]',oldSpell='["spells","Old","Bolt"]';
  const first=group+':'+feat,second=first+':slot:1',oldFirst=oldGroup+':'+oldFeat,oldSecond=oldFirst+':slot:1';
  const metadata={identities:{aliases:{[oldGroup]:group,[oldFeat]:feat,[oldSpell]:spell}},automation:{sources:{[feat]:{choices:[{key:'journal',type:'text'},{key:'target',type:'spell'}]}}}};
  const output=c.RuleIdentity.create(metadata,[]).normalize({build:{choices:{[oldGroup]:[oldFeat,oldFeat]},featChoices:{[oldFirst]:{journal:[oldFeat],target:[oldSpell]},[oldSecond]:{journal:['Second answer'],target:[oldSpell]}}}});
  assert.deepEqual(plain(output.build.choices[group]),[feat,feat]);assert.deepEqual(plain(output.build.featChoices[first].journal),[oldFeat]);
  assert.deepEqual(plain(output.build.featChoices[first].target),[spell]);assert.deepEqual(plain(output.build.featChoices[second].journal),['Second answer']);
});


test('alias normalization cannot conceal unsafe keys or invalid resource values from save validation',()=>{
  const c=boot(),rules=c.CharacterRules.create({identities:{aliases:{old:'current'}}},[]);
  const unsafe=JSON.parse('{"build":{"choices":{"__proto__":[]}}}');
  assert.throws(()=>rules.enable(unsafe),/unsafe|reserved|unsupported|property/i);
  assert.throws(()=>rules.enable({build:{casting:{spent:{current:'bad',old:3}}}}),/whole number|integer|number/i);
});


test('archived alias spending cannot cancel later recovery or re-exhaust a rested slot',()=>{
  const c=boot(),identities=c.RuleIdentity.create({identities:{aliases:{old:'current'}}},[]);
  const merged=identities.normalize({build:{casting:{spent:{old:3,current:1},exhausted:{old:true,current:false}}},restDice:{spent:{old:2,current:1}}});
  merged.build.casting.spent.current=2;merged.build.casting.exhausted.current=false;merged.restDice.spent.current=1;
  const restored=identities.normalize(JSON.parse(JSON.stringify(merged)));
  assert.equal(restored.build.casting.spent.current,2);assert.equal(restored.build.casting.exhausted.current,false);assert.equal(restored.restDice.spent.current,1);
  assert.equal(restored.build.identityConflicts[0].aliasValue,3);
});

test('unknown and inactive feat answers and locks remain literal even when they equal a rule alias',()=>{
  const c=boot(),alias='["old-reference"]',canonical='["current-reference"]';
  const identities=c.RuleIdentity.create({identities:{aliases:{[alias]:canonical}}},[]);
  const output=identities.normalize({build:{featChoices:{unknown:{grudge:[alias],removed:[alias]}},choiceLocks:{unknown:{grudge:alias}}}});
  assert.deepEqual(plain(output.build.featChoices.unknown.grudge),[alias]);assert.deepEqual(plain(output.build.featChoices.unknown.removed),[alias]);assert.equal(output.build.choiceLocks.unknown.grudge,alias);
});

test('inactive declared hex and owned-target answers resolve aliases while custom and literal answers stay intact',()=>{
  const c=boot(),oldHex='["spells","Minor hexes","Old hex"]',hex='["spells","Minor hexes","New hex"]',oldOption='["old-feature-option"]',option='["new-feature-option"]';
  const metadata={identities:{aliases:{[oldHex]:hex,[oldOption]:option}},automation:{sources:{inactive:{choices:[
    {key:'hex-Minor',type:'hex'},{key:'target',type:'owned-target'},{key:'custom',type:'owned-target'},
    {key:'journal',type:'text'},{key:'history',type:'select',options:[{id:'0',name:'Zero'}]}]}}}};
  const saved={build:{featChoices:{inactive:{'hex-Minor':[oldHex],target:[oldOption],custom:['custom:'+oldOption],journal:[oldHex],history:[oldHex]}}}};
  const values=c.RuleIdentity.create(metadata,[]).normalize(saved).build.featChoices.inactive;
  assert.deepEqual(plain(values['hex-Minor']),[hex]);assert.deepEqual(plain(values.target),[option]);
  assert.deepEqual(plain(values.custom),['custom:'+oldOption]);assert.deepEqual(plain(values.journal),[oldHex]);assert.deepEqual(plain(values.history),[oldHex]);
});

test('runtime field specifications normalize known legacy spell picks while preserving unknown text',()=>{
  const c=boot(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
  const metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8')),data=require('./helpers/catalog.cjs')();
  const spell=data.find(section=>section.key==='spells').entries.find(entry=>c.CharacterCasting.spellInfo(entry).cantrip),spellId=c.RuleIdentity.entryId('spells',spell),alias='["spells","Old location","Old spell"]';
  const cls=metadata.classes.find(row=>row.name==='Fighter'),source='legacy-alias-feature';cls.features.push({id:source,name:'Legacy learning',level:1,details:'',choices:[],choiceModel:'experience:4'});
  metadata.identities={version:1,aliases:{[alias]:spellId}};
  const rules=c.CharacterRules.create(metadata,data),character=c.CharacterState.normalizeCharacter({level:4,abilities:{str:14,dex:14,con:14,int:14,wis:14,cha:14},build:{enabled:true,classId:cls.id,featChoices:{[source]:{learning:['cantrip'],'learn-cantrip':[alias],grudge:[alias]}}}});
  const result=rules.reconcile(character);
  assert.ok(result.spells.some(row=>row.entryId===spellId && row.featSource===source));
  assert.deepEqual(plain(result.build.featChoices[source]['learn-cantrip']),[spellId]);assert.deepEqual(plain(result.build.featChoices[source].grudge),[alias]);
});

test('upgrade ownership ledgers normalize only when their field and slot sources are recognized',()=>{
  const c=boot(),alias='["old-owner"]',canonical='["current-owner"]',oldLedger=JSON.stringify([alias,'target','upgrades'])+':0',ledger=JSON.stringify([canonical,'target','upgrades'])+':0';
  const identities=c.RuleIdentity.create({identities:{aliases:{[alias]:canonical}}},[]),specs={source:{fields:[{key:'upgrades',type:'select',options:[{id:canonical}],slotSources:[ledger]}]}};
  const output=identities.normalize({build:{featChoices:{source:{upgrades:[alias],'upgrades-sources':[oldLedger],unknown:[oldLedger]}}}},specs);
  assert.deepEqual(plain(output.build.featChoices.source.upgrades),[canonical]);assert.deepEqual(plain(output.build.featChoices.source['upgrades-sources']),[ledger]);assert.deepEqual(plain(output.build.featChoices.source.unknown),[oldLedger]);
});

for(const native of [false,true])test('old monster YAML overrides resolve after a source move, native ID '+native,()=>{
  const first=boot(),original={name:'Before',group:'Beasts',source:'monsters/before.yaml',entryId:'["monsters","Beasts","Before"]',...(native?{}:{editorId:'["monsters/before.yaml","Beasts","Before"]'}),details:{hp:30,...(native?{id:'stable-native'}:{})}};
  const section={key:'monsters',entries:[original]};first.MonsterEditor.apply(section);first.MonsterEditor.save(section,section.entries[0],{...section.entries[0],details:{...section.entries[0].details,hp:42}});
  const backup=plain(first.MonsterEditor.customCollection(section)),next=boot(),updated={key:'monsters',entries:[{...original,name:'After',group:'Creatures',source:'monsters/after.yaml'}]};
  next.MonsterEditor.apply(updated);assert.doesNotThrow(()=>next.MonsterEditor.importCollection(backup,updated));assert.equal(updated.entries[0].details.hp,42);assert.equal(updated.entries[0].entryId,original.entryId);
});

test('unbound local monster additions cannot restore foreign compiled identity fields',()=>{
  const storage=new Map(),localStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
  storage.set('vara.monsters.v1',JSON.stringify({version:1,changes:[{key:'id:custom-local',mode:'addition',entry:{name:'Local creature',group:'Custom monsters',source:'monsters/custom.yaml',entryId:'forged',entryAliases:['published'],editorId:'foreign-editor',details:{id:'custom-local',hp:10}}}]}));
  const c=boot({localStorage}),section={key:'monsters',entries:[]};c.MonsterEditor.apply(section);
  assert.notEqual(section.entries[0].entryId,'forged');assert.notEqual(section.entries[0].editorId,'foreign-editor');assert.ok(!section.entries[0].entryAliases?.includes('published'));
  assert.throws(()=>c.MonsterEditor.validate({name:'Other',group:'Custom monsters',details:{entryId:'forged'}}),/reserved/i);
});


test('canonical metadata IDs are opaque even when a historical component resembles an alias',()=>{
  const c=boot(),id=JSON.stringify(['owner','feature','Historical label',0,1]);
  const identities=c.RuleIdentity.create({classes:[{id:'owner',features:[{id,name:'Feature'}]}],identities:{aliases:{'Historical label':'another-token'}}},[]);
  assert.equal(identities.reference(id),id);assert.equal(identities.reference('prefix:'+id+':slot:1'),'prefix:'+id+':slot:1');
});


test('intermediate exported monster targets resolve through published editor locator history',()=>{
  const first=boot(),editorId='["monsters/original.yaml","Beasts","Original"]',historical='["monsters/one.yaml","Beasts","One"]';
  const original={name:'One',group:'Beasts',source:'monsters/one.yaml',editorId,editorAliases:[historical],entryId:'["monsters","Beasts","Original"]',details:{hp:30}};
  const section={key:'monsters',entries:[original]};first.MonsterEditor.apply(section);first.MonsterEditor.save(section,section.entries[0],{...section.entries[0],details:{hp:42}});
  const backup=plain(first.MonsterEditor.customCollection(section)),next=boot(),updated={key:'monsters',entries:[{...original,name:'Two',source:'monsters/two.yaml'}]};
  next.MonsterEditor.apply(updated);assert.doesNotThrow(()=>next.MonsterEditor.importCollection(backup,updated));assert.equal(updated.entries[0].details.hp,42);
});
