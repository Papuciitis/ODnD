"use strict";

// Audited feat choices. This module records source-defined decisions; it never
// rewrites catalog rules or assumes a situational trigger has happened.
(() => {
  const abilityNames=globalThis.RulesConfig.abilityNames;
  const codes=Object.keys(abilityNames);
  const clone=value=>JSON.parse(JSON.stringify(value));
  const prose=value=>typeof value==='string'?value:Array.isArray(value)?value.map(prose).join('\n'):value && typeof value==='object'?Object.values(value).map(prose).join('\n'):'';
  const idOf=entry=>entry.entryId || globalThis.RuleIdentity.entryId('spells',entry);
  function fieldSelection(field,saved) {
    if(!field)return {slots:[],values:[],inactive:[]};
    const raw=saved[field.key] || [],seen=new Map();
    const active=new Map(),slots=Array.from({length:field.count},(_,index)=>{
      const storage=field.storageSlots?.[index] ?? index,value=raw[storage] || '';
      const item=field.options?.find(item=>item.id===value),limit=item?.repeatLimit ?? (field.repeat?100:1);
      const key=field.type==='text'?value.trim().normalize('NFC').toLowerCase():value;
      if(!key || field.excludedValues?.includes(value) || field.includedValues!==undefined && !field.includedValues.includes(value) || (field.type!=='text' && !item) || (seen.get(key) || 0)>=limit)return '';
      seen.set(key,(seen.get(key) || 0)+1);active.set(storage,value);return value;
    });
    let changed;do{changed=false;for(const [index,value] of slots.entries())if(value && !(field.options?.find(item=>item.id===value)?.requires || []).every(required=>slots.includes(required))){active.delete(field.storageSlots?.[index] ?? index);slots[index]='';changed=true;}}while(changed);
    return {slots,values:slots.filter(Boolean),inactive:raw.filter((value,index)=>value && active.get(index)!==value)};
  }
  function recordUpgradeSources(character,derived) {
    for(const [sourceId,spec] of Object.entries(derived.featPlan?.specs || {})){
      const saved=character.build.featChoices[sourceId];
      for(const field of spec.fields.filter(field=>field.slotSources)){
        if(!saved?.[field.key]?.some(Boolean))continue;
        const owners=saved[field.key+'-sources'] ||= [];
        for(const [index,id] of (spec.slots?.[field.key] || []).entries())if(id){const storage=field.storageSlots[index];while(owners.length<=storage)owners.push('');owners[storage] ||= field.slotSources[index];}
      }
    }
  }
  function grantsAbility(entry) {
    if(entry.automation && (globalThis.CharacterAutomation?.hasMechanics(entry.automation) ?? true)){const rule=entry.automation,positive=changes=>Object.values(changes || {}).some(amount=>amount>0);return rule.abilityIncrease ?? (!!rule.effects?.some(effect=>effect.target==='abilities' && (effect.amount ?? 1)>0 || positive(effect.add?.abilities)) || !!rule.choices?.some(field=>field.options?.some(option=>positive(option.effects?.abilities))));}
    const raw=entry.details?.description || '';
    return /(?:increase|gain)[^.\n]*(?:ability score|attribute)[^.\n]*(?:by 1|\+1)|\+\d+ (?:to |bonus to )?(?:strength|dexterity|constitution|intelligence|wisdom|charisma)(?! checks?| saves?| rolls?)\b/i.test(raw);
  }
  function repeatLimit(entry) {
    if(entry.automation?.repeatLimit)return entry.automation.repeatLimit;
    return /can be taken multiple times/i.test(prose(entry.details))?100:1;
  }
  function tierRequirements(entry,taken,derived) {
    if(entry.automation?.repeatRequirements?.length)return entry.automation.repeatRequirements[Math.min(taken,entry.automation.repeatRequirements.length-1)];
    return (entry.automation?.trainingProgressions || []).map(rule=>globalThis.CharacterTraining?.resolve(rule,derived || {}).requires).filter(Boolean).map(rule=>abilityNames[rule.ability]+' '+rule.minimum).join(' and ');
  }
  function trainingSpecification(source,spec,ctx) {
    const definition=globalThis.CharacterAutomation?.ruleFor(source,ctx);
    for(const rule of definition?.trainingProgressions || []){
      const resolved=globalThis.CharacterTraining?.resolve(rule,{proficiencies:ctx.d.proficiencies,abilities:ctx.d.abilities});if(!resolved?.field)continue;
      const field=resolved.field,selected=fieldSelection(field,ctx.c.build.featChoices?.[source.id] || {});
      spec.fields.push(field);spec.values[field.key]=selected.values;spec.slots[field.key]=selected.slots;spec.inactive[field.key]=selected.inactive;
      if(!selected.values.length)spec.missing.push(field.label);
    }
    return spec;
  }
  function mergeTraining(target,addition) {
    for(const [key,values] of Object.entries(addition || {}))if(values.length)target[key]=[target[key],...values].filter(Boolean).join('; ');
  }
  function applyAbilityEffects(abilities,effect) {
    for(const code of codes)abilities[code]+=(effect?.abilities?.[code] || 0);
    for(const grant of effect?.cappedAbilities || [])abilities[grant.ability]+=Math.max(0,Math.min(grant.amount,grant.maximum-abilities[grant.ability]));
  }
  function projectTraining(source,spec,ctx,projected) {
    const definition=globalThis.CharacterAutomation?.ruleFor(source,ctx),acquisition={armor:[],weapons:[],tools:[],languages:[]};
    const historical={...ctx.d.proficiencies},present={...ctx.d.trainingProjectionProficiencies || historical};
    for(const rule of definition?.trainingProgressions || []){
      const acquired=globalThis.CharacterTraining?.resolve(rule,{proficiencies:historical,abilities:ctx.d.abilities});if(!acquired)continue;
      if(rule.choice && !spec.values[rule.choice.key]?.includes(acquired.id))continue;
      if(!acquired.eligible)continue;
      for(const [key,values] of Object.entries(acquired.proficiencies))acquisition[key].push(...values);
      mergeTraining(historical,acquired.proficiencies);
      const current={...present};if(rule.rebase==='current-class')mergeTraining(current,ctx.d.trainingBase?.currentClassProficiencies);
      const benefit=rule.rebase==='current-class'?globalThis.CharacterTraining.resolve(rule,{proficiencies:current,abilities:ctx.d.currentAbilities || ctx.d.abilities}):acquired;
      for(const [key,values] of Object.entries(benefit.proficiencies))projected.proficiencies[key].push(...values);
      // The standard effect interpreter merges this validated effect shape.
      for(const [key,value] of Object.entries(benefit.effect)){
        if(Array.isArray(value))projected.effect[key]=[...projected.effect[key] || [],...value];
        else if(value && typeof value==='object'){projected.effect[key] ||= {};for(const [name,amount] of Object.entries(value))projected.effect[key][name]=key==='skills'?Math.max(projected.effect[key][name] || 0,amount):(projected.effect[key][name] || 0)+amount;}
        else if(typeof value==='number')projected.effect[key]=(projected.effect[key] || 0)+value;
        else projected.effect[key]=value;
      }
      mergeTraining(present,benefit.proficiencies);
    }
    return acquisition;
  }
  function choiceSources(d) {
    const found=[];
    for(const group of d.choices.filter(group=>group.kind!=='feat' && group.pairComplete!==false)) {
      const counts=new Map();
      for(const [selectedSlot,id] of (group.selectedSlots || group.selected).entries()) {
        if(!id)continue;const slot=group.sourceSlots?.[selectedSlot] ?? selectedSlot,item=group.options.find(item=>item.id===id),occurrence=counts.get(id) || 0;counts.set(id,occurrence+1);
        if(item){
          const origin=group.slotOrigins?.[selectedSlot],base=group.id+':'+id,owned=(item.repeatLimit || 1)>1&&origin?.owner;
          const sourceId=base+(owned?':grant:'+JSON.stringify(origin.owner):(item.repeatLimit || 1)>1&&slot?':slot:'+slot:occurrence?':occurrence:'+occurrence:'');
          found.push({id:sourceId,...(origin?.source?{grantedBy:origin.source}:{}),entryId:id,automationId:item.automationId,name:item.name,...(item.displayName?{displayName:item.displayName}:{}),parent:'Feature',owner:group.parent,classId:group.classId,classLevel:group.classLevel,groupId:group.id,optionId:id,occurrence,slot:owned?selectedSlot:slot,level:origin?.level ?? group.level,details:item.ownDetails ?? item.details});
        }
      }
    }
    return found;
  }
  const automationHelpers={selection:fieldSelection,storage:(...args)=>globalThis.CharacterState.choiceStorage(...args),sources:ctx=>ctx.ownedSources || []};
  function context(c,d,catalog,metadata) {
    const spells=catalog.filter(section=>section.key==='spells').flatMap(section=>section.entries || []);
    const weapons=catalog.filter(section=>section.key==='items').flatMap(section=>section.entries || []).filter(entry=>entry.details?.damage);
    const weaponGroups=[...new Set(weapons.map(entry=>entry.group))].sort();
    const selectedSources=choiceSources(d),activeSource=id=>d.features.some(feature=>feature.id===id) || selectedSources.some(source=>source.id===id);const knownSpellRows=[...new Map([...c.spells,...(d.featPlan?.spells || [])].map(row=>[row.id,row])).values()].filter(row=>(!row.classId || (d.classProgressions?d.classProgressions.some(owner=>owner.id===row.classId):row.classId===d.cls?.id)) && (!row.featSource || activeSource(row.featSource) && (!d.featPlan?.spells || d.featPlan.spells.some(grant=>grant.id===row.id))));
    return {c,d,catalog,metadata,spells,weapons,weaponGroups,knownSpellRows};
  }
  function prerequisiteSpells(c,d,catalog,metadata,level,abilities,activeSources,available) {
    const current=d.featPlan?.spells || [],levels=new Map(globalThis.CharacterState.classLevels(c,level).map(owner=>[owner.id,owner.level]));
    const sources=(d.featPlan?.sources || []).filter(source=>activeSources.has(source.id) && available(source.level,source.id)).map(source=>({...source,...(source.classId?{classLevel:levels.get(source.classId) || 0}:{})}));
    const choices=d.choices.filter(group=>group.level<=level && group.pairComplete!==false).map(group=>{
      const selectedSlots=(group.selectedSlots || group.selected).map((id,index)=>{const origin=group.slotOrigins?.[index];return !origin || available(origin.level,origin.source)?id:'';});
      return {...group,selectedSlots,selected:selectedSlots.filter(Boolean)};
    });
    const scoped={...d,abilities,features:d.features.filter(source=>activeSources.has(source.id)),choices,classProgressions:(d.classProgressions || []).filter(owner=>levels.has(owner.id)).map(owner=>({...owner,level:levels.get(owner.id)}))};
    const ctx=context({...c,level},scoped,catalog,metadata);ctx.ownedSources=sources;
    ctx.extraLists=(d.featPlan?.extraLists || []).filter(grant=>sources.some(source=>source.id===grant.source));
    const granted=new Map();
    return current.filter(row=>{
      const source=sources.find(source=>source.id===row.featSource);if(!source)return false;
      if(!granted.has(source.id)){
        const definition=globalThis.CharacterAutomation.ruleFor(source,ctx);
        // Reuse the same source field count/conditions and storage coordinates at
        // the cutoff; later answers stay saved but cannot establish earlier facts.
        const spec=definition && specification(source,ctx);
        granted.set(source.id,definition?new Set(spec?globalThis.CharacterAutomation.grantedSpells(source,spec,ctx).map(grant=>grant.id):[]):null);
      }
      return granted.get(source.id)?.has(row.id) ?? true;
    });
  }
  function specification(source,ctx) {
    const declared=globalThis.CharacterAutomation?.specification(source,ctx,automationHelpers);
    return declared?trainingSpecification(source,declared,ctx):null;
  }
  function plan(c,d,catalog,metadata) {
    const ctx=context(c,d,catalog,metadata),effects=[],grants=[],proficiencies={armor:[],weapons:[],tools:[],languages:[]},weaponGroups=[],removedSkills=[],notes={},spells=[],specs={},sacrificedSpells=[],sacrifices=[],training=[],features=[],contextRules=[],resources=[],actions=[];
    const feats=(d.features || []).filter(feature=>feature.parent==='Feat'),sources=[...feats];
    sources.push(...d.features.filter(feature=>feature.parent!=='Feat' && globalThis.CharacterAutomation?.ruleFor(feature,ctx)).map(feature=>({...feature,owner:feature.parent,parent:feature.parent==='Background'?'Background':'Feature',level:feature.requiredLevel ?? feature.level})));
    sources.push(...choiceSources(d).filter(source=>globalThis.CharacterAutomation?.ruleFor(source,ctx)));
    const acquisitionSources=new Map(sources.map(source=>[source.id,source])),originalOrder=new Map(sources.map((source,index)=>[source.id,index]));
    const acquisitionOwner=source=>{const visited=new Set();while(source.grantedBy&&acquisitionSources.has(source.grantedBy)&&!visited.has(source.id)){visited.add(source.id);source=acquisitionSources.get(source.grantedBy);}return source;};
    sources.sort((a,b)=>{const ownerA=acquisitionOwner(a),ownerB=acquisitionOwner(b);return (a.level ?? 1)-(b.level ?? 1)||Number(ownerA.parent==='Feat')-Number(ownerB.parent==='Feat')||originalOrder.get(ownerA.id)-originalOrder.get(ownerB.id)||originalOrder.get(a.id)-originalOrder.get(b.id);});
    const sourceOrder=new Map(sources.map((source,index)=>[source.id,index]));
    ctx.ownedSources=sources;ctx.extraLists=d.featPlan?.extraLists || [];
    const preliminary=sources.filter(source=>globalThis.CharacterAutomation?.ruleFor(source,ctx)).map(source=>globalThis.CharacterAutomation.project(source,globalThis.CharacterAutomation.specification(source,ctx,automationHelpers),ctx,automationHelpers));
    const proposedLists=preliminary.flatMap(item=>item.extraLists),proposedGrants=preliminary.flatMap(item=>item.grants);
    let safe=globalThis.CharacterAutomation?.safeGrants(proposedLists,proposedGrants,sources,d.choices) || {extraLists:[],warnings:[],blocked:[]};
    const blocked=new Set(),grantKey=grant=>JSON.stringify([grant.source,grant.targetSource || grant.groupId,grant.targetChoice || '']);
    const grantWarnings=new Set(safe.warnings);
    for(let pass=0;pass<=sources.length;pass++){
      for(const grant of safe.blocked || [])blocked.add(grantKey(grant));
      ctx.extraLists=safe.extraLists;
      const projected=sources.filter(source=>globalThis.CharacterAutomation?.ruleFor(source,ctx)).map(source=>globalThis.CharacterAutomation.project(source,globalThis.CharacterAutomation.specification(source,ctx,automationHelpers),ctx,automationHelpers));
      const next=globalThis.CharacterAutomation?.safeGrants(projected.flatMap(item=>item.extraLists).filter(grant=>!blocked.has(grantKey(grant))),projected.flatMap(item=>item.grants).filter(grant=>!blocked.has(grantKey(grant))),sources,d.choices) || safe;
      for(const warning of next.warnings)grantWarnings.add(warning);
      const stable=JSON.stringify(next.extraLists)===JSON.stringify(safe.extraLists);safe=next;if(stable)break;
    }
    const extraLists=safe.extraLists;ctx.extraLists=extraLists;
    const listSlots=new Map();for(const grant of extraLists){const target=sources.find(source=>source.id===grant.targetSource),definition=target && globalThis.CharacterAutomation.ruleFor(target,ctx),field=definition?.choices.find(field=>field.key===grant.targetChoice),base=field?.countByLevel?.filter(row=>row.level<=(target.classLevel ?? c.level)).at(-1)?.count ?? field?.count ?? 1;grant.slot=base+(listSlots.get(grant.target) || 0);listSlots.set(grant.target,(listSlots.get(grant.target) || 0)+1);}
    const finalLists=[];
    for(const feat of sources) {
      const trainingBase=d.trainingBase?.levels?.filter(row=>row.level<=(feat.level ?? 1)).at(-1);
      const scopedSkills={...(trainingBase?.skills || d.trainingBase?.skills || d.skillRanks)},scopedProficiencies={...(trainingBase?.proficiencies || d.baseProficiencies || d.proficiencies)},projectionProficiencies={...scopedProficiencies},scopedGroups=[...(c.build.weaponGroups || [])],scopedAbilities={...d.trainingBase?.abilities || c.abilities};
      for(const item of d.trainingBase?.effects || [])if(item.level<=(feat.level ?? 1) && !item.projected && item.sourceFeat!==feat.id && (!sourceOrder.has(item.sourceFeat) || sourceOrder.get(item.sourceFeat)<sourceOrder.get(feat.id))){for(const [skill,rank] of Object.entries(item.effect.skills || {}))scopedSkills[skill]=Math.max(scopedSkills[skill] || 0,rank);applyAbilityEffects(scopedAbilities,item.effect);}
      for(const item of effects)if(item.level<=(feat.level ?? 1)){for(const [skill,rank] of Object.entries(item.effect.skills || {}))scopedSkills[skill]=Math.max(scopedSkills[skill] || 0,rank);applyAbilityEffects(scopedAbilities,item.effect);}
      for(const item of training.filter(item=>item.level<=(feat.level ?? 1))){mergeTraining(scopedProficiencies,item.acquisitionProficiencies || item.proficiencies);mergeTraining(projectionProficiencies,item.proficiencies);scopedGroups.push(...item.weaponGroups);for(const skill of item.removedSkills)scopedSkills[skill]=0;}
      const specCtx={...ctx,d:{...d,currentAbilities:d.abilities,abilities:scopedAbilities,skillRanks:scopedSkills,proficiencies:scopedProficiencies,trainingProjectionProficiencies:projectionProficiencies,weaponGroups:scopedGroups}};
      const spec=specification(feat,specCtx);if(!spec)continue;
      specs[feat.id]=spec;notes[feat.id]=spec.fields.flatMap(field=>(spec.values[field.key] || []).map(id=>field.label+': '+(field.options.find(item=>item.id===id)?.name || id)));
      const projected=globalThis.CharacterAutomation.project(feat,spec,specCtx,automationHelpers);
      const acquisitionProficiencies=clone(projected.proficiencies),progressionTraining=projectTraining(feat,spec,specCtx,projected);
      for(const [key,values] of Object.entries(progressionTraining))acquisitionProficiencies[key].push(...values);
      const summary=globalThis.CharacterAutomation.effectSummary(projected.effect);
      spec.notes.push(...summary);notes[feat.id].push(...summary);
      for(const [key,values] of Object.entries(projected.proficiencies))proficiencies[key].push(...values);
      weaponGroups.push(...projected.weaponGroups);removedSkills.push(...projected.removedSkills);
      sacrificedSpells.push(...projected.sacrificedSpells);contextRules.push(...projected.contextRules || []);resources.push(...projected.resources || []);actions.push(...projected.actions || []);
      sacrifices.push(...projected.sacrificedSpells.map(entryId=>({entryId,source:feat.id,level:feat.level || 1})));
      grants.push(...projected.grants);finalLists.push(...projected.extraLists);spells.push(...projected.spells);features.push(...projected.features);
      effects.push({effect:projected.effect,level:feat.level || 1,sourceFeat:feat.id,sourceName:feat.name,classId:feat.classId,...(projected.castingClassId?{castingClassId:projected.castingClassId}:{}),automation:true});
      training.push({source:feat.id,level:feat.level || 1,proficiencies:projected.proficiencies,acquisitionProficiencies,weaponGroups:projected.weaponGroups,removedSkills:projected.removedSkills});
    }
    const finalSafe=globalThis.CharacterAutomation?.safeGrants(finalLists.filter(grant=>!blocked.has(grantKey(grant))),grants.filter(grant=>!blocked.has(grantKey(grant))),sources,d.choices) || {extraLists,grants,warnings:[]};
    const finalSlots=new Map();for(const grant of finalSafe.extraLists){grant.slot=(specs[grant.targetSource]?.fields.find(field=>field.key===grant.targetChoice)?.baseCount ?? 1)+(finalSlots.get(grant.target) || 0);finalSlots.set(grant.target,(finalSlots.get(grant.target) || 0)+1);}
    const result={effects,grants:finalSafe.grants,proficiencies,weaponGroups,removedSkills,notes,spells,specs,extraLists:finalSafe.extraLists,sources,sacrificedSpells,sacrifices,training,features,contextRules,resources,actions,warnings:[...new Set([...grantWarnings,...finalSafe.warnings])]};
    result.signature=JSON.stringify({effects,grants:result.grants,proficiencies,training,weaponGroups,removedSkills,notes,spells,sacrificedSpells,extraLists:result.extraLists,features,contextRules,resources,actions,warnings:result.warnings});return result;
  }
  function spellModifiers(c,d,entry) {
    const entryId=idOf(entry),result={attack:0,save:0,notes:[]},modifierContext={c,d,spells:[entry],knownSpellRows:[...c.spells,...(d.featPlan?.spells || [])],metadata:{},catalog:[]};
    for(const feat of d.featPlan?.sources || d.features.filter(item=>item.parent==='Feat')) {
      const spec=d.featPlan?.specs[feat.id];if(!spec)continue;
      const declared=globalThis.CharacterAutomation?.spellModifiers(feat,spec,modifierContext,entryId);
      if(declared){result.attack+=declared.attack;result.save+=declared.save;result.notes.push(...declared.notes);}
    }
    return result;
  }
  globalThis.CharacterFeats=Object.freeze({context,choiceSources,prerequisiteSpells,specification,plan,repeatLimit,tierRequirements,spellModifiers,grantsAbility,recordUpgradeSources});
})();
