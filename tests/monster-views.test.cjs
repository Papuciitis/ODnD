'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const createRenderDom=require('./helpers/render-dom.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
function setup(kind='fixture'){
  const {Node,focused}=createRenderDom();
  const context=vm.createContextFor(kind,{});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','web','monster-views.js'),'utf8'),context);
  const helpers={el:(tag,className,text)=>new Node(tag,className,text),link(text,params,className){const link=new Node('a',className,text);link.href='#'+new URLSearchParams(params);return link;},entryRoute:(section,entry)=>({section:section.key,entry:entry.name,group:entry.group})};
  return{views:context.MonsterViews,helpers,focused};
}
const entry=(details={})=>({name:'Steel wyrmling',group:'Dragons',source:'monsters/steel-dragons.yaml',details:{meta:'Medium dragon, lawful neutral',cr:'1/2',ac:'16 (natural armor)',hp:'30 (4d8 + 12)',block:'2 / +4',speed:'30 ft., fly 60 ft.',abilities:{str:'15',dex:'10',con:'16',int:'12',wis:'11',cha:'13'},...details}});
const panel=(block,key)=>block.byClass('monster-tab-panel').find(node=>node.attributes['data-monster-tab']===key);
const attr=(node,key)=>node.attributes[key]??node[key];
const rulesText=block=>['traits','actions','magic','items'].map(key=>panel(block,key)?.textContent||'').join('');

test('Magic offers one exact spell effect list per reference and composes isolated choices with material changes',()=>{
  const {views,helpers}=setup(),changes=[];
  const list={name:'Carve',group:'Stone',effects:['Line','Ring']},spellEffectLists=[list];
  const source=entry({
    spellcasting:{cantrips:['Carve'],rules:'Cast Carve again.'},
    spell_references:[{name:'carve',group:'Stone'},{name:'Carve',group:'Clay'},
      {name:'Carve',group:'Stone',known_effects:['Line'],current_rule:'Keep the original rule.'}],
    material_options:[{id:'ore',name:'Ore'}]
  }),before=copy(source);
  const show=()=>views.statblock(source,{...helpers,spellEffectLists,onConfigurationChange:value=>changes.push(value)});
  const block=show(),magic=panel(block,'magic'),fields=magic.byClass('spell-effect-choices');
  assert.equal(fields.length,1);
  const field=fields[0],choices=field.all('input'),other=show();
  assert.equal(field.tag,'fieldset');
  assert.deepEqual(field.byClass('spell-effect-choice').map(n=>[n.tag,n.textContent]),[['label','Line'],['label','Ring']]);
  assert.match(field.all('legend')[0].textContent,/Carve.*1.*2/);
  assert.match(field.textContent,/Entity Builder/i);
  assert.deepEqual(choices.map(n=>[n.type,n.checked]),[['checkbox',true],['checkbox',false]]);
  assert.doesNotMatch(block.byClass('monster-spell-references')[0].textContent,/known effects/i);
  const set=(input,value)=>{input.checked=value;input.events.change();};
  set(choices[1],true); assert.match(field.all('legend')[0].textContent,/Carve.*2.*2/);
  set(block.byClass('monster-infusion-choice')[0],true);
  set(choices[0],false);
  const details=changes.map(value=>copy(value.details));
  assert.deepEqual(details.map(d=>d.spell_references[2].known_effects),[['Line','Ring'],['Line','Ring'],['Ring']]);
  assert.deepEqual(details.map(d=>d.material_selection),[undefined,['ore'],['ore']]);
  assert.deepEqual(details[2].spell_references,[...before.details.spell_references.slice(0,2),
    {...before.details.spell_references[2],known_effects:['Ring']}]);
  assert.deepEqual(other.byClass('spell-effect-choices')[0].all('input').map(n=>n.checked),[true,false]);
  assert.deepEqual(source,before);assert.deepEqual(list.effects,['Line','Ring']);
});

test('Magic shows saved effect names without offering guesses when matching definitions are unavailable',()=>{
  const {views,helpers}=setup(),source=entry({spell_references:[
    {name:'Whisper',group:'Wind',known_effects:['Whorl','Gust']},{name:'Echo',group:'Wind'}]});
  const block=views.statblock(source,{...helpers,spellEffectLists:[{name:'Whisper',group:'Sea',effects:['Wave']}]});
  assert.equal(block.byClass('spell-effect-choices').length,0);
  assert.match(panel(block,'magic').textContent,/Whorl.*Gust/);
  assert.doesNotMatch(block.textContent,/Wave/);
});

test('presentation preserves identical named rules in distinct action categories',()=>{
  const {views,helpers}=setup(),strike={name:'Strike',description:'Deal 2d6 damage.'};
  const source=entry(Object.fromEntries(['traits','actions','bonus_actions','reactions','legendary_actions','lair_actions'].map(key=>[key,[copy(strike)]])));
  const before=JSON.stringify(source),shown=views.presentation(source.details);
  for(const key of ['traits','actions','bonus_actions','reactions','legendary_actions','lair_actions'])assert.deepEqual(copy(shown[key]),[strike],key);
  assert.equal(views.statblock(source,helpers).byClass('monster-rule-name').filter(node=>node.textContent==='Strike').length,6);
  assert.equal(JSON.stringify(source),before);
});

test('presentation deduplicates complete records only within their own category',()=>{
  const {views}=setup(),strike={name:'Strike',description:'Deal 2d6 damage.',cost:1,block_dc:12,options:{range:5,targets:1}};
  const reordered={options:{targets:1,range:5},block_dc:12,cost:1,description:strike.description,name:strike.name};
  const actions=[strike,reordered,{...strike,cost:2},{...strike,block_dc:14},{...strike,options:{range:10,targets:1}}],source=entry({actions});
  const before=JSON.stringify(source),shown=views.presentation(source.details);
  assert.deepEqual(copy(shown.actions),[strike,actions[2],actions[3],actions[4]]);
  assert.equal(JSON.stringify(source),before);
});

test('Actions opens first when present and Traits is the next default',()=>{
  const {views,helpers}=setup();
  for(const [details,expected]of [[{traits:[{name:'Guard',description:'Protects its ground.'}],actions:[{name:'Claw',description:'Attack +4.'}]},'actions'],[{traits:[{name:'Guard',description:'Protects its ground.'}],spellcasting:{rules:'Cast Spark.'}},'traits'],[{spellcasting:{rules:'Cast Spark.'}},'magic']]){
    const block=views.statblock(entry(details),helpers),tabs=block.byClass('monster-tab');
    assert.equal(tabs.find(tab=>attr(tab,'aria-selected')==='true').textContent,expected[0].toUpperCase()+expected.slice(1));
    assert.equal(block.byClass('monster-tab-panel').filter(p=>!p.hidden).length,1);
  }
});

test('named rules omit terminal dots and action numbers are emphasized without changing text',()=>{
  const {views,helpers}=setup(),description='Attack +6; reach 5 ft.; DC 14. Deal 2d6 + 3 damage, once per 2 rounds. Roll d20.\n\n* Burst: 10-foot radius; 1d4 damage.';
  const source=entry({traits:[{name:'Keen Senses.',description:'See 60 ft.'}],actions:[{name:'Claw...',description,block_dc:'14'}],reactions:[{name:'Parry.',description:'Add +2 AC.'}]}),before=JSON.stringify(source),block=views.statblock(source,helpers);
  assert.deepEqual(block.byClass('monster-rule-name').map(n=>n.textContent),['Keen Senses','Claw','Parry']);
  assert.equal(panel(block,'traits').byClass('monster-action-number').length,0);
  const numbers=panel(block,'actions').byClass('monster-action-number');
  for(const number of ['+6','5','14','2d6 + 3','2','d20','10','1d4','+2'])assert.ok(numbers.some(n=>n.textContent===number),number);
  assert.ok(numbers.every(n=>n.tag==='strong'));assert.match(panel(block,'actions').textContent,/reach 5 ft\.; DC 14/);
  assert.equal(JSON.stringify(source),before);
});

test('empty equipment placeholders never create Items while real equipment remains',()=>{
  const {views,helpers}=setup();
  for(const equipment of ['None','None. Natural attacks and innate defenses are not worn equipment.','No equipment.','This monster has no items.','No manufactured equipment.',[{name:'Equipment',description:'This creature does not carry any items.'}]]){
    assert.equal(panel(views.statblock(entry({equipment}),helpers),'items'),undefined,JSON.stringify(equipment));
  }
  const block=views.statblock(entry({equipment:[{name:'Equipment',description:'None.'},{name:'Dagger',description:'1d4 piercing.'}]}),helpers);
  assert.match(panel(block,'items').textContent,/Dagger.*1d4 piercing/s);assert.doesNotMatch(panel(block,'items').textContent,/None/);
});

test('tabbed dossiers keep the shared core above populated category panels',()=>{
  const {views,helpers}=setup(),source=entry({traits:[{name:'Living steel',description:'Resists corrosion.'}],actions:[{name:'Claw',description:'Attack +4.'}],spellcasting:{rules:'Cast Spark.'},equipment:['Silver key'],notes:['A quiet guardian.']}),before=JSON.stringify(source);
  const block=views.statblock(source,helpers),core=block.byClass('monster-core')[0],body=block.byClass('monster-tabbed-body')[0];
  assert.ok(core,'shared core exists');assert.ok(body,'tabbed body exists');
  assert.ok(block.children.indexOf(core)<block.children.indexOf(body));
  assert.equal(core.byClass('monster-stat-header').length,1);assert.match(core.byClass('monster-stat-header')[0].textContent,/Steel wyrmling/);
  assert.equal(core.byClass('monster-stat-lead').length,1);assert.equal(core.byClass('monster-score-grid').length,1);assert.ok(body.className.split(' ').includes('monster-stat-body'));
  assert.deepEqual(body.byClass('monster-tab').map(tab=>tab.attributes['data-monster-tab']),['traits','actions','magic','items','lore']);
  assert.deepEqual(body.byClass('monster-tab-panel').map(panel=>panel.attributes['data-monster-tab']),['traits','actions','magic','items','lore']);
  assert.equal(JSON.stringify(source),before);
});

test('empty categories are omitted and the first available tab owns the visible panel',()=>{
  const {views,helpers}=setup();
  for(const [details,expected]of [[{actions:[{name:'Claw',description:'Attack +4.'}]},['actions']],[{spellcasting:{rules:'Cast Spark.'},notes:['A guardian.']},['magic','lore']],[{equipment:['Silver key']},['items']],[{},[]]]){
    const block=views.statblock(entry(details),helpers),tabs=block.byClass('monster-tab'),panels=block.byClass('monster-tab-panel');
    assert.deepEqual(tabs.map(tab=>attr(tab,'data-monster-tab')),expected);
    assert.deepEqual(panels.map(node=>attr(node,'data-monster-tab')),expected);
    tabs.forEach((tab,index)=>{assert.equal(attr(tab,'aria-selected'),String(index===0));assert.equal(String(attr(tab,'tabindex')??tab.tabIndex),index===0?'0':'-1');assert.equal(Boolean(panels[index].hidden),index!==0);});
  }
});

test('tab click and keyboard navigation preserve accessible IDs and independent dossier state',()=>{
  const {views,helpers,focused}=setup(),source=entry({traits:[{name:'Living steel',description:'Resists corrosion.'}],actions:[{name:'Claw',description:'Attack +4.'}],notes:['A guardian.']}),before=JSON.stringify(source),cards=[views.statblock(source,helpers),views.statblock(source,helpers)];
  const allIds=[];
  for(const card of cards){
    const list=card.byClass('monster-tab-list')[0],tabs=card.byClass('monster-tab'),panels=card.byClass('monster-tab-panel');
    assert.equal(attr(list,'role'),'tablist');assert.ok(attr(list,'aria-label'));
    tabs.forEach((tab,index)=>{
      assert.equal(tab.tag,'button');assert.equal(attr(tab,'type'),'button');assert.equal(attr(tab,'role'),'tab');assert.equal(attr(panels[index],'role'),'tabpanel');
      const tabId=attr(tab,'id'),panelId=attr(panels[index],'id');assert.ok(tabId);assert.ok(panelId);allIds.push(tabId,panelId);
      assert.equal(attr(tab,'aria-controls'),panelId);assert.equal(attr(panels[index],'aria-labelledby'),tabId);
    });
  }
  assert.equal(new Set(allIds).size,allIds.length,'IDs cannot collide across cards for the same creature');
  const [tabs,otherTabs]=cards.map(card=>card.byClass('monster-tab')),panels=cards[0].byClass('monster-tab-panel');
  const selected=index=>{tabs.forEach((tab,i)=>{assert.equal(attr(tab,'aria-selected'),String(i===index));assert.equal(String(attr(tab,'tabindex')??tab.tabIndex),i===index?'0':'-1');assert.equal(Boolean(panels[i].hidden),i!==index);});assert.deepEqual(otherTabs.map(tab=>attr(tab,'aria-selected')),['false','true','false']);};
  tabs[1].events.click();selected(1);
  const key=(index,value)=>{let prevented=false;tabs[index].events.keydown({key:value,preventDefault(){prevented=true;}});assert.equal(prevented,true,value+' prevents scrolling');};
  key(1,'ArrowRight');selected(2);assert.equal(focused(),tabs[2]);
  key(2,'ArrowRight');selected(0);assert.equal(focused(),tabs[0]);
  key(0,'ArrowLeft');selected(2);assert.equal(focused(),tabs[2]);
  key(2,'Home');selected(0);assert.equal(focused(),tabs[0]);
  key(0,'End');selected(2);assert.equal(focused(),tabs[2]);
  let prevented=false;tabs[2].events.keydown({key:'Escape',preventDefault(){prevented=true;}});assert.equal(prevented,false);selected(2);
  assert.match(panels[0].textContent,/Resists corrosion/);assert.match(panels[1].textContent,/Attack \+4/);assert.match(panels[2].textContent,/A guardian/);
  assert.equal(JSON.stringify(source),before);
});

test('core displays authored PB and plain scores with only authored proficient save bonuses',()=>{
  const {views,helpers}=setup(),source=entry({proficiency_bonus:'+2',saving_throws:'Dex +2, Wis +3',ability_score_status:'reconstructed'}),before=JSON.stringify(source),block=views.statblock(source,helpers),core=block.byClass('monster-core')[0];
  assert.ok(core);assert.match(core.byClass('monster-stat-lead')[0].textContent,/Proficiency Bonus \+2/);assert.equal(core.byClass('monster-score-status')[0].textContent,'Reconstructed scores');
  const values=core.byClass('monster-score').map(row=>[attr(row,'data-ability'),row.all('dd')[0].textContent]);
  assert.deepEqual(values,[['str','15'],['dex','10 / +2'],['con','16'],['int','12'],['wis','11 / +3'],['cha','13']]);
  assert.equal(block.byClass('monster-stat-secondary').some(node=>/Proficiency Bonus/.test(node.textContent)),false);
  assert.equal(JSON.stringify(source),before);
});

test('ordinary authored saves do not add a slash when they equal the ability modifier',()=>{
  const {views,helpers}=setup(),source=entry({saving_throws:'Strength +2, Dexterity +0, Constitution +3'}),before=JSON.stringify(source),block=views.statblock(source,helpers);
  const values=block.byClass('monster-score').map(row=>row.all('dd')[0].textContent);
  assert.deepEqual(values,['15','10','16','12','11','13']);
  assert.equal(panel(block,'traits'),undefined,'fully represented saves do not create an empty Traits tab');
  assert.equal(JSON.stringify(source),before);
});

test('legacy saves show listed bonuses and preserve unresolved formulas in Traits',()=>{
  const {views,helpers}=setup(),source=entry({saves:{wis:'+3',dex:'Dex modifier + PB; advantage against poison'}}),before=JSON.stringify(source),block=views.statblock(source,helpers);
  const value=key=>block.byClass('monster-score').find(row=>attr(row,'data-ability')===key).all('dd')[0].textContent;
  assert.equal(value('wis'),'11 / +3');assert.equal(value('dex'),'10');
  assert.match(panel(block,'traits').textContent,/Saving throw notes/);assert.match(panel(block,'traits').textContent,/Dex modifier \+ PB; advantage against poison/);
  assert.equal(JSON.stringify(source),before);
});

test('save formulas with numeric prefixes remain unresolved and preserve their complete rules',()=>{
  const {views,helpers}=setup();
  for(const formula of ['DEX +2 + PB','DEX +2d4']){
    const source=entry({saving_throws:formula}),before=JSON.stringify(source),block=views.statblock(source,helpers);
    const dex=block.byClass('monster-score').find(row=>attr(row,'data-ability')==='dex');
    assert.equal(dex.all('dd')[0].textContent,'10',formula+' is not a finalized saving throw bonus');
    assert.ok(panel(block,'traits').textContent.includes(formula),formula+' remains complete in Traits');
    assert.equal(JSON.stringify(source),before);
  }
});

test('unscored objects retain authored saving throws in Traits when their score grid is omitted',()=>{
  const {views,helpers}=setup(),source=entry({meta:'Object, unaligned',type:'Object',abilities:{},saving_throws:'DEX +2'}),before=JSON.stringify(source),block=views.statblock(source,helpers);
  assert.equal(block.byClass('monster-score-grid').length,0);
  assert.match(panel(block,'traits')?.textContent||'',/DEX \+2/);
  assert.equal(JSON.stringify(source),before);
});

test('parenthesized imported score annotations leave plain numbers in core and exact source text in Lore',()=>{
  const {views,helpers}=setup(),source=entry({abilities:{str:'15 (+2)',dex:'8 (-1)',con:'10 (+0)',int:'12',wis:'11',cha:'13'},saving_throws:'Strength +4'}),before=JSON.stringify(source),block=views.statblock(source,helpers);
  const values=block.byClass('monster-score').map(row=>row.all('dd')[0].textContent);
  assert.deepEqual(values,['15 / +4','8','10','12','11','13']);
  assert.doesNotMatch(block.byClass('monster-score-grid')[0].textContent,/[()]/);
  for(const text of ['15 (+2)','8 (-1)','10 (+0)'])assert.ok(panel(block,'lore').textContent.includes(text),text);
  assert.match(panel(block,'lore').textContent,/Printed ability annotations/);assert.equal(JSON.stringify(source),before);
});

test('sparse and unknown abilities remain truthful without fabricated numeric scores or saves',()=>{
  const {views,helpers}=setup(),source=entry({abilities:{str:'+4 modifier (score not recorded)',dex:'12 + 1d6',wis:'?',cha:'10'},proficiency_bonus:'+2'}),before=JSON.stringify(source),block=views.statblock(source,helpers),scores=block.byClass('monster-score');
  const value=key=>scores.find(row=>attr(row,'data-ability')===key).all('dd')[0].textContent;
  assert.match(value('str'),/—/);assert.match(value('str'),/\+4/);assert.doesNotMatch(value('str'),/18|19/);
  assert.match(value('dex'),/12 \+ 1d6/);assert.equal(value('con'),'—');assert.equal(value('int'),'—');assert.match(value('wis'),/[?—]/);assert.doesNotMatch(value('wis'),/\d/);assert.equal(value('cha'),'10');
  assert.doesNotMatch(scores.map(row=>row.all('dd')[0].textContent).join(' '),/\//);assert.equal(JSON.stringify(source),before);
});

test('supporting stats and properties stay in Traits while equipment and references retain separate panels',()=>{
  const {views,helpers}=setup(),source=entry({skills:'Perception +4',senses:'darkvision 60 ft.',languages:'Draconic',resistances:'cold',properties:'Corrosion proof: Ignores rust.',equipment:{carried:['Silver key'],armor:'Steel plates'},description:'A secret guardian.',notes:['Its maker is missing.'],source_ref:'Steel Dragons document',spell_references:[{name:'Spark',group:'Arcane cantrips',current_rule:{effect:'One small flame.'}}]}),before=JSON.stringify(source),block=views.statblock(source,helpers);
  for(const text of ['Perception +4','darkvision 60 ft.','Draconic','cold','Ignores rust.'])assert.ok(panel(block,'traits').textContent.includes(text),text);
  for(const text of ['Silver key','Steel plates'])assert.ok(panel(block,'items').textContent.includes(text),text);
  for(const text of ['A secret guardian.','Its maker is missing.','Steel Dragons document','One small flame.'])assert.ok(panel(block,'lore').textContent.includes(text),text);
  assert.doesNotMatch(panel(block,'traits').textContent,/Silver key|Its maker is missing/);
  assert.equal(panel(block,'lore').byClass('monster-stat-notes').length,1);assert.equal(JSON.stringify(source),before);
});

test('dossier puts complete annotated metrics in the core before category tabs',()=>{
  const {views,helpers}=setup(),source=entry({hp:'8d8 + 16 (52); optional 60',block:'3 pool / +4 check',speed:'30 ft., fly 60 ft. (hover)'}),before=JSON.stringify(source);
  const block=views.statblock(source,helpers),lead=block.byClass('monster-stat-lead')[0],body=block.byClass('monster-stat-body')[0];
  const core=block.byClass('monster-core')[0];assert.ok(core);
  assert.ok(core.children.includes(lead));
  assert.ok(block.children.indexOf(core)<block.children.indexOf(body));
  assert.equal(lead.byClass('monster-stat-metric').length,4);
  for(const key of ['ac','hp','block','speed'])assert.ok(lead.textContent.includes(source.details[key]));
  assert.equal(body.byClass('monster-stat-lead').length,0);
  assert.equal(block.byClass('monster-stat-challenge')[0].textContent,'CR 1/2');
  assert.equal(JSON.stringify(source),before);
});

test('all dossiers put complete traits in the Traits panel',()=>{
  const {views,helpers}=setup(),description='Resolve the complete hold and escape procedure. '.repeat(30);
  const source=entry({traits:[{name:'Claw Hold',description}],actions:[{name:'Claw',description:'Attack +4; 1d4 damage.'}]}),before=JSON.stringify(source);
  const block=views.statblock(source,helpers),traits=panel(block,'traits'),actions=panel(block,'actions');
  assert.equal(traits.byClass('monster-stat-traits').length,1);
  assert.equal(traits.byClass('monster-stat-traits')[0].byClass('monster-rule-description')[0].textContent,description.trim());
  assert.equal(actions.byClass('monster-stat-traits').length,0);assert.match(actions.textContent,/Claw/);
  assert.equal(traits.all('details').length,0);
  assert.equal(JSON.stringify(source),before);
});

test('casting and action length never change where traits are placed',()=>{
  const {views,helpers}=setup(),traits=[{name:'Aura',description:'A protective aura. '.repeat(30)}];
  for(const extra of [{spellcasting:{rules:'Complete casting rules and limitations. '.repeat(50)}},{actions:[{name:'Rays',description:'Resolve the complete ray and its escape procedure. '.repeat(50)}]}]){
    const block=views.statblock(entry({traits,...extra}),helpers);
    assert.equal(panel(block,'traits').byClass('monster-stat-traits').length,1);
    assert.equal(block.byClass('monster-core')[0].byClass('monster-stat-traits').length,0);
  }
});

test('caster dossiers expose casting rules innate lists and complete slot expressions in Magic',()=>{
  const {views,helpers}=setup(),source=entry({spellcasting:{level:'9',ability:'Intelligence',save_dc:'14',attack_bonus:'+6',rules:'Share slots; pay all current non-slot costs.',cantrips:['Spark'],spells:{3:['Fireball']},slots:{1:'4',3:'2 + 1 special'},innate:{at_will:['Enchant'],daily:['Ward']},focus_rule:'Keep a free hand.'}}),before=JSON.stringify(source);
  const block=views.statblock(source,helpers),magic=panel(block,'magic');
  assert.equal(block.byClass('monster-core')[0].byClass('monster-stat-spellcasting').length,0);
  const casting=magic.byClass('monster-stat-spellcasting')[0];assert.ok(casting);
  for(const text of ['Share slots; pay all current non-slot costs.','Intelligence','14','+6','9','Spark','Fireball','2 + 1 special','Enchant','Ward','Keep a free hand.'])assert.ok(casting.textContent.includes(text),text);
  assert.equal(JSON.stringify(source),before);
});

test('all action types share Actions in a fixed sequence regardless of content length',()=>{
  const {views,helpers}=setup(),fields=['actions','bonus_actions','reactions','legendary_actions','mythic_actions','lair_actions','regional_effects'],details={traits:[{name:'Living armor',description:'Reduce each hit by 2.'}],custom_rule:'Repeat a save at the end of the turn.'};
  for(const key of fields)details[key]=[{name:key,description:key+' complete rule.'}];
  details.spellcasting={rules:'Complete casting rules.'};
  for(const repeats of [1,30,300]){
    const source=entry({...details,traits:[{name:'Living armor',description:'Reduce each hit by 2. '.repeat(repeats)}]}),before=JSON.stringify(source),block=views.statblock(source,helpers),body=block.byClass('monster-stat-body')[0],actions=panel(block,'actions');
    const names=actions.byClass('monster-stat-section').map(section=>section.className.split(' ').find(name=>name.startsWith('monster-stat-')&&name!=='monster-stat-section'));
    assert.deepEqual(names,fields.map(key=>'monster-stat-'+key));
    assert.equal(block.byClass('monster-core')[0].byClass('monster-stat-section').length,0);
    for(const key of fields){assert.equal(actions.byClass('monster-stat-'+key).length,1);assert.ok(actions.textContent.includes(key+' complete rule.'));}
    assert.ok(panel(block,'traits').textContent.includes(details.custom_rule));assert.match(panel(block,'magic').textContent,/Complete casting rules/);
    assert.equal(body.all('details').length,0);
    assert.equal(JSON.stringify(source),before);
  }
});

test('named and nameless rules keep descriptions and extra fields together in their prose body',()=>{
  const {views,helpers}=setup(),source=entry({actions:[{name:'Long named rule',description:'Choose one:\n* First: preserve this option.\n* Second: preserve the other.',block_dc:'14'},{description:{effect:'Nameless effect.',range:'30 ft.'},cost:'one action'}]}),before=JSON.stringify(source);
  const rows=views.statblock(source,helpers).byClass('monster-named-rule');
  assert.equal(rows[0].children.length,2);
  const body=rows[0].byClass('monster-rule-body')[0];assert.ok(body);
  assert.equal(body.all('li').length,2);assert.ok(body.textContent.includes('14'));
  assert.equal(rows[1].byClass('monster-rule-name').length,0);
  assert.ok(rows[1].byClass('monster-rule-body')[0].textContent.includes('Nameless effect.'));
  assert.ok(rows[1].byClass('monster-rule-body')[0].textContent.includes('one action'));
  assert.equal(JSON.stringify(source),before);
});

test('every live monster shares the same core and complete ordered category panels',()=>{
  const {views,helpers}=setup('live'),entries=require('./helpers/catalog.cjs').live().find(section=>section.key==='monsters').entries;
  const order=['traits','actions','magic','items','lore'],actionFields=['actions','bonus_actions','reactions','legendary_actions','mythic_actions','lair_actions','regional_effects'];
  assert.ok(entries.length>0);
  for(const source of entries){
    const before=JSON.stringify(source),block=views.statblock(source,helpers),core=block.byClass('monster-core'),panels=block.byClass('monster-tab-panel');
    assert.equal(core.length,1,source.name);assert.equal(block.byClass('monster-tabbed-body').length,1,source.name);
    assert.equal(core[0].byClass('monster-stat-section').length,0,source.name+' core contains prose');
    const positions=panels.map(node=>order.indexOf(attr(node,'data-monster-tab')));
    assert.ok(positions.every(position=>position>=0),source.name+' unknown category');
    assert.deepEqual(positions,[...positions].sort((a,b)=>a-b),source.name+' section order');
    for(const key of ['traits','spellcasting',...actionFields])assert.equal(block.byClass('monster-stat-'+key).length,panel(block,key==='spellcasting'?'magic':key==='traits'?'traits':'actions')?.byClass('monster-stat-'+key).length||0,source.name+' '+key+' outside category');
    const actionOrder=panel(block,'actions')?.byClass('monster-stat-section').map(section=>actionFields.findIndex(key=>section.className.split(' ').includes('monster-stat-'+key))).filter(position=>position>=0)||[];
    assert.deepEqual(actionOrder,[...actionOrder].sort((a,b)=>a-b),source.name+' action section order');
    for(const key of ['legendary_action_rules','unstable_table'])if(source.details[key])assert.equal(panel(block,'actions')?.byClass('monster-additional-rule').some(node=>attr(node,'data-field')===key),true,source.name+' '+key+' action content');
    for(const row of block.byClass('monster-named-rule')){
      const bodies=row.children.filter(child=>child.className==='monster-rule-body');
      assert.equal(bodies.length,1,source.name+' rule body');
      assert.ok(row.children.every(child=>child===bodies[0]||child.className==='monster-rule-name'),source.name+' detached rule content');
    }
    assert.equal(JSON.stringify(source),before,source.name+' source changed');
  }
});

test('casting profiles retain differing printed values and standalone slot declarations',()=>{
  const {views,helpers}=setup();
  const block=views.statblock(entry({spell_attack:'+8',spell_save_dc:'18',casting_ability:'CHA +5',spellcasting:{ability:'Charisma',attack_bonus:'+7',save_dc:'17'}}),helpers);
  const casting=block.byClass('monster-stat-spellcasting')[0];
  for(const text of ['+8','18','CHA +5','Charisma','+7','17'])assert.ok(casting.textContent.includes(text),text);
  const slots=views.statblock(entry({spell_slots:{2:'1d4 slots'},metamagic:'Quicken twice per day.'}),helpers);
  assert.ok(slots.byClass('monster-stat-spellcasting')[0].textContent.includes('1d4 slots'));
  assert.ok(slots.byClass('monster-stat-spellcasting')[0].textContent.includes('Quicken twice per day.'));
});

test('casting profiles preserve distinct nested slot declarations without object coercion',()=>{
  const {views,helpers}=setup();
  const block=views.statblock(entry({spell_slots:{1:{uses:'1d4',recovery:'one week'},2:0},spellcasting:{slots:{3:'2 special slots'}}}),helpers);
  const text=block.byClass('monster-stat-spellcasting')[0].textContent;
  for(const value of ['1d4','one week','2 special slots'])assert.ok(text.includes(value),value);
  assert.doesNotMatch(text,/\[object Object\]/);
  const empty=views.statblock(entry({spell_slots:{2:'3 slots'},spellcasting:{slots:{}}}),helpers);
  assert.ok(empty.byClass('monster-stat-spellcasting')[0].textContent.includes('3 slots'));
});

test('prose casting profiles show known spell links and per-use rules without duplicate aliases',()=>{
  const {views,helpers}=setup();
  const source=entry({spellcasting:'Uses Intelligence; the current linked spells apply.',limited_spell_uses:'Ward is available twice each day.',spell_references:[{name:'Ward',group:'Arcane spells',source_spell:'Shield'},{name:'Ward',group:'Arcane spells',source_spell:'Mage armor'},{name:'Spark',group:'Arcane cantrips'}]});
  const block=views.statblock(source,helpers),casting=block.byClass('monster-stat-spellcasting')[0];
  assert.ok(casting.textContent.includes(source.details.limited_spell_uses));
  assert.deepEqual(casting.all('a').map(link=>link.textContent),['Ward','Spark']);
  assert.ok(!block.byClass('monster-stat-notes')[0].textContent.includes(source.details.limited_spell_uses));
});

test('ordinary rule bullets survive and explicit casting runs work without spell reference metadata',()=>{
  const {views,helpers}=setup();
  const plain=views.statblock(entry({additional_rules:'Conditions:\n* Repeat its save each turn.'}),helpers);
  assert.ok(plain.byClass('monster-stat-body')[0].textContent.includes('Repeat its save each turn.'));
  assert.equal(plain.byClass('monster-stat-spellcasting').length,0);
  const mixed=views.statblock(entry({additional_rules:'It can cast the following spells:\nAt will: Echo\n* Echo requires silence.\nConditions:\n* Repeat its save each turn.'}),helpers);
  const casting=mixed.byClass('monster-stat-spellcasting')[0];
  assert.ok(casting.textContent.includes('At will: Echo'));
  assert.ok(casting.textContent.includes('Echo requires silence.'));
  assert.ok(!casting.textContent.includes('Repeat its save each turn.'));
  assert.ok(mixed.byClass('monster-stat-body')[0].textContent.includes('Repeat its save each turn.'));
});

test('named ability options render as real bullets with separate shared rules',()=>{
  const {views,helpers}=setup();
  const description='Action; choose two different rays.\n\n* Freeze: DC 16 Dexterity save; 22 (5d8) cold damage.\n* Ice: DC 16 Constitution save or Snared.\n  Repeat the check before acting.\n\nThese save-only rays cannot be Blocked.';
  const source=entry({actions:[{name:'Eye Rays',description}]}),before=JSON.stringify(source);
  const row=views.statblock(source,helpers).byClass('monster-named-rule')[0];
  assert.equal(row.all('ul').length,1);
  assert.deepEqual(row.all('li').map(li=>li.textContent),[
    'Freeze: DC 16 Dexterity save; 22 (5d8) cold damage.',
    'Ice: DC 16 Constitution save or Snared. Repeat the check before acting.'
  ]);
  assert.deepEqual(row.all('li').map(li=>li.all('strong')[0].textContent),['Freeze: ','Ice: ']);
  assert.equal(row.all('p').at(-1).textContent,'These save-only rays cannot be Blocked.');
  assert.equal(JSON.stringify(source),before);
});

test('ability lists retain spell links and literal markup without interpreting inline prose as a list',()=>{
  const {views,helpers}=setup();
  const description='Use Shield first.\n\n- <script>Choice</script>: Cast Shield.\n• Other: Keep <img src=x onerror=alert(1)> literal.\n* Unweave: Use Dispel\n  magic against one effect.\n\nThen use Shield normally.';
  const block=views.statblock(entry({actions:[{name:'Options',description},{name:'Plain',description:'On 1–3, take 2 damage; otherwise move - 5 ft.'}],spell_references:[{name:'Shield',group:'Arcane spells'},{name:'Dispel magic',group:'Arcane spells'}]}),helpers);
  const [options,plain]=block.byClass('monster-named-rule');
  assert.equal(options.all('li').length,3);
  assert.equal(options.byClass('monster-spell-link').length,4);
  assert.equal(options.all('li')[2].byClass('monster-spell-link')[0].textContent,'Dispel magic');
  assert.equal(options.all('script').length,0);
  assert.equal(options.all('img').length,0);
  assert.match(options.all('li')[0].textContent,/<script>Choice<\/script>:/);
  assert.equal(plain.all('ul').length,0);
  assert.equal(plain.byClass('monster-rule-description')[0].tag,'span');
});

test('addition groups use explicit membership newest first and preserve the selected row order',()=>{
  const {views}=setup(),section={key:'monsters'},row=(name,batch,extra={})=>({section,entry:{...entry({source_addition_batch:batch,...extra}),name}});
  const old={id:'old',label:'Earlier creature conversions',order:'1'},latest={id:'latest',label:'Elven creatures & other monsters',order:2};
  const rows=[row('Unmarked',null,{original_5e:{date:'2099-01-01'}}),row('Old',old),row('Latest B',latest),row('Latest A',latest),row('Invalid',{id:'bad',label:'Broken',order:'nope'})],before=JSON.stringify(rows);
  const groups=views.additionGroups(rows);
  assert.deepEqual(copy(groups.map(group=>[group.title,group.count,group.rows.map(row=>row.entry.name)])),[
    ['Elven creatures & other monsters',2,['Latest B','Latest A']],['Earlier creature conversions',1,['Old']],['Earlier additions',2,['Unmarked','Invalid']]
  ]);
  assert.equal(JSON.stringify(rows),before);
  assert.deepEqual(copy(views.additionGroups(rows.filter(row=>row.entry.name==='Latest A')).map(group=>[group.title,group.count])),[['Elven creatures & other monsters',1]]);
  assert.deepEqual(copy(views.additionGroups([])),[]);
  assert.equal(views.isFamilyOverview({newest:'1'}),false);
});

test('addition headings render labels as text and retain lazy canonical creature tools',()=>{
  const {views,helpers}=setup(),creature=entry({source_addition_batch:{id:'private-id',label:'<b>New creatures</b>',order:3}}),before=JSON.stringify(creature);
  const list=views.additionList([{section:{key:'monsters'},entry:creature}],helpers);
  assert.equal(list.all('h2')[0].textContent,'<b>New creatures</b>');assert.equal(list.all('b').length,0);
  assert.match(list.byClass('monster-batch-count')[0].textContent,/1 creature/);
  assert.doesNotMatch(list.textContent,/private-id|order/);
  const disclosure=list.byClass('monster-disclosure')[0];assert.equal(list.byClass('stat-block').length,0);disclosure.toggle(true);
  assert.equal(list.byClass('stat-block').length,1);assert.match(list.all('a')[0].href,/entry=Steel\+wyrmling/);
  assert.equal(JSON.stringify(creature),before);
});

test('batches with equal order stay separate in a deterministic label order',()=>{
  const {views}=setup(),row=(id,label)=>({section:{key:'monsters'},entry:entry({source_addition_batch:{id,label,order:2}})});
  assert.deepEqual(copy(views.additionGroups([row('b','Birch creatures'),row('a','Ash creatures')]).map(group=>group.title)),['Ash creatures','Birch creatures']);
});

test('metadata normalizes sizes, hybrid types, fractions and structured edits without changing source',()=>{
  const{views}=setup(),source=entry({meta:'small humanoid fiend elemental',cr:'1 / 4'}),before=JSON.stringify(source),meta=views.metadata(source);
  assert.deepEqual(copy(meta.types),['elemental','fiend','humanoid']);assert.equal(meta.size,'Small');assert.equal(meta.challenge,.25);assert.equal(meta.summary,source.details.meta);
  const edited=views.metadata(entry({meta:'Medium humanoid, neutral',size:'Large',type:'Dragon',alignment:'lawful good'}));assert.equal(edited.summary,'Large Dragon, lawful good');assert.deepEqual(copy(edited.types),['dragon']);
  assert.equal(views.metadata(entry({meta:'Large beast, chaotic evil',alignment:'lawful good'})).summary,'Large beast, lawful good');
  assert.equal(views.metadata(entry({meta:'lage elemental, eldritch'})).size,'Large');assert.equal(JSON.stringify(source),before);
});

test('type and challenge filters intersect, include exact zero and fractions, and never invent unknown ratings',()=>{
  const{views}=setup(),beast=entry({meta:'Large Beast',cr:'0'}),unknown=entry({meta:'Humanoid',cr:''}),hybrid=entry({meta:'Humanoid/Beast',cr:'1/4'});
  assert.equal(views.matches(beast,{type:'beast',cr:'0'}),true);assert.equal(views.matches(beast,{type:'dragon',cr:'0'}),false);
  assert.equal(views.matches(hybrid,{type:'humanoid',cr:'0-1'}),true);assert.equal(views.matches(hybrid,{type:'beast',crMin:'1/8',crMax:'1/2'}),true);assert.equal(views.matches(hybrid,{cr:'1+'}),false);
  assert.equal(views.matches(unknown,{cr:'unknown'}),true);assert.equal(views.matches(unknown,{cr:'0-5'}),false);assert.equal(views.matches(hybrid,{cr:'unknown'}),false);
  assert.equal(views.challenge('⅛'),.125);assert.equal(views.challenge('¼'),.25);assert.equal(views.challenge('½'),.5);assert.equal(views.challenge('?'),null);assert.equal(views.challenge('4 (1,100 XP)'),4);assert.equal(views.challenge('1/0'),null);
  assert.deepEqual(copy(views.metadata(entry({type:'Object'})).types),['object']);
});

test('prepared metadata preserves filters and collapsed summaries without reparsing duplicate labels or IDs',()=>{
  const {views,helpers}=setup(),section={key:'monsters'};
  const creatures=[entry({id:'shared',meta:'Small humanoid beast',cr:'1/4',encounter_theme:['Woodlands','Night encounters']}),entry({id:'shared',meta:'Large dragon, lawful good',cr:'7',encounter_theme:'Woodlands'})];
  const filters=[{}, {type:'beast'}, {type:'humanoid',cr:'0-1'}, {type:'dragon',cr:'6-10'}, {crMin:'1/2'}, {crMax:0}, {cr:'unknown'}, {family:'Steel dragons',theme:'Night encounters'}];
  const expected=creatures.map(creature=>filters.map(filter=>views.matches(creature,filter)));
  const rows=creatures.map(creature=>({section,entry:creature}));
  const summaries=views.expandableList(rows,helpers).children.map(item=>item.children[0].textContent);
  const prepared=new Map(creatures.map(creature=>[creature,views.metadata(creature)]));
  for(const creature of creatures)Object.defineProperty(creature.details,'meta',{get(){throw new Error('Provided metadata must avoid reparsing.');}});
  assert.deepEqual(creatures.map(creature=>filters.map(filter=>views.matches(creature,filter,prepared.get(creature)))),expected);
  const supplied=[];
  const list=views.expandableList(rows,{...helpers,metadata(creature){supplied.push(creature);return prepared.get(creature);}});
  assert.deepEqual(supplied,creatures);assert.deepEqual(list.children.map(item=>item.children[0].textContent),summaries);
  assert.match(summaries[0],/CR 1\/4/);assert.match(summaries[1],/CR 7/);assert.match(summaries[1],/Large Dragon/);
});

test('completed spell creatures show one combat profile and keep printed history in closed source notes',()=>{
  const {views,helpers}=setup(),section=require('./helpers/catalog.cjs')().find(section=>section.key==='monsters');
  const names=['Animated item','Bound wraith','Dark spirit','Greater elemental','Lesser skeleton','Minor wisp','Necrofungus undead','Poisoned spiderling','Servant wisp','Shadow apparition','Siege golem'];
  for(const name of names){
    const creature=section.entries.find(item=>item.name===name);assert.ok(creature,name);
    const list=views.expandableList([{section,entry:creature}],helpers),meta=views.metadata(creature);
    assert.ok(meta.size,name);assert.notEqual(meta.type,'Unknown',name);assert.notEqual(meta.challenge,null,name);
    assert.equal(list.byClass('monster-list-cr')[0].textContent,'CR '+creature.details.cr,name);
    assert.ok(!list.byClass('monster-list-type')[0].textContent.includes('Unknown'),name);
    list.children[0].toggle(true);
    assert.equal(list.byClass('monster-score').length,6,name);
    const normalize=text=>text.replace(/\s+/g,'');
    const printed=normalize(creature.details.source_original.statistics);
    assert.ok(!normalize(rulesText(list)).includes(printed),name+' must not repeat the archived statblock in combat');
    const history=list.byClass('monster-source-notes')[0];assert.ok(history,name);assert.equal(history.open,false,name);
    assert.ok(normalize(history.textContent).includes(printed),name+' must retain its exact printed history');
  }
});

test('older summon variants expose only live differences and fold their whole printed profiles into source history',()=>{
  const {views,helpers}=setup(),section=require('./helpers/catalog.cjs')().find(section=>section.key==='monsters');
  const creators={'Mud Servant':'Mud servant','animated golem':'Animate arcane golem','summoned arcane elemental':'Summon elemental','cosmic trigon':'Summon cosmic trigon','Resilient Plant':'Bloomguard','raised undead':'Create undead','undead warrior':'Create undead warrior','shambling undead':'Raise zombies','skeleton servant':'Skeletal servant'};
  const normalize=text=>text.replace(/\s+/g,'');
  for(const [name,spell] of Object.entries(creators)){
    const creature=section.entries.find(item=>item.name===name);assert.ok(creature,name);
    assert.ok(!creature.details.traits.some(trait=>trait.name.startsWith('Statistics when created by ')),name+' repeats the entire sheet');
    const list=views.expandableList([{section,entry:creature}],helpers);list.children[0].toggle(true);
    const printed=normalize(creature.details.source_spell_profiles[spell].description);
    assert.ok(!normalize(rulesText(list)).includes(printed),name+' duplicates its printed history in combat');
    const history=list.byClass('monster-source-notes')[0];assert.ok(history,name);assert.equal(history.open,false,name);
    assert.ok(normalize(history.textContent).includes(printed),name+' loses its exact source profile');
  }
});

test('ability presentation calculates numeric scores and keeps modifier-only and variable sources truthful',()=>{
  const{views}=setup();assert.equal(views.ability(entry(),'str').text,'15 (+2)');assert.equal(views.ability(entry(),'dex').text,'10 (+0)');
  assert.equal(views.ability(entry({abilities:{str:'+4 modifier (score not recorded)'}}),'str').text,'— (+4)');
  assert.equal(views.ability(entry({abilities:{str:'12 + 1d6'}}),'str').text,'12 + 1d6 (varies)');assert.equal(views.ability(entry({abilities:{}}),'str').text,'—');
});

test('statblock renders six abilities, compact named traits, defenses, every extra mechanic, and collapsed source context',()=>{
  const{views,helpers}=setup(),source=entry({traits:[{name:'Keen Senses',description:'Advantage on Perception.'}],actions:[{name:'Bite',description:'Attack +4; 1d8 piercing.',block_dc:'12'}],immunities:'poison, disease',resistances:'cold',multiattack:'Two bites.',additional_rules:{maneuver:'Push 5 ft.'},block_rules:'Spend one Block.',description:'A secret dragon.',notes:['Campaign detail'],original_5e:{ac:17},source_ref:'Steel Dragons document',ability_score_status:'reconstructed',source_ability_scores:{note:'Preserved original modifiers'}}),before=JSON.stringify(source),block=views.statblock(source,helpers);
  assert.equal(block.className,'stat-block monster-parchment');assert.equal(block.byClass('monster-score').length,6);assert.equal(block.all('em')[0].textContent,'Keen Senses');
  const combat=rulesText(block);assert.match(combat,/Immunities poison, disease/);assert.match(combat,/Resistances cold/);assert.match(combat,/Two bites/);assert.match(combat,/Push 5 ft/);assert.match(combat,/Block dc 12/);
  assert.doesNotMatch(combat,/A secret dragon|Spend one Block|Preserved original modifiers/);assert.equal(block.byClass('monster-core')[0].byClass('monster-score-status')[0].textContent,'Reconstructed scores');const notes=panel(block,'lore').byClass('monster-stat-notes')[0];assert.match(notes.textContent,/A secret dragon/);assert.match(notes.textContent,/Spend one Block/);assert.match(notes.textContent,/Preserved original modifiers/);assert.equal(notes.children.every(child=>child.tag==='details'&&!child.open),true);
  assert.equal(JSON.stringify(source),before);
});

test('spell references preserve reader routes and nested current rules without flattening them into combat text',()=>{
  const{views,helpers}=setup(),block=views.statblock(entry({spell_references:[{name:'Dragon spark',group:'Arcane spells',source_spell:'Fire bolt',current_rule:{cost:'1 mana',effect:'Current spell effect.'}}]}),helpers);
  const link=block.all('a')[0],params=new URLSearchParams(link.href.slice(1));assert.equal(params.get('entry'),'Dragon spark');assert.equal(params.get('group'),'Arcane spells');assert.match(block.textContent,/Current spell effect/);assert.match(block.textContent,/replaces Fire bolt/);
  assert.doesNotMatch(rulesText(block),/Current spell effect/);assert.match(panel(block,'lore').textContent,/Current spell effect/);
});

test('monster directories render lazy independent disclosures with safe summaries, routes, and editing tools',()=>{
  const{views,helpers}=setup(),rendered=[];helpers.renderDetails=(entry,body)=>{rendered.push(entry.name);body.append(helpers.el('p','',entry.name+' mechanics'));};helpers.editor=(section,entry)=>helpers.el('button','', 'Edit '+entry.name);
  const rows=[{section:{key:'monsters'},entry:entry()},{section:{key:'monsters'},entry:{...entry({cr:'4',meta:'Large beast'}),name:'Boar'}}],before=JSON.stringify(rows),list=views.expandableList(rows,helpers);
  assert.equal(rendered.length,0);assert.equal(list.children[0].children[0].tag,'summary');assert.equal(list.children[0].children[0].all('a').length,0);assert.match(list.children[0].children[0].textContent,/CR 1\/2/);
  list.children[0].toggle(true);list.children[1].toggle(true);assert.deepEqual(rendered,['Steel wyrmling','Boar']);assert.equal(list.children[0].open,true);assert.equal(list.children[1].open,true);list.children[0].toggle(false);list.children[0].toggle(true);assert.equal(rendered.length,2);
  const route=new URLSearchParams(list.children[0].all('a')[0].href.slice(1));assert.equal(route.get('entry'),'Steel wyrmling');assert.equal(list.children[0].all('button')[0].textContent,'Edit Steel wyrmling');
  const redrawn=views.expandableList(rows,helpers);assert.equal(redrawn.children.every(item=>item.open),true);assert.equal(rendered.length,4);assert.equal(JSON.stringify(rows),before);
});

test('monster names and literal mechanics remain text, including markup-looking source strings',()=>{
  const{views,helpers}=setup(),source={...entry({actions:[{name:'<Slash>',description:'<script>literal attack</script>'}]}),name:'<Dragon & kin>'},block=views.statblock(source,helpers);
  assert.match(block.textContent,/<Dragon & kin>/);assert.match(block.textContent,/<script>literal attack<\/script>/);assert.equal(block.all('script').length,0);
});

test('archived recovered profiles render complete combat blocks with source aliases kept in collapsed notes',()=>{
  const {views,helpers}=setup(),catalog=require('./helpers/catalog.cjs')();
  const references=new Set(JSON.parse(fs.readFileSync(path.join(require('./helpers/compiled-assets.cjs').fixture().sourceRoot,'reference/monsters/provenance.json'),'utf8')).entries.filter(entry=>entry.source_recovery).map(entry=>entry.reference));
  const entries=catalog.find(section=>section.key==='monsters').entries.filter(entry=>references.has(entry.monsterSource?.reference));
  assert.ok(references.size>0);assert.equal(entries.length,references.size);
  assert.deepEqual(entries.map(entry=>entry.monsterSource.reference).sort(),[...references].sort());
  const servant=entries.find(entry=>entry.name==='Mud Servant');
  assert.equal(servant.source,'monsters/constructs.yaml');
  const creator=catalog.find(section=>section.key==='spells').entries.find(entry=>entry.name==='Mud servant');
  assert.ok(creator.details.summons.some(link=>link.entryId===servant.entryId));
  for(const source of entries){
    assert.ok(source.details.source_recovery,source.name);
    const block=views.statblock(source,helpers),body=rulesText(block),notes=panel(block,'lore').byClass('monster-stat-notes')[0];
    assert.equal(block.byClass('monster-score').length,6,source.name);
    assert.match(body,/Block DC/,source.name);
    assert.match(notes.textContent,/Recovered search extract/,source.name);
    assert.equal(notes.children.every(child=>child.tag==='details'&&!child.open),true,source.name);
    assert.doesNotMatch(body,/Source recovery|Source completion|not a verbatim transcript/,source.name);
    if(source.name==='Elven Hexblade Initiate'){
      assert.doesNotMatch(body,/Hecat/);
      assert.match(notes.textContent,/Hecat/);
    }
  }
});

test('encounter objects omit inapplicable abilities while creatures and scored objects retain them',()=>{
  const{views,helpers}=setup();
  const portal=entry({meta:'Object, unaligned',type:'Object',abilities:{}});
  assert.equal(views.statblock(portal,helpers).byClass('monster-score-grid').length,0);
  assert.equal(views.statblock(entry({abilities:{}}),helpers).byClass('monster-score-grid').length,1);
  assert.equal(views.statblock(entry({type:'Object'}),helpers).byClass('monster-score-grid').length,1);
});

test('import cleanup unifies properties, removes duplicated summary and moves lore out of combat',()=>{
  const {views,helpers}=setup(),source=entry({properties:'Corpse eater: Restore 2d8 HP.|Chitinous: Reduce damage by 2d8.',additional_rules:'Senses darkvision 60 ft.\nLanguages Common\nChallenge 4 (1,100 XP)',height:'6 feet',weight:'500 pounds'}),before=JSON.stringify(source),block=views.statblock(source,helpers),traits=panel(block,'traits');
  assert.equal(traits.byClass('monster-stat-traits').length,1);assert.match(traits.textContent,/Monster PropertiesCorpse eater/);assert.match(traits.textContent,/Chitinous/);assert.doesNotMatch(traits.textContent,/Additional rules|500 pounds|6 feet|\|/);assert.match(panel(block,'lore').byClass('monster-stat-notes')[0].textContent,/500 pounds/);assert.equal(JSON.stringify(source),before);
});

test('multiattack is an action and imported spell replacements become linked compact use pools',()=>{
 const {views,helpers}=setup(),block=views.statblock(entry({multiattack:'The source permits repeated physical attacks: Claw (2x).',actions:[{name:'Claw (2x)',description:'Make two claw attacks as one Attack action, each +4 to hit.'},{name:'Burning Hands (4x)',description:'Spell: Cone of fire (Arcane spells).\n\nEnormous repeated spell text.'}],traits:[{name:'Control Flames',description:'Spell: minor pyromancy (Arcane cantrips).\n\nRepeated pyromancy.'},{name:'Fire Bolt',description:'Spell: minor pyromancy (Arcane cantrips).\n\nRepeated pyromancy.'}],spell_references:[{source_spell:'Burning Hands',name:'Cone of fire',group:'Arcane spells',level:'1'},{name:'minor pyromancy',group:'Arcane cantrips',level:'0'}]}),helpers),magic=panel(block,'magic');
 assert.match(panel(block,'actions').byClass('monster-stat-actions')[0].textContent,/ActionsMultiattack/);assert.doesNotMatch(rulesText(block),/Enormous|Repeated pyromancy|Claw \(2x\)/);assert.match(magic.textContent,/4 uses/);assert.equal(magic.all('a').filter(node=>node.textContent==='minor pyromancy').length,1);assert.match(magic.all('a').find(node=>node.textContent==='Cone of fire').href,/section=spells/);
});

test('golem infusion selections cap at four, calculate costs and bonuses, and never alter source stats',()=>{
 const {views,helpers}=setup(),options=[
  {name:'Lanthara Crystal',cost_gp:400,effect:'Armor Class +2.',effects:{ac:2}},
  {name:'Holmara Rock',cost_gp:400,effect:'Melee attack and damage +2.',effects:{meleeAttack:2,meleeBlockDC:2,meleeDamage:2}},
  {name:'Euralite Gem',cost_gp:150,effect:'Bright light.'},
  {name:'Samarkium Ore',cost_gp:250,effect:'Poison cloud.'},
  {name:'Erbion Essence',cost_gp:450,effect:'Touch healing.'}
 ],source=entry({ac:'16 (natural armor)',material_options:options,material_configuration:{maxChoices:4,minimumCostGp:1000,surcharges:[{count:3,gp:400},{count:4,gp:2000}]},material_rules:'Up to four different materials.'}),before=JSON.stringify(source),block=views.statblock(source,helpers),section=block.byClass('monster-material-infusions')[0],inputs=section.all('input'),summary=()=>section.byClass('monster-infusion-configuration')[0].textContent;
 assert.equal(inputs.length,5);assert.match(summary(),/Base creature.*1,000 gp/);assert.doesNotMatch(summary(),/Poison cloud|Touch healing/);
 const links=section.all('a');assert.deepEqual(links.map(link=>link.textContent),['Erbion Essence','Euralite Gem','Holmara Rock','Lanthara Crystal','Samarkium Ore']);const route=new URLSearchParams(links.find(link=>link.textContent==='Lanthara Crystal').href.slice(1));assert.equal(route.get('section'),'rules');assert.equal(route.get('entry'),'Lanthara Crystal');assert.equal(route.get('group'),'Tarta Homebrewery - Materials');
 const sourceInputs=options.map(option=>inputs.find(input=>attr(input,'aria-label')==='Add '+option.name+' infusion'));
 const change=(index,checked)=>{sourceInputs[index].checked=checked;sourceInputs[index].events.change();};
 change(0,true);assert.match(summary(),/Configured Armor Class 18/);assert.doesNotMatch(summary(),/Melee attack and damage \+2/);
 change(1,true);assert.match(summary(),/melee attack rolls, Block DCs and damage \+2/);assert.match(summary(),/Creation materials: 1,000 gp/);
 change(2,true);assert.match(summary(),/Creation materials: 1,400 gp/);
 change(3,true);assert.match(summary(),/Creation materials: 3,600 gp/);assert.equal(sourceInputs[4].disabled,true);
 change(4,true);assert.equal(sourceInputs[4].checked,false);assert.doesNotMatch(summary(),/Touch healing/);
 change(0,false);assert.equal(sourceInputs[4].disabled,false);assert.match(summary(),/Armor Class unchanged/);change(4,true);assert.match(summary(),/Touch healing/);assert.match(summary(),/Creation materials: 3,650 gp/);
 assert.equal(JSON.stringify(source),before);assert.match(block.byClass('monster-stat-lead')[0].textContent,/Armor Class 16/);assert.equal(block.byClass('monster-additional-rule').length,0);
});

test('creature upgrade menus sort names while retaining source priority for saved conflicts',()=>{
 const {views,helpers}=setup(),source=entry({material_configuration:{kind:'upgrades'},material_selection:['z','a','two','ten'],material_options:[
  {id:'z',name:'Z form',exclusive_group:'form',effect:'Original selected form.',effects:{ac:2}},
  {id:'a',name:'A form',exclusive_group:'form',effect:'Conflicting form.',effects:{ac:5}},
  {id:'ten',name:'Echo 10',effect:'Tenth complete rule.'},
  {id:'two',name:'echo 2',effect:'Second complete rule.'}
 ]}),before=JSON.stringify(source),block=views.statblock(source,helpers),section=block.byClass('monster-material-infusions')[0];
 const inputs=section.all('input');
 assert.deepEqual(inputs.map(input=>attr(input,'aria-label')),['Add A form upgrade','Add echo 2 upgrade','Add Echo 10 upgrade','Add Z form upgrade']);
 assert.equal(inputs.find(input=>attr(input,'aria-label')==='Add Z form upgrade').checked,true);
 assert.equal(inputs.find(input=>attr(input,'aria-label')==='Add A form upgrade').checked,false);
 assert.deepEqual(section.byClass('monster-infusion-active')[0].all('strong').map(node=>node.textContent),['echo 2: ','Echo 10: ','Z form: ']);
 assert.equal(JSON.stringify(source),before);
});

test('summon creator links lead to the controlling spell or feature without implying self spellcasting',()=>{
 const {views,helpers}=setup(),block=views.statblock(entry({summoned_by:[{name:'Summon elemental',section:'spells',group:'Arcane spells'},{name:'Tarta creature options',section:'rules',group:'Tarta Homebrewery - Creature options'}]}),helpers),creation=block.byClass('monster-creation-links')[0];
 assert.equal(creation.tag,'details');assert.equal(creation.open,false);assert.equal(creation.all('a').length,2);const routes=creation.all('a').map(link=>new URLSearchParams(link.href.slice(1)));assert.equal(routes[0].get('section'),'spells');assert.equal(routes[1].get('section'),'rules');assert.equal(block.byClass('monster-stat-spellcasting').length,0);assert.equal(block.byClass('monster-additional-rule').length,0);
});

test('family overview separates orcs gnolls and goblins regardless of their encounter theme or old collection',()=>{
 const {views,helpers}=setup(),records=[
  {...entry({encounter_theme:'Warbands'}),name:'Orc warrior',group:'Old campaign',source:'monsters/orcs.yaml'},
  {...entry({encounter_theme:'Caverns'}),name:'Orc shaman',source:'monsters/orcs.yaml'},
  {...entry({encounter_theme:'Warbands'}),name:'Gnoll hunter',source:'monsters/gnolls.yaml'},
  {...entry({encounter_theme:'Warbands'}),name:'Goblin guard',source:'monsters/goblins.yaml'},
  {...entry({encounter_theme:'Caverns'}),name:'Spell familiar',source:'spells/familiars.yaml'}
 ],before=JSON.stringify(records);
 assert.deepEqual(copy(views.familiesFor(records).map(g=>[g.title,g.count])),[['Gnolls',1],['Goblins',1],['Orcs',2],['Spell summons',1]]);
 const cards=views.familyDirectory(records,helpers),orcs=cards.children.find(c=>c.textContent.startsWith('Orcs'));
 assert.match(orcs.textContent,/Orcs2 monsters/);
 const route=new URLSearchParams(orcs.href.slice(1));assert.equal(route.get('family'),'Orcs');assert.equal(route.get('view'),'list');assert.equal(route.has('theme'),false);
 assert.equal(views.matches(records[0],{family:'Orcs',theme:'Warbands'}),true);
 assert.equal(views.matches(records[1],{family:'Orcs',theme:'Warbands'}),false);
 assert.equal(views.matches(records[2],{family:'Orcs'}),false);
 assert.equal(views.family({...entry(),source:'monsters/clockwork-companions.yaml'}),'Clockwork companions');
 assert.equal(views.family({...entry(),source:'monsters/unregistered-family.yaml'}),'Unregistered family');
 assert.equal(JSON.stringify(records),before);
});

test('theme filters intersect type and CR while overview remains separate from explicit lists and pages',()=>{
 const {views}=setup(),source=entry({encounter_theme:'Seas & coasts',type:'beast',cr:'4'});
 assert.equal(views.matches(source,{theme:'seas & coasts',type:'beast',cr:'2-5'}),true);
 assert.equal(views.matches(source,{theme:'Frozen wastes'}),false);assert.equal(views.matches(source,{theme:'Seas & coasts',type:'dragon'}),false);assert.equal(views.matches(source,{theme:'Seas & coasts',cr:'6+'}),false);
 assert.equal(views.isFamilyOverview({}),true);assert.equal(views.isFamilyOverview({view:'families'}),true);
 for(const params of [{family:'Orcs'},{theme:'Seas & coasts'},{filter:'wolf'},{cr:'2-5'},{type:'undead'},{group:'Legacy source'},{browse:'all'},{view:'pages'},{view:'list'},{sort:'name'}])assert.equal(views.isFamilyOverview(params),false,JSON.stringify(params));
 const block=views.statblock(source,setup().helpers);assert.doesNotMatch(block.byClass('monster-stat-body')[0].textContent,/Encounter theme|Seas & coasts/);
});

test('multi-theme monsters match either label and count once on each theme',()=>{
 const {views}=setup(),shared=entry({encounter_theme:['Seas & coasts','Night encounters','  SEAS  & coasts  ','\uFEFFSeas & coasts']}),single={...entry({encounter_theme:'Night encounters'}),name:'Night shark'},before=JSON.stringify(shared);
 assert.deepEqual(copy(views.themes(shared)),['Seas & coasts','Night encounters']);
 assert.equal(views.theme(shared),'Seas & coasts · Night encounters');
 assert.equal(views.matches(shared,{theme:'night encounters',type:'dragon',cr:'0-1'}),true);
 assert.equal(views.matches(shared,{theme:'Seas & coasts'}),true);
 assert.equal(views.matches(shared,{theme:'Seas & coasts,Night encounters'}),false);
 assert.deepEqual(copy(views.themesFor([shared,single]).map(group=>[group.title,group.count])),[['Night encounters',2],['Seas & coasts',1]]);
 assert.deepEqual(copy(views.themes(entry())),['Other encounters']);
 assert.deepEqual(copy(views.themes(entry({encounter_theme:[null,4,{}]}))),['Other encounters']);
 assert.equal(JSON.stringify(shared),before);
});

test('every live monster appears once on each authored encounter theme or the unthemed fallback',()=>{
 const {views}=setup('live'),entries=require('./helpers/catalog.cjs').live().find(section=>section.key==='monsters').entries,groups=views.themesFor(entries);
 const authoredThemes=item=>Object.hasOwn(item.details,'encounter_theme')?[].concat(item.details.encounter_theme):['Other encounters'];
 const themeKey=label=>label.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 assert.equal(new Set(groups.flatMap(group=>group.entries)).size,entries.length);
 for(const item of entries){const labels=authoredThemes(item);assert.deepEqual(copy(groups.filter(group=>group.entries.includes(item)).map(group=>themeKey(group.title)).sort()),labels.map(themeKey).sort(),item.name);}
 assert.equal(groups.reduce((total,group)=>total+group.count,0),entries.reduce((total,item)=>total+authoredThemes(item).length,0));
});

test('all mixed-system profiles render six scores and keep system facts in closed source notes',()=>{
 const {views,helpers}=setup(),catalog=require('./helpers/catalog.cjs')();
 const names=new Set(JSON.parse(fs.readFileSync(path.join(require('./helpers/compiled-assets.cjs').fixture().sourceRoot,'reference/monsters/source/cross-system-index.json'),'utf8')).records.map(r=>r.name));
 const entries=catalog.find(s=>s.key==='monsters').entries.filter(e=>names.has(e.name));assert.equal(entries.length,87);
 for(const entry of entries){
   const block=views.statblock(entry,helpers),notes=block.byClass('monster-source-notes');
   assert.equal(block.byClass('monster-score').length,6,entry.name);
   assert.equal(notes.length,1,entry.name);assert.equal(notes[0].open,false,entry.name);
   assert(notes[0].textContent.includes(entry.details.source_system),entry.name);
   assert.equal(block.byClass('monster-additional-rule').some(n=>/Source system|Source conversion|Original 5e/.test(n.textContent)),false,entry.name);
 }
});
