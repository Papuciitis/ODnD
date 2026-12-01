'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
function fixture(choices,saved={}){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const source={id:'unregistered-gift',name:'Unregistered gift',parent:'Feat',automation:{choices}};
  const spells=[0,1,2,3].map(level=>({name:'Test spell '+level,group:level?'Arcane spells':'Arcane cantrips',entryId:'test-spell-'+level,details:{lvl:String(level),description:'Test spell'}}));
  const c=context.CharacterState.normalizeCharacter({level:6,abilities:{int:18,wis:12,cha:16},restDice:{current:3,max:3},build:{enabled:true,featChoices:{[source.id]:saved}}});
  const ctx={c,d:{abilities:c.abilities,skillRanks:{},castings:[{maxCastLevel:2}],classProgressions:[{cls:{casting:{},castingAbilities:['cha']}}]},metadata:{},spells,catalog:[],knownSpellRows:[]};
  const spec=()=>context.CharacterFeats.specification(source,ctx),project=()=>context.CharacterAutomation.project(source,spec(),ctx,{});
  return {context,source,spells,c,ctx,spec,project};
}
const spell=(grantSpell,extra={})=>({key:'learn',label:'Learn a spell',type:'spell',count:1,level:0,traditions:['arcane'],grantSpell,...extra});

test('a spell grant waits for its declared ability choice and keeps the historical spell identity',()=>{
  const h=fixture([spell({abilityChoice:'casting',resource:'free'}),{key:'casting',label:'Casting ability',type:'ability',abilities:['int','con']}],{learn:['test-spell-0']});
  assert.equal(h.project().spells.length,0);
  h.c.build.featChoices[h.source.id].casting=['con'];let row=h.project().spells[0];
  assert.equal(row.castingAbility,'con');assert.equal(row.id,'feat-spell:unregistered-gift:learn:test-spell-0');
  h.c.build.featChoices[h.source.id].casting=['str'];assert.equal(h.project().spells.length,0);
});

test('highest declared casting ability follows effective scores and deterministic declared tie order',()=>{
  const h=fixture([spell({abilityMaximum:['int','wis','cha'],resource:'manual'})],{learn:['test-spell-0']});
  assert.equal(h.project().spells[0].castingAbility,'int');
  h.ctx.d.abilities.cha=20;assert.equal(h.project().spells[0].castingAbility,'cha');
  h.ctx.d.abilities.int=20;assert.equal(h.project().spells[0].castingAbility,'int');
});

test('declared spell ranges follow current casting capacity and retain inactive saved picks',()=>{
  const h=fixture([spell({ability:'int',resource:'restDice'},{level:1,maximumLevel:'casting'})],{learn:['test-spell-2']});
  assert.deepEqual(plain(h.spec().fields[0].options.map(row=>row.id)),['test-spell-1','test-spell-2']);
  assert.equal(h.project().spells.length,1);h.ctx.d.castings[0].maxCastLevel=1;
  assert.equal(h.project().spells.length,0);assert.deepEqual(plain(h.spec().inactive.learn),['test-spell-2']);
  assert.deepEqual(plain(h.c.build.featChoices[h.source.id].learn),['test-spell-2']);
  h.ctx.d.castings[0].maxCastLevel=2;assert.equal(h.project().spells.length,1);
});

test('casting-ability choices include declared bases and active spell-list abilities',()=>{
  const h=fixture([{key:'casting',label:'Casting ability',type:'ability',abilities:['int'],includeCastingAbilities:true}]);
  assert.deepEqual(plain(h.spec().fields[0].options.map(row=>row.id)),['int','cha']);
  h.ctx.d.classProgressions=[];assert.deepEqual(plain(h.spec().fields[0].options.map(row=>row.id)),['int']);
});

test('an explicitly manual cantrip offers its rule cost and never a free cast',()=>{
  const h=fixture([spell({ability:'con',resource:'manual'})],{learn:['test-spell-0']});
  const row=h.project().spells[0],d={featPlan:{sources:[h.source],spells:[row]}};
  const options=h.context.CharacterCasting.castOptions(h.c,d,h.spells[0],row);
  assert.deepEqual(plain(options.map(row=>row.poolId)),['feat:manual']);
});

const catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
test('the five migrated feats use declarations and their saved spell choice keys',()=>{
  for(const [name,keys] of [['Innate magic',['ability','learn-cantrip','casting-ability']],['Invoke dark powers',['learn-cantrip']],['Veil-magic',['learn-cantrip','learn-first','learn-third']],['Waeld-soul',['learn-second']],['Forbidden magic',['learn-forbidden']]]){
    const entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name===name);
    assert.ok(entry.automation,name+' must be declared');
    for(const key of keys)assert.ok(entry.automation.choices.some(field=>field.key===key),name+': '+key);
  }
});

test('migrated spell costs, counts and casting abilities follow their declarations',()=>{
  for(const name of ['Invoke dark powers','Veil-magic','Waeld-soul','Forbidden magic']){
    const rule=plain(catalog.find(section=>section.key==='feats').entries.find(row=>row.name===name).automation);
    assert.ok(rule,name+' must be declared');
    const h=fixture(rule.choices);h.source.automation=rule;h.ctx.spells=catalog.find(section=>section.key==='spells').entries;
    for(const field of h.spec().fields){
      if(field.key==='casting-ability')h.c.build.featChoices[h.source.id][field.key]=['cha'];
      if(field.grantSpell)h.c.build.featChoices[h.source.id][field.key]=field.options.slice(0,field.count).map(row=>row.id);
    }
    const projected=h.project();assert.equal(projected.spells.length,name==='Veil-magic'?4:name==='Waeld-soul'?2:1);
    assert.ok(projected.spells.every(row=>row.castingAbility===(name==='Invoke dark powers'?'con':name==='Veil-magic'?'int':name==='Waeld-soul'?'wis':'cha')));
    if(name==='Invoke dark powers')assert.equal(projected.effect.hpFlat,-3);
    const row=projected.spells.at(-1),entry=h.ctx.spells.find(entry=>h.context.CharacterCasting.spellId(entry)===row.entryId),d={featPlan:{sources:[h.source],spells:projected.spells}};
    h.c.spells=[row];const options=h.context.CharacterCasting.castOptions(h.c,d,entry,row);
    if(['Waeld-soul','Forbidden magic'].includes(name)){
      assert.ok(options.some(row=>row.poolId==='feat:rest'));assert.ok(options.some(row=>row.poolId==='feat:manual'));
      const spent=h.context.CharacterCasting.castSpell(h.c,d,[{key:'spells',entries:h.ctx.spells}],row.id,'feat:rest').character;
      assert.equal(spent.restDice.current,h.c.restDice.current-h.context.CharacterCasting.spellInfo(entry).level);
      h.c.restDice.current=0;assert.equal(h.context.CharacterCasting.castOptions(h.c,d,entry,row).find(row=>row.poolId==='feat:rest').available,false);
    }else assert.deepEqual(plain(options.map(row=>row.poolId)),['feat:manual']);
  }
});

test('migrated spell choices survive backups, data changes, source removal and restoration',()=>{
  const h=fixture([]),data=plain(catalog),meta=plain(metadata),rules=h.context.CharacterRules.create(meta,data);
  let c=rules.enable(h.context.CharacterState.normalizeCharacter({level:6,abilities:{str:16,dex:16,con:16,int:16,wis:16,cha:16},restDice:{current:3,max:6}}));
  c.build.raceId=meta.races.find(row=>row.name==='Human').id;c.build.classId=meta.classes.find(row=>row.name==='Wizard').id;
  let d=rules.derive(c),group=d.choices.find(row=>row.kind==='feat'),entry=data.find(section=>section.key==='feats').entries.find(row=>row.name==='Innate magic');
  c.build.choices[group.id]=[h.context.RuleIdentity.entryId('feats',entry)];
  const source=rules.derive(c).featPlan.sources.find(row=>row.name==='Innate magic');
  assert.ok(entry.automation,'Innate magic must be declared');
  const spec=rules.derive(c).featPlan.specs[source.id],cantrips=spec.fields.find(row=>row.key==='learn-cantrip').options.slice(0,2).map(row=>row.id);
  c.build.featChoices[source.id]={ability:['wis'],'casting-ability':['con'],'learn-cantrip':cantrips};
  c=rules.reconcile(c);const row=c.spells.find(row=>row.featSource===source.id),id=row.id;
  assert.equal(row.castingAbility,'con');assert.equal(rules.derive(c).featPlan.spells.length,1);
  c=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(c));
  meta.automation.sources[source.entryId].choices.find(row=>row.key==='learn-cantrip').count=2;entry.name='Unregistered renamed gift';
  d=rules.derive(c);assert.equal(d.featPlan.spells.length,2);assert.ok(d.featPlan.spells.some(row=>row.id===id));
  const saved=plain(c.build.featChoices[source.id]);c.build.choices[group.id]=[];c=rules.reconcile(c);
  assert.equal(c.spells.some(row=>row.featSource===source.id),false);assert.deepEqual(plain(c.build.featChoices[source.id]),saved);
  c.build.choices[group.id]=[h.context.RuleIdentity.entryId('feats',entry)];c=rules.reconcile(c);
  assert.equal(c.spells.filter(row=>row.featSource===source.id).length,2);assert.ok(c.spells.some(row=>row.id===id));assert.equal(c.restDice.current,3);
});
