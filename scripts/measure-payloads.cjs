'use strict';
// Published-file sizes and warm JSON.parse timings, not browser/network latency.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {performance}=require('node:perf_hooks');
const args=process.argv.slice(2),option=name=>{const index=args.indexOf(name);return index<0?undefined:args[index+1];};
const site=fs.realpathSync(path.resolve(option('--site') || path.join(__dirname,'../site'))),runs=Number(option('--runs') || 7);
if(!Number.isInteger(runs) || runs<1 || runs>100)throw new Error('--runs must be between 1 and 100.');
function published(relative){const file=fs.realpathSync(path.resolve(site,relative));if(!file.startsWith(site+path.sep))throw new Error('Published reference leaves the site: '+relative);return fs.readFileSync(file);}
const manifest=JSON.parse(published('data/catalog-manifest.json')),records=[],median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
function measure(kind,url,json=false){
  const bytes=published(url),record={kind,url,bytes:bytes.length,gzipEstimateBytes:zlib.gzipSync(bytes).length};
  if(json){const text=bytes.toString('utf8');JSON.parse(text);const samples=[];for(let i=0;i<runs;i++){const start=performance.now();JSON.parse(text);samples.push(Math.round((performance.now()-start)*1000)/1000);}record.warmJsonParseMs=samples;record.medianWarmJsonParseMs=median(samples);}
  records.push(record);
}
measure('builder',manifest.builder,true);
for(const section of manifest.sections)measure('section:'+section.key,section.url,true);
for(const name of ['index.html','character.html','offline/index.html','offline/character.html'])measure('page',name);
const budgetPath=option('--budget'),warnings=[];
if(budgetPath){const budgets=JSON.parse(fs.readFileSync(budgetPath,'utf8'));for(const record of records){const budget=budgets[record.kind] || budgets[record.url];if(budget?.bytes && record.bytes>budget.bytes)warnings.push(record.url+' exceeds its raw-byte review budget.');if(budget?.gzipEstimateBytes && record.gzipEstimateBytes>budget.gzipEstimateBytes)warnings.push(record.url+' exceeds its estimated gzip review budget.');}}
console.log(JSON.stringify({version:manifest.version,client:manifest.clientVersion,mode:'Local published bytes; gzip estimate, not observed transfer encoding. Warm desktop Node JSON.parse excludes file IO, decoding, browser layout and networking. Budgets warn without blocking valid content edits.',runs,records,warnings},null,2));
