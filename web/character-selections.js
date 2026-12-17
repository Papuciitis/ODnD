"use strict";

// Core lists retain their original identities and mechanics. A follow-up stores
// an option ID; granting that option and borrowing one explicit facet are
// separate operations.
(() => {
  function options(choice,source,ctx,saved={}) {
    const result=[],seen=new Set(),active=ctx.d.choices || [];
    const excluded=new Set(choice.excludedOptionIds);
    const groups=new Map([...['classes','archetypes','races'].flatMap(key=>(ctx.metadata[key] || []).flatMap(owner=>(owner.features || owner.traits || []).flatMap(feature=>feature.choices || []))),...(choice.groups || []).map(group=>({...group,id:group.groupId || group.id})),...active].map(group=>[group.id,group]));
    const meetsChoice = requirement => {
      if (!requirement) return true;
      const selected = active.find(group => group.id === requirement.groupId)?.selected || [];
      const matching = selected.filter(id => id === requirement.optionId).length;
      return matching > (requirement.occurrence || 0) && (!requirement.onlyChoice || matching === selected.length);
    };
    const grantsFeat=(item,visited=new Set())=>{
      const rule=globalThis.CharacterAutomation?.ruleFor(item,ctx);
      if(item.grantsFeat || rule?.grantsFeat || rule?.featGrants?.length)return true;
      return (item.choiceGrants || []).some(grant=>{
        if(visited.has(grant.groupId))return false;
        const next=new Set(visited).add(grant.groupId),target=groups.get(grant.groupId);
        return !target || target.kind==='feat' || target.options.some(option=>grantsFeat(option,next));
      });
    };
    for(const definition of choice.groups || []){
      const groupId=definition.groupId || definition.id,current=active.find(group=>group.id===groupId);
      if(choice.availability!=='catalog' && (!current || current.borrowed))continue;
      if(!meetsChoice(definition.requiresChoice))continue;
      const coreGroup={...definition,groupId},native=current?.options || definition.options || [];
      for(const item of native){
        if(excluded.has(item.id) || seen.has(item.id) || !choice.allowFeatGrants && grantsFeat(item))continue;
        if(!(item.requires || []).every(id=>current?.selected?.includes(id)))continue;
        if(!meetsChoice(item.requiresChoice))continue;
        const maximum=item.repeatLimit ?? 1,ordinary=choice.excludeOwned?(current?.selectedSlots || current?.selected || []).filter((id,index)=>index<(current?.baseCount ?? current?.count ?? 0) && id===item.id).length:0;
        const preserved=maximum===1 && (saved[choice.key] || []).includes(item.id);
        if(ordinary>=maximum && !preserved)continue;
        seen.add(item.id);
        result.push({id:item.id,name:item.name,...(item.displayName?{displayName:item.displayName}:{}),details:item.ownDetails ?? item.details ?? '',repeatLimit:preserved?1:maximum-ordinary,groupId,coreGroup});
      }
    }
    return result;
  }
  function projections(spec,source,ctx,facetFor,condition) {
    const result=[];
    for(const field of spec.fields || []){
      if(field.choiceType!=='core-option' || !field.project || !condition(field.projectWhen,source,ctx,spec.values))continue;
      for(const [index,id] of (spec.slots?.[field.key] || spec.values[field.key] || []).entries()){
        const selected=field.options.find(option=>option.id===id),native=selected?.coreGroup?.options?.find(option=>option.id===id);
        const projection={fieldKey:field.key,groupId:selected?.groupId || selected?.coreGroup?.groupId,optionId:id,slot:field.storageSlots?.[index] ?? index};
        const facet=native && facetFor(native,field.project,ctx,projection);if(facet)result.push(facet);
      }
    }
    return result;
  }
  globalThis.CharacterSelections=Object.freeze({options,projections});
})();
