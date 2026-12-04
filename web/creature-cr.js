"use strict";

(() => {
  /*
   * Author-created PROVISIONAL comparison centers for NPC prototypes.
   * This is not an official challenge-rating table or a reproduced DMG model.
   * HP centers mean equivalent HP at AC13; DPR centers mean raw three-round
   * average damage at +4 to hit, or DC13 with zero damage on a successful save.
   * The deliberately broad progression prioritizes low-tier comparisons. It
   * requires playtesting; labels above the dwarves' tiers are only bounds.
   * Custom bands must use this same benchmark, be ordered, and contain
   * {rating: string, hp: positive number, dpr: positive number} comparison centers.
   */
  const bands = Object.freeze([
    {rating: "0", hp: 4, dpr: 0.75},
    {rating: "1/8", hp: 10, dpr: 2},
    {rating: "1/4", hp: 18, dpr: 4},
    {rating: "1/2", hp: 30, dpr: 6},
    {rating: "1", hp: 45, dpr: 9},
    {rating: "2", hp: 65, dpr: 14},
    {rating: "3", hp: 85, dpr: 19},
    {rating: "4", hp: 110, dpr: 25},
    {rating: "5", hp: 135, dpr: 31},
    {rating: "6", hp: 160, dpr: 38},
    {rating: "7", hp: 190, dpr: 45},
    {rating: "8", hp: 220, dpr: 52},
    {rating: "9", hp: 250, dpr: 60},
    {rating: "10", hp: 285, dpr: 69}
  ].map(Object.freeze));
  const benchmark = Object.freeze({rounds: 3, targetAC: 14, targetSaveBonus: 2,
    referenceAttackBonus: 4, referenceSaveDC: 13, referenceAC: 13,
    incomingAttackBonus: 4, incomingDamage: 8, incomingAttacksPerRound: 1, incomingBlockDC: 12});
  const finite = value => typeof value === "number" && Number.isFinite(value);
  const nonnegative = value => finite(value) && value >= 0;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const hitChance = (bonus, ac) => clamp((21 + bonus - ac) / 20, 0.05, 0.95);
  const failSaveChance = dc => clamp((dc - benchmark.targetSaveBonus - 1) / 20, 0, 1);
  const ratingNumber = value => {
    if (typeof value !== "string" || !/^(?:0|[1-9]\d*)(?:\/[1-9]\d*)?$/.test(value)) return NaN;
    const [top, bottom = "1"] = value.split("/");
    return Number(top) / Number(bottom);
  };
  const assumptions = [
    "Provisional author-created comparison bands; these are not official CR rules and require playtesting.",
    "Three-round raw damage totals describe one legal routine; costs, reloads, limited uses and area targets must already be included.",
    "Declared accuracyByRound modes adjust each round separately before averaging; without those modes, the aggregate attack/save facts apply to all rounds.",
    "Offense compares accuracy against AC14 or save +2; references are attack +4 and save DC13. Save damage defaults to zero on a successful save.",
    "Per-round saveSuccessFraction includes successful-save damage against the unchanged failed-save reference; automatic damage uses an expected fraction of 1 against reference attack accuracy.",
    "Defense assumes one incoming +4 attack per round for 8 damage, Block DC12, over three rounds. Critical hits impose disadvantage on Block.",
    "Block attempts are capped by the finite pool and expected incoming hit count; this mean-based approximation does not simulate individual turns.",
    "AC adjusts equivalent HP once against reference AC13; attack or save accuracy adjusts damage once. Neither receives another rating adjustment.",
    "Healing is a finite three-round total applied to this creature, after action costs; no rest or Block recharge occurs during the routine.",
    "Declared selfDamage is expected three-round HP loss after self-saves and resistances; it reduces base HP to a minimum of zero before healing, Block and AC scaling. No self-damage is inferred from text.",
    "Control, support, resistances, mobility, weapon riders, attacker Block and critical bonus damage are not assigned invented numerical values."
  ];
  function unavailable(warnings) {
    return {rating: null, range: null, offense: null, defense: null, confidence: "unavailable",
      assumptions: [...assumptions], warnings, metrics: {}};
  }
  function validBands(table) {
    return Array.isArray(table) && table.length >= 2 && ratingNumber(table[0]?.rating) === 0
      && Array.from(table).every((row, i) => row && finite(ratingNumber(row.rating))
        && finite(row.hp) && row.hp > 0 && finite(row.dpr) && row.dpr > 0
        && (!i || (row.hp > table[i - 1].hp && row.dpr > table[i - 1].dpr
          && ratingNumber(row.rating) > ratingNumber(table[i - 1].rating))));
  }
  function nearest(table, value, key) {
    let best = 0;
    for (let i = 1; i < table.length; i++) {
      const current = key === "rating" ? ratingNumber(table[i].rating) : table[i][key];
      const previous = key === "rating" ? ratingNumber(table[best].rating) : table[best][key];
      if (Math.abs(current - value) < Math.abs(previous - value)) best = i;
    }
    return best;
  }
  // Continue the final metric slope without allocating an unbounded table.
  // Virtual rows above the authored table use whole-number CR labels.
  function ratingIndex(table, value) {
    const last = table.length - 1, maximum = ratingNumber(table[last].rating);
    if (value <= maximum) return nearest(table, value, "rating");
    const lower = Math.max(maximum, Math.floor(value)), upper = Math.ceil(value);
    const rounded = value - lower <= upper - value ? lower : upper;
    return rounded === maximum ? last : table.length + rounded - Math.floor(maximum) - 1;
  }
  function metricIndex(table, value, key) {
    const last = table.length - 1, top = table[last], previous = table[last - 1];
    if (value <= top[key]) return nearest(table, value, key);
    const maximum = ratingNumber(top.rating), step = maximum - ratingNumber(previous.rating);
    return ratingIndex(table, maximum + (value - top[key]) / (top[key] - previous[key]) * step);
  }
  function ratingAt(table, index) {
    return index < table.length ? table[index].rating
      : String(Math.floor(ratingNumber(table.at(-1).rating)) + 1 + index - table.length);
  }
  function flagWarning(flag) {
    if (/\b(?:stability|stance)\b/i.test(flag)) return "Stability against forced movement and Prone depends on enemy abilities; it is not included in equivalent HP.";
    if (/control|stun|prone|forced-move/i.test(flag)) return "Control effects can change enemy actions and group synergies; their value is not modelled.";
    if (/support|ally|buff/i.test(flag)) return "Support effects depend on allies and are not added as this creature's damage or HP.";
    if (/aoe|area/i.test(flag)) return "Area damage depends on target count and positioning; supplied round totals must state that assumption.";
    if (/reload|bolt|capacity/i.test(flag)) return "Reload and Bolt checks must already constrain the three-round routine; reload failure probabilities are not added automatically.";
    if (/resistan|immun/i.test(flag)) return "Resistance or immunity depends on the party's damage types and is not included in equivalent HP.";
    if (/manual|rider|conditional/i.test(flag)) return "Manual or conditional mechanics need table review; no numerical benefit is inferred from prose.";
    return "Unmodelled feature flag: " + flag + ". Check its costs and encounter effects at the table.";
  }
  function validRoundMode(mode, damaging) {
    if (!mode || typeof mode !== "object" || Array.isArray(mode)) return false;
    if ("automatic" in mode) {
      return mode.automatic === true
        && !["usesSaves", "attackBonus", "saveDC", "saveSuccessFraction"].some(field => field in mode);
    }
    if (typeof mode.usesSaves !== "boolean") return false;
    if ("saveSuccessFraction" in mode && (!mode.usesSaves || !finite(mode.saveSuccessFraction)
      || mode.saveSuccessFraction < 0 || mode.saveSuccessFraction > 1)) return false;
    return (mode.attackBonus == null || finite(mode.attackBonus))
      && (mode.saveDC == null || nonnegative(mode.saveDC))
      && (!damaging || (mode.usesSaves ? nonnegative(mode.saveDC) : finite(mode.attackBonus)));
  }
  function estimate(facts, table = bands) {
    if (!validBands(table)) return unavailable(["Comparison bands must be finite, ordered, increasing HP/DPR/ratings beginning with CR0."]);
    if (!facts || typeof facts !== "object" || Array.isArray(facts)) return unavailable(["Combat facts are missing."]);
    const errors = [];
    if (!nonnegative(facts.hp)) errors.push("HP must be a finite nonnegative number.");
    if (!nonnegative(facts.ac)) errors.push("AC must be a finite nonnegative number.");
    if (!Array.isArray(facts.rounds) || facts.rounds.length !== 3 || !Array.from(facts.rounds).every(nonnegative)) {
      errors.push("Supply exactly three finite nonnegative damage totals.");
    }
    if (facts.usesSaves !== undefined && typeof facts.usesSaves !== "boolean") errors.push("usesSaves must be a boolean.");
    if (facts.attackBonus != null && !finite(facts.attackBonus)) errors.push("A supplied attack bonus must be finite.");
    if (facts.saveDC != null && !nonnegative(facts.saveDC)) errors.push("A supplied save DC must be finite and nonnegative.");
    const hasDamage = Array.isArray(facts.rounds) && facts.rounds.some(value => finite(value) && value > 0);
    const perRound = facts.accuracyByRound !== undefined;
    if (perRound) {
      const modes = facts.accuracyByRound;
      if (!Array.isArray(modes) || modes.length !== 3
        || !Array.from(modes).every((mode, i) => validRoundMode(mode, facts.rounds?.[i] > 0))) {
        errors.push("Round accuracy requires exactly three valid attack/save or automatic modes; saveSuccessFraction must be a finite number from 0 to 1 on save modes only.");
      }
    } else {
      if (hasDamage && facts.usesSaves && !nonnegative(facts.saveDC)) errors.push("Save-based damage requires a finite nonnegative save DC.");
      if (hasDamage && !facts.usesSaves && !finite(facts.attackBonus)) errors.push("Attack damage requires a finite attack bonus.");
    }
    const block = facts.block === undefined ? {pool: 0, check: 0} : facts.block;
    if (!block || typeof block !== "object" || !nonnegative(block.pool) || !Number.isInteger(block.pool)
      || (block.pool > 0 && !finite(block.check)) || (block.check !== undefined && !finite(block.check))) {
      errors.push("Block requires a finite nonnegative integer pool and a finite check bonus when the pool is positive.");
    }
    const healing = facts.healing === undefined ? 0 : facts.healing;
    if (!nonnegative(healing)) errors.push("Healing must be a finite nonnegative three-round total.");
    const selfDamage = facts.selfDamage === undefined ? 0 : facts.selfDamage;
    if (!nonnegative(selfDamage)) errors.push("Self-damage must be a finite nonnegative three-round total.");
    if (facts.flags !== undefined && (!Array.isArray(facts.flags) || !Array.from(facts.flags).every(flag => typeof flag === "string"))) {
      errors.push("Feature flags must be an array of strings.");
    }
    if (errors.length) return unavailable(errors);

    // Divide before summing so three individually finite totals do not overflow.
    const rawDpr = facts.rounds.reduce((sum, damage) => sum + damage / 3, 0);
    const referenceHitProbability = hitChance(benchmark.referenceAttackBonus, benchmark.targetAC);
    const modes = perRound ? facts.accuracyByRound : facts.rounds.map(() => facts);
    // Save-mode values are expected damage fractions, including any successful-save damage.
    const hitProbabilitiesByRound = modes.map((mode, i) => {
      if (!(facts.rounds[i] > 0)) return 0;
      if (perRound && mode.automatic === true) return 1;
      if (!mode.usesSaves) return hitChance(mode.attackBonus, benchmark.targetAC);
      const failureChance = failSaveChance(mode.saveDC);
      return failureChance + (1 - failureChance) * (perRound ? mode.saveSuccessFraction ?? 0 : 0);
    });
    const referenceAccuraciesByRound = modes.map(mode => mode.usesSaves
      ? failSaveChance(benchmark.referenceSaveDC) : referenceHitProbability);
    const adjustedRounds = facts.rounds.map((damage, i) => damage * (hitProbabilitiesByRound[i] / referenceAccuraciesByRound[i]));
    const adjustedDpr = adjustedRounds.reduce((sum, damage) => sum + damage / 3, 0);
    // Informational damage-weighted mean only: the estimate uses each round's
    // distinct reference above, never this single averaged probability.
    const hitProbability = rawDpr > 0 ? facts.rounds.reduce((sum, damage, i) =>
      sum + (damage / 3 / rawDpr) * hitProbabilitiesByRound[i], 0) : 0;
    const incomingHitProbability = hitChance(benchmark.incomingAttackBonus, facts.ac);
    const incomingHits = benchmark.rounds * benchmark.incomingAttacksPerRound * incomingHitProbability;
    const normalBlockChance = clamp((21 + (block.check || 0) - benchmark.incomingBlockDC) / 20, 0, 1);
    // Natural 20s are 5% of incoming attacks; their Block check has disadvantage.
    // Check rolls themselves have no automatic natural-1/20 success or failure.
    const blockSuccessProbability = ((incomingHitProbability - 0.05) * normalBlockChance
      + 0.05 * normalBlockChance ** 2) / incomingHitProbability;
    const blockAttempts = Math.min(block.pool, incomingHits);
    const expectedBlocks = blockAttempts * blockSuccessProbability;
    const blockPrevented = expectedBlocks * benchmark.incomingDamage;
    const referenceIncomingHitProbability = hitChance(benchmark.incomingAttackBonus, benchmark.referenceAC);
    const effectiveHp = (Math.max(0, facts.hp - selfDamage) + healing + blockPrevented)
      * referenceIncomingHitProbability / incomingHitProbability;
    const metrics = {rawDpr, adjustedDpr, adjustedRounds, hitProbabilitiesByRound, referenceAccuraciesByRound,
      effectiveHp, healing, selfDamage, hitProbability, referenceHitProbability,
      incomingHitProbability, incomingHits, blockAttempts, blockSuccessProbability, expectedBlocks, blockPrevented,
      benchmark: {...benchmark}};
    if (!Object.values(metrics).filter(value => typeof value === "number").every(Number.isFinite)) {
      return unavailable(["Combat totals exceed finite numeric limits."]);
    }
    const flags = [...new Set((facts.flags || []).filter(flag => flag.trim()))];
    const warnings = [...new Set(flags.map(flagWarning))];
    const notes = [...assumptions];
    if (!hasDamage) notes.push("No damage routine is declared; offense is CR0. Support and control still need table review.");
    if (facts.block === undefined) notes.push("No Block facts were supplied; the comparison assumes a pool of zero.");
    const max = table[table.length - 1];
    const offenseIndex = metricIndex(table, adjustedDpr, "dpr"), defenseIndex = metricIndex(table, effectiveHp, "hp");
    if (![offenseIndex, defenseIndex].every(index => Number.isSafeInteger(index) && index >= 0 && index <= Number.MAX_SAFE_INTEGER - 3)) {
      return unavailable(["Combat totals exceed finite rating precision."]);
    }
    const offenseOutside = adjustedDpr > max.dpr, defenseOutside = effectiveHp > max.hp;
    const offense = ratingAt(table, offenseIndex), defense = ratingAt(table, defenseIndex);
    const extrapolated = offenseOutside || defenseOutside;
    if (extrapolated) {
      warnings.push("The " + [offenseOutside ? "offense" : "", defenseOutside ? "defense" : ""].filter(Boolean).join(" and ")
        + " exceeds the provisional calibration through CR" + max.rating + ". This estimate extrapolates the final comparison trend; high-level accuracy is unverified.");
    }
    const average = ratingNumber(offense) / 2 + ratingNumber(defense) / 2;
    const index = ratingIndex(table, average);
    const uneven = Math.abs(offenseIndex - defenseIndex) >= 3;
    if (uneven) warnings.push("Offense and defense differ substantially; their average can conceal encounter weaknesses or spikes.");
    const uncertain = flags.length > 0 || uneven || extrapolated;
    const width = extrapolated ? 3 : uncertain ? 2 : 1;
    return {rating: ratingAt(table, index),
      range: [ratingAt(table, Math.max(0, index - width)), ratingAt(table, extrapolated ? index + width : Math.min(table.length - 1, index + width))],
      offense, defense, extrapolated, confidence: uncertain ? "low" : "provisional", assumptions: notes, warnings, metrics};
  }
  globalThis.CreatureCR = Object.freeze({estimate, bands, benchmark});
})();
