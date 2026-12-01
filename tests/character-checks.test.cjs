'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
function setup(){const context=vm.createContext({crypto:require('node:crypto').webcrypto});for(const name of ['magic-items','character-checks'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);return context;}
const target=(field,equals)=>({field,equals}),rule=(match,effects,source='Unregistered source')=>({source,label:'Context benefit',match,effects});

test('bonus dice use declared sides and retain per-source signed breakdowns',()=>{
 const C=setup().CharacterChecks,rows=[rule(target('roll.kind','skill'),{rollDice:[{count:2,sides:6,sign:1}]},'Training'),rule(target('roll.kind','skill'),{rollDice:[{count:1,sides:3,sign:-1}]},'Penalty')],result=C.resolve(rows,{roll:{kind:'skill'}}),sizes=[],faces=[12,4,6,2];
 const rolled=C.d20(result,{bonus:3,randomFace:sides=>{sizes.push(sides);return faces.shift();}});
 assert.deepEqual(sizes,[20,6,6,3]);assert.equal(rolled.diceTotal,8);assert.equal(rolled.total,23);
 assert.equal(rolled.dice[0].source,'Training');assert.deepEqual(plain(rolled.dice[0].faces),[4,6]);assert.equal(rolled.dice[1].total,-2);
 assert.throws(()=>C.d20(result,{randomFace:sides=>sides===20?10:7}),/face|die/i);
});

test('arbitrary-sided crypto dice reject the biased remainder',()=>{
 let calls=0;const context=vm.createContext({crypto:{getRandomValues(values){values[0]=calls++===0?4294967295:5;return values;}}});
 vm.runInContext(fs.readFileSync(path.join(root,'web/character-checks.js'),'utf8'),context);
 assert.equal(context.CharacterChecks.randomFace(6),6);assert.equal(calls,2);assert.throws(()=>context.CharacterChecks.randomFace(0));
});

test('unknown magical status remains pending under negation, while explicit false applies',()=>{
 const C=setup().CharacterChecks,predicate={not:target('target.magical',true)};
 assert.deepEqual(plain(C.match(predicate,{})),{state:'pending',fields:['target.magical']});
 assert.equal(C.match(predicate,{target:{magical:false}}).state,'true');
 assert.equal(C.resolve([rule(predicate,{advantage:true})],{}).mode,'normal');
 assert.deepEqual(plain(C.resolve([rule(predicate,{advantage:true})],{}).pending[0].fields),['target.magical']);
});
test('known false dominates all and known true dominates any without irrelevant prompts',()=>{
 const C=setup().CharacterChecks,unknown=target('target.magical',false),object=target('target.kind','object');
 assert.deepEqual(plain(C.match({all:[unknown,object]},{target:{kind:'creature'}})),{state:'false',fields:[]});
 assert.deepEqual(plain(C.match({any:[unknown,object]},{target:{kind:'object'}})),{state:'true',fields:[]});
});
test('arbitrary rules compose nonmagical target restrictions and a level expansion',()=>{
 const C=setup().CharacterChecks,r=rule({all:[{field:'target.kind',in:['object','structure']},{any:[target('target.magical',false),{field:'actor.level',minimum:6}]}]},{advantage:true,rollBonus:2,damageMultiplier:{factor:2,scope:'total'}});
 assert.equal(C.resolve([r],{actor:{level:5},target:{kind:'object',magical:false}}).mode,'advantage');
 assert.equal(C.resolve([r],{actor:{level:5},target:{kind:'object',magical:true}}).bonus,0);
 assert.equal(C.resolve([r],{actor:{level:6},target:{kind:'object',magical:true}}).bonus,2);
 assert.equal(C.resolve([r],{actor:{level:10},target:{kind:'creature',magical:false}}).bonus,0);
});
test('list membership, zero distance and actor abilities are typed facts',()=>{
 const C=setup().CharacterChecks,predicate={all:[target('target.tags','door'),{field:'target.creatureTypes',in:['construct','undead']},{field:'target.distance',maximum:0},{field:'actor.abilities.str',minimum:14}]};
 assert.equal(C.match(predicate,{target:{tags:['door'],creatureTypes:['construct'],distance:0},actor:{abilities:{str:14}}}).state,'true');
 assert.equal(C.match(target('target.magical',false),{target:{magical:'false'}}).state,'pending');
});
test('d20 advantages use real alternate faces and add declared bonuses exactly once',()=>{
 const C=setup().CharacterChecks,result=C.resolve([rule(target('roll.kind','attack'),{advantage:true,rollBonus:3})],{roll:{kind:'attack'}}),faces=[4,17];
 const rolled=C.d20(result,{bonus:5,randomFace:()=>faces.shift()});
 assert.deepEqual(plain(rolled),{faces:[4,17],face:17,total:25,mode:'advantage'});
 assert.equal(C.d20({mode:'disadvantage',bonus:0},{randomFace:(()=>{const f=[19,2];return ()=>f.shift();})()}).face,2);
});
test('opposing modes and multiple multipliers require explicit table rulings',()=>{
 const C=setup().CharacterChecks,result=C.resolve([rule(target('roll.kind','attack'),{advantage:true,damageMultiplier:{factor:2,scope:'total'}}),rule(target('roll.kind','attack'),{disadvantage:true,damageMultiplier:{factor:3,scope:'total'}},'Other')],{roll:{kind:'attack'}});
 assert.equal(result.mode,'conflict');assert.throws(()=>C.d20(result),/ruling|mode/i);assert.equal(C.d20(result,{mode:'normal',randomFace:()=>9}).face,9);
 assert.throws(()=>C.damage(7,result),/ruling|multiplier/i);assert.equal(C.damage(7,result,{multiplier:3}).total,21);
});
test('typed damage additions precede the total multiplier and keep provenance',()=>{
 const C=setup().CharacterChecks,result=C.resolve([rule(target('target.kind','object'),{damageBonus:{amount:2,type:'fire'},damageMultiplier:{factor:2,scope:'total'}},'Source A')],{target:{kind:'object'}}),damage=C.damage(9,result);
 assert.equal(damage.subtotal,11);assert.equal(damage.total,22);assert.equal(damage.bonuses[0].type,'fire');assert.equal(damage.bonuses[0].source,'Source A');
 assert.throws(()=>C.damage(-1,result));assert.throws(()=>C.d20({mode:'normal',bonus:0},{randomFace:()=>0}));
});
test('source collection tracks condition identity and equipped attuned items without mutation',()=>{
 const context=setup(),C=context.CharacterChecks,conditionRule={contextRules:[rule(target('roll.kind','attack'),{disadvantage:true})]},itemRule={contextRules:[rule(target('target.kind','object'),{damageMultiplier:{factor:2,scope:'total'}})]};
 const catalog=[{key:'conditions',entries:[{name:'Canonical condition',displayName:'Shown condition',group:'State',automation:conditionRule}]},{key:'magic-items',entries:[{name:'Unregistered tool',group:'Test',details:{attunement:'Yes'},automation:itemRule}]}];
 const itemId=JSON.stringify(['magic-items','Test','Unregistered tool']),c={level:5,conditions:['Shown condition','Canonical condition plus free text'],inventory:[{id:'row',entryId:itemId,equipped:true,attuned:false,quantity:1}],build:{featChoices:{}}},derived={featPlan:{contextRules:[rule(target('roll.kind','skill'),{rollBonus:2},'Projected source')]}};
 const before=JSON.stringify(c);let rules=C.rulesFor(c,derived,catalog,{});assert.equal(rules.length,2);assert.equal(JSON.stringify(c),before);
 c.inventory[0].attuned=true;rules=C.rulesFor(c,derived,catalog,{});assert.equal(rules.length,3);
 c.inventory[0].equipped=false;c.conditions=[];derived.featPlan.contextRules=[];assert.equal(C.rulesFor(c,derived,catalog,{}).length,0);
});

test('item-scoped rules bind one inventory instance and disappear without that binding',()=>{
 const C=setup().CharacterChecks,match={all:[target('roll.kind','attack'),target('target.kind','object')]},item={name:'Unknown hammer',group:'Test',details:{attunement:'No'},automation:{contextRules:[{scope:'item',match,effects:{damageMultiplier:{factor:2,scope:'total'}}}]}};
 const id=JSON.stringify(['magic-items','Test','Unknown hammer']),c={conditions:[],inventory:[{id:'hammer-a',entryId:id,equipped:true,quantity:1}],build:{}},d={featPlan:{contextRules:[{scope:'item',match,effects:{rollBonus:99},source:'Invalid feature scope'}]}},rules=C.rulesFor(c,d,[{key:'magic-items',entries:[item]}],{});
 assert.equal(C.resolve(rules,{roll:{kind:'attack'},attack:{inventoryId:'hammer-a'},target:{kind:'object'}}).multipliers.length,1);
 assert.equal(C.resolve(rules,{roll:{kind:'attack'},attack:{inventoryId:'hammer-b'},target:{kind:'object'}}).multipliers.length,0);
 assert.equal(C.resolve(rules,{roll:{kind:'attack'},attack:{inventoryId:'hammer-a'},target:{kind:'object'}}).bonus,0);
 c.inventory[0].quantity=0;assert.equal(C.rulesFor(c,d,[{key:'magic-items',entries:[item]}],{}).length,0);
});
test('condition metadata follows canonical identities and duplicates do not multiply effects',()=>{
 const C=setup().CharacterChecks,id='stable-condition',catalog=[{key:'conditions',entries:[{entryId:id,name:'Changed name',canonicalName:'Old name',displayName:'Shown name',group:'Test'}]}],metadata={automation:{sources:{[id]:{contextRules:[{match:target('roll.kind','attack'),effects:{rollBonus:2}}]}}}},c={conditions:['Old name','Shown name','stable-condition','Shown name for 3 turns'],inventory:[]};
 const rules=C.rulesFor(c,{},catalog,metadata);assert.equal(rules.length,1);assert.equal(C.resolve(rules,{roll:{kind:'attack'}}).bonus,2);
});
test('inherited properties cannot supply context facts and empty lists are known facts',()=>{
 const C=setup().CharacterChecks,predicate=target('target.magical',false);
 assert.equal(C.match(predicate,{target:Object.create({magical:false})}).state,'pending');
 assert.deepEqual(plain(C.match(target('target.tags','door'),{target:{tags:[]}})),{state:'false',fields:[]});
});

test('projected source identifiers stay available while roll and damage breakdowns show readable names',()=>{
 const C=setup().CharacterChecks,rows=[{source:'opaque:grant:source',sourceName:'Readable training',label:'Object benefit',match:target('target.kind','object'),effects:{rollBonus:1,damageBonus:{amount:2,type:'fire'},damageMultiplier:{factor:2,scope:'total'}}}];
 const result=C.resolve(rows,{target:{kind:'object'}});assert.equal(result.applied[0].source,'Readable training');assert.equal(result.applied[0].sourceId,'opaque:grant:source');
 assert.equal(result.damageBonuses[0].source,'Readable training');assert.equal(result.multipliers[0].sourceId,'opaque:grant:source');
 const pending=C.resolve(rows,{});assert.equal(pending.pending[0].source,'Readable training');assert.equal(pending.pending[0].sourceId,'opaque:grant:source');
});

test('magic equipment inherits its mundane base context on the same inventory binding even when unattuned',()=>{
 const C=setup().CharacterChecks,match=target('roll.kind','attack'),base={entryId:'base-weapon',name:'Base hammer',group:'Hammers',details:{damage:'1d6 b'},automation:{contextRules:[{scope:'item',match,effects:{rollBonus:4}}]}},magic={entryId:'magic-weapon',name:'Magic hammer',group:'Rare',details:{base_item:'Base hammer',attunement:'Yes',weapon_group:'Variant group'},automation:{contextRules:[{scope:'item',match,effects:{rollBonus:7}}]}},catalog=[{key:'items',entries:[base]},{key:'magic-items',entries:[magic]}],c={conditions:[],inventory:[{id:'hammer',entryId:'magic-weapon',equipped:true,quantity:1,attuned:true}]};
 const resolve=inventoryId=>C.resolve(C.rulesFor(c,{},catalog,{}),{roll:{kind:'attack'},attack:{inventoryId}});
 assert.equal(resolve('hammer').bonus,11);assert.equal(resolve('other-hammer').bonus,0);
 c.inventory[0].attuned=false;assert.equal(resolve('hammer').bonus,4);
 assert.deepEqual(plain(resolve('hammer').applied.map(row=>row.source)),['Base hammer']);
 c.inventory[0].equipped=false;assert.equal(resolve('hammer').bonus,0);
 c.inventory[0].equipped=true;c.inventory[0].quantity=0;assert.equal(resolve('hammer').bonus,0);
});
test('ordinary equipment collects its own base rule once without acquiring a magic variant power',()=>{
 const C=setup().CharacterChecks,match=target('roll.kind','attack'),base={entryId:'base-weapon',name:'Renamed hammer',canonicalName:'Base hammer',group:'Hammers',details:{damage:'1d6 b'}},magic={entryId:'magic-weapon',name:'Magic hammer',group:'Rare',details:{base_item:'Base hammer',attunement:'No'}},catalog=[{key:'items',entries:[base]},{key:'magic-items',entries:[magic]}],metadata={automation:{sources:{'base-weapon':{contextRules:[{scope:'item',match,effects:{rollBonus:4}}]},'magic-weapon':{contextRules:[{scope:'item',match,effects:{rollBonus:7}}]}}}},c={conditions:[],inventory:[{id:'ordinary',entryId:'base-weapon',equipped:true,quantity:1}]};
 let rules=C.rulesFor(c,{},catalog,metadata);assert.equal(rules.length,1);assert.equal(C.resolve(rules,{roll:{kind:'attack'},attack:{inventoryId:'ordinary'}}).bonus,4);
 c.inventory.push({id:'enchanted',entryId:'magic-weapon',equipped:true,quantity:1});rules=C.rulesFor(c,{},catalog,metadata);
 assert.equal(rules.length,3);assert.equal(C.resolve(rules,{roll:{kind:'attack'},attack:{inventoryId:'ordinary'}}).bonus,4);assert.equal(C.resolve(rules,{roll:{kind:'attack'},attack:{inventoryId:'enchanted'}}).bonus,11);
});

test('semantic context tokens match common capitalization without changing stored facts',()=>{
 const C=setup().CharacterChecks,match={all:[{field:'target.size',in:['large','huge']},{field:'target.creatureTypes',in:['undead','aberration']},target('target.tags','door'),target('roll.tags','breaking-open'),target('roll.skill','Investigation')]},context={target:{size:'Large',creatureTypes:['Undead'],tags:['Door']},roll:{tags:['Breaking-Open'],skill:'investigation'}},before=JSON.stringify(context);
 assert.equal(C.match(match,context).state,'true');assert.equal(JSON.stringify(context),before);
 assert.equal(C.resolve([rule(match,{damageMultiplier:{factor:2,scope:'total'}})],context).multipliers.length,1);
});
test('semantic token normalization preserves exact opaque equipment identifiers',()=>{
 const C=setup().CharacterChecks;
 assert.equal(C.match(target('attack.inventoryId','Weapon-A'),{attack:{inventoryId:'weapon-a'}}).state,'false');
 assert.equal(C.match(target('attack.entryId','Rule-A'),{attack:{entryId:'rule-a'}}).state,'false');
});
