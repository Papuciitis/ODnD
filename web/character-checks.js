"use strict";

// A pure resolver for declared operations. Source names never select behavior.
(() => {
  const abilities=['str','dex','con','int','wis','cha'];
  const fields={
    'roll.kind':{type:'string',label:'Roll',options:['ability','skill','save','attack','initiative','block','death-save']},
    'roll.ability':{type:'string',label:'Ability',options:abilities},
    'roll.skill':{type:'string',label:'Skill',caseInsensitive:true},'roll.tags':{type:'string[]',label:'Roll circumstances',caseInsensitive:true},
    'attack.mode':{type:'string',label:'Attack',options:['melee','ranged','thrown','unarmed','spell']},
    'attack.inventoryId':{type:'string',label:'Inventory weapon'},'attack.entryId':{type:'string',label:'Weapon or spell rule'},
    'target.kind':{type:'string',label:'Target',options:['creature','object','structure']},
    'target.magical':{type:'boolean',label:'Magical target'},'target.attended':{type:'boolean',label:'Attended target'},
    'target.size':{type:'string',label:'Target size',caseInsensitive:true},'target.creatureTypes':{type:'string[]',label:'Creature types',caseInsensitive:true},
    'target.tags':{type:'string[]',label:'Target circumstances',caseInsensitive:true},'target.distance':{type:'number',label:'Target distance (ft)'},
    'actor.level':{type:'number',label:'Character level'},
    ...Object.fromEntries(abilities.map(key=>['actor.abilities.'+key,{type:'number',label:key.toUpperCase()+' score'}]))
  };
  for(const definition of Object.values(fields)){if(definition.options)Object.freeze(definition.options);Object.freeze(definition);}Object.freeze(fields);
  const unique=values=>[...new Set(values)];
  const state=(value,missing=[])=>({state:value,fields:missing});
  function fact(context,path) {
    let value=context;
    for(const key of path.split('.')){if(!value || typeof value!=='object' || !Object.hasOwn(value,key))return undefined;value=value[key];}
    return value;
  }
  function validFact(value,definition) {
    if(definition.type==='string[]')return Array.isArray(value) && value.every(item=>typeof item==='string' && item.trim());
    if(definition.type==='number')return typeof value==='number' && Number.isFinite(value);
    if(definition.type==='boolean')return typeof value==='boolean';
    return typeof value==='string' && !!value.trim() && (!definition.options || definition.options.includes(value));
  }
  function match(predicate,context={}) {
    if(predicate.all || predicate.any){
      const key=predicate.all?'all':'any',children=predicate[key].map(child=>match(child,context));
      if(key==='all' && children.some(child=>child.state==='false'))return state('false');
      if(key==='any' && children.some(child=>child.state==='true'))return state('true');
      const missing=unique(children.flatMap(child=>child.fields));
      return missing.length?state('pending',missing):state(key==='all'?'true':'false');
    }
    if(predicate.not){const child=match(predicate.not,context);return child.state==='pending'?child:state(child.state==='true'?'false':'true');}
    const definition=fields[predicate.field];if(!definition)throw new Error('Unknown context field: '+predicate.field);
    const value=fact(context,predicate.field);if(!validFact(value,definition))return state('pending',[predicate.field]);
    const comparable=item=>definition.caseInsensitive && typeof item==='string'?item.normalize('NFC').trim().toLowerCase():item;
    const contains=item=>Array.isArray(value)?value.some(entry=>comparable(entry)===comparable(item)):comparable(value)===comparable(item);
    const accepted=Object.hasOwn(predicate,'equals')?contains(predicate.equals):predicate.in?predicate.in.some(contains):(predicate.minimum===undefined || value>=predicate.minimum) && (predicate.maximum===undefined || value<=predicate.maximum);
    return state(accepted?'true':'false');
  }
  function resolve(rules,context={}) {
    const result={mode:'normal',bonus:0,rollDice:[],damageBonuses:[],multipliers:[],applied:[],pending:[],fields:[]};let advantage=false,disadvantage=false;
    for(const rule of rules || []){
      if(rule.scope==='item' && !rule.itemBound)continue;
      const outcome=match(rule.match,context),source=rule.sourceName || rule.source || rule.sourceId || '',label=rule.label || source,sourceId=rule.sourceId || (rule.sourceName?rule.source:undefined),provenance={source,...(sourceId?{sourceId}:{})};
      if(outcome.state==='pending'){result.pending.push({...provenance,label,fields:outcome.fields});continue;}
      if(outcome.state!=='true')continue;
      const effects=rule.effects || {};result.applied.push({...provenance,label,effects});
      advantage ||= !!effects.advantage;disadvantage ||= !!effects.disadvantage;result.bonus+=effects.rollBonus || 0;
      for(const die of effects.rollDice || [])result.rollDice.push({...die,...provenance,label});
      if(effects.damageBonus)result.damageBonuses.push({...effects.damageBonus,...provenance});
      if(effects.damageMultiplier)result.multipliers.push({...effects.damageMultiplier,...provenance});
    }
    result.mode=advantage && disadvantage?'conflict':advantage?'advantage':disadvantage?'disadvantage':'normal';
    result.fields=unique(result.pending.flatMap(item=>item.fields));return result;
  }
  function finite(value,label,minimum=-1000000) {
    if(typeof value!=='number' || !Number.isFinite(value) || value<minimum || value>1000000)throw new Error(label+' must be a finite number'+(minimum===0?' of zero or more.':'.'));
    return value;
  }
  function randomFace(sides=20) {
    if(!Number.isInteger(sides) || sides<2 || sides>1000)throw new Error('Die sides must be an integer from 2 to 1000.');
    if(globalThis.crypto?.getRandomValues){const random=new Uint32Array(1),ceiling=Math.floor(4294967296/sides)*sides;do{globalThis.crypto.getRandomValues(random);}while(random[0]>=ceiling);return random[0]%sides+1;}
    return Math.floor(Math.random()*sides)+1;
  }
  function d20(result,{bonus=0,mode,randomFace:faceProvider=randomFace}={}) {
    mode ??= result.mode || 'normal';if(!['normal','advantage','disadvantage'].includes(mode))throw new Error('Choose an explicit roll mode ruling for opposing advantage and disadvantage.');
    const faces=Array.from({length:mode==='normal'?1:2},()=>{const face=faceProvider(20);if(!Number.isInteger(face) || face<1 || face>20)throw new Error('A d20 face must be between 1 and 20.');return face;});
    const face=mode==='advantage'?Math.max(...faces):mode==='disadvantage'?Math.min(...faces):faces[0];
    const dice=(result.rollDice || []).map(die=>{
      const count=die.count,sides=die.sides,sign=die.sign ?? 1;
      if(!Number.isInteger(count) || count<1 || count>20 || !Number.isInteger(sides) || sides<2 || sides>1000 || ![1,-1].includes(sign))throw new Error('Invalid declared bonus die.');
      const faces=Array.from({length:count},()=>{const face=faceProvider(sides);if(!Number.isInteger(face) || face<1 || face>sides)throw new Error('A bonus die face must be between 1 and '+sides+'.');return face;});
      return {...die,sign,faces,total:sign*faces.reduce((sum,value)=>sum+value,0)};
    }),diceTotal=dice.reduce((sum,die)=>sum+die.total,0);
    return {faces,face,total:face+finite(bonus,'Base bonus')+finite(result.bonus || 0,'Declared bonus')+diceTotal,mode,...(dice.length?{dice,diceTotal}:{})};
  }
  function deathSaveOutcome(roll,state,rule) {
    const whole=(value,label,minimum=0)=>{
      if(!Number.isSafeInteger(value) || value<minimum || value>1000000)throw new Error(label+' must be a whole number from '+minimum+' to 1000000.');
      return value;
    };
    if(!Number.isInteger(roll?.face) || roll.face<1 || roll.face>20)throw new Error('A retained death-save face must be between 1 and 20.');
    if(typeof roll.total!=='number' || !Number.isFinite(roll.total))throw new Error('The final death-save total must be finite.');
    const successes=whole(state?.successes,'Successful death saves'),failures=whole(state?.failures,'Failed death saves'),slots=whole(state?.slots,'Death-save slots',1),hp=whole(state?.hp,'Current HP'),hpMaximum=whole(state?.hpMaximum,'Maximum HP');
    if(rule===undefined)return {available:false,kind:'manual',successes,failures,hp,healing:0,notice:'Death-save outcomes are not configured in this rules snapshot. Record this roll manually.'};
    const keys=['successThreshold','successesOnSuccess','failuresOnFailure','naturalOneFailures','naturalTwentyHealing'];
    if(Object.prototype.toString.call(rule)!=='[object Object]' || Object.keys(rule).length!==keys.length || keys.some(key=>!Object.hasOwn(rule,key)))throw new Error('Death-save settings need only '+keys.join(', ')+'.');
    for(const key of keys)whole(rule[key],'Death-save '+key,['successThreshold','naturalTwentyHealing'].includes(key)?0:1);
    const outcome={available:true,kind:'success',successes:Math.min(successes,slots),failures:Math.min(failures,slots),hp,healing:0};
    if(roll.face===20){
      outcome.kind='natural-twenty';outcome.successes=0;outcome.failures=0;
      outcome.hp=Math.max(hp,Math.min(hpMaximum,hp+rule.naturalTwentyHealing));outcome.healing=outcome.hp-hp;
    }else if(roll.face===1){outcome.kind='natural-one';outcome.failures=Math.min(slots,failures+rule.naturalOneFailures);}
    else if(roll.total>=rule.successThreshold)outcome.successes=Math.min(slots,successes+rule.successesOnSuccess);
    else {outcome.kind='failure';outcome.failures=Math.min(slots,failures+rule.failuresOnFailure);}
    return outcome;
  }
  function damage(amount,result,{multiplier}={}) {
    finite(amount,'Normal damage',0);const bonuses=(result.damageBonuses || []).map(item=>({...item})),multipliers=(result.multipliers || []).map(item=>({...item}));
    if(multiplier===undefined && multipliers.length>1)throw new Error('Choose an explicit damage multiplier ruling for multiple multipliers.');
    const factor=multiplier ?? multipliers[0]?.factor ?? 1;finite(factor,'Damage multiplier',0);if(!factor)throw new Error('Damage multiplier must be positive.');
    const bonus=bonuses.reduce((sum,item)=>sum+finite(item.amount,'Damage bonus'),0),subtotal=Math.max(0,amount+bonus),total=subtotal*factor;
    return {amount,bonus,subtotal,factor,total,bonuses,multipliers,breakdown:[{label:'Normal damage',amount},...bonuses.map(item=>({label:item.source,type:item.type,amount:item.amount})),{label:'Total damage multiplier',factor}]};
  }
  function activeSources(character,catalog=[]) {
    const result=[],seen=new Set(),clone=value=>JSON.parse(JSON.stringify(value));
    const entryId=(section,entry)=>globalThis.RuleIdentity?.entryId(section,entry) || entry.entryId || JSON.stringify([section,entry.group,entry.name]);
    const entries=catalog.flatMap(section=>(section.entries || []).map(entry=>({...entry,section:section.key,entryId:entryId(section.key,entry)})));
    const normalized=value=>String(value || '').normalize('NFC').trim().toLowerCase();
    const append=(entry,binding)=>{
      result.push({entry:clone(entry),...(binding?{binding:clone(binding)}:{}),declarationEntryId:entry.entryId,source:{id:binding?.id || entry.entryId,entryId:entry.entryId,name:entry.name,level:1}});
    };
    for(const condition of character.conditions || []){
      const entry=entries.find(item=>item.section==='conditions' && [item.entryId,item.name].filter(Boolean).some(value=>normalized(value)===normalized(condition)));
      if(entry && !seen.has(entry.entryId)){seen.add(entry.entryId);append(entry);}
    }
    for(const row of character.inventory || []){
      if(!row.equipped || !(Number(row.quantity ?? 1)>0))continue;
      const entry=entries.find(item=>['items','magic-items'].includes(item.section) && item.entryId===row.entryId);if(!entry)continue;
      if(entry.section==='magic-items'){
        const base=entries.find(item=>item.section==='items' && normalized(item.name)===normalized(entry.details?.base_item));
        if(base)append(base,row);
        if(!globalThis.MagicItems?.requiresAttunement || globalThis.MagicItems.requiresAttunement(entry) && row.attuned!==true)continue;
      }
      append(globalThis.MagicItems?.equipment(entry,catalog,row) || entry,row);
    }
    return result;
  }
  function rulesFor(character,derived,catalog=[],metadata={}) {
    const collected=(derived.featPlan?.contextRules || []).filter(rule=>rule.scope!=='item').map(rule=>({...rule})),sources=metadata.automation?.sources || {};
    const ctx={c:character,d:derived,catalog,metadata,spells:catalog.filter(section=>section.key==='spells').flatMap(section=>section.entries || []),knownSpellRows:character.spells || []};
    for(const {entry,binding,source} of activeSources(character,catalog)){
      const definition=sources[entry.automationId] || sources[entry.entryId] || entry.automation;if(!definition)continue;
      const active=test=>!test || !!globalThis.CharacterAutomation?.condition(test,source,ctx,character.build?.featChoices?.[source.id] || {});
      if(!active(definition.prerequisites))continue;
      for(const rule of definition.contextRules || []){
        if(!active(rule.when) || rule.scope==='item' && !binding)continue;
        const match=rule.scope==='item'?{all:[{field:'attack.inventoryId',equals:binding.id},rule.match]}:rule.match;
        collected.push({...rule,match,itemBound:rule.scope==='item',source:entry.displayName || entry.name,sourceId:source.id,label:rule.label || entry.displayName || entry.name});
      }
    }
    return collected;
  }
  globalThis.CharacterChecks=Object.freeze({fields,match,resolve,d20,deathSaveOutcome,damage,activeSources,rulesFor,randomFace});
})();
