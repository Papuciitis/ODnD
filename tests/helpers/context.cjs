'use strict';

// VM fixtures load the same generated configuration asset as the actual pages.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const output=path.resolve(process.env.VARA_MONSTER_TEST_OUTPUT || path.resolve(__dirname,'../../site'));
function initialize(sandbox={},options){
  if(sandbox.DND_RULES_CONFIG)sandbox.DND_RULES_CONFIG=JSON.parse(JSON.stringify(sandbox.DND_RULES_CONFIG));
  const context=vm.createContext(sandbox,options);
  const manifest=JSON.parse(fs.readFileSync(path.join(output,'data/catalog-manifest.json'),'utf8'));
  if(!manifest.configuration)throw new Error('Build the site before testing shared rule configuration.');
  vm.runInContext(fs.readFileSync(path.join(output,manifest.configuration),'utf8'),context,{filename:'rules-config.js'});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../web/rule-identities.js'),'utf8'),context,{filename:'rule-identities.js'});
  for(const name of ['character-selections','character-training'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../web/'+name+'.js'),'utf8'),context,{filename:name+'.js'});
  return context;
}
module.exports={...vm,createContext:initialize,
  runInNewContext(code,sandbox,options){return vm.runInContext(code,initialize(sandbox),options);}};
