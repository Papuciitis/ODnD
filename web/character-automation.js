"use strict";

// Mechanics are validated at build time. This interpreter never evaluates code
// or guesses mechanical effects from an entry's description.
(() => {
  const clone=value=>JSON.parse(JSON.stringify(value));
  const names=globalThis.RulesConfig.abilityNames;
  const effectNames={ac:'AC',block:'maximum Block',combatBlock:'Block at combat start',combatTempBlock:'temporary Block at combat start',blockCheck:'Block checks',dexBlock:'Dexterity Block',hpFlat:'maximum HP',hpPerLevel:'HP per level',restDice:'maximum rest dice',speed:'speed (ft)',initiative:'initiative',weaponAttack:'weapon attacks',weaponDamage:'weapon damage',damage:'damage',spellAttack:'spell attacks',spellSave:'spell save DC',deathSaveSlots:'death save slots',deathSaveBonus:'death saves',knownSpells:'known spells',occultSlots:'maximum occult slots',fullSlots:'maximum full slots',eachSlotLevel:'slots per spell level',metamagicMaximum:'maximum Metamagic points',armorBulkReduction:'armor Bulk reduction',armorSlowReduction:'armor Slow reduction'};
  Object.assign(effectNames,{armorBlock:'armor Block',strSave:names.str+' saves',dexSave:names.dex+' saves',untrainedSkillBonus:'untrained skill checks',
    armorBulkStrength:names.str+' score for armor Bulk',rangedBlockDC:'ranged attack Block DC'});
  const weaponGroupEffectNames={weaponGroupAttack:'weapon attacks',weaponGroupDamage:'weapon damage',
    weaponGroupProficiency:'weapon proficiency bonus',weaponGroupBlockDC:'weapon Block DC'};
  const equipmentNames={armor:'wearing armor','no-armor':'unarmored','light-or-no-armor':'wearing light or no armor','medium-or-heavy-armor':'wearing medium or heavy armor','heavy-armor':'wearing heavy armor',shield:'wielding a shield','no-weapons-or-shield':'without weapons or a shield','weapons-or-shield':'wielding a weapon or shield','armor-and-rest-dice':'wearing armor with rest dice remaining',
    'armor-at-zero-bulk':'wearing armor at zero Bulk','shield-at-zero-bulk':'wielding a shield at zero Bulk'};
  function effectSummary(effect) {
    const result=[],signed=value=>(value>0?'+':'')+value;
    for(const [key,value] of Object.entries(effect || {})){
      if(key==='restDiceMinimum')result.push('Minimum rest dice: '+value);
      else if(typeof value==='number' && value && effectNames[key])result.push(signed(value)+' '+effectNames[key]);
      else if(key==='equipmentRules' && Array.isArray(value))for(const rule of value){
        const condition=equipmentNames[rule.when];
        result.push(...effectSummary(rule.effects).map(note=>note+' while '+condition));
        for(const upgrade of rule.upgrades || [])result.push(...effectSummary(upgrade.effects).map(note=>note+' at level '+upgrade.level+' while '+condition));
      }
      else if(Array.isArray(value) && value.length && ['resistances','immunities','removeResistances','removeImmunities','languages'].includes(key))result.push(({resistances:'Resistance',immunities:'Immunity',removeResistances:'Lose resistance to',removeImmunities:'Lose immunity to',languages:'Languages'})[key]+': '+value.join(', '));
      else if(value && typeof value==='object' && !Array.isArray(value))for(const [target,amount] of Object.entries(value)){
        if(!amount)continue;
        if(key==='skills')result.push((amount>=2?'Expertise':'Proficiency')+': '+target);
        else if(key==='saves')result.push('Proficiency: '+names[target]+' saves');
        else if(['abilities','saveBonuses','abilitySkillBonuses'].includes(key))result.push(signed(amount)+' '+(names[target] || target)+(key==='saveBonuses'?' saves':key==='abilitySkillBonuses'?' skill checks':''));
        else if(key==='skillBonuses')result.push(signed(amount)+' '+target+' checks');
        else if(Object.hasOwn(weaponGroupEffectNames,key))result.push(signed(amount)+' '+target+' '+weaponGroupEffectNames[key]);
        else if(key==='slots')result.push(signed(amount)+' level '+target+' spell slots');
        else if(key==='reductions')result.push(signed(amount)+' '+target+' damage reduction');
      }
      else if(key==='offHandAbilityDamage' && value)result.push('Add ability modifier to off-hand damage.');
      else if(key==='ignoreArmorSlow' && value)result.push('Ignore armor Slow.');
    }
    return result;
  }
  const indexes=new WeakMap();
  const entryId=(section,entry)=>entry.entryId || JSON.stringify([section.key,entry.group,entry.name]);
  function definitionFor(source,ctx) {
    const ids=[source.automationId,source.optionId,source.entryId,source.id].filter(Boolean),declared=ctx.metadata.automation?.sources || {};
    for(const id of ids)if(declared[id])return declared[id];
    if(source.automation)return source.automation;
    if(ctx.catalog){
      if(!indexes.has(ctx.catalog))indexes.set(ctx.catalog,new Map(ctx.catalog.flatMap(section=>(section.entries || []).filter(entry=>entry.automation).map(entry=>[entryId(section,entry),entry.automation]))));
      const index=indexes.get(ctx.catalog);for(const id of ids)if(index.has(id))return index.get(id);
    }
    return null;
  }
  function hasMechanics(definition) {
    if(!definition)return false;
    if(!Object.hasOwn(definition,'targetable') && !Object.hasOwn(definition,'facets'))return true;
    return Object.entries(definition).some(([key,value])=>!['targetable','label','notes','facets'].includes(key) && (!Array.isArray(value) || value.length));
  }
  function ruleFor(source,ctx) {const definition=definitionFor(source,ctx);return hasMechanics(definition)?definition:null;}
  function facetFor(source,name,ctx) {return definitionFor(source,ctx)?.facets?.[name] || null;}
  const prose=value=>typeof value==='string'?value:Array.isArray(value)?value.map(prose).join('\n'):value && typeof value==='object'?Object.values(value).map(prose).join('\n'):'';
  const nativeUpgradeKinds={'upgradeable-cantrip':['cantrip'],'upgradeable-hex':['hex'],'upgradeable-spell':['cantrip','hex','spell']};
  // Only explicit native progression metadata can automatically qualify a
  // target. Other rule conditions use source-owned player confirmations.
  function targetCapability(target,capability,ctx) {
    if(Object.hasOwn(nativeUpgradeKinds,capability)){
      return !!target.spell && !ctx.d.featPlan?.sacrificedSpells?.includes(target.id) &&
        !!ctx.metadata.spellProgressions?.some(profile=>profile.entryId===target.id && profile.options.length && nativeUpgradeKinds[capability].includes(profile.kind));
    }
    return false;
  }
  function targetFilter(target,filter,ctx) {
    if(!filter)return true;
    if(typeof filter==='string')return targetCapability(target,filter,ctx);
    if(filter.all)return filter.all.every(child=>targetFilter(target,child,ctx));
    if(filter.any)return filter.any.some(child=>targetFilter(target,child,ctx));
    return false;
  }
  function ownedTargets(source,ctx,scope='sources',filter) {
    const found=[],allowed=item=>item.id!==source.id && item.targetable!==false && definitionFor(item,ctx)?.targetable!==false;
    if(scope==='sources'){
      for(const feature of ctx.d.features || [])if(allowed(feature) && !(ctx.d.choices || []).some(group=>group.kind!=='feat' && group.featureId===feature.id))found.push({id:feature.id,name:feature.parent+': '+feature.name,details:prose(feature.details),scope});
      for(const group of ctx.d.choices || [])if(group.kind!=='feat')for(const id of group.selected || []){const item=group.options.find(item=>item.id===id);if(item && allowed(item))found.push({id:item.id,name:group.parent+': '+item.name,details:prose(item.ownDetails ?? item.details),scope});}
    }
    const known=new Set((ctx.knownSpellRows || ctx.c.spells || []).map(row=>row.entryId));
    for(const entry of ctx.spells || []){const id=globalThis.CharacterCasting.spellId(entry);if(known.has(id) && allowed({...entry,id}))found.push({id,name:(scope==='sources'?'Spell: ':'')+entry.name,details:prose(entry.details),spell:entry,scope});}
    if(scope==='sources')for(const item of ctx.c.features || [])if(allowed({...item,id:'custom:'+item.id}))found.push({id:'custom:'+item.id,name:item.name,details:prose(item.notes || item.details),scope});
    return found.filter(target=>targetFilter(target,filter,ctx));
  }
  const hexTier=entry=>String(entry?.group || '').trim().match(/^(minor|major|greater) hexes$/i)?.[1]?.toLowerCase() || '';
  function condition(test,source,ctx,values={}) {
    if(!test)return true;
    if(test.selectedGroup)return (ctx.d.choices || []).some(group=>group.id===test.selectedGroup.groupId && group.selected?.length);
    if(test.conditionTerms)return (ctx.c.conditions || []).some(value=>test.conditionTerms.every(term=>String(value).normalize('NFC').toLowerCase().includes(term)));
    if(test.all)return test.all.every(item=>condition(item,source,ctx,values));
    if(test.any)return test.any.some(item=>condition(item,source,ctx,values));
    if(test.not)return !condition(test.not,source,ctx,values);
    if(test.choice && test.minimumSelected!==undefined)return (values[test.choice] || []).length>=test.minimumSelected;
    if(test.choice)return (values[test.choice] || []).includes(test.includes);
    if(test.targetMatches){const choice=ruleFor(source,ctx)?.choices?.find(field=>field.key===test.targetMatches.choice),candidates=ctx.targetFields?.find(field=>field.key===test.targetMatches.choice)?.options || ownedTargets(source,ctx,choice?.scope);return candidates.some(item=>(values[test.targetMatches.choice] || []).includes(item.id) && targetCapability(item,test.targetMatches.capability,ctx));}
    if(test.class)return (ctx.d.classProgressions || []).some(owner=>owner.cls.name.toLowerCase()===test.class.toLowerCase() && owner.level>=test.level);
    if(test.level)return (test.basis==='character'?ctx.c.level:source.classLevel ?? ctx.c.level)>=test.level;
    if(test.ability)return (ctx.d.abilities[test.ability] || 0)>=test.minimum;
    if(test.skill)return (ctx.d.skillRanks[test.skill] || 0)>=test.rank;
    if(test.knownCountDifference){
      const rule=test.knownCountDifference,known=new Set((ctx.knownSpellRows || ctx.c.spells || []).filter(row=>!rule.excludeSource || row.featSource!==source.id).map(row=>row.entryId));
      const count=filter=>new Set((ctx.spells || []).filter(entry=>hexTier(entry)===filter.hexTier && known.has(globalThis.CharacterCasting.spellId(entry))).map(entry=>globalThis.CharacterCasting.spellId(entry))).size;
      return count(rule.left)-count(rule.right)>=rule.minimum;
    }
    return false;
  }
  function prerequisites(entry,facts) {
    const test=entry.automation?.prerequisites;if(!test)return null;
    const ctx={c:{level:facts.level},d:{abilities:facts.abilities,skillRanks:facts.derived.skillRanks,classProgressions:[...facts.classLevels].map(([name,level])=>({cls:{name},level}))}};
    const describe=value=>value.all?value.all.map(describe).join(' and '):value.any?'('+value.any.map(describe).join(' or ')+')':value.not?'Not '+describe(value.not):value.class?value.class+' level '+value.level:value.level?'Level '+value.level:value.ability?names[value.ability]+' '+value.minimum:value.skill?value.skill+' rank '+value.rank:'Declared prerequisite';
    const label=describe(test),eligible=condition(test,{},ctx);
    return {eligible,requirements:[label],unmet:eligible?[]:[label],unresolved:[]};
  }
  function candidateWeapons(ctx,choice) {
    const weapons=ctx.weapons || (ctx.catalog || []).filter(section=>section.key==='items').flatMap(section=>section.entries || []).filter(entry=>entry.details?.damage);
    return weapons.filter(entry=>(!choice.weaponTypes?.length || choice.weaponTypes.includes(String(entry.details?.type || '').toLowerCase())) && (!choice.trainedOnly || globalThis.CharacterEquipment.weaponTrained(entry,{},ctx.d)));
  }
  function weaponGroupOptions(ctx,choice) {
    const weapons=candidateWeapons(ctx,choice),catalogGroups=new Set(weapons.map(entry=>entry.group));
    const groups=choice.groupSource==='profile'?[...new Set(weapons.map(entry=>entry.details?.group || entry.group))]:(ctx.weaponGroups || [...catalogGroups].sort()).filter(group=>catalogGroups.has(group));
    return groups.filter(group=>{
      const value=group.toLowerCase(),matches=terms=>(terms || []).some(term=>value.includes(term.toLowerCase()));
      return !matches(choice.excludeGroupTerms) || matches(choice.allowGroupTerms);
    }).map(id=>({id,name:id}));
  }
  const normalizeItemTerm=value=>String(value ?? '').normalize('NFC').trim().toLowerCase();
  function namedItemOptions(entries) {
    const names=new Map();
    for(const entry of entries)if(!names.has(normalizeItemTerm(entry.name)))names.set(normalizeItemTerm(entry.name),{id:entry.name,name:entry.name});
    return [...names.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }
  function weaponOptions(ctx,choice) {
    const weapons=[];
    for(const kind of globalThis.ItemViews.weaponTree(candidateWeapons(ctx,choice)))for(const range of kind.children)for(const group of range.children)for(const entry of group.entries){
      if(choice.weaponScopes?.length && !choice.weaponScopes.some(scope=>scope===range.key || scope==='thrown' && globalThis.CharacterEquipment.weaponTrained(entry,{}, {proficiencies:{weapons:'Thrown weapons'}})))continue;
      if(choice.weaponGroups?.length && ![entry.group,entry.details?.group].some(value=>choice.weaponGroups.includes(normalizeItemTerm(value))))continue;
      const raw=entry.details?.properties,properties=(Array.isArray(raw)?raw:String(raw || '').split(/[,;]/)).map(value=>normalizeItemTerm(value).split(/\s+/)[0]);
      if(choice.weaponProperties?.length && !choice.weaponProperties.some(value=>properties.includes(value)))continue;
      weapons.push(entry);
    }
    return namedItemOptions(weapons);
  }
  function specification(source,ctx,helpers) {
    const definition=ruleFor(source,ctx),saved={...ctx.c.build.featChoices[source.id] || {}},fields=[],values={},slots={},inactive={},missing=[];
    if(!definition)return null;
    if(!condition(definition.prerequisites,source,ctx))return {fields,values,slots,inactive,missing,notes:['This feature’s declared prerequisites are not met.'],automation:true,blocked:true};
    const boundedCount=value=>Number.isFinite(Number(value))?Math.max(0,Math.min(100,Math.trunc(Number(value)))):0;
    for(const rawChoice of definition.choices || []){
      const typeRule=rawChoice.typeByChoice,typeKey=typeRule && values[typeRule.choice]?.[0],selectedType=typeRule && Object.hasOwn(typeRule.types,typeKey)?typeRule.types[typeKey]:undefined;
      if(typeRule && !selectedType)continue;
      const choice=typeRule?{...rawChoice,type:selectedType}:rawChoice;
      if(!condition(choice.when,source,ctx,values))continue;
      const levelRule=choice.levelByChoice,levelKey=levelRule && values[levelRule.choice]?.[0];
      if(levelRule && !Object.hasOwn(levelRule.levels,levelKey))continue;
      const spellLevel=levelRule?levelRule.levels[levelKey]:choice.level;
      const quotient=choice.type==='derived-count'?Number(ctx.d[choice.basis])/Number(choice.divisor):null;
      const derivedCount=Number.isFinite(quotient)?quotient:0;
      if(choice.type==='derived-count' && Number.isInteger(derivedCount)){
        values[choice.key]=[String(boundedCount(derivedCount))];slots[choice.key]=[...values[choice.key]];inactive[choice.key]=[...(saved[choice.key] || [])];
        continue;
      }
      const level=choice.levelBasis==='character'?ctx.c.level:source.classLevel ?? ctx.c.level;
      const mappedCount=choice.countByChoice;
      const countSource=choice.countFrom,numericSource=countSource && typeof countSource==='object'?Number(values[countSource.choice]?.[0] ?? 0):0;
      const selectedCount=countSource && typeof countSource==='object'?Math.max(countSource.minimum ?? 0,Math.min(countSource.maximum ?? 100,(Number.isFinite(numericSource)?numericSource:0)+(countSource.offset ?? 0))):values[countSource]?.[0];
      const unit=mappedCount?boundedCount(mappedCount.counts[values[mappedCount.choice]?.[0]] ?? mappedCount.default ?? 0):countSource?boundedCount(selectedCount):choice.countByLevel?.filter(row=>row.level<=level).at(-1)?.count ?? choice.count ?? 1;
      const parent=choice.perChoice && fields.find(field=>field.key===choice.perChoice.choice),parentSlots=parent?(slots[parent.key] || []).flatMap((id,index)=>id===choice.perChoice.includes?Array(unit).fill(index):[]):null;
      const base=parentSlots?parentSlots.length:unit;
      const extra=(ctx.extraLists || []).filter(grant=>grant.targetSource===source.id && grant.targetChoice===choice.key || grant.target==='feat:'+source.id && choice.key==='upgrade');
      const field={...choice,choiceType:choice.type,baseCount:base,count:base+extra.length,options:clone(choice.options || [])};
      if(choice.countFrom || mappedCount)field.count=boundedCount(field.count);
      if(choice.type==='derived-count'){
        field.type='select';field.options=[...new Set([Math.floor(derivedCount),Math.ceil(derivedCount)].map(boundedCount))].map(value=>({id:String(value),name:String(value)}));
      }
      const casting=choice.includeCastingAbilities?[...(ctx.d.classProgressions || []).filter(owner=>owner.cls.casting).flatMap(owner=>owner.cls.castingAbilities || []),...(ctx.knownSpellRows || []).filter(row=>row.featSource!==source.id).map(row=>row.castingAbility)]:[];
      if(choice.type==='select' && choice.includeCastingAbilities)for(const id of [...new Set(casting)].filter(id=>names[id]))if(!field.options.some(option=>option.id===id))field.options.push({id,name:names[id]});
      if(choice.type==='ability'){
        const allowed=[...new Set([...(choice.abilities || Object.keys(names)),...casting,...(choice.includeCombatAbility?[ctx.c.combat.spellAbility]:[])])].filter(id=>names[id]);
        field.options=(allowed.length?allowed:choice.fallbackAbilities || []).map(id=>({id,name:names[id]}));
      }
      if(choice.type==='skill')field.options=Object.keys(globalThis.CharacterRules.skillAbilities).filter(name=>{
        const rank=ctx.d.skillRanks[name] || 0;
        return (choice.rankAtLeast===undefined || rank>=choice.rankAtLeast) && (choice.rankBelow===undefined || rank<choice.rankBelow);
      }).map(name=>({id:name,name}));
      if(choice.type==='weapon-group')field.options=weaponGroupOptions(ctx,choice);
      if(choice.type==='weapon')field.options=weaponOptions(ctx,choice);
      if(choice.type==='tool')field.options=namedItemOptions((ctx.catalog || []).filter(section=>section.key==='items').flatMap(section=>section.entries || []).filter(entry=>normalizeItemTerm(entry.group)==='tools'));
      if(choice.type==='maneuver'){
        const maneuvers=new Map();
        for(const entry of candidateWeapons(ctx,choice))for(const row of entry.details.maneuvers || [])for(const [name,details] of Object.entries(row))if(!maneuvers.has(name.toLowerCase()))maneuvers.set(name.toLowerCase(),{id:name.toLowerCase(),name,details});
        field.options=[...maneuvers.values()];
      }
      if(choice.type==='spell'){
        const castingBound=choice.maximumLevel,castings=ctx.d.castings || [ctx.d.casting];
        const maximum=castingBound==='casting'?Math.max(1,...castings.map(item=>item?.maxCastLevel || 0)):castingBound && typeof castingBound==='object'?Math.max(castingBound.fallback,...castings.filter(item=>[castingBound.castingTradition,'any'].includes(item?.profile?.tradition)).map(item=>item?.maxCastLevel || 0)):castingBound ?? spellLevel;
        const knownIds=new Set((ctx.knownSpellRows || []).map(row=>row.entryId));
        field.type='select';field.options=ctx.spells.filter(entry=>{const info=globalThis.CharacterCasting.spellMetadata(entry),schools=String(entry.details?.types || '').toLowerCase().split(/[^\p{L}\p{N}-]+/u);return info.level!==null && info.level>=spellLevel && info.level<=maximum && choice.traditions.includes(info.tradition) && !(choice.excludeSchools || []).some(school=>schools.includes(school)) && (!choice.knownOnly || knownIds.has(globalThis.CharacterCasting.spellId(entry)));}).map(entry=>({id:globalThis.CharacterCasting.spellId(entry),name:entry.name})).sort((a,b)=>a.name.localeCompare(b.name));
      }
      if(choice.type==='hex'){
        field.type='select';field.options=ctx.spells.filter(entry=>hexTier(entry)===choice.tier).map(entry=>({id:globalThis.CharacterCasting.spellId(entry),name:entry.name})).sort((a,b)=>a.name.localeCompare(b.name));
      }
      if(choice.type==='owned-target'){
        field.type='select';field.options=ownedTargets(source,ctx,choice.scope,choice.filter);
        if(!field.options.length && definition.grants?.some(grant=>grant.from===choice.key))continue;
      }
      if(choice.type==='core-option'){field.type='select';field.options=globalThis.CharacterSelections?.options(choice,source,ctx,saved) || [];}
      if(['ability','skill','weapon-group','weapon','tool','maneuver'].includes(choice.type))field.type='select';
      if(parentSlots){
        field.parentKey=parent.key;field.parentSlots=parentSlots;
        field.slotSources=parentSlots.map((slot,index)=>'parent:'+parent.key+':'+(parent.slotSources?.[slot] || slot)+':'+index%unit);
        field.slotLabels=parentSlots.map(slot=>'From '+parent.label+' '+(slot+1));
        field.storageSlots=helpers.storage(saved,field.slotSources,choice.key);
      }
      if(choice.upgradeable){
        field.slotLabels=[...Array.from({length:base},(_,index)=>base>1?'Base upgrade '+(index+1):'Base upgrade'),...extra.map(grant=>'Extra from '+grant.sourceName)];
        field.slotSources=[...(field.slotSources || Array.from({length:base},(_,index)=>index?'base:'+index:'base')),...extra.map(grant=>grant.ownerKey || grant.source)];
        field.storageSlots=helpers.storage(saved,field.slotSources,choice.key);
      }
      field.conditionChoices=[];
      const collect=test=>{if(!test)return;if(test.choice)field.conditionChoices.push(test);for(const key of ['all','any'])for(const child of test[key] || [])collect(child);};collect(choice.when);
      if(choice.perChoice)field.conditionChoices.push(choice.perChoice);
      const upgradeParent=field.conditionChoices.find(item=>item.choice==='upgrade');if(upgradeParent)field.requiresUpgrade=upgradeParent.includes;
      field.excludedValues=(choice.excludeChoices || []).flatMap(key=>values[key] || []);
      if(choice.includeChoices)field.includedValues=(choice.includeChoices || []).flatMap(key=>values[key] || []);
      field.options=field.options.filter(item=>!field.excludedValues.includes(item.id) && (field.includedValues===undefined || field.includedValues.includes(item.id)) && condition(item.when,source,ctx,values));
      const selected=helpers.selection(field,saved);
      field.options=field.options.map(item=>({...item,unavailableReason:(item.requires || []).filter(id=>!selected.values.includes(id)).map(id=>'Requires '+(field.options.find(option=>option.id===id)?.name || id)).join('; ')}));
      fields.push(field);values[field.key]=selected.values;slots[field.key]=selected.slots;inactive[field.key]=selected.inactive;
    }
    for(const field of fields)if(!field.optional && values[field.key].length<field.count && !(field.satisfiedBy || []).some(key=>{const alternative=fields.find(item=>item.key===key);return alternative?.count>0 && values[key].length>=alternative.count;}))missing.push(field.label);
    const facets=globalThis.CharacterSelections?.projections({fields,values},source,ctx,facetFor,condition) || [];
    return {fields,values,slots,inactive,missing,notes:[...(definition.notes || []),...(definition.manual?[definition.manual]:[]),...facets.flatMap(facet=>facet.notes || [])],spellModifiers:clone(definition.spellModifiers || []),automation:true};
  }
  function add(target,addition) {
    for(const [key,value] of Object.entries(addition || {})){
      if(Array.isArray(value))target[key]=[...new Set([...(target[key] || []),...value])];
      else if(value && typeof value==='object'){target[key] ||= {};for(const [name,amount] of Object.entries(value))target[key][name]=key==='skills'?Math.max(target[key][name] || 0,amount):key==='saves'?!!(target[key][name] || amount):(target[key][name] || 0)+amount;}
      else if(typeof value==='number')target[key]=key==='restDiceMinimum'?Math.max(target[key] || 0,value):(target[key] || 0)+value;
      else target[key]=value;
    }
  }
  function grantedSpells(source,spec,ctx) {
    const spells=[];if(spec.blocked)return spells;
    for(const field of spec.fields.filter(field=>field.grantSpell))for(const id of spec.values[field.key] || []){
      const entry=ctx.spells.find(entry=>globalThis.CharacterCasting.spellId(entry)===id),casting=field.grantSpell;if(!entry)continue;
      if(!condition(casting.when,source,ctx,spec.values))continue;
      const skill=casting.skillChoice?spec.values[casting.skillChoice]?.[0]:'';
      const ability=casting.skillChoice?'':casting.abilityChoice?spec.values[casting.abilityChoice]?.[0] || casting.ability:casting.abilityMaximum?casting.abilityMaximum.reduce((best,key)=>(ctx.d.abilities[key] || 0)>(ctx.d.abilities[best] || 0)?key:best):casting.ability || 'wis';
      const resourceMap=casting.resourceByChoice,resourceKey=resourceMap && spec.values[resourceMap.choice]?.[0];
      const resource=resourceMap?Object.hasOwn(resourceMap.resources,resourceKey)?resourceMap.resources[resourceKey]:undefined:casting.resource || 'manual';
      if(casting.skillChoice?!Object.hasOwn(globalThis.RulesConfig.skillAbilities,skill):!ability)continue;
      if(!resource)continue;
      const ruleCasting={resource,...(casting.poolKinds?{poolKinds:clone(casting.poolKinds)}:{}),...(skill?{skill}:{}),...(casting.manualAlternative===true?{manualAlternative:true}:{})};
      spells.push({id:'feat-spell:'+source.id+':'+field.key+':'+id,entryId:id,name:entry.name,prepared:true,classId:'',featSource:source.id,castingAbility:ability,ruleCasting,notes:casting.notes || 'Granted by '+source.name+'. Use the granting rule’s costs and limits.'});
    }
    return spells;
  }
  function project(source,spec,ctx,helpers) {
    const definition=ruleFor(source,ctx),castingClassId=definition.castingClassId,effect={},proficiencies={armor:[],weapons:[],tools:[],languages:[]},weaponGroups=[],removedSkills=[],sacrificedSpells=[],grants=[],extraLists=[],spells=[],features=[],contextRules=[],vision=[],resources=[],actions=[];
    if(spec.blocked)return {effect,proficiencies,weaponGroups,removedSkills,sacrificedSpells,grants,extraLists,spells,features,contextRules,vision,resources,actions,castingClassId};
    const declarationId=target=>target.automationId || target.optionId || target.entryId || target.id;
    const projectedFacet=(target,name,context,projection)=>{const facet=facetFor(target,name,context);return facet?{...facet,declarationEntryId:declarationId(target),projection}:null;};
    const definitions=[{...definition,declarationEntryId:declarationId(source)},...globalThis.CharacterSelections?.projections(spec,source,ctx,projectedFacet,condition) || []];
    for(const rule of definitions.flatMap(item=>item.contextRules || []))if(condition(rule.when,source,ctx,spec.values)){
      const {when,...active}=clone(rule);contextRules.push({...active,source:source.id,sourceName:source.name});
    }
    for(const declaration of definitions)for(const rule of declaration.vision || [])if(condition(rule.when,source,ctx,spec.values)){
      const {when,...active}=clone(rule);vision.push({...active,source:source.id,sourceName:source.name,declarationEntryId:declaration.declarationEntryId,...(declaration.projection?{projection:clone(declaration.projection)}:{}),...(source.spellEntryId?{spellEntryId:source.spellEntryId}:{})});
    }
    for(const [key,destination,suffix] of [['resources',resources,'resource'],['actions',actions,'action']])for(const rule of definition[key] || [])if(condition(rule.when,source,ctx,spec.values)){
      const {when,...active}=clone(rule);destination.push({...active,id:source.id+':'+suffix+':'+rule.key,source:source.id,sourceName:source.name});
    }
    for(const [key,values] of Object.entries(definition.proficiencies || {}))proficiencies[key].push(...values);
    for(const item of definitions.flatMap(item=>item.effects || []))if(condition(item.when,source,ctx,spec.values)){
      if(item.proficiencies)for(const [key,values] of Object.entries(item.proficiencies))proficiencies[key].push(...values);
      else if(item.add)add(effect,item.add);
      else if(item.amountFrom){const score=Number((ctx.d.currentAbilities || ctx.d.abilities)[item.amountFrom.ability]);if(Number.isFinite(score))add(effect,{[item.target]:Math.floor((score-10)/2)});}
      else if(item.countFrom){const count=item.countFrom.basis==='classes'?(ctx.d.classProgressions?.length ?? (ctx.d.cls?1:0)):(ctx.d.eligibleArchetypes || []).length;add(effect,{[item.target]:count*(item.amount ?? 1)});}
      else for(const value of item.slot===undefined?spec.values[item.choice] || []:[spec.slots[item.choice]?.[item.slot]].filter(Boolean)){
        if(item.target.startsWith('proficiencies.'))proficiencies[item.target.slice('proficiencies.'.length)].push(value+(item.suffix || ''));
        else if(item.target==='weaponGroups')weaponGroups.push(value);
        else if(item.target==='removedSkills')removedSkills.push(value);
        else if(item.target==='sacrificedSpells')sacrificedSpells.push(value);
        else add(effect,{[item.target]:{[value]:item.amount}});
      }
    }
    for(const field of spec.fields)for(const id of spec.values[field.key] || [])add(effect,field.options.find(item=>item.id===id)?.effects);
    for(const [grantIndex,item] of (definition.grants || []).entries())if(condition(item.when,source,ctx,spec.values)){
      const unit=item.countByLevel?.filter(row=>row.level<=(source.classLevel ?? ctx.c.level)).at(-1)?.count ?? item.count;
      const count=unit*(item.perChoice?(spec.values[item.perChoice.choice] || []).filter(id=>id===item.perChoice.includes).length:1);
      const field=spec.fields.find(field=>field.key===item.from);
      if(item.select && field?.choiceType==='core-option'){
        for(const [index,id] of (spec.slots[item.from] || []).entries()){
          const target=field.options.find(option=>option.id===id);if(!target?.groupId || !count)continue;
          grants.push({groupId:target.groupId,count,allowed:[id],autoSelect:id,source:source.id,choiceKey:item.from,choiceSlot:field.storageSlots?.[index] ?? index,coreGroup:target.coreGroup});
        }
        continue;
      }
      const targets=item.groupId?[{groupId:item.groupId,id:'group:'+item.groupId,allowed:item.allowed}]:item.targetSource?[...helpers.sources(ctx)].filter(target=>target.automationId===item.targetSource || target.entryId===item.targetSource || target.id===item.targetSource).map(target=>({id:target.parent==='Feat' && item.targetChoice==='upgrade'?'feat:'+target.id:'source:'+target.id+':'+item.targetChoice,targetSource:target.id,targetChoice:item.targetChoice})):field?(spec.slots[item.from] || []).map((id,index)=>({option:field.options.find(option=>option.id===id),index})).filter(row=>row.option).map(row=>({...row.option,selectionSlot:row.index})):[];
      for(const target of targets){
        if(target.groupId)grants.push({groupId:target.groupId,count,allowed:target.allowed,source:source.id});
        else if(target.spell){
          const profile=ctx.metadata.spellProgressions.find(profile=>profile.entryId===globalThis.CharacterCasting.spellId(target.spell));
          const slot=field.storageSlots?.[target.selectionSlot] ?? target.selectionSlot;
          if(profile)grants.push({groupId:profile.id,count,source:source.id,slotOwner:JSON.stringify([source.id,grantIndex,slot])});
        }
        if(target.targetSource || target.id?.startsWith('feat:'))for(let index=0;index<count;index++)extraLists.push({target:target.id,targetSource:target.targetSource || target.id.slice(5),targetChoice:target.targetChoice || 'upgrade',source:source.id,sourceName:source.name,ownerKey:item.ownerKey==='source'?(index?source.id+':extra:'+index:source.id):source.id+':grant:'+grantIndex+':'+(target.selectionSlot || 0)+':'+index});
      }
    }
    spells.push(...grantedSpells(source,spec,ctx));
    for(const item of definition.featGrants || [])if(condition(item.when,source,ctx,spec.values)){
      const count=item.count*(item.perChoice?(spec.values[item.perChoice.choice] || []).filter(id=>id===item.perChoice.includes).length:1);if(!count)continue;
      const id=source.id+':feat-grant:'+item.key,groupId=id+':choices';
      const options=ctx.catalog.filter(section=>section.key==='feats').flatMap(section=>(section.entries || []).map(entry=>({id:entryId(section,entry),name:entry.name,details:entry.details,automation:entry.automation}))).filter(entry=>!item.noAbilityIncrease || !globalThis.CharacterFeats.grantsAbility(entry)).map(entry=>({...entry,repeatLimit:globalThis.CharacterFeats.repeatLimit(entry)}));
      features.push({id,name:item.label || 'Bonus feat from '+source.name,parent:source.name,classId:source.classId,classLevel:source.classLevel,level:source.level || 1,requiredLevel:source.level || 1,details:'',grantedBy:source.id,choices:[{id:groupId,label:item.label || 'Bonus feat',kind:'feat',count,options}]});
    }
    return {effect,proficiencies,weaponGroups,removedSkills,sacrificedSpells,grants,extraLists,spells,features,contextRules,vision,resources,actions,castingClassId};
  }
  function safeGrants(extraLists,grants,sources,groups=[]) {
    const graph=new Map(),edges=[...extraLists.map(item=>({item,target:item.targetSource || item.target?.slice(5)})),...grants.map(item=>({item,target:item.groupId}))];
    const link=(from,to)=>{if(!graph.has(from))graph.set(from,new Set());graph.get(from).add(to);};
    for(const source of sources)if(source.groupId)link(source.groupId,source.id);
    for(const group of groups){
      if(group.requiresChoice)link(group.requiresChoice.groupId,group.id);
      if(group.grantedBy)link(group.grantedBy,group.id);
    }
    for(const edge of edges)if(edge.target)link(edge.item.source,edge.target);
    const reaches=(from,to,seen=new Set())=>{if(from===to)return true;if(seen.has(from))return false;seen.add(from);return [...(graph.get(from) || [])].some(next=>reaches(next,to,seen));};
    const blocked=new Set(edges.filter(edge=>edge.target && reaches(edge.target,edge.item.source)).map(edge=>edge.item));
    return {extraLists:extraLists.filter(item=>!blocked.has(item)),grants:grants.filter(item=>!blocked.has(item)),blocked:[...blocked],warnings:blocked.size?['Circular upgrade grants were ignored. Review the granting rules and selected targets.']:[]};
  }
  function spellModifiers(source,spec,ctx,targetId) {
    const result={attack:0,save:0,notes:[]};if(spec.blocked)return result;
    for(const row of spec.spellModifiers ?? (ruleFor(source,ctx)?.spellModifiers || []))if((spec.values[row.targetChoice] || []).includes(targetId) && condition(row.when,source,{...ctx,targetFields:spec.fields},spec.values)){
      result.attack+=row.attack || 0;result.save+=row.save || 0;result.notes.push(...row.notes || []);
    }
    return result;
  }
  globalThis.CharacterAutomation=Object.freeze({ruleFor,facetFor,hasMechanics,condition,specification,project,safeGrants,prerequisites,effectSummary,ownedTargets,spellModifiers,grantedSpells});
})();
