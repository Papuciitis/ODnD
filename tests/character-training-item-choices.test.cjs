'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
const id=(group,name)=>JSON.stringify(['items',group,name]);
const weapon=(name,group,type,profile,properties=[])=>({name,group,entryId:id(group,name),details:{type,group:profile,damage:'1d6',properties}});
function items(){return [
  weapon('Fixture dagger','simple blades','simple','blades',['Agile','Throw 20/40']),
  weapon('Fixture sabre','martial blades','martial','blades','Balanced, Light'),
  weapon('Fixture bow','simple bows','simple','bows',['Range 60/120']),
  weapon('Fixture longbow','martial bows','martial','bows','Range 100/200'),
  weapon('Fixture sling','thrown & other','simple','thrown & other','Range 40/80'),
  weapon('Unbalanced club','simple clubs','simple','clubs',['Unbalanced']),
  weapon('Hyphen blade','simple blades','simple','blades',['Agile-ish']),
  weapon('Other weapon','special weapons','weapon','special weapons'),
  weapon('Fixture dagger','duplicate presentation','simple','blades',['Agile','Throw 20/40']),
  weapon('Ammunition impostor','ammunition','ammunition','ammunition'),
  {name:'Fixture tools',group:'Tools',entryId:id('Tools','Fixture tools'),details:{description:'Tool rules.'}},
  {name:'Other tools',group:' tools ',entryId:id(' tools ','Other tools'),details:{description:'More tools.'}},
  {name:'Not a tool',group:'Tooling',entryId:id('Tooling','Not a tool'),details:{}},
  {name:'Fixture armor',group:'Light armor',entryId:id('Light armor','Fixture armor'),details:{'Base AC':12}},
];}
const choose=(kind='weapon',changes={})=>({key:'training',label:'Training',type:kind,count:1,...changes});
function browser(){
  const context=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['item-views','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
  return context;
}
function fixture(choices=[choose()],saved={},effects=[{target:'proficiencies.weapons',choice:'training'}]){
  const b=browser(),source={id:'training-fixture',name:'Training fixture',parent:'Fixture',automation:{choices,effects}},c=b.CharacterState.normalizeCharacter({build:{enabled:true,featChoices:{[source.id]:saved}}});
  const ctx={c,d:{abilities:c.abilities,proficiency:2,skillRanks:{},proficiencies:{weapons:'',tools:''}},metadata:{},catalog:[{key:'items',entries:items()}],spells:[],knownSpellRows:[]};
  return {b,source,c,ctx,spec:()=>b.CharacterFeats.specification(source,ctx),project(){return b.CharacterAutomation.project(source,this.spec(),ctx,{});}};
}
const options=h=>plain(h.spec().fields.at(-1).options.map(option=>option.id));

test('individual item selectors expose canonical names rather than catalog IDs or groups',()=>{
  const h=fixture();assert.equal(h.spec().fields[0].type,'select');
  assert.deepEqual(options(h),['Fixture bow','Fixture dagger','Fixture longbow','Fixture sabre','Fixture sling','Hyphen blade','Other weapon','Unbalanced club']);
  const tools=fixture([choose('tool')],{},[{target:'proficiencies.tools',choice:'training'}]);assert.equal(tools.spec().fields[0].type,'select');
  assert.deepEqual(options(tools),['Fixture tools','Other tools']);
});

test('authored type group and property filters use exact scopes and intersect dimensions',()=>{
  const h=fixture([choose('weapon',{weaponTypes:['simple'],weaponGroups:['blades'],weaponProperties:['agile','balanced']})]);
  assert.deepEqual(options(h),['Fixture dagger']);
  h.source.automation.choices[0]=choose('weapon',{weaponGroups:['simple bows']});assert.deepEqual(options(h),['Fixture bow']);
  h.source.automation.choices[0]=choose('weapon',{weaponGroups:['bows']});assert.deepEqual(options(h),['Fixture bow','Fixture longbow']);
  h.source.automation.choices[0]=choose('weapon',{weaponProperties:['balanced']});assert.deepEqual(options(h),['Fixture sabre']);
  h.source.automation.choices[0]=choose('weapon',{weaponTypes:['martial']});assert.deepEqual(options(h),['Fixture longbow','Fixture sabre']);
});

test('melee ranged and thrown scopes reuse canonical mode and thrown membership',()=>{
  const h=fixture([choose('weapon',{weaponScopes:['melee','thrown']})]);
  assert.deepEqual(options(h),['Fixture dagger','Fixture sabre','Fixture sling','Hyphen blade','Other weapon','Unbalanced club']);
  h.source.automation.choices[0]=choose('weapon',{weaponScopes:['thrown']});assert.deepEqual(options(h),['Fixture dagger','Fixture sling']);
  h.source.automation.choices[0]=choose('weapon',{weaponScopes:['ranged']});assert.deepEqual(options(h),['Fixture bow','Fixture longbow','Fixture sling']);
});

test('named item grants reject stale IDs and restore saved answers when their scope returns',()=>{
  const h=fixture([choose('weapon',{count:2,weaponTypes:['simple']})],{training:['Fixture dagger','Fixture sabre',id('simple bows','Fixture bow')]});
  assert.deepEqual(plain(h.spec().values.training),['Fixture dagger']);assert.deepEqual(plain(h.spec().inactive.training),['Fixture sabre',id('simple bows','Fixture bow')]);
  assert.deepEqual(plain(h.project().proficiencies.weapons),['Fixture dagger']);
  h.source.automation.choices[0].weaponTypes=['simple','martial'];assert.deepEqual(plain(h.spec().values.training),['Fixture dagger','Fixture sabre']);
  assert.deepEqual(plain(h.project().proficiencies.weapons),['Fixture dagger','Fixture sabre']);
  h.source.automation.choices[0].count=1;assert.deepEqual(plain(h.spec().values.training),['Fixture dagger']);
  h.source.automation.choices[0].count=2;assert.deepEqual(plain(h.spec().values.training),['Fixture dagger','Fixture sabre']);
  assert.deepEqual(plain(h.c.build.featChoices[h.source.id].training),['Fixture dagger','Fixture sabre',id('simple bows','Fixture bow')]);
});

test('dynamic named weapon and tool choices deactivate a different kind without rewriting it',()=>{
  const kind={key:'kind',label:'Kind',type:'select',count:1,options:[{id:'arms',name:'Arms'},{id:'craft',name:'Craft'}]},training=choose('text',{typeByChoice:{choice:'kind',types:{arms:'weapon',craft:'tool'}}});
  const h=fixture([kind,training],{kind:['arms'],training:['Fixture dagger']},[{target:'proficiencies.weapons',choice:'training',when:{choice:'kind',includes:'arms'}},{target:'proficiencies.tools',choice:'training',when:{choice:'kind',includes:'craft'}}]);
  assert.deepEqual(plain(h.project().proficiencies.weapons),['Fixture dagger']);
  h.c.build.featChoices[h.source.id].kind=['craft'];assert.deepEqual(plain(h.spec().values.training),[]);assert.deepEqual(plain(h.spec().inactive.training),['Fixture dagger']);
  h.c.build.featChoices[h.source.id].training=['Fixture tools'];assert.deepEqual(plain(h.project().proficiencies.tools),['Fixture tools']);
  h.c.build.featChoices[h.source.id].kind=['arms'];assert.deepEqual(plain(h.project().proficiencies.weapons),[]);
  h.c.build.featChoices[h.source.id].training=['Fixture dagger'];assert.deepEqual(plain(h.project().proficiencies.weapons),['Fixture dagger']);
});

test('qualified fixed groups require both the named family and the actual weapon type',()=>{
  const b=browser(),trained=(entry,text)=>b.CharacterEquipment.weaponTrained(entry,{}, {proficiencies:{weapons:text}});
  const simple=weapon('Simple test bow','unqualified display','simple','bows'),martial=weapon('Martial test bow','simple bows','martial','bows');
  assert.equal(trained(simple,'Simple bows'),true);assert.equal(trained(martial,'Simple bows'),false);
  assert.equal(trained(simple,'Martial bows'),false);assert.equal(trained(martial,'Martial bows'),true);
  assert.equal(trained(weapon('Simple test axe','axes','simple','axes'),'Simple axes'),true);
  assert.equal(trained(weapon('Simple crossbow','simple crossbows','simple','crossbows'),'Simple bows'),false);
  assert.equal(trained(simple,'1 of simple bows or martial bows'),false);
  assert.equal(trained(martial,'bows'),true);assert.equal(trained(martial,'Martial weapons'),true);assert.equal(trained(martial,'Martial test bow'),true);
});

test('conditional fixed bundles grant both selected categories and keep dormant or excess choices inactive',()=>{
  const mode={key:'mode',label:'Mode',type:'select',count:1,options:[{id:'training',name:'Training'},{id:'other',name:'Other'}]},route={key:'route',label:'Route',type:'select',count:1,when:{choice:'mode',includes:'training'},options:[{id:'shields',name:'Both shields'},{id:'other',name:'Other'}]};
  const h=fixture([mode,route],{mode:['training'],route:['shields']},[{when:{choice:'route',includes:'shields'},proficiencies:{armor:['Light shields','Heavy shields']}}]);
  assert.deepEqual(plain(h.project().proficiencies.armor),['Light shields','Heavy shields']);
  h.c.build.featChoices[h.source.id].mode=['other'];assert.deepEqual(plain(h.project().proficiencies.armor),[]);assert.deepEqual(plain(h.c.build.featChoices[h.source.id].route),['shields']);
  h.c.build.featChoices[h.source.id].mode=['training'];assert.deepEqual(plain(h.project().proficiencies.armor),['Light shields','Heavy shields']);
  h.c.build.featChoices[h.source.id].route=['invalid'];assert.deepEqual(plain(h.project().proficiencies.armor),[]);
  h.c.build.featChoices[h.source.id].route=['other','shields'];assert.deepEqual(plain(h.project().proficiencies.armor),[]);
  route.count=2;assert.deepEqual(plain(h.project().proficiencies.armor),['Light shields','Heavy shields']);
});

test('owned named selections train only that item and survive source removal and export',()=>{
  const b=browser(),entries=items(),gift={name:'Item training gift',group:'Fixtures',entryId:JSON.stringify(['feats','Fixtures','Item training gift']),details:{requirements:'none'},automation:{repeatLimit:1,abilityIncrease:false,choices:[choose('weapon'),{key:'shields',label:'Shields',type:'select',count:1,options:[{id:'both',name:'Both shields'},{id:'none',name:'None'}]}],effects:[{target:'proficiencies.weapons',choice:'training'},{when:{choice:'shields',includes:'both'},proficiencies:{armor:['Light shields','Heavy shields']}}]}};
  const metadata={races:[],classes:[{id:'class',name:'Fixture class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[{id:'gift',name:'Gift',level:1,details:'',choices:[],grantsFeat:1}]}],archetypes:[]};
  const rules=b.CharacterRules.create(metadata,[{key:'items',entries},{key:'feats',entries:[gift]}]),c=rules.enable(b.CharacterState.normalizeCharacter({level:1,proficiencies:{weapons:'Fixture sabre',armor:'Custom armor'}}));c.build.classId='class';c.build.choices['gift:granted-feat']=[gift.entryId];
  const sourceId='gift:granted-feat:'+gift.entryId;c.build.featChoices[sourceId]={training:['Fixture dagger'],shields:['both']};c.inventory=entries.slice(0,4).map(entry=>({id:entry.name,entryId:entry.entryId,name:entry.name,quantity:1,equipped:true}));
  let d=rules.derive(c);assert.equal(d.attacks.find(row=>row.inventoryId==='Fixture dagger').trained,true);assert.equal(d.attacks.find(row=>row.inventoryId==='Fixture bow').trained,false);assert.equal(d.attacks.find(row=>row.inventoryId==='Fixture sabre').trained,true);
  assert.match(d.proficiencies.armor,/Light shields/);assert.match(d.proficiencies.armor,/Heavy shields/);
  const saved=b.CharacterState.importCharacter(b.CharacterState.exportCharacter(c));saved.build.choices['gift:granted-feat']=[];d=rules.derive(saved);assert.equal(d.attacks.find(row=>row.inventoryId==='Fixture dagger').trained,false);assert.equal(d.attacks.find(row=>row.inventoryId==='Fixture sabre').trained,true);assert.deepEqual(plain(saved.build.featChoices[sourceId].training),['Fixture dagger']);assert.equal(d.proficiencies.armor,'Custom armor');
  saved.build.choices['gift:granted-feat']=[gift.entryId];d=rules.derive(saved);assert.equal(d.attacks.find(row=>row.inventoryId==='Fixture dagger').trained,true);assert.match(d.proficiencies.armor,/Heavy shields/);assert.equal(saved.proficiencies.weapons,'Fixture sabre');assert.equal(saved.proficiencies.armor,'Custom armor');
});
