'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const bundles={minor2:[2,0,0,false],'minor-ability':[1,0,0,true],'major-minor':[1,1,0,false],'major-ability':[0,1,0,true],'greater-minor2':[2,0,1,false],'greater-major':[0,1,1,false],'greater-ability':[0,0,1,true]};
const includes=ids=>({any:ids.map(includes=>({choice:'bundle',includes}))});
const difference=(left,right)=>({knownCountDifference:{left:{hexTier:left},right:{hexTier:right},minimum:2,excludeSource:true}});
function declaration(){
  return {repeatLimit:100,choices:[
    {key:'bundle',label:'Hex grant',type:'select',options:Object.keys(bundles).map(id=>({id,name:id,...(id.startsWith('major')?{when:difference('minor','major')}:id.startsWith('greater')?{when:difference('major','greater')}:{})}))},
    {key:'casting-ability',label:'Hex casting ability (defaults to Wisdom)',type:'ability',abilities:['dex','wis'],optional:true},
    ...['Minor','Major','Greater'].map((tier,index)=>{const counts=Object.fromEntries(Object.entries(bundles).filter(([,counts])=>counts[index]).map(([id,counts])=>[id,counts[index]]));return {key:'hex-'+tier,label:'Learn '+tier.toLowerCase()+' hexes',type:'hex',tier:tier.toLowerCase(),when:includes(Object.keys(counts)),countByChoice:{choice:'bundle',counts,default:0},grantSpell:{ability:'wis',abilityChoice:'casting-ability',resource:'manual'}};}),
    {key:'ability',label:'Ability score +1',type:'ability',abilities:['str','dex','con','int','wis','cha'],when:includes(Object.keys(bundles).filter(id=>id.endsWith('ability')))}
  ],effects:[{target:'abilities',choice:'ability',amount:1}]};
}
function fixture(saved={},id='unregistered-hex-gift'){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  const source={id,name:'Unregistered hex gift',parent:'Feat',automation:declaration()};
  const spells=['Minor','Major','Greater'].flatMap(tier=>Array.from({length:5},(_,index)=>({name:tier+' hex '+index,group:tier+' hexes',entryId:tier.toLowerCase()+'-'+index,details:{lvl:'0',types:'Hex',cost:'Resolve the hex cost',effect:'Test hex rules.'}})));
  spells.push({name:'Ordinary cantrip',group:'Mystic cantrips',entryId:'ordinary-cantrip',details:{lvl:'0'}});
  const c=context.CharacterState.normalizeCharacter({level:6,abilities:{dex:16,wis:16},restDice:{current:3,max:6},build:{enabled:true,featChoices:{[id]:saved}}});
  const ctx={c,d:{abilities:c.abilities,proficiency:3,skillRanks:{}},metadata:{},spells,catalog:[],knownSpellRows:[]};
  const spec=()=>context.CharacterFeats.specification(source,ctx),project=()=>context.CharacterAutomation.project(source,spec(),ctx,{});
  return {context,source,spells,c,ctx,spec,project};
}
function richKnowledge(h){h.ctx.knownSpellRows=[...Array.from({length:4},(_,index)=>({entryId:'minor-'+index,featSource:'external-minor'})),...Array.from({length:2},(_,index)=>({entryId:'major-'+index,featSource:'external-major'}))];}

test('all seven declared bundles grant their exact hex tiers, counts and optional ability increase',()=>{
  for(const [bundle,counts] of Object.entries(bundles)){
    const saved={bundle:[bundle],ability:['con']};for(const [index,tier] of ['Minor','Major','Greater'].entries())saved['hex-'+tier]=Array.from({length:counts[index]},(_,n)=>tier.toLowerCase()+'-'+n);
    const h=fixture(saved);richKnowledge(h);const spec=h.spec();
    for(const [index,tier] of ['Minor','Major','Greater'].entries())assert.equal(spec.fields.find(field=>field.key==='hex-'+tier)?.count || 0,counts[index],bundle+' '+tier);
    const projected=h.project();assert.equal(projected.spells.length,counts.slice(0,3).reduce((a,b)=>a+b,0),bundle);
    assert.equal(projected.effect.abilities?.con || 0,counts[3]?1:0,bundle);
    for(const row of projected.spells)assert.equal(row.id,'feat-spell:'+h.source.id+':'+(row.entryId.startsWith('minor')?'hex-Minor':row.entryId.startsWith('major')?'hex-Major':'hex-Greater')+':'+row.entryId);
  }
});

test('known-count gates deduplicate external entries after excluding only this source rows',()=>{
  const h=fixture(),options=()=>h.spec().fields.find(field=>field.key==='bundle').options.map(row=>row.id);
  h.ctx.knownSpellRows=[{entryId:'minor-0',featSource:h.source.id},{entryId:'minor-1',featSource:h.source.id}];
  assert.ok(!options().includes('major-minor'));
  h.ctx.knownSpellRows.push({entryId:'minor-0',featSource:'external'},{entryId:'minor-0',featSource:'external-copy'});assert.ok(!options().includes('major-minor'));
  h.ctx.knownSpellRows.push({entryId:'minor-1',featSource:'external'});assert.ok(options().includes('major-minor'),'independently known copies remain counted');
  h.ctx.knownSpellRows.push({entryId:'major-0',featSource:'external'});assert.ok(!options().includes('major-minor'));
  h.ctx.knownSpellRows.push({entryId:'major-1',featSource:'external'});assert.ok(options().includes('greater-major'));
});

test('unavailable bundle options are removed before selection and their answers restore with the gate',()=>{
  const saved={bundle:['major-ability'],'hex-Major':['major-0'],ability:['dex']},h=fixture(saved);
  assert.deepEqual(plain(h.spec().values.bundle),[]);assert.equal(h.project().spells.length,0);assert.equal(h.project().effect.abilities?.dex || 0,0);
  assert.deepEqual(plain(h.c.build.featChoices[h.source.id]),saved);
  h.ctx.knownSpellRows=[{entryId:'minor-0'},{entryId:'minor-1'}];assert.equal(h.project().spells.length,1);assert.equal(h.project().effect.abilities.dex,1);
  h.ctx.knownSpellRows=[];assert.equal(h.project().spells.length,0);
  h.ctx.knownSpellRows=[{entryId:'minor-0'},{entryId:'minor-1'}];assert.equal(h.project().spells[0].id,'feat-spell:'+h.source.id+':hex-Major:major-0');
});

test('hex selectors use their declared tier and count mapping without admitting ordinary cantrips',()=>{
  const h=fixture({bundle:['minor2'],'hex-Minor':['minor-0','minor-1','minor-2']});
  let field=h.spec().fields.find(field=>field.key==='hex-Minor');assert.ok(field.options.every(row=>row.id.startsWith('minor-')));assert.equal(field.count,2);
  h.source.automation.choices.find(row=>row.key==='hex-Minor').countByChoice.counts.minor2=3;assert.equal(h.project().spells.length,3);
  h.source.automation.choices.find(row=>row.key==='hex-Minor').countByChoice.counts.minor2=1000;assert.equal(h.spec().fields.find(field=>field.key==='hex-Minor').count,100);
  h.source.automation.choices.find(row=>row.key==='hex-Minor').countByChoice.counts.minor2=-5;assert.equal(h.spec().fields.find(field=>field.key==='hex-Minor').count,0);
});

test('repeated hex sources keep separate saved answers and historical spell IDs through backups',()=>{
  const h=fixture({bundle:['minor-ability'],'hex-Minor':['minor-0'],ability:['dex']}),second={...h.source,id:h.source.id+':slot:1'};
  h.c.build.featChoices[second.id]={bundle:['minor-ability'],'hex-Minor':['minor-1'],ability:['con']};
  const project=source=>h.context.CharacterAutomation.project(source,h.context.CharacterFeats.specification(source,h.ctx),h.ctx,{});
  const first=project(h.source),later=project(second);assert.equal(first.effect.abilities.dex,1);assert.equal(later.effect.abilities.con,1);
  assert.notEqual(first.spells[0].id,later.spells[0].id);
  h.ctx.c=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(h.c));
  assert.equal(project(second).spells[0].id,later.spells[0].id);assert.deepEqual(plain(h.ctx.c.build.featChoices[h.source.id]),plain(h.c.build.featChoices[h.source.id]));
});

test('hex grants retain Wisdom defaults, allow declared Dexterity and keep costs manual',()=>{
  const h=fixture({bundle:['minor-ability'],'hex-Minor':['minor-0'],ability:['con']});assert.equal(h.project().spells[0].castingAbility,'wis');
  h.c.build.featChoices[h.source.id]['casting-ability']=['dex'];const row=h.project().spells[0];assert.equal(row.castingAbility,'dex');
  const entry=h.spells.find(entry=>entry.entryId===row.entryId),d={featPlan:{sources:[h.source],spells:[row]}};h.c.spells=[row];
  assert.deepEqual(plain(h.context.CharacterCasting.castOptions(h.c,d,entry,row).map(option=>option.poolId)),['feat:manual']);
  const cast=h.context.CharacterCasting.castSpell(h.c,d,[{key:'spells',entries:h.spells}],row.id,'feat:manual');assert.equal(cast.character.restDice.current,3);
});

test('the published Hex casting declaration retains all bundle keys and source-driven tier grants',()=>{
  const catalog=require('./helpers/catalog.cjs')(),entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name==='Hex casting');
  assert.ok(entry.automation,'Hex casting must have a published declaration');assert.equal(entry.automation.repeatLimit,100);
  const options=entry.automation.choices.find(field=>field.key==='bundle').options;assert.deepEqual(options.map(row=>row.id),Object.keys(bundles));
  for(const key of ['hex-Minor','hex-Major','hex-Greater','ability','casting-ability'])assert.ok(entry.automation.choices.some(field=>field.key===key));
  const spells=catalog.find(section=>section.key==='spells').entries,tiers=['Minor','Major','Greater'].map(tier=>spells.filter(entry=>entry.group===tier+' hexes'));
  for(const [bundle,counts] of Object.entries(bundles)){
    const saved={bundle:[bundle],ability:['str']};for(const [index,tier] of ['Minor','Major','Greater'].entries())saved['hex-'+tier]=tiers[index].slice(0,counts[index]).map(entry=>entry.entryId);
    const h=fixture(saved);h.source.automation=plain(entry.automation);h.ctx.spells=spells;
    h.ctx.knownSpellRows=[...tiers[0].slice(0,4),...tiers[1].slice(0,2)].map(entry=>({entryId:entry.entryId,featSource:'external'}));
    h.source.name='Unregistered renamed hex gift';const projected=h.project();assert.equal(projected.spells.length,counts.slice(0,3).reduce((a,b)=>a+b,0),bundle);
    assert.equal(projected.effect.abilities?.str || 0,counts[3]?1:0,bundle);assert.ok(projected.spells.every(row=>row.castingAbility==='wis'));
  }
});

test('published repeated hex picks keep slot ownership, backups and inactive answers through removal and restoration',()=>{
  const h=fixture(),catalog=plain(require('./helpers/catalog.cjs')()),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8'));
  const metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8'));
  const entry=catalog.find(section=>section.key==='feats').entries.find(entry=>entry.name==='Hex casting');assert.ok(entry.automation,'Hex casting must be declared');
  const race=metadata.races.find(row=>row.name==='Human'),trait=race.traits.find(row=>row.name==='Extra Feat');trait.grantsFeat=2;
  const rules=h.context.CharacterRules.create(metadata,catalog);let c=rules.enable(h.context.CharacterState.normalizeCharacter({level:6,abilities:{str:16,dex:16,con:16,int:16,wis:16,cha:16},restDice:{current:3,max:6}}));
  c.build.raceId=race.id;c.build.classId=metadata.classes.find(row=>row.name==='Fighter').id;
  const pickerId=trait.id+':granted-feat',group=rules.derive(c).choices.find(row=>row.id===pickerId);assert.ok(group.options.some(row=>row.id===entry.entryId));
  c.build.choices[pickerId]=[entry.entryId,entry.entryId];
  const first=pickerId+':'+entry.entryId,second=first+':slot:1',hexes=catalog.find(section=>section.key==='spells').entries.filter(entry=>entry.group==='Minor hexes').slice(0,2);
  const firstAnswers={bundle:['minor-ability'],'hex-Minor':[hexes[0].entryId],ability:['dex']},secondAnswers={bundle:['minor-ability'],'hex-Minor':[hexes[1].entryId],ability:['con'],'casting-ability':['dex']};
  c.build.featChoices[first]=firstAnswers;c.build.featChoices[second]=secondAnswers;c=rules.reconcile(c);
  assert.ok(c.spells.some(row=>row.id==='feat-spell:'+first+':hex-Minor:'+hexes[0].entryId));
  const secondSpell='feat-spell:'+second+':hex-Minor:'+hexes[1].entryId;assert.ok(c.spells.some(row=>row.id===secondSpell && row.castingAbility==='dex'));
  c=h.context.CharacterState.importCharacter(h.context.CharacterState.exportCharacter(c));
  c.build.choices[pickerId]=['',entry.entryId];c=rules.reconcile(c);let d=rules.derive(c);
  assert.ok(!c.spells.some(row=>row.featSource===first));assert.ok(c.spells.some(row=>row.id===secondSpell));assert.equal(d.abilities.dex,16);assert.equal(d.abilities.con,17);
  assert.deepEqual(plain(c.build.featChoices[first]),firstAnswers);assert.deepEqual(plain(c.build.featChoices[second]),secondAnswers);
  c.build.choices[pickerId]=[entry.entryId,entry.entryId];c=rules.reconcile(c);d=rules.derive(c);
  assert.ok(c.spells.some(row=>row.featSource===first));assert.ok(c.spells.some(row=>row.id===secondSpell));assert.equal(d.abilities.dex,17);assert.equal(d.abilities.con,17);assert.equal(c.restDice.current,3);
});
