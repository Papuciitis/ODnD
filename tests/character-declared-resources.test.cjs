'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),catalog=require('./helpers/catalog.cjs')(),manifest=JSON.parse(fs.readFileSync(path.join(root,'site/data/catalog-manifest.json'),'utf8')),metadata=JSON.parse(fs.readFileSync(path.join(root,'site',manifest.builder),'utf8')),plain=x=>JSON.parse(JSON.stringify(x));
function browser(){const b=vm.createContext({crypto:require('node:crypto').webcrypto});for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules','character-checks','character-actions'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),b);return b;}
function source(name,entry){const id=entry&&JSON.stringify(entry),row=metadata.automation.coverage.find(x=>x.name===name&&(!id||x.source===id)&&metadata.automation.sources[x.source]);assert.ok(row,'declared '+name);return {id:row.source,rule:metadata.automation.sources[row.source]};}
test('ten published powers share declared actions and stable resource keys',()=>{
  const powers=[['Striving Nature'],['Know other'],['Will to power',['feats','','Will to power']],['Authoritarian'],['Gambler'],['Merchant'],['Laborer'],['Eladrii descendant'],['Talented'],['Diplomat']];
  for(const [name,entry] of powers)assert.ok(source(name,entry).rule.actions.length,name);
  const talented=source('Talented');assert.equal(talented.rule.resources.length,3);assert.deepEqual(plain(talented.rule.actions.map(row=>row.roll.effects.rollDice[0].sides)),[3,4,6]);
});
test('published battle history and sacrifice fields use ordinary source choices',()=>{
  const scars=source('Battle scars').rule;assert.equal(scars.choices[0].key,'scars');assert.equal(scars.choices[0].options.length,21);assert.equal(scars.choices[0].options[20].effects.hpFlat,20);assert.equal(scars.effects[0].add.abilities.con,1);
  const madness=source('Madness magick').rule;assert.equal(madness.choices[0].storage,undefined);assert.equal(madness.choices[0].options[0].id,'learning-sacrifice');assert.equal(madness.choices[0].options[0].effects.restDice,2);
});
test('published Combat experience counts both active classes without changing source text',()=>{
  const b=browser(),found=source('Combat experience'),c=b.CharacterState.normalizeCharacter({level:4,build:{enabled:true}}),src={id:'owned-count',name:'Renamed combat training',automation:found.rule},ctx={c,d:{classProgressions:[{id:'one'},{id:'two'}],eligibleArchetypes:[{id:'arch'}]},metadata:{},catalog:[]};
  const spec=b.CharacterAutomation.specification(src,ctx,{selection:()=>({values:[],slots:[],inactive:[]})});assert.equal(b.CharacterAutomation.project(src,spec,ctx,{}).effect.damage,4);
});
test('published oath bonus uses a resolved owned group and recorded broken-oath terms',()=>{
  const b=browser(),found=source('Oaths of might'),c=b.CharacterState.normalizeCharacter({build:{enabled:true}}),src={id:'oath-benefit',automation:found.rule},gate=found.rule.effects[0].when,group=gate.all.find(x=>x.selectedGroup).selectedGroup.groupId,ctx={c,d:{choices:[{id:group,selected:['oath']}]},metadata:{},catalog:[]};
  const project=()=>b.CharacterAutomation.project(src,b.CharacterAutomation.specification(src,ctx,{selection:()=>({values:[],slots:[],inactive:[]})}),ctx,{}).effect;
  assert.equal(project().restDice,2);c.conditions=['Oath broken'];assert.equal(project().restDice,undefined);c.conditions=['BROKEN oath'];assert.equal(project().restDice,undefined);c.conditions=[];ctx.d.choices[0].selected=[];assert.equal(project().restDice,undefined);
});
