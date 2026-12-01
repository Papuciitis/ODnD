'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8')),plain=value=>JSON.parse(JSON.stringify(value));
function setup(className='Fighter',raceName='Human',level=3){
 const context=vm.createContext({crypto:require('node:crypto').webcrypto});for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-selections','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
 const rules=context.CharacterRules.create(metadata,catalog),c=rules.enable(context.CharacterState.normalizeCharacter({level}));c.build.classId=metadata.classes.find(cls=>cls.name===className).id;c.build.raceId=metadata.races.find(race=>race.name===raceName).id;
 const derive=()=>rules.derive(c),decide=(source,values)=>{c.build.featChoices[source.id]={...c.build.featChoices[source.id],...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value:[value]]))};};
 function feat(name){let d=derive(),group=d.choices.find(group=>group.kind==='feat' && group.options.some(option=>option.name===name));if(!group){const asi=d.choices.find(group=>group.label==='Ability score improvement');assert.ok(asi);c.build.choices[asi.id]=[asi.featureId+':feat'];d=derive();group=d.choices.find(group=>group.kind==='feat' && group.featureId===asi.featureId);}const option=group?.options.find(option=>option.name===name);assert.ok(option,name+' must be offered');c.build.choices[group.id]=[option.id];return derive().features.find(feature=>feature.parent==='Feat' && feature.entryId===option.id);}
 const pick=(source,key,name)=>{const field=derive().featPlan.specs[source.id].fields.find(field=>field.key===key),option=field?.options.find(option=>option.name===name);assert.ok(option,key+' must offer '+name);decide(source,{[key]:option.id});return option;};
 return {context,c,rules,derive,decide,feat,pick};
}

test('Expanded alchemy offers the base tool before level three and printed archetype upgrades',()=>{
 const h=setup('Alchemist','Human',2),source=h.feat('Expanded alchemy');let spec=h.derive().featPlan.specs[source.id];assert.equal(spec.automation,true);
 h.pick(source,'alchemy-tool','Fire');let group=h.derive().choices.find(group=>group.featureName==='Tool of choice');assert.ok(group);assert.equal(group.baseCount,0);assert.equal(group.selected.length,1);
 h.pick(source,'alchemy-tool','Invigorating alchemy');group=h.derive().choices.find(group=>group.parent==='Brewer' && group.featureName==='Brewer techniques');assert.ok(group);assert.equal(group.baseCount,0);assert.equal(group.selected.length,1);
 assert.ok(!h.derive().features.some(feature=>feature.parent==='Brewer' && feature.name==='Extraction cask'));
 const field=h.derive().featPlan.specs[source.id].fields.find(field=>field.key==='alchemy-tool');for(const name of ['Perfected manufacture','Extraction kit','Soul dust'])assert.ok(field.options.some(option=>option.name===name),name+' must remain available from its printed list');
});

test('Expanded alchemy preserves ordinary methods when its constrained method and source disappear',()=>{
 const h=setup('Alchemist','Human',2),source=h.feat('Expanded alchemy');let group=h.derive().choices.find(group=>group.featureName==='Alchemy methods');const ordinary=group.options.filter(option=>!option.requires?.length).slice(0,group.baseCount).map(option=>option.id);h.c.build.choices[group.id]=ordinary;
 const groupId=group.id,extra=h.pick(source,'alchemy-method','Mule');group=h.derive().choices.find(group=>group.id===groupId);assert.ok(group.selected.includes(extra.id));const saved=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(h.rules.reconcile(h.c)));assert.deepEqual(plain(h.rules.derive(saved).featPlan.specs[source.id].values['alchemy-method']),[extra.id]);
 h.c.build.choices[source.groupId]=[];group=h.derive().choices.find(group=>group.featureName==='Alchemy methods');assert.deepEqual(plain(group.selected),ordinary);assert.equal(h.c.build.featChoices[source.id]['alchemy-method'][0],extra.id);
});

test('Expanded alchemy retains the borrowed Brewer option’s Alchemy methods allowance',()=>{
 const h=setup('Alchemist','Human',2),source=h.feat('Expanded alchemy');
 const methods=()=>h.derive().choices.find(group=>group.featureName==='Alchemy methods');
 const base=methods().count;
 h.pick(source,'alchemy-tool','Extra potion recipe');
 const d=h.derive(),brewer=d.choices.find(group=>group.featureName==='Brewer techniques');
 assert.equal(brewer?.borrowed,true);
 assert.equal(brewer.selected.length,1);
 assert.equal(methods().count,base+1);
 h.c.build.choices[source.groupId]=[];
 assert.equal(methods().count,base);
 assert.ok(!h.derive().choices.some(group=>group.id===brewer.id));
});

test('Mixed elemental descendant retains lineage, ability and training through backup and source removal',()=>{
 const h=setup('Fighter','Ginasi',3);let group=h.derive().choices.find(group=>group.featureName==='Ginasi lineage'),pact=group.options.find(option=>option.name==='Pactborn');h.c.build.choices[group.id]=[pact.id];const source=h.feat('Mixed elemental descendant');assert.equal(h.derive().featPlan.specs[source.id].automation,true);
 const before=h.derive(),extra=h.pick(source,'lineage','Stoneborn');h.decide(source,{ability:'dex','training-kind':'skill',training:'Arcana'});let d=h.derive();assert.equal(d.abilities.dex,before.abilities.dex+1);assert.equal(d.hpMaximum,before.hpMaximum+5);assert.equal(d.skillRanks.Arcana,1);assert.ok(d.choices.find(current=>current.id===group.id).selected.includes(extra.id));
 const saved=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(h.rules.reconcile(h.c)));assert.equal(h.rules.derive(saved).skillRanks.Arcana,1);h.c.build.choices[source.groupId]=[];d=h.derive();assert.equal(d.hpMaximum,before.hpMaximum);assert.deepEqual(plain(d.choices.find(current=>current.id===group.id).selected),[pact.id]);assert.equal(h.c.build.featChoices[source.id].lineage[0],extra.id);
});

test('Oathbound courage applies only the blessing and suspends it for a recorded broken oath',()=>{
 const h=setup(),source=h.feat('Oathbound'),before=h.derive();assert.equal(before.featPlan.specs[source.id].automation,true);h.decide(source,{ability:'dex'});h.pick(source,'oath','Oath of courage');let d=h.derive();assert.equal(d.abilities.str,before.abilities.str+2);assert.equal(d.abilities.dex,before.abilities.dex+1);assert.deepEqual(plain(d.immunities),plain(before.immunities));assert.ok(!d.choices.some(group=>group.featureName==='Oath'));
 h.c.conditions=['Broken oath'];d=h.derive();assert.equal(d.abilities.str,before.abilities.str);assert.equal(d.abilities.dex,before.abilities.dex+1);assert.equal(d.featPlan.specs[source.id].values.oath.length,1);
});

test('Oathbound justice follows current Wisdom without granting its sign proficiencies',()=>{
 const h=setup(),source=h.feat('Oathbound'),before=h.derive();h.c.abilities.wis=16;h.decide(source,{ability:'dex'});h.pick(source,'oath','Oath of justice');let d=h.derive();assert.equal(d.effects.weaponDamage,3);assert.deepEqual(plain(d.weaponGroups),plain(before.weaponGroups));assert.equal(d.proficiencies.armor,before.proficiencies.armor);
 h.c.level=6;const later=h.derive().choices.find(group=>group.label==='Ability score improvement' && group.level>source.level);assert.ok(later);h.c.build.choices[later.id]=[later.featureId+':wis'];d=h.derive();assert.equal(d.abilities.wis,18);assert.equal(d.effects.weaponDamage,4);h.c.build.choices[later.id]=[];
 h.c.abilities.wis=8;assert.equal(h.derive().effects.weaponDamage,-1);h.c.conditions=['Broken oath'];assert.equal(h.derive().effects.weaponDamage || 0,0);
});

test('Oathbound truth projects its illusion-check rule without the Insight sign',()=>{
 const h=setup(),source=h.feat('Oathbound'),before=h.derive();h.pick(source,'oath','Oath of truth');const d=h.derive();assert.equal(d.skillRanks.Insight || 0,before.skillRanks.Insight || 0);assert.ok(d.featPlan.contextRules.some(rule=>rule.source===source.id && rule.effects.advantage));h.c.conditions=['Broken oath'];assert.ok(!h.derive().featPlan.contextRules.some(rule=>rule.source===source.id));
});
