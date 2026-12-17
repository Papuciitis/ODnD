"use strict";

// Evaluate the literal feat requirements against the character. Unknown or
// story-dependent requirements remain unavailable until their facts are known.
(() => {
  const names=Object.fromEntries(Object.entries(globalThis.RulesConfig.abilityNames).map(([code,name])=>[name.toLowerCase(),code]));
  const abilityPattern=Object.keys(names).map(globalThis.RulesConfig.escapePattern).join('|');
  const normalize=value=>String(value ?? '').toLowerCase().replace(/[’']/g,'').replace(/[-_]/g,' ').replace(/\s+/g,' ').trim().replace(/[.,;:]$/,'');
  const words=value=>normalize(value).replace(/s$/,'');
  const contains=(text,name)=>(' '+normalize(text)+' ').includes(' '+normalize(name)+' ');
  function requirements(entry) {
    const raw=entry.details?.requirements ?? [];
    return Array.isArray(raw)?raw:[raw];
  }
  const confirmation=value=>value && typeof value==='object' && Object.keys(value).length===1 && typeof value.confirm==='string' && value.confirm.trim()?value.confirm:null;
  function readableDetails(value) {
    const label=node=>typeof node==='string'?node:node?.text ?? confirmation(node) ?? 'Unrecognized requirement';
    if(Array.isArray(value))return value.map(readableDetails);
    if(!value || typeof value!=='object')return value;
    return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,/^(?:requirements|requires)$/i.test(key)?Array.isArray(item)?item.map(label):label(item):readableDetails(item)]));
  }
  function validNode(value,root=true,depth=0,budget={count:0}) {
    if(++budget.count>100 || depth>8)return false;
    if(typeof value==='string')return !!value.trim();
    if(!value || typeof value!=='object' || Array.isArray(value))return false;
    if(confirmation(value))return true;
    const predicates=Object.keys(value).filter(key=>['all','any','casting','nativeUpgrade'].includes(key));
    if(predicates.length!==1 || Object.keys(value).some(key=>key!=='text' && !predicates.includes(key)) || (root || Object.hasOwn(value,'text')) && (typeof value.text!=='string' || !value.text.trim()))return false;
    const key=predicates[0],rule=value[key];
    if(key==='all' || key==='any')return Array.isArray(rule) && !!rule.length && rule.every(child=>validNode(child,false,depth+1,budget));
    if(key==='nativeUpgrade')return rule==='cantrip';
    return !!rule && typeof rule==='object' && !Array.isArray(rule) && Object.keys(rule).length===2 && ['spell','cantrip','either'].includes(rule.kind) && Array.isArray(rule.traditions) && rule.traditions.every(id=>globalThis.RulesConfig.traditionIds.includes(id)) && new Set(rule.traditions).size===rule.traditions.length;
  }
  function confirmations(entry) {
    const found=[],visit=value=>{const label=confirmation(value);if(label)found.push(label);else for(const child of value?.all || value?.any || [])visit(child);};
    const budget={count:0};for(const node of requirements(entry))if(validNode(node,true,0,budget))visit(node);
    return found;
  }
  function context(character,derived,catalog,level=character.level,abilities=derived.abilities,metadata={},availableSource=()=>true) {
    const available=(at,id)=>at<=level && availableSource(at,id);
    const features=derived.features.filter(feature=>available(feature.requiredLevel ?? feature.level ?? 1,feature.id));
    const selectedSources=(globalThis.CharacterFeats?.choiceSources(derived) || []).filter(source=>available(source.level,source.id));
    const options=selectedSources.map(source=>derived.choices.find(group=>group.id===source.groupId)?.options.find(option=>option.id===source.optionId)).filter(Boolean);
    const all=catalog.flatMap(section=>(section.entries || []).map(entry=>({...entry,section:section.key})));
    const levels=new Map((globalThis.CharacterState.classLevels?.(character,level) || []).map(owner=>[owner.id,owner.level]));
    const owners=(derived.classProgressions || [{id:derived.cls?.id,cls:derived.cls}]).filter(owner=>owner.cls);
    const classLevels=new Map(owners.map(owner=>[normalize(owner.cls.name),levels.get(owner.id) || 0]));
    const castings=owners.filter(owner=>levels.has(owner.id) && owner.cls.casting).map(owner=>{
      const classLevel=levels.get(owner.id),profile=owner.cls.casting;
      const historical=globalThis.CharacterCasting.derive({...character,level},owner.cls,{abilities,classLevel});
      return {classId:owner.id,classLevel,profile,row:profile.progression.filter(row=>row.level<=classLevel).at(-1),maxLearnLevel:historical.maxLearnLevel};
    });
    const casting=castings[0]?.profile;
    const row=castings[0]?.row;
    const projected=derived.featPlan?.spells,spellRows=[...new Map([...character.spells,...(projected || [])].map(row=>[row.id,row])).values()];
    const activeSources=new Set([...features,...selectedSources].map(source=>source.id));
    const projectedAt=projected && new Set(globalThis.CharacterFeats.prerequisiteSpells(character,derived,catalog,metadata,level,abilities,activeSources,available).map(row=>row.id));
    const sacrifices=derived.featPlan?.sacrifices;
    const sacrificed=new Set(sacrifices?.length?sacrifices.filter(item=>activeSources.has(item.source) && available(item.level,item.source)).map(item=>item.entryId):derived.featPlan?.sacrificedSpells || []);
    const spells=spellRows.flatMap(saved=>{
      const entry=all.find(entry=>entry.section==='spells' && globalThis.RuleIdentity.entryId('spells',entry)===saved.entryId);
      if(!entry || sacrificed.has(saved.entryId))return [];
      if(saved.featSource)return activeSources.has(saved.featSource) && (!projectedAt || projectedAt.has(saved.id))?[entry]:[];
      if(!saved.classId)return level===character.level?[entry]:[];
      const owner=castings.find(owner=>owner.classId===saved.classId);if(!owner)return [];
      const info=globalThis.CharacterCasting.spellInfo(entry,owner.profile.tradition);
      return (owner.profile.tradition==='any' || owner.profile.tradition===info.tradition) && (info.cantrip?owner.row?.cantrips>0:info.level!==null && info.level<=owner.maxLearnLevel)?[entry]:[];
    });
    const ownedCantrips=new Set(spells.filter(entry=>globalThis.CharacterCasting.spellInfo(entry).cantrip).map(entry=>globalThis.RuleIdentity.entryId('spells',entry)));
    const nativeProfiles=(metadata.spellProgressions || derived.spellProgressions || []).filter(profile=>profile.kind==='cantrip' && profile.options?.length && ownedCantrips.has(profile.entryId));
    return {character,derived,catalog,level,abilities,features,spells,casting,row,castings,classLevels,
      race:normalize(derived.race?.name || character.ancestry),
      background:normalize(derived.background?.name || character.background),
      qualifications:new Set(character.build?.qualifications || []),
      featureNames:new Set([...features,...options].map(feature=>words(feature.name))),
      weaponResults:new Map(),nativeProfiles};
  }
  const known=(met)=>({met:!!met,known:true});
  const unknown=()=>({met:false,known:false});
  const combine=(values,any=false)=>({met:any?values.some(result=>result.met):values.every(result=>result.met),known:any?values.some(result=>result.met)||values.every(result=>result.known):values.every(result=>result.known)});
  function hasCasting(facts,{traditions,kind}) {
    const cantrips=kind!=='spell',spells=kind!=='cantrip';
    for(const {profile,row} of facts.castings)if(row && (!traditions.length || profile.tradition==='any' || traditions.includes(profile.tradition))){
      if(cantrips && row?.cantrips>0 || spells && (row?.knownSpells>0 || profile.startingSpellbook))return true;
    }
    return facts.spells.some(entry=>{
      const info=globalThis.CharacterCasting.spellInfo(entry);
      return (!traditions.length || traditions.includes(info.tradition)) && (info.cantrip || info.hex?cantrips:spells);
    });
  }
  function proficient(facts,raw) {
    const value=normalize(raw).replace(/^(?:a|an|any|either) /,'').replace(/[.]/g,'');
    const skill=Object.keys(globalThis.CharacterRules?.skillAbilities || facts.derived.skillRanks).find(skill=>normalize(skill)===value);
    if(skill)return (facts.derived.skillRanks[skill] || 0)>0;
    const armor=normalize(facts.derived.proficiencies.armor);
    if(/armor|armour/.test(value))return /all armou?r/.test(armor) || contains(armor,value.replace('armour','armor'));
    if(/shield|martial weapon|crossbow|\bbows?\b|throwing|thrown/.test(value)) {
      if(facts.weaponResults.has(value))return facts.weaponResults.get(value);
      const candidates=facts.catalog.filter(section=>section.key==='items').flatMap(section=>section.entries || []).filter(entry=>{
        const description=normalize(entry.name+' '+entry.group+' '+String(entry.details?.type || ''));
        if(/shield/.test(value))return /shield/.test(description) && (!/light|heavy/.test(value) || contains(description,value.includes('heavy')?'heavy':'light'));
        if(!entry.details?.damage)return false;
        if(/martial/.test(value))return /martial/.test(String(entry.details.type));
        if(/crossbow/.test(value))return /crossbow/.test(description) || /similar/.test(value) && /firearm|pistol|rifle|gun/.test(description);
        if(/\bbows?\b/.test(value))return /\bbows?\b/.test(description);
        return /throwing|thrown/.test(description) || /\bthrow\s+\d+(?:\s*\/\s*\d+)?\b/i.test(String(entry.details.properties));
      });
      const shield=/shield/.test(value),training={proficiencies:facts.derived.proficiencies,weaponGroups:facts.derived.weaponGroups || facts.character.build?.weaponGroups || []};
      const result=candidates.some(entry=>{
        const row={id:'prerequisite-probe',entryId:globalThis.RuleIdentity.entryId('items',entry),name:entry.name,quantity:1,equipped:true};
        // Ordinary attacks use this same predicate. Defensive profiles take
        // precedence over weapon fields and may attack with shield training.
        const defensive=entry.details?.['Base AC']!==undefined || entry.details?.['AC bonus']!==undefined
          || /^(?:(?:light|medium|heavy) armor|(?:light|heavy) shields?)$/i.test(entry.group || '');
        if(shield)return defensive && globalThis.CharacterEquipment.defenseTrained(entry,training);
        if(!defensive)return !!entry.details?.type && globalThis.CharacterEquipment.weaponTrained(entry,row,training);
        const probe={...facts.character,inventory:[row]};
        const gear=globalThis.CharacterEquipment.derive(probe,facts.catalog,{abilities:facts.abilities,...training,proficiency:facts.derived.proficiency,raceSize:facts.derived.race?.size || 'medium'});
        return gear.attacks.some(attack=>attack.trained);
      });
      facts.weaponResults.set(value,result);return result;
    }
    return null;
  }
  function evaluateClause(raw,facts) {
    let text=normalize(raw).replace(/^either /,'').replace(/^at least /,'').replace(/^has (?:either )?/,'');
    if(!text || /^(?:none|no requirements)$/.test(text))return known(true);
    // Source lists use commas for both conjunctions and enumerations.
    const conjunction=text.replace(/,\s*and\s+/g,' and ').replace(/,\s*(?=(?:\d+\s|ability to|proficiency with|at least ))/g,' and ');
    if(/\s+and\s+/.test(conjunction))return combine(conjunction.split(/\s+and\s+/).map(part=>evaluateClause(part,facts)));
    const trailing=text.match(/^(.+\))\s+(\d+ .+)$/);
    if(trailing)return combine([evaluateClause(trailing[1],facts),evaluateClause(trailing[2],facts)]);
    let match=text.match(/^(\d+) in all ability scores$/);
    if(match)return known(Object.values(facts.abilities).every(score=>score>=Number(match[1])));
    match=text.match(/^(\d+) (?:in a )?mental (?:ability score|stat)$/);
    if(match)return known(['int','wis','cha'].some(code=>facts.abilities[code]>=Number(match[1])));
    match=text.match(new RegExp('^(\\d+)(?:/\\d+)* ('+abilityPattern+')(?: or ('+abilityPattern+'))?$'));
    if(match)return known([match[2],match[3]].filter(Boolean).some(name=>facts.abilities[names[name]]>=Number(match[1])));
    match=text.match(new RegExp('^('+abilityPattern+') (\\d+)(?:/\\d+)*$'));
    if(match)return known(facts.abilities[names[match[1]]]>=Number(match[2]));
    match=text.match(/^(?:lvl|level) (\d+)$/);
    if(match)return known(facts.level>=Number(match[1]));
    match=text.match(/^(?:at least )?(\d+) levels? in (.+)$/);
    if(match)return known((facts.classLevels.get(normalize(match[2])) || 0)>=Number(match[1]));
    match=text.match(/^(.+?)\s*\((\w+)\s*(?:level )?(\d+)(?: feature)?\)$/);
    if(match)return known((facts.classLevels.get(match[2]) || 0)>=Number(match[3]) && facts.featureNames.has(words(match[1])));
    match=text.match(/^(.+?) (\d+)$/);
    if(match && facts.classLevels.has(match[1]))return known((facts.classLevels.get(match[1]) || 0)>=Number(match[2]));
    if(/^proficiency with | proficiency$/.test(text)) {
      const value=text.replace(/^proficiency with /,'').replace(/ proficiency$/,'');
      const shields=value.match(/^(light|heavy) or (light|heavy) shields?$/);
      if(shields)return known(proficient(facts,shields[1]+' shield') || proficient(facts,shields[2]+' shield'));
      const results=value.split(/,\s*|\s+or\s+/).filter(Boolean).map(value=>proficient(facts,value));
      return results.some(value=>value===true)?known(true):results.every(value=>value!==null)?known(false):unknown();
    }
    const archetype=text.match(/^(.+?) archetype(?: \((.+)\))?$/);
    if(archetype)return known(facts.derived.eligibleArchetypes.some(item=>normalize(item.name)===archetype[1] && (item.grantedAt ?? item.archetypeLevel)<=facts.level));
    // A list of race/class/background identities is an OR clause. Match only
    // catalog identities, so misspelled or obsolete names cannot silently pass.
    const identity=text.replace(/\b(?:or has the|has the|has|the|background|class)\b/g,' ').replace(/\s+/g,' ').trim();
    const items=identity.split(/,\s*|\s+or\s+/).map(value=>normalize(value)).filter(Boolean);
    const identities=facts.catalogIdentities ||= new Set(facts.catalog.filter(section=>['classes','races','backgrounds'].includes(section.key)).flatMap(section=>(section.entries || []).map(entry=>normalize(entry.name))));
    if(items.length && items.some(item=>[facts.race,facts.background,...[...facts.classLevels].filter(([,level])=>level>0).map(([name])=>name)].includes(item)))return known(true);
    if(items.length && items.every(item=>identities.has(item)))return known(false);
    if(/\s+or\s+/.test(text))return combine(text.split(/\s+or\s+/).map(part=>evaluateClause(part,facts)),true);
    if(/,/.test(text))return combine(text.split(/,\s*/).map(part=>evaluateClause(part,facts)));
    return unknown();
  }
  function evaluateNode(node,facts) {
    if(typeof node==='string')return evaluateClause(node,facts);
    const label=confirmation(node);if(label)return known(facts.qualifications.has(label));
    if(node.all || node.any)return combine((node.all || node.any).map(child=>evaluateNode(child,facts)),!!node.any);
    if(node.casting)return known(hasCasting(facts,node.casting));
    if(node.nativeUpgrade)return known(facts.nativeProfiles.length>0);
    return unknown();
  }
  function evaluate(entry,facts) {
    const budget={count:0},results=requirements(entry).map(node=>({clause:typeof node==='string'?node:node?.text || confirmation(node) || 'Unrecognized requirement',...(validNode(node,true,0,budget)?evaluateNode(node,facts):unknown())}));
    return {eligible:results.every(result=>result.met),requirements:results.map(result=>result.clause),unmet:results.filter(result=>!result.met).map(result=>result.clause),unresolved:results.filter(result=>!result.known).map(result=>result.clause)};
  }
  globalThis.CharacterPrerequisites=Object.freeze({requirements,confirmations,readableDetails,context,evaluate});
})();
