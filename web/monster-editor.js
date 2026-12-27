"use strict";

// Repository exports use the current owning source. Browser edits have their own backup format.
(() => {
  const storageKey="vara.monsters.v2",backupKind="vara.monster-browser-edits",newSource="monsters/new-creatures.yaml";
  const originals=new Map(),fileHandles=new Map();
  const clone=value=>JSON.parse(JSON.stringify(value));
  const object=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
  let changes=new Map(),storageError="",selectedSource,persistedSnapshot=null;
  const id=entry=>entry._monsterEditorKey||(entry.details?.id?"id:"+entry.details.id:JSON.stringify([entry.source||"",entry.group||"",entry.name]));
  const originalName=entry=>originals.get(id(entry))?.name||entry.name;
  const provenance=key=>/^(?:source_|original_|conversion_|replacement_sources$|fallback_reference$)/.test(key);
  const protectedEvidence=key=>provenance(key)||key==="ability_score_sources";
  const archived=key=>!["source_naming","source_template"].includes(key)&&protectedEvidence(key);
  const normalizeName=name=>name.trim().normalize("NFKC").toLowerCase();
  function legacyNames(entry){
    const naming=entry.details?.source_naming;
    return [naming?.original_name,...(Array.isArray(naming?.previous_names)?naming.previous_names:[])].filter(name=>typeof name==="string"&&name.trim());
  }
  const standalone=source=>typeof source==="string"&&/^monsters\/(?:[^/\\]+\/)*[^/\\]+\.ya?ml$/i.test(source)&&!source.split("/").some(part=>[".",".."].includes(part));
  const basename=source=>source.split("/").at(-1);
  const collection=entries=>({section:"monsters",entries});
  const nativeId=()=>"custom-"+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
  function checkSpellReferences(refs){
    if(refs==null)return;
    if(!Array.isArray(refs)||!refs.every(ref=>object(ref)&&typeof ref.name==="string"&&ref.name.trim()))throw new Error("Spell references must be a list of named spells.");
    for(const ref of refs){
      if(!Object.hasOwn(ref,"known_effects"))continue;
      const names=ref.known_effects;
      if(!Array.isArray(names)||names.some(name=>typeof name!=="string"||!name.trim())||new Set(names).size!==names.length)
        throw new Error("Known spell effects must be a list of distinct nonempty names.");
    }
  }
  function validate(entry){
    if(!object(entry)||typeof entry.name!=="string"||!entry.name.trim()||entry.name.length>300||typeof entry.group!=="string"||!entry.group.trim()||!object(entry.details))throw new Error("A monster needs a name, a collection, and statblock fields.");
    const result=clone(entry);result.name=result.name.trim();result.group=result.group.trim();
    if(["name","group","source","sourceRecord","monsterSource","section","details","monster_target","monster_overrides","_monsterEditorKey","entryId"].some(key=>Object.hasOwn(result.details,key)))throw new Error("Additional fields cannot contain reserved catalog fields.");
    const authoredId=result.details.id;
    if(authoredId!=null&&(typeof authoredId!=="string"||!authoredId||authoredId!==authoredId.trim()))throw new Error("A monster ID must be nonempty text without surrounding whitespace.");
    const naming=result.details.source_naming,validName=name=>typeof name==="string"&&name.trim();
    if(naming!=null&&(!object(naming)||Object.hasOwn(naming,"original_name")&&!validName(naming.original_name)||Object.hasOwn(naming,"previous_names")&&(!Array.isArray(naming.previous_names)||!naming.previous_names.every(validName))))throw new Error("Source naming needs nonempty original or previous names.");
    for(const field of ["traits","actions","bonus_actions","reactions","legendary_actions","mythic_actions","lair_actions","regional_effects"])
      if(result.details[field]!=null&&(!Array.isArray(result.details[field])||result.details[field].some(row=>!object(row)||typeof row.name!=="string"||!row.name.trim()||typeof row.description!=="string")))throw new Error(field.replace(/_/g," ")+" must contain named descriptions.");
    checkSpellReferences(result.details.spell_references);
    if(result.details.abilities!=null&&!object(result.details.abilities))throw new Error("Ability scores must be a mapping.");
    for(const field of ["ac","hp","speed","block","cr"])if(result.details[field]!=null&&typeof result.details[field]==="object")throw new Error(field.toUpperCase()+" must be text or a number.");
    if(Object.hasOwn(result.details,"encounter_theme")){
      const value=result.details.encounter_theme,labels=Array.isArray(value)?value:[value];
      const key=title=>title.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
      if(!labels.length||labels.some(title=>typeof title!=="string"||!title.trim())||new Set(labels.map(key)).size!==labels.length)throw new Error("Theme / setting must be nonempty text or a list of unique nonempty labels.");
    }
    if(Array.isArray(result.details.material_selection)&&globalThis.MonsterViews)result.details.material_selection=globalThis.MonsterViews.configuredEntry(result).details.material_selection;
    return result;
  }
  function validateIdentities(next){
    const identities=new Map(),addName=(key,name)=>{const identity=normalizeName(name);if(identities.has(identity)&&identities.get(identity)!==key)throw new Error("Another monster already has this name, or this name is reserved by a renamed monster.");identities.set(identity,key);},add=(key,entry)=>{addName(key,entry.name);for(const name of legacyNames(entry))addName(key,name);};
    for(const [key,entry]of originals)add(key,next.get(key)?.entry||entry);
    for(const [key,row]of next)if(!originals.has(key))add(key,row.entry);
    for(const [key,entry]of originals)add(key,entry);
  }
  function backup(){return{kind:backupKind,version:1,changes:[...changes].map(([key,row])=>clone({key,...row}))};}
  function backupRows(value){
    if(!object(value)||value.kind!==backupKind||value.version!==1||!Array.isArray(value.changes))throw new Error("Choose a monster browser backup JSON file.");
    const rows=new Map();
    for(const row of value.changes){
      if(!object(row)||typeof row.key!=="string"||rows.has(row.key)||!["addition","override"].includes(row.mode))throw new Error("The backup contains an invalid or repeated edit.");
      rows.set(row.key,{mode:row.mode,entry:cleanEntry(validate(row.entry))});
    }
    return rows;
  }
  function persist(next){
    let current;
    try{current=globalThis.localStorage?.getItem(storageKey)??null;}catch(_){}
    if(current!==undefined&&current!==persistedSnapshot)throw new Error("Monster saves changed in another tab. Export your draft if needed, then reload this page before saving; the other tab's changes have been kept.");
    changes=next;
    try{
      if(!globalThis.localStorage)throw new Error("Storage unavailable");
      const serialized=JSON.stringify(backup());
      globalThis.localStorage.setItem(storageKey,serialized);persistedSnapshot=serialized;storageError="";
    }catch(_){storageError="This browser could not save your changes. Export the source file or a browser backup before closing the page.";}
    return !storageError;
  }
  try{
    const saved=globalThis.localStorage?.getItem(storageKey);
    persistedSnapshot=saved??null;
    if(saved)changes=backupRows(JSON.parse(saved));
  }catch(_){storageError="Saved monster edits could not be loaded. Import a browser backup to recover them.";}
  function cleanEntry(entry,retainSourceRecord=false){
    const result=clone(entry);delete result._monsterEditorKey;delete result.monster_target;
    if(!retainSourceRecord)delete result.sourceRecord;
    return result;
  }
  function ownAddition(entry,source){
    const result=cleanEntry(entry);result.source=source;
    if(result.monsterSource)for(const key of Object.keys(result.details))if(archived(key))delete result.details[key];
    delete result.monsterSource;delete result.details.reference;
    result.details.id??=nativeId();
    result.entryId=JSON.stringify(["monsters","id",result.details.id]);
    return result;
  }
  function keepOriginal(entry,original){
    const result=cleanEntry({...entry,source:original.source});
    delete result.entryId;
    if(Object.hasOwn(original,"entryId"))result.entryId=original.entryId;
    delete result.monsterSource;
    if(Object.hasOwn(original,"monsterSource"))result.monsterSource=clone(original.monsterSource);
    if(original.monsterSource){
      delete result.details.reference;
      if(Object.hasOwn(original.details,"reference"))result.details.reference=clone(original.details.reference);
    }
    if(legacyNames(original).includes(result.name))result.name=original.name;
    for(const key of Object.keys(result.details))if(protectedEvidence(key))delete result.details[key];
    for(const[key,value]of Object.entries(original.details||{}))if(protectedEvidence(key))result.details[key]=clone(value);
    return result;
  }
  function apply(section){
    if(section?.key!=="monsters")return section;
    for(const entry of section.entries){const key=id(entry);if(!originals.has(key)&&!entry._monsterEditorKey)originals.set(key,cleanEntry(entry,true));}
    const result=[];
    for(const [key,original]of originals){
      const edit=changes.get(key)?.entry;
      const value=edit&&edit.source===original.source?keepOriginal(edit,original):clone(original);
      result.push({...value,_monsterEditorKey:key});
    }
    for(const [key,row]of changes)if(row.mode==="addition"&&!originals.has(key))result.push({...clone(row.entry),_monsterEditorKey:key});
    section.entries=result;return section;
  }
  function editedRow(entry,key,previous=originals.get(key)||changes.get(key)?.entry){
    if(previous&&(entry.details.id??null)!==(previous.details.id??null))throw new Error("A monster's ID cannot change.");
    const value=previous?keepOriginal(entry,previous):entry;
    return originals.has(key)?{mode:"override",entry:value}:{mode:"addition",entry:ownAddition(value,value.source)};
  }
  function save(section,original,edited,duplicate=false){
    const entry=validate(edited),next=new Map(changes);
    let key;
    if(original&&!duplicate){
      key=id(original);
      next.set(key,editedRow(entry,key,originals.get(key)||original));
    }else{
      const source=requireSource(section,entry.source??newSource);
      entry.details.id=nativeId();
      if(duplicate&&entry.details.source_naming){
        const {source_naming:naming,source_template_naming:prior}=entry.details;
        if(!entry.monsterSource)entry.details.source_template_naming=prior?[].concat(prior,naming):naming;
        delete entry.details.source_naming;
      }
      const added=ownAddition(entry,source);key=id(added);
      next.set(key,{mode:"addition",entry:added});
    }
    validateIdentities(next);persist(next);apply(section);return section.entries.find(value=>id(value)===key);
  }
  function reset(section,entry){const next=new Map(changes);next.delete(id(entry));persist(next);apply(section);}
  const flat=entry=>({name:entry.name,group:entry.group,...entry.details});
  function equal(left,right){
    if(left===right)return true;
    if(Array.isArray(left)&&Array.isArray(right))return left.length===right.length&&left.every((item,index)=>equal(item,right[index]));
    return object(left)&&object(right)&&Object.keys(left).length===Object.keys(right).length&&Object.keys(left).every(key=>Object.hasOwn(right,key)&&equal(left[key],right[key]));
  }
  // Compare before exporting to retain authored types, omissions, and build-only transformations.
  function sourceValue(authored,original,edited){
    if(equal(original,edited))return authored;
    if(object(authored)&&object(original)&&object(edited)){
      const result={...authored};
      for(const key of new Set([...Object.keys(original),...Object.keys(edited)])){
        const value=sourceValue(authored[key],original[key],edited[key]);
        if(value===undefined)delete result[key];else result[key]=value;
      }
      return result;
    }
    if(Array.isArray(authored)&&Array.isArray(original)&&Array.isArray(edited)&&authored.length===original.length){
      const positions=edited.map(()=>-1),used=new Set();
      const matchRows=matches=>edited.forEach((item,index)=>{
        if(positions[index]>=0)return;
        const prior=original.findIndex((previous,i)=>!used.has(i)&&matches(item,previous,index,i));
        if(prior>=0){positions[index]=prior;used.add(prior);}
      });
      const rowIdentity=item=>object(item)?item.id??item.name:undefined;
      matchRows(equal);
      matchRows((item,previous)=>rowIdentity(item)!=null&&rowIdentity(item)===rowIdentity(previous));
      if(edited.length===original.length)matchRows((_item,_previous,index,i)=>index===i);
      return edited.map((item,index)=>{
        const prior=positions[index];
        return prior<0?item:sourceValue(authored[prior],original[prior],item);
      });
    }
    return edited;
  }
  function flatten(entry){
    const original=originals.get(id(entry))||entry;
    const configured=Array.isArray(entry.details?.material_selection)&&globalThis.MonsterViews?globalThis.MonsterViews.configuredEntry(entry):entry;
    const values=object(original.sourceRecord)?sourceValue(original.sourceRecord,flat(original),flat(entry)):flat(configured);
    const result=clone(values);
    if(original.monsterSource){
      delete result.id;delete result.reference;
      for(const key of Object.keys(result))if(archived(key))delete result[key];
      if(Object.hasOwn(original.monsterSource,"authoredId"))result.id=original.monsterSource.authoredId;
      result.reference=original.monsterSource.reference;
    }
    if(entry.name!==original.name&&!legacyNames({details:result}).some(name=>normalizeName(name)===normalizeName(original.name))){
      const naming=result.source_naming||{};
      result.source_naming={...naming,previous_names:[...(naming.previous_names||[]),original.name]};
    }
    return original.monsterSource?{name:result.name,group:result.group,reference:result.reference,...result}:result;
  }
  function sourceChoices(section){
    return [...new Set([newSource,...section.entries.map(entry=>entry.source).filter(standalone)])].sort();
  }
  function requireSource(section,source){
    if(!sourceChoices(section).includes(source))throw new Error("Choose a standalone monster source file.");
    return source;
  }
  function sourceCollection(section,source){
    requireSource(section,source);
    return collection(section.entries.filter(entry=>entry.source===source).map(flatten));
  }
  function importCollection(value,section,source){
    requireSource(section,source);
    if(!object(value)||value.section!=="monsters"||!Array.isArray(value.entries)||Object.keys(value).some(key=>!["section","entries"].includes(key)))throw new Error("Choose an ordinary monster YAML family collection.");
    const known=[...originals,...section.entries.map(entry=>[id(entry),entry])];
    const byId=new Map(known.filter(([,entry])=>entry.details.id)),byName=new Map(),byReference=new Map();
    for(const [key,entry]of known){
      const reference=entry.monsterSource?.reference;
      if(reference){if(!byReference.has(reference))byReference.set(reference,new Map());byReference.get(reference).set(key,entry);}
      for(const name of [entry.name,...legacyNames(entry)]){
        const title=normalizeName(name);
        if(!byName.has(title))byName.set(title,new Map());
        byName.get(title).set(key,entry);
      }
    }
    const next=new Map(changes),seen=new Set();
    for(const raw of value.entries){
      if(!object(raw))throw new Error("Every monster must be a mapping.");
      const {name,group,reference,...details}=raw;
      if(Object.hasOwn(raw,"reference")&&(typeof reference!=="string"||!reference||reference!==reference.trim()))throw new Error("A monster reference must be nonempty text without surrounding whitespace.");
      const entry=validate({name,group,source,details});
      const native=entry.details.id&&byId.get(id(entry)),matches=new Map();
      if(reference){
        if(!byReference.has(reference))throw new Error("Unknown monster reference: "+reference+".");
        for(const [key,candidate]of byReference.get(reference))matches.set(key,candidate);
      }
      if(native)matches.set(id(native),native);
      for(const title of [entry.name,...legacyNames(entry)])for(const [key,candidate]of byName.get(normalizeName(title))||[])matches.set(key,candidate);
      if([...matches.values()].some(candidate=>candidate.source!==source))throw new Error("This monster belongs to another source file: "+name);
      if(matches.size>1)throw new Error("This monster's name or aliases are ambiguous: "+name);
      const previous=matches.values().next().value;
      if(previous&&entry.details.id!=null&&entry.details.id!==previous.details.id)throw new Error("A monster's ID cannot change.");
      if(previous?.details.id&&entry.details.id==null)entry.details.id=previous.details.id;
      const row=previous?editedRow(entry,id(previous)):{mode:"addition",entry:ownAddition(entry,source)};
      const key=previous?id(previous):id(row.entry);
      if(seen.has(key))throw new Error("The file repeats a monster ID or entry.");
      seen.add(key);next.set(key,row);
    }
    validateIdentities(next);persist(next);apply(section);return !storageError;
  }
  function importBackup(value,section){
    const next=new Map(changes);
    for(const [key,row]of backupRows(value)){
      const original=originals.get(key);
      if(original){
        if(row.entry.source!==original.source)throw new Error("The backup points to another source file for "+original.name+".");
      }else{
        if(row.mode!=="addition"||!row.entry.details.id||id(row.entry)!==key)throw new Error("The backup monster is missing from this catalog: "+row.entry.name);
        requireSource(section,row.entry.source);
        if(changes.has(key)&&changes.get(key).entry.source!==row.entry.source)throw new Error("The backup points to another source file for "+row.entry.name+".");
      }
      next.set(key,editedRow(row.entry,key));
    }
    validateIdentities(next);persist(next);apply(section);return !storageError;
  }
  function inlineFragment(entry){
    if(!entry.source||standalone(entry.source))throw new Error("Choose an embedded monster statblock.");
    return `# Owning source file: data/${entry.source}\n# Replace the existing summons[].monster mapping named ${JSON.stringify(originalName(entry))}.\n# Keep the rest of the owner file and its other summons.\n${stringifyYaml(flatten(entry))}\n`;
  }
  // Keep short data compact and prose readable without changing scalar values.
  function stringifyYaml(value,indent=0){
    const pad=" ".repeat(indent),primitive=item=>!object(item)&&!Array.isArray(item);
    const quoted=item=>JSON.stringify(item).replace(/[\x7f-\x9f\u2028\u2029]/g,char=>"\\u"+char.charCodeAt(0).toString(16).padStart(4,"0"));
    const scalar=item=>{
      if(typeof item==="string"&&item===item.trim()&&/^[A-Za-z][A-Za-z0-9 _./’'(),—–+-]*$/.test(item)&&!/^(?:y|yes|n|no|true|false|on|off|null)$/i.test(item))return item;
      const text=quoted(item);return typeof item==="number"?text.replace(/^(-?\d+)(e)/i,"$1.0$2"):text;
    };
    const label=key=>/^[a-zA-Z_][\w-]*$/.test(key)?key:quoted(key);
    const prose=(item,key="")=>typeof item==="string"&&item.length>0&&(/^(?:desc|description)$/.test(key)||item.includes("\n")||item.length>120&&/\s/.test(item))&&!/[\r\x7f-\x9f\u2028\u2029\x00-\x08\x0b\x0c\x0e-\x1f]/.test(item);
    const block=item=>{
      const trailing=item.match(/\n*$/)[0].length,lines=item.split("\n");if(trailing)lines.pop();
      const explicit=/^[ \t]/.test(lines.find(line=>line.length)||"")?"2":"",chomping=/^\n+$/.test(item)||trailing>1?"+":trailing===1?"":"-";
      return "|"+explicit+chomping+"\n"+lines.map(line=>pad+"  "+line).join("\n");
    };
    const flow=item=>{
      let text;const flowScalar=row=>typeof row==="string"?quoted(row):scalar(row);
      if(Array.isArray(item)&&item.every(row=>primitive(row)&&!prose(row)))text="["+item.map(flowScalar).join(", ")+"]";
      else if(object(item)&&Object.entries(item).every(([key,row])=>primitive(row)&&!prose(row,key)))text="{"+Object.entries(item).map(([key,row])=>label(key)+": "+flowScalar(row)).join(", ")+"}";
      else if(primitive(item)&&!prose(item))return scalar(item);
      return text?.length<=100?text:undefined;
    };
    if(Array.isArray(value))return value.length?value.map(item=>{
      if(prose(item))return pad+"- "+block(item);
      if(object(item)&&Object.keys(item).length){const body=stringifyYaml(item,indent+2);return pad+"- "+body.slice(indent+2);}
      const inline=flow(item);return inline!==undefined?pad+"- "+inline:pad+"-\n"+stringifyYaml(item,indent+2);
    }).join("\n"):pad+"[]";
    if(object(value))return Object.keys(value).length?Object.entries(value).map(([key,item])=>{
      if(prose(item,key))return pad+label(key)+": "+block(item);
      const inline=flow(item);return inline!==undefined?pad+label(key)+": "+inline:pad+label(key)+":\n"+stringifyYaml(item,indent+2);
    }).join("\n"):pad+"{}";
    return pad+(prose(value)?block(value):scalar(value));
  }
  function parseYaml(text){
    if(typeof text!=="string"||text.length>10000000)throw new Error("The YAML file is too large.");
    const source=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");try{return JSON.parse(source);}catch(_){}
    const lines=source.split("\n");if(source.endsWith("\n"))lines.pop();let position=0;
    const error=()=>new Error("Unsupported or invalid YAML near line "+(position+1)+". Use a file exported from this editor."),skip=()=>{while(position<lines.length&&(!lines[position].trim()||/^\s*(?:#|---\s*$|\.\.\.\s*$)/.test(lines[position])))position++;},indentation=line=>line.match(/^ */)[0].length;
    const mapping=text=>text.match(/^("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^:#"'][^:]*):(?:\s+(.*)|\s*)$/);
    const safeKey=(result,key)=>{if(["__proto__","prototype","constructor"].includes(key)||Object.hasOwn(result,key))throw error();};
    function flowParts(text){
      if(!text.trim())return[];
      const parts=[];let start=0,quote="",depth=0;
      for(let index=0;index<text.length;index++){
        const char=text[index];
        if(quote){if(quote==='"'&&char==="\\")index++;else if(char===quote){if(quote==="'"&&text[index+1]==="'")index++;else quote="";}continue;}
        if(char==='"'||char==="'")quote=char;
        else if(char==="["||char==="{")depth++;
        else if(char==="]"||char==="}"){if(--depth<0)throw error();}
        else if(char===","&&depth===0){parts.push(text.slice(start,index));start=index+1;}
      }
      if(quote||depth)throw error();parts.push(text.slice(start));return parts;
    }
    function scalar(text){
      text=text.trim();if(/^[!&*]/.test(text))throw error();
      if(text.startsWith('"')){try{return JSON.parse(text);}catch(_){throw error();}}
      if(text.startsWith("[")){if(!text.endsWith("]"))throw error();return flowParts(text.slice(1,-1)).map(scalar);}
      if(text.startsWith("{")){
        if(!text.endsWith("}"))throw error();const result={};
        for(const part of flowParts(text.slice(1,-1))){const pair=mapping(part.trim());if(!pair||!pair[2])throw error();const key=String(scalar(pair[1]));safeKey(result,key);result[key]=scalar(pair[2]);}return result;
      }
      if(text.startsWith("'")){if(!text.endsWith("'"))throw error();return text.slice(1,-1).replace(/''/g,"'");}
      if(text==="null"||text==="~")return null;if(text==="true")return true;if(text==="false")return false;
      if(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text))return Number(text);return text.replace(/\s+#.*$/,"");
    }
    const blockHeader=text=>text.match(/^([|>])(?:(\d)([+-]?)|([+-])(\d?)|())$/);
    function readBlock(tail,indent){
      const match=blockHeader(tail),explicit=match[2]||match[5],chomping=match[3]||match[4]||"",raw=[];let textIndent=explicit?indent+Number(explicit):undefined;
      if(explicit==="0")throw error();
      while(position<lines.length){
        const line=lines[position];if(line.trim()&&indentation(line)<=indent)break;
        if(line.trim()&&textIndent===undefined)textIndent=indentation(line);
        if(line.trim()&&indentation(line)<textIndent)throw error();raw.push(line);position++;
      }
      const values=raw.map(line=>line.slice(textIndent??indent+2));
      let value=values.join(match[1]===">"?" ":"\n")+(values.length?"\n":"");
      if(chomping==="-")return value.replace(/\n+$/,"");
      if(chomping!=="+")value=value.replace(/\n+$/,"")+(values.some(line=>line.length)?"\n":"");
      return value;
    }
    function read(indent){
      skip();if(position>=lines.length)return{};const first=lines[position].slice(indent),list=/^(?:-\s|-$)/.test(first),result=list?[]:{};
      if(!list&&!mapping(first)){position++;return blockHeader(first)?readBlock(first,indent):scalar(first);}
      while(position<lines.length){skip();if(position>=lines.length)break;const line=lines[position],depth=indentation(line);if(depth<indent)break;if(depth!==indent||line.includes("\t"))throw error();let content=line.slice(indent);
        if(list){if(!/^(?:-\s|-$)/.test(content))break;content=content.slice(1).trimStart();position++;if(!content){skip();result.push(position<lines.length&&indentation(lines[position])>indent?read(indentation(lines[position])):null);continue;}if(blockHeader(content))result.push(readBlock(content,indent));else if(!/^[\[{]/.test(content)&&mapping(content)){lines.splice(position,0," ".repeat(indent+2)+content);result.push(read(indent+2));}else result.push(scalar(content));}
        else{const match=mapping(content);if(!match)throw error();const key=String(scalar(match[1]));safeKey(result,key);const tail=match[2]?.trim()||"";position++;
          if(blockHeader(tail))result[key]=readBlock(tail,indent);
          else if(tail)result[key]=scalar(tail);else{skip();const depth=position<lines.length?indentation(lines[position]):-1,child=depth>indent||depth===indent&&/^(?:-\s|-$)/.test(lines[position].slice(indent));result[key]=child?read(depth):null;}
        }
      }return result;
    }
    skip();const value=read(position<lines.length?indentation(lines[position]):0);skip();if(position<lines.length)throw error();return value;
  }
  function searchable(entry){return Object.fromEntries(Object.entries(entry.details||{}).filter(([key])=>!provenance(key)));}
  const node=(tag,text,className)=>{const value=document.createElement(tag);if(text!==undefined)value.textContent=text;if(className)value.className=className;return value;};
  const button=(text,action,className="button-link")=>{const value=node("button",text,className);value.type="button";value.addEventListener("click",action);return value;};
  function download(name,text,type="application/yaml"){const url=URL.createObjectURL(new Blob([text],{type})),anchor=node("a");anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  const sourceYaml=(section,source)=>stringifyYaml(sourceCollection(section,source))+"\n";
  function downloadSource(section,source){
    download(basename(source),sourceYaml(section,source));
    return `Downloaded ${basename(source)}. Use it at data/${source} and rebuild the compendium.`;
  }
  async function saveFile(section,source){
    if(typeof globalThis.showSaveFilePicker!=="function")return downloadSource(section,source);
    const text=sourceYaml(section,source),name=basename(source);
    const handle=fileHandles.get(source)||await globalThis.showSaveFilePicker({suggestedName:name,types:[{description:"Monster family YAML",accept:{"application/yaml":[".yaml",".yml"]}}]});
    if(handle.name!==name)throw new Error(`Select ${name} to save data/${source}.`);
    for(const [other,otherHandle]of fileHandles){
      if(other!==source&&(handle===otherHandle||await handle.isSameEntry?.(otherHandle)))throw new Error(`This file is already used for data/${other}. Select data/${source}.`);
    }
    const writable=await handle.createWritable();await writable.write(text);await writable.close();
    fileHandles.set(source,handle);
    return `Saved ${name}. Use it at data/${source} and rebuild the compendium.`;
  }
  function sourceSelect(section,source,{markEdits=false}={}){
    const label=node("label","Source file"),select=node("select");
    const edited=new Set(markEdits?[...changes.values()].map(row=>row.entry.source):[]);
    for(const choice of sourceChoices(section)){
      const option=node("option",choice.slice("monsters/".length)+(edited.has(choice)?" — edited":""));
      option.value=choice;select.append(option);
    }
    select.value=source;label.append(select);return {label,select};
  }
  function fileInput(accept,read,status){
    const input=node("input");input.type="file";input.accept=accept;input.hidden=true;
    input.addEventListener("change",async()=>{
      const file=input.files?.[0];if(!file)return;
      try{await read(file);}catch(error){status.textContent=error.message;}finally{input.value="";}
    });
    return input;
  }
  function toolbar(section,changed){
    const wrap=node("section",undefined,"monster-tools");wrap.setAttribute("aria-label","Monster editor");
    const status=node("p",storageError||"Your changes save in this browser.","state-message");status.setAttribute("role","status");
    const actions=node("div",undefined,"monster-editor-actions collection-actions"),menu=node("details",undefined,"utility-menu"),contents=node("div",undefined,"utility-menu-content");
    menu.append(node("summary","Tools"));
    const choices=sourceChoices(section);
    const {label,select}=sourceSelect(section,choices.includes(selectedSource)?selectedSource:choices.find(source=>source!==newSource)||newSource,{markEdits:true});
    const choose=()=>{selectedSource=select.value;return selectedSource;};
    select.addEventListener("change",choose);
    const saveButton=button("Save source file…",async()=>{
      saveButton.disabled=true;
      try{status.textContent=await saveFile(section,choose());}catch(error){if(error.name!=="AbortError")status.textContent=error.message;}finally{saveButton.disabled=false;}
    });
    const sourceInput=fileInput(".yaml,.yml",async file=>{
      const source=choose();
      importCollection(parseYaml(await file.text()),section,source);changed();
    },status);
    const backupInput=fileInput(".json",async file=>{importBackup(JSON.parse(await file.text()),section);changed();},status);
    contents.append(label,button("Export source file",()=>{status.textContent=downloadSource(section,choose());}),saveButton,
      button("Import source file",()=>sourceInput.click()),sourceInput,
      node("p","Import a YAML export from this editor. Import merges into the selected family and keeps omitted creatures.","state-message"),
      button("Export browser backup",()=>download("monster-browser-edits.json",JSON.stringify(backup(),null,2)+"\n","application/json")),
      button("Import browser backup",()=>backupInput.click()),backupInput);
    if(!storageError)contents.append(status);menu.append(contents);actions.append(button("Create monster",()=>open(section,null,changed),"monster-primary"),menu);wrap.append(actions);if(storageError)wrap.append(status);return wrap;
  }
  function editor(section,entry,changed){
    const wrap=node("div",undefined,"monster-editor-actions"),menu=node("details",undefined,"utility-menu monster-entry-menu"),contents=node("div",undefined,"utility-menu-content");menu.append(node("summary","Monster tools"));
    contents.append(button("Edit statblock",()=>open(section,entry,changed)),button("Duplicate monster",()=>open(section,entry,changed,true)));
    if(entry.source){
      const family=standalone(entry.source),status=node("p",`Source file: data/${entry.source}`,"state-message");status.setAttribute("role","status");
      const action=family?()=>{status.textContent=downloadSource(section,entry.source);}:()=>{
        const name=originalName(entry).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
        download(`${name||"monster"}-inline-statblock.yaml`,inlineFragment(entry));
      };
      contents.append(button(family?"Export source file":"Export inline statblock",action),status);
      if(!family)contents.append(node("p","Replace the existing summons[].monster mapping in this owner file.","state-message"));
    }
    if(changes.has(id(entry)))contents.append(button(originals.has(id(entry))?"Reset browser edit":"Remove browser monster",()=>{
      if(globalThis.confirm?.("Remove this browser change? Export a browser backup if you want to keep it.")===false)return;
      try{reset(section,entry);changed();}catch(error){const status=node("p",error.message,"state-message");status.setAttribute("role","status");wrap.append(status);}
    },"button-link button-danger"));
    menu.append(contents);wrap.append(menu);if(storageError){const warning=node("p",storageError,"state-message");warning.setAttribute("role","status");wrap.append(warning);}return wrap;
  }
  const scalarFields=[
    ["meta","Creature summary","e.g. Medium humanoid, neutral"],["cr","Challenge","e.g. 2"],["ac","Armor class","e.g. 14"],["hp","Hit points","e.g. 32 (5d8 + 10)"],["block","Block pool / check","e.g. 3 / +5"],["speed","Speed","e.g. 30 ft., climb 20 ft."],["proficiency_bonus","Proficiency bonus","e.g. +2"],["saving_throws","Saving throws","e.g. STR +5, CON +4"],["skills","Skills","e.g. Perception +4"],["senses","Senses","e.g. darkvision 60 ft."],["languages","Languages","e.g. Common, Draconic"],["damage_resistances","Damage resistances","e.g. cold"],["damage_immunities","Damage immunities","e.g. poison"],["damage_vulnerabilities","Damage vulnerabilities",""],["condition_immunities","Condition immunities",""],
    ["encounter_theme","Theme / setting","e.g. Wilderness"]
  ];
  const actionFields=[["traits","Traits"],["actions","Actions"],["bonus_actions","Bonus actions"],["reactions","Reactions"],["legendary_actions","Legendary actions"],["mythic_actions","Mythic actions"],["lair_actions","Lair actions"],["regional_effects","Regional effects"]];
  function preview(entry,helpers={}){
    if(globalThis.MonsterViews){const block=globalThis.MonsterViews.statblock(entry,helpers);block.classList.add("monster-editor-preview");return block;}
    const wrap=node("article",undefined,"monster-editor-preview stat-block"),d=entry.details||{};wrap.append(node("h2",entry.name||"Your monster"));if(d.meta)wrap.append(node("p",d.meta,"monster-meta"));const stats=node("dl",undefined,"stats monster-stats");
    for(const[key,title]of[["ac","Armor class"],["hp","Hit points"],["block","Block"],["speed","Speed"],["cr","Challenge"]])if(d[key]!=null&&d[key]!==""){const field=node("div");field.append(node("dt",title),node("dd",String(d[key])));stats.append(field);}wrap.append(stats);
    if(d.abilities){const scores=node("dl",undefined,"stats monster-abilities");for(const[key,value]of Object.entries(d.abilities)){const field=node("div");field.append(node("dt",key.toUpperCase()),node("dd",String(value)));scores.append(field);}wrap.append(scores);}
    for(const[key,title]of scalarFields.slice(6))if(d[key])wrap.append(node("p",title+": "+(typeof d[key]==="object"?JSON.stringify(d[key]):d[key])));if(d.description||d.desc)wrap.append(node("p",d.description||d.desc));
    for(const[key,title]of actionFields)if(d[key]?.length){wrap.append(node("h3",title));for(const row of d[key]){const p=node("p");p.append(node("strong",row.name+". "),document.createTextNode(row.description));if(row.block_dc)p.append(document.createTextNode(" Block DC "+row.block_dc+"."));wrap.append(p);}}return wrap;
  }
  function open(section,original,changed,duplicate=false){
    document.querySelector("dialog.monster-editor-dialog")?.remove();const seed=original?clone(original):{name:"",group:"Custom monsters",source:newSource,details:{meta:"Medium humanoid",cr:"1",ac:"12",hp:"20 (3d8 + 6)",block:"2 / +2",speed:"30 ft.",abilities:{str:"10",dex:"14",con:"14",int:"10",wis:"10",cha:"10"},actions:[]}};
    // The source form treats an unchanged typed reimport as the same monster.
    const baseline=original&&!duplicate?{key:id(original),value:flatten(original)}:null;
    if(duplicate){seed.name+=" (copy)";delete seed.details.id;}
    const dialog=node("dialog",undefined,"monster-editor-dialog");dialog.setAttribute("aria-labelledby","monster-editor-title");dialog.setAttribute("data-view","edit");const heading=node("header",undefined,"monster-editor-heading");heading.append(node("h2",original&&!duplicate?"Edit monster":"Create monster"));heading.firstChild.id="monster-editor-title";heading.append(button("Close",()=>dialog.close()));dialog.append(heading);
    globalThis.PopupDismissal?.bind(dialog,{dismiss:()=>dialog.close()});
    const body=node("div",undefined,"monster-editor-body"),form=node("form",undefined,"monster-editor-form"),previewHost=node("section",undefined,"monster-editor-preview-host");form.id="monster-statblock-form";previewHost.setAttribute("aria-label","Live statblock preview");const fields=new Map(),rowLists=new Map();
    const viewbar=node("div",undefined,"monster-editor-viewbar");viewbar.setAttribute("role","group");viewbar.setAttribute("aria-label","Editor view");
    function setView(view){dialog.setAttribute("data-view",view);for(const control of views)control.setAttribute("aria-pressed",String(control.getAttribute("data-view")===view));}
    const views=["edit","preview"].map(view=>button(view==="edit"?"Edit":"Preview",()=>setView(view),"monster-editor-view"));
    views.forEach((control,index)=>{control.setAttribute("data-view",index?"preview":"edit");control.setAttribute("aria-pressed",String(!index));viewbar.append(control);});dialog.append(viewbar);
    function field(parent,key,title,value,placeholder="",multiline=false){const label=node("label",title),input=node(multiline?"textarea":"input");input.value=String(value??"");if(placeholder)input.placeholder=placeholder;if(multiline)input.rows=4;label.append(input);parent.append(label);fields.set(key,input);return input;}
    const identity=node("fieldset");identity.append(node("legend","Basics"));field(identity,"name","Name",seed.name).required=true;field(identity,"group","Collection",seed.group).required=true;
    if(!original||duplicate){
      const {label,select}=sourceSelect(section,newSource);identity.append(label);fields.set("source",select);
    }else if(seed.source)identity.append(node("p",`Source file: data/${seed.source}`,"state-message"));
    const combat=node("fieldset"),defenses=node("fieldset");combat.append(node("legend","Combat statistics"));defenses.append(node("legend","Senses and defenses"));
    const themeText=value=>Array.isArray(value)?value.join("\n"):value??"";
    for(const[key,title,placeholder]of scalarFields){
      if(key==="encounter_theme"){field(identity,key,title,themeText(seed.details[key]),placeholder,true);identity.append(node("p","One theme per line. Leave blank for no theme.","state-message"));continue;}
      if(object(seed.details[key])||Array.isArray(seed.details[key]))continue;const parent=["meta","cr"].includes(key)?identity:["ac","hp","block","speed","proficiency_bonus"].includes(key)?combat:defenses;field(parent,key,title,seed.details[key],placeholder);
    }form.append(identity,combat,defenses);
    const abilities=node("fieldset");abilities.append(node("legend","Ability scores"));for(const key of globalThis.RulesConfig.abilityCodes)field(abilities,"ability_"+key,key.toUpperCase(),seed.details.abilities?.[key]??"");form.append(abilities);
    const descriptionKey=Object.hasOwn(seed.details,"desc")&&!seed.details.description?"desc":"description";
    const story=node("fieldset");story.append(node("legend","Description"));field(story,"description","Description and lore",seed.details[descriptionKey],"",true);form.append(story);
    for(const[key,title]of actionFields){const box=node("fieldset");box.append(node("legend",title));const rows=node("div");box.append(rows);const list=[];rowLists.set(key,list);
      const add=(value={name:"",description:""})=>{const wrap=node("div",undefined,"monster-action-row"),nameLabel=node("label","Name"),name=node("input"),descLabel=node("label","Description"),description=node("textarea"),blockLabel=node("label","Block DC (if applicable)"),block=node("input");name.value=value.name||"";description.value=value.description||"";description.rows=3;block.value=String(value.block_dc??"");nameLabel.append(name);descLabel.append(description);blockLabel.append(block);const row={seed:clone(value),name,description,block,wrap};list.push(row);wrap.append(nameLabel,descLabel,blockLabel,button("Remove",()=>{list.splice(list.indexOf(row),1);wrap.remove();update();}));rows.append(wrap);};
      box.append(button("Add "+title.toLowerCase().replace(/s$/,""),()=>{add();update();}));form.append(box);box._populate=()=>{for(const row of seed.details[key]||[])add(row);};
    }
    const known=new Set([...scalarFields.map(row=>row[0]),...actionFields.map(row=>row[0]),"abilities","description","desc"]),extras=Object.fromEntries(Object.entries(seed.details).filter(([key])=>key!=="encounter_theme"&&(!known.has(key)||object(seed.details[key])||Array.isArray(seed.details[key])&&!actionFields.some(row=>row[0]===key))));
    const advanced=node("details");advanced.append(node("summary","Additional fields (JSON)"));field(advanced,"extras","Preserved source fields and additional statistics",JSON.stringify(extras,null,2),"",true);fields.get("extras").rows=8;form.append(advanced);
    const message=node("p","","monster-editor-message");message.setAttribute("role","status");const footer=node("footer",undefined,"monster-editor-footer"),actions=node("div",undefined,"monster-editor-actions"),submit=node("button","Save monster","monster-primary");submit.type="submit";submit.setAttribute("form",form.id);actions.append(submit,button("Cancel",()=>dialog.close()));footer.append(message,actions);body.append(form,previewHost);dialog.append(body,footer);
    function collect(){
      let details;
      try{details=JSON.parse(fields.get("extras").value||"{}");}catch(_){throw new Error("Additional fields must contain valid JSON.");}
      if(!object(details))throw new Error("Additional fields must be a JSON object.");
      const read=(into,key,input,base)=>{
        const value=input.value.trim();
        if(input.value===String(base[key]??"")&&Object.hasOwn(base,key))into[key]=base[key];
        else if(value)into[key]=value;
        else delete into[key];
      };
      for(const [key]of scalarFields)if(key!=="encounter_theme"&&fields.has(key))read(details,key,fields.get(key),seed.details);
      const themeInput=fields.get("encounter_theme").value;
      if(themeInput===themeText(seed.details.encounter_theme)&&Object.hasOwn(seed.details,"encounter_theme"))details.encounter_theme=clone(seed.details.encounter_theme);
      else{const labels=themeInput.split(/\r?\n/).map(title=>title.trim()).filter(Boolean);if(labels.length)details.encounter_theme=labels.length===1?labels[0]:labels;else delete details.encounter_theme;}
      for(const key of ["desc","description"])if(Object.hasOwn(seed.details,key))details[key]=seed.details[key];
      read(details,descriptionKey,fields.get("description"),seed.details);
      const abilities={...seed.details.abilities};
      for(const key of globalThis.RulesConfig.abilityCodes)read(abilities,key,fields.get("ability_"+key),seed.details.abilities||{});
      if(Object.hasOwn(seed.details,"abilities")||Object.keys(abilities).length)details.abilities=seed.details.abilities===null&&!Object.keys(abilities).length?null:abilities;
      for(const [key,list]of rowLists){
        const rows=list.map(row=>{
          const result={...row.seed};
          read(result,"name",row.name,row.seed);read(result,"description",row.description,row.seed);read(result,"block_dc",row.block,row.seed);
          result.name??="";result.description??="";
          return result;
        });
        if(rows.length||Array.isArray(seed.details[key]))details[key]=rows;
        else if(Object.hasOwn(seed.details,key))details[key]=seed.details[key];
      }
      return {...seed,name:fields.get("name").value,group:fields.get("group").value,source:fields.get("source")?.value??seed.source,details};
    }
    function update(){
      if(!fields.has("extras"))return;
      try{
        const draft=collect(),extras=fields.get("extras");
        checkSpellReferences(draft.details.spell_references);
        previewHost.replaceChildren(preview(draft,{
          spellEffectHelp:"Save the monster to keep your choices.",
          onConfigurationChange(configured,key){
            const extra=JSON.parse(extras.value||"{}");
            extra[key]=configured.details[key];
            extras.value=JSON.stringify(extra,null,2);
          }
        }));
        message.textContent="";
      }catch(error){previewHost.replaceChildren();message.textContent=error.message;}
    }
    form.addEventListener("input",update);form.addEventListener("invalid",()=>setView("edit"),true);form.addEventListener("submit",event=>{
      event.preventDefault();try{
        const draft=collect();
        if(baseline){
          const current=section.entries.find(entry=>id(entry)===baseline.key);
          if(!current||!equal(flatten(current),baseline.value))throw new Error("This monster changed after the editor was opened. Your draft is still here, and the latest saved version has been kept. Close and reopen the editor before saving.");
        }
        const result=save(section,original,draft,duplicate);dialog.close();changed(result);
      }catch(error){message.textContent=error.message;}
    });for(const fieldset of form.querySelectorAll("fieldset"))fieldset._populate?.();update();dialog.addEventListener("close",()=>dialog.remove());document.body.append(dialog);dialog.showModal();fields.get("name").focus();
  }
  globalThis.MonsterEditor={apply,save,reset,validate,id,originalName,toolbar,editor,open,searchable,sourceChoices,sourceCollection,importCollection,backup,importBackup,inlineFragment,stringifyYaml,parseYaml,preview,get storageError(){return storageError;}};
})();
