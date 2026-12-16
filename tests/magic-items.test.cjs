'use strict';


const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.join(__dirname,'..');
const copy=value=>JSON.parse(JSON.stringify(value));
const magic=(name,id,details={})=>({name,group:'Rare',source:'magic-items/rare.yaml',details:{id,type:'Weapon',rarity:'Rare',desc:'Gain the stated effect.',original_5e:'Obsolete spell slot rule.',...details}});
function boot(storage=new Map(),storageApi){
  const context=vm.createContext({localStorage:storageApi||{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)}});
  for(const name of ['magic-categories.js','magic-items.js','character-equipment.js'])vm.runInContext(fs.readFileSync(path.join(root,'web',name),'utf8'),context);
  return context;
}
function parseYaml(value){
  const {spawnSync}=require('node:child_process');
  const interpreters=['.venv/Scripts/python.exe','.venv/bin/python'].map(file=>path.join(root,file));
  const python=process.env.VARA_TEST_PYTHON || interpreters.find(file=>fs.existsSync(file)) || 'python3';
  const result=spawnSync(python,['-c','import json,sys,yaml; json.dump(yaml.safe_load(sys.stdin.buffer.read().decode("utf-8")),sys.stdout,ensure_ascii=True)'],{input:value,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  return JSON.parse(result.stdout);
}

test('magic armor inherits explicit source numbers and attunement gates only its overrides',()=>{
  const context=boot();
  const base={name:'Local plate',group:'Heavy armor',details:{'Base AC':'18',bulk:9,block:2,slow:4,protection:3}};
  const enchanted={name:'Local enchantment',section:'magic-items',group:'Rare',details:{base_item:'Local plate',attunement:'Yes',bulk:1,block:5}};
  const catalog=[{key:'items',entries:[base]}];
  let profile=context.MagicItems.equipment(enchanted,catalog,{attuned:false});
  assert.equal(profile.details.bulk,9);assert.equal(profile.details.block,2);assert.equal(profile.details.slow,4);assert.equal(profile.details.protection,3);
  profile=context.MagicItems.equipment(enchanted,catalog,{attuned:true});assert.equal(profile.details.bulk,1);assert.equal(profile.details.block,5);assert.equal(profile.details.slow,4);
  base.details.bulk=7;assert.equal(context.MagicItems.equipment(enchanted,catalog,{attuned:false}).details.bulk,7);
});

test('magic edits persist by stable ID through renames and restore the compiled original',()=>{
  const storage=new Map(),first=boot(storage),source=magic('Old name','mi-rare-2');
  const section={key:'magic-items',entries:[copy(source)]};first.MagicItems.apply(section);
  const edited={...copy(source),name:'New name',group:'Legendary',details:{...source.details,desc:'New Varis rules.'}};
  first.MagicItems.save(source,edited);first.MagicItems.apply(section);
  assert.equal(section.entries[0].name,'New name');
  assert.equal(first.MagicItems.entryId('magic-items',source),first.MagicItems.entryId('magic-items',edited));
  const second=boot(storage),reloaded={key:'magic-items',entries:[copy(source)]};second.MagicItems.apply(reloaded);
  assert.equal(reloaded.entries[0].details.desc,'New Varis rules.');
  second.MagicItems.reset(reloaded.entries[0]);second.MagicItems.apply(reloaded);
  assert.deepEqual(copy(reloaded.entries[0]),source);
});

test('backup imports validate the whole batch before changing existing edits',()=>{
  const context=boot(),one=magic('One','one'),two=magic('Two','two');
  context.MagicItems.apply({key:'magic-items',entries:[one,two]});
  context.MagicItems.save(one,{...one,name:'Saved'});
  const before=copy(context.MagicItems.backup());
  assert.throws(()=>context.MagicItems.importBackup({kind:'vara.magic-items',version:1,entries:[
    {id:'two',entry:{...two,name:'Imported'}},{id:'absent',entry:magic('Missing','absent')}
  ]}),/missing/);
  assert.deepEqual(copy(context.MagicItems.backup()),before);
  assert.throws(()=>context.MagicItems.save(one,{...one,details:{id:'changed'}}),/ID cannot change/);
});

test('stale magic item saves keep the other tab edits and the local backup intact',()=>{
  for(const editedId of ['one','two']){
    const storage=new Map(),first=boot(storage),stale=boot(storage),entries=[magic('One','one'),magic('Two','two')];
    for(const context of [first,stale])context.MagicItems.apply({key:'magic-items',entries:copy(entries)});
    assert.equal(first.MagicItems.save(entries[0],{...copy(entries[0]),name:'First tab edit'}),true);
    const before=storage.get('vara.magic-items.v1'),backup=copy(stale.MagicItems.backup()),original=entries.find(item=>item.details.id===editedId);
    assert.throws(()=>stale.MagicItems.save(original,{...copy(original),name:'Stale tab edit'}),/another tab.*reload/i);
    assert.equal(storage.get('vara.magic-items.v1'),before);
    assert.deepEqual(copy(stale.MagicItems.backup()),backup);
    const fresh={key:'magic-items',entries:copy(entries)};boot(storage).MagicItems.apply(fresh);
    assert.deepEqual(fresh.entries.map(item=>item.name),['First tab edit','Two']);
  }
});

test('stale magic item reset and backup imports cannot replace persisted edits',()=>{
  for(const operation of ['reset','import']){
    const storage=new Map(),entries=[magic('One','one'),magic('Two','two')],initial=boot(storage);
    initial.MagicItems.apply({key:'magic-items',entries:copy(entries)});
    initial.MagicItems.save(entries[0],{...copy(entries[0]),name:'Initial edit'});
    const first=boot(storage),stale=boot(storage);
    for(const context of [first,stale])context.MagicItems.apply({key:'magic-items',entries:copy(entries)});
    first.MagicItems.save(entries[1],{...copy(entries[1]),name:'Other tab edit'});
    const before=storage.get('vara.magic-items.v1'),backup=copy(stale.MagicItems.backup());
    assert.throws(()=>operation==='reset'?stale.MagicItems.reset(entries[0]):stale.MagicItems.importBackup({
      kind:'vara.magic-items',version:1,entries:[{id:'one',entry:{...copy(entries[0]),name:'Imported edit'}}]
    }),/another tab.*reload/i);
    assert.equal(storage.get('vara.magic-items.v1'),before);
    assert.deepEqual(copy(stale.MagicItems.backup()),backup);
  }
});

test('magic item storage failures retain an exportable draft and never write after a failed read',()=>{
  for(const failure of ['read','write']){
    const storage=new Map(),original=magic('One','one');let fail=false,writes=0;
    const context=boot(storage,{getItem(key){if(fail&&failure==='read')throw new Error('Unavailable');return storage.get(key)||null;},
      setItem(key,value){writes++;if(fail&&failure==='write')throw new Error('Full');storage.set(key,value);}});
    context.MagicItems.apply({key:'magic-items',entries:[copy(original)]});
    context.MagicItems.save(original,{...copy(original),name:'Saved edit'});
    const before=storage.get('vara.magic-items.v1');writes=0;fail=true;
    assert.equal(context.MagicItems.save(original,{...copy(original),name:'Unsaved draft'}),false);
    assert.equal(storage.get('vara.magic-items.v1'),before);
    assert.equal(writes,failure==='read'?0:1);
    assert.equal(context.MagicItems.backup().entries[0].entry.name,'Unsaved draft');
    assert.match(context.MagicItems.storageError,/Export a backup/i);
    fail=false;
    assert.equal(context.MagicItems.save(original,{...copy(original),name:'Recovered draft'}),true);
    assert.equal(context.MagicItems.storageError,'');
  }
});

test('source export contains every item from only the selected source and flattens the YAML shape',()=>{
  const context=boot(),one=magic('One','one'),two=magic('Two','two'),other={...magic('Other','other'),source:'magic-items/common.yaml'};
  const section={key:'magic-items',entries:[one,two,other]};context.MagicItems.apply(section);
  context.MagicItems.save(one,{...one,details:{...one.details,desc:'Edited rules.'}});context.MagicItems.apply(section);
  const result=copy(context.MagicItems.sourceCollection(section,one.source));
  assert.equal(result.section,'magic-items');assert.equal(result.entries.length,2);
  assert.equal(result.entries[0].desc,'Edited rules.');assert.equal(result.entries[0].id,'one');
  assert.equal(result.entries[0].details,undefined);assert.equal(result.entries[1].original_5e,two.details.original_5e);
  assert.equal(context.MagicItems.searchable(one).original_5e,undefined);
  assert.equal(result.rarity,'Rare');assert.equal(result.attunement,'No');
  assert.equal(result.entries[0].group,undefined);
});

test('compact source export retains overrides and authored identities while removing compiled fields',()=>{
  const context=boot(),reference='Magic item generator.xlsx — Rare!A66:D66';
  const one={...magic('Source spear','generated-reference',{source_ref:reference,source_name:'Workbook spear',attunement:'No',base_item:'Spear',category:'weapons',conversion_notes:['Reviewed.'],
    summons:[{monster:'Wolf',entryId:'compiled-wolf',notes:'Follow the printed duration.'}],choices:[{entryId:'authored-choice'}]}),
    magicSource:{defaults:{rarity:'Rare',attunement:'No'},reference,inferredType:'Weapon'}};
  const two={...magic('Original ring','my-ring',{type:'Ring',rarity:'Legendary',attunement:'Yes',original_note:{keep:'inline evidence'}}),
    group:'Legendary',magicSource:{defaults:{rarity:'Rare',attunement:'No'},authoredId:'my-ring'}};
  const section={key:'magic-items',entries:[one,two]};context.MagicItems.apply(section);
  context.MagicItems.save(one,{...copy(one),name:'Renamed spear',group:'Very rare',details:{...one.details,rarity:'Very rare',reference:'Forged reference'}});context.MagicItems.apply(section);
  const result=copy(context.MagicItems.sourceCollection(section,one.source));
  assert.equal(result.rarity,'Rare');assert.equal(result.attunement,'No');
  assert.deepEqual(result.entries[0],{name:'Renamed spear',reference,rarity:'Very rare',desc:'Gain the stated effect.',base_item:'Spear',category:'weapons',
    summons:[{monster:'Wolf',notes:'Follow the printed duration.'}],choices:[{entryId:'authored-choice'}]});
  assert.equal(result.entries[1].id,'my-ring');assert.equal(result.entries[1].rarity,'Legendary');assert.equal(result.entries[1].attunement,'Yes');
  assert.equal(result.entries[1].original_5e,'Obsolete spell slot rule.');assert.deepEqual(result.entries[1].original_note,{keep:'inline evidence'});
  assert.equal(context.MagicItems.id(section.entries[0]),'generated-reference');
  assert.equal(section.entries[0].details.source_ref,reference);
  assert.equal(section.entries[0].details.summons[0].entryId,'compiled-wolf');
});

test('source export retains changed inferred types and uses the collection attunement default',()=>{
  const context=boot(),one={...magic('Bound item','generated',{attunement:'Yes',type:'Armor'}),
    magicSource:{defaults:{rarity:'Rare',attunement:'Yes'},inferredType:'Weapon'}};
  const result=copy(context.MagicItems.sourceCollection({entries:[one]},one.source));
  assert.equal(result.attunement,'Yes');assert.equal(result.entries[0].type,'Armor');assert.equal(result.entries[0].id,undefined);
  assert.equal(result.entries[0].attunement,undefined);assert.equal(result.entries[0].rarity,undefined);
  assert.equal(result.entries[0].original_5e,'Obsolete spell slot rule.');
});

test('source export restores compiler-extracted item automation after rules are edited',()=>{
  const context=boot(),automation={contextRules:[{label:'Demolisher: unattended Large or larger object',scope:'item',
    match:{all:[{field:'roll.kind',equals:'attack'},{field:'attack.mode',equals:'melee'},{field:'target.kind',in:['object','structure']},
      {field:'target.attended',equals:false},{field:'target.size',in:['large','huge','gargantuan']}]},
    effects:{damageMultiplier:{factor:2,scope:'total'}}}],notes:['The separate construct rider remains manual.'],
    choices:[],effects:[],resources:[],actions:[],spellModifiers:[],featGrants:[],grants:[],baseGrants:[]};
  const reference='Magic item generator.xlsx — Very Rare!A38:D38',one={...magic('Demolisher (War-hammer)','generated-hammer'),automation,
    magicSource:{defaults:{rarity:'Rare',attunement:'No'},reference,inferredType:'Weapon'}};
  const section={key:'magic-items',entries:[one]};context.MagicItems.apply(section);
  context.MagicItems.save(one,{...copy(one),details:{...one.details,desc:'Current printed rules.'}});context.MagicItems.apply(section);
  const before=JSON.stringify(section),result=copy(context.MagicItems.sourceCollection(section,one.source));
  assert.deepEqual(result.entries[0].automation,automation);
  assert.deepEqual(parseYaml(context.MagicItems.sourceYaml(section,one.source)).entries[0].automation,automation);
  assert.equal(JSON.stringify(section),before);
});

test('a generic source keeps its original collection default when its first item changes rarity',()=>{
  const context=boot(),one={name:'One',group:'Rare',source:'magic-items/rare.yaml',details:{id:'one',desc:'Rules.'}};
  const section={key:'magic-items',entries:[one]};context.MagicItems.apply(section);
  context.MagicItems.save(one,{...copy(one),group:'Legendary',details:{...one.details,rarity:'Legendary'}});context.MagicItems.apply(section);
  const result=copy(context.MagicItems.sourceCollection(section,one.source));
  assert.equal(result.rarity,'Rare');assert.equal(result.entries[0].rarity,'Legendary');assert.equal(result.entries[0].id,'one');
});

test('source YAML descriptions remain literal and roundtrip exact whitespace and native field types',()=>{
  const context=boot(),descriptions=['Simple text: # literal rules.','First line.\n\nSecond line.','Leading paragraph.\n','Two trailing lines.\n\n','  Indented first line.\n    Keep its spaces.\n','\n\nLeading blank lines.\n','', '\n', '\n\n'];
  const entries=descriptions.map((desc,index)=>magic('Item '+index,'authored-'+index,{desc,attunement:'No',price:'12 gp',enabled:false,amount:2,fraction:1e-7,magnitude:1e25,optional:null,
    properties:['light',{notes:'A note: # literal',cost:3}],unknown:{date:'2026-12-03',answer:'No'}}));
  const section={key:'magic-items',entries};context.MagicItems.apply(section);
  const yaml=context.MagicItems.sourceYaml(section,entries[0].source);
  assert.match(yaml,/^section: magic-items\nrarity: Rare\n/);assert.match(yaml,/\bdesc: \|/);
  assert.equal(yaml.includes('desc: "'),false);
  const parsed=parseYaml(yaml);
  assert.deepEqual(parsed,copy(context.MagicItems.sourceCollection(section,entries[0].source)));
  assert.deepEqual(parsed.entries.map(entry=>entry.desc),descriptions);
});

test('source YAML preserves trailing scalar spaces and non-LF rule characters exactly',()=>{
  const context=boot(),descriptions=['Keep\r\nWindows breaks.','Keep\rCarriage returns.','Keep\u0085the original separator.','Keep\u2028line separation.','Keep\u2029paragraph separation.'];
  const entries=descriptions.map((desc,index)=>magic('Item '+index,'authored-'+index,{desc,source_name:'Workbook name  ',notes:' A leading space. '}));
  const section={entries};const parsed=parseYaml(context.MagicItems.sourceYaml(section,entries[0].source));
  assert.deepEqual(parsed.entries.map(entry=>entry.desc),descriptions);
  assert.equal(parsed.entries[0].source_name,'Workbook name  ');assert.equal(parsed.entries[0].notes,' A leading space. ');
});

test('saved edits and imported backups preserve original workbook provenance',()=>{
  const storage=new Map(),context=boot(storage),original=magic('Original name','provenance',{
    price:'100 gp',source_name:'Workbook name',source_price:'100 gp',source_attunement:'Yes',source_rarity:'Rare',source_ref:'Rare!A2:F2'
  });
  const section={key:'magic-items',entries:[copy(original)]};context.MagicItems.apply(section);
  const edited={...copy(original),name:'Campaign name',group:'Legendary',source:'wrong.yaml',details:{
    ...original.details,price:'250 gp',rarity:'Legendary',attunement:'No',source_name:'Forged name',source_price:'0 gp',source_attunement:'No',source_rarity:'Common',source_ref:'Wrong!A1',source_invented:'Forged',original_5e:'Rewritten source'
  }};
  context.MagicItems.save(original,edited);context.MagicItems.apply(section);
  const assertSource=entry=>{
    assert.equal(entry.source,original.source);
    for(const key of ['source_name','source_price','source_attunement','source_rarity','source_ref','original_5e'])assert.equal(entry.details[key],original.details[key],key);
    assert.equal(entry.details.source_invented,undefined);
    assert.equal(entry.name,'Campaign name');assert.equal(entry.group,'Legendary');assert.equal(entry.details.price,'250 gp');assert.equal(entry.details.rarity,'Legendary');assert.equal(entry.details.attunement,'No');
  };
  assertSource(section.entries[0]);
  context.MagicItems.importBackup({kind:'vara.magic-items',version:1,entries:[{id:'provenance',entry:edited}]});context.MagicItems.apply(section);assertSource(section.entries[0]);
  assertSource(context.MagicItems.backup().entries[0].entry);
  const exported=copy(context.MagicItems.sourceCollection(section,original.source));
  assert.equal(exported.entries[0].name,'Campaign name');assert.equal(exported.entries[0].source_name,'Workbook name');assert.equal(exported.entries[0].price,'250 gp');
  // Device saves from an older editor are sanitized after the compiled originals load.
  storage.set('vara.magic-items.v1',JSON.stringify({version:1,entries:[{id:'provenance',entry:edited}]}));
  const reloaded=boot(storage),fresh={key:'magic-items',entries:[copy(original)]};reloaded.MagicItems.apply(fresh);assertSource(fresh.entries[0]);
});

test('magic weapons use Varis base equipment and copied magic bonus in automatic attacks',()=>{
  const context=boot();
  const dagger={name:'Dagger',group:'daggers & knives',details:{type:'simple',damage:'1d4p',properties:['agile','light']}};
  const enchanted=magic('Enchanted dagger','mi-rare-3',{base_item:'Dagger',magic_bonus:'2'});
  const catalog=[{key:'items',entries:[dagger]},{key:'magic-items',entries:[enchanted]}];
  const row={id:'row',name:enchanted.name,entryId:context.MagicItems.entryId('magic-items',enchanted),quantity:1,equipped:true,...context.MagicItems.inventoryFields(enchanted)};
  const result=context.CharacterEquipment.derive({inventory:[row]},catalog,{abilities:{str:10,dex:16},proficiency:2,proficiencies:{weapons:'Simple weapons'}});
  assert.equal(result.attacks.length,1);assert.equal(result.attacks[0].bonus,7);assert.equal(result.attacks[0].damage,'1d4p + 5');
  assert.match(result.warnings.join(' '),/special magic effects/);
});

test('equipping magic armor removes other armor through the inherited equipment category',()=>{
  const context=boot(),leather={name:'Leather armor',group:'Light armor',details:{'Base AC':'13'}};
  const enchanted=magic('Enchanted leather','mi-rare-4',{type:'Armor',base_item:'Leather armor',magic_bonus:'1'});
  const catalog=[{key:'items',entries:[leather]},{key:'magic-items',entries:[enchanted]}];
  const character={inventory:[{id:'old',name:leather.name,entryId:JSON.stringify(['items',leather.group,leather.name]),quantity:1,equipped:true},
    {id:'new',name:enchanted.name,entryId:context.MagicItems.entryId('magic-items',enchanted),quantity:1,equipped:false}]};
  const result=context.CharacterEquipment.equip(character,1,true,catalog);
  assert.equal(result.inventory[0].equipped,false);assert.equal(result.inventory[1].equipped,true);
});

test('required attunement gates magical bonuses while retaining mundane attacks',()=>{
  const context=boot(),dagger={name:'Dagger',group:'daggers & knives',details:{type:'simple',damage:'1d4p',properties:['agile']}};
  const enchanted=magic('Bound dagger','bound',{base_item:'Dagger',magic_bonus:'2',attunement:'Yes, by a creature'});
  const catalog=[{key:'items',entries:[dagger]},{key:'magic-items',entries:[enchanted]}];
  const row={id:'row',name:enchanted.name,entryId:context.MagicItems.entryId('magic-items',enchanted),quantity:1,equipped:true,...context.MagicItems.inventoryFields(enchanted)};
  const derive=attuned=>context.CharacterEquipment.derive({inventory:[{...row,attuned}]},catalog,{abilities:{dex:16},proficiency:2,proficiencies:{weapons:'Simple weapons'}});
  assert.equal(derive(false).attacks[0].bonus,5);assert.equal(derive(true).attacks[0].bonus,7);
  assert.equal(context.MagicItems.requiresAttunement({...enchanted,details:{attunement:'No'}}),false);
  assert.equal(context.MagicItems.requiresAttunement({...enchanted,details:{attunement:'-'}}),false);
  for(const name of ['character-state.js'])vm.runInContext(fs.readFileSync(path.join(root,'web',name),'utf8'),context);
  const normalized=context.CharacterState.normalizeCharacter({inventory:[{...row,attuned:true}]});
  assert.equal(normalized.inventory[0].attuned,true);
  assert.throws(()=>context.CharacterState.normalizeCharacter({inventory:[{...row,attuned:'yes'}]}),/attuned/);
});
