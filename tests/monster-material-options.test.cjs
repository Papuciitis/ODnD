'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..'),plain=value=>JSON.parse(JSON.stringify(value));
function setup(){
  class Node{
    constructor(tag){this.tag=tag;this.className='';this.text='';this.children=[];this.attributes={};this.events={};this.open=false;this.classList={add:name=>{this.className+=' '+name;}};}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=[];this.append(...nodes);}
    setAttribute(key,value){this.attributes[key]=String(value);}
    getAttribute(key){return this.attributes[key];}
    addEventListener(key,handler){this.events[key]=handler;}
    get firstChild(){return this.children[0];}
    querySelectorAll(tag){return this.all(tag);}
    remove(){}
    focus(){}
    showModal(){this.open=true;}
    close(){this.open=false;this.events.close?.();}
    set textContent(value){this.text=String(value);this.children=[];}
    get textContent(){return this.text+this.children.map(node=>node.textContent).join('');}
    byClass(name){return this.children.flatMap(node=>[...(node.className.split(' ').includes(name)?[node]:[]),...node.byClass(name)]);}
    all(tag){return this.children.flatMap(node=>[...(node.tag===tag?[node]:[]),...node.all(tag)]);}
  }
  const body=new Node('body'),document={body,createElement:tag=>new Node(tag),querySelector:selector=>selector==='dialog.monster-editor-dialog'?body.byClass('monster-editor-dialog')[0]:null},context=vm.createContext({document});
  for(const file of ['rule-presentation','monster-views','monster-editor'])vm.runInContext(fs.readFileSync(path.join(root,'web',file+'.js'),'utf8'),context);
  return {views:context.MonsterViews,editor:context.MonsterEditor,document};
}

function optionRow(block,name){
  const labels=['Add '+name+' infusion','Add '+name+' upgrade'];
  const row=block.byClass('monster-infusion-option').find(row=>labels.includes(row.byClass('monster-infusion-choice')[0]?.getAttribute('aria-label')));
  assert.ok(row,'Missing material or upgrade choice: '+name);
  return row;
}
const optionInput=(block,name)=>optionRow(block,name).byClass('monster-infusion-choice')[0];
function optionInputs(block,options){
  assert.equal(block.byClass('monster-infusion-choice').length,options.length);
  return options.map(option=>optionInput(block,option.name));
}

test('editor preview formats bold labels inside linked spell snapshots and leaves monster notes literal',()=>{
  const {editor}=setup(),source=fixture();
  source.details.spell_references=[{name:'Example spell',group:'Arcane spells',effect:{modes:[
    '* <b>First & Second</b> - Choose. <b title="tip">Literal</b> <i>Italic</i>.',
  ]}}];
  source.details.notes=['<b>Personal</b>'];
  const preview=editor.preview(source),reference=preview.byClass('monster-spell-references')[0];
  assert.deepEqual(reference.all('b').map(node=>node.textContent),['First & Second']);
  assert.match(reference.textContent,/<b title="tip">Literal<\/b> <i>Italic<\/i>/);
  assert.equal(reference.all('i').length,0);
  assert.match(preview.textContent,/<b>Personal<\/b>/);
});

test('creature upgrades show selection guidance, stacking bonuses and local rules without material costs or links',()=>{
  const {views}=setup(),source=fixture();
  source.details.abilities={str:'13',dex:'12'};
  source.details.speed='25 ft., fly';
  source.details.material_configuration={kind:'upgrades'};
  source.details.material_rules='Choose two upgrades at first. Later grants can add more.';
  source.details.material_options=[
    {name:'Swift',id:'quick',effect:'Move faster.',effects:{walkSpeed:15,dex:2}},
    {name:'Strong',id:'strong',effect:'Push harder.',effects:{str:4,walkSpeed:5}},
    {name:'Precise',id:'precise',effect:'Attack more accurately.',effects:{attackRolls:2}},
  ];
  const saved=[],block=views.statblock(source,{link:()=>assert.fail('standalone upgrades do not have material reference pages'),onConfigurationChange:entry=>saved.push(entry)});
  assert.match(block.textContent,/Creature Upgrades/);
  assert.match(block.byClass('monster-infusion-intro')[0].textContent,/Choose two upgrades at first/);
  assert.doesNotMatch(block.textContent,/infusion|material|\bgp\b|cost needs review/i);
  for(const input of block.byClass('monster-infusion-choice')){input.checked=true;input.events.change();}
  assert.deepEqual(plain(saved.at(-1).details.material_selection),['quick','strong','precise']);
  const summary=block.byClass('monster-infusion-configuration')[0];
  assert.match(summary.textContent,/Strength 17/);assert.match(summary.textContent,/Dexterity 14/);
  assert.match(summary.textContent,/Walking speed 45 ft\./);assert.match(summary.textContent,/Attack and spell attack rolls \+2/);
  assert.match(summary.textContent,/Attack more accurately/);
  const swift=optionInput(block,'Swift');swift.checked=false;swift.events.change();
  assert.match(summary.textContent,/Walking speed 30 ft\./);assert.doesNotMatch(summary.textContent,/Dexterity 14|Move faster/);
  assert.deepEqual(source.details.abilities,{str:'13',dex:'12'});assert.equal(source.details.speed,'25 ft., fly');
});
const fixture=()=>({name:'Unregistered creature',group:'Local collection',source:'geomancy-review/source-61-67.yaml',details:{ac:'13',hp:'12',material_options:[
  {name:'First choice',cost_gp:300,effect:'A complete effect. Its second sentence controls the duration.'},
  {name:'Second choice',cost_gp:350,effect:'Another full effect. Its second sentence limits targets.'},
  {name:'Third choice',cost_gp:400,effect:'Third effect.'},
  {name:'Fourth choice',cost_gp:450,effect:'Fourth effect.'},
  {name:'Fifth choice',cost_gp:500,effect:'Fifth effect.'}
],material_configuration:{maxChoices:4,minimumCostGp:1000,surcharges:[{count:3,gp:400},{count:4,gp:2000}]},material_rules:'Choose up to four distinct materials.'}});

const exclusiveFixture=()=>({name:'Form-changing creature',group:'Fixtures',details:{meta:'Small beast',ac:'13',hp:'4d8',abilities:{str:'10',dex:'12'},material_configuration:{kind:'upgrades',maxChoices:2},material_options:[
  {id:'compact',name:'Compact form',exclusive_group:'body form',effects:{size:'Tiny',dex:2},effect:'Compact form rule.'},
  {id:'expanded',name:'Expanded form',exclusive_group:'body form',effects:{sizeSteps:1,str:4,maxHpDice:'2d8'},effect:'Expanded form rule.'},
  {id:'alert',name:'Alert',effects:{attackRolls:1},effect:'Alert rule.'},
]}});

test('exclusive upgrades keep one active form from conflicting saved choices without double effects',()=>{
  const {views}=setup(),source=exclusiveFixture(),before=JSON.stringify(source);
  const configured=views.configuredEntry(source,['expanded','compact','alert','removed:upgrade']);
  const config=views.materialConfiguration(configured.details.material_options,configured.details.material_selection,configured.details.material_configuration);
  assert.deepEqual(plain(config.chosen.map(option=>option.id)),['compact','alert']);
  assert.deepEqual(plain(config.inactive),['expanded','removed:upgrade']);
  assert.deepEqual(plain(configured.details.material_selection),['compact','alert','expanded','removed:upgrade']);
  assert.equal(config.effects.dex,2);assert.equal(config.effects.str,0);assert.equal(config.effects.sizeSteps,0);assert.equal(config.effects.attackRolls,1);
  const summary=views.statblock(configured).byClass('monster-infusion-configuration')[0];
  assert.match(summary.textContent,/Dexterity 14/);assert.doesNotMatch(summary.textContent,/Strength 14|Maximum HP|Expanded form rule/);
  assert.equal(JSON.stringify(source),before);
});

test('exclusive upgrade toggles replace the active form at the choice limit and clear without reactivation',()=>{
  const {views}=setup(),source=exclusiveFixture(),changes=[],block=views.statblock(source,{onConfigurationChange:entry=>changes.push(entry)}),inputs=optionInputs(block,source.details.material_options);
  for(const index of [0,2]){inputs[index].checked=true;inputs[index].events.change();}
  assert.equal(inputs[1].disabled,false,'a conflicting form can replace the active form at the choice limit');
  inputs[1].checked=true;inputs[1].events.change();
  assert.deepEqual(plain(changes.at(-1).details.material_selection),['expanded','alert']);
  assert.equal(inputs[0].checked,false);assert.equal(inputs[1].checked,true);
  const summary=block.byClass('monster-infusion-configuration')[0];
  assert.match(summary.textContent,/Strength 14/);assert.match(summary.textContent,/Maximum HP 4d8 \+ 2d8/);assert.doesNotMatch(summary.textContent,/Dexterity 14|Compact form rule/);
  inputs[1].checked=false;inputs[1].events.change();
  assert.deepEqual(plain(changes.at(-1).details.material_selection),['alert']);
  const reloaded=optionInputs(setup().views.statblock(plain(changes.at(-1))),source.details.material_options);
  assert.deepEqual(reloaded.map(input=>input.checked),[false,false,true]);
});

test('exclusive conflicts survive save and YAML reload inactive then clearing removes every stored form',()=>{
  const {views,editor}=setup(),source=exclusiveFixture();source.details.material_selection=['expanded','compact','removed:upgrade'];
  const section={key:'monsters',entries:[source]};editor.apply(section);
  const saved=editor.save(section,section.entries[0],source);
  const exported=editor.stringifyYaml({section:'monsters',entries:[{name:saved.name,group:saved.group,...saved.details}]}),raw=editor.parseYaml(exported).entries[0],{name,group,...details}=raw;
  assert.deepEqual(plain(raw.material_selection),['compact','expanded','removed:upgrade']);
  let cleared;const block=views.statblock({name,group,details},{onConfigurationChange:entry=>{cleared=entry;}}),inputs=optionInputs(block,source.details.material_options);
  assert.deepEqual(inputs.map(input=>input.checked),[true,false,false]);
  assert.match(block.byClass('monster-infusion-inactive')[0].textContent,/expanded.*removed:upgrade/);
  inputs[0].checked=false;inputs[0].events.change();
  assert.deepEqual(plain(cleared.details.material_selection),['removed:upgrade']);
  const fresh=setup().views.statblock(plain(cleared));
  assert.deepEqual(optionInputs(fresh,source.details.material_options).map(input=>input.checked),[false,false,false]);
  assert.equal(fresh.byClass('monster-infusion-active').length,0);
});

test('selecting an inactive saved form emits the replacement and removes its conflicting token',()=>{
  const {views}=setup(),source=exclusiveFixture();source.details.material_selection=['compact','expanded','removed:upgrade'];
  const changes=[],block=views.statblock(source,{onConfigurationChange:entry=>changes.push(entry)}),inputs=optionInputs(block,source.details.material_options);
  assert.deepEqual(inputs.map(input=>input.checked),[true,false,false]);
  inputs[1].checked=true;inputs[1].events.change();
  assert.equal(changes.length,1);
  assert.deepEqual(plain(changes[0].details.material_selection),['expanded','removed:upgrade']);
  assert.deepEqual(inputs.map(input=>input.checked),[false,true,false]);
  assert.deepEqual(optionInputs(setup().views.statblock(plain(changes[0])),source.details.material_options).map(input=>input.checked),[false,true,false]);
});

test('upgrade cards distinguish base values from adjustments below the tab body after a toggle and reload',()=>{
  const {views}=setup(),source=fixture();
  Object.assign(source.details,{
    speed:'20 ft.',actions:[{name:'Claw',description:'Attack +3.'}],
    material_configuration:{kind:'upgrades'},
    material_options:[{id:'runner',name:'Runner',effects:{walkSpeed:10},effect:'May cross loose gravel.'}],
  });
  let saved;
  const card=views.statblock(source,{onConfigurationChange:entry=>{saved=entry;}});
  const input=card.byClass('monster-infusion-choice')[0];input.checked=true;input.events.change();
  assert.equal(saved.details.speed,'20 ft.');
  for(const block of [card,setup().views.statblock(plain(saved))]){
    assert.match(block.byClass('monster-core')[0].textContent,/Base Statistics/);
    assert.match(block.byClass('monster-stat-lead')[0].textContent,/Speed 20 ft\./);
    const actions=block.byClass('monster-tab-panel').find(node=>node.getAttribute('data-monster-tab')==='actions');
    assert.match(actions.textContent,/Base Rules.*Claw.*Attack \+3/);
    const summary=block.byClass('monster-infusion-configuration')[0];
    assert.match(summary.textContent,/Adjusted statistics and rules.*Walking speed 30 ft\..*May cross loose gravel/);
    assert.doesNotMatch(summary.textContent,/40 ft\./);
  }
  assert.doesNotMatch(views.statblock(fixture()).textContent,/Base Statistics|Base Rules|Adjusted statistics and rules/);
});

test('material and upgrade controls retain full content in a separate disclosure below the tabs',()=>{
  for(const kind of ['materials','upgrades']){
    const {views}=setup(),source=fixture();
    source.details.material_configuration={...source.details.material_configuration,kind};
    source.details.actions=[{name:'Claw',description:'Attack +3.'}];
    const before=JSON.stringify(source),block=views.statblock(source),body=block.byClass('monster-tabbed-body')[0],upgrades=block.byClass('monster-upgrades')[0];
    assert.ok(body);assert.ok(upgrades);assert.equal(upgrades.tag,'details');
    assert.ok(block.children.indexOf(upgrades)>block.children.indexOf(body));
    assert.equal(body.byClass('monster-material-infusions').length,0);
    assert.equal(upgrades.byClass('monster-material-infusions').length,1);
    assert.equal(upgrades.children[0].tag,'summary');assert.match(upgrades.children[0].textContent,kind==='upgrades'?/Creature Upgrades/:/Material Infusions/);
    const effects=upgrades.byClass('monster-infusion-effect');assert.equal(effects.length,source.details.material_options.length);
    for(const option of source.details.material_options)assert.equal(optionRow(upgrades,option.name).byClass('monster-infusion-effect')[0].textContent,option.effect);
    assert.equal(upgrades.byClass('monster-infusion-picker')[0].open,true);
    assert.equal(JSON.stringify(source),before);
  }
});

test('selected upgrades retain rolled HP, start-of-combat timing and unresolved size combinations',()=>{
  const {views}=setup(),source=fixture();
  Object.assign(source.details,{
    hp:'4d8+4',meta:'Small beast',speed:'25 ft., fly',material_configuration:{kind:'upgrades'},
    material_options:[
      {name:'Stout',effects:{sizeSteps:1,maxHpDice:'2d8'}},
      {name:'Steady',effects:{combatBlock:2,extraAttacks:1,stealth:3}},
      {name:'Grounded',effects:{size:'Tiny',features:['Loses flight','Poison immunity']}},
    ],
  });
  const configured=names=>views.statblock(views.configuredEntry(source,names)).byClass('monster-infusion-changes')[0].textContent;
  const changed=views.statblock(views.configuredEntry(source,['Stout']));
  assert.equal(changed.byClass('monster-stat-meta')[0].textContent,'Base form: Small beast');
  assert.match(configured(['Stout']),/Size Medium/);
  const mixed=configured(['Stout','Grounded','Steady']);
  assert.match(mixed,/Maximum HP 4d8\+4 \+ 2d8/);assert.match(mixed,/Block at the start of combat \+2/);
  assert.match(mixed,/Extra attacks 1/);assert.match(mixed,/Stealth \+3/);
  assert.match(mixed,/Loses flight/);assert.match(mixed,/Poison immunity/);
  assert.match(mixed,/Size.*Tiny.*increase.*1/i);assert.doesNotMatch(mixed,/Size Medium/);
  assert.equal(views.statblock(source).byClass('monster-infusion-changes').length,0);
});

test('the published Geochemical Golem shows all twelve full material choices in its default statblock',()=>{
  const {views}=setup(),source=require('./helpers/catalog.cjs')().find(row=>row.key==='monsters').entries.find(row=>row.name==='Geochemical Golem'),before=JSON.stringify(source),block=views.statblock(source),picker=block.byClass('monster-infusion-picker')[0];
  assert.equal(source.details.material_options.length,12);assert.ok(picker);assert.equal(picker.open,true,'actual monster page must show the available choices immediately');
  const effects=picker.byClass('monster-infusion-effect');assert.equal(effects.length,source.details.material_options.length);
  for(const option of source.details.material_options)assert.equal(optionRow(picker,option.name).byClass('monster-infusion-effect')[0].textContent,option.effect);
  assert.equal(JSON.stringify(source),before);
});

test('unregistered creatures expose full option definitions without treating unselected effects as active',()=>{
  const {views}=setup(),source=fixture(),before=JSON.stringify(source),block=views.statblock(source),picker=block.byClass('monster-infusion-picker')[0];
  assert.equal(picker.open,true);assert.match(picker.textContent,/second sentence controls the duration/);assert.match(picker.textContent,/second sentence limits targets/);
  assert.doesNotMatch(block.byClass('monster-infusion-configuration')[0].textContent,/A complete effect|Another full effect/);assert.equal(JSON.stringify(source),before);
});

test('generic configured variants keep canonical distinct choices through YAML export and editor preview',()=>{
  const {views,editor}=setup(),source=fixture(),before=JSON.stringify(source),configured=views.configuredEntry(source,[' FIRST CHOICE ','Second choice','first choice','not defined','Third choice','Fourth choice','Fifth choice']);
  assert.deepEqual(plain(configured.details.material_selection),['First choice','Second choice','Third choice','Fourth choice','not defined','Fifth choice']);assert.equal(JSON.stringify(source),before);assert.equal(configured.details.ac,'13');
  const exported=editor.stringifyYaml({section:'monsters',entries:[{name:configured.name,group:configured.group,...configured.details}]}),raw=editor.parseYaml(exported).entries[0],{name,group,...details}=raw,restored={name,group,details},preview=editor.preview(restored);
  assert.match(preview.byClass('monster-infusion-configuration')[0].textContent,/A complete effect.*second sentence controls the duration/);assert.equal(preview.all('input').filter(input=>input.checked).length,4);assert.match(preview.byClass('monster-infusion-cost')[0].textContent,/3,900 gp/);assert.equal(preview.byClass('monster-additional-rule').length,0);
  const cleared=views.configuredEntry(configured,[]);assert.deepEqual(plain(cleared.details.material_selection),[]);assert.equal(views.statblock(cleared).all('input').filter(input=>input.checked).length,0);
});

test('material checkbox changes emit a configured copy and respect the four-choice limit',()=>{
  const {views}=setup(),source=fixture(),before=JSON.stringify(source),changes=[],block=views.statblock(source,{onConfigurationChange:entry=>changes.push(entry)}),inputs=optionInputs(block,source.details.material_options);
  for(const input of inputs){input.checked=true;input.events.change();}
  assert.equal(changes.length,4);assert.deepEqual(plain(changes.at(-1).details.material_selection),['First choice','Second choice','Third choice','Fourth choice']);assert.equal(inputs[4].checked,false);assert.equal(JSON.stringify(source),before);
  inputs[1].checked=false;inputs[1].events.change();assert.deepEqual(plain(changes.at(-1).details.material_selection),['First choice','Third choice','Fourth choice']);
});

test('declared option numbers project without recognizing material names or interpreting effect prose',()=>{
  const {views}=setup(),source=fixture();source.details.material_options[0].effects={ac:'3',meleeAttack:1,meleeBlockDC:1,meleeDamage:2,block:99};source.details.material_options[1].effects={ac:1,meleeAttack:'invalid',meleeBlockDC:Infinity};
  const configuration=views.materialConfiguration(source.details.material_options,['First choice','Second choice']);assert.ok(configuration.effects);assert.deepEqual(plain(configuration.effects),{ac:4,meleeAttack:1,meleeBlockDC:1,meleeDamage:2});
  const block=views.statblock(views.configuredEntry(source,['First choice','Second choice'])),summary=block.byClass('monster-infusion-configuration')[0].textContent;assert.match(summary,/Configured Armor Class 17/);assert.match(summary,/melee attack rolls \+1/);assert.match(summary,/melee Block DCs \+1/);assert.match(summary,/melee damage \+2/);assert.doesNotMatch(summary,/99|Infinity/);
  assert.equal(views.materialConfiguration([{name:'Lanthara Crystal',effect:'Armor Class +99.'},{name:'Holmara Rock',effect:'Melee attack +99.'}],['Lanthara Crystal','Holmara Rock']).armorBonus,0);
});

test('published material metadata matches canonical references and retains the established golem bonuses',()=>{
  const {views}=setup(),catalog=require('./helpers/catalog.cjs')(),source=catalog.find(row=>row.key==='monsters').entries.find(row=>row.name==='Geochemical Golem'),canonical=catalog.find(row=>row.key==='rules').entries;
  for(const name of ['Lanthara Crystal','Holmara Rock']){const option=source.details.material_options.find(row=>row.name===name),reference=canonical.find(row=>row.name===name && row.group===option.group).details.source_golem_option;assert.ok(option.effects);assert.deepEqual(plain(option.effects),plain(reference.effects));}
  assert.deepEqual(plain(views.materialConfiguration(source.details.material_options,['Lanthara Crystal','Holmara Rock']).effects),{ac:2,meleeAttack:2,meleeBlockDC:2,meleeDamage:2});
});

test('editor material checkboxes change only the draft until Save and survive the normal backup path',()=>{
  const {editor,document}=setup(),source=fixture(),section={key:'monsters',entries:[source]},before=JSON.stringify(source);editor.apply(section);let saved;
  editor.open(section,section.entries[0],entry=>{saved=entry;});const dialog=document.body.byClass('monster-editor-dialog')[0],preview=dialog.byClass('monster-editor-preview-host')[0],input=optionInput(preview,'Second choice');
  input.checked=true;input.events.change();assert.equal(JSON.stringify(source),before);assert.equal(section.entries[0].details.material_selection,undefined);
  dialog.all('form')[0].events.submit({preventDefault(){}});assert.ok(saved);assert.deepEqual(plain(saved.details.material_selection),['Second choice']);
  const fragment=editor.parseYaml(editor.inlineFragment(saved));assert.deepEqual(plain(fragment.material_selection),['Second choice']);
  assert.deepEqual(plain(fragment.material_configuration),source.details.material_configuration);
  const backup=plain(editor.backup()),fresh=setup(),reloaded={key:'monsters',entries:[fixture()]};fresh.editor.apply(reloaded);fresh.editor.importBackup(backup,reloaded);
  assert.deepEqual(plain(reloaded.entries[0].details.material_selection),['Second choice']);assert.match(fresh.editor.preview(reloaded.entries[0]).byClass('monster-infusion-configuration')[0].textContent,/Another full effect/);
});

test('stable material IDs deduplicate legacy names and survive option renames and temporary removal',()=>{
  const {views}=setup(),source=fixture();source.details.material_options[0].id='fixture:first';source.details.material_options[0].aliases=['First choice'];
  const saved=views.configuredEntry(source,[' FIRST CHOICE ','fixture:first','retired:option']);assert.deepEqual(plain(saved.details.material_selection),['fixture:first','retired:option']);
  saved.details.material_options[0].name='Renamed material';let configuration=views.materialConfiguration(saved.details.material_options,saved.details.material_selection,saved.details.material_configuration);assert.equal(configuration.chosen[0].name,'Renamed material');assert.deepEqual(plain(configuration.inactive),['retired:option']);
  const removed=saved.details.material_options.shift(),inactive=views.configuredEntry(saved);assert.deepEqual(plain(inactive.details.material_selection),['fixture:first','retired:option']);assert.equal(views.materialConfiguration(inactive.details.material_options,inactive.details.material_selection).chosen.length,0);
  inactive.details.material_options.unshift(removed);assert.equal(views.materialConfiguration(inactive.details.material_options,inactive.details.material_selection).chosen[0].name,'Renamed material');
});

test('checkbox changes preserve inactive saved IDs through the editor backup path',()=>{
  const {views,editor}=setup(),source=fixture();source.details.material_options.forEach((option,index)=>{option.id='fixture:'+index;option.aliases=[option.name];});source.details.material_selection=['fixture:0','removed:material'];let configured;
  const block=views.statblock(source,{onConfigurationChange:entry=>{configured=entry;}}),input=optionInput(block,'Second choice');input.checked=true;input.events.change();
  assert.deepEqual(plain(configured.details.material_selection),['fixture:0','fixture:1','removed:material']);const raw=editor.parseYaml(editor.stringifyYaml({section:'monsters',entries:[{name:configured.name,group:configured.group,...configured.details}]})).entries[0];assert.deepEqual(plain(raw.material_selection),['fixture:0','fixture:1','removed:material']);
  assert.match(block.byClass('monster-infusion-inactive')[0].textContent,/removed:material/);assert.equal(views.materialConfiguration(configured.details.material_options,configured.details.material_selection,configured.details.material_configuration).chosen.length,2);
});

test('material limits and pricing come from the supplied policy and absent policy has no hidden limits',()=>{
  const {views}=setup(),source=fixture(),options=source.details.material_options,names=options.map(option=>option.name),unrestricted=views.materialConfiguration(options,names);
  assert.equal(unrestricted.chosen.length,5);assert.equal(unrestricted.cost,2000);assert.equal(views.materialConfiguration(options,[]).cost,0);
  const custom=views.materialConfiguration(options,names,{maxChoices:2,minimumCostGp:900,surcharges:[{count:2,gp:25}]});assert.equal(custom.chosen.length,2);assert.equal(custom.cost,925);
  source.details.material_configuration={maxChoices:2,minimumCostGp:0};const block=views.statblock(source),inputs=block.byClass('monster-infusion-choice');assert.match(block.byClass('monster-infusion-picker')[0].textContent,/up to 2 materials/);for(const input of inputs){input.checked=true;input.events.change();}assert.equal(inputs.filter(input=>input.checked).length,2);
  delete source.details.material_configuration;const unlimited=views.statblock(source),unlimitedInputs=unlimited.byClass('monster-infusion-choice');for(const input of unlimitedInputs){input.checked=true;input.events.change();}assert.equal(unlimitedInputs.filter(input=>input.checked).length,5);
});

test('unrecorded material costs stay unknown and only an explicit zero is free',()=>{
  const {views}=setup(),options=[{name:'Not priced'},{name:'Free',cost_gp:0},{name:'Unresolved',cost:'free'},{name:'Formatted',cost:'1,000 gp'}];
  for(const name of ['Not priced','Unresolved']){const result=views.materialConfiguration(options,[name]);assert.equal(result.knownCosts,false);assert.equal(result.cost,null);}
  assert.equal(views.materialConfiguration(options,['Free']).knownCosts,true);assert.equal(views.materialConfiguration(options,['Free']).cost,0);assert.equal(views.materialConfiguration(options,['Formatted']).cost,1000);
});

test('saving an unchanged legacy configuration migrates names to stable IDs without dropping inactive answers',()=>{
  const {editor}=setup(),source=fixture();source.details.material_options[1].id='fixture:second';source.details.material_options[1].aliases=['Second choice'];source.details.material_selection=['Second choice','removed:material'];const section={key:'monsters',entries:[source]};editor.apply(section);
  const saved=editor.save(section,section.entries[0],source);assert.deepEqual(plain(saved.details.material_selection),['fixture:second','removed:material']);
});

test('exporting an untouched authored material configuration retains its existing tokens',()=>{
  const {editor}=setup(),source=fixture();
  source.source='monsters/constructs.yaml';source.details.material_options[1].id='fixture:second';source.details.material_options[1].aliases=['Second choice'];
  source.details.material_selection=['Second choice','removed:material'];
  source.sourceRecord={name:source.name,group:source.group,...plain(source.details)};
  const section={key:'monsters',entries:[source]};editor.apply(section);
  assert.deepEqual(plain(editor.sourceCollection(section,source.source).entries[0]),source.sourceRecord);
});

test('the built golem policy caps five saved choices and retains its printed floor and cumulative prices',()=>{
  const {views}=setup(),source=require('./helpers/catalog.cjs')().find(row=>row.key==='monsters').entries.find(row=>row.name==='Geochemical Golem'),options=source.details.material_options,policy=source.details.material_configuration;
  assert.ok(policy);const configured=views.materialConfiguration(options,options.slice(0,5).map(option=>option.name),policy);assert.equal(configured.chosen.length,4);assert.equal(configured.subtotal,1150);assert.equal(configured.cost,3550);assert.equal(views.materialConfiguration(options,[],policy).cost,1000);
  const block=views.statblock(views.configuredEntry(source,options.slice(0,5).map(option=>option.name)));assert.equal(block.byClass('monster-infusion-choice').filter(input=>input.checked).length,4);assert.match(block.byClass('monster-infusion-cost')[0].textContent,/3,550 gp/);
  assert.equal(views.materialConfiguration(options.slice(0,4).map(option=>({...option,cost_gp:'500'})),options.slice(0,4).map(option=>option.id),policy).cost,4400);
});

test('policy numeric strings are normalized while booleans and malformed values are rejected',()=>{
  const {views}=setup(),options=[{name:'One',cost_gp:1},{name:'Two',cost_gp:2},{name:'Three',cost_gp:3}],names=options.map(option=>option.name);
  const policy={maxChoices:'2',minimumCostGp:'10',surcharges:[{count:'2',gp:'7'}]},valid=views.materialConfiguration(options,names,policy);assert.equal(valid.chosen.length,2);assert.equal(valid.cost,17);
  for(const invalid of [true,false,'', '2 materials','-1','1e3','Infinity']){const result=views.materialConfiguration(options,names,{maxChoices:invalid,minimumCostGp:invalid,surcharges:[{count:invalid,gp:100},{count:1,gp:invalid}]});assert.equal(result.chosen.length,3);assert.equal(result.cost,6);}
});

test('permanent material IDs and inactive tokens are exact while legacy names remain case insensitive',()=>{
  const {views}=setup(),source={name:'Case-sensitive options',group:'Fixtures',details:{material_options:[{id:'a',name:'First material',cost_gp:1},{id:'A',name:'Second material',cost_gp:2}]}};
  const configured=views.configuredEntry(source,['a','A','Removed:material','removed:material']);assert.deepEqual(plain(configured.details.material_selection),['a','A','Removed:material','removed:material']);assert.equal(views.materialConfiguration(configured.details.material_options,configured.details.material_selection).chosen.length,2);
  configured.details.material_options[0].name='Renamed first';configured.details.material_options[1].name='Renamed second';const renamed=views.configuredEntry(configured);assert.deepEqual(plain(renamed.details.material_selection),['a','A','Removed:material','removed:material']);assert.equal(views.materialConfiguration(renamed.details.material_options,renamed.details.material_selection).cost,3);
  assert.deepEqual(plain(views.configuredEntry(source,[' FIRST MATERIAL ','second MATERIAL']).details.material_selection),['a','A']);
});
