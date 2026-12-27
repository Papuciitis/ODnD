"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const reader = byId("reader");
  const trail = byId("trail");
  const search = byId("search");
  const picker = byId("section-picker");
  const portable = globalThis.DND_CATALOG;
  const catalog = globalThis.DndCatalog || {
    ready: Promise.resolve(portable || []),
    loadSection: key => Promise.resolve((portable || []).find(section => section.key === key)),
    loadAll: () => Promise.resolve(portable || [])
  };
  const sections = [];
  const sectionByKey = new Map();
  const loadedSections = new Set();
  const sectionRequests = new Map();
  const resultPageSizes = ["24", "50", "100", "all"];
  const order = globalThis.EntryOrder;
  const itemViews = globalThis.ItemViews;
  const magicCategories = globalThis.MagicCategories;
  const browseViews = globalThis.BrowseViews;
  const monsterViews = globalThis.MonsterViews;
  const geomancyReview = globalThis.GeomancyReview;
  const collate = new Intl.Collator("en", {numeric: true, sensitivity: "base"});
  const rarityOrder=["common","uncommon","rare","very rare","legendary","artifact"];
  const compareRarity=(a,b)=>{
    const rank=value=>{const index=rarityOrder.indexOf(String(value).toLowerCase());return index<0?99:index;};
    return rank(a)-rank(b)||collate.compare(a,b);
  };
  const families = [
    ["Characters", ["classes", "races", "backgrounds", "feats"]],
    ["Magic & equipment", ["spells", "geomancy-review", "items", "magic-items", "weapon-rules"]],
    ["At the table", ["rules", "conditions", "monsters", "design-notes", "ability-archive"]]
  ];
  let initialized = false;
  let initializing;
  const dirtyForms = new Set();
  document.addEventListener("input", event => {
    for (const form of dirtyForms) if (!form.isConnected) dirtyForms.delete(form);
    const form = event.target.closest("form");
    if (form && form.id !== "search-form" && form.getAttribute("role") !== "search" && !form.matches(".filters")) dirtyForms.add(form);
  });
  function reloadRules(message) {
    if ([...dirtyForms].some(form => form.isConnected && (!form.closest("details") || form.closest("details").open))) {
      if (message) message.textContent = "Save your editor changes or close the editor before reloading the rules.";
      return;
    }
    location.reload();
  }
  catalog.onUpdate?.(() => {
    const host = byId("rules-update");
    if (!host) return;
    const message = el("p", "", "New rules are available. Reload when you are ready to use them.");
    const reload = el("button", "button-link", "Reload latest rules");
    reload.type = "button";
    reload.addEventListener("click", () => reloadRules(message));
    host.replaceChildren(message, reload);
    host.hidden = false;
  });

  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = String(content);
    return node;
  }
  if (globalThis.ReviewFeedback && byId("dev-feedback")) {
    byId("dev-feedback").append(globalThis.ReviewFeedback.devToolbar({el}));
  }
  const cap = text => String(text).charAt(0).toUpperCase() + String(text).slice(1);
  const countText = n => n.toLocaleString("en") + (n === 1 ? " entry" : " entries");
  const plain = value => value === null || typeof value !== "object";
  const fragment = () => document.createDocumentFragment();
  const fieldLabels = {
    desc: "Description", lvl: "Level", minitrait_list: "Trait options", attribute_bonuses: "Ability bonuses",
    casting: "Casting time", higher_levels: "At higher levels"
  };
  function label(key) {
    return Object.hasOwn(fieldLabels, key) ? fieldLabels[key] : cap(String(key).replace(/_/g, " ").replace(/^lvl\s+/i, "Level "));
  }
  function link(text, params, className) {
    const a = el("a", className, text);
    a.href = href(params);
    if (params.section && (params.entry || params.entryId)) inNewTab(a);
    return a;
  }
  function inNewTab(anchor) {
    anchor.target = "_blank";
    anchor.rel = "noopener";
    return anchor;
  }
  function href(params = {}) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== "" && value != null) query.set(key, value);
    }
    return "#" + query.toString();
  }
  const entryRoute = (section, entry) => ({section: section.key, entry: entry.name, group: entry.group,...(entry.entryId?{entryId:entry.entryId}:{})});
  const hasReviewBuilder = entry => geomancyReview?.isReview(entry)
    && entry.details?.review_builder?.kind === "monster-infusions" && Boolean(entry.details.review_builder.entry);
  const norm = value => String(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’‘]/g, "'").trim();
  function entryLevel(entry) {
    const value = order.level(entry);
    return value == null ? "" : String(value);
  }
  const levelLabel = value => "Level " + value;
  let all = [];
  const dataBySection = new Map();
  const previewSourceRoutes = new Map();
  const previewSourceKey = (section, entry) => (section.key === "monsters" ? globalThis.MonsterEditor : globalThis.MagicItems)?.id(entry) ?? globalThis.RuleIdentity.entryId(section.key, entry);
  const stableEntryRoute = (section, entry) => ({...entryRoute(section, entry), entryId:globalThis.RuleIdentity.entryId(section.key, entry)});
  function browseGroup(section, name) {
    return section.key === "classes" ? name.replace(/ archetype$/i, " archetypes") : name;
  }
  const groupsBySection = new Map();
  function indexSection(section) {
    // Only editable collections need an original route lookup: local names and additions are private.
    if (["monsters", "magic-items"].includes(section.key) && !previewSourceRoutes.has(section.key)) {
      previewSourceRoutes.set(section.key, new Map(section.entries.map(entry => [previewSourceKey(section, entry), stableEntryRoute(section, entry)])));
    }
    globalThis.MagicItems?.apply(section);
    globalThis.MonsterEditor?.apply(section);
    if (section.key === "monsters") section.count = section.entries.length;
    dataBySection.set(section.key, section.entries.map(entry => {
      const name = norm(entry.name);
      const lead = norm([entry.name, section.key === "monsters" && monsterViews ? [monsterViews.family(entry), monsterViews.theme(entry)].join(" ") : entry.group, section.title,
        section.key === "magic-items" ? magicCategories?.searchTerms(entry) || "" : ""].join(" "));
      const searchable = section.key === "magic-items" && globalThis.MagicItems ? globalThis.MagicItems.searchable(entry)
        : section.key === "monsters" && globalThis.MonsterEditor ? globalThis.MonsterEditor.searchable(entry) : entry.details;
      const body = norm(JSON.stringify(searchable) ?? "").replace(/\\n/g, " ");
      const upgradeNames=norm(globalThis.RulePresentation?.spellUpgradeTerms(entry) || "");
      return {section, entry, name, lead, text: [lead,body,upgradeNames].join(" ")};
    }));
    all = sections.flatMap(section => dataBySection.get(section.key) || []);
    const groups = new Map();
    for (const entry of section.entries) {
      const group = browseGroup(section, entry.group);
      groups.set(group, (groups.get(group) || 0) + 1);
    }
    groupsBySection.set(section.key, [...groups].sort(([a], [b]) => section.key==="magic-items"?compareRarity(a,b):order.compareGroups(section, a, b)));
  }
  function initialize() {
    if (initialized) return Promise.resolve();
    if (initializing) return initializing;
    initializing = Promise.resolve(catalog.ready).then(manifest => {
      sections.push(...manifest);
      for (const section of sections) {
        sectionByKey.set(section.key, section);
        if (!globalThis.DndCatalog || catalog.isLoaded?.(section.key) || section.entries.length || section.count === 0) {
          loadedSections.add(section.key);
          indexSection(section);
        }
      }
      const assigned = new Set(families.flatMap(([, keys]) => keys));
      const other = sections.filter(section => !assigned.has(section.key));
      if (other.length) families.push(["More sections", other.map(section => section.key)]);
      for (const [family, keys] of families) {
        const group = el("optgroup");
        group.label = family;
        for (const key of keys) {
          const section = sectionByKey.get(key);
          if (section) group.append(new Option(section.title, section.key));
        }
        if (group.childElementCount) picker.append(group);
      }
      initialized = true;
    }).catch(error => { initializing = null; throw error; });
    return initializing;
  }
  function loadSection(key) {
    if (loadedSections.has(key)) return Promise.resolve(sectionByKey.get(key));
    if (sectionRequests.has(key)) return sectionRequests.get(key);
    const request = Promise.resolve().then(() => catalog.loadSection(key)).then(section => {
      loadedSections.add(key);
      indexSection(section);
      return section;
    }).finally(() => sectionRequests.delete(key));
    sectionRequests.set(key, request);
    return request;
  }
  function matching(items, query, sort = "relevance") {
    const q = norm(query);
    const words = q.split(/\s+/).filter(Boolean);
    const rank = row => row.name === q ? 0 : row.name.startsWith(q) ? 1 : row.name.includes(q) ? 2 :
      words.every(w => row.lead.includes(w)) ? 3 : 4;
    const rows = items.filter(row => words.every(w => row.text.includes(w)));
    const compare = order.comparator(sort === "relevance" ? "name" : sort);
    return rows.sort((a, b) =>
      (q && sort === "relevance" ? rank(a) - rank(b) : 0) || compare(a.entry, b.entry) ||
      collate.compare(a.entry.group, b.entry.group) || collate.compare(a.section.title, b.section.title));
  }
  function orderKind(section, group = "") {
    if (section?.key === "geomancy-review") return "geomancy-review";
    if (["spells", "monsters"].includes(section?.key)) return section.key;
    if (section?.key === "classes" && / archetypes$/i.test(group) && section.entries.some(entry =>
      browseGroup(section, entry.group) === group && order.level(entry) != null)) return "classes";
    return "";
  }
  function sortOptions(kind, query) {
    const options = query ? [["relevance", "Relevance"]] : [];
    if (kind === "spells") options.push(["magic-asc", "Class of magic, level, name"]);
    if (kind === "monsters") options.push(["challenge-asc", "Challenge: low to high"], ["challenge-desc", "Challenge: high to low"]);
    else if (kind && kind !== "ability-review") {
      const label = kind === "geomancy-review" ? "Source level" : "Level";
      options.push(["level-asc", label + ": low to high"], ["level-desc", label + ": high to low"]);
    }
    options.push(["name", "Name: A–Z"]);
    return options;
  }
  function selectedSort(params, kind, query) {
    const options = sortOptions(kind, query);
    return options.some(([value]) => value === params.sort) ? params.sort : options[0][0];
  }
  function sortControl(params, kind, query) {
    const [field, select] = labelledSelect("Sort", "entry-sort");
    for (const [value, text] of sortOptions(kind, query)) select.append(new Option(text, value));
    select.value = selectedSort(params, kind, query);
    select.addEventListener("change", () => openFilters({...params, sort: select.value, page: ""}));
    return field;
  }
  function heading(name) {
    const h = el("h1", "", name);
    h.id = "entry-title";
    document.title = name + " · ODnD";
    return h;
  }
  function geomancyNotice(section) {
    const note = el("aside", "geomancy-review-note");
    note.setAttribute("aria-label", "Pending reviews");
    note.append(el("strong", "", "Pending reviews"));
    note.append(el("p", "", "Spell drafts, ability proposals, unresolved decisions and source gaps that still need V.'s attention. Read the full source descriptions, author notes, proposed future use and findings together. Proposals await approval before joining the current rules and character sheet."));
    note.append(link("Current spell rules", {section: "spells"}, "text-link"));
    note.append(el("p", "", "Hex spell drafts preserve the retired system's source rules for comparison. Remaining ★ hex-dependent abilities are also included here. Use the group or status filters to focus the review; stars on current entries link to their unresolved questions."));
    if (section?.spreadsheet_review) {
      note.append(el("p", "", "Spreadsheet overlaps include both complete versions for comparison. The coverage list accounts for every spell in the supplied workbook."));
      note.append(geomancyReview.coverage(section.spreadsheet_review, {el, link}));
    }
    if (globalThis.ReviewFeedback && section) note.append(globalThis.ReviewFeedback.toolbar(section.entries, {el}));
    return note;
  }
  function crumbs(parts) {
    trail.replaceChildren();
    trail.hidden = !parts.length;
    if (!parts.length) return;
    const list = el("ol");
    for (const [name, params] of [["Compendium", {}], ...parts]) {
      const item = el("li");
      const child = params ? link(name, params) : el("span", "", name);
      if (!params) child.setAttribute("aria-current", "page");
      item.append(child);
      list.append(item);
    }
    trail.append(list);
  }
  function panelLink(name, n, params) {
    const a = link("", params, "panel-link");
    a.append(el("span", "panel-name", name), el("span", "panel-count", countText(n)));
    return a;
  }
  function home() {
    reader.classList.add("reference-index", "compendium-home");
    crumbs([]);
    const header = el("header", "index-heading");
    const identity = el("div", "home-heading-copy");
    identity.append(heading("Rules compendium"));
    const form = el("form", "home-search");
    form.setAttribute("role", "search");
    form.setAttribute("aria-label", "Search rules from the home page");
    const label = el("label", "sr-only", "Search all rules");
    label.setAttribute("for", "home-search");
    const input = el("input");
    input.id = "home-search";
    input.type = "search";
    input.placeholder = "Search all rules…";
    input.autocomplete = "off";
    const submit = el("button", "button-link button-primary", "Search");
    submit.type = "submit";
    form.append(label, input, submit);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const query = input.value.trim();
      if (query) openFilters({q:query});
      else input.focus();
    });
    header.append(identity, form);
    const grid = el("div", "shelves");
    for (const [family, keys] of families) {
      const members = keys.map(k => sectionByKey.get(k)).filter(Boolean);
      if (!members.length) continue;
      const shelf = el("section", "shelf");
      shelf.setAttribute("data-family", family);
      const title = el("header", "shelf-heading");
      const icon = el("span", "family-emblem");
      icon.setAttribute("aria-hidden", "true");
      title.append(icon, el("h2", "", family));
      shelf.append(title);
      for (const s of members) {
        const count = s.count ?? s.entries.length;
        const anchor = panelLink(s.title, count, {section:s.key});
        const countLabel = anchor.querySelector(".panel-count");
        countLabel.textContent = count.toLocaleString("en");
        countLabel.setAttribute("aria-label", countText(count));
        shelf.append(anchor);
      }
      if (globalThis.EntityBuilder && keys.includes("monsters") && sectionByKey.has("monsters")) {
        shelf.append(link("Entity Builder", entityRoute, "panel-link entity-shelf-link"));
      }
      grid.append(shelf);
    }
    reader.append(header, grid);
  }
  function labelledSelect(text, id) {
    const wrapper = el("label", "select-field");
    wrapper.append(el("span", "", text));
    const select = el("select");
    select.id = id;
    wrapper.append(select);
    return [wrapper, select];
  }
  function resultList(rows, params) {
    const wrap = el("div", "result-set");
    const limit = resultPageSizes.includes(params.limit) ? params.limit : "24";
    const perPage = limit === "all" ? Math.max(1, rows.length) : Number(limit);
    const nPages = Math.max(1, Math.ceil(rows.length / perPage));
    const page = Math.max(1, Math.min(nPages, parseInt(params.page, 10) || 1));
    const first = (page - 1) * perPage;
    const count = rows.length > perPage
      ? (first + 1).toLocaleString("en") + "–" + Math.min(first + perPage, rows.length).toLocaleString("en") + " of " + countText(rows.length)
      : countText(rows.length);
    byId("announcement").textContent = count;
    const toolbar = el("div", "result-toolbar");
    const [field, select] = labelledSelect("Results per page", "result-page-size");
    field.classList.add("result-size");
    for (const value of resultPageSizes) select.append(new Option(value === "all" ? "All" : value, value));
    select.value = limit;
    select.addEventListener("change", () => openFilters({...params, limit: select.value, page: ""}));
    toolbar.append(el("p", "result-count", count), field);
    wrap.append(toolbar);
    if (!rows.length) {
      wrap.append(el("h2", "empty-title", "No matching entries"));
      const reset = params.q ? {} : {section: params.section};
      wrap.append(link("Clear filters", reset, "text-link"));
      return wrap;
    }
    const list = el("ul", "results");
    for (const {section, entry} of rows.slice(first, first + perPage)) {
      const li = el("li");
      const a = link("", entryRoute(section, entry), "result");
      a.append(el("span", "result-name", cap(entry.name) + (entry.hex_review_links?.length ? " ★" : "")));
      const displayGroup = section.key === "monsters" && monsterViews ? monsterViews.family(entry) : entry.group;
      const info = [!params.section ? section.title : "", (section.key === "monsters" ? params.family : params.group) === displayGroup ? "" : displayGroup];
      if (section.key === "magic-items") {
        const rarity = String(entry.details?.rarity || entry.group || "");
        if (rarity) {
          const badge = el("span", "rarity-badge rarity-" + norm(rarity).replace(/\s+/g,"-"), cap(rarity));
          a.append(badge);
          if (info.at(-1) === entry.group) info.pop();
        }
        const category = magicCategories?.categories.find(item => item.key === magicCategories.category(entry));
        if (category && params.category !== category.key) info.push(category.title);
        const itemType = entry.details?.base_item || entry.details?.type;
        if (itemType && !["weapon", "wondrous item", "armor"].includes(norm(itemType))) info.push(itemType);
      }
      const level = section.key === "monsters" || geomancyReview?.isAbility(entry) ? "" : entryLevel(entry);
      if (level && !info.some(s => /cantrip/i.test(s) && level === "0")) info.push(levelLabel(level));
      if (section.key === "ability-archive") info.push(...entry.details.types);
      if (section.key === "monsters" && order.challenge(entry) != null) info.push("CR " + entry.details.cr);
      if (section.key === "geomancy-review" && geomancyReview?.isReview(entry)) {
        a.append(geomancyReview.badge(entry, el));
        const draft = geomancyReview.conversion(entry);
        if (draft) info.push((draft.name !== entry.name ? draft.name + " · " : "") + geomancyReview.draftLabel(entry));
        if (geomancyReview.isAbility(entry)) info.push(geomancyReview.abilityLabel(entry));
      }
      a.append(el("span", "result-meta", info.filter(Boolean).map(cap).join(" · ")));
      li.append(a);
      list.append(li);
    }
    wrap.append(list);
    if (nPages > 1) {
      const nav = el("nav", "pagination");
      nav.setAttribute("aria-label", "Result pages");
      if (page > 1) nav.append(link("Previous", {...params, page: page - 1}, "button-link"));
      nav.append(el("span", "", "Page " + page + " of " + nPages));
      if (page < nPages) nav.append(link("Next", {...params, page: page + 1}, "button-link"));
      wrap.append(nav);
    }
    return wrap;
  }
  function openFilters(params, replace = false) {
    const next = href(params);
    if (location.hash === next) return;
    if (replace) {
      history.replaceState(null, "", next);
      draw();
    } else {
      location.hash = next;
    }
  }
  const isGlobalSearch = params => Object.hasOwn(params, "q") || (!params.section && params.view === "search");
  function reviewFilters(section, params) {
    const kind = geomancyReview.selectedKind(params);
    const origin = kind === "questions" ? params.origin || "" : "";
    const entries = section.entries.filter(entry => geomancyReview.matches(entry, {kind, origin}));
    return {...params, kind, origin, review: geomancyReview.selectedStatus(entries, params),
      ...(["abilities", "questions"].includes(kind) ? {level: "", proposed: ""} : {})};
  }
  function directory(section, params) {
    const metadata = new Map();
    const monsterMetadata = entry => {
      if (!metadata.has(entry)) metadata.set(entry, monsterViews.metadata(entry));
      return metadata.get(entry);
    };
    if (section.key === "monsters") reader.className = "monster-manual";
    if (section.key === "classes") reader.classList.add("reference-index", "class-index");
    else if (["items", "magic-items"].includes(section.key)) reader.classList.add("reference-index", "item-index");
    else if (section.key === "spells") reader.classList.add("reference-index", "spell-index");
    else if (["races", "feats", "backgrounds", "rules", "conditions", "weapon-rules", "design-notes", "ability-archive", "geomancy-review"].includes(section.key)) reader.classList.add("reference-index", section.key + "-index");
    const archive = section.key === "ability-archive";
    const review = section.key === "geomancy-review";
    if (review && geomancyReview) {
      params = reviewFilters(section, params);
    }
    const reviewEntries = review && geomancyReview ? section.entries.filter(entry =>
      geomancyReview.matches(entry, {kind: params.kind, origin: params.origin})) : [];
    const base = {section: section.key, limit: params.limit};
    const categoryViews = section.key === "items" ? itemViews : section.key === "magic-items" ? magicCategories : null;
    const category = categoryViews?.categories.find(item => item.key === params.category);
    const itemGroups = section.key === "items" && category ? new Set(section.entries.filter(entry => itemViews.category(entry) === category.key).map(entry => entry.group)) : null;
    const reviewGroups = review && geomancyReview ? new Set(reviewEntries.map(entry => entry.group)) : null;
    const groups = groupsBySection.get(section.key).filter(([name]) => (!itemGroups || itemGroups.has(name))
      && (!reviewGroups || reviewGroups.has(name)));
    const group = browseGroup(section, params.group || "");
    const magicClass = section.key === "spells" ? order.magicClass(group) : "";
    const level = params.level || "";
    const filter = params.filter || "";
    const kind = review && params.kind === "abilities" ? "ability-review" : orderKind(section, group);
    const sort = selectedSort(params, kind, filter);
    const grouped = groups.filter(([name]) => name);
    const reviewCounts = review && geomancyReview ? geomancyReview.counts(reviewEntries).filter(({count}) => count) : [];
    const compareEntries = archive || ["races", "feats", "backgrounds", "geomancy-review"].includes(section.key);
    const listView = compareEntries && (params.view === "list" || (archive || ["races", "geomancy-review"].includes(section.key)) && params.view !== "pages");
    const monsterNewest = section.key === "monsters" && params.newest === "1";
    const monsterList = section.key === "monsters" && monsterViews && (monsterNewest || params.view !== "pages");
    const monsterHome = monsterList && monsterViews.isFamilyOverview(params);
    const monsterTheme = section.key === "monsters" ? params.theme || "" : "";
    const monsterFamily = section.key === "monsters" ? params.family || "" : "";
    const itemHome = section.key === "items" && !category && !group && !filter && !params.browse;
    const magicHome = section.key === "magic-items" && magicCategories && !category && !group && !filter && !params.browse && !params.rarity && !params.type;
    const weaponTree = section.key === "items" && category?.key === "weapons" && !group && params.view !== "pages";
    const baseClassView = section.key === "classes" && !group && !level && !filter && !params.browse;
    const groupedView = !compareEntries && !["classes", "spells", "monsters", "items", "magic-items"].includes(section.key) && grouped.length > 1 && !group && !level && !filter && !params.browse && !params.rarity && !params.type;
    const groupTitle = magicClass || cap(group);
    const parts = [[section.title, group || category || monsterFamily || monsterTheme ? base : null]];
    if (category) parts.push([category.title, group ? {...base, category: category.key} : null]);
    if (group) parts.push([groupTitle, null]);
    if (monsterFamily) parts.push([monsterFamily, null]);
    if (monsterTheme) parts.push([monsterTheme, null]);
    crumbs(parts);
    const head = el("header", "index-heading");
    head.append(heading(monsterFamily || monsterTheme || (group ? groupTitle : category?.title || section.title)));
    if (baseClassView) {
      head.append(el("p", "index-intro", "Choose a class to read its features and archetypes."));
      head.append(link("Browse all class entries", {...base, browse: "all"}, "text-link"));
    }
    reader.append(head);
    if (archive) {
      head.append(el("p", "index-intro", "Explore retired rules and ideas for new abilities. Creature stats are examples only."));
      if (params.type || group || filter) head.append(link("Clear all filters", base, "text-link"));
    }
    if (review) {
      if (sectionByKey.has("ability-archive")) head.append(link("Browse the ability archive", {section:"ability-archive"}, "text-link"));
      reader.append(geomancyNotice(section));
      if (geomancyReview && section.entries.some(entry => geomancyReview.isReview(entry))) {
        const choices = el("nav", "geomancy-review-statuses");
        choices.setAttribute("aria-label", "Pending review status");
        const counts = [{key: "all", label: "All pending reviews", count: reviewEntries.length}, ...reviewCounts];
        for (const {key, label, count} of counts) {
          const choice = link(label + " (" + count + ")", {...params, review: key,
            proposed: ["all", "draft"].includes(key) ? params.proposed : "", page: ""}, "geomancy-status-link");
          if (params.review === key) choice.setAttribute("aria-current", "true");
          choices.append(choice);
        }
        reader.append(choices);
      }
    }
    if (section.key === "spells") {
      const extraGroups = grouped.filter(([name]) => !order.magicClass(name));
      if (extraGroups.length) {
        const extra = el("nav", "related spell-reference-links");
        extra.setAttribute("aria-label", "Hexes and magic references");
        for (const [name] of extraGroups) extra.append(link(cap(name), {...base, group: name}, "related-link"));
        head.append(extra);
      }
      head.append(link("Pending reviews", {section: "geomancy-review"}, "text-link"));
    }
    if (section.key === "magic-items" && globalThis.MagicItems) {
      head.append(el("p", "index-intro", "Treasured finds and curious creations for your adventures."));
      const tools = globalThis.MagicItems.toolbar(section, () => {indexSection(section);draw();});
      tools.querySelector(".magic-tools-content")?.append(link("Using converted magic items",{section:"rules",group:"Magic items",entry:"Using converted magic items"},"text-link"));
      reader.append(tools);
    }
    if (section.key === "monsters" && globalThis.MonsterEditor) {
      head.append(el("p", "index-intro", "Creatures, rivals, and unexpected encounters for your table."));
      const tools = globalThis.MonsterEditor.toolbar(section, updated => {
        indexSection(section);
        if (updated) openFilters(entryRoute(section, updated)); else draw();
      });
      tools.querySelector(".utility-menu-content")?.append(link("Monster conversion and editing", {section:"rules", group:"Monsters", entry:"Using converted monsters"}, "text-link"));
      reader.append(tools);
    }
    if (section.key === "monsters") {
      const references = el("nav", "related monster-reference-links");
      references.setAttribute("aria-label", "Monster manual references");
      if (globalThis.EntityBuilder) references.append(link("Entity Builder", entityRoute, "text-link"));
      references.append(link("Many Dudes — Dwarf builder", {section:"rules",entry:"Many Dudes — Dwarf builder"}, "text-link"));
      if (monsterViews && !monsterHome) references.append(link("Browse themes & settings", base, "text-link"));
      references.append(link("Pending reviews", {section:"geomancy-review"}, "text-link"));
      head.append(references);
    }
    let creatureTypes;
    if (section.key === "monsters" && monsterViews) {
      const types = el("nav", "monster-type-nav");
      types.setAttribute("aria-label", "Creature types");
      const available = new Set(section.entries.flatMap(entry => monsterMetadata(entry).types));
      for (const [value, title] of [["", "All monsters"], ...[...new Set([...monsterViews.types, "object", "unknown"])].filter(type => available.has(type)).map(type => [type, monsterViews.titles[type] || cap(type)])]) {
        const control = link("", {...params, type:value, page:"", browse:"all"}, "monster-type-chip");
        control.append(el("span", "", title));
        if ((params.type || "") === value) control.setAttribute("aria-current", "true");
        types.append(control);
      }
      creatureTypes = el("details", "creature-type-picker");
      const selectedType = monsterViews.titles[params.type] || (params.type ? cap(params.type) : "All creatures");
      creatureTypes.append(el("summary", "", "Creature type: " + selectedType), types);
    }
    const form = el("form", "filters");
    const monsterFilters = section.key === "monsters";
    if (monsterFilters) form.classList.add("monster-filters");
    const advanced = monsterFilters ? el("details", "advanced-filters") : null;
    const secondary = monsterFilters ? el("div", "advanced-filter-fields") : form;
    if (advanced) {
      advanced.append(el("summary", "", "More filters"), secondary);
      advanced.open = Boolean(monsterTheme || group || params.view === "pages" || params.sort && params.sort !== "challenge-asc");
    }
    form.setAttribute("role", "search");
    form.setAttribute("aria-label", "Filter " + section.title);
    const box = el("label", "local-search");
    box.append(el("span", "", "Find in " + section.title.toLowerCase()));
    const input = el("input");
    input.type = "search";
    input.id = "section-search";
    input.placeholder = "Name or rule text";
    input.value = filter;
    box.append(input);
    form.append(box);
    function setFilter(value, typed) {
      openFilters({...params, filter: value, page: "", browse: value ? "all" : params.browse}, typed);
    }
    let composing = false;
    input.addEventListener("compositionstart", () => { composing = true; });
    input.addEventListener("compositionend", () => { composing = false; setFilter(input.value, true); });
    input.addEventListener("input", event => { if (!composing && !event.isComposing) setFilter(input.value, true); });
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (!composing) setFilter(input.value, true);
    });
    if (section.key === "items" && itemViews) {
      const [field, select] = labelledSelect("Category", "item-category");
      select.append(new Option("All categories", ""));
      for (const item of itemViews.categories) select.append(new Option(item.title, item.key));
      select.value = category?.key || "";
      select.addEventListener("change", () => openFilters({...params, category: select.value, group: "", view: "", page: "", browse: ""}));
      secondary.append(field);
    }
    if (compareEntries || section.key === "monsters" || category?.key === "weapons" && !group) {
      const [field, select] = labelledSelect("Display", "entry-view");
      const options = section.key === "monsters" ? [["families", "Creature families"], ["list", "Expandable list"], ["pages", "Pages"]] : compareEntries ? [["pages", "Pages"], ["list", archive ? "List" : "Expandable list"]] : [["tree", "Weapon groups"], ["pages", "Pages"]];
      for (const [value, text] of options) select.append(new Option(text, value));
      select.value = section.key === "monsters" ? monsterHome ? "families" : monsterList ? "list" : "pages" : compareEntries ? listView ? "list" : "pages" : weaponTree ? "tree" : "pages";
      select.addEventListener("change", () => openFilters(section.key === "monsters" && select.value === "families" ? base : {...params, ...(section.key === "monsters" ? {newest:""} : {}), view: select.value, page: "", browse: "all"}));
      secondary.append(field);
    }
    if (section.key === "spells") {
      const [field, select] = labelledSelect("Class of magic", "group");
      select.append(new Option("All classes of magic", ""));
      for (const name of order.magicClasses) select.append(new Option(name, name));
      select.value = magicClass;
      select.addEventListener("change", () => openFilters({...params, group: select.value, browse: "all", page: ""}));
      secondary.append(field);
    } else if (grouped.length > 1 && !baseClassView && !["magic-items", "monsters"].includes(section.key) && !itemHome) {
      const [field, select] = labelledSelect(archive ? "Ability group" : "Group", "group");
      select.append(new Option("All groups", ""));
      for (const [title] of grouped) select.append(new Option(cap(title), title));
      select.value = group;
      select.addEventListener("change", () => openFilters({...params, group: select.value, browse: "all", page: ""}));
      secondary.append(field);
    }
    if (archive) {
      const [field, select] = labelledSelect("Ability type", "ability-type");
      select.append(new Option("All types", ""));
      const types = new Set(section.entries.flatMap(entry => entry.details.types));
      for (const type of [...types].sort(collate.compare)) select.append(new Option(type, type));
      select.value = params.type || "";
      select.addEventListener("change", () => openFilters({...params, type: select.value, page: ""}));
      form.append(field);
    }
    if (section.key === "spells" || review && !["abilities", "questions"].includes(params.kind)) {
      const levelEntries = review && geomancyReview ? section.entries.filter(entry => !geomancyReview.isAbility(entry)) : section.entries;
      const levels = [...new Set(levelEntries.map(entryLevel).filter(Boolean))].sort(collate.compare);
      if (levels.length) {
        const [field, select] = labelledSelect(review ? "Source level" : "Spell level", "spell-level");
        select.append(new Option("All levels", ""));
        for (const l of levels) select.append(new Option(review && l === "0" ? "Cantrips" : levelLabel(l), l));
        select.value = level;
        select.addEventListener("change", () => openFilters({...params, level: select.value, browse: "all", page: ""}));
        form.append(field);
      }
    }
    if (review && geomancyReview && section.entries.some(entry => geomancyReview.isReview(entry))) {
      const [kindField, kindSelect] = labelledSelect("Review kind", "review-kind");
      for (const [value, text] of [["all", "All reviews"], ["spells", "Spell drafts"], ["abilities", "Ability reviews"], ["questions", "Rule questions"]]) {
        kindSelect.append(new Option(text, value));
      }
      kindSelect.value = params.kind;
      kindSelect.addEventListener("change", () => openFilters({...params, kind: kindSelect.value,
        group: "", level: "", proposed: "", origin: "", sort: "", page: ""}));
      form.append(kindField);
      if (params.kind === "questions") {
        const [originField, originSelect] = labelledSelect("Rule being reviewed", "review-origin");
        originSelect.append(new Option("All reviewed rules", ""));
        const origins = geomancyReview.origins(section.entries);
        for (const source of origins) originSelect.append(new Option(source.label, source.id));
        if (params.origin && !origins.some(source => source.id === params.origin)) {
          originSelect.append(new Option("Selected rule (no pending questions)", params.origin));
        }
        originSelect.value = params.origin || "";
        originSelect.addEventListener("change", () => openFilters({...params, origin: originSelect.value, group: "", page: ""}));
        form.append(originField);
      }
      const [statusField, statusSelect] = labelledSelect("Review status", "review-status");
      statusSelect.append(new Option("All pending reviews", "all"));
      for (const {key, label} of reviewCounts) statusSelect.append(new Option(label, key));
      statusSelect.value = params.review;
      statusSelect.addEventListener("change", () => openFilters({...params, review: statusSelect.value,
        proposed: ["all", "draft"].includes(statusSelect.value) ? params.proposed : "", page: ""}));
      form.append(statusField);
      if (!["abilities", "questions"].includes(params.kind)) {
        const [classField, classSelect] = labelledSelect("Proposed class of magic", "review-magic-class");
        classSelect.append(new Option("All proposed classes", ""));
        for (const name of geomancyReview.classes) classSelect.append(new Option(name, name));
        classSelect.value = params.proposed || "";
        classSelect.addEventListener("change", () => openFilters({...params, proposed: classSelect.value,
          review: classSelect.value && !["all", "draft"].includes(params.review) ? "all" : params.review, page: ""}));
        form.append(classField);
      }
    }
    if (section.key === "magic-items") {
      if (magicCategories) {
        const [field, select] = labelledSelect("Category", "magic-category");
        select.append(new Option("All categories", ""));
        for (const item of magicCategories.categories) select.append(new Option(item.title, item.key));
        select.value = category?.key || "";
        select.addEventListener("change", () => openFilters({...params, category: select.value, page: "", browse: "all"}));
        form.append(field);
      }
      for (const [key, title] of [["rarity", "Rarity"], ["type", "Item type"]]) {
        const values = [...new Set(section.entries.map(entry => String(entry.details?.[key] || "")).filter(Boolean))].sort(key==="rarity"?compareRarity:collate.compare);
        if (!values.length) continue;
        const [field, select] = labelledSelect(title, "magic-" + key);
        select.append(new Option("All " + (key === "rarity" ? "rarities" : "types"), ""));
        values.forEach(value => select.append(new Option(cap(value), value)));
        select.value = params[key] || (key==="rarity"?group:"");
        select.addEventListener("change", () => openFilters({...params,[key]:select.value,...(key==="rarity"?{group:""}:{}),page:"",browse:"all"}));
        form.append(field);
      }
    }
    if (kind) secondary.append(sortControl(params, kind, filter));
    if (section.key === "monsters" && monsterViews) {
      const [familyField, familySelect] = labelledSelect("Creature family", "monster-family");
      familyField.classList.add("monster-family-filter");
      familySelect.append(new Option("All creature families", ""));
      for (const family of monsterViews.familiesFor(section.entries)) familySelect.append(new Option(family.title + " (" + family.count + ")", family.title));
      familySelect.value = monsterFamily;
      familySelect.addEventListener("change", () => openFilters({...params, family:familySelect.value, group:"", page:"", view:params.view === "pages" ? "pages" : "list", browse:"all"}));
      form.append(familyField);
      const [themeField, themeSelect] = labelledSelect("Theme / setting", "monster-theme");
      themeField.classList.add("monster-theme-filter");
      themeSelect.append(new Option("All themes & settings", ""));
      for (const theme of monsterViews.themesFor(section.entries)) themeSelect.append(new Option(theme.title + " (" + theme.count + ")", theme.title));
      themeSelect.value = monsterTheme;
      themeSelect.addEventListener("change", () => openFilters({...params, theme:themeSelect.value, group:"", page:"", view:params.view === "pages" ? "pages" : "list", browse:"all"}));
      secondary.append(themeField);
      const [crField, crSelect] = labelledSelect("Challenge rating", "monster-cr");
      crSelect.append(new Option("All CRs", ""));
      const values = new Map();
      for (const entry of section.entries) { const meta = monsterMetadata(entry); if (meta.challenge !== null && !values.has(meta.challenge)) values.set(meta.challenge, meta.cr); }
      for (const [, cr] of [...values].sort(([a],[b])=>a-b)) crSelect.append(new Option("CR " + cr, cr));
      for (const [value, title] of [["0-1","CR 0–1"],["2-5","CR 2–5"],["6-10","CR 6–10"],["11-16","CR 11–16"],["17+","CR 17+"],["unknown","Unrated / unknown"]]) crSelect.append(new Option(title, value));
      crSelect.value = params.cr || "";
      crSelect.addEventListener("change", () => openFilters({...params, cr:crSelect.value, page:"", browse:"all"}));
      form.append(crField);
      const newestLabel = el("label", "monster-newest-toggle"), newest = el("input");
      newest.type = "checkbox"; newest.id = "monster-newest"; newest.checked = monsterNewest;
      newest.addEventListener("change", () => openFilters({...params, newest:newest.checked ? "1" : "", page:""}));
      newestLabel.append(newest, el("span", "", "Newest additions"));form.append(newestLabel);
    }
    if (advanced) form.append(advanced);
    reader.append(form);
    if (creatureTypes) reader.append(creatureTypes);
    if (monsterFilters) {
      const applied = el("nav", "applied-filters");
      applied.setAttribute("aria-label", "Applied filters");
      for (const [key, text] of [["family", monsterFamily], ["theme", monsterTheme], ["type", params.type && (monsterViews?.titles[params.type] || cap(params.type))], ["cr", params.cr && "CR " + params.cr], ["group", group], ["filter", filter]]) {
        if (!text) continue;
        const remove = link(text + " ×", {...params, [key]: "", page:""}, "applied-filter");
        remove.setAttribute("aria-label", "Remove filter: " + text);
        applied.append(remove);
      }
      if (applied.childElementCount) {
        applied.append(link("Clear all", {...params, family:"", theme:"", type:"", cr:"", group:"", filter:"", page:""}, "text-link"));
        reader.append(applied);
      }
    }
    if (!section.entries.length) {
      reader.append(el("p", "state-message", "This section has no entries yet."));
      return;
    }
    if (monsterHome) {
      const subhead = el("div", "subhead");
      subhead.append(el("h2", "", "Browse by creature family"), link("Browse all " + countText(section.entries.length), {...base, browse:"all", view:"list"}, "text-link"));
      reader.append(subhead, monsterViews.familyDirectory(section.entries, {el, link}));
      byId("announcement").textContent = countText(section.entries.length) + " in " + monsterViews.familiesFor(section.entries).length + " creature families";
      return;
    }
    if (itemHome && itemViews) {
      const shelves = el("div", "groups item-categories");
      for (const item of itemViews.categoriesFor(section.entries)) {
        shelves.append(panelLink(item.title, item.count, {...base, category: item.key}));
      }
      reader.append(shelves);
      return;
    }
    if (magicHome) {
      const subhead = el("div", "subhead");
      subhead.append(el("h2", "", "Browse by category"), link("Browse all " + countText(section.entries.length), {...base, browse: "all"}, "text-link"));
      const shelves = el("div", "groups magic-categories");
      for (const item of magicCategories.categoriesFor(section.entries)) {
        const card = panelLink(item.title, item.count, {...base, category: item.key});
        card.append(el("span", "panel-examples", item.entries.slice(0, 2).map(entry => cap(entry.name)).join(" · ")));
        shelves.append(card);
      }
      const rarities = el("nav", "related magic-rarity-links");
      rarities.setAttribute("aria-label", "Browse magic items by rarity");
      for (const [name, count] of grouped) rarities.append(link(cap(name) + " (" + count + ")", {...base, group: name}, "related-link"));
      reader.append(subhead, shelves, el("h2", "general-heading", "Browse by rarity"), rarities);
      return;
    }
    if (baseClassView && browseViews) {
      reader.append(browseViews.classDirectory(section, {el, link, entryRoute, renderDetails: details}));
      byId("announcement").textContent = countText(section.entries.filter(entry => entry.group === "Base class").length);
      return;
    }
    if (groupedView) {
      const groupsHead = el("div", "subhead");
      groupsHead.append(el("h2", "", section.key==="magic-items"?"Browse by rarity":"Browse by group"), link("Browse all " + countText(section.entries.length), {...base, browse: "all"}, "text-link"));
      reader.append(groupsHead);
      const grid = el("div", "groups");
      for (const [title, n] of grouped) grid.append(panelLink(cap(title), n, {...base, group: title}));
      reader.append(grid);
      const ungrouped = dataBySection.get(section.key).filter(row => !row.entry.group);
      if (ungrouped.length) {
        reader.append(el("h2", "general-heading", "General entries"), resultList(matching(ungrouped, ""), {...base, page: params.page}));
      }
    } else {
      const rows = dataBySection.get(section.key).filter(({entry}) =>
        (!baseClassView || entry.group === "Base class") &&
        (!group || (magicClass ? order.magicClass(entry) === magicClass : browseGroup(section, entry.group) === group)) && (!level || entryLevel(entry) === level) &&
        (!category || categoryViews.category(entry) === category.key) &&
        (!archive || !params.type || entry.details.types.includes(params.type)) &&
        (section.key !== "magic-items" || ((!params.rarity || entry.details?.rarity === params.rarity) && (!params.type || entry.details?.type === params.type))) &&
        (section.key !== "monsters" || !monsterViews || monsterViews.matches(entry, params, monsterMetadata(entry))) &&
        (!review || !geomancyReview || geomancyReview.matches(entry, params)));
      const matches = matching(rows, filter, sort);
      if (matches.length && monsterList) {
        const count = countText(matches.length); byId("announcement").textContent = count;
        reader.append(el("p", "result-count", count), (monsterNewest ? monsterViews.additionList : monsterViews.expandableList)(matches, {
          el, link, entryRoute, metadata:monsterMetadata, renderDetails:(entry, body)=>body.append(monsterBlock(entry)),
          editor:(currentSection, entry)=>globalThis.MonsterEditor?.editor(currentSection, entry, updated=>{
            indexSection(currentSection); if (updated) openFilters(entryRoute(currentSection, updated)); else draw();
          })
        }));
      } else if (matches.length && (listView && browseViews || weaponTree && itemViews)) {
        const count = countText(matches.length);
        byId("announcement").textContent = count;
        reader.append(el("p", "result-count", count));
        reader.append(listView ? (review && geomancyReview ? geomancyReview : browseViews).expandableList(matches, {el, link, entryRoute, renderDetails: details}) : weaponDirectory(matches));
      } else reader.append(resultList(matches, baseClassView ? {...params, group: "Base class"} : params));
    }
  }
  function weaponDirectory(rows) {
    const section = rows[0].section;
    const tree = el("div", "weapon-tree");
    function branch(node, depth) {
      const block = el("details", "weapon-branch");
      const summary = el("summary", "", cap(node.title));
      summary.append(el("span", "tree-count", countText(node.count)));
      block.append(summary);
      block.open = depth === 0;
      if (node.entries) {
        const list = el("ul", "weapon-list");
        for (const entry of node.entries) {
          const item = el("li");
          item.append(link(cap(entry.name), entryRoute(section, entry), "weapon-entry-link"));
          if (entry.details?.damage) item.append(el("span", "result-meta", String(entry.details.damage)));
          list.append(item);
        }
        block.append(list);
      } else for (const child of node.children) block.append(branch(child, depth + 1));
      return block;
    }
    for (const node of itemViews.weaponTree(rows.map(row => row.entry))) tree.append(branch(node, 0));
    return tree;
  }
  function globalResults(params) {
    reader.classList.add("reference-index", "search-index");
    crumbs([["Search", null]]);
    const head = el("header", "index-heading");
    head.append(heading("Search results"));
    reader.append(head);
    const [field, select] = labelledSelect("Search within", "search-scope");
    select.append(new Option("All sections", ""));
    for (const s of sections) select.append(new Option(s.title, s.key));
    select.value = params.scope || "";
    select.addEventListener("change", () => {
      const next = {...params, scope: select.value, page: "", ...(!params.q?.trim() ? {section:"", view:"search"} : {})};
      const kind = orderKind(sectionByKey.get(select.value));
      if (!sortOptions(kind, params.q).some(([value]) => value === next.sort)) next.sort = "";
      openFilters(next);
    });
    const toolbar = el("div", "filters search-scope");
    toolbar.append(field);
    if (!params.q?.trim()) {
      reader.append(toolbar, el("p", "state-message", "Enter a search term."));
      return;
    }
    const kind = orderKind(sectionByKey.get(params.scope));
    toolbar.append(sortControl(params, kind, params.q));
    reader.append(toolbar, resultList(matching(dataBySection.get(params.scope) || all, params.q, selectedSort(params, kind, params.q)), params));
  }

  function inline(text) {
    const result = fragment();
    const parents = [result];
    for (const part of String(text).split(/(<\/?(?:i|b|em|strong)>|<br\s*\/?>)/gi)) {
      if (!part) continue;
      if (/^<br\s*\/?>$/i.test(part)) parents.at(-1).append(el("br"));
      else if (/^<(?:i|b|em|strong)>$/i.test(part)) {
        const marker = el(part.slice(1, -1).toLowerCase());
        parents.at(-1).append(marker);
        parents.push(marker);
      } else if (/^<\/(?:i|b|em|strong)>$/i.test(part)) {
        if (parents.at(-1).localName === part.slice(2, -1).toLowerCase()) parents.pop();
      } else parents.at(-1).append(document.createTextNode(part));
    }
    return result;
  }
  // Reference ticks last for this reader session. Saved choices belong to a spellbook.
  const triedEffects = new Map();
  function spellEffectProse(entry) {
    const key = entry.entryId || JSON.stringify([entry.group, entry.name]);
    if (!triedEffects.has(key)) triedEffects.set(key, new Set());
    const selected = triedEffects.get(key);
    const wrap = el("div", "spell-effect-list");
    wrap.append(el("p", "result-meta", "Try effects here until you reload. Save known effects on a character or in Entity Builder."));
    wrap.append(prose(entry.details.effect, (item, line) => {
      const match = line.match(/^<b>([^<>]+)<\/b>\s*(?:[-–—:]\s*)?/i);
      const name = match?.[1].trim();
      if (!entry.effectChoices.includes(name)) return false;
      const label = el("label", "spell-effect-choice"), box = el("input");
      box.type = "checkbox";
      box.setAttribute("aria-label", name);
      box.checked = selected.has(name);
      box.addEventListener("change", () => box.checked ? selected.add(name) : selected.delete(name));
      label.append(box, el("strong", "", name));
      item.append(label, inline(line.slice(match[0].length)));
      return true;
    }));
    return wrap;
  }
  function prose(value, renderChoice) {
    const result = fragment();
    const text = String(value ?? "—").trim().replace(/\|(?=<(?:i|b|em|strong)>)/gi, "\n\n");
    for (const para of text.split(/\n\s*\n/)) {
      const levels = [];
      let lines = [];
      function flush() {
        if (!lines.length) return;
        const p = el("p", "rule-paragraph");
        p.append(inline(lines.join("\n")));
        result.append(p);
        lines = [];
      }
      for (const line of para.split("\n")) {
        const bullet = line.match(/^(\s*)[*•]\s+(.+)/);
        if (bullet) {
          flush();
          const indent = bullet[1].replace(/\t/g, "    ").length;
          while (levels.length && levels.at(-1).indent > indent) levels.pop();
          if (!levels.length || levels.at(-1).indent < indent) {
            const list = el("ul", "rule-list");
            (levels.at(-1)?.last || result).append(list);
            levels.push({indent, list});
          }
          const li = el("li");
          if (indent || typeof renderChoice !== "function" || !renderChoice(li, bullet[2])) {
            li.append(inline(bullet[2]));
          }
          levels.at(-1).list.append(li);
          levels.at(-1).last = li;
        } else if (levels.length && /^\s+\S/.test(line)) {
          levels.at(-1).last.append(el("br"), inline(line.trimStart()));
        } else {
          levels.length = 0;
          lines.push(line);
        }
      }
      flush();
    }
    return result;
  }
  const isTable = v => v && Array.isArray(v.columns) && Array.isArray(v.rows) && v.rows.every(Array.isArray);
  function table(data, depth, title) {
    const wrap = el("div", "table-scroll");
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", title || "Rules table");
    const grid = el("table");
    if (data.caption) grid.append(el("caption", "", data.caption));
    const head = el("thead");
    const headings = el("tr");
    for (const col of data.columns) {
      const cell = el("th");
      cell.scope = "col";
      cell.append(inline(col));
      headings.append(cell);
    }
    head.append(headings);
    const body = el("tbody");
    for (const row of data.rows) {
      const tr = el("tr");
      for (const value of row) {
        const td = el("td");
        td.append(renderValue(value, depth + 1));
        tr.append(td);
      }
      body.append(tr);
    }
    grid.append(head, body);
    wrap.append(grid);
    return wrap;
  }
  function isSections(value) {
    return Array.isArray(value) && value.length && value.every(x => x && typeof x.heading === "string" &&
      Object.hasOwn(x, "body") && Object.keys(x).every(k => ["heading", "body", "level", "view", "reader_tree", "reader_groups"].includes(k)));
  }
  function groupedUpgrades(groups) {
    const output = fragment();
    for (const group of groups) {
      if (!group.heading) {
        output.append(prose(group.body));
        continue;
      }
      const disclosure = el("details", "chapter upgrade-group");
      const summary = el("summary");
      summary.append(inline(group.heading));
      disclosure.append(summary, prose(group.body));
      output.append(disclosure);
    }
    return output;
  }
  function readerSection(section) {
    if (section.reader_groups) return {heading: section.heading, body: section.reader_groups, renderBody: groupedUpgrades};
    return section.reader_tree && globalThis.ClassSkillTree ? {
      heading: section.heading, body: section.reader_tree,
      renderBody: (tree, _depth, title) => globalThis.ClassSkillTree.render(tree, {el, prose, title})
    } : section;
  }
  function textField(key, value, depth, renderBody = renderValue) {
    const block = el("section", "field");
    const title=renderBody===renderValue?label(key):key;
    block.append(el("h" + Math.min(6, depth), "", title), renderBody(value, depth + 1, title));
    return block;
  }
  function spellUpgradeProse(list, depth) {
    const result=fragment();
    if(list.intro)result.append(prose(list.intro));
    for(const item of list.items){
      const option=item.heading?textField(item.heading,item.desc,depth,prose):el("div");
      option.classList.add("spell-upgrade-option");
      if(!item.heading)option.append(prose(item.desc));
      result.append(option);
    }
    return result;
  }
  function traitChildren(value, depth) {
    const list = el("ul", "trait-children");
    const children = Array.isArray(value) ? value : plain(value) || ["name", "desc", "description"].some(key => Object.hasOwn(value, key))
      ? [value] : Object.entries(value).sort(([a], [b]) => collate.compare(a, b)).map(([name, body]) => ({[name]: body}));
    const ordered = children.every(item => item && typeof item.name === "string")
      ? [...children].sort((a, b) => order.compare(a, b, "level-asc")) : children;
    for (const item of ordered) {
      const child = el("li", "trait-child");
      child.append(renderValue(item, depth));
      list.append(child);
    }
    return list;
  }
  function renderValue(value, depth, title = "") {
    if (plain(value)) return prose(value);
    if (isTable(value)) return table(value, depth, title);
    if (isSections(value)) {
      const output = fragment();
      for (const raw of value) { const s = readerSection(raw);output.append(textField(s.heading, s.body, depth, s.renderBody)); }
      return output;
    }
    if (Array.isArray(value)) {
      const output = el(value.every(plain) ? "ul" : "div", value.every(plain) ? "rule-list" : "records");
      const items = value.every(item => item && typeof item.name === "string")
        ? [...value].sort((a, b) => order.compare(a, b, "level-asc")) : value;
      for (const item of items) {
        const child = el(output.localName === "ul" ? "li" : "div", output.localName === "ul" ? "" : "record");
        child.append(renderValue(item, depth, title));
        output.append(child);
      }
      return output;
    }
    const output = fragment();
    if (typeof value.name === "string") output.append(el("h" + Math.min(depth, 6), "trait-name", cap(value.name)));
    for (const [key, item] of Object.entries(value)) {
      if (key === "name" && typeof item === "string") continue;
      if (/^(?:desc|description)$/i.test(key) && plain(item)) output.append(prose(item));
      else if (key === "minitrait_list") output.append(traitChildren(item, depth + 1));
      else if (key === "sections" && isSections(item)) output.append(renderValue(item, depth));
      else output.append(textField(key, item, depth));
    }
    return output;
  }
  const statKeys = new Set(["damage", "type", "types", "size", "speed", "lvl", "level", "minimum_level", "casting", "casting_time",
    "range", "duration", "components", "cooldown", "target", "weight", "cost", "attribute_bonuses", "tradition", "school", "status",
    "prerequisite", "prerequisites", "requirements", "save", "base ac", "ac bonus", "current_rules", "rarity", "attunement",
    "price", "base_item", "magic_bonus", "category", "bulk", "block", "slow", "protection", "bolster"]);
  function needsBaseMoves(entry, section) {
    return section === "magic-items" && entry?.details?.base_item &&
      entry.details.maneuvers === undefined && sectionByKey.has("items");
  }
  function details(entry, target = reader, original = false, layout = "") {
    if (needsBaseMoves(entry, layout) && loadedSections.has("items")) {
      // Use the sheet's exact base-item match, but keep inherited fields out
      // of the editable magic item and its source export.
      const profile = globalThis.MagicItems?.equipment({...entry, section:layout}, [sectionByKey.get("items")]);
      const moves = profile?.details?.maneuvers;
      if (moves?.length) entry = {...entry, details:{...entry.details, maneuvers:moves}};
    }
    if (!original) geomancyReview?.sourceFlags(entry, target, {el, link});
    if (!original) for (const summary of globalThis.RulesConfig.mechanicsSummary(entry.ruleMechanics)) target.append(el("p", "state-message", "On the character sheet: " + summary));
    if (!original && geomancyReview?.isReview(entry)) {
      if (globalThis.ReviewFeedback) target.append(globalThis.ReviewFeedback.render(entry, {el}));
      geomancyReview.renderEntry(entry, target, {el, link,
        resolveRule: reference => sectionByKey.get(reference.section)?.entries.find(rule => rule.entryId === reference.entryId),
        resolveSpell: reference => sectionByKey.get("spells")?.entries.find(spell => spell.name === reference.name && spell.group === reference.group),
        renderOriginal: (source, body, section) => section === "monsters" && monsterViews?.statblock
          ? body.append(monsterBlock(source, 3)) : details(source, body, true),
        renderSummons: source => summonPicker(source),
        renderBuilder: builder => monsterViews?.statblock ? monsterBlock(builder.entry, 3) : null});
      return;
    }
    const value = entry.details;
    if (layout === "ability-archive") {
      if (!target.closest(".comparison-body")) {
        target.append(el("p", "result-meta", [entry.group, ...value.types].join(" · ")));
      }
      target.append(prose(value.description));
      if (value.idea) target.append(el("p", "archive-idea", value.idea));
      const origin = [value.source_ability, ...(value.source_creatures || [])].filter(Boolean);
      if (origin.length) target.append(el("p", "result-meta", "From " + origin.join(" · ")));
      return;
    }
    if (plain(value) || Array.isArray(value) || isTable(value)) {
      target.append(renderValue(value, 2, entry.name));
      return;
    }
    const stats = el("dl", "stats");
    const intro = fragment();
    const chapters = [];
    const upgrades=globalThis.RulePresentation?.spellUpgrades(entry);
    const provenance = [];
    const sourceFields = {};
    const statPriority = ["casting", "casting_time", "damage", "range", "duration", "cooldown", "base_item", "rarity", "attunement", "price", "type", "category"];
    const orderedFields = Object.entries(value).sort(([a], [b]) => {
      const rank = key => { const position = statPriority.indexOf(key); return position < 0 ? statPriority.length : position; };
      return rank(a) - rank(b);
    });
    for (const [key, raw] of orderedFields) {
      const item = /^(?:requirements|requires)$/i.test(key) && Array.isArray(raw)
        ? raw.map(clause => clause?.text ?? clause?.confirm ?? clause)
        : /^(?:requirements|requires)$/i.test(key) ? raw?.text ?? raw?.confirm ?? raw : raw;
      if ((key === "name" && item === entry.name) || (key === "group" && item === entry.group)) continue;
      if (key === "id" || key === "hex_tier" || key === "archetype_level") continue;
      if (key === "effect" && layout === "spells" && entry.effectChoices?.length) {
        chapters.push({heading: "Effect", body: entry, renderBody: spellEffectProse});
        continue;
      }
      if (key === "upgrades" && upgrades) {
        chapters.push({heading:upgrades.heading,body:upgrades,renderBody:spellUpgradeProse});
        continue;
      }
      if (/^(?:original_|source_|conversion_notes$)/.test(key)) {
        if(/^source_/.test(key)){sourceFields[key.replace(/^source_/,"")]=item;continue;}
        const block=el("details","chapter magic-provenance");
        block.append(el("summary","",key === "original_5e" ? "Original 5e text" : label(key)),renderValue(item,3,label(key)));
        provenance.push(block);continue;
      }
      if (key === "summons" || key === "summon_label") continue;
      if (key === "minitrait_list") { intro.append(traitChildren(item, 2)); continue; }
      if (key === "sections" && isSections(item)) { chapters.push(...item.map(readerSection)); continue; }
      if (key === "draft_note" && plain(item)) {
        const note = el("aside", "draft-note");
        note.append(el("strong", "", "Draft note"), prose(item));
        intro.append(note);
        continue;
      }
      if (/^(?:desc|description)$/i.test(key) && plain(item)) {
        if (entry.source?.startsWith("magic-items/") && globalThis.RulePresentation) globalThis.RulePresentation.appendDescription(intro, String(item ?? ""), entry);
        else intro.append(prose(item));
        continue;
      }
      if (statKeys.has(key.toLowerCase()) && (plain(item) || Array.isArray(item) && item.every(plain))) {
        const stat = el("div");
        const val = el("dd");
        const display = key === "category" && entry.source?.startsWith("magic-items/")
          ? magicCategories?.categories.find(category => category.key === magicCategories.category(entry))?.title || item : item;
        val.append(inline(Array.isArray(display) ? display.join(", ") : display ?? "-"));
        stat.append(el("dt", "", label(key)), val);
        stats.append(stat);
      } else chapters.push({heading: label(key), body: item});
    }
    if(Object.keys(sourceFields).length){
      const block=el("details","chapter magic-provenance");
      block.append(el("summary","","Source workbook"),renderValue(sourceFields,3,"Source workbook"));
      provenance.push(block);
    }
    if (stats.childElementCount) target.append(stats);
    target.append(intro);
    if(layout === "spells" || provenance.length) {
      // Spell rules stay open at every length; source comparisons remain optional.
      for(const item of chapters){
        const block=textField(item.heading,item.body,2,item.renderBody);
        if(layout === "spells")block.classList.add("spell-rule-section");
        target.append(block);
      }
      target.append(...provenance);return;
    }
    const long = chapters.length > 4 || (chapters.length > 1 && JSON.stringify(chapters).length > 4200);
    if (!long) {
      for (const item of chapters) target.append(textField(item.heading, item.body, 2, item.renderBody));
      return;
    }
    // Comparison entries can coexist; only the standalone entry needs a jump picker.
    if (target !== reader) {
      for (const item of chapters) target.append(textField(item.heading, item.body, 2, item.renderBody));
      return;
    }
    const [jumpField, jump] = labelledSelect("Jump to a feature", "chapter-picker");
    jump.append(new Option("Choose a section", ""));
    jumpField.classList.add("chapter-jump");
    reader.append(jumpField);
    const blocks = chapters.map(({heading: title, body, renderBody = renderValue}, index) => {
      const block = el("details", "chapter");
      const summary = el("summary", "", title);
      block.append(summary, renderBody(body, 3, title));
      block.open = index === 0;
      jump.append(new Option(title, String(index)));
      reader.append(block);
      return block;
    });
    jump.addEventListener("change", () => {
      if (!jump.value) return;
      const target = blocks[Number(jump.value)];
      target.open = true;
      target.firstElementChild.focus({preventScroll: true});
      target.scrollIntoView({block: "start"});
      jump.value = "";
    });
  }
  function relatedLinks(section, entry) {
    const nav = el("nav", "related");
    nav.setAttribute("aria-label", "Related entries");
    if (section.key === "classes" && entry.group !== "Base class") {
      const parent = section.entries.find(e => e.group === "Base class" &&
        norm(browseGroup(section, entry.group)) === norm(e.name + " archetypes"));
      if (parent) nav.append(link("Base class · " + cap(parent.name), entryRoute(section, parent), "related-link"));
    }
    for (const related of entry.relatedEntries || []) {
      const targetSection = sectionByKey.get(related.section);
      if (targetSection) nav.append(link(cap(related.name), entryRoute(targetSection, related), "related-link"));
    }
    return nav;
  }
  function classArchetypes(section, entry) {
    if (entry.group !== "Base class") return null;
    const children = section.entries.filter(child => norm(browseGroup(section, child.group)) === norm(entry.name + " archetypes"))
      .sort((a, b) => order.compare(a, b, "level-asc"));
    if (!children.length) return null;
    const block = el("section", "class-archetypes");
    block.append(el("h2", "", cap(entry.name) + " archetypes"));
    const list = el("ul", "archetype-list");
    for (const child of children) {
      const item = el("li");
      item.append(link(cap(child.name), entryRoute(section, child)));
      if (order.level(child) != null) item.append(el("span", "result-meta", " · " + levelLabel(order.level(child))));
      list.append(item);
    }
    block.append(list);
    return block;
  }
  // A rendered card owns its current choices. Only the source reference goes in
  // the URL. Carry this exact copy across navigation, including review-only cards.
  const entityRoute = {section: "monsters", view: "entities"};
  let pendingEntity, entityPage;
  function showEntityBuilder(section, params) {
    const title = "Entity Builder";
    crumbs([[section.title, {section:section.key}], [title, null]]);
    reader.className = "entity-page";
    reader.append(heading(title));
    const handoff = pendingEntity;
    pendingEntity = null;
    const initialEntry = handoff?.hash === location.hash ? handoff.entry
      : params.base ? section.entries.find(item => globalThis.MonsterEditor.id(item) === params.base) : undefined;
    if (params.base && !initialEntry) {
      reader.append(el("p", "state-message", "This base creature is unavailable. Choose another from the manual or start with a blank creature."));
    }
    const root = globalThis.EntityBuilder.mount({
      entries: section.entries, initialEntry, initialRowId: params.entity,
      onSaved: id => {
        if (entityPage?.root !== root) return;
        const hash = href({...entityRoute, entity:id});
        history.replaceState(null, "", hash);
        entityPage.hash = hash;
      }
    });
    entityPage = {root, hash:location.hash};
    reader.append(root);
  }
  window.addEventListener("beforeunload", event => {
    if (entityPage?.root.isDirty?.()) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  function monsterBlock(entry, depth = 2, titleOptions = {}) {
    if (monsterViews) {
      let current = entry;
      const block = monsterViews.statblock(entry, {el, renderValue, link, prose, depth, showTitle:true,
        onConfigurationChange: configured => { current = configured; }, ...titleOptions});
      if (globalThis.EntityBuilder && sectionByKey.has("monsters")) {
        const copy = el("button", "button-link entity-from-card", "Open in Entity Builder");
        copy.type = "button";
        copy.addEventListener("click", () => {
          const route = {...entityRoute, base:globalThis.MonsterEditor.id(entry)};
          pendingEntity = {hash:href(route), entry:current};
          openFilters(route);
        });
        (block.querySelector(".monster-core") || block).append(copy);
      }
      return block;
    }
    const block = el("div", "stat-block");
    if (titleOptions.titleRoute) {
      const title = el("h" + Math.min(depth, 6), "monster-stat-name");
      title.append(link(titleOptions.titleLabel || cap(entry.name), titleOptions.titleRoute));
      block.append(title);
    }
    const value = entry.details || {};
    const known = new Set(["id", "name", "group", "meta", "size", "type", "alignment", "abilities", "traits", "actions", "bonus_actions", "reactions", "legendary_actions", "mythic_actions", "lair_actions", "regional_effects", "spell_references", "notes", "source_ref", "status", "description", "desc"]);
    if (value.status) block.append(el("p", "monster-status", value.status));
    const meta = value.meta || [value.size, value.type, value.alignment].filter(Boolean).join(" · ");
    if (meta) block.append(plain(meta) ? el("p", "monster-meta", meta) : renderValue(meta, depth));
    const statLabels = {ac: "Armor class", hp: "Hit points", block: "Block", speed: "Speed", cr: "Challenge"};
    const stats = el("dl", "stats monster-stats");
    for (const [key, title] of Object.entries(statLabels)) {
      known.add(key);
      if (value[key] == null || value[key] === "") continue;
      const item = el("div");
      const description = el("dd");
      description.append(renderValue(value[key], depth + 1));
      item.append(el("dt", "", title), description);
      stats.append(item);
    }
    if (stats.childElementCount) block.append(stats);
    const abilities = el("dl", "stats monster-abilities");
    for (const [key, title] of Object.entries(globalThis.RulesConfig.abilityNames)) {
      if (value.abilities?.[key] == null) continue;
      const item = el("div");
      const score = el("dd");
      score.append(renderValue(value.abilities[key], depth + 1));
      item.append(el("dt", "", title), score);
      abilities.append(item);
    }
    if (abilities.childElementCount) block.append(abilities);
    if (value.description || value.desc) block.append(prose(value.description || value.desc));
    if (Array.isArray(value.spell_references) && value.spell_references.length) {
      const spells = el("section", "field monster-spells");
      spells.append(el("h" + Math.min(depth, 6), "", "Current spell rules"));
      const list = el("ul", "rule-list");
      for (const reference of value.spell_references) {
        const row = el("li");
        row.append(link(reference.name, {section:"spells", entry:reference.name, group:reference.group}));
        if (reference.source_spell && norm(reference.source_spell) !== norm(reference.name)) {
          row.append(document.createTextNode(" (replaces " + reference.source_spell + ")"));
        }
        if (reference.rule) row.append(prose(reference.rule));
        list.append(row);
      }
      spells.append(list); block.append(spells);
    }
    for (const key of ["traits", "actions", "bonus_actions", "reactions", "legendary_actions", "mythic_actions", "lair_actions", "regional_effects"]) {
      if (value[key]?.length) block.append(textField(key, value[key], depth));
    }
    const provenance = [];
    for (const [key, item] of Object.entries(value)) {
      if (/^(?:original_|source_|conversion_|replacement_sources$|fallback_reference$)/.test(key)) {
        const fold = el("details", "chapter monster-provenance");
        fold.append(el("summary", "", key === "original_5e" ? "Original source statblock" : label(key)), renderValue(item, depth + 1, label(key)));
        provenance.push(fold);
        continue;
      }
      if (!known.has(key) && item != null && item !== "") block.append(textField(key, item, depth));
    }
    if (value.notes?.length) block.append(textField("notes", value.notes, depth));
    block.append(...provenance);
    return block;
  }
  function summonPicker(entry) {
    const references = entry.details?.summons;
    if (!Array.isArray(references) || !references.length) return null;
    const section = sectionByKey.get("monsters");
    const block = el("section", "summon-picker");
    const summonTitle = entry.details?.summon_label || "Summoned creatures";
    block.setAttribute("aria-label", summonTitle);
    block.append(el("h2", "", summonTitle));
    const tools = el("div", "summon-controls");
    const previous = el("button", "button-link", "Previous");
    const next = el("button", "button-link", "Next");
    previous.type = next.type = "button";
    const count = el("span", "summon-position");
    count.setAttribute("aria-live", "polite");
    tools.append(previous, count, next);
    const track = el("div", "summon-track");
    track.tabIndex = 0;
    track.setAttribute("role", "region");
    track.setAttribute("aria-label", "Creature stat blocks; swipe or use Previous and Next");
    const cards = references.map(reference => {
      const card = el("div", "summon-card");
      const monster = section?.entries.find(candidate => reference.entryId
        ? globalThis.RuleIdentity.entryId("monsters",candidate) === reference.entryId
        : norm(candidate.name) === norm(reference.monster)
          || norm(globalThis.MonsterEditor?.originalName?.(candidate)) === norm(reference.monster));
      if (monster) card.append(monsterBlock(monster, 3, {
        titleRoute: entryRoute(section, monster), titleLabel: reference.label
      }));
      else card.append(el("h3", "summon-title", reference.label || reference.monster),
        el("p", "state-message", "This creature's stat block is not available yet."));
      if (reference.notes) card.append(prose(reference.notes));
      track.append(card);
      return card;
    });
    let index = 0;
    function update(nextIndex) {
      index = Math.max(0, Math.min(cards.length - 1, nextIndex));
      previous.disabled = index === 0;
      next.disabled = index === cards.length - 1;
      count.textContent = (index + 1) + " of " + cards.length;
    }
    function move(delta) {
      update(index + delta);
      track.scrollTo({left: cards[index].offsetLeft ?? index * track.clientWidth, behavior: "smooth"});
    }
    previous.addEventListener("click", () => move(-1));
    next.addEventListener("click", () => move(1));
    track.addEventListener("scroll", () => {
      const step = cards[1]?.offsetLeft || track.clientWidth;
      if (step) update(Math.round(track.scrollLeft / step));
    });
    track.addEventListener("keydown", event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }
    });
    update(0);
    if (cards.length > 1) block.append(tools);
    block.append(track);
    return block;
  }
  function entryNavigation(section, entry) {
    const categoryViews = section.key === "items" ? itemViews : section.key === "magic-items" ? magicCategories : null;
    const category = categoryViews?.category(entry);
    const kind = orderKind(section, browseGroup(section, entry.group));
    const siblings = section.entries.filter(candidate => (section.key === "monsters" && monsterViews ? monsterViews.family(candidate) === monsterViews.family(entry) : candidate.group === entry.group) &&
      (!category || categoryViews.category(candidate) === category)).slice()
      .sort((a, b) => order.compare(a, b, selectedSort({}, kind, "")));
    const index = siblings.indexOf(entry);
    const nav = el("nav", "entry-navigation");
    nav.setAttribute("aria-label", "Entry navigation");
    for (const [text, offset] of [["Previous", -1], ["Next", 1]]) {
      if (offset === 1) nav.append(el("span", "entry-position", (index + 1) + " of " + siblings.length));
      const sibling = siblings[index + offset];
      const control = sibling ? link(text, entryRoute(section, sibling), "button-link") : el("span", "button-link is-disabled", text);
      if (sibling) {
        control.target = "_self";
        control.setAttribute("aria-label", text + " entry: " + cap(sibling.name));
        control.title = cap(sibling.name);
      } else control.setAttribute("aria-disabled", "true");
      nav.append(control);
    }
    return nav;
  }
  function showEntry(section, entry) {
    if (section.key === "monsters" && monsterViews) reader.classList.add("monster-page");
    if (section.key === "classes") reader.classList.add("reference-page", "class-page");
    else if (["items", "magic-items"].includes(section.key)) reader.classList.add("reference-page", "item-page");
    else if (section.key === "spells") reader.classList.add("reference-page", "spell-page");
    else if (["races", "feats", "backgrounds", "rules", "conditions", "weapon-rules", "design-notes", "ability-archive", "geomancy-review"].includes(section.key)) reader.classList.add("reference-page", section.key + "-page");
    const base = {section: section.key};
    const parts = [[section.title, base]];
    const categoryViews = section.key === "items" ? itemViews : section.key === "magic-items" ? magicCategories : null;
    const category = categoryViews?.categories.find(item => item.key === categoryViews.category(entry));
    if (category) parts.push([category.title, {...base, category: category.key}]);
    if (section.key === "monsters" && monsterViews) parts.push([monsterViews.family(entry), {...base, family:monsterViews.family(entry), view:"list"}]);
    else if (entry.group) parts.push([cap(entry.group), {...base, ...(category ? {category: category.key} : {}), group: entry.group}]);
    parts.push([cap(entry.name), null]);
    crumbs(parts);
    const header = el("header", "entry-heading");
    header.append(heading(cap(entry.name)), entryNavigation(section, entry));
    if (section.key === "monsters" && monsterViews) {
      header.classList.add("monster-entry-heading");
      header.querySelector("h1")?.classList.add("sr-only");
    }
    const links = relatedLinks(section, entry);
    if (links.childElementCount) header.append(links);
    if (globalThis.ReviewFeedback) header.append(globalThis.ReviewFeedback.renderRequest(section.key, entry, {el}));
    if (section.key !== "geomancy-review" && sectionByKey.has("geomancy-review")) {
      header.append(link("Pending rule questions", {section: "geomancy-review", kind: "questions",
        origin: globalThis.RuleIdentity.entryId(section.key, entry)}, "text-link"));
    }
    reader.append(header);
    if (section.key === "geomancy-review") reader.append(geomancyNotice(section));
    let itemEditor;
    if (section.key === "magic-items" && globalThis.MagicItems) {
      itemEditor = globalThis.MagicItems.editor(section, entry, updated => {
        indexSection(section);
        if(updated && location.hash !== href(entryRoute(section,updated)))openFilters(entryRoute(section,updated));else draw();
      });
    }
    if (section.key === "monsters" && globalThis.MonsterEditor) {
      header.append(globalThis.MonsterEditor.editor(section, entry, updated => {
        indexSection(section);
        if (updated && location.hash !== href(entryRoute(section, updated))) openFilters(entryRoute(section, updated)); else draw();
      }));
    }
    if (section.key === "classes") {
      const archetypes = classArchetypes(section, entry);
      if (archetypes) reader.append(archetypes);
    }
    if (entry.details?.builder?.kind === "many-dudes" && globalThis.ManyDudesUI) {
      reader.classList.add("many-dudes-page");
      reader.append(globalThis.ManyDudesUI.mount(entry, {
        el,
        loadCatalog: async () => {
          const keys=["races","items","spells","monsters"];
          const values=await Promise.all(keys.map(loadSection));
          return Object.fromEntries(keys.map((key,i)=>[key,values[i].entries]));
        },
        monsterSection: () => sectionByKey.get("monsters"),
        onSave: indexSection
      }));
    }
    else if (section.key === "monsters") reader.append(monsterBlock(entry));
    else details(entry, reader, false, section.key);
    if (itemEditor) reader.append(itemEditor);
    const summons = hasReviewBuilder(entry) || reader.querySelector(".summon-picker") ? null : summonPicker(entry);
    if (summons) reader.append(summons);
    const footer = el("footer", "entry-footer");
    if (entry.source) {
      const source = el("p", "source-file", "Source file ");
      source.append(el("code", "", "data/" + entry.source));
      footer.append(source);
    }
    if (footer.childElementCount) reader.append(footer);
  }
  let entryPreview = null;
  let previewRequest = 0;
  function closeEntryPreview() {
    entryPreview?.dialog.close();
  }
  function previewBody() {
    const body = el("div", "entry-preview-body");
    body.setAttribute("role", "region");
    body.setAttribute("aria-label", "Entry rules");
    body.setAttribute("tabindex", "0");
    return body;
  }
  function mountPreviewBody(popup, body) {
    body.hidden = false;
    for (const previous of popup.history) previous.body.hidden = true;
    // Keep earlier views connected: class tree observers and open controls retain
    // their state while hidden, and the active reading region stays first.
    popup.dialog.replaceChildren(popup.header, body, ...popup.history.map(previous => previous.body));
    popup.body = body;
  }
  function previewShareUrl(section, entry) {
    const route = previewSourceRoutes.has(section.key) ? previewSourceRoutes.get(section.key).get(previewSourceKey(section, entry)) : stableEntryRoute(section, entry);
    if (!route) return null;
    const url = new URL(location.href);
    if (!["https:", "http:"].includes(url.protocol)) return null;
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = href(route);
    return url.href;
  }
  function setPreviewCopy(popup, url) {
    popup.copyUrl = url;
    popup.copyRequest++;
    popup.copy.hidden = !url;
    popup.copy.disabled = false;
    popup.copyStatus.textContent = "";
    popup.copyFallback.hidden = true;
    popup.copyInput.value = "";
  }
  function previewDialog(opener) {
    if (entryPreview?.dialog.open) return entryPreview;
    const dialog = el("dialog", "entry-preview-dialog");
    if (typeof dialog.showModal !== "function") return null;
    const header = el("header", "entry-preview-heading");
    const title = el("h2");
    title.id = "entry-preview-title";
    dialog.setAttribute("aria-labelledby", title.id);
    const close = el("button", "button-link entry-preview-close", "Close");
    close.type = "button";
    close.setAttribute("aria-label", "Close preview");
    close.addEventListener("click", () => dialog.close());
    const group = el("p", "entry-preview-group");
    const full = inNewTab(el("a", "text-link entry-preview-full", "Open full page in new tab"));
    full.setAttribute("data-preview", "off");
    const links = el("div", "entry-preview-links");
    const copy = el("button", "button-link entry-preview-copy", "Copy link");
    copy.type = "button";
    copy.hidden = true;
    const copyStatus = el("p", "entry-preview-copy-status");
    copyStatus.setAttribute("role", "status");
    copyStatus.setAttribute("aria-live", "polite");
    const copyFallback = el("label", "entry-preview-copy-fallback", "Link to this rule");
    copyFallback.hidden = true;
    const copyInput = el("input", "entry-preview-copy-url");
    copyInput.type = "url";
    copyInput.readOnly = true;
    copyFallback.append(copyInput);
    links.append(full, copy);
    const back = el("button", "button-link entry-preview-back", "Back");
    back.type = "button";
    back.hidden = true;
    const body = previewBody();
    header.append(title, close, group, links, back, copyStatus, copyFallback);
    dialog.append(header, body);
    const popup = {dialog, header, title, group, full, back, close, body, copy, copyStatus, copyFallback, copyInput, copyUrl:null, copyRequest:0, history:[]};
    copy.addEventListener("click", async () => {
      const url = popup.copyUrl;
      if (!url || copy.disabled) return;
      const request = ++popup.copyRequest, preview = previewRequest, hadFocus = document.activeElement === copy;
      const current = () => entryPreview === popup && dialog.open && dialog.isConnected && popup.copyRequest === request && previewRequest === preview;
      copy.disabled = true;
      copyStatus.textContent = "";
      copyFallback.hidden = true;
      try {
        if (!globalThis.navigator?.clipboard?.writeText) throw new Error("Clipboard unavailable");
        await globalThis.navigator.clipboard.writeText(url);
        if (current()) copyStatus.textContent = "Link copied.";
      } catch (_error) {
        if (!current()) return;
        copyStatus.textContent = "Could not copy automatically. Select the link below and copy it.";
        copyInput.value = url;
        copyFallback.hidden = false;
        if (hadFocus && (document.activeElement === copy || document.activeElement === document.body)) { copyInput.focus(); copyInput.select(); }
      } finally {
        if (current()) copy.disabled = false;
      }
    });
    back.addEventListener("click", () => {
      const previous = popup.history.pop();
      if (!previous) return;
      ++previewRequest;
      mountPreviewBody(popup, previous.body);
      title.textContent = previous.title;
      group.textContent = previous.group;
      full.href = previous.route;
      full.textContent = previous.fullLabel;
      setPreviewCopy(popup, previous.copyUrl);
      back.hidden = !popup.history.length;
      popup.body.scrollTop = previous.scrollTop;
      if (previous.focus.isConnected) previous.focus.focus({preventScroll:true});
      else popup.body.focus({preventScroll:true});
    });
    dialog.addEventListener("close", () => {
      if (entryPreview === popup) {
        entryPreview = null;
        ++previewRequest;
      }
      dialog.remove();
      if (opener.isConnected) opener.focus({preventScroll:true});
    });
    globalThis.PopupDismissal.bind(dialog, {dismiss: () => dialog.close()});
    document.body.append(dialog);
    try { dialog.showModal(); }
    catch (_error) { dialog.remove(); return null; }
    entryPreview = popup;
    close.focus({preventScroll:true});
    return popup;
  }
  async function showEntryPreview(popup, params, route, opener) {
    const nested = opener.closest(".entry-preview-body") === popup.body;
    if (nested) popup.history.push({body:popup.body, title:popup.title.textContent, group:popup.group.textContent,
      route:popup.full.href, fullLabel:popup.full.textContent, copyUrl:popup.copyUrl, scrollTop:popup.body.scrollTop, focus:opener});
    else popup.history.length = 0;
    mountPreviewBody(popup, previewBody());
    popup.back.hidden = !popup.history.length;
    (nested ? popup.back : popup.close).focus({preventScroll:true});
    const request = ++previewRequest;
    setPreviewCopy(popup, null);
    const hash = location.hash;
    const current = () => entryPreview === popup && popup.dialog.open && popup.dialog.isConnected
      && request === previewRequest && location.hash === hash;
    const spell = params.section === "spells";
    popup.body.setAttribute("aria-label", spell ? "Spell rules" : "Entry rules");
    popup.title.textContent = params.entry || "Entry rules";
    popup.group.textContent = params.group || sectionByKey.get(params.section)?.title || "Current rules";
    popup.full.href = route;
    popup.full.textContent = spell ? "Open full spell in new tab" : "Open full page in new tab";
    popup.body.replaceChildren(el("p", "state-message", "Loading rules…"));
    popup.body.setAttribute("aria-busy", "true");
    function unavailable(message) {
      const browse = inNewTab(link("Browse " + (spell ? "current spells" : "this collection") + " in new tab", {section:params.section, filter:params.entry}, "text-link"));
      popup.body.replaceChildren(el("p", "state-message", message), browse);
    }
    try {
      await initialize();
      if (!current()) return;
      let section = sectionByKey.get(params.section);
      if (!section) { unavailable("This entry's current rules are not available."); return; }
      section = await loadSection(params.section);
      if (!current()) return;
      const matches = section.entries.filter(entry => params.entryId
        ? globalThis.RuleIdentity.entryId(section.key, entry) === params.entryId
        : entry.name.toLocaleLowerCase() === params.entry?.toLocaleLowerCase() && (!params.group || entry.group === params.group));
      const unique = new Map(matches.map(entry => [globalThis.RuleIdentity.entryId(section.key, entry), entry]));
      if (unique.size !== 1) {
        unavailable(unique.size ? "More than one entry has this name. Choose its group in the collection."
          : "This entry's current rules are not available.");
        return;
      }
      const entry = [...unique.values()][0];
      // Tools need their own workspace; previews keep reading separate from editing.
      if (entry.details?.builder?.kind === "many-dudes") {
        location.hash = href(entryRoute(section, entry));
        closeEntryPreview();
        return;
      }
      const required = new Set();
      if (section.key === "geomancy-review") {
        required.add("spells");
        if (entry.details?.review_kind === "rule-question" && !entry.details.review_target_missing) required.add(entry.details.review_origin?.section);
      }
      if (needsBaseMoves(entry, section.key)) required.add("items");
      if (entry.details?.summons?.length && !hasReviewBuilder(entry)) required.add("monsters");
      // An unavailable linked catalog must not hide this entry's own rules.
      await Promise.all([...required].filter(key => sectionByKey.has(key)).map(key => loadSection(key).catch(() => null)));
      if (!current()) return;
      popup.title.textContent = cap(entry.name);
      popup.group.textContent = [section.title, entry.group].filter(Boolean).join(" · ");
      popup.full.href = href(entryRoute(section, entry));
      setPreviewCopy(popup, previewShareUrl(section, entry));
      popup.body.replaceChildren();
      const kind = {classes:"class",items:"item","magic-items":"item",spells:"spell",monsters:"monster"}[section.key] || section.key;
      popup.body.classList.add("reference-page", kind + "-page");
      popup.body.setAttribute("aria-label", spell ? "Spell rules" : "Entry rules");
      const related = relatedLinks(section, entry);
      if (related.childElementCount) popup.body.append(related);
      if (section.key === "classes") {
        const archetypes = classArchetypes(section, entry);
        if (archetypes) popup.body.append(archetypes);
      }
      if (section.key === "monsters") popup.body.append(monsterBlock(entry));
      else details(entry, popup.body, false, section.key);
      const summons = hasReviewBuilder(entry) || popup.body.querySelector(".summon-picker") ? null : summonPicker(entry);
      if (summons) popup.body.append(summons);
      if (entry.source) {
        const footer = el("footer", "entry-footer");
        const source = el("p", "source-file", "Source file ");
        source.append(el("code", "", "data/" + entry.source));
        footer.append(source);
        popup.body.append(footer);
      }
      for (const anchor of popup.body.querySelectorAll("a")) inNewTab(anchor);
    } catch (_error) {
      if (current()) unavailable("We could not load these rules. Try the full page in a new tab.");
    } finally {
      if (current()) popup.body.setAttribute("aria-busy", "false");
    }
  }
  function previewRoute(anchor) {
    if (!anchor.href) return null;
    if (anchor.closest('[data-preview="off"], .entry-navigation, .comparison-open, .monster-disclosure-tools') || anchor.hasAttribute?.("download")) return null;
    let target, current;
    try { target = new URL(anchor.href, location.href); current = new URL(location.href); }
    catch (_error) { return null; }
    const documentPath = path => path.endsWith("/") ? path + "index.html" : path;
    if (target.origin !== current.origin || documentPath(target.pathname) !== documentPath(current.pathname) || target.search !== current.search) return null;
    const params = Object.fromEntries(new URLSearchParams(target.hash.slice(1)));
    if (!sectionByKey.has(params.section) || !(params.entry || params.entryId) || params.q) return null;
    const section = sectionByKey.get(params.section);
    if (section.entries.some(entry => entry.details?.builder?.kind === "many-dudes" && (params.entryId
      ? globalThis.RuleIdentity.entryId(section.key, entry) === params.entryId
      : entry.name === params.entry && (!params.group || entry.group === params.group)))) return null;
    return params;
  }
  document.addEventListener("click", event => {
    const anchor = event.target.closest?.("a");
    if (!anchor) return;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
      || event.button != null && event.button !== 0) return;
    const params = previewRoute(anchor);
    if (!params) return;
    inNewTab(anchor);
    const popup = previewDialog(anchor);
    if (!popup) return;
    event.preventDefault();
    void showEntryPreview(popup, params, anchor.href, anchor);
  });
  let drawVersion = 0;
  function loading(title) {
    reader.replaceChildren();
    reader.className = "";
    reader.setAttribute("aria-busy", "true");
    crumbs([]);
    reader.append(heading(title), el("p", "state-message", "Loading rules…"));
  }
  function loadError(section, error) {
    reader.replaceChildren();
    reader.className = "";
    crumbs([]);
    const updated = error?.code === "RULES_UPDATED";
    const message = el("p", "state-message", updated ? "New rules are available. Reload to use the latest compendium." : "We could not load " + (section?.title || "the compendium") + ". Check your connection and try again.");
    reader.append(heading(updated ? "Rules updated" : "Rules unavailable"), message);
    const retry = el("button", "button-link", updated ? "Reload latest rules" : initialized ? "Try again" : "Reload compendium");
    retry.type = "button";
    retry.addEventListener("click", () => updated ? reloadRules(message) : initialized ? draw() : location.reload());
    reader.append(retry);
    if (location.protocol === "file:") {
      const message = el("p", "state-message", "For browsing downloaded files, use the ");
      const offline = el("a", "text-link", "offline compendium");
      offline.href = "offline/index.html";
      message.append(offline, document.createTextNode("."));
      reader.append(message);
    }
  }
  const focusStillOwned = previous => document.activeElement === previous || !previous?.isConnected && document.activeElement === document.body;
  async function draw() {
    if (entityPage && !entityPage.root.canLeave()) {
      history.replaceState(null, "", entityPage.hash);
      picker.value = "monsters";
      search.value = "";
      return false;
    }
    entityPage = null;
    if (pendingEntity?.hash !== location.hash) pendingEntity = null;
    closeEntryPreview();
    const version = ++drawVersion;
    const previousFocus = document.activeElement;
    const oldInput = previousFocus?.id;
    const selection = oldInput === "section-search" ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const params = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
    const searching = isGlobalSearch(params);
    let section;
    try {
      if (!initialized) loading("Loading compendium");
      await initialize();
      if (version !== drawVersion) return false;
      section = sectionByKey.get(params.section);
      picker.value = section?.key || "";
      if (search.value.trim() !== (params.q || "")) search.value = params.q || "";
      const required = searching ? (params.q?.trim() ? (sectionByKey.has(params.scope) ? [params.scope] : sections.map(item => item.key)) : []) : section ? [section.key] : [];
      if (required.includes("geomancy-review") && (params.entry || params.entryId || geomancyReview?.selectedKind(params) !== "questions")
        && sectionByKey.has("spells") && !required.includes("spells")) required.push("spells");
      if (required.some(key => !loadedSections.has(key))) {
        loading(searching ? "Loading search" : "Loading " + section.title.toLowerCase());
        await Promise.all(required.map(loadSection));
        if (version !== drawVersion) return false;
      }
      let entry = null;
      if(section && params.entryId)entry=section.entries.find(record=>globalThis.RuleIdentity.entryId(section.key,record)===params.entryId);
      else if(section && params.entry){
        const matches=section.entries.filter(record=>record.name.toLocaleLowerCase()===params.entry.toLocaleLowerCase() && (!params.group || record.group===params.group));
        const unique=new Map(matches.map(record=>[globalThis.RuleIdentity.entryId(section.key,record),record]));
        if(unique.size===1)entry=[...unique.values()][0];
      }
      if (!searching && section?.key === "geomancy-review") {
        const effective = geomancyReview ? reviewFilters(section, params) : params;
        const group = browseGroup(section, effective.group || "");
        const rows = dataBySection.get(section.key).filter(({entry:card}) =>
          (!group || browseGroup(section, card.group) === group) &&
          (!effective.level || entryLevel(card) === effective.level) && geomancyReview?.matches(card, effective));
        const cards = entry ? [entry] : effective.view === "pages" ? [] : matching(rows, effective.filter || "").map(row => row.entry);
        const contexts = [...new Set([
          ...cards.filter(card => card.details?.review_kind === "rule-question" && !card.details.review_target_missing).map(card => card.details.review_origin.section),
          ...(cards.some(card => card.details?.summons?.length && !hasReviewBuilder(card)) ? ["monsters"] : [])])]
          .filter(key => sectionByKey.has(key) && !loadedSections.has(key));
        if (contexts.length) {
          loading("Loading current rules for review");
          await Promise.all(contexts.map(loadSection));
          if (version !== drawVersion) return false;
        }
      }
      if (!searching && needsBaseMoves(entry, section?.key) && !loadedSections.has("items")) {
        await loadSection("items").catch(error => {
          if (error?.code === "RULES_UPDATED") throw error;
        });
        if (version !== drawVersion) return false;
      }
      if (!searching && entry?.details?.summons?.length && !hasReviewBuilder(entry) && sectionByKey.has("monsters") && !loadedSections.has("monsters")) {
        loading("Loading summoned creatures");
        // Linked statblocks may be unavailable while this entry's own rules load.
        await loadSection("monsters").catch(error => {
          if (error?.code === "RULES_UPDATED") throw error;
        });
        if (version !== drawVersion) return false;
      }
      reader.replaceChildren();
      reader.className = "";
      byId("announcement").textContent = "";
      if (searching) globalResults(params);
      else if (section?.key === "monsters" && params.view === "entities" && globalThis.EntityBuilder) showEntityBuilder(section, params);
      else if (section && (params.entry || params.entryId)) {
        if (entry) {
          reader.className = "article";
          showEntry(section, entry);
        } else {
          crumbs([[section.title, {section: section.key}], ["Entry unavailable", null]]);
          reader.append(heading("Entry unavailable"), link("Browse " + section.title, {section: section.key}, "text-link"));
        }
      } else if (section) directory(section, params);
      else if (params.section) {
        crumbs([["Section unavailable", null]]);
        reader.append(heading("Section unavailable"), link("Open the compendium index", {}, "text-link"));
      } else home();
      if (selection && byId(oldInput) && focusStillOwned(previousFocus)) {
        byId(oldInput).focus({preventScroll: true});
        byId(oldInput).setSelectionRange(...selection);
      }
    } catch (error) {
      if (version !== drawVersion) return false;
      loadError(section, error);
    } finally {
      if (version === drawVersion) reader.setAttribute("aria-busy", "false");
    }
    return true;
  }
  picker.addEventListener("change", () => openFilters({section: picker.value}));
  let searchComposing = false;
  function searchAll(event) {
    if (searchComposing || event?.isComposing) return;
    const query = search.value.trim();
    const current = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
    const searching = isGlobalSearch(current);
    if (!query && !searching) return;
    openFilters({q:query, ...(!query ? {view:"search"} : {}), scope:current.scope, sort:current.sort, limit:current.limit}, searching);
  }
  search.addEventListener("compositionstart", () => { searchComposing = true; });
  search.addEventListener("compositionend", () => { searchComposing = false; searchAll(); });
  search.addEventListener("input", searchAll);
  byId("search-form").addEventListener("submit", e => { e.preventDefault(); searchAll(); });
  byId("skip").addEventListener("click", e => { e.preventDefault(); reader.focus(); });
  document.addEventListener("keydown", e => {
    const editing = e.target.closest('input,select,textarea,[contenteditable="true"]');
    if (e.key === "/" && !editing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const input = byId("home-search") || search;
      input.focus(); input.select();
    }
  });
  window.addEventListener("hashchange", () => {
    const previousFocus = document.activeElement;
    const keepFocus = previousFocus === search;
    draw().then(rendered => { if (rendered && !keepFocus && focusStillOwned(previousFocus)) reader.focus({preventScroll: true}); });
    window.scrollTo(0, 0);
  });
  let closedForPrint = [];
  window.addEventListener("beforeprint", () => {
    geomancyReview?.prepareForPrint(reader);
    monsterViews?.prepareForPrint(reader);
    closedForPrint = [...reader.querySelectorAll("details:not([open])")];
    closedForPrint.forEach(d => { d.open = true; });
  });
  window.addEventListener("afterprint", () => closedForPrint.forEach(d => { d.open = false; }));
  draw();
})();
