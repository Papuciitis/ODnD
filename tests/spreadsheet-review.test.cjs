'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');

class Node {
  constructor(tag, className = '', text = '') { this.tag = tag; this.className = className; this.text = text; this.children = []; this.attributes = {}; }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(name, value) { this.attributes[name] = value; }
  get textContent() { return this.text + this.children.map(node => node.textContent).join(' '); }
}
const el = (tag, cls, text) => new Node(tag, cls, text);
function boot() {
  const c = vm.createContext({RulesConfig: {magicClasses: ['Arcane', 'Oath']}});
  vm.runInContext(fs.readFileSync('web/geomancy-review.js', 'utf8'), c);
  return c.GeomancyReview;
}
function card() { return {name: 'Paper light', group: 'Spreadsheet · Arcane', details: {
  review_kind: 'spreadsheet-comparison', review_status: 'needs-design',
  review_spreadsheet: {file: 'example.xlsx', sheet: 'spells', row: 3,
    url: 'https://docs.google.com/spreadsheets/d/example/edit#gid=1&range=A3:M3',
    cells: {A: 'arcane', B: '0', C: 'Paper light', I: 'Source full wording | Second effect.',
      J: 'Source higher-level rule.', K: 'Source passive rule.', L: 'Source upgrade <literal>.', M: 'Paper moth'}, headers: {}},
  review_current_spells: [{name: 'Paper light', group: 'Arcane cantrips'}],
  review_related_reviews: [{name: 'Paper light', group: 'Hex spell drafts'}],
}}; }
const link = (text, route) => { const node = el('a', '', text); node.route = route; return node; };
const collect = root => [root, ...root.children.flatMap(collect)];

test('collapsed review cards defer comparison bodies and preserve one editor across reopen', () => {
  const api=boot(),{Node:RenderNode}=require('./helpers/render-dom.cjs')();
  const factory=(tag,cls,text)=>new RenderNode(tag,cls,text),rows=['First review','Second review'].map(name=>({section:'geomancy-review',entry:{...card(),name}})),rendered=[];
  const list=api.expandableList(rows,{el:factory,link:(text,route)=>Object.assign(factory('a','',text),{route}),entryRoute:(section,entry)=>({section,entry:entry.name}),renderDetails(entry,target){rendered.push(entry.name);target.append(factory('p','',entry.name+' complete source'),factory('textarea','review-feedback'));}});
  const cards=list.byClass('geomancy-comparison-entry');assert.equal(cards.length,2);assert.deepEqual(rendered,[],'closed cards do not construct comparison content');assert.equal(list.byClass('comparison-body').length,0);assert.equal(list.byClass('review-feedback').length,0);assert.match(list.textContent,/First review/);assert.match(list.textContent,/Second review/);
  cards[0].toggle(false);assert.deepEqual(rendered,[]);cards[0].toggle(true);assert.deepEqual(rendered,['First review']);
  const body=cards[0].byClass('comparison-body')[0],editor=body.byClass('review-feedback')[0];editor.value='Unsent local text';assert.equal(body.all('a')[0].route.entry,'First review');assert.match(body.textContent,/First review complete source/);
  cards[0].toggle(false);cards[0].toggle(true);assert.equal(cards[0].byClass('comparison-body')[0],body);assert.equal(body.byClass('review-feedback')[0],editor);assert.equal(editor.value,'Unsent local text');assert.deepEqual(rendered,['First review'],'reopening must reuse the comparison and editor');assert.equal(cards[1].byClass('comparison-body').length,0);
});

test('review print preparation synchronously builds a closed card without changing its open state', () => {
  const api=boot(),{Node:RenderNode}=require('./helpers/render-dom.cjs')(),factory=(tag,cls,text)=>new RenderNode(tag,cls,text);let calls=0;
  const list=api.expandableList([{section:'geomancy-review',entry:card()}],{el:factory,link:(text,route)=>Object.assign(factory('a','',text),{route}),entryRoute:()=>({section:'geomancy-review',entry:'Paper light'}),renderDetails(_entry,target){calls++;target.append(factory('details','nested-source', 'Full source for printing.'));}}),block=list.byClass('geomancy-comparison-entry')[0];
  assert.equal(calls,0);api.prepareForPrint(block);assert.equal(calls,1);assert.equal(block.open,false,'preparation only constructs content; the print lifecycle owns open state');assert.match(block.textContent,/Full source for printing/);assert.equal(block.all('details')[0].open,false);api.prepareForPrint(block);assert.equal(calls,1,'repeated preparation is idempotent');
});

test('rule question origins use exact compiled identities and deduplicate only the same reviewed rule',()=>{
  const api=boot(),question=(id,collection,group)=>({name:'Question',details:{review_kind:'rule-question',review_status:'needs-design',review_origin:{entryId:id,entry:'Shared <title>',collection,group}}});
  const first=question('class-id','Classes','Base class'),second=question('item-id','Items','Equipment'),removed=question('removed-id','Classes','');removed.details.review_target_missing=true;
  const origins=api.origins([first,{...first,name:'Another question'},second,removed,card()]);assert.equal(origins.length,3);assert.equal(new Set(origins.map(origin=>origin.id)).size,3);assert.ok(origins.some(origin=>origin.id==='class-id' && origin.label.includes('Classes') && origin.label.includes('Shared <title>')));assert.ok(origins.some(origin=>origin.id==='removed-id'));
  assert.equal(api.matches(first,{kind:'questions',origin:'class-id'}),true);assert.equal(api.matches(second,{kind:'questions',origin:'class-id'}),false,'same titles in different collections are not the same source');assert.equal(api.matches(card(),{origin:'class-id'}),false);assert.equal(api.matches(removed,{kind:'questions',origin:'removed-id'}),true,'removed source questions remain discoverable');
});

test('pending spell cards show an unspecified level and native upgrade names without object coercion',()=>{
  const api=boot(),host=el('div'),entry={name:'Fixture source',details:{review_status:'draft',review_conversion:{
    name:'Fixture draft',magic_class:'Arcane',level:'Unspecified',casting:'Unspecified',range:'Touch',
    duration:'Unspecified',components:'Verbal',effect:'Printed proposal.',upgrades:{
      meta:{name:'Rune upgrades',desc:'Gain one at spell level 6.'},
      items:[{name:'Long burning',desc:'Keep <literal> text.',type:'multi'}]
    }
  }}};
  api.renderEntry(entry,host,{el,link,renderOriginal(){}});
  const proposal=collect(host).find(node=>node.attributes['aria-label']==='Proposed spell conversion');
  assert.ok(proposal);
  assert.ok(proposal.textContent.includes('Arcane · Level unspecified'));
  assert.ok(collect(proposal).some(node=>node.tag==='h4'&&node.text==='Long burning'));
  assert.ok(proposal.textContent.includes('Gain one at spell level 6.'));
  assert.ok(proposal.textContent.includes('Keep <literal> text.'));
  assert.ok(!proposal.textContent.includes('[object Object]'));
});

test('author feedback uses a visible literal note in every pending review layout', () => {
  const api = boot();
  const note = 'Confirm <target> first.\n\nLeave <script>literal</script> as written.';
  const entries = [
    card(),
    {name: 'Simple spell', details: {review_status: 'draft'}},
    {name: 'New ability', details: {kind: 'ability-proposal', review_status: 'needs-design'}},
    {name: 'Rule question', details: {review_kind: 'rule-question', review_status: 'needs-design', review_target_missing: true}},
  ];
  for (const entry of entries) {
    const host = el('div');
    entry.details.author_feedback = {decision: 'more-review', notes: note};
    api.renderEntry(entry, host, {el, link, renderOriginal() {}});
    const review = collect(host).find(node => node.attributes['aria-label'] === 'Author review');
    assert.ok(review, entry.name);
    assert.ok(collect(review).some(node => node.text === 'More review'), entry.name);
    assert.deepEqual(collect(review).filter(node => node.tag === 'p').map(node => node.text),
      ['More review', 'Confirm <target> first.', 'Leave <script>literal</script> as written.']);
  }
});

test('cleared feedback does not show a decision or an empty author review', () => {
  const api = boot(), host = el('div'), entry = card();
  entry.details.author_feedback = {decision: '', notes: ''};
  api.renderEntry(entry, host, {el, link, renderOriginal() {}});
  assert.ok(!collect(host).some(node => node.attributes['aria-label'] === 'Author review'));
});

test('released comparisons show their decisions and link the current spells from coverage', () => {
  const api = boot();
  const node = api.coverage({named: 2, matched: 2, unmatched: 0, incomplete_rows: [], rows: [
    {row: 2, name: 'Paper light', magic_class: 'arcane', level: '1', author_decision: 'approved',
      matches: [{name: 'Paper light', group: 'Arcane spells'}]},
    {row: 3, name: 'Paper flower', magic_class: 'arcane', level: '1', author_decision: 'rejected',
      matches: [{name: 'Paper flower', group: 'Arcane spells'}]},
  ]}, {el, link});
  assert.match(node.textContent, /Approved/);
  assert.match(node.textContent, /Rejected/);
  assert.ok(!collect(node).some(item => item.route?.section === 'geomancy-review'));
  const links = collect(node).filter(item => item.route?.section === 'spells');
  assert.deepEqual(links.map(item => item.route.entry), ['Paper light', 'Paper flower']);
});

test('comparison renders complete spreadsheet and current spell versions with linked existing review', () => {
  const api = boot(), host = el('div'), seen = [];
  const current = {name: 'Paper light', group: 'Arcane cantrips', details: {effect: 'Current full wording.', upgrades: 'Current upgrade.'}};
  api.renderEntry(card(), host, {el, link, resolveSpell: () => current,
    renderOriginal(entry, target) { seen.push(entry); target.append(el('p', '', JSON.stringify(entry.details))); }});
  assert.ok(host.textContent.includes('Spreadsheet version'));
  assert.ok(host.textContent.includes('Current site version'));
  for (const text of ['Source full wording | Second effect.', 'Source higher-level rule.', 'Source passive rule.',
    'Source upgrade <literal>.', 'Paper moth', 'Current full wording.', 'Current upgrade.', 'Hex spell drafts', 'Row 3']) {
    assert.ok(host.textContent.includes(text), text);
  }
  assert.ok(seen.some(row => row === current), 'Resolve current rules without a second stale copy in the review data');
  assert.equal(api.kind(card()), 'spells');
});

test('coverage shows every workbook spell including unmatched and incomplete rows', () => {
  const api = boot(); assert.equal(typeof api.coverage, 'function');
  const report = {named: 2, matched: 1, unmatched: 1, incomplete_rows: [{row: 9, cells: {A: 'occult', B: '2'}}],
    source: {original_file: 'test.xlsx'}, rows: [
      {row: 2, name: 'Paper light', magic_class: 'arcane', level: '0', url: 'https://example.com',
        matches: [{name: 'Paper light', group: 'Arcane cantrips'}], review: {name: 'Paper light', group: 'Spreadsheet · Arcane'}},
      {row: 3, name: 'Source-only spell', magic_class: 'oath', level: '1', url: 'https://example.com', matches: []}]};
  const node = api.coverage(report, {el, link});
  for (const text of ['2 named spells', '1 overlap', '1 spreadsheet-only', 'Paper light', 'Source-only spell', 'Row 9']) assert.ok(node.textContent.includes(text), text);
});

test('coverage exposes a named keyboard-focusable region around its native table and links', () => {
  const {Node: RenderNode, focused} = require('./helpers/render-dom.cjs')();
  const create = (tag, cls, text) => new RenderNode(tag, cls, text);
  const routeLink = (text, route) => { const node = create('a', '', text); node.route = route; return node; };
  const node = boot().coverage({named: 1, matched: 1, unmatched: 0, incomplete_rows: [], rows: [
    {row: 2, name: 'Paper light', magic_class: 'arcane', level: '0',
      url: 'https://example.com/worksheet', matches: [{name: 'Paper light', group: 'Arcane cantrips'}]}
  ]}, {el: create, link: routeLink});
  const region = node.byClass('geomancy-reference-scroll')[0];
  assert.equal(region.getAttribute('tabindex'), '0', 'The overflow container participates in keyboard navigation');
  assert.equal(region.getAttribute('role'), 'region');
  assert.equal(region.getAttribute('aria-label'), 'Spreadsheet spell coverage');
  region.focus();
  assert.equal(focused(), region);
  const table = region.all('table')[0];
  assert.ok(table, 'Retain the native table inside the focusable container');
  assert.equal(table.all('caption')[0].textContent, region.getAttribute('aria-label'));
  assert.deepEqual(table.all('th').map(cell => [cell.textContent, cell.getAttribute('scope')]), [
    ['Worksheet row', 'col'], ['Spell', 'col'], ['Class / level', 'col'], ['Current site match', 'col']
  ]);
  assert.equal(table.all('tbody')[0].all('tr').length, 1);
  assert.equal(table.all('a').find(link => link.route?.section === 'spells').route.entry, 'Paper light');
});

test('unavailable current version is explicit instead of rendering an empty comparison', () => {
  const api = boot(), host = el('div');
  api.renderEntry(card(), host, {el, link, resolveSpell: () => undefined, renderOriginal() {}});
  assert.match(host.textContent, /current.*unavailable|could not.*current/i);
});

test('current spell creature references include names and full per-profile notes', () => {
  const api = boot(), host = el('div');
  const current = {name: 'Paper light', group: 'Arcane cantrips', details: {
    summon_label: 'Reference creatures', summons: [
      {monster: 'Paper moth', label: 'Fragile moth', entryId: 'moth-id', notes: 'Add casting bonus to HP and use caster Block DC.'},
      {monster: 'Large paper moth', notes: 'Second profile rules.'}]}};
  api.renderEntry(card(), host, {el, link, resolveSpell: () => current, renderOriginal() {}});
  for (const text of ['Reference creatures', 'Fragile moth', 'Paper moth', 'Add casting bonus to HP and use caster Block DC.', 'Large paper moth', 'Second profile rules.']) assert.ok(host.textContent.includes(text), text);
});

test('coverage links added source spells and does not call them absent from the spell list', () => {
  const api = boot();
  const node = api.coverage({named: 1, matched: 0, unmatched: 1, imported: 1, missing: 0,
    incomplete_rows: [], source: {file: 'test.xlsx'}, rows: [
      {row: 2, name: 'Paper light', magic_class: 'arcane', level: '1', matches: [],
        imported: [{name: 'Paper light', group: 'Arcane spells'}]}]}, {el, link});
  assert.match(node.textContent, /1.*added.*spell list/i);
  assert.match(node.textContent, /0.*missing.*spell list/i);
  assert.doesNotMatch(node.textContent, /spreadsheet-only|No confirmed site match/);
  assert.ok(collect(node).some(item => item.route?.section === 'spells' && item.route.entry === 'Paper light'));
});

test('an existing comparison links the newly published spreadsheet version separately', () => {
  const api = boot(), host = el('div'), entry = card();
  entry.details.review_imported_spells = [{name: 'Paper light', group: 'Arcane spells'}];
  api.renderEntry(entry, host, {el, link, resolveSpell: () => undefined, renderOriginal() {}});
  assert.match(host.textContent, /Open added spell/);
});

test('source issues remain visible literal notes before the source and current comparison', () => {
  const api = boot(), host = el('div'), entry = card(), seen = [];
  entry.details.review_source_issues = [
    'The worksheet has no effect text. Resolve <literal> & missing wording before use.',
    'The passive text is still TODO; the intended behavior needs an author decision.'
  ];
  entry.details.review_imported_spells = [{name: 'Paper light', group: 'Arcane cantrips'}];
  const current = {name: 'Paper light', group: 'Arcane cantrips', details: {duration: '1 minute'}};
  api.renderEntry(entry, host, {el, link, resolveSpell: () => current,
    renderOriginal(spell, target) { seen.push(spell); target.append(el('p', '', JSON.stringify(spell.details))); }});
  const wrap = host.children[0];
  const notes = wrap.children.find(node => node.attributes['aria-label'] === 'Source issues to resolve');
  assert.ok(notes, 'Source issues have their own visible author-note section');
  assert.ok(notes.children.some(node => node.tag === 'h3' && node.textContent === 'Source issues to resolve'));
  for (const note of entry.details.review_source_issues) {
    assert.ok(collect(notes).some(node => node.tag === 'p' && node.text === note), 'Keep source note text literal and complete');
  }
  assert.ok(!collect(notes).some(node => node.tag === 'details'), 'Do not collapse source issues');
  const columns = wrap.children.find(node => node.className === 'spreadsheet-comparison-columns');
  assert.ok(wrap.children.indexOf(notes) < wrap.children.indexOf(columns));
  assert.match(columns.textContent, /Spreadsheet version/);
  assert.match(columns.textContent, /Current site version/);
  assert.ok(seen.some(spell => spell === current), 'Show the current added spell even without an independent counterpart');
  assert.ok(seen.every(spell => !Object.hasOwn(spell.details, 'review_source_issues')), 'Do not turn issue notes into spell rules');
});

test('source issues preserve one possible-overlap comparison with all alternative spell links', () => {
  const api = boot(), host = el('div'), entry = card();
  entry.details.review_match_certainty = 'possible';
  entry.details.review_source_issues = ['A source field still says TODO.'];
  entry.details.review_current_spells = [
    {name: 'Paper light', group: 'Arcane cantrips'},
    {name: 'Paper lantern', group: 'Arcane spells'}
  ];
  api.renderEntry(entry, host, {el, link, resolveSpell: reference => ({...reference, details: {effect: reference.name}}),
    renderOriginal(spell, target) { target.append(el('p', '', spell.details.effect)); }});
  assert.equal(host.children.length, 1, 'Keep the existing comparison as a single card');
  assert.match(host.textContent, /Possible overlap — confirm spell identity/);
  assert.match(host.textContent, /A source field still says TODO\./);
  for (const name of ['Paper light', 'Paper lantern']) {
    assert.ok(collect(host).some(node => node.route?.section === 'spells' && node.route.entry === name));
  }
});

test('coverage marks source issues and links their review without an independent match', () => {
  const api = boot();
  const node = api.coverage({named: 2, matched: 0, unmatched: 2, imported: 2, missing: 0, source_issues: 1,
    incomplete_rows: [], source: {file: 'test.xlsx'}, rows: [
      {row: 2, name: 'Paper light', magic_class: 'arcane', level: '1', matches: [],
        imported: [{name: 'Paper light', group: 'Arcane spells'}],
        source_issues: ['The worksheet has no effect text.'],
        review: {name: 'Paper light', group: 'Spreadsheet · Arcane'}},
      {row: 3, name: 'Paper lantern', magic_class: 'arcane', level: '1', matches: [],
        imported: [{name: 'Paper lantern', group: 'Arcane spells'}]}]}, {el, link});
  assert.ok(collect(node).some(item => item.tag === 'p' && /^1\b/.test(item.text) && /source review/i.test(item.text)),
    'Count source issues separately from imported and missing spells');
  assert.match(node.textContent, /Source needs review/);
  const cleanRow = collect(node).find(item => item.tag === 'tr' && item.textContent.includes('Paper lantern'));
  assert.doesNotMatch(cleanRow.textContent, /Source needs review/);
  assert.match(node.textContent, /2.*added.*spell list/i);
  assert.match(node.textContent, /0.*missing.*spell list/i);
  assert.ok(collect(node).some(item => item.route?.section === 'geomancy-review'
    && item.route.entry === 'Paper light' && item.route.group === 'Spreadsheet · Arcane'));
  assert.ok(collect(node).some(item => item.route?.section === 'spells' && item.route.entry === 'Paper light'));
});
