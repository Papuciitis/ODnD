'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=x=>JSON.parse(JSON.stringify(x));
function fixture(automation){
  const b=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-checks','character-actions'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),b);
  const feat={name:'Unknown shared gift',entryId:'fixture-gift',group:'Fixture',details:{requirements:'none'},automation},metadata={races:[],classes:[{id:'one',name:'One',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[{id:'gift',name:'Gift',level:1,choices:[],grantsFeat:1}]}],archetypes:[]},catalog=[{key:'feats',entries:[feat]}],rules=b.CharacterRules.create(metadata,catalog),c=rules.enable(b.CharacterState.normalizeCharacter({level:2}));
  c.build.classId='one';c.build.choices['gift:granted-feat']=[feat.entryId];const source='gift:granted-feat:'+feat.entryId;
  return {b,feat,metadata,catalog,rules,c,source};
}
test('declared legacy benefit fields read historical answers without moving or truncating them',()=>{
  const h=fixture({choices:[{key:'benefits',label:'Benefits',type:'select',count:2,storage:'featBenefits',options:[{id:'rest-die',name:'Rest die',effects:{restDice:1}},{id:'death-bonus',name:'Death bonus',effects:{deathSaveBonus:2}},{id:'occult-slot',name:'Occult slot',effects:{occultSlots:1}}]}]});
  h.c.build.featBenefits[h.feat.entryId]=['rest-die','death-bonus','occult-slot'];const d=h.rules.derive(h.c),spec=d.featPlan.specs[h.source];
  assert.deepEqual(plain(spec.values.benefits),['rest-die','death-bonus']);assert.deepEqual(plain(spec.inactive.benefits),['occult-slot']);assert.equal(spec.fields[0].storageEntryId,h.feat.entryId);assert.equal(d.effects.deathSaveBonus,2);
  const saved=h.b.CharacterState.importCharacter(h.b.CharacterState.exportCharacter(h.c));assert.deepEqual(plain(saved.build.featBenefits[h.feat.entryId]),['rest-die','death-bonus','occult-slot']);assert.ok(!saved.build.featChoices[h.source]?.benefits);
});
test('shared scalar counts use every active class and eligible owned archetype',()=>{
  const h=fixture({effects:[{add:{damage:1}},{target:'damage',countFrom:{basis:'classes'},amount:1},{target:'damage',countFrom:{basis:'archetypes'},amount:1}]});
  assert.equal(h.rules.derive(h.c).effects.damage,2);h.metadata.classes.push({id:'two',name:'Two',hitDie:'d6',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[]});h.c.build.classOrder=['one','two'];assert.equal(h.rules.derive(h.c).effects.damage,3);
  const ctx={c:h.c,d:{classProgressions:[{id:'one'},{id:'two'}],eligibleArchetypes:[{id:'a'},{id:'b'}]},catalog:h.catalog,metadata:h.metadata},source={id:'probe',entryId:h.feat.entryId,automation:h.feat.automation};const spec=h.b.CharacterAutomation.specification(source,ctx,{selection:()=>({values:[],slots:[],inactive:[]})});assert.equal(h.b.CharacterAutomation.project(source,spec,ctx,{}).effect.damage,5);
});
test('source-owned resources/actions survive payment, source removal, backup and rest correctly',()=>{
  const h=fixture({resources:[{key:'uses',label:'Uses',maximum:2,restoreOn:['long']}],actions:[{key:'benefit',label:'Benefit',costs:[{resource:{kind:'declared',key:'uses'},amount:1}],roll:{match:{field:'roll.kind',equals:'save'},effects:{advantage:true}}}]});
  let d=h.rules.derive(h.c);assert.equal(d.featPlan.resources.length,1);assert.equal(d.featPlan.actions.length,1);const id=h.source+':resource:uses',act=h.source+':action:benefit',ctx={roll:{kind:'save'}};
  let plan=h.b.CharacterActions.derive(h.c,d),result=h.b.CharacterActions.execute(h.c,plan,act,{context:ctx}),c=result.character;assert.equal(c.build.actions.spent[id],1);
  c=h.rules.reconcile(c);assert.equal(c.build.actions.spent[id],1);c=h.b.CharacterState.importCharacter(h.b.CharacterState.exportCharacter(c));c.build.choices['gift:granted-feat']=[];c=h.rules.rest(c,'long');assert.equal(c.build.actions.spent[id],1);
  c.build.choices['gift:granted-feat']=[h.feat.entryId];c=h.rules.rest(c,'short');assert.equal(c.build.actions.spent[id],1);c=h.rules.rest(c,'long');assert.equal(c.build.actions.spent[id],0);
});
test('recorded condition terms and compiled group selection are reusable source conditions',()=>{
  const h=fixture({effects:[{add:{restDice:2},when:{all:[{selectedGroup:{groupId:'oath'}},{not:{conditionTerms:['broken','oath']}}]}}]});
  const ctx={c:h.c,d:{choices:[{id:'oath',selected:['chosen']}]}};
  assert.equal(h.b.CharacterAutomation.condition(h.feat.automation.effects[0].when,{id:'x'},ctx),true);h.c.conditions=['OATH — BROKEN'];assert.equal(h.b.CharacterAutomation.condition(h.feat.automation.effects[0].when,{id:'x'},ctx),false);h.c.conditions=[];ctx.d.choices[0].selected=[];assert.equal(h.b.CharacterAutomation.condition(h.feat.automation.effects[0].when,{id:'x'},ctx),false);
});
test('spell-level maps keep one historical answer and structured school filters ignore description prose',()=>{
  const h=fixture({choices:[{key:'mode',label:'Mode',type:'select',count:1,options:[{id:'cantrip',name:'Cantrip'},{id:'spell',name:'Spell'}]},{key:'learn',label:'Learn',type:'spell',level:0,levelByChoice:{choice:'mode',levels:{cantrip:0,spell:1}},traditions:['mystic'],excludeSchools:['necromancy']} ]});
  const entries=[{entryId:'zero',name:'Zero',group:'Mystic cantrips',details:{lvl:0,types:'Protection',effect:'Prevents damage.'}},{entryId:'one',name:'One',group:'Mystic spells',details:{lvl:1,types:'Protection',effect:'Reduces damage.'}},{entryId:'necro',name:'Necro',group:'Mystic cantrips',details:{lvl:0,types:'Necromancy'}}];h.catalog.push({key:'spells',entries});
  h.c.build.featChoices[h.source]={mode:['cantrip'],learn:['zero']};let spec=h.rules.derive(h.c).featPlan.specs[h.source];assert.deepEqual(plain(spec.fields.find(x=>x.key==='learn').options.map(x=>x.id)),['zero']);
  h.c.build.featChoices[h.source].mode=['spell'];spec=h.rules.derive(h.c).featPlan.specs[h.source];assert.deepEqual(plain(spec.fields.find(x=>x.key==='learn').options.map(x=>x.id)),['one']);assert.deepEqual(plain(spec.inactive.learn),['zero']);assert.deepEqual(plain(h.c.build.featChoices[h.source].learn),['zero']);
});
