"use strict";

// IDs are opaque tokens. Display labels and aliases never replace saved spending.
(() => {
  const entryId=(section,entry)=>entry.entryId || JSON.stringify(section==='magic-items' && entry.details?.id
    ? [section,'',String(entry.details.id)] : [section,entry.group || '',entry.name]);
  const label=record=>record?.displayName || record?.name || '';
  const groupLabel=record=>record?.displayLabel || record?.label || '';
  const object=value=>value && typeof value==='object' && !Array.isArray(value);
  function create(metadata={},catalog=[]){
    const aliases=new Map(Object.entries(metadata.identities?.aliases || {}));
    const add=(alias,id)=>{
      if(typeof alias!=='string' || typeof id!=='string' || !alias || !id)throw new Error('Invalid rule identity alias.');
      if(aliases.has(alias) && aliases.get(alias)!==id)throw new Error('Ambiguous rule identity alias.');
      if(alias!==id)aliases.set(alias,id);
    };
    for(const section of catalog || [])for(const entry of section.entries || [])for(const alias of entry.entryAliases || [])add(alias,entryId(section.key,entry));
    const primary=new Set(aliases.values()),cache=new Map(),visited=new WeakSet();
    function collect(value){
      if(!value || typeof value!=='object' || visited.has(value))return;visited.add(value);
      if(typeof value.id==='string')primary.add(value.id);
      for(const [key,child] of Object.entries(value))if(key!=='identities')collect(child);
    }
    collect(metadata);for(const id of Object.keys(metadata.automation?.sources || {}))primary.add(id);
    for(const section of catalog || [])for(const entry of section.entries || [])primary.add(entryId(section.key,entry));
    for(const [alias,id] of aliases)if(aliases.has(id) && aliases.get(id)!==id)throw new Error('Rule aliases cannot form chains or cycles.');
    function endOfArray(text,start){
      let depth=0,quoted=false,escaped=false;
      for(let index=start;index<text.length;index++){
        const char=text[index];
        if(quoted){if(escaped)escaped=false;else if(char==='\\')escaped=true;else if(char==='"')quoted=false;}
        else if(char==='"')quoted=true;
        else if(char==='[')depth++;
        else if(char===']' && --depth===0)return index+1;
      }
      return -1;
    }
    function reference(value,depth=0){
      if(typeof value!=='string' || !value || !aliases.size || primary.has(value))return value;
      if(aliases.has(value))return aliases.get(value);
      if(cache.has(value))return cache.get(value);
      if(depth>64)return value;
      let result='',offset=0;
      while(offset<value.length){
        const start=value.indexOf('[',offset);if(start<0){result+=value.slice(offset);break;}
        result+=value.slice(offset,start);const end=endOfArray(value,start);if(end<0){result+=value.slice(start);break;}
        const token=value.slice(start,end);
        if(primary.has(token)){result+=token;offset=end;continue;}
        try{
          const parsed=JSON.parse(token),next=parsed.map(part=>typeof part==='string'?reference(part,depth+1):part);
          const changed=next.some((part,index)=>part!==parsed[index]),rewritten=changed?JSON.stringify(next):token;result+=aliases.get(rewritten) || rewritten;
        }catch{result+=token;}
        offset=end;
      }
      // Pool and ownership keys may have a plain alias followed by a suffix.
      if(!value.includes('['))for(let split=value.indexOf(':');split>=0;split=value.indexOf(':',split+1)){
        const target=aliases.get(value.slice(0,split));if(target){result=target+reference(value.slice(split),depth+1);break;}
      }
      result=aliases.get(result) || result;cache.set(value,result);return result;
    }
    function sourceFields(source,specs){
      const definitions=metadata.automation?.sources || {};
      let found=definitions[source]?.choices || [];
      if(!found.length)for(let offset=0;offset<source.length;){
        const start=source.indexOf('[',offset);if(start<0)break;
        const end=endOfArray(source,start);if(end<0)break;
        const definition=definitions[source.slice(start,end)];if(definition)found=definition.choices || [];
        offset=end;
      }
      const fields=new Map(found.map(field=>[field.key,field]));
      for(const field of specs?.[source]?.fields || [])fields.set(field.key,field);
      return [...fields.values()];
    }
    function normalize(input,specs={}){
      if(!aliases.size || !object(input))return input;
      const output={...input},warnings=new Set(input.build?.identityWarnings || []),conflicts=[...(input.build?.identityConflicts || [])];
      const mapKeys=(record,transform=value=>value,scope='answers',spent=false,keyOf=reference)=>{
        if(!object(record))return record;
        const result=Object.create(null);
        const keys=Object.keys(record).sort((a,b)=>(keyOf(a)!==a)-(keyOf(b)!==b));
        for(const key of keys){
          const nextKey=keyOf(key),nextValue=transform(record[key],nextKey);
          if(Object.hasOwn(result,nextKey)){
            const different=JSON.stringify(result[nextKey])!==JSON.stringify(nextValue);
            if(different){
              const conflict={scope,canonicalKey:nextKey,aliasKey:key,canonicalValue:result[nextKey],aliasValue:record[key]};
              if(!conflicts.some(row=>JSON.stringify(row)===JSON.stringify(conflict)))conflicts.push(conflict);
              warnings.add('Conflicting saved '+scope+' for a rule alias; original records were retained in the backup.');
            }
            if(spent){
              if(typeof result[nextKey]==='boolean' && typeof nextValue==='boolean')result[nextKey]=result[nextKey] || nextValue;
              else if(Number.isSafeInteger(result[nextKey]) && Number.isSafeInteger(nextValue))result[nextKey]=Math.max(result[nextKey],nextValue);
              else if(different)result[key]=record[key]; // Invalid values must still reach save validation.
            }else if(different || key!==nextKey && Object.hasOwn(record,nextKey))result[key]=record[key];
          }else result[nextKey]=nextValue;
        }
        return result;
      };
      const fieldsFor=(values,source)=>{
        const fields=sourceFields(source,specs),byKey=new Map(fields.map(field=>[field.key,field]));
        const fieldKey=key=>{
          if(byKey.has(key))return key;
          const ledger=key.endsWith('-sources'),base=ledger?key.slice(0,-8):key;
          if(byKey.has(base))return key;
          if(base.startsWith('extra:')){const next=reference(base);if(byKey.has(next))return next+(ledger?'-sources':'');}
          return key;
        };
        return mapKeys(values,(value,key)=>{
          const ledger=key.endsWith('-sources'),field=byKey.get(ledger?key.slice(0,-8):key);
          const fieldType=field?.choiceType || field?.type;
          if(!field || field.typeByChoice || ['text','ability','skill','weapon-group','maneuver'].includes(fieldType))return value;
          const one=item=>{
            if(typeof item!=='string')return item;
            if(fieldType==='owned-target' && item.startsWith('custom:'))return item;
            const next=reference(item);
            if(ledger)return field.slotSources?.includes(next)?next:item;
            return ['spell','hex','owned-target','upgrade-target'].includes(fieldType) || field.options?.some(option=>option.id===next)?next:item;
          };
          return Array.isArray(value)?value.map(one):one(value);
        },'follow-up choices',false,fieldKey);
      };
      const refs=value=>Array.isArray(value)?value.map(item=>reference(item)):value;
      if(object(input.build)){
        const old=input.build,build=output.build={...old};
        for(const key of ['raceId','classId','backgroundId'])if(key in old)build[key]=reference(old[key]);
        for(const key of ['classOrder','archetypes'])if(key in old)build[key]=refs(old[key]);
        for(const key of ['classTools','classSkills','abilityChoices','featBenefits'])if(key in old)build[key]=mapKeys(old[key]);
        if('classArchetypes' in old)build.classArchetypes=mapKeys(old.classArchetypes,refs,'archetypes');
        if('choices' in old)build.choices=mapKeys(old.choices,refs,'choices');
        if('choiceLocks' in old)build.choiceLocks=mapKeys(old.choiceLocks,(value,source)=>fieldsFor(value,source),'permanent choices');
        if('featChoices' in old)build.featChoices=mapKeys(old.featChoices,(values,source)=>fieldsFor(values,source),'feat decisions');
        if(object(old.casting)){
          build.casting={...old.casting};if('classId' in old.casting)build.casting.classId=reference(old.casting.classId);
          for(const key of ['spent','exhausted'])if(key in old.casting)build.casting[key]=mapKeys(old.casting[key],value=>value,'casting resources',true);
        }
        if(warnings.size)build.identityWarnings=[...warnings];
      }
      if(object(input.restDice)){
        output.restDice={...input.restDice};
        for(const key of ['spent','unfilled'])if(key in input.restDice)output.restDice[key]=mapKeys(input.restDice[key],value=>value,'rest dice',true);
        if('selectedPool' in input.restDice)output.restDice.selectedPool=reference(input.restDice.selectedPool);
        if(Array.isArray(input.restDice.pools))output.restDice.pools=input.restDice.pools.map(row=>({...row,id:reference(row.id)}));
      }
      for(const key of ['inventory','spells','features','attacks'])if(Array.isArray(input[key]))output[key]=input[key].map(row=>{
        if(!object(row))return row;const next={...row};
        for(const field of ['entryId','classId','featSource'])if(field in row)next[field]=reference(row[field]);
        if(key==='spells' && row.id?.startsWith('feat-spell:'))next.id=reference(row.id);
        return next;
      });
      if(warnings.size)output.build={...output.build,identityWarnings:[...warnings],identityConflicts:conflicts};
      return output;
    }
    return Object.freeze({reference,normalize});
  }
  globalThis.RuleIdentity=Object.freeze({entryId,label,groupLabel,create});
})();
