import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const moduleURL=new URL('../tabletop/web/spatial-sources.mjs',import.meta.url);
const api=()=>import(moduleURL);
const plain=value=>JSON.parse(JSON.stringify(value));
const range=feet=>({mode:'feet',feet});
const automatic=(feet=60,extra={})=>({kind:'darkvision',range:range(feet),revealsTerrain:true,...extra});
const cap=(id='one',extra={})=>({id,activationId:id,kind:'darkvision',range:range(60),operation:'grant',activation:'manual',sourceName:'A source',sourceType:'feature',...extra});
const unknown=(id='unknown',extra={})=>({...cap(id,{activation:'automatic',range:{mode:'unknown'}}),reason:'unknown-range',label:'Unknown sight',...extra});
function upstream(){
  const context=vm.createContext({RulesConfig:{abilityNames:{str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'}}});
  for(const name of ['magic-items','character-checks','character-automation','character-vision']){
    const url=new URL('../web/'+name+'.js',import.meta.url);
    vm.runInContext(fs.readFileSync(url,'utf8'),context,{filename:fileURLToPath(url)});
  }
  return context;
}
function withVision(context,fn){
  const previous=globalThis.CharacterVision;
  globalThis.CharacterVision=context.CharacterVision;
  try{return fn();}finally{if(previous===undefined)delete globalThis.CharacterVision;else globalThis.CharacterVision=previous;}
}
const declaration=(key,extra={})=>({key,kind:'darkvision',range:range(60),operation:'grant',activation:'automatic',source:'gift',sourceName:'A selected gift',declarationEntryId:'gift',...extra});

test('normalization copies compact claims and forces nonvisual terrain policy',async()=>{
  const {normalizeSpatialProfile}=await api();
  assert.deepEqual(normalizeSpatialProfile(),{normalVision:true,automaticSenses:[],activatableSenses:[],lightSources:[],unresolved:[]});
  const raw={normalVision:false,automaticSenses:[automatic(30,{kind:'blindsight',constraints:{hearing:true,imprecise:true},revealsTerrain:true})],activatableSenses:[cap('manual')],lightSources:[cap('lamp',{kind:'light',activation:'automatic',range:range(40),binding:{id:'held',entryId:'lamp'},bands:[{key:'bright',range:range(20)},{key:'dim',range:range(40)}]})],unresolved:[{label:'Hearing only',reason:'limitation'}]};
  const before=plain(raw),result=normalizeSpatialProfile(raw);
  assert.equal(result.automaticSenses[0].revealsTerrain,false);
  assert.equal(result.lightSources[0].revealsTerrain,false);
  assert.equal(result.activatableSenses[0].revealsTerrain,true);
  result.lightSources[0].bands[0].range.feet=1;result.automaticSenses[0].constraints.hearing=false;
  assert.deepEqual(raw,before);
});

test('normalization rejects malformed claims atomically instead of silently broadening',async()=>{
  const {normalizeSpatialProfile:n}=await api();
  for(const bad of [null,[],{unknown:true},{normalVision:1},{automaticSenses:null},{unresolved:{}},
    {automaticSenses:[automatic(NaN)]},{automaticSenses:[automatic(Infinity)]},{automaticSenses:[automatic(-1)]},{automaticSenses:[automatic(1000000)]},
    {automaticSenses:[automatic(30,{range:{mode:'unknown'}})]},{automaticSenses:[automatic(30,{kind:'invented'})]},
    {automaticSenses:[automatic(30,{constraints:{hearing:false}})]},{automaticSenses:[automatic(30,{constraints:{flying:true}})]},
    {automaticSenses:[automatic(30,{extra:1})]},{activatableSenses:[cap('a',{activation:'automatic'})]},
    {activatableSenses:[cap('a',{kind:'light'})]},{lightSources:[cap('a')]},{lightSources:[cap('a',{kind:'light',operation:'invent'})]},
    {lightSources:[cap('a',{kind:'light',bands:[{key:'bright',range:range(70)}]})]},
    {lightSources:[cap('a',{kind:'light',bands:[{key:'dim',range:range(40)},{key:'bright',range:range(20)}]})]},
    {lightSources:[cap('a',{kind:'light',bands:[{key:'same',range:range(20)},{key:'same',range:range(40)}]})]},
    {activatableSenses:[cap('',{})]},{activatableSenses:[cap('a',{binding:{id:'x',entryId:'e',extra:1}})]},
    {unresolved:[unknown('a',{range:{mode:'feet',feet:NaN}})]}])assert.throws(()=>n(bad),{name:/^(TypeError|RangeError)$/});
  assert.equal(n({automaticSenses:[automatic(0)]}).automaticSenses[0].range.feet,0);
});

test('normalization enforces row, term, identifier and UTF8 payload bounds',async()=>{
  const {normalizeSpatialProfile:n}=await api();
  assert.equal(n({activatableSenses:Array.from({length:64},(_,i)=>cap('s'+i))}).activatableSenses.length,64);
  assert.throws(()=>n({activatableSenses:Array.from({length:65},(_,i)=>cap('s'+i))}),RangeError);
  assert.throws(()=>n({unresolved:Array.from({length:49},()=>({label:'Unknown',reason:'unknown'}))}),RangeError);
  assert.throws(()=>n({activatableSenses:[cap('a'.repeat(2049))]}),RangeError);
  assert.throws(()=>n({activatableSenses:[cap('a',{sourceName:'n'.repeat(161)})]}),RangeError);
  assert.throws(()=>n({activatableSenses:Array.from({length:32},(_,i)=>cap('界'.repeat(1000)+i))}),RangeError);
  const terms=Array.from({length:64},(_,i)=>({id:'term'+i,operation:'grant',range:range(1)}));
  assert.equal(n({automaticSenses:[automatic(1,{terms})]}).automaticSenses[0].terms.length,64);
  assert.throws(()=>n({automaticSenses:[automatic(1,{terms:[...terms,{id:'extra',operation:'grant',range:range(1)}]})]}),RangeError);
});

test('automatic arithmetic rejects incoherent ranges and duplicate record identities',async()=>{
  const {normalizeSpatialProfile:n}=await api();
  const term={id:'base',operation:'grant',range:range(30)},extension={id:'extra',operation:'extend',range:range(10)};
  assert.equal(n({automaticSenses:[automatic(40,{terms:[term,extension]})]}).automaticSenses[0].range.feet,40);
  for(const row of [automatic(30,{terms:[term,extension]}),automatic(60,{terms:[term,term]}),automatic(10,{terms:[extension]}),automatic(0,{terms:[]})])assert.throws(()=>n({automaticSenses:[row]}));
  assert.throws(()=>n({automaticSenses:[automatic(30,{terms:[term]}),automatic(30,{kind:'truesight',terms:[term]})]}));
});

test('character adapter requires the canonical helper and retains actual current source gates',async()=>{
  const {characterSpatialProfile}=await api();
  const previous=globalThis.CharacterVision;delete globalThis.CharacterVision;
  try{assert.throws(()=>characterSpatialProfile({},{}),/CharacterVision.*load|load.*CharacterVision/i);}finally{if(previous!==undefined)globalThis.CharacterVision=previous;}
  const b=upstream(),c={level:1,conditions:[],inventory:[{id:'held',entryId:'lamp',equipped:true,quantity:1}],spells:[{entryId:'temporary'}]},
    d={featPlan:{vision:[declaration('selected',{range:range(30)})]}},
    catalog=[{key:'items',entries:[{entryId:'lamp',name:'Lamp',automation:{vision:[declaration('light',{kind:'light',activation:'manual',range:range(20)})]}}]},
      {key:'spells',entries:[{entryId:'temporary',name:'Temporary sight',automation:{vision:[declaration('spell',{range:range(45)})]}}]}];
  const before=JSON.stringify({c,d,catalog});
  withVision(b,()=>{
    const result=characterSpatialProfile(c,d,catalog);
    assert.equal(result.automaticSenses[0].range.feet,30);
    assert.deepEqual(result.automaticSenses[0].terms,[{id:'["gift","gift","selected"]',operation:'grant',range:range(30)}]);
    assert.equal(result.lightSources[0].binding.id,'held');assert.equal(result.lightSources[0].activation,'manual');
    assert.equal(result.activatableSenses[0].activation,'manual');assert.equal(result.activatableSenses[0].range.feet,45);
    assert.equal(JSON.stringify({c,d,catalog}),before);
    c.inventory[0].equipped=false;assert.equal(characterSpatialProfile(c,d,catalog).lightSources.length,0);
    c.inventory[0].equipped=true;c.inventory[0].quantity=0;assert.equal(characterSpatialProfile(c,d,catalog).lightSources.length,0);
    c.spells=[];d.featPlan.vision=[];const removed=characterSpatialProfile(c,d,catalog);
    assert.deepEqual([removed.automaticSenses.length,removed.activatableSenses.length,removed.lightSources.length],[0,0,0]);
  });
});

test('monster projection reads only explicit senses and preserves constrained finite modalities',async()=>{
  const {monsterSpatialProfile}=await api();
  const raw={details:{senses:'darkvision 60 ft., scent 60 ft. (imprecise), passive Perception 11'},traits:'truesight 900 feet'};
  const before=plain(raw),result=monsterSpatialProfile(raw);
  assert.equal(result.normalVision,true);assert.equal(result.automaticSenses.length,2);assert.equal(result.automaticSenses[0].range.feet,60);
  assert.equal(result.automaticSenses[1].kind,'scent');assert.ok(result.automaticSenses[1].constraints.imprecise);assert.deepEqual(raw,before);
  for(const [text,kind,constraints] of [['blindsight 60 ft. (requires hearing), passive Perception 12','blindsight',{hearing:true}],['tremorsense 10 ft. (ground contact), passive Perception 12','tremorsense',{grounded:true}],['true sight 120 feet','truesight',undefined]]){
    const row=monsterSpatialProfile({senses:text}).automaticSenses[0];assert.equal(row.kind,kind);assert.deepEqual(row.constraints,constraints);assert.equal(row.revealsTerrain,kind!=='tremorsense');
  }
  const blind=monsterSpatialProfile({senses:'blind; hearing-based passive Perception 13; Perception +3 (hearing only)'});
  assert.equal(blind.normalVision,false);assert.equal(blind.automaticSenses.length,0);assert.ok(blind.unresolved.some(row=>/hearing/i.test(row.label)));
  const beyond=monsterSpatialProfile({senses:'blindsight 30 ft. (blind beyond this radius)'});assert.equal(beyond.normalVision,false);assert.equal(beyond.automaticSenses[0].range.feet,30);
  assert.equal(monsterSpatialProfile({senses:'passive Perception 11',traits:'darkvision 60 ft.'}).automaticSenses.length,0);
  const perfect=monsterSpatialProfile({senses:'perfect darkvision; truesight unlimited; scent 60 ft. (imprecise)'});
  assert.equal(perfect.automaticSenses.length,1);assert.equal(perfect.unresolved.length,2);
  assert.ok(perfect.unresolved.some(row=>row.kind==='darkvision' && row.range.mode==='unknown' && row.activationId));
});

test('range override maps validate every entry and intersect only current resolvable sources',async()=>{
  const {normalizeSpatialRangeOverrides:n,normalizeSpatialProfile}=await api();
  assert.equal(typeof n,'function','explicit range override normalizer is implemented');
  const profile=normalizeSpatialProfile({unresolved:[unknown(),unknown('unsupported',{kind:'unrecognized'}),unknown('extension',{range:range(120),operation:'extend',reason:'extension-without-base'}),unknown('lamp',{kind:'light',activation:'manual'})]});
  const raw={unknown:30,unsupported:40,extension:20,lost:90,lamp:0};
  assert.deepEqual(n(raw,profile),{unknown:30,lamp:0});assert.deepEqual(raw,{unknown:30,unsupported:40,extension:20,lost:90,lamp:0});
  for(const bad of [null,[],{'':30},{unknown:'30'},{lost:Infinity},{unknown:-1},{unknown:1000000},{unknown:null},Object.fromEntries(Array.from({length:49},(_,i)=>['id'+i,1]))])assert.throws(()=>n(bad,profile));
  const encoded='["own","entry","perfect"]',encodedProfile=normalizeSpatialProfile({unresolved:[unknown(encoded)]});
  assert.deepEqual(n({[encoded]:999999},encodedProfile),{[encoded]:999999});
  assert.deepEqual(n({unknown:30},{unresolved:[]}),{});
});

test('explicit unknown sense/light ranges preserve channel and never activate manual availability',async()=>{
  const {effectiveSpatialProfile,activeSpatialSenses}=await api();
  assert.equal(typeof effectiveSpatialProfile,'function','explicit range resolution is implemented');
  const profile={unresolved:[unknown(),unknown('spell',{activation:'manual',kind:'truesight',range:{mode:'unbounded'},sourceType:'spell'}),unknown('lamp',{activation:'manual',kind:'light',sourceType:'inventory',binding:{id:'held',entryId:'lamp'}})]},before=plain(profile);
  const result=effectiveSpatialProfile(profile,{unknown:30,spell:60,lamp:20});
  assert.equal(result.automaticSenses[0].range.feet,30);assert.equal(result.activatableSenses[0].activationId,'spell');assert.equal(result.lightSources[0].range.feet,20);
  assert.equal(result.activatableSenses[0].activation,'manual');assert.equal(result.unresolved.length,0);
  assert.deepEqual(activeSpatialSenses(profile,[],{unknown:30,spell:60,lamp:20}).map(row=>row.kind),['darkvision']);
  assert.deepEqual(activeSpatialSenses(profile,['spell','lamp'],{unknown:30,spell:60,lamp:20}).map(row=>row.kind),['darkvision','truesight']);
  assert.equal(effectiveSpatialProfile(profile,{}).unresolved.length,3);assert.deepEqual(profile,before);
  const finite={activatableSenses:[cap('spell',{kind:'truesight',range:range(90)})]};
  assert.equal(effectiveSpatialProfile(finite,{spell:600}).activatableSenses[0].range.feet,90);
});

test('actual unknown base plus gain-or-extend retains provenance across entry, clear and source loss',async()=>{
  const {characterSpatialProfile,effectiveSpatialProfile,activeSpatialSenses,normalizeSpatialRangeOverrides}=await api();
  assert.equal(typeof activeSpatialSenses,'function','selected source arithmetic is implemented');
  const b=upstream(),c={inventory:[],conditions:[],spells:[]},d={featPlan:{vision:[declaration('perfect',{range:{mode:'unknown'}}),declaration('growth',{operation:'gain-or-extend',range:range(120)})]}};
  withVision(b,()=>{
    const profile=characterSpatialProfile(c,d),before=plain(profile),id=profile.unresolved[0].activationId;
    assert.equal(id,'["gift","gift","perfect"]');assert.equal(profile.automaticSenses[0].terms[0].operation,'gain-or-extend');
    assert.equal(effectiveSpatialProfile(profile,{[id]:30}).automaticSenses[0].range.feet,150);
    assert.equal(activeSpatialSenses(profile,[],{[id]:30})[0].range.feet,150);
    assert.equal(effectiveSpatialProfile(profile,{}).automaticSenses[0].range.feet,120);
    assert.deepEqual(profile,before);
    d.featPlan.vision.shift();const lost=characterSpatialProfile(c,d);
    assert.deepEqual(normalizeSpatialRangeOverrides({[id]:30},lost),{});assert.equal(activeSpatialSenses(lost,[],{[id]:30})[0].range.feet,120);
  });
});

test('extension without a base waits for an actual grant instead of becoming range-entry vision',async()=>{
  const {characterSpatialProfile,activeSpatialSenses,effectiveSpatialProfile,normalizeSpatialRangeOverrides}=await api();
  const b=upstream(),c={inventory:[],conditions:[],spells:[]},d={featPlan:{vision:[declaration('perfect',{range:{mode:'unknown'}}),declaration('extension',{operation:'extend',range:range(120)})]}};
  withVision(b,()=>{
    const profile=characterSpatialProfile(c,d),id=profile.unresolved.find(row=>row.reason==='unknown-range').activationId,extension=profile.unresolved.find(row=>row.reason==='extension-without-base').activationId;
    assert.deepEqual(normalizeSpatialRangeOverrides({[extension]:30},profile),{});
    assert.equal(activeSpatialSenses(profile,[],{[id]:30})[0].range.feet,150);
    assert.equal(effectiveSpatialProfile(profile,{[id]:30}).unresolved.length,0);
    assert.deepEqual(activeSpatialSenses(profile,[],{}),[]);
    assert.equal(effectiveSpatialProfile(profile,{}).unresolved.length,2);
  });
});

test('selected manual grant MAX and explicit extensions combine once by record not activation identity',async()=>{
  const {activeSpatialSenses}=await api();
  const profile={automaticSenses:[automatic(120,{terms:[{id:'growth',operation:'gain-or-extend',range:range(120)}]})],activatableSenses:[cap('base',{range:range(30)}),cap('larger',{range:range(60)}),cap('extra-one',{activationId:'shared',operation:'extend',range:range(10)}),cap('extra-two',{activationId:'shared',operation:'extend',range:range(20)}),cap('sound',{kind:'blindsight',constraints:{hearing:true}})]},before=plain(profile);
  assert.equal(activeSpatialSenses(profile,[])[0].range.feet,120);
  assert.equal(activeSpatialSenses(profile,['base'])[0].range.feet,150);
  assert.equal(activeSpatialSenses(profile,['base','larger','shared','shared','missing'])[0].range.feet,210);
  const sound=activeSpatialSenses(profile,['sound']).find(row=>row.kind==='blindsight');assert.equal(sound.revealsTerrain,true);assert.deepEqual(sound.constraints,{hearing:true});
  assert.deepEqual(profile,before);
  assert.equal(activeSpatialSenses({automaticSenses:[automatic(30)],activatableSenses:[cap('more',{operation:'extend',range:range(15)})]},['more'])[0].range.feet,45);
  assert.deepEqual(activeSpatialSenses({activatableSenses:[cap('extension',{operation:'extend'})]},['extension']),[]);
});

test('effective mixed direct and typed operands remain lossless when reused with manual sources',async()=>{
  const {normalizeSpatialProfile,effectiveSpatialProfile,activeSpatialSenses}=await api();
  const profile={automaticSenses:[automatic(30)],unresolved:[unknown('gain',{operation:'gain-or-extend'})],activatableSenses:[cap('manual',{range:range(60)})]};
  const resolved=effectiveSpatialProfile(profile,{gain:120});
  assert.equal(resolved.automaticSenses[0].range.feet,150);
  assert.equal(resolved.automaticSenses[0].terms.length,2);
  assert.deepEqual(effectiveSpatialProfile(resolved),resolved);
  assert.deepEqual(normalizeSpatialProfile(resolved),resolved);
  assert.equal(activeSpatialSenses(resolved,['manual'])[0].range.feet,180);
});

test('monster parser preserves conjunction senses and does not turn negated blind into blindness',async()=>{
  const {monsterSpatialProfile,effectiveSpatialProfile}=await api();
  const result=monsterSpatialProfile({senses:'not blind; darkvision 60 ft. and true sight 30 feet'});
  assert.equal(result.normalVision,true);
  assert.deepEqual(result.automaticSenses.map(row=>[row.kind,row.range.feet]),[['darkvision',60],['truesight',30]]);
  const invalid=monsterSpatialProfile({senses:'darkvision Infinity ft.; truesight 1000000 feet'});
  assert.equal(invalid.automaticSenses.length,0);
  assert.ok(invalid.unresolved.every(row=>row.reason==='invalid-range'));
  assert.equal(effectiveSpatialProfile(invalid,Object.fromEntries(invalid.unresolved.filter(row=>row.activationId).map(row=>[row.activationId,30]))).automaticSenses.length,0);
});

test('helper activation identities survive record tier changes and actual attunement gate loss',async()=>{
  const {characterSpatialProfile}=await api(),b=upstream(),c={inventory:[{id:'held',entryId:'magic',equipped:true,quantity:1,attuned:true}],spells:[],conditions:[]},catalog=[{key:'magic-items',entries:[{entryId:'magic',name:'Magic lantern',details:{attunement:'Yes'},automation:{vision:[declaration('light',{kind:'light',range:range(40),activation:'manual'})]}}]}],d={featPlan:{vision:[declaration('low',{activation:'manual',activationKey:'same-sight',range:range(30)})]}};
  withVision(b,()=>{
    const first=characterSpatialProfile(c,d,catalog);assert.equal(first.lightSources.length,1);
    d.featPlan.vision=[declaration('high',{activation:'manual',activationKey:'same-sight',range:range(60)})];
    const second=characterSpatialProfile(c,d,catalog);assert.equal(second.activatableSenses[0].activationId,first.activatableSenses[0].activationId);assert.notEqual(second.activatableSenses[0].id,first.activatableSenses[0].id);
    c.inventory[0].attuned=false;assert.equal(characterSpatialProfile(c,d,catalog).lightSources.length,0);
  });
});

test('explicit unknown light bounds retain bands and reject a smaller entered outer radius',async()=>{
  const {normalizeSpatialProfile,effectiveSpatialProfile}=await api();
  const profile=normalizeSpatialProfile({unresolved:[unknown('lamp',{kind:'light',activation:'manual',bands:[{key:'bright',range:range(20)},{key:'dim',range:range(40)}]})]});
  assert.deepEqual(effectiveSpatialProfile(profile,{lamp:40}).lightSources[0].bands.map(row=>row.range.feet),[20,40]);
  assert.throws(()=>effectiveSpatialProfile(profile,{lamp:30}),RangeError);
});
