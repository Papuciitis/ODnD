'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=x=>JSON.parse(JSON.stringify(x));
const attack={field:'roll.kind',equals:'attack'},object={field:'target.kind',in:['object','structure']};
function setup(){
  const browser=vm.createContext({crypto:require('node:crypto').webcrypto});
  for(const name of ['character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),browser);
  const automation={repeatLimit:1,abilityIncrease:false,choices:[{key:'active',label:'Mode',type:'select',count:1,options:[{id:'yes',name:'Active'}]}],contextRules:[
    {label:'Mundane barriers',when:{choice:'active',includes:'yes'},match:{all:[attack,object,{field:'target.magical',equals:false}]},effects:{advantage:true,damageMultiplier:{factor:2,scope:'total'}}},
    {label:'Enchanted barriers',when:{all:[{choice:'active',includes:'yes'},{level:6,basis:'character'}]},match:{all:[attack,object,{field:'target.magical',equals:true}]},effects:{advantage:true,damageMultiplier:{factor:2,scope:'total'}}}]};
  const entry={name:'Unregistered barrier training',entryId:'fixture-barrier',group:'Fixtures',details:{requirements:'none'},automation};
  const metadata={races:[],classes:[{id:'class',name:'Class',hitDie:'d8',saves:[],proficiencies:{},castingAbilities:[],archetypeLevels:[],features:[{id:'gift',name:'Gift',level:1,choices:[],grantsFeat:1}]}],archetypes:[]};
  const catalog=[{key:'feats',entries:[entry]}],rules=browser.CharacterRules.create(metadata,catalog),c=rules.enable(browser.CharacterState.normalizeCharacter({level:5}));
  c.build.classId='class';c.build.choices['gift:granted-feat']=[entry.entryId];const source='gift:granted-feat:'+entry.entryId;c.build.featChoices[source]={active:['yes']};
  return {browser,metadata,catalog,rules,c,source,entry};
}
test('unregistered contextual feat projects active choice and level gates without a name adapter',()=>{
  const h=setup();let d=h.rules.derive(h.c);assert.equal(d.featPlan.contextRules.length,1);assert.equal(d.featPlan.contextRules[0].label,'Mundane barriers');assert.equal(d.featPlan.contextRules[0].source,h.source);
  h.c.level=6;d=h.rules.derive(h.c);assert.equal(d.featPlan.contextRules.length,2);
  h.c.build.featChoices[h.source].active=[];assert.deepEqual(plain(h.rules.derive(h.c).featPlan.contextRules),[]);
  h.c.build.featChoices[h.source].active=['yes'];h.c.build.choices['gift:granted-feat']=[];assert.deepEqual(plain(h.rules.derive(h.c).featPlan.contextRules),[]);
  h.c.build.choices['gift:granted-feat']=[h.entry.entryId];assert.equal(h.rules.derive(h.c).featPlan.contextRules.length,2);assert.deepEqual(plain(h.c.build.featChoices[h.source]),{active:['yes']});
});
test('the hypothetical barrier feat composes targeting, advantage and doubled damage without registration',()=>{
  const h=setup();vm.runInContext(fs.readFileSync(path.join(root,'web/character-checks.js'),'utf8'),h.browser);
  const context={roll:{kind:'attack'},target:{kind:'object',magical:false}},resolve=()=>h.browser.CharacterChecks.resolve(h.rules.derive(h.c).featPlan.contextRules,context);
  assert.equal(resolve().mode,'advantage');assert.equal(h.browser.CharacterChecks.damage(9,resolve()).total,18);
  delete context.target.magical;assert.equal(resolve().mode,'normal');assert.equal(resolve().pending.length,1);
  context.target.magical=true;assert.equal(resolve().mode,'normal');assert.equal(resolve().pending.length,0);
  h.c.level=6;assert.equal(resolve().mode,'advantage');assert.equal(h.browser.CharacterChecks.damage(9,resolve()).total,18);
  context.target.kind='creature';assert.equal(resolve().mode,'normal');assert.equal(h.browser.CharacterChecks.damage(9,resolve()).total,9);
  h.entry.name='Another unknown label';context.target.kind='object';assert.equal(resolve().mode,'advantage');
});
