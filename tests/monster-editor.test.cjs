'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
const guards='monsters/guards.yaml', wolves='monsters/wolves.yaml', newCreatures='monsters/new-creatures.yaml';
const creature=(name='Guard',group='Humanoids')=>({name,group,source:guards,details:{id:'guard',meta:'Medium humanoid',ac:'12',hp:'20 (3d8 + 6)',block:'2 / +3',speed:'30 ft.',abilities:{str:'12–13 (modifier +1; score not recorded)'},actions:[{name:'Spear',description:'Melee attack +3; 1d6 + 1 piercing damage.',block_dc:'11'}],original_5e:{hp:20},source_ref:'Imported source',conversion_notes:['Converted block rules']}});
const peer={name:'Watch captain',group:'Humanoids',source:guards,details:{id:'captain',hp:25,conversion_notes:['Captain notes']}};
const wolf={name:'Wolf',group:'Beasts',source:wolves,details:{id:'wolf',hp:12}};
const inline={name:'Lantern sprite',group:'Summoned creatures',source:'draft-spells/lvl-1-arcane-spells.yaml',details:{hp:4,source_ref:'Notes from the author'}};
function boot(storage=new Map(),throws=false){const context=vm.createContext({localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>{if(throws)throw new Error('Quota');storage.set(key,value);}}});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','web','monster-editor.js'),'utf8'),context);return context.MonsterEditor;}

test('new statblocks persist across reloads, enter the catalog once, and can be removed',()=>{
  const storage=new Map(),editor=boot(storage),section={key:'monsters',entries:[creature()]};editor.apply(section);
  const added=editor.save(section,null,{name:'Custom wisp',group:'Custom monsters',details:{hp:'8',block:'0 / +2',actions:[{name:'Lightning Mote',description:'2 lightning damage.'}]}});
  assert.equal(section.entries.length,2);assert.match(added.details.id,/^custom-/);assert.equal(added.source,newCreatures);editor.apply(section);assert.equal(section.entries.length,2);
  const second=boot(storage),fresh={key:'monsters',entries:[creature()]};second.apply(fresh);assert.equal(fresh.entries.length,2);second.reset(fresh,fresh.entries.find(row=>row.name==='Custom wisp'));assert.equal(fresh.entries.length,1);
});

test('renamed edits retain their family, original name alias, and reset the original monster',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature()]};editor.apply(section);const original=section.entries[0];
  editor.save(section,original,{...copy(original),name:'Veteran guard',group:'Town guards',details:{...original.details,hp:'42'}});
  const exported=copy(editor.sourceCollection(section,guards));assert.equal(exported.entries.length,1);assert.equal(exported.entries[0].id,'guard');assert.equal(exported.entries[0].group,'Town guards');assert.equal(exported.entries[0].name,'Veteran guard');
  assert.equal(section.entries[0].details.hp,'42');assert.equal(editor.originalName(section.entries[0]),'Guard');editor.save(section,section.entries[0],{...copy(section.entries[0]),name:'Guard captain',source:wolves});assert.equal(section.entries[0].source,guards);assert.equal(editor.originalName(section.entries[0]),'Guard');editor.reset(section,section.entries[0]);assert.equal(section.entries[0].name,'Guard');assert.equal(section.entries[0].details.hp,'20 (3d8 + 6)');
});

test('compiled additions and renames survive rebuilding without duplicating entries',()=>{
  const storage=new Map(),editor=boot(storage),section={key:'monsters',entries:[creature()]};editor.apply(section);
  editor.save(section,section.entries[0],{...copy(section.entries[0]),name:'Renamed guard'});
  const added=editor.save(section,null,{name:'New beast',group:'Beasts',details:{hp:'10'}});
  const compiledGuard=creature('Renamed guard');
  const compiledAddition=copy(added);delete compiledAddition._monsterEditorKey;
  const fresh={key:'monsters',entries:[compiledGuard,compiledAddition]},second=boot(storage);second.apply(fresh);assert.equal(fresh.entries.length,2);assert.equal(fresh.entries[0].name,'Renamed guard');
});

test('YAML serialization roundtrips dice, hashes, Unicode, multiline text and original nested fields',()=>{
  const editor=boot(),collection={section:'monsters',entries:[{name:'Mārtiņa monster',group:'Custom monsters',cr:'1/4',hp:'3d8 + 2',note:'yes: true # not a comment',description:'First line\nSecond line',traits:[{name:'Odd trait',description:'Text: with colon'}],original_5e:{abilities:{str:12},enabled:false},empty:[]}],monster_overrides:[]};
  assert.deepEqual(copy(editor.parseYaml(editor.stringifyYaml(collection))),collection);
  const ordinary='section: monsters\nentries:\n  - name: Goblin\n    group: Humanoids\n    hp: 2d6 + 2\n    description: |-\n      First line\n      Second line\nmonster_overrides: []\n';
  const parsed=editor.parseYaml(ordinary);assert.equal(parsed.entries[0].description,'First line\nSecond line');assert.equal(parsed.entries[0].hp,'2d6 + 2');
});

test('invalid family imports leave the catalog, browser backup, and stored edits unchanged',()=>{
  const storage=new Map(),editor=boot(storage),section={key:'monsters',entries:[creature(),peer,wolf,inline]};editor.apply(section);
  editor.save(section,section.entries[2],{...wolf,details:{...wolf.details,hp:18}});
  const before=copy(section.entries),stored=[...storage],backup=copy(editor.backup());
  const valid={id:'guard',name:'Veteran guard',group:'Humanoids',hp:38};
  const reject=(row,pattern)=>assert.throws(()=>editor.importCollection({section:'monsters',entries:[valid,row]},section,guards),pattern);
  reject({id:'wolf',name:'New name',group:'Beasts'},/another source/i);
  reject({id:'guard',name:'One',group:'Humanoids'},/repeats/);
  reject({id:'different',name:'Watch captain',group:'Humanoids'},/ID cannot change/);
  reject({name:'Wolf',group:'Beasts'},/another source/i);
  reject({name:'Lantern sprite',group:'Summoned creatures'},/another source/i);
  reject({name:'Broken',group:'Beasts',actions:[{description:'Missing a name'}]},/named descriptions/);
  assert.throws(()=>editor.importCollection({section:'monsters',entries:[],monster_overrides:[]},section,guards),/family collection/i);
  assert.deepEqual(copy(section.entries),before);assert.deepEqual([...storage],stored);assert.deepEqual(copy(editor.backup()),backup);
  assert.throws(()=>editor.save(section,null,{name:'Guard',group:'Humanoids',details:{hp:'5'}}),/already/);
});

test('a same-family import merges a renamed native ID and new creature, retaining omitted peers and other edits',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature(),peer,wolf]};editor.apply(section);
  editor.save(section,section.entries[2],{...wolf,details:{...wolf.details,hp:18}});
  const incoming={section:'monsters',entries:[{id:'guard',name:'Campaign guard',group:'City',hp:42,encounter_theme:'City watch',source_ref:'Incorrect'},{id:'local-imp',name:'Campaign imp',group:'Fiends',hp:12}]};
  editor.importCollection(editor.parseYaml(editor.stringifyYaml(incoming)),section,guards);
  const family=copy(editor.sourceCollection(section,guards));
  assert.deepEqual(family.entries.map(row=>[row.id,row.name,row.hp]),[['guard','Campaign guard',42],['captain','Watch captain',25],['local-imp','Campaign imp',12]]);
  assert.equal(family.entries[0].encounter_theme,'City watch');assert.equal(family.entries[0].source_ref,'Imported source');
  assert.equal(editor.sourceCollection(section,wolves).entries[0].hp,18);
});

test('a portable browser backup restores family and embedded edits without becoming a compiler collection',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature(),inline]};editor.apply(section);
  editor.save(section,section.entries[0],{...creature('Campaign guard')});
  editor.save(section,section.entries[1],{...inline,details:{hp:10}});
  editor.save(section,null,{name:'Campaign imp',group:'Fiends',source:guards,details:{hp:12}});
  const backup=copy(editor.backup()),freshEditor=boot(),fresh={key:'monsters',entries:[creature(),inline]};freshEditor.apply(fresh);
  assert.throws(()=>freshEditor.importCollection(backup,fresh,guards),/family collection/i);
  freshEditor.importBackup(backup,fresh);
  assert.equal(fresh.entries[0].name,'Campaign guard');assert.equal(fresh.entries[1].details.hp,10);
  assert.equal(fresh.entries[1].source,inline.source);assert.equal(fresh.entries[2].name,'Campaign imp');assert.equal(fresh.entries[2].source,guards);
  assert.deepEqual(copy(freshEditor.backup()),backup);
});

test('storage failure preserves an exportable in-memory statblock and reports its status',()=>{
  const editor=boot(new Map(),true),section={key:'monsters',entries:[]};editor.apply(section);editor.save(section,null,{name:'Unsaved monster',group:'Custom monsters',details:{hp:'20'}});
  assert.match(editor.storageError,/could not save/);assert.equal(editor.sourceCollection(section,newCreatures).entries[0].name,'Unsaved monster');
});

test('editor keeps text scores and filters obsolete source mechanics out of search',()=>{
  const editor=boot(),entry=creature();assert.equal(editor.validate(entry).details.abilities.str,entry.details.abilities.str);
  assert.equal(editor.searchable(entry).original_5e,undefined);assert.equal(editor.searchable(entry).source_ref,undefined);assert.equal(editor.searchable(entry).conversion_notes,undefined);
});

test('duplicating a converted monster keeps donor attribution under a new identity in the chosen family',()=>{
  const editor=boot(),original=creature(); original.details.replacement_sources=['Existing donor rule'];
  original.details.source_naming={original_name:'Old guard',previous_names:['Town sentry']};
  const section={key:'monsters',entries:[original,wolf]};editor.apply(section);
  const draft=copy(section.entries[0]);draft.name='Guard variant';draft.source=wolves;delete draft.details.id;
  const added=editor.save(section,section.entries[0],draft,true);
  assert.notEqual(added.details.id,original.details.id);
  assert.equal(added.source,wolves);
  assert.deepEqual(copy(added.details.replacement_sources),['Existing donor rule']);
  assert.deepEqual(copy(added.details.original_5e),{hp:20});
  assert.equal(added.details.source_ref,'Imported source');
  assert.equal(added.details.source_naming,undefined);
  assert.deepEqual(copy(added.details.source_template_naming),original.details.source_naming);
  editor.save(section,added,{...added,source:guards,name:'Wilderness sentry'});
  assert.equal(editor.sourceCollection(section,wolves).entries[1].name,'Wilderness sentry');
  assert.throws(()=>editor.save(section,null,{...draft,source:'monsters/missing.yaml'}),/source file/i);
});

test('YAML parser rejects tags, duplicate keys and prototype pollution',()=>{
  const editor=boot();assert.throws(()=>editor.parseYaml('section: monsters\nsection: spells'),/invalid YAML/);assert.throws(()=>editor.parseYaml('value: !!js/function dangerous'),/invalid YAML/);assert.throws(()=>editor.parseYaml('__proto__: malicious'),/invalid YAML/);
});

test('two family exports include untouched peers, retain other edits, and exclude embedded statblocks',()=>{
  const compiledAddition={name:'Homebrew imp',group:'Fiends',source:guards,details:{id:'custom-imp',hp:12}};
  const editor=boot(),section={key:'monsters',entries:[creature('City guard'),peer,wolf,inline,compiledAddition]};editor.apply(section);
  const family=()=>copy(editor.sourceCollection(section,guards));
  assert.deepEqual(copy(editor.sourceChoices(section)),[guards,newCreatures,wolves]);
  assert.deepEqual(family().entries.map(row=>row.name),['City guard','Watch captain','Homebrew imp']);
  editor.save(section,section.entries[4],{...compiledAddition,details:{...compiledAddition.details,hp:18}});
  editor.save(section,section.entries[2],{...wolf,details:{...wolf.details,hp:90}});
  assert.deepEqual(Object.keys(family()),['section','entries']);
  assert.deepEqual(family().entries[1],{name:'Watch captain',group:'Humanoids',id:'captain',hp:25,conversion_notes:['Captain notes']});
  assert.equal(family().entries[2].hp,18);assert.deepEqual(copy(editor.sourceCollection(section,wolves)).entries,[{name:'Wolf',group:'Beasts',id:'wolf',hp:90}]);
  editor.reset(section,section.entries[4]);assert.equal(family().entries[2].hp,12);
  assert.throws(()=>editor.sourceCollection(section,inline.source),/source file/i);
  assert.throws(()=>editor.sourceCollection(section),/source file/i);
});

test('ordinary nested and underscore family paths with either YAML extension stay standalone',()=>{
  const deep='monsters/coastal/deep_sea.yml', river='monsters/river_sharks.yaml';
  const editor=boot(),section={key:'monsters',entries:[{...wolf,source:deep},{...peer,source:river},inline]};editor.apply(section);
  assert.deepEqual(copy(editor.sourceChoices(section)),[deep,newCreatures,river]);
  assert.deepEqual(copy(editor.sourceCollection(section,deep)).entries,[{name:'Wolf',group:'Beasts',id:'wolf',hp:12}]);
  assert.throws(()=>editor.inlineFragment(section.entries[0]),/embedded/i);
  const added=editor.save(section,null,{name:'Lantern shark',group:'Beasts',source:river,details:{hp:15}});
  assert.equal(added.source,river);
  assert.throws(()=>editor.save(section,null,{name:'Another shark',group:'Beasts',source:'monsters/coastal/../foreign.yml',details:{hp:15}}),/source file/i);
});

test('a renamed ID-less export carries its original title and imports as an edit to the same entry',()=>{
  const source='monsters/dragons.yaml';
  const dragon={name:'Adult Steel Dragon',group:'Steel dragons',source,details:{hp:196,source_naming:{original_name:'Steel patriarch',previous_names:['Adult Chrome Dragon'],note:'Authored naming notes'}}};
  const editor=boot(),section={key:'monsters',entries:[dragon,wolf]};editor.apply(section);
  editor.save(section,section.entries[0],{...dragon,name:'Mercury Dragon',group:'Campaign dragons'});
  const exported=copy(editor.sourceCollection(section,source));
  assert.deepEqual(exported.entries[0].source_naming,{original_name:'Steel patriarch',previous_names:['Adult Chrome Dragon','Adult Steel Dragon'],note:'Authored naming notes'});
  const fresh=boot(),reloaded={key:'monsters',entries:[dragon,wolf]};fresh.apply(reloaded);
  fresh.importCollection(exported,reloaded,source);
  assert.deepEqual(copy(reloaded.entries.map(entry=>entry.name)),['Mercury Dragon','Wolf']);
  assert.equal(reloaded.entries[0].details.id,undefined);
  assert.equal(fresh.originalName(reloaded.entries[0]),'Adult Steel Dragon');
});

test('family imports reject cross-family and ambiguous rename aliases before applying anything',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature(),peer,wolf]};editor.apply(section);
  const valid={id:'guard',name:'Veteran guard',group:'Humanoids',hp:38};
  const row=aliases=>({name:'New name',group:'Humanoids',source_naming:{previous_names:aliases}});
  const incoming=aliases=>({section:'monsters',entries:[valid,row(aliases)]});
  assert.throws(()=>editor.importCollection(incoming(['Wolf']),section,guards),/another source/i);
  assert.throws(()=>editor.importCollection(incoming(['Guard','Watch captain']),section,guards),/ambiguous/i);
  assert.deepEqual(copy(section.entries.map(entry=>entry.name)),['Guard','Watch captain','Wolf']);
  assert.deepEqual(copy(editor.backup().changes),[]);
});

test('family export preserves the raw types of untouched peers and fields within an edited statblock',()=>{
  const typed={name:'Armored Guard',group:'Humanoids',source:guards,details:{id:'armored',hp:'42',ac:'14',amphibious:'False',abilities:{str:'16',dex:'12'},
    original_5e:{spells:['before build']},actions:[{name:'Spear',description:'Digs in.',block_dc:'12',attack_bonus:'3'}],compiled_only:'reader metadata'},
    sourceRecord:{name:'Armored Guard',group:'Humanoids',id:'armored',hp:42,ac:14,amphibious:false,abilities:{str:16,dex:12},original_5e:{spells:['before build'],hp:33},
      actions:[{name:'Spear',description:'Digs in.',block_dc:12,attack_bonus:3}]}};
  const untouched={...peer,details:{...peer.details,hp:'25'},sourceRecord:{name:peer.name,group:peer.group,...peer.details}};
  const editor=boot(),section={key:'monsters',entries:[typed,untouched]};editor.apply(section);
  const read=()=>copy(editor.parseYaml(editor.stringifyYaml(editor.sourceCollection(section,guards))).entries);
  assert.deepEqual(read(),[typed.sourceRecord,untouched.sourceRecord]);
  const draft=copy(section.entries[0]);draft.details.hp=54;draft.details.abilities.str=18;draft.details.actions[0].description='Holds the gate.';
  editor.save(section,section.entries[0],draft);
  assert.deepEqual(read(),[{...typed.sourceRecord,hp:54,abilities:{str:18,dex:12},actions:[{name:'Spear',description:'Holds the gate.',block_dc:12,attack_bonus:3}]},untouched.sourceRecord]);
  assert.equal(editor.backup().changes[0].entry.sourceRecord,undefined);
});

test('inserting and reordering actions preserves the source types of surviving action rows',()=>{
  const source={...creature(),details:{id:'guard',actions:[{name:'Spear',description:'Digs in.',block_dc:'12'},{name:'Slash',description:'Strike.',block_dc:'8'}]},
    sourceRecord:{name:'Guard',group:'Humanoids',id:'guard',actions:[{name:'Spear',description:'Digs in.',block_dc:12},{name:'Slash',description:'Strike.',block_dc:8}]}};
  const editor=boot(),section={key:'monsters',entries:[source]};editor.apply(section);
  const draft=copy(section.entries[0]);draft.details.actions=[{name:'Taunt',description:'Shouts.'},draft.details.actions[0]];
  editor.save(section,section.entries[0],draft);
  assert.deepEqual(copy(editor.sourceCollection(section,guards).entries[0].actions),[{name:'Taunt',description:'Shouts.'},{name:'Spear',description:'Digs in.',block_dc:12}]);
});

test('an embedded export describes the exact replacement and only contains the editable summons mapping',()=>{
  const original={...inline,details:{...inline.details,ac:'14'},sourceRecord:{name:inline.name,group:inline.group,...inline.details,ac:14}};
  const editor=boot(),section={key:'monsters',entries:[creature(),original]};editor.apply(section);
  const updated=editor.save(section,section.entries[1],{...original,name:'Rekindled sprite',details:{...original.details,hp:7,source_ref:'Incorrect'}});
  const text=editor.inlineFragment(updated);
  assert.match(text,/#.*data\/draft-spells\/lvl-1-arcane-spells\.yaml/);
  assert.match(text,/#.*Lantern sprite/);assert.match(text,/#.*summons\[\]\.monster/);
  const fragment=copy(editor.parseYaml(text));
  assert.deepEqual(fragment,{name:'Rekindled sprite',group:'Summoned creatures',hp:7,ac:14,source_ref:'Notes from the author',source_naming:{previous_names:['Lantern sprite']}});
  assert.throws(()=>editor.importCollection(fragment,section,guards),/family collection/i);
  assert.throws(()=>editor.inlineFragment(section.entries[0]),/embedded/i);
  assert.equal(editor.sourceCollection(section,guards).entries.length,1);
});

test('monster names are unique across collections and renamed original aliases stay reserved',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature()]};editor.apply(section);
  assert.throws(()=>editor.save(section,null,{name:'Guard',group:'Other collection',details:{hp:'10'}}),/already/);
  editor.save(section,section.entries[0],{...copy(section.entries[0]),name:'Veteran'});
  assert.throws(()=>editor.save(section,null,{name:'Guard',group:'Other collection',details:{hp:'10'}}),/reserved/);
});

test('provenance survives direct and imported edits, and reserved metadata cannot become monster fields',()=>{
  const editor=boot(),section={key:'monsters',entries:[creature()]};editor.apply(section);const original=section.entries[0];
  editor.save(section,original,{...copy(original),details:{...original.details,original_5e:'Changed source',source_ref:'Wrong source'}});
  const exported=editor.sourceCollection(section,guards).entries[0];
  assert.deepEqual(copy(exported.original_5e),{hp:20});assert.equal(exported.source_ref,'Imported source');
  assert.equal(exported.actions[0].block_dc,'11');
  assert.throws(()=>editor.validate({...creature(),details:{source:'arbitrary.yaml'}}),/reserved/);
});

test('browser edits preserve explicit encounter themes through exports and reloads and allow clearing',()=>{
 const storage=new Map(),editor=boot(storage),source=creature();source.details.encounter_theme='Cities, guards & outlaws';const section={key:'monsters',entries:[source]};editor.apply(section);
 const draft=copy(section.entries[0]);draft.details.hp='50';editor.save(section,section.entries[0],draft);
 const fresh=boot(storage),reloaded={key:'monsters',entries:[copy(source)]};fresh.apply(reloaded);assert.equal(reloaded.entries[0].details.encounter_theme,'Cities, guards & outlaws');assert.equal(reloaded.entries[0].details.hp,'50');
 fresh.save(reloaded,reloaded.entries[0],{...copy(reloaded.entries[0]),details:{...copy(reloaded.entries[0].details),encounter_theme:'Frozen wastes'}});
 const exported=copy(fresh.sourceCollection(reloaded,guards));assert.equal(exported.entries[0].encounter_theme,'Frozen wastes');assert.equal(exported.entries[0].group,'Humanoids');
 const cleared=copy(reloaded.entries[0]);delete cleared.details.encounter_theme;fresh.save(reloaded,reloaded.entries[0],cleared);assert.equal(Object.hasOwn(fresh.sourceCollection(reloaded,guards).entries[0],'encounter_theme'),false);
 assert.throws(()=>fresh.validate({...creature(),details:{encounter_theme:[]}}),/Theme/);
});

test('theme arrays survive family imports backups and untouched source exports',()=>{
 const source=creature();source.details.encounter_theme=['Seas & coasts','Night encounters'];source.sourceRecord={name:source.name,group:source.group,...copy(source.details)};
 const storage=new Map(),editor=boot(storage),section={key:'monsters',entries:[source]};editor.apply(section);
 const edited=copy(section.entries[0]);edited.details.hp=42;editor.save(section,section.entries[0],edited);
 assert.deepEqual(copy(editor.sourceCollection(section,guards).entries[0]),{...source.sourceRecord,hp:42});
 const fresh=boot(storage),reloaded={key:'monsters',entries:[copy(source)]};fresh.apply(reloaded);
 assert.deepEqual(copy(reloaded.entries[0].details.encounter_theme),['Seas & coasts','Night encounters']);
 const payload=copy(fresh.sourceCollection(reloaded,guards));payload.entries[0].encounter_theme=['Night encounters'];
 fresh.importCollection(fresh.parseYaml(fresh.stringifyYaml(payload)),reloaded,guards);
 assert.deepEqual(copy(fresh.sourceCollection(reloaded,guards).entries[0].encounter_theme),['Night encounters']);
 const restored=boot(),target={key:'monsters',entries:[copy(source)]};restored.apply(target);restored.importBackup(copy(fresh.backup()),target);
 assert.deepEqual(copy(target.entries[0].details.encounter_theme),['Night encounters']);
});

test('theme validation accepts individual labels and rejects malformed or repeated labels',()=>{
 const editor=boot();
 for(const value of ['Night encounters',['Night encounters'],['Seas & coasts','Night encounters']])assert.deepEqual(copy(editor.validate({...creature(),details:{encounter_theme:value}}).details.encounter_theme),value);
 for(const value of ['', ' ', [], [''], ['Night',null], ['Night',4], ['Night',{}], ['Night',' night '],['Seas & coasts','Seas  & coasts'], ['Wilderness','\uFEFFWilderness'], null, {}, 4])assert.throws(()=>editor.validate({...creature(),details:{encounter_theme:value}}),/Theme/,JSON.stringify(value));
});
