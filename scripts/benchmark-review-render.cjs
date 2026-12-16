'use strict';

// Reproduce the full current review route through the existing integration DOM
// boundary. This is JavaScript/render-tree instrumentation, not a browser or
// phone benchmark: it excludes layout, paint, networking and JSON parsing.
// Run after a current build: node scripts/benchmark-review-render.cjs [runs] --output-dir site
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createRequire} = require('node:module');
const {performance} = require('node:perf_hooks');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
let site = 'site', runs = 7;
for (let index = 0; index < args.length; index++) {
  if (['--output-dir', '--site'].includes(args[index])) {
    site = args[++index];
    assert(site && !site.startsWith('--'), 'Supply a build output directory after --output-dir or --site.');
  } else {
    assert(/^\d+$/.test(args[index]), 'Use a run count and --output-dir or --site.');
    runs = Number(args[index]);
  }
}
const output = path.resolve(root, site);
assert(Number.isInteger(runs) && runs >= 1 && runs <= 100, 'Runs must be an integer from 1 through 100.');
const manifest = JSON.parse(fs.readFileSync(path.join(output, 'data/catalog-manifest.json'), 'utf8'));
const sections = manifest.sections.map(section => JSON.parse(fs.readFileSync(path.join(output, section.url), 'utf8')));
const review = sections.find(section => section.key === 'geomancy-review');
assert(review?.entries?.length, 'Build a current review catalog first.');
const configuration = fs.readFileSync(path.join(output, manifest.configuration), 'utf8');
const clientAssets = new Map(Array.from(fs.readFileSync(path.join(output, 'index.html'), 'utf8').matchAll(/<script[^>]+src="([^"]+)"/g), ([, reference]) => [path.basename(reference).replace(/\.[a-f\d]{12}(?=\.js$)/, ''), reference]));
const artifactFs = {...fs, readFileSync(file, ...options) {
  const resolved = path.resolve(String(file));
  if (path.dirname(resolved) === path.join(root, 'web')) {
    const reference = clientAssets.get(path.basename(resolved));
    assert(reference, 'The built page must reference ' + path.basename(resolved));
    return fs.readFileSync(path.join(output, reference), ...options);
  }
  return fs.readFileSync(file, ...options);
}};
const liveVm = {...vm, createContext(sandbox) {
  const context = vm.createContext(sandbox);
  vm.runInContext(configuration, context, {filename: manifest.configuration});
  for (const name of ['rule-identities']) {
    vm.runInContext(artifactFs.readFileSync(path.join(root, 'web', name + '.js'), 'utf8'), context, {filename: name + '.js'});
  }
  return context;
}};

// Reuse the reader suite's DOM and actual app/module boot process. Suppress only
// test registration, and substitute current configuration for frozen fixtures.
// Keeping this boundary in one place makes results comparable with its tests.
const harnessPath = path.join(root, 'tests/compendium-reader.test.cjs');
const originalRequire = createRequire(harnessPath);
const harness = vm.createContext({
  require(name) {
    if (name === 'node:test') return () => {};
    if (name === './helpers/context.cjs') return liveVm;
    if (name === 'node:fs') return artifactFs;
    return originalRequire(name);
  },
  __dirname: path.dirname(harnessPath), console, URL, URLSearchParams, Intl, Blob, setTimeout, setImmediate,
});
vm.runInContext(fs.readFileSync(harnessPath, 'utf8') + '\nglobalThis.reviewBenchmarkBoot = boot;', harness, {filename: harnessPath});
const data = Object.fromEntries(sections.map(section => [section.key, section.entries]));
const all = node => [node, ...node.children.flatMap(all)];
const byClass = (nodes, name) => nodes.filter(node => node.className?.split(/\s+/).includes(name));
const round = value => Math.round(value * 1000) / 1000;
const contentHash = reader => createHash('sha256').update(JSON.stringify(all(reader).map(node => [
  node.localName, node.className, node._text, node.href, node.value, node.checked,
  Object.entries(node.attributes).sort(([left], [right]) => left.localeCompare(right)),
]))).digest('hex');
function structure(reader) {
  const nodes=all(reader),cards=byClass(nodes,'geomancy-comparison-entry');
  return {
    cards:cards.length,openCards:cards.filter(node=>node.open).length,
    comparisonBodies:byClass(nodes,'comparison-body').length,
    reviewBodies:byClass(nodes,'geomancy-review-entry').length,
    feedbackEditors:byClass(nodes,'review-feedback').length,nodes:nodes.length,
    nodesInsideClosedCards:cards.filter(node=>!node.open).reduce((sum,node)=>sum+all(node).length-1,0),
    nodesInsideClosedBodies:cards.filter(node=>!node.open).reduce((sum,node)=>sum+(node.querySelector('.comparison-body')?all(node.querySelector('.comparison-body')).length:0),0),
    coverageRows:byClass(nodes,'spreadsheet-coverage-table')[0]?.querySelector('tbody')?.querySelectorAll('tr').length || 0,
    listeners:nodes.reduce((sum,node)=>sum+Object.values(node.listeners).reduce((count,items)=>count+items.length,0),0),
  };
}
async function ready() {
  const h=harness.reviewBenchmarkBoot(data,'',{portable:true,storage:new Map()});
  Object.assign(h.sections.find(section=>section.key===review.key),{spreadsheet_review:review.spreadsheet_review});
  await h.route('#');
  return h;
}

async function sample() {
  // Each sample has an independent VM, empty in-memory feedback and a complete
  // already-parsed portable catalog. No personal storage is opened or changed.
  const h = await ready(); // Finish initialization/indexing before timing rendering.
  const created = {};
  for (const name of ['createElement', 'createElementNS', 'createDocumentFragment', 'createTextNode']) {
    const original = h.document[name];
    h.document[name] = (...args) => { created[name] = (created[name] || 0) + 1; return original(...args); };
  }
  const started = performance.now();
  await h.route('#section=geomancy-review&view=list');
  const elapsedMs = performance.now() - started;
  assert.equal(h.reader.getAttribute('aria-busy'), 'false', 'The complete draw must finish before measuring.');
  const cold=structure(h.reader),cards=h.reader.querySelectorAll('.geomancy-comparison-entry');
  assert.equal(cold.cards, review.entries.length, 'Measure the full actual list, with no fixture or pagination.');
  assert.equal(cold.comparisonBodies,0,'Cold review cards defer comparison bodies.');
  assert.equal(cold.feedbackEditors,0,'Cold review cards defer feedback editors.');
  assert(!h.reader.textContent.includes('Could not load'), 'Do not time an error page.');
  const coldFactories={...created};for(const key of Object.keys(created))created[key]=0;
  const expandStarted=performance.now();for(const card of cards)card.querySelector('summary').click();
  const expanded={elapsedMs:round(performance.now()-expandStarted),...structure(h.reader),documentFactoryCalls:{...created},contentSha256:contentHash(h.reader)};
  assert.equal(expanded.comparisonBodies,review.entries.length);assert.equal(expanded.feedbackEditors,review.entries.length);
  const print=await ready();await print.route('#section=geomancy-review&view=list');print.context.window.dispatch('beforeprint');
  assert.equal(structure(print.reader).comparisonBodies,review.entries.length,'Printing includes every body without native toggle delivery.');
  assert(print.reader.querySelectorAll('details').every(node=>node.open),'Printing includes nested disclosures created during preparation.');
  assert.equal(contentHash(print.reader),expanded.contentSha256,'Opening all cards and synchronous print preparation retain the same full text, links, fields and structure.');
  print.context.window.dispatch('afterprint');
  return {elapsedMs:round(elapsedMs),...cold,documentFactoryCalls:coldFactories,expanded,printContentMatchesExpanded:true};
}

(async () => {
  const warmup = await sample();
  const samples = [];
  for (let index = 0; index < runs; index++) samples.push(await sample());
  const durations = samples.map(sample => sample.elapsedMs).sort((a, b) => a - b);
  console.log(JSON.stringify({
    method: 'Full selected built portable review route and its hashed application scripts; closed-list timing, then opening every comparison; an independent fresh VM synchronously prepares print and compares complete text, links, fields and structure to the expanded route; one discarded warmup; fresh VM per sample; parsing and indexing excluded.',
    limitations: 'Desktop Node DOM simulation has no viewport layout, paint, native scrolling, phone CPU, transfer or JSON parse cost. Timing includes setImmediate completion and simulated selector overhead. Factory calls exclude Option constructors. Structural counts describe this manifest, not future live inventories.',
    node: process.version,
    platform: process.platform + '/' + process.arch,
    outputDirectory: output,
    manifestVersion: manifest.version,
    clientVersion: manifest.clientVersion,
    reviewAsset: manifest.sections.find(section => section.key === review.key).url,
    warmup,
    samples,
    summary: {minimumMs: durations[0], medianMs: durations[Math.floor(durations.length / 2)], maximumMs: durations.at(-1)},
  }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
