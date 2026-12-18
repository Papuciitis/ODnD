"use strict";

// Only typed, currently selected declarations become spatial capabilities.
// Availability does not activate a spell, transformation or carried light.
(() => {
  const clone=value=>JSON.parse(JSON.stringify(value));
  const visual=new Set(['darkvision','darksight','truesight','blindsight','echosight']);
  const senses=new Set([...visual,'tremorsense','lifesight','aurasight','heatvision','lowlight','scent','bloodsense','movement','woodsense','websense','etherealsight','mistsight','see-invisible']);
  const entryId=(section,entry)=>globalThis.RuleIdentity?.entryId(section,entry) || entry.entryId || JSON.stringify([section,entry.group,entry.name]);

  function knownSpells(character,derived,catalog) {
    const granted=derived.featPlan?.spells || [],sacrificed=new Set(derived.featPlan?.sacrificedSpells || []),rows=[];
    if(character.build?.enabled){
      for(const casting of derived.castings || (derived.casting?[derived.casting]:[])){
        const view={...derived,casting};
        rows.push(...globalThis.CharacterCasting.spellSelection(character,view,catalog).chosen);
      }
    }else rows.push(...(character.spells || []).filter(row=>!row.classId && !row.featSource));
    rows.push(...granted);
    return [...new Map(rows.filter(row=>!sacrificed.has(row.entryId)).map(row=>[row.entryId,row])).values()];
  }

  function derive(character,derived,catalog=[],metadata={}) {
    const automaticSenses=[],activatableSenses=[],lightSources=[],unresolved=[],records=[],seen=new Set();
    const spells=catalog.filter(section=>section.key==='spells').flatMap(section=>(section.entries || []).map(entry=>({...entry,entryId:entryId(section.key,entry)})));
    const knownSpellRows=knownSpells(character,derived,catalog),known=new Set(knownSpellRows.map(row=>row.entryId));
    const ctx={c:character,d:derived,catalog,metadata,spells,knownSpellRows};
    for(const row of derived.featPlan?.vision || []){
      if(row.spellEntryId && !known.has(row.spellEntryId))continue;
      records.push({...clone(row),sourceType:row.spellEntryId?'spell':'feature'});
    }
    const append=(entry,source,sourceType,binding)=>{
      const definition=metadata.automation?.sources?.[entry.automationId] || metadata.automation?.sources?.[entry.entryId] || entry.automation;
      if(!definition)return;
      // These roots intentionally have no character-choice/effect engine. The
      // compiler permits only this channel (and existing contextual item rules).
      const active=test=>globalThis.CharacterAutomation.condition(test,source,ctx,{});
      if(!active(definition.prerequisites))return;
      for(const row of definition.vision || [])if(active(row.when)){
        const {when,...record}=clone(row);
        records.push({...record,source:source.id,sourceName:source.name,declarationEntryId:entry.entryId,sourceType,
          ...(binding?{binding:{id:binding.id,entryId:binding.entryId}}:{}),...(sourceType==='spell'?{activation:'manual'}:{})});
      }
    };
    for(const {entry,binding,source} of globalThis.CharacterChecks.activeSources(character,catalog))append(entry,source,binding?'inventory':'condition',binding);
    for(const entry of spells)if(known.has(entry.entryId))append(entry,{id:entry.entryId,entryId:entry.entryId,name:entry.name,level:1},'spell');

    const groups=new Map(),repetitions=new Map();let normalVision=true;
    for(const row of records){
      const projection=row.projection,sourceId=projection?JSON.stringify([row.source,'projection',projection.fieldKey,projection.groupId,projection.optionId,projection.slot]):row.source;
      const id=JSON.stringify([row.binding?.id || sourceId,row.declarationEntryId,row.key]);
      if(seen.has(id))continue;seen.add(id);
      const activationId=JSON.stringify([row.binding?.id || sourceId,row.declarationEntryId,row.activationKey || row.key]);
      const {source,repeatFeet,...details}=row,capability={...details,id,activationId,sourceId,...(projection?{ownerSourceId:source}:{}),revealsTerrain:visual.has(row.kind)};
      if(row.key==='blind-oracle-echo' && row.activation==='automatic')normalVision=false;
      let reason;
      if(row.range?.mode!=='feet')reason=row.range?.mode==='unbounded'?'unbounded-range':'unknown-range';
      else if(typeof row.range.feet!=='number' || !Number.isFinite(row.range.feet) || row.range.feet<0)reason='invalid-range';
      else if(row.kind!=='light' && !senses.has(row.kind))reason='unsupported-sense';
      if(reason){unresolved.push({...capability,revealsTerrain:false,reason});continue;}
      if(repeatFeet!==undefined && row.activation==='automatic' && row.operation==='grant'){
        const key=JSON.stringify([row.binding?.id ?? null,row.declarationEntryId,row.key,row.kind,row.constraints || {}]);
        if(!repetitions.has(key))repetitions.set(key,[]);
        repetitions.get(key).push({capability,repeatFeet});
      }
      if(row.kind==='light'){lightSources.push(capability);continue;}
      if(row.activation==='manual'){activatableSenses.push(capability);continue;}
      const constraints={...(row.constraints?.hearing?{hearing:true}:{}),...(row.constraints?.grounded?{grounded:true}:{})};
      const key=JSON.stringify([row.kind,constraints]);
      if(!groups.has(key))groups.set(key,{kind:row.kind,constraints,rows:[]});
      groups.get(key).rows.push(capability);
    }
    for(const rows of repetitions.values())for(const {capability,repeatFeet} of rows){
      capability.range={mode:'feet',feet:capability.range.feet+(rows.length-1)*repeatFeet};
    }
    for(const {kind,constraints,rows} of groups.values()){
      const grants=rows.filter(row=>row.operation==='grant'),fallbacks=rows.filter(row=>row.operation==='gain-or-extend'),extensions=rows.filter(row=>row.operation==='extend');
      if(!grants.length && !fallbacks.length){unresolved.push(...rows.map(row=>({...row,revealsTerrain:false,reason:'extension-without-base'})));continue;}
      // Without a grant, one gain-or-extend supplies its printed fallback and
      // the others extend it. Thus the sum is stable under source reordering.
      const base=grants.length?Math.max(...grants.map(row=>row.range.feet)):0;
      const feet=base+[...fallbacks,...extensions].reduce((sum,row)=>sum+row.range.feet,0);
      if(!Number.isFinite(feet)){unresolved.push(...rows.map(row=>({...row,revealsTerrain:false,reason:'invalid-range'})));continue;}
      automaticSenses.push({kind,range:{mode:'feet',feet},...(Object.keys(constraints).length?{constraints}:{}),revealsTerrain:visual.has(kind),sources:rows});
    }
    return {automaticSenses,activatableSenses,lightSources,unresolved,...(!normalVision?{normalVision:false}:{})};
  }
  globalThis.CharacterVision=Object.freeze({derive});
})();
