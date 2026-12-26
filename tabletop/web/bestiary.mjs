import {monsterId} from './resources.mjs';

const names = new Intl.Collator('en', {numeric: true, sensitivity: 'base'});
const normalize = text => String(text ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export function searchTerms(query) {
  return normalize(query).split(' ').filter(Boolean);
}

export function byName(a, b) {
  return names.compare(a.name, b.name);
}

function byChallenge(a, b, strongestFirst) {
  if (a.challenge === null) return b.challenge === null ? byName(a, b) : 1;
  if (b.challenge === null) return -1;
  const difference = strongestFirst ? b.challenge - a.challenge : a.challenge - b.challenge;
  return difference || byName(a, b);
}

// Preserve the first spelling in the menu, even if a custom file varies the case.
function options(labels) {
  const unique = new Map();
  for (const label of labels) {
    const key = normalize(label);
    if (key && !unique.has(key)) unique.set(key, label);
  }
  return [...unique.values()].sort(names.compare).map(label => [label, label]);
}

function creature(entry, views, entity) {
  const meta = views.metadata(entry);
  const family = views.family(entry);
  const themes = views.themes(entry);
  // The reader treats a named custom type as both its own label and an unknown type.
  const types = meta.types;
  const keywords = [
    entry.name, entry.group, entry.keywords, entry.details?.keywords, entry.details?.tags,
    meta.summary, meta.type, meta.size, meta.alignment, meta.cr, family, ...themes
  ];
  return {
    entry, name: entry.name,
    ...(entity ? {kind: entity.kind || 'entity', id: entity.id, entityRevision: entity.revision} : {kind: 'monster', id: monsterId(entry)}),
    types, type: meta.type, typeKey: normalize(meta.type), size: meta.size,
    cr: meta.cr.replace(/\s*\([^)]*\)$/, ''), challenge: meta.challenge,
    family, themes, search: normalize(keywords.flat().join(' ')),
    themeKeys: themes.map(normalize), familyKey: normalize(family), sizeKey: normalize(meta.size)
  };
}

export class Bestiary {
  constructor(entries, views, entities = []) {
    const templates = entries.map(entry => creature(entry, views));
    this.rows = templates.concat(entities.map(row => creature(row.entry, views, row))).sort(byName);
    this.challenge = views.challenge;
    const types = new Map();
    const ratings = new Map();
    for (const row of this.rows) {
      for (const type of row.types) {
        if (type === 'unknown') types.set(row.typeKey, row.type);
        else types.set(type, views.titles[type]);
      }
      if (!ratings.has(row.challenge)) ratings.set(row.challenge, row.cr);
    }
    const cr = [...ratings].filter(([number]) => number !== null)
      .sort(([a], [b]) => a - b).map(([, label]) => [label, label]);
    if (ratings.has(null)) cr.push(['unrated', 'Unrated']);
    this.options = {
      type: [...types].sort((a, b) => names.compare(a[1], b[1])),
      theme: options(this.rows.flatMap(row => row.themes)),
      family: options(this.rows.map(row => row.family)),
      size: options(this.rows.map(row => row.size)),
      cr
    };
  }

  find(filters = {}, query = '', kind = 'all') {
    const words = searchTerms(query);
    const type = normalize(filters.type);
    const theme = normalize(filters.theme);
    const family = normalize(filters.family);
    const size = normalize(filters.size);
    const rated = filters.cr != null && filters.cr !== '' && filters.cr !== 'all';
    const cr = this.challenge(filters.cr);
    if (rated && cr === null && filters.cr !== 'unrated') return [];
    const matches = this.rows.filter(row =>
      (kind === 'all' || kind === row.kind) &&
      (!type || type === 'all' || row.types.includes(type) || row.typeKey === type) &&
      (!theme || row.themeKeys.includes(theme)) &&
      (!family || row.familyKey === family) &&
      (!size || row.sizeKey === size) &&
      (!rated || row.challenge === cr) &&
      words.every(word => row.search.includes(word))
    );
    if (filters.sort === 'cr' || filters.sort === 'strongest') {
      matches.sort((a, b) => byChallenge(a, b, filters.sort === 'strongest'));
    }
    return matches;
  }
}
