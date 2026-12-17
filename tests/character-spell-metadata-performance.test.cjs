'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));

function fixture(){
  const context=vm.createContext({});
  for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context,{filename:name+'.js'});
  let effectReads=0;
  const entry=(id,group,level,types='evocation')=>({entryId:id,name:id,group,details:{lvl:String(level),types,
    get effect(){effectReads++;return 'One creature takes 1d6 fire damage from a spell attack.';}}});
  const spells=[entry('Arcane one','Arcane spells',1),entry('Arcane two','Arcane spells',2),entry('Arcane illusion','Arcane spells',1,'illusion'),entry('Arcane three','Arcane spells',3),entry('Arcane zero','Arcane cantrips',0),entry('Oath one','Oath spells',1)];
  const source={id:'spell-gift',name:'Spell gift',parent:'Feat',automation:{choices:[{key:'gift',label:'Spell',type:'spell',count:1,level:1,maximumLevel:2,traditions:['arcane'],excludeSchools:['illusion']}]}},c=context.CharacterState.normalizeCharacter({build:{enabled:true}});
  const facts={c,d:{abilities:c.abilities,proficiency:2,skillRanks:{}},metadata:{},spells,catalog:[],knownSpellRows:[]};
  const options=()=>plain(context.CharacterFeats.specification(source,facts).fields[0].options.map(option=>option.id));
  return {context,source,spells,facts,options,reads:()=>effectReads};
}

test('spell-choice menus filter by metadata without reclassifying attack effect prose',()=>{
  const h=fixture();
  assert.deepEqual(h.options(),['Arcane one','Arcane two']);
  assert.equal(h.reads(),0,'Choosing eligible spells needs levels, schools and traditions, not attack-text classification.');
});

test('spell-choice metadata stays current when catalog facts and known spells change',()=>{
  const h=fixture();
  assert.deepEqual(h.options(),['Arcane one','Arcane two']);
  h.spells[0].details.lvl='4';h.spells[2].details.types='transmutation';
  assert.deepEqual(h.options(),['Arcane illusion','Arcane two']);
  h.source.automation.choices[0].knownOnly=true;h.facts.knownSpellRows=[{entryId:'Arcane two'}];
  assert.deepEqual(h.options(),['Arcane two']);
  h.facts.knownSpellRows=[{entryId:'Arcane illusion'}];
  assert.deepEqual(h.options(),['Arcane illusion']);
});

test('full spell information still classifies attacks and responds to changed effect prose',()=>{
  const h=fixture(),entry={name:'Mutable spell',group:'Arcane spells',details:{lvl:'2',range:'30 ft',effect:'One creature takes 1d6 fire damage from a spell attack.'}};
  let info=h.context.CharacterCasting.spellInfo(entry);
  assert.deepEqual(plain({level:info.level,hex:info.hex,cantrip:info.cantrip,tradition:info.tradition,simpleAttack:info.simpleAttack}),{level:2,hex:false,cantrip:false,tradition:'arcane',simpleAttack:true});
  entry.details.effect='All creatures in a sphere take 1d6 fire damage.';
  info=h.context.CharacterCasting.spellInfo(entry);assert.equal(info.simpleAttack,false);
  entry.group='Arcane cantrips';entry.details.effect='One target takes 1d4 cold damage.';
  info=h.context.CharacterCasting.spellInfo(entry);assert.equal(info.level,0);assert.equal(info.cantrip,true);assert.equal(info.simpleAttack,true);
});
