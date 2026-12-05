"use strict";

// Bounded NPC cards and one legal three-round routine; no player progression or rule inference.
(() => {
  const abilities = ["str", "dex", "con", "int", "wis", "cha"];
  const saves = {strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha"};
  const primary = action => action === "action" || action === "full-round";
  const damaging = kind => ["attack", "save", "automatic"].includes(kind);
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const signed = value => (value >= 0 ? "+" : "") + value;
  const shown = value => Number(value.toFixed(3));
  const optional = (value, fallback) => value === undefined ? fallback : value;
  function number(value, label, minimum = -Infinity, integer = false) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || (integer && !Number.isSafeInteger(value))) {
      throw new Error(label + " needs a finite " + (integer ? "whole " : "") + "number" + (minimum > -Infinity ? " of at least " + minimum : "") + ".");
    }
    return value;
  }
  function object(value, label) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(label + " needs an object.");
    return value;
  }
  function text(value, label) {
    if (typeof value !== "string" || !value.trim()) throw new Error(label + " needs text.");
    return value;
  }
  function dice(value) {
    const match = typeof value === "string" && value.match(/^(\d+)d(\d+)$/i);
    if (!match || +match[1] < 1 || +match[1] > 100 || +match[2] < 2 || +match[2] > 100) {
      throw new Error("Damage needs supported NdN dice (1–100 dice, d2–d100).");
    }
    return {dice: value, average: +match[1] * (+match[2] + 1) / 2};
  }
  function resolve(cards, context) {
    if (!Array.isArray(cards)) throw new Error("Selected ability cards need an array.");
    object(context, "Ability context");
    const modifiers = object(context.modifiers, "Ability modifiers");
    for (const ability of abilities) number(modifiers[ability], ability.toUpperCase() + " modifier");
    if (!abilities.includes(context.ability)) throw new Error("Choose a supported casting ability.");
    const proficiency = number(context.proficiency, "Proficiency", 0, true);
    const dcBase = number(optional(context.dcBase, 8), "DC base", 0);
    const areaTargets = number(optional(context.areaTargets, 1), "Area targets", 1, true);
    const focus = number(optional(context.spellDamageBonus, 0), "Spell damage bonus");
    const slots = {...object(optional(context.slots, {}), "Spell slots")};
    for (const [level, count] of Object.entries(slots)) {
      if (!/^[1-9]\d*$/.test(level)) throw new Error("Spell slots need positive integer level keys.");
      number(count, "Level " + level + " slots", 0, true);
    }
    for (const field of ["recoverFirst", "useShield"]) {
      if (context[field] !== undefined && typeof context[field] !== "boolean") throw new Error(field + " needs a boolean.");
    }
    const selfSaves = object(optional(context.selfSaveBonuses, {}), "Self saving throws");
    for (const [ability, bonus] of Object.entries(selfSaves)) {
      if (!abilities.includes(ability)) throw new Error("Self saving throws need ability codes.");
      number(bonus, "Self save bonus");
    }
    const resistances = optional(context.resistances, []);
    if (!Array.isArray(resistances) || !Array.from(resistances).every(type => typeof type === "string" && type.trim())) {
      throw new Error("Resistances need damage-type names.");
    }
    const resisted = new Set(resistances.map(type => type.toLowerCase()));
    const ids = new Set();
    const models = Array.from(cards, (card, index) => {
      object(card, "Ability card");
      text(card.id, "Card ID"); text(card.name, "Card name"); text(card.description, "Card description");
      if (ids.has(card.id)) throw new Error("Selected card IDs must be distinct.");
      ids.add(card.id);
      if (!["attack", "save", "automatic", "heal", "ward", "support"].includes(card.kind)) throw new Error("Unsupported ability kind.");
      if (!["action", "bonus", "reaction", "full-round"].includes(card.action)) throw new Error("Unsupported ability action cost.");
      const level = number(card.level, card.name + " level", 0, true);
      const ability = optional(card.ability, context.ability);
      if (!abilities.includes(ability)) throw new Error("Unsupported card ability.");
      for (const field of ["abilityDamage", "halfOnSave", "area", "selfInclusive", "temporary"]) {
        if (card[field] !== undefined && typeof card[field] !== "boolean") throw new Error(field + " needs a boolean.");
      }
      if (card.spell !== undefined) text(card.spell, "Spell reference");
      if (card.rangeFeet !== undefined) number(card.rangeFeet, "Ability range", 0);
      if (card.block !== undefined) number(card.block, "Temporary Block", 0, true);
      if (card.recharge !== undefined) text(card.recharge, "Recharge");
      const uses = card.uses === undefined ? Infinity : number(card.uses, "Fresh comparison uses", 0, true);
      const limit = card.recharge ? Math.min(uses, 1) : uses;
      if (card.kind === "heal" && level === 0 && limit === Infinity) throw new Error("Healing requires finite uses or spell slots.");
      const flags = optional(card.flags, []);
      if (!Array.isArray(flags) || !Array.from(flags).every(flag => typeof flag === "string" && flag.trim())) throw new Error("Ability flags need text.");
      if (card.parts !== undefined) throw new Error("Use damage for NdN dice or an array of typed damage parts.");
      let parts = [];
      if (Array.isArray(card.damage)) {
        if (!card.damage.length) throw new Error("Damage parts need a nonempty array.");
        parts = Array.from(card.damage, part => {
          object(part, "Damage part");
          return {...dice(part.dice), type: text(part.type, "Damage type")};
        });
      } else if (card.damage !== undefined) parts = [{...dice(card.damage), type: card.damageType ?? ""}];
      if ((damaging(card.kind) || card.kind === "heal") && !parts.length) throw new Error("This ability requires damage or healing dice.");
      const attacks = number(optional(card.attacks, 1), "Attacks per action", 1, true);
      const modifier = card.abilityDamage ? modifiers[ability] : 0;
      const attackBonus = number(proficiency + modifiers[ability], "Derived attack bonus");
      const saveDC = number(dcBase + proficiency + modifiers[ability], "Derived save DC", 0);
      const saveName = typeof card.save === "string" ? card.save.toLowerCase() : "";
      const save = Object.hasOwn(saves, saveName) ? saves[saveName] : undefined;
      if ((card.save !== undefined || card.kind === "save") && !save) throw new Error("A save ability needs a supported saving throw.");
      if (card.selfInclusive && (card.kind !== "save" || !card.area)) throw new Error("Self-inclusive damage requires a saving-throw area power.");
      if (card.selfInclusive) number(selfSaves[save], "Self-inclusive power's own save bonus");
      const base = Math.max(0, parts.reduce((sum, part) => sum + part.average, 0) + modifier);
      const raw = damaging(card.kind) ? Math.max(0, base * attacks * (card.area ? areaTargets : 1) + focus) : 0;
      number(raw, "Derived damage", 0);
      const recovery = card.kind === "heal" ? base : 0;
      const mode = card.kind === "save" ? {usesSaves: true, saveDC, ...(card.halfOnSave ? {saveSuccessFraction: 0.5} : {})}
        : card.kind === "attack" ? {usesSaves: false, attackBonus} : {automatic: true};
      const failure = clamp((saveDC - 3) / 20, 0, 1);
      const score = mode.automatic ? raw / 0.55 : card.kind === "save"
        ? raw * (failure + (1 - failure) * (card.halfOnSave ? 0.5 : 0)) / 0.5
        : raw * clamp((21 + attackBonus - 14) / 20, 0.05, 0.95) / 0.55;
      let selfDamage = 0;
      if (card.selfInclusive) {
        const ownFailure = clamp((saveDC - selfSaves[save] - 1) / 20, 0, 1);
        const ownBase = parts.reduce((sum, part, partIndex) => sum
          + Math.max(0, part.average + (partIndex === 0 ? modifier : 0)) * (resisted.has(part.type.toLowerCase()) ? 0.5 : 1), 0);
        selfDamage = ownBase * attacks * (ownFailure + (1 - ownFailure) * (card.halfOnSave ? 0.5 : 0));
      }
      return {card, index, level, limit, parts, attacks, modifier, attackBonus, saveDC, raw, recovery, mode, score, selfDamage};
    });
    const result = {actions: [], bonus_actions: [], reactions: [], spellNames: [], rounds: [], accuracyByRound: [],
      healing: 0, blockBonus: 0, selfDamage: 0, routine: [], flags: [], slotsRemaining: {}, used: []};
    const flags = new Set();
    const actionName = action => ({action: "Action", bonus: "Bonus action", reaction: "Reaction", "full-round": "Full-round action"})[action];
    const cost = model => model.level ? "Spend one shared level " + model.level + " spell slot." : "No spell slot.";
    for (const model of models) {
      const {card} = model;
      let description = actionName(card.action) + ". " + cost(model);
      if (card.action === "full-round") description += " Uses the entire turn; no bonus or move action remains.";
      if (card.rangeFeet !== undefined) description += " Range " + card.rangeFeet + " ft.";
      if (card.save !== undefined) description += " " + card.save + " save DC " + model.saveDC + ".";
      const diceText = model.parts.map(part => part.dice + (part.type ? " " + part.type : "")).join(" + ")
        + (card.abilityDamage ? " " + signed(model.modifier) : "");
      if (damaging(card.kind)) {
        if (card.kind === "attack") {
          description += " Attack " + signed(model.attackBonus)
            + ((card.flags ?? []).includes("unblockable") ? "; cannot be Blocked." : "; Block DC " + (dcBase + model.attackBonus) + ".");
        }
        if (card.kind === "automatic") description += " Automatic damage; no attack roll.";
        if (model.attacks > 1) description += " " + model.attacks + " attacks per action, resolved separately.";
        description += " " + diceText + " damage" + (model.attacks > 1 ? " per attack" : "") + ".";
        if (card.kind === "save") description += card.halfOnSave ? " Half damage on a successful save." : " No damage on a successful save.";
        if (focus) description += " " + signed(focus) + " damage once per cast against one target.";
        if (card.area) description += " Comparison assumes " + areaTargets + " enemy targets; the caster is counted separately if included.";
      } else if (card.kind === "heal") {
        description += " " + diceText + " " + (card.temporary ? "temporary HP" : "HP restored") + " (" + shown(model.recovery) + " average).";
      } else if (card.kind === "ward" && card.block) description += " Grants " + card.block + " temporary Block.";
      if (card.recharge) description += " Recharge " + card.recharge + "; comparison permits at most one fresh use, without recharge recovery.";
      else if (model.limit !== Infinity) description += " Comparison permits at most " + model.limit + " fresh use(s); the source description governs recovery.";
      description += " " + card.description;
      result[card.action === "reaction" ? "reactions" : card.action === "bonus" ? "bonus_actions" : "actions"].push({name: card.name, description});
      if (card.spell && !result.spellNames.includes(card.spell)) result.spellNames.push(card.spell);
      for (const flag of card.flags ?? []) flags.add(flag);
      if (["heal", "ward", "support"].includes(card.kind)) flags.add("support");
      if (card.area) flags.add("aoe");
      if (!primary(card.action) && card.kind !== "ward") flags.add("manual");
    }
    const counts = models.map(() => 0);
    const affordable = (model, remainingSlots, spent) => (model.index === null || spent[model.index] < model.limit)
      && (!model.level || (remainingSlots[model.level] ?? 0) > 0);
    const spend = (model, remainingSlots, spent) => {
      const nextSlots = {...remainingSlots}, nextCounts = [...spent];
      if (model.level) nextSlots[model.level]--;
      if (model.index !== null) nextCounts[model.index]++;
      return {slots: nextSlots, counts: nextCounts};
    };
    const shield = context.useShield && models.find(model => model.card.kind === "ward" && model.card.action === "reaction"
      && model.card.spell === "Shield" && affordable(model, slots, counts));
    if (shield) {
      if (shield.level) slots[shield.level]--;
      counts[shield.index]++;
      result.blockBonus = shield.card.block ?? 1;
    }
    const options = models.filter(model => damaging(model.card.kind) && primary(model.card.action));
    if (context.weapon !== undefined) {
      const weapon = object(context.weapon, "Fallback weapon");
      text(weapon.name, "Weapon name");
      const raw = number(number(weapon.damage, "Weapon damage", 0) * number(optional(weapon.count, 1), "Weapon attacks", 1, true), "Weapon action damage", 0);
      const attackBonus = number(weapon.attackBonus, "Weapon attack bonus");
      options.push({card: {name: weapon.name, action: "action"}, index: null, level: 0, limit: Infinity, raw,
        mode: {usesSaves: false, attackBonus}, score: raw * clamp((21 + attackBonus - 14) / 20, 0.05, 0.95) / 0.55, recovery: 0, selfDamage: 0});
    }
    const wait = {card: {name: "Wait", action: "action"}, index: null, level: 0, limit: Infinity,
      raw: 0, mode: {automatic: true}, score: 0, recovery: 0, selfDamage: 0};
    options.push(wait);
    // At most three choices deep: each branch owns its exact slot and finite-use state.
    function bestRoutine(round, remainingSlots, spent) {
      if (round === 3) return {score: 0, recovery: 0, steps: [], slots: remainingSlots, counts: spent};
      const heals = round === 0 && context.recoverFirst
        ? models.filter(model => model.card.kind === "heal" && primary(model.card.action) && affordable(model, remainingSlots, spent)) : [];
      const candidates = heals.length ? heals : options.filter(model => affordable(model, remainingSlots, spent));
      let best;
      for (const model of candidates) {
        const next = spend(model, remainingSlots, spent), tail = bestRoutine(round + 1, next.slots, next.counts);
        const candidate = {...tail, recovery: model.recovery + tail.recovery, score: model.score + tail.score, steps: [model, ...tail.steps]};
        if (!best || candidate.recovery > best.recovery || (candidate.recovery === best.recovery && candidate.score > best.score + 1e-10)) best = candidate;
      }
      return best;
    }
    const routine = bestRoutine(0, slots, counts);
    routine.steps.forEach((model, round) => {
      result.rounds.push(model.raw);
      result.accuracyByRound.push({...model.mode});
      result.healing += model.recovery;
      result.selfDamage += model.selfDamage;
      let line = "Round " + (round + 1) + ": " + model.card.name + " (" + actionName(model.card.action).toLowerCase() + "). " + cost(model);
      if (model.card.area) line += " " + areaTargets + " enemy targets.";
      if (model.card.action === "full-round") line += " No bonus or move action remains.";
      if (round === 0 && shield) line += " Reserve one " + shield.card.name + " reaction and its listed cost.";
      result.routine.push(line);
    });
    result.slotsRemaining = {...routine.slots};
    result.used = models.filter(model => routine.counts[model.index] > 0).map(model => model.card.id);
    result.flags = [...flags];
    return result;
  }
  globalThis.CreatureAbilities = Object.freeze({resolve});
})();
