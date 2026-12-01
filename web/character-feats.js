"use strict";

// Audited feat choices. This module records source-defined decisions; it never
// rewrites catalog rules or assumes a situational trigger has happened.
(() => {
  const abilityNames=globalThis.RulesConfig.abilityNames;
  const codes=Object.keys(abilityNames),mental=['int','wis','cha'],physical=['str','dex','con'];
  const clone=value=>JSON.parse(JSON.stringify(value));
  const prose=value=>typeof value==='string'?value:Array.isArray(value)?value.map(prose).join('\n'):value && typeof value==='object'?Object.values(value).map(prose).join('\n'):'';
  const option=(id,name,details='')=>({id,name,details});
  const idOf=entry=>entry.entryId || globalThis.RuleIdentity.entryId('spells',entry);
  function fieldSelection(field,saved,locks={}) {
    if(!field)return {slots:[],values:[],inactive:[]};
    const raw=field.locked?[locks[field.key] || '']:saved[field.key] || [],seen=new Map();
    const active=new Map(),slots=Array.from({length:field.count},(_,index)=>{
      const storage=field.storageSlots?.[index] ?? index,value=raw[storage] || '';
      const item=field.options?.find(item=>item.id===value),limit=item?.repeatLimit ?? (field.repeat?100:1);
      if(!value || field.excludedValues?.includes(value) || field.includedValues!==undefined && !field.includedValues.includes(value) || (field.type==='text'?!value.trim():!item) || (seen.get(value) || 0)>=limit)return '';
      seen.set(value,(seen.get(value) || 0)+1);active.set(storage,value);return value;
    });
    let changed;do{changed=false;for(const [index,value] of slots.entries())if(value && !(field.options?.find(item=>item.id===value)?.requires || []).every(required=>slots.includes(required))){active.delete(field.storageSlots?.[index] ?? index);slots[index]='';changed=true;}}while(changed);
    return {slots,values:slots.filter(Boolean),inactive:raw.filter((value,index)=>value && active.get(index)!==value)};
  }
  function fieldSelections(fields,saved,locks={}) {
    const result={slots:{},values:{},inactive:{}};
    for(const field of fields){const selection=fieldSelection(field,saved,locks);for(const key of Object.keys(result))result[key][field.key]=selection[key];}
    return result;
  }
  function upgradeStorage(saved,slotSources,key='upgrade') {
    const owners=saved[key+'-sources'] || [],raw=saved[key] || [],used=new Set();
    if(!owners.some(Boolean))return slotSources.map((_,index)=>index);
    return slotSources.map(source=>{
      let index=owners.findIndex((owner,index)=>owner===source && !used.has(index));
      if(index<0){index=0;while(used.has(index) || owners[index] || raw[index])index++;}
      used.add(index);return index;
    });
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
  function upgradeTargets(ctx,exclude='') {
    const targets=[];
    function grantsFeat(item,seen=new Set()) {
      if(item.grantsFeat || ['bard:Deep past','new-tricks'].includes(item.choiceModel))return true;
      return (item.choiceGrants || []).some(grant=>{if(seen.has(grant.groupId))return false;const next=new Set(seen).add(grant.groupId),group=ctx.d.choices.find(group=>group.id===grant.groupId);return !group || group.kind==='feat' || group.options.some(option=>grantsFeat(option,next));});
    }
    for(const group of ctx.d.choices || []) {
      if(group.kind==='feat' || group.automatic || group.spellEntryId || /ability.score.improvement|mark.*reward/i.test(group.featureName))continue;
      for(const root of group.options.filter(item=>group.selected.includes(item.id))) {
        const descendants=group.options.filter(item=>!grantsFeat(item) && item.id!==root.id && (item.requires || []).includes(root.id));
        if(descendants.length)targets.push({...option('tree:'+root.id,group.parent+': '+root.name,root.ownDetails ?? ''),groupId:group.id,allowed:descendants.map(item=>item.id)});
      }
      const feature=ctx.d.features.find(feature=>feature.id===group.featureId),prefix=prose(feature?.details).split(/\n\s*\*/)[0];
      if(/\b(?:choose|pick|gain|learn) (?:any )?(?:\d+|one|two|three|four|five|six|an?) (?:[\w-]+ ){0,3}upgrades?\b|upgrade from (?:the|this) list|\bchoose (?:one|1)\s*(?:[:.]|$|from (?:the|this) list)/i.test(prefix) && !/\b(?:choose|pick)[^.\n]*abilit(?:y|ies)\b/i.test(prefix)) {
        // The list defines eligibility, not its currently unused options. Removing
        // a chosen option here would revoke the very bonus slot that selected it.
        const allowed=group.options.filter(item=>!grantsFeat(item)).map(item=>item.id);
        if(allowed.length)targets.push({...option('group:'+group.id,group.parent+': '+group.featureName,prefix),groupId:group.id,allowed});
      }
    }
    for(const row of new Map((ctx.knownSpellRows || ctx.c.spells || []).map(row=>[row.entryId,row])).values()) {
      if(ctx.d.featPlan?.sacrificedSpells?.includes(row.entryId))continue;
      const entry=ctx.spells.find(entry=>idOf(entry)===row.entryId);
      if(globalThis.CharacterCasting.spellInfo(entry).cantrip && ctx.metadata.spellProgressions?.some(profile=>profile.entryId===row.entryId && profile.options.length))targets.push({...option('spell:'+row.entryId,'Cantrip: '+entry.name),spell:entry});
    }
    targets.push(...declaredTargets(ctx,exclude));
    return targets;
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
          const legacyChoiceId=owned&&group.selected.filter(value=>value===id).length===1?base+':slot:-1':undefined;
          found.push({id:sourceId,...(legacyChoiceId?{legacyChoiceId}:{}),...(origin?.source?{grantedBy:origin.source}:{}),entryId:id,automationId:item.automationId,name:item.name,...(item.displayName?{displayName:item.displayName}:{}),parent:'Feature',owner:group.parent,classId:group.classId,classLevel:group.classLevel,choiceModel:item.choiceModel,groupId:group.id,optionId:id,occurrence,slot:owned?selectedSlot:slot,occultChoice:group.parent==='Occultist' && /^(?:Extra )?(?:Mark|Reward)$/.test(group.label),level:origin?.level ?? group.level,details:item.ownDetails ?? item.details});
        }
      }
    }
    return found;
  }
  function declaredTargets(ctx,exclude='') {
    const targets=[];
    for(const source of ctx.ownedSources || [...ctx.d.features,...ctx.selectedSources]){
      if(source.id===exclude)continue;
      const definition=globalThis.CharacterAutomation?.ruleFor(source,ctx);if(!definition)continue;
      for(const field of definition.choices || [])if(field.upgradeable && globalThis.CharacterAutomation.condition(field.when,source,ctx,ctx.c.build.featChoices[source.id] || {})){
        const id=source.parent==='Feat' && field.key==='upgrade'?'feat:'+source.id:'source:'+source.id+':'+field.key;
        targets.push({...option(id,(source.parent==='Feat'?'Feat: ':'')+source.name+(field.key==='upgrade'?'':' — '+field.label)),featId:source.parent==='Feat'?source.id:undefined,targetSource:source.id,targetChoice:field.key});
      }
    }
    return targets;
  }
  function abilityTargets(ctx,source,mode=source.choiceModel==='new-tricks'?'earlier-archetype':'ancestry-or-feat',baseFeature='Ranger training') {
    const targets=[];
    for(const group of ctx.d.choices) {
      if(group.kind==='feat' || group.automatic || group.spellEntryId || group.id===source.groupId || /ability.score.improvement|mark.*reward/i.test(group.featureName))continue;
      const sourceOwner=ctx.d.eligibleArchetypes.find(owner=>owner.name===source.owner),sourceClass=ctx.metadata.classes.find(owner=>owner.id===source.classId);
      if(mode==='earlier-archetype' && !(group.parent===sourceClass?.name && group.featureName===baseFeature || ctx.d.eligibleArchetypes.some(owner=>owner.name===group.parent && owner.minLevel<(sourceOwner?.minLevel || source.level))))continue;
      if(mode==='ancestry-or-feat' && group.parent===sourceClass?.name)continue;
      const allowed=group.options.filter(item=>!item.choiceGrants?.some(grant=>grant.groupId===source.groupId) && !['bard:Deep past','new-tricks'].includes(item.choiceModel)).map(item=>item.id);
      if(allowed.length)targets.push({...option('group:'+group.id,group.parent+': '+group.featureName),groupId:group.id,allowed});
    }
    if(mode==='ancestry-or-feat')targets.push(...declaredTargets(ctx,source.id).filter(target=>target.featId));
    return targets;
  }
  const automationHelpers={selection:fieldSelection,storage:upgradeStorage,sources:ctx=>ctx.ownedSources || [],targets:(ctx,source,mode,field)=>mode==='upgrades'?upgradeTargets(ctx,source.id):abilityTargets(ctx,source,mode,field?.baseFeature)};
  function context(c,d,catalog,metadata) {
    const spells=catalog.filter(section=>section.key==='spells').flatMap(section=>section.entries || []);
    const weapons=catalog.filter(section=>section.key==='items').flatMap(section=>section.entries || []).filter(entry=>entry.details?.damage);
    const weaponGroups=[...new Set(weapons.map(entry=>entry.group))].sort();
    const selectedSources=choiceSources(d),activeSource=id=>d.features.some(feature=>feature.id===id) || selectedSources.some(source=>source.id===id);const knownSpellRows=[...new Map([...c.spells,...(d.featPlan?.spells || [])].map(row=>[row.id,row])).values()].filter(row=>(!row.classId || (d.classProgressions?d.classProgressions.some(owner=>owner.id===row.classId):row.classId===d.cls?.id)) && (!row.featSource || activeSource(row.featSource) && (!d.featPlan?.spells || d.featPlan.spells.some(grant=>grant.id===row.id))));
    return {c,d,catalog,metadata,spells,weapons,weaponGroups,knownSpellRows,selectedSources};
  }
  function specification(feat,ctx) {
    const declared=globalThis.CharacterAutomation?.specification(feat,ctx,automationHelpers);if(declared)return trainingSpecification(feat,declared,ctx);
    const saved=ctx.c.build.featChoices?.[feat.id] || {},fields=[],notes=[];
    const picks=key=>fieldSelection(fields.find(field=>field.key===key),saved).values,get=key=>picks(key)[0] || '';
    const add=(key,label,options,count=1,type='select')=>fields.push({key,label,options,count,type});
    if(feat.name==='Bolt-stacking') {add('crossbow','Maintained personal crossbow',ctx.c.inventory.filter(row=>/crossbow/i.test(row.name)).map(row=>option(row.id,row.name)));add('bolt-benefit','Crossbow benefit',[option('bolt','Load one extra bolt per reload'),option('capacity','Capacity +3')]);}
    for(const field of fields)if(field.key==='expert-tool')field.optional=true;
    const selection=fieldSelections(fields,saved),{values}=selection,missing=[];
    for(const field of fields) {
      if(!field.optional && values[field.key].length<field.count && !(field.key==='expertise' && values['expert-tool']?.[0]?.trim()))missing.push(field.label);
    }
    return {fields,...selection,notes,missing};
  }
  function spellUpgrades(entry,ctx) {
    const profile=ctx.metadata.spellProgressions?.find(profile=>profile.entryId===idOf(entry));if(profile)return profile.options.map(item=>option(item.id,item.name,item.details));
    const raw=entry?.details?.upgrades;
    const values=Array.isArray(raw)?raw:typeof raw==='object'?Object.entries(raw).map(([key,value])=>key+': '+prose(value)):String(raw || '').split(/\n\s*\*\s*|\n/).filter(Boolean);
    return values.map((value,index)=>option(String(index),prose(value)));
  }
  const featureNames=new Set(['Arcane intuition','Outcast house descendant','Magical gift','Occult birth','Saved by order','Noble-line','Enchanted birth','cryptic cyphers','Resistance to two types of damage of choice.','All your damage-dealing effects and attacks deal an extra 1d4 of a damage type of your choice. The type chosen cannot be changed.','Expertise with a skill that you are proficient with.','-1 to social skill checks (Subject to GM.)','-1 to physical skill checks (Subject to GM.)','-1 to mental skill checks (Subject to GM.)']);
  function featureSpecification(source,ctx) {
    if(source.legacyChoiceId&&!ctx.c.build.featChoices?.[source.id]&&ctx.c.build.featChoices?.[source.legacyChoiceId])ctx={...ctx,c:{...ctx.c,build:{...ctx.c.build,featChoices:{...ctx.c.build.featChoices,[source.id]:ctx.c.build.featChoices[source.legacyChoiceId]}}}};
    const declared=globalThis.CharacterAutomation?.specification(source,ctx,automationHelpers);if(declared)return trainingSpecification(source,declared,ctx);
    const saved=ctx.c.build.featChoices?.[source.id] || {},fields=[],missing=[],locks=ctx.c.build.choiceLocks?.[source.id] || {},get=key=>fieldSelection(fields.find(field=>field.key===key),saved,locks).values[0] || '';
    const add=(key,label,options,count=1,repeat=false)=>fields.push({key,label,options,count,type:'select',repeat});
    const pick=(key,label,level,traditions=globalThis.RulesConfig.traditionIds,extra=()=>true)=>add(key,label,ctx.spells.filter(entry=>{const info=globalThis.CharacterCasting.spellInfo(entry);return info.level===level && traditions.includes(info.tradition) && extra(entry);}).map(entry=>option(idOf(entry),entry.name)));
    const name=source.name,model=source.choiceModel,allSkills=Object.keys(globalThis.CharacterRules.skillAbilities),damageTypes=['bludgeoning','piercing','slashing','fire','cold','acid','lightning','sonic','poison','necrotic','radiant','psychic','force'];
    const text=(key,label,count=1)=>fields.push({key,label,options:[],count,type:'text'});
    if(model==='bard:Jack of all trades')add('ability','Ability score +1',codes.map(code=>option(code,abilityNames[code])));
    if(model==='bard:Extra proficiencies')for(let n=0;n<2;n++){add('training-kind-'+n,'Proficiency type '+(n+1),['skill','language','instrument','tool'].map(name=>option(name,name)));if(get('training-kind-'+n)==='skill')add('training-'+n,'Skill '+(n+1),allSkills.filter(name=>!ctx.d.skillRanks[name]).map(name=>option(name,name)));else if(get('training-kind-'+n))text('training-'+n,'New proficiency '+(n+1));}
    if(model==='experience:4'){const counts=['arcane','mystic','oath','occult'].map(kind=>[kind,ctx.knownSpellRows.filter(row=>{const grant=ctx.selectedSources.find(item=>item.id===row.featSource);if(row.featSource===source.id || grant?.groupId===source.groupId && grant.slot>=source.slot)return false;const entry=ctx.spells.find(entry=>idOf(entry)===row.entryId),info=globalThis.CharacterCasting.spellInfo(entry);return info.cantrip && info.tradition===kind;}).length]),minimum=Math.min(...counts.map(row=>row[1])),traditions=counts.filter(row=>row[1]===minimum).map(row=>row[0]);add('learning','Learn', [option('cantrip','Cantrip from a least-known tradition'),...(traditions.length===4?[option('hex','Major hex')]:[])]);if(get('learning')==='cantrip')pick('learn-cantrip','Cantrip',0,traditions);if(get('learning')==='hex')add('learn-hex','Major hex',ctx.spells.filter(entry=>entry.group==='Major hexes').map(entry=>option(idOf(entry),entry.name)));}
    if(model==='cantrip-mastery')add('cantrip','Owned arcane cantrip',ctx.spells.filter(entry=>ctx.knownSpellRows.some(row=>row.entryId===idOf(entry)) && globalThis.CharacterCasting.spellInfo(entry).cantrip && globalThis.CharacterCasting.spellInfo(entry).tradition==='arcane').map(entry=>option(idOf(entry),entry.name)));
    if(model==='parody'){
      pick('learn-cantrip','Parody cantrip',0);const entry=ctx.spells.find(entry=>idOf(entry)===get('learn-cantrip')),tradition=globalThis.CharacterCasting.spellInfo(entry).tradition;
      const selected=ctx.d.choices.filter(group=>group.featureId===source.id).flatMap(group=>group.selected.map(id=>group.options.find(item=>item.id===id)?.name || ''));
      const abilities=[...(tradition==='arcane'?['int']:tradition==='occult'?['int','cha']:['wis']),...(selected.some(name=>/use charisma as/.test(name))?['cha']:[]),...(selected.some(name=>/use constitution as/.test(name)) && /verbal/i.test(entry?.details?.components || '') && !/somatic|material/i.test(entry?.details?.components || '')?['con']:[]),...(selected.some(name=>/use dexterity as/.test(name)) && /somatic/i.test(entry?.details?.components || '') && !/verbal|material/i.test(entry?.details?.components || '')?['dex']:[])];
      if(entry)add('casting-ability','Parody casting ability',[...new Set(abilities)].map(code=>option(code,abilityNames[code])));
    }
    if(source.occultChoice){
      if(name.startsWith('Resistance to two'))add('resistances','Two damage resistances',damageTypes.map(name=>option(name,name)),2);
      if(name.startsWith('All your damage-dealing')){add('damage-type','Permanent extra-damage type',damageTypes.map(name=>option(name,name)));fields.at(-1).immutable=true;fields.at(-1).locked=!!ctx.c.build.choiceLocks?.[source.id]?.['damage-type'];}
      if(name.startsWith('Expertise with a skill'))add('expertise','Skill already proficient at this grant',Object.keys(ctx.d.skillRanks).filter(name=>ctx.d.skillRanks[name]>=1).map(name=>option(name,name)));
      if(/skill checks/.test(name)){add('skill-scope','Checks affected by the mark',[option('standard','Use the normal ability-based skill categories'),option('custom','Record the GM’s affected skills')]);if(get('skill-scope')==='custom')fields.push({key:'mark-skills',label:'GM’s affected sheet skills, separated by commas',options:[],count:1,type:'text'});}
    }
    if(!source.occultChoice && name==='cryptic cyphers')add('insights','Cypher insights obtained',Array.from({length:61},(_,n)=>option(String(n),String(n))));
    if(!source.occultChoice && name==='Magical gift')add('gift-kind','Magical gift',[option('cantrip','Cantrip'),option('hex','Minor hex')]);
    if(!source.occultChoice && (name==='Outcast house descendant' || name==='Magical gift' && get('gift-kind')==='hex'))add('learn-hex','Granted minor hex',ctx.spells.filter(entry=>entry.group==='Minor hexes').map(entry=>option(idOf(entry),entry.name)));
    else if(!model && !source.occultChoice && (name!=='Magical gift' || get('gift-kind')) && (name!=='cryptic cyphers' || Number(get('insights'))>=3))pick('learn-cantrip','Granted cantrip',0,name==='Arcane intuition'?['arcane']:name==='cryptic cyphers'?['occult']:name==='Occult birth'?['mystic','occult']:name==='Saved by order'?['oath']:globalThis.RulesConfig.traditionIds,entry=>name!=='Noble-line' || /divination|illusion|enchantment/i.test(prose(entry.details.types)));
    if(name==='Arcane intuition' && !model)add('racial-upgrades','Ancestry upgrade at levels 1 / 5 / 9',[option('duration','Associated duration +1 turn'),option('save','Associated save DC +1'),option('attack','Associated attacks +1'),option('own','Upgrade from the cantrip’s own list')],[1,5,9].filter(level=>level<=ctx.c.level).length,true);
    if(name==='Enchanted birth'){pick('learn-first','First 1st-level spell',1);if(ctx.c.level>=3)pick('learn-third','Extra 1st-level spell at level 3',1);if(ctx.c.level>=5)pick('learn-fifth','2nd-level spell at level 5',2);if(ctx.c.level>=7)pick('learn-seventh','3rd-level spell at level 7',3);}
    const selection=fieldSelections(fields,saved,locks),{values}=selection;
    for(const field of fields)if(!field.optional && values[field.key].length<field.count)missing.push(field.label);
    if(model==='bard:Extra proficiencies' && values['training-kind-0']?.[0]===values['training-kind-1']?.[0] && values['training-0']?.[0]?.toLowerCase()===values['training-1']?.[0]?.toLowerCase() && values['training-1']?.length){values['training-1']=[];selection.slots['training-1']=[''];missing.push('A different second proficiency');}
    return {fields,...selection,missing,notes:['These choices belong to this feature. Its spell costs and conditions remain governed by the source text.']};
  }
  function plan(c,d,catalog,metadata) {
    const ctx=context(c,d,catalog,metadata),effects=[],grants=[],proficiencies={armor:[],weapons:[],tools:[],languages:[]},weaponGroups=[],removedSkills=[],notes={},spells=[],specs={},sacrificedSpells=[],training=[],features=[],contextRules=[],resources=[],actions=[];
    const feats=(d.features || []).filter(feature=>feature.parent==='Feat'),sources=[...feats];
    sources.push(...d.features.filter(feature=>feature.parent!=='Feat' && (feature.choiceModel || globalThis.CharacterAutomation?.ruleFor(feature,ctx))).map(feature=>({...feature,owner:feature.parent,parent:feature.parent==='Background'?'Background':'Feature',level:feature.requiredLevel ?? feature.level})));
    sources.push(...choiceSources(d).filter(source=>source.choiceModel || featureNames.has(source.name) || globalThis.CharacterAutomation?.ruleFor(source,ctx)));
    const acquisitionSources=new Map(sources.map(source=>[source.id,source])),originalOrder=new Map(sources.map((source,index)=>[source.id,index]));
    const acquisitionOwner=source=>{const visited=new Set();while(source.grantedBy&&acquisitionSources.has(source.grantedBy)&&!visited.has(source.id)){visited.add(source.id);source=acquisitionSources.get(source.grantedBy);}return source;};
    sources.sort((a,b)=>{const ownerA=acquisitionOwner(a),ownerB=acquisitionOwner(b);return (a.level ?? 1)-(b.level ?? 1)||Number(ownerA.parent==='Feat')-Number(ownerB.parent==='Feat')||originalOrder.get(ownerA.id)-originalOrder.get(ownerB.id)||originalOrder.get(a.id)-originalOrder.get(b.id);});
    const sourceOrder=new Map(sources.map((source,index)=>[source.id,index]));
    // Unsourced saved answer arrays predate chronological projection. Allocate
    // their bonus slots in the historical source order before recording owners.
    const allocationOrder=items=>items.slice().sort((a,b)=>(originalOrder.get(a.source) ?? Infinity)-(originalOrder.get(b.source) ?? Infinity));
    ctx.ownedSources=sources;ctx.extraLists=d.featPlan?.extraLists || [];
    const preliminary=sources.filter(source=>globalThis.CharacterAutomation?.ruleFor(source,ctx)).map(source=>globalThis.CharacterAutomation.project(source,globalThis.CharacterAutomation.specification(source,ctx,automationHelpers),ctx,automationHelpers));
    const proposedLists=allocationOrder(preliminary.flatMap(item=>item.extraLists)),proposedGrants=allocationOrder(preliminary.flatMap(item=>item.grants));
    let safe=globalThis.CharacterAutomation?.safeGrants(proposedLists,proposedGrants,sources,d.choices) || {extraLists:[],warnings:[],blocked:[]};
    const blocked=new Set(),grantKey=grant=>JSON.stringify([grant.source,grant.targetSource || grant.groupId,grant.targetChoice || '']);
    const grantWarnings=new Set(safe.warnings);
    for(let pass=0;pass<=sources.length;pass++){
      for(const grant of safe.blocked || [])blocked.add(grantKey(grant));
      ctx.extraLists=safe.extraLists;
      const projected=sources.filter(source=>globalThis.CharacterAutomation?.ruleFor(source,ctx)).map(source=>globalThis.CharacterAutomation.project(source,globalThis.CharacterAutomation.specification(source,ctx,automationHelpers),ctx,automationHelpers));
      const next=globalThis.CharacterAutomation?.safeGrants(allocationOrder(projected.flatMap(item=>item.extraLists).filter(grant=>!blocked.has(grantKey(grant)))),allocationOrder(projected.flatMap(item=>item.grants).filter(grant=>!blocked.has(grantKey(grant)))),sources,d.choices) || safe;
      for(const warning of next.warnings)grantWarnings.add(warning);
      const stable=JSON.stringify(next.extraLists)===JSON.stringify(safe.extraLists);safe=next;if(stable)break;
    }
    const extraLists=safe.extraLists,moreTargets=extraLists.map(grant=>grant.target);ctx.moreTargets=moreTargets;ctx.extraLists=extraLists;
    const listSlots=new Map();for(const grant of extraLists){const target=sources.find(source=>source.id===grant.targetSource),definition=target && globalThis.CharacterAutomation.ruleFor(target,ctx),field=definition?.choices.find(field=>field.key===grant.targetChoice),base=field?.countByLevel?.filter(row=>row.level<=(target.classLevel ?? c.level)).at(-1)?.count ?? field?.count ?? 1;grant.slot=base+(listSlots.get(grant.target) || 0);listSlots.set(grant.target,(listSlots.get(grant.target) || 0)+1);}
    const finalLists=[];
    for(const feat of sources) {
      const trainingBase=d.trainingBase?.levels?.filter(row=>row.level<=(feat.level ?? 1)).at(-1);
      const scopedSkills={...(trainingBase?.skills || d.trainingBase?.skills || d.skillRanks)},scopedProficiencies={...(trainingBase?.proficiencies || d.baseProficiencies || d.proficiencies)},projectionProficiencies={...scopedProficiencies},scopedGroups=[...(c.build.weaponGroups || [])],scopedAbilities={...d.trainingBase?.abilities || c.abilities};
      for(const item of d.trainingBase?.effects || [])if(item.level<=(feat.level ?? 1) && !item.projected && item.sourceFeat!==feat.id && (!sourceOrder.has(item.sourceFeat) || sourceOrder.get(item.sourceFeat)<sourceOrder.get(feat.id))){for(const [skill,rank] of Object.entries(item.effect.skills || {}))scopedSkills[skill]=Math.max(scopedSkills[skill] || 0,rank);applyAbilityEffects(scopedAbilities,item.effect);}
      for(const item of effects)if(item.level<=(feat.level ?? 1)){for(const [skill,rank] of Object.entries(item.effect.skills || {}))scopedSkills[skill]=Math.max(scopedSkills[skill] || 0,rank);applyAbilityEffects(scopedAbilities,item.effect);}
      for(const item of training.filter(item=>item.level<=(feat.level ?? 1))){mergeTraining(scopedProficiencies,item.acquisitionProficiencies || item.proficiencies);mergeTraining(projectionProficiencies,item.proficiencies);scopedGroups.push(...item.weaponGroups);for(const skill of item.removedSkills)scopedSkills[skill]=0;}
      const specCtx={...ctx,d:{...d,currentAbilities:d.abilities,abilities:scopedAbilities,skillRanks:scopedSkills,proficiencies:scopedProficiencies,trainingProjectionProficiencies:projectionProficiencies,weaponGroups:scopedGroups}},before={groups:weaponGroups.length,removed:removedSkills.length,profs:Object.fromEntries(Object.entries(proficiencies).map(([key,values])=>[key,values.length]))};
      const spec=feat.parent==='Feat'?specification(feat,specCtx):featureSpecification(feat,specCtx),value=key=>spec.values[key]?.[0] || '',effect={};
      specs[feat.id]=spec;notes[feat.id]=spec.fields.flatMap(field=>(spec.values[field.key] || []).map(id=>field.label+': '+(field.options.find(item=>item.id===id)?.name || id)));
      if(spec.automation){
        const projected=globalThis.CharacterAutomation.project(feat,spec,specCtx,automationHelpers);
        const acquisitionProficiencies=clone(projected.proficiencies),progressionTraining=projectTraining(feat,spec,specCtx,projected);
        for(const [key,values] of Object.entries(progressionTraining))acquisitionProficiencies[key].push(...values);
        const summary=globalThis.CharacterAutomation.effectSummary(projected.effect);
        spec.notes.push(...summary);notes[feat.id].push(...summary);
        for(const [key,values] of Object.entries(projected.proficiencies))proficiencies[key].push(...values);
        weaponGroups.push(...projected.weaponGroups);removedSkills.push(...projected.removedSkills);
        sacrificedSpells.push(...projected.sacrificedSpells);contextRules.push(...projected.contextRules || []);resources.push(...projected.resources || []);actions.push(...projected.actions || []);
        grants.push(...projected.grants);finalLists.push(...projected.extraLists);spells.push(...projected.spells);features.push(...projected.features);
        effects.push({effect:projected.effect,level:feat.level || 1,sourceFeat:feat.id,sourceName:feat.name,classId:feat.classId,...(projected.castingClassId?{castingClassId:projected.castingClassId}:{}),automation:true});
        training.push({source:feat.id,level:feat.level || 1,proficiencies:projected.proficiencies,acquisitionProficiencies,weaponGroups:projected.weaponGroups,removedSkills:projected.removedSkills});
        continue;
      }
      if(value('ability'))effect.abilities={...effect.abilities,[value('ability')]:(effect.abilities?.[value('ability')] || 0)+1};
      const addSkills=(names,n=1)=>{effect.skillBonuses ||= {};for(const name of names)effect.skillBonuses[name]=(effect.skillBonuses[name] || 0)+n;};
      if(feat.choiceModel==='bard:Jack of all trades')addSkills(Object.keys(globalThis.CharacterRules.skillAbilities).filter(name=>!scopedSkills[name]));
      if(feat.choiceModel==='bard:Extra proficiencies')for(let n=0;n<2;n++){const kind=value('training-kind-'+n),name=value('training-'+n);if(!name)continue;if(kind==='skill')effect.skills={...effect.skills,[name]:1};else proficiencies[kind==='language'?'languages':'tools'].push(name);}
      if(feat.occultChoice){if(spec.values.resistances?.length)effect.resistances=spec.values.resistances;if(value('expertise'))effect.skills={[value('expertise')]:2};if(value('damage-type'))effect.extraDamage=[{dice:'1d4',type:value('damage-type')}];if(value('skill-scope')){const category=/social/.test(feat.name)?['cha']:/physical/.test(feat.name)?physical:mental,affected=value('skill-scope')==='standard'?Object.keys(globalThis.CharacterRules.skillAbilities).filter(skill=>category.includes(globalThis.CharacterRules.skillAbilities[skill])):value('mark-skills').split(',').map(name=>Object.keys(globalThis.CharacterRules.skillAbilities).find(skill=>skill.toLowerCase()===name.trim().toLowerCase())).filter(Boolean);addSkills(affected,-1);}}
      if(['parody','cantrip-mastery'].includes(feat.choiceModel)){
        const profile=metadata.spellProgressions.find(profile=>profile.entryId===(value('cantrip') || value('learn-cantrip'))),featureId=feat.choiceModel==='parody'?feat.id:d.choices.find(group=>group.id===feat.groupId)?.featureId;
        const count=(feat.choiceModel==='cantrip-mastery'?2:0)+d.choices.filter(group=>group.featureId===featureId && (feat.choiceModel==='parody' || group.requiresChoice?.optionId===feat.optionId)).reduce((total,group)=>total+group.selected.filter(id=>/upgrade the cantrip an additional time/i.test(group.options.find(option=>option.id===id)?.name || '')).length,0);
        if(profile?.options.length && count)grants.push({groupId:profile.id,count,source:feat.id});
      }
      if(feat.parent==='Feature'){const entryId=value('learn-cantrip') || value('learn-hex'),profile=metadata.spellProgressions.find(profile=>profile.entryId===entryId),count=(spec.values['racial-upgrades'] || []).filter(key=>key==='own').length+(feat.name==='Outcast house descendant' && c.level>=2?1:0);if(profile && count)grants.push({groupId:profile.id,count,source:feat.id});}
      for(const field of spec.fields.filter(field=>field.key.startsWith('learn-') || field.key.startsWith('hex-')))for(const entryId of spec.values[field.key] || []) {
        const entry=ctx.spells.find(entry=>idOf(entry)===entryId);if(entry)spells.push({id:(feat.name==='cryptic cyphers'?c.spells.find(row=>row.entryId===entryId && !row.classId && (!row.featSource || row.featSource===feat.id))?.id:'') || 'feat-spell:'+feat.id+':'+field.key+':'+entryId,entryId,name:entry.name,prepared:true,classId:'',featSource:feat.id,progressionMode:feat.name==='cryptic cyphers'?'cypher':'level',manualUpgrades:feat.name==='cryptic cyphers'?Math.min(5,Math.max(0,Math.floor((Number(value('insights'))-3)/3))):0,castingAbility:value('casting-ability') || (/^(?:bard|sorcerer):/.test(feat.choiceModel || '')?'cha':feat.name==='cryptic cyphers'?(ctx.d.castingAbility || 'int'):feat.name==='Occult birth'?'con':feat.name==='Noble-line'?'cha':feat.name==='Arcane intuition'?mental.reduce((best,key)=>ctx.d.abilities[key]>ctx.d.abilities[best]?key:best,'int'):'wis'),notes:'Granted by '+feat.name+'. Use the granting rule’s costs, casting ability and limits.'});
      }
      training.push({source:feat.id,level:feat.level || 1,proficiencies:Object.fromEntries(Object.entries(proficiencies).map(([key,values])=>[key,values.slice(before.profs[key])])),weaponGroups:weaponGroups.slice(before.groups),removedSkills:removedSkills.slice(before.removed)});
      effects.push({effect,level:feat.level || 1,sourceFeat:feat.id,classId:feat.classId});
    }
    const finalSafe=globalThis.CharacterAutomation?.safeGrants(allocationOrder(finalLists.filter(grant=>!blocked.has(grantKey(grant)))),allocationOrder(grants.filter(grant=>!blocked.has(grantKey(grant)))),sources,d.choices) || {extraLists,grants,warnings:[]};
    const finalSlots=new Map();for(const grant of finalSafe.extraLists){grant.slot=(specs[grant.targetSource]?.fields.find(field=>field.key===grant.targetChoice)?.baseCount ?? 1)+(finalSlots.get(grant.target) || 0);finalSlots.set(grant.target,(finalSlots.get(grant.target) || 0)+1);}
    const result={effects,grants:finalSafe.grants,proficiencies,weaponGroups,removedSkills,notes,spells,specs,moreTargets,extraLists:finalSafe.extraLists,sources,sacrificedSpells,training,features,contextRules,resources,actions,warnings:[...new Set([...grantWarnings,...finalSafe.warnings])]};
    result.signature=JSON.stringify({effects,grants:result.grants,proficiencies,training,weaponGroups,removedSkills,notes,spells,sacrificedSpells,extraLists:result.extraLists,features,contextRules,resources,actions,warnings:result.warnings});return result;
  }
  function spellModifiers(c,d,entry) {
    const entryId=idOf(entry),result={attack:0,save:0,notes:[]},modifierContext={c,d,spells:[entry],knownSpellRows:[...c.spells,...(d.featPlan?.spells || [])],metadata:{},catalog:[]};
    for(const feat of d.featPlan?.sources || d.features.filter(item=>item.parent==='Feat')) {
      const spec=d.featPlan?.specs[feat.id];if(!spec)continue;const value=key=>spec.values[key]?.[0];
      const declared=globalThis.CharacterAutomation?.spellModifiers(feat,spec,modifierContext,entryId);if(declared){result.attack+=declared.attack;result.save+=declared.save;result.notes.push(...declared.notes);}if(spec.automation)continue;
      if(value('learn-cantrip')===entryId && feat.parent==='Feature'){const upgrades=spec.values['racial-upgrades'] || [];result.attack+=upgrades.filter(key=>key==='attack').length;result.save+=upgrades.filter(key=>key==='save').length;if(feat.name==='Saved by order'){result.attack++;result.save++;}for(const key of upgrades)if(!['attack','save','own'].includes(key))result.notes.push(feat.name+': '+(spec.fields.find(field=>field.key==='racial-upgrades').options.find(item=>item.id===key)?.name || key));for(const field of spec.fields.filter(field=>field.key.startsWith('racial-own')))for(const id of spec.values[field.key] || [])result.notes.push(feat.name+': '+(field.options.find(item=>item.id===id)?.name || id));}
      for(const key of ['cantrip-upgrade','extra:spell:'+entryId])if((key==='cantrip-upgrade' && value('cantrip')===entryId) || key!=='cantrip-upgrade')for(const id of spec.values[key] || []) {const field=spec.fields.find(field=>field.key===key),item=field?.options.find(item=>item.id===id);if(item)result.notes.push(feat.name+': '+item.name);}
    }
    return result;
  }
  globalThis.CharacterFeats=Object.freeze({context,specification,plan,repeatLimit,tierRequirements,upgradeTargets,spellModifiers,grantsAbility,recordUpgradeSources});
})();
