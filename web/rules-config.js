"use strict";

// The build supplies the validated YAML values before this shared interpreter.
(() => {
  if (!globalThis.DND_RULES_CONFIG) throw new Error("Shared rules configuration is missing. Rebuild the site.");
  function freeze(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
    return value;
  }
  const values = freeze(globalThis.DND_RULES_CONFIG);
  const abilityCodes = Object.freeze(Object.keys(values.abilities));
  const traditionIds = Object.freeze(values.magicTraditions.map(row => row.id));
  const magicClasses = Object.freeze(values.magicSortOrder.map(id => values.magicTraditions.find(row => row.id === id).name));
  const normalize = value => String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9-]+/g, " ").trim();
  const escapePattern = value => String(value).split("").map(char => "\\^$.*+?()[]{}|".includes(char) ? "\\" + char : char).join("");
  function traditionId(value, exact = false) {
    let text = normalize(value);
    if (exact) text = text.replace(/ (?:cantrips?|spells?)$/, "");
    return values.magicTraditions.find(row => [row.id, normalize(row.name)].some(name =>
      exact ? text === name : (" " + text + " ").includes(" " + name + " ")))?.id || "";
  }
  function traditionName(value, exact = false) {
    const id = traditionId(value, exact);
    return values.magicTraditions.find(row => row.id === id)?.name || "";
  }
  function abilityModifier(score) {
    const value = Number.isFinite(score) ? score : values.abilityModifiers.base;
    return Math.floor((value - values.abilityModifiers.base) / values.abilityModifiers.pointsPerModifier);
  }
  function proficiencyBonus(level) {
    return values.proficiency.base + Math.floor((level - 1) / values.proficiency.levelsPerIncrease);
  }
  function healingAmount(amount, conditions) {
    for (const rule of values.conditions.healing) if (conditions.some(value => {
      const name = rule.name.toLowerCase(), text = String(value).toLowerCase();
      return text.startsWith(name) && !/\w/.test(text.charAt(name.length));
    })) amount = Math.max(0, rule.rounding === "up" ? Math.ceil(amount * rule.numerator / rule.divisor) : Math.floor(amount * rule.numerator / rule.divisor));
    return amount;
  }
  function fatiguePenalty(level, rollDie) {
    const penalty = values.conditions.fatigue.penalties[level];
    return {amount: penalty?.die ? rollDie(penalty.die) : penalty?.flat || 0,
      notation: penalty?.die ? "1d" + penalty.die : penalty ? String(penalty.flat) : "",
      unresolved: level > 0 && !penalty};
  }
  function recoverFatigue(level, kind, abilities) {
    const rule = values.conditions.fatigue;
    if (kind === "long") return rule.longRestClears ? 0 : level;
    return Math.max(0, level - Math.max(rule.shortRest.minimum, abilityModifier(abilities[rule.shortRest.ability])));
  }
  function mechanicsSummary(binding) {
    if (!binding) return [];
    const fatigue = values.conditions.fatigue, armor = values.equipment.armor, weapons = values.equipment.weapons;
    if (binding.kind === "healing") {
      const rule = values.conditions.healing.find(rule => rule.name.toLowerCase() === binding.name.toLowerCase());
      return rule ? ["Healing × " + rule.numerator + "/" + rule.divisor + ", rounded " + rule.rounding + " (minimum 0)."] : [];
    }
    if (binding.kind === "fatigue") {
      const missing = Array.from({length: fatigue.maximum}, (_, i) => i + 1).filter(level => !fatigue.penalties[level]);
      return ["Roll penalties: " + Object.entries(fatigue.penalties).map(([level, penalty]) => "level " + level + ": −" + (penalty.die ? "1d" + penalty.die : penalty.flat)).join("; ") + ".",
        ...(missing.length ? ["No supplied penalty for levels " + missing.join(", ") + "; apply a GM ruling."] : []),
        "Short rest removes your " + values.abilities[fatigue.shortRest.ability] + " modifier in levels (minimum " + fatigue.shortRest.minimum + ")." + (fatigue.longRestClears ? " Long rest clears " + fatigue.name + "." : "")];
    }
    if (binding.kind !== "equipment") return [];
    const messages = {
      bulk: armor.bulkName + " removes " + armor.bulkDexterityPerPoint + " Dexterity AC per point, then applies " + armor.bulkStrengthPerPoint + " AC penalty per point above your Strength modifier. Minimum armor AC: " + armor.minimumAC + ".",
      slow: armor.slowName + " reduces speed by " + armor.slowFeetPerPoint + " feet per point remaining after Strength and active features.",
      agile: weapons.agileName + " attacks use " + values.abilities[weapons.agileAbility] + ".",
      balanced: weapons.balancedName + " chooses the highest " + weapons.balancedAbilities.map(key => values.abilities[key]).join("/") + " modifier.",
      effort: weapons.effortName + " adds " + values.abilities[weapons.effortAbility] + " to trained damage and Block DC.",
      overdraw: weapons.overdrawName + " damage uses " + values.abilities[weapons.overdrawAbility] + " here; its interaction with normal ability damage remains a table ruling.",
      reach: "Base melee reach: " + weapons.baseReach + " feet. " + Object.entries(weapons.reachTiers).map(([tier, feet]) => weapons.reachName + " " + tier + ": +" + feet + " feet").join("; ") + "."
    };
    return messages[binding.property] ? [messages[binding.property]] : [];
  }
  globalThis.RulesConfig = Object.freeze({values, abilityCodes, abilityNames: values.abilities,
    skillAbilities: values.skills, traditionIds, magicClasses, traditionId, traditionName,
    defaultMaximum: values.levels.defaultMaximum, abilityModifier, proficiencyBonus, healingAmount, fatiguePenalty, recoverFatigue, mechanicsSummary, escapePattern});
})();
