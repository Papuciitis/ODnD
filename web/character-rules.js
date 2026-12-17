"use strict";

(() => {
  const State = globalThis.CharacterState;
  const codes = globalThis.RulesConfig.abilityCodes;
  const skillAbilities = globalThis.RulesConfig.skillAbilities;
  const groupLabel = globalThis.RuleIdentity.groupLabel;
  const unique = values => [...new Set(values)];
  const mod = value => State.abilityModifier(value);
  const numeric = value => typeof value === "number" && Number.isFinite(value) ? value : 0;
  const archetypeFitsSlot = (archetype,cls,level) => archetype?.archetypeLevel === level
    && archetype.className.toLowerCase() === cls.name.toLowerCase();
  const pairComplete = (groups, set) => {
    const pair = [...groups.values()].filter(group => group.pairedSet === set);
    return pair.length === 2 && pair.every(group => group.selected.length > 0 && group.selected.length >= group.count);
  };
  function choicePresentation(group,feature,singleList) {
    // A sole source-key list needs no programming label beside its feature.
    const sourceKey=/^[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+$/.test(group.label);
    const displayLabel=!group.displayLabel && singleList && sourceKey
      ?globalThis.RuleIdentity.label(feature):groupLabel(group);
    return displayLabel!==group.label?{displayLabel}:{};
  }

  // Allocate constrained bonus picks independently of click order. When a level
  // adds an ordinary slot, an existing eligible pick can move into its bonus slot.
  function placeChoice(group,optionId) {
    const option=group.options.find(item=>item.id===optionId);
    if(!optionId || !option)return null;
    if(group.spellEntryId && (option.unavailableReason || group.selectedSlots.filter(id=>id===optionId).length>=(option.repeatLimit || 1)))return null;
    const slots=Array.from({length:group.count},(_,index)=>group.selectedSlots[index] || '');
    if(slots.every(Boolean))return null;
    const permits=(id,index)=>index<group.baseCount || !group.bonusSlots[index-group.baseCount]?.allowed || group.bonusSlots[index-group.baseCount].allowed.includes(id);
    function place(id,visited) {
      const available=slots.map((_,index)=>index).filter(index=>!visited.has(index) && permits(id,index));
      for(const index of available)if(!slots[index]){slots[index]=id;return true;}
      for(const index of available){
        if(group.slotSources?.[index]?.startsWith('route:'))continue;
        visited.add(index);
        if(place(slots[index],visited)){slots[index]=id;return true;}
      }
      return false;
    }
    return place(optionId,new Set())?slots:null;
  }

  function spellChoiceIssues(option,taken,options) {
    const name=id=>globalThis.RuleIdentity.label(options.get(id));
    return [
      ...(option.requires || []).filter(id=>!taken.has(id)).map(id=>'Requires '+name(id)),
      ...(option.excludes || []).filter(id=>taken.has(id)).map(id=>'Cannot choose after '+name(id))
    ];
  }

  function orderedSpellChoices(group,choices,stored,slotSources,storageSlots) {
    // Display order follows slot provenance. Purchase order retains the owners that are parked.
    const ownerSlots=new Map(slotSources.map((key,index)=>[key,index]));
    const knownOwners=new Map();
    const saved=choices[group.id] || [];
    for(const [index,owner] of (choices[group.id+'-sources'] || []).entries()) {
      if(owner && saved[index])knownOwners.set(owner,index);
    }
    for(const [index,owner] of slotSources.entries()) {
      if(stored[index])knownOwners.set(owner,storageSlots[index]);
    }
    const choiceOrder=unique([
      ...(choices[group.id+'-order'] || []).filter(owner=>knownOwners.has(owner)),
      ...[...knownOwners].sort((a,b)=>a[1]-b[1]).map(([owner])=>owner)
    ]);
    const options=new Map(group.options.map(option=>[option.id,option]));
    const taken=new Map(),unavailableSelected=[];
    const selectedSlots=stored.map(()=>''),sourceSlots=stored.map(()=>-1);
    let invalid=false;
    for(const owner of choiceOrder){
      const index=ownerSlots.get(owner);
      if(index===undefined || !stored[index])continue;
      const id=stored[index],option=options.get(id),used=taken.get(id) || 0;
      const reason=option && (used>=(option.repeatLimit || 1)
        ?'Repeat limit reached':spellChoiceIssues(option,taken,options).join(' · '));
      if(!option || reason){
        invalid=true;
        if(option)unavailableSelected.push({name:globalThis.RuleIdentity.label(option),reason});
        continue;
      }
      taken.set(id,used+1);
      selectedSlots[index]=id;
      sourceSlots[index]=storageSlots[index];
    }
    return {...group,orderedSpellChoices:true,choiceOrder,stored,slotSources,storageSlots,selectedSlots,sourceSlots,
      selected:selectedSlots.filter(Boolean),invalid,unavailableSelected,
      options:group.options.map(option=>({...option,unavailableReason:spellChoiceIssues(option,taken,options).join(' · ')}))};
  }

  function rememberChoiceSlots(choices,group,slots=group.selectedSlots) {
    if(group.orderedSpellChoices){
      if(!group.choiceOrder.length)return;
      const owners=choices[group.id+'-sources'] ||= [];
      for(const [index,id] of group.stored.entries())if(id) {
        const storage=group.storageSlots[index];
        while(owners.length<=storage)owners.push('');
        owners[storage]=group.slotSources[index];
      }
      choices[group.id+'-order']=[...group.choiceOrder];
      return;
    }
    if(!slots.some(Boolean))return;
    const values=choices[group.id] ||= [];
    const owners=group.storageSlots ? (choices[group.id+'-sources'] ||= []) : null;
    if(owners)for(const [index, previous] of group.sourceSlots.entries()){
      if(previous>=0 && previous!==group.storageSlots[index])values[previous]='';
    }
    for(const [index,id] of slots.entries())if(id){
      if(owners && group.bonusSlots[index-group.baseCount]?.autoSelect===id)continue;
      const storage=group.storageSlots?.[index] ?? index;
      while(values.length<=storage)values.push('');
      values[storage]=id;
      if(owners){
        while(owners.length<=storage)owners.push('');
        owners[storage]=group.slotSources[index];
      }
    }
  }

  function setOrderedSpellChoice(choices,group,index,id) {
    if(group.selectedSlots[index]===id && (id || !group.stored[index]))return;
    rememberChoiceSlots(choices,group);
    const values=choices[group.id] ||= [],owners=choices[group.id+'-sources'] ||= [];
    const storage=group.storageSlots[index],owner=group.slotSources[index],key=group.id+'-order';
    while(values.length<=storage)values.push('');
    while(owners.length<=storage)owners.push('');
    values[storage]=id;
    owners[storage]=id?owner:'';
    choices[key]=(choices[key] || []).filter(key=>key!==owner);
    if(id)choices[key].push(owner);
  }

  function create(metadata = {}, catalog = []) {
    const normalizeCharacter=input=>State.normalizeCharacter(input);
    const races = metadata.races || [], classes = metadata.classes || [], archetypes = metadata.archetypes || [];
    const catalogOptions = key => catalog.filter(section=>section.key===key).flatMap(section=>(section.entries || []).map(entry=>({id:globalThis.RuleIdentity.entryId(section.key,entry),name:entry.name,details:entry.details,automation:entry.automation})));
    const automated=source=>!!globalThis.CharacterAutomation?.ruleFor(source,{metadata,catalog});
    function enable(input) {
      const c = normalizeCharacter(input);
      c.build = {...c.build,enabled:true,raceId:c.build?.raceId || "",classId:c.build?.classId || "",
        backgroundId:c.build?.backgroundId || catalogOptions('backgrounds').find(item=>item.name===c.background)?.id || '',
        archetypes:c.build?.archetypes || [],abilityChoices:c.build?.abilityChoices || {},choices:c.build?.choices || {},
        skills:c.build?.skills || [],raceSkills:c.build?.raceSkills || [],weaponGroups:c.build?.weaponGroups || [],
        adjustments:c.build?.adjustments || {},health:{baseHP:c.resources.hp.max,baseRestDice:c.restDice.max,hpMode:"average",poolOrder:["arcaneHealth","tempHP","hp"],...c.build?.health}};
      return normalizeCharacter(c);
    }

    function deriveCore(input,featPlan={},spellUnlocks={}) {
      const c = normalizeCharacter(input), build = {choices:{},...c.build}, enabled = !!build.enabled;
      const race = enabled ? races.find(r=>r.id===build.raceId) : null;
      const cls = enabled ? classes.find(r=>r.id===build.classId) : null;
      const classProgressions=enabled?State.classLevels(c).map(row=>({...row,cls:classes.find(item=>item.id===row.id)})).filter(row=>row.cls):[];
      for(const owner of classProgressions){
        const base=owner.cls.multiclassTraining;
        const skills=base?.skillOptions==='all'?Object.keys(skillAbilities):Array.isArray(base?.skillOptions)?base.skillOptions:owner.cls.skillChoice?.options || [];
        owner.training=owner.id===cls?.id?{proficiencies:owner.cls.proficiencies,skillChoice:owner.cls.skillChoice}:base?{proficiencies:{armor:base.armor || '',weapons:base.weapons || '',tools:[base.tools,base.instrument?build.classTools?.[owner.id]:''].filter(Boolean).join('; ')},skillChoice:base.skills?{count:base.skills,options:skills}:null,instrument:!!base.instrument}:null;
      }
      const trainingClasses=classProgressions.filter(row=>row.training);
      const background = enabled ? catalogOptions('backgrounds').find(item=>item.id===build.backgroundId) : null;
      const abilities = {...c.abilities}, abilityBonuses = Object.fromEntries(codes.map(k=>[k,0]));
      const saves = {...c.training.saves}, skillRanks = {...c.training.skills};
      const warnings = [], features = [], choices = [], timedEffects = [];
      const recordEffect=(effect,{level=1,sourceFeat='',classId='',castingClassId='',projected=false,label}={})=>{
        if(effect.equipmentRules && classId){
          const classLevel=classProgressions.find(owner=>owner.id===classId)?.level;
          effect={...effect,equipmentRules:effect.equipmentRules.map(rule=>({...rule,classLevel}))};
        }
        timedEffects.push({effect,level,sourceFeat,classId,castingClassId,projected,label});
      };
      const adjustments = build.adjustments || {};
      const proficiency = c.combat.proficiencyOverride ?? State.proficiencyBonus(c.level);
      const addFeature = (feature,parent,archetypeLevel = null,owner = null,displayParent = feature.displayParent) => {
        const required=Math.max(feature.level || 1,archetypeLevel || 1);
        if(required>(owner?.level ?? c.level))return;
        const derivedFeature={...feature,parent,...(displayParent && displayParent!==parent?{displayParent}:{})};
        if(owner){derivedFeature.classId=owner.id;derivedFeature.classLevel=owner.level;derivedFeature.classRequiredLevel=required;derivedFeature.requiredLevel=owner.levels[required-1];}
        else if(archetypeLevel!==null)derivedFeature.requiredLevel=required;
        features.push(derivedFeature);
      };
      if (race) {
        for (const key of codes) abilityBonuses[key] += numeric(race.abilityBonuses?.[key]);
        for (const choice of race.abilityChoices || []) {
          const selected = build.abilityChoices?.[choice.id] || {};
          const mode = [choice,...choice.alternatives || []][selected.mode || 0] || choice;
          let values = (selected.values || []).filter(v=>mode.options.includes(v));
          if (!mode.repeat) values = unique(values);
          values = values.slice(0,mode.count);
          for (const key of values) abilityBonuses[key] += mode.amount;
          if (values.length<mode.count) warnings.push(`${race.name}: finish ${choice.label}.`);
        }
        for (const f of race.traits || []) addFeature(f,race.name,null,null,globalThis.RuleIdentity.label(race));
      }
      const eligibleArchetypes = [];
      if(background) addFeature({...background,entryId:background.id,level:1,choices:[]},'Background');
      else if(build.backgroundId) warnings.push('The selected background is missing from this rules snapshot.');
      for(const owner of classProgressions) {
        const current=owner.cls,starting=trainingClasses.includes(owner),skills=owner.id===build.classId?build.skills:build.classSkills[owner.id] || [];
        if(starting){
          if(owner.id===cls?.id)for(const key of current.saves || [])saves[key]=true;
          const validSkills=unique(skills || []).filter(key=>owner.training.skillChoice?.options.includes(key)).slice(0,owner.training.skillChoice?.count || 0);
          for(const key of validSkills)skillRanks[key]=Math.max(1,skillRanks[key] || 0);
          if(owner.training.skillChoice && validSkills.length<owner.training.skillChoice.count)warnings.push(`${current.name}: choose ${owner.training.skillChoice.count} class skills.`);
          if(owner.training.instrument && !build.classTools?.[owner.id]?.trim())warnings.push(`${current.name}: choose one musical instrument for multiclass training.`);
        }
        for(const feature of current.features || [])addFeature(feature,current.name,null,owner,globalThis.RuleIdentity.label(current));
        const slots=(current.archetypeLevels || []).filter(level=>level<=owner.level),saved=owner.id===build.classId?build.archetypes:build.classArchetypes[owner.id] || [],seen=new Set();
        for(let index=0;index<slots.length;index++){
          const selected=archetypes.find(item=>item.id===saved[index]);
          if(!selected){warnings.push(`${current.name}: choose an archetype for class level ${slots[index]}.`);continue;}
          if(!archetypeFitsSlot(selected,current,slots[index]) || seen.has(selected.id)){warnings.push(`${selected.name} is not eligible for the ${current.name} level ${slots[index]} archetype slot.`);continue;}
          seen.add(selected.id);eligibleArchetypes.push({...selected,classId:owner.id,classLevel:owner.level,grantedAt:owner.levels[slots[index]-1]});
          for(const feature of selected.features || [])addFeature(feature,selected.name,slots[index],owner,globalThis.RuleIdentity.label(selected));
          if(selected.status)warnings.push(`${selected.name}: ${selected.status}`);
          for(const warning of selected.warnings || [])warnings.push(`${selected.name}: ${warning}`);
        }
      }
      for(const feature of featPlan.features || [])addFeature(feature,feature.parent);
      const known=[...new Map([...c.spells.filter(row=>!row.featSource || (featPlan.spells || []).some(item=>item.id===row.id)),...(featPlan.spells || [])].map(row=>[row.id,row])).values()];
      const profiles=(metadata.spellProgressions || []).filter(profile=>!featPlan.sacrificedSpells?.includes(profile.entryId) && known.some(row=>row.entryId===profile.entryId && (!row.classId || classProgressions.some(owner=>owner.id===row.classId))));
      for(const profile of profiles) {
        const slotLevels=profile.skillUnlock?Array(spellUnlocks[profile.id] || 0).fill(1):profile.levels.filter(level=>level<=c.level),group={
          id:profile.id,label:profile.label || (profile.kind==='hex'?'Hex upgrades':profile.kind==='spell'?'Spell upgrades':'Cantrip upgrades'),
          intro:profile.intro,spellEntryId:profile.entryId,count:slotLevels.length,slotLevels,
          ...(profile.skillUnlock?{skillUnlock:profile.skillUnlock}:{}),
          options:profile.options.map(option=>option.repeatLimit===null?{...option,repeatLimit:Infinity}:option)
        };
        const title=profile.label?profile.name:profile.name+' upgrades';
        addFeature({id:profile.id+':feature',name:title,level:1,spellEntryId:profile.entryId,details:profile.source,choices:profile.options.length?[group]:[]},profile.kind==='spell'?'Spell':'Cantrip');
      }
      const activeFeatures = new Set(features.map(feature=>feature.id));
      const featOptions = catalogOptions('feats').map(option=>({...option,repeatLimit:globalThis.CharacterFeats?.repeatLimit(option) || 1}));
      const ancestryBonuses = {...abilityBonuses};
      const definitions = [];
      const asiAlternatives = features.flatMap(feature=>(feature.choices || []).filter(group=>group.asiAlternative).map(group=>({feature,group})));
      const bonusAlternatives = features.flatMap(feature=>(feature.choices || []).filter(group=>classProgressions.some(owner=>owner.id===feature.classId && group.bonusAlternative===owner.cls.name)).map(group=>({feature,group})));
      const appliesAt = (alternative, feature) => feature.classId && alternative.feature.classId===feature.classId &&
        (alternative.feature.classRequiredLevel ?? alternative.feature.level)<=(feature.classRequiredLevel ?? feature.level);
      for (const feature of [...features]) {
        const parent = feature.parent;
        const isAsi = /ability.score.improvement/i.test(feature.name);
        let groups=[...(feature.choices || [])];
        if(feature.grantsFeat) groups.push({id:feature.id+':granted-feat',label:'Bonus feat',kind:'feat',count:feature.grantsFeat,options:featOptions});
        for(const group of [...groups]) for(const option of group.options) if(option.grantsFeat)groups.push({id:group.id+':feat:'+option.id,label:'Bonus feat',kind:'feat',count:option.grantsFeat,options:option.featRestriction==='no-ability-increase'?featOptions.filter(entry=>!globalThis.CharacterFeats?.grantsAbility(entry)):featOptions,requiresChoice:{groupId:group.id,optionId:option.id},...(group.pairedSet?{requiresPairedSet:group.pairedSet}:{})});
        if(isAsi && !groups.some(group=>group.label==='Ability score improvement')) {
          const names=globalThis.RulesConfig.abilityNames;
          const options=codes.map(key=>({id:feature.id+':'+key,name:'+2 '+names[key],details:'Increase the base score through this feature.',effects:{abilities:{[key]:2}}}));
          for(let i=0;i<codes.length;i++)for(let j=i+1;j<codes.length;j++)options.push({id:feature.id+':'+codes[i]+':'+codes[j],name:'+1 '+names[codes[i]]+' / +1 '+names[codes[j]],details:'Increase two different scores.',effects:{abilities:{[codes[i]]:1,[codes[j]]:1}}});
          options.push({id:feature.id+':feat',name:'Take a feat',details:'Choose a feat from the list below. Read its requirements and rules before saving.'});
          for(const alternative of asiAlternatives.filter(item=>appliesAt(item,feature))) {
            options.push({id:feature.id+':instead:'+alternative.group.id,name:`Take ${alternative.group.asiAlternative} ${alternative.feature.name} upgrades`,details:alternative.feature.details,
              choiceGrants:[{groupId:alternative.group.id,count:alternative.group.asiAlternative}]});
          }
          groups=[{id:feature.id+':asi',label:'Ability score improvement',count:1,options},...groups];
        }
        const optionalSets = new Map(groups.filter(group=>group.optionalSet).map(group=>[group.optionalSet,group.optionalGate]));
        if(isAsi) groups=groups.map(group=>{
          if(group.label==='Ability score improvement' || group.kind==='feat' || group.pairedSet) return group;
          const alternatives=bonusAlternatives.filter(item=>appliesAt(item,feature));
          return {...group,options:[...group.options,...alternatives.map(item=>({id:group.id+':instead:'+item.group.id,name:'Take an extra '+item.feature.name+' upgrade',details:item.feature.details,choiceGrants:[{groupId:item.group.id,count:1}]}))]};
        });
        for(const [set, {label, option, details}] of optionalSets) {
          const gate={groupId:set+':optional',optionId:set+':accept'};
          groups=groups.map(group=>group.optionalSet===set ? {...group,requiresChoice:gate} : group);
          groups.unshift({id:gate.groupId,label,count:1,optional:true,
            options:[{id:gate.optionId,name:option,details}]});
        }
        if(groups.some(group=>group.id===feature.id+':asi')) groups.push({id:feature.id+':feat-choice',label:'Feat',kind:'feat',count:1,options:featOptions,
          requiresChoice:{groupId:feature.id+':asi',optionId:feature.id+':feat'}});
        const singleList=groups.filter(group=>group.kind!=='feat').length===1;
        for (const sourceGroup of groups) {
          definitions.push({...sourceGroup,...choicePresentation(sourceGroup,feature,singleList),parent,...(feature.displayParent?{displayParent:feature.displayParent}:{}),featureId:feature.id,featureName:feature.name,featureDisplayName:feature.displayName || feature.name,classId:feature.classId,classLevel:feature.classLevel,classRequiredLevel:feature.classRequiredLevel,level:feature.requiredLevel ?? feature.level,...(feature.grantedBy?{grantedBy:feature.grantedBy}:{}),...(feature.spellEntryId?{spellEntryId:feature.spellEntryId}:{})});
        }
      }
      // Borrowed selections retain the native group's identity and mechanics,
      // without granting the rest of that class or ancestry's feature package.
      const coreGrants=(featPlan.grants || []).filter(grant=>grant.coreGroup);
      if(coreGrants.length){
        const nativeGroups=new Map();
        for(const [kind,owners] of [['class',classes],['archetype',archetypes],['race',races]]) {
          for(const owner of owners)for(const feature of owner.features || owner.traits || []) {
            const singleList=(feature.choices || []).filter(group=>group.kind!=='feat').length===1;
            for(const group of feature.choices || [])nativeGroups.set(group.id,{
              ...group,...choicePresentation(group,feature,singleList),parent:owner.name,
              featureId:feature.id,featureName:feature.name,featureDisplayName:feature.displayName || feature.name,
              ownerId:owner.id,ownerKind:kind,level:feature.level || 1,details:feature.details});
          }
        }
        const borrowGroup=(definition,id,level)=>{
          const existing=definitions.find(group=>group.id===id);if(existing){if(existing.borrowed)existing.level=Math.min(existing.level,level);return;}
          const {countByLevel,additionalGrants,automatic,grantsFeat,...borrowed}=definition;
          const native=nativeGroups.get(id),displayLabel=borrowed.displayLabel || native?.displayLabel;
          definitions.push({...borrowed,label:borrowed.label ?? native?.label ?? '',...(displayLabel?{displayLabel}:{}),...(native?.featureDisplayName?{featureDisplayName:native.featureDisplayName}:{}),id,count:0,optional:true,borrowed:true,level});
          // Native upgrade nodes can grant another specific list. Only that
          // reachable list is seeded, and its own ordinary allowance stays zero.
          for(const option of definition.options || [])for(const grant of option.choiceGrants || []){
            const target=nativeGroups.get(grant.groupId);if(target)borrowGroup(target,grant.groupId,level);
          }
        };
        for(const grant of coreGrants)borrowGroup(grant.coreGroup,grant.groupId,(featPlan.effects || []).find(item=>item.sourceFeat===grant.source)?.level || 1);
      }
      let resolved = new Map(), grantOrigins = new Map(), signature = '';
      // Choices may grant slots in an earlier feature. Resolve the dependencies
      // before applying effects, so an inactive branch never grants extra slots.
      for(let pass=0;pass<=definitions.length;pass++) {
        const next=new Map();
        for(const sourceGroup of definitions) {
          const requirement=sourceGroup.requiresChoice;
          if(requirement && (resolved.get(requirement.groupId)?.selected.filter(id=>id===requirement.optionId).length || 0)<=(requirement.occurrence || 0)) continue;
          if(requirement?.onlyChoice && resolved.get(requirement.groupId)?.selected.some(id=>id!==requirement.optionId))continue;
          if(sourceGroup.requiresPairedSet && !pairComplete(resolved,sourceGroup.requiresPairedSet))continue;
          const inherited = grantOrigins.get(sourceGroup.id) || [];
          const nativeCount = (sourceGroup.countByLevel?.filter(row=>row.level<=(sourceGroup.classLevel ?? c.level)).at(-1)?.count ?? sourceGroup.count)
            + (sourceGroup.additionalGrants || []).filter(grant=>grant.requiresChoice?(resolved.get(grant.requiresChoice.groupId)?.selected.filter(id=>id===grant.requiresChoice.optionId).length || 0)>(grant.requiresChoice.occurrence || 0):activeFeatures.has(grant.featureId)).reduce((total,grant)=>total+(grant.countByLevel?.filter(row=>row.level<=(sourceGroup.classLevel ?? c.level)).at(-1)?.count ?? grant.count),0);
          const baseCount = nativeCount + inherited.length;
          const extra=(featPlan.grants || []).filter(grant=>grant.groupId===sourceGroup.id),limits=extra.flatMap(grant=>Array.from({length:grant.count},()=>grant));
          const gated=sourceGroup.requiresChoice && resolved.get(sourceGroup.requiresChoice.groupId),gateIndex=gated?.selectedSlots.indexOf(sourceGroup.requiresChoice.optionId),gateSource=gateIndex>=gated?.baseCount?gated.bonusSlots[gateIndex-gated.baseCount]?.source:'',gateLevel=(featPlan.effects || []).find(item=>item.sourceFeat===gateSource)?.level || 1;
          const automatic=sourceGroup.automatic?sourceGroup.options.filter(option=>!option.requiresChoice || resolved.get(option.requiresChoice.groupId)?.selected.includes(option.requiresChoice.optionId)).map(option=>option.id):null;
          const count=automatic?.length ?? Math.min(sourceGroup.maxCount ?? Infinity,baseCount+limits.length),group={...sourceGroup,level:Math.max(sourceGroup.level || 1,gateLevel),count,bonusSlots:limits,baseCount,options:sourceGroup.options.map(option=>({...option,repeatLimit:option.repeatLimitByLevel?.filter(row=>row.level<=(sourceGroup.classLevel ?? c.level)).at(-1)?.count ?? option.repeatLimit}))};
          const originAt=(index,id,storage)=>{
            if(index<nativeCount)return {level:group.slotLevels?.[index] ?? group.level,source:''};
            if(index<baseCount){const {origin}=inherited[index-nativeCount];return {...origin,level:Math.max(group.borrowed?1:group.level,origin.level)};}
            const limit=limits[index-baseCount],source=limit?.source || '',level=(featPlan.effects || []).find(item=>item.sourceFeat===source)?.level || 1;
            return {level:limit?.coreGroup?level:Math.max(group.level,level),source,...(limit?.autoSelect===id&&storage<0?{owner:[source,limit.choiceKey || '',limit.choiceSlot ?? 0]}:{})};
          };
          // Key route picks by the current granting selection so another grant
          // cannot use them when their own source closes.
          const keyedSpells=group.spellEntryId && limits.every(limit=>!limit.allowed && !limit.autoSelect);
          const keyedRoutes=!automatic && !group.spellEntryId && (inherited.length || build.choices[group.id+'-sources']?.some(Boolean));
          const occurrences=new Map();
          const keyedSlots=keyedSpells || keyedRoutes ? Array.from({length:count},(_,index)=>{
            const origin=originAt(index), limit=limits[index-baseCount];
            let owner;
            if(index<nativeCount)owner=keyedSpells?'level:'+origin.level:'native:'+index;
            else if(index<baseCount)owner='route:'+inherited[index-nativeCount].key;
            else owner='grant:'+(limit.slotOwner || (keyedSpells ? origin.source : JSON.stringify([origin.source,limit.choiceKey,limit.choiceSlot])));
            const occurrence=occurrences.get(owner) || 0;
            occurrences.set(owner,occurrence+1);
            return {origin,key:owner+':'+occurrence};
          }) : null;
          if(keyedSpells)keyedSlots.sort((a,b)=>a.origin.level-b.origin.level);
          const slotSources=keyedSlots?.map(slot=>slot.key);
          const storageSlots=slotSources && State.choiceStorage(build.choices || {},slotSources,group.id);
          const saved=automatic || build.choices?.[group.id] || [];
          const stored=storageSlots?storageSlots.map(index=>saved[index] || ''):saved.slice(0,count);
          if(keyedSpells){
            next.set(group.id,{...orderedSpellChoices(group,build.choices,stored,slotSources,storageSlots),slotOrigins:keyedSlots.map(slot=>slot.origin)});
            continue;
          }
          const counts=new Map();
          let selectedSlots = stored.map((id,index)=>{
            const option=group.options.find(item=>item.id===id), used=counts.get(id) || 0;
            if(!option || used>=(option.repeatLimit || 1)) return '';
            if(option.requiresChoice && !resolved.get(option.requiresChoice.groupId)?.selected.includes(option.requiresChoice.optionId))return '';
            counts.set(id,used+1);return id;
          });
          const misplaced=[];
          selectedSlots=selectedSlots.map((id,index)=>{if(id && index>=baseCount && limits[index-baseCount]?.allowed && !limits[index-baseCount].allowed.includes(id)){misplaced.push(id);return '';}return id;});
          const reserved=new Set();
          for(const [index,limit] of limits.entries())if(limit.autoSelect && baseCount+index<count){
            const slot=baseCount+index,option=group.options.find(option=>option.id===limit.autoSelect);if(!option)continue;
            while(selectedSlots.length<=slot)selectedSlots.push('');
            if(selectedSlots[slot]===option.id){reserved.add(slot);continue;}
            const used=selectedSlots.filter(id=>id===option.id).length;
            if(used>=(option.repeatLimit || 1)){
              const existing=selectedSlots.findIndex((id,index)=>id===option.id && !reserved.has(index));if(existing<0)continue;
              selectedSlots[existing]='';
            }
            if(selectedSlots[slot])misplaced.push(selectedSlots[slot]);
            selectedSlots[slot]=option.id;reserved.add(slot);
          }
          for(const id of misplaced){const option=group.options.find(option=>option.id===id);if(selectedSlots.filter(value=>value===id).length>=(option.repeatLimit || 1))continue;const placed=placeChoice({...group,selectedSlots,slotSources},id);if(placed)selectedSlots=placed;}
          // A tree can be chosen in either slot order, but every selected node
          // must retain its entire prerequisite chain. Imported saves use this
          // same validation, without deleting choices which are now inactive.
          let previous;
          do {
            previous=selectedSlots.join('\n');
            selectedSlots=selectedSlots.map(id=>id && (group.options.find(option=>option.id===id).requires || []).every(required=>selectedSlots.includes(required)) ? id : '');
          } while(previous!==selectedSlots.join('\n'));
          // A removed grant can shift a surviving bonus slot. Recover its saved
          // legal pick from the tail without reviving ordinary level-only picks.
          const hasBonusGap=()=>Array.from({length:Math.max(0,count-baseCount)},(_,index)=>baseCount+index).some(index=>!selectedSlots[index]);
          let restored;
          do {
            restored=false;if(storageSlots || !limits.length || !hasBonusGap())break;
            for(const id of saved.slice(count)){
              const option=group.options.find(option=>option.id===id),used=selectedSlots.filter(value=>value===id).length;
              if(!option || used>=Math.min(option.repeatLimit || 1,saved.filter(value=>value===id).length) || !(option.requires || []).every(id=>selectedSlots.includes(id)) || option.requiresChoice && !resolved.get(option.requiresChoice.groupId)?.selected.includes(option.requiresChoice.optionId))continue;
              const placed=placeChoice({...group,selectedSlots},id);if(placed){selectedSlots=placed;restored=true;}if(!hasBonusGap())break;
            }
          } while(restored);
          const selected = selectedSlots.filter(Boolean);
          const sourceSlots=selectedSlots.map((id,index)=>id && storageSlots && saved[storageSlots[index]]===id ? storageSlots[index] : -1);
          const usedStorage=new Set(sourceSlots), origins=new Map();
          for(const index of storageSlots || saved.keys()){
            const id=saved[index];
            if(!id || usedStorage.has(index))continue;
            const indices=origins.get(id) || [];
            indices.push(index);origins.set(id,indices);
          }
          for(const [index,id] of selectedSlots.entries()){
            if(!id || sourceSlots[index]>=0 || storageSlots && limits[index-baseCount]?.autoSelect===id)continue;
            sourceSlots[index]=origins.get(id)?.shift() ?? -1;
          }
          const slotOrigins=selectedSlots.map((id,index)=>originAt(index,id,sourceSlots[index]));
          const options=group.options.map(option=>({...option,unavailableReason:[...(option.requires || []).filter(id=>!selected.includes(id)).map(id=>'Requires '+(group.options.find(item=>item.id===id)?.name || 'an earlier choice')),...(option.requiresChoice && !resolved.get(option.requiresChoice.groupId)?.selected.includes(option.requiresChoice.optionId)?['Requires '+(definitions.find(group=>group.id===option.requiresChoice.groupId)?.options.find(item=>item.id===option.requiresChoice.optionId)?.name || 'an earlier choice')]:[]),...(!group.automatic && limits.some(limit=>limit.allowed) && selected.length<count && !placeChoice({...group,selectedSlots,slotSources},option.id)?['This extra selection must be an upgrade from its chosen list.']:[])].join('; ')}));
          next.set(group.id,{...group,options,selected,selectedSlots,sourceSlots,slotOrigins,
            ...(storageSlots?{slotSources,storageSlots}:{}),
            invalid:stored.some((id,index)=>id && !sourceSlots.includes(storageSlots?.[index] ?? index))});
        }
        const nextSignature=JSON.stringify([...next].map(([id,group])=>[id,group.count,group.selectedSlots,group.slotOrigins,group.slotSources]));
        resolved=next;
        if(nextSignature===signature) break;
        signature=nextSignature;
        grantOrigins=new Map();
        for(const group of resolved.values()) {
          if(group.pairedSet && !pairComplete(resolved,group.pairedSet))continue;
          for(const [slot,id] of group.selectedSlots.entries()) {
            if(!id)continue;
            for(const grant of group.options.find(option=>option.id===id).choiceGrants || []){
              const count=grant.countByLevel?.filter(row=>row.level<=(group.classLevel ?? c.level)).at(-1)?.count ?? grant.count;
              const {level, source}=group.slotOrigins[slot];
              const limit=group.bonusSlots[slot-group.baseCount];
              const coordinate=limit?.autoSelect===id
                ? JSON.stringify([limit.source, limit.choiceKey || '', limit.choiceSlot ?? 0])
                : group.slotSources?.[slot] ?? (group.automatic ? 0 : group.sourceSlots[slot]);
              const key=JSON.stringify([group.id,id])+':'+coordinate;
              const origin={level,source};
              grantOrigins.set(grant.groupId,[...grantOrigins.get(grant.groupId) || [],...Array.from({length:count},()=>({origin,key}))]);
            }
          }
        }
      }
      for(const group of resolved.values())if(group.pairedSet)group.pairComplete=pairComplete(resolved,group.pairedSet);
      for(const group of resolved.values()) {
          choices.push(group);
          if (!group.optional && group.selected.length<group.count) warnings.push(`${group.parent}: choose ${group.count} for ${groupLabel(group)}.`);
          if(group.invalid) warnings.push(`${group.parent}: review unavailable or repeated selections for ${groupLabel(group)}.`);
          if(group.pairComplete===false) continue;
          for (const [slot,id] of group.selectedSlots.entries()) {
            if(!id)continue;const {source='',level=group.level || 1}=group.slotOrigins?.[slot] || {};
            const option = group.options.find(o=>o.id===id);
            if(group.kind!=='feat' && option.effects && !automated(option)){
              recordEffect(option.effects,{level,sourceFeat:source,classId:group.classId,label:group.parent+': '+option.name});
            }
          }
      }
      const sourcesById=new Map((featPlan.sources || []).map(source=>[source.id,source]));
      for(const item of featPlan.effects || []){
        const source=sourcesById.get(item.sourceFeat),owner=source?.displayParent || source?.owner;
        const name=source?.displayName || item.sourceName;
        recordEffect(item.effect,{...item,projected:true,label:owner?owner+': '+name:name});
      }
      const combined = {abilities:{},skillBonuses:{},saveBonuses:{},skills:{},saves:{},reductions:{},abilitySkillBonuses:{},resistances:[],immunities:[],languages:[]};
      for (const {effect} of timedEffects) {
        for (const [key,value] of Object.entries(effect || {})) {
          if (key==='notes') continue;
          if (['removeResistances','removeImmunities'].includes(key)) continue;
          if (Array.isArray(value)) combined[key]=unique([...(combined[key] || []),...value]);
          else if (value && typeof value==='object') {
            combined[key] ||= {};
            for (const [stat,amount] of Object.entries(value)) {
              if (key==='skills') combined[key][stat]=Math.max(combined[key][stat] || 0,amount);
              else if (key==='saves') combined[key][stat]=combined[key][stat] || amount;
              else combined[key][stat]=numeric(combined[key][stat])+numeric(amount);
            }
          } else if (typeof value==='number') combined[key]=key==='restDiceMinimum'?Math.max(numeric(combined[key]),value):numeric(combined[key])+value;
          else if (typeof value==='boolean') combined[key]=!!combined[key] || value;
        }
      }
      for (const {effect} of timedEffects) {
        for (const type of effect.removeResistances || []) combined.resistances=combined.resistances.filter(x=>x!==type);
        for (const type of effect.removeImmunities || []) combined.immunities=combined.immunities.filter(x=>x!==type);
      }
      for (const key of codes) { abilityBonuses[key]+=numeric(combined.abilities[key]);abilities[key]+=abilityBonuses[key];saves[key] ||= !!combined.saves[key]; }
      for(const grant of combined.cappedAbilities || []) {
        const amount=Math.max(0,Math.min(grant.amount,grant.maximum-abilities[grant.ability]));
        abilities[grant.ability]+=amount;abilityBonuses[grant.ability]+=amount;
      }
      for (const [key,rank] of Object.entries(combined.skills)) skillRanks[key]=Math.max(rank,skillRanks[key] || 0);
      // Ancestry skill choices are independent of class skills and manual training.
      // Mixed training alternatives are source-owned choices, not an extra skill.
      const raceSkillTexts=(race?.proficiencies || []).filter(text=>!/\bskills?\s*,\s*tools?\s*,?\s*or\s+weapon groups?\b/i.test(text));
      const raceSkillText=raceSkillTexts.join(' ');
      const countMatch=raceSkillText.match(/(\d+|one|two|three)\s+skills?\b/i) || raceSkillText.match(/\b(\d+)\s+of\s+(?:athletics|survival|intimidation|religion|deception)/i);
      const raceSkillCount=countMatch ? ({one:1,two:2,three:3}[countMatch[1].toLowerCase()] || Number(countMatch[1])) : 0;
      const skillText=raceSkillTexts.find(t=>/\bskills?\b/i.test(t) || /\b\d+\s+of\s+(?:athletics|survival)/i.test(t)) || '';
      const raceSkillOptions=/\bfrom\b|^\d+\s+of\b/i.test(skillText)?Object.keys(skillAbilities).filter(k=>skillText.toLowerCase().replace('handle-animal','animal handling').includes(k.toLowerCase())):Object.keys(skillAbilities);
      const raceSkillRank=/\bexpertise\b/i.test(skillText)?2:1;
      for (const skill of unique(build.raceSkills || []).filter(k=>raceSkillOptions.includes(k)).slice(0,raceSkillCount)) skillRanks[skill]=Math.max(raceSkillRank,skillRanks[skill] || 0);
      for(const skill of featPlan.removedSkills || [])skillRanks[skill]=0;
      const startingProficienciesAt=at=>{
        const result={...c.proficiencies};
        for(const key of ['armor','weapons','tools']){
          const racial=(race?.proficiencies || []).filter(text=>key==='armor'?/\barmor|\barmour|\bshield/i.test(text):key==='weapons'?/\bweapons?\b/i.test(text):/\btools?\b|\binstrument/i.test(text));
          result[key]=[...trainingClasses.filter(owner=>owner.levels[0]<=at).map(owner=>owner.training.proficiencies?.[key]),...racial,c.proficiencies[key]].filter(Boolean).join('; ');
        }
        result.languages=[c.proficiencies.languages,...combined.languages].filter(Boolean).join('; ');return result;
      };
      const proficiencies=startingProficienciesAt(c.level);
      const baseProficiencies={...proficiencies};
      for(const [key,values] of Object.entries(featPlan.proficiencies || {}))if(values.length)proficiencies[key]=[proficiencies[key],...values].filter(Boolean).join('; ');
      const weaponGroups=unique([...(build.weaponGroups || []),...(featPlan.weaponGroups || [])]);
      let gear = {armorClass:c.combat.armorClass,speedPenalty:0,armorBlock:0,shieldBlock:0,protection:0,blockCheckAbility:'dex',blockProficient:false,attacks:[],reductions:{},resistances:[],warnings:[]};
      if (enabled) gear=globalThis.CharacterEquipment.derive(c,catalog,{abilities,proficiency,proficiencies,weaponGroups,raceSize:race?.size || 'medium',speed:race?.speed ?? c.combat.speed,offHandAbilityDamage:!!combined.offHandAbilityDamage,effects:combined});
      const armorClass=enabled ? gear.armorClass+numeric(combined.ac)+numeric(adjustments.ac) : c.combat.armorClass;
      const speed=enabled ? Math.max(0,(race?.speed ?? c.combat.speed)+numeric(combined.speed)+numeric(adjustments.speed)+numeric(gear.speedBonus)-gear.speedPenalty) : c.combat.speed;
      const blockMaximum=enabled ? Math.max(0,mod(abilities.dex)+numeric(combined.dexBlock))+numeric(combined.block)+numeric(combined.combatBlock)+numeric(gear.combatBlockBonus)+gear.armorBlock+gear.shieldBlock+numeric(adjustments.block) : c.resources.block.max;
      const blockCheck=mod(abilities[gear.blockCheckAbility])+(gear.blockProficient?proficiency:0)+gear.protection+numeric(gear.blockCheckBonus)+numeric(combined.blockCheck)+numeric(adjustments.blockCheck);
      const health = build.health || {};
      let hpBase=health.baseHP ?? c.resources.hp.max, hpExplanation='Manual base HP';
      if (enabled && cls && health.hpMode!=='manual') {
        const history=State.classHistory(c).map(id=>classes.find(owner=>owner.id===id) || cls),firstSides=Number(history[0]?.hitDie?.match(/d(\d+)/i)?.[1]);
        if(firstSides){
          hpBase=Math.max(1,firstSides+mod(abilities.con)+numeric(combined.hpPerLevel));
          for(let index=1;index<history.length;index++){
            const sides=Number(history[index].hitDie?.match(/d(\d+)/i)?.[1]) || firstSides,saved=health.rolls?.[index-1],valid=saved>=1 && saved<=sides;
            if(health.hpMode==='rolled' && !valid)warnings.push(`Record the level ${index+1} HP roll (${history[index].name} ${history[index].hitDie}); its fixed average is shown until then.`);
            hpBase+=Math.max(1,(health.hpMode==='rolled' && valid?saved:sides/2+1)+mod(abilities.con)+numeric(combined.hpPerLevel));
          }
          hpExplanation=classProgressions.length>1?`${cls.hitDie} maximum at level 1; each later level uses that class’s hit die, ${health.hpMode==='rolled'?'recorded rolls':'fixed average'} + CON`:`${cls.hitDie} maximum at level 1; ${health.hpMode==='rolled'?'recorded rolls':'fixed average'} + CON at later levels`;
        }
      } else if (enabled && health.progression) {
        hpBase=health.firstLevelHP+health.perLevelHP*(c.level-1)+(health.conPerLevel?mod(abilities.con)*c.level:0);
        hpExplanation='Configured HP progression';
      }
      const hpMaximum=enabled ? Math.max(1,hpBase+numeric(combined.hpFlat)+(cls && health.hpMode!=='manual'?0:numeric(combined.hpPerLevel)*c.level)) : c.resources.hp.max;
      const {maximum:restMaximum,breakdown:restBreakdown,pools:restPools}=globalThis.CharacterEffects.restDice(c,classProgressions,timedEffects,numeric(combined.restDiceMinimum));
      const attacks=gear.attacks.map(a=>({...a,bonus:a.bonus+numeric(combined.weaponAttack),damage:a.damage+(numeric(combined.damage)+numeric(combined.weaponDamage)?` ${numeric(combined.damage)+numeric(combined.weaponDamage)>=0?'+':'−'} ${Math.abs(numeric(combined.damage)+numeric(combined.weaponDamage))}`:'')}));
      for(const attack of attacks){
        const row=c.inventory.find(row=>row.id===attack.inventoryId);if(!row?.entryId)continue;
        let ref;try{ref=JSON.parse(row.entryId);}catch{continue;}
        const section=catalog.find(section=>section.key===ref[0]),entry=section?.entries?.find(entry=>globalThis.RuleIdentity.entryId(section.key,entry)===row.entryId);if(!entry)continue;
        const profile=globalThis.MagicItems?.equipment({...entry,section:section.key},catalog,row) || entry;
        const base=section.key==='magic-items'?catalog.find(section=>section.key==='items')?.entries.find(item=>item.name.toLowerCase()===String(entry.details?.base_item || '').toLowerCase()):null;
        const group=String(profile.details?.group || base?.details?.group || profile.group || '').toLowerCase();
        const modifier=key=>Object.entries(combined[key] || {}).filter(([selected])=>selected.toLowerCase()===group).reduce((sum,[,amount])=>sum+numeric(amount),0);
        const bonus=modifier('weaponGroupAttack'),damage=modifier('weaponGroupDamage');
        attack.bonus+=bonus;if(damage)attack.damage+=(damage>0?' + ':' - ')+Math.abs(damage);
        const changes=[bonus?(bonus>0?'+':'')+bonus+' attack':'',damage?(damage>0?'+':'')+damage+' damage':''].filter(Boolean);
        if(changes.length)attack.notes=[attack.notes,'Weapon group bonuses: '+changes.join(', ')+'.'].filter(Boolean).join(' ');
      }

      const skillBonuses={...c.training.skillBonuses},saveBonuses={...c.training.saveBonuses};
      for(const skill of Object.keys(skillAbilities)) skillBonuses[skill]=numeric(skillBonuses[skill])+numeric(combined.skillBonuses[skill])+numeric(combined.abilitySkillBonuses[skillAbilities[skill]])+(!skillRanks[skill]?numeric(combined.untrainedSkillBonus):0);
      for(const key of codes) saveBonuses[key]=numeric(saveBonuses[key])+numeric(combined.saveBonuses[key])+numeric(gear.saveBonuses?.[key]);
      const castingAbility=c.combat.spellAbility || cls?.castingAbilities?.[0] || '';
      const reductions={...gear.reductions};for(const [key,value] of Object.entries(combined.reductions)) reductions[key]=Math.max(reductions[key] || 0,value);
      warnings.push(...gear.warnings,...race?.warnings || [],...cls?.warnings || []);
      const castings=classProgressions.filter(owner=>owner.cls.casting).map(owner=>{
        const scoped={...combined,slots:{},knownSpells:0,occultSlots:0,fullSlots:0,eachSlotLevel:0,metamagicMaximum:0};
        for(const item of timedEffects)if((item.castingClassId?item.castingClassId===owner.id:!item.classId || item.classId===owner.id) && (!item.effect?.castingTradition || item.effect.castingTradition===owner.cls.casting.tradition)){
          for(const key of ['knownSpells','occultSlots','fullSlots','eachSlotLevel','metamagicMaximum'])scoped[key]+=numeric(item.effect?.[key]);
          for(const [level,amount] of Object.entries(item.effect?.slots || {}))scoped.slots[level]=numeric(scoped.slots[level])+numeric(amount);
        }
        return globalThis.CharacterCasting.derive(c,owner.cls,{abilities,effects:scoped,choices,features,proficiency,restMaximum,classLevel:owner.level});
      });
      const casting=castings.find(item=>item.classId===build.casting?.classId) || castings.find(item=>item.classId===cls?.id) || castings[0] || globalThis.CharacterCasting?.derive(c,enabled?cls:null,{abilities,effects:combined,choices,features,proficiency,restMaximum});
      if (casting) warnings.push(...casting.warnings);
      if(c.level>globalThis.RulesConfig.defaultMaximum && enabled) warnings.push('Progression ends at level '+globalThis.RulesConfig.defaultMaximum+'.');
      const result={enabled,race,cls,classProgressions,trainingClasses,background,eligibleArchetypes,abilities,abilityBonuses,saves,skillRanks,skillBonuses,saveBonuses,proficiencies,proficiency,armorClass,speed,blockMaximum,blockCheck,combatFloor:gear.armorBlock+gear.shieldBlock+numeric(combined.combatBlock)+numeric(gear.combatBlockBonus),hpMaximum,hpExplanation,restMaximum,restPools,restBreakdown,deathSaveBonus:numeric(combined.deathSaveBonus),deathSaveSlots:Math.max(1,3+numeric(combined.deathSaveSlots)),castingAbility,castingAbilityOverride:c.combat.spellAbility,casting,castings,initiative:mod(abilities.dex)+c.combat.initiativeBonus+numeric(combined.initiative),features,choices,attacks,raceSkillCount,raceSkillOptions,reductions,resistances:unique([...gear.resistances,...combined.resistances]),immunities:combined.immunities,warnings:unique(warnings),gear,effects:combined};
      result.baseProficiencies=baseProficiencies;result.weaponGroups=weaponGroups;result.featPlan=featPlan;
      const trainingSkillsAt=at=>{
        const skills={...c.training.skills};
        for(const owner of trainingClasses.filter(owner=>owner.levels[0]<=at))for(const skill of (owner.id===build.classId?build.skills:build.classSkills[owner.id] || []).filter(skill=>owner.training.skillChoice?.options.includes(skill)).slice(0,owner.training.skillChoice?.count || 0))skills[skill]=Math.max(skills[skill] || 0,1);
        for(const skill of (build.raceSkills || []).filter(skill=>raceSkillOptions.includes(skill)).slice(0,raceSkillCount))skills[skill]=Math.max(skills[skill] || 0,raceSkillRank);
        return skills;
      };
      const trainingSkills=trainingSkillsAt(c.level),trainingLevels=unique([1,...trainingClasses.map(owner=>owner.levels[0])]).sort((a,b)=>a-b).map(level=>({level,skills:trainingSkillsAt(level),proficiencies:startingProficienciesAt(level)}));
      result.trainingBase={skills:trainingSkills,effects:timedEffects,levels:trainingLevels,abilities:Object.fromEntries(codes.map(code=>[code,c.abilities[code]+ancestryBonuses[code]])),currentClassProficiencies:Object.fromEntries(['armor','weapons','tools','languages'].map(key=>[key,trainingClasses.map(owner=>owner.training.proficiencies?.[key]).filter(Boolean)]))};
      const taken=new Map();
      const featGroups=choices.filter(group=>group.kind==='feat').sort((a,b)=>a.level-b.level),groupOrder=new Map(featGroups.map((group,index)=>[group.id,index])),sourceById=new Map((featPlan.sources || []).map(source=>[source.id,source]));
      const acquisitionOwner=source=>{let owner=sourceById.get(source);const seen=new Set();while(owner?.grantedBy&&sourceById.has(owner.grantedBy)&&!seen.has(owner.id)){seen.add(owner.id);owner=sourceById.get(owner.grantedBy);}return owner;};
      const beforeGroup=(level,source,group)=>{
        if(level>group.level || source?.startsWith(group.id+':'))return false;
        const owner=acquisitionOwner(source);
        if(owner?.id.startsWith(group.id+':'))return false;
        return level<group.level || !owner || owner.parent!=='Feat' || (groupOrder.get(owner.groupId) ?? -1)<groupOrder.get(group.id);
      };
      for(const group of featGroups) {
        const scores=Object.fromEntries(codes.map(code=>[code,c.abilities[code]+ancestryBonuses[code]]));
        for(const {effect,level,sourceFeat} of timedEffects) if(beforeGroup(level,sourceFeat,group)) {
          for(const code of codes)scores[code]+=numeric(effect?.abilities?.[code]);
          for(const grant of effect?.cappedAbilities || [])scores[grant.ability]+=Math.max(0,Math.min(grant.amount,grant.maximum-scores[grant.ability]));
        }
        const scopedSkills=trainingSkillsAt(group.level),scopedProficiencies=startingProficienciesAt(group.level),scopedGroups=[...(build.weaponGroups || [])];
        for(const item of timedEffects)if(beforeGroup(item.level,item.sourceFeat,group))for(const [skill,rank] of Object.entries(item.effect.skills || {}))scopedSkills[skill]=Math.max(scopedSkills[skill] || 0,rank);
        for(const item of (featPlan.training || []).filter(item=>beforeGroup(item.level,item.source,group))){for(const [key,values] of Object.entries(item.acquisitionProficiencies || item.proficiencies))if(values.length)scopedProficiencies[key]=[scopedProficiencies[key],...values].filter(Boolean).join('; ');scopedGroups.push(...item.weaponGroups);for(const skill of item.removedSkills)scopedSkills[skill]=0;}
        const trainingContext={...result,abilities:scores,proficiencies:scopedProficiencies};
        const availableSource=(level,source)=>beforeGroup(level,source,group) || features.some(feature=>feature.parent==='Feat' && feature.id===(acquisitionOwner(source)?.id || source));
        const makeFacts=()=>globalThis.CharacterPrerequisites?.context(c,{...result,skillRanks:scopedSkills,proficiencies:scopedProficiencies,weaponGroups:scopedGroups},catalog,Math.min(c.level,group.level),scores,metadata,availableSource);
        let facts=makeFacts();
        const candidates=group.options,evaluate=option=>{
          const tier=globalThis.CharacterFeats?.tierRequirements(option,taken.get(option.id) || 0,trainingContext),entry=tier?{...option,details:{...option.details,requirements:[...globalThis.CharacterPrerequisites.requirements(option),tier]}}:option;
          const eligibility=facts?globalThis.CharacterPrerequisites.evaluate(entry,facts):{eligible:false,requirements:[],unmet:['Prerequisite rules are unavailable.'],unresolved:[]};
          return {...option,eligibility};
        };
        group.unavailableSelected=[];
        for(const [slot,id] of group.selectedSlots.entries()) {
          if(!id)continue;
          const candidate=candidates.find(option=>option.id===id),option=candidate&&evaluate(candidate);
          if(!option?.eligibility.eligible || (taken.get(id) || 0)>=(option.repeatLimit || 1)){
            group.selectedSlots[slot]='';if(option){group.unavailableSelected.push(option);result.warnings.push(`${option.name}: prerequisites are not met; choose another feat.`);}continue;
          }
          taken.set(id,(taken.get(id) || 0)+1);
          const sourceSlot=group.sourceSlots?.[slot] ?? slot,sourceId=group.id+':'+id+((option.repeatLimit || 1)>1 && sourceSlot>0?':slot:'+sourceSlot:'');
          features.push({id:sourceId,entryId:id,name:option.name,...(option.displayName?{displayName:option.displayName}:{}),level:group.level,parent:'Feat',groupId:group.id,slot:sourceSlot,occurrence:group.selectedSlots.slice(0,slot).filter(value=>value===id).length,classId:group.classId,classLevel:group.classLevel,details:option.details,automation:option.automation,choices:[]});
          // Repeated slots in one native group are acquisitions in slot order.
          // Their next-tier gate must see earlier slots, never their own benefit.
          for(const rule of option.automation?.trainingProgressions || []){
            const resolved=globalThis.CharacterTraining?.resolve(rule,trainingContext);
            if(resolved?.eligible && (!rule.choice || c.build.featChoices[sourceId]?.[rule.choice.key]?.includes(resolved.id)))for(const [key,values] of Object.entries(resolved.proficiencies))if(values.length)scopedProficiencies[key]=[scopedProficiencies[key],...values].filter(Boolean).join('; ');
          }
          const descendants=source=>source===sourceId||acquisitionOwner(source)?.id===sourceId;
          for(const previous of (featPlan.training || []).filter(item=>descendants(item.source))){
            if(!option.automation?.trainingProgressions?.length)for(const [key,values] of Object.entries(previous.acquisitionProficiencies || previous.proficiencies))if(values.length)scopedProficiencies[key]=[scopedProficiencies[key],...values].filter(Boolean).join('; ');
            scopedGroups.push(...previous.weaponGroups);for(const skill of previous.removedSkills)scopedSkills[skill]=0;
          }
          for(const item of timedEffects.filter(item=>descendants(item.sourceFeat))){
            for(const code of codes)scores[code]+=numeric(item.effect?.abilities?.[code]);
            for(const grant of item.effect?.cappedAbilities || [])scores[grant.ability]+=Math.max(0,Math.min(grant.amount,grant.maximum-scores[grant.ability]));
            for(const [skill,rank] of Object.entries(item.effect?.skills || {}))scopedSkills[skill]=Math.max(scopedSkills[skill] || 0,rank);
          }
          facts=makeFacts();
        }
        group.selected=group.selectedSlots.filter(Boolean);
        const evaluated=candidates.map(evaluate);
        group.options=evaluated.filter(option=>group.selected.includes(option.id)||option.eligibility.eligible&&(taken.get(option.id) || 0)<(option.repeatLimit || 1)).map(option=>({...option,unavailableReason:option.eligibility.eligible?option.unavailableReason:option.eligibility.unmet.join('; ')})).sort((a,b)=>a.name.localeCompare(b.name));
        for(const id of (build.choices[group.id] || []).filter(id=>id&&!group.selected.includes(id)&&!group.unavailableSelected.some(option=>option.id===id))){const option=evaluated.find(option=>option.id===id);if(option)group.unavailableSelected.push(option);}
        if(group.selected.length<group.count && !result.warnings.includes(`${group.parent}: choose ${group.count} for ${groupLabel(group)}.`))result.warnings.push(`${group.parent}: choose ${group.count} for ${groupLabel(group)}.`);
      }
      result.spellProgressions=(metadata.spellProgressions || []).filter(profile=>features.some(feature=>feature.spellEntryId===profile.entryId)).map(profile=>({...profile,count:choices.find(group=>group.spellEntryId===profile.entryId)?.count || 0,selected:choices.find(group=>group.spellEntryId===profile.entryId)?.selected || [],active:profile.automatic.map(rule=>({...rule,activeLevels:rule.levels.filter(level=>level<=c.level)})).filter(rule=>rule.activeLevels.length)}));
      result.progressionNotes=[];
      for(const feature of features)for(const note of feature.levelNotes || [])if(note.levels.some(level=>level<=(feature.classLevel ?? c.level)))result.progressionNotes.push({name:feature.parent+': '+feature.name,...note});
      for(const group of choices.filter(group=>group.kind!=='feat' && group.pairComplete!==false))for(const option of group.options.filter(option=>group.selected.includes(option.id)))for(const note of option.levelNotes || [])if(note.levels.some(level=>level<=(group.classLevel ?? c.level)))result.progressionNotes.push({name:group.parent+': '+option.name,...note});
      return result;
    }

    function deriveSpellUnlocks(input,plan) {
      let counts={},result=deriveCore(input,plan,counts);
      const profiles=(result.spellProgressions || []).filter(profile=>profile.skillUnlock);
      if(!profiles.length)return result;
      const seen=new Set(),limit=1+profiles.reduce((sum,profile)=>sum+profile.skillUnlock.bonuses.length,0);
      for(let pass=0;pass<=limit;pass++){
        const next=Object.fromEntries(profiles.map(profile=>{
          const {skill,bonuses}=profile.skillUnlock;
          const total=mod(result.abilities[skillAbilities[skill]])+numeric(result.skillRanks[skill])*result.proficiency+numeric(result.skillBonuses[skill]);
          return [profile.id,bonuses.filter(bonus=>total>=bonus).length];
        }));
        if(profiles.every(profile=>(counts[profile.id] || 0)===next[profile.id]))return result;
        const signature=JSON.stringify(next);
        if(seen.has(signature))break;
        seen.add(signature);counts=next;result=deriveCore(input,plan,counts);
      }
      result.warnings.push('Check spell upgrade requirements: the skill bonuses did not settle.');
      return result;
    }

    function deriveBase(input) {
      input=normalizeCharacter(input);let result=deriveSpellUnlocks(input),signature='';
      if(!result.enabled || !globalThis.CharacterFeats)return result;
      const declared=[...Object.values(metadata.automation?.sources || {}),...catalog.flatMap(section=>(section.entries || []).map(entry=>entry.automation).filter(Boolean))];
      const limit=Math.min(256,Math.max(8,declared.filter(rule=>rule.featGrants?.length).length+2));
      const seen=new Set();
      for(let pass=0;pass<limit;pass++){const plan=globalThis.CharacterFeats.plan(input,result,catalog,metadata);
if(plan.signature===signature || !plan.sources.length){result.featPlan=plan;result.warnings.push(...(plan.warnings || []));for(const feat of plan.sources){const spec=plan.specs[feat.id];if(spec?.missing.length)result.warnings.push(feat.name+': finish '+spec.missing.join(', ')+'.');}return result;}if(seen.has(plan.signature))break;seen.add(plan.signature);signature=plan.signature;result=deriveSpellUnlocks(input,plan);}
      result.warnings.push('Review feat dependencies: the selected effects did not reach a stable result.');return result;
    }

    function derive(input) {
      const c=normalizeCharacter(input),base=deriveBase(c),conditions=globalThis.CharacterConditions;
      if(!conditions)return base;
      const rows=conditions.forCharacter(c),state=conditions.status(rows,{speed:base.speed,abilities:base.abilities,size:c.size || base.race?.size});
      const result={...base,conditionBase:base,conditionState:state,conditions:rows,speed:state.speed};
      if(state.flags.noProficiency){
        const without=deriveBase({...c,combat:{...c.combat,proficiencyOverride:0}});
        for(const field of ['proficiency','skillBonuses','saveBonuses','attacks','blockCheck'])result[field]=without[field];
      }
      if(state.ids.includes('ethereal'))result.immunities=[...base.immunities,'physical'];
      return result;
    }
    function reconcile(input) {
      let c=normalizeCharacter(input);if(!c.build?.enabled)return c;
      const d=deriveBase(c);
      const missingHP=c.resources.hp.max-c.resources.hp.current;
      globalThis.CharacterFeats?.recordUpgradeSources?.(c,d);
      for(const group of d.choices)if(group.storageSlots)rememberChoiceSlots(c.build.choices,group);
      c.resources.hp.max=d.hpMaximum;c.resources.hp.current=Math.max(0,d.hpMaximum-missingHP);
      c.resources.block.max=Math.max(0,d.blockMaximum);c.resources.block.current=Math.min(c.resources.block.current,c.resources.block.max);
      if(d.restPools.length)State.syncRestDice(c,d.restPools);else{c.restDice.max=d.restMaximum;c.restDice.current=Math.min(c.restDice.current,c.restDice.max);}
      c.deathSaves.successes=Math.min(c.deathSaves.successes,d.deathSaveSlots);c.deathSaves.failures=Math.min(c.deathSaves.failures,d.deathSaveSlots);
      c.ancestry=globalThis.RuleIdentity.label(d.race) || c.ancestry;c.className=d.classProgressions.length>1?d.classProgressions.map(owner=>globalThis.RuleIdentity.label(owner.cls)+' '+owner.level).join(' / '):globalThis.RuleIdentity.label(d.cls) || c.className;
      if(d.background)c.background=globalThis.RuleIdentity.label(d.background);
      c.subclass=d.eligibleArchetypes.map(a=>globalThis.RuleIdentity.label(a)).join(', ');
      const granted=d.featPlan?.spells || [];c.spells=c.spells.filter(row=>!row.featSource || granted.some(item=>item.id===row.id));
      for(const row of granted){const existing=c.spells.find(item=>item.id===row.id);if(existing)Object.assign(existing,{entryId:row.entryId,featSource:row.featSource,castingAbility:row.castingAbility});else c.spells.push({...row});}
      if(!d.restPools.length && d.cls?.hitDie)c.restDice.die=d.cls.hitDie;
      c=(d.castings?.length?d.castings:d.casting?[d.casting]:[]).reduce((saved,casting)=>globalThis.CharacterCasting.reconcile(saved,casting),c);
      return globalThis.CharacterActions?globalThis.CharacterActions.reconcile(c,globalThis.CharacterActions.derive(c,d)):c;
    }

    function damage(input,amount,options={}) {
      if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Enter a nonnegative whole damage amount.');
      const c=reconcile(input),d=derive(c),type=(options.type || '').toLowerCase(),physical=['piercing','slashing','bludgeoning'].includes(type);
      let remaining=amount;
      if(type && options.reduce!==false) {
        remaining=Math.max(0,remaining-Math.max(d.reductions.all || 0,d.reductions[type] || 0,physical?d.reductions.physical || 0:0));
        if(d.immunities.includes(type)||d.immunities.includes('all') || physical && d.immunities.includes('physical'))remaining=0;
      }
      const soakedResistance=type==='fire' && options.reduce!==false && remaining<=10 && d.conditionState?.ids.includes('soaked');
      if(options.half || soakedResistance)remaining=Math.floor(remaining/2);
      const afterDefence=remaining,changes=[];
      const order=options.pool==='auto' ? c.build?.health.poolOrder || [] : [options.pool || 'hp'];
      if(!order.length)throw new Error('Choose the damage pool order first.');
      for(const key of order) {
        if(!['hp','tempHP','arcaneHealth'].includes(key))throw new Error('Unknown health pool.');
        const used=Math.min(c.resources[key].current,remaining);c.resources[key].current-=used;remaining-=used;
        if(used)changes.push({pool:key,amount:used});
      }
      return {character:c,changes,afterDefence,unabsorbed:remaining};
    }

    function heal(input,amount,pool='hp') {
      if(!Number.isSafeInteger(amount)||amount<0)throw new Error('Enter a nonnegative whole healing amount.');
      const c=reconcile(input);if(!['hp','tempHP','arcaneHealth'].includes(pool))throw new Error('Choose a health pool.');
      return State.resourceDelta(c,pool,globalThis.RulesConfig.healingAmount(amount,c.conditions));
    }

    function rest(input,kind) {
      if(!['short','long'].includes(kind))throw new Error('Choose a short or long rest.');
      const c=reconcile(input),d=derive(c);c.resources.block.current=c.resources.block.max;
      if(globalThis.CharacterConditions){
        const conditions=globalThis.CharacterConditions,active=conditions.forCharacter(c);
        const fatigue=active.find(row=>row.id==='fatigue')?.stacks || 0;
        const remaining=globalThis.RulesConfig.recoverFatigue(fatigue,kind,d.abilities);
        const rows=active.filter(row=>row.id!=='fatigue');
        if(remaining)rows.push({id:'fatigue',stacks:remaining});
        c.conditions=globalThis.CharacterConditions.serialise(rows);
        if(c.build?.health)c.build.health.fatigue=remaining;
      }else if(c.build?.enabled)c.build.health.fatigue=globalThis.RulesConfig.recoverFatigue(c.build.health.fatigue,kind,d.abilities);
      const recovered=derive(c);
      const saved=(recovered.castings?.length?recovered.castings:recovered.casting?[recovered.casting]:[]).reduce((saved,casting)=>globalThis.CharacterCasting.rest(saved,casting,kind),c);
      return globalThis.CharacterActions?globalThis.CharacterActions.rest(saved,globalThis.CharacterActions.derive(saved,recovered),kind):saved;
    }

    function startCombat(input) {
      const c=reconcile(input),d=derive(c);if(c.build?.combatActive)return c;
      if(c.build){c.build.combatActive=true;c.build.combatFloor=d.combatFloor;}
      c.resources.block.current=Math.max(c.resources.block.current,d.combatFloor);
      if(d.effects.combatTempBlock) {c.resources.tempBlock.current=Math.max(c.resources.tempBlock.current,d.effects.combatTempBlock);c.resources.tempBlock.max=Math.max(c.resources.tempBlock.max,c.resources.tempBlock.current);}
      return c;
    }
    function endCombat(input) {
      const c=reconcile(input);if(!c.build?.combatActive)return c;
      c.resources.block.current=Math.max(0,c.resources.block.current-c.build.combatFloor);
      c.build.combatActive=false;c.build.combatFloor=0;return c;
    }
    function fatiguePenalty(input,rollDie=sides=>Math.floor(Math.random()*sides)+1) {
      const level=globalThis.CharacterConditions?globalThis.CharacterConditions.forCharacter(input).find(row=>row.id==='fatigue')?.stacks || 0:input.build?.health?.fatigue || 0;
      return globalThis.RulesConfig.fatiguePenalty(level,rollDie);
    }
    return Object.freeze({metadata,catalog,derive,enable,reconcile,damage,heal,rest,startCombat,endCombat,fatiguePenalty,placeChoice,rememberChoiceSlots,setOrderedSpellChoice});
  }
  globalThis.CharacterRules=Object.freeze({create,skillAbilities,placeChoice,archetypeFitsSlot});
})();
