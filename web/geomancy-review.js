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
  const authorDecisions = Object.freeze({"approved": "Approved", "rejected": "Rejected", "more-review": "More review"});
  const cardPreparers = new WeakMap();
  const status = entry => statuses.some(([key]) => key === entry.details?.review_status)
    ? entry.details.review_status : "unreviewed";
  const title = entry => statuses.find(([key]) => key === status(entry))[2];
  const conversion = entry => entry.details?.review_conversion;
  const proposedClasses = entry => [].concat(conversion(entry)?.magic_class ?? []);
  const isAbility = entry => entry.details?.kind === "ability-proposal";
  const kind = entry => entry.details?.review_kind === "rule-question" ? "questions"
    : isAbility(entry) || entry.details?.review_kind === "hex-dependency" ? "abilities" : "spells";
  const selectedKind = params => ["spells", "abilities", "questions"].includes(params.kind) ? params.kind : "all";
  const abilityLabel = entry => [entry.details?.category, entry.details?.proposed_destination].filter(Boolean).join(" · ");
  const isReview = entry => Object.hasOwn(entry.details || {}, "review_status");
  const levelText = value => value === "Unspecified" ? "Level unspecified" : String(value) === "0" ? "Cantrip" : "Level " + value;
  function selectedStatus(entries, params) {
    return entries.some(entry => status(entry) === params.review) ? params.review : "all";
  }
  function origins(entries) {
    const sources = new Map();
    for (const entry of entries) {
      const source = entry.details?.review_origin;
      if (kind(entry) !== "questions" || !source?.entryId || sources.has(source.entryId)) continue;
      sources.set(source.entryId, {id: source.entryId,
        label: [source.collection || source.section, source.entry, source.group].filter(Boolean).join(" · ")});
    }
    return [...sources.values()].sort((left, right) => left.label.localeCompare(right.label, undefined, {numeric: true, sensitivity: "base"}));
  }
  function matches(entry, params) {
    return (params.review === "all" || !params.review || status(entry) === params.review)
      && (selectedKind(params) === "all" || kind(entry) === params.kind)
      && (!params.origin || kind(entry) === "questions" && entry.details.review_origin?.entryId === params.origin)
      && (!params.proposed || proposedClasses(entry).includes(params.proposed));
  }
  function counts(entries) {
    return statuses.map(([key, label]) => ({key, label, count: entries.filter(entry => status(entry) === key).length}));
  }
  function badge(entry, el) {
    return el("span", "geomancy-status geomancy-status-" + status(entry), title(entry));
  }
  function draftLabel(entry) {
    const draft = conversion(entry);
    return draft ? proposedClasses(entry).join(" / ") + " · " + levelText(draft.level) : "";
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
  function feedbackNote(target, feedback, el) {
    if (!feedback) return;
    const decision = authorDecisions[feedback.decision];
    if (!decision && !feedback.notes?.trim()) return;
    const note = el("aside", "geomancy-author-response");
    note.setAttribute("aria-label", "Author review");
    note.append(el("h3", "geomancy-rule-heading", "Author review"));
    if (decision) note.append(el("p", "geomancy-copy", decision));
    appendCopy(note, feedback.notes, el);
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
  function appendConversion(target, entry, el) {
    const draft = conversion(entry);
    if (!draft) return;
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
    for (const [key, label] of [["higher_levels", "At higher spell levels"], ["upgrades", "Upgrades"]]) {
      if (draft[key]) {
        const list=key==="upgrades"&&typeof draft[key]==="object"&&!Array.isArray(draft[key])?draft[key]:null;
        proposal.append(el("h3", "geomancy-rule-heading", list?.meta?.name||label));
        if(list){
          appendCopy(proposal,list.meta?.desc,el);
          for(const item of list.items||[]){
            proposal.append(el("h4","geomancy-rule-heading",item.name));
            appendCopy(proposal,item.desc,el);
          }
        }else appendCopy(proposal, draft[key], el);
      }
    }
    if (draft.design_notes) {
      const [notes, body] = disclosure("Drafting notes", "geomancy-drafting-notes", el);
      appendCopy(body, draft.design_notes, el);
      proposal.append(notes);
    }
    target.append(proposal);
  }
  function renderAbility(entry, target, {el, link}) {
    const data = entry.details;
    const wrap = el("div", "geomancy-review-entry geomancy-ability-proposal");
    const decision = el("div", "geomancy-decision");
    decision.append(badge(entry, el));
    if (data.category) decision.append(el("p", "geomancy-tradition", data.category));
    wrap.append(decision);
    feedbackNote(wrap, data.author_feedback, el);
    if (data.source_ability) wrap.append(el("p", "geomancy-copy geomancy-source-ability", "Source ability: " + data.source_ability));
    copySection(wrap, "Full ability description", data.description, "geomancy-ability-description", el);
    copySection(wrap, "Proposed destination", data.proposed_destination, "geomancy-destination", el);
    authorNote(wrap, data.review_author_response, "V.'s note", "geomancy-author-response", el);
    copySection(wrap, "Proposal", data.review_decision, "geomancy-proposal", el);
    appendConversion(wrap, entry, el);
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
  function sourceLink(text, url, el) {
    const node = el("a", "text-link", text);
    // Imported source text is data; only web URLs are navigable references.
    if (/^https?:\/\//i.test(url || "")) {
      node.href = url;
      node.target = "_blank";
      node.rel = "noopener noreferrer";
    }
    return node;
  }
  function coverage(report, {el, link}) {
    if (!report) return null;
    const [root, body] = disclosure("Spreadsheet coverage · " + report.named + " named spells checked", "spreadsheet-coverage", el);
    const unmatched = report.imported ? report.unmatched + " without another site version to compare. "
      : report.unmatched + " spreadsheet-only or without a confirmed match. ";
    body.append(el("p", "geomancy-copy", report.named + " named spells checked: " + report.matched + " overlap or candidate comparisons with current site rules; "
      + unmatched + report.incomplete_rows.length + " incomplete unnamed row(s)."));
    if (report.imported) body.append(el("p", "geomancy-copy", report.imported + " worksheet spells added to the spell list. "
      + report.missing + " named worksheet spells missing from the spell list. Open an added spell below to read or use its current rules."));
    if (report.source_issues) body.append(el("p", "geomancy-copy", report.source_issues
      + (report.source_issues === 1 ? " named worksheet spell needs" : " named worksheet spells need") + " source review."));
    if (report.possible) body.append(el("p", "geomancy-copy", report.possible + " worksheet rows have possible counterparts in the spell list."));
    body.append(el("p", "geomancy-copy", "The table lists every named worksheet row, with links to current spells and comparisons still in Pending reviews."));
    const scroll = el("div", "geomancy-reference-scroll");
    scroll.setAttribute("tabindex", "0");
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", "Spreadsheet spell coverage");
    const table = el("table", "geomancy-reference-table spreadsheet-coverage-table");
    table.append(el("caption", "geomancy-reference-caption", "Spreadsheet spell coverage"));
    const head = el("thead"), headings = el("tr");
    for (const label of ["Worksheet row", "Spell", "Class / level", "Current site match"]) {
      const cell = el("th", "", label); cell.setAttribute("scope", "col"); headings.append(cell);
    }
    head.append(headings);
    const rows = el("tbody");
    for (const record of report.rows) {
      const row = el("tr"), source = el("td"), name = el("td"), classification = el("td"), matches = el("td");
      source.append(sourceLink("Row " + record.row, record.url, el));
      if (record.review) name.append(link(record.name, {section: "geomancy-review", entry: record.review.name, group: record.review.group}, "text-link"));
      else name.append(el("span", "", record.name));
      classification.append(el("span", "", record.magic_class + " / " + record.level));
      for (const match of record.matches) {
        const current = el("p");
        current.append(link(match.name + " · " + match.group, {section: "spells", entry: match.name, group: match.group}, "text-link"));
        matches.append(current);
      }
      for (const added of record.imported || []) matches.append(link("Added to spell list · " + added.name,
        {section: "spells", entry: added.name, group: added.group}, "text-link"));
      if (!record.matches.length && !record.imported?.length) matches.append(el("span", "", "No confirmed site match"));
      const decision = authorDecisions[record.author_decision];
      if (decision) matches.append(el("p", "spreadsheet-match-note", decision + " comparison"));
      if (record.source_issues?.length) matches.append(el("strong", "", record.review ? "Source needs review" : "Source issues recorded"));
      if (record.possible) matches.append(el("strong", "", record.review ? "Possible overlap — confirm spell identity" : "Possible overlap"));
      if (record.match_note) matches.append(el("p", "spreadsheet-match-note", record.match_note));
      row.append(source, name, classification, matches); rows.append(row);
    }
    table.append(head, rows); scroll.append(table); body.append(scroll);
    for (const row of report.incomplete_rows) body.append(el("p", "geomancy-copy", "Row " + row.row + ": no spell name. Supplied fields: "
      + Object.entries(row.cells).map(([key, value]) => key + " = " + value).join("; ") + ". Preserved in the workbook snapshot."));
    return root;
  }
  function renderSpreadsheet(entry, target, {el, link, renderOriginal, resolveSpell}) {
    const data = entry.details, source = data.review_spreadsheet;
    const wrap = el("div", "geomancy-review-entry spreadsheet-comparison");
    wrap.append(badge(entry, el));
    feedbackNote(wrap, data.author_feedback, el);
    if (data.review_match_certainty === "possible") wrap.append(el("p", "geomancy-copy", "Possible overlap — confirm spell identity before choosing a version."));
    appendCopy(wrap, data.review_decision, el);
    authorNote(wrap, data.review_source_issues?.join("\n\n"), "Source issues to resolve", "geomancy-questions", el);
    if (data.review_match_note) copySection(wrap, "Why these versions are compared", data.review_match_note, "spreadsheet-match-note", el);
    const columns = el("div", "spreadsheet-comparison-columns");
    const original = el("section", "spreadsheet-version");
    original.append(el("h2", "geomancy-rule-heading", "Spreadsheet version"),
      el("p", "geomancy-copy", (source.original_file || source.file) + " · " + source.sheet + " · Row " + source.row),
      sourceLink("Open worksheet row " + source.row, source.url, el));
    const fields = {A: "magic_class", B: "level", D: "type", E: "casting", F: "components", G: "range", H: "duration",
      I: "effect", J: "higher_levels", K: "passive", L: "upgrades", M: "creatures_displayed"};
    const details = Object.fromEntries(Object.entries({...source.cells, ...source.formatted_cells}).filter(([column]) => column !== "C")
      .map(([column, value]) => [fields[column] || source.headers[column] || column, value]));
    original.append(el("h3", "", source.cells.C));
    for (const added of data.review_imported_spells || []) original.append(link("Open added spell · " + added.name,
      {section: "spells", entry: added.name, group: added.group}, "text-link"));
    renderOriginal({...entry, details}, original);
    const current = el("section", "spreadsheet-version");
    current.append(el("h2", "geomancy-rule-heading", "Current site version"));
    for (const reference of data.review_current_spells) {
      const section = el("section", "spreadsheet-current-spell");
      section.append(el("h3", "", reference.name + " · " + reference.group),
        link("Open current spell", {section: "spells", entry: reference.name, group: reference.group}, "text-link"));
      const spell = resolveSpell?.(reference);
      if (spell) {
        renderOriginal(spell, section);
        if (spell.details?.summons?.length) {
          const creatures = el("section", "spreadsheet-summon-references");
          creatures.append(el("h3", "geomancy-rule-heading", spell.details.summon_label || "Summoned creatures"));
          for (const creature of spell.details.summons) {
            const row = el("div", "spreadsheet-summon-reference");
            const title = creature.label && creature.label !== creature.monster ? creature.label + " · " + creature.monster : creature.monster;
            row.append(link(title, {section: "monsters", entry: creature.monster, entryId: creature.entryId}, "text-link"));
            if (creature.notes) appendCopy(row, creature.notes, el);
            creatures.append(row);
          }
          section.append(creatures);
        }
      }
      else section.append(el("p", "geomancy-copy", "The current spell is unavailable. Reload the page or open the current spell link."));
      current.append(section);
    }
    columns.append(original, current); wrap.append(columns);
    if (data.review_related_reviews?.length) {
      const related = el("aside", "geomancy-related-spells");
      related.append(el("h3", "geomancy-rule-heading", "Other pending decisions for this spell"));
      for (const review of data.review_related_reviews) related.append(link(review.name + " · " + review.group,
        {section: "geomancy-review", entry: review.name, group: review.group}, "text-link"));
      wrap.append(related);
    }
    target.append(wrap);
  }
  function renderRuleQuestion(entry, target, {el, link, renderOriginal, renderSummons, resolveRule}) {
    const data = entry.details, origin = data.review_origin;
    const wrap = el("div", "geomancy-review-entry geomancy-rule-question");
    const decision = el("div", "geomancy-decision");
    decision.append(badge(entry, el));
    appendCopy(decision, data.review_decision, el);
    wrap.append(decision);
    feedbackNote(wrap, data.author_feedback, el);
    appendQuestions(wrap, data.review_questions, el);
    if (data.review_target_missing) {
      wrap.append(el("p", "geomancy-copy", "This rule is no longer in the current compendium. The question is retained for review; no rule has been restored."));
      target.append(wrap);
      return;
    }
    const context = el("section", "geomancy-rule-context");
    context.append(el("h2", "geomancy-rule-heading", "Current rules"),
      link("Open current rule · " + origin.entry,
        {section: origin.section, entry: origin.entry, group: origin.group, entryId: origin.entryId}, "text-link"));
    if (origin.collection) context.append(el("p", "result-meta", origin.collection + " · " + origin.source));
    const current = resolveRule?.(origin);
    if (current) {
      renderOriginal(current, context, origin.section);
      const summons = renderSummons?.(entry);
      if (summons) context.append(summons);
    } else context.append(el("p", "geomancy-copy", "The current rule is unavailable. Follow its source link to check its latest wording."));
    wrap.append(context);
    target.append(wrap);
  }
  function renderEntry(entry, target, {el, link, renderOriginal, renderBuilder, renderSummons, resolveSpell, resolveRule}) {
    if (entry.details?.review_kind === "rule-question") return renderRuleQuestion(entry, target, {el, link, renderOriginal, renderSummons, resolveRule});
    if (entry.details?.review_kind === "spreadsheet-comparison") return renderSpreadsheet(entry, target, {el, link, renderOriginal, resolveSpell});
    if (isAbility(entry)) return renderAbility(entry, target, {el, link});
    const data = entry.details || {};
    const wrap = el("div", "geomancy-review-entry");
    const decision = el("div", "geomancy-decision");
    decision.append(badge(entry, el));
    if (data.review_decision) appendCopy(decision, data.review_decision, el);
    else if (status(entry) === "unreviewed" && !data.author_feedback?.decision && !data.author_feedback?.notes?.trim()) {
      decision.append(el("p", "geomancy-copy", "No author review has been recorded for this spell yet."));
    }
    if (status(entry) === "source-missing" && data.draft_note) appendCopy(decision, data.draft_note, el);
    wrap.append(decision);
    feedbackNote(wrap, data.author_feedback, el);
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

    appendConversion(wrap, entry, el);
    if (data.review_reference) {
      const reference = referenceSection(data.review_reference, el);
      if (builder) {
        const [original, body] = disclosure("Original rules and full material reference", "geomancy-builder-reference", el);
        body.append(reference);
        wrap.append(original);
      } else wrap.append(reference);
    }
    if (data.summons?.length && !data.review_builder) {
      const summons = renderSummons?.(entry);
      if (summons) wrap.append(summons);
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
    const originalDetails = Object.fromEntries(Object.entries(data).filter(([key]) =>
      key !== "review" && key !== "author_feedback" && !key.startsWith("review_")));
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
      meta.append(el("span", "result-meta", entry.details?.review_kind === "rule-question" ? "Rule questions · " + entry.details.review_origin.collection
        : entry.details?.review_kind === "spreadsheet-comparison" ? "Spreadsheet vs current rules · row " + entry.details.review_spreadsheet.row
        : isAbility(entry) ? abilityLabel(entry)
        : draftLabel(entry) || (entry.details?.review_kind === "hex-dependency"
        ? "★ " + entry.details.review_origin.entry : "Source " + levelText(entry.details?.level ?? entry.details?.lvl ?? "?"))));
      summary.append(names, meta);
      let prepared = false;
      const prepare = () => {
        if (prepared) return;
        const body = el("div", "comparison-body");
        body.append(link(entry.details?.review_kind === "rule-question" ? "Open rule questions" : isAbility(entry) ? "Open proposal page" : entry.details?.review_kind === "hex-dependency"
          ? "Open ability review" : "Open spell page", entryRoute(section, entry), "comparison-open text-link"));
        renderDetails(entry, body);
        block.append(body);
        prepared = true;
      };
      cardPreparers.set(block, prepare);
      block.addEventListener("toggle", () => { if (block.open) prepare(); });
      block.append(summary);
      list.append(block);
    }
    return list;
  }
  function prepareForPrint(root) {
    cardPreparers.get(root)?.();
    for (const card of root?.querySelectorAll?.(".geomancy-comparison-entry") || []) cardPreparers.get(card)?.();
  }
  globalThis.GeomancyReview = Object.freeze({statuses, classes, status, title, isReview, conversion, sourceFlags, isAbility, kind, selectedKind, abilityLabel,
    selectedStatus, origins, matches, counts, badge, draftLabel, renderEntry, expandableList, prepareForPrint, coverage});
})();
