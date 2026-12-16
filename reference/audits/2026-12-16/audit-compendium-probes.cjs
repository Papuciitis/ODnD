'use strict';

// Read-only audit probes. Run: node reference/audits/2026-12-16/audit-compendium-probes.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
let root = __dirname;
while (!fs.existsSync(path.join(root, 'FOR_AI.md')) && path.dirname(root) !== root) root = path.dirname(root);
const source = name => fs.readFileSync(path.join(root, 'web', name), 'utf8');
const copy = value => JSON.parse(JSON.stringify(value));

function itemContext(storage) {
  const context = vm.createContext({localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  }});
  vm.runInContext(source('magic-items.js'), context);
  return context.MagicItems;
}

const storage = new Map(), a = itemContext(storage), b = itemContext(storage);
const originals = [
  {name: 'One', group: 'Rare', source: 'magic-items/rare.yaml', details: {id: 'one', description: 'Original one'}},
  {name: 'Two', group: 'Rare', source: 'magic-items/rare.yaml', details: {id: 'two', description: 'Original two'}},
];
const sa = {key: 'magic-items', entries: copy(originals)}, sb = {key: 'magic-items', entries: copy(originals)};
a.apply(sa); b.apply(sb);
a.save(sa.entries[0], {...sa.entries[0], name: 'Edited in A'});
b.save(sb.entries[1], {...sb.entries[1], name: 'Edited in B'});
const fresh = itemContext(storage), reloaded = {key: 'magic-items', entries: copy(originals)};
fresh.apply(reloaded);
assert.deepEqual(reloaded.entries.map(entry => entry.name), ['One', 'Edited in B']);
assert.equal(a.storageError, ''); assert.equal(b.storageError, '');
console.log('CONFIRMED: a second tab silently deletes the first tab\'s magic-item save.', JSON.stringify(reloaded.entries.map(entry => entry.name)));

const monsterContext = vm.createContext({});
vm.runInContext(source('monster-views.js'), monsterContext);
const shared = {name: 'Strike', description: 'Make one strike.', block_dc: 12};
const input = {actions: [shared], legendary_actions: [{...shared, cost: 1}]};
const displayed = monsterContext.MonsterViews.presentation(input);
assert.equal(displayed.actions.length, 1);
assert.equal(displayed.legendary_actions.length, 0);
console.log('CONFIRMED: presentation removes a separately authored legendary action with identical name/prose, ignoring action category and its cost field.');

try {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'site/data/catalog-manifest.json'), 'utf8'));
  const monsterAsset = manifest.sections.find(section => section.key === 'monsters').url;
  const monsters = JSON.parse(fs.readFileSync(path.join(root, 'site', monsterAsset), 'utf8')).entries;
  const affected = [];
  for (const entry of monsters) {
    const displayed = monsterContext.MonsterViews.presentation(entry.details);
    for (const field of ['traits', 'actions', 'bonus_actions', 'reactions', 'legendary_actions', 'lair_actions']) {
      const before = entry.details[field];
      if (Array.isArray(before) && before.length > (displayed[field]?.length ?? 0)) {
        affected.push({name: entry.name, field, before: before.length, after: displayed[field]?.length ?? 0});
      }
    }
  }
  console.log('Existing compiled monster rows shortened by presentation (may be intended duplicate cleanup):', JSON.stringify(affected));
} catch (error) {
  console.log('Optional existing-site inventory unavailable:', error.message);
}
