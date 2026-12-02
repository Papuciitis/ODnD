"use strict";

// Sequential training uses declared tiers and receives its historical facts
// from the character engine. It has no knowledge of particular rule sources.
(() => {
  const clone=value=>JSON.parse(JSON.stringify(value));
  const normalize=value=>String(value ?? '').normalize('NFC').toLowerCase().replace(/\barmour\b/g,'armor').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  function resolve(progression,{proficiencies={},abilities={}}={}) {
    const raw=proficiencies[progression.proficiency],text=' '+normalize(Array.isArray(raw)?raw.join('; '):raw)+' ';
    let index=0;
    for(const [rank,tier] of progression.tiers.entries())if(tier.matches.some(match=>text.includes(' '+normalize(match)+' ')))index=rank+1;
    const terminal=index===progression.tiers.length,tier=terminal?progression.terminal:progression.tiers[index],requires=tier.requires || null;
    const eligible=!requires || Number(abilities[requires.ability] || 0)>=requires.minimum;
    const result={key:progression.key,index,id:tier.id,label:tier.label,terminal,requires:requires?clone(requires):null,eligible,
      proficiencies:{[progression.proficiency]:eligible && !terminal?[...tier.proficiencies]:[]},effect:eligible && terminal?clone(tier.effects):{}};
    if(progression.choice)result.field={...progression.choice,type:'select',count:1,options:[{id:tier.id,name:tier.label}]};
    return result;
  }
  globalThis.CharacterTraining={resolve};
})();
