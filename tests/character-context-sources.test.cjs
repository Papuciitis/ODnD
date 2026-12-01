'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8')),plain=x=>JSON.parse(JSON.stringify(x));
function context(){const b=vm.createContext({crypto:require('node:crypto').webcrypto});for(const name of ['magic-items','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-checks'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),b);return b;}
const entry=(section,name)=>catalog.find(s=>s.key===section).entries.find(e=>e.name===name),definition=(section,name)=>metadata.automation.sources[entry(section,name).entryId];
test('published feats and backgrounds expose reusable contextual declarations',()=>{
  for(const name of ['Farsight','Shielded mind','Righteousness','Elemental sigils'])assert.ok(definition('feats',name)?.contextRules?.length,name);
  for(const name of ['Doomsayer','Arcane experiment','Outlander sage','Scribe','Sewer rat'])assert.ok(definition('backgrounds',name)?.contextRules?.length,name);
});
test('Righteousness weapon bonuses exclude explicit unarmed attacks',()=>{
  const b=context(),rules=definition('feats','Righteousness').contextRules,ctx={roll:{kind:'attack'},attack:{mode:'unarmed'},target:{kind:'creature',creatureTypes:['undead']}};
  let result=b.CharacterChecks.resolve(rules,ctx);assert.equal(result.bonus,0);assert.equal(b.CharacterChecks.damage(8,result).total,8);
  ctx.attack.mode='melee';result=b.CharacterChecks.resolve(rules,ctx);assert.equal(result.bonus,1);assert.equal(b.CharacterChecks.damage(8,result).total,9);
});
test('published condition rolls use exact current ownership and disappear when removed',()=>{
  const b=context(),c=b.CharacterState.normalizeCharacter({conditions:['Poisoned']}),d={abilities:c.abilities,featPlan:{contextRules:[]}};
  let rules=b.CharacterChecks.rulesFor(c,d,catalog,metadata);assert.ok(rules.length);assert.equal(b.CharacterChecks.resolve(rules,{roll:{kind:'skill'}}).mode,'disadvantage');
  assert.equal(b.CharacterChecks.resolve(rules,{roll:{kind:'attack'}}).mode,'normal');c.conditions=[];assert.deepEqual(plain(b.CharacterChecks.rulesFor(c,d,catalog,metadata)),[]);
  for(const name of ['Weakened','Off-balance','Disoriented','Sickened','Confused','Intoxicated','distracted','clarity','Prone','Soaked'])assert.ok(definition('conditions',name)?.contextRules?.length,name);
});
test('Demolisher doubles only its own qualifying unattended object attacks',()=>{
  const b=context(),item=entry('magic-items','Demolisher (War-hammer)');assert.ok(item);
  const c=b.CharacterState.normalizeCharacter({inventory:[{id:'hammer',entryId:item.entryId,name:item.name,equipped:true,attuned:true,quantity:1}]}),d={abilities:c.abilities,featPlan:{contextRules:[]}},ctx={roll:{kind:'attack'},attack:{mode:'melee',inventoryId:'hammer',entryId:item.entryId},target:{kind:'structure',attended:false,size:'large'}};
  const resolve=()=>b.CharacterChecks.resolve(b.CharacterChecks.rulesFor(c,d,catalog,metadata),ctx);
  assert.equal(b.CharacterChecks.damage(11,resolve()).total,22);ctx.target.kind='creature';ctx.target.creatureTypes=['construct'];assert.equal(b.CharacterChecks.damage(11,resolve()).total,11);
  ctx.target.kind='object';ctx.target.attended=true;assert.equal(b.CharacterChecks.damage(11,resolve()).total,11);ctx.target.attended=false;ctx.attack.inventoryId='other';assert.equal(b.CharacterChecks.damage(11,resolve()).total,11);
  ctx.attack.inventoryId='hammer';c.inventory[0].equipped=false;assert.equal(b.CharacterChecks.damage(11,resolve()).total,11);
});
test('Bard Martial skill retains its existing block effect and restores the missing weapon training picker',()=>{
  const b=context(),rules=b.CharacterRules.create(metadata,catalog),c=rules.enable(b.CharacterState.normalizeCharacter({level:2}));c.build.classId=metadata.classes.find(x=>x.name==='Bard').id;
  let d=rules.derive(c),group=d.choices.find(x=>x.parent==='Bard'&&x.featureName==='Bardic traits'),item=group.options.find(x=>x.name==='Martial skill');assert.ok(item);c.build.choices[group.id]=[item.id];
  d=rules.derive(c);const source=group.id+':'+item.id,spec=d.featPlan.specs[source],field=spec.fields.find(x=>x.key==='weapon-groups');assert.ok(field);assert.ok(field.options.length);
  const selected=field.options[0].id;c.build.featChoices[source]={'weapon-groups':[selected]};d=rules.derive(c);assert.ok(d.weaponGroups.includes(selected));assert.ok(d.effects.equipmentRules.some(x=>x.source==='Martial skill'));
  c.build.choices[group.id]=[];assert.ok(!rules.derive(c).weaponGroups.includes(selected));assert.deepEqual(plain(c.build.featChoices[source]),{'weapon-groups':[selected]});
});
