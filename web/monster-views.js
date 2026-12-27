"use strict";

// Creature presentation is independent of source file shape and reader routes.
(() => {
  const names = new Intl.Collator("en", {numeric:true, sensitivity:"base"});
  const alphabetic = rows => [...rows].sort((a,b)=>names.compare(a.name,b.name));
  const types=Object.freeze(["aberration","beast","celestial","construct","dragon","elemental","fey","fiend","giant","humanoid","monstrosity","ooze","plant","undead","object"]);
  const titles=Object.freeze(Object.fromEntries(types.map(type=>[type,type[0].toUpperCase()+type.slice(1)])));
  const normalize=value=>String(value??"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
  const cap=value=>String(value??"").replace(/^./,char=>char.toUpperCase());
  const object=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
  const present=value=>value!=null&&value!==""&&(!Array.isArray(value)||value.length>0);
  const provenance=key=>/^(?:original_|source_|conversion_|replacement_sources$|fallback_reference$|ability_score_sources$)/.test(key);
  function challenge(value){
    if(typeof value!=="number"&&typeof value!=="string")return null;
    const text=String(value).trim().replace(/^CR\s*/i,"").replace(/[⅛¼½]/g,char=>({"⅛":"1/8","¼":"1/4","½":"1/2"})[char]);
    const match=text.match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?(?:\s*\([^)]*\))?$/);
    if(!match)return null;const number=Number(match[1])/(match[2]?Number(match[2]):1);return Number.isFinite(number)&&number>=0?number:null;
  }
  function metadata(entry){
    const value=entry?.details||{},meta=typeof value.meta==="string"?value.meta.trim():"";
    const explicitType=typeof value.type==="string"?value.type.trim():"",rawType=explicitType||meta;
    const matches=types.filter(type=>new RegExp("\\b"+type+"(?:s)?\\b","i").test(rawType));
    const size=typeof value.size==="string"&&value.size.trim()?cap(value.size.trim()):cap(meta.match(/\b(tiny|small|medium|large|lage|huge|gargantuan)\b/i)?.[1]?.replace(/^lage$/i,"large")||"");
    const alignment=typeof value.alignment==="string"?value.alignment.trim():(meta.split(/[,;]/).find(piece=>/\b(?:lawful|chaotic|neutral|good|evil|unaligned|alignment)\b/i.test(piece))||"").trim();
    const fallback=explicitType||(!matches.length?meta.replace(/\b(?:tiny|small|medium|large|lage|huge|gargantuan)\b/ig,"").split(/[,;]/)[0].trim():"");
    const type=matches.length?matches.map(type=>titles[type]).join(" / "):cap(fallback)||"Unknown";
    const rawCR=value.cr??value.challenge??value.challenge_rating;
    const cr=present(rawCR)?String(rawCR).replace(/^CR\s*/i,"").trim():"";
    const explicitSummary=[value.size,value.type,value.alignment].some(value=>typeof value==="string"&&value.trim());
    const summaryType=explicitType||meta.replace(/\b(?:tiny|small|medium|large|lage|huge|gargantuan)\b/i,"").split(/[,;]/).filter(piece=>!(/\b(?:lawful|chaotic|neutral|good|evil|unaligned|alignment)\b/i.test(piece))).join(",").trim();
    const summary=explicitSummary?[[size,summaryType||type!=="Unknown"&&type].filter(Boolean).join(" "),alignment].filter(Boolean).join(", "):meta||[size,type!=="Unknown"?type:"",alignment].filter(Boolean).join(", ");
    return{size,type,types:matches.length?matches:["unknown"],alignment,cr,challenge:challenge(rawCR),summary};
  }
  function matches(entry,filters={},meta=metadata(entry)){
    const type=normalize(filters.type);
    if(filters.family&&normalize(family(entry))!==normalize(filters.family))return false;
    if(filters.theme&&!themes(entry).some(title=>normalize(title)===normalize(filters.theme)))return false;
    if(type&&type!=="all"&&!meta.types.includes(type)&&normalize(meta.type)!==type)return false;
    const selection=normalize(filters.cr),number=meta.challenge;
    if(selection&&selection!=="all"){
      if(["unknown","unrated"].includes(selection)){if(number!==null)return false;}
      else{
        if(number===null)return false;
        const range=selection.match(/^(.+?)\s*(?:-|–|to)\s*(.+)$/),minimum=selection.match(/^(.+?)\s*\+$/);
        if(range){const low=challenge(range[1]),high=challenge(range[2]);if(low===null||high===null||number<low||number>high)return false;}
        else if(minimum){const low=challenge(minimum[1]);if(low===null||number<low)return false;}
        else if(number!==challenge(selection))return false;
      }
    }
    if(present(filters.crMin)){const low=challenge(filters.crMin);if(low===null||number===null||number<low)return false;}
    if(present(filters.crMax)){const high=challenge(filters.crMax);if(high===null||number===null||number>high)return false;}
    return true;
  }
  function themes(entry){
    const value=entry?.details?.encounter_theme;
    const labels=[],seen=new Set();
    for(const title of Array.isArray(value)?value:[value]){
      if(typeof title!=="string"||!title.trim())continue;
      const key=normalize(title);if(seen.has(key))continue;seen.add(key);labels.push(title.trim());
    }
    return labels.length?labels:["Other encounters"];
  }
  const theme=entry=>themes(entry).join(" · ");
  function family(entry){
    const match=String(entry?.source||'').match(/^monsters\/(?:.*\/)?([^/]+)\.ya?ml$/i);
    if(match)return cap(match[1].replace(/[-_]+/g,' '));
    return /^(?:spells|draft-spells|geomancy-review|draft-reference)\//.test(entry?.source||'')?'Spell summons':'Other creatures';
  }
  function groupsFor(entries,label){
    const groups=new Map(),collate=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
    for(const entry of entries){const labels=label(entry),seen=new Set();for(const title of Array.isArray(labels)?labels:[labels]){const key=normalize(title);if(seen.has(key))continue;seen.add(key);if(!groups.has(key))groups.set(key,{title,entries:[]});groups.get(key).entries.push(entry);}}
    return [...groups.values()].sort((a,b)=>collate.compare(a.title,b.title)).map(group=>({...group,count:group.entries.length,entries:group.entries.slice().sort((a,b)=>collate.compare(a.name,b.name))}));
  }
  const themesFor=entries=>groupsFor(entries,themes);
  const familiesFor=entries=>groupsFor(entries,family);
  function isFamilyOverview(params={}){
    return params.newest!=="1"&&!params.family&&!params.theme&&!params.group&&!params.filter&&!params.type&&!params.cr&&!params.browse&&!params.sort&&!['list','pages'].includes(params.view);
  }
  function additionGroups(rows){
    const groups=new Map(),collate=new Intl.Collator(undefined,{numeric:true,sensitivity:"base"});
    for(const row of rows){
      const batch=row.entry?.details?.source_addition_batch;
      const valid=object(batch)&&typeof batch.id==="string"&&batch.id.trim()&&typeof batch.label==="string"&&batch.label.trim()&&
        ["number","string"].includes(typeof batch.order)&&String(batch.order).trim()!==""&&Number.isSafeInteger(Number(batch.order))&&Number(batch.order)>=0;
      const id=valid?batch.id.trim():null;
      if(!groups.has(id))groups.set(id,{id,title:valid?batch.label.trim():"Earlier additions",order:valid?Number(batch.order):-Infinity,rows:[]});
      groups.get(id).rows.push(row);
    }
    return [...groups.values()].sort((a,b)=>b.order-a.order||collate.compare(a.title,b.title)||collate.compare(a.id||"",b.id||"")).map(group=>({...group,count:group.rows.length}));
  }
  function additionList(rows,helpers){
    const {el}=helpers,list=el("div","monster-additions");
    for(const group of additionGroups(rows)){
      const section=el("section","monster-addition-batch"),header=el("header","monster-batch-header");
      header.append(el("h2","monster-batch-heading",group.title),el("span","monster-batch-count",group.count+" "+(group.count===1?"creature":"creatures")));
      section.append(header,expandableList(group.rows,helpers));list.append(section);
    }
    return list;
  }
  function familyDirectory(entries,helpers){
    const {el,link}=helpers,grid=el('div','groups monster-families');
    for(const group of familiesFor(entries)){
      const card=link('',{section:'monsters',family:group.title,view:'list'},'panel-link monster-family-card');
      card.append(el('span','panel-name',group.title),el('span','panel-count',group.count+' '+(group.count===1?'monster':'monsters')),el('span','panel-examples',group.entries.slice(0,3).map(entry=>cap(entry.name)).join(' · ')));
      grid.append(card);
    }return grid;
  }
  function ability(entry,key){
    const raw=entry?.details?.abilities?.[key],value=object(raw)?raw.score??raw.value:raw;
    if(!present(value))return{score:"—",modifier:"—",text:"—",title:"Ability score not recorded"};
    const text=String(value).trim(),numeric=/^\d+$/.test(text)?Number(text):null;
    if(numeric!==null&&Number.isSafeInteger(numeric)){const modifier=globalThis.RulesConfig.abilityModifier(numeric),signed=modifier>=0?"+"+modifier:String(modifier);return{score:text,modifier:signed,text:text+" ("+signed+")",title:"Score "+text+", modifier "+signed};}
    const explicit=object(raw)?raw.modifier:entry?.details?.ability_modifiers?.[key];
    const printed=present(explicit)?String(explicit).trim():text.match(/([+-]\d+)\s*(?:modifier|\)?\s*;?\s*score not recorded)/i)?.[1]||text.match(/modifier\s*([+-]\d+)/i)?.[1];
    if(printed){const signed=/^-/.test(printed)?printed:"+"+printed.replace(/^\+/,"");const score=text.match(/^\d+\s*[–-]\s*\d+/)?.[0]||"—";return{score,modifier:signed,text:score+" ("+signed+")",title:"Exact score not recorded; modifier "+signed};}
    return{score:text,modifier:"varies",text:text+" (varies)",title:"Variable ability score; calculate its modifier after rolling"};
  }
  const fieldLabels={ac:"Armor Class",hp:"Hit Points",block:"Block",speed:"Speed",saving_throws:"Saving Throws",skills:"Skills",damage_vulnerabilities:"Damage Vulnerabilities",vulnerabilities:"Vulnerabilities",damage_resistances:"Damage Resistances",resistances:"Resistances",damage_immunities:"Damage Immunities",immunities:"Immunities",condition_immunities:"Condition Immunities",senses:"Senses",languages:"Languages",proficiency_bonus:"Proficiency Bonus",cr:"Challenge",spell_save_dc:"Spell Save DC",spell_attack:"Spell Attack",casting_ability:"Casting Ability",damage_reduction:"Damage Reduction"};
  const label=key=>fieldLabels[key]||cap(String(key).replace(/_/g," "));
  const actionFields=[["traits","Monster Properties"],["actions","Actions"],["bonus_actions","Bonus Actions"],["reactions","Reactions"],["legendary_actions","Legendary Actions"],["mythic_actions","Mythic Actions"],["lair_actions","Lair Actions"],["regional_effects","Regional Effects"]];
  const itemFields=['equipment','items','inventory','gear','armor_rules','armor_reference'];
  const emptyEquipmentText=value=>/^(?:none|n\/a|—|-|no (?:(?:manufactured|carried|additional|notable|listed|personal|mundane|special|worn) )*(?:items?|equipment|gear|weapons?|armor)(?: (?:recorded|listed|carried|noted))?|(?:this (?:monster|creature)|it) (?:(?:has|carries) no|does not (?:have|carry) any|doesn't (?:have|carry) any) (?:items?|equipment|gear|weapons?))\.?$/i.test(String(value??'').trim().replace(/\s+Natural attacks and innate defenses are not worn equipment\.\s*$/i,''));
  function equipmentContent(value){
    if(typeof value==='string')return emptyEquipmentText(value)?undefined:value;
    if(Array.isArray(value)){const items=value.map(equipmentContent).filter(present);return items.length?items:undefined;}
    if(object(value)){
      const description=value.description??value.desc;
      if(present(description)&&emptyEquipmentText(description)&&(!value.name||/^(?:equipment|items?|gear|none)\.?$/i.test(value.name)))return undefined;
      const result=Object.fromEntries(Object.entries(value).map(([key,item])=>[key,equipmentContent(item)]).filter(([,item])=>present(item)));
      return Object.keys(result).length?result:undefined;
    }return value;
  }
  let cardSequence=0;
  function savingThrows(details){
    const bonuses=new Map(),notes=[],names={strength:'str',dexterity:'dex',constitution:'con',intelligence:'int',wisdom:'wis',charisma:'cha'};
    const code=name=>names[name.toLowerCase()]||name.toLowerCase();
    function read(raw){
      if(Array.isArray(raw)){for(const value of raw)read(value);return;}
      if(object(raw)){for(const [key,value]of Object.entries(raw))read(key+': '+(object(value)?JSON.stringify(value):value));return;}
      if(!present(raw))return;
      const text=String(raw).replace(/[−–]/g,'-'),pattern=/\b(strength|dexterity|constitution|intelligence|wisdom|charisma|str|dex|con|int|wis|cha)\s*:?\s*([+-]?\d+)(?=\s*(?:[,;|]|$))/gi;
      const rest=text.replace(pattern,(_,name,value)=>{bonuses.set(code(name),Number(value));return '';})
        .replace(/\b(?:and|saving throws?|saves?)\b/gi,'').replace(/[\s,;:/|.]+/g,'');
      if(rest)notes.push(String(raw));
    }
    read(details.saving_throws);read(details.saves);return{bonuses,notes};
  }
  // Normalize imported shapes for play without altering editable source records.
  function presentation(source){
    const d=JSON.parse(JSON.stringify(source||{}));
    for(const key of itemFields)if(Object.hasOwn(d,key)){const value=equipmentContent(d[key]);if(present(value))d[key]=value;else delete d[key];}
    const records=value=>Array.isArray(value)?value:object(value)?Object.entries(value).map(([name,description])=>({name,description})):present(value)?String(value).split(/\|+/).map(text=>{const match=text.trim().match(/^([^:.]{1,90})[:.]\s+([\s\S]+)$/);return match?{name:match[1],description:match[2]}:{name:"",description:text.trim()};}):[];
    d.traits=[...records(d.traits),...records(d.properties)];delete d.properties;
    d.actions=records(d.actions);
    if(d.multiattack){
      if(!d.actions.some(row=>/multiattack/i.test(row.name||""))){
        const repeated=d.actions.filter(row=>/\(\d+x\)/i.test(row.name||"")&&!/^Spell:/i.test(row.description||""));
        const text=String(d.multiattack).startsWith("The source permits repeated physical attacks:")?repeated.map(row=>{const m=row.name.match(/^(.*?)\s*\((\d+)x\)/i);return `Make ${m[2]} ${m[1]} attacks as one Attack action.`;}).join(" ")+" Other attacks are alternatives.":d.multiattack;
        d.actions.unshift({name:"Multiattack",description:text});
      }
      for(const row of d.actions){
        if(!/multiattack/i.test(row.name||"")&&/\(\d+x\)/i.test(row.name||"")&&!/^Spell:/i.test(row.description||"")){
          row.name=row.name.replace(/\s*\(\d+x\)/i,"");
          row.description=String(row.description||"").replace(/^Make \w+ .*? attacks as one Attack action, each /i,"Attack ").replace(/Each unblocked strike deals /i,"Unblocked strike: ");
        }
      }delete d.multiattack;
    }
    const extra=(typeof d.additional_rules==="string"?d.additional_rules:"").split(/\n+/).filter(line=>line.trim()&&!/^\s*(?:Senses|Languages|Challenge|CR)\s*:?\s+/i.test(line));
    if(extra.length){if(/Human names:|Dwarf names:/i.test(extra.join(" "))){d.description=[d.description,extra.join("\n")].filter(Boolean).join("\n\n");}else d.additional_rules=extra.join("\n");}
    if(typeof d.additional_rules==="string"&&(!extra.length||/Human names:|Dwarf names:/i.test(extra.join(" "))))delete d.additional_rules;
    if(/^\d+$/.test(String(d.speed||"")))d.speed+=" ft.";
    if(typeof d.senses==="string")d.senses=d.senses.replace(/ \(untrained default; special senses not recorded\)/g,"");
    const ordered=value=>Array.isArray(value)?value.map(ordered):object(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])])):value;
    for(const key of ["traits","actions","bonus_actions","reactions","legendary_actions","lair_actions"]){
      if(!d[key])continue;
      const seen=new Set();
      d[key]=records(d[key]).filter(row=>{if(typeof row.description==="string")row.description=row.description.replace(/Existing SRD [^.]+ supplies [^.]+\./g,"").trim();
        row.name=String(row.name||"").replace(/\s*[–—-]\s*(?:existing )?[^–—]+ alternative$/i,"");
        const signature=JSON.stringify(ordered({...row,name:normalize(row.name),description:normalize(row.description)}));if(seen.has(signature))return false;seen.add(signature);return true;});
    }
    return d;
  }
  // Optional infusion choices describe a local configuration; source stats remain intact.
  const materialEffectFields=Object.freeze(['ac','meleeAttack','meleeBlockDC','meleeDamage']);
  const upgradeEffectFields=Object.freeze(['str','dex','walkSpeed','attackRolls','sizeSteps','combatBlock','extraAttacks','stealth']);
  const materialId=option=>typeof option.id==='string'&&option.id.trim()?option.id:String(option.name||'').trim();
  const materialExclusiveGroup=option=>typeof option.exclusive_group==='string'?option.exclusive_group.trim():'';
  function materialPolicyNumber(raw){
    const number=typeof raw==='number'?raw:typeof raw==='string'&&/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw.trim())?Number(raw.trim()):NaN;
    return Number.isFinite(number)&&number>=0?number:NaN;
  }
  function materialCost(option){
    const raw=option.cost_gp??option.cost;
    if(typeof raw==='number')return Number.isFinite(raw)&&raw>=0?raw:NaN;
    if(typeof raw!=='string'||!/^\s*\d+(?:,\d{3})*(?:\.\d+)?\s*(?:gp|gold)?\s*$/i.test(raw))return NaN;
    return Number(raw.replace(/\s*(?:gp|gold)\s*$/i,'').replace(/,/g,'').trim());
  }
  function materialConfiguration(options,selected=[],policy={}){
    const available=(Array.isArray(options)?options:[]).filter(option=>object(option)&&present(option.name)),identities=new Map(),aliases=new Map();
    for(const option of available)if(typeof option.id==='string'&&option.id.trim())identities.set(option.id,option);
    for(const option of available)for(const value of [option.name,...(Array.isArray(option.aliases)?option.aliases:[])]){
      const key=normalize(value);if(!key)continue;
      aliases.set(key,aliases.has(key)&&aliases.get(key)!==option?null:option);
    }
    const canonical=[],seen=new Set();
    for(const token of Array.from(selected || [])){
      const exact=String(token),key=normalize(exact);if(!key)continue;
      const option=identities.get(exact)||aliases.get(key),value=option?materialId(option):exact;
      if(seen.has(value))continue;seen.add(value);canonical.push(value);
    }
    const maximum=materialPolicyNumber(policy?.maxChoices),maxChoices=Number.isSafeInteger(maximum)?maximum:null,wanted=new Set(canonical),chosen=[],chosenIds=new Set(),exclusiveGroups=new Set();
    for(const option of available){
      const key=materialId(option),group=materialExclusiveGroup(option);
      if(!wanted.has(key)||chosenIds.has(key)||chosen.length>=(maxChoices??Infinity)||group&&exclusiveGroups.has(group))continue;
      chosen.push(option);chosenIds.add(key);if(group)exclusiveGroups.add(group);
    }
    const inactive=canonical.filter(token=>!chosenIds.has(token)),selection=[...chosen.map(materialId),...inactive];
    const costs=chosen.map(materialCost);
    const knownCosts=costs.every(cost=>Number.isFinite(cost)&&cost>=0);
    const subtotal=costs.reduce((sum,cost)=>sum+(Number.isFinite(cost)?cost:0),0);
    const minimum=materialPolicyNumber(policy?.minimumCostGp),minimumCostGp=Number.isFinite(minimum)?minimum:0;
    const surcharge=(Array.isArray(policy?.surcharges)?policy.surcharges:[]).map(row=>({count:materialPolicyNumber(row?.count),gp:materialPolicyNumber(row?.gp)})).filter(row=>Number.isSafeInteger(row.count)&&row.count>=1&&Number.isFinite(row.gp)&&chosen.length>=row.count).reduce((sum,row)=>sum+row.gp,0);
    const fields=policy?.kind==='upgrades'?upgradeEffectFields:materialEffectFields;
    const effects=Object.fromEntries(fields.map(key=>[key,0]));
    for(const option of chosen)for(const key of fields){
      const raw=option.effects?.[key],amount=typeof raw==='number'||typeof raw==='string'&&/^[+-]?\d+$/.test(raw.trim())?Number(raw):NaN;
      if(Number.isSafeInteger(amount))effects[key]+=amount;
    }
    return{chosen,selection,inactive,maxChoices,subtotal,cost:knownCosts?Math.max(minimumCostGp,subtotal)+surcharge:null,knownCosts,effects,
      armorBonus:effects.ac??0,meleeBonus:effects.meleeAttack??0};
  }
  function upgradeChanges(entry,config){
    const {effects,chosen}=config;
    const changes=[];
    function add(label,base,bonus,unit=''){
      if(!bonus)return;
      const total=base==null?(bonus>0?'+'+bonus:String(bonus)):Number(base)+bonus;
      changes.push(label+' '+total+unit);
    }
    for(const [key,label] of [['str','Strength'],['dex','Dexterity']]){
      const score=ability(entry,key).score;
      add(label,/^\d+$/.test(score)?score:null,effects[key]);
    }
    const walk=String(entry.details.speed??'').match(/^\s*(\d+)\s*ft\b/i);
    add('Walking speed',walk?.[1],effects.walkSpeed,' ft.');
    add('Attack and spell attack rolls',null,effects.attackRolls);
    add('Block at the start of combat',null,effects.combatBlock);
    add('Stealth',null,effects.stealth);
    if(effects.extraAttacks)changes.push('Extra attacks '+effects.extraAttacks);

    const sizes=['Tiny','Small','Medium','Large','Huge','Gargantuan'];
    const overrides=[...new Set(chosen.map(option=>option.effects?.size).filter(size=>sizes.includes(size)))];
    if(overrides.length||effects.sizeSteps){
      const base=metadata(entry).size,index=sizes.indexOf(base),size=sizes[index+effects.sizeSteps];
      if(!overrides.length&&index>=0&&size)changes.push('Size '+size);
      else{
        const parts=[...overrides];
        if(effects.sizeSteps)parts.push((effects.sizeSteps>0?'increase':'decrease')+' by '+Math.abs(effects.sizeSteps)+' size category');
        changes.push('Size effects: '+parts.join(', '));
      }
    }
    const dice=chosen.map(option=>option.effects?.maxHpDice).filter(value=>typeof value==='string'&&/^\d+d\d+$/.test(value));
    if(dice.length)changes.push('Maximum HP '+[entry.details.hp||'base',...dice].join(' + '));
    const features=chosen.flatMap(option=>Array.isArray(option.effects?.features)?option.effects.features:[]);
    changes.push(...new Set(features.filter(feature=>typeof feature==='string'&&feature.trim())));
    return changes.join(' · ');
  }
  function configuredEntry(entry,selected=entry?.details?.material_selection || []){
    const result=JSON.parse(JSON.stringify(entry));result.details ||= {};
    result.details.material_selection=materialConfiguration(result.details.material_options,selected,result.details.material_configuration).selection;
    return result;
  }
  function spellEffectChoices(section,refs,el,helpers,change){
    const lists=helpers.spellEffectLists??globalThis.DND_CATALOG?.find(row=>row.key==="monsters")?.spellEffectLists;
    refs.forEach((ref,index)=>{
      const options=lists?.find(list=>list.name===ref.name&&list.group===ref.group)?.effects||[];
      const selected=new Set(Array.isArray(ref.known_effects)?ref.known_effects:[]);
      const unlisted=[...selected].filter(name=>!options.includes(name));
      if(unlisted.length)section.append(el("p","monster-stat-line",ref.name+" known effects · "+unlisted.join(", ")));
      if(!options.length)return;
      const field=el("fieldset","spell-effect-choices"),legend=el("legend");
      const count=()=>{legend.textContent=ref.name+" · "+(selected.size-unlisted.length)+" of "+options.length+" effects known";};
      count();
      field.append(legend,el("p","result-meta",helpers.spellEffectHelp||"Save this creature in Entity Builder to keep your choices."));
      for(const name of options){
        const label=el("label","spell-effect-choice"),input=el("input");
        input.type="checkbox";input.value=name;input.checked=selected.has(name);
        input.addEventListener("change",()=>{
          if(input.checked)selected.add(name);else selected.delete(name);
          count();change(index,[...selected]);
        });
        label.append(input,el("span","",name));field.append(label);
      }
      section.append(field);
    });
  }
  function statblock(entry,helpers={}){
    // Keep the latest card configuration separate from both the catalog and its formatted presentation.
    let current=entry;
    function configure(next,key){current=next;helpers.onConfigurationChange?.(next,key);}
    const el=helpers.el||((tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=String(text);return node;});
    const depth=helpers.depth||2,heading=level=>"h"+Math.min(6,Math.max(2,level));
    const renderValue=(value,title="")=>helpers.renderValue?helpers.renderValue(value,depth+2,title):fallback(value);
    function fallback(value,renderText=text=>el("span","",text)){
      if(value===null||typeof value!=="object")return renderText(String(value??""));
      const wrap=el(Array.isArray(value)?"ul":"dl","monster-value");
      for(const[key,item]of Object.entries(value)){
        const child=el(Array.isArray(value)?"li":"div");
        if(!Array.isArray(value))child.append(el("strong","",label(key)+": "));
        child.append(fallback(item,renderText));wrap.append(child);
      }
      return wrap;
    }
    function spellReferenceValue(value,title){
      if(helpers.renderValue||!globalThis.RulePresentation?.formatBoldLabels)return renderValue(value,title);
      return fallback(value,text=>{
        const span=el("span");
        span.append(...globalThis.RulePresentation.formatBoldLabels(text,part=>el("span","",part),part=>el("b","",part)));
        return span;
      });
    }
    function compact(parent,title,value,className="monster-stat-line",render=renderValue){
      const row=el("div",className);row.append(el("strong","monster-stat-label",title+" "),render(value,title));parent.append(row);return row;
    }
    function fold(parent,title,value,className="monster-stat-note",render=renderValue){
      if(!present(value))return;const disclosure=el("details",className);disclosure.append(el("summary","",title),render(value,title));parent.append(disclosure);
    }
    const d=presentation(entry.details),meta=metadata(entry),known=new Set(["id","name","group","encounter_theme","meta","size","type","alignment","abilities","ability_modifiers","ability_score_status","notes","description","desc","source_ref","spell_references","status","cr","challenge","challenge_rating","xp","height","weight","hp_max_variant","spellcasting","spell_slots","limited_spell_uses","metamagic","material_options","material_selection","material_configuration","material_rules","summoned_by","builder_recipe"]);
    const policy=d.material_configuration || {},upgrades=policy.kind==='upgrades'&&Array.isArray(d.material_options)&&d.material_options.length>0;
    const block=el("article","stat-block monster-parchment");block.setAttribute("aria-label",entry.name+" statblock");
    const header=el("header","monster-stat-header");
    if(helpers.showTitle!==false){
      const title=el(heading(depth),"monster-stat-name",helpers.titleRoute&&helpers.link?"":cap(entry.name));
      if(helpers.titleRoute&&helpers.link)title.append(helpers.link(helpers.titleLabel||cap(entry.name),helpers.titleRoute,"monster-page-link"));
      header.append(title);
    }
    if(meta.summary)header.append(el("p","monster-stat-meta",(upgrades?"Base form: ":"")+meta.summary));if(d.status)header.append(el("p","monster-stat-status",d.status));
    if(meta.cr)header.append(el("span","monster-stat-challenge","CR "+meta.cr));block.append(header);
    const body=el("div","monster-stat-body monster-tabbed-body"),lead=el("div","monster-stat-lead"),saves=savingThrows(d),scoreNotes=[];
    for(const key of ["hp","ac","block","speed","proficiency_bonus"]){known.add(key);if(present(d[key]))compact(lead,label(key),d[key],"monster-stat-line monster-stat-metric");}
    const showScores=!meta.types.includes("object")||Object.keys(d.abilities||{}).length>0;
    const scores=el("dl","monster-score-grid");scores.setAttribute("aria-label","Ability scores and saving throws");
    for(const key of globalThis.RulesConfig.abilityCodes){
      const item=el("div","monster-score"),value=ability(entry,key),annotated=String(value.score).match(/^(\d+)\s*\([+-]\d+\)$/);
      const score=annotated?annotated[1]:value.score,numeric=/^\d+$/.test(String(score))?Number(score):null;
      const modifier=numeric!==null?globalThis.RulesConfig.abilityModifier(numeric):/^[+-]?\d+$/.test(value.modifier)?Number(value.modifier):null;
      let text=String(score);if(score==='—'&&modifier!==null)text+=' · mod '+value.modifier;
      const save=saves.bonuses.get(key);if(save!==undefined&&save!==modifier)text+=' / '+(save>=0?'+':'')+save;
      if(annotated)scoreNotes.push(key.toUpperCase()+': '+value.score);
      item.setAttribute("title",annotated?'Printed score: '+value.score:value.title);item.setAttribute("data-ability",key);
      item.append(el("dt","",key.toUpperCase()),el("dd","",text));scores.append(item);
    }if(showScores)body.append(scores);
    if(normalize(d.ability_score_status)==="reconstructed"){const badge=el("span","monster-score-status","Reconstructed scores");badge.setAttribute("title",d.source_ability_scores?.note||"Scores reconstructed from the source modifiers. Original modifiers are preserved in source notes.");body.append(badge);}
    const secondary=el("div","monster-stat-secondary");
    for(const key of Object.keys(fieldLabels).filter(key=>!["ac","hp","block","speed","cr","proficiency_bonus","saving_throws"].includes(key))){known.add(key);if(present(d[key])&&!["spell_save_dc","spell_attack","casting_ability"].includes(key))compact(secondary,label(key),d[key]);}
    known.add('saving_throws');known.add('saves');
    if(!showScores){for(const key of ['saving_throws','saves'])if(present(d[key]))compact(secondary,'Saving Throws',d[key]);}
    else if(saves.notes.length)compact(secondary,'Saving throw notes',saves.notes.join('; '));
    if(present(d.xp))compact(secondary,"XP",d.xp);body.append(secondary);
    const refs=Array.isArray(d.spell_references)?d.spell_references:[],spellRows=new Map(),visibleSpells=new Set();
    const spellIdentity=ref=>JSON.stringify([normalize(ref.name),normalize(ref.group)]);
    function spellLink(text,ref){
      const route={section:'spells',entry:ref.name,group:ref.group};
      const anchor=helpers.link?helpers.link(text,route,'monster-spell-link'):el('a','monster-spell-link',text);
      if(!helpers.link)anchor.setAttribute('href','index.html#section=spells&entry='+encodeURIComponent(ref.name)+(ref.group?'&group='+encodeURIComponent(ref.group):''));
      anchor.setAttribute('target','_blank');anchor.setAttribute('rel','noopener');return anchor;
    }
    function actionNumbers(text){
      const span=el('span'),pattern=/[+-]?\b(?:\d+(?:d\d+)?|d\d+)(?:\s*[+-]\s*\d+(?:d\d+)?)?(?:[–-]\d+)?(?:\/\d+)?%?/gi;
      let cursor=0;for(const match of String(text).matchAll(pattern)){if(match.index>cursor)span.append(el('span','',text.slice(cursor,match.index)));span.append(el('strong','monster-action-number',match[0]));cursor=match.index+match[0].length;}
      if(cursor<text.length)span.append(el('span','',text.slice(cursor)));return span;
    }
    function linked(text,emphasize=false){
      const span=el("span","monster-rule-description"),names=[...new Set(refs.flatMap(ref=>[ref.name,ref.source_spell]).filter(Boolean))].sort((a,b)=>b.length-a.length);
      const plain=text=>emphasize?actionNumbers(text):el('span','',text);
      if(!names.length){span.append(plain(text));return span;}

      // Match literal spell names; punctuation in titles has no regex meaning.
      let cursor=0;const lower=text.toLowerCase();
      while(cursor<text.length){let best=null;
        for(const name of names){let at=lower.indexOf(name.toLowerCase(),cursor);while(at>=0&&((at>0&&/[a-z]/i.test(text[at-1]))||/[a-z]/i.test(text[at+name.length]||"")))at=lower.indexOf(name.toLowerCase(),at+1);if(at>=0&&(!best||at<best.at))best={at,name};}
        if(!best){span.append(plain(text.slice(cursor)));break;}
        if(best.at>cursor)span.append(plain(text.slice(cursor,best.at)));
        const ref=refs.find(ref=>[ref.name,ref.source_spell].some(name=>normalize(name)===normalize(best.name)));
        visibleSpells.add(spellIdentity(ref));
        span.append(spellLink(text.slice(best.at,best.at+best.name.length),ref));cursor=best.at+best.name.length;
      }return span;
    }
    function ruleText(text,emphasize=false){
      // Only explicit author-written list lines change layout; never guess options from rule prose.
      if(!/^[\t ]*[-*•]\s+\S/m.test(text))return linked(text,emphasize);
      const content=el("div","monster-rule-content");let list=null,optionLines=[],lines=[];
      function paragraph(){if(lines.length){const p=el("p");p.append(linked(lines.join(" "),emphasize));content.append(p);lines=[];}}
      function option(){
        if(!optionLines.length)return;
        const text=optionLines.join(" "),item=el("li"),label=text.match(/^([^:]{1,120}:)\s*(.*)$/);
        if(label){const title=el("strong","monster-option-name");title.append(linked(label[1]+" ",emphasize));item.append(title,linked(label[2],emphasize));}
        else item.append(linked(text,emphasize));
        list.append(item);optionLines=[];
      }
      for(const line of text.split(/\r?\n/)){
        const bullet=line.match(/^[\t ]*[-*•]\s+(.+)/);
        if(bullet){
          paragraph();option();
          if(!list){list=el("ul","monster-rule-options");content.append(list);}
          optionLines=[bullet[1]];
        }else if(optionLines.length&&/^[\t ]+\S/.test(line))optionLines.push(line.trim());
        else{option();list=null;if(line.trim())lines.push(line.trim());else paragraph();}
      }
      option();paragraph();return content;
    }
    for(const key of ["traits","actions","bonus_actions","reactions"]){
      d[key]=(d[key]||[]).filter(row=>{
        const match=String(row.description||"").match(/^Spell: (.+?) \(([^)]+)\)\./);
        if(!match)return true;
        const ref=refs.find(ref=>normalize(ref.name)===normalize(match[1])&&normalize(ref.group)===normalize(match[2]));if(!ref)return true;
        const uses=String(row.name||"").match(/\((\d+x|[^)]*(?:day|rest)[^)]*)\)/i)?.[1]||"";
        const label=uses?uses.replace(/^(\d+)x$/,"$1 uses"):String(ref.level)==="0"?"At will":"";
        const signature=normalize(ref.name)+"|"+label;
        if(!spellRows.has(signature))spellRows.set(signature,{ref,label});return false;
      });
    }
    const casting=d.spellcasting,innate=(d.traits||[]).filter(row=>/spellcasting/i.test(row.name||""));
    d.traits=(d.traits||[]).filter(row=>!/spellcasting/i.test(row.name||""));
    const innateLines=typeof d.additional_rules==="string"?d.additional_rules.split("\n"):[];
    const castingLines=[],remainingLines=[];let castingRun=false;
    for(const line of innateLines){
      const text=line.trim(),marker=/cast the following spells|^At will:|^\d+\/day/i.test(text);
      if(marker||(castingRun&&/^\*/.test(text))){castingLines.push(line);castingRun=true;}
      else {remainingLines.push(line);if(text)castingRun=false;}
    }
    if(castingLines.length){const remaining=remainingLines.join("\n").trim();if(remaining)d.additional_rules=remaining;else delete d.additional_rules;}

    if(refs.length||casting||innate.length||castingLines.length||[d.spell_attack,d.spell_save_dc,d.casting_ability,d.spell_slots,d.metamagic,d.limited_spell_uses].some(present)){
      const section=el("section","monster-stat-section monster-stat-spellcasting");section.append(el(heading(depth+1),"monster-section-heading","Spellcasting"));
      const summary=el("div","monster-casting-summary");
      for(const [title,value]of [["Caster level",object(casting)?casting.level:null],["Casting ability",d.casting_ability??(object(casting)?casting.ability:null)],["Spell attack",d.spell_attack??(object(casting)?casting.attack_bonus:null)],["Save DC",d.spell_save_dc??(object(casting)?casting.save_dc:null)]])if(present(value))compact(summary,title,value);
      if(object(casting))for(const [title,printed,profile]of [["Profile casting ability",d.casting_ability,casting.ability],["Profile spell attack",d.spell_attack,casting.attack_bonus],["Profile save DC",d.spell_save_dc,casting.save_dc]])if(present(printed)&&present(profile)&&String(printed)!==String(profile))compact(summary,title,profile);
      if(summary.children.length)section.append(summary);
      if(present(d.limited_spell_uses))compact(section,"Spell use rules",d.limited_spell_uses);
      function castingSlots(title,value){
        if(!present(value)||(object(value)&&!Object.keys(value).length))return;
        const simple=object(value)&&Object.values(value).every(item=>!object(item)&&!Array.isArray(item));
        compact(section,title,simple?Object.entries(value).map(([level,count])=>`Level ${level}: ${count}`).join("; "):value,"monster-stat-line monster-casting-slots");
      }
      for(const row of innate)section.append(linked(row.description||""));
      for(const line of castingLines){const row=el("div","monster-casting-list");row.append(linked(line));section.append(row);}
      if(object(casting)){
        for(const key of ["description","rules"])if(present(casting[key]))section.append(typeof casting[key]==="string"?ruleText(casting[key]):renderValue(casting[key],label(key)));
        if(casting.cantrips?.length)(()=>{const row=el("div","monster-casting-list");row.append(el("strong","","At will: "),linked(casting.cantrips.join(", ")));section.append(row);})();
        for(const [level,names]of Object.entries(casting.spells||{})){const row=el("div","monster-casting-list");row.append(el("strong","",`Level ${level}: `),linked(names.join(", ")));section.append(row);}
        if(present(casting.innate)){
          if(object(casting.innate))for(const [use,names]of Object.entries(casting.innate)){const row=el("div","monster-casting-list");row.append(el("strong","","Innate "+(use==="at_will"?"at will":label(use))+": "),Array.isArray(names)?linked(names.join(", ")):renderValue(names,label(use)));section.append(row);}
          else compact(section,"Innate spells",casting.innate);
        }
        const castingKeys=new Set(["level","ability","save_dc","attack_bonus","description","rules","cantrips","spells","slots","innate"]);
        for(const [key,value]of Object.entries(casting))if(!castingKeys.has(key)&&present(value))compact(section,label(key),value);
      }else if(casting)section.append(linked(String(casting)));
      castingSlots("Spell slots",d.spell_slots);
      if(object(casting)&&JSON.stringify(casting.slots)!==JSON.stringify(d.spell_slots))castingSlots(present(d.spell_slots)?"Profile spell slots":"Spell slots",casting.slots);
      for(const {ref,label}of spellRows.values()){const row=el("div","monster-casting-list");if(label)row.append(el("strong","",label+": "));row.append(linked(ref.name));section.append(row);}
      const other=[...new Map(refs.filter(ref=>!visibleSpells.has(spellIdentity(ref))).map(ref=>[spellIdentity(ref),ref])).values()];
      if(other.length){const row=el("div","monster-casting-list");row.append(el("strong","","Known spells: "));for(const [index,ref]of other.entries()){if(index)row.append(el("span","",", "));row.append(spellLink(ref.name,ref));}section.append(row);}
      spellEffectChoices(section,refs,el,helpers,(index,names)=>{
        const next=JSON.parse(JSON.stringify(current));
        next.details.spell_references[index].known_effects=names;
        configure(next,"spell_references");
      });
      if(d.metamagic)compact(section,"Metamagic",d.metamagic);
      body.append(section);
    }
    for(const[key,title]of actionFields){known.add(key);if(!present(d[key]))continue;
      const section=el("section","monster-stat-section monster-stat-"+key);section.append(el(heading(depth+1),"monster-section-heading",title));
      const records=Array.isArray(d[key])?d[key]:object(d[key])?Object.entries(d[key]).map(([name,description])=>({name,description})):[d[key]];
      const action=key!=='traits',renderRule=value=>typeof value==='string'?ruleText(value,action):typeof value==='number'&&action?actionNumbers(String(value)):renderValue(value,title);
      for(const record of records){if(!object(record)){section.append(renderRule(record));continue;}const row=el("div","monster-named-rule"),ruleBody=el("div","monster-rule-body"),name=record.name??"",description=record.description??record.desc;
        if(name)row.setAttribute("data-action-name",String(name));row.setAttribute("data-action-field",key);
        if(name){const strong=el("strong","monster-rule-name");strong.append(el("em","",String(name).replace(/[.\s]+$/,"").trim()));row.append(strong);}
        if(present(description)){
          const text=renderRule(description);ruleBody.append(text);
          if(text.className==="monster-rule-content")row.className+=" monster-rule-with-options";
        }
        for(const[field,value]of Object.entries(record))if(!["name","description","desc"].includes(field)&&present(value))compact(ruleBody,label(field),value,"monster-rule-extra",renderRule);row.append(ruleBody);section.append(row);
      }body.append(section);
    }
    if(Array.isArray(d.material_options)&&d.material_options.length){
      const options=d.material_options.filter(option=>object(option)&&present(option.name));
      const title=upgrades?'Creature Upgrades':'Material Infusions',noun=upgrades?'upgrades':'materials';
      const section=el("section","monster-stat-section monster-material-infusions");
      section.append(el(heading(depth+1),"monster-section-heading",title));
      const intro=upgrades?d.material_rules:"Choose this creature’s material infusions. Only selected effects apply to its base statistics.";
      if(intro)section.append(el("p","monster-infusion-intro",intro));
      const summary=el("div","monster-infusion-configuration");summary.setAttribute("aria-live","polite");summary.setAttribute("aria-atomic","true");
      const limit=materialConfiguration(options,[],policy).maxChoices;
      const picker=el("details","monster-infusion-picker");picker.open=true;picker.append(el("summary","",(limit===null?"Choose ":"Choose up to "+limit+" ")+noun));
      const fieldset=el("fieldset","monster-infusion-options");fieldset.append(el("legend","sr-only",title));
      const initial=Array.isArray(d.material_selection)?d.material_selection:[],selected=new Set(materialConfiguration(options,initial,policy).selection),controls=[];
      function replace(parent,...nodes){if(parent.replaceChildren)parent.replaceChildren(...nodes);else{parent.children=[];parent.append(...nodes);}}
      function redraw(){
        const config=materialConfiguration(options,selected,policy),content=[];
        const status=upgrades?"Adjusted statistics and rules ("+config.chosen.length+" selected)":config.chosen.length?"Selected configuration":"Base creature — no infusions selected";
        content.push(el("strong","monster-infusion-summary-title",status));
        if(!upgrades)content.push(el("p","monster-infusion-cost","Creation materials: "+(config.knownCosts?config.cost.toLocaleString("en-US")+" gp":"cost needs review")));
        if(config.chosen.length&&!upgrades){
          const changes=el("p","monster-infusion-changes"),baseAC=String(d.ac??"").match(/^\s*(\d+)/)?.[1];
          changes.append(el("span","",config.armorBonus?"Configured Armor Class "+(baseAC?Number(baseAC)+config.armorBonus:"base + "+config.armorBonus)+"; ":"Armor Class unchanged; "));
          const melee=config.effects,signed=value=>(value>=0?'+':'')+value;
          const meleeChanges=melee.meleeAttack===melee.meleeBlockDC&&melee.meleeAttack===melee.meleeDamage?(melee.meleeAttack?'melee attack rolls, Block DCs and damage '+signed(melee.meleeAttack):'melee attacks unchanged'):[['meleeAttack','melee attack rolls'],['meleeBlockDC','melee Block DCs'],['meleeDamage','melee damage']].filter(([key])=>melee[key]).map(([key,title])=>title+' '+signed(melee[key])).join('; ');
          changes.append(el("span","",meleeChanges+"."));
          content.push(changes);
        }
        if(upgrades){
          const changes=upgradeChanges(entry,config);
          if(changes)content.push(el("p","monster-infusion-changes",changes));
        }
        if(config.chosen.length){
          const active=el("ul","monster-infusion-active");for(const option of alphabetic(config.chosen)){const row=el("li");row.append(el("strong","",option.name+": "),el("span","",option.effect||(upgrades?"":"See the material rules.")));active.append(row);}content.push(active);
        }
        if(config.inactive.length)content.push(el("p","monster-infusion-inactive",(upgrades?"Saved upgrades not applied: ":"Saved material choices not applied: ")+config.inactive.join(', ')+'.'));
        replace(summary,...content);
        const active=new Set(config.chosen.map(materialId));
        for(const {input,key,option}of controls){
          const group=materialExclusiveGroup(option),replaces=group&&config.chosen.some(chosen=>materialExclusiveGroup(chosen)===group);
          input.checked=active.has(key);input.disabled=config.chosen.length>=(config.maxChoices??Infinity)&&!input.checked&&!replaces;
        }
      }
      for(const option of alphabetic(options)){
        const row=el("div","monster-infusion-option"),top=el("div","monster-infusion-option-heading"),input=el("input","monster-infusion-choice"),key=materialId(option);
        input.type="checkbox";input.setAttribute("aria-label","Add "+option.name+(upgrades?" upgrade":" infusion"));
        controls.push({input,key,option});input.addEventListener("change",()=>{
          const config=materialConfiguration(options,selected,policy),group=materialExclusiveGroup(option),replaces=group&&config.chosen.some(chosen=>materialExclusiveGroup(chosen)===group);
          if(!input.checked||config.chosen.length<(config.maxChoices??Infinity)||replaces){
            // An explicit choice also removes inactive conflicts, so clearing cannot revive one.
            if(group)for(const other of options)if(materialExclusiveGroup(other)===group)selected.delete(materialId(other));
            if(input.checked)selected.add(key);else selected.delete(key);
          }else input.checked=false;
          redraw();
          if(JSON.stringify(config.selection)!==JSON.stringify(materialConfiguration(options,selected,policy).selection))configure(configuredEntry(current,selected),"material_selection");
        });
        const name=helpers.link&&!upgrades?helpers.link(option.name,{section:"rules",entry:option.name,group:option.group||"Tarta Homebrewery - Materials"},"monster-material-link"):el("strong","",option.name);
        const toggle=el("label","monster-infusion-toggle");toggle.append(input);top.append(toggle,name);
        if(!upgrades){
          const price=option.cost_gp!=null?Number(option.cost_gp).toLocaleString("en-US")+" gp":option.cost||"Cost not recorded";
          top.append(el("span","monster-infusion-price",price));
        }
        row.append(top,el("p","monster-infusion-effect",String(option.effect||(upgrades?"":"See the material rules."))));fieldset.append(row);
      }
      picker.append(fieldset);section.append(summary,picker);
      if(!upgrades&&present(d.material_rules))fold(section,"Infusion costs and limits",d.material_rules,"monster-infusion-rules");
      redraw();body.append(section);
    }
    const notes=el("div","monster-stat-notes"),sourceNotes=el("details","monster-provenance monster-source-notes");sourceNotes.append(el("summary","","Sources and conversion notes"));
    if(scoreNotes.length)fold(notes,"Printed ability annotations",scoreNotes);
    if(d.description||d.desc||d.height||d.weight)fold(notes,"Description and lore",[d.description||d.desc,d.height&&"Height: "+d.height,d.weight&&"Weight: "+d.weight].filter(Boolean).join("\n\n"));
    if(Array.isArray(d.summoned_by)&&d.summoned_by.length){
      const creation=el("details","monster-stat-note monster-creation-links");creation.append(el("summary","","Creation and control"));
      const list=el("ul","monster-creation-list");
      for(const reference of d.summoned_by){if(!reference?.name)continue;const row=el("li");row.append(helpers.link?helpers.link(reference.name,{section:reference.section||"spells",entry:reference.name,group:reference.group},"monster-creation-link"):el("strong","",reference.name));list.append(row);}
      creation.append(list);notes.append(creation);
    }
    if(d.hp_max_variant)fold(notes,"Optional hit points",d.hp_max_variant);
    if(present(d.notes))fold(notes,"Notes",d.notes);
    if(present(d.block_rules)){known.add("block_rules");fold(notes,"How this creature blocks",d.block_rules);}
    for(const[key,value]of Object.entries(d)){
      if(key==="source_addition_batch")continue;
      if(provenance(key)){known.add(key);fold(sourceNotes,key==="original_5e"?"Original source statblock":label(key),value,"monster-provenance");}
      if(known.has(key)||!present(value))continue;
      const section=el("section","monster-stat-section monster-additional-rule");section.setAttribute("data-field",key);section.append(el(heading(depth+1),"monster-section-heading",label(key)),(typeof value==="string"?ruleText(value):renderValue(value,label(key))));body.append(section);
    }
    if(sourceNotes.children.length>1)notes.append(sourceNotes);
    if(Array.isArray(d.spell_references)&&d.spell_references.length){const spells=el("details","monster-stat-note monster-spell-references");spells.append(el("summary","","Current spell rules"));const list=el("ul","monster-spell-list");for(const reference of d.spell_references){const row=el("li");if(helpers.link)row.append(helpers.link(reference.name,{section:"spells",entry:reference.name,group:reference.group},"monster-spell-link"));else row.append(el("strong","",reference.name));if(reference.source_spell&&normalize(reference.source_spell)!==normalize(reference.name))row.append(el("span",""," (replaces "+reference.source_spell+")"));for(const[key,value]of Object.entries(reference))if(!["name","group","source_spell","known_effects"].includes(key)&&present(value))fold(row,label(key),value,"monster-stat-note",spellReferenceValue);list.append(row);}spells.append(list);notes.append(spells);}
    const core=el("div","monster-core"),configurations=[],groups=new Map(['traits','actions','magic','items','lore'].map(key=>[key,[]]));
    core.append(header);if(upgrades)core.append(el(heading(depth+1),'monster-section-heading','Base Statistics'));core.append(lead);
    const classesOf=child=>String(child.className).split(' '),children=Array.from(body.children);
    const actionClasses=actionFields.filter(([key])=>key!=='traits').map(([key])=>'monster-stat-'+key);
    for(const child of children){
      const classes=classesOf(child),field=child.getAttribute?child.getAttribute('data-field'):child.attributes?.['data-field'];
      if(classes.some(name=>['monster-score-grid','monster-score-status'].includes(name))){core.append(child);continue;}
      if(classes.includes('monster-material-infusions')){const disclosure=el('details','monster-upgrades');disclosure.append(el('summary','monster-section-heading',upgrades?'Creature Upgrades':'Material Infusions'),child);configurations.push(disclosure);continue;}
      if(!String(child.textContent||'').trim())continue;
      const category=classes.includes('monster-stat-spellcasting')?'magic':classes.some(name=>actionClasses.includes(name))||['legendary_action_rules','unstable_table'].includes(field)?'actions':['equipment','items','inventory','gear','armor_rules','armor_reference'].includes(field)?'items':['summons','summon_label'].includes(field)?'lore':'traits';
      groups.get(category).push(child);
    }
    if(notes.children.length)groups.get('lore').push(notes);
    if(upgrades&&groups.get('actions').length)groups.get('actions').unshift(el(heading(depth+1),'monster-section-heading','Base Rules'));
    const tabs=el('div','monster-tab-list'),panels=[],buttons=[],cardId='monster-card-'+(++cardSequence);
    tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',entry.name+' sections');
    function activate(index,focus=false){for(const [i,button]of buttons.entries()){const active=i===index;button.setAttribute('aria-selected',String(active));button.setAttribute('tabindex',active?'0':'-1');panels[i].hidden=!active;}if(focus)buttons[index].focus();}
    for(const [key,nodes]of groups){
      if(!nodes.length)continue;
      const index=buttons.length,button=el('button','monster-tab',cap(key)),panel=el('section','monster-tab-panel');button.type='button';
      button.id=cardId+'-tab-'+key;panel.id=cardId+'-panel-'+key;
      button.setAttribute('role','tab');button.setAttribute('data-monster-tab',key);button.setAttribute('aria-controls',panel.id);
      panel.setAttribute('role','tabpanel');panel.setAttribute('data-monster-tab',key);panel.setAttribute('aria-labelledby',button.id);panel.setAttribute('tabindex','0');panel.append(...nodes);
      button.addEventListener('click',()=>activate(index));button.addEventListener('keydown',event=>{let next;if(event.key==='ArrowRight')next=(index+1)%buttons.length;else if(event.key==='ArrowLeft')next=(index+buttons.length-1)%buttons.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=buttons.length-1;else return;event.preventDefault();activate(next,true);});
      buttons.push(button);panels.push(panel);tabs.append(button);
    }
    const replace=(parent,...nodes)=>{if(parent.replaceChildren)parent.replaceChildren(...nodes);else{parent.children.splice(0);parent.append(...nodes);}};
    replace(body,...(buttons.length?[tabs,...panels]:[]));if(buttons.length){const action=buttons.findIndex(button=>button.getAttribute('data-monster-tab')==='actions'),traits=buttons.findIndex(button=>button.getAttribute('data-monster-tab')==='traits');activate(action>=0?action:traits>=0?traits:0);}
    replace(block,core,body,...configurations);return block;
  }
  const expanded=new Set();
  const printPreparers=new WeakMap();
  function expandableList(rows,helpers){
    const{el,link,entryRoute}=helpers,list=el("div","monster-directory"),readMetadata=helpers.metadata||metadata;
    for(const{section,entry}of rows){const meta=readMetadata(entry),key=JSON.stringify([section.key,entry.details?.id||entry.source||"",entry.group,entry.name]),item=el("details","monster-disclosure"),summary=el("summary","monster-disclosure-heading");
      summary.append(el("span","monster-list-name",cap(entry.name)),el("span","monster-list-cr",meta.cr?"CR "+meta.cr:"CR —"),el("span","monster-list-type",[meta.size,meta.type].filter(Boolean).join(" ")));
      const body=el("div","monster-disclosure-body");let rendered=false;
      function render(){if(rendered)return;rendered=true;const tools=el("div","monster-disclosure-tools");if(link&&entryRoute){const open=link("Open monster page",entryRoute(section,entry),"text-link");open.setAttribute("aria-label","Open "+entry.name+" monster page");tools.append(open);}if(helpers.editor){const edit=helpers.editor(section,entry);if(edit)tools.append(edit);}body.append(tools);if(helpers.renderDetails)helpers.renderDetails(entry,body);else body.append(statblock(entry,helpers));}
      printPreparers.set(item,render);
      item.addEventListener("toggle",()=>{if(item.open){expanded.add(key);render();}else expanded.delete(key);});item.append(summary,body);if(expanded.has(key)){item.open=true;render();}list.append(item);
    }return list;
  }
  function prepareForPrint(root){
    printPreparers.get(root)?.();
    for(const card of root?.querySelectorAll?.(".monster-disclosure")||[])printPreparers.get(card)?.();
  }
  globalThis.MonsterViews=Object.freeze({presentation,materialConfiguration,configuredEntry,types,titles,metadata,matches,challenge,ability,statblock,expandableList,prepareForPrint,additionGroups,additionList,themes,theme,themesFor,family,familiesFor,familyDirectory,isFamilyOverview});
})();
