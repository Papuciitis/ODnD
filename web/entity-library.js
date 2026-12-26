"use strict";

(() => {
  const storageKey = "vara.entity-library.v1";
  const fileKind = "vara.entity";
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const text = value => typeof value === "string" && value.trim();
  const invalid = () => { throw new Error("Choose a valid Entity Builder JSON file."); };

  function checkFields(value, depth = 0) {
    if (depth > 40 || typeof value === "number" && !Number.isFinite(value)) invalid();
    if (!value || typeof value !== "object") return;
    for (const [key, field] of Object.entries(value)) {
      if (["__proto__", "prototype", "constructor", "toString", "valueOf"].includes(key)) invalid();
      checkFields(field, depth + 1);
    }
  }

  function checkCard(details) {
    for (const refs of [details.spell_references, details.summoned_by]) {
      if (refs != null && (!Array.isArray(refs) || !refs.every(ref => object(ref) && text(ref.name) &&
        (ref.source_spell == null || typeof ref.source_spell === "string")))) invalid();
    }
    if (Array.isArray(details.properties) && !details.properties.every(object)) invalid();
    const {material_options:options, material_selection:selection, material_configuration:policy} = details;
    if (options != null && (!Array.isArray(options) || !options.every(option => object(option) &&
      text(option.name) && (option.effects == null || object(option.effects)) &&
      (option.effect == null || typeof option.effect === "string")))) invalid();
    if (selection != null && (!Array.isArray(selection) || !selection.every(text))) invalid();
    if (policy != null && !object(policy)) invalid();
    if (policy?.surcharges != null && (!Array.isArray(policy.surcharges) || !policy.surcharges.every(object))) invalid();
  }

  // Source identity is a reference for the builder. The editable statblock
  // has no catalogue ID, editor override, source record or generator recipe.
  function draft(row) {
    const {entry, baseId = "", baseName = ""} = row ?? {};
    if (!object(entry) || !object(entry.details) || typeof baseId !== "string" || typeof baseName !== "string") invalid();
    const details = globalThis.MonsterEditor.searchable(entry);
    for (const key of ["id", "ability_score_sources", "builder_recipe"]) delete details[key];
    checkFields(details);
    checkCard(details);
    const validated = globalThis.MonsterEditor.validate({name:entry.name, group:entry.group, details});
    return {entry:validated, baseId, baseName};
  }

  function serialize(row) {
    return JSON.stringify({kind:fileKind, version:1, ...draft(row)}, null, 2);
  }

  // A file can never select an existing row for replacement.
  function parse(source) {
    let data;
    try { data = JSON.parse(source); } catch { invalid(); }
    if (data?.kind !== fileKind || data.version !== 1) invalid();
    return draft(data);
  }

  function list() {
    try {
      const source = globalThis.localStorage?.getItem(storageKey);
      if (source == null) return [];
      const saved = JSON.parse(source);
      if (saved?.version !== 1 || !Array.isArray(saved.rows)) invalid();
      const seen = new Set();
      return saved.rows.map(row => {
        const {id, revision, updatedAt} = row;
        if (!text(id) || seen.has(id) || !Number.isSafeInteger(revision) || revision < 1 ||
          !Number.isSafeInteger(updatedAt)) invalid();
        seen.add(id);
        const data = draft(row);
        return {id, revision, updatedAt, name:data.entry.name, ...data};
      });
    } catch {
      throw new Error("Could not read the entity library. Check browser storage. No changes were made.");
    }
  }

  function write(rows) {
    try {
      globalThis.localStorage.setItem(storageKey, JSON.stringify({version:1, rows}));
    } catch {
      throw new Error("Could not save the entity library. Export your draft and check browser storage.");
    }
  }

  // Re-read before every write so another tab can add unrelated entities
  // while a draft is open. Editing and deletion require its original revision.
  function withoutCurrent(id, revision) {
    const rows = list();
    const current = rows.find(row => row.id === id);
    if (!current || current.revision !== revision)
      throw new Error("This entity changed or was removed. Reopen it or save your draft as a new copy.");
    return rows.filter(row => row !== current);
  }

  function save(row) {
    const data = draft(row);
    const edit = Boolean(row.id);
    const others = edit ? withoutCurrent(row.id, row.revision) : list();
    const id = edit ? row.id : globalThis.crypto?.randomUUID?.() ??
      Date.now().toString(36) + Math.random().toString(36).slice(2);
    const saved = {id, revision:edit ? row.revision + 1 : 1, updatedAt:Date.now(), name:data.entry.name, ...data};
    write([saved, ...others]);
    return saved;
  }

  function remove(id, revision) {
    write(withoutCurrent(id, revision));
  }

  function addTo(details, key, amount, pattern) {
    const base = details?.[key];
    if (!amount || base == null) return;
    if (typeof base === "number") details[key] += amount;
    else if (typeof base === "string") details[key] = base.replace(pattern, number => String(Number(number) + amount));
  }

  function applyUpgrades(entry, {effects, chosen}) {
    const d = entry.details;
    for (const key of ["str", "dex"]) addTo(d.abilities, key, effects[key], /^\d+$/);
    addTo(d, "speed", effects.walkSpeed, /^\d+(?=\s*(?:ft\b|feet\b|$))/i);

    const sizes = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"];
    const overrides = new Set(chosen.map(option => option.effects?.size).filter(size => sizes.includes(size)));
    const index = sizes.indexOf(globalThis.MonsterViews.metadata(entry).size);
    if (overrides.size === 1 && !effects.sizeSteps) d.size = [...overrides][0];
    if (!overrides.size && effects.sizeSteps && index >= 0 && sizes[index + effects.sizeSteps])
      d.size = sizes[index + effects.sizeSteps];

    // Let the tabletop's HP reader handle dice. A printed total takes
    // precedence over its parenthesized breakdown, as on a normal card.
    const dice = chosen.map(option => option.effects?.maxHpDice).filter(value => /^\d+d\d+$/i.test(value));
    const base = String(d.hp ?? "").trim().replace(/\u2212/g, "-");
    const fixed = base.match(/^(\d+)(?:\s*\([^)]*\))?$/)?.[1];
    const suffix = base.match(/^(.+?)\s*\(\s*(\d+)\s*\)$/);
    const formula = (suffix?.[1] || base).replace(/\s+/g, "");
    if (dice.length && (fixed || /d/i.test(formula) && /^[+-]?(?:\d*d\d+|\d+)(?:[+-](?:\d*d\d+|\d+))*$/i.test(formula)))
      d.hp = [fixed || suffix?.[2] || base, ...dice].join(" + ");
  }

  // The tabletop reads named descriptions from six sections. Carry over
  // the remaining sections and standalone Block DCs as readable text.
  function tableRules(d, choices) {
    const properties = globalThis.MonsterViews.presentation({properties:d.properties}).traits;
    d.traits = [...choices, ...(d.traits || []), ...properties];
    delete d.properties;
    for (const [key, label] of [["mythic_actions", "Mythic action"], ["regional_effects", "Regional effect"]]) {
      for (const row of d[key] || []) d.traits.push({...row, name:label + " · " + row.name});
      delete d[key];
    }
    for (const key of ["traits", "actions", "bonus_actions", "reactions", "legendary_actions", "lair_actions"]) {
      for (const row of d[key] || []) {
        if (row.block_dc != null && String(row.block_dc).trim() && !/\bblock\s+dc\b/i.test(row.description))
          row.description = (row.description + " Block DC " + row.block_dc + ".").trim();
      }
    }
  }

  // Project exactly once, onto a copy. Timing, attack riders and other
  // conditional effects belong in the GM's rules, not permanent resource pools.
  function tableEntry(row) {
    const {entry} = draft(row), d = entry.details;
    const views = globalThis.MonsterViews;
    const config = views.materialConfiguration(d.material_options, d.material_selection, d.material_configuration);
    if (d.material_configuration?.kind === "upgrades") applyUpgrades(entry, config);
    else addTo(d, "ac", config.armorBonus, /^\d+(?=\s|\(|$)/);
    const choices = config.chosen.map(({name, effect, effects}) => ({
      name, description:effect || Object.entries(effects || {}).map(([field, value]) => field + " " + value).join(", ")
    }));
    tableRules(d, choices);
    for (const key of ["material_options", "material_selection", "material_configuration", "material_rules"]) delete d[key];
    return entry;
  }

  globalThis.EntityLibrary = Object.freeze({storageKey, list, save, remove, serialize, parse, tableEntry});
})();
