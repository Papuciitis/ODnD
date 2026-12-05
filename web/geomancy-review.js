"use strict";

// Proposed rules stay attached to their original source entries, outside Spells.
(() => {
  const statuses = Object.freeze([
    ["draft", "Rewritten drafts", "Rewritten draft"],
    ["needs-design", "Needs a decision", "Needs a decision"],
    ["merge", "Merge with current rules", "Merge idea"],
    ["rejected", "Rejected", "Rejected"],
    ["unreviewed", "Not reviewed", "Not reviewed"],
    ["source-missing", "Missing source text", "Missing source text"]
  ]);
  const classes = globalThis.RulesConfig.magicClasses;
  const status = entry => statuses.some(([key]) => key === entry.details?.review_status)
    ? entry.details.review_status : "unreviewed";
  const title = entry => statuses.find(([key]) => key === status(entry))[2];
  const conversion = entry => entry.details?.review_conversion;
  const isAbility = entry => entry.details?.kind === "ability-proposal";
  const kind = entry => isAbility(entry) || entry.details?.review_kind === "hex-dependency" ? "abilities" : "spells";
  const selectedKind = params => ["spells", "abilities"].includes(params.kind) ? params.kind : "all";
  const abilityLabel = entry => [entry.details?.category, entry.details?.proposed_destination].filter(Boolean).join(" · ");
  const isReview = entry => Object.hasOwn(entry.details || {}, "review_status");
  const levelText = value => String(value) === "0" ? "Cantrip" : "Level " + value;
  function selectedStatus(entries, params) {
    return entries.some(entry => status(entry) === params.review) ? params.review : "all";
  }
  function matches(entry, params) {
    return (params.review === "all" || !params.review || status(entry) === params.review)
      && (selectedKind(params) === "all" || kind(entry) === params.kind)
      && (!params.proposed || conversion(entry)?.magic_class === params.proposed);
  }
  function counts(entries) {
    return statuses.map(([key, label]) => ({key, label, count: entries.filter(entry => status(entry) === key).length}));
  }
  function badge(entry, el) {
    return el("span", "geomancy-status geomancy-status-" + status(entry), title(entry));
  }
  function draftLabel(entry) {
    const draft = conversion(entry);
    return draft ? draft.magic_class + " · " + levelText(draft.level) : "";
  }
  function appendCopy(host, value, el) {
    // Author comments can contain <placeholders>, code and raw markup. Keep it literal.
    for (const paragraph of String(value ?? "").split(/\n\s*\n/)) {
      if (paragraph.trim()) host.append(el("p", "geomancy-copy", paragraph));
    }
  }
  function sourceFlags(entry, target, {el, link}) {
    if (!entry.hex_review_links?.length) return;
    const note = el("aside", "hex-review-flags");
    note.setAttribute("aria-label", "Hex review flags");
    note.append(el("strong", "", "★ Hex review"),
      el("p", "", "These rules use the hex system and are awaiting review. Their current rules remain available below."));
    const list = el("ul", "rule-list");
    for (const reference of entry.hex_review_links) {
      const row = el("li");
      row.append(link("★ " + reference.feature, {section: reference.section, entry: reference.entry, group: reference.group}, "text-link"));
      list.append(row);
    }
    if (entry.hex_review_links.length > 3) {
      const fold = el("details", "hex-review-links");
      fold.append(el("summary", "", entry.hex_review_links.length + " affected abilities"), list);
      note.append(fold);
    } else note.append(list);
    target.append(note);
  }
  function disclosure(label, className, el) {
    const block = el("details", "geomancy-disclosure " + className);
    block.append(el("summary", "", label));
    const body = el("div", "geomancy-disclosure-body");
    block.append(body);
    return [block, body];
  }
  function authorNote(target, value, title, className, el) {
    if (!value) return;
    const note = el("aside", className);
    note.setAttribute("aria-label", title);
    note.append(el("h3", "geomancy-rule-heading", title));
    appendCopy(note, value, el);
    target.append(note);
  }
  function referenceSection(reference, el) {
    const section = el("section", "geomancy-reference");
    section.setAttribute("aria-label", reference.title);
    section.append(el("p", "geomancy-eyebrow", "Reference for review"),
      el("h2", "geomancy-reference-title", reference.title),
      el("p", "geomancy-reference-source", reference.source_ref));
    for (const block of reference.blocks || []) {
      const body = el("section", "geomancy-reference-block");
      body.append(el("h3", "geomancy-rule-heading", block.title));
      appendCopy(body, block.text, el);
      section.append(body);
    }
    for (const source of reference.tables || []) {
      const scroll = el("div", "geomancy-reference-scroll");
      scroll.setAttribute("tabindex", "0");
      scroll.setAttribute("role", "region");
      scroll.setAttribute("aria-label", source.title);
      const table = el("table", "geomancy-reference-table");
      table.append(el("caption", "geomancy-reference-caption", source.title));
      const head = el("thead"), headings = el("tr");
      for (const column of source.columns) {
        const cell = el("th", "", column);
        cell.setAttribute("scope", "col");
        headings.append(cell);
      }
      head.append(headings);
      const body = el("tbody");
      for (const values of source.rows) {
        const row = el("tr");
        for (const value of values) row.append(el("td", "", value));
        body.append(row);
      }
      table.append(head, body);
      scroll.append(table);
      section.append(scroll);
    }
    return section;
  }
  function builderSection(builder, {el, renderBuilder}) {
    if (builder?.kind !== "monster-infusions" || !builder.entry || !renderBuilder) return null;
    const widget = renderBuilder(builder);
    if (!widget) return null;
    const section = el("section", "geomancy-review-builder");
    const title = builder.title || "Material infusion builder";
    section.setAttribute("aria-label", title);
    section.append(el("p", "geomancy-eyebrow", "Interactive builder"), el("h2", "geomancy-builder-title", title));
    const picker = widget.querySelector(".monster-infusion-picker");
    if (picker) picker.open = true;
    section.append(widget);
    return section;
  }
  function copySection(target, label, value, className, el) {
    if (!value) return;
    const section = el("section", className);
    section.append(el("h3", "geomancy-rule-heading", label));
    appendCopy(section, value, el);
    target.append(section);
  }
  function appendQuestions(target, questions, el) {
    if (!questions?.length) return;
    const section = el("aside", "geomancy-questions");
    section.append(el("h3", "", "For V. to decide"));
    const list = el("ul", "rule-list");
    for (const question of questions) list.append(el("li", "", question));
    section.append(list);
    target.append(section);
  }
  function renderAbility(entry, target, {el, link}) {
    const data = entry.details;
    const wrap = el("div", "geomancy-review-entry geomancy-ability-proposal");
    const decision = el("div", "geomancy-decision");
    decision.append(badge(entry, el));
    if (data.category) decision.append(el("p", "geomancy-tradition", data.category));
    wrap.append(decision);
    if (data.source_ability) wrap.append(el("p", "geomancy-copy geomancy-source-ability", "Source ability: " + data.source_ability));
    copySection(wrap, "Full ability description", data.description, "geomancy-ability-description", el);
    copySection(wrap, "Proposed destination", data.proposed_destination, "geomancy-destination", el);
    authorNote(wrap, data.review_author_response, "V.'s note", "geomancy-author-response", el);
    copySection(wrap, "Proposal", data.review_decision, "geomancy-proposal", el);
    copySection(wrap, "Findings", data.findings, "geomancy-findings", el);
    if (data.source_creatures?.length) {
      const sources = el("section", "geomancy-source-creatures");
      sources.append(el("h3", "geomancy-rule-heading", "Source creatures"));
      const list = el("ul", "rule-list");
      for (const name of data.source_creatures) {
        const row = el("li");
        row.append(link(name, {section: "monsters", entry: name}, "text-link"));
        list.append(row);
      }
      sources.append(list);
      wrap.append(sources);
    }
    if (data.current_rules?.length) {
      const rules = el("section", "geomancy-current-rules");
      rules.append(el("h3", "geomancy-rule-heading", "Compare with current rules"));
      for (const rule of data.current_rules) {
        const row = el("p", "geomancy-related-spell");
        row.append(link(rule.name + (rule.feature ? " · " + rule.feature : ""),
          {section: rule.section, entry: rule.name, group: rule.group}, "text-link"));
        if (rule.notes) row.append(el("span", "", " — " + rule.notes));
        rules.append(row);
      }
      wrap.append(rules);
    }
    appendQuestions(wrap, data.review_questions, el);
    target.append(wrap);
  }
  function renderEntry(entry, target, {el, link, renderOriginal, renderBuilder}) {
    if (isAbility(entry)) return renderAbility(entry, target, {el, link});
    const data = entry.details || {};
    const wrap = el("div", "geomancy-review-entry");
    const decision = el("div", "geomancy-decision");
    decision.append(badge(entry, el));
    if (data.review_decision) appendCopy(decision, data.review_decision, el);
    else if (status(entry) === "unreviewed") decision.append(el("p", "geomancy-copy", "No author review has been recorded for this spell yet."));
    if (status(entry) === "source-missing" && data.draft_note) appendCopy(decision, data.draft_note, el);
    wrap.append(decision);
    if (data.review_origin) {
      const source = data.review_origin;
      const note = el("aside", "hex-review-origin");
      note.append(el("strong", "", data.review_kind === "hex-dependency" ? "★ Hex-dependent ability" : "Original hex"),
        el("p", "", source.feature + " · " + source.source),
        link("Open original · " + source.entry, {section: source.section, entry: source.entry, group: source.group}, "text-link"));
      wrap.append(note);
    }

    const builder = builderSection(data.review_builder, {el, renderBuilder});
    if (builder) wrap.append(builder);

    authorNote(wrap, data.review_author_verdict, "V.'s latest review", "geomancy-author-verdict", el);
    authorNote(wrap, data.review_conversion_verdict, "V.'s conversion review", "geomancy-conversion-verdict", el);
    authorNote(wrap, data.review_author_response,
      data.review_author_verdict || data.review_conversion_verdict ? "V.'s supplied wording" : "V.'s latest follow-up",
      "geomancy-author-response", el);

    const draft = conversion(entry);
    if (draft) {
      const proposal = el("section", "geomancy-conversion");
      proposal.setAttribute("aria-label", "Proposed spell conversion");
      proposal.append(el("p", "geomancy-eyebrow", "Proposed conversion · awaiting V."),
        el("h2", "geomancy-conversion-name", draft.name), el("p", "geomancy-tradition", draftLabel(entry)));
      const stats = el("dl", "stats geomancy-conversion-stats");
      for (const [key, label] of [["casting", "Casting time"], ["range", "Range"], ["duration", "Duration"], ["components", "Components"]]) {
        if (!draft[key]) continue;
        const field = el("div");
        field.append(el("dt", "", label), el("dd", "", draft[key]));
        stats.append(field);
      }
      proposal.append(stats);
      appendCopy(proposal, draft.effect, el);
      for (const [key, label] of [["higher_levels", "At higher spell levels"], ["upgrades", "Cantrip upgrades"]]) {
        if (draft[key]) {
          proposal.append(el("h3", "geomancy-rule-heading", label));
          appendCopy(proposal, draft[key], el);
        }
      }
      if (draft.design_notes) {
        const [notes, body] = disclosure("Drafting notes", "geomancy-drafting-notes", el);
        appendCopy(body, draft.design_notes, el);
        proposal.append(notes);
      }
      wrap.append(proposal);
    }
    if (data.review_reference) {
      const reference = referenceSection(data.review_reference, el);
      if (builder) {
        const [original, body] = disclosure("Original rules and full material reference", "geomancy-builder-reference", el);
        body.append(reference);
        wrap.append(original);
      } else wrap.append(reference);
    }
    appendQuestions(wrap, data.review_questions, el);
    if (data.review_related_spells?.length) {
      const related = el("div", "geomancy-related-spells");
      related.append(el("h3", "geomancy-rule-heading", "Compare with current rules"));
      for (const spell of data.review_related_spells) {
        const row = el("p", "geomancy-related-spell");
        row.append(link(spell.name, {section: "spells", entry: spell.name, group: spell.group}, "text-link"));
        if (spell.notes) row.append(el("span", "", " — " + spell.notes));
        related.append(row);
      }
      wrap.append(related);
    }
    const dependency = data.review_kind === "hex-dependency";
    const sourceLabel = dependency ? "Original ability · " + data.review_origin.feature
      : data.review_kind === "hex-conversion" ? "Original " + data.hex_tier + " hex · full rules and upgrades"
      : "Original source spell · " + levelText(data.level ?? data.lvl ?? "?");
    const [original, body] = disclosure(sourceLabel, "geomancy-source", el);
    original.open = dependency;
    const originalDetails = Object.fromEntries(Object.entries(data).filter(([key]) => key !== "review" && !key.startsWith("review_")));
    renderOriginal({...entry, details: originalDetails}, body);
    wrap.append(original);
    if (data.review) {
      const [review, body] = disclosure("V.'s original review", "geomancy-author-review", el);
      body.append(el("p", "geomancy-copy", data.review));
      wrap.append(review);
    }
    target.append(wrap);
  }
  function expandableList(rows, {el, link, entryRoute, renderDetails}) {
    const list = el("div", "comparison-list geomancy-comparison-list");
    for (const {section, entry} of rows) {
      const block = el("details", "comparison-entry geomancy-comparison-entry");
      const summary = el("summary", "comparison-heading geomancy-comparison-heading");
      const names = el("span", "geomancy-entry-names");
      names.append(el("span", "result-name", entry.name));
      const draft = conversion(entry);
      if (draft && draft.name !== entry.name) names.append(el("span", "geomancy-draft-name", "Draft: " + draft.name));
      const meta = el("span", "geomancy-entry-meta");
      if (isReview(entry)) meta.append(badge(entry, el));
      meta.append(el("span", "result-meta", isAbility(entry) ? abilityLabel(entry)
        : draftLabel(entry) || (entry.details?.review_kind === "hex-dependency"
        ? "★ " + entry.details.review_origin.entry : "Source " + levelText(entry.details?.level ?? entry.details?.lvl ?? "?"))));
      summary.append(names, meta);
      const body = el("div", "comparison-body");
      body.append(link(isAbility(entry) ? "Open proposal page" : entry.details?.review_kind === "hex-dependency"
        ? "Open ability review" : "Open spell page", entryRoute(section, entry), "comparison-open text-link"));
      renderDetails(entry, body);
      block.append(summary, body);
      list.append(block);
    }
    return list;
  }
  globalThis.GeomancyReview = Object.freeze({statuses, classes, status, title, isReview, conversion, sourceFlags, isAbility, kind, selectedKind, abilityLabel,
    selectedStatus, matches, counts, badge, draftLabel, renderEntry, expandableList});
})();
