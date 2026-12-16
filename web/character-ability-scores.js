"use strict";

(() => {
  const codes = [...globalThis.RulesConfig.abilityCodes];
  const methods = ["manual", "point-buy", "standard-array", "roll"];
  // Match the source schema's storage/technical bounds, not a game-rule preset.
  const maximum = 1000000;
  let sequence = 0;
  const object = value => Object.prototype.toString.call(value) === "[object Object]";
  const fail = message => { throw new TypeError(message); };
  const record = (value, label) => object(value) ? value : fail(label + " must be an object.");
  const integer = (value, minimum, limit, label) => Number.isSafeInteger(value) && value >= minimum && value <= limit ? value : fail(label + " is invalid.");
  const method = value => methods.includes(value) ? value : fail("Unknown ability score method.");
  const clone = value => JSON.parse(JSON.stringify(value));
  function keys(value, allowed, label) {
    record(value, label);
    if (Object.keys(value).some(key => !allowed.includes(key))) fail(label + " has an unknown field.");
  }
  function scores(value, label, complete = false) {
    keys(value, codes, label);
    if (complete && codes.some(code => !Object.hasOwn(value, code))) fail(label + " needs every ability.");
    return Object.fromEntries(Object.entries(value).map(([code, score]) => [code, integer(score, 0, maximum, label + " score")]));
  }
  function pointRecipe(value) {
    keys(value, ["budget", "costs"], "Point-buy configuration");
    const budget = integer(value.budget, 0, maximum, "Point-buy budget");
    record(value.costs, "Point-buy costs");
    if (!Object.keys(value.costs).length) fail("Point-buy costs are empty.");
    const costs = Object.fromEntries(Object.entries(value.costs).map(([score, cost]) => {
      if (String(Number(score)) !== score) fail("Point-buy score key is invalid.");
      integer(Number(score), 0, maximum, "Point-buy score");
      return [score, integer(cost, 0, maximum, "Point-buy cost")];
    }));
    return {budget, costs};
  }
  function rollRecipe(value) {
    keys(value, ["dice", "sides", "dropLowest"], "Roll recipe");
    const dice = integer(value.dice, 1, 100, "Roll dice count");
    const sides = integer(value.sides, 2, maximum, "Roll die sides");
    const dropLowest = integer(value.dropLowest, 0, dice - 1, "Dropped dice count");
    if ((dice - dropLowest) * sides > maximum) fail("Roll maximum is too large.");
    return {dice, sides, dropLowest};
  }
  function configuration(config, selected) {
    if (!object(config)) fail("Ability score generation is not configured.");
    if (selected === "point-buy") return pointRecipe(config.pointBuy);
    if (selected === "roll") return rollRecipe(config.roll);
    if (!Array.isArray(config.standardArray) || config.standardArray.length !== codes.length) fail("Standard array is not configured for every ability.");
    return config.standardArray.map(value => integer(value, 0, maximum, "Standard-array score"));
  }
  function proposal(value, rolled = false) {
    keys(value, rolled ? ["pool", "assignments", "recipe"] : ["pool", "assignments"], "Score proposal");
    const input = value.pool === undefined ? [] : value.pool;
    if (!Array.isArray(input) || input.length > codes.length) fail("Score pool is invalid.");
    const ids = new Set();
    const pool = input.map(row => {
      keys(row, rolled ? ["id", "value", "dice"] : ["id", "value"], "Score pool entry");
      if (typeof row.id !== "string" || !row.id.trim() || ids.has(row.id)) fail("Score pool IDs must be unique nonempty strings.");
      ids.add(row.id);
      const result = {id: row.id, value: integer(row.value, 0, maximum, "Pool score")};
      if (rolled) {
        if (!Array.isArray(row.dice) || row.dice.length > 100) fail("Recorded dice are invalid.");
        result.dice = row.dice.map(die => integer(die, 1, maximum, "Recorded die"));
      }
      return result;
    });
    const saved = value.assignments === undefined ? {} : value.assignments;
    keys(saved, codes, "Score assignments");
    const used = new Set(), assignments = {};
    for (const [code, id] of Object.entries(saved)) {
      if (id === "") continue;
      if (typeof id !== "string" || !ids.has(id) || used.has(id)) fail("Score assignments must use each pool entry at most once.");
      used.add(id);assignments[code] = id;
    }
    const result = {pool, assignments};
    if (rolled && value.recipe !== undefined) result.recipe = rollRecipe(value.recipe);
    if (rolled && pool.length) {
      if (!result.recipe) fail("Rolled scores need their recorded recipe.");
      for (const row of pool) {
        if (row.dice.length !== result.recipe.dice || row.dice.some(die => die > result.recipe.sides)
          || row.dice.slice().sort((a, b) => a - b).slice(result.recipe.dropLowest).reduce((sum, die) => sum + die, 0) !== row.value) fail("Recorded dice do not match their rolled score.");
      }
    }
    return result;
  }
  function normalize(input) {
    if (input === undefined) return {method: "manual"};
    keys(input, ["method", "pointBuy", "standardArray", "roll", "applied"], "Ability score workspace");
    const result = {method: method(input.method === undefined ? "manual" : input.method)};
    if (input.pointBuy !== undefined) {
      keys(input.pointBuy, ["values", "recipe"], "Point-buy proposal");
      result.pointBuy = {values: scores(input.pointBuy.values === undefined ? {} : input.pointBuy.values, "Point-buy values")};
      if (input.pointBuy.recipe !== undefined) result.pointBuy.recipe = pointRecipe(input.pointBuy.recipe);
    }
    if (input.standardArray !== undefined) result.standardArray = proposal(input.standardArray);
    if (input.roll !== undefined) result.roll = proposal(input.roll, true);
    if (input.applied !== undefined) {
      keys(input.applied, ["method", "scores"], "Applied ability scores");
      result.applied = {method: method(input.applied.method), scores: scores(input.applied.scores, "Applied scores", true)};
    }
    return result;
  }
  function initialize(work, config) {
    if (work.method === "point-buy") {
      const recipe = configuration(config, work.method), minimum = Math.min(...Object.keys(recipe.costs).map(Number));
      work.pointBuy = {values: Object.fromEntries(codes.map(code => [code, minimum])), recipe};
    } else if (work.method === "standard-array") {
      work.standardArray = {pool: configuration(config, work.method).map((value, index) => ({id: "array-" + index, value})), assignments: {}};
    } else if (work.method === "roll") work.roll = {pool: [], assignments: {}, recipe: configuration(config, work.method)};
    return work;
  }
  function select(input, selected, config) {
    const work = normalize(input);work.method = method(selected);
    if (selected === "manual") return work;
    configuration(config, selected);
    const field = selected === "point-buy" ? "pointBuy" : selected === "standard-array" ? "standardArray" : "roll";
    return work[field] ? work : initialize(work, config);
  }
  function reset(input, config) { return initialize(normalize(input), config); }
  function preview(input, config) {
    const result = {scores: {}, errors: [], ready: false, spent: null, remaining: null, pool: []};
    try {
      const work = normalize(input);
      if (work.method === "manual") return result;
      const current = configuration(config, work.method);
      if (work.method === "point-buy") {
        const saved = work.pointBuy;
        if (!saved) fail("Choose point-buy scores first.");
        if (saved.recipe && JSON.stringify(saved.recipe) !== JSON.stringify(current)) result.errors.push("Point-buy configuration changed. Reset this proposal to use the current costs and budget.");
        result.scores = {...saved.values};result.spent = 0;
        for (const code of codes) {
          const value = saved.values[code];
          if (!Number.isSafeInteger(value) || !Object.hasOwn(current.costs, String(value))) result.errors.push("Choose a configured point-buy score for " + code + ".");
          else result.spent += current.costs[value];
        }
        result.remaining = current.budget - result.spent;
        if (result.remaining < 0) result.errors.push("The point-buy proposal exceeds its budget.");
      } else {
        const saved = work.method === "roll" ? work.roll : work.standardArray;
        if (!saved) fail("Create the selected score proposal first.");
        result.pool = clone(saved.pool);
        if (work.method === "standard-array") {
          const values = saved.pool.map(row => row.value).sort((a, b) => a - b);
          if (JSON.stringify(values) !== JSON.stringify([...current].sort((a, b) => a - b))) result.errors.push("The standard array changed. Reset this proposal to use the current array.");
        } else {
          if (!saved.recipe || JSON.stringify(saved.recipe) !== JSON.stringify(current)) result.errors.push("The roll recipe changed. Reset or re-roll this proposal explicitly.");
          if (saved.pool.length !== codes.length) result.errors.push("Roll a complete score pool first.");
        }
        for (const code of codes) {
          const row = saved.pool.find(row => row.id === saved.assignments[code]);
          if (row) result.scores[code] = row.value;
          else result.errors.push("Assign a score to " + code + ".");
        }
      }
      result.ready = result.errors.length === 0;
    } catch (error) { result.errors.push(error.message); }
    return result;
  }
  function setPointBuy(input, code, value, config) {
    if (!codes.includes(code)) fail("Unknown ability.");
    const work = select(input, "point-buy", config), current = configuration(config, "point-buy");
    if (!Number.isSafeInteger(value) || !Object.hasOwn(current.costs, String(value))) fail("Choose a configured point-buy score.");
    work.pointBuy.values[code] = value;return work;
  }
  function assign(input, code, id, config) {
    const work = normalize(input);
    if (!codes.includes(code) || !["standard-array", "roll"].includes(work.method)) fail("Choose an ability and an assignable score method.");
    configuration(config, work.method);
    const saved = work.method === "roll" ? work.roll : work.standardArray;
    if (!saved || typeof id !== "string" || id && !saved.pool.some(row => row.id === id)) fail("Choose a score from this proposal's pool.");
    if (id && Object.entries(saved.assignments).some(([other, value]) => other !== code && value === id)) fail("That pool score is already assigned.");
    if (id) saved.assignments[code] = id;else delete saved.assignments[code];
    return work;
  }
  function roll(input, config, {random = Math.random, uid = () => globalThis.crypto?.randomUUID?.() || "roll-" + (++sequence)} = {}) {
    const work = normalize(input), recipe = configuration(config, "roll"), ids = new Set();
    if (typeof random !== "function" || typeof uid !== "function") fail("Roll entropy and ID providers must be functions.");
    const pool = codes.map(() => {
      const id = uid();
      if (typeof id !== "string" || !id.trim() || ids.has(id)) fail("Rolled pool IDs must be unique nonempty strings.");
      ids.add(id);
      const dice = Array.from({length: recipe.dice}, () => {
        const value = random();
        if (!Number.isFinite(value) || value < 0 || value >= 1) fail("Roll entropy must be a number from zero up to one.");
        return Math.floor(value * recipe.sides) + 1;
      });
      return {id, value: dice.slice().sort((a, b) => a - b).slice(recipe.dropLowest).reduce((sum, die) => sum + die, 0), dice};
    });
    work.method = "roll";work.roll = {pool, assignments: {}, recipe};return work;
  }
  function apply(character, input, config) {
    record(character, "Character");
    const work = normalize(input), result = preview(work, config);
    if (!result.ready) fail(result.errors.join(" ") || "Manual scores have no generated proposal to apply.");
    const next = clone(character);next.abilities = {...result.scores};
    if (next.build === undefined) next.build = {};else record(next.build, "Character build");
    next.build.abilityScoreGeneration = {...work, applied: {method: work.method, scores: {...result.scores}}};
    return next;
  }
  globalThis.CharacterAbilityScores = Object.freeze({normalize, select, reset, setPointBuy, assign, roll, preview, apply});
})();
