"use strict";

// The page owns one working copy. Only EntityLibrary writes to browser storage.
(() => {
  const kinds = {
    traits: "Trait", actions: "Action", bonus_actions: "Bonus action", reactions: "Reaction",
    legendary_actions: "Legendary action", mythic_actions: "Mythic action",
    lair_actions: "Lair action", regional_effects: "Regional effect"
  };
  const clone = value => JSON.parse(JSON.stringify(value));
  const normalize = value => String(value).normalize("NFKC").trim().toLowerCase();
  const blank = () => ({entry: {name: "", group: "Custom creatures", details: {}}});
  const fromBase = entry => ({entry: clone(entry), baseId: MonsterEditor.id(entry), baseName: entry.name});

  function node(tag, className = "", text = "") {
    const element = document.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    return element;
  }
  function button(text, action, style = "") {
    const control = node("button", "entity-button " + style, text);
    control.type = "button";
    control.addEventListener("click", action);
    return control;
  }
  function labeled(title, field, id) {
    const label = node("label", "entity-field");
    if (id) field.id = "entity-" + id;
    label.append(node("span", "", title), field);
    return label;
  }
  function option(value, text) {
    const item = node("option", "", text);
    item.value = value;
    return item;
  }

  // Keep the native chooser small even when searching the entire Monster Manual.
  function picker({id, title, placeholder, action, choices, choose, describe}) {
    const group = node("div", "entity-picker"), search = node("input"), select = node("select");
    const note = node("p", "entity-hint"), detail = node("p", "entity-sample");
    search.type = "search";
    search.placeholder = placeholder;
    const index = new Map(choices.map(choice => [choice.value, choice]));
    const use = button(action, () => {
      const match = index.get(select.value);
      if (match) choose(match);
    });
    function updateDetail() {
      const match = index.get(select.value);
      detail.textContent = describe && match ? describe(match) : "";
      detail.hidden = !detail.textContent;
    }
    function filter() {
      const terms = normalize(search.value).split(/\s+/);
      const matches = [];
      for (const choice of choices) {
        if (terms.every(term => choice.search.includes(term))) matches.push(choice);
        if (matches.length > 80) break;
      }
      select.replaceChildren(...matches.slice(0, 80).map(choice => option(choice.value, choice.label)));
      select.value = matches[0]?.value || "";
      select.disabled = use.disabled = !matches.length;
      note.textContent = !matches.length ? "No matches. Try another name." :
        matches.length > 80 ? "Showing the first 80. Type to narrow the list." : "";
      note.hidden = !note.textContent;
      updateDetail();
    }
    search.addEventListener("input", filter);
    select.addEventListener("change", updateDetail);
    group.append(labeled("Find " + (id === "base" ? "creature" : "component"), search, id + "-search"),
      labeled(title, select, id), use, note, detail);
    filter();
    return group;
  }

  function catalogue(entries) {
    const creatures = [], components = [];
    for (const entry of [...entries].sort((a, b) => a.name.localeCompare(b.name))) {
      const label = entry.name + " · " + entry.group;
      const search = normalize([label, MonsterViews.family(entry), MonsterViews.metadata(entry).summary].join(" "));
      creatures.push({value: MonsterEditor.id(entry), label, search, entry});
      // Older cards store property lists and multiattack as prose. Copy the
      // same named moves the GM sees, without rewriting the original card.
      const {details} = entry;
      const source = details.properties || details.multiattack ? MonsterViews.presentation(details) : details;
      for (const [kind, title] of Object.entries(kinds)) {
        for (const row of source[kind] || []) {
          if (!row.name || typeof row.description !== "string") continue;
          const label = row.name + " · " + title + " · " + entry.name;
          components.push({value: String(components.length), label, search: normalize(label), kind, row});
        }
      }
    }
    return {creatures, components};
  }

  function mount({entries, initialEntry, initialRowId, onSaved}) {
    const library = globalThis.EntityLibrary, {creatures, components} = catalogue(entries);
    const root = node("div", "entity-builder"), editor = node("div", "entity-editor");
    const status = node("p", "entity-status"), preview = node("div", "entity-preview");
    const saved = node("select"), file = node("input"), identity = node("p", "entity-origin");
    const rows = node("div", "entity-rows"), kind = node("select");
    let draft, dirty = false, generation = 0;
    root.isDirty = () => dirty;
    root.canLeave = () => !dirty || globalThis.confirm("Discard your unsaved entity changes?");
    status.id = "entity-status";
    status.setAttribute("role", "status");
    preview.id = "entity-preview";
    preview.tabIndex = -1;
    function message(text, error = false) {
      status.textContent = text;
      status.className = "entity-status" + (error ? " entity-error" : "");
    }
    function report(error) { message(error.message || "Could not complete the request.", true); }
    function changed() {
      generation++;
      dirty = true;
      if (status.textContent !== "Unsaved changes") message("Unsaved changes");
    }

    function statblock(entry, tab = "", expanded = true) {
      const block = MonsterViews.statblock({...entry, name: entry.name || "New creature"}, {
        onConfigurationChange(configured) {
          if (draft.entry !== entry) return;
          entry.details.material_selection = configured.details.material_selection;
          changed();
        }
      });
      const upgrades = block.querySelector?.(".monster-upgrades");
      if (upgrades) upgrades.open = expanded;
      if (tab) block.querySelector?.('button[data-monster-tab="' + tab + '"]')?.click();
      return block;
    }
    function refresh(tab) {
      changed();
      const active = preview.querySelector?.('button[aria-selected="true"]');
      const expanded = preview.querySelector?.(".monster-upgrades")?.open;
      preview.replaceChildren(statblock(draft.entry, tab || active?.getAttribute("data-monster-tab"), expanded));
    }

    // Preserve unedited numeric and structured values from the original statblock.
    function edit(parent, object, key, title, {id = key, initial = "", rows = 0, required = false, update} = {}) {
      const original = object[key] ?? initial;
      const list = Array.isArray(original) && original.every(line => typeof line === "string");
      if (!list && typeof original === "object") return;
      const field = node(rows || list ? "textarea" : "input");
      if (rows || list) field.rows = rows || 2;
      field.required = required;
      field.value = list ? original.join("\n") : String(original);
      field.addEventListener("input", () => {
        if (field.value === "" && !required) delete object[key];
        else object[key] = list ? field.value.split("\n") : field.value;
        update?.();
        refresh();
      });
      parent.append(labeled(title, field, id));
      return field;
    }
    function section(title, open = false) {
      const group = node("details", "entity-section"), fields = node("div", "entity-fields");
      group.open = open;
      group.append(node("summary", "", title), fields);
      editor.append(group);
      return fields;
    }
    function fields(entry) {
      const d = entry.details, meta = MonsterViews.metadata(entry);
      editor.replaceChildren();
      const core = section("Creature", true);
      edit(core, entry, "name", "Name", {required: true});
      edit(core, entry, "group", "Family", {required: true});
      edit(core, d, "type", "Type", {initial: meta.type === "Unknown" ? "" : meta.type});
      edit(core, d, "size", "Size", {initial: meta.size});
      edit(core, d, "alignment", "Alignment", {initial: meta.alignment});
      edit(core, d, "cr", "Challenge rating", {initial: meta.cr});
      const stats = section("Combat & abilities", true);
      for (const [key, title] of Object.entries({
        hp: "Hit points", ac: "Armor Class", block: "Block", speed: "Speed", proficiency_bonus: "Proficiency bonus", saving_throws: "Saving throws"
      })) edit(stats, d, key, title);
      const abilities = node("div", "entity-abilities"), scores = d.abilities || {};
      for (const key of RulesConfig.abilityCodes) {
        edit(abilities, scores, key, key.toUpperCase(), {update: () => { d.abilities = scores; }});
      }
      stats.append(abilities);
      const moves = section("Traits & actions", true);
      moves.append(componentPicker, addControls, rows);
      showComponents(entry);
      for (const [key, title] of Object.entries({
        properties: "Properties", multiattack: "Multiattack", legendary_action_rules: "Legendary action rules", additional_rules: "Additional rules"
      })) if (Object.hasOwn(d, key)) edit(moves, d, key, title, {rows: 3});
      const defenses = section("Defenses, senses & skills");
      for (const [key, title] of Object.entries({
        damage_resistances: "Damage resistances", damage_vulnerabilities: "Damage vulnerabilities",
        damage_immunities: "Damage immunities", condition_immunities: "Condition immunities",
        damage_reduction: "Damage reduction", senses: "Senses", skills: "Skills", languages: "Languages"
      })) {
        const alias = key.replace(/^damage_/, "");
        edit(defenses, d, !Object.hasOwn(d, key) && Object.hasOwn(d, alias) ? alias : key, title, {id: key});
      }
      const lore = section("Magic & lore");
      edit(lore, d, "casting_ability", "Casting ability");
      edit(lore, d, "spell_save_dc", "Spell save DC");
      edit(lore, d, "spell_attack", "Spell attack");
      edit(lore, d, "encounter_theme", "Theme");
      edit(lore, d, Object.hasOwn(d, "desc") && !d.description ? "desc" : "description", "Description", {rows: 4});
      edit(lore, d, "notes", "Notes", {rows: 3});
    }

    function showComponents(entry, selected) {
      rows.replaceChildren();
      for (const [key, title] of Object.entries(kinds)) {
        for (const item of entry.details[key] || []) {
          const row = node("details", "entity-component-row"), heading = node("summary"), body = node("div", "entity-fields");
          function label() { heading.textContent = title + " · " + (item.name || "Untitled"); }
          label();
          const name = edit(body, item, "name", "Component name", {id: "", required: true, update: label});
          edit(body, item, "block_dc", "Block DC", {id: ""});
          edit(body, item, "description", "Description", {id: "", required: true, rows: 4});
          const remove = button("Remove", () => {
            const list = entry.details[key];
            list.splice(list.indexOf(item), 1);
            if (!list.length) delete entry.details[key];
            showComponents(entry);
            refresh();
            add.focus();
          }, "entity-danger");
          body.append(remove);
          row.append(heading, body);
          rows.append(row);
          if (item === selected) {
            row.open = true;
            name.focus();
          }
        }
      }
    }
    function addComponent(key, value) {
      const item = clone(value);
      (draft.entry.details[key] ||= []).push(item);
      showComponents(draft.entry, item);
      refresh(key === "traits" ? "traits" : "actions");
    }
    const componentPicker = picker({
      id: "component", title: "Component", placeholder: "Move or creature", action: "Copy component", choices: components,
      choose: ({kind, row}) => addComponent(kind, row), describe: ({row}) => row.description
    });
    const addControls = node("div", "entity-tools");
    for (const [key, name] of Object.entries(kinds)) kind.append(option(key, name));
    kind.value = "actions";
    const add = button("Add component", () => addComponent(kind.value, {name: "", description: ""}));
    addControls.append(labeled("New component type", kind, "new-kind"), add);

    const open = button("Open", () => {
      if (!root.canLeave()) return;
      try {
        const row = library.list().find(row => row.id === saved.value);
        if (!row) throw new Error("This entity is no longer available.");
        display(row, "Opened " + row.name);
      } catch (error) { report(error); }
    });
    function refreshLibrary() {
      const list = library.list();
      const counts = new Map();
      for (const row of list) counts.set(row.name, (counts.get(row.name) || 0) + 1);
      saved.replaceChildren(...list.map(row => {
        const suffix = counts.get(row.name) > 1 ? " (" + row.id.slice(-6) + ")" : "";
        return option(row.id, row.name + suffix + " · " + row.entry.group);
      }));
      saved.value = draft.id || list[0]?.id || "";
      if (!list.length) saved.append(option("", "No saved entities"));
      saved.disabled = open.disabled = !list.length;
    }
    function display(next, notice = "", {initial = false, unsaved = false} = {}) {
      const block = statblock(next.entry);
      generation++;
      draft = next;
      dirty = unsaved;
      fields(next.entry);
      preview.replaceChildren(block);
      identity.textContent = next.baseName ? "Based on " + next.baseName : "Custom creature";
      save.textContent = next.id ? "Update entity" : "Save entity";
      copy.hidden = remove.hidden = !next.id;
      message(notice);
      try { refreshLibrary(); } catch (error) { report(error); }
      if (!initial) onSaved?.(next.id || "");
    }
    function persist(asCopy) {
      try {
        const {entry, baseId, baseName} = draft;
        const row = library.save(asCopy ? {entry, baseId, baseName} : draft);
        display(row, "Saved " + row.name);
      } catch (error) { report(error); }
    }
    const save = button("Save entity", () => persist(false), "entity-primary");
    save.id = "entity-save";
    const copy = button("Save as copy", () => persist(true));
    const remove = button("Delete", () => {
      if (!draft.id || !globalThis.confirm("Delete the saved entity “" + draft.name + "” and discard any edits?")) return;
      try {
        library.remove(draft.id, draft.revision);
        display(blank(), "Entity deleted.");
      } catch (error) { report(error); }
    }, "entity-danger");
    const start = button("New blank", () => { if (root.canLeave()) display(blank()); });
    const basePicker = picker({
      id: "base", title: "Base creature", placeholder: "Name, type or family", action: "Use as base", choices: creatures,
      choose: ({entry}) => { if (root.canLeave()) display(fromBase(entry)); }
    });

    file.id = "entity-import";
    file.type = "file";
    file.accept = ".json,application/json";
    file.hidden = true;
    file.addEventListener("change", async () => {
      const chosen = file.files[0];
      file.value = "";
      if (!chosen || !root.canLeave()) return;
      const request = ++generation;
      const current = () => request === generation && root.isConnected !== false;
      try {
        const text = await chosen.text();
        if (current()) display(library.parse(text), "Imported as a new draft. Save to keep it.", {unsaved: true});
      } catch (error) { if (current()) report(error); }
    });
    function download() {
      try {
        const text = library.serialize(draft);
        const link = node("a");
        link.href = URL.createObjectURL(new Blob([text], {type: "application/json"}));
        link.download = draft.entry.name.trim().replace(/[\\/:*?"<>|]/g, "-") + ".json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      } catch (error) { report(error); }
    }

    const libraryBar = node("div", "entity-tools"), shelf = node("div", "entity-shelf");
    libraryBar.append(labeled("Saved entities", saved, "saved"), open, start, button("Import JSON", () => file.click()), file);
    shelf.append(libraryBar, basePicker);
    const actions = node("div", "entity-actions");
    actions.append(save, copy, button("Export JSON", download), remove, status);
    const layout = node("div", "entity-layout"), card = node("div", "entity-card");
    const caption = node("div", "entity-caption");
    const jump = (title, target) => button(title, () => {
      target.focus({preventScroll: true});
      target.scrollIntoView({block: "start"});
    }, "entity-jump");
    editor.tabIndex = -1;
    caption.append(node("h2", "", "Live preview"), identity, jump("Edit", editor));
    card.append(caption, preview);
    layout.append(editor, card);
    actions.append(jump("Preview", preview));
    root.append(node("p", "entity-intro", "Save here, then place your creature from the GM’s Field guide → Saved entities. Use JSON to move it between browsers or sites."),
      shelf, actions, layout);
    const initial = initialEntry ? fromBase(initialEntry) : blank();
    try {
      const row = initialRowId && library.list().find(row => row.id === initialRowId);
      display(row || initial, initialRowId && !row ? "Saved entity not found in this browser." : "", {initial: true});
    } catch (error) {
      display(initial, "", {initial: true});
      report(error);
    }
    return root;
  }

  globalThis.EntityBuilder = Object.freeze({mount});
})();
