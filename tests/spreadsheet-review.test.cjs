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
