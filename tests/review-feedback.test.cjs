'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const plain = value => JSON.parse(JSON.stringify(value));
const entry = (name = 'Mist bridge', group = 'Source spells', source = 'reviews/spells.yaml') =>
  ({name, group, source, details: {review_status: 'draft', effect: 'Authored rules'}});
const format = (records, requests = []) => ({kind: 'vara.pending-review-feedback', version: 2, records, requests});
const record = (item, decision, notes) => ({source: item.source, group: item.group, name: item.name, decision, notes});

// Small browser boundary: native checkbox events, text values and downloads are
// represented; the production module owns all decisions, persistence and validation.
function boot(storage = new Map(), options = {}) {
  const downloads = [], urls = new Map(), events = new Map(), confirmations = [];
  let document;
  class Node {
    constructor(tag) { this.localName = tag; this.children = []; this.attributes = {}; this.listeners = {}; this.value = ''; this.checked = false; this.className = ''; this._text = ''; }
    set value(value) { this._value = String(value); if (this.type === 'file' && this._value === '') this.files = []; }
    get value() { return this._value || ''; }
    append(...nodes) { for(const node of nodes)node.parentNode=this;this.children.push(...nodes); }
    set textContent(value) { this._text = String(value); this.children = []; }
    get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
    set innerHTML(_) { throw new Error('Review feedback must never insert HTML.'); }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] ?? null; }
    addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }
    removeEventListener(type,handler){this.listeners[type]=(this.listeners[type] || []).filter(value=>value!==handler);}
    async dispatch(type, extra = {}) { const event={target:this,type,preventDefault(){this.defaultPrevented=true;},stopPropagation(){},...extra};for (const handler of this.listeners[type] || []) await handler(event); }
    dispatchEvent(event) { Object.defineProperty(event,'target',{value:this,configurable:true});for(const handler of this.listeners[event.type] || [])handler(event);return !event.defaultPrevented; }
    getBoundingClientRect() { return {left:10,top:10,right:210,bottom:210}; }
    contains(target) { return target===this || this.children.some(child=>child.contains(target)); }
    focus() { document.activeElement=this; }
    showModal() { this.opener=document.activeElement;this.open = true; }
    close() { this.open = false; this.dispatch('close');this.opener?.focus(); }
    async click() {
      if (this.localName === 'input' && this.type === 'checkbox') { this.checked = !this.checked; await this.dispatch('change'); }
      if (this.localName === 'a') downloads.push({name: this.download, blob: urls.get(this.href)});
      await this.dispatch('click');
    }
    all(tag) { return this.children.flatMap(node => [...(node.localName === tag ? [node] : []), ...node.all(tag)]); }
  }
  const el = (tag, className = '', content) => { const node = new Node(tag); node.className = className; if (content !== undefined) node.textContent = content; return node; };
  document = {activeElement:null,createElement:tag=>el(tag)};document.body=el('body');
  const localStorage = {getItem: key => { options.beforeRead?.(key); if (options.readFailure) throw new Error('Unavailable'); return storage.get(key) ?? null; },
    setItem: (key, value) => { if (options.writeFailure) throw new Error('Quota'); storage.set(key, value); }};
  const context = vm.createContext({localStorage: options.noStorage ? undefined : localStorage, Blob, Event, setTimeout: fn => fn(),
    confirm: message => { confirmations.push(message); return options.confirm !== false; },
    addEventListener: (type, handler) => events.set(type, handler),
    URL: {createObjectURL(blob) { const url = 'blob:feedback-' + urls.size; urls.set(url, blob); return url; }, revokeObjectURL(url) { urls.delete(url); }}, document});
  const dismissal = path.join(__dirname, '../web/popup-dismissal.js');
  if(fs.existsSync(dismissal))vm.runInContext(fs.readFileSync(dismissal,'utf8'),context,{filename:'popup-dismissal.js'});
  const file = path.join(__dirname, '../web/review-feedback.js');
  if (fs.existsSync(file)) vm.runInContext(fs.readFileSync(file, 'utf8'), context, {filename: 'review-feedback.js'});
  assert.ok(context.ReviewFeedback, 'Pending review feedback must expose its browser API');
  const api = context.ReviewFeedback;
  return {api, storage, downloads, confirmations, el, events, document, render: item => api.render(item, {el}), toolbar: entries => api.toolbar(entries, {el}),
    request: (section, item) => api.renderRequest(section, item, {el}), dev: () => api.devToolbar({el})};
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
    {...format([good]), version: 99},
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

const requestItem = (name = 'Paper Shield') => ({name, group: 'Test gear', source: 'items/test.yaml',
  entryId: '["items","id","paper_shield"]', details: {description: 'Gain 1 AC.'}});
const button = (root, text) => root.all('button').find(node => node.textContent === text);

test('checking an entry requests a review through a dialog and preserves its literal note on reload', async () => {
  const storage = new Map(), h = boot(storage), item = requestItem(), before = plain(item);
  assert.equal(typeof h.api.renderRequest, 'function', 'Entries need the review-request control');
  const root = h.request('items', item), box = checks(root)[0], dialog = root.all('dialog')[0];
  await box.click();
  assert.equal(dialog.open, true);
  assert.equal(box.checked, true, 'Keep the initiating checkbox checked while the dialog is open');
  assert.equal(h.api.backup().requests.length, 0, 'Opening the dialog is not a saved request');
  const literal = 'Which shield?\n<script>literal</script> — Mārtiņš';
  await write(root, literal); await button(root, 'Save request').click();
  assert.equal(dialog.open, false); assert.equal(box.checked, true);
  const expected = {section: 'items', entryId: '["items","id","paper_shield"]', source: 'items/test.yaml',
    group: 'Test gear', name: 'Paper Shield', requested: true, notes: literal};
  assert.deepEqual(plain(h.api.backup().requests), [expected]);
  const fresh = boot(storage), restored = fresh.request('items', item);
  assert.equal(checks(restored)[0].checked, true);
  await button(restored, 'Edit note').click();
  assert.equal(notes(restored).value, literal);
  await write(restored, 'Changed note'); await button(restored, 'Save request').click();
  assert.equal(fresh.api.backup().requests[0].notes, 'Changed note');
  await checks(restored)[0].click();
  assert.equal(fresh.api.backup().requests[0].requested, false);
  assert.equal(fresh.api.backup().requests[0].notes, 'Changed note');
  assert.deepEqual(item, before, 'Requests never rewrite rules');
});

test('cancel and Escape discard request notes while a blank saved note still requests review', async () => {
  const h = boot(), root = h.request('items', requestItem()), box = checks(root)[0], dialog = root.all('dialog')[0];
  await box.click(); await write(root, 'Discard this'); await button(root, 'Cancel').click();
  assert.equal(box.checked, false); assert.equal(dialog.open, false);
  assert.deepEqual(plain(h.api.backup().requests), []);
  await box.click(); await button(root, 'Save request').click();
  assert.equal(h.api.backup().requests[0].notes, '');
  assert.equal(h.api.backup().requests[0].requested, true);
  await button(root, 'Edit note').click(); await write(root, 'Discard Escape edit');
  await dialog.dispatch('cancel'); dialog.close();
  assert.equal(h.api.backup().requests[0].notes, ''); assert.equal(box.checked, true);
});

async function outsideRequest(dialog) {
  for(const type of ['pointerdown','pointerup','click'])await dialog.dispatch(type,{button:0,pointerId:1,clientX:0,clientY:0});
}
test('review-request backdrop dismissal cancels an unsaved request and restores its opener',async()=>{
  const h=boot(),root=h.request('items',requestItem()),box=checks(root)[0],dialog=root.all('dialog')[0];h.document.body.append(root);
  box.focus();await box.click();await write(root,'Discard this unsaved note');await outsideRequest(dialog);
  assert.equal(dialog.open,false);assert.equal(box.checked,false);assert.equal(h.document.activeElement,box);
  assert.deepEqual(plain(h.api.backup().requests),[]);
});
test('review-request outside dismissal retains a saved note and honors prevented cancellation',async()=>{
  const h=boot(),root=h.request('items',requestItem()),dialog=root.all('dialog')[0];h.document.body.append(root);
  await checks(root)[0].click();await write(root,'Previously saved note');await button(root,'Save request').click();
  const edit=button(root,'Edit note');edit.focus();await edit.click();await write(root,'Unsaved replacement');
  const prevent=event=>event.preventDefault();dialog.addEventListener('cancel',prevent);
  await outsideRequest(dialog);assert.equal(dialog.open,true);assert.equal(notes(root).value,'Unsaved replacement');
  dialog.listeners.cancel=dialog.listeners.cancel.filter(handler=>handler!==prevent);
  await outsideRequest(dialog);assert.equal(dialog.open,false);assert.equal(h.document.activeElement,edit);
  assert.equal(h.api.backup().requests[0].notes,'Previously saved note');assert.equal(checks(root)[0].checked,true);
  await edit.click();assert.equal(notes(root).value,'Previously saved note');await button(root,'Cancel').click();
});

test('Dev JSON combines off-page requests, decisions and notes and restores both notebooks', async () => {
  const h = boot(), bar = h.dev(), item = entry(), root = h.request('items', requestItem());
  await write(h.render(item), 'Review note'); await checks(h.render(item))[2].click();
  await checks(root)[0].click(); await write(root, 'Request note'); await button(root, 'Save request').click();
  const same = {...requestItem(), entryId: '["feats","id","paper_shield"]'};
  const feat = h.request('feats', same); await checks(feat)[0].click(); await button(feat, 'Save request').click();
  await button(bar, 'Dev JSON').click();
  const file = JSON.parse(await h.downloads[0].blob.text());
  assert.equal(file.version, 2); assert.equal(file.requests.length, 2); assert.equal(file.records.length, 1);
  assert.deepEqual(file.records, [record(item, 'more-review', 'Review note')]);
  assert.deepEqual(file.requests.map(row => row.section), ['items', 'feats']);
  assert.match(h.downloads[0].name, /dev.*\.json$/);
  const fresh = boot(); fresh.api.importBackup(file);
  assert.equal(fresh.api.get(item).notes, 'Review note');
  const restored = fresh.request('items', requestItem());
  assert.equal(checks(restored)[0].checked, true);
  await button(restored, 'Edit note').click(); assert.equal(notes(restored).value, 'Request note');
});

test('existing version-1 notebooks and imports retain decisions alongside new requests', async () => {
  const storage = new Map(), seed = boot(storage), item = entry();
  const old = {kind: 'vara.pending-review-feedback', version: 1, records: [record(item, 'approved', 'Keep old note')]};
  storage.set('vara.pending-review-feedback.v1', JSON.stringify(old));
  const h = boot(storage), root = h.request('items', requestItem());
  assert.equal(h.api.get(item).notes, 'Keep old note');
  await checks(root)[0].click(); await button(root, 'Save request').click();
  h.api.importBackup({...old, records: [record(item, 'rejected', 'Imported old file')]});
  assert.equal(h.api.backup().records[0].notes, 'Imported old file');
  assert.equal(h.api.backup().requests.length, 1);
});

test('invalid request imports are atomic and storage failures keep request notes exportable', async () => {
  const h = boot(), root = h.request('items', requestItem());
  await checks(root)[0].click(); await button(root, 'Save request').click();
  const saved = h.api.exportJson(), request = plain(h.api.backup().requests[0]);
  for (const requests of [[{...request, requested: 'yes'}], [{...request, notes: {html: 'bad'}}],
      [{...request, section: ''}], [{...request, entryId: ''}], [request, request]]) {
    assert.throws(() => h.api.importBackup(format([record(entry(), 'approved', 'Do not apply')], requests)), /request|identity|notes|field/i);
    assert.equal(h.api.exportJson(), saved);
  }
  const failed = boot(new Map(), {writeFailure: true}), control = failed.request('items', requestItem()), dev = failed.dev();
  await checks(control)[0].click(); await write(control, 'Recover this request'); await button(control, 'Save request').click();
  assert.match(control.textContent, /could not.*sav/i); assert.match(dev.textContent, /could not.*sav/i);
  assert.equal(JSON.parse(failed.api.exportJson()).requests[0].notes, 'Recover this request');
});

test('export from an already open tab includes the other tab’s latest saved feedback and requests', async () => {
  const storage = new Map(), old = boot(storage), writer = boot(storage), item = entry();
  await write(writer.render(item), 'Newest note');
  const root = writer.request('items', requestItem());
  await checks(root)[0].click(); await button(root, 'Save request').click();
  const result = JSON.parse(old.api.exportJson());
  assert.equal(result.records[0].notes, 'Newest note');
  assert.equal(result.requests[0].requested, true);
});

test('opening a request from a stale tab preserves the other tab’s saved note', async () => {
  const storage = new Map(), a = boot(storage), b = boot(storage), item = requestItem();
  const first = a.request('items', item), stale = b.request('items', item);
  await checks(first)[0].click(); await write(first, 'Keep the note from the other tab'); await button(first, 'Save request').click();
  await checks(stale)[0].click();
  assert.equal(notes(stale).value, 'Keep the note from the other tab');
  await button(stale, 'Save request').click();
  assert.equal(JSON.parse(a.api.exportJson()).requests[0].notes, 'Keep the note from the other tab');
});

test('a failed note save merges another tab’s approval into exports and recovered saves', async () => {
  const storage = new Map(), options = {writeFailure: true}, a = boot(storage, options), b = boot(storage), item = entry();
  const editor = a.render(item); await write(editor, 'Unsaved local note');
  await checks(b.render(item))[0].click();
  const merged = JSON.parse(a.api.exportJson()).records[0];
  assert.equal(merged.decision, 'approved'); assert.equal(merged.notes, 'Unsaved local note');
  options.writeFailure = false; await write(editor, 'Recovered local note');
  const fresh = boot(storage).api.get(item);
  assert.equal(fresh.decision, 'approved'); assert.equal(fresh.notes, 'Recovered local note');
});

test('storage events refresh mounted request and review controls without overwriting an open dialog draft', async () => {
  const storage = new Map(), a = boot(storage), b = boot(storage), item = requestItem(), review = entry();
  const stale = a.request('items', item), editor = a.render(review), writer = b.request('items', item);
  await checks(writer)[0].click(); await write(writer, 'Saved elsewhere'); await button(writer, 'Save request').click();
  await checks(b.render(review))[1].click();
  assert.equal(typeof a.events.get('storage'), 'function');
  a.events.get('storage')({key: 'vara.pending-review-feedback.v1'});
  assert.equal(checks(stale)[0].checked, true); assert.equal(checks(editor)[1].checked, true);
  await button(stale, 'Edit note').click(); await write(stale, 'Draft still being typed');
  await button(writer, 'Edit note').click(); await write(writer, 'Changed remotely'); await button(writer, 'Save request').click();
  a.events.get('storage')({key: 'vara.pending-review-feedback.v1'});
  assert.equal(notes(stale).value, 'Draft still being typed');
  await button(stale, 'Cancel').click(); await button(stale, 'Edit note').click();
  assert.equal(notes(stale).value, 'Changed remotely');
});

test('cancelling either reset control preserves the entire notebook and stored feedback', async () => {
  const h = boot(new Map(), {confirm: false}), item = entry();
  await write(h.render(item), 'Keep this decision'); await checks(h.render(item))[0].click();
  const root = h.request('items', requestItem());
  await checks(root)[0].click(); await write(root, 'Keep this request'); await button(root, 'Save request').click();
  const before = h.api.exportJson(), saved = [...h.storage];
  for (const [bar, label] of [[h.dev(), 'Reset'], [h.toolbar([item]), 'Reset Dev JSON']]) {
    const reset = button(bar, label); assert.ok(reset, 'Both feedback toolbars need a reset control');
    await reset.click();
    assert.equal(h.api.exportJson(), before); assert.deepEqual([...h.storage], saved);
  }
  assert.equal(h.confirmations.length, 2);
  assert.match(h.confirmations[0], /decisions.*requests.*notes/i);
  assert.match(h.confirmations[0], /backup|download/i);
});

test('confirmed Dev JSON reset empties exports and mounted controls across reloads while preserving other saves', async () => {
  const storage = new Map([['character-save', 'Keep my character']]), h = boot(storage), item = entry();
  const editor = h.render(item), root = h.request('items', requestItem());
  await write(editor, 'Review note'); await checks(editor)[2].click();
  await checks(root)[0].click(); await write(root, 'Request note'); await button(root, 'Save request').click();
  const original = JSON.parse(h.api.exportJson()), bar = h.dev();
  const reset = button(bar, 'Reset'); assert.ok(reset); await reset.click();
  assert.deepEqual(JSON.parse(h.api.exportJson()), format([]));
  assert.deepEqual(checks(editor).map(box => box.checked), [false, false, false]);
  assert.equal(notes(editor).value, ''); assert.equal(checks(root)[0].checked, false);
  assert.equal(button(root, 'Edit note').hidden, true);
  assert.equal(storage.get('character-save'), 'Keep my character');
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([]));
  assert.match(bar.textContent, /reset.*(complete|cleared)|feedback.*cleared/i);
  await button(bar, 'Dev JSON').click();
  assert.deepEqual(JSON.parse(await h.downloads[0].blob.text()), format([]));
  h.api.importBackup(original);
  assert.equal(notes(editor).value, 'Review note'); assert.equal(checks(root)[0].checked, true);
});

test('Pending reviews reset clears the same notebook as the global control', async () => {
  const h = boot(), item = entry(), bar = h.toolbar([item]);
  await write(h.render(item), 'Remove this');
  const reset = button(bar, 'Reset Dev JSON'); assert.ok(reset); await reset.click();
  assert.deepEqual(JSON.parse(h.api.exportJson()), format([]));
  assert.match(bar.textContent, /reset.*(complete|cleared)|feedback.*cleared/i);
});

test('a stale tab exports an empty reset notebook and cannot resurrect old rows on its next edit', async () => {
  const storage = new Map(), seed = boot(storage), old = entry(), next = entry('New round');
  await write(seed.render(old), 'Previous round');
  const stale = boot(storage), resetter = boot(storage), reset = button(resetter.dev(), 'Reset');
  assert.ok(reset); await reset.click();
  assert.deepEqual(JSON.parse(stale.api.exportJson()), format([]));
  await write(stale.render(next), 'Next review round');
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([record(next, '', 'Next review round')]));
});

test('a remote reset clears mounted controls and closes an open request draft', async () => {
  const storage = new Map(), a = boot(storage), item = entry(), root = a.request('items', requestItem()), editor = a.render(item);
  await write(editor, 'Previous review'); await checks(editor)[0].click();
  await checks(root)[0].click(); await write(root, 'Saved request'); await button(root, 'Save request').click();
  await button(root, 'Edit note').click(); await write(root, 'Old open draft');
  const b = boot(storage), reset = button(b.dev(), 'Reset'); assert.ok(reset); await reset.click();
  a.events.get('storage')({key: 'vara.pending-review-feedback.v1', newValue: storage.get('vara.pending-review-feedback.v1')});
  assert.equal(root.all('dialog')[0].open, false); assert.equal(notes(root).value, '');
  assert.equal(checks(root)[0].checked, false); assert.equal(notes(editor).value, '');
  assert.deepEqual(checks(editor).map(box => box.checked), [false, false, false]);
  assert.deepEqual(JSON.parse(a.api.exportJson()), format([]));
});

test('failed resets preserve recoverable feedback and a retry can clear an unreadable saved notebook', async () => {
  const storage = new Map(), seed = boot(storage), item = entry(); await write(seed.render(item), 'Recover this note');
  const options = {writeFailure: true}, h = boot(storage, options), bar = h.dev();
  const before = h.api.exportJson(), saved = [...storage], reset = button(bar, 'Reset'); assert.ok(reset); await reset.click();
  assert.equal(h.api.exportJson(), before); assert.deepEqual([...storage], saved);
  assert.match(bar.textContent, /could not.*reset/i);
  storage.set('vara.pending-review-feedback.v1', '{damaged notebook');
  options.writeFailure = false; await reset.click();
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([]));
  assert.equal(h.api.storageError, '');
});

test('reset still invalidates an unsaved first-request draft when no notebook existed yet', async () => {
  const storage = new Map(), a = boot(storage), root = a.request('items', requestItem());
  await checks(root)[0].click(); await write(root, 'Draft from before reset');
  const b = boot(storage); await button(b.dev(), 'Reset').click();
  await button(root, 'Save request').click();
  assert.deepEqual(JSON.parse(a.api.exportJson()), format([]));
  assert.equal(root.all('dialog')[0].open, false); assert.equal(notes(root).value, '');
});

test('reset followed by a new saved review discards stale unsaved feedback and request drafts in another tab', async () => {
  const storage = new Map(), options = {}, a = boot(storage, options), old = entry(), next = entry('Next round');
  const editor = a.render(old), root = a.request('items', requestItem());
  await write(editor, 'Old saved note'); options.writeFailure = true;
  await write(editor, 'Old unsaved note'); await checks(root)[0].click(); await write(root, 'Old request draft');
  const b = boot(storage); await button(b.dev(), 'Reset').click();
  const resetValue = storage.get('vara.pending-review-feedback.v1') ?? null;
  await write(b.render(next), 'Only the new round');
  a.events.get('storage')({key: 'vara.pending-review-feedback.v1', newValue: resetValue});
  assert.equal(root.all('dialog')[0].open, false); assert.equal(notes(root).value, '');
  assert.equal(notes(editor).value, '');
  assert.deepEqual(JSON.parse(a.api.exportJson()), format([record(next, '', 'Only the new round')]));
  options.writeFailure = false; await write(a.render(next), 'Continued new round');
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([record(next, '', 'Continued new round')]));
});

test('saving an old request before its reset event arrives cannot restore its previous note', async () => {
  const storage = new Map(), a = boot(storage), root = a.request('items', requestItem());
  await checks(root)[0].click(); await write(root, 'Old request'); await button(root, 'Save request').click();
  await button(root, 'Edit note').click(); await write(root, 'Old edited draft');
  const b = boot(storage); await button(b.dev(), 'Reset').click();
  await button(root, 'Save request').click();
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([]));
  assert.equal(root.all('dialog')[0].open, false);
});

test('typing in an old review before its reset event arrives refreshes instead of restoring old text', async () => {
  const storage = new Map(), a = boot(storage), item = entry(), editor = a.render(item);
  await write(editor, 'Old note');
  const b = boot(storage); await button(b.dev(), 'Reset').click();
  await write(editor, 'Old note!');
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([]));
  assert.equal(notes(editor).value, '');
  await write(editor, 'New note');
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([record(item, '', 'New note')]));
});

test('a later download or successful save replaces old reset status', async () => {
  const options = {}, h = boot(new Map(), options), bar = h.dev();
  await button(bar, 'Reset').click(); await button(bar, 'Dev JSON').click();
  assert.match(bar.textContent, /downloaded/i); assert.doesNotMatch(bar.textContent, /reset complete/i);
  options.writeFailure = true; await button(bar, 'Reset').click(); assert.match(bar.textContent, /could not.*reset/i);
  options.writeFailure = false; await write(h.render(entry()), 'New saved feedback');
  assert.doesNotMatch(bar.textContent, /could not.*reset/i);
});

function pendingFileImport(input, name = 'feedback.json') {
  let resolve, reject;
  const reading = new Promise((yes, no) => { resolve = yes; reject = no; });
  const file = {name, text: () => reading};
  input.files = [file]; input.value = 'C:\\fakepath\\' + name;
  return {resolve, reject, done: input.dispatch('change')};
}
const importInput = bar => bar.all('input').find(node => node.type === 'file');

for (const outcome of ['success', 'failure']) test('successful reset invalidates a pending feedback import ' + outcome, async () => {
  const h = boot(), item = entry(), bar = h.toolbar([item]), input = importInput(bar);
  await write(h.render(item), 'Before resetting');
  const pending = pendingFileImport(input);
  await button(bar, 'Reset Dev JSON').click();
  const resetStatus = bar.textContent, resetValue = input.value, resetStorage = [...h.storage];
  if (outcome === 'success') pending.resolve(JSON.stringify(format([record(item, 'approved', 'Stale imported note')])));
  else pending.reject(new Error('Stale file read failed'));
  await pending.done;
  assert.deepEqual(JSON.parse(h.api.exportJson()), format([]), 'An older read cannot restore reset feedback');
  assert.deepEqual([...h.storage], resetStorage);
  assert.equal(bar.textContent, resetStatus, 'An older result cannot replace reset feedback');
  assert.equal(resetValue, '', 'Reset permits immediately selecting the same file again');
});

for (const outcome of ['success', 'failure']) test('a remote reset invalidates an import ' + outcome + ' before its storage event arrives', async () => {
  const storage = new Map(), h = boot(storage), item = entry(), bar = h.toolbar([item]), input = importInput(bar);
  const pending = pendingFileImport(input), status = bar.textContent, other = boot(storage);
  await button(other.dev(), 'Reset').click();
  if (outcome === 'success') pending.resolve(JSON.stringify(format([record(item, 'approved', 'Stale imported note')])));
  else pending.reject(new Error('Stale file read failed'));
  await pending.done;
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([]));
  assert.equal(bar.textContent, status, 'A stale read cannot publish a success or error after the remote reset');
  assert.equal(input.value, ''); assert.equal(input.files.length, 0);
});

for (const outcome of ['success', 'failure']) test('a pre-reset import ' + outcome + ' cannot disturb newer completed or pending files', async () => {
  const h = boot(), old = entry('Old round'), fresh = entry('Fresh round'), latest = entry('Latest round');
  const bar = h.toolbar([old, fresh, latest]), input = importInput(bar), pending = pendingFileImport(input);
  await button(h.dev(), 'Reset').click();
  const next = pendingFileImport(input); // Same filename selected again after reset.
  next.resolve(JSON.stringify(format([record(fresh, 'approved', 'Fresh imported note')]))); await next.done;
  const freshStatus = bar.textContent, last = pendingFileImport(input, 'latest.json'), latestValue = input.value;
  if (outcome === 'success') pending.resolve(JSON.stringify(format([record(old, 'rejected', 'Stale imported note')])));
  else pending.reject(new Error('Stale file read failed'));
  await pending.done;
  const statusAfterOld = bar.textContent, valueAfterOld = input.value, filesAfterOld = input.files.length;
  last.resolve(JSON.stringify(format([record(latest, 'more-review', 'Latest imported note')]))); await last.done;
  assert.equal(statusAfterOld, freshStatus, 'An older result keeps the newer completed import status');
  assert.equal(valueAfterOld, latestValue, 'An older cleanup keeps the newer file selection');
  assert.equal(filesAfterOld, 1, 'Clearing a file input would also remove its newer File');
  assert.deepEqual(JSON.parse(h.api.exportJson()), format([
    record(fresh, 'approved', 'Fresh imported note'), record(latest, 'more-review', 'Latest imported note')
  ]));
  assert.equal(input.value, ''); assert.equal(input.files.length, 0);
});

for (const outcome of ['success', 'failure']) test('a superseded feedback import ' + outcome + ' cannot clear a newer selection', async () => {
  const h = boot(), first = entry('First import'), second = entry('Second import'), bar = h.toolbar([first, second]), input = importInput(bar);
  const old = pendingFileImport(input, 'first.json'), current = pendingFileImport(input, 'second.json'), selected = input.value, status = bar.textContent;
  if (outcome === 'success') old.resolve(JSON.stringify(format([record(first, 'approved', 'Superseded note')])));
  else old.reject(new Error('Superseded file read failed'));
  await old.done;
  const valueAfterOld = input.value, statusAfterOld = bar.textContent;
  current.resolve(JSON.stringify(format([record(second, 'rejected', 'Current note')]))); await current.done;
  assert.equal(valueAfterOld, selected); assert.equal(statusAfterOld, status);
  assert.deepEqual(JSON.parse(h.api.exportJson()), format([record(second, 'rejected', 'Current note')]));
});

test('cancelling reset keeps a pending feedback import valid', async () => {
  const h = boot(new Map(), {confirm: false}), item = entry(), bar = h.toolbar([item]), input = importInput(bar);
  const pending = pendingFileImport(input), selected = input.value;
  await button(bar, 'Reset Dev JSON').click(); const valueAfterCancel = input.value;
  pending.resolve(JSON.stringify(format([record(item, 'approved', 'Kept pending import')]))); await pending.done;
  assert.equal(valueAfterCancel, selected);
  assert.deepEqual(JSON.parse(h.api.exportJson()), format([record(item, 'approved', 'Kept pending import')]));
  assert.equal(input.value, ''); assert.equal(input.files.length, 0);
});

test('failed reset preserves existing feedback and a pending import can finish when storage recovers', async () => {
  const options = {}, h = boot(new Map(), options), old = entry('Existing review'), added = entry('Imported review');
  await write(h.render(old), 'Keep this existing note');
  const bar = h.toolbar([old, added]), input = importInput(bar), pending = pendingFileImport(input), selected = input.value;
  options.writeFailure = true; await button(bar, 'Reset Dev JSON').click();
  const kept = JSON.parse(h.api.exportJson()), valueAfterFailure = input.value;
  options.writeFailure = false; pending.resolve(JSON.stringify(format([record(added, 'approved', 'Keep the pending import')]))); await pending.done;
  assert.equal(valueAfterFailure, selected);
  assert.deepEqual(kept, format([record(old, '', 'Keep this existing note')]));
  assert.deepEqual(JSON.parse(boot(h.storage).api.exportJson()), format([
    record(old, '', 'Keep this existing note'), record(added, 'approved', 'Keep the pending import')
  ]));
});

test('a current import failure permits same-file retry and raw imports still merge after reset', async () => {
  const h = boot(), imported = entry('Imported review'), raw = entry('Raw API review'), bar = h.toolbar([imported, raw]), input = importInput(bar);
  await button(bar, 'Reset Dev JSON').click();
  const failed = pendingFileImport(input); failed.reject(new Error('Try this file again')); await failed.done;
  assert.match(bar.textContent, /could not import.*try this file again/i); assert.equal(input.value, ''); assert.equal(input.files.length, 0);
  const retry = pendingFileImport(input); retry.resolve(JSON.stringify(format([record(imported, 'approved', 'Retried note')]))); await retry.done;
  h.api.importBackup(format([record(raw, 'rejected', 'Raw API note')]));
  assert.deepEqual(JSON.parse(boot(h.storage).api.exportJson()), format([
    record(imported, 'approved', 'Retried note'), record(raw, 'rejected', 'Raw API note')
  ]));
});

test('a fresh import started after a remote reset remains valid before its storage event arrives', async () => {
  const storage = new Map(), h = boot(storage), item = entry(), bar = h.toolbar([item]), input = importInput(bar);
  await button(boot(storage).dev(), 'Reset').click();
  const pending = pendingFileImport(input);
  pending.resolve(JSON.stringify(format([record(item, 'approved', 'Explicit post-reset import')]))); await pending.done;
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([record(item, 'approved', 'Explicit post-reset import')]));
  assert.equal(input.value, ''); assert.equal(input.files.length, 0);
});

test('a remote reset between import eligibility and commit synchronization rejects the older UI read', async () => {
  const storage = new Map(), options = {}, h = boot(storage, options), old = entry('Old import'), current = entry('New round');
  const bar = h.toolbar([old, current]), input = importInput(bar), pending = pendingFileImport(input), other = boot(storage);
  const reset = button(other.dev(), 'Reset'); let reads = 0, resetStorage;
  options.beforeRead = () => {
    if (++reads === 2) { reset.click(); resetStorage = [...storage]; }
  };
  pending.resolve(JSON.stringify(format([record(old, 'approved', 'Older imported note')]))); await pending.done;
  options.beforeRead = undefined;
  const afterImport = JSON.parse(h.api.exportJson()), storedAfterImport = [...storage], statusAfterImport = bar.textContent;
  await write(h.render(current), 'Only the new round');
  assert.equal(other.confirmations.length, 1, 'The remote reset completed at the commit read');
  assert.deepEqual(afterImport, format([]), 'The final synchronized reset must guard the actual import mutation');
  assert.deepEqual(storedAfterImport, resetStorage, 'A stale UI import cannot write over the new reset marker');
  assert.doesNotMatch(statusAfterImport, /Imported \d+/i);
  assert.doesNotMatch(bar.textContent, /Imported \d+/i, 'A skipped import cannot publish stale success on a later refresh');
  assert.deepEqual(JSON.parse(boot(storage).api.exportJson()), format([record(current, '', 'Only the new round')]));
  assert.equal(input.value, ''); assert.equal(input.files.length, 0);
});
