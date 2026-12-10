'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));

function setup(history=['rogue','rogue','rogue','rogue']){
 const context=vm.createContext({crypto:require('node:crypto').webcrypto});
 for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-builder'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
 const owner=(id,name,slots)=>({id,name,hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:slots,features:[]});
 const metadata={races:[],classes:[owner('rogue','Rogue',[4,7,10]),owner('wizard','Wizard',[4])],archetypes:[
  {id:'early',name:'Early path',className:'Rogue',archetypeLevel:4,features:[4,5,6].map(level=>({id:'early-'+level,name:'Early feature '+level,level,details:'',choices:[]}))},
  {id:'middle',name:'Middle path',className:'Rogue',archetypeLevel:7,features:[{id:'middle-7',name:'Middle feature',level:7,details:'',choices:[]}]},
  {id:'foreign',name:'Foreign path',className:'Wizard',archetypeLevel:4,features:[]},
 ]};
 const State=context.CharacterState,rules=context.CharacterRules.create(metadata,[]),c=rules.enable(State.normalizeCharacter({level:history.length}));
 c.build.classId=history[0];c.build.classOrder=history;
 const shows=[],finished=[],builder=context.CharacterBuilder.create({rules,show:(...args)=>shows.push(args),onFinish:value=>finished.push(value)});
 return {context,State,rules,c,builder,shows,finished};
}

test('a level 4 archetype fills only slot 4 and a level 7 archetype fills only slot 7',()=>{
 const h=setup(Array(10).fill('rogue'));
 for(const [saved,want] of [[['early','middle'],['early','middle']],[['','early'],[]],[['','','early'],[]],[['middle'],[]],[['','','middle'],[]],[['foreign'],[]]]){
  h.c.build.archetypes=saved;
  assert.deepEqual(plain(h.rules.derive(h.c).eligibleArchetypes.map(row=>row.id)),want,JSON.stringify(saved));
 }
});

test('fixed stage selection retains the archetype feature progression at Rogue 4, 5 and 6',()=>{
 const h=setup(Array(6).fill('rogue'));h.c.build.archetypes=['early'];
 for(const [level,want] of [[4,['early-4']],[5,['early-4','early-5']],[6,['early-4','early-5','early-6']]]){
  h.c.level=level;
  assert.deepEqual(plain(h.rules.derive(h.c).features.filter(row=>row.parent==='Early path').map(row=>row.id)),want);
 }
});

test('multiclass archetype selection and feature unlocks use Rogue levels and chronological character levels',()=>{
 const h=setup([...Array(4).fill('wizard'),...Array(7).fill('rogue')]);h.c.build.classArchetypes.rogue=['early','middle'];
 for(const [characterLevel,want] of [[7,[]],[8,['early-4']],[9,['early-4','early-5']],[10,['early-4','early-5','early-6']],[11,['early-4','early-5','early-6','middle-7']]]){
  h.c.level=characterLevel;const d=h.rules.derive(h.c),features=d.features.filter(row=>['Early path','Middle path'].includes(row.parent));
  assert.deepEqual(plain(features.map(row=>row.id)),want);
  assert.deepEqual(plain(d.eligibleArchetypes.map(row=>[row.id,row.grantedAt])),characterLevel<8?[]:characterLevel<11?[['early',8]]:[['early',8],['middle',11]]);
  for(const feature of features)assert.equal(feature.requiredLevel,feature.level+4);
 }
 h.c.build.classArchetypes.rogue=['','early'];
 assert.deepEqual(plain(h.rules.derive(h.c).eligibleArchetypes),[]);
});

test('builder offers only the exact stage in each slot without repeating level labels on options',()=>{
 const h=setup(Array(10).fill('rogue'));h.builder.start(h.c);h.builder.handleAction('builder-step',{dataset:{builderStep:'Class'}});
 const html=h.shows.at(-1)[1],select=index=>html.match(new RegExp('<select data-builder-path="build\\.archetypes\\.'+index+'">([\\s\\S]*?)</select>'))?.[1];
 assert.match(select(0),/Early path/);assert.doesNotMatch(select(0),/Middle path/);
 assert.match(select(1),/Middle path/);assert.doesNotMatch(select(1),/Early path/);
 assert.doesNotMatch(select(2),/Early path|Middle path/);
 assert.doesNotMatch(select(0),/level 4/);
});

test('builder rejects an archetype from another stage in starting and multiclass controls',()=>{
 for(const secondary of [false,true]){
  const h=setup([...(secondary?['wizard']:[]),...Array(7).fill('rogue')]);h.builder.start(h.c);
  const target=secondary?{dataset:{builderClassArchetype:'rogue',builderChoiceIndex:'1'},value:'early'}:{dataset:{builderPath:'build.archetypes.1'},value:'early'};
  h.builder.handleChange(target);h.builder.handleAction('builder-step',{dataset:{builderStep:'Review'}});h.builder.handleAction('builder-finish',{});
  const saved=h.finished[0],choices=secondary?saved.build.classArchetypes.rogue:saved.build.archetypes;
  assert.ok(!choices?.includes('early'));
 }
});
