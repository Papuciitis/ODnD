'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
function declaration(tradition='oath'){
  return {choices:[
    {key:'rounding',label:'Table ruling: number of extra spells',type:'derived-count',basis:'proficiency',divisor:2,rounding:'choice'},
    ...(tradition==='oath'?[]:[{key:'casting-ability',label:'Casting ability',type:'ability',abilities:tradition==='occult'?['int','cha']:['wis','cha']}]),
    {key:'learn-more',label:'Extra '+tradition+' spells',type:'spell',countFrom:'rounding',level:1,maximumLevel:{castingTradition:tradition,fallback:1},traditions:[tradition],grantSpell:{...(tradition==='oath'?{ability:'wis'}:{abilityChoice:'casting-ability'}),resource:'manual'}}
  ]};
}
function fixture(tradition='oath',saved={}){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const source={id:'unregistered-extra-spells',name:'Unregistered extra spell gift',parent:'Feat',automation:declaration(tradition)};
  const spells=['oath','mystic','occult','arcane'].flatMap(kind=>[0,1,2,3,4].map(level=>({name:kind+' spell '+level,group:kind[0].toUpperCase()+kind.slice(1)+(level?' spells':' cantrips'),entryId:kind+'-'+level,details:{lvl:String(level),effect:'Test rules.'}})));
  const c=context.CharacterState.normalizeCharacter({level:6,abilities:{int:16,wis:16,cha:16},restDice:{current:3,max:6},build:{enabled:true,featChoices:{[source.id]:saved}}});
  const ctx={c,d:{abilities:c.abilities,proficiency:4,skillRanks:{},castings:[{profile:{tradition},maxCastLevel:2}]},metadata:{},spells,catalog:[],knownSpellRows:[]};
  const spec=()=>context.CharacterFeats.specification(source,ctx),project=()=>context.CharacterAutomation.project(source,spec(),ctx,{});
  return {context,source,spells,c,ctx,spec,project};
}

test('integral derived counts hide the rounding control and preserve the stored numeric answer',()=>{
  const h=fixture('oath',{rounding:['99'],'learn-more':['oath-1','oath-2']});
  assert.ok(!h.spec().fields.some(field=>field.key==='rounding'));
  assert.deepEqual(plain(h.spec().values.rounding),['2']);
  assert.equal(h.spec().fields.find(field=>field.key==='learn-more').count,2);
  assert.equal(h.project().spells.length,2);
  assert.deepEqual(plain(h.c.build.featChoices[h.source.id].rounding),['99']);
});

test('fractional counts require a valid numeric ruling and retain inactive extra spell picks',()=>{
  const h=fixture('oath',{'learn-more':['oath-1','oath-2']});h.ctx.d.proficiency=3;
  let spec=h.spec();assert.deepEqual(plain(spec.fields.find(field=>field.key==='rounding').options.map(row=>row.id)),['1','2']);
  assert.equal(spec.fields.find(field=>field.key==='learn-more').count,0);assert.equal(h.project().spells.length,0);
  h.c.build.featChoices[h.source.id].rounding=['2'];assert.equal(h.project().spells.length,2);
  h.c.build.featChoices[h.source.id].rounding=['1'];assert.equal(h.project().spells.length,1);
  assert.deepEqual(plain(h.spec().inactive['learn-more']),['oath-2']);
  h.c.build.featChoices[h.source.id].rounding=['9'];assert.equal(h.project().spells.length,0);
  h.c.build.featChoices[h.source.id].rounding=['2'];h.ctx.d.proficiency=5;
  assert.equal(h.spec().fields.find(field=>field.key==='learn-more').count,2,'a saved number remains a number when the fraction changes');
});

test('derived counts respond to declaration changes and remain bounded for unusual runtime values',()=>{
  const h=fixture();h.source.automation.choices[0].divisor=1;
  assert.equal(h.spec().fields.find(field=>field.key==='learn-more').count,4);
  for(const [proficiency,expected] of [[1000,100],[-4,0],[Infinity,0]]){
    h.ctx.d.proficiency=proficiency;assert.equal(h.spec().fields.find(field=>field.key==='learn-more').count,expected);
  }
});

test('tradition casting bounds ignore other traditions and include any-tradition classes',()=>{
  const h=fixture('oath');h.ctx.d.castings.push({profile:{tradition:'arcane'},maxCastLevel:4});
  const options=()=>h.spec().fields.find(field=>field.key==='learn-more').options.map(row=>row.id);
  assert.deepEqual(plain(options()),['oath-1','oath-2']);
  h.ctx.d.castings.push({profile:{tradition:'any'},maxCastLevel:3});assert.deepEqual(plain(options()),['oath-1','oath-2','oath-3']);
  h.ctx.d.castings=[{profile:{tradition:'arcane'},maxCastLevel:4}];assert.deepEqual(plain(options()),['oath-1']);
  h.source.automation.choices.at(-1).maximumLevel='casting';assert.deepEqual(plain(options()),['oath-1','oath-2','oath-3','oath-4']);
});

test('tradition level removal deactivates saved spells and restoration keeps their spell identities',()=>{
  const h=fixture('oath',{'learn-more':['oath-2']});const row=h.project().spells[0];
  assert.equal(row.id,'feat-spell:unregistered-extra-spells:learn-more:oath-2');
  h.ctx.d.castings[0].maxCastLevel=1;assert.equal(h.project().spells.length,0);
  assert.deepEqual(plain(h.spec().inactive['learn-more']),['oath-2']);
  h.ctx.d.castings[0].maxCastLevel=2;assert.equal(h.project().spells[0].id,row.id);
});

test('extra spell declarations retain casting choices and their manual resource boundary',()=>{
  for(const tradition of ['oath','occult','mystic']){
    const h=fixture(tradition,{'learn-more':[tradition+'-1']});
    if(tradition!=='oath'){
      assert.equal(h.project().spells.length,0);
      h.c.build.featChoices[h.source.id]['casting-ability']=['str'];assert.equal(h.project().spells.length,0);
      h.c.build.featChoices[h.source.id]['casting-ability']=['cha'];
    }
    const row=h.project().spells[0],entry=h.spells.find(entry=>entry.entryId===row.entryId),d={featPlan:{sources:[h.source],spells:[row]}};
    assert.equal(row.castingAbility,tradition==='oath'?'wis':'cha');h.c.spells=[row];
    assert.deepEqual(plain(h.context.CharacterCasting.castOptions(h.c,d,entry,row).map(option=>option.poolId)),['feat:manual']);
    const result=h.context.CharacterCasting.castSpell(h.c,d,[{key:'spells',entries:h.spells}],row.id,'feat:manual').character;
    assert.equal(result.restDice.current,3);
  }
});

test('extra spell choices survive backup, source removal and restoration with spent dice intact',()=>{
  const h=fixture(),catalog=plain(require('./helpers/catalog.cjs')()),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
  const metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
  const entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name==='More occult spells known');
  entry.automation={repeatLimit:1,abilityIncrease:false,...declaration('occult')};entry.details.requirements=[];entry.name='Unregistered extra spell gift';
  metadata.automation.sources[entry.entryId]=entry.automation;
  const rules=h.context.CharacterRules.create(metadata,catalog);
  let c=rules.enable(h.context.CharacterState.normalizeCharacter({level:6,abilities:{int:16,wis:16,cha:16},restDice:{current:3,max:6}}));
  c.build.raceId=metadata.races.find(row=>row.name==='Human').id;c.build.classId=metadata.classes.find(row=>row.name==='Fighter').id;
  const group=rules.derive(c).choices.find(row=>row.kind==='feat');c.build.choices[group.id]=[entry.entryId];
  const source=rules.derive(c).featPlan.sources.find(row=>row.entryId===entry.entryId),saved={rounding:['1'],'casting-ability':['cha']};
  const choice=rules.derive(c).featPlan.specs[source.id].fields.find(field=>field.key==='learn-more');saved['learn-more']=[choice.options[0].id];
  c.build.featChoices[source.id]=saved;c=rules.reconcile(c);const row=c.spells.find(row=>row.featSource===source.id);assert.ok(row);
  c=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(c));
  c.build.choices[group.id]=[];c=rules.reconcile(c);assert.ok(!c.spells.some(row=>row.featSource===source.id));
  assert.deepEqual(plain(c.build.featChoices[source.id]),saved);
  c.build.choices[group.id]=[entry.entryId];c=rules.reconcile(c);assert.ok(c.spells.some(item=>item.id===row.id));assert.equal(c.restDice.current,3);
});

test('all three published extra spell feats use their declarations, historical keys and manual casting costs',()=>{
  const catalog=require('./helpers/catalog.cjs')();
  for(const tradition of ['oath','occult','mystic']){
    const entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name==='More '+tradition+' spells known');
    assert.ok(entry.automation,entry.name+' must have a published declaration');
    const h=fixture(tradition,{rounding:['2'],'casting-ability':['cha']});
    h.source.automation=plain(entry.automation);h.ctx.spells=catalog.find(section=>section.key==='spells').entries;h.ctx.d.proficiency=3;
    let spec=h.spec();assert.deepEqual(plain(spec.fields.find(field=>field.key==='rounding').options.map(row=>row.id)),['1','2']);
    const field=spec.fields.find(field=>field.key==='learn-more');assert.equal(field.count,2);
    h.c.build.featChoices[h.source.id]['learn-more']=field.options.slice(0,2).map(row=>row.id);
    h.source.name='Unregistered renamed gift';const granted=h.project().spells;assert.equal(granted.length,2);
    assert.ok(granted.every(row=>row.castingAbility===(tradition==='oath'?'wis':'cha')));
    const row=granted[0],spell=h.ctx.spells.find(entry=>entry.entryId===row.entryId),d={featPlan:{sources:[h.source],spells:granted}};
    assert.equal(row.id,'feat-spell:'+h.source.id+':learn-more:'+row.entryId);h.c.spells=granted;
    assert.deepEqual(plain(h.context.CharacterCasting.castOptions(h.c,d,spell,row).map(option=>option.poolId)),['feat:manual']);
    const cast=h.context.CharacterCasting.castSpell(h.c,d,catalog,row.id,'feat:manual').character;assert.equal(cast.restDice.current,3);
    h.ctx.d.proficiency=2;assert.equal(h.project().spells.length,1);
    assert.deepEqual(plain(h.spec().inactive['learn-more']),[granted[1].entryId]);
    assert.deepEqual(plain(h.c.build.featChoices[h.source.id].rounding),['2']);
    h.ctx.d.proficiency=5;assert.equal(h.project().spells.length,2);
    if(tradition!=='oath'){
      h.c.build.featChoices[h.source.id]['casting-ability']=[];assert.equal(h.project().spells.length,0);
    }
  }
});

test('published extra spell grants retain saved source and spell identities after backup and source restoration',()=>{
  const h=fixture(),catalog=plain(require('./helpers/catalog.cjs')()),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
  const metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
  const entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name==='More occult spells known');
  assert.ok(entry.automation,'the real extra spell source must be declared');
  const rules=h.context.CharacterRules.create(metadata,catalog);
  let c=rules.enable(h.context.CharacterState.normalizeCharacter({level:6,abilities:{str:16,dex:16,con:16,int:16,wis:16,cha:16},restDice:{current:3,max:6}}));
  c.build.raceId=metadata.races.find(row=>row.name==='Human').id;c.build.classId=metadata.classes.find(row=>row.name==='Occultist').id;
  const group=rules.derive(c).choices.find(row=>row.kind==='feat');assert.ok(group.options.some(row=>row.id===entry.entryId));
  c.build.choices[group.id]=[entry.entryId];
  const sourceId=group.id+':'+entry.entryId,spec=rules.derive(c).featPlan.specs[sourceId];assert.ok(spec);
  const selected=spec.fields.find(field=>field.key==='learn-more').options.slice(0,2).map(row=>row.id);
  const saved={rounding:['2'],'casting-ability':['cha'],'learn-more':selected};c.build.featChoices[sourceId]=saved;
  c=rules.reconcile(c);const ids=c.spells.filter(row=>row.featSource===sourceId).map(row=>row.id);assert.equal(ids.length,2);
  assert.deepEqual(plain(ids),selected.map(entryId=>'feat-spell:'+sourceId+':learn-more:'+entryId));
  c=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(c));
  c.build.choices[group.id]=[];c=rules.reconcile(c);assert.ok(!c.spells.some(row=>row.featSource===sourceId));
  assert.deepEqual(plain(c.build.featChoices[sourceId]),saved);
  c.build.choices[group.id]=[entry.entryId];c=rules.reconcile(c);
  assert.deepEqual(plain(c.spells.filter(row=>row.featSource===sourceId).map(row=>row.id)),plain(ids));assert.equal(c.restDice.current,3);
});
