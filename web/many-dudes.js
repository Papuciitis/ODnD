"use strict";

// A deliberately bounded NPC recipe resolver. It never writes catalogs or saves.
(() => {
  const clone=value=>JSON.parse(JSON.stringify(value));
  const list=value=>Array.isArray(value)?value:[];
  const key=value=>String(value??"").normalize("NFKC").trim().toLowerCase();
  const signed=value=>(value>=0?"+":"")+value;
  const yes=value=>value===true||value==="true";
  const num=(value,label)=>{
    if(value===null||value===""||typeof value==="boolean"||!Number.isFinite(Number(value)))throw new Error(label+" needs a finite number.");
    return Number(value);
  };
  const rows=(def,field)=>list(def?.[field]).map(row=>({...clone(row),id:row.id||row.name}));
  const allowed=(row,selection)=>(!row.tiers||list(row.tiers).includes(selection.tier))&&(!row.roles||list(row.roles).includes(selection.role))&&(!row.weapons||list(row.weapons).some(name=>key(name)===key(selection.weapon)));
  function abilityCard(row){
    const card=clone(row);
    for(const field of ["level","uses","attacks","rangeFeet","block"])if(card[field]!==undefined)card[field]=num(card[field],card.name+" "+field);
    for(const field of ["abilityDamage","halfOnSave","area","selfInclusive","temporary"])if(card[field]!==undefined)card[field]=yes(card[field]);
    return card;
  }
  function options(def,input={}) {
    if(!def||def.kind!=="many-dudes"||!list(def.tiers).length||!list(def.roles).length)throw new Error("Choose a supported Many Dudes definition.");
    const source=input&&typeof input==="object"&&!Array.isArray(input)?input:{},notes=[];
    const tiers=rows(def,"tiers"),selection={};
    const choose=(field,choices,fallback)=>{
      if(!choices.length)throw new Error("The builder has no legal "+field+" options.");
      const requested=source[field],found=choices.find(row=>row.id===requested),selected=found||choices.find(row=>row.id===fallback)||choices[0];
      selection[field]=selected.id;
      if(requested!==undefined&&requested!==selected.id)notes.push(String(requested)+" is unavailable for this tier and role; "+field+" changed to "+selected.name+".");
      return selected;
    };
    const tier=choose("tier",tiers,tiers[0].id),roles=rows(def,"roles").filter(row=>!row.tiers||list(row.tiers).includes(tier.id)),role=choose("role",roles,roles[0].id);
    const baseline=role.baselines?.[tier.id]||role.baseline;
    if(!baseline?.abilities||!baseline.name||!baseline.source||!baseline.url)throw new Error("This job and tier need a cited starting baseline.");
    const abilityPoints=num(tier.abilityPoints,"Ability point budget"),abilityMinimum=num(def.ability_adjustments?.minimum,"Ability score minimum"),abilityMaximum=num(def.ability_adjustments?.maximum,"Ability score maximum");
    if(![abilityPoints,abilityMinimum,abilityMaximum].every(Number.isSafeInteger)||abilityPoints<0||abilityMinimum<0||abilityMaximum<abilityMinimum)throw new Error("Ability points need a nonnegative whole-number budget and ordered score bounds.");
    const abilityCodes=Object.keys(baseline.abilities),rawAdjustments=source.abilityAdjustments;
    const requestedAdjustments=rawAdjustments&&typeof rawAdjustments==="object"&&!Array.isArray(rawAdjustments)?rawAdjustments:{};
    selection.abilityAdjustments={};let invalidAdjustments=rawAdjustments!==undefined&&requestedAdjustments!==rawAdjustments;
    for(const [code,value]of Object.entries(requestedAdjustments)){
      const valid=abilityCodes.includes(code)&&(typeof value==="number"||typeof value==="string"&&/^[+-]?\d+$/.test(value))&&Number.isSafeInteger(Number(value));
      if(!valid){invalidAdjustments=true;continue;}
      if(Number(value))selection.abilityAdjustments[code]=Number(value);
    }
    if(invalidAdjustments)notes.push("Unavailable or invalid ability adjustments were removed; score changes must be whole numbers.");
    const equipment=field=>list(def.equipment?.[field]).filter(row=>allowed(row,selection)).map(row=>({...clone(row),id:row.name}));
    const weapons=equipment("weapons"),armors=equipment("armors");
    const weapon=choose("weapon",weapons,role.defaults?.weapon);
    choose("armor",armors,role.defaults?.armor);
    const shields=equipment("shields").filter(row=>num(weapon.hands??1,"Weapon hands")<2||row.name==="None");
    choose("shield",shields,role.defaults?.shield);
    const ancestry=rows(def,"ancestry"),count=num(def.ancestry_count,"Ancestry count");
    const ancestryIds=new Set(ancestry.map(row=>row.id)),wanted=list(source.ancestry??def.default_ancestry);
    selection.ancestry=[...new Set(wanted.filter(id=>ancestryIds.has(id)))].slice(0,count);
    for(const id of [...list(def.default_ancestry),...ancestryIds])if(selection.ancestry.length<count&&!selection.ancestry.includes(id)&&ancestryIds.has(id))selection.ancestry.push(id);
    if(selection.ancestry.length!==count)throw new Error("The definition needs enough distinct ancestry choices.");
    if(source.ancestry&&JSON.stringify(selection.ancestry)!==JSON.stringify(source.ancestry))notes.push("Ancestry choices were repaired to "+count+" distinct supported dwarf traits.");
    const features=rows(def,"features").filter(row=>allowed(row,selection)),featureLimit=num(tier.featureLimit,"Signature limit"),featureIds=new Set(features.map(row=>row.id));
    selection.features=[...new Set(list(source.features??role.defaultFeatures).filter(id=>featureIds.has(id)))].slice(0,featureLimit);
    if(source.features&&JSON.stringify(selection.features)!==JSON.stringify(source.features))notes.push("Unavailable or excess signatures were removed; this tier allows "+featureLimit+".");
    selection.rested=source.rested===undefined?true:yes(source.rested);
    const magicLimit=num(role.magicLimit?.[tier.id]??0,"Magic choice limit");
    const magic=rows(def,"magic").filter(row=>magicLimit>0&&allowed(row,selection)&&(num(row.level,"Magic level")===0||num(baseline.spellSlots?.[row.level]??0,"Spell slots")>0)),magicIds=new Set(magic.map(row=>row.id));
    const requested=list(source.magic??role.defaultMagic?.[tier.id]);
    selection.magic=[...new Set(requested.filter(id=>magicIds.has(id)))].slice(0,magicLimit);
    if(source.magic&&JSON.stringify(selection.magic)!==JSON.stringify(source.magic))notes.push("Unavailable or excess magic choices were removed; this archetype allows "+magicLimit+".");
    selection.routine=source.routine==="recovery"?"recovery":"offense";
    const targets=Number(source.areaTargets??2);selection.areaTargets=Number.isInteger(targets)&&targets>=1&&targets<=6?targets:2;
    selection.useShield=source.useShield===undefined?true:yes(source.useShield);
    selection.name=typeof source.name==="string"&&source.name.trim()?source.name.trim().slice(0,300):"Dwarf "+role.name.toLowerCase();
    return {selection,tiers,roles,baseline:clone(baseline),weapons,armors,shields,ancestry,features,magic,magicLimit,featureLimit,abilityPoints,abilityMinimum,abilityMaximum,abilityCodes,notes};
  }
  const defaults=def=>options(def).selection;
  function find(catalog,section,name) {
    const matches=list(catalog?.[section]).filter(row=>key(row.name)===key(name));
    if(matches.length!==1)throw new Error(name+" needs one unambiguous "+section+" catalog reference.");
    return matches[0];
  }
  const properties=entry=>list(entry?.details?.properties).length?entry.details.properties.join(", "):String(entry?.details?.properties||"");
  function rating(entry,field) {
    const authored=entry?.details?.[field];
    return authored!==undefined?num(authored,entry.name+" "+field):Number(properties(entry).match(new RegExp("\\b"+field+"\\s+(\\d+)\\b","i"))?.[1]||0);
  }
  function dice(value) {
    const match=String(value).trim().match(/^(\d+)d(\d+)([bps])?$/i);
    if(!match||Number(match[1])<1||Number(match[1])>100||Number(match[2])<2||Number(match[2])>100)throw new Error("Unsupported damage dice: "+value+".");
    return {notation:match[1]+"d"+match[2],average:Number(match[1])*(Number(match[2])+1)/2,type:({b:"bludgeoning",p:"piercing",s:"slashing"})[match[3]?.toLowerCase()]||""};
  }
  function ancestryRules(race,choices) {
    const source=list(race.details.traits).flatMap(trait=>list(trait.minitrait_list));
    return choices.map(choice=>{
      const record=source.find(row=>Object.keys(row).some(name=>key(name)===key(choice.name)));
      if(!record)throw new Error(choice.name+" is missing from the current Dwarf ancestry.");
      const raw=Object.values(record)[0];
      // Source-local annotations compile onto the entry rather than remaining in prose.
      const compiled=list(race.automationRules).find(row=>key(row.select?.option)===key(choice.name));
      return {...choice,rules:typeof raw==="string"?raw:raw.rules,automation:compiled?.mechanics||(typeof raw==="object"?raw.automation:{})};
    });
  }
  const additions=trait=>list(trait?.automation?.effects).map(effect=>effect.add).filter(Boolean);
  const effectNumber=(trait,field)=>additions(trait).reduce((sum,add)=>sum+Number(add[field]||0),0);
  const equipmentNumber=(trait,field)=>additions(trait).flatMap(add=>list(add.equipmentRules)).reduce((sum,rule)=>sum+Number(rule.effects?.[field]||0),0);
  function spellReference(catalog,name) {
    const entry=find(catalog,"spells",name);
    return {name:entry.name,group:entry.group,rule:"Use only the basic effect and finite resources listed in this NPC profile. No player spell grant or automatic upgrade is implied."};
  }
  function weaponRoutine(weapon,damage,attacks,healFirst) {
    const props=properties(weapon),reload=props.match(/\breload\s+(IV|III|II|V|I)\b/i)?.[1]?.toUpperCase(),rounds=[],routine=[];
    let loaded=true;
    for(let round=0;round<3;round++){
      let action=true,bonus=true,move=true,hits=0;
      const events=[];
      const reloadWeapon=()=>{
        if(!reload){loaded=true;return true;}
        if(reload==="I"){
          if(bonus){bonus=false;events.push("bonus action reload");}
          else if(move){move=false;events.push("move action reload");}
          else if(action){action=false;events.push("action reload");}
          else return false;
        }else if(reload==="II"){
          if(bonus&&move){bonus=false;move=false;events.push("bonus + move action reload");}
          else if(action){action=false;events.push("action reload");}
          else return false;
        }else if(reload==="III"){
          if(!action)return false;action=false;events.push("action reload");
        }else if(reload==="IV"){
          if(bonus&&move){bonus=false;move=false;events.push("bonus + move action reload");}
          else if(action&&(bonus||move)){action=false;if(bonus)bonus=false;else move=false;events.push("action + other action reload");}
          else return false;
        }else{
          if(!action||!bonus||!move)return false;action=false;bonus=false;move=false;events.push("full-round reload");
        }
        loaded=true;return true;
      };
      if(round===0&&healFirst){action=false;events.push("Heal self (action)");}
      if(!loaded)reloadWeapon();
      if(action){
        action=false;
        for(let attack=0;attack<attacks;attack++){
          if(!loaded&&!reloadWeapon())break;
          if(!loaded)break;
          hits++;events.push(weapon.name+" attack");loaded=!reload;
        }
      }
      if(!loaded)reloadWeapon();
      rounds.push(hits*damage);routine.push("Round "+(round+1)+": "+events.join("; ")+".");
    }
    return {rounds,routine,reload};
  }
  function resolve(def,input,catalog) {
    const choices=options(def,input),selection=clone(choices.selection),notes=[...choices.notes],flags=new Set();
    const tier=choices.tiers.find(row=>row.id===selection.tier),role=choices.roles.find(row=>row.id===selection.role),baseline=choices.baseline;
    const config=globalThis.RulesConfig;
    if(!config?.values?.equipment)throw new Error("Load shared rule configuration before resolving an NPC.");
    const armorRules=config.values.equipment.armor,weaponRules=config.values.equipment.weapons;
    const hitDice=num(baseline.hitDice,"Source hit dice"),hitDie=num(baseline.hitDie,"Source hit die"),level=num(baseline.casterLevel??hitDice,"Trait-scaling level");
    const proficiency=num(baseline.proficiency,"Source proficiency");
    const race=find(catalog,"races",def.race),abilityCodes=config.abilityCodes,abilities={};
    for(const code of abilityCodes)abilities[code]=num(baseline.abilities[code],baseline.name+" "+code);
    const ancestryNote=yes(baseline.scoresIncludeAncestry)?"This source is already a dwarf: retain its printed ability totals without adding dwarf score bonuses again.":"This generic source receives the current dwarf ability bonuses, allocated to "+role.ancestryBonus.toUpperCase()+" and Constitution.";
    notes.push("Starting statblock: "+baseline.name+"; "+baseline.source+". Source CR "+baseline.cr+" is reference only; the changed creature is re-estimated.",ancestryNote,
      "Trait-scaling level "+level+" uses "+(baseline.casterLevel?"the source's printed caster level":"the source's hit-dice count as an adaptation, not a published NPC level")+" for rest dice and Fortitude. Source proficiency +"+proficiency+" is retained separately.",
      "Current equipment and selected ancestry traits replace the source loadout and racial traits. Source special powers and higher-level spells are not automatically granted.");
    if(!yes(baseline.scoresIncludeAncestry))for(const bonus of list(race.details.attribute_bonuses)){
      const amount=Number(String(bonus).match(/^\+(\d+)/)?.[1]);
      if(!Number.isFinite(amount))throw new Error("Unsupported current dwarf ability bonus: "+bonus);
      if(/one of/i.test(bonus)){
        if(!new RegExp("\\b"+role.ancestryBonus+"\\b","i").test(bonus))throw new Error("The role needs a legal dwarf ancestry ability allocation.");
        abilities[role.ancestryBonus]+=amount;
      }else{
        const code=abilityCodes.find(code=>new RegExp("\\b"+code+"\\b","i").test(bonus));
        if(!code)throw new Error("Unsupported current dwarf ability bonus: "+bonus);abilities[code]+=amount;
      }
    }
    const baseAbilities=clone(abilities);
    const requestedChanges=selection.abilityAdjustments,changes={};let refunded=0,increased=0;
    // Derive refunds first, so YAML key order cannot change a legal trade.
    for(const code of abilityCodes){
      const requested=requestedChanges[code]||0,lower=Math.min(0,choices.abilityMinimum-baseAbilities[code]),upper=Math.max(0,choices.abilityMaximum-baseAbilities[code]);
      const bounded=Math.max(lower,Math.min(upper,requested));
      if(bounded!==requested)notes.push(code.toUpperCase()+" adjustment was limited by the minimum "+choices.abilityMinimum+" or maximum "+choices.abilityMaximum+" score.");
      if(bounded<0){changes[code]=bounded;refunded-=bounded;}
    }
    let remaining=choices.abilityPoints+refunded;
    for(const code of abilityCodes){
      const wanted=Math.max(0,Math.min(requestedChanges[code]||0,Math.max(0,choices.abilityMaximum-baseAbilities[code]))),used=Math.min(wanted,remaining);
      if(used<wanted)notes.push(code.toUpperCase()+" increase was reduced to fit the ability point budget.");
      if(used){changes[code]=used;remaining-=used;increased+=used;}
      abilities[code]=baseAbilities[code]+(changes[code]||0);
    }
    selection.abilityAdjustments=Object.fromEntries(abilityCodes.filter(code=>changes[code]).map(code=>[code,changes[code]]));
    const abilityAdjustments={base:baseAbilities,changes:clone(selection.abilityAdjustments),budget:choices.abilityPoints,increased,refunded,spent:increased-refunded,remaining,minimum:choices.abilityMinimum,maximum:choices.abilityMaximum};
    const selectedTraits=ancestryRules(race,choices.ancestry.filter(row=>selection.ancestry.includes(row.id))),traits=new Map(selectedTraits.map(row=>[row.effect,row]));
    const mods=Object.fromEntries(abilityCodes.map(code=>[code,config.abilityModifier(abilities[code])])),fortitude=traits.get("fortitude"),hauling=traits.get("heavy-hauling"),ironbeard=traits.get("ironbeard"),sturdiness=traits.get("sturdiness");
    const hpBonus=effectNumber(fortitude,"hpPerLevel")*level,hp=Math.max(1,Math.floor(hitDice*(hitDie+1)/2)+hitDice*mods.con+hpBonus);
    const weapon=selection.weapon==="None"?null:find(catalog,"items",selection.weapon),armor=selection.armor==="Unarmored"?null:find(catalog,"items",selection.armor);
    if(weapon&&/\btwo-handed\b/i.test(properties(weapon))&&selection.shield!=="None"){
      notes.push(selection.shield+" was removed because "+weapon.name+" requires two hands.");selection.shield="None";
    }
    const shield=selection.shield==="None"?null:find(catalog,"items",selection.shield);
    const bulk=Math.max(0,rating(armor,"bulk")-effectNumber(hauling,"armorBulkReduction"));
    const armorBase=armor?num(armor.details["Base AC"],armor.name+" Base AC"):armorRules.unarmoredBaseAC;
    const dexterity=Math.max(0,mods.dex-bulk*armorRules.bulkDexterityPerPoint),strengthPenalty=bulk>0?Math.max(0,bulk-mods.str)*armorRules.bulkStrengthPerPoint:0;
    const shieldAC=shield?num(shield.details["AC bonus"],shield.name+" AC bonus"):0,ironAC=armor?equipmentNumber(ironbeard,"ac"):0;
    const armorAC=armor?Math.max(armorRules.minimumAC,armorBase+dexterity-strengthPenalty):armorBase+Math.max(0,mods.dex),ac=armorAC+shieldAC+ironAC;
    const speedBase=Number(String(race.details.speed).match(/\d+/)?.[0]);
    if(!Number.isFinite(speedBase))throw new Error("The current dwarf ancestry needs a numeric speed.");
    const ignoresSlow=additions(hauling).some(add=>yes(add.ignoreArmorSlow)),slow=rating(armor,"slow"),speedPenalty=ignoresSlow||slow<=0?0:armorRules.slowFeetPerPoint*Math.max(0,slow-mods.str),speed=Math.max(0,speedBase-speedPenalty);
    const restDice=selection.rested?level:0,sturdyBlock=armor&&restDice>0?equipmentNumber(sturdiness,"armorBlock"):0;
    const armorBlock=rating(armor,"block"),shieldBlock=rating(shield,"block"),pool=Math.max(0,mods.dex)+armorBlock+shieldBlock+sturdyBlock;
    const strengthBlock=Boolean(armor&&/^(medium|heavy) armor$/i.test(armor.group)||shield&&/^heavy shields?$/i.test(shield.group));
    const blockAbility=strengthBlock&&mods.str>mods.dex?"str":"dex",protection=rating(armor,"protection")+rating(shield,"protection");
    const blockCheck=mods[blockAbility]+(armor||shield?proficiency:0)+protection+(armor?equipmentNumber(ironbeard,"blockCheck"):0);
    const features=choices.features.filter(row=>selection.features.includes(row.id));
    const details={meta:"Medium humanoid (dwarf)",size:race.details.size||"Medium",type:"humanoid",alignment:"unaligned",hp:hp+" ("+hitDice+"d"+hitDie+signed(hitDice*mods.con+hpBonus)+")",ac:String(ac),block:pool+" / "+signed(blockCheck)+" check",speed:speed+" ft.",abilities,proficiency_bonus:signed(proficiency),
      saving_throws:abilityCodes.map(code=>code.toUpperCase()+" "+signed(mods[code]+(list(baseline.saves).includes(code)?proficiency:0))).join(", "),senses:"passive Perception "+(10+mods.wis),languages:"Common, Dwarvish",equipment:[weapon?.name,armor?.name,shield?.name].filter(Boolean).join("; ")||"None",
      traits:selectedTraits.map(trait=>({name:trait.name,description:trait.rules})),actions:[],bonus_actions:[],reactions:[],notes:[],spell_references:[]};
    const skillBonuses=additions(traits.get("table-manners")).reduce((result,add)=>({...result,...add.skillBonuses}),{});
    const skills={};
    for(const skill of new Set([...Object.keys(baseline.skills||{}),...Object.keys(skillBonuses)])){
      const code=config.values.skills[skill];if(!code)throw new Error("Unknown source skill: "+skill);
      skills[skill]=mods[code]+num(baseline.skills?.[skill]??0,skill+" training")*proficiency+Number(skillBonuses[skill]||0);
    }
    if(Object.keys(skills).length)details.skills=Object.entries(skills).map(([skill,bonus])=>skill+" "+signed(bonus)).join(", ");
    details.senses="passive Perception "+(10+(skills.Perception??mods.wis));
    const tunnel=traits.get("tunnel-sighted");
    if(tunnel){const darkvision=tunnel.rules.match(/darkvision[^\d]*(\d+)\s*feet/i);if(!darkvision)throw new Error("Tunnel-sighted needs its current explicit darkvision range.");details.senses="darkvision "+darkvision[1]+" ft., "+details.senses;}
    const resistances=additions(fortitude).flatMap(add=>list(add.resistances));
    if(resistances.length){details.damage_resistances=resistances.join(", ");flags.add("resistance");}
    for(const equipped of [armor,shield].filter(Boolean))if(properties(equipped)){
      details.traits.push({name:equipped.name+" properties",description:properties(equipped)+". Only declared Bulk, Slow, Block, Protection and AC are included in the numeric preview; resolve other properties using their current rules."});
      if(/reduction|resistance/i.test(properties(equipped)))flags.add("resistance");
    }
    const bolster=rating(shield,"bolster");
    if(bolster>0){
      details.actions.push({name:"Shield Bolster",description:"Action while wielding "+shield.name+": gain "+bolster+" temporary Block until the start of your next turn. Temporary Block does not stack; keep the higher amount. This replaces a damaging action and is not included in the baseline comparison routine."});
      notes.push(shield.name+" has Bolster "+bolster+" as a separate action. The comparison does not grant its temporary Block for free or count repeated Bolster recovery.");
    }
    details.traits.push({name:"Loadout training",description:"This prototype NPC is trained with "+[weapon?.name,armor?.name,shield?.name].filter(Boolean).join(", ")+". This supplies only the named loadout's weapon and armor proficiency; no unlisted weapons, maneuvers or player class features are granted."});
    details.block_rules="Fresh encounter: "+pool+" Block = "+Math.max(0,mods.dex)+" Dexterity + "+armorBlock+" armor + "+shieldBlock+" shield + "+sturdyBlock+" Dwarven sturdiness. Assumed "+restDice+" rest dice remain from an effective level "+level+" pool. The rest-dice choice affects only conditional ancestry traits; it does not mark HP or Block as spent. Block check "+signed(blockCheck)+" uses "+blockAbility.toUpperCase()+", trained equipment and Protection "+protection+". Successful Block negates blockable damage and unblocked-strike riders; saving throws and automatic damage cannot be Blocked. Temporary Block does not stack; no recovery is assumed during the comparison.";
    const addReference=name=>{if(!details.spell_references.some(row=>key(row.name)===key(name)))details.spell_references.push(spellReference(catalog,name));};
    let spellDamageBonus=0;
    const riders=features.filter(feature=>feature.kind==="weapon-rider");
    for(const feature of features){
      for(const flag of list(feature.flags))flags.add(flag);
      if(feature.kind==="resistance")resistances.push(feature.resistance);
      else if(feature.kind==="spell-damage")spellDamageBonus+=feature.bonus==="proficiency"?proficiency:num(feature.bonus,"Spell damage bonus");
      if(feature.kind==="trait"&&feature.sourceCreature){
        const donor=find(catalog,"monsters",feature.sourceCreature),trait=list(donor.details.traits).find(row=>row.name===feature.sourceTrait);
        if(!trait)throw new Error(feature.sourceTrait+" is missing from "+feature.sourceCreature+".");
        details.traits.push(clone(trait));
      }else{
        const dc=feature.save?" "+feature.save+" save DC "+(weaponRules.blockDCBase+proficiency+mods[feature.ability||role.primary])+".":"";
        const record={name:feature.name,description:feature.description+dc};
        (feature.kind==="reaction"?details.reactions:details.traits).push(record);
      }
    }
    if(resistances.length){details.damage_resistances=[...new Set(resistances)].join(", ");flags.add("resistance");}
    let attackBonus=proficiency+mods[role.primary],saveDC=weaponRules.blockDCBase+attackBonus,usesSaves=false,rounds,routine,accuracyByRound,magicResult,weaponFacts;
    let healing=0,blockBonus=0,selfDamage=0;
    if(weapon){
      const props=properties(weapon),ability=/\bagile\b/i.test(props)?weaponRules.agileAbility:/\bbalanced\b/i.test(props)?weaponRules.balancedAbilities.reduce((best,code)=>mods[code]>mods[best]?code:best):/\brange\s+\d/i.test(props)?weaponRules.rangedAbility:weaponRules.meleeAbility;
      const damageAbility=/\boverdraw\b/i.test(props)?weaponRules.overdrawAbility:ability,effort=/\beffort\b/i.test(props)?mods[weaponRules.effortAbility]:0,flat=mods[damageAbility]+effort,weaponDice=dice(weapon.details.damage);
      const riderDamage=riders.reduce((sum,row)=>sum+dice(row.damage).average,0),damage=Math.max(0,weaponDice.average+flat+riderDamage),weaponAttack=mods[ability]+proficiency;
      const dcSigns=props.match(/(?:^|[,;])\s*dc\s*([+-]+)/i)?.[1]||"",dcBonus=[...dcSigns].reduce((sum,sign)=>sum+(sign==="+"?1:-1),0),blockDC=weaponRules.blockDCBase+weaponAttack+effort+dcBonus;
      const range=props.match(/\brange\s+(\d+(?:\/\d+)?)/i)?.[1],reach=props.match(/\breach\s+(III|II|I)\b/i)?.[1]?.toUpperCase(),distance=range?"range "+range+" ft.":"reach "+(weaponRules.baseReach+(weaponRules.reachTiers[reach]||0))+" ft.";
      const riderText=riders.map(row=>" plus "+row.damage+" "+row.damageType).join("");
      details.actions.push({name:weapon.name,description:"Action. "+(range?"Ranged":"Melee")+" attack "+signed(weaponAttack)+", "+distance+", one target; Block DC "+blockDC+". Unblocked strike: "+weaponDice.notation+" "+signed(flat)+(weaponDice.type?" "+weaponDice.type:"")+riderText+" damage. "+(props?"Properties: "+props+". ":"")+"Resolve selected weapon riders separately. No weapon maneuver is assumed.",block_dc:String(blockDC)});
      const count=num(baseline.attacks??1,"Source attacks per action");
      if(count>1)details.actions.unshift({name:"Weapon action",description:"As one action, make up to "+count+" attacks with "+weapon.name+". Each attack still requires a loaded weapon and its normal reload actions. This replaces a single weapon action; it does not add another action or bypass reload costs."});
      weaponFacts={name:weapon.name,damage,attackBonus:weaponAttack,count};
      if(role.kind==="martial"){
        attackBonus=weaponAttack;
        const result=weaponRoutine(weapon,damage,count,false);rounds=result.rounds;routine=result.routine;
        accuracyByRound=rounds.map(()=>({usesSaves:false,attackBonus}));
        if(result.reload)notes.push("Start with a loaded weapon. The routine pays Reload "+result.reload+" costs; bonus and move actions used to reload cannot also support another activity.");
        if(/bolt\s+dc\s+\d/i.test(props)){flags.add("reload-check");notes.push("Reload routine assumes successful Bolt DC Strength checks; failures consume the reload actions and reduce damage.");}
      }
      if(props){flags.add("weapon-properties");notes.push("Weapon maneuvers, critical properties and conditional accuracy are not priced as extra damage; resolve listed weapon properties at the table.");}
    }
    if(role.kind==="martial"){
      if(!weaponFacts)throw new Error("A martial archetype requires its legal weapon.");
    }else{
      if(!globalThis.CreatureAbilities)throw new Error("Load creature ability rules before resolving magical archetypes.");
      const slots=Object.fromEntries(Object.entries(baseline.spellSlots||{}).map(([level,count])=>[level,num(count,"Spell slots")]));
      if(weapon&&/\breload\b/i.test(properties(weapon)))throw new Error("Magical archetypes require a weapon without reload costs.");
      const cards=choices.magic.filter(row=>selection.magic.includes(row.id)).map(abilityCard);
      magicResult=globalThis.CreatureAbilities.resolve(cards,{modifiers:mods,ability:role.primary,proficiency,dcBase:weaponRules.blockDCBase,slots,areaTargets:selection.areaTargets,recoverFirst:selection.routine==="recovery",useShield:selection.useShield,spellDamageBonus,weapon:weaponFacts,
        selfSaveBonuses:Object.fromEntries(abilityCodes.map(code=>[code,mods[code]+(list(baseline.saves).includes(code)?proficiency:0)])),resistances});
      for(const field of ["actions","bonus_actions","reactions"])details[field].push(...magicResult[field]);
      magicResult.spellNames.forEach(addReference);
      ({rounds,routine,accuracyByRound,healing,blockBonus,selfDamage}=magicResult);
      for(const flag of magicResult.flags)flags.add(flag);
      usesSaves=accuracyByRound.filter(row=>row.usesSaves).length>accuracyByRound.filter(row=>!row.usesSaves&&!row.automatic).length;
      const abilityName={str:"Strength",dex:"Dexterity",con:"Constitution",int:"Intelligence",wis:"Wisdom",cha:"Charisma"}[role.primary];
      if(Object.keys(slots).length)details.spell_slots=slots;
      details.spellcasting=abilityName+"; spell attack "+signed(attackBonus)+", save DC "+saveDC+" unless a power names another ability. "+(Object.keys(slots).length?"All selected leveled spells spend the same listed slot pools at their printed level.":"Selected source powers use only their printed costs; no spell slots are granted.")+" Only selected effects are known; no other spell modes, automatic upcasts or in-combat slot recovery.";
      notes.push("The comparison chooses one legal three-round routine from the selected effects and weapon. Support and control riders are shown for GM review; their benefit is not added as free damage.");
      if(blockBonus)notes.push("Reserve one Shield reaction and its shared slot: +"+blockBonus+" temporary Block for one turn. No repeated Shield recovery is assumed.");
      if(healing)notes.push("The recovery routine spends its first action on "+healing+" average self-recovery, limited by wounds or temporary HP stacking. It cannot also deal damage with that action.");
      if(selfDamage)notes.push("The selected routine inflicts "+Number(selfDamage.toFixed(3))+" expected damage on the creature itself, including its own save and matching typed resistances.");
    }
    if(!details.spell_references.length)delete details.spell_references;
    if(!details.bonus_actions.length)delete details.bonus_actions;
    if(!details.reactions.length)delete details.reactions;
    details.notes=[def.prototype_note,"Ancestry: "+selectedTraits.map(trait=>trait.name).join("; ")+". "+def.ancestry_scope,...notes,...routine];
    details.builder_recipe={kind:"many-dudes",builderId:def.id,version:Number(def.version),selection:clone(selection)};
    const evidence={...clone(baseline),abilities:Object.fromEntries(abilityCodes.map(code=>[code,num(baseline.abilities[code],code)])),cr:String(baseline.cr),ancestryNote};
    const breakdown={tier:tier.name,role:role.name,baseline:evidence,level,proficiency,abilityAdjustments,hp:{hitDice,hitDie,constitution:hitDice*mods.con,fortitude:hpBonus,total:hp},ac:{base:armorBase,bulk,dexterity,strengthPenalty,shield:shieldAC,ironbeard:ironAC,total:ac},speed:{base:speedBase,penalty:speedPenalty,total:speed},restDice:{maximum:level,remaining:restDice},block:{dexterity:Math.max(0,mods.dex),armor:armorBlock,shield:shieldBlock,sturdiness:sturdyBlock,pool,check:blockCheck},routine,...(magicResult?{magic:magicResult}:{})};
    return {selection,entry:{name:selection.name,group:"Many Dudes — Dwarves",source:"monsters/new-creatures.yaml",details},facts:{hp,ac,attackBonus,saveDC,usesSaves,rounds,accuracyByRound,block:{pool:pool+blockBonus,check:blockCheck},healing,selfDamage,flags:[...flags]},notes,breakdown};
  }
  globalThis.ManyDudes=Object.freeze({defaults,options,resolve});
})();
