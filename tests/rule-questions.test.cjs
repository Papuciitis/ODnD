'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
class Node {
  constructor(tag,cls='',text=''){this.tag=tag;this.className=cls;this.text=text;this.children=[];this.attributes={};}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(name,value){this.attributes[name]=value;}
  get textContent(){return this.text+this.children.map(n=>n.textContent).join(' ');}
}
const el=(tag,cls,text)=>new Node(tag,cls,text),collect=n=>[n,...n.children.flatMap(collect)];
const link=(text,route)=>Object.assign(el('a','',text),{route});
function boot(){const c=vm.createContext({RulesConfig:{magicClasses:['Arcane']}});vm.runInContext(fs.readFileSync('web/geomancy-review.js','utf8'),c);return c.GeomancyReview;}
const card=()=>({name:'Lantern question',group:'Rule questions',details:{review_kind:'rule-question',review_status:'needs-design',
  review_origin:{section:'spells',entry:'Paper Lantern',group:'Arcane spells',entryId:'current-id',source:'spells/test.yaml',collection:'Spells'},
  review_questions:['Which <damage type> applies?'],review_decision:'Current rules remain unchanged.'}});

test('rule question renders literal questions with current rules and an accurate source link',()=>{
  const api=boot(),host=el('div'),current={name:'Paper Lantern',details:{effect:'Full current rule.',upgrades:'Full current upgrades.'}},seen=[];
  api.renderEntry(card(),host,{el,link,resolveRule:origin=>{assert.equal(origin.entryId,'current-id');return current;},
    renderOriginal(entry,target){seen.push(entry);target.append(el('p','',JSON.stringify(entry.details)));}});
  for(const text of ['Which <damage type> applies?','Current rules remain unchanged.','Full current rule.','Full current upgrades.'])assert.ok(host.textContent.includes(text),text);
  assert.ok(seen.includes(current),'Resolve current catalog data instead of a stored rule copy');
  const source=collect(host).find(n=>n.route?.section==='spells');assert.equal(source.route.entryId,'current-id');
  assert.doesNotMatch(host.textContent,/Original hex|Proposed conversion|Source Level \?/i);
  assert.equal(api.kind(card()),'questions');assert.equal(api.selectedKind({kind:'questions'}),'questions');
  assert.equal(api.matches(card(),{kind:'questions'}),true);assert.equal(api.matches(card(),{kind:'spells'}),false);
});

test('question context can be a nonspell rule and an unavailable target is explicit',()=>{
  const api=boot(),host=el('div'),entry=card();entry.details.review_origin={section:'items',entry:'Paper Shield',group:'Test items',source:'items.yaml',collection:'Items'};
  api.renderEntry(entry,host,{el,link,resolveRule:()=>undefined,renderOriginal(){assert.fail('Unavailable target cannot render blank context');}});
  assert.match(host.textContent,/current rule.*unavailable|could not.*current rule/i);
  assert.ok(collect(host).some(n=>n.route?.section==='items'&&n.route.entry==='Paper Shield'));
  assert.equal(api.kind(entry),'questions');
});

test('a removed rule keeps its question without a broken source link or copied rules',()=>{
  const api=boot(),host=el('div'),entry=card();entry.details.review_target_missing=true;
  api.renderEntry(entry,host,{el,link,resolveRule(){assert.fail('A deleted target is not restored');},renderOriginal(){assert.fail('No deleted rules are recreated');}});
  assert.match(host.textContent,/no longer.*current compendium/i);
  assert.ok(host.textContent.includes('Which <damage type> applies?'));
  assert.equal(collect(host).filter(n=>n.route).length,0);
});
