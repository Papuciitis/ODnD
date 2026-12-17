"use strict";

// Review feedback is a browser notebook. It never rewrites the rules catalog.
(() => {
  const storageKey = "vara.pending-review-feedback.v1";
  const backupKind = "vara.pending-review-feedback";
  const decisions = [["approved", "Approved"], ["rejected", "Rejected"], ["more-review", "More review"]];
  const views = new Set();
  let records = new Map(), requests = new Map(), snapshot = null, unreadableSnapshot = false, storageError = "", sequence = 0, resetGeneration = 0, resetId = "";
  const unsavedRecords = new Map(), unsavedRequests = new Map();
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const identity = entry => ({source: entry.source || "", group: entry.group || "", name: entry.name});
  const key = entry => JSON.stringify([entry.source || "", entry.group || "", entry.name]);
  const fields = (value, allowed) => Object.keys(value).every(field => allowed.includes(field));
  const requestKey = row => JSON.stringify([row.section, row.entryId]);
  const requestIdentity = (section, entry) => ({section,
    entryId: entry.entryId || globalThis.RuleIdentity?.entryId(section, entry)
      || JSON.stringify([section, entry.group || "", entry.name]), ...identity(entry)});
  const getRequest = (section, entry) => ({...(requests.get(requestKey(requestIdentity(section, entry)))
    || {...requestIdentity(section, entry), requested: false, notes: ""})});

  function validateBackup(value) {
    if (!object(value) || value.kind !== backupKind || ![1, 2].includes(value.version)
      || !fields(value, value.version === 1 ? ["kind", "version", "records"] : ["kind", "version", "records", "requests"])
      || !Array.isArray(value.records) || value.version === 2 && !Array.isArray(value.requests)) {
      throw new Error("Choose a Dev JSON or Pending reviews backup JSON file (version 1 or 2).");
    }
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
    const nextRequests = new Map();
    for (const row of value.version === 2 ? value.requests : []) {
      if (!object(row) || !fields(row, ["section", "entryId", "source", "group", "name", "requested", "notes"])
        || ["section", "entryId", "source", "group", "name", "notes"].some(field => typeof row[field] !== "string")
        || ["section", "entryId", "name"].some(field => !row[field].trim()) || typeof row.requested !== "boolean") {
        throw new Error("Every review request needs a text section, entry identity and notes, and a checked or cleared request.");
      }
      const id = requestKey(row);
      if (nextRequests.has(id)) throw new Error("The backup repeats a review request identity.");
      nextRequests.set(id, {section: row.section, entryId: row.entryId, ...identity(row), requested: row.requested, notes: row.notes});
    }
    return {records: next, requests: nextRequests};
  }
  function readStored(serialized) {
    // The marker is browser-only metadata. Downloads keep the public v2 format.
    const {resetId: savedResetId = "", ...notebook} = JSON.parse(serialized);
    if (typeof savedResetId !== "string") throw new Error("Invalid saved reset marker");
    return {...validateBackup(notebook), resetId: savedResetId};
  }
  function backup() {
    try { synchronize(); } catch (_) { storageError = saveWarning; }
    return {kind: backupKind, version: 2, records: [...records.values()].map(row => ({...row})),
      requests: [...requests.values()].map(row => ({...row}))};
  }
  const exportJson = () => JSON.stringify(backup(), null, 2) + "\n";
  const get = entry => ({...(records.get(key(entry)) || {...identity(entry), decision: "", notes: ""})});
  const saveWarning = "This browser could not save your review feedback. Export a backup before closing this page.";

  try {
    if (!globalThis.localStorage) throw new Error("Browser storage unavailable");
    snapshot = globalThis.localStorage.getItem(storageKey);
    if (snapshot) ({records, requests, resetId} = readStored(snapshot));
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
  function clearNotebook() {
    records.clear(); requests.clear();
    unsavedRecords.clear(); unsavedRequests.clear();
    unreadableSnapshot = false;
    resetGeneration++;
  }
  function synchronize() {
    const storage = globalThis.localStorage;
    if (!storage) throw new Error("Browser storage unavailable");
    const current = storage.getItem(storageKey);
    if (current !== snapshot) {
      if (current === null) {
        clearNotebook();
        resetId = "";
        storageError = "";
        snapshot = null;
        return storage;
      }
      const external = readStored(current);
      if (external.resetId !== resetId) {
        clearNotebook();
        resetId = external.resetId;
        storageError = "";
      }
      // Include other tabs without discarding changes this tab could not save.
      for (const [local, incoming, unsaved] of [[records, external.records, unsavedRecords], [requests, external.requests, unsavedRequests]]) {
        for (const [id, row] of incoming) {
          const merged = {...row};
          for (const field of unsaved.get(id) || []) merged[field] = local.get(id)[field];
          local.set(id, merged);
        }
      }
      snapshot = current;
      unreadableSnapshot = false;
    } else if (unreadableSnapshot) throw new Error("Saved review feedback is unreadable");
    return storage;
  }
  function markUnsaved(pending, id, patch) {
    pending.set(id, new Set([...(pending.get(id) || []), ...Object.keys(patch)]));
  }
  function commit(change, allowAfterReset = false, expectedGeneration) {
    let storage;
    const generation = resetGeneration;
    try { storage = synchronize(); } catch (_) { storage = null; }
    // Ignore a pending DOM edit made against the notebook that was just reset.
    if (expectedGeneration !== undefined && expectedGeneration !== resetGeneration
      || !allowAfterReset && generation !== resetGeneration) { publish(); return false; }
    change();
    try {
      if (!storage) throw new Error("Browser storage unavailable");
      const serialized = JSON.stringify({...backup(), ...(resetId ? {resetId} : {})}, null, 2) + "\n";
      storage.setItem(storageKey, serialized);
      snapshot = serialized;
      storageError = "";
      unsavedRecords.clear(); unsavedRequests.clear();
    } catch (_) { storageError = saveWarning; }
    publish();
    return true;
  }
  function update(entry, patch) {
    commit(() => { records.set(key(entry), {...get(entry), ...patch}); markUnsaved(unsavedRecords, key(entry), patch); });
  }
  function updateRequest(section, entry, patch) {
    commit(() => {
      const row = {...getRequest(section, entry), ...requestIdentity(section, entry), ...patch};
      requests.set(requestKey(row), row); markUnsaved(unsavedRequests, requestKey(row), patch);
    });
  }
  function importBackup(value, expectedGeneration) {
    const incoming = validateBackup(value); // Validate every row before any change.
    const applied = commit(() => {
      for (const [id, row] of incoming.records) { records.set(id, row); markUnsaved(unsavedRecords, id, row); }
      for (const [id, row] of incoming.requests) { requests.set(id, row); markUnsaved(unsavedRequests, id, row); }
    }, true, expectedGeneration);
    return {imported: applied ? incoming.records.size + incoming.requests.size : 0, saved: !storageError};
  }
  function resetNotebook() {
    if (!globalThis.confirm("Reset Dev JSON? This clears all saved review decisions, requests and notes in this browser. Download Dev JSON first if you want a backup.")) return null;
    try {
      if (!globalThis.localStorage) throw new Error("Browser storage unavailable");
      const nextResetId = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
      const serialized = JSON.stringify({kind: backupKind, version: 2, records: [], requests: [], resetId: nextResetId}, null, 2) + "\n";
      // One atomic write also notifies tabs when the old notebook was empty.
      globalThis.localStorage.setItem(storageKey, serialized);
      clearNotebook();
      resetId = nextResetId;
      snapshot = serialized;
      storageError = "";
      return "Feedback reset complete. All saved decisions, requests and notes were cleared.";
    } catch (_) {
      storageError = "This browser could not reset Dev JSON. Your feedback has been kept. Try again when browser storage is available.";
      return "";
    }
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
      saved.textContent = storageError || "Saved in this browser. Use Dev JSON to share or keep a copy.";
      saved.className = "review-feedback-save-status" + (storageError ? " review-feedback-error" : "");
    });
    return root;
  }
  function download(text, el) {
    const url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
    const anchor = el("a");
    anchor.href = url;
    anchor.download = "odnd-dev-feedback.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function devToolbar({el}) {
    const root = el("div", "dev-feedback-tools");
    const button = el("button", "dev-feedback-export", "Dev JSON");
    button.type = "button";
    button.title = "Download all review requests, decisions and notes saved in this browser";
    const reset = el("button", "dev-feedback-export dev-feedback-reset", "Reset");
    reset.type = "button";
    reset.title = "Reset Dev JSON: clear saved review decisions, requests and notes";
    reset.setAttribute("aria-label", "Reset Dev JSON");
    const status = statusNode(el, "dev-feedback-status sr-only");
    let message = "", showStatus = false;
    reset.addEventListener("click", () => {
      const result = resetNotebook();
      if (result === null) return;
      message = result;
      showStatus = Boolean(result);
      publish();
    });
    button.addEventListener("click", () => {
      showStatus = false;
      try {
        download(exportJson(), el);
        message = "Dev JSON downloaded with all saved requests, decisions and notes.";
      } catch (_) { message = "This browser could not download Dev JSON. Try a browser that allows downloads."; showStatus = true; }
      publish();
    });
    root.append(button, reset, status);
    observe(root, () => {
      status.textContent = storageError || message;
      status.className = "dev-feedback-status" + (storageError ? " review-feedback-error" : showStatus ? "" : " sr-only");
    });
    return root;
  }
  function renderRequest(section, entry, {el}) {
    const root = el("div", "review-request");
    const prefix = "review-request-" + (++sequence);
    const label = el("label", "review-feedback-choice");
    const input = el("input"); input.type = "checkbox"; input.id = prefix;
    label.setAttribute("for", prefix); label.append(input, el("span", "", "Bring into review"));
    const edit = el("button", "button-link review-request-edit", "Edit note"); edit.type = "button";
    const dialog = el("dialog", "review-request-dialog");
    const heading = el("h2", "", "Request review of " + entry.name); heading.id = prefix + "-title";
    dialog.setAttribute("aria-labelledby", heading.id);
    const hint = el("p", "review-feedback-hint", "Add an optional note for Pending reviews. Save the request, then share it using Dev JSON.");
    const noteLabel = el("label", "review-feedback-notes-label", "Note for Pending reviews (optional)");
    const textarea = el("textarea", "review-feedback-notes"); textarea.id = prefix + "-note";
    textarea.rows = 4; textarea.autofocus = true; noteLabel.setAttribute("for", textarea.id);
    const actions = el("div", "review-feedback-actions");
    const save = el("button", "review-request-save", "Save request"); save.type = "button";
    const cancel = el("button", "button-link", "Cancel"); cancel.type = "button";
    const saved = statusNode(el, "review-request-status review-feedback-save-status");
    const close = () => {
      if (dialog.close) dialog.close(); else dialog.open = false;
      input.checked = getRequest(section, entry).requested;
    };
    globalThis.PopupDismissal?.bind(dialog,{dismiss:close});
    const open = () => {
      try { synchronize(); } catch (_) { storageError = saveWarning; }
      requestGeneration = resetGeneration;
      textarea.value = getRequest(section, entry).notes;
      if (dialog.showModal) dialog.showModal(); else dialog.open = true;
      publish();
    };
    input.addEventListener("change", () => {
      if (input.checked) open(); else updateRequest(section, entry, {requested: false});
    });
    edit.addEventListener("click", open);
    cancel.addEventListener("click", close);
    dialog.addEventListener("cancel", () => { input.checked = getRequest(section, entry).requested; });
    dialog.addEventListener("close", () => { input.checked = getRequest(section, entry).requested; });
    save.addEventListener("click", () => {
      const notes = textarea.value;
      close(); updateRequest(section, entry, {requested: true, notes});
    });
    actions.append(save, cancel); dialog.append(heading, hint, noteLabel, textarea, actions);
    root.append(label, edit, saved, dialog);
    let requestGeneration = resetGeneration;
    observe(root, () => {
      if (requestGeneration !== resetGeneration) {
        requestGeneration = resetGeneration;
        textarea.value = "";
        if (dialog.open) close();
      }
      const row = getRequest(section, entry);
      if (!dialog.open) input.checked = row.requested;
      edit.hidden = !row.requested;
      saved.hidden = !row.requested && !storageError;
      saved.textContent = storageError || "Request saved in this browser. Include it with Dev JSON.";
      saved.className = "review-request-status review-feedback-save-status" + (storageError ? " review-feedback-error" : "");
    });
    return root;
  }
  function toolbar(entries, {el}) {
    const root = el("aside", "review-feedback-toolbar");
    root.setAttribute("aria-label", "Review feedback backups");
    root.append(el("h2", "", "Your decisions & notes"), el("p", "review-feedback-hint",
      "Requests, decisions and notes autosave in this browser. Dev JSON at the top right and Export backup download the same complete notebook to keep or share. Import backup restores it on another browser. Your feedback does not change the published rules or their review status."));
    const actions = el("div", "review-feedback-actions");
    const exportButton = el("button", "button-link", "Export backup");
    exportButton.type = "button";
    const reset = el("button", "button-link", "Reset Dev JSON");
    reset.type = "button";
    const importLabel = el("label", "review-feedback-import-label", "Import backup");
    const file = el("input", "review-feedback-import");
    file.type = "file";
    file.accept = ".json,application/json";
    file.id = "review-feedback-import-" + (++sequence);
    importLabel.setAttribute("for", file.id);
    const policy = el("p", "review-feedback-hint", "Import merges feedback. Matching review decisions use source, group and name; matching requests use section and entry ID. Imported values replace this browser’s version. Other records are kept.");
    const status = statusNode(el, "review-feedback-backup-status");
    let message = "", importRequest = 0, importGeneration = resetGeneration;
    reset.addEventListener("click", () => {
      const result = resetNotebook();
      if (result === null) return;
      message = result;
      publish();
    });
    exportButton.addEventListener("click", () => {
      try { download(exportJson(), el); message = "Backup exported. Share the JSON file to pass on your feedback."; }
      catch (_) { message = "This browser could not download the backup. Try a browser that allows file downloads."; }
      publish();
    });
    file.addEventListener("change", async () => {
      try { synchronize(); } catch (_) { /* Import keeps its existing unsaved-backup path. */ }
      importGeneration = resetGeneration;
      const request = ++importRequest, generation = resetGeneration;
      const selected = file.files?.[0];
      if (!selected) return;
      const current = () => request === importRequest && generation === resetGeneration;
      const eligible = () => {
        if (!current()) return false;
        try { synchronize(); } catch (_) { /* The import reports storage failures. */ }
        if (!current()) { publish(); return false; }
        return true;
      };
      try {
        const text = await selected.text();
        if (!eligible()) return;
        const result = importBackup(JSON.parse(text), generation);
        if (!current()) return;
        message = "Imported " + result.imported + " feedback record" + (result.imported === 1 ? "." : "s.");
      } catch (error) { if (eligible()) message = "Could not import backup: " + error.message; }
      finally {
        if (current()) {
          if (file.files?.[0] === selected) file.value = "";
          publish();
        }
      }
    });
    actions.append(exportButton, reset, importLabel, file);
    root.append(actions, policy, status);
    const known = new Set(entries.map(key));
    observe(root, () => {
      if (importGeneration !== resetGeneration) {
        importGeneration = resetGeneration;
        ++importRequest;
        file.value = "";
      }
      const unknown = [...records.keys()].filter(id => !known.has(id)).length;
      const retained = unknown ? unknown + " record" + (unknown === 1 ? " is" : "s are") + " not on this page and will be kept in exports." : "";
      status.textContent = [message, storageError, retained].filter(Boolean).join(" ");
      status.className = "review-feedback-backup-status" + (storageError ? " review-feedback-error" : "");
    });
    return root;
  }

  globalThis.addEventListener?.("storage", event => {
    if (event.key !== storageKey) return;
    try { synchronize(); } catch (_) { storageError = saveWarning; }
    publish();
  });
  globalThis.ReviewFeedback = Object.freeze({render, renderRequest, devToolbar, toolbar, get, backup, exportJson, importBackup,
    get storageError() { return storageError; }});
})();
