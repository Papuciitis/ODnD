'use strict';

// Exercise the reader's rendered DOM and navigation with a deliberately delayed
// data boundary. Layout and native swipe behavior still need browser inspection.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./helpers/context.cjs');
const source = fs.readFileSync(path.join(__dirname, '../web/app.js'), 'utf8');
const orderSource = fs.readFileSync(path.join(__dirname, '../web/entry-order.js'), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return {promise, resolve, reject}; };
const entry = (name, group = '', details = {description: name + ' rules'}) => ({name, group, details});
const baseNames = ['Alchemist', 'Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Occultist', 'Ranger', 'Rogue', 'Sorcerer', 'Wizard'];
const classData = [...baseNames.map(name => entry(name, 'Base class')), entry('Battle master', 'Fighter archetype'), entry('Champion', 'Fighter archetype'), entry('Wild magic', 'Wizard archetype')];

test('reference collections share scoped styling without leaking between routes',async()=>{
  const data={classes:classData,items:[entry('Paper saber','Blades',{type:'martial',damage:'1d8',properties:['versatile 1d10'],maneuvers:[{name:'Thrust',description:'Complete thrust rule.'}]})],
    'magic-items':[entry('Glass ward','Rare',{rarity:'Rare',description:'Complete ward rule.'})],
    spells:[entry('Paper light','Arcane cantrips',{lvl:'0',effect:'Complete light rule.'})],races:[entry('Paper folk','Ancestries')],
    feats:[entry('Paper insight','',{description:'Complete insight rule.',requirements:[{text:'Wisdom 13+'}]})],
    backgrounds:[entry('Paper wanderer','Backgrounds',{proficiencies:'Survival',Shelter:'Complete shelter rule.'})],
    rules:[entry('Paper guide','Guides',{description:'Full rule text.',sections:[{heading:'Timing',body:{columns:['Step','Rule'],rows:[[1,'Keep complete timing.']]}}]})],
    conditions:[entry('Paper condition','Conditions',{desc:'Full condition rule.',special:'Keep the special restriction.'})],
    'weapon-rules':[entry('Paper reach','Properties','Complete weapon rule.')],
    'design-notes':[entry('Paper note','Notes')],
    'geomancy-review':[entry('Paper review','Cantrips',{level:0,effect:'Complete draft rule.'})]};
  const before=JSON.stringify(data),h=boot(data);
  for(const [section,kind,name]of [['rules','rules','Paper guide'],['conditions','conditions','Paper condition'],['weapon-rules','weapon-rules','Paper reach'],['races','races','Paper folk'],['feats','feats','Paper insight'],['backgrounds','backgrounds','Paper wanderer'],['spells','spell','Paper light'],['classes','class','Fighter'],['items','item','Paper saber'],['magic-items','item','Glass ward']]){
    const modes=['races','feats','backgrounds'].includes(section)?['','&filter=paper','&view=list','&view=pages']:['','&filter=paper'];
    for(const suffix of modes){
      await h.route('#section='+section+suffix);
      assert.match(h.reader.className,/\breference-index\b/);assert.match(h.reader.className,new RegExp('\\b'+kind+'-index\\b'));
      assert.doesNotMatch(h.reader.className,/\breference-page\b/);
    }
    await h.route('#'+new URLSearchParams({section,entry:name}));
    assert.match(h.reader.className,/\barticle\b/);assert.match(h.reader.className,/\breference-page\b/);
    assert.match(h.reader.className,new RegExp('\\b'+kind+'-page\\b'));assert.doesNotMatch(h.reader.className,/\breference-index\b/);
  }
  assert.match(h.reader.textContent,/Complete ward rule\./);
  await h.route('#section=items&entry=Paper+saber');
  for(const text of ['1d8','versatile 1d10','Complete thrust rule.'])assert.ok(h.reader.textContent.includes(text));
  await h.route('#section=classes&entry=Battle+master');assert.match(h.reader.className,/\bclass-page\b/);
  await h.route('#section=feats&entry=Paper+insight');assert.match(h.reader.textContent,/Wisdom 13\+/);
  await h.route('#section=backgrounds&entry=Paper+wanderer');assert.match(h.reader.textContent,/Survival.*Complete shelter rule\./s);
  await h.route('#section=rules&entry=Paper+guide');assert.ok(h.reader.querySelector('.table-scroll'));assert.match(h.reader.textContent,/Keep complete timing\./);
  await h.route('#section=conditions&entry=Paper+condition');assert.match(h.reader.textContent,/Full condition rule\..*Special.*Keep the special restriction\./s);
  await h.route('#section=weapon-rules&entry=Paper+reach');assert.match(h.reader.textContent,/Complete weapon rule\./);
  for(const [section,name]of [['design-notes','Paper note'],['geomancy-review','Paper review']]){
    await h.route('#section='+section);assert.match(h.reader.className,/\breference-index\b/);
    assert.doesNotMatch(h.reader.className,/\breference-page\b/);
    await h.route('#'+new URLSearchParams({section,entry:name}));assert.match(h.reader.className,/\breference-page\b/);
    assert.doesNotMatch(h.reader.className,/\breference-index\b/);assert.match(h.reader.textContent,new RegExp(name));
  }
  await h.route('#q=paper');assert.match(h.reader.className,/\breference-index\b/);assert.match(h.reader.className,/\bsearch-index\b/);
  assert.doesNotMatch(h.reader.className,/\breference-page\b/);assert.ok(names(h).includes('Paper light'));
  await h.route('#');assert.match(h.reader.className,/\breference-index\b/);assert.match(h.reader.className,/\bcompendium-home\b/);
  assert.doesNotMatch(h.reader.className,/\breference-page\b/);assert.equal(h.reader.querySelectorAll('.shelf').length,3);
  assert.equal(JSON.stringify(data),before);
});

test('short and long spells keep effects higher levels and complete upgrade options in one open flow',async()=>{
  for(const repeat of [1,180]){
    const spell=entry('Paper ward','Arcane cantrips',{lvl:0,effect:'Keep the complete ward procedure. '.repeat(repeat),upgrades:'Printed upgrades.',higher_levels:'Spend the higher slot and keep its cost.'});
    spell.spellUpgrades={meta:{id:'hidden-list',name:'Ward variations',desc:'Choose at the printed levels.'},items:[
      {id:'hidden-option',name:'Bright echo',desc:'Preserve the complete first rule.'},
      {id:'second-option',name:'Named opener',desc:'Named opener. Preserve the complete second rule.'}
    ]};
    const before=JSON.stringify(spell),h=boot({spells:[spell]});
    await h.route('#section=spells&entry=Paper+ward');
    const blocks=h.reader.querySelectorAll('.spell-rule-section');
    assert.deepEqual(blocks.map(block=>block.querySelector('h2').textContent),['Effect','Ward variations','At higher levels']);
    assert.equal(h.reader.querySelectorAll('.chapter').length,0);
    assert.equal(h.document.getElementById('chapter-picker'),null);
    assert.equal(blocks[0].querySelector('.rule-paragraph').textContent,spell.details.effect.trim());
    const options=h.reader.querySelectorAll('.spell-upgrade-option');assert.equal(options.length,2);
    assert.match(options[0].textContent,/Bright echo.*Preserve the complete first rule\./s);
    assert.equal(options[1].querySelectorAll('h3').length,0);
    assert.equal((options[1].textContent.match(/Named opener/g)||[]).length,1);
    assert.match(blocks[2].textContent,/Spend the higher slot and keep its cost\./);
    assert.doesNotMatch(h.reader.textContent,/hidden-list|hidden-option|second-option/);
    assert.equal(JSON.stringify(spell),before);
  }
});

test('named rule links find current titles regardless of capitalization', async () => {
  const h=boot({rules:[entry('Using Converted Monsters','Monsters',{description:'Current conversion instructions.'})]});
  await h.route('#section=rules&group=Monsters&entry=Using+converted+monsters');
  assert.match(h.reader.textContent,/Current conversion instructions/);
  assert.match(h.reader.textContent,/Using Converted Monsters/);
  await h.route('#section=rules&entry=Using+converted+monsters&entryId=missing');
  assert.match(h.reader.textContent,/Entry unavailable/);
});

test('review cards populate on opening and print prepares unopened cards before collecting nested disclosures',async()=>{
  const data={'geomancy-review':['First draft','Second draft'].map(name=>entry(name,'Fixture drafts',{lvl:'0',review_status:'draft',effect:name+' complete printed rules.'}))};
  const storage=new Map(),h=boot(data,'',{storage});await h.route('#section=geomancy-review&view=list');
  const cards=h.reader.querySelectorAll('.geomancy-comparison-entry');assert.equal(cards.length,2);assert.equal(h.reader.querySelectorAll('.comparison-body').length,0,'closed review bodies stay unrendered');assert.equal(h.reader.querySelectorAll('.review-feedback').length,0);
  cards[0].querySelector('summary').click();const body=cards[0].querySelector('.comparison-body'),editor=body.querySelector('.review-feedback');assert.ok(body);assert.match(body.textContent,/First draft complete printed rules/);assert.ok(editor);editor.querySelector('textarea').value='Keep this author note.';editor.querySelector('textarea').dispatch('input');
  cards[0].querySelector('summary').click();cards[0].querySelector('summary').click();assert.equal(cards[0].querySelector('.comparison-body'),body);assert.equal(cards[0].querySelector('.review-feedback'),editor);assert.equal(editor.querySelector('textarea').value,'Keep this author note.');assert.equal(cards[1].querySelector('.comparison-body'),null);
  const wasOpen=new Set(h.reader.querySelectorAll('details').filter(node=>node.open));h.context.window.dispatch('beforeprint');
  assert.equal(h.reader.querySelectorAll('.comparison-body').length,2,'beforeprint renders cold review bodies synchronously without a toggle event');assert.match(h.reader.textContent,/Second draft complete printed rules/);const disclosures=h.reader.querySelectorAll('details');assert.ok(disclosures.length>cards.length,'print preparation creates nested source disclosures');assert.ok(disclosures.every(node=>node.open),'nested details created during preparation are included in the opening pass');
  h.context.window.dispatch('afterprint');for(const disclosure of disclosures)assert.equal(!!disclosure.open,wasOpen.has(disclosure),'afterprint restores previous and newly introduced disclosure states');assert.equal(editor.querySelector('textarea').value,'Keep this author note.');assert.equal(cards[0].querySelector('.review-feedback'),editor,'printing keeps the live editor');
});

function monsterPrintFixture() {
  return {monsters:[
    entry('Print guard','Print fixtures',{meta:'Medium construct',cr:'1',hp:'11',
      traits:[{name:'Paper ward',description:'Complete guardian trait.'}],actions:[{name:'Paper strike',description:'Complete guardian action.'}],
      spellcasting:{rules:'Complete guardian casting.'},equipment:['Guardian print key'],description:'Complete guardian lore.',notes:'Complete guardian note.',
      source_original:{statistics:'Complete original guardian profile.'},source_addition_batch:{id:'later-print',label:'Later print fixtures',order:2}}),
    entry('Print owl','Print fixtures',{meta:'Small beast',cr:'1/4',hp:'7',actions:[{name:'Paper talon',description:'Complete owl action.'}],
      notes:'Complete owl note.',source_original:{statistics:'Complete original owl profile.'},source_addition_batch:{id:'earlier-print',label:'Earlier print fixtures',order:1}}),
    entry('Unrelated sentinel','Other fixtures',{meta:'Medium construct',cr:'2',hp:'19',actions:[{name:'Other strike',description:'Excluded sentinel action.'}]})
  ]};
}

for(const [mode,route] of [['filtered','#section=monsters&view=list&filter=Print'],['newest','#section=monsters&newest=1&filter=Print']]){
  test('cold monster printing prepares '+mode+' profiles before opening their nested disclosures',async()=>{
    const data=monsterPrintFixture(),before=JSON.stringify(data),h=boot(data);await h.route(route);
    const cards=h.reader.querySelectorAll('.monster-disclosure');assert.equal(cards.length,2);
    assert.equal(h.reader.querySelectorAll('.monster-parchment').length,0,'ordinary closed monster lists remain lazy');
    if(route.includes('newest=1'))assert.deepEqual(h.reader.querySelectorAll('.monster-batch-heading').map(node=>node.textContent),['Later print fixtures','Earlier print fixtures']);
    h.context.window.dispatch('beforeprint');
    const profiles=h.reader.querySelectorAll('.monster-parchment');
    assert.equal(profiles.length,2,'beforeprint renders cold monster profiles synchronously without waiting for toggle delivery');
    for(const text of ['Complete guardian trait.','Complete guardian action.','Complete guardian casting.','Guardian print key','Complete guardian lore.','Complete guardian note.','Complete original guardian profile.','Complete owl action.','Complete owl note.','Complete original owl profile.'])assert.ok(h.reader.textContent.includes(text),text);
    assert.doesNotMatch(h.reader.textContent,/Excluded sentinel action/);
    const disclosures=h.reader.querySelectorAll('details');assert.ok(disclosures.length>cards.length,'print preparation creates nested lore and source disclosures');
    assert.ok(disclosures.every(node=>node.open),'nested disclosures must exist before the opening pass');
    h.context.window.dispatch('afterprint');assert.ok(disclosures.every(node=>!node.open),'cold cards and their newly created disclosures return to closed');
    h.context.window.dispatch('beforeprint');
    assert.deepEqual(h.reader.querySelectorAll('.monster-parchment'),profiles,'repeated printing reuses complete profiles');
    assert.equal(h.reader.querySelectorAll('details').length,disclosures.length,'repeated printing adds no duplicate disclosures');
    assert.ok(disclosures.every(node=>node.open));h.context.window.dispatch('afterprint');assert.ok(disclosures.every(node=>!node.open));
    assert.equal(JSON.stringify(data),before,'printing never edits the creature rules');
  });
}

test('monster printing restores manual disclosure and tab state while later screens retain lazy current data',async()=>{
  const data=monsterPrintFixture(),storage=new Map(),h=boot(data,'',{storage}),route='#section=monsters&view=list&filter=Print';await h.route(route);
  const cards=h.reader.querySelectorAll('.monster-disclosure'),guard=cards.find(card=>card.querySelector('.monster-list-name').textContent==='Print guard');
  guard.querySelector('summary').click();
  const profile=guard.querySelector('.monster-parchment');
  profile.querySelectorAll('.monster-tab').find(tab=>tab.getAttribute('data-monster-tab')==='lore').click();
  profile.querySelectorAll('details').find(disclosure=>disclosure.querySelector('summary').textContent==='Description and lore').querySelector('summary').click();
  const wasOpen=new Set(h.reader.querySelectorAll('details').filter(node=>node.open)),panels=profile.querySelectorAll('.monster-tab-panel'),hidden=panels.map(panel=>!!panel.hidden);
  assert.equal(h.reader.querySelectorAll('.monster-parchment').length,1,'the untouched card is still cold');
  h.context.window.dispatch('beforeprint');
  assert.equal(h.reader.querySelectorAll('.monster-parchment').length,2,'printing prepares the untouched card alongside the open card');
  const disclosures=h.reader.querySelectorAll('details');assert.ok(disclosures.every(node=>node.open));
  h.context.window.dispatch('afterprint');
  for(const disclosure of disclosures)assert.equal(!!disclosure.open,wasOpen.has(disclosure),'afterprint restores each manual or newly introduced disclosure state');
  assert.equal(guard.querySelector('.monster-parchment'),profile,'the manually opened profile keeps its live nodes');
  assert.deepEqual(panels.map(panel=>!!panel.hidden),hidden,'printing does not change the selected screen tab');
  assert.equal(profile.querySelectorAll('.monster-tab').find(tab=>tab.getAttribute('aria-selected')==='true').getAttribute('data-monster-tab'),'lore');
  for(const card of cards)card.dispatch('toggle');
  await h.route(route);
  const redrawn=h.reader.querySelectorAll('.monster-disclosure'),owl=redrawn.find(card=>card.querySelector('.monster-list-name').textContent==='Print owl');
  assert.equal(h.reader.querySelectorAll('.monster-parchment').length,1,'printing must not make previously cold cards eager on the next screen');
  assert.equal(!!owl.open,false);assert.equal(owl.querySelector('.monster-parchment'),null);
  await h.route('#section=monsters&entry=Print+owl&group=Print+fixtures');
  h.reader.querySelectorAll('button').find(button=>button.textContent==='Edit statblock').click();
  const dialog=h.document.querySelector('.monster-editor-dialog'),additional=dialog.querySelectorAll('label').find(label=>label._text==='Preserved source fields and additional statistics').querySelector('textarea');
  additional.value=JSON.stringify({...JSON.parse(additional.value),notes:'Updated owl note after printing.'});
  dialog.querySelector('form').dispatch('input');dialog.querySelector('form').dispatch('submit');
  assert.equal(h.document.querySelector('.monster-editor-dialog'),null,'the actual editor save completes');
  await h.route(route);
  const savedOwl=h.reader.querySelectorAll('.monster-disclosure').find(card=>card.querySelector('.monster-list-name').textContent==='Print owl');
  assert.equal(!!savedOwl.open,false);assert.equal(savedOwl.querySelector('.monster-parchment'),null,'editing a separate page does not eagerly render the closed list card');
  savedOwl.querySelector('summary').click();const current=savedOwl.querySelector('.monster-parchment');assert.ok(current);
  assert.match(current.textContent,/Updated owl note after printing/);assert.doesNotMatch(current.textContent,/Complete owl note/);
  savedOwl.querySelector('summary').click();savedOwl.querySelector('summary').click();
  assert.equal(savedOwl.querySelector('.monster-parchment'),current);assert.equal(savedOwl.querySelectorAll('.monster-parchment').length,1,'ordinary toggles remain idempotent after printing');
});

test('spreadsheet reviews load current rules, show coverage and save decisions in list and page views', async () => {
  const comparison = entry('Paper light', 'Spreadsheet · Arcane', {
    review_kind: 'spreadsheet-comparison', review_status: 'needs-design',
    review_spreadsheet: {file: 'example.xlsx', sheet: 'spells', row: 2, headers: {},
      url: 'https://example.com/worksheet', cells: {A: 'arcane', B: '0', C: 'Paper light', I: 'Complete workbook rules.', L: 'Workbook upgrade.'}},
    review_current_spells: [{name: 'Paper light', group: 'Arcane cantrips'}]});
  const data = {'geomancy-review': [comparison], spells: [entry('Paper light', 'Arcane cantrips', {lvl: '0', effect: 'Complete current rules.',
    summons: [{monster: 'Paper moth', notes: 'Profile notes retained.'}]})]};
  const storage = new Map(), h = boot(data, '', {storage});
  h.sections.find(section => section.key === 'geomancy-review').spreadsheet_review = {named: 1, matched: 1, unmatched: 0,
    source: {file: 'example.xlsx'}, incomplete_rows: [], rows: [{row: 2, name: 'Paper light', magic_class: 'arcane', level: '0',
      matches: [{name: 'Paper light', group: 'Arcane cantrips'}], review: {name: 'Paper light', group: 'Spreadsheet · Arcane'}}]};
  await h.route('#section=geomancy-review');openReviewCards(h);
  assert.ok(h.calls.includes('spells'), 'Current spell data is required before rendering comparisons');
  assert.ok(h.reader.querySelector('.spreadsheet-coverage'));
  assert.match(h.reader.textContent, /Complete workbook rules/);
  assert.match(h.reader.textContent, /Complete current rules/);
  assert.match(h.reader.textContent, /Profile notes retained/);
  let editor = h.reader.querySelector('.review-feedback');
  editor.querySelector('textarea').value = 'Prefer the current casting time.';
  editor.querySelector('textarea').dispatch('input');
  editor.querySelectorAll('input')[2].click();
  await h.route('#section=geomancy-review&entry=Paper+light&group=Spreadsheet+%C2%B7+Arcane');openReviewCards(h);
  editor = h.reader.querySelector('.review-feedback');
  assert.equal(editor.querySelector('textarea').value, 'Prefer the current casting time.');
  assert.equal(editor.querySelectorAll('input')[2].checked, true);
  assert.ok(h.reader.querySelector('.review-feedback-toolbar'));
  assert.ok(h.reader.querySelector('.spreadsheet-coverage'));
});

test('rule questions load nonspell context and keep decisions across list and page views',async()=>{
  const identity=JSON.stringify(['items','Test equipment','Paper Shield']);
  const current={...entry('Paper Shield','Test equipment',{description:'Full shield rule: gain 1 AC.'}),entryId:identity};
  const question=entry('Shield question','Equipment rule questions',{
    review_kind:'rule-question',review_status:'needs-design',review_decision:'Current rules remain unchanged.',
    review_origin:{section:'items',entry:'Paper Shield',group:'Test equipment',entryId:identity,source:'items.yaml',collection:'Items'},
    review_questions:['Which <shield type> is intended?']});
  const h=boot({'geomancy-review':[question],items:[current],classes:classData},'',{storage:new Map()});
  await h.route('#section=geomancy-review&kind=questions');openReviewCards(h);
  assert.ok(h.calls.includes('items'),'Load question context before rendering');
  assert.ok(!h.calls.includes('classes'),'Unrelated compendiums remain lazy');
  assert.match(h.reader.textContent,/Full shield rule: gain 1 AC/);
  assert.match(h.reader.textContent,/Which <shield type> is intended/);
  assert.equal(h.document.getElementById('review-kind').value,'questions');
  assert.equal(h.document.getElementById('spell-level'),null);
  assert.equal(h.document.getElementById('review-magic-class'),null);
  let editor=h.reader.querySelector('.review-feedback');editor.querySelector('textarea').value='Keep the rule; explain the shield.';editor.querySelector('textarea').dispatch('input');editor.querySelectorAll('input')[2].click();
  await h.route('#section=geomancy-review&entry=Shield+question&group=Equipment+rule+questions');openReviewCards(h);
  editor=h.reader.querySelector('.review-feedback');
  assert.equal(editor.querySelector('textarea').value,'Keep the rule; explain the shield.');
  assert.equal(editor.querySelectorAll('input')[2].checked,true);
  assert.match(h.reader.textContent,/Full shield rule: gain 1 AC/);
});

test('spell rule questions show one navigable set of current creature cards inline and on the full page',async()=>{
  const id=JSON.stringify(['spells','id','paper-spell']);
  const summons=[{monster:'Paper Bird'},{monster:'Paper Fox'}];
  const spell={...entry('Paper spell','Arcane spells',{effect:'Fold a companion.',summons}),entryId:id};
  const question=entry('Paper question','Spell rule questions',{
    review_kind:'rule-question',review_status:'needs-design',review_questions:['Which companion?'],summons,
    review_origin:{section:'spells',entry:spell.name,group:spell.group,entryId:id,source:'spells.yaml',collection:'Spells'}});
  const monsters=summons.map(({monster})=>entry(monster,'Paper animals',{hp:5,traits:[{name:'Fold',description:monster+' rules'}]}));
  const h=boot({'geomancy-review':[question],spells:[spell],monsters});
  for(const hash of ['#section=geomancy-review&kind=questions','#section=geomancy-review&entry=Paper+question&group=Spell+rule+questions']){
    await h.route(hash);openReviewCards(h);
    assert.equal(h.reader.querySelectorAll('.summon-picker').length,1);
    const picker=h.reader.querySelector('.geomancy-rule-context').querySelector('.summon-picker');
    assert.ok(picker);
    const cards=picker.querySelectorAll('.summon-card');
    assert.equal(cards.length,2);
    assert.match(cards[0].textContent,/Paper Bird rules/);
    assert.match(cards[1].textContent,/Paper Fox rules/);
    picker.querySelector('.summon-controls').querySelectorAll('button')[1].click();
    assert.equal(picker.querySelector('.summon-position').textContent,'2 of 2');
  }
});

function originQuestionFixture() {
  const classId=JSON.stringify(['classes','id','shared-class']),itemId=JSON.stringify(['items','id','shared-item']),missingId=JSON.stringify(['classes','id','removed-source']);
  const question=(name,section,id,group,missing=false)=>entry(name,'Fixture rule questions',{review_kind:'rule-question',review_status:'needs-design',review_target_missing:missing,review_questions:['Decide '+name+' <literally>.'],review_origin:{section,entry:missing?'Removed source':'Shared title',entryId:id,group,source:'fixture.yaml',collection:section==='classes'?'Classes':'Items'}});
  const data={classes:[{...entry('Shared title','Base class',{description:'Complete class source rules.'}),entryId:classId}],items:[{...entry('Shared title','Fixture equipment',{description:'Complete item source rules.'}),entryId:itemId}],'geomancy-review':[question('Class question','classes',classId,'Base class'),question('Item question','items',itemId,'Fixture equipment'),question('Removed question','classes',missingId,'',true),entry('Draft review','Fixture drafts',{review_status:'draft',effect:'Draft rules retained.'})]};
  return {data,classId,itemId,missingId};
}

test('exact reviewed-source filter isolates context loads and persists through view and kind controls',async()=>{
  const {data,classId,missingId}=originQuestionFixture();data.spells=[entry('Unrelated fixture spell','Arcane cantrips',{lvl:'0',effect:'Unchanged spell rules.'})];const before=JSON.stringify(data),h=boot(data,'',{load:key=>{assert.notEqual(key,'items','Unrelated source data must not block an exact-source queue');}});
  await h.route('#'+new URLSearchParams({section:'geomancy-review',kind:'questions',origin:classId}));assert.deepEqual(names(h),['Class question']);assert.ok(h.calls.includes('classes'));assert.ok(!h.calls.includes('items'));assert.ok(!h.calls.includes('spells'),'a class question does not load unrelated spell data');const source=h.document.getElementById('review-origin');assert.ok(source,'questions offer an exact reviewed-rule picker');assert.equal(source.value,classId);assert.equal(source.children.length,4,'all distinct source identities remain selectable');
  openReviewCards(h);assert.match(h.reader.textContent,/Complete class source rules/);assert.doesNotMatch(h.reader.textContent,/Complete item source rules/);await h.change('entry-view','pages');assert.equal(new URLSearchParams(h.hash.slice(1)).get('origin'),classId);assert.deepEqual(names(h),['Class question']);
  await h.change('review-origin',missingId);assert.deepEqual(names(h),['Removed question']);assert.match(h.reader.querySelector('.geomancy-review-statuses').textContent,/All pending reviews \(1\)/);await h.change('review-kind','spells');assert.equal(new URLSearchParams(h.hash.slice(1)).get('origin'),null);assert.equal(h.document.getElementById('review-origin'),null);assert.deepEqual(names(h),['Draft review']);assert.equal(JSON.stringify(data),before,'discovery filters never edit current rules or decisions');
});

test('canonical rule pages link their exact pending questions without eager review loads',async()=>{
  const {data,classId}=originQuestionFixture(),h=boot(data);await h.route('#'+new URLSearchParams({section:'classes',entryId:classId}));const queue=h.link('Pending rule questions');assert.ok(queue,'class pages link their current decision queue');const route=new URLSearchParams(queue.href.slice(1));assert.equal(route.get('kind'),'questions');assert.equal(route.get('origin'),classId);assert.ok(!h.calls.includes('geomancy-review'),'the link does not require loading all reviews in advance');queue.click();await settle();assert.deepEqual(names(h),['Class question']);assert.equal(h.document.getElementById('review-origin').value,classId);
});

test('canonical rule question links stay scoped when that rule has no pending decisions',async()=>{
  const {data}=originQuestionFixture(),id=JSON.stringify(['classes','id','quiet-class']);data.classes.push({...entry('Quiet fixture class','Base class',{description:'An unchanged complete rule.'}),entryId:id});const h=boot(data);await h.route('#'+new URLSearchParams({section:'classes',entryId:id}));h.link('Pending rule questions').click();await settle();assert.deepEqual(names(h),[],'a source without questions must not display unrelated rule decisions');assert.equal(h.document.getElementById('review-origin').value,id);assert.match(h.document.getElementById('review-origin').textContent,/no pending questions/i);
  const direct=boot(data,'',{load:key=>{assert.notEqual(key,'classes','A source with no questions needs no context fetch');assert.notEqual(key,'items');}});await direct.route('#'+new URLSearchParams({section:'geomancy-review',kind:'questions',origin:id}));assert.deepEqual(names(direct),[]);
});

test('removed-source questions stay reachable and unknown source filters remain explicitly scoped',async()=>{
  const {data,missingId}=originQuestionFixture(),missing=boot(data,'',{load:key=>{assert.notEqual(key,'classes','A declared missing source needs no context fetch');assert.notEqual(key,'items');}});await missing.route('#'+new URLSearchParams({section:'geomancy-review',kind:'questions',origin:missingId}));assert.deepEqual(names(missing),['Removed question']);openReviewCards(missing);assert.match(missing.reader.textContent,/no longer in the current compendium/);assert.match(missing.reader.textContent,/Decide Removed question <literally>/);
  const unknown=boot(data);await unknown.route('#section=geomancy-review&kind=questions&origin=unknown-source');assert.equal(unknown.document.getElementById('review-origin').value,'unknown-source');assert.deepEqual(names(unknown),[]);assert.match(unknown.document.getElementById('review-origin').textContent,/no pending questions/i);
});

test('monster rule questions show the current statblock card in list and page views',async()=>{
  const identity=JSON.stringify(['monsters','id','wax_guardian']);
  const current={...entry('Wax Guardian','Constructs',{id:'wax_guardian',meta:'Medium construct',ac:'14',hp:'22',speed:'30 ft.',
    abilities:{str:14,dex:8,con:12,int:3,wis:10,cha:1},actions:[{name:'Contain',description:'A captive takes 2d6 acid damage at the start of its turn.'}]}),entryId:identity};
  const question=entry('Guardian question','Monster rule questions',{
    review_kind:'rule-question',review_status:'needs-design',
    review_origin:{section:'monsters',entry:current.name,group:current.group,entryId:identity,source:'monsters/constructs.yaml',collection:'Monster manual'},
    review_questions:['Confirm the captive-turn timing.']});
  const h=boot({'geomancy-review':[question],monsters:[current]});
  for(const route of ['#section=geomancy-review&kind=questions','#section=geomancy-review&entry=Guardian+question&group=Monster+rule+questions']){
    await h.route(route);openReviewCards(h);
    const card=h.reader.querySelector('.geomancy-rule-context')?.querySelector('.monster-parchment');
    assert.ok(card,'Reviewed creatures should use the readable monster statblock card');
    assert.match(card.textContent,/Wax Guardian/);assert.match(card.textContent,/14/);assert.match(card.textContent,/22/);
    assert.match(card.textContent,/Contain/);assert.match(card.textContent,/start of its turn/);
  }
});

test('rule questions normalize stale draft filters before loading their current context',async()=>{
  const identity=JSON.stringify(['items','Test equipment','Paper Shield']);
  const current={...entry('Paper Shield','Test equipment',{description:'Full shield rule remains current.'}),entryId:identity};
  const question=entry('Shield question','Equipment rule questions',{
    review_kind:'rule-question',review_status:'needs-design',review_origin:{section:'items',entry:'Paper Shield',group:'Test equipment',entryId:identity,source:'items.yaml',collection:'Items'},
    review_questions:['Which shield is intended?']});
  const draft=entry('Draft Spark','Spell drafts',{lvl:'0',review_status:'draft',description:'A test draft.'});
  const data={'geomancy-review':[question,draft],items:[current]};
  const h=boot(data);
  await h.route('#section=geomancy-review&kind=spells&review=draft');openReviewCards(h);
  assert.ok(!h.calls.includes('items'));
  await h.change('review-kind','questions');openReviewCards(h);
  assert.equal(h.document.getElementById('review-status').value,'all');
  assert.ok(h.calls.includes('items'));
  assert.match(h.reader.textContent,/Full shield rule remains current/);
  const direct=boot(data);
  await direct.route('#section=geomancy-review&kind=questions&review=draft&proposed=Arcane');openReviewCards(direct);
  assert.ok(direct.calls.includes('items'),'Normalize invalid status and stale magic filter on direct links too');
  assert.match(direct.reader.textContent,/Full shield rule remains current/);
});

test('rule questions load context only for text and source-level matching cards',async()=>{
  const shieldId=JSON.stringify(['items','Test equipment','Paper Shield']),wizardId=JSON.stringify(['classes','Base class','Wizard']);
  const question=(name,section,current,group,entryId,lvl)=>entry(name,'Rule questions',{
    lvl,review_kind:'rule-question',review_status:'needs-design',review_questions:['Clarify '+name],
    review_origin:{section,entry:current,group,entryId,source:'test.yaml',collection:section}});
  const data={'geomancy-review':[question('Shield','items','Paper Shield','Test equipment',shieldId,'1'),question('Wizard','classes','Wizard','Base class',wizardId,'2')],
    items:[{...entry('Paper Shield','Test equipment',{description:'The matching shield rules.'}),entryId:shieldId}],
    classes:[{...entry('Wizard','Base class',{description:'Unrelated wizard rules.'}),entryId:wizardId}]};
  for(const hash of ['#section=geomancy-review&kind=questions&filter=Shield','#section=geomancy-review&level=1']){
    const h=boot(data,'',{load:key=>{if(key==='classes')throw Error('Unrelated data unavailable');}});
    await h.route(hash);openReviewCards(h);
    assert.ok(h.calls.includes('items'));
    assert.ok(!h.calls.includes('classes'),'Do not let unrelated context block a filtered review');
    assert.match(h.reader.textContent,/The matching shield rules/);
  }
});

test('compendium navigation keeps ODnD in the page title',async()=>{
  const h=boot();await settle();
  assert.equal(h.document.title,'Rules compendium · ODnD');
  await h.route('#section=classes&entry=Fighter&group=Base+class');
  assert.equal(h.document.title,'Fighter · ODnD');
  await h.route('#section=classes');
  assert.equal(h.document.title,'Classes · ODnD');
});

test('ordinary armor numbers remain visible together with its basic stats',async()=>{
  const h=boot({items:[entry('Local plate','Heavy armor',{'Base AC':18,bulk:9,block:2,slow:4,protection:3,properties:'physical reduction 2.'})]});
  await h.route('#section=items&entry=Local+plate&group=Heavy+armor');
  const stats=h.reader.querySelector('.stats');assert.ok(stats);
  for(const label of ['Bulk','Block','Slow','Protection'])assert.ok(stats.textContent.includes(label),label);
  assert.equal(h.document.getElementById('chapter-picker'),null);
});

test('Small infiltrator keeps its secret-door sentence continuous in the reader',async()=>{
  const feat=require('./helpers/catalog.cjs')().find(section=>section.key==='feats').entries.find(entry=>entry.name==='Small infiltrator');
  assert.ok(feat);
  const h=boot({feats:[feat]});
  await h.route('#'+new URLSearchParams({section:'feats',entryId:feat.entryId}));
  const paragraphs=h.reader.querySelectorAll('.rule-paragraph').map(node=>node.textContent);
  assert.ok(paragraphs.some(text=>text.includes('open and detect ducts, small passages, and small secret doors.')));
  assert.ok(paragraphs.some(text=>text==='You gain 5 ft of climb speed.'));
});

test('ancestry choice instructions stay before their options after name-first compilation',async()=>{
  const ancestry=require('./helpers/catalog.cjs')().find(section=>section.key==='races').entries.find(entry=>entry.name==='Dwarf');
  const h=boot({races:[ancestry]});
  await h.route('#'+new URLSearchParams({section:'races',entryId:ancestry.entryId}));
  const text=h.reader.textContent,prompt=text.indexOf('Choose 2 dwarven traits'),first=text.indexOf('Dwarven Drunkard');
  assert.ok(prompt>=0 && first>prompt,'the choice prompt must precede its option list');
});

function boot(data = {classes: classData}, initial = '', options = {}) {
  let document;
  const downloads=[],objectUrls=new Map(),openedTabs=[];
  class FixtureEvent {
    constructor(type,options={}) { this.type=type;this.cancelable=!!options.cancelable;this.bubbles=!!options.bubbles;this.defaultPrevented=false; }
    preventDefault() { if(this.cancelable)this.defaultPrevented=true; }
  }
  class Node {
    constructor(tag = '') { this.localName = tag; this.children = []; this.parentNode = null; this.listeners = {}; this.attributes = {}; this.className = ''; this.value = ''; this._text = ''; this.scrollLeft = 0; this.clientWidth = 500; if(tag==='dialog'&&options.modalUnavailable)this.showModal=undefined; }
    get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
    set textContent(value) { this._text = String(value); this.replaceChildren(); }
    get childElementCount() { return this.children.filter(n => !['#text', '#fragment'].includes(n.localName)).length; }
    get firstElementChild() { return this.children.find(n => n.localName !== '#text'); }
    get firstChild() { return this.children[0]; }
    get isConnected() { return this === document || !!this.parentNode?.isConnected; }
    get classList() { return {add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...names])].join(' '); }}; }
    append(...nodes) { for (let node of nodes) { if (typeof node === 'string') { const t = new Node('#text'); t._text = node; node = t; } if (node.localName === '#fragment') { this.append(...node.children); node.children = []; } else { node.remove(); node.parentNode = this; this.children.push(node); } } }
    replaceChildren(...nodes) { for (const child of this.children) child.parentNode = null; this.children = []; this.append(...nodes); }
    setAttribute(name, value) { this.attributes[name] = String(value);if(['href','target','rel'].includes(name))this[name]=String(value); }
    getAttribute(name) { return this.attributes[name] ?? null; }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    dispatch(type, extra = {}) {
      const event={target:this,defaultPrevented:false,cancelBubble:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.cancelBubble=true;},...extra};
      for(let node=this;node;node=/^(?:click|pointerdown|pointermove|pointerup|pointercancel)$/.test(type)?node.parentNode:null){for(const listener of node.listeners[type]||[])listener(event);if(event.cancelBubble)break;}
      if(type==='cancel'&&this.localName==='dialog'&&!event.defaultPrevented)this.close();
      return event;
    }
    dispatchEvent(event) { event.target=this;for(let node=this;node;node=event.bubbles?node.parentNode:null)for(const listener of node.listeners[event.type]||[])listener(event);return !event.defaultPrevented; }
    getBoundingClientRect() { return this.rect || {left:100,top:100,right:500,bottom:400,width:400,height:300}; }
    click(extra = {}) {
      if (this.disabled) return;
      const checkbox=this.localName==='input'&&this.type==='checkbox';
      if(checkbox)this.checked=!this.checked;
      if(this.localName==='a'&&this.download)downloads.push({name:this.download,blob:objectUrls.get(this.href)});
      const event=this.dispatch('click',extra);
      if(this.localName==='a'&&!this.download&&!event.defaultPrevented&&this.href){
        if(this.target==='_blank'||event.ctrlKey||event.metaKey||event.shiftKey||event.button===1)openedTabs.push(this.href);
        else if(this.href.startsWith('#')){location.hash=this.href;window.dispatch('hashchange');}
      }
      if(checkbox){this.dispatch('input');this.dispatch('change');}
      if(this.localName==='summary'&&this.parentNode?.localName==='details'){
        this.parentNode.open=!this.parentNode.open;this.parentNode.dispatch('toggle');
      }
    }
    focus() { document.activeElement = this; }
    select() {}
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
    remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(node => node !== this); this.parentNode = null; }
    showModal() { this.open = true; }
    close() { this.open = false; this.dispatch('close'); }
    scrollIntoView() {}
    scrollTo(value) { this.scrollLeft = value.left; this.dispatch('scroll'); }
    matches(selector) {
      if (selector.includes(',')) return selector.split(',').some(s => this.matches(s.trim()));
      if (selector === 'details:not([open])') return this.localName === 'details' && !this.open;
      const tag = selector.match(/^[\w-]+/)?.[0];
      if (tag && tag !== this.localName) return false;
      for (const match of selector.matchAll(/#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]/g)) {
        if (match[1] && this.id !== match[1]) return false;
        if (match[2] && !this.className.split(/\s+/).includes(match[2])) return false;
        if (match[3] && (!(match[3] in this.attributes) || match[4] !== undefined && this.attributes[match[3]] !== match[4])) return false;
      }
      return true;
    }
    closest(selector) { for (let node = this; node; node = node.parentNode) if (node.matches(selector)) return node; return null; }
    querySelectorAll(selector) { return this.children.flatMap(n => [...(n.matches(selector) ? [n] : []), ...n.querySelectorAll(selector)]); }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  }
  document = new Node('document');
  for (const [id, tag] of [['reader','article'], ['trail','nav'], ['search','input'], ['section-picker','select'], ['announcement','p'], ['rules-update','aside'], ['search-form','form'], ['skip','a'], ['dev-feedback','div']]) { const node = new Node(tag); node.id = id; document.append(node); }
  document.getElementById = id => document.querySelector('#' + id);
  document.createElement = tag => new Node(tag);
  document.createElementNS = (_namespace, tag) => new Node(tag);
  document.createDocumentFragment = () => new Node('#fragment');
  document.createTextNode = value => { const node = new Node('#text'); node._text = String(value); return node; };
  document.activeElement = document;
  document.body = document;
  const window = new Node('window'); window.scrollTo = () => {};
  const location = {hash: initial,href:options.url || 'https://example.test/ODnD/index.html',reloads:0,reload(){this.reloads++;}};
  const sections = Object.entries(data).map(([key, entries]) => ({key, title: key[0].toUpperCase() + key.slice(1), count: entries.length, entries: []}));
  const calls = [];
  const loaded = new Set();
  const loader = {
    onUpdate(listener){this.announceUpdate=listener;},
    ready: options.ready ? options.ready.then(() => sections) : Promise.resolve(sections),
    async loadSection(key) { calls.push(key); if (options.load) await options.load(key); const section = sections.find(s => s.key === key); section.entries = data[key]; loaded.add(key); return section; },
    async loadAll() { await Promise.all(sections.filter(s => !loaded.has(s.key)).map(s => loader.loadSection(s.key))); return sections; }
  };
  const context = vm.createContext({console, document, window, location, URLSearchParams, Intl, Event:FixtureEvent, DndCatalog: loader,DND_RULES_CONFIG:options.configuration,
    navigator:options.navigator,
    showSaveFilePicker: options.showSaveFilePicker,
    Blob,setTimeout:fn=>fn(),URL:class extends URL {static createObjectURL(blob){const url='blob:test-'+objectUrls.size;objectUrls.set(url,blob);return url;}static revokeObjectURL(url){objectUrls.delete(url);}},
    localStorage: {getItem:key=>options.storage?.get(key) || null,setItem:(key,value)=>{if(options.storageFailure)throw new Error('Storage unavailable');if(options.storage)options.storage.set(key,value);}},
    history: {replaceState(_state, _title, hash) { location.hash = hash; }},
    Option: function Option(name, value) { const node = new Node('option'); node.textContent = name; node.value = value; return node; }
  });
  if (options.manifestGlobal) context.DND_CATALOG = sections;
  if (options.portable) { context.DND_CATALOG = sections; sections.forEach(s => { s.entries = data[s.key]; }); delete context.DndCatalog; }
  vm.runInContext(orderSource, context, {filename:'entry-order.js'});
  for (const name of ['popup-dismissal.js', 'magic-categories.js', 'item-views.js', 'browse-views.js', 'rule-presentation.js', 'class-skill-tree.js', 'geomancy-review.js', 'review-feedback.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../web',name),'utf8'),context,{filename:name});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/magic-items.js'),'utf8'),context,{filename:'magic-items.js'});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/monster-editor.js'),'utf8'),context,{filename:'monster-editor.js'});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/monster-views.js'),'utf8'),context,{filename:'monster-views.js'});
  for(const name of ['creature-cr','creature-abilities','many-dudes','many-dudes-ui'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/'+name+'.js'),'utf8'),context,{filename:name+'.js'});
  vm.runInContext(source, context, {filename: 'app.js'});
  const reader = document.getElementById('reader');
  return {context, document, reader, calls, sections, downloads, openedTabs, get hash() { return location.hash; }, async route(hash) { location.hash = hash; window.dispatch('hashchange'); await settle(); }, async change(id, value) { const select = document.getElementById(id); assert(select, 'Missing '+id); select.value = value; select.dispatch('change'); window.dispatch('hashchange'); await settle(); }, link(text) { return reader.querySelectorAll('a').find(n => n.textContent === text); }};
}

const names = h => h.reader.querySelectorAll('.result-name, .monster-list-name').map(node => node.textContent);

test('one monster draw prepares each metadata record once and the next draw reads current edits',async()=>{
  const records=Array.from({length:36},(_,index)=>({...entry('Reader beast '+index,'Creatures',{meta:'Medium beast, neutral',cr:index%2?'1/4':'2',encounter_theme:'Woodlands'}),source:'monsters/reader-beasts.yaml'}));
  const h=boot({monsters:records});await h.route('#section=monsters&view=list&browse=all');
  const current=h.sections.find(section=>section.key==='monsters').entries;
  let reads=0;
  for(const record of current){let meta=record.details.meta;Object.defineProperty(record.details,'meta',{enumerable:true,configurable:true,get(){reads++;return meta;},set(value){meta=value;}});}
  for(const route of ['#section=monsters&view=list&browse=all','#section=monsters&view=pages&browse=all','#section=monsters&filter=Reader&view=list','#section=monsters&type=beast&cr=0-1&view=list']){
    reads=0;await h.route(route);
    assert.ok(reads<=current.length*2,'A draw reads each two-access authored metadata string once; observed '+reads+' reads for '+current.length+' records.');
  }
  current[0].details.meta='Large dragon, lawful good';current[0].details.cr='7';
  await h.route('#section=monsters&type=dragon&cr=6-10&view=list');
  assert.deepEqual(names(h),['Reader beast 0']);assert.match(h.reader.textContent,/CR 7/);assert.match(h.reader.textContent,/Large Dragon/);
  await h.route('#section=monsters&type=beast&cr=2&view=pages&limit=all');
  assert.ok(!names(h).includes('Reader beast 0'));assert.equal(names(h).length,17);
  await h.route('#section=monsters&entry=Reader+beast+1');
  h.reader.querySelectorAll('button').find(button=>button.textContent==='Edit statblock').click();
  const dialog=h.document.querySelector('.monster-editor-dialog');
  const input=title=>dialog.querySelectorAll('label').find(label=>label._text===title).querySelector('input');
  input('Name').value='Replacement reader fey';input('Creature summary').value='Tiny fey, chaotic good';input('Challenge').value='0';
  dialog.querySelector('form').dispatch('submit');await h.route('#section=monsters&type=fey&cr=0&view=list');
  assert.deepEqual(names(h),['Replacement reader fey']);assert.match(h.reader.textContent,/Tiny Fey/);
});

test('magic sorting prepares tradition once per candidate and keeps all shared ordering semantics fresh',async()=>{
  const groups=['Arcane spells','Oath spells','Occult spells','Mystic spells'];
  const records=Array.from({length:96},(_,index)=>entry('Reader spell '+(95-index),groups[index%groups.length],{lvl:index%5}));
  const h=boot({spells:records});await h.route('#section=spells&limit=all');
  const original=h.context.RulesConfig;let reads=0;
  h.context.RulesConfig=Object.freeze({...original,traditionName(...args){reads++;return original.traditionName(...args);}});
  await h.route('#section=spells&limit=all');
  assert.ok(reads<=records.length+groups.length+1,'Magic sort prepares tradition once per candidate rather than per comparison; observed '+reads+' reads.');
  const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
  const expected=()=>records.slice().sort((a,b)=>h.context.EntryOrder.compare(a,b,'magic-asc')||collator.compare(a.group,b.group)).map(record=>record.name);
  assert.deepEqual(names(h),expected());
  records[0].group='Arcane cantrips';records[0].details.lvl='0';records[0].name='A newly edited spell';
  await h.route('#section=spells&limit=all');assert.deepEqual(names(h),expected());assert.equal(names(h)[0],'A newly edited spell');
  const unusual=[entry('Unknown level','Arcane'),entry('Greater hex','Greater hexes',{lvl:0}),entry('A level zero','Arcane spells',{lvl:0}),entry('Zero cantrip','Arcane cantrips'),entry('Foreign tradition','Foreign spells',{lvl:1}),entry('Fractional level','Mystic',{lvl:'1.5'}),entry('Same name','Arcane',{lvl:2}),entry('Same name','Arcane spells',{lvl:2})];
  const u=boot({spells:unusual});
  for(const route of ['#section=spells&limit=all','#q=level&scope=spells&sort=magic-asc&limit=all']){
    await u.route(route);const query=route.includes('q=')?'level':'';
    const candidates=unusual.filter(record=>!query||JSON.stringify(record).toLowerCase().includes(query));
    const ordered=candidates.slice().sort((a,b)=>u.context.EntryOrder.compare(a,b,'magic-asc')||collator.compare(a.group,b.group)).map(record=>record.name);
    assert.deepEqual(names(u),ordered);
  }
});
const openReviewCards = h => { for(const card of h.reader.querySelectorAll('.geomancy-comparison-entry'))if(!card.open)card.querySelector('summary').click(); };

test('table companion home keeps three compact icon menus and direct navigation without duplicate shortcuts or filler',async()=>{
  const h=boot({classes:classData,spells:[entry('Paper ward','Arcane spells',{effect:'Complete ward effect.'})],
    monsters:[entry('Paper guardian','Constructs',{hp:22})],rules:[entry('Paper timing','Reference')],items:[entry('Paper saber','Blades')]});
  await settle();
  assert.equal(h.calls.length,0);assert.equal(h.reader.querySelector('.home-quick-access'),null);
  assert.equal(h.reader.querySelector('.home-collection-preview'),null);
  const menus=h.reader.querySelector('.shelves');assert.ok(menus);
  assert.deepEqual(menus.querySelectorAll('h2').map(node=>node.textContent),['Characters','Magic & equipment','At the table']);
  assert.equal(h.reader.querySelectorAll('.shelf').length,3);
  assert.equal(h.reader.querySelectorAll('.family-emblem').length,3);
  assert.ok(h.reader.querySelectorAll('.family-emblem').every(icon=>icon.getAttribute('aria-hidden')==='true'));
  assert.doesNotMatch(h.reader.textContent,/Characters, magic|everything you need at the table/i);
  const spells=menus.querySelectorAll('a').find(a=>a.href==='#section=spells');
  assert.equal(spells.querySelector('.panel-count').textContent,'1');
  assert.equal(spells.querySelector('.panel-count').getAttribute('aria-label'),'1 entry');
  spells.click({ctrlKey:true});assert.deepEqual(h.openedTabs,['#section=spells']);assert.equal(h.calls.length,0);
  const search=h.document.getElementById('home-search');h.document.dispatch('keydown',{key:'/'});assert.equal(h.document.activeElement?.id,'home-search');
  search.value='paper ward';search.closest('form').dispatch('submit');
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('q'),'paper ward');
  await h.route('');
  h.reader.querySelectorAll('.panel-link').find(a=>a.href==='#section=spells').click();await settle();
  assert.equal(h.hash,'#section=spells');assert.match(h.reader.textContent,/Paper ward/);
  assert.equal(h.document.querySelector('.entry-preview-dialog'),null,'Section navigation remains a full collection page');
});

test('individual entries save review requests with dialog notes and export them beside review decisions from any page',async()=>{
  const storage=new Map();
  const shield={...entry('Paper Shield','Gear',{id:'paper_shield',description:'Original shield rules.'}),source:'items/shields.yaml',entryId:'["items","id","paper_shield"]'};
  const draft={...entry('Paper Mist','Drafts',{review_status:'draft',effect:'Draft effect.'}),source:'reviews/drafts.yaml',entryId:'["geomancy-review","Drafts","Paper Mist"]'};
  const data={items:[shield],feats:[{...entry('Paper Shield','Feats'),source:'feats/paper.yaml',entryId:'["feats","Feats","Paper Shield"]'}],'geomancy-review':[draft]};
  const h=boot(data,'',{storage});
  await h.route('#section=items&entry=Paper+Shield&group=Gear');
  let control=h.reader.querySelector('.review-request');assert.ok(control,'Ordinary entries need the request checkbox');
  control.querySelector('input').click();
  const dialog=control.querySelector('dialog');assert.equal(dialog.open,true);
  dialog.querySelector('textarea').value='Is the bonus for every shield?';
  dialog.querySelectorAll('button').find(node=>node.textContent==='Save request').click();
  await h.route('#section=geomancy-review&entry=Paper+Mist&group=Drafts');
  assert.ok(h.reader.querySelector('.review-request'),'Review entries have the same request control');
  const editor=h.reader.querySelector('.review-feedback');editor.querySelector('textarea').value='Keep this pending.';editor.querySelector('textarea').dispatch('input');
  editor.querySelectorAll('input')[2].click();
  await h.route('#section=feats&entry=Paper+Shield&group=Feats');
  assert.equal(Boolean(h.reader.querySelector('.review-request').querySelector('input').checked),false,'The same title in another collection is independent');
  await h.route('#section=items&entry=Paper+Shield&group=Gear');
  assert.equal(h.reader.querySelector('.review-request').querySelector('input').checked,true);
  await h.route('#');
  const dev=h.document.getElementById('dev-feedback').querySelector('button');assert.ok(dev,'Export remains available on the home page');
  dev.click();assert.equal(h.downloads.length,1);
  const file=JSON.parse(await h.downloads[0].blob.text());
  assert.equal(file.requests.length,1);assert.equal(file.requests[0].section,'items');
  assert.equal(file.requests[0].source,'items/shields.yaml');assert.equal(file.requests[0].entryId,'["items","id","paper_shield"]');
  assert.equal(file.requests[0].notes,'Is the bonus for every shield?');
  assert.equal(file.records[0].decision,'more-review');assert.equal(file.records[0].notes,'Keep this pending.');
  const reopened=boot(data,'',{storage});await reopened.route('#section=items&entry=Paper+Shield&group=Gear');
  assert.equal(reopened.reader.querySelector('.review-request').querySelector('input').checked,true);
  assert.equal(shield.details.description,'Original shield rules.');
});

const dwarfBuilderData=()=>Object.fromEntries(require('./helpers/catalog.cjs')().filter(s=>['rules','monsters','races','items','spells'].includes(s.key)).map(s=>[s.key,s.entries]));
const dwarfBuilderRoute='#'+new URLSearchParams({section:'rules',entry:'Many Dudes — Dwarf builder'});

test('dwarf named menus alphabetize visible choices without changing defaults or tier progression',async()=>{
  const data=dwarfBuilderData(),def=data.rules.find(row=>row.details.builder?.kind==='many-dudes').details.builder;
  for(const key of ['ancestry','magic','features','examples'])def[key].reverse();
  for(const key of ['weapons','armors','shields'])def.equipment[key].reverse();
  const before=JSON.stringify(def),h=boot(data),defaults=JSON.parse(JSON.stringify(h.context.ManyDudes.defaults(def)));
  await h.route(dwarfBuilderRoute);await settle();await settle();
  const options=id=>h.document.getElementById(id).children.map(row=>row.textContent);
  const names=new Intl.Collator('en',{numeric:true,sensitivity:'base'}),ordered=rows=>[...rows].sort(names.compare);
  assert.deepEqual(options('dude-tier'),def.tiers.map(row=>row.name));
  for(const key of ['role','weapon','armor','shield']){
    assert.deepEqual(options('dude-'+key),ordered(options('dude-'+key)),key);
    assert.equal(h.document.getElementById('dude-'+key).value,defaults[key],key+' default');
  }
  for(let i=0;i<defaults.ancestry.length;i++)assert.deepEqual(options('dude-ancestry-'+i),ordered(options('dude-ancestry-'+i)));
  const examples=h.reader.querySelectorAll('.many-dudes-example').map(row=>row.textContent);
  assert.deepEqual(examples,ordered(examples));
  const tier=h.document.getElementById('dude-tier');tier.value='veteran';tier.dispatch('change');
  const role=h.document.getElementById('dude-role');role.value='caster';role.dispatch('change');
  const choices=h.context.ManyDudes.options(def,{tier:'veteran',role:'caster'});
  const expectedMagic=Array.from(choices.magic).sort((a,b)=>a.level-b.level||names.compare(a.name,b.name)).map(row=>row.name);
  assert.deepEqual(h.reader.querySelector('.many-dudes-magic').querySelectorAll('strong').map(row=>row.textContent),expectedMagic);
  const signatures=h.reader.querySelectorAll('.many-dudes-choice-group').find(row=>row.querySelector('legend')?.textContent.startsWith('Signatures'));
  const signatureNames=signatures.querySelectorAll('strong').map(row=>row.textContent);
  assert.deepEqual(signatureNames,ordered(signatureNames));
  assert.equal(JSON.stringify(def),before);
});

test('inline score arrows spend and refund points, preserve focus and save their final recipe',async()=>{
  const storage=new Map(),h=boot(dwarfBuilderData(),'',{storage});await h.route(dwarfBuilderRoute);await settle();await settle();
  assert.equal(h.document.getElementById('dude-boost-0'),null);
  assert.match(h.document.getElementById('dude-score-budget').textContent,/2 points? (?:available|remaining)/i);
  h.document.getElementById('dude-tab-traits').click();h.document.getElementById('dude-panel-traits').scrollTop=120;
  let down=h.document.getElementById('dude-score-down-cha');assert.ok(down);down.focus();down.click();
  assert.match(h.document.getElementById('dude-score-budget').textContent,/3 points? (?:available|remaining)/i);
  assert.equal(h.document.activeElement.id,'dude-score-down-cha');assert.equal(h.document.getElementById('dude-panel-traits').scrollTop,120);
  for(let i=0;i<3;i++)h.document.getElementById('dude-score-up-str').click();
  assert.match(h.document.getElementById('dude-score-budget').textContent,/0 points? (?:available|remaining)/i);
  assert.equal(h.document.getElementById('dude-score-up-con').disabled,true);
  const name=h.document.getElementById('dude-name');name.value='Point-traded guard';name.dispatch('input');
  h.reader.querySelector('[data-action="save-dude"]').click();
  const saved=h.sections.find(s=>s.key==='monsters').entries.find(row=>row.name==='Point-traded guard');assert.ok(saved);
  assert.equal(saved.details.abilities.str,18);assert.equal(saved.details.abilities.cha,9);
  assert.equal(saved.details.builder_recipe.selection.abilityAdjustments.str,3);assert.equal(saved.details.builder_recipe.selection.abilityAdjustments.cha,-1);
  const fresh=boot(dwarfBuilderData(),'',{storage});await fresh.route(dwarfBuilderRoute);await settle();await settle();
  assert.match(fresh.document.getElementById('dude-score-budget').textContent,/0 points? (?:available|remaining)/i);
  fresh.document.getElementById('dude-scores-reset').click();
  assert.match(fresh.document.getElementById('dude-score-budget').textContent,/2 points? (?:available|remaining)/i);
});

test('score arrows stop at their floor and cap and long caster sheets are marked for columns',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  h.document.getElementById('dude-score-down-cha').click();h.document.getElementById('dude-score-down-cha').click();
  assert.equal(h.document.getElementById('dude-score-down-cha').disabled,true);
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf ring mage').click();
  assert.ok(h.reader.querySelector('.many-dudes-sheet-long'));
  h.document.getElementById('dude-score-up-int').click();assert.equal(h.document.getElementById('dude-score-up-int').disabled,true);
  assert.equal(h.reader.querySelector('[data-ability="int"]').querySelector('.many-dudes-score-value').textContent,'20 / +8');
});

test('builder sheet tabs preserve active view through edits and expose separate actions, spells and items',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  const tabs=h.reader.querySelector('.many-dudes-sheet-tabs');assert.ok(tabs);
  assert.deepEqual(tabs.querySelectorAll('button').map(node=>node.textContent),['Traits','Actions','Items','Lore']);
  assert.equal(h.document.getElementById('dude-panel-traits').hidden,true);assert.equal(h.document.getElementById('dude-panel-actions').hidden,false);
  assert.equal(h.document.getElementById('dude-tab-actions').getAttribute('aria-selected'),'true');
  h.document.getElementById('dude-tab-actions').click();h.document.getElementById('dude-score-up-str').click();
  assert.equal(h.document.getElementById('dude-panel-actions').hidden,false);
  h.document.getElementById('dude-tab-actions').dispatch('keydown',{key:'ArrowRight'});
  assert.equal(h.document.activeElement.id,'dude-tab-items');assert.equal(h.document.getElementById('dude-panel-items').hidden,false);
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf ring mage').click();
  assert.equal(h.document.getElementById('dude-tab-spells').textContent,'Magic');
  h.document.getElementById('dude-tab-spells').click();assert.equal(h.document.getElementById('dude-panel-spells').hidden,false);
  assert.match(h.document.getElementById('dude-panel-spells').textContent,/Fireball/);
  assert.doesNotMatch(h.document.getElementById('dude-panel-actions').textContent,/Fireball/);
  assert.match(h.document.getElementById('dude-panel-items').textContent,/Quarterstaff|Metal breastplate/);
  assert.match(h.reader.querySelector('.many-dudes-sheet-summary').textContent,/Hit Points.*Armor Class.*Block.*Speed.*Spell slots.*Rest dice/i);
});

test('spent-slot trackers persist independently of fresh CR and reset for a different archetype',async()=>{
  const storage=new Map(),h=boot(dwarfBuilderData(),'',{storage});await h.route(dwarfBuilderRoute);await settle();await settle();
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf ring mage').click();
  const before=h.reader.querySelector('.many-dudes-cr').textContent,slot=h.document.getElementById('dude-slot-1-0');assert.ok(slot);slot.click();
  assert.equal(h.document.getElementById('dude-slot-1-0').checked,true);assert.equal(h.reader.querySelector('.many-dudes-cr').textContent,before);
  h.document.getElementById('dude-tab-spells').click();assert.ok(h.document.getElementById('dude-panel-spells').querySelector('.many-dudes-magic-category'));
  h.reader.querySelector('[data-action="save-dude"]').click();
  const saved=h.sections.find(s=>s.key==='monsters').entries.find(row=>row.name==='Dwarf ring mage');
  assert.equal(saved.details.spell_slots['1'],4);assert.deepEqual(Array.from(saved.details.builder_recipe.spentSpellSlots['1']),[0]);
  const fresh=boot(dwarfBuilderData(),'',{storage});await fresh.route(dwarfBuilderRoute);await settle();await settle();
  assert.equal(fresh.document.getElementById('dude-slot-1-0').checked,true);
  const role=fresh.document.getElementById('dude-role');role.value='priest';role.dispatch('change');
  assert.equal(fresh.document.getElementById('dude-slot-1-0').checked,false);
});

test('slot colors describe leveled spell traditions while cantrips keep their individual category',async()=>{
  const data=dwarfBuilderData();data.spells.find(row=>row.name==='Minor telekinesis').group='Mystic cantrips';
  const h=boot(data);await h.route(dwarfBuilderRoute);await settle();await settle();
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf ring apprentice').click();
  const pool=h.reader.querySelector('.many-dudes-slot-pool');assert.ok(pool.querySelector('[data-tradition="arcane"]'));assert.equal(pool.querySelector('[data-tradition="mystic"]'),null);
  assert.ok(h.document.getElementById('dude-panel-spells').querySelector('[data-tradition="mystic"]'));
});

test('builder wide mode is removed when navigating back to an ordinary entry',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  assert.match(h.reader.className,/many-dudes-page/);
  await h.route('#'+new URLSearchParams({section:'races',entry:'Dwarf'}));assert.doesNotMatch(h.reader.className,/many-dudes-page/);
});

test('dwarf builder shows its starting statblock and adaptations beside the live sheet',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  let evidence=h.reader.querySelector('.many-dudes-benchmark');assert.ok(evidence);
  assert.match(evidence.textContent,/Guard/);assert.match(evidence.textContent,/source CR.*1\/8/i);
  assert.ok(evidence.querySelector('a').href.includes('SRD_CC_v5.1.pdf'));
  const role=h.document.getElementById('dude-role');role.value='caster';role.dispatch('change');
  evidence=h.reader.querySelector('.many-dudes-benchmark');assert.match(evidence.textContent,/Dwarf rune apprentice/);
  assert.ok(evidence.querySelector('a').href.includes('koboldpress.com'));
  assert.match(evidence.textContent,/already.*dwarf|dwarf.*already/i);
  assert.match(evidence.textContent,/recalculated|re-estimated/i);
});

test('Siegebreaker example uses editable score points and a selectable stance',async()=>{
  const storage=new Map(),h=boot(dwarfBuilderData(),'',{storage});await h.route(dwarfBuilderRoute);await settle();await settle();
  const example=h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf Siegebreaker build');assert.ok(example);example.click();
  assert.equal(h.reader.querySelector('[data-ability="str"]').querySelector('.many-dudes-score-value').textContent,'20');
  assert.equal(h.document.getElementById('dude-feature-iron-stance').checked,true);
  let preview=h.reader.querySelector('.many-dudes-preview');assert.match(preview.textContent,/Iron Stance/);
  h.document.getElementById('dude-score-down-str').click();h.document.getElementById('dude-score-down-str').click();
  preview=h.reader.querySelector('.many-dudes-preview');assert.equal(preview.querySelector('[data-ability="str"]').querySelector('.many-dudes-score-value').textContent,'18');
  const stance=h.document.getElementById('dude-feature-iron-stance');stance.checked=false;stance.dispatch('change');
  assert.doesNotMatch(h.reader.querySelector('.many-dudes-preview').textContent,/Iron Stance/);
  h.reader.querySelector('[data-action="save-dude"]').click();
  const saved=h.sections.find(s=>s.key==='monsters').entries.find(row=>row.name==='Dwarf Siegebreaker build');assert.ok(saved);assert.equal(saved.details.abilities.str,18);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.details.builder_recipe.selection.abilityAdjustments)),{dex:2,con:4});
  const fresh=boot(dwarfBuilderData(),'',{storage});await fresh.route(dwarfBuilderRoute);await settle();await settle();
  assert.equal(fresh.reader.querySelector('[data-ability="str"]').querySelector('.many-dudes-score-value').textContent,'18');assert.match(fresh.reader.querySelector('[data-ability="con"]').querySelector('.many-dudes-score-value').textContent,/^20(?: \/ [+-]\d+)?$/);
  assert.equal(fresh.reader.querySelector('[data-action="save-dude"]').disabled,false);
});
test('dwarf builder loads its rules dependencies and offers a live bounded draft',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  assert.ok(h.reader.querySelector('.many-dudes-builder'),'interactive builder must mount');
  assert.ok(h.reader.querySelector('.many-dudes-preview').querySelector('.monster-parchment'));
  assert.equal(h.document.getElementById('dude-weapon').children.length,3);
  assert.ok(h.reader.textContent.includes('Estimated CR'));
  for(const key of ['races','items','spells','monsters'])assert.ok(h.calls.includes(key));
});

test('dwarf archetype controls bound magic choices and retain an intentionally empty selection',async()=>{
  const storage=new Map(),h=boot(dwarfBuilderData(),'',{storage});await h.route(dwarfBuilderRoute);await settle();await settle();
  const role=h.document.getElementById('dude-role');
  assert.equal(role.closest('label').querySelector('span').textContent,'Archetype');
  assert.equal(h.document.getElementById('dude-magic-shield'),null,'martial archetypes have no spell checklist');
  role.value='caster';role.dispatch('change');
  const group=h.reader.querySelector('.many-dudes-magic');assert.ok(group);
  assert.match(group.querySelector('legend').textContent,/3\s*\/\s*3/);
  assert.equal(h.document.getElementById('dude-spell'),null,'one basic-spell dropdown cannot replace several chosen effects');
  assert.equal(h.document.getElementById('dude-magic-flash-freeze').disabled,true);
  h.document.getElementById('dude-magic-force-strike').click();
  assert.equal(h.document.getElementById('dude-magic-flash-freeze').disabled,false);
  h.document.getElementById('dude-magic-flash-freeze').click();
  const card=h.document.getElementById('dude-magic-flash-freeze').closest('label');
  assert.match(card.textContent,/Action.*level 1|level 1.*Action/i);assert.match(card.textContent,/Constitution.*2d6.*cold/i);
  for(const id of ['ice-spike','shield','flash-freeze'])h.document.getElementById('dude-magic-'+id).click();
  assert.match(h.reader.querySelector('.many-dudes-magic').querySelector('legend').textContent,/0\s*\/\s*3/);
  const name=h.document.getElementById('dude-name');name.value='Unenchanted ring worker';name.dispatch('input');
  h.reader.querySelector('[data-action="save-dude"]').click();
  const saved=h.sections.find(s=>s.key==='monsters').entries.find(row=>row.name==='Unenchanted ring worker');assert.ok(saved);
  assert.deepEqual(Array.from(saved.details.builder_recipe.selection.magic),[]);
  const fresh=boot(dwarfBuilderData(),'',{storage});await fresh.route(dwarfBuilderRoute);await settle();await settle();
  assert.equal(fresh.reader.querySelector('.many-dudes-magic').querySelectorAll('input').filter(node=>node.checked).length,0);
  assert.equal(fresh.document.getElementById('dude-magic-shield').checked,false);
  const newRole=fresh.document.getElementById('dude-role');newRole.value='priest';newRole.dispatch('change');
  assert.equal(fresh.document.getElementById('dude-magic-bless').checked,true);
  assert.equal(fresh.document.getElementById('dude-magic-heal').checked,true);
  assert.equal(fresh.document.getElementById('dude-magic-shield'),null);
});

test('dwarf magic comparison choices persist exact target, recovery and Shield assumptions',async()=>{
  const storage=new Map(),h=boot(dwarfBuilderData(),'',{storage});await h.route(dwarfBuilderRoute);await settle();await settle();
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf ring mage').click();
  assert.match(h.reader.querySelector('.many-dudes-magic').querySelector('legend').textContent,/7\s*\/\s*7/);
  assert.match(h.reader.querySelector('.many-dudes-slots').textContent,/level 1.*4/i);
  assert.match(h.reader.querySelector('.many-dudes-slots').textContent,/level 2.*3/i);
  assert.match(h.reader.querySelector('.many-dudes-slots').textContent,/level 3.*3/i);
  assert.equal(h.document.getElementById('dude-routine'),null,'recovery choice requires selected healing');
  let targets=h.document.getElementById('dude-area-targets');assert.ok(targets);assert.equal(targets.children.length,6);
  targets.value='3';targets.dispatch('change');
  h.document.getElementById('dude-use-shield').click();
  assert.equal(h.document.getElementById('dude-use-shield').checked,false);
  h.reader.querySelector('[data-action="save-dude"]').click();
  let saved=h.sections.find(s=>s.key==='monsters').entries.find(row=>row.name==='Dwarf ring mage');assert.ok(saved);
  assert.equal(saved.details.builder_recipe.selection.areaTargets,3);assert.equal(saved.details.builder_recipe.selection.useShield,false);
  assert.match(h.reader.querySelector('.many-dudes-estimate').textContent,/3 enemy targets/);
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf Brew priest').click();
  assert.equal(h.document.getElementById('dude-use-shield'),null,'Brew magic grants no Shield reaction');
  assert.equal(h.document.getElementById('dude-area-targets'),null,'support ranges are not damage areas');
  const routine=h.document.getElementById('dude-routine');assert.ok(routine);routine.value='recovery';routine.dispatch('change');
  h.reader.querySelector('[data-action="save-dude"]').click();
  saved=h.sections.find(s=>s.key==='monsters').entries.find(row=>row.name==='Dwarf Brew priest');assert.equal(saved.details.builder_recipe.selection.routine,'recovery');
  assert.match(h.reader.querySelector('.many-dudes-estimate').textContent,/Round 1: Greater heal/);
  const fresh=boot(dwarfBuilderData(),'',{storage});await fresh.route(dwarfBuilderRoute);await settle();await settle();
  assert.equal(fresh.document.getElementById('dude-routine').value,'recovery');
});

test('changing dwarf archetype clears a signature even when the new archetype also permits it',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf Siegebreaker build').click();
  assert.equal(h.document.getElementById('dude-feature-iron-stance').checked,true);
  const role=h.document.getElementById('dude-role');role.value='ranged';role.dispatch('change');
  assert.equal(h.document.getElementById('dude-feature-iron-stance').checked,false);
  assert.equal(h.document.getElementById('dude-name').value,'Dwarf Siegebreaker build');
  h.reader.querySelector('[data-action="save-dude"]').click();assert.equal(h.sections.find(s=>s.key==='monsters').entries.find(row=>row.name==='Dwarf Siegebreaker build').details.builder_recipe.selection.abilityAdjustments.str,2);
});

test('dwarf source powers show their costs and expected self-damage without invented spell slots',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf Firecracker').click();
  const card=h.document.getElementById('dude-magic-combustion-wave').closest('label');
  assert.match(card.textContent,/Action/i);assert.match(card.textContent,/including the firecracker/i);assert.match(card.textContent,/Recharge 5–6/);
  assert.match(h.reader.querySelector('.many-dudes-slots').textContent,/no spell slots/i);
  const metric=h.reader.querySelector('.many-dudes-estimate').textContent.match(/Expected self-damage:\s*([\d.]+)/i);
  assert.ok(metric,'the comparison exposes the selected wave\'s own damage');assert.ok(Number(metric[1])>0);
});

test('strong dwarf builds display and save an extrapolated CR instead of losing the result',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf ring mage').click();
  let targets=h.document.getElementById('dude-area-targets');targets.value='6';targets.dispatch('change');
  const estimate=h.reader.querySelector('.many-dudes-estimate');
  assert.match(estimate.querySelector('.many-dudes-cr').textContent,/≈ \d/);
  assert.doesNotMatch(estimate.textContent,/Outside comparison range|Offense unrated/);
  assert.match(estimate.textContent,/extrapolat/i);
  h.reader.querySelector('[data-action="save-dude"]').click();
  const saved=h.sections.find(s=>s.key==='monsters').entries.find(row=>row.name==='Dwarf ring mage');
  assert.match(saved.details.cr,/^\d+$/);assert.match(saved.details.cr_estimate,/extrapolat/i);
});

test('signature feedback exposes numeric changes inside one CR band and unpriced situational defenses',async()=>{
  const h=boot(dwarfBuilderData());await h.route(dwarfBuilderRoute);await settle();await settle();
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf ring mage').click();
  const withRating=h.reader.querySelector('.many-dudes-cr').textContent,withMetrics=h.reader.querySelector('.many-dudes-comparison-metrics').textContent;
  const impact=h.reader.querySelector('.many-dudes-signature-impact');assert.ok(impact);
  assert.match(impact.textContent,/Bonded Staff/);assert.match(impact.textContent,/damage.*per round/i);assert.match(impact.textContent,/rounded|same CR/i);
  h.document.getElementById('dude-feature-bonded-focus').click();
  assert.equal(h.reader.querySelector('.many-dudes-cr').textContent,withRating,'The damage change need not cross a rounded rating band.');
  assert.notEqual(h.reader.querySelector('.many-dudes-comparison-metrics').textContent,withMetrics);
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf Siegebreaker build').click();
  assert.match(h.reader.querySelector('.many-dudes-signature-impact').textContent,/Iron Stance.*situational.*not.*numeric/i);
});

test('unused signature bonuses are distinguished from resistance modeled in self-damage',async()=>{
  const data=dwarfBuilderData();
  data.rules.find(row=>row.details.builder?.kind==='many-dudes').details.builder.examples.find(row=>row.name==='Dwarf ring mage').selection.magic=[];
  const h=boot(data);await h.route(dwarfBuilderRoute);await settle();await settle();
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf ring mage').click();
  assert.match(h.reader.querySelector('.many-dudes-signature-impact').textContent,/Bonded Staff.*no numeric change.*matching attack or spell/i);
  h.reader.querySelectorAll('button').find(node=>node.textContent==='Dwarf Firecracker').click();
  assert.match(h.reader.querySelector('.many-dudes-signature-impact').textContent,/Fire Hardened.*equivalent HP \+[1-9]/);
  assert.match(h.reader.querySelector('.many-dudes-signature-impact').textContent,/self-damage.*resistance benefits remain situational/i);
});

test('dwarf builder saves multiple creatures, updates the selected save and reopens its recipe',async()=>{
  const storage=new Map(),h=boot(dwarfBuilderData(),'',{storage});await h.route(dwarfBuilderRoute);await settle();await settle();
  const name=h.document.getElementById('dude-name');assert.ok(name);name.value='Copper gate watch';name.dispatch('input');
  h.reader.querySelector('[data-action="save-dude"]').click();
  assert.equal(h.sections.find(s=>s.key==='monsters').entries.filter(e=>e.name==='Copper gate watch').length,1);
  name.value='Copper gate captain';name.dispatch('input');h.reader.querySelector('[data-action="save-dude"]').click();
  let saved=h.sections.find(s=>s.key==='monsters').entries.filter(e=>e.details.builder_recipe?.builderId==='dwarves');
  assert.equal(saved.length,1);assert.equal(saved[0].name,'Copper gate captain');assert.ok(saved[0].details.cr);
  name.value='Copper gate archer';name.dispatch('input');h.reader.querySelector('[data-action="save-copy-dude"]').click();
  saved=h.sections.find(s=>s.key==='monsters').entries.filter(e=>e.details.builder_recipe?.builderId==='dwarves');assert.equal(saved.length,2);
  const fresh=boot(dwarfBuilderData(),'',{storage});await fresh.route(dwarfBuilderRoute);await settle();await settle();
  assert.equal(fresh.reader.querySelectorAll('.many-dudes-saved-row').length,2);
  assert.equal(fresh.document.getElementById('dude-name').value,'Copper gate archer');
  assert.equal(fresh.reader.querySelector('[data-action="save-dude"]').disabled,false);
});

test('dwarf draft export is resolved YAML without saving and names remain plain text',async()=>{
  const storage=new Map(),h=boot(dwarfBuilderData(),'',{storage});await h.route(dwarfBuilderRoute);await settle();await settle();
  const name=h.document.getElementById('dude-name');assert.ok(name);name.value='<img src=x onerror=alert(1)> dwarf';name.dispatch('input');
  const before=h.sections.find(s=>s.key==='monsters').entries.length;
  h.reader.querySelector('[data-action="export-dude"]').click();assert.equal(h.downloads.length,1);
  const data=h.context.MonsterEditor.parseYaml(await h.downloads[0].blob.text());assert.equal(data.entries.length,1);
  assert.equal(data.entries[0].name,name.value);assert.ok(data.entries[0].hp);assert.ok(data.entries[0].ac);assert.ok(data.entries[0].actions.length);
  assert.equal(h.sections.find(s=>s.key==='monsters').entries.length,before);
  assert.equal(h.reader.querySelectorAll('img').length,0);
});

for(const mode of ['draft','saved','edited YAML'])test('dwarf '+mode+' export roundtrip preserves builder editing and freeform protection',async()=>{
  const source=boot(dwarfBuilderData(),'',{storage:new Map()});await source.route(dwarfBuilderRoute);await settle();await settle();
  const name=source.document.getElementById('dude-name');name.value='Exported copper guard';name.dispatch('input');
  source.document.getElementById('dude-score-up-str').click();
  if(mode==='saved')source.reader.querySelector('[data-action="save-dude"]').click();
  source.reader.querySelector('[data-action="export-dude"]').click();assert.equal(source.downloads.length,1);
  let yaml=await source.downloads[0].blob.text();
  const exported=source.context.MonsterEditor.parseYaml(yaml).entries[0];
  if(mode==='edited YAML'){
    exported.hp='999';exported.notes=['Campaign changes kept after import.'];
    yaml=source.context.MonsterEditor.stringifyYaml({section:'monsters',entries:[exported]});
  }
  const destination=boot(dwarfBuilderData(),'',{storage:new Map()});await destination.route('#section=monsters');
  const tools=destination.reader.querySelector('.monster-tools'),family=tools.querySelector('select');family.value='monsters/new-creatures.yaml';family.dispatch('change');
  const file=tools.querySelectorAll('input').find(node=>node.accept==='.yaml,.yml');file.files=[{name:'new-creatures.yaml',text:async()=>yaml}];file.dispatch('change');await settle();await settle();
  const section=destination.sections.find(row=>row.key==='monsters'),imported=section.entries.find(row=>row.name==='Exported copper guard');assert.ok(imported,'the public YAML import creates the resolved creature');
  assert.equal(imported.details.abilities.str,exported.abilities.str);assert.equal(typeof imported.details.abilities.str,'number');
  await destination.route(dwarfBuilderRoute);await settle();await settle();
  const row=destination.reader.querySelectorAll('.many-dudes-saved-row').find(node=>node.textContent.includes('Exported copper guard'));assert.ok(row);
  row.querySelector('button').click();
  const update=destination.reader.querySelector('[data-action="save-dude"]');
  if(mode==='edited YAML'){
    assert.equal(update.disabled,true,'genuine YAML changes still prevent regenerating over the imported sheet');update.click();
    assert.match(destination.reader.querySelector('.many-dudes-status').textContent,/outside.*builder|freeform/i);
    assert.equal(section.entries.find(row=>row.details.id===imported.details.id).details.hp,'999');
    assert.deepEqual(JSON.parse(JSON.stringify(section.entries.find(row=>row.details.id===imported.details.id).details.notes)),['Campaign changes kept after import.']);return;
  }
  assert.equal(update.disabled,false,'an unchanged export must remain editable after import');
  const editedName=destination.document.getElementById('dude-name');editedName.value='Updated copper guard';editedName.dispatch('input');update.click();
  const updated=section.entries.filter(row=>row.details.id===imported.details.id);assert.equal(updated.length,1);assert.equal(updated[0].name,'Updated copper guard');
  assert.equal(updated[0].details.abilities.str,exported.abilities.str);
  assert.equal(section.entries.some(row=>row.name==='Exported copper guard'),false,'Update replaces the imported save rather than adding a second creature');
});

test('reopening a dwarf with freeform statblock edits protects those edits from regeneration',async()=>{
  const storage=new Map(),h=boot(dwarfBuilderData(),'',{storage});await h.route(dwarfBuilderRoute);await settle();await settle();
  let name=h.document.getElementById('dude-name');name.value='Original hold guard';name.dispatch('input');h.reader.querySelector('[data-action="save-dude"]').click();
  const section=h.sections.find(s=>s.key==='monsters'),saved=section.entries.find(e=>e.name==='Original hold guard');
  h.context.MonsterEditor.save(section,saved,{...saved,name:'Renamed guard',details:{...saved.details,description:'Campaign lore',encounter_theme:'City watch'}});
  await h.route('#section=monsters');await h.route(dwarfBuilderRoute);await settle();await settle();
  assert.equal(h.document.getElementById('dude-name').value,'Renamed guard');
  assert.equal(h.reader.querySelector('[data-action="save-dude"]').disabled,true);
  assert.match(h.reader.querySelector('.many-dudes-status').textContent,/outside.*builder|freeform/i);
  assert.equal(section.entries.find(e=>e.name==='Renamed guard').details.description,'Campaign lore');
});

test('a missing dwarf equipment reference shows the actual failure instead of draft ready',async()=>{
  const data=dwarfBuilderData();data.items=data.items.filter(e=>e.name!=='Leather armor');
  const h=boot(data);await h.route(dwarfBuilderRoute);await settle();await settle();
  assert.match(h.reader.querySelector('.many-dudes-status').textContent,/Cannot build.*Leather armor/);
  assert.equal(h.reader.querySelector('[data-action="save-dude"]').disabled,true);
});

test('grouped class upgrades open independently, leave ordinary choices visible and print in full', async()=>{
  const sections=[{heading:'Training',view:'grouped-upgrades',body:'Original printed options.',reader_groups:[
    {body:'Choose your next step.'},
    {heading:'Dawn',body:'* Morning - See.\n* Light - Shine.'},
    {heading:'Dusk',body:'* Twilight - Hide.'},
    {body:'Noon\n* Guard - Stand firm.'}
  ]},{heading:'Other training',body:'Plain\n\n  * Step - Unchanged.'}];
  const before=JSON.stringify(sections),h=boot({classes:[entry('Guide','Base class',{sections})]});
  await h.route('#section=classes&entry=Guide&group=Base+class');
  const groups=h.reader.querySelectorAll('.upgrade-group');
  assert.deepEqual(groups.map(group=>group.querySelector('summary').textContent),['Dawn','Dusk']);
  const groupFor=name=>groups.find(group=>group.querySelector('summary').textContent===name);
  const dawn=groupFor('Dawn'),dusk=groupFor('Dusk');
  assert.ok(groups.every(group=>!group.open));
  assert.deepEqual(dawn.querySelectorAll('li').map(item=>item.textContent),['Morning - See.','Light - Shine.']);
  assert.match(dusk.textContent,/Twilight - Hide/);
  assert.doesNotMatch(dusk.textContent,/Guard|Noon|Morning|Light/);
  assert.doesNotMatch(h.reader.textContent,/Original printed options/);
  assert.match(h.reader.textContent,/Choose your next step.*Noon.*Guard - Stand firm.*Step - Unchanged/s);
  dawn.open=true;
  assert.ok(!dusk.open);
  h.context.window.dispatch('beforeprint');
  assert.ok(groups.every(group=>group.open));
  h.context.window.dispatch('afterprint');
  assert.ok(dawn.open && !dusk.open);
  assert.equal(JSON.stringify(sections),before);
});

test('a class reader tree separates each skill rule and retains distinct prerequisite branches', async()=>{
  const fighter=entry('Fighter','Base class',{sections:[{heading:'Fighting skills',view:'skill-tree',body:'Original printed tree.',reader_tree:{intro:'Choose two skills.',nodes:[
    {name:'Armor',rules:'Armor - Gain +1 AC.',parent:null},
    {name:'Heavy armor',rules:'Heavy armor - Gain 1 Block.',parent:0},
    {name:'Make do',rules:'Make do - Craft an item.\n * Smith tools - Create a trap.',parent:null},
    {name:'Training',rules:'Training - First rule.',parent:2},
    {name:'Training',rules:'Training - Later rule.',parent:3}
  ]}}]});
  const h=boot({classes:[fighter]});await h.route('#section=classes&entry=Fighter&group=Base+class');
  const tree=h.reader.querySelector('.class-skill-tree');assert.ok(tree);
  const skills=tree.querySelectorAll('.skill-tree-rule');assert.equal(skills.length,5);
  assert.equal(skills[0].querySelector('summary').textContent,'Armor');
  assert.match(skills[0].textContent,/Gain \+1 AC/);assert.doesNotMatch(skills[0].textContent,/Gain 1 Block/);
  assert.match(skills[2].textContent,/Smith tools.*Create a trap/s);
  assert.equal(skills[3].querySelector('summary').textContent,'Training');
  assert.equal(skills[4].querySelector('summary').textContent,'Training');
  assert.match(skills[4].textContent,/Later rule/);assert.doesNotMatch(tree.textContent,/Original printed tree/);
});

test('tree connectors shrink with the layout instead of preserving their own old overflow',async()=>{
  const fighter=entry('Fighter','Base class',{sections:[{heading:'Skills',body:'Printed tree.',reader_tree:{intro:'Choose skills.',nodes:[
    {name:'Armor',rules:'Armor - Gain AC.',parent:null},{name:'Heavy',rules:'Heavy - Gain Block.',parent:0}
  ]}}]});
  const h=boot({classes:[fighter]});await h.route('#section=classes&entry=Fighter&group=Base+class');
  const tree=h.reader.querySelector('.class-skill-tree'),canvas=tree.querySelector('.skill-tree-canvas'),svg=tree.querySelector('svg');
  canvas.getBoundingClientRect=()=>({left:0,top:0,width:1400,height:615});
  Object.assign(canvas,{clientWidth:1400,clientHeight:615,scrollWidth:1960,scrollHeight:4271});
  tree.querySelectorAll('.skill-tree-rule').forEach((rule,index)=>{rule.getBoundingClientRect=()=>({left:index*280,right:index*280+240,top:0,width:240,height:44});});
  tree.dispatch('toggle');assert.equal(svg.getAttribute('width'),'1400');assert.equal(svg.getAttribute('height'),'615');
  canvas.clientHeight=300;canvas.scrollHeight=615;tree.dispatch('toggle');assert.equal(svg.getAttribute('height'),'300');
});

test('skill trees alphabetize sibling branches without changing prerequisites or source nodes',async()=>{
  const nodes=[
    {name:'Z training',rules:'Z training - Root rule.',parent:null},
    {name:'zebra 10',rules:'zebra 10 - Tenth rule.',parent:0},
    {name:'Zebra 2',rules:'Zebra 2 - Second rule.',parent:0},
    {name:'Alpha',rules:'Alpha - Child rule.',parent:0},
    {name:'A training',rules:'A training - Other root rule.',parent:null}
  ],before=JSON.stringify(nodes);
  const fighter=entry('Fighter','Base class',{sections:[{heading:'Skills',body:'Printed tree.',reader_tree:{intro:'Choose skills.',nodes}}]});
  const h=boot({classes:[fighter]});await h.route('#section=classes&entry=Fighter&group=Base+class');
  const tree=h.reader.querySelector('.class-skill-tree');
  assert.deepEqual(tree.querySelectorAll('.skill-tree-rule').map(node=>node.querySelector('summary').textContent),['A training','Z training','Alpha','Zebra 2','zebra 10']);
  const branches=tree.querySelector('.skill-tree-branches').querySelectorAll('button');
  assert.deepEqual(branches.map(node=>node.textContent),['All branches','A training','Z training']);
  tree.querySelector('.skill-tree-canvas').getBoundingClientRect=()=>({width:0});
  branches[2].click();
  const roots=tree.querySelector('.skill-tree-roots').children;
  assert.equal(roots[0].hidden,true);assert.equal(roots[1].hidden,false);
  assert.equal(JSON.stringify(nodes),before);
});

test('named spell upgrades show original prose, support search and hide source keys', async () => {
  const spell = entry('Fixture cantrip','Arcane cantrips',{lvl:0,effect:'Fixture effect.',upgrades:'Intro line.\n\n* First printed rule.\n\nMore text.\n* Named opener. Original wording.'});
  spell.spellUpgrades = {meta:{id:'hidden-list-key',name:'Arcane variations',desc:'Intro line.'},items:[
    {id:'hidden-item-key',name:'Bright echo',desc:'First printed rule.\n\nMore text.',excludes:['opaque-option']},
    {id:'other-item-key',name:'Named opener',desc:'Named opener. Original wording.'}
  ]};
  const h=boot({spells:[spell]});
  await h.route('#section=spells&entry=Fixture+cantrip&group=Arcane+cantrips');
  assert.ok(h.reader.querySelectorAll('h2').some(node=>node.textContent==='Arcane variations'));
  assert.match(h.reader.textContent,/Intro line\..*Bright echo.*First printed rule\..*More text\./s);
  assert.equal((h.reader.textContent.match(/Named opener/g) || []).length,1);
  assert.doesNotMatch(h.reader.textContent,/hidden-item-key|hidden-list-key|opaque-option/);
  await h.route('#q=Bright+echo');
  assert.deepEqual(names(h),['Fixture cantrip']);
});

test('named spell upgrades sort naturally while keeping complete rules and source order intact',async()=>{
  const spell=entry('Fixture spell','Arcane cantrips',{lvl:0,upgrades:'Original prose.'});
  spell.spellUpgrades={meta:{name:'Variations',desc:'Choose one.'},items:[
    {name:'Z echo 10',desc:'Tenth complete rule.\n\nIts nested restriction.'},
    {name:'z echo 2',desc:'Second complete rule.'},
    {name:'Alpha',desc:'Alpha. Keep the printed opening.'}
  ]};
  const before=JSON.stringify(spell),h=boot({spells:[spell]});
  await h.route('#section=spells&entry=Fixture+spell&group=Arcane+cantrips');
  const options=h.reader.querySelectorAll('.spell-upgrade-option');
  assert.deepEqual(options.map(node=>node.textContent),['Alpha. Keep the printed opening.','z echo 2Second complete rule.','Z echo 10Tenth complete rule.Its nested restriction.']);
  assert.equal(JSON.stringify(spell),before);
});

test('summon links with an entry ID use the matching creature when names collide', async () => {
  const spell = entry('Call doubles','Arcane spells',{lvl:1,summons:[{monster:'Twin',entryId:'second-creature'}]});
  const first={...entry('Twin','First family',{hp:14}),entryId:'first-creature'};
  const second={...entry('Twin','Second family',{hp:97}),entryId:'second-creature'};
  const h=boot({spells:[spell],monsters:[first,second]});
  await h.route('#section=spells&entry=Call+doubles');
  const card=h.reader.querySelector('.summon-card');
  assert.match(card.textContent,/97/);
  assert.doesNotMatch(card.textContent,/14/);
  assert.match(h.link('Twin').href,/Second\+family/);
});

test('Geomancy source review stays separate and supports numeric source levels and expandable reading', async () => {
  const sourceSpells = [entry('Genesis','11th level',{level:11,description:'Original demiplane rules.'}),entry('Breeze Whisper','Cantrips',{level:0,description:'Original cantrip rules.'}),entry('Worldshaper','10th level',{level:10,description:'Original world rules.'}),entry('Thorn Spitter','7th level',{level:7,description:'Original plant rules.'})];
  const h = boot({spells:[entry('Current spell','Arcane spells',{lvl:1})],'geomancy-review':sourceSpells});
  await h.route('#section=geomancy-review');
  assert.match(h.reader.querySelector('.geomancy-review-note').textContent,/Pending reviews/);
  assert(h.reader.querySelector('.comparison-list'));
  assert.deepEqual(names(h),['Breeze Whisper','Thorn Spitter','Worldshaper','Genesis']);
  assert.deepEqual(h.document.getElementById('spell-level').children.map(n=>n.value),['','0','7','10','11']);
  await h.change('spell-level','0');
  assert.deepEqual(names(h),['Breeze Whisper']);
  await h.route('#section=geomancy-review&entry=Genesis&group=11th+level');
  assert(h.reader.querySelector('.geomancy-review-note'));
  assert.match(h.reader.textContent,/Original demiplane rules/);
  await h.route('#section=spells');
  assert.deepEqual(names(h),['Current spell']);
  assert.equal(h.link('Pending reviews').href,'#section=geomancy-review');
});

test('monster type and fractional CR filters combine with search and preserve display settings', async () => {
  const h = boot({monsters:[
    entry('Ash wolf','Wilderness',{meta:'Medium beast, unaligned',cr:'1/4',hp:'11'}),
    entry('Ash dragon','Dragons',{meta:'Large dragon, neutral',cr:'5',hp:'100'}),
    entry('Ash mystery','Wilderness',{meta:'Small beast',hp:'8'})
  ]});
  await h.route('#section=monsters&view=list');
  assert.equal(h.reader.querySelectorAll('.monster-disclosure').length,3);
  const beastChip = h.reader.querySelectorAll('.monster-type-chip').find(chip => chip.textContent === 'Beast');
  await h.route(beastChip.href); assert.deepEqual(names(h),['Ash wolf','Ash mystery']);
  await h.change('monster-cr','1/4'); assert.deepEqual(names(h),['Ash wolf']);
  const search=h.document.getElementById('section-search');search.value='ash';search.dispatch('input');await settle();
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('cr'),'1/4');
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('type'),'beast');
  await h.change('entry-view','pages');assert(h.reader.querySelector('.results'));assert.deepEqual(names(h),['Ash wolf']);
  await h.change('monster-cr','unknown');assert.deepEqual(names(h),['Ash mystery']);
  await h.route('#section=monsters&type=dragon&cr=2-5');assert.deepEqual(names(h),['Ash dragon']);
});

test('expandable monster rows render on first open, expand independently, and remember opened entries', async () => {
  const h=boot({monsters:[entry('Wolf','Beasts',{meta:'Medium beast',hp:'11',abilities:{str:'12'},actions:[{name:'Bite',description:'Bite rules'}]}),entry('Bear','Beasts',{meta:'Large beast',hp:'34',actions:[{name:'Claw',description:'Claw rules'}]})]});
  await h.route('#section=monsters&view=list');assert.equal(h.reader.querySelectorAll('.monster-parchment').length,0);
  let rows=h.reader.querySelectorAll('.monster-disclosure');rows[0].open=true;rows[0].dispatch('toggle');
  assert.equal(h.reader.querySelectorAll('.monster-parchment').length,1);
  rows[1].open=true;rows[1].dispatch('toggle');assert.equal(h.reader.querySelectorAll('.monster-parchment').length,2);
  assert(rows[0].open&&rows[1].open);
  await h.change('entry-sort','challenge-desc');
  rows=h.reader.querySelectorAll('.monster-disclosure');assert(rows.every(row=>row.open));
  assert.equal(h.reader.querySelectorAll('.monster-parchment').length,2);
  assert.ok(h.reader.querySelectorAll('[data-ability="str"]').some(cell=>cell.querySelector('dd').textContent==='12'));
  assert(h.reader.querySelectorAll('a').some(link=>link.textContent==='Open monster page'));
});

test('monster spell popups keep the monster route and selected tab while showing complete current rules',async()=>{
  const spell=entry('Paper ward','Arcane spells',{lvl:2,casting:'One full action',range:'Touch one willing creature',duration:'Until the next sunrise',components:['Voice','A silver feather'],effect:'Keep every step. <img src=x onerror=alert(1)> '.repeat(40),upgrades:'Printed upgrades.',higher_levels:'Spend the higher slot and keep its complete cost.',summons:[{monster:'Paper familiar',notes:'Keep its control rules.'}]});
  spell.spellUpgrades={meta:{name:'Ward variations',desc:'Choose at the printed levels.'},items:[{name:'Wide ward',desc:'Guard every named ally.',level:4},{name:'Lasting ward',desc:'Keep the original duration limit.',level:6}]};
  spell.relatedEntries=[{section:'rules',name:'Paper guide',group:'Reference'}];spell.source='spells/paper.yaml';
  const monster=entry('Paper mage','Wizards',{hp:22,spellcasting:'The mage can cast Paper ward.',spell_references:[{name:spell.name,group:spell.group}]}),before=JSON.stringify(spell);
  const h=boot({monsters:[monster,entry('Paper familiar','Wizards',{hp:3})],spells:[spell],rules:[entry('Paper guide','Reference')]});
  const hash='#section=monsters&entry=Paper+mage&group=Wizards';await h.route(hash);
  const card=h.reader.querySelector('.monster-parchment'),magic=card.querySelector('button[data-monster-tab="magic"]');magic.click();
  const opener=card.querySelector('.monster-spell-link');opener.focus();opener.click();
  const popup=h.document.querySelector('dialog.entry-preview-dialog');assert.ok(popup,'a spell opens in a native dialog');assert.equal(popup.open,true);
  const scrollBody=popup.querySelector('.entry-preview-body');assert.equal(scrollBody.getAttribute('tabindex'),'0');assert.equal(scrollBody.getAttribute('role'),'region');assert.equal(scrollBody.getAttribute('aria-label'),'Spell rules');
  assert.equal(h.hash,hash);assert.equal(magic.getAttribute('aria-selected'),'true');assert.equal(h.reader.querySelector('.monster-parchment'),card);
  await settle();assert.ok(h.calls.includes('spells'),'spells load lazily without redrawing the monster');
  assert.equal(popup.querySelector('h2').textContent,spell.name);
  for(const text of ['Arcane spells','One full action','Touch one willing creature','Until the next sunrise','Voice, A silver feather',spell.details.effect.trim(),'Spend the higher slot and keep its complete cost.','Guard every named ally.','Keep the original duration limit.','Paper guide','Paper familiar','Keep its control rules.','data/spells/paper.yaml'])assert.ok(popup.textContent.includes(text),text);
  assert.equal(popup.querySelectorAll('.spell-upgrade-option').length,2);assert.equal(popup.querySelector('img'),null);
  assert.equal(popup.querySelectorAll('details').filter(node=>node.className.includes('chapter')).length,0,'current spell rules stay open');
  const full=popup.querySelectorAll('a').find(node=>node.textContent==='Open full spell in new tab');assert.ok(full);
  for(const anchor of popup.querySelectorAll('a')){assert.equal(anchor.target,'_blank');assert.equal(anchor.rel,'noopener');}
  full.click();assert.deepEqual(h.openedTabs,[full.href]);assert.equal(h.hash,hash);
  popup.querySelector('.entry-preview-close').click();assert.equal(h.document.querySelector('dialog.entry-preview-dialog'),null);assert.equal(h.document.activeElement,opener);
  assert.equal(JSON.stringify(spell),before);assert.equal(magic.getAttribute('aria-selected'),'true');
});

test('monster spell popup loading keeps only the latest request and cannot reopen after closing or navigation',async()=>{
  const gate=deferred(),monster=entry('Paper mage','Wizards',{hp:22,spell_references:[{name:'First',group:'Arcane spells'},{name:'Second',group:'Arcane spells'}]});
  const h=boot({monsters:[monster],spells:[entry('First','Arcane spells',{effect:'First complete effect.'}),entry('Second','Arcane spells',{effect:'Second complete effect.'})]},'',{load:key=>key==='spells'?gate.promise:Promise.resolve()});
  await h.route('#section=monsters&entry=Paper+mage');const [first,second]=h.reader.querySelectorAll('.monster-spell-link');
  first.click();second.click();assert.equal(h.document.querySelectorAll('dialog.entry-preview-dialog').length,1);assert.equal(h.document.querySelector('dialog.entry-preview-dialog').querySelector('h2').textContent,'Second');
  gate.resolve();await settle();const popup=h.document.querySelector('dialog.entry-preview-dialog');assert.match(popup.textContent,/Second complete effect/);assert.doesNotMatch(popup.textContent,/First complete effect/);
  assert.equal(h.calls.filter(key=>key==='spells').length,1);popup.dispatch('cancel');assert.equal(h.document.querySelector('dialog.entry-preview-dialog'),null);
  assert.equal(h.document.activeElement,first,'Esc returns to the original monster link');
  const slow=deferred(),pending=boot({monsters:[monster],spells:[entry('First','Arcane spells')]},'',{load:key=>key==='spells'?slow.promise:Promise.resolve()});
  await pending.route('#section=monsters&entry=Paper+mage');pending.reader.querySelector('.monster-spell-link').click();pending.document.querySelector('dialog.entry-preview-dialog').dispatch('cancel');
  slow.resolve();await settle();assert.equal(pending.document.querySelector('dialog.entry-preview-dialog'),null);
  first.click();await h.route('#section=monsters');assert.equal(h.document.querySelector('dialog.entry-preview-dialog'),null,'navigation closes the old spell');
});

test('missing ambiguous or unavailable monster spells keep a useful new-tab fallback',async()=>{
  const monster=entry('Paper mage','Wizards',{spell_references:[{name:'Missing',group:'Arcane spells'},{name:'Twin'}]}),hash='#section=monsters&entry=Paper+mage';
  const h=boot({monsters:[monster],spells:[entry('Twin','Arcane spells',{effect:'Arcane twin.'}),entry('Twin','Mystic spells',{effect:'Mystic twin.'})]});await h.route(hash);
  const [missing,twin]=h.reader.querySelectorAll('.monster-spell-link');missing.click();await settle();let popup=h.document.querySelector('dialog.entry-preview-dialog');
  assert.match(popup.textContent,/not available/i);assert.equal(h.hash,hash);const full=popup.querySelector('a');assert.equal(full.target,'_blank');assert.equal(full.rel,'noopener');assert.ok(full.href.includes('entry=Missing'));
  twin.click();await settle();popup=h.document.querySelector('dialog.entry-preview-dialog');assert.match(popup.textContent,/more than one/i);assert.doesNotMatch(popup.textContent,/Arcane twin\.|Mystic twin\./);assert.equal(h.hash,hash);
  const fallback=boot({monsters:[monster],spells:[]},'',{modalUnavailable:true});await fallback.route(hash);const anchor=fallback.reader.querySelector('.monster-spell-link');anchor.click();
  assert.equal(fallback.document.querySelector('dialog.entry-preview-dialog'),null);assert.deepEqual(fallback.openedTabs,[anchor.href]);assert.equal(fallback.hash,hash);assert.equal(anchor.rel,'noopener');
  const failed=boot({monsters:[monster],spells:[entry('Missing','Arcane spells')]},'',{load:key=>key==='spells'?Promise.reject(new Error('Offline')):Promise.resolve()});await failed.route(hash);failed.reader.querySelector('.monster-spell-link').click();await settle();
  assert.match(failed.document.querySelector('dialog.entry-preview-dialog').textContent,/could not load/i);assert.equal(failed.hash,hash);
});

test('monster spell popup delegation works from a nested editor dialog and preserves modified clicks',async()=>{
  const h=boot({monsters:[entry('Paper mage','Wizards',{spell_references:[{name:'Paper light',group:'Arcane cantrips'}]})],spells:[entry('Paper light','Arcane cantrips',{effect:'Every current light rule.'})]});
  await h.route('#section=monsters&entry=Paper+mage');const hash=h.hash,anchor=h.reader.querySelector('.monster-spell-link');
  for(const extra of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{button:1}])anchor.click(extra);
  assert.equal(h.openedTabs.length,4);assert.equal(h.hash,hash);assert.equal(h.document.querySelector('dialog.entry-preview-dialog'),null);assert.ok(!h.calls.includes('spells'));
  const editor=h.document.createElement('dialog'),preview=h.document.createElement('a');preview.className='monster-spell-link';preview.href=anchor.href;preview.textContent=anchor.textContent;editor.append(preview);h.document.body.append(editor);editor.showModal();preview.focus();preview.click();await settle();
  const popup=h.document.querySelector('dialog.entry-preview-dialog');assert.match(popup.textContent,/Every current light rule/);assert.equal(editor.open,true);popup.dispatch('cancel');assert.equal(h.document.activeElement,preview);assert.equal(editor.open,true);assert.equal(h.hash,hash);
});

test('following a summoned monster spell inside the popup reuses the dialog and returns to the original monster',async()=>{
  const first=entry('Call paper','Arcane spells',{effect:'Complete calling instructions.',summons:[{monster:'Paper familiar'}]}),second=entry('Paper light','Arcane cantrips',{effect:'Complete familiar light instructions.'});
  const h=boot({monsters:[entry('Paper mage','Wizards',{spell_references:[{name:first.name,group:first.group}]}),entry('Paper familiar','Wizards',{spell_references:[{name:second.name,group:second.group}]})],spells:[first,second]});
  await h.route('#section=monsters&entry=Paper+mage');const hash=h.hash,opener=h.reader.querySelector('.monster-spell-link');opener.focus();opener.click();await settle();
  const popup=h.document.querySelector('dialog.entry-preview-dialog'),nested=popup.querySelector('.monster-spell-link');assert.ok(nested);nested.click();await settle();
  assert.equal(h.document.querySelectorAll('dialog.entry-preview-dialog').length,1);assert.equal(h.document.querySelector('dialog.entry-preview-dialog'),popup);assert.match(popup.querySelector('.entry-preview-body').textContent,/Complete familiar light instructions/);assert.doesNotMatch(popup.querySelector('.entry-preview-body').textContent,/Complete calling instructions/);
  popup.dispatch('cancel');assert.equal(h.document.activeElement,opener);assert.equal(h.hash,hash);
});

test('individual directory and search results preview full entries across all reference collections',async()=>{
  const data={classes:classData,items:[entry('Paper saber','Blades',{damage:'1d8',description:'Complete saber rules.'})],
    'magic-items':[entry('Glass ward','Rare',{description:'Complete ward rules.'})],spells:[entry('Paper light','Arcane cantrips',{effect:'Complete light rules.'})],
    races:[entry('Paper folk','Ancestries')],feats:[entry('Paper insight','Feats')],backgrounds:[entry('Paper wanderer','Backgrounds')],
    rules:[entry('Paper guide','Reference')],conditions:[entry('Paper condition','Conditions')],'weapon-rules':[entry('Paper reach','Properties','Complete reach rules.')],
    monsters:[entry('Paper guardian','Constructs',{hp:22,traits:[{name:'Ward',description:'Complete ward trait.'}],actions:[{name:'Strike',description:'Complete strike rule.'}]})]};
  const h=boot(data),before=JSON.stringify(data);
  for(const [section,name,kind]of [['classes','Fighter','class'],['items','Paper saber','item'],['magic-items','Glass ward','item'],['spells','Paper light','spell'],['races','Paper folk','races'],['feats','Paper insight','feats'],['backgrounds','Paper wanderer','backgrounds'],['rules','Paper guide','rules'],['conditions','Paper condition','conditions'],['weapon-rules','Paper reach','weapon-rules'],['monsters','Paper guardian','monster']]){
    const hash='#section='+section+'&view=pages&filter='+encodeURIComponent(name);await h.route(hash);
    const result=h.reader.querySelectorAll('a').find(a=>new URLSearchParams(a.href?.split('#')[1]).get('entry')===name);assert.ok(result,name);
    const oldChildren=[...h.reader.children];result.focus();result.click();await settle();
    const popup=h.document.querySelector('dialog.entry-preview-dialog');assert.ok(popup,section);assert.equal(popup.open,true);assert.equal(h.hash,hash);assert.deepEqual(h.reader.children,oldChildren);
    const body=popup.querySelector('.entry-preview-body');assert.match(body.className,new RegExp('\\b'+kind+'-page\\b'));
    assert.equal(popup.querySelector('h2').textContent,name);assert.equal(body.getAttribute('aria-busy'),'false');
    if(section==='classes')assert.match(body.textContent,/Fighter archetypes.*Battle master.*Champion/s);
    if(section==='monsters'){assert.ok(body.querySelector('.monster-parchment'));assert.match(body.textContent,/Complete strike rule/);assert.equal(body.querySelector('.monster-editor'),null);}
    if(section==='items')assert.match(body.textContent,/1d8.*Complete saber rules/s);
    const full=popup.querySelector('.entry-preview-full');full.click();assert.equal(h.openedTabs.at(-1),full.href);assert.equal(h.hash,hash);
    popup.dispatch('cancel');assert.equal(h.document.activeElement,result);
  }
  await h.route('#q=Paper+light');const result=h.reader.querySelector('.result');result.click();await settle();
  assert.match(h.document.querySelector('.entry-preview-body').textContent,/Complete light rules/);assert.equal(h.hash,'#q=Paper+light');assert.equal(JSON.stringify(data),before);
});

async function copyPreview(h,section,name){
  await h.route('#'+new URLSearchParams({q:name,scope:section}));const opener=h.reader.querySelector('.result');assert.ok(opener);opener.focus();opener.click();await settle();
  return h.document.querySelector('.entry-preview-dialog');
}
const sharedWard={...entry('Paper ward','Arcane spells',{id:'paper-ward',effect:'Complete public rule.'}),entryId:'["spells","id","paper-ward"]'};
const sharedWardUrl='https://example.test/ODnD/index.html#section=spells&entry=Paper+ward&group=Arcane+spells&entryId=%5B%22spells%22%2C%22id%22%2C%22paper-ward%22%5D';

// Break: copying the surrounding search route, omitting identity or announcing before write completion shares the wrong rule or falsely reports success.
test('preview Copy link writes the exact stable hosted entry URL and announces only after success',async()=>{
  const writing=deferred(),writes=[],data={spells:[sharedWard]},before=JSON.stringify(data),h=boot(data,'',{url:'https://private:secret@example.test/ODnD/index.html?temporary=private',navigator:{clipboard:{writeText:url=>{writes.push(url);return writing.promise;}}}});
  const popup=await copyPreview(h,'spells','Paper ward'),copy=popup.querySelector('.entry-preview-copy');assert.ok(copy);assert.equal(copy.hidden,false);assert.equal(copy.type,'button');
  copy.focus();copy.click({detail:0});copy.click();assert.deepEqual(writes,[sharedWardUrl]);assert.equal(copy.disabled,true);
  const status=popup.querySelector('.entry-preview-copy-status');assert.equal(status.getAttribute('role'),'status');assert.doesNotMatch(status.textContent,/copied/i);
  writing.resolve();await settle();assert.match(status.textContent,/Link copied/);assert.equal(copy.disabled,false);assert.equal(h.document.activeElement,copy);
  const full=popup.querySelector('.entry-preview-full');full.click();assert.equal(h.openedTabs.at(-1),full.href);assert.equal(JSON.stringify(data),before);
});

for(const denied of [false,true])test('preview Copy link offers a selectable URL when clipboard is '+(denied?'denied':'unavailable'),async()=>{
  const navigator=denied?{clipboard:{writeText:()=>Promise.reject(new Error('Denied'))}}:undefined,h=boot({spells:[sharedWard]},'',{navigator});
  const popup=await copyPreview(h,'spells','Paper ward'),copy=popup.querySelector('.entry-preview-copy');assert.ok(copy);copy.focus();copy.click();await settle();
  const field=popup.querySelector('.entry-preview-copy-url'),fallback=popup.querySelector('.entry-preview-copy-fallback'),status=popup.querySelector('.entry-preview-copy-status');
  assert.equal(fallback.hidden,false);assert.equal(field.value,sharedWardUrl);assert.equal(field.readOnly,true);assert.equal(h.document.activeElement,field);
  assert.match(status.textContent,/select.*copy/i);assert.doesNotMatch(status.textContent,/Link copied/);assert.equal(copy.disabled,false);
});

test('preview Copy link follows nested rules and Back restores the original share target',async()=>{
  const writes=[],monster={...entry('Public mage','Mages',{id:'public-mage',hp:12}),entryId:'["monsters","id","public-mage"]'};monster.relatedEntries=[{section:'spells',name:'Paper ward',group:'Arcane spells'}];
  const h=boot({monsters:[monster],spells:[sharedWard]},'',{navigator:{clipboard:{writeText:async url=>writes.push(url)}}}),popup=await copyPreview(h,'monsters','Public mage');
  popup.querySelector('.entry-preview-copy').click();await settle();assert.equal(new URL(writes[0]).hash.includes('public-mage'),true);
  popup.querySelector('.entry-preview-body').querySelector('.related').querySelector('a').click();await settle();popup.querySelector('.entry-preview-copy').click();await settle();assert.equal(writes[1],sharedWardUrl);
  popup.querySelector('.entry-preview-back').click();assert.equal(popup.querySelector('.entry-preview-copy-status').textContent,'');popup.querySelector('.entry-preview-copy').click();await settle();assert.equal(writes[2],writes[0]);
});

test('late clipboard completion cannot change a closed or replacement preview copy request',async()=>{
  const first=deferred(),second=deferred(),writes=[],other={...sharedWard,name:'Paper glow',details:{id:'paper-glow',effect:'Other public rule.'},entryId:'["spells","id","paper-glow"]'};
  const h=boot({spells:[sharedWard,other]},'',{navigator:{clipboard:{writeText:url=>{writes.push(url);return writes.length===1?first.promise:second.promise;}}}});
  const old=await copyPreview(h,'spells','Paper ward');old.querySelector('.entry-preview-copy').click();old.dispatch('cancel');
  const popup=await copyPreview(h,'spells','Paper glow'),copy=popup.querySelector('.entry-preview-copy');copy.focus();copy.click();first.reject(new Error('Old denied'));await settle();
  assert.equal(copy.disabled,true);assert.equal(popup.querySelector('.entry-preview-copy-status').textContent,'');assert.equal(popup.querySelector('.entry-preview-copy-fallback').hidden,true);
  second.resolve();await settle();assert.match(popup.querySelector('.entry-preview-copy-status').textContent,/Link copied/);assert.equal(copy.disabled,false);assert.equal(old.isConnected,false);
});

test('nested preview Copy link requests cannot unlock or announce over a newer target or Back',async()=>{
  const first=deferred(),second=deferred(),writes=[],monster={...entry('Public mage','Mages',{id:'public-mage',hp:12}),entryId:'["monsters","id","public-mage"]'};monster.relatedEntries=[{section:'spells',name:'Paper ward',group:'Arcane spells'}];
  const h=boot({monsters:[monster],spells:[sharedWard]},'',{navigator:{clipboard:{writeText:url=>{writes.push(url);return writes.length===1?first.promise:writes.length===2?second.promise:Promise.resolve();}}}}),popup=await copyPreview(h,'monsters','Public mage');
  popup.querySelector('.entry-preview-copy').click();popup.querySelector('.entry-preview-body').querySelector('.related').querySelector('a').click();await settle();
  const copy=popup.querySelector('.entry-preview-copy');copy.click();assert.equal(writes[1],sharedWardUrl);first.resolve();await settle();assert.equal(copy.disabled,true);assert.equal(popup.querySelector('.entry-preview-copy-status').textContent,'');
  popup.querySelector('.entry-preview-back').click();second.reject(new Error('Old nested denial'));await settle();
  assert.equal(copy.disabled,false);assert.equal(popup.querySelector('.entry-preview-copy-status').textContent,'');assert.equal(popup.querySelector('.entry-preview-copy-fallback').hidden,true);
  copy.click();await settle();assert.equal(writes[2],writes[0]);assert.match(popup.querySelector('.entry-preview-copy-status').textContent,/Link copied/);
});

test('a clipboard denial shows its fallback without taking focus from a newer preview control',async()=>{
  const writing=deferred(),h=boot({spells:[sharedWard]},'',{navigator:{clipboard:{writeText:()=>writing.promise}}}),popup=await copyPreview(h,'spells','Paper ward'),copy=popup.querySelector('.entry-preview-copy'),close=popup.querySelector('.entry-preview-close');
  copy.focus();copy.click();close.focus();writing.reject(new Error('Denied'));await settle();
  assert.equal(popup.querySelector('.entry-preview-copy-fallback').hidden,false);assert.equal(h.document.activeElement,close);assert.equal(copy.disabled,false);
});

test('preview Copy link omits file paths and browser-only custom monsters',async()=>{
  const writes=[],navigator={clipboard:{writeText:async url=>writes.push(url)}},local=boot({spells:[sharedWard]},'',{url:'file:///C:/Users/private/ODnD/index.html',navigator});
  const filePopup=await copyPreview(local,'spells','Paper ward');assert.equal(filePopup.querySelector('.entry-preview-copy')?.hidden,true);
  const original={...entry('Public guard','Guards',{id:'public-guard',hp:12}),entryId:'["monsters","id","public-guard"]',source:'monsters/guards.yaml'},h=boot({monsters:[original]},'',{navigator});await h.route('#section=monsters&view=pages');
  const section=h.sections.find(row=>row.key==='monsters'),custom=h.context.MonsterEditor.save(section,null,{...entry('Private roster name','Guards',{hp:12}),source:original.source});
  const anchor=h.document.createElement('a');anchor.href='#'+new URLSearchParams({section:'monsters',entry:custom.name,entryId:custom.entryId});h.document.body.append(anchor);anchor.click();await settle();
  const popup=h.document.querySelector('.entry-preview-dialog');assert.ok(popup);assert.equal(popup.querySelector('.entry-preview-copy')?.hidden,true);assert.deepEqual(writes,[]);
});

test('preview Copy link uses the published identity and name after a private browser rename',async()=>{
  const writes=[],original={...entry('Public guard','Guards',{id:'public-guard',hp:12}),entryId:'["monsters","id","public-guard"]',source:'monsters/guards.yaml'},h=boot({monsters:[original]},'',{navigator:{clipboard:{writeText:async url=>writes.push(url)}}});
  await h.route('#section=monsters&entry=Public+guard');h.reader.querySelectorAll('button').find(button=>button.textContent==='Edit statblock').click();
  const editor=h.document.querySelector('.monster-editor-dialog'),name=editor.querySelectorAll('label').find(label=>label._text==='Name').querySelector('input');name.value='Personal nickname';editor.querySelector('form').dispatch('input');editor.querySelector('form').dispatch('submit');
  const popup=await copyPreview(h,'monsters','Personal nickname');assert.ok(popup.querySelector('.entry-preview-copy'));popup.querySelector('.entry-preview-copy').click();await settle();
  assert.equal(writes.length,1);const params=new URLSearchParams(new URL(writes[0]).hash.slice(1));assert.equal(params.get('entry'),'Public guard');assert.equal(params.get('entryId'),original.entryId);assert.doesNotMatch(writes[0],/Personal|nickname/);
});

function previewGesture(dialog,start,end=start) {
  const pointer={pointerId:1,pointerType:'mouse',isPrimary:true,button:0};
  (start.target || dialog).dispatch('pointerdown',{...pointer,clientX:start.x,clientY:start.y});
  (end.target || dialog).dispatch('pointerup',{...pointer,clientX:end.x,clientY:end.y});
  (end.target || dialog).dispatch('click',{button:0,detail:1,clientX:end.x,clientY:end.y});
}

test('entry preview backdrop dismissal keeps inside padding and drag gestures open and restores its opener',async()=>{
  const spell=entry('Paper dismissal','Arcane cantrips',{effect:'Complete dismissal fixture rules.'}),h=boot({spells:[spell]});await h.route('#section=spells&view=pages');const opener=h.reader.querySelector('.result');opener.focus();opener.click();await settle();const popup=h.document.querySelector('.entry-preview-dialog'),body=popup.querySelector('.entry-preview-body'),hash=h.hash;
  previewGesture(popup,{x:110,y:110});assert.equal(popup.open,true,'padding inside the dialog is not backdrop');
  previewGesture(popup,{x:150,y:150,target:body},{x:50,y:50});assert.equal(popup.open,true,'dragging from content onto backdrop must not dismiss');
  previewGesture(popup,{x:50,y:50},{x:150,y:150,target:body});assert.equal(popup.open,true,'a gesture released inside is not an outside click');
  popup.dispatch('click',{button:0,clientX:50,clientY:50});assert.equal(popup.open,true,'a click without an outside pointer gesture is not enough');
  previewGesture(popup,{x:50,y:50});assert.equal(h.document.querySelector('.entry-preview-dialog'),null);assert.equal(h.document.activeElement,opener);assert.equal(h.hash,hash);assert.equal(opener.isConnected,true);
});

test('entry preview backdrop dismissal honors cancellation and closes an entire nested reading history',async()=>{
  const monster=entry('Paper nested mage','Wizards',{hp:22});monster.relatedEntries=[{section:'spells',name:'Paper nested light',group:'Arcane cantrips'}];const h=boot({monsters:[monster],spells:[entry('Paper nested light','Arcane cantrips',{effect:'Complete nested light rules.'})]});await h.route('#q=Paper+nested+mage&scope=monsters');const opener=h.reader.querySelector('.result');opener.focus();opener.click();await settle();const popup=h.document.querySelector('.entry-preview-dialog'),firstBody=popup.querySelector('.entry-preview-body'),nested=firstBody.querySelector('.related').querySelector('a');nested.focus();nested.click();await settle();assert.equal(firstBody.hidden,true);assert.match(popup.textContent,/Complete nested light rules/);
  let veto=true;popup.addEventListener('cancel',event=>{if(veto)event.preventDefault();});previewGesture(popup,{x:50,y:50});assert.equal(popup.open,true,'cancel handlers can reject outside dismissal');assert.equal(firstBody.isConnected,true);
  veto=false;previewGesture(popup,{x:50,y:50});assert.equal(h.document.querySelector('.entry-preview-dialog'),null);assert.equal(firstBody.isConnected,false);assert.equal(h.document.activeElement,opener,'outside dismissal returns to the original page opener, not a disconnected nested link');
});

test('entry preview outside dismissal invalidates late loading without reopening it',async()=>{
  const gate=deferred(),monster=entry('Paper delayed mage','Wizards',{hp:22,spell_references:[{name:'Paper delayed light',group:'Arcane cantrips'}]}),h=boot({monsters:[monster],spells:[entry('Paper delayed light','Arcane cantrips',{effect:'Late complete spell rules.'})]},'',{load:key=>key==='spells'?gate.promise:Promise.resolve()});await h.route('#section=monsters&entry=Paper+delayed+mage');const opener=h.reader.querySelector('.monster-spell-link');opener.focus();opener.click();const popup=h.document.querySelector('.entry-preview-dialog');assert.match(popup.textContent,/Loading rules/);previewGesture(popup,{x:50,y:50});assert.equal(popup.open,false);assert.equal(h.document.activeElement,opener);gate.resolve();await settle();assert.equal(h.document.querySelector('.entry-preview-dialog'),null);assert.equal(h.reader.textContent.includes('Late complete spell rules.'),false);
});

test('entry preview outside dismissal preserves the underlying monster editor draft and focus',async()=>{
  const monster={...entry('Paper editor mage','Wizards',{hp:22,spell_references:[{name:'Paper editor light',group:'Arcane cantrips'}]}),source:'monsters/fixture-mages.yaml'},storage=new Map(),before=[...storage.entries()],h=boot({monsters:[monster],spells:[entry('Paper editor light','Arcane cantrips',{effect:'Complete editor spell rules.'})]},'',{storage});await h.route('#section=monsters&entry=Paper+editor+mage');h.reader.querySelectorAll('button').find(button=>button.textContent==='Edit statblock').click();const editor=h.document.querySelector('.monster-editor-dialog'),name=editor.querySelectorAll('label').find(label=>label._text==='Name').querySelector('input');name.value='Unsent editor name';editor.querySelector('form').dispatch('input');editor.querySelectorAll('button').find(button=>button.getAttribute('data-view')==='preview').click();const opener=editor.querySelector('.monster-spell-link');assert.ok(opener,'the editor preview exposes the real reading link');opener.focus();opener.click();await settle();const popup=h.document.querySelector('.entry-preview-dialog');assert.match(popup.textContent,/Complete editor spell rules/);previewGesture(popup,{x:50,y:50});assert.equal(h.document.querySelector('.entry-preview-dialog'),null);assert.equal(editor.open,true);assert.equal(name.value,'Unsent editor name');assert.equal(h.document.activeElement,opener);assert.equal(editor.isConnected,true);assert.deepEqual([...storage.entries()],before,'dismissing a reading popup never saves the underlying editor');
});

test('nested reference previews restore the previous body tab scroll and focus',async()=>{
  const monster=entry('Paper mage','Wizards',{traits:[{name:'Ward',description:'Complete trait.'}],actions:[{name:'Strike',description:'Complete strike.'}]});
  monster.relatedEntries=[{section:'spells',name:'Paper light',group:'Arcane cantrips'}];
  const h=boot({monsters:[monster],spells:[entry('Paper light','Arcane cantrips',{effect:'Complete nested spell.'})]});await h.route('#q=Paper+mage&scope=monsters');
  h.reader.querySelector('.result').click();await settle();const popup=h.document.querySelector('dialog.entry-preview-dialog');assert.ok(popup);
  const body=popup.querySelector('.entry-preview-body'),traits=body.querySelector('[data-monster-tab="traits"]');traits.click();body.scrollTop=180;
  const nested=body.querySelector('.related').querySelector('a');nested.focus();nested.click();await settle();
  assert.equal(h.document.querySelectorAll('.entry-preview-dialog').length,1);assert.match(popup.textContent,/Complete nested spell/);
  assert.equal(body.hidden,true);assert.equal(body.isConnected,true);
  popup.querySelector('.entry-preview-back').click();assert.equal(popup.querySelector('.entry-preview-body'),body);assert.equal(body.scrollTop,180);assert.equal(traits.getAttribute('aria-selected'),'true');assert.equal(h.document.activeElement,nested);
  assert.equal(popup.querySelector('.entry-preview-back').hidden,true);
});

test('lazy cross-collection previews resolve exact identities and load review context without losing editor drafts',async()=>{
  const first=entry('Twin','First',{description:'First complete rule.'}),second=entry('Twin','Second',{description:'Second complete rule.'});
  second.entryId=JSON.stringify(['items','id','second']);
  const question=entry('Paper question','Questions',{review_kind:'rule-question',review_status:'needs-design',review_origin:{section:'items',entry:'Twin',group:'Second',entryId:second.entryId},review_questions:['Keep the full question.']});
  const home=entry('Paper guide','Reference');home.relatedEntries=[{section:'items',name:'Twin',group:'Second',entryId:second.entryId},{section:'geomancy-review',name:question.name,group:question.group}];
  const h=boot({rules:[home],items:[first,second],'geomancy-review':[question],spells:[entry('Paper light','Arcane cantrips')]},'',{storage:new Map()});await h.route('#section=rules&entry=Paper+guide');
  const form=h.document.createElement('form'),draft=h.document.createElement('textarea');draft.value='Unsaved text';form.append(draft);h.reader.append(form);
  const links=h.reader.querySelector('.related').querySelectorAll('a');assert.ok(!h.calls.includes('items'));links[0].click();await settle();
  let popup=h.document.querySelector('.entry-preview-dialog');assert.match(popup.querySelector('.entry-preview-body').textContent,/Second complete rule/);assert.doesNotMatch(popup.querySelector('.entry-preview-body').textContent,/First complete rule/);
  popup.dispatch('cancel');links[1].click();await settle();popup=h.document.querySelector('.entry-preview-dialog');
  assert.ok(h.calls.includes('spells'));assert.match(popup.querySelector('.entry-preview-body').textContent,/Second complete rule/);assert.match(popup.querySelector('.entry-preview-body').textContent,/Keep the full question/);
  assert.equal(draft.value,'Unsaved text');assert.equal(draft.isConnected,true);assert.equal(h.hash,'#section=rules&entry=Paper+guide');
  popup.dispatch('cancel');const ambiguous=h.document.createElement('a');ambiguous.href='#section=items&entry=Twin';h.reader.append(ambiguous);ambiguous.click();await settle();
  assert.match(h.document.querySelector('.entry-preview-body').textContent,/More than one/);assert.doesNotMatch(h.document.querySelector('.entry-preview-body').textContent,/First complete rule|Second complete rule/);
});

test('portable references use the same popup and dedicated builder links keep their workspace',async()=>{
  const tool=entry('Paper builder','Tools',{builder:{kind:'many-dudes'}}),spell=entry('Paper light','Arcane cantrips',{effect:'Complete portable effect.'});
  const h=boot({rules:[tool],spells:[spell]},'',{portable:true,url:'file:///C:/Rules/offline/index.html'});await h.route('#section=spells');h.reader.querySelector('.result').click();await settle();
  assert.match(h.document.querySelector('.entry-preview-body').textContent,/Complete portable effect/);h.document.querySelector('.entry-preview-dialog').dispatch('cancel');
  await h.route('#section=rules&filter=Paper+builder');const link=h.reader.querySelector('.result');assert.ok(link);const event=link.dispatch('click');assert.equal(event.defaultPrevented,false);assert.equal(h.document.querySelector('.entry-preview-dialog'),null);
});

test('preview routing preserves navigation escapes and rejects external or unrelated document routes',async()=>{
  const h=boot({spells:[entry('Paper light','Arcane cantrips',{effect:'Complete light.'}),entry('Paper ward','Arcane cantrips')],rules:[entry('Paper guide','Reference')]});
  await h.route('#section=spells&entry=Paper+light');const next=h.reader.querySelector('.entry-navigation').querySelectorAll('a')[0];next.click();await settle();assert.ok(h.hash.includes('Paper+ward'));assert.equal(h.document.querySelector('.entry-preview-dialog'),null);
  const hash=h.hash;
  for(const route of ['https://elsewhere.test/ODnD/index.html#section=spells&entry=Paper+light','https://example.test/ODnD/character.html#section=spells&entry=Paper+light','#section=spells','#section=unknown&entry=Paper+light']){
    const a=h.document.createElement('a');a.href=route;h.document.body.append(a);const event=a.dispatch('click');await settle();assert.equal(event.defaultPrevented,false,route);assert.equal(h.document.querySelector('.entry-preview-dialog'),null);
  }
  for(const route of ['#section=spells&entry=Paper+light','index.html#section=spells&entry=Paper+light','https://example.test/ODnD/index.html#section=spells&entry=Paper+light']){
    const a=h.document.createElement('a');a.href=route;h.document.body.append(a);a.click({ctrlKey:true});assert.equal(h.document.querySelector('.entry-preview-dialog'),null);
    a.click();await settle();assert.match(h.document.querySelector('.entry-preview-body').textContent,/Complete light/);assert.equal(h.hash,hash);h.document.querySelector('.entry-preview-dialog').dispatch('cancel');
  }
  const directory=boot({spells:[entry('Paper light','Arcane cantrips')]},'',{url:'https://example.test/ODnD/'});await directory.route('#section=spells');
  const a=directory.document.createElement('a');a.href='index.html#section=spells&entry=Paper+light';directory.document.body.append(a);a.click();await settle();assert.ok(directory.document.querySelector('.entry-preview-dialog'));
});

test('monster browse keeps active filters visible and removes one without resetting the others', async () => {
  const h = boot({monsters:[entry('Ash wolf','Wilderness',{meta:'Medium beast',cr:'1/4'}),entry('Ash dragon','Dragons',{meta:'Large dragon',cr:'5'})]});
  await h.route('#section=monsters&type=beast&cr=1%2F4&group=Wilderness&view=pages');
  assert.equal(h.document.getElementById('monster-type'), null, 'Type chips are the single creature-type control');
  assert.match(h.reader.querySelector('.creature-type-picker').querySelector('summary').textContent, /Beast/);
  assert.equal(h.reader.querySelector('.advanced-filters').open, true);
  const activeType = h.reader.querySelectorAll('.monster-type-chip').find(chip => chip.getAttribute('aria-current') === 'true');
  assert.equal(activeType.textContent, 'Beast');
  const removeType = h.reader.querySelector('.applied-filters').querySelectorAll('a').find(link => link.getAttribute('aria-label') === 'Remove filter: Beast');
  await h.route(removeType.href);
  const parameters = new URLSearchParams(h.hash.slice(1));
  assert.equal(parameters.get('type'), null);
  assert.equal(parameters.get('cr'), '1/4');
  assert.equal(parameters.get('group'), 'Wilderness');
  assert.equal(parameters.get('view'), 'pages');
  assert.deepEqual(names(h), ['Ash wolf']);
});

test('magic reader presents source wording before its editor and avoids redundant category metadata', async () => {
  const text = 'As an action, deal 2d6 fire damage. The target makes a Strength save against DC 14.';
  const item = {...entry('Cinder spear','Rare',{id:'cinder',type:'Weapon',base_item:'Spear',rarity:'Rare',desc:text}),source:'magic-items/rare.yaml'};
  const h = boot({'magic-items':[item]});
  await h.route('#section=magic-items&category=weapons&browse=all');
  const result = h.reader.querySelector('.result');
  assert.equal(result.querySelector('.rarity-badge').textContent, 'Rare');
  assert.equal(result.querySelector('.result-meta').textContent, 'Spear');
  await h.route('#section=magic-items&entry=Cinder+spear&group=Rare');
  assert.equal(h.reader.querySelector('.rule-description').textContent, text);
  assert(h.reader.querySelectorAll('.rule-key').some(term => term.textContent === '2d6'));
  const children = h.reader.children;
  assert(children.findIndex(child => child.className === 'rule-description') < children.findIndex(child => child.className === 'magic-editor'));
});

test('clearing all monster filters preserves the selected layout and order', async () => {
  const h = boot({monsters:[entry('Ash wolf','Wilderness',{meta:'Medium beast',cr:'1/4'}),entry('Ash dragon','Dragons',{meta:'Large dragon',cr:'5'})]});
  await h.route('#section=monsters&type=beast&cr=1%2F4&group=Wilderness&filter=ash&page=2&view=pages&sort=challenge-desc');
  await h.route(h.link('Clear all').href);
  const parameters = new URLSearchParams(h.hash.slice(1));
  for (const key of ['type','cr','group','filter','page']) assert.equal(parameters.get(key), null);
  assert.equal(parameters.get('section'), 'monsters');
  assert.equal(parameters.get('view'), 'pages');
  assert.equal(parameters.get('sort'), 'challenge-desc');
  assert(h.reader.querySelector('.results'));
  assert.deepEqual(names(h), ['Ash dragon','Ash wolf']);
});

test('monster authoring refreshes the catalog, persists, exports YAML, and leaves Cancel unchanged', async () => {
  const storage = new Map();
  const original = {...entry('City guard', 'Guards', {ac:'12', hp:'20', abilities:{dex:'14'}, actions:[{name:'Spear', description:'Attack +3; Block DC 11.'}]}), source:'monsters/guards.yaml'};
  const h = boot({monsters:[original]}, '', {storage});
  await h.route('#section=monsters');
  h.reader.querySelectorAll('button').find(button => button.textContent === 'Create monster').click();
  let dialog = h.document.querySelector('dialog.monster-editor-dialog');
  const input = (title, root=dialog) => root.querySelectorAll('label').find(label => label._text === title).querySelector('input');
  const destination = dialog.querySelectorAll('label').find(label => label._text === 'Source file').querySelector('select');
  assert.equal(destination.value, 'monsters/new-creatures.yaml');
  destination.value = 'monsters/guards.yaml';
  input('Name').value = 'Lantern wisp';
  input('Hit points').value = '7';
  dialog.querySelector('form').dispatch('input');
  assert.match(dialog.querySelector('.monster-editor-preview').textContent, /Lantern wisp/);
  dialog.querySelector('form').dispatch('submit');
  await h.route(h.hash);
  assert.match(h.reader.textContent, /Lantern wisp/);
  assert.match(h.reader.textContent, /Hit Points\s*7/);
  await h.route('#section=monsters&view=list');
  assert.deepEqual(names(h), ['Lantern wisp', 'City guard']);
  const familyTool = h.reader.querySelector('.monster-tools');
  const family = familyTool.querySelector('select');
  family.value = 'monsters/guards.yaml';
  familyTool.querySelectorAll('button').find(button => button.textContent === 'Export source file').click();
  assert.equal(h.downloads[0].name, 'guards.yaml');
  const yaml = await h.downloads[0].blob.text();
  assert.deepEqual(Array.from(h.context.MonsterEditor.parseYaml(yaml).entries,row=>row.name).sort(),['City guard','Lantern wisp']);
  assert.match(familyTool.textContent, /data\/monsters\/guards\.yaml/);
  const reloaded = boot({monsters:[original]}, '#section=monsters&view=list', {storage});
  await settle();
  assert(names(reloaded).includes('Lantern wisp'));
  await h.route('#section=monsters&entry=Lantern+wisp&group=Custom+monsters');
  h.reader.querySelectorAll('button').find(button => button.textContent === 'Edit statblock').click();
  dialog = h.document.querySelector('dialog.monster-editor-dialog'); input('Name').value = 'Discard this';
  dialog.querySelectorAll('button').find(button => button.textContent === 'Cancel').click();
  assert.equal(h.document.querySelector('dialog.monster-editor-dialog'), null);
  assert.match(h.reader.textContent, /Lantern wisp/);
  assert.doesNotMatch(h.reader.textContent, /Discard this/);
});

test('a source import finishing after navigation cannot be overwritten by an older open monster draft',async()=>{
  const original={...entry('Import guard','Import fixtures',{id:'reader_import_guard',meta:'Medium humanoid',hp:'20',ac:'12',notes:'Original note.'}),source:'monsters/guards.yaml'};
  const before=JSON.stringify(original),storage=new Map(),h=boot({monsters:[original]},'',{storage});
  await h.route('#section=monsters&view=list');
  const file=h.reader.querySelector('.monster-tools').querySelectorAll('input').find(node=>node.type==='file'&&node.accept.includes('yaml'));
  const reading=deferred();file.files=[{name:'guards.yaml',text:()=>reading.promise}];file.dispatch('change');
  await h.route('#section=monsters&entry=Import+guard&group=Import+fixtures');
  h.reader.querySelector('.monster-entry-menu').querySelector('summary').click();
  h.reader.querySelectorAll('button').find(button=>button.textContent==='Edit statblock').click();
  const dialog=h.document.querySelector('.monster-editor-dialog'),hp=dialog.querySelectorAll('label').find(label=>label._text==='Hit points').querySelector('input');
  hp.value='30';dialog.querySelector('form').dispatch('input');
  reading.resolve(h.context.MonsterEditor.stringifyYaml({section:'monsters',entries:[{name:'Import guard',group:'Import fixtures',id:'reader_import_guard',meta:'Medium humanoid',hp:'99',ac:'18',notes:'Imported note.'}]}));
  await settle();await settle();
  const current=()=>h.sections.find(section=>section.key==='monsters').entries.find(row=>row.name==='Import guard').details;
  assert.equal(current().hp,'99');assert.equal(current().ac,'18');assert.equal(current().notes,'Imported note.');
  const importedStorage=[...storage],importedBackup=JSON.stringify(h.context.MonsterEditor.backup());
  dialog.querySelector('form').dispatch('submit');await settle();
  assert.equal(dialog.isConnected,true,'the stale editor stays open with its unsaved draft');assert.equal(dialog.open,true);assert.equal(hp.value,'30');
  assert.match(dialog.querySelector('.monster-editor-message').textContent,/changed|newer/i);
  assert.deepEqual([...storage],importedStorage,'submitting a stale draft cannot rewrite the successful import');
  assert.equal(JSON.stringify(h.context.MonsterEditor.backup()),importedBackup);assert.equal(current().hp,'99');assert.equal(current().ac,'18');assert.equal(current().notes,'Imported note.');
  assert.equal(JSON.stringify(original),before,'browser edits never mutate the published fixture');
});

test('a confirmed global feedback reset after navigation invalidates the earlier toolbar file read',async()=>{
  const draft={...entry('Pending import probe','Fixture drafts',{review_status:'draft',effect:'Complete rules.'}),source:'reviews/probe.yaml'};
  const storage=new Map(),h=boot({'geomancy-review':[draft],items:[entry('Probe rope','Gear')]},'',{storage});
  let confirmations=0;h.context.confirm=()=>{confirmations++;return true;};
  await h.route('#section=geomancy-review');
  const file=h.reader.querySelector('.review-feedback-toolbar').querySelectorAll('input').find(node=>node.type==='file'),reading=deferred();
  const backup={kind:'vara.pending-review-feedback',version:2,records:[{source:draft.source,group:draft.group,name:draft.name,decision:'approved',notes:'Pre-reset imported note'}],requests:[]};
  h.context.ReviewFeedback.importBackup(backup);
  file.files=[{name:'feedback.json',text:()=>reading.promise}];file.dispatch('change');
  await h.route('#section=items');
  h.document.getElementById('dev-feedback').querySelectorAll('button').find(button=>button.textContent==='Reset').click();
  assert.equal(confirmations,1);assert.equal(h.context.ReviewFeedback.backup().records.length,0);
  const resetStorage=[...storage],resetStatus=h.document.getElementById('dev-feedback').textContent;
  reading.resolve(JSON.stringify(backup));await settle();await settle();
  assert.equal(h.context.ReviewFeedback.backup().records.length,0,'the detached old toolbar cannot undo a later global reset');
  assert.deepEqual([...storage],resetStorage);assert.equal(h.document.getElementById('dev-feedback').textContent,resetStatus);
  assert.equal(h.hash,'#section=items');assert.equal(h.reader.querySelector('h1').textContent,'Items');
});

test('editing one browser statblock field leaves untouched numeric and authored details intact in its family export',async()=>{
  const creature={...entry('Watch captain','Guard',{id:'watch-captain',ac:14,hp:20,abilities:{str:12},desc:'Stands watch.',
    actions:[{name:'Spear',description:'Deals damage.',block_dc:0,attack_bonus:3}],material_options:[{id:'one',name:'Stone',cost_gp:10}],
    material_configuration:{maxChoices:1,minimumCostGp:5},original_5e:{ac:15}}),source:'monsters/guards.yaml'};
  const h=boot({monsters:[creature]},'',{storage:new Map()});
  await h.route('#section=monsters&entry=Watch+captain&group=Guard');
  h.reader.querySelectorAll('button').find(button=>button.textContent==='Edit statblock').click();
  const dialog=h.document.querySelector('dialog.monster-editor-dialog');
  dialog.querySelectorAll('label').find(label=>label._text==='Name').querySelector('input').value='Gate captain';
  dialog.querySelector('form').dispatch('submit');await settle();
  const menu=h.reader.querySelector('.monster-entry-menu');
  menu.querySelectorAll('button').find(button=>button.textContent==='Export source file').click();
  const yaml=await h.downloads[0].blob.text();
  const exported=JSON.parse(JSON.stringify(h.context.MonsterEditor.parseYaml(yaml)));
  assert.deepEqual(exported,{section:'monsters',entries:[{name:'Gate captain',group:'Guard',...creature.details,source_naming:{previous_names:['Watch captain']}}]});
});

test('multi-theme editing shows one label per line and preserves unedited scalar and list values',async()=>{
  const make=(name,id,theme)=>({...entry(name,'Guard',{id,hp:20,encounter_theme:theme}),source:'monsters/guards.yaml'});
  const storage=new Map(),originals=[make('Sea captain','sea',['Seas & coasts','Night encounters']),make('Night guard','night','Night encounters'),make('Lone scout','scout',['Forests & wilds'])];
  const h=boot({monsters:originals},'',{storage});
  const open=async name=>{await h.route('#section=monsters&entry='+encodeURIComponent(name)+'&group=Guard');h.reader.querySelectorAll('button').find(button=>button.textContent==='Edit statblock').click();return h.document.querySelector('dialog.monster-editor-dialog');};
  let dialog=await open('Sea captain');
  const theme=()=>dialog.querySelectorAll('label').find(label=>label._text==='Theme / setting').querySelector('textarea');
  assert.equal(theme().value,'Seas & coasts\nNight encounters');
  const extras=dialog.querySelectorAll('label').find(label=>label._text==='Preserved source fields and additional statistics').querySelector('textarea');assert.equal(Object.hasOwn(JSON.parse(extras.value),'encounter_theme'),false);
  dialog.querySelectorAll('label').find(label=>label._text==='Hit points').querySelector('input').value='42';dialog.querySelector('form').dispatch('submit');await settle();
  let exported=JSON.parse(JSON.stringify(h.context.MonsterEditor.sourceCollection(h.context.MonsterEditor.apply({key:'monsters',entries:originals}),'monsters/guards.yaml')));
  assert.deepEqual(exported.entries.map(item=>item.encounter_theme),[['Seas & coasts','Night encounters'],'Night encounters',['Forests & wilds']]);assert.equal(exported.entries[0].hp,'42');
  dialog=await open('Night guard');assert.equal(theme().value,'Night encounters');dialog.querySelector('form').dispatch('submit');await settle();
  assert.equal(JSON.parse([...storage.values()][0]).changes.find(change=>change.entry.name==='Night guard').entry.details.encounter_theme,'Night encounters');
  dialog=await open('Night guard');theme().value='Night encounters\nSeas & coasts';dialog.querySelector('form').dispatch('submit');await settle();
  assert.deepEqual(JSON.parse([...storage.values()][0]).changes.find(change=>change.entry.name==='Night guard').entry.details.encounter_theme,['Night encounters','Seas & coasts']);
  dialog=await open('Lone scout');assert.equal(theme().value,'Forests & wilds');dialog.querySelector('form').dispatch('submit');await settle();
  assert.deepEqual(JSON.parse([...storage.values()][0]).changes.find(change=>change.entry.name==='Lone scout').entry.details.encounter_theme,['Forests & wilds']);
  dialog=await open('Sea captain');theme().value='Night encounters';dialog.querySelector('form').dispatch('submit');await settle();assert.equal(JSON.parse([...storage.values()][0]).changes.find(change=>change.entry.name==='Sea captain').entry.details.encounter_theme,'Night encounters');
  dialog=await open('Sea captain');theme().value='';dialog.querySelector('form').dispatch('submit');await settle();assert.equal(Object.hasOwn(JSON.parse([...storage.values()][0]).changes.find(change=>change.entry.name==='Sea captain').entry.details,'encounter_theme'),false);
});

test('browser monster renames keep summon cards linked to their original identity', async () => {
  const monster = {...entry('Skeleton', 'Undead', {hp:'13', actions:[{name:'Claw', description:'Block DC 12.'}]}), source:'monsters/undead.yaml'};
  const spell = entry('Raise skeleton', 'Occult spells', {summons:[{monster:'Skeleton'}]});
  const h = boot({monsters:[monster], spells:[spell]}, '', {storage:new Map()});
  await h.route('#section=monsters&entry=Skeleton&group=Undead');
  h.reader.querySelectorAll('button').find(button => button.textContent === 'Edit statblock').click();
  const dialog = h.document.querySelector('dialog.monster-editor-dialog');
  dialog.querySelectorAll('label').find(label => label._text === 'Name').querySelector('input').value = 'Rattler';
  dialog.querySelector('form').dispatch('submit'); await settle();
  await h.route('#section=spells&entry=Raise+skeleton&group=Occult+spells');
  const card = h.reader.querySelector('.summon-card');
  assert.match(card.textContent, /Rattler/);
  assert.doesNotMatch(card.textContent, /not available/);
  assert.match(card.querySelector('a').href, /entry=Rattler/);
});

test('monster sources remain collapsed and obsolete source rules are excluded from search', async () => {
  const monster = {...entry('Ash bird', 'Beasts', {hp:'9', actions:[{name:'Peck', description:'An unblocked strike deals fire damage.'}], original_5e:'Legacy spellslots', replacement_sources:[{name:'Donor beast', source:'https://example.test/rules'}]}), source:'monsters/ash.yaml'};
  const h = boot({monsters:[monster]});
  await h.route('#section=monsters&entry=Ash+bird&group=Beasts');
  const wrapper = h.reader.querySelector('.monster-source-notes');
  assert(wrapper, 'Source panels share a collapsed wrapper');
  assert(!wrapper.open);
  const sources = wrapper.querySelectorAll('.monster-provenance');
  assert.equal(sources.length, 2); assert(sources.every(block => !block.open));
  assert.match(wrapper.textContent, /Legacy spellslots/);
  assert.match(wrapper.textContent, /Donor beast/);
  await h.route('#q=Legacy+spellslots&scope=monsters'); assert.deepEqual(names(h), []);
  await h.route('#q=unblocked+strike&scope=monsters'); assert.deepEqual(names(h), ['Ash bird']);
});

test('saving two families uses their own handles, including after a cancelled file picker', async () => {
  const writes = [], selections = [], closes = [];
  const guards = ['City guard','Watch captain'].map(name=>({...entry(name,'Guard',{hp:12}),source:'monsters/guards.yaml'}));
  const wolves = [{...entry('Wolf','Beast',{hp:7}),source:'monsters/wolves.yaml'}];
  let cancel = true;
  const h = boot({monsters:[...guards,...wolves]}, '', {showSaveFilePicker:async ({suggestedName:name}) => {
    selections.push(name);
    if (name==='wolves.yaml' && cancel) { cancel=false; throw Object.assign(new Error('Cancelled'),{name:'AbortError'}); }
    return {name, createWritable:async () => ({write:async text => writes.push({name,text}), close:async () => closes.push(name)})};
  }});
  await h.route('#section=monsters');
  const tools = h.reader.querySelector('.monster-tools');
  const source = tools.querySelector('select');
  const save = tools.querySelectorAll('button').find(button => button.textContent === 'Save source file…');
  for (const family of ['guards','wolves','wolves','guards','wolves']) {
    source.value = `monsters/${family}.yaml`;save.click();await settle();
  }
  assert.deepEqual(selections,['guards.yaml','wolves.yaml','wolves.yaml']);
  assert.deepEqual(closes,['guards.yaml','wolves.yaml','guards.yaml','wolves.yaml']);
  for(const {name,text} of writes) {
    if(name==='guards.yaml') { assert.match(text,/City guard/);assert.match(text,/Watch captain/);assert.doesNotMatch(text,/Wolf/); }
    else { assert.match(text,/Wolf/);assert.doesNotMatch(text,/City guard|Watch captain/); }
  }
  assert.match(tools.textContent,/data\/monsters\/wolves\.yaml/);
});

test('a spell-owned creature downloads an inline YAML fragment with its owner path and no family collection',async()=>{
  const creature={...entry('Lantern sprite','Summoned creatures',{hp:7}),source:'draft-spells/lvl-1-arcane-spells.yaml'};
  const h=boot({monsters:[creature]});
  await h.route('#section=monsters&entry=Lantern+sprite&group=Summoned+creatures');
  const tools=h.reader.querySelector('.monster-entry-menu');
  assert.match(tools.textContent,/data\/draft-spells\/lvl-1-arcane-spells\.yaml/);
  const buttons=tools.querySelectorAll('button');
  assert.equal(buttons.some(button=>button.textContent==='Export source file'),false);
  buttons.find(button=>button.textContent==='Export inline statblock').click();
  assert.match(h.downloads[0].name,/inline-statblock\.yaml$/);
  const text=await h.downloads[0].blob.text();
  assert.match(text,/#.*summons\[\]\.monster/);assert.equal(h.context.MonsterEditor.parseYaml(text).name,'Lantern sprite');assert.doesNotMatch(text,/^section:|^entries:/m);
});
const leveledSpells = [entry('Alpha third', 'Arcane', {lvl:'3'}), entry('Zeta first', 'Arcane', {level:1}), entry('Élan first', 'Arcane', {lvl:'1'}), entry('Beta second', 'Mystic', {lvl:'2'}), entry('Zing', 'Arcane cantrips', {description:'A cantrip'}), entry('A missing', 'Arcane', {description:'No stated spell level'})];

test('magic item browsing filters converted rules, hides original comparisons and saves item edits',async()=>{
  const storage=new Map();
  const items=[{...entry('Ember blade','Rare',{id:'ember',type:'Weapon',rarity:'Rare',desc:'An unblocked strike deals fire damage.',original_5e:'Obsolete healing surge wording.',conversion_notes:'Convert surge to rest dice.',source_name:'Workbook blade',source_price:'100 gp',source_ref:'Rare!A2:F2'}),source:'magic-items/rare.yaml'},
    {...entry('Frost ring','Uncommon',{id:'frost',type:'Ring',rarity:'Uncommon',desc:'Cold resistance.'}),source:'magic-items/uncommon.yaml'}];
  const h=boot({'magic-items':items},'',{storage});await h.route('#section=magic-items');
  assert.equal(h.document.getElementById('group'),null);
  assert.deepEqual(h.reader.querySelectorAll('.panel-name').map(node=>node.textContent),['Weapons & ammunition','Wearables & jewelry']);
  assert(h.link('Uncommon (1)'));assert(h.link('Rare (1)'));
  await h.route('#section=magic-items&browse=all');
  assert.deepEqual(names(h),['Ember blade','Frost ring']);assert(h.document.getElementById('magic-rarity'));assert(h.document.getElementById('magic-type'));
  await h.change('magic-rarity','Rare');assert.deepEqual(names(h),['Ember blade']);
  await h.route('#section=magic-items&filter=surge');assert.deepEqual(names(h),[]);
  await h.route('#section=magic-items&entry=Ember+blade&group=Rare');
  const original=h.reader.querySelectorAll('.magic-provenance').find(node=>node.querySelector('summary').textContent==='Original 5e text');assert(original);assert.equal(!!original.open,false);
  const edit=h.reader.querySelector('.magic-editor'),form=edit.querySelector('form');
  assert.equal(h.reader.querySelectorAll('.magic-provenance').length,3);
  const sourceBlock=h.reader.querySelectorAll('.magic-provenance').find(node=>node.querySelector('summary').textContent==='Source workbook');assert(sourceBlock);assert.equal(!!sourceBlock.open,false);assert(sourceBlock.textContent.includes('Workbook blade'));
  assert.equal(form.querySelectorAll('label').some(node=>/^Source /.test(node.querySelector('span')?.textContent || '')),false);
  const description=form.querySelectorAll('label').find(node=>node.querySelector('span')?.textContent==='Converted rules');assert(description);
  description.querySelector('textarea').value='A converted fire burst.';form.dispatch('submit');await settle();
  assert(h.reader.textContent.includes('A converted fire burst.'));assert.equal(storage.size,1);
  await h.route('#section=magic-items&filter=burst');assert.deepEqual(names(h),['Ember blade']);
});

test('ordinary equipment keeps source and conversion comparisons closed regardless of filename',async()=>{
  const item={...entry('Crafted blade','swords',{type:'martial',damage:'1d8s',
    desc:'Add one damage on an unblocked strike.',maneuvers:[{cut:'Attack.'}],
    original_5e:{cells:{A2:'Historical product'}},conversion_notes:'A conversion decision.',
    source_name:'Historical product',source_ref:'Notes!A2:D2'}),source:'equipment/new-crafts.yaml'};
  const h=boot({items:[item]});await h.route('#section=items&entry=Crafted+blade&group=swords');
  assert(h.reader.textContent.includes(item.details.desc));
  const comparisons=h.reader.querySelectorAll('.magic-provenance');
  assert.equal(comparisons.length,3);
  assert(comparisons.every(node=>!node.open));
  assert(comparisons.some(node=>node.textContent.includes('Historical product')));
  assert(comparisons.some(node=>node.textContent.includes('A conversion decision.')));
  const activeChapters=h.reader.querySelectorAll('.chapter').filter(node=>!node.className.includes('magic-provenance'));
  assert(activeChapters.every(node=>!node.textContent.includes('Historical product')));
});

test('source export validates and saves the unsaved editor draft before downloading its complete collection',async()=>{
  const storage=new Map(),items=['One','Two'].map((name,index)=>({...entry(name,'Rare',{id:'item-'+index,desc:'Original converted rules.',source_name:name,original_5e:'Workbook original.'}),source:'magic-items/rare.yaml'}));
  const h=boot({'magic-items':items},'',{storage});await h.route('#section=magic-items&entry=One&group=Rare');
  const form=h.reader.querySelector('.magic-editor').querySelector('form');
  const field=title=>form.querySelectorAll('label').find(node=>node.querySelector('span')?.textContent===title).querySelector(title==='Converted rules'?'textarea':'input');
  const exportButton=form.querySelectorAll('button').find(node=>node.textContent==='Export source file');
  field('Name').value='Campaign version';field('Converted rules').value='Unsaved converted burst.';exportButton.click();
  assert.equal(h.downloads.length,1);assert.equal(h.downloads[0].name,'rare.yaml');assert.equal(storage.size,1);
  const yaml=await h.downloads[0].blob.text();assert.match(yaml,/desc: \|-/);assert.match(h.downloads[0].blob.type,/yaml/);
  const exported=h.context.MonsterEditor.parseYaml(yaml);assert.equal(exported.entries.length,2);assert.equal(exported.entries[0].name,'Campaign version');assert.equal(exported.entries[0].desc,'Unsaved converted burst.');assert.equal(exported.entries[0].source_name,'One');assert.equal(exported.entries[1].name,'Two');
  field('Name').value='';exportButton.click();assert.equal(h.downloads.length,1);assert.match(form.textContent,/Each item needs a name/);
  field('Name').value='Two';exportButton.click();assert.equal(h.downloads.length,1);assert.match(form.textContent,/already has this name/);
});

test('source export recovers current editor changes when browser storage cannot save',async()=>{
  const item={...entry('One','Rare',{id:'one',desc:'Original rules.'}),source:'magic-items/rare.yaml'};
  const h=boot({'magic-items':[item]},'',{storageFailure:true});await h.route('#section=magic-items&entry=One&group=Rare');
  const form=h.reader.querySelector('.magic-editor').querySelector('form');
  form.querySelectorAll('label').find(node=>node.querySelector('span')?.textContent==='Converted rules').querySelector('textarea').value='Recovered current rules.';
  form.querySelectorAll('button').find(node=>node.textContent==='Export source file').click();
  assert.equal(h.downloads.length,1);assert.equal(h.context.MonsterEditor.parseYaml(await h.downloads[0].blob.text()).entries[0].desc,'Recovered current rules.');assert.match(form.textContent,/Source file exported.*could not save/);
});

test('hex source tiers order within level zero without changing their spell level', async () => {
  const spells = [entry('B greater','Greater hexes',{lvl:'0'}),entry('Z minor','Minor hexes',{lvl:'0'}),entry('A major','Major hexes',{lvl:'0'}),entry('B minor','Minor hexes',{lvl:'0'}),entry('Z cantrip','Arcane cantrips',{lvl:'0'}),entry('A cantrip','Mystic cantrips',{lvl:'0'}),entry('A first','Arcane spells',{lvl:'1'}),entry('A unknown','Magic rules')];
  const h = boot({spells}); await h.route('#section=spells&sort=level-asc');
  assert.deepEqual(names(h), ['A cantrip','Z cantrip','B minor','Z minor','A major','B greater','A first','A unknown']);
  const hex = h.reader.querySelectorAll('.result').find(node => node.querySelector('.result-name').textContent === 'B greater');
  assert.match(hex.textContent, /Level 0/);
  await h.route('#section=spells&sort=level-desc');
  assert.deepEqual(names(h), ['A first','B greater','A major','B minor','Z minor','A cantrip','Z cantrip','A unknown']);
  await h.route('#section=spells&sort=name');
  assert.deepEqual(names(h), ['A cantrip','A first','A major','A unknown','B greater','B minor','Z cantrip','Z minor']);
  await h.route('#section=spells&filter=minor'); assert.deepEqual(names(h), ['B minor','Z minor']);
});

test('spell class filter has four combined classes while hexes and references stay accessible', async () => {
  const groups = ['Arcane cantrips','Arcane spells','Mystic cantrips','Mystic spells','Oath cantrips','Oath spells','Occult cantrips','Occult spells','Minor hexes','Major hexes','Greater hexes','Ancient rituals','Magic rules'];
  const h = boot({spells:groups.toReversed().map((group,index)=>entry('Entry '+index,group,{lvl:'0'}))}); await h.route('#section=spells');
  const select = h.document.getElementById('group'); assert(select);
  assert.deepEqual(select.children.slice(1).map(node=>node.textContent), ['Arcane','Oath','Occult','Mystic']);
  await h.change('group','Arcane');
  assert.equal(names(h).length, 2);
  assert(h.link('Minor hexes')); assert(h.link('Magic rules'));
  await h.route(h.link('Minor hexes').href);
  assert.equal(names(h).length, 1); assert.match(h.reader.querySelector('.result').textContent, /Level 0/);
});

test('browse and result-page links use plain labels', async () => {
  const {defaultSize}=await resultSizeChoices();
  const h = boot({classes:classData,spells:Array.from({length:defaultSize+2},(_,index)=>entry('Spell '+index,'Arcane spells',{lvl:'1'}))});
  await h.route('#section=classes'); assert(h.link('Browse all class entries'));
  await h.route('#section=spells'); assert(h.link('Next'));
  await h.route('#section=spells&page=2'); assert(h.link('Previous'));
});

async function resultSizeChoices(){
  const h=boot({backgrounds:[entry('Example background')]});await h.route('#section=backgrounds');
  const select=h.document.getElementById('result-page-size'),values=select.children.map(option=>option.value);
  const defaultSize=Number(select.value),larger=values.filter(value=>value!=='all'&&Number(value)>defaultSize);
  assert.ok(Number.isInteger(defaultSize)&&defaultSize>0);assert.ok(larger.length);assert.ok(values.includes('all'));
  return {defaultSize,larger,maximum:Math.max(...values.filter(value=>value!=='all').map(Number))};
}

test('searchable directories can show larger or all results while preserving filters and page ranges',async()=>{
  const {defaultSize,larger}=await resultSizeChoices(),size=Number(larger[0]),total=Math.max(defaultSize*2+17,size+17);
  for(const key of ['backgrounds','feats','monsters']){
    const records=Array.from({length:total},(_,index)=>entry('Match '+index,'Fixtures',{meta:'Medium beast',cr:1}));
    const h=boot({[key]:records});
    await h.route('#section='+key+'&view=pages&filter=Match&sort=name&page=2');
    assert.equal(names(h).length,defaultSize);
    await h.change('result-page-size',larger[0]);
    let state=new URLSearchParams(h.hash.slice(1));
    assert.equal(state.get('limit'),larger[0]);assert.equal(state.has('page'),false);
    assert.equal(state.get('filter'),'Match');assert.equal(state.get('sort'),'name');assert.equal(state.get('view'),'pages');
    assert.equal(names(h).length,size);
    assert.equal(h.reader.querySelector('.result-count').textContent,'1–'+size+' of '+total+' entries');
    await h.route(h.link('Next').href);
    assert.equal(new URLSearchParams(h.hash.slice(1)).get('limit'),larger[0]);
    assert.equal(names(h).length,Math.min(size,total-size));
    assert.equal(h.reader.querySelector('.result-count').textContent,(size+1)+'–'+Math.min(size*2,total)+' of '+total+' entries');
    for(const value of larger){
      await h.change('result-page-size',value);
      assert.equal(names(h).length,Math.min(Number(value),total));assert.equal(Boolean(h.link('Next')),total>Number(value));
    }
    await h.change('result-page-size','all');
    assert.equal(names(h).length,total);assert.equal(h.reader.querySelectorAll('.pagination').length,0);
    await h.route('#section='+key+'&view=pages&filter=Match&sort=name&limit=all&page=999');
    assert.equal(names(h).length,total);assert.equal(h.document.getElementById('result-page-size').value,'all');
    const input=h.document.getElementById('section-search');input.value='Missing';input.dispatch('input');await settle();
    assert.equal(names(h).length,0);assert.equal(h.document.getElementById('result-page-size').value,'all');
    assert.match(h.reader.textContent,/No matching entries/);
  }
});

test('global search retains larger result lists through typing, sorting and scope changes',async()=>{
  const {larger}=await resultSizeChoices(),size=Number(larger[0]),total=size*2+5;
  const records=Array.from({length:total},(_,index)=>entry('Match '+index,'Fixtures'));
  const h=boot({backgrounds:records,feats:[entry('Match feat','Feats')]});
  await h.route('#q=Match&scope=backgrounds&limit='+larger[0]+'&page=2');
  assert.equal(names(h).length,size);assert.equal(h.reader.querySelector('.result-count').textContent,(size+1)+'–'+(size*2)+' of '+total+' entries');
  await h.change('result-page-size','all');
  assert.equal(names(h).length,total);assert.equal(h.reader.querySelectorAll('.pagination').length,0);
  await h.change('entry-sort','name');
  const input=h.document.getElementById('search');input.value='10';input.dispatch('input');await settle();
  let state=new URLSearchParams(h.hash.slice(1));
  assert.equal(state.get('q'),'10');assert.equal(state.get('limit'),'all');assert.equal(state.get('scope'),'backgrounds');assert.equal(state.get('sort'),'name');
  assert.equal(names(h).length,records.filter(record=>record.name.includes('10')).length);
  await h.change('search-scope','feats');
  state=new URLSearchParams(h.hash.slice(1));assert.equal(state.get('limit'),'all');assert.equal(state.get('scope'),'feats');
  assert.equal(names(h).length,0);
});

test('grouped general entries honor the result limit and malformed limits keep the default',async()=>{
  const {defaultSize,larger,maximum}=await resultSizeChoices(),size=Number(larger[0]);
  const general=Array.from({length:size+17},(_,index)=>entry('General '+index));
  const h=boot({rules:[...general,entry('Grouped A','First group'),entry('Grouped B','Second group')]});
  await h.route('#section=rules&limit='+larger[0]);
  assert.equal(names(h).length,size);assert.equal(h.document.getElementById('result-page-size').value,larger[0]);
  await h.route(h.link('Next').href);assert.equal(names(h).length,17);
  for(const limit of ['0','-1',size+'oops',String(maximum+1)]){
    await h.route('#section=rules&browse=all&limit='+limit);
    assert.equal(names(h).length,defaultSize);assert.equal(h.document.getElementById('result-page-size').value,String(defaultSize));
  }
});

test('spell directory defaults to class of magic then level and name, with explicit numeric orders available', async () => {
  const h = boot({spells:leveledSpells}); await h.route('#section=spells');
  assert.deepEqual(names(h), ['Zing','Élan first','Zeta first','Alpha third','A missing','Beta second']);
  assert.equal(h.reader.querySelectorAll('.groups').length, 0);
  const sort = h.document.getElementById('entry-sort'); assert(sort); assert.equal(sort.value, 'magic-asc');
  assert(h.reader.textContent.includes('Level 0'));
  await h.route('#section=spells&sort=level-desc');
  assert.deepEqual(names(h), ['Alpha third','Beta second','Élan first','Zeta first','Zing','A missing']);
  await h.route('#section=spells&sort=name');
  assert.deepEqual(names(h), ['A missing','Alpha third','Beta second','Élan first','Zeta first','Zing']);
});

test('changing spell sort keeps filters in the bookmark and resets pagination', async () => {
  const h = boot({spells:leveledSpells}); await h.route('#section=spells&group=Arcane&filter=first&level=1&browse=all&page=3');
  await h.change('entry-sort', 'level-desc');
  const state = new URLSearchParams(h.hash.slice(1));
  assert.equal(state.get('sort'), 'level-desc'); assert.equal(state.get('group'), 'Arcane'); assert.equal(state.get('filter'), 'first'); assert.equal(state.get('level'), '1'); assert.equal(state.get('browse'), 'all'); assert.equal(state.has('page'), false);
  assert.deepEqual(names(h), ['Élan first','Zeta first']);
  assert.equal(h.document.getElementById('entry-sort').value, 'level-desc');
});

test('spell search defaults to relevance while explicit level and name order override ranking', async () => {
  const spells = [entry('Bolt', 'Arcane', {lvl:3}),entry('A first', 'Arcane', {lvl:1,description:'A bolt spell'}),entry('Z low', 'Arcane cantrips', {description:'A bolt spell'})];
  const h = boot({spells}); await h.route('#q=bolt&scope=spells');
  assert.deepEqual(names(h), ['Bolt','A first','Z low']);
  const sort = h.document.getElementById('entry-sort'); assert(sort); assert.equal(sort.value, 'relevance');
  await h.change('entry-sort','level-asc');
  assert.deepEqual(names(h), ['Z low','A first','Bolt']);
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('q'), 'bolt');
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('scope'), 'spells');
  await h.change('entry-sort','name'); assert.deepEqual(names(h), ['A first','Bolt','Z low']);
  await h.route('#section=spells&filter=bolt'); assert.deepEqual(names(h), ['Bolt','A first','Z low']);
  await h.route('#section=spells&filter=bolt&sort=level-asc'); assert.deepEqual(names(h), ['Z low','A first','Bolt']);
});

test('editing search text retains explicit order and changing scope removes incompatible order', async () => {
  const h = boot({spells:leveledSpells, monsters:[entry('A creature','Creatures',{cr:1})]});
  await h.route('#q=first&scope=spells&sort=level-desc&page=2');
  const search = h.document.getElementById('search'); search.value = 'second'; search.dispatch('input'); await settle();
  const state = new URLSearchParams(h.hash.slice(1));
  assert.equal(state.get('q'), 'second'); assert.equal(state.get('scope'), 'spells'); assert.equal(state.get('sort'), 'level-desc'); assert.equal(state.has('page'), false);
  assert.deepEqual(names(h), ['Beta second']);
  await h.change('search-scope','monsters');
  assert.equal(new URLSearchParams(h.hash.slice(1)).has('sort'), false);
  assert.equal(h.document.getElementById('entry-sort').value, 'relevance');
});

test('monster challenge ordering respects fractions and keeps unknown challenge last', async () => {
  const h = boot({monsters:[entry('A giant','Creatures',{cr:'3'}),entry('Z small','Creatures',{cr:'1/4'}),entry('B beast','Creatures',{cr:'1/2'}),entry('A unknown','Creatures',{hp:1})]});
  await h.route('#section=monsters&view=list'); assert.deepEqual(names(h), ['Z small','B beast','A giant','A unknown']);
  assert.equal(h.document.getElementById('entry-sort').value, 'challenge-asc');
  await h.change('entry-sort','challenge-desc'); assert.deepEqual(names(h), ['A giant','B beast','Z small','A unknown']);
  assert(h.reader.querySelectorAll('.monster-list-cr').some(node=>node.textContent.includes('CR 1/4')));
});

test('monster manual starts with creature families and combines family theme type CR text and display filters', async () => {
  const h=boot({monsters:[
    {...entry('Reef shark','Workbook',{meta:'Large beast',cr:'2',encounter_theme:'Seas & coasts'}),source:'monsters/sharks.yaml'},
    {...entry('Frost shark','Other import',{meta:'Large beast',cr:'4',encounter_theme:'Frozen wastes'}),source:'monsters/sharks.yaml'},
    {...entry('Sea guardian','Recovered fauna',{meta:'Large elemental',cr:'4',encounter_theme:'Seas & coasts'}),source:'monsters/elemental-guardians.yaml'}
  ]});
  await h.route('#section=monsters');
  assert.equal(h.link('Pending reviews').href,'#section=geomancy-review');
  assert.equal(h.document.getElementById('entry-view').value,'families');
  assert.equal(h.document.getElementById('group'),null);
  assert.deepEqual(h.reader.querySelectorAll('.panel-name').map(n=>n.textContent),['Elemental guardians','Sharks']);
  assert.deepEqual(h.reader.querySelectorAll('.panel-count').map(n=>n.textContent),['1 monster','2 monsters']);
  assert.equal(names(h).length,0);
  const sharks=h.reader.querySelectorAll('.monster-family-card').find(n=>n.textContent.startsWith('Sharks'));
  await h.route(sharks.href);assert.deepEqual(names(h),['Reef shark','Frost shark']);
  assert.equal(h.reader.querySelector('h1').textContent,'Sharks');
  assert.equal(h.document.getElementById('monster-family').value,'Sharks');
  await h.change('monster-theme','Seas & coasts');assert.deepEqual(names(h),['Reef shark']);
  await h.change('monster-cr','2-5');
  const beast=h.reader.querySelectorAll('.monster-type-chip').find(n=>n.textContent==='Beast');await h.route(beast.href);assert.deepEqual(names(h),['Reef shark']);
  const input=h.document.getElementById('section-search');input.value='reef';input.dispatch('input');await settle();
  await h.change('entry-view','pages');assert.deepEqual(names(h),['Reef shark']);
  let state=new URLSearchParams(h.hash.slice(1));assert.equal(state.get('family'),'Sharks');assert.equal(state.get('theme'),'Seas & coasts');assert.equal(state.get('cr'),'2-5');assert.equal(state.get('type'),'beast');assert.equal(state.get('filter'),'reef');
  assert.match(h.reader.querySelector('.applied-filters').textContent,/Sharks/);
  await h.route(h.link('Clear all').href);state=new URLSearchParams(h.hash.slice(1));assert.equal(state.has('family'),false);assert.equal(state.has('theme'),false);assert.equal(state.get('view'),'pages');assert.equal(names(h).length,3);
  await h.change('entry-view','families');assert.equal(h.reader.querySelectorAll('.monster-family-card').length,2);
  await h.route('#section=monsters&group=Workbook');assert.deepEqual(names(h),['Reef shark']);
  await h.route('#q=Seas+%26+coasts&scope=monsters');assert.deepEqual(names(h),['Reef shark','Sea guardian']);assert.doesNotMatch(h.reader.querySelector('.result-meta').textContent,/Workbook|Recovered/);
});

test('newest additions toggle groups filtered creatures and survives URL navigation without dates',async()=>{
  const latest={id:'2026-12-03-test',label:'Elven creatures & other monsters',order:2},old={id:'older',label:'Earlier creature conversions',order:1};
  const h=boot({monsters:[
    {...entry('Old guard','Source',{type:'humanoid',cr:'1',source_addition_batch:old}),source:'monsters/guards.yaml'},
    {...entry('New guard','Source',{type:'humanoid',cr:'4',encounter_theme:'Wilderness',source_addition_batch:latest}),source:'monsters/guards.yaml'},
    {...entry('New owl','Source',{type:'beast',cr:'2',source_addition_batch:latest}),source:'monsters/owls.yaml'},
    {...entry('Unmarked guard','Source',{type:'humanoid',cr:'3'}),source:'monsters/guards.yaml'}
  ]});
  await h.route('#section=monsters');assert.equal(h.reader.querySelectorAll('.monster-family-card').length,2);
  let toggle=h.document.getElementById('monster-newest');assert.ok(toggle);assert.equal(toggle.type,'checkbox');assert.equal(toggle.checked,false);
  toggle.click();await h.route(h.hash);
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('newest'),'1');assert.equal(h.document.getElementById('monster-newest').checked,true);
  assert.deepEqual(names(h),['New owl','New guard','Old guard','Unmarked guard']);
  assert.deepEqual(h.reader.querySelectorAll('.monster-batch-heading').map(node=>node.textContent),['Elven creatures & other monsters','Earlier creature conversions','Earlier additions']);
  assert.deepEqual(h.reader.querySelectorAll('.monster-batch-count').map(node=>node.textContent),['2 creatures','1 creature','1 creature']);
  assert.doesNotMatch(h.reader.textContent,/2026-12-03-test/);
  await h.change('monster-family','Guards');await h.change('monster-cr','2-5');
  assert.deepEqual(names(h),['New guard','Unmarked guard']);assert.equal(h.reader.querySelectorAll('.monster-batch-heading').length,2);
  const humanoid=h.reader.querySelectorAll('.monster-type-chip').find(node=>node.textContent==='Humanoid');await h.route(humanoid.href);
  await h.change('monster-theme','Wilderness');
  const input=h.document.getElementById('section-search');input.value='new';input.dispatch('input');await settle();await h.route(h.hash);
  assert.deepEqual(names(h),['New guard']);assert.equal(h.reader.querySelector('.monster-batch-count').textContent,'1 creature');
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('newest'),'1');
  const open=h.reader.querySelector('.monster-disclosure');open.querySelector('summary').click();
  assert.match(h.link('Open monster page').href,/entry=New\+guard/);
  toggle=h.document.getElementById('monster-newest');toggle.click();await h.route(h.hash);
  const params=new URLSearchParams(h.hash.slice(1));assert.equal(params.has('newest'),false);assert.equal(params.get('family'),'Guards');assert.equal(params.get('theme'),'Wilderness');assert.equal(params.get('cr'),'2-5');assert.equal(params.get('type'),'humanoid');assert.equal(params.get('filter'),'new');
  assert.equal(h.reader.querySelectorAll('.monster-batch-heading').length,0);assert.deepEqual(names(h),['New guard']);
  await h.route('#section=monsters&newest=1');h.document.getElementById('monster-newest').click();await h.route(h.hash);
  assert.equal(h.reader.querySelectorAll('.monster-family-card').length,2);
});

test('newest mode restores pages when switched off and explicit display selection exits batch view',async()=>{
  const h=boot({monsters:[{...entry('Guard','Source',{type:'humanoid',cr:'1'}),source:'monsters/guards.yaml'}]});
  await h.route('#section=monsters&view=pages');h.document.getElementById('monster-newest').click();await h.route(h.hash);
  assert.equal(h.reader.querySelectorAll('.monster-disclosure').length,1);assert.equal(h.document.getElementById('entry-view').value,'list');
  h.document.getElementById('monster-newest').click();await h.route(h.hash);
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('view'),'pages');assert.equal(h.reader.querySelectorAll('.monster-disclosure').length,0);
  await h.route('#section=monsters&newest=1');await h.change('entry-view','pages');
  assert.equal(new URLSearchParams(h.hash.slice(1)).has('newest'),false);assert.equal(h.document.getElementById('monster-newest').checked,false);
});

test('multi-theme filters count shared monsters once and find their secondary theme in search',async()=>{
  const h=boot({monsters:[
    {...entry('Reef shark','Beasts',{type:'beast',cr:'2',encounter_theme:['Seas & coasts','Night encounters']}),source:'monsters/sharks.yaml'},
    {...entry('Night watcher','Guard',{type:'humanoid',cr:'4',encounter_theme:'Night encounters'}),source:'monsters/guards.yaml'}
  ]});
  await h.route('#section=monsters&view=list');
  assert.deepEqual(h.document.getElementById('monster-theme').children.map(option=>option.textContent),['All themes & settings','Night encounters (2)','Seas & coasts (1)']);
  await h.change('monster-theme','Night encounters');assert.deepEqual(names(h),['Reef shark','Night watcher']);
  const beast=h.reader.querySelectorAll('.monster-type-chip').find(node=>node.textContent==='Beast');await h.route(beast.href);await h.change('monster-cr','2-5');assert.deepEqual(names(h),['Reef shark']);
  await h.change('monster-theme','Seas & coasts');assert.deepEqual(names(h),['Reef shark']);
  await h.route('#q=Night+encounters&scope=monsters');assert.deepEqual(names(h),['Night watcher','Reef shark']);
});

test('monster breadcrumbs and previous-next navigation stay inside their creature family across themes', async () => {
  const h=boot({monsters:[
    {...entry('A coast guard','Source one',{cr:'1',encounter_theme:'Seas & coasts'}),source:'monsters/guards.yaml'},
    {...entry('B desert guard','Source one',{cr:'2',encounter_theme:'Deserts & canyons'}),source:'monsters/guards.yaml'},
    {...entry('C sea creature','Source two',{cr:'3',encounter_theme:'Seas & coasts'}),source:'monsters/beasts.yaml'}
  ]});
  await h.route('#section=monsters&entry=A+coast+guard&group=Source+one');
  const trail=h.document.getElementById('trail');assert.match(trail.textContent,/Guards/);assert.doesNotMatch(trail.textContent,/Source one/);
  const familyLink=trail.querySelectorAll('a').find(n=>n.textContent==='Guards');assert.equal(new URLSearchParams(familyLink.href.slice(1)).get('family'),'Guards');
  const next=h.reader.querySelector('.entry-navigation').querySelector('a');assert.equal(next.getAttribute('aria-label'),'Next entry: B desert guard');
  await h.route(next.href);assert.match(h.reader.querySelector('.entry-navigation').textContent,/2 of 2/);
});

test('free-text feat requirements and class progression never become guessed directory levels', async () => {
  const h = boot({feats:[entry('A advanced','Feats',{requirements:'Level 9'}),entry('Z basic','Feats',{requirements:'Level 1'})],classes:classData});
  await h.route('#section=feats'); assert.deepEqual(names(h), ['A advanced','Z basic']);
  assert.equal(h.document.getElementById('entry-sort'), null);
  await h.route('#section=classes'); assert.deepEqual(names(h), baseNames);
});

test('a story confirmation reads as ordinary feat requirement text', async () => {
  const h=boot({feats:[entry('Charter bearer','Feats',{requirements:[{confirm:'Paid the keeper’s toll.'},'13 Strength.']})]});
  await h.route('#section=feats&group=Feats&entry=Charter+bearer');
  assert.match(h.reader.textContent,/RequirementsPaid the keeper’s toll\., 13 Strength\./);
  assert.doesNotMatch(h.reader.textContent,/ConfirmPaid|\[object Object\]/);
});

test('archetypes sort by explicit level then alphabetically within each level', async () => {
  const classes = [entry('Fighter','Base class'),Object.assign(entry('A advanced','Fighter archetype'),{requiredLevel:7,levelSource:'explicit'}),Object.assign(entry('Z early','Fighter archetype'),{requiredLevel:2,levelSource:'explicit'}),Object.assign(entry('C early','Fighter archetype'),{requiredLevel:2,levelSource:'explicit'}),entry('B unknown','Fighter archetype',{description:'At level 1 you may choose this option.'})];
  const h = boot({classes}); await h.route('#section=classes&entry=Fighter&group=Base+class');
  const links = h.reader.querySelector('.class-archetypes'); assert(links);
  assert.deepEqual(links.querySelectorAll('a').map(node=>node.textContent), ['C early','Z early','A advanced','B unknown']);
  assert.match(links.textContent, /Z early · Level 2/); assert.match(links.textContent, /A advanced · Level 7/); assert.doesNotMatch(links.textContent, /Level 1/);
  await h.route('#section=classes');
  assert.deepEqual(h.reader.querySelector('.archetype-list').querySelectorAll('a').map(node=>node.textContent), ['C early','Z early','A advanced','B unknown']);
  await h.route('#section=classes&group=Fighter+archetype'); assert.deepEqual(names(h), ['C early','Z early','A advanced','B unknown']);
  assert.equal(h.document.getElementById('entry-sort').value, 'level-asc');
  await h.change('entry-sort','name'); assert.deepEqual(names(h), ['A advanced','B unknown','C early','Z early']);
  await h.route('#section=classes&browse=all'); assert.deepEqual(names(h), ['A advanced','B unknown','C early','Fighter','Z early']);
});

test('native archetype stage metadata stays out of printed rules without mutating its source', async () => {
  const path=entry('Unregistered Path','Rogue archetypes',{archetype_level:4,sections:[
    {heading:'Path feature',body:'At 5th rogue level, gain the printed feature.'}
  ]});
  const before=JSON.stringify(path),h=boot({classes:[entry('Rogue','Base class'),path]});
  await h.route('#section=classes&entry=Unregistered+Path&group=Rogue+archetypes');
  assert.match(h.reader.textContent,/Path feature/);
  assert.match(h.reader.textContent,/At 5th rogue level, gain the printed feature/);
  assert.doesNotMatch(h.reader.textContent,/Archetype level|archetype_level/i);
  assert.equal(JSON.stringify(path),before);
});

test('a class feature level keeps its ordinary heading and body without technical record labels', async () => {
  const path=entry('Unregistered Path','Rogue archetypes',{sections:[
    {heading:'Path feature',level:4,body:'Gain the printed path feature.'}
  ]});
  const before=JSON.stringify(path),h=boot({classes:[entry('Rogue','Base class'),path]});
  await h.route('#section=classes&entry=Unregistered+Path&group=Rogue+archetypes');
  assert.deepEqual(h.reader.querySelectorAll('.field').flatMap(node=>node.querySelectorAll('h2')).map(node=>node.textContent),['Path feature']);
  assert.match(h.reader.textContent,/Gain the printed path feature\./);
  assert.doesNotMatch(h.reader.textContent,/Heading|Level4|Body|Sections/);
  assert.equal(JSON.stringify(path),before);
});

test('home uses manifest counts without fetching sections', async () => {
  const h = boot({classes: classData, spells: [entry('Arcane hex')]}); await settle();
  const links=h.reader.querySelectorAll('.panel-link');
  assert.equal(links.find(a=>a.href==='#section=classes').querySelector('.panel-count').getAttribute('aria-label'),'15 entries');
  assert.equal(links.find(a=>a.href==='#section=spells').querySelector('.panel-count').getAttribute('aria-label'),'1 entry');
  assert.deepEqual(h.calls, []);
});

test('a ready manifest global is not mistaken for a fully embedded catalog', async () => {
  const h = boot({classes:classData}, '#section=classes', {manifestGlobal:true}); await settle();
  assert.equal(h.reader.querySelectorAll('.result-name').length, 12);
  assert.deepEqual(h.calls, ['classes']);
});

test('startup waits for the manifest and follows the latest deep link', async () => {
  const gate = deferred();
  const h = boot({classes:classData, spells:[entry('Arcane hex')]}, '#section=classes', {ready:gate.promise});
  await h.route('#section=spells&entry=Arcane+hex');
  assert.match(h.reader.textContent, /Loading compendium/); assert.deepEqual(h.calls, []);
  gate.resolve(); await settle();
  assert.match(h.reader.textContent, /Arcane hex rules/); assert.deepEqual(h.calls, ['spells']);
});

test('class directory starts with twelve base classes and explicit full browsing', async () => {
  const h = boot(); await h.route('#section=classes');
  assert.deepEqual(h.reader.querySelectorAll('.result-name').map(n => n.textContent), baseNames);
  assert.equal(h.reader.querySelectorAll('.groups').length, 0);
  assert.match(h.reader.textContent, /Choose a class/i);
  assert(h.reader.querySelectorAll('a').some(n => /Browse all class entries/.test(n.textContent)));
  assert.deepEqual(h.calls, ['classes']);
  await h.route('#section=classes&browse=all');
  assert(h.reader.querySelectorAll('.result-name').some(n => n.textContent === 'Champion'));
  await h.route('#section=classes&filter=champion');
  assert.deepEqual(h.reader.querySelectorAll('.result-name').map(n => n.textContent), ['Champion']);
});

test('base class details list only their archetypes and archetypes link back', async () => {
  const h = boot(); await h.route('#section=classes&entry=Fighter&group=Base+class');
  const archetypes = h.reader.querySelector('.class-archetypes');
  assert(archetypes, 'Fighter should contain its archetypes');
  assert.deepEqual(archetypes.querySelectorAll('a').map(n => n.textContent), ['Battle master', 'Champion']);
  assert.doesNotMatch(archetypes.textContent, /Wild magic/);
  await h.route('#section=classes&entry=Champion&group=Fighter+archetype');
  assert(h.link('Base class · Fighter'));
});

test('a slow previous route cannot replace a newer route', async () => {
  const slow = deferred();
  const h = boot({classes: classData, spells: [entry('Arcane hex')]}, '', {load: key => key === 'classes' ? slow.promise : Promise.resolve()});
  await h.route('#section=classes');
  assert.match(h.reader.textContent, /Loading/i);
  await h.route('#section=spells&entry=Arcane+hex');
  assert.match(h.reader.textContent, /Arcane hex rules/);
  slow.resolve(); await settle();
  assert.match(h.reader.textContent, /Arcane hex rules/);
  assert.doesNotMatch(h.reader.textContent, /Choose a class/i);
});

test('search loads only its selected scope and preserves accent matching', async () => {
  const h = boot({classes: classData, spells: [entry('Élan bolt', 'Cantrips')]});
  await h.route('#q=elan&scope=spells');
  assert.deepEqual(h.calls, ['spells']);
  assert.deepEqual(h.reader.querySelectorAll('.result-name').map(n => n.textContent), ['Élan bolt']);
  await h.route('#q=champion');
  assert(h.reader.querySelectorAll('.result-name').some(n => n.textContent === 'Champion'));
  assert(h.calls.includes('classes'));
});

test('clearing global search keeps its view focus and scope without loading empty-query results',async()=>{
  const h=boot({classes:classData,spells:[entry('Paper ward','Arcane spells',{summons:[{monster:'Paper guardian'}]})],monsters:[entry('Paper guardian')]},'#q=ward&scope=spells&sort=name&limit=all');await settle();
  assert.deepEqual(h.calls,['spells']);
  const search=h.document.getElementById('search');search.focus();search.value='';search.dispatch('input');await settle();
  assert.match(h.reader.className,/\bsearch-index\b/);assert.equal(h.document.activeElement,search);
  assert.equal(h.document.getElementById('home-search'),null);assert.match(h.reader.textContent,/Enter a search term/i);
  let state=new URLSearchParams(h.hash.slice(1));assert.equal(state.get('view'),'search');assert.equal(state.get('q'),null);
  assert.equal(state.get('scope'),'spells');assert.equal(state.get('sort'),'name');assert.equal(state.get('limit'),'all');
  assert.deepEqual(names(h),[]);assert.deepEqual(h.calls,['spells']);
  await h.change('search-scope','classes');assert.deepEqual(h.calls,['spells'],'Empty search scope changes do not fetch catalogs');
  search.focus();search.value='fighter';search.dispatch('input');await settle();
  state=new URLSearchParams(h.hash.slice(1));assert.equal(state.get('q'),'fighter');assert.equal(state.get('scope'),'classes');
  assert.ok(names(h).includes('Fighter'));assert.equal(h.document.activeElement,search);
  search.value='   ';search.dispatch('input');await settle();assert.match(h.reader.className,/\bsearch-index\b/);
  await h.route('');assert.ok(h.document.getElementById('home-search'),'Explicit home navigation still opens the index');
  const cold=boot({classes:classData,spells:[entry('Paper ward')]},'#view=search&scope=classes');await settle();
  assert.match(cold.reader.className,/\bsearch-index\b/);assert.deepEqual(cold.calls,[]);
  await cold.route('#q=');assert.match(cold.reader.className,/\bsearch-index\b/);assert.deepEqual(cold.calls,[]);
  await cold.change('search-scope','spells');assert.match(cold.reader.className,/\bsearch-index\b/);assert.deepEqual(cold.calls,[]);
  await h.route('#section=spells&filter=ward');const scoped=h.document.getElementById('section-search');scoped.focus();scoped.value='';scoped.dispatch('input');await settle();
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('section'),'spells');assert.ok(!h.reader.className.includes('search-index'));
  assert.equal(h.document.activeElement?.id,'section-search');assert.deepEqual(names(h),['Paper ward']);
  await h.route('#q=&section=spells&entry=Paper+ward&group=Arcane+spells');
  assert.match(h.reader.textContent,/Enter a search term/i);assert.ok(!h.calls.includes('monsters'),'Empty search routes never load an entry summon catalog');
});

test('clearing a pending global search ignores late results and keeps the empty search visible',async()=>{
  const gate=deferred(),h=boot({spells:[entry('Paper ward')]},'#q=ward&scope=spells',{load:()=>gate.promise});await settle();
  const search=h.document.getElementById('search');search.focus();search.value='';search.dispatch('input');await settle();
  assert.match(h.reader.textContent,/Enter a search term/i);assert.equal(h.document.activeElement,search);
  gate.resolve();await settle();assert.match(h.reader.className,/\bsearch-index\b/);assert.deepEqual(names(h),[]);
  assert.equal(h.document.getElementById('home-search'),null);assert.deepEqual(h.calls,['spells']);
});

// Break: provisional IME text redraws and detaches the active filter before composition is committed.
test('local search preserves the composing input and applies only the committed text',async()=>{
  const h=boot({spells:[entry('炎の盾','Arcane spells'),entry('Paper ward','Arcane spells')]});await h.route('#section=spells');
  const input=h.document.getElementById('section-search');input.focus();input.value='ほ';input.setSelectionRange(1,1);
  input.dispatch('compositionstart');input.dispatch('input',{isComposing:true});input.dispatch('input',{isComposing:false});input.closest('form').dispatch('submit');await settle();
  assert.equal(h.hash,'#section=spells');assert.equal(input.isConnected,true);assert.equal(h.document.activeElement,input);
  assert.equal(names(h).length,2,'Uncommitted text must not replace the results or their input.');
  input.value='炎';input.dispatch('compositionend');input.dispatch('input',{isComposing:false});await settle();
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('filter'),'炎');assert.deepEqual(names(h),['炎の盾']);
  assert.equal(h.document.activeElement,h.document.getElementById('section-search'));
});

test('global search waits for composition while retaining its scope and result settings',async()=>{
  const h=boot({spells:[entry('炎の盾','Arcane spells'),entry('Paper ward','Arcane spells')]},'#q=ward&scope=spells&sort=name&limit=all');await settle();
  const input=h.document.getElementById('search');input.focus();input.value='ほ';input.dispatch('compositionstart');input.dispatch('input',{isComposing:true});input.dispatch('input',{isComposing:false});h.document.getElementById('search-form').dispatch('submit');await settle();
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('q'),'ward');assert.deepEqual(names(h),['Paper ward']);
  input.value='炎';input.dispatch('compositionend');await settle();
  const state=new URLSearchParams(h.hash.slice(1));assert.equal(state.get('q'),'炎');assert.equal(state.get('scope'),'spells');assert.equal(state.get('sort'),'name');assert.equal(state.get('limit'),'all');
  assert.deepEqual(names(h),['炎の盾']);assert.equal(h.document.activeElement,input);
});

// Break: an earlier navigation's async completion steals focus from a control the reader reached while waiting.
test('a slow route does not steal focus after the reader moves to the header search',async()=>{
  const loading=deferred(),h=boot({spells:[entry('Paper ward','Arcane spells')]},'',{load:()=>loading.promise});await settle();
  await h.route('#section=spells');assert.match(h.reader.textContent,/Loading/);
  const input=h.document.getElementById('search');input.focus();loading.resolve();await settle();
  assert.deepEqual(names(h),['Paper ward']);assert.equal(h.document.activeElement?.id,'search');
  input.focus();await h.route('#section=spells&filter=ward');assert.equal(h.document.activeElement?.id,'search','Existing header-search navigation focus remains unchanged.');
});

test('a slow route still focuses the reader when its original opener was removed',async()=>{
  const loading=deferred(),h=boot({spells:[entry('Paper ward','Arcane spells')]},'',{load:()=>loading.promise});await settle();
  const opener=h.reader.querySelector('.panel-link');opener.focus();opener.click();await settle();assert.equal(opener.isConnected,false);
  h.document.activeElement=h.document.body;loading.resolve();await settle();
  assert.deepEqual(names(h),['Paper ward']);assert.equal(h.document.activeElement?.id,'reader','Native focus falling back to body after removal still enters the loaded rules.');
});

test('a delayed local filter does not restore its old focus over a newer header selection',async()=>{
  const question=(name,section,current)=>entry(name,'Rule questions',{review_kind:'rule-question',review_status:'needs-design',review_origin:{section,entry:current,group:'',source:section+'.yaml'},review_questions:['Keep this rule?']});
  const loading=deferred(),h=boot({'geomancy-review':[question('Shield question','items','Paper shield'),question('Cold question','conditions','Paper cold')],items:[entry('Paper shield')],conditions:[entry('Paper cold')]},'#section=geomancy-review&kind=questions&filter=shield',{load:key=>key==='conditions'?loading.promise:Promise.resolve()});await settle();
  const local=h.document.getElementById('section-search');assert.ok(local);local.focus();local.value='cold';local.setSelectionRange(4,4);local.dispatch('input');await settle();
  assert.match(h.reader.textContent,/Loading current rules/);const header=h.document.getElementById('search');header.focus();loading.resolve();await settle();
  assert.ok(h.document.getElementById('section-search'));assert.equal(h.document.activeElement?.id,'search','A completed old filter must respect the newer focus choice.');
});

test('failed section requests show retry and retry the current route', async () => {
  let fail = true;
  const h = boot({classes: classData}, '#section=classes', {load: () => { if (fail) throw new Error('Network unavailable'); }}); await settle();
  assert.match(h.reader.textContent, /could not|unable to|couldn't/i);
  const retry = h.reader.querySelector('button'); assert(retry); assert.match(retry.textContent, /retry|try again/i);
  fail = false; retry.click(); await settle();
  assert.equal(h.reader.querySelectorAll('.result-name').length, 12);
});

test('a stale version offers reload instead of repeating an obsolete section request',async()=>{
  const error=Object.assign(new Error('New rules are available.'),{code:'RULES_UPDATED'});
  const h=boot({classes:classData},'#section=classes',{load:()=>{throw error;}});await settle();
  assert.match(h.reader.textContent,/new rules|updated/i);
  const reload=h.reader.querySelector('button');assert.match(reload.textContent,/reload.*rules/i);
  reload.click();assert.equal(h.context.location.reloads,1);assert.equal(h.calls.length,1);
});

test('an update notice preserves an editor draft and requires it to be saved or closed before reload',async()=>{
  const h=boot({classes:classData});await h.route('#section=classes');
  const editor=h.document.createElement('details'),form=h.document.createElement('form'),input=h.document.createElement('input');editor.open=true;form.append(input);editor.append(form);h.reader.append(editor);input.value='Unfinished edit';
  h.document.dispatch('input',{target:input});
  h.context.DndCatalog.announceUpdate({version:'new',requiresReload:true});
  const notice=h.document.getElementById('rules-update');assert.equal(notice.hidden,false);assert.equal(input.value,'Unfinished edit');
  notice.querySelector('button').click();assert.equal(h.context.location.reloads,0);assert.match(notice.textContent,/save|cancel|close/i);
  editor.open=false;notice.querySelector('button').click();assert.equal(h.context.location.reloads,1);
});

test('ordinary reader search and filters do not block an explicit rules reload',async()=>{
  const h=boot({classes:classData});await h.route('#section=classes');
  const form=h.document.createElement('form'),input=h.document.createElement('input');form.className='filters';form.append(input);h.reader.append(form);
  h.document.dispatch('input',{target:input});h.context.DndCatalog.announceUpdate({version:'new',requiresReload:true});
  h.document.getElementById('rules-update').querySelector('button').click();assert.equal(h.context.location.reloads,1);
  const home=boot({classes:classData});await settle();const query=home.document.getElementById('home-search');query.value='fighter';
  home.document.dispatch('input',{target:query});home.context.DndCatalog.announceUpdate({version:'new',requiresReload:true});
  home.document.getElementById('rules-update').querySelector('button').click();assert.equal(home.context.location.reloads,1,'A homepage search is not an unsaved editor');
});

test('condition and property summaries follow the shared mechanical values',async()=>{
  const disease={...entry('Diseased','Conditions'),ruleMechanics:{kind:'healing',name:'Diseased'}};
  const h=boot({conditions:[disease]});await h.route('#section=conditions&entry=Diseased');assert.match(h.reader.textContent,/Healing × 1\/2/);
  const config=JSON.parse(JSON.stringify(h.context.RulesConfig.values));config.conditions.healing[0].divisor=4;
  const changed=boot({conditions:[disease]},'',{configuration:config});await changed.route('#section=conditions&entry=Diseased');assert.match(changed.reader.textContent,/Healing × 1\/4/);
  const slow={...entry('Slow X','Armor properties'),ruleMechanics:{kind:'equipment',property:'slow'}};config.equipment.armor.slowFeetPerPoint=9;
  const armor=boot({rules:[slow]},'',{configuration:config});await armor.route('#section=rules&entry=Slow+X');assert.match(armor.reader.textContent,/speed by 9 feet/);
});

function optionalSummonFixture() {
  return {spells:[entry('Paper conjuration','Arcane spells',{lvl:'1',casting:'1 action',effect:'Keep the complete independently loaded spell rule.',
    higher_levels:'Retain the complete higher-slot rule.',summons:[{monster:'Paper familiar',notes:'Keep its control instructions.'}]})],
    monsters:[entry('Paper familiar','Fixtures',{meta:'Small construct',hp:'17',actions:[{name:'Paper strike',description:'Current familiar action.'}]})],
    rules:[entry('Steady reference','Guides',{description:'An unrelated complete reference.'})]};
}

test('a generated full spell page retains its own rules when an optional monster catalog fails',async()=>{
  const data=optionalSummonFixture(),before=JSON.stringify(data);let failMonsters=true;
  const options={load:key=>key==='monsters'&&failMonsters?Promise.reject(new Error('Creature catalog unavailable')):Promise.resolve()};
  const h=boot(data,'',options);await settle();
  h.reader.querySelectorAll('.panel-link').find(node=>node.href==='#section=spells').click();await settle();
  h.reader.querySelector('.result').click();await settle();await settle();
  const popup=h.document.querySelector('.entry-preview-dialog');assert.ok(popup.textContent.includes('Keep the complete independently loaded spell rule.'));
  assert.match(popup.querySelector('.summon-picker').textContent,/stat block is not available yet/i);
  const full=popup.querySelector('.entry-preview-full');full.click();const generated=h.openedTabs[0];assert.equal(generated,full.href);
  const page=boot(data,generated,options);await settle();await settle();
  assert.ok(page.reader.textContent.includes('Keep the complete independently loaded spell rule.'),'a related catalog failure cannot hide successfully loaded spell rules');
  assert.ok(page.reader.textContent.includes('Retain the complete higher-slot rule.'));
  const missing=page.reader.querySelector('.summon-picker');assert.ok(missing);assert.match(missing.textContent,/Paper familiar.*stat block is not available yet/s);
  assert.match(missing.textContent,/Keep its control instructions/);assert.deepEqual(page.calls,['spells','monsters']);
  failMonsters=false;await page.change('section-picker','monsters');await page.change('section-picker','spells');
  page.reader.querySelector('.result').click();await settle();await settle();
  const recovered=page.document.querySelector('.entry-preview-dialog').querySelector('.summon-picker');
  assert.match(recovered.textContent,/Current familiar action/);assert.match(recovered.textContent,/Hit Points\s*17/);assert.doesNotMatch(recovered.textContent,/not available yet/i);
  assert.equal(page.calls.filter(key=>key==='monsters').length,2,'a later successful load replaces the missing-profile fallback');
  assert.equal(JSON.stringify(data),before);
});

test('an optional summoned catalog version mismatch still requires a full rules reload',async()=>{
  const error=Object.assign(new Error('New rules are available.'),{code:'RULES_UPDATED'}),h=boot(optionalSummonFixture(),'#section=spells&entry=Paper+conjuration&group=Arcane+spells',{
    load:key=>key==='monsters'?Promise.reject(error):Promise.resolve()});await settle();await settle();
  assert.match(h.reader.textContent,/New rules are available|Rules updated/i);assert.equal(h.reader.querySelector('.summon-picker'),null);
  assert.doesNotMatch(h.reader.textContent,/Keep the complete independently loaded spell rule/);
  const reload=h.reader.querySelector('button');assert.match(reload.textContent,/reload.*rules/i);reload.click();
  assert.equal(h.context.location.reloads,1);assert.deepEqual(h.calls,['spells','monsters']);
});

test('a summoning page still requires its primary spell section and retries that request',async()=>{
  let failSpells=true;const h=boot(optionalSummonFixture(),'#section=spells&entry=Paper+conjuration&group=Arcane+spells',{
    load:key=>key==='spells'&&failSpells?Promise.reject(new Error('Spell catalog unavailable')):Promise.resolve()});await settle();
  assert.match(h.reader.textContent,/could not load Spells/i);assert.doesNotMatch(h.reader.textContent,/Keep the complete independently loaded spell rule/);assert.deepEqual(h.calls,['spells']);
  failSpells=false;const retry=h.reader.querySelector('button');assert.match(retry.textContent,/try again/i);retry.click();await settle();await settle();
  assert.match(h.reader.textContent,/Keep the complete independently loaded spell rule/);assert.match(h.reader.querySelector('.summon-picker').textContent,/Current familiar action/);
  assert.deepEqual(h.calls,['spells','spells','monsters']);assert.equal(h.context.location.reloads,0);
});

for(const code of ['', 'RULES_UPDATED'])test('a late optional monster '+(code||'network')+' failure cannot replace a newer reader route',async()=>{
  const gate=deferred(),h=boot(optionalSummonFixture(),'',{load:key=>key==='monsters'?gate.promise:Promise.resolve()});
  await h.route('#section=spells&entry=Paper+conjuration&group=Arcane+spells');assert.match(h.reader.textContent,/Loading summoned creatures/);
  await h.change('section-picker','rules');assert.match(h.reader.textContent,/Steady reference/);
  gate.reject(Object.assign(new Error('Late creature catalog failure'),code?{code}:{}));await settle();await settle();
  assert.equal(h.hash,'#section=rules');assert.match(h.reader.textContent,/Steady reference/);assert.equal(h.reader.querySelector('.summon-picker'),null);
  assert.doesNotMatch(h.reader.textContent,/Keep the complete independently loaded spell rule|could not load|Rules updated/i);
});

test('summon picker reads canonical monsters on demand and navigates cards', async () => {
  const wolves = entry('Wolf', 'Beasts', {size:'Medium', type:'Beast', ac:13, hp:11, abilities:{str:12,dex:15}, actions:[{name:'Bite',description:'Canonical bite rules'}]});
  const bears = entry('Bear', 'Beasts', {type:'Beast', hp:34, traits:[{name:'Keen smell',description:'Canonical bear trait'}]});
  const spell = entry('Summon beasts', 'Primal', {description:'Call a companion.', summons:[{monster:'Wolf',notes:'A swift companion.'},{monster:'Bear'}]});
  const h = boot({spells:[spell], monsters:[wolves,bears]});
  await h.route('#section=spells&entry=Summon+beasts');
  assert.deepEqual(h.calls, ['spells','monsters']);
  const picker = h.reader.querySelector('.summon-picker'); assert(picker);
  assert.match(picker.textContent, /Canonical bite rules/); assert.match(picker.textContent, /Canonical bear trait/);
  const cards = picker.querySelectorAll('.summon-card'); assert.equal(cards.length, 2);
  assert.match(cards[0].querySelector('a').href, /section=monsters.*entry=Wolf/);
  const buttons = picker.querySelector('.summon-controls').querySelectorAll('button'); assert.equal(buttons.length, 2);
  assert.equal(buttons[0].disabled, true); buttons[1].click(); assert.equal(buttons[1].disabled, true); assert.equal(buttons[0].disabled, false);
  assert.doesNotMatch(cards[1].textContent, /Armor class|Strength/);
  await h.route('#section=monsters&entry=Wolf&group=Beasts');
  assert.match(h.reader.textContent, /Canonical bite rules/); assert.match(h.reader.textContent, /Armor Class\s*13/);
});

test('portable catalog fallback and rules prose render safely', async () => {
  const h = boot({rules:[entry('Unsafe <script>', '', {description:'A <strong>bold</strong> rule <img src=x onerror=alert(1)>'})]}, '#section=rules&entry=Unsafe+%3Cscript%3E', {portable:true}); await settle();
  assert.match(h.reader.textContent, /Unsafe <script>/);
  assert.equal(h.reader.querySelectorAll('script,img').length, 0);
  assert.equal(h.reader.querySelector('strong').textContent, 'bold');
});

test('entry navigation stays in its original group and item category, including disabled ends', async () => {
  const items = [entry('A gear','Miscellaneous magical items'),entry('Memory stone fragment','Miscellaneous magical items'),entry('Z gear','Miscellaneous magical items')];
  const h = boot({items,spells:[entry('First','Arcane spells',{lvl:1}),entry('Last','Arcane spells',{lvl:3}),entry('Cantrip','Arcane cantrips',{lvl:0})]});
  await h.route('#section=items&entry=A+gear&group=Miscellaneous+magical+items');
  let nav = h.reader.querySelector('.entry-navigation');
  assert.equal(nav.querySelector('[aria-disabled="true"]').textContent,'Previous');
  assert.equal(nav.querySelector('a').getAttribute('aria-label'),'Next entry: Z gear');
  assert.match(nav.textContent,/1 of 2/);
  await h.route(nav.querySelector('a').href);
  nav = h.reader.querySelector('.entry-navigation');
  assert.equal(nav.querySelector('[aria-disabled="true"]').textContent,'Next');
  assert.equal(nav.querySelector('a').getAttribute('aria-label'),'Previous entry: A gear');
  await h.route('#section=spells&entry=Last&group=Arcane+spells');
  nav = h.reader.querySelector('.entry-navigation');
  assert.equal(nav.querySelector('a').getAttribute('aria-label'),'Previous entry: First');
  assert.equal(nav.querySelectorAll('a').length,1);
});

test('race comparison defaults to every entry with independent bodies and no duplicate feature picker IDs', async () => {
  const {defaultSize}=await resultSizeChoices(),total=Math.max(30,defaultSize+6);
  const races=Array.from({length:total},(_,index)=>entry('Race '+index,'Ancestries',{
    description:'Race '+index+' rules',
    sections:Array.from({length:6},(_,n)=>({heading:'Feature '+n,body:'Feature text '+n}))
  }));
  const h=boot({races});await h.route('#section=races');
  assert.equal(h.document.getElementById('entry-view').value,'list');
  assert.equal(h.reader.querySelectorAll('.comparison-entry').length,total);
  assert.equal(h.reader.querySelectorAll('#chapter-picker').length,0);
  assert.equal(h.reader.querySelectorAll('.pagination').length,0);
  const cards=h.reader.querySelectorAll('.comparison-entry');cards[0].open=true;cards[1].open=true;
  assert.equal(cards[0].open,true);assert.equal(cards[1].open,true);
  assert.match(cards.at(-1).querySelector('.comparison-body').textContent,/Feature text 5/);
  await h.change('entry-view','pages');
  assert.equal(names(h).length,defaultSize);assert(h.link('Next'));
});

test('feats and backgrounds offer a complete comparison list while retaining group and text filters', async () => {
  const {defaultSize}=await resultSizeChoices(),commonCount=Math.max(27,defaultSize+3),filteredName='Choice '+(commonCount-1);
  for(const key of ['feats','backgrounds']){
    const records=Array.from({length:commonCount+2},(_,index)=>entry('Choice '+index,index<commonCount?'Common':'Other'));
    const h=boot({[key]:records});await h.route('#section='+key+'&group=Common');
    assert.equal(names(h).length,defaultSize);
    await h.change('entry-view','list');
    assert.equal(names(h).length,commonCount);
    assert.equal(new URLSearchParams(h.hash.slice(1)).get('group'),'Common');
    const input=h.document.getElementById('section-search');input.value=filteredName;input.dispatch('input');await settle();
    assert.deepEqual(names(h),[filteredName]);
    assert.equal(h.document.getElementById('entry-view').value,'list');
  }
});

test('mini traits render under their parent ability as named nested choices without a Trait options heading', async () => {
  const race=entry('Dwarf','',{traits:[{name:'Dwarven traits',description:'Choose two traits.',minitrait_list:[{'Ironbeard':'Armor benefit.'},{name:'Craftsmanship',description:'Tool benefit.'}]}]});
  const h=boot({races:[race]});await h.route('#section=races&entry=Dwarf');
  assert.doesNotMatch(h.reader.textContent,/Trait options/);
  const list=h.reader.querySelector('.trait-children');assert(list);
  assert.equal(list.querySelectorAll('.trait-child').length,2);
  assert.match(list.parentNode.textContent,/Dwarven traitsChoose two traits/);
  assert.match(list.textContent,/IronbeardArmor benefit/);assert.match(list.textContent,/CraftsmanshipTool benefit/);
  await h.route('#section=races');assert(h.reader.querySelector('.comparison-body').querySelector('.trait-children'));
});

test('item shelves and nested weapons preserve source links and allow ordinary result pages', async () => {
  const dagger={...entry('Dagger','simple melee',{type:'simple',group:'daggers',damage:'1d4p',properties:'agile, light'}),source:'weapons.yaml'};
  const bow={...entry('Shortbow','simple ranged',{type:'simple',group:'bows',damage:'1d6p',properties:'range 60/120'}),source:'weapons.yaml'};
  const plate=entry('Plate','Heavy armor',{'Base AC':'18'}),plant=entry('Wispcap','Special flora and fungus'),potion=entry('Healing draught','Potions');
  const h=boot({items:[dagger,bow,plate,plant,potion,entry('Rope','Equipment'),entry('Iron','Special metals and alloys')]});
  await h.route('#section=items');
  assert.deepEqual(h.reader.querySelectorAll('.panel-name').map(node=>node.textContent),['Weapons','Armor & shields','Items','Consumables','Materials','Special plants & fungi']);
  await h.route('#section=items&category=weapons');
  assert(h.reader.querySelector('.weapon-tree'));
  assert.match(h.reader.textContent,/Simple weapons/);assert.match(h.reader.textContent,/Melee/);assert.match(h.reader.textContent,/Ranged/);
  const links=h.reader.querySelectorAll('.weapon-entry-link');assert.equal(links.length,2);
  assert.equal(new URLSearchParams(links[0].href.slice(1)).get('group'),'simple melee');
  await h.change('entry-view','pages');assert.deepEqual(names(h),['Dagger','Shortbow']);
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('category'),'weapons');
  await h.change('item-category','armor-shields');assert.deepEqual(names(h),['Plate']);
  await h.route('#section=items&group=Heavy+armor');assert.deepEqual(names(h),['Plate']);
});

test('a class of magic includes spells and level-zero cantrips through filters and legacy group links', async () => {
  const h=boot({spells:[entry('Arcane zero','Arcane cantrips'),entry('Arcane tenth','Arcane spells',{lvl:10}),entry('Oath zero','Oath cantrips'),entry('Oath first','Oath spells',{lvl:1})]});
  await h.route('#section=spells&group=Arcane');assert.deepEqual(names(h),['Arcane zero','Arcane tenth']);
  await h.change('spell-level','0');assert.deepEqual(names(h),['Arcane zero']);
  await h.route('#section=spells&group=Arcane+spells');assert.deepEqual(names(h),['Arcane zero','Arcane tenth']);
  await h.route('#section=spells');assert.deepEqual(names(h),['Arcane zero','Arcane tenth','Oath zero','Oath first']);
});

test('object-map trait choices like Shadowling render as individual children while named records remain intact', async () => {
  const options=Object.fromEntries(Array.from({length:15},(_,index)=>['Shadow gift '+index,'Gift rules '+index]).reverse());
  const race=entry('Shadowling','',{traits:[{name:'Shadow gifts',minitrait_list:options},{name:'Other gifts',minitrait_list:{name:'Named gift',description:'Named rules'}}]});
  const before=JSON.stringify(race);
  const h=boot({races:[race]});await h.route('#section=races&entry=Shadowling');
  const lists=h.reader.querySelectorAll('.trait-children');
  assert.equal(lists[0].querySelectorAll('.trait-child').length,1);
  assert.equal(lists[1].querySelectorAll('.trait-child').length,15);
  assert.match(lists[0].textContent,/Named giftNamed rules/);
  assert.deepEqual(lists[1].querySelectorAll('.trait-child').map(node=>node.textContent),Array.from({length:15},(_,index)=>'Shadow gift '+index+'Gift rules '+index));
  assert.equal(JSON.stringify(race),before);
});

test('named rule lists prioritize explicit levels before alphabetical ties',async()=>{
  const traits=[{name:'A later',level:7,description:'Later rules.'},{name:'Z early',level:2,description:'Early rules.'},{name:'C early',level:2,description:'Other early rules.'}],before=JSON.stringify(traits);
  const h=boot({races:[entry('Fixture ancestry','',{traits})]});
  await h.route('#section=races&entry=Fixture+ancestry');
  assert.deepEqual(h.reader.querySelectorAll('.trait-name').map(node=>node.textContent),['C early','Z early','A later']);
  assert.equal(JSON.stringify(traits),before);
});

test('magic categories combine with rarity, type and search while legacy rarity routes still work', async () => {
  const make=(name,id,type,category,rarity='Rare')=>({...entry(name,rarity,{id,type,category,rarity,desc:'Converted campaign rules.'}),source:'magic-items/rare.yaml'});
  const items=[make('Ember blade','ember','Weapon','weapons'),make('Ember arrow','arrow','Ammunition','weapons'),make('Ember common','common','Weapon','weapons','Common'),make('Ember plate','plate','Armor','armor-shields'),make('Frost ring','ring','Ring','wearables')];
  const h=boot({'magic-items':items});await h.route('#section=magic-items');
  assert.deepEqual(h.reader.querySelectorAll('.panel-name').map(node=>node.textContent),['Weapons & ammunition','Armor & shields','Wearables & jewelry']);
  assert(h.reader.querySelector('.panel-examples'));assert(h.link('Browse all 5 entries'));
  await h.route('#section=magic-items&category=weapons');assert.deepEqual(names(h),['Ember arrow','Ember blade','Ember common']);
  await h.change('magic-rarity','Rare');assert.deepEqual(names(h),['Ember arrow','Ember blade']);
  await h.change('magic-type','Weapon');assert.deepEqual(names(h),['Ember blade']);
  const query=h.document.getElementById('section-search');query.value='ember';query.dispatch('input');await settle();assert.deepEqual(names(h),['Ember blade']);
  const state=new URLSearchParams(h.hash.slice(1));assert.equal(state.get('category'),'weapons');assert.equal(state.get('rarity'),'Rare');assert.equal(state.get('type'),'Weapon');
  await h.route('#section=magic-items&group=Rare');assert.equal(names(h).length,4);
  await h.route('#section=magic-items&filter=armour');assert.deepEqual(names(h),['Ember plate']);
  await h.route('#q=jewellery&scope=magic-items');assert.deepEqual(names(h),['Frost ring']);
});

test('editing a magic category refreshes browsing and search, persists through reload and exports with stable source identity', async () => {
  const reference='Workbook — Rare!A2:D2',storage=new Map(),original={...entry('Crystal charm','Rare',{id:'crystal',type:'Wondrous item',category:'misc',rarity:'Rare',attunement:'No',desc:'A reusable charm.',source_ref:reference,original_5e:'Archived charm.'}),source:'magic-items/rare.yaml',
    magicSource:{defaults:{rarity:'Rare',attunement:'No'},reference}};
  const h=boot({'magic-items':[JSON.parse(JSON.stringify(original))]},'',{storage});await h.route('#section=magic-items&entry=Crystal+charm&group=Rare');
  let form=h.reader.querySelector('.magic-editor').querySelector('form');
  let category=form.querySelectorAll('label').find(label=>label.querySelector('span')?.textContent==='Category').querySelector('select');
  category.value='wearables';form.dispatch('submit');await settle();
  assert.match(h.document.getElementById('trail').textContent,/Wearables & jewelry/);
  await h.route('#section=magic-items&category=wearables&filter=jewellery');assert.deepEqual(names(h),['Crystal charm']);
  const reloaded=boot({'magic-items':[JSON.parse(JSON.stringify(original))]},'#section=magic-items&category=wearables',{storage});await settle();assert.deepEqual(names(reloaded),['Crystal charm']);
  await h.route('#section=magic-items&entry=Crystal+charm&group=Rare');form=h.reader.querySelector('.magic-editor').querySelector('form');
  form.querySelectorAll('button').find(button=>button.textContent==='Export source file').click();
  const exported=h.context.MonsterEditor.parseYaml(await h.downloads[0].blob.text());
  assert.equal(exported.entries[0].category,'wearables');assert.equal(exported.entries[0].id,undefined);assert.equal(exported.entries[0].group,undefined);
  assert.equal(exported.rarity,'Rare');assert.equal(exported.entries[0].reference,reference);assert.equal(exported.entries[0].original_5e,undefined);
  await h.route('#section=magic-items&category=wearables');
  h.reader.querySelectorAll('button').find(button=>button.textContent==='Export item edits').click();
  assert.equal(h.downloads[1].name,'ODnD-magic-item-edits.json');
  const backup=JSON.parse(await h.downloads[1].blob.text());assert.equal(backup.kind,'vara.magic-items');assert.equal(backup.entries[0].entry.details.id,'crystal');
});

test('magic item entry navigation never crosses its category even within the same rarity collection', async () => {
  const items=[entry('A blade','Rare',{id:'a',type:'Weapon',category:'weapons'}),entry('M ring','Rare',{id:'m',type:'Ring',category:'wearables'}),entry('Z blade','Rare',{id:'z',type:'Weapon',category:'weapons'})];
  const h=boot({'magic-items':items});await h.route('#section=magic-items&entry=A+blade&group=Rare');
  const nav=h.reader.querySelector('.entry-navigation');assert.equal(nav.querySelectorAll('a').length,1);
  assert.equal(nav.querySelector('a').getAttribute('aria-label'),'Next entry: Z blade');
  const crumbs=h.document.getElementById('trail').querySelectorAll('a');
  assert(crumbs.some(link=>link.href.includes('category=weapons')));
});


const geomancyFixture = () => [
  entry('Geomorpher compass', 'Cantrips', {level:'0', description:'Original unrestricted compass.',
    review_status:'draft', review:'A level one Mystic spell; restrict repeated information.',
    review_decision:'Give the compass a bounded sensing range.',
    review_conversion:{name:'Compass',magic_class:'Mystic',level:'1',casting:'1 action',components:'V, S',range:'Self; 10-mile sensing range',duration:'10 minutes',effect:'Proposed compass effect.',higher_levels:'At level 2, increase range.',design_notes:'All new ranges await V.'},
    review_questions:['Is ten miles the right starting range?']}),
  entry('Stone light', '1st level', {level:'1',description:'Original stone glow.',
    review_status:'draft',review:'Could work as Oath.',
    review_conversion:{name:'Gemlight',magic_class:'Oath',level:'0',casting:'1 action',components:'V, S',range:'Touch',duration:'1 hour',effect:'Proposed light effect.'}}),
  entry('Stone mail', '2nd level', {level:'2',description:'Original mail.',
    review_status:'merge',review:'Merge into Geomancy.',review_decision:'Use the existing defensive option.',
    review_related_spells:[{name:'Geomancy',group:'Arcane spells',notes:'Compare Stonemail.'}]}),
  entry('Bloomguard', '5th level', {level:'5',description:'Original bloom rules.',
    review_status:'needs-design',review:'Needs a defensive direction.',
    review_author_response:'Have the vines protect an ally, but the rest of this response is unfinished.',
    review_decision:'The latest author response is incomplete; the design still needs a decision.'}),
  entry("Earth's Guidance", 'Cantrips', {level:'0',review_status:'source-missing',draft_note:'Original description missing from the supplied PDF.'}),
  entry('Unfinished prism', '8th level', {level:'8',description:'Original prism.',review_status:'unreviewed'})
];

const abilityProposalFixture = () => entry('Fey step', 'Elf ability proposals', {
  kind:'ability-proposal', category:'Trait', source_creatures:['Moon elf','Wood elf'],
  description:'Teleport to a space you can see. Keep <img src=x onerror=alert(1)> literal.\n\nThe full second source paragraph remains visible.',
  proposed_destination:'Future Ranger feature or a magic item.',
  review_status:'needs-design', review_decision:'Consider a limited travel option; keep <proposal> unresolved.',
  review_author_response:'V. says: retain <strong>this wording</strong>.',
  findings:'The current travel spell covers distance, but no class grant is proposed.',
  current_rules:[{section:'spells',name:'Travel step',group:'Mystic spells',notes:'Compare its range.'},
    {section:'classes',name:'Ranger',group:'Base class',feature:'Trailcraft',notes:'An existing exploration feature.'}],
  review_questions:['Which limit should <script>remain</script>?']
});

test('ability proposals show the full source and editorial fields openly without spell conversion controls', async () => {
  const proposal=abilityProposalFixture(),before=JSON.stringify(proposal);
  const h=boot({'geomancy-review':[proposal]});
  for(const route of ['#section=geomancy-review','#section=geomancy-review&entry=Fey+step&group=Elf+ability+proposals']){
    await h.route(route);openReviewCards(h);
    const wrap=h.reader.querySelector('.geomancy-review-entry');
    const description=wrap.querySelector('.geomancy-ability-description');
    assert(description,'The full ability source must be visible in the review body');
    assert.equal(description.localName,'section','The ability source must not be hidden in its own disclosure');
    assert.equal(description.querySelectorAll('p').map(node=>node.textContent).join('\n\n'),proposal.details.description);
    assert.equal(wrap.querySelector('.geomancy-destination').querySelector('p').textContent,proposal.details.proposed_destination);
    assert.equal(wrap.querySelector('.geomancy-author-response').querySelector('p').textContent,proposal.details.review_author_response);
    assert.equal(wrap.querySelector('.geomancy-proposal').querySelector('p').textContent,proposal.details.review_decision);
    assert.equal(wrap.querySelector('.geomancy-findings').querySelector('p').textContent,proposal.details.findings);
    assert.match(wrap.querySelector('.geomancy-questions').textContent,/<script>remain<\/script>/);
    assert.equal(wrap.querySelectorAll('img,script,strong').length,0,'Authored source and review text must remain literal');
    assert.equal(wrap.querySelectorAll('.geomancy-source,.geomancy-conversion').length,0);
    assert.doesNotMatch(wrap.textContent,/Original source spell|Proposed spell conversion|Level undefined|Level \?/);
    const comparison=h.reader.querySelector('.geomancy-comparison-entry');
    if(comparison){
      assert.match(comparison.querySelector('.result-meta').textContent,/Trait.*Future Ranger feature or a magic item/);
      assert.equal(comparison.querySelector('.comparison-open').textContent,'Open proposal page');
    }
  }
  assert.equal(JSON.stringify(proposal),before,'Reading a proposal must not modify its source data');
});

test('ability proposals retain original title frequency when the proposal name is shortened', async () => {
  const proposal=abilityProposalFixture();
  proposal.name='Charmwright’s Chime';
  proposal.details.source_ability='Charmwright’s Chime (3/day) <source>';
  proposal.details.description='The chime recovers at dawn.';
  const h=boot({'geomancy-review':[proposal]});
  for(const route of ['#section=geomancy-review','#'+new URLSearchParams({section:'geomancy-review',entry:proposal.name,group:proposal.group})]){
    await h.route(route);openReviewCards(h);
    const wrap=h.reader.querySelector('.geomancy-review-entry'),source=wrap.querySelector('.geomancy-source-ability');
    assert(source,'The original source ability title must remain visible beside its description');
    assert.equal(source.textContent,'Source ability: Charmwright’s Chime (3/day) <source>');
    assert.notEqual(source.localName,'details');
    assert(wrap.children.indexOf(source)<wrap.children.indexOf(wrap.querySelector('.geomancy-ability-description')));
    assert.equal(wrap.querySelectorAll('source').length,0,'Source titles must remain literal text');
  }
});

test('ability proposals link source creatures and current rules to their own catalog sections', async () => {
  const proposal=abilityProposalFixture();
  const h=boot({'geomancy-review':[proposal],monsters:[entry('Moon elf','Elves',{meta:'Medium humanoid',cr:1,hp:20}),entry('Wood elf','Elves',{meta:'Medium humanoid',cr:1,hp:18})],
    spells:[entry('Travel step','Mystic spells',{lvl:2,description:'Current travel rule.'})],
    classes:[entry('Ranger','Base class',{description:'Current Ranger rules.'})]});
  await h.route('#section=geomancy-review');openReviewCards(h);
  assert(h.reader.querySelector('.geomancy-source-creatures'),'A proposal must offer source-creature links');
  const creatures=h.reader.querySelector('.geomancy-source-creatures').querySelectorAll('a');
  assert.deepEqual(creatures.map(node=>node.textContent),['Moon elf','Wood elf']);
  const rules=h.reader.querySelector('.geomancy-current-rules').querySelectorAll('a');
  assert.deepEqual(rules.map(node=>node.textContent),['Travel step','Ranger · Trailcraft']);
  assert.match(h.reader.querySelector('.geomancy-current-rules').textContent,/Compare its range.*An existing exploration feature/);
  for(const [node,section,name,group] of [[creatures[0],'monsters','Moon elf',null],[rules[0],'spells','Travel step','Mystic spells'],[rules[1],'classes','Ranger','Base class']]){
    const route=new URLSearchParams(node.href.slice(1));
    assert.equal(route.get('section'),section);assert.equal(route.get('entry'),name);assert.equal(route.get('group'),group);
    await h.route(node.href);openReviewCards(h);
    assert.doesNotMatch(h.reader.textContent,/Entry unavailable/);
    assert.match(h.reader.querySelector('h1').textContent,new RegExp(name));
  }
});

test('review kind filters separate ability proposals and clear spell-only filters before showing them', async () => {
  const proposal=abilityProposalFixture(),rejected=entry('Claw swipe','Elf ability proposals',{
    kind:'ability-proposal',category:'Action',source_creatures:['Wood elf'],description:'Original claw rules.',
    proposed_destination:'No future reuse.',findings:'Rejected by the author.',review_status:'rejected',review_decision:'Do not reuse this ability.'});
  const h=boot({'geomancy-review':[...geomancyFixture(),proposal,rejected]});
  await h.route('#section=geomancy-review&proposed=Mystic&level=0');
  assert(h.document.getElementById('review-kind'),'Mixed reviews need a kind filter');
  assert.deepEqual(h.document.getElementById('review-kind').children.map(option=>[option.value,option.textContent]),
    [['all','All reviews'],['spells','Spell drafts'],['abilities','Ability reviews'],['questions','Rule questions']]);
  await h.change('review-kind','abilities');
  assert.deepEqual(names(h),['Claw swipe','Fey step']);
  let route=new URLSearchParams(h.hash.slice(1));
  assert.equal(route.get('kind'),'abilities');assert.equal(route.get('level'),null);assert.equal(route.get('proposed'),null);
  assert.equal(h.document.getElementById('spell-level'),null);
  assert.equal(h.document.getElementById('review-magic-class'),null);
  assert(!h.document.getElementById('entry-sort').children.some(option=>option.value.startsWith('level-')));
  await h.change('review-status','rejected');assert.deepEqual(names(h),['Claw swipe']);
  await h.route('#section=geomancy-review&kind=abilities&level=0&proposed=Mystic&view=pages');
  assert.deepEqual(names(h),['Claw swipe','Fey step'],'A direct ability route also ignores spell-only filters');
  assert.match(h.reader.querySelectorAll('.result').find(node=>node.querySelector('.result-name').textContent==='Fey step').querySelector('.result-meta').textContent,
    /Trait.*Future Ranger feature or a magic item/);
  await h.change('review-kind','spells');
  assert.equal(names(h).length,6);assert(!names(h).includes('Fey step'));
  assert(h.document.getElementById('spell-level'));assert(h.document.getElementById('review-magic-class'));
  await h.change('review-kind','all');assert.equal(names(h).length,8);
});

test('the monster manual and spells link to the same unfiltered pending reviews page', async () => {
  const h=boot({monsters:[entry('Moon elf','Elves',{meta:'Medium humanoid',cr:1,hp:20})],
    spells:[entry('Geomancy','Arcane spells',{lvl:'2',effect:'Current rules.'})],
    'geomancy-review':[...geomancyFixture(),abilityProposalFixture()]});
  await h.route('#section=monsters');
  const queue=h.link('Pending reviews');
  assert(queue,'The manual must offer the shared review queue');
  assert.equal(queue.href,'#section=geomancy-review');
  assert.equal(h.reader.querySelectorAll('a').filter(node=>node.href.includes('section=geomancy-review')).length,1);
  assert(!h.reader.querySelectorAll('a').some(node=>node.href.includes('elven-ability-')));
  await h.route(queue.href);
  assert.equal(h.document.getElementById('review-kind').value,'all');
  assert.equal(names(h).length,7);
  assert.equal(new Set(names(h)).size,7);
  assert(names(h).includes('Fey step'));
  await h.route('#section=spells');
  assert.equal(h.link('Pending reviews').href,queue.href);
});

test('Geomancy opens with all pending reviews while drafts remain outside the active spell lists', async () => {
  const h=boot({'geomancy-review':geomancyFixture(),spells:[entry('Geomancy','Arcane spells',{lvl:'2',effect:'Current rules.'})]});
  await h.route('#section=geomancy-review');openReviewCards(h);
  assert.equal(h.document.getElementById('review-status').value,'all');
  assert(h.document.getElementById('entry-sort').children.some(option=>option.textContent==='Source level: low to high'));
  assert.deepEqual(names(h),["Earth's Guidance",'Geomorpher compass','Stone light','Stone mail','Bloomguard','Unfinished prism']);
  const progress=h.reader.querySelector('.geomancy-review-statuses');
  assert.match(progress.textContent,/All pending reviews \(6\)/);
  assert.match(progress.textContent,/Rewritten drafts \(2\)/);
  assert.deepEqual(h.document.getElementById('review-status').children.map(option=>option.value),['all','draft','needs-design','merge','unreviewed','source-missing']);
  assert.doesNotMatch(progress.textContent,/Rejected/);
  const all=progress.querySelectorAll('a').find(link=>link.textContent==='All pending reviews (6)');
  assert.equal(all.getAttribute('aria-current'),'true');
  await h.change('review-status','draft');openReviewCards(h);
  assert.deepEqual(names(h),['Geomorpher compass','Stone light']);
  await h.route(all.href);openReviewCards(h);
  assert.equal(names(h).length,6);
  await h.change('review-status','merge');openReviewCards(h);
  assert.deepEqual(names(h),['Stone mail']);
  const related=h.reader.querySelector('.geomancy-related-spells').querySelector('a');
  assert.equal(new URLSearchParams(related.href.slice(1)).get('entry'),'Geomancy');
  assert.equal(new URLSearchParams(related.href.slice(1)).get('group'),'Arcane spells');
  await h.route('#section=spells');openReviewCards(h);
  assert.deepEqual(names(h),['Geomancy']);
  assert.equal(h.reader.querySelectorAll('.geomancy-conversion').length,0);
  assert.deepEqual(h.document.getElementById('group').children.map(option=>option.value),['','Arcane','Oath','Occult','Mystic']);
  await h.route('#q=compass&scope=spells');openReviewCards(h);
  assert.deepEqual(names(h),[]);
});

test('Geomancy proposed class, source level, text and display filters combine and persist in the route', async () => {
  const h=boot({'geomancy-review':geomancyFixture()});
  await h.route('#section=geomancy-review');
  assert.deepEqual(h.document.getElementById('review-magic-class').children.map(option=>option.value),['','Arcane','Oath','Occult','Mystic']);
  await h.change('review-magic-class','Mystic');
  assert.deepEqual(names(h),['Geomorpher compass']);
  await h.change('spell-level','0');
  await h.change('entry-view','pages');
  const search=h.document.getElementById('section-search');search.value='Compass';search.dispatch('input');await settle();
  assert.deepEqual(names(h),['Geomorpher compass']);
  const route=new URLSearchParams(h.hash.slice(1));
  assert.equal(route.get('review'),'all');assert.equal(route.get('proposed'),'Mystic');
  assert.equal(route.get('level'),'0');assert.equal(route.get('view'),'pages');
  assert.equal(route.get('filter'),'Compass');
  assert.match(h.reader.textContent,/Compass · Mystic · Level 1/);
  await h.change('review-status','needs-design');
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('proposed'),null);
  await h.route('#section=geomancy-review&review=all&filter=Gemlight');
  assert.deepEqual(names(h),['Stone light']);
  await h.route('#section=geomancy-review&review=merge');
  await h.change('review-magic-class','Mystic');
  assert.equal(new URLSearchParams(h.hash.slice(1)).get('review'),'all');
  assert.deepEqual(names(h),['Geomorpher compass']);
});

test('A pending cantrip with two proposed traditions matches either tradition filter', async () => {
  const draft = entry('Bell hex', 'Hex spell drafts', {lvl:'0', effect:'Ring a bell.',
    review_kind:'hex-conversion', review_status:'draft',
    review_conversion:{name:'Evening chime', magic_class:['Mystic','Occult'], level:'0', casting:'Action',
      components:'Verbal', range:'Self', duration:'Instantaneous', effect:'Sound a distant chime.'}});
  const h = boot({'geomancy-review':[draft]});
  for (const tradition of ['Mystic', 'Occult']) {
    await h.route('#section=geomancy-review&proposed=' + tradition + '&view=pages');
    assert.deepEqual(names(h), ['Bell hex']);
    assert.match(h.reader.textContent, /Mystic \/ Occult · Cantrip/);
  }
  await h.route('#section=geomancy-review&proposed=Arcane');
  assert.deepEqual(names(h), []);
});

test('Geomancy stale status routes show the pending queue and older rejected routes remain supported when present', async () => {
  const h=boot({'geomancy-review':geomancyFixture()});
  await h.route('#section=geomancy-review&review=rejected');
  assert.equal(h.document.getElementById('review-status').value,'all');
  assert.equal(names(h).length,6);
  assert(!h.document.getElementById('review-status').children.some(option=>option.value==='rejected'));
  const legacy=boot({'geomancy-review':[entry('Magma pebble','Cantrips',{level:'0',review_status:'rejected',review:'No to this one.'})]});
  await legacy.route('#section=geomancy-review&review=rejected');
  assert.equal(legacy.document.getElementById('review-status').value,'rejected');
  assert.deepEqual(names(legacy),['Magma pebble']);
});

test('worksheet comparison shows formatted upgrades beside the current version without changing raw cells',async()=>{
  const cells={A:'occult',B:'2',C:'Paper Blade',I:'First.||Second.',L:'Choose one:[Edge - Gain 1 damage.;Return - Recall <weapon>.]'};
  const comparison=entry('Paper Blade','Spreadsheet · Occult',{
    review_kind:'spreadsheet-comparison',review_status:'needs-design',
    review_spreadsheet:{file:'test.xlsx',sheet:'spells',row:2,url:'https://example.com',headers:{},cells,
      formatted_cells:{I:'First.\n\nSecond.',L:'Choose one:\n\n* Edge - Gain 1 damage.\n* Return - Recall <weapon>.'}},
    review_current_spells:[{name:'Paper Blade',group:'Occult spells'}]});
  const before=JSON.stringify(cells),h=boot({'geomancy-review':[comparison],spells:[entry('Paper Blade','Occult spells',{effect:'Current effect.',upgrades:'Current upgrades.'})]});
  await h.route('#section=geomancy-review&entry=Paper+Blade&group=Spreadsheet+%C2%B7+Occult');
  const sheet=h.reader.querySelector('.spreadsheet-version');
  assert.equal(sheet.querySelectorAll('li').length,2);
  assert.match(sheet.textContent,/Return - Recall <weapon>/);
  assert.doesNotMatch(sheet.textContent,/\|\||\[Edge|damage\.;Return/);
  assert.match(h.reader.textContent,/Current upgrades/);
  assert.equal(JSON.stringify(cells),before);
});

test('pending spell creatures show their canonical statblocks once in list and page views',async()=>{
  const bloom=geomancyFixture().find(record=>record.name==='Bloomguard');
  bloom.details.summons=[{monster:'Fixture Plant',entryId:'fixture-plant'}];
  const plant={...entry('Fixture Plant','Test plants',{meta:'Huge plant',ac:17,hp:88,speed:'0 ft.',traits:[{name:'Rooted',description:'Cannot move.'}]}),entryId:'fixture-plant'};
  for(const route of ['#section=geomancy-review','#section=geomancy-review&entry=Bloomguard&group=5th+level']){
    const h=boot({'geomancy-review':[bloom],monsters:[plant]});
    await h.route(route);openReviewCards(h);
    assert.ok(h.calls.includes('monsters'),'Load the creature before rendering its review');
    assert.equal(h.reader.querySelectorAll('.summon-picker').length,1,'One canonical creature picker in either view');
    const picker=h.reader.querySelector('.summon-picker');
    assert.match(picker.textContent,/Fixture Plant/);
    assert.match(picker.textContent,/88/);
    assert.match(picker.textContent,/Rooted/);
  }
});

test('Geomancy latest incomplete author follow-up is separate from the original review and keeps markup literal', async () => {
  const records=geomancyFixture(),bloom=records.find(record=>record.name==='Bloomguard');
  bloom.details.review_author_response+=' Keep <img src=x onerror=alert(1)> and <strong>literal</strong>.\n\nDo not complete <placeholder>.';
  const before=JSON.stringify(records),h=boot({'geomancy-review':records});
  for(const route of ['#section=geomancy-review','#section=geomancy-review&entry=Bloomguard&group=5th+level']){
    await h.route(route);openReviewCards(h);
    const response=h.reader.querySelector('.geomancy-author-response');
    assert(response);assert.equal(response.localName,'aside');
    assert.equal(response.querySelector('h3').textContent,"V.'s latest follow-up");
    assert.match(response.textContent,/the rest of this response is unfinished/);
    assert.match(response.textContent,/<img src=x onerror=alert\(1\)>/);
    assert.match(response.textContent,/<strong>literal<\/strong>/);
    assert.equal(response.querySelectorAll('p').length,2);
    assert.equal(response.querySelectorAll('img,script,strong,placeholder').length,0);
    const wrap=response.parentNode,original=wrap.querySelector('.geomancy-author-review');
    assert(!original.open);assert.equal(original.querySelector('p').textContent,bloom.details.review);
    assert(wrap.children.indexOf(response)<wrap.children.indexOf(original));
    assert.match(wrap.querySelector('.geomancy-decision').textContent,/still needs a decision/);
    assert.doesNotMatch(wrap.querySelector('.geomancy-source').textContent,/Needs a defensive direction|Do not complete/);
  }
  assert.equal(JSON.stringify(records),before,'Rendering must not alter the review record');
});

test('Geomancy latest review coexists with supplied spell wording in page and list views', async () => {
  const records=geomancyFixture(),bloom=records.find(record=>record.name==='Bloomguard');
  Object.assign(bloom.details,{
    review_status:'draft',review_decision:'A complete new draft remains pending author evaluation.',
    review_author_verdict:'Reevaluate the supplied wording. Keep <img src=x onerror=alert(1)> literal.',
    review_author_response:'As an action, direct the plant growth.\n\nRetain <strong>the supplied specification</strong>.',
    review_conversion:{name:'Bloomguard',magic_class:'Mystic',level:'4',casting:'1 action',components:'A staff',range:'Touch',duration:'8 hours',effect:'Proposed complete plant-growth rules.'}
  });
  const before=JSON.stringify(records),h=boot({'geomancy-review':records});
  for(const route of ['#section=geomancy-review','#section=geomancy-review&entry=Bloomguard&group=5th+level']){
    await h.route(route);openReviewCards(h);
    const wrap=h.reader.querySelectorAll('.geomancy-review-entry').find(node=>node.querySelector('.geomancy-author-verdict'));
    const verdict=wrap.querySelector('.geomancy-author-verdict'),wording=wrap.querySelector('.geomancy-author-response');
    assert.equal(verdict.querySelector('h3').textContent,"V.'s latest review");
    assert.equal(wording.querySelector('h3').textContent,"V.'s supplied wording");
    assert.equal(verdict.querySelector('p').textContent,bloom.details.review_author_verdict);
    assert.equal(wording.querySelectorAll('p').length,2);
    assert.match(wording.textContent,/<strong>the supplied specification<\/strong>/);
    assert(wrap.children.indexOf(verdict)<wrap.children.indexOf(wording));
    assert(wrap.children.indexOf(wording)<wrap.children.indexOf(wrap.querySelector('.geomancy-conversion')));
    assert.equal(wrap.querySelector('.geomancy-author-review').querySelector('p').textContent,bloom.details.review);
    assert.doesNotMatch(wrap.querySelector('.geomancy-source').textContent,/Reevaluate the supplied|direct the plant growth/);
    assert.equal(wrap.querySelectorAll('img,script,strong').length,0);
    assert.match(wrap.querySelector('.geomancy-conversion').textContent,/Proposed complete plant-growth rules/);
  }
  assert.equal(JSON.stringify(records),before,'Rendering must preserve all three author text layers');
});

test('Geomancy conversion verdicts stay separate and approval text cannot grant a current spell', async () => {
  const source=geomancyFixture()[0];
  source.details.review_author_verdict='Keep this in review for a later decision.';
  source.details.review_conversion_verdict='Approved <script>literal verdict</script>.';
  source.details.review_author_response='Use the supplied bounded compass wording.';
  const h=boot({'geomancy-review':[source],spells:[entry('Current rule','Mystic spells',{lvl:'1',effect:'Current rules.'})]});
  await h.route('#section=geomancy-review&entry=Geomorpher+compass&group=Cantrips');
  const verdict=h.reader.querySelector('.geomancy-conversion-verdict');
  assert.equal(verdict.querySelector('h3').textContent,"V.'s conversion review");
  assert.equal(verdict.querySelector('p').textContent,source.details.review_conversion_verdict);
  assert.equal(verdict.querySelectorAll('script').length,0);
  assert.equal(h.reader.querySelector('.geomancy-author-verdict').querySelector('p').textContent,source.details.review_author_verdict);
  assert.doesNotMatch(h.reader.querySelector('.geomancy-conversion').textContent,/Approved|literal verdict/);
  assert.doesNotMatch(h.reader.querySelector('.geomancy-source').textContent,/Approved|bounded compass wording/);
  assert.equal(source.details.review_status,'draft');
  await h.route('#section=spells');
  assert.deepEqual(names(h),['Current rule']);
  assert.equal(h.reader.querySelectorAll('.geomancy-conversion,.geomancy-conversion-verdict').length,0);
});

test('review references expose all source blocks and material rows in page and list views as literal text', async () => {
  const reference={title:'Original construct and infusion reference',source_ref:'Original author draft, pages 10-12',
    blocks:[{title:'Original spell',text:'Complete original casting and duration.\n\nKeep <img src=x onerror=alert(1)> literal.'},
      {title:'Original creature statistics',text:'Armor, health, traits and every original action.'}],
    tables:[{title:'Original material properties',columns:['Material','Effect'],
      rows:[['Quartz','Store <script>literal energy</script>.'],['Clay','Reshape the body.'],['Iron','']]}]};
  const source=entry('Construct project','5th level',{level:'5',description:'Original source body.',review_status:'needs-design',
    review_author_verdict:'Leave this project pending.',review_reference:reference,review_questions:['Which material rules should survive?']});
  const before=JSON.stringify(source),h=boot({'geomancy-review':[source],spells:[entry('Current spell','Mystic spells',{lvl:'1'})]});
  for(const route of ['#section=geomancy-review','#section=geomancy-review&entry=Construct+project&group=5th+level']){
    await h.route(route);openReviewCards(h);
    const section=h.reader.querySelector('.geomancy-reference');
    assert(section);assert.equal(section.localName,'section','The reference must be expanded rather than hidden in a disclosure');
    assert.equal(section.querySelector('h2').textContent,reference.title);
    assert.equal(section.querySelector('.geomancy-reference-source').textContent,reference.source_ref);
    const blocks=section.querySelectorAll('.geomancy-reference-block');
    assert.deepEqual(blocks.map(block=>block.querySelector('h3').textContent),reference.blocks.map(block=>block.title));
    assert.deepEqual(blocks.map(block=>block.querySelectorAll('p').map(p=>p.textContent).join('\n\n')),reference.blocks.map(block=>block.text));
    const table=section.querySelector('table');
    assert.equal(table.querySelector('caption').textContent,reference.tables[0].title);
    assert.deepEqual(table.querySelectorAll('th').map(cell=>cell.textContent),reference.tables[0].columns);
    assert(table.querySelectorAll('th').every(cell=>cell.getAttribute('scope')==='col'));
    assert.deepEqual(table.querySelector('tbody').querySelectorAll('tr').map(row=>row.querySelectorAll('td').map(cell=>cell.textContent)),reference.tables[0].rows);
    assert.equal(section.querySelector('.geomancy-reference-scroll').getAttribute('tabindex'),'0');
    assert.equal(section.querySelectorAll('img,script').length,0);
    const wrap=section.parentNode;
    assert(wrap.children.indexOf(section)<wrap.children.indexOf(wrap.querySelector('.geomancy-questions')));
    assert(wrap.children.indexOf(section)<wrap.children.indexOf(wrap.querySelector('.geomancy-source')));
    assert.doesNotMatch(wrap.querySelector('.geomancy-source').textContent,/Complete original casting|Store|material properties/);
    assert.equal(wrap.querySelectorAll('.geomancy-conversion').length,0);
  }
  assert.equal(JSON.stringify(source),before,'Reference rendering must preserve source material and manual review status');
  await h.route('#section=spells');openReviewCards(h);
  assert.deepEqual(names(h),['Current spell']);
  assert.equal(h.reader.querySelectorAll('.geomancy-reference').length,0);
});

test('review references support either narrative blocks or material tables without fixed creature assumptions', async () => {
  for(const content of [{blocks:[{title:'Notes',text:'A complete source note.'}]},
    {tables:[{title:'Properties',columns:['Property'],rows:[['A complete source property.']]}]}]){
    const source=entry('Unrelated review project','1st level',{level:'1',description:'Original source.',review_status:'needs-design',
      review_reference:{title:'Source reference',source_ref:'Another source',...content}});
    const h=boot({'geomancy-review':[source]});
    await h.route('#section=geomancy-review');openReviewCards(h);
    const section=h.reader.querySelector('.geomancy-reference');
    assert(section);assert.match(section.textContent,/A complete source/);
    assert.equal(section.querySelectorAll('.geomancy-reference-block').length,content.blocks?.length||0);
    assert.equal(section.querySelectorAll('table').length,content.tables?.length||0);
  }
});

test('Geomancy page and list share the proposed rules, collapsed source and literal author comments', async () => {
  const records=geomancyFixture(),source=records[0],before=JSON.stringify(records);
  source.details.review='Literal <img src=x onerror=alert(1)> and <strong>review</strong>.\nKeep <placeholder> unchanged.';
  source.details.review_questions.push('Should <script>literal</script> be retained?');
  const h=boot({'geomancy-review':records});
  await h.route('#section=geomancy-review');openReviewCards(h);
  let draft=h.reader.querySelector('.geomancy-conversion');
  assert.equal(draft.querySelector('.geomancy-conversion-name').textContent,'Compass');
  assert.match(draft.textContent,/Mystic · Level 1/);
  let original=draft.parentNode.querySelector('.geomancy-source');
  assert(!original.open);assert.match(original.textContent,/Original unrestricted compass/);
  let review=draft.parentNode.querySelector('.geomancy-author-review');
  assert(!review.open);assert.equal(review.querySelector('p').textContent,source.details.review);
  assert.equal(draft.parentNode.querySelectorAll('img,script,strong').length,0,'Author comments and questions must stay literal text');
  assert.match(h.reader.querySelector('.geomancy-questions').textContent,/<script>literal<\/script>/);
  await h.route('#section=geomancy-review&entry=Geomorpher+compass&group=Cantrips');openReviewCards(h);
  draft=h.reader.querySelector('.geomancy-conversion');
  assert.equal(draft.querySelector('.geomancy-conversion-name').textContent,'Compass');
  assert.equal(h.reader.querySelectorAll('.geomancy-review-entry').length,1);
  original=h.reader.querySelector('.geomancy-source');
  assert(!original.open);assert.match(original.textContent,/Original unrestricted compass/);
  assert.doesNotMatch(original.textContent,/Give the compass a bounded|await V/);
  assert.equal(h.reader.querySelector('.geomancy-author-review').querySelector('p').textContent,source.details.review);
  assert.equal(records[1].details.review_conversion.name,'Gemlight');
  const expected=JSON.parse(before);expected[0].details.review=source.details.review;expected[0].details.review_questions=source.details.review_questions;
  assert.equal(JSON.stringify(records),JSON.stringify(expected),'Rendering must not mutate the catalog');
});

test('Geomancy missing source text is visible without opening its preserved source record', async () => {
  const missing=entry("Earth's Guidance",'Cantrips',{level:'0',review_status:'source-missing',draft_note:'Original description missing from the supplied PDF.'});
  const h=boot({'geomancy-review':[missing]});
  await h.route('#section=geomancy-review');openReviewCards(h);
  assert.equal(h.document.getElementById('review-status').value,'all');
  assert.match(h.reader.querySelector('.geomancy-decision').textContent,/Original description missing/);
  const source=h.reader.querySelector('.geomancy-source');
  assert(!source.open);assert.match(source.textContent,/Original description missing/);
  assert.equal(h.reader.querySelectorAll('.geomancy-author-review').length,0);
});

function golemBuilderFixture() {
  const catalog=require('./helpers/catalog.cjs')();
  const reviews=JSON.parse(JSON.stringify(catalog.find(section=>section.key==='geomancy-review').entries
    .filter(record=>record.details.kind!=='ability-proposal'&&!record.details.review_kind)));
  assert.deepEqual(reviews.map(record=>record.name).sort(),['Bloomguard','Geochemical Golem']);
  const golem=reviews.find(record=>record.name==='Geochemical Golem');
  const descriptor=golem.details.review_builder;
  assert.equal(descriptor?.kind,'monster-infusions','The published review must resolve the real builder');
  const embedded=descriptor.entry;
  const profile=catalog.find(section=>section.key==='monsters').entries.find(record=>
    record.source===embedded.source&&record.group===embedded.group&&record.name===embedded.name);
  assert(profile,'The embedded profile must still identify an actual compendium monster');
  const {sourceRecord:exportSeed,...readerProfile}=profile;
  assert.deepEqual(embedded,readerProfile,'The review reuses every field of the final reader profile; typed export data stays separate');
  const normalSpells=catalog.find(section=>section.key==='spells').entries;
  for(const record of reviews)assert(!normalSpells.some(spell=>spell.name===record.name),'Pending sources remain review-only');
  // Keep the legacy summon link and a monster-section manifest available. The
  // embedded builder must not depend on fetching that section or add a second UI.
  golem.details.summons=[{monster:profile.name}];
  // Isolate the embedded builder: other review cards can independently need
  // their linked creature catalog, as covered by the summon-picker tests.
  return {golem,profile,data:{'geomancy-review':[golem],monsters:[profile]}};
}

function golemInfusionControl(builder,name) {
  const input=builder.querySelectorAll('.monster-infusion-choice').find(node=>
    node.getAttribute('aria-label')==='Add '+name+' infusion');
  assert(input,'Missing material control: '+name);
  return input;
}

function assertGolemSelection(builder,profile,selected) {
  const options=profile.details.material_options;
  const chosen=options.filter(option=>selected.has(option.name));
  const cost=Math.max(1000,chosen.reduce((sum,option)=>sum+Number(option.cost_gp),0))
    +(chosen.length>=3?400:0)+(chosen.length>=4?2000:0);
  assert.equal(builder.querySelector('.monster-infusion-cost').textContent,
    'Creation materials: '+cost.toLocaleString('en-US')+' gp');
  const summary=builder.querySelector('.monster-infusion-configuration');
  const active=summary.querySelector('.monster-infusion-active');
  const names=active?active.querySelectorAll('li').map(row=>row.firstElementChild.textContent.replace(/:\s*$/,'')):[];
  assert.deepEqual(names,chosen.map(option=>option.name).sort(new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare));
  for(const option of chosen)assert(active.textContent.includes(option.effect),option.name+' must show its actual selected effect');
  for(const option of options){
    const input=golemInfusionControl(builder,option.name);
    assert.equal(Boolean(input.checked),selected.has(option.name),option.name);
    assert.equal(Boolean(input.disabled),chosen.length>=4&&!selected.has(option.name),option.name);
  }
}

function exerciseGolemBuilder(h,fixture) {
  const builder=h.reader.querySelector('.geomancy-review-builder');
  assert(builder,'The live builder must be available in the reader');
  const outer=builder.closest('.comparison-entry');
  if(outer){if(!outer.open)outer.querySelector('.comparison-heading').click();assert.equal(outer.open,true);}
  assert.equal(builder.querySelector('.monster-infusion-picker').open,true,'Materials are directly accessible in review');
  assert.deepEqual(builder.querySelectorAll('.monster-infusion-choice').map(node=>node.getAttribute('aria-label')).sort(),
    fixture.profile.details.material_options.map(option=>'Add '+option.name+' infusion').sort());
  const review=builder.closest('.geomancy-review-entry'),order=review.querySelectorAll('*');
  for(const selector of ['.geomancy-author-verdict','.geomancy-questions','.geomancy-builder-reference']){
    const background=review.querySelector(selector);
    if(background)assert(order.indexOf(builder)<order.indexOf(background),'The builder precedes '+selector);
  }
  const reference=review.querySelector('.geomancy-builder-reference');
  assert.equal(reference.localName,'details');
  assert.equal(Boolean(reference.open),false,'The full original tables are secondary, collapsed background');
  assert(reference.querySelector('.geomancy-reference'));
  assert.equal(h.reader.querySelector('.summon-picker'),null);
  assert.equal(h.reader.querySelector('.summon-card'),null);
  const baseLead=builder.querySelector('.monster-stat-lead').textContent;
  const baseDefenses=builder.querySelector('.monster-stat-secondary').textContent;
  const baseActions=builder.querySelector('.monster-stat-actions').textContent;
  assert(baseDefenses.includes(fixture.profile.details.damage_resistances));
  const selected=new Set();
  const choose=name=>{
    const input=golemInfusionControl(builder,name);
    assert.equal(Boolean(input.disabled),false,name+' must be selectable');
    input.click();
    if(selected.has(name))selected.delete(name);else selected.add(name);
    assertGolemSelection(builder,fixture.profile,selected);
  };
  assertGolemSelection(builder,fixture.profile,selected);
  choose('Lanthara Crystal');
  const baseAC=Number(String(fixture.profile.details.ac).match(/^\s*(\d+)/)[1]);
  assert.match(builder.querySelector('.monster-infusion-changes').textContent,
    new RegExp('Configured Armor Class '+(baseAC+2)));
  choose('Holmara Rock');
  assert.match(builder.querySelector('.monster-infusion-changes').textContent,/melee attack rolls, Block DCs and damage \+2/);
  choose('Gadolix Shard');
  choose('Dyspraxium Salt');
  const extra=golemInfusionControl(builder,'Euralite Gem');
  assert.equal(extra.disabled,true);
  extra.click();
  assert.equal(extra.checked,false,'A fifth material cannot be selected');
  assertGolemSelection(builder,fixture.profile,selected);
  // Existing behavior previews bonuses and the selected source rules while the
  // displayed base profile and its resistances remain an immutable reference.
  assert.equal(builder.querySelector('.monster-stat-lead').textContent,baseLead);
  assert.equal(builder.querySelector('.monster-stat-secondary').textContent,baseDefenses);
  assert.equal(builder.querySelector('.monster-stat-actions').textContent,baseActions);
  choose('Lanthara Crystal');
  assert.match(builder.querySelector('.monster-infusion-changes').textContent,/Armor Class unchanged/);
  choose('Euralite Gem');
  for(const name of Array.from(selected))choose(name);
  assert.match(builder.querySelector('.monster-infusion-summary-title').textContent,/no infusions selected/);
  assert.equal(builder.querySelector('.monster-infusion-active'),null);
  assert.equal(h.calls.includes('monsters'),false,'The embedded builder never fetches the full monster catalog');
}

for(const layout of ['index','single-entry']){
  test('the Golem review '+layout+' runs the existing infusion builder through real material clicks',async()=>{
    const fixture=golemBuilderFixture(),before=JSON.stringify(fixture.data);
    const h=boot(fixture.data,'',{load:key=>{assert.notEqual(key,'monsters','No separate monster-section fetch is needed');}});
    const route=layout==='index'?'#section=geomancy-review':'#'+new URLSearchParams({
      section:'geomancy-review',entry:fixture.golem.name,group:fixture.golem.group});
    await h.route(route);openReviewCards(h);
    assert.equal(Boolean(h.reader.querySelector('.comparison-list')),layout==='index');
    exerciseGolemBuilder(h,fixture);
    assert.equal(JSON.stringify(fixture.data),before,'Selections must never mutate review or monster source data');
  });
}

test('independent review builders do not share selections even when they share one source profile',async()=>{
  const fixture=golemBuilderFixture(),second=JSON.parse(JSON.stringify(fixture.golem));
  second.name='Second golem preview';
  second.details.review_builder.entry=fixture.golem.details.review_builder.entry;
  fixture.data['geomancy-review'].push(second);
  const before=JSON.stringify(fixture.data);
  const h=boot(fixture.data,'',{load:key=>{assert.notEqual(key,'monsters');}});
  await h.route('#section=geomancy-review');openReviewCards(h);
  const builders=h.reader.querySelectorAll('.geomancy-review-builder');
  assert.equal(builders.length,fixture.data['geomancy-review'].filter(record=>record.details.review_builder).length);
  const firstSelection=new Set(['Lanthara Crystal']),secondSelection=new Set(['Holmara Rock']);
  golemInfusionControl(builders[0],'Lanthara Crystal').click();
  assertGolemSelection(builders[0],fixture.profile,firstSelection);
  assertGolemSelection(builders[1],fixture.profile,new Set());
  golemInfusionControl(builders[1],'Holmara Rock').click();
  assertGolemSelection(builders[0],fixture.profile,firstSelection);
  assertGolemSelection(builders[1],fixture.profile,secondSelection);
  golemInfusionControl(builders[0],'Lanthara Crystal').click();
  assertGolemSelection(builders[0],fixture.profile,new Set());
  assertGolemSelection(builders[1],fixture.profile,secondSelection);
  assert.equal(h.calls.includes('monsters'),false);
  assert.equal(JSON.stringify(fixture.data),before);
});


test('current reader tokens and optional authored IDs resolve their own entries',async()=>{
  const regular={...entry('Local feat','Local group'),entryId:'["feats","Local group","Local feat"]'};
  const authored={...entry('Authored feat','Local group',{id:'local-feat',description:'Authored feat rules'}),entryId:'["feats","id","local-feat"]'};
  const h=boot({feats:[regular,authored]});
  for(const record of [regular,authored]){
    await h.route('#'+new URLSearchParams({section:'feats',entryId:record.entryId}));
    assert.match(h.reader.textContent,new RegExp(record.name));assert.doesNotMatch(h.reader.textContent,/Entry unavailable/);
    await h.route('#'+new URLSearchParams({section:'feats',entry:record.name,group:record.group}));
    assert.match(h.reader.textContent,new RegExp(record.name));assert.doesNotMatch(h.reader.textContent,/Entry unavailable/);
  }
  await h.route('#section=feats&entry=Local+feat&entryId=missing');assert.match(h.reader.textContent,/Entry unavailable/);
});


test('duplicate current labels need a group or a unique current token',async()=>{
  const first={...entry('Shared','One',{description:'First collection rules'}),entryId:'["feats","One","Shared"]'},second={...entry('Shared','Two',{description:'Second collection rules'}),entryId:'["feats","Two","Shared"]'};
  const h=boot({feats:[first,second]});await h.route('#section=feats&entry=Shared');assert.match(h.reader.textContent,/Entry unavailable/);
  await h.route('#section=feats&entry=Shared&group=One');assert.match(h.reader.textContent,/First collection rules/);assert.doesNotMatch(h.reader.textContent,/Second collection rules/);
  await h.route('#section=feats&entry=Shared&group=Two');assert.match(h.reader.textContent,/Second collection rules/);assert.doesNotMatch(h.reader.textContent,/First collection rules/);
  await h.route('#'+new URLSearchParams({section:'feats',entryId:second.entryId}));assert.match(h.reader.textContent,/Second collection rules/);assert.doesNotMatch(h.reader.textContent,/Entry unavailable/);
});

test('renamed related entries link in both directions using the resolved section and group', async () => {
  const source = {...entry('Travel charter', 'Base class'), entryId:'travel-charter'};
  const target = {...entry('Field guide', 'Guides'), entryId:'field-guide'};
  source.relatedEntries = [{section:'design-notes', group:target.group, name:target.name, entryId:target.entryId}];
  target.relatedEntries = [{section:'classes', group:source.group, name:source.name, entryId:source.entryId}];
  const h = boot({classes:[source], 'design-notes':[entry(target.name, 'Logs'), target]});

  await h.route('#section=classes&entry=Travel+charter&group=Base+class');
  const guideLink = h.reader.querySelector('.related-link');
  assert.equal(guideLink?.textContent, 'Field guide');
  const guideRoute = new URLSearchParams(guideLink.href.slice(1));
  assert.equal(guideRoute.get('section'), 'design-notes');
  assert.equal(guideRoute.get('group'), 'Guides');
  assert.equal(guideRoute.get('entryId'), 'field-guide');

  await h.route(guideLink.href);
  assert.match(h.reader.textContent, /Field guide rules/);
  const charterLink = h.reader.querySelector('.related-link');
  assert.equal(charterLink?.textContent, 'Travel charter');
  assert.equal(new URLSearchParams(charterLink.href.slice(1)).get('entryId'), 'travel-charter');
  await h.route(charterLink.href);
  assert.match(h.reader.textContent, /Travel charter rules/);
});

test('hex-dependent abilities have visible review stars and links in their original entry', async () => {
  const source=entry('Hexer','Rogue archetypes',{sections:[{heading:'Hex magic',body:'Learn a major and greater hex.'}]});
  source.hex_review_links=[{section:'geomancy-review',entry:'Hexer — Hex magic',group:'Hex-dependent abilities',feature:'Hex magic'}];
  const h=boot({classes:[source]});
  await h.route('#section=classes&entry=Hexer&group=Rogue+archetypes');
  const flags=h.reader.querySelector('.hex-review-flags');
  assert(flags,'The source needs a visible review marker');
  assert.match(flags.textContent,/★.*Hex review/);
  assert.match(flags.textContent,/Hex magic/);
  assert.match(flags.querySelector('a').href,/section=geomancy-review/);
  assert.match(h.reader.textContent,/Learn a major and greater hex/);
});

test('hex dependency review shows source context, decisions and complete original ability', async () => {
  const source=entry('Hexer — Hex magic','Hex-dependent abilities',{
    description:'At 7th rogue level, learn a major and greater hex.',
    review_kind:'hex-dependency',review_status:'needs-design',
    review_origin:{section:'classes',entry:'Hexer',group:'Rogue archetypes',source:'classes/rogue/hexer.yaml',feature:'Hex magic'},
    review_decision:'Review this dependency without changing its rules.',
    review_questions:['Keep, rewrite, replace, or delete this ability?']
  });
  const h=boot({'geomancy-review':[source]});
  await h.route('#section=geomancy-review');openReviewCards(h);
  assert.match(h.reader.querySelector('.hex-review-origin').textContent,/Hex magic/);
  assert.match(h.reader.querySelector('.hex-review-origin').querySelector('a').href,/section=classes/);
  const original=h.reader.querySelector('.geomancy-source');
  assert(original.open,'Abilities should be readable immediately for a decision');
  assert.match(original.textContent,/Original ability/);
  assert.match(original.textContent,/At 7th rogue level/);
  assert.doesNotMatch(h.reader.textContent,/Source Level \?|Source Cantrip/);
  assert.equal(h.reader.querySelectorAll('.geomancy-author-verdict').length,0);
});

test('review groups let authors focus hex spell drafts or dependent abilities', async () => {
  const records=[entry('Blink hex','Hex spell drafts',{lvl:'0',review_status:'draft'}),
    entry('Hexer — Hex magic','Hex-dependent abilities',{description:'Learn a hex.',review_status:'needs-design'})];
  const h=boot({'geomancy-review':records});
  await h.route('#section=geomancy-review');
  const select=h.document.getElementById('group');
  assert(select,'Pending reviews need the group filter');
  await h.change('group','Hex-dependent abilities');
  assert.match(h.hash,/group=Hex-dependent\+abilities/);
  assert.equal(h.reader.querySelectorAll('.geomancy-comparison-entry').length,1);
  assert.match(h.reader.querySelector('.geomancy-comparison-entry').textContent,/Hexer/);
});

test('elf proposals coexist with hex reviews and offer groups from the selected review kind', async () => {
  const proposal=abilityProposalFixture();
  const dependency=entry('Hexer — Hex magic','Hex-dependent abilities',{
    description:'Learn a major hex.',review_kind:'hex-dependency',review_status:'needs-design',
    review_origin:{section:'classes',entry:'Hexer',group:'Rogue archetypes',source:'classes/rogue/hexer.yaml',feature:'Hex magic'}
  });
  const spell=entry('Blink hex','Hex spell drafts',{lvl:'0',review_status:'needs-design'});
  const h=boot({'geomancy-review':[proposal,dependency,spell]});
  await h.route('#section=geomancy-review');openReviewCards(h);
  assert.equal(names(h).length,3);
  await h.change('review-kind','abilities');openReviewCards(h);
  assert.deepEqual(names(h).sort(),['Fey step','Hexer — Hex magic']);
  assert.deepEqual(h.document.getElementById('group').children.map(option=>option.value),['','Elf ability proposals','Hex-dependent abilities']);
  const hex=h.reader.querySelectorAll('.geomancy-review-entry').find(node=>node.querySelector('.hex-review-origin'));
  assert.match(hex.textContent,/★ Hex-dependent ability/);
  assert.match(hex.querySelector('.geomancy-source').textContent,/Original ability.*Learn a major hex/);
  await h.change('group','Hex-dependent abilities');openReviewCards(h);
  assert.deepEqual(names(h),['Hexer — Hex magic']);
  await h.change('review-kind','spells');openReviewCards(h);
  assert.deepEqual(names(h),['Blink hex']);
  assert(!h.document.getElementById('group'),'The sole spell group needs no group filter');
  await h.change('review-kind','all');openReviewCards(h);
  assert.equal(names(h).length,3);
  assert.equal(new Set(names(h)).size,3);
});

test('ability proposal with a spell conversion shows both in list and page views', async () => {
  const proposal=abilityProposalFixture();
  proposal.details.source_ability='Fey step (1/day)';
  proposal.details.review_status='draft';
  proposal.details.review_conversion={
    name:'Reed ward',magic_class:'Mystic',level:'3',casting:'1 action',range:'40 ft',
    duration:'1 minute',components:'V, S',effect:'A ring of reeds shields one ally.',
    higher_levels:'At level 4, choose a second ally.',
    upgrades:'Reed shelter grants cover.',design_notes:'The duration still needs review.'
  };
  const h=boot({'geomancy-review':[proposal,geomancyFixture()[0]]});
  await h.route('#section=geomancy-review&kind=abilities');openReviewCards(h);
  assert.deepEqual(names(h),['Fey step']);
  const openProposal=h.reader.querySelector('.comparison-open');

  for(const route of [h.hash,openProposal.href]){
    await h.route(route);openReviewCards(h);
    const wrap=h.reader.querySelector('.geomancy-ability-proposal');
    const draft=wrap.querySelector('.geomancy-conversion');
    assert.ok(draft,'The converted spell must appear on its ability review card');
    assert.equal(draft.querySelector('.geomancy-conversion-name').textContent,'Reed ward');
    assert.match(draft.textContent,/Mystic · Level 3/);
    assert.deepEqual(draft.querySelector('.geomancy-conversion-stats').querySelectorAll('dd').map(node=>node.textContent),
      ['1 action','40 ft','1 minute','V, S']);
    assert.match(draft.textContent,/A ring of reeds shields one ally/);
    assert.match(draft.textContent,/At higher spell levels.*At level 4, choose a second ally/);
    assert.match(draft.textContent,/Upgrades.*Reed shelter grants cover/);
    assert.match(draft.querySelector('.geomancy-drafting-notes').textContent,/The duration still needs review/);
    assert.match(wrap.querySelector('.geomancy-source-ability').textContent,/Fey step \(1\/day\)/);
    assert.match(wrap.querySelector('.geomancy-ability-description').textContent,/Teleport to a space you can see/);
    assert.match(wrap.querySelector('.geomancy-questions').textContent,/Which limit should/);
    const source=wrap.querySelector('.geomancy-source-creatures').querySelector('a');
    const sourceRoute=new URLSearchParams(source.href.slice(1));
    assert.equal(sourceRoute.get('section'),'monsters');
    assert.equal(sourceRoute.get('entry'),'Moon elf');
  }
  assert.equal(h.reader.querySelector('h1').textContent,'Fey step');
});

function entityReader(data) {
  const h=boot(data),mounted=[];
  h.context.EntityBuilder={
    mount(options){
      const root=h.document.createElement('section');
      root.className='entity-builder';root.canLeave=()=>true;
      mounted.push({...options,root});return root;
    }
  };
  return {h,mounted};
}

test('entity builder opens from home and the monster manual, and supports direct GM links',async()=>{
  const goblin=entry('Paper goblin','Scouts',{id:'scout-a',hp:12});
  const {h,mounted}=entityReader({monsters:[goblin],spells:[]});await settle();
  const home=h.link('Entity Builder');assert.ok(home);
  assert.deepEqual(h.calls,[],'Showing a shortcut must leave the manual lazy');
  await h.route('#section=monsters');
  const link=h.link('Entity Builder');assert.equal(link.href,home.href);
  await h.route(link.href);
  assert.equal(h.document.title,'Entity Builder · ODnD');
  assert.equal(mounted.at(-1).entries[0].name,goblin.name);
  assert.equal(mounted.at(-1).initialEntry,undefined);
  await h.route(link.href+'&base=id%3Ascout-a');
  assert.equal(mounted.at(-1).initialEntry.details.hp,12);
  await h.route(link.href+'&entity=local-7');
  assert.equal(mounted.at(-1).initialRowId,'local-7');
  assert.deepEqual(h.calls,['monsters']);
  const {root,onSaved}=mounted.at(-1);
  onSaved('local-8');assert.equal(h.hash,link.href+'&entity=local-8');
  root.canLeave=()=>false;
  await h.route('#section=spells');
  assert.equal(h.reader.querySelector('.entity-builder'),root);
  assert.equal(h.hash,link.href+'&entity=local-8');
  assert.deepEqual(h.calls,['monsters']);
  root.canLeave=()=>true;
  await h.route('#section=monsters');assert.equal(h.reader.querySelector('.entity-builder'),null);
  onSaved('local-9');assert.equal(h.hash,'#section=monsters');
});

test('the configured review golem reaches Entity Builder without changing the source or eager loading',async()=>{
  const fixture=golemBuilderFixture(),{h,mounted}=entityReader(fixture.data);
  const original=JSON.stringify(fixture.data);
  await h.route('#'+new URLSearchParams({section:'geomancy-review',entry:fixture.golem.name,group:fixture.golem.group}));
  const card=h.reader.querySelector('.geomancy-review-builder');
  const check=card.querySelector('.monster-infusion-choice');check.click();assert.equal(check.checked,true);
  assert.equal(h.calls.includes('monsters'),false);
  const edit=card.querySelector('.entity-from-card');assert.ok(edit);edit.click();
  await h.route(h.hash);
  assert.equal(mounted.length,1);
  const copy=mounted[0].initialEntry;
  assert.equal(copy.name,fixture.profile.name);
  const chosen=h.context.MonsterViews.materialConfiguration(copy.details.material_options,copy.details.material_selection,copy.details.material_configuration).chosen;
  assert.equal(chosen.length,1);assert.equal(check.getAttribute('aria-label'),'Add '+chosen[0].name+' infusion');
  assert.equal(JSON.stringify(fixture.data),original);
});

test('magic weapon cards show the base maneuvers in the popup and detail without changing the editable item',async()=>{
  const base=entry('Paper spear','Spears',{type:'simple',maneuvers:[{'Vault':'Jump a fence.'},{'Pin':'Secure a cloak.'}]});
  const item={...entry('Amber spike','Rare',{type:'Weapon',base_item:'Paper spear',rarity:'Rare',desc:'Glows in the dark.'}),source:'magic-items/rare.yaml'};
  const h=boot({'magic-items':[item],items:[base]});
  await h.route('#section=magic-items&category=weapons&browse=all');
  assert.deepEqual(h.calls,['magic-items']);
  h.reader.querySelector('.result').click();await settle();
  for(const text of ['Jump a fence.', 'Secure a cloak.', 'Glows in the dark.'])assert(h.document.querySelector('.entry-preview-body').textContent.includes(text),text);
  await h.route('#section=magic-items&entry=Amber+spike&group=Rare');
  assert.match(h.reader.textContent,/Secure a cloak/);
  assert.equal(item.details.maneuvers,undefined);
  assert.equal(h.sections.find(s=>s.key==='magic-items').entries[0].details.maneuvers,undefined);
});

test('a special weapon with its own complete maneuver list keeps its explicit replacement',async()=>{
  const base=entry('Paper spear','Spears',{maneuvers:[{Vault:'Jump a fence.'}]});
  const item={...entry('Amber spike','Rare',{type:'Weapon',base_item:'Paper spear',maneuvers:[{Trip:'Knock prone.'}]}),source:'magic-items/rare.yaml'};
  const h=boot({'magic-items':[item],items:[base]});
  await h.route('#section=magic-items&entry=Amber+spike&group=Rare');
  assert.match(h.reader.textContent,/Knock prone/);
  assert.doesNotMatch(h.reader.textContent,/Jump a fence/);
  assert.deepEqual(h.calls,['magic-items']);
});

test('ability archive combines timing, type and search, preserving multiple types and source text', async()=>{
  const h=boot({'ability-archive':[
    entry('Needlework','During rest',{types:['Items','Magic'],description:'Stitch a cloak.',source_creatures:['Paper tailor']}),
    entry('Flint','During rest',{types:['Items'],description:'Sharpen a stone.'}),
    entry('Step','At will',{types:['Magic','Mobility'],description:'Travel by wind.'})
  ]});
  await h.route('#section=ability-archive');
  assert.equal(h.reader.querySelectorAll('.comparison-entry').length,3);
  await h.change('ability-type','Magic');
  assert.deepEqual(names(h),['Needlework','Step']);
  await h.change('group','During rest');
  assert.deepEqual(names(h),['Needlework']);
  assert.match(h.reader.querySelector('.comparison-heading').textContent,/During rest.*Items.*Magic/);
  assert.match(h.reader.textContent,/Paper tailor/);
  assert.equal(h.reader.textContent.split('During rest · Items · Magic').length,2,'Expanded text must not repeat its summary');
  assert.match(h.reader.querySelector('.comparison-body').textContent,/Stitch a cloak/);
  assert.match(h.reader.querySelector('.comparison-body').textContent,/From Paper tailor/);
  await h.route('#section=ability-archive&view=pages&type=Items&filter=cloak');
  assert.deepEqual(names(h),['Needlework']);
  assert.match(h.reader.querySelector('.result-meta').textContent,/Items.*Magic/);
  await h.route('#section=ability-archive&group=At+will&type=Items');
  assert.match(h.reader.textContent,/No matching entries/);
  assert.ok(h.link('Clear filters'));
});

test('spell effect checklist preserves nested instructions and common text and leaves ordinary spells alone',async()=>{
  const effect='Choose a form.\n\n* <b>Bright</b> - A glow.\n  * <b>Nested</b> note.\n* <b>Dim</b> - A shadow.\n\nBoth last a turn.';
  const spell=entry('Paper lamp','Arcane spells',{lvl:2,effect});
  spell.effectChoices=['Bright','Dim'];
  const h=boot({spells:[spell,entry('Other','Arcane spells',{lvl:2,effect})]});
  await h.route('#section=spells&entry=Paper+lamp&group=Arcane+spells');
  const inputs=h.reader.querySelector('.spell-effect-list').querySelectorAll('input');
  assert.deepEqual(inputs.map(box=>box.getAttribute('aria-label')),['Bright','Dim']);
  assert.match(h.reader.textContent,/Choose a form.*Bright.*Nested.*Dim.*Both last a turn/s);
  assert.equal((h.reader.textContent.match(/Nested/g)||[]).length,1);
  inputs[1].checked=true;inputs[1].dispatch('change');
  await h.route('#section=spells&entry=Other&group=Arcane+spells');
  assert.equal(h.reader.querySelector('.spell-effect-list'),null);
  await h.route('#section=spells&entry=Paper+lamp&group=Arcane+spells');
  assert.deepEqual(h.reader.querySelector('.spell-effect-list').querySelectorAll('input').map(box=>box.checked),[false,true]);
  assert.equal(spell.details.effect,effect);
});
