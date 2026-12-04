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
  const allowed=(row,selection)=>(!row.tiers||list(row.tiers).includes(selection.tier))&&(!row.roles||list(row.roles).includes(selection.role));
  function options(def,input={}) {
    if(!def||def.kind!=="many-dudes"||!list(def.tiers).length||!list(def.roles).length)throw new Error("Choose a supported Many Dudes definition.");
    const source=input&&typeof input==="object"&&!Array.isArray(input)?input:{},notes=[];
    const tiers=rows(def,"tiers"),roles=rows(def,"roles"),selection={};
    const choose=(field,choices,fallback)=>{
      if(!choices.length)throw new Error("The builder has no legal "+field+" options.");
      const requested=source[field],found=choices.find(row=>row.id===requested),selected=found||choices.find(row=>row.id===fallback)||choices[0];
      selection[field]=selected.id;
      if(requested!==undefined&&requested!==selected.id)notes.push(String(requested)+" is unavailable for this tier and role; "+field+" changed to "+selected.name+".");
      return selected;
    };
    const tier=choose("tier",tiers,tiers[0].id),role=choose("role",roles,roles[0].id);
    const baseline=role.baselines?.[tier.id];
    if(!baseline?.abilities||!baseline.name||!baseline.source||!baseline.url)throw new Error("This job and tier need a cited starting baseline.");
    const boostSlots=num(tier.boostSlots??0,"Ability boost slots"),boostAmount=num(def.ability_boosts?.amount??2,"Ability boost amount"),boostMaximum=num(def.ability_boosts?.maximum??20,"Ability score maximum");
    if(!Number.isInteger(boostSlots)||boostSlots<0||boostSlots>20||!Number.isInteger(boostAmount)||boostAmount<1||!Number.isInteger(boostMaximum)||boostMaximum<1)throw new Error("Ability boosts need bounded whole-number slots, amount and maximum.");
    const boostCodes=Object.keys(baseline.abilities),requestedBoosts=list(source.abilityBoosts);
    selection.abilityBoosts=Array.from({length:boostSlots},(_,i)=>boostCodes.includes(requestedBoosts[i])?requestedBoosts[i]:"");
    if(requestedBoosts.length>boostSlots||requestedBoosts.some(code=>code!==""&&!boostCodes.includes(code)))notes.push("Unavailable or excess ability boosts were removed; this tier allows "+boostSlots+" boost slots.");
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
    selection.features=[...new Set(list(source.features).filter(id=>featureIds.has(id)))].slice(0,featureLimit);
    if(source.features&&JSON.stringify(selection.features)!==JSON.stringify(source.features))notes.push("Unavailable or excess signatures were removed; this tier allows "+featureLimit+".");
    selection.rested=source.rested===undefined?true:yes(source.rested);
    const spells=rows(def,"spells");choose("spell",spells,spells[0]?.id);
    selection.name=typeof source.name==="string"&&source.name.trim()?source.name.trim().slice(0,300):"Dwarf "+role.name.toLowerCase();
    return {selection,tiers,roles,baseline:clone(baseline),weapons,armors,shields,ancestry,features,spells,featureLimit,boostSlots,boostAmount,boostMaximum,boostCodes,notes};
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
    selection.abilityBoosts.forEach((code,i)=>{
      if(!code)return;
      if(abilities[code]+choices.boostAmount>choices.boostMaximum){selection.abilityBoosts[i]="";notes.push("Boost "+(i+1)+" was removed: "+code.toUpperCase()+" cannot exceed the score cap of "+choices.boostMaximum+".");}
      else abilities[code]+=choices.boostAmount;
    });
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
    const features=choices.features.filter(row=>selection.features.includes(row.id)),healer=features.find(row=>row.kind==="healing"),ward=features.find(row=>row.kind==="ward");
    const healing=healer?num(healer.uses,"Healing uses")*Math.max(0,dice(healer.damage).average+mods[healer.ability]):0;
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
    const limited={};
    let attackBonus,saveDC,usesSaves=false,rounds,routine,accuracyByRound;
    if(role.id==="caster"){
      const spell=choices.spells.find(row=>row.id===selection.spell),burst=def.burst,casting=mods.int;
      addReference(spell.name);addReference(burst.spell);
      attackBonus=proficiency+casting;saveDC=weaponRules.blockDCBase+proficiency+casting;usesSaves=spell.kind==="save";
      for(const flag of list(spell.flags))flags.add(flag);
      const atWill=dice(spell.damage),baseDamage=Math.max(0,atWill.average+(yes(spell.abilityDamage)?casting:0));
      details.actions.push({name:spell.effectName+" (at will)",description:"Action. "+(usesSaves?spell.save+" save DC "+saveDC:"Spell attack "+signed(attackBonus)+"; Block DC "+(weaponRules.blockDCBase+attackBonus))+", range "+spell.rangeFeet+" ft.; "+(usesSaves?"on a failed save":"on an unblocked strike")+": "+atWill.notation+(yes(spell.abilityDamage)?" "+signed(casting):"")+" "+spell.damageType+" damage. "+spell.description});
      const casts=num(baseline.burstCasts,"Source first-level slots"),burstDice=dice(burst.damage),burstDamage=Math.max(0,burstDice.average+(yes(burst.abilityDamage)?casting:0));
      limited[burst.spell]=casts;details.spell_slots={"1":casts};
      details.actions.push({name:burst.spell+" — "+burst.effectName+" ("+casts+" casts per rest)",description:"Action; spend one of "+casts+" first-level spell slots. Spell attack "+signed(attackBonus)+", range "+burst.rangeFeet+" ft.; Block DC "+(weaponRules.blockDCBase+attackBonus)+". Unblocked strike: "+burstDice.notation+(yes(burst.abilityDamage)?" "+signed(casting):"")+" damage. "+burst.description});
      details.spellcasting="Intelligence; spell attack "+signed(attackBonus)+", save DC "+saveDC+". Only the listed basic cantrip effect is at will; "+casts+" first-level slots per rest, spent only on "+burst.spell+". No cantrip upgrades, other spell modes or in-combat slot recovery. Signature runes have their separate listed once-per-rest uses.";
      rounds=[];routine=[];accuracyByRound=[];let remaining=casts,saveRounds=0,attackRounds=0;
      for(let round=0;round<3;round++){
        if(round===0&&healer){rounds.push(0);accuracyByRound.push({usesSaves:false,attackBonus});routine.push("Round 1: Heal self (action).");}
        else if(remaining>0&&burstDamage>=baseDamage){remaining--;attackRounds++;rounds.push(burstDamage);accuracyByRound.push({usesSaves:false,attackBonus});routine.push("Round "+(round+1)+": "+burst.spell+" — "+burst.effectName+" (action, one first-level slot).");}
        else{if(spell.kind==="save")saveRounds++;else attackRounds++;rounds.push(baseDamage);accuracyByRound.push(spell.kind==="save"?{usesSaves:true,saveDC}:{usesSaves:false,attackBonus});routine.push("Round "+(round+1)+": "+spell.effectName+" (action, at will).");}
      }
      usesSaves=saveRounds>attackRounds;
      notes.push("Only the listed basic spell effects are known. Numeric dice in the definition declare the supported current effects; other modes and upgrades are excluded.");
    }else{
      if(!weapon)throw new Error("A weapon role requires its legal weapon.");
      const props=properties(weapon),ability=/\bagile\b/i.test(props)?weaponRules.agileAbility:/\bbalanced\b/i.test(props)?weaponRules.balancedAbilities.reduce((best,code)=>mods[code]>mods[best]?code:best):/\brange\s+\d/i.test(props)?weaponRules.rangedAbility:weaponRules.meleeAbility;
      const damageAbility=/\boverdraw\b/i.test(props)?weaponRules.overdrawAbility:ability,effort=/\beffort\b/i.test(props)?mods[weaponRules.effortAbility]:0,flat=mods[damageAbility]+effort,weaponDice=dice(weapon.details.damage),damage=Math.max(0,weaponDice.average+flat);
      attackBonus=mods[ability]+proficiency;saveDC=weaponRules.blockDCBase+proficiency+mods[role.primary];
      const dcSigns=props.match(/(?:^|[,;])\s*dc\s*([+-]+)/i)?.[1]||"",dcBonus=[...dcSigns].reduce((sum,sign)=>sum+(sign==="+"?1:-1),0),blockDC=weaponRules.blockDCBase+attackBonus+effort+dcBonus;
      const range=props.match(/\brange\s+(\d+(?:\/\d+)?)/i)?.[1],reach=props.match(/\breach\s+(III|II|I)\b/i)?.[1]?.toUpperCase(),distance=range?"range "+range+" ft.":"reach "+(weaponRules.baseReach+(weaponRules.reachTiers[reach]||0))+" ft.";
      details.actions.push({name:weapon.name,description:"Action. "+(range?"Ranged":"Melee")+" attack "+signed(attackBonus)+", "+distance+", one target; Block DC "+blockDC+". Unblocked strike: "+weaponDice.notation+" "+signed(flat)+(weaponDice.type?" "+weaponDice.type:"")+" damage. "+(props?"Properties: "+props+". ":"")+"Only this ordinary attack is included; no weapon maneuver is assumed.",block_dc:String(blockDC)});
      const count=num(baseline.attacks,"Source attacks per action");
      if(count>1)details.actions.unshift({name:"Weapon action",description:"As one action, make up to "+count+" attacks with "+weapon.name+". Each attack still requires a loaded weapon and its normal reload actions. This replaces a single weapon action; it does not add another action or bypass reload costs."});
      const result=weaponRoutine(weapon,damage,count,Boolean(healer));rounds=result.rounds;routine=result.routine;
      accuracyByRound=rounds.map(()=>({usesSaves:false,attackBonus}));
      if(result.reload)notes.push("Start with a loaded weapon. The routine pays Reload "+result.reload+" costs; bonus and move actions used to reload cannot also support another activity.");
      if(/bolt\s+dc\s+\d/i.test(props)){flags.add("reload-check");notes.push("Reload routine assumes successful Bolt DC Strength checks; failures consume the reload actions and reduce damage.");}
      if(props){flags.add("weapon-properties");notes.push("Weapon maneuvers, critical properties and conditional accuracy are not priced as extra damage; resolve listed weapon properties at the table.");}
    }
    for(const feature of features){
      if(feature.spell){addReference(feature.spell);limited[feature.spell]=num(feature.uses,"Signature uses");}
      if(feature.kind==="trait"){
        const donor=find(catalog,"monsters",feature.sourceCreature),trait=list(donor.details.traits).find(row=>row.name===feature.sourceTrait);
        if(!trait)throw new Error(feature.sourceTrait+" is missing from "+feature.sourceCreature+".");
        details.traits.push(clone(trait));for(const flag of list(feature.flags))flags.add(flag);
      }
      else if(feature.kind==="ward")details.reactions.push({name:feature.name+" (1/rest)",description:"Reaction to an incoming attack; cast Shield at first level, granting 1 temporary Block for 1 turn. This use is separate from other slots and cannot be repeated before a rest. "+feature.description});
      else if(feature.kind==="healing")details.actions.push({name:feature.name+" (1/rest)",description:"Action; cast Heal at first level, touch one creature and heal "+feature.damage+" "+signed(mods[feature.ability])+" HP. This separate rune use is spent once, even if it heals an ally. "+feature.description});
      else if(feature.kind==="support"){details.bonus_actions.push({name:feature.name+" (1/rest)",description:feature.description});flags.add("support");}
    }
    if(healer){flags.add("support");notes.push("The comparison spends the first action on self-healing (maximum "+healing+" average HP, limited by wounds). It does not also attack or cast a damaging spell that action.");}
    if(ward)notes.push("The comparison includes one finite reaction Shield use (+1 temporary Block for one turn), never its action form or repeated recovery.");
    if(Object.keys(limited).length)details.limited_spell_uses=limited;
    if(!details.spell_references.length)delete details.spell_references;
    if(!details.bonus_actions.length)delete details.bonus_actions;
    if(!details.reactions.length)delete details.reactions;
    details.notes=[def.prototype_note,"Ancestry: "+selectedTraits.map(trait=>trait.name).join("; ")+". "+def.ancestry_scope,...notes,...routine];
    details.builder_recipe={kind:"many-dudes",builderId:def.id,version:Number(def.version),selection:clone(selection)};
    const evidence={...clone(baseline),abilities:Object.fromEntries(abilityCodes.map(code=>[code,num(baseline.abilities[code],code)])),cr:String(baseline.cr),ancestryNote};
    const breakdown={tier:tier.name,role:role.name,baseline:evidence,level,proficiency,abilityBoosts:{base:baseAbilities,amount:choices.boostAmount,maximum:choices.boostMaximum,slots:choices.boostSlots,used:selection.abilityBoosts.filter(Boolean).length},hp:{hitDice,hitDie,constitution:hitDice*mods.con,fortitude:hpBonus,total:hp},ac:{base:armorBase,bulk,dexterity,strengthPenalty,shield:shieldAC,ironbeard:ironAC,total:ac},speed:{base:speedBase,penalty:speedPenalty,total:speed},restDice:{maximum:level,remaining:restDice},block:{dexterity:Math.max(0,mods.dex),armor:armorBlock,shield:shieldBlock,sturdiness:sturdyBlock,pool,check:blockCheck},routine};
    return {selection,entry:{name:selection.name,group:"Many Dudes — Dwarves",source:"monsters/new-creatures.yaml",details},facts:{hp,ac,attackBonus,saveDC,usesSaves,rounds,accuracyByRound,block:{pool:pool+(ward?num(ward.block,"Ward Block")*num(ward.uses,"Ward uses"):0),check:blockCheck},healing,flags:[...flags]},notes,breakdown};
  }
  globalThis.ManyDudes=Object.freeze({defaults,options,resolve});
})();
