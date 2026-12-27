"use strict";

// YAML is compiled at build time; the browser only requests the section it needs.
(() => {
  let embedded = Array.isArray(globalThis.DND_CATALOG);
  const sections = embedded ? globalThis.DND_CATALOG : [];
  const pending = new Map();
  const loaded = new Set(embedded ? sections.map(section => section.key) : []);
  let manifest;
  let builder;
  let builderLoaded = false;
  let pinned = false;
  let refreshing;
  const listeners = new Set();
  async function request(url, options) {
    if (globalThis.location?.protocol === "file:") {
      throw new Error("Open the portable copy in the offline folder, or use the published website.");
    }
    const response = await fetch(url, options);
    if (!response.ok) {
      const error = new Error(`Could not load rules (${response.status}). Please retry.`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  }
  function validateManifest(data) {
    const text = value => typeof value === "string" && value.trim();
    const asset = value => text(value) && /^data\/[a-zA-Z0-9._-]+\.json$/.test(value);
    const keys = new Set();
    if (!data || !Array.isArray(data.sections) || !text(data.version) || !asset(data.builder)
        || data.clientVersion !== undefined && !text(data.clientVersion)) throw new Error("Invalid rules manifest.");
    for (const section of data.sections) {
      if (!section || !text(section.key) || keys.has(section.key) || !text(section.title)
          || !asset(section.url) || !Number.isSafeInteger(section.count) || section.count < 0) throw new Error("Invalid rules manifest.");
      keys.add(section.key);
    }
    return {version: data.version, clientVersion: data.clientVersion, builder: data.builder,
      sections: data.sections.map(({key, title, count, url}) => ({key, title, count, url}))};
  }
  function install(data) {
    if (globalThis.DND_CLIENT_VERSION && globalThis.DND_CLIENT_VERSION !== data.clientVersion) {
      announce(data);
      throw updateError();
    }
    for (const definition of data.sections) {
      const current = sections.find(section => section.key === definition.key);
      if (current) {
        const count = current.count;
        Object.assign(current, definition);
        if (loaded.has(current.key)) current.count = count;
      } else {
        sections.push({...definition, entries: []});
        if (definition.count === 0) loaded.add(definition.key);
      }
    }
    manifest = data;
    api.version = data.version;
    globalThis.DND_RULES_VERSION = data.version;
    globalThis.DND_CATALOG = sections;
    return sections;
  }
  function freshManifest() {
    if (!refreshing) refreshing = request("data/catalog-manifest.json", {cache: "no-store"})
      .then(validateManifest).finally(() => { refreshing = null; });
    return refreshing;
  }
  function announce(next) {
    if (api.updateAvailable?.version === next.version) return api.updateAvailable;
    api.updateAvailable = Object.freeze({version: next.version, requiresReload: true});
    for (const listener of listeners) {
      try { listener(api.updateAvailable); } catch {}
    }
    return api.updateAvailable;
  }
  function updateError() {
    const error = new Error("New rules are available. Reload to use them; your current rules and work have been kept.");
    error.code = "RULES_UPDATED";
    return error;
  }
  function canAdopt(next) {
    if (pinned || !manifest.clientVersion || manifest.clientVersion !== next.clientVersion
        || builderLoaded && manifest.builder !== next.builder
        || manifest.sections.length !== next.sections.length
        || manifest.sections.some((section, index) => section.key !== next.sections[index].key || section.title !== next.sections[index].title)) return false;
    return manifest.sections.every(previous => !loaded.has(previous.key) || next.sections.some(current =>
      current.key === previous.key && current.url === previous.url && current.count === previous.count));
  }
  async function obtain(urlFor, validate) {
    if (api.updateAvailable?.requiresReload) throw updateError();
    for (let attempt = 0; attempt < 2; attempt++) {
      const started = manifest, url = urlFor(started);
      let data, failure;
      try { data = await request(url, attempt ? {cache: "no-cache"} : undefined); } catch (error) { failure = error; }
      if (started !== manifest && urlFor(manifest) !== url) {
        if (!attempt) continue;
        announce(manifest);
        throw updateError();
      }
      if (!failure) return validate(data, manifest);
      if (api.updateAvailable?.requiresReload) throw updateError();
      if (attempt || ![404, 410].includes(failure.status)) throw failure;
      const next = await freshManifest();
      if (api.updateAvailable?.requiresReload) throw updateError();
      if (next.version === manifest.version) {
        if (urlFor(manifest) !== url) continue;
        throw failure;
      }
      if (!canAdopt(next)) {
        announce(next);
        throw updateError();
      }
      install(next);
    }
  }
  const api = {
    version: globalThis.DND_RULES_VERSION || "",
    get portable() { return embedded; },
    updateAvailable: null,
    ready: null,
    pinVersion() { pinned = true; },
    onUpdate(listener) {
      listeners.add(listener);
      if (api.updateAvailable) listener(api.updateAvailable);
      return () => listeners.delete(listener);
    },
    async checkForUpdates() {
      await api.ready;
      if (embedded) return null;
      const next = await freshManifest();
      return next.version === manifest.version ? null : announce(next);
    },
    async loadSection(key) {
      await api.ready;
      const section = sections.find(item => item.key === key);
      if (!section) throw new Error(`Unknown section: ${key}`);
      if (loaded.has(key)) return section;
      if (!pending.has(key)) {
        pending.set(key, obtain(current => current.sections.find(item => item.key === key).url, (data, current) => {
          const definition = current.sections.find(item => item.key === key);
          if (!data || data.key !== key || !Array.isArray(data.entries) || data.entries.length !== definition.count) {
            throw new Error(`Invalid rules data for ${section.title}. Please retry.`);
          }
          section.entries.splice(0, section.entries.length, ...data.entries);
          if (key === "monsters" && data.spellEffectLists) section.spellEffectLists = data.spellEffectLists;
          if (key === "geomancy-review" && data.spreadsheet_review) section.spreadsheet_review = data.spreadsheet_review;
          loaded.add(key);
          return section;
        }).finally(() => pending.delete(key)));
      }
      return pending.get(key);
    },
    async loadAll() {
      await api.ready;
      await Promise.all(sections.map(section => api.loadSection(section.key)));
      return sections;
    },
    async loadBuilder() {
      await api.ready;
      if (embedded) return globalThis.DND_CHARACTER_RULES || {};
      if (!builder) builder = obtain(current => current.builder, data => {
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid character rules.");
        builderLoaded = true;
        return data;
      }).catch(error => { builder = null; throw error; });
      return builder;
    },
    isLoaded(key) { return loaded.has(key); }
  };
  // Script tags work on file URLs. Keep the original page URL (and its saves)
  // while loading the portable catalog only for direct-from-disk use.
  function loadPortable() {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "data/portable-catalog.js";
      script.onload = () => {
        if (!Array.isArray(globalThis.DND_CATALOG)) return reject(new Error("Invalid portable rules data."));
        embedded = true;
        sections.push(...globalThis.DND_CATALOG);
        globalThis.DND_CATALOG = sections;
        for (const section of sections) loaded.add(section.key);
        api.version = globalThis.DND_RULES_VERSION || "";
        resolve(sections);
      };
      script.onerror = () => reject(new Error("Portable rules could not load. Rebuild the site or open the copy in the offline folder."));
      document.head.append(script);
    });
  }
  api.ready = embedded ? Promise.resolve(sections) : globalThis.location?.protocol === "file:" ? loadPortable()
    : request("data/catalog-manifest.json", {cache: "no-cache"}).then(validateManifest).then(install);
  let lastCheck = Date.now();
  globalThis.document?.addEventListener?.("visibilitychange", () => {
    if (!document.hidden && !embedded && listeners.size && Date.now() - lastCheck >= 60000) {
      lastCheck = Date.now();
      api.checkForUpdates().catch(() => {});
    }
  });
  // Startup consumers show the error with a retry/portable link; avoid an unhandled rejection meanwhile.
  api.ready.catch(() => {});
  globalThis.DndCatalog = api;
})();
