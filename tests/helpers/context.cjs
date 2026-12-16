'use strict';

// VM fixtures load generated configuration from the same bundle as their data.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const assets=require('./compiled-assets.cjs');
function initialize(sandbox={},options,kind='fixture'){
  if(sandbox.DND_RULES_CONFIG)sandbox.DND_RULES_CONFIG=JSON.parse(JSON.stringify(sandbox.DND_RULES_CONFIG));
  const context=vm.createContext(sandbox,options);
  vm.runInContext(assets[kind]().configurationSource,context,{filename:'rules-config.js'});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../web/character-ability-scores.js'),'utf8'),context,{filename:'character-ability-scores.js'});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../web/rule-identities.js'),'utf8'),context,{filename:'rule-identities.js'});
  for(const name of ['character-selections','character-training'])vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../web/'+name+'.js'),'utf8'),context,{filename:name+'.js'});
  return context;
}
module.exports={...vm,createContext:initialize,
  createContextFor(kind,sandbox,options){return initialize(sandbox,options,kind);},
  runInNewContext(code,sandbox,options){return vm.runInContext(code,initialize(sandbox),options);}};
