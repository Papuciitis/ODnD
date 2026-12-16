'use strict';

// Read-only live-catalog smoke probe. Deliberately leaves choices incomplete.
// Run: node reference/audits/2026-12-16/audit-engine-matrix.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let root = __dirname;
while (!fs.existsSync(path.join(root, 'FOR_AI.md')) && path.dirname(root) !== root) root = path.dirname(root);
const vm = require(path.join(root, 'tests/helpers/context.cjs'));
const {metadata, catalog} = require(path.join(root, 'tests/helpers/compiled-assets.cjs')).live();
const browser = vm.createContextFor('live', {crypto: require('node:crypto').webcrypto});
for (const name of ['entry-order', 'character-state', 'character-effects', 'character-equipment', 'character-casting',
  'character-prerequisites', 'character-automation', 'character-checks', 'character-actions', 'magic-items',
  'character-feats', 'character-rules']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'web', name + '.js'), 'utf8'), browser, {filename: name + '.js'});
}
const rules = browser.CharacterRules.create(metadata, catalog);
let cases = 0;
for (const cls of metadata.classes) {
  for (let level = 1; level <= 12; level++) {
    const c = rules.enable(browser.CharacterState.normalizeCharacter({level}));
    c.build.classId = cls.id;
    const d = rules.derive(c);
    const out = rules.reconcile(c);
    assert.ok(Number.isFinite(d.hpMaximum) && Number.isFinite(d.restMaximum), cls.name + ' ' + level);
    assert.equal(out.resources.hp.max, d.hpMaximum, cls.name + ' ' + level);
    assert.equal(out.restDice.max, d.restMaximum, cls.name + ' ' + level);
    cases++;
  }
}
for (const name of ['Fighter', 'Wizard', 'Sorcerer', 'Cleric', 'Barbarian']) {
  const c = rules.enable(browser.CharacterState.createCharacter());
  c.build.classId = metadata.classes.find(cls => cls.name === name).id;
  const out = rules.reconcile(c);
  assert.equal(out.resources.hp.current, out.resources.hp.max);
  console.log('Fresh HP:', name, out.resources.hp.current + '/' + out.resources.hp.max);
}
console.log('PASS:', cases, 'live class/level combinations derived and reconciled with finite HP/rest maxima.');
