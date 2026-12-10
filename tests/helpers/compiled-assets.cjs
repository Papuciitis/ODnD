'use strict';

// Mechanics use test-owned YAML compiled by the real compiler. Live checks opt
// into the current site explicitly, so ordinary author edits cannot rewrite a
// regression scenario's inputs halfway through the suite.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const fixtureOutput = path.join(root, '.task-tools/test-fixtures/browser');
const cached = new Map();

function load(output, sourceRoot) {
  if (!cached.has(output)) {
    const read = file => fs.readFileSync(path.join(output, file), 'utf8');
    const manifest = JSON.parse(read('data/catalog-manifest.json'));
    if (!manifest.configuration) throw new Error('Compile browser test inputs before running the browser tests.');
    const configurationSource = read(manifest.configuration);
    const sandbox = vm.createContext({});
    vm.runInContext(configurationSource, sandbox, {filename: 'rules-config.js'});
    cached.set(output, {
      manifest: JSON.stringify(manifest),
      catalog: '[' + manifest.sections.map(section => read(section.url)).join(',') + ']',
      metadata: read(manifest.builder),
      configuration: JSON.stringify(sandbox.DND_RULES_CONFIG),
      configurationSource,
    });
  }
  const source = cached.get(output), result = {output, sourceRoot, configurationSource: source.configurationSource};
  for (const key of ['catalog', 'metadata', 'configuration', 'manifest']) {
    Object.defineProperty(result, key, {enumerable: true, configurable: true, get() {
      const value = JSON.parse(source[key]);
      Object.defineProperty(result, key, {enumerable: true, value});
      return value;
    }});
  }
  return result;
}

module.exports = {
  fixture: () => load(fixtureOutput, JSON.parse(fs.readFileSync(path.join(fixtureOutput, 'fixture-source.json'), 'utf8')).root),
  live: () => load(path.resolve(process.env.VARA_MONSTER_TEST_OUTPUT || path.join(root, 'site')), root),
};
