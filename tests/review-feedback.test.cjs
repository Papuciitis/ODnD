'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const plain = value => JSON.parse(JSON.stringify(value));
const entry = (name = 'Mist bridge', group = 'Source spells', source = 'reviews/spells.yaml') =>
  ({name, group, source, details: {review_status: 'draft', effect: 'Authored rules'}});
const format = records => ({kind: 'vara.pending-review-feedback', version: 1, records});
const record = (item, decision, notes) => ({source: item.source, group: item.group, name: item.name, decision, notes});

// Small browser boundary: native checkbox events, text values and downloads are
// represented; the production module owns all decisions, persistence and validation.
function boot(storage = new Map(), options = {}) {
  const downloads = [], urls = new Map();
  class Node {
    constructor(tag) { this.localName = tag; this.children = []; this.attributes = {}; this.listeners = {}; this.value = ''; this.checked = false; this.className = ''; this._text = ''; }
    append(...nodes) { this.children.push(...nodes); }
    set textContent(value) { this._text = String(value); this.children = []; }
    get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
    set innerHTML(_) { throw new Error('Review feedback must never insert HTML.'); }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] ?? null; }
    addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
    async dispatch(type) { for (const handler of this.listeners[type] || []) await handler({target: this}); }
    async click() {
      if (this.localName === 'input' && this.type === 'checkbox') { this.checked = !this.checked; await this.dispatch('change'); }
      if (this.localName === 'a') downloads.push({name: this.download, blob: urls.get(this.href)});
      await this.dispatch('click');
    }
    all(tag) { return this.children.flatMap(node => [...(node.localName === tag ? [node] : []), ...node.all(tag)]); }
  }
  const el = (tag, className = '', content) => { const node = new Node(tag); node.className = className; if (content !== undefined) node.textContent = content; return node; };
  const localStorage = {getItem: key => { if (options.readFailure) throw new Error('Unavailable'); return storage.get(key) ?? null; }, setItem: (key, value) => { if (options.writeFailure) throw new Error('Quota'); storage.set(key, value); }};
  const context = vm.createContext({localStorage: options.noStorage ? undefined : localStorage, Blob, setTimeout: fn => fn(),
    URL: {createObjectURL(blob) { const url = 'blob:feedback-' + urls.size; urls.set(url, blob); return url; }, revokeObjectURL(url) { urls.delete(url); }}, document: {createElement: tag => el(tag)}});
  const file = path.join(__dirname, '../web/review-feedback.js');
  if (fs.existsSync(file)) vm.runInContext(fs.readFileSync(file, 'utf8'), context, {filename: 'review-feedback.js'});
  assert.ok(context.ReviewFeedback, 'Pending review feedback must expose its browser API');
  const api = context.ReviewFeedback;
  return {api, storage, downloads, el, render: item => api.render(item, {el}), toolbar: entries => api.toolbar(entries, {el})};
}
const checks = node => node.all('input').filter(input => input.type === 'checkbox');
const notes = node => node.all('textarea')[0];
async function write(node, value) { notes(node).value = value; await notes(node).dispatch('input'); }

// A regression allowing independent checks would leave two decisions selected.
test('review checkboxes make one clearable decision and never edit authored rules', async () => {
  const h = boot(), item = entry(), before = plain(item), editor = h.render(item), boxes = checks(editor);
  assert.deepEqual(boxes.map(box => box.value), ['approved', 'rejected', 'more-review']);
  await boxes[0].click(); assert.deepEqual(boxes.map(box => box.checked), [true, false, false]);
  await boxes[1].click(); assert.deepEqual(boxes.map(box => box.checked), [false, true, false]);
  await boxes[2].click(); assert.deepEqual(boxes.map(box => box.checked), [false, false, true]);
  await boxes[2].click(); assert.deepEqual(boxes.map(box => box.checked), [false, false, false]);
  assert.equal(h.api.get(item).decision, '');
  assert.deepEqual(item, before);
});

test('notes and decisions autosave across reloads while equal names in other sources or groups stay separate', async () => {
  const storage = new Map(), h = boot(storage), first = entry(), second = entry('Mist bridge', 'Source spells', 'reviews/other.yaml'), third = entry('Mist bridge', 'Abilities');
  const a = h.render(first), b = h.render(second), c = h.render(third);
  await write(a, 'Keep the original range.'); await checks(a)[0].click();
  await write(b, 'Needs a different target.'); await checks(b)[1].click();
  await write(c, 'Discuss at the table.');
  const fresh = boot(storage);
  assert.equal(notes(fresh.render(first)).value, 'Keep the original range.');
  assert.deepEqual(checks(fresh.render(first)).map(box => box.checked), [true, false, false]);
  assert.equal(notes(fresh.render(second)).value, 'Needs a different target.');
  assert.equal(notes(fresh.render(third)).value, 'Discuss at the table.');
});

test('literal notes survive export and import without markup insertion and repeated editor IDs stay unique', async () => {
  const h = boot(), item = entry(), a = h.render(item), b = h.render(item);
  const literal = '<img src=x onerror=alert(1)>\n"quoted" & Mārtiņš';
  await write(a, literal);
  assert.equal(notes(b).value, literal);
  const fields = [...checks(a), notes(a), ...checks(b), notes(b)];
  assert.equal(new Set(fields.map(field => field.id)).size, fields.length);
  for (const editor of [a, b]) {
    const ids = new Set([...checks(editor), notes(editor)].map(field => field.id));
    assert.ok(editor.all('label').every(label => ids.has(label.getAttribute('for'))));
    assert.equal(editor.all('img').length, 0);
  }
  const fresh = boot(); fresh.api.importBackup(JSON.parse(h.api.exportJson()));
  assert.equal(notes(fresh.render(item)).value, literal);
});

test('backup merge retains existing edits and unknown entries, reports them, and refreshes open editors', async () => {
  const h = boot(), first = entry(), peer = entry('Stone ward'), unknown = entry('Future spell', 'Unknown group', 'reviews/future.yaml');
  const editor = h.render(first), bar = h.toolbar([first, peer]);
  await write(h.render(peer), 'Retain this note.');
  const result = h.api.importBackup(format([record(first, 'approved', 'Reviewed together.'), record(unknown, 'more-review', 'Keep for the next export.')]));
  assert.equal(result.imported, 2);
  assert.equal(notes(editor).value, 'Reviewed together.');
  assert.equal(checks(editor)[0].checked, true);
  assert.equal(h.api.get(peer).notes, 'Retain this note.');
  assert.match(bar.textContent, /1.*not.*(page|list|catalog)|1.*unknown/i);
  const backup = plain(h.api.backup());
  assert.equal(backup.records.length, 3);
  assert.deepEqual(backup.records.find(row => row.name === 'Future spell'), record(unknown, 'more-review', 'Keep for the next export.'));
});

test('invalid backups fail before changing any in-memory or persisted record', async () => {
  const h = boot(), item = entry(); await write(h.render(item), 'Original note');
  const before = h.api.exportJson(), saved = [...h.storage];
  const good = record(item, 'approved', 'Must not apply');
  const invalid = [
    {kind: 'unrelated', version: 1, records: [good]},
    {...format([good]), version: 2},
    format([good, record(entry('Other'), 'invalid', 'Bad decision')]),
    format([good, {...record(entry('Other'), '', ''), notes: {html: '<b>bad</b>'}}]),
    format([good, {...record(entry('Other'), '', ''), source: []}]),
    format([good, {...record(entry('Other'), '', ''), name: ''}]),
    format([good, good]),
    JSON.parse('{"kind":"vara.pending-review-feedback","version":1,"records":[],"__proto__":{"polluted":true}}'),
    format([{...good, unexpected: 'Do not silently remove fields'}]),
  ];
  for (const value of invalid) {
    assert.throws(() => h.api.importBackup(value), /backup|decision|notes|identity|repeat|field/i);
    assert.equal(h.api.exportJson(), before);
    assert.deepEqual([...h.storage], saved);
  }
  assert.equal({}.polluted, undefined);
});

test('toolbar exports a JSON download and imports a file with success or failure feedback', async () => {
  const h = boot(), item = entry(), editor = h.render(item), bar = h.toolbar([item]);
  await write(editor, 'Send this note'); await checks(editor)[2].click();
  const exportButton = bar.all('button').find(button => /export/i.test(button.textContent));
  assert.ok(exportButton); await exportButton.click();
  assert.equal(h.downloads.length, 1); assert.match(h.downloads[0].name, /\.json$/);
  assert.deepEqual(JSON.parse(await h.downloads[0].blob.text()), format([record(item, 'more-review', 'Send this note')]));
  const input = bar.all('input').find(node => node.type === 'file');
  assert.ok(input);
  input.files = [{text: async () => JSON.stringify(format([record(item, 'approved', 'Imported note')]))}];
  await input.dispatch('change');
  assert.equal(notes(editor).value, 'Imported note'); assert.match(bar.textContent, /imported.*1|1.*imported/i);
  const before = h.api.exportJson();
  input.files = [{text: async () => '{not json'}]; await input.dispatch('change');
  assert.match(bar.textContent, /could not import|invalid.*json/i); assert.equal(h.api.exportJson(), before);
  assert.match(bar.textContent, /browser/i); assert.match(bar.textContent, /share/i);
});

test('unavailable browser storage visibly warns while preserving exportable edits', async () => {
  for (const options of [{noStorage: true}, {readFailure: true}, {writeFailure: true}]) {
    const h = boot(new Map(), options), item = entry(), editor = h.render(item), bar = h.toolbar([item]);
    await write(editor, 'Keep this in the backup'); await checks(editor)[1].click();
    assert.match(editor.textContent, /could not.*sav|not saved|unable.*sav/i);
    assert.match(bar.textContent, /could not.*sav|not saved|unable.*sav/i);
    assert.deepEqual(JSON.parse(h.api.exportJson()), format([record(item, 'rejected', 'Keep this in the backup')]));
  }
});

test('editing one browser tab retains a different tab’s saved entries', async () => {
  const storage = new Map(), a = boot(storage), b = boot(storage), first = entry(), peer = entry('Different spell');
  await write(a.render(first), 'First tab note'); await write(b.render(peer), 'Second tab note');
  const fresh = boot(storage);
  assert.equal(fresh.api.get(first).notes, 'First tab note');
  assert.equal(fresh.api.get(peer).notes, 'Second tab note');
});

test('unreadable saved feedback stays untouched while repeated new edits remain exportable', async () => {
  const storage = new Map(), seed = boot(storage), item = entry();
  await write(seed.render(item), 'Before a damaged save');
  const storageKey = [...storage.keys()][0];
  storage.set(storageKey, '{damaged saved notebook');
  const h = boot(storage), editor = h.render(item);
  await write(editor, 'Recover this new note'); await checks(editor)[0].click(); await write(editor, 'Recover both changes');
  assert.equal(storage.get(storageKey), '{damaged saved notebook');
  assert.match(editor.textContent, /could not.*sav|not saved|unable.*sav/i);
  assert.deepEqual(JSON.parse(h.api.exportJson()), format([record(item, 'approved', 'Recover both changes')]));
});

test('navigation drops untouched detached editors before refreshing feedback', async () => {
  const h = boot(), item = entry(), oldEditor = h.render(item);
  oldEditor.isConnected = true;
  // Navigate without any edits or other publication while this editor is live.
  oldEditor.isConnected = false;
  const liveEditor = h.render(item);
  liveEditor.isConnected = true;
  await write(liveEditor, 'Only the current editor should receive this note.');
  await checks(liveEditor)[0].click();
  assert.equal(notes(oldEditor).value, '');
  assert.deepEqual(checks(oldEditor).map(box => box.checked), [false, false, false]);
  assert.equal(notes(liveEditor).value, 'Only the current editor should receive this note.');
  assert.equal(h.api.get(item).decision, 'approved');
});
