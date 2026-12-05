'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const browser=vm.createContext({crypto:require('node:crypto').webcrypto});
 for(const name of ['character-state','character-checks','character-actions'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),browser);
 const c=browser.CharacterState.normalizeCharacter({id:'hero',level:3,restDice:{current:4,max:4},build:{enabled:true}});
 const source='owned:a',pool={id:source+':resource:favor',source,sourceName:'Unknown training',key:'favor',label:'Favor',maximum:2,restoreOn:['long']};
 const action={id:source+':action:focus',source,sourceName:'Unknown training',key:'focus',label:'Focus',costs:[{resource:{kind:'declared',key:'favor'},amount:1},{resource:{kind:'restDice'},amount:2}],roll:{match:{field:'roll.kind',equals:'skill'},effects:{advantage:true}}};
 const d={featPlan:{resources:[pool],actions:[action]}},A=browser.CharacterActions;
 return {browser,c,d,A,pool,action,context:{roll:{kind:'skill'}}};
}
test('execution atomically pays owned counters and existing rest dice without mutating input',()=>{
 const h=fixture(),before=JSON.stringify(h.c),p=h.A.derive(h.c,h.d),preview=h.A.preview(h.c,p,h.action.id,{context:h.context});
 assert.equal(preview.benefit.effects.advantage,true);assert.equal(JSON.stringify(h.c),before);
 const result=h.A.execute(h.c,p,h.action.id,{context:h.context});
 assert.equal(result.character.restDice.current,2);assert.equal(result.character.build.actions.spent[h.pool.id],1);assert.equal(result.receipt.costs.length,2);assert.equal(JSON.stringify(h.c),before);
 assert.throws(()=>h.A.execute(result.character,p,h.action.id,{context:h.context}),/changed|stale|recalculate/i);
});
test('insufficient aggregate debits and unresolved contexts leave every resource untouched',()=>{
 const h=fixture();h.action.costs.push({resource:{kind:'restDice'},amount:3});const before=JSON.stringify(h.c),p=h.A.derive(h.c,h.d);
 assert.throws(()=>h.A.execute(h.c,p,h.action.id,{context:h.context}),/enough|available/i);assert.equal(JSON.stringify(h.c),before);
 h.action.costs.pop();const p2=h.A.derive(h.c,h.d);
 assert.throws(()=>h.A.execute(h.c,p2,h.action.id,{context:{}}),/context|unknown|resolve/i);
 assert.throws(()=>h.A.execute(h.c,p2,h.action.id,{context:{roll:{kind:'attack'}}}),/apply|eligible|match/i);
 assert.equal(JSON.stringify(h.c),before);
});
test('capacity reduction, inactive sources, recovery and independent occurrences preserve history',()=>{
 const h=fixture();h.c.build.actions={spent:{[h.pool.id]:5,'inactive:resource:x':4}};
 let p=h.A.derive(h.c,h.d);assert.equal(p.pools[0].current,0);
 let c=h.A.rest(h.c,p,'short');assert.equal(c.build.actions.spent[h.pool.id],5);
 p=h.A.derive(c,h.d);c=h.A.rest(c,p,'long');assert.equal(c.build.actions.spent[h.pool.id],0);assert.equal(c.build.actions.spent['inactive:resource:x'],4);
 const d2={featPlan:{resources:[],actions:[]}},empty=h.A.derive(c,d2);assert.throws(()=>h.A.execute(c,empty,h.action.id,{context:h.context}),/active|available/i);
 h.d.featPlan.resources.push({...h.pool,id:'owned:b:resource:favor',source:'owned:b'});p=h.A.derive(c,h.d);c=h.A.change(c,p,h.pool.id,-1);assert.equal(c.build.actions.spent[h.pool.id],1);assert.equal(c.build.actions.spent['owned:b:resource:favor'],0);
});
test('freshness covers current character, definitions and pool changes',()=>{
 const h=fixture(),p=h.A.derive(h.c,h.d);h.c.level++;
 assert.throws(()=>h.A.preview(h.c,p,h.action.id,{context:h.context}),/changed|stale|recalculate/i);
 h.c.level--;h.pool.maximum=9;assert.throws(()=>h.A.preview(h.c,p,h.action.id,{context:h.context}),/changed|stale|recalculate/i);
});
test('rest dice payment keeps class pool allocation and historical spending',()=>{
 const h=fixture();h.c.restDice={current:4,max:4,die:'d8',selectedPool:'class:a',spent:{'class:a':0,'class:b':0},unfilled:{},pools:[{id:'class:a',label:'A',die:'d8',max:2,current:2},{id:'class:b',label:'B',die:'d6',max:2,current:2}]};
 const out=h.A.execute(h.c,h.A.derive(h.c,h.d),h.action.id,{context:h.context}).character;
 assert.equal(out.restDice.spent['class:a'],2);assert.equal(out.restDice.pools[0].current,0);assert.equal(out.restDice.pools[1].current,2);
});
