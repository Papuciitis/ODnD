'use strict';

const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
function setup(){
 const browser=vm.createContext({});
 for(const name of ['entry-order','character-state','character-casting','character-automation','character-feats'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),browser);
 const State=browser.CharacterState,Casting=browser.CharacterCasting,Automation=browser.CharacterAutomation;
 const c=State.normalizeCharacter({level:4,abilities:{int:16,wis:12,cha:14},restDice:{current:4,max:4},build:{enabled:true,casting:{enabled:true}},training:{skills:{Performance:2},skillBonuses:{Performance:1}}});
 const spell={name:'Unregistered blessing',group:'Oath spells',details:{lvl:1,effect:'Make a spell attack.'}},id=Casting.spellId(spell);
 const source={id:'unregistered-source',entryId:'unregistered-entry',name:'Unregistered spell source',automation:{choices:[]}};
 const row={id:'feat-spell:'+source.id+':learn:'+id,entryId:id,name:spell.name,featSource:source.id,classId:'',castingAbility:'wis',prepared:true};
 c.spells=[row];
 const primary={id:'primary',name:'Unregistered primary',casting:{mode:'leveled',tradition:'arcane',progression:[{level:1,slots:[{level:1,max:3}]}]}},secondary={id:'secondary',name:'Unregistered secondary',casting:{mode:'occult',tradition:'occult',progression:[{level:1,slotCount:2}],slotLevelRule:{basis:'classLevel',divisor:2,rounding:'up'}}};
 function view(character=c,ruleCasting={resource:'classSlots',poolKinds:['occult']}){
  const castings=[primary,secondary].map(cls=>Casting.derive(character,cls,{abilities:character.abilities,classLevel:2}));
  return {cls:primary,abilities:{...character.abilities},skillRanks:{Performance:2,Insight:1},skillBonuses:{Performance:1,Insight:0},proficiency:2,castings,casting:castings[0],classProgressions:[{id:primary.id,cls:primary,level:2},{id:secondary.id,cls:secondary,level:2}],featPlan:{sources:[source],spells:[{...row,ruleCasting}]}};
 }
 function project(grantSpell,values={}){
  const field={key:'learn',grantSpell,options:[{id,name:spell.name}]},spec={fields:[field],values:{learn:[id],...values}};
  return Automation.project(source,spec,{c,d:view(),spells:[spell],metadata:{},catalog:[]},{});
 }
 return {browser,State,Casting,Automation,c,spell,source,row,view,project,primary,secondary};
}

test('granted casting resolves the selected skill and resource into live metadata without changing spell identity',()=>{
 const h=setup(),grant={skillChoice:'casting-skill',resourceByChoice:{choice:'method',resources:{rest:'restDice',fatigue:'manual'}}};
 const result=h.project(grant,{'casting-skill':['Performance'],method:['rest']});
 assert.equal(result.spells.length,1);
 assert.equal(result.spells[0].id,h.row.id);
 assert.deepEqual(plain(result.spells[0].ruleCasting),{resource:'restDice',skill:'Performance'});
 assert.equal(h.project(grant,{'casting-skill':['Performance'],method:['fatigue']}).spells[0].ruleCasting.resource,'manual');
 assert.equal(h.project(grant,{method:['rest']}).spells.length,0,'a missing selected skill cannot produce a usable grant');
 assert.equal(h.project(grant,{'casting-skill':['Performance']}).spells.length,0,'a missing method cannot silently gain a free or rest cast');
 assert.equal(h.project(grant,{'casting-skill':['Performance'],method:['toString']}).spells.length,0,'an unmapped controller cannot read an inherited object property');
});

test('class-slot restrictions survive projection',()=>{
 const h=setup(),result=h.project({ability:'wis',resource:'classSlots',poolKinds:['occult']});
 assert.deepEqual(plain(result.spells[0].ruleCasting),{resource:'classSlots',poolKinds:['occult']});
});

test('granted rest-die casting permits a manual alternative only when the declaration authorizes it',()=>{
 const h=setup();h.c.restDice.current=0;
 const projected=h.project({ability:'wis',resource:'restDice'}),d=h.view(h.c,projected.spells[0].ruleCasting);
 const options=h.Casting.castOptions(h.c,d,h.spell,h.row);
 assert.deepEqual(plain(options.map(option=>option.poolId)),['feat:rest']);
 assert.equal(options[0].available,false);
 assert.throws(()=>h.Casting.castSpell(h.c,d,[{key:'spells',entries:[h.spell]}],h.row.id,'feat:manual'),/unavailable/);
 const alternative=h.project({ability:'wis',resource:'restDice',manualAlternative:true});
 assert.equal(alternative.spells[0].ruleCasting.manualAlternative,true);
 d.featPlan.spells=alternative.spells;
 assert.deepEqual(plain(h.Casting.castOptions(h.c,d,h.spell,h.row).map(option=>option.poolId)),['feat:rest','feat:manual']);
 assert.equal(h.Casting.castSpell(h.c,d,[{key:'spells',entries:[h.spell]}],h.row.id,'feat:manual').character.restDice.current,0);
 const restricted=h.view(h.c,{resource:'classSlots',poolKinds:['occult']});
 assert.ok(!h.Casting.castOptions(h.c,restricted,h.spell,h.row).some(option=>option.poolId==='feat:manual'));
 restricted.featPlan.spells[0].ruleCasting.manualAlternative=true;
 assert.ok(h.Casting.castOptions(h.c,restricted,h.spell,h.row).some(option=>option.poolId==='feat:manual'));
});

test('explicit spell eligibility gates retain the selection while withholding its grant',()=>{
 const h=setup(),grant={ability:'wis',resource:'restDice',when:{choice:'eligibility',includes:'confirmed'}};
 assert.equal(h.project(grant).spells.length,0);
 assert.equal(h.project(grant,{eligibility:['confirmed']}).spells.length,1);
 assert.equal(h.row.entryId,h.Casting.spellId(h.spell));
});

test('a generic benefit select includes active casting abilities without allowing its own grants to authorize new answers',()=>{
 const h=setup(),d=h.view();d.classProgressions[1].cls.castingAbilities=['wis'];
 h.source.automation={choices:[{key:'benefit',label:'Benefit',type:'select',includeCastingAbilities:true,options:[{id:'slot',name:'Extra slot',effects:{occultSlots:1}},{id:'int',name:'Intelligence'},{id:'cha',name:'Charisma'}]}],effects:[{target:'abilities',choice:'benefit',amount:1,when:{not:{choice:'benefit',includes:'slot'}}}]};
 const ctx={c:h.c,d,catalog:[],spells:[],metadata:{},knownSpellRows:[{featSource:h.source.id,castingAbility:'con'},{featSource:'another-source',castingAbility:'dex'}]};
 h.c.build.featChoices[h.source.id]={benefit:['wis']};
 const spec=()=>h.browser.CharacterFeats.specification(h.source,ctx),project=()=>h.Automation.project(h.source,spec(),ctx,{});
 assert.deepEqual(plain(spec().fields[0].options.map(option=>option.id)),['slot','int','cha','wis','dex']);
 assert.deepEqual(plain(project().effect.abilities),{wis:1});
 h.c.build.featChoices[h.source.id].benefit=['slot'];assert.equal(project().effect.occultSlots,1);assert.equal(project().effect.abilities,undefined);
 d.classProgressions[1].cls.castingAbilities=[];h.c.build.featChoices[h.source.id].benefit=['wis'];
 assert.equal(project().effect.abilities,undefined);assert.deepEqual(plain(spec().inactive.benefit),['wis']);
});

test('skill casting uses the current full check bonus from the live granted row',()=>{
 const h=setup(),d=h.view(h.c,{resource:'restDice',skill:'Performance'});
 assert.equal(typeof h.Casting.spellModifier,'function');
 assert.equal(h.Casting.spellAbility(d,h.row),'cha','roll context follows the selected skill ability');
 assert.equal(h.Casting.spellModifier(d,h.row),7,'Charisma +2, expertise +4 and skill bonus +1');
 d.skillRanks.Performance=0;d.skillBonuses.Performance=3;
 assert.equal(h.Casting.spellModifier(d,h.row),5);
 d.featPlan.spells[0].ruleCasting.skill='Insight';
 assert.equal(h.Casting.spellAbility(d,h.row),'wis');
 assert.equal(h.Casting.spellModifier(d,h.row),3,'changing the selected skill updates existing saved rows');
 assert.equal(h.Casting.spellModifier(d,{castingAbility:'int'}),3,'ordinary spell modifiers retain ability casting');
});

test('a granted spell spends only its compatible secondary-class occult pool',()=>{
 const h=setup(),d=h.view(),options=h.Casting.castOptions(h.c,d,h.spell,h.row);
 assert.equal(options.length,1);
 assert.equal(options[0].poolId,'class:secondary:occult');
 assert.equal(options[0].classId,'secondary');
 const spent=h.Casting.castSpell(h.c,d,[{key:'spells',entries:[h.spell]}],h.row.id,options[0].id).character;
 assert.equal(spent.build.casting.spent['class:secondary:occult'],1);
 assert.equal(spent.build.casting.spent['class:primary:slot:1'],undefined);
 assert.equal(h.c.build.casting.spent['class:secondary:occult'],undefined,'the input remains unchanged');
 assert.equal(h.Casting.castOptions(spent,h.view(spent),h.spell,h.row)[0].available,true);
});

test('restricted grants reject nonmatching and stale secondary pools without spending',()=>{
 const h=setup(),d=h.view();
 assert.throws(()=>h.Casting.castSpell(h.c,d,[{key:'spells',entries:[h.spell]}],h.row.id,'class:primary:slot:1'),/unavailable/);
 const changed=plain(h.c);changed.build.featChoices[h.source.id]={method:['manual']};
 const freshPrimary=h.view(changed).casting,staleSecondary={...d,casting:freshPrimary};
 assert.throws(()=>h.Casting.castSpell(changed,staleSecondary,[{key:'spells',entries:[h.spell]}],h.row.id,'class:secondary:occult'),/changed|Recalculate/);
 assert.deepEqual(plain(changed.build.casting.spent),{});
 d.castings=d.castings.slice(0,1);
 assert.equal(h.Casting.castOptions(h.c,d,h.spell,h.row).length,0,'an inactive occult source cannot fall back to another slot kind');
});

test('selected manual methods retain manual cantrip costs while selected rest methods debit rest dice',()=>{
 const h=setup(),d=h.view(h.c,{resource:'restDice'}),option=h.Casting.castOptions(h.c,d,h.spell,h.row).find(option=>option.poolId==='feat:rest');
 const spent=h.Casting.castSpell(h.c,d,[{key:'spells',entries:[h.spell]}],h.row.id,option.id).character;
 assert.equal(spent.restDice.current,3);
 const cantrip={...h.spell,group:'Mystic cantrips',details:{effect:'Listed component cost.'}},cantripRow={...h.row,entryId:h.Casting.spellId(cantrip)};
 d.featPlan.spells=[{...cantripRow,ruleCasting:{resource:'manual'}}];
 assert.deepEqual(plain(h.Casting.castOptions(h.c,d,cantrip,cantripRow)).map(option=>option.poolId),['feat:manual']);
});

const catalog=require('./helpers/catalog.cjs')();
const manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
const metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
function declared(name){
 const h=setup(),entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name);
 assert.ok(entry?.automation,name+' must use a declaration');
 h.source.name=entry.name;h.source.entryId=h.browser.RuleIdentity.entryId('feats',entry);h.source.parent='Feat';h.source.automation=plain(metadata.automation.sources[h.source.entryId]);
 const d=h.view(),ctx={c:h.c,d,catalog,spells:catalog.find(section=>section.key==='spells').entries,metadata:{},knownSpellRows:[],ownedSources:[]};
 const saved=h.c.build.featChoices[h.source.id]={},spec=()=>h.browser.CharacterFeats.specification(h.source,ctx),project=()=>h.Automation.project(h.source,spec(),ctx,{sources:ctx=>ctx.ownedSources});
 const options=key=>spec().fields.find(field=>field.key===key)?.options || [];
 return {...h,ctx,saved,spec,project,options};
}

test('the combined feats and Tiefling retain their source choices as declarations',()=>{
 const keys={
  'Infernal magic':['learn-1','learn-2','learn-3'],
  'Latent power':['learn-cantrip','learn-latent','casting-method'],
  'Firbolg spiritsong':['song-mode','song-casting','learn-song'],
  'Occult gnosis':['learn-gnosis'],
  'Occultist knowledge':['occult-benefit'],
  'Extra occult casting':['ability']
 };
 for(const [name,expected] of Object.entries(keys)){
  const h=declared(name);
  for(const key of expected)assert.ok(h.source.automation.choices.some(field=>field.key===key),name+': '+key);
 }
 const tiefling=metadata.races.find(race=>race.name==='elf').traits.flatMap(feature=>feature.choices || []).flatMap(group=>group.options).find(option=>option.name==='Tiefling');
 const rule=metadata.automation.sources[tiefling.id];
 assert.ok(rule,'Tiefling must use a declaration');
 assert.equal(rule.choices.find(field=>field.key==='racial-upgrades').upgradeable,true);
 assert.deepEqual(rule.choices.find(field=>field.key==='racial-upgrades').options.map(option=>option.id),['damage','action','bonus','range']);
});

test('Firbolg source choices require confirmation of the current spell and use the selected full skill bonus',()=>{
 const h=declared('Firbolg spiritsong');
 h.saved['song-mode']=['cantrip'];h.saved['song-casting']=['Performance'];
 const cantrips=h.options('learn-song');assert.ok(cantrips.length>=2);
 const first=cantrips[0].id,second=cantrips[1].id;h.saved['learn-song']=[first];
 assert.equal(h.project().spells.length,0);
 h.saved['song-eligibility']=[first];let granted=h.project().spells[0];
 assert.equal(granted.id,'feat-spell:'+h.source.id+':learn-song:'+first);
 assert.deepEqual(plain(granted.ruleCasting),{resource:'free',skill:'Performance'});
 h.ctx.d.featPlan={sources:[h.source],spells:[granted]};
 assert.equal(h.Casting.spellModifier(h.ctx.d,granted),7);
 h.saved['learn-song']=[second];assert.equal(h.project().spells.length,0);
 assert.deepEqual(plain(h.saved['song-eligibility']),[first],'changing the spell does not erase the old confirmation');
 h.saved['song-mode']=['spell'];h.saved['learn-song']=[h.options('learn-song')[0].id];
 h.saved['song-eligibility']=[h.saved['learn-song'][0]];h.saved['song-casting']=['Insight'];
 granted=h.project().spells[0];assert.deepEqual(plain(granted.ruleCasting),{resource:'restDice',skill:'Insight'});
 h.c.restDice.current=0;
 const chosenSpell=h.ctx.spells.find(entry=>h.Casting.spellId(entry)===granted.entryId),castingView={...h.ctx.d,featPlan:{sources:[h.source],spells:[granted]}};
 const options=h.Casting.castOptions(h.c,castingView,chosenSpell,granted);assert.deepEqual(plain(options.map(option=>option.poolId)),['feat:rest']);assert.equal(options[0].available,false);
 for(const option of h.options('learn-song')){
  const entry=h.ctx.spells.find(entry=>h.Casting.spellId(entry)===option.id);
  assert.ok(!String(entry.details.types || '').toLowerCase().split(/[\s,;]+/).includes('necromancy'));
 }
 h.source.name='Unregistered spiritsong';assert.equal(h.project().spells[0].id,granted.id);
});

test('Latent power source method controls costs and its psychic confirmation follows the exact selected spell',()=>{
 const h=declared('Latent power');
 h.saved['learn-cantrip']=[h.options('learn-cantrip')[0].id];
 const spells=h.options('learn-latent');assert.ok(spells.length>=2);h.saved['learn-latent']=[spells[0].id];
 h.saved['casting-method']=['rest'];let row=h.project().spells.find(row=>row.entryId===spells[0].id);
 assert.equal(row.ruleCasting.resource,'restDice');const historicalId=row.id;
 h.c.restDice.current=0;
 const chosenSpell=h.ctx.spells.find(entry=>h.Casting.spellId(entry)===row.entryId),options=h.Casting.castOptions(h.c,{...h.ctx.d,featPlan:{sources:[h.source],spells:h.project().spells}},chosenSpell,row);
 assert.deepEqual(plain(options.map(option=>option.poolId)),['feat:rest']);assert.equal(options[0].available,false);
 h.saved['casting-method']=['fatigue'];row=h.project().spells.find(row=>row.id===historicalId);assert.equal(row.ruleCasting.resource,'manual');
 h.saved['casting-method']=['psychic'];assert.equal(h.project().spells.length,1,'only the independent cantrip is active before confirmation');
 h.saved['psychic-eligibility']=[spells[0].id];assert.equal(h.project().spells.find(row=>row.id===historicalId).ruleCasting.resource,'manual');
 h.saved['learn-latent']=[spells[1].id];assert.equal(h.project().spells.length,1);
 assert.deepEqual(plain(h.saved['psychic-eligibility']),[spells[0].id]);
 const saved=h.State.importCharacter(h.State.exportCharacter(h.c));assert.deepEqual(plain(saved.build.featChoices[h.source.id]),plain(h.saved));
});

test('Occult gnosis reads the original benefits array and grants only occult-slot casting',()=>{
 const h=declared('Occult gnosis');h.c.build.featBenefits[h.source.entryId]=['spell','occult-slot','rest-die'];
 h.saved['learn-gnosis']=[h.options('learn-gnosis')[0].id];
 const projected=h.project();assert.equal(projected.effect.deathSaveSlots,-1);assert.equal(projected.effect.occultSlots,1);assert.equal(projected.effect.restDice,undefined);
 assert.deepEqual(plain(projected.spells[0].ruleCasting),{resource:'classSlots',poolKinds:['occult']});
 assert.deepEqual(plain(h.spec().inactive.benefits),['rest-die']);
 assert.deepEqual(plain(h.c.build.featBenefits[h.source.entryId]),['spell','occult-slot','rest-die']);
});

test('Extra occult casting source recognizes a secondary Occultist level',()=>{
 const h=declared('Extra occult casting');h.saved.ability=['con'];
 assert.equal(h.project().effect.occultSlots,undefined);
 h.ctx.d.classProgressions[1].cls.name='Occultist';
 assert.equal(h.project().effect.occultSlots,1);assert.equal(h.ctx.d.cls.name,'Unregistered primary');
 assert.deepEqual(plain(h.project().effect.abilities),{con:1});
});

test('Occultist knowledge keeps legacy answers while allowing a secondary class casting ability',()=>{
 const h=declared('Occultist knowledge');h.ctx.d.classProgressions[1].cls.castingAbilities=['wis'];
 assert.deepEqual(plain(h.options('occult-benefit').slice(0,3).map(option=>option.id)),['slot','int','cha']);
 assert.ok(h.options('occult-benefit').some(option=>option.id==='wis'));
 h.saved['occult-benefit']=['wis'];let effect=h.project().effect;
 assert.deepEqual(plain(effect.abilities),{wis:1});assert.equal(effect.knownSpells,1);assert.equal(effect.castingTradition,'occult');
 h.saved['occult-benefit']=['int'];assert.deepEqual(plain(h.project().effect.abilities),{int:1});
 h.saved['occult-benefit']=['cha'];assert.deepEqual(plain(h.project().effect.abilities),{cha:1});
 h.saved['occult-benefit']=['slot'];effect=h.project().effect;assert.equal(effect.occultSlots,1);assert.equal(effect.abilities,undefined);
 h.saved['occult-benefit']=['wis'];h.ctx.d.classProgressions[1].cls.castingAbilities=[];
 assert.equal(h.project().effect.abilities,undefined);assert.deepEqual(plain(h.saved['occult-benefit']),['wis']);
});

test('Infernal source extends the owned Tiefling list and ignores its old arbitrary cantrip answer',()=>{
 const h=declared('Infernal magic'),grant=h.source.automation.grants[0];
 assert.equal(grant.targetChoice,'racial-upgrades');
 assert.ok(!h.source.automation.choices.some(field=>field.key==='cantrip'));
 assert.ok(h.source.automation.choices.filter(field=>field.grantSpell).every(field=>field.grantSpell.manualAlternative===true),'HP and fatigue remain explicit alternatives to Infernal rest-die casting');
 h.saved.cantrip=['old-unrelated-cantrip'];
 h.ctx.ownedSources=[{id:'owned-tiefling',automationId:grant.targetSource,name:'Unregistered ancestry source',parent:'Feature'}];
 let projected=h.project();assert.equal(projected.grants.length,0);
 assert.equal(projected.extraLists.length,1);assert.equal(projected.extraLists[0].targetSource,'owned-tiefling');assert.equal(projected.extraLists[0].targetChoice,'racial-upgrades');
 h.ctx.ownedSources=[];projected=h.project();assert.equal(projected.extraLists.length,0);
 assert.deepEqual(plain(h.saved.cantrip),['old-unrelated-cantrip']);
});

for(const [name,knownBonus] of [['Occult gnosis',0],['Occultist knowledge',1],['Extra occult casting',0]])test('published occult capacity feat '+name+' from a Wizard improvement affects the owned secondary Occultist',()=>{
  const browser=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const file of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-actions','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',file+'.js'),'utf8'),browser);
  const State=browser.CharacterState,rules=browser.CharacterRules.create(metadata,catalog),wizard=metadata.classes.find(cls=>cls.name==='Wizard'),occultist=metadata.classes.find(cls=>cls.name==='Occultist');
  let c=rules.enable(State.normalizeCharacter({level:5,abilities:{str:16,dex:16,con:16,int:16,wis:16,cha:16},restDice:{current:5,max:5}}));
  c.build.classId=wizard.id;c.build.classOrder=[wizard.id,wizard.id,occultist.id,wizard.id,wizard.id];
  c=rules.reconcile(c);const baseline=rules.derive(c),baseOccult=baseline.castings.find(owner=>owner.classId===occultist.id),baseWizard=baseline.castings.find(owner=>owner.classId===wizard.id);
  const asi=baseline.choices.find(group=>group.parent==='Wizard' && group.label==='Ability score improvement');assert.ok(asi,name+': Wizard improvement');
  c.build.choices[asi.id]=[asi.featureId+':feat'];
  let d=rules.derive(c),group=d.choices.find(group=>group.kind==='feat' && group.featureId===asi.featureId),option=group?.options.find(option=>option.name===name);assert.ok(option,name+' is eligible after the secondary Occultist level');
  c.build.choices[group.id]=[option.id];
  const source=rules.derive(c).featPlan.sources.find(source=>source.parent==='Feat' && source.entryId===option.id);assert.equal(source.classId,wizard.id);
  if(name==='Occult gnosis')c.build.featBenefits[source.entryId]=['occult-slot','rest-die'];
  if(name==='Occultist knowledge')c.build.featChoices[source.id]={'occult-benefit':['slot']};
  if(name==='Extra occult casting')c.build.featChoices[source.id]={ability:['con']};
  c=rules.reconcile(c);d=rules.derive(c);
  const occult=d.castings.find(owner=>owner.classId===occultist.id),primary=d.castings.find(owner=>owner.classId===wizard.id);
  assert.equal(occult.pools.find(pool=>pool.kind==='occult').max,baseOccult.pools.find(pool=>pool.kind==='occult').max+1,name+': secondary occult slots');
  assert.equal(occult.knownSpells,baseOccult.knownSpells+knownBonus,name+': secondary known-spell budget');
  assert.equal(primary.knownSpells,baseWizard.knownSpells,name+': primary learning allowance stays scoped');
  if(name==='Extra occult casting')assert.equal(d.abilities.con,baseline.abilities.con+1,'the ability increase still belongs to the character');
});
