"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('./helpers/context.cjs'),root=path.resolve(__dirname,'..');
function boot(){
  const c=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['entry-order','magic-categories','item-views','magic-items','monster-editor','character-state','character-effects','character-equipment'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),c);
  return c;
}

test('browser references use compiled tokens and optional authored IDs',()=>{
  const c=boot(),reference=c.RuleIdentity.entryId;
  assert.equal(reference('feats',{name:'New feat',group:'Local'}),'["feats","Local","New feat"]');
  assert.equal(reference('feats',{name:'New feat',details:{id:'local-feat'}}),'["feats","id","local-feat"]');
  assert.equal(reference('magic-items',{name:'Magic blade',details:{id:'local-blade'}}),'["magic-items","","local-blade"]');
  assert.equal(reference('items',{name:'Blade',entryId:'compiled-token'}),'compiled-token');
});

test('ordinary equipment calculations resolve the current entry despite an inventory nickname',()=>{
  const c=boot(),entry={name:'Local blade',group:'Weapons',details:{type:'martial',damage:'1d6s',properties:''}},id=c.RuleIdentity.entryId('items',entry);
  const character=c.CharacterState.normalizeCharacter({abilities:{str:14},inventory:[{id:'copy',name:'Custom nickname',entryId:id,equipped:true,quantity:1,weaponTraining:'proficient',magicBonus:2}]});
  const gear=c.CharacterEquipment.derive(character,[{key:'items',entries:[entry]}],{abilities:character.abilities,proficiency:2,proficiencies:{weapons:'all weapons'}});
  assert.equal(gear.attacks.length,1);assert.equal(gear.attacks[0].bonus,6);assert.equal(gear.attacks[0].entryId,id);
});

test('current monster edits keep catalog references and new copies get their own reference',()=>{
  const c=boot(),original={name:'Local creature',group:'Beasts',source:'monsters/local.yaml',entryId:'["monsters","Beasts","Local creature"]',details:{hp:30}};
  const section={key:'monsters',entries:[original]};c.MonsterEditor.apply(section);
  const edited=c.MonsterEditor.save(section,section.entries[0],{...section.entries[0],name:'Table creature',details:{hp:42}});
  assert.equal(edited.entryId,original.entryId);assert.equal(edited.details.hp,42);
  const copy=c.MonsterEditor.save(section,edited,{...edited,name:'Another creature'},true);
  assert.notEqual(copy.entryId,original.entryId);assert.equal(c.RuleIdentity.entryId('monsters',copy),copy.entryId);
});
