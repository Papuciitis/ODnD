"use strict";

// Review feedback is a browser notebook. It never rewrites the rules catalog.
(() => {
  const storageKey = "vara.pending-review-feedback.v1";
  const backupKind = "vara.pending-review-feedback";
  const decisions = [["approved", "Approved"], ["rejected", "Rejected"], ["more-review", "More review"]];
  const views = new Set();
  let records = new Map(), snapshot = null, unreadableSnapshot = false, storageError = "", sequence = 0;
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const identity = entry => ({source: entry.source || "", group: entry.group || "", name: entry.name});
  const key = entry => JSON.stringify([entry.source || "", entry.group || "", entry.name]);
  const fields = (value, allowed) => Object.keys(value).every(field => allowed.includes(field));

  function validateBackup(value) {
    if (!object(value) || !fields(value, ["kind", "version", "records"]) || value.kind !== backupKind
      || value.version !== 1 || !Array.isArray(value.records)) throw new Error("Choose a Pending reviews backup JSON file (version 1).");
    const next = new Map();
    for (const row of value.records) {
      if (!object(row) || !fields(row, ["source", "group", "name", "decision", "notes"])) throw new Error("The backup contains unsupported record fields.");
      if (["source", "group", "name"].some(field => typeof row[field] !== "string") || !row.name.trim()) throw new Error("Every backup record needs a text source, group and name identity.");
      if (row.decision !== "" && !decisions.some(([decision]) => decision === row.decision)) throw new Error("The backup contains an invalid review decision.");
      if (typeof row.notes !== "string") throw new Error("Backup notes must be plain text.");
      const id = key(row);
      if (next.has(id)) throw new Error("The backup repeats a review identity.");
      // Copy only validated scalar fields; never merge arbitrary imported objects.
      next.set(id, {...identity(row), decision: row.decision, notes: row.notes});
    }
    return next;
  }
  function backup() {
    return {kind: backupKind, version: 1, records: [...records.values()].map(row => ({...row}))};
  }
  const exportJson = () => JSON.stringify(backup(), null, 2) + "\n";
  const get = entry => ({...(records.get(key(entry)) || {...identity(entry), decision: "", notes: ""})});
  const saveWarning = "This browser could not save your review feedback. Export a backup before closing this page.";

  try {
    if (!globalThis.localStorage) throw new Error("Browser storage unavailable");
    snapshot = globalThis.localStorage.getItem(storageKey);
    if (snapshot) records = validateBackup(JSON.parse(snapshot));
  } catch (_) {
    unreadableSnapshot = Boolean(snapshot);
    storageError = "Saved review feedback could not be loaded in this browser. Export any new notes before closing this page.";
  }

  function publish() {
    for (const view of views) {
      if (view.node.isConnected === false) { views.delete(view); continue; }
      view.refresh();
    }
  }
  function observe(node, refresh) {
    views.add({node, refresh});
    refresh();
  }
  function commit(change) {
    let storage;
    try {
      storage = globalThis.localStorage;
      if (!storage) throw new Error("Browser storage unavailable");
      const current = storage.getItem(storageKey);
      if (current !== snapshot) {
        const external = current ? validateBackup(JSON.parse(current)) : new Map();
        records = new Map([...records, ...external]);
        snapshot = current;
        unreadableSnapshot = false;
      } else if (unreadableSnapshot) {
        // A malformed saved file must not be overwritten by a fresh notebook.
        throw new Error("Saved review feedback is unreadable");
      }
    } catch (_) { storage = null; }
    change();
    try {
      if (!storage) throw new Error("Browser storage unavailable");
      const serialized = exportJson();
      storage.setItem(storageKey, serialized);
      snapshot = serialized;
      storageError = "";
    } catch (_) { storageError = saveWarning; }
    publish();
  }
  function update(entry, patch) {
    commit(() => records.set(key(entry), {...get(entry), ...patch}));
  }
  function importBackup(value) {
    const incoming = validateBackup(value); // Validate every row before any change.
    commit(() => { for (const [id, row] of incoming) records.set(id, row); });
    return {imported: incoming.size, saved: !storageError};
  }
  function statusNode(el, className) {
    const node = el("p", className);
    node.setAttribute("role", "status");
    node.setAttribute("aria-live", "polite");
    return node;
  }
  function render(entry, {el}) {
    const root = el("section", "review-feedback");
    root.setAttribute("aria-label", "Your review of " + entry.name);
    const prefix = "review-feedback-" + (++sequence);
    const group = el("fieldset", "review-feedback-decisions");
    group.append(el("legend", "", "Your review"));
    const hint = el("p", "review-feedback-hint", "Choose one decision; click it again to clear.");
    hint.id = prefix + "-hint";
    group.setAttribute("aria-describedby", hint.id);
    const inputs = [];
    for (const [decision, title] of decisions) {
      const label = el("label", "review-feedback-choice");
      const input = el("input");
      input.type = "checkbox";
      input.value = decision;
      input.id = prefix + "-" + decision;
      label.setAttribute("for", input.id);
      label.append(input, el("span", "", title));
      input.addEventListener("change", () => update(entry, {decision: input.checked ? decision : ""}));
      inputs.push(input);
      group.append(label);
    }
    const label = el("label", "review-feedback-notes-label", "Review notes");
    const textarea = el("textarea", "review-feedback-notes");
    textarea.id = prefix + "-notes";
    textarea.rows = 4;
    textarea.placeholder = "Add questions, changes or reasons for your decision…";
    label.setAttribute("for", textarea.id);
    textarea.addEventListener("input", () => update(entry, {notes: textarea.value}));
    const saved = statusNode(el, "review-feedback-save-status");
    root.append(group, hint, label, textarea, saved);
    observe(root, () => {
      const row = get(entry);
      for (const input of inputs) input.checked = row.decision === input.value;
      if (textarea.value !== row.notes) textarea.value = row.notes;
      saved.textContent = storageError || "Saved in this browser. Use Export backup to share or keep a copy.";
      saved.className = "review-feedback-save-status" + (storageError ? " review-feedback-error" : "");
    });
    return root;
  }
  function download(text, el) {
    const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
    const anchor = el("a");
    anchor.href = url;
    anchor.download = "pending-review-feedback.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function toolbar(entries, {el}) {
    const root = el("aside", "review-feedback-toolbar");
    root.setAttribute("aria-label", "Review feedback backups");
    root.append(el("h2", "", "Your decisions & notes"), el("p", "review-feedback-hint",
      "Decisions and notes autosave in this browser. Export a backup to keep or share them, then Import backup on another browser. Your feedback does not change the published rules or their review status."));
    const actions = el("div", "review-feedback-actions");
    const exportButton = el("button", "button-link", "Export backup");
    exportButton.type = "button";
    const importLabel = el("label", "review-feedback-import-label", "Import backup");
    const file = el("input", "review-feedback-import");
    file.type = "file";
    file.accept = ".json,application/json";
    file.id = "review-feedback-import-" + (++sequence);
    importLabel.setAttribute("for", file.id);
    const policy = el("p", "review-feedback-hint", "Import merges records. For the same source, group and name, the imported decision and notes replace this browser’s version. Other records are kept.");
    const status = statusNode(el, "review-feedback-backup-status");
    let message = "";
    exportButton.addEventListener("click", () => {
      try { download(exportJson(), el); message = "Backup exported. Share the JSON file to pass on your feedback."; }
      catch (_) { message = "This browser could not download the backup. Try a browser that allows file downloads."; }
      publish();
    });
    file.addEventListener("change", async () => {
      const selected = file.files?.[0];
      if (!selected) return;
      try {
        const result = importBackup(JSON.parse(await selected.text()));
        message = "Imported " + result.imported + " review record" + (result.imported === 1 ? "." : "s.");
      } catch (error) { message = "Could not import backup: " + error.message; }
      file.value = "";
      publish();
    });
    actions.append(exportButton, importLabel, file);
    root.append(actions, policy, status);
    const known = new Set(entries.map(key));
    observe(root, () => {
      const unknown = [...records.keys()].filter(id => !known.has(id)).length;
      const retained = unknown ? unknown + " record" + (unknown === 1 ? " is" : "s are") + " not on this page and will be kept in exports." : "";
      status.textContent = [message, storageError, retained].filter(Boolean).join(" ");
      status.className = "review-feedback-backup-status" + (storageError ? " review-feedback-error" : "");
    });
    return root;
  }

  globalThis.ReviewFeedback = Object.freeze({render, toolbar, get, backup, exportJson, importBackup,
    get storageError() { return storageError; }});
})();
