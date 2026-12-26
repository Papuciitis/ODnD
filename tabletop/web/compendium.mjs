import {Bestiary, byName, searchTerms} from './bestiary.mjs';
import {CampaignEntities} from './campaign-entities.mjs';
import {characterStats, monsterStats, monsterHP} from './resources.mjs';

const pageSize = 40;
const isEntity = kind => kind === 'entity' || kind === 'campaign';
const isCreature = kind => kind === 'monster' || isEntity(kind);
const labels = {type: 'Type', theme: 'Theme', family: 'Family', size: 'Size', cr: 'CR', sort: 'Sort'};
const ordering = [['', 'Name'], ['cr', 'Lowest CR'], ['strongest', 'Highest CR']];

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function button(label, action) {
  const node = element('button', 'button secondary', label);
  node.type = 'button';
  node.onclick = action;
  return node;
}

function builderLink(label, key, id) {
  const link = element('a', 'entity-builder-link', label);
  link.href = '../index.html#section=monsters&view=entities' + (key ? '&' + key + '=' + encodeURIComponent(id) : '');
  link.target = '_blank';
  link.rel = 'noopener';
  link.title = 'Open Entity Builder in a new tab';
  link.draggable = false;
  return link;
}

function setOptions(select, choices) {
  const previous = select.value;
  select.replaceChildren(...choices.map(([value, label]) => {
    const option = element('option', '', label);
    option.value = value;
    return option;
  }));
  select.value = choices.some(([value]) => value === previous) ? previous : choices[0][0];
}

function searchNames(entries, kind, query) {
  const terms = searchTerms(query);
  return entries.map(entry => ({entry, kind, id: entry.id, name: entry.name || 'Unnamed character'}))
    .filter(row => terms.every(word => row.name.toLowerCase().includes(word)))
    .sort(byName);
}

export class Compendium {
  constructor({getView, getScope, sources, place, selectToken, requestEntities}) {
    Object.assign(this, {getView, getScope, sources, place, selectToken});
    this.revision = 0;
    this.element = element('section', 'compendium');
    const heading = element('div', 'compendium-heading');
    this.count = element('span', 'compendium-count');
    this.count.id = 'compendium-count';
    this.count.setAttribute('aria-live', 'polite');
    const clear = button('Clear', () => {
      this.clear();
      this.render();
      this.search.focus();
    });
    clear.id = 'compendium-clear';
    clear.className = 'text-button';
    heading.append(element('h3', '', 'Field guide'), this.count, clear);

    const label = element('label', 'field', 'Search');
    this.search = element('input');
    this.search.id = 'compendium-search';
    this.search.type = 'search';
    label.append(this.search);

    this.kind = element('select');
    this.kind.id = 'compendium-kind';
    this.kind.setAttribute('aria-label', 'Compendium source');
    setOptions(this.kind, [['all', 'All entries'], ['monster', 'Monster templates'], ['entity', 'Saved entities'],
      ['campaign', 'Campaign entities'], ['character', 'Saved characters']]);
    this.campaign = new CampaignEntities(this, requestEntities);
    this.builder = builderLink('Entity Builder');
    this.builder.id = 'compendium-builder';
    this.filters = element('div', 'compendium-filters');
    this.selects = {};
    this.more = element('details', 'compendium-more');
    this.moreLabel = element('summary', '', 'More filters');
    this.more.append(this.moreLabel, this.fields(['family', 'size', 'cr', 'sort']));
    this.filters.append(this.fields(['type', 'theme']), this.more);
    setOptions(this.selects.sort, ordering);
    this.hint = element('p', 'slate-note compendium-hint');
    this.list = element('div', 'compendium-list');
    this.list.id = 'compendium-list';
    this.element.append(heading, label, this.kind, this.builder, this.campaign.refresh, this.campaign.status,
      this.filters, this.hint, this.list);

    const refresh = () => {
      this.limit = pageSize;
      this.render();
    };
    this.search.oninput = refresh;
    this.kind.onchange = () => {
      this.limit = pageSize;
      return this.activate();
    };
    for (const select of Object.values(this.selects)) select.onchange = refresh;
    this.resetSession();
  }

  fields(keys) {
    const pair = element('div', 'compendium-pair');
    for (const key of keys) {
      const field = element('label', 'field', labels[key]);
      const select = element('select');
      select.id = 'compendium-' + key;
      this.selects[key] = select;
      field.append(select);
      pair.append(field);
    }
    return pair;
  }

  clear() {
    this.limit = pageSize;
    this.search.value = '';
    this.kind.value = 'all';
    this.more.open = false;
    for (const select of Object.values(this.selects)) select.value = '';
  }

  scope() {
    const view = this.getView();
    if (!view) return null;
    const {server, generation} = this.getScope() || {};
    return JSON.stringify([server, generation, view.id, view.self.id, view.self.role, view.mapBook?.activeId ?? view.activeMapId, view.scene?.mapAsset]);
  }

  current(revision) {
    return this.revision === revision && this.session !== null && this.session === this.scope();
  }

  // A slow source read must not repopulate an invalidated catalog or another room.
  invalidate() {
    this.revision++;
    this.campaign.reset();
    this.visibleBook = this.book = this.catalog = this.references = this.loading = this.signature = null;
    this.entityStamp = this.entityError = null;
    this.entityCount = 0;
    this.list.replaceChildren();
    this.count.textContent = '';
    this.filters.hidden = true;
  }

  resetSession() {
    this.invalidate();
    this.session = null;
    this.hint.textContent = '';
    this.kind.hidden = this.builder.hidden = true;
    this.clear();
    for (const [key, select] of Object.entries(this.selects)) {
      if (key !== 'sort') select.replaceChildren();
    }
  }

  async load(revision) {
    this.hint.textContent = 'Loading the field guide…';
    try {
      const catalog = await this.sources.fieldGuide();
      if (!this.current(revision)) return;
      this.catalog = catalog;
      this.references = catalog.references;
      this.refreshEntities();
      this.render();
    } catch (error) {
      if (!this.current(revision)) return;
      this.hint.textContent = error.message;
      this.list.replaceChildren(button('Try again', () => {
        if (!this.current(revision)) return;
        this.invalidate();
        this.render();
      }));
    }
  }

  // Read only on activation and library events. Chat and HP updates keep the
  // same indexed entries and open cards, even when the guide stays on screen.
  refreshEntities() {
    const {monsters, views, entities} = this.catalog;
    let rows = [], error = '';
    try {
      if (entities) rows = entities.list();
      else error = 'Saved entities are unavailable. Reload the page to try again.';
    } catch (problem) { error = problem.message; }
    const stamp = JSON.stringify([error, rows.map(row => [row.id, row.revision])]);
    if (this.entityStamp === stamp) return;
    if (this.book) this.revision++;
    let copies = [];
    try {
      copies = rows.map(row => ({id: row.id, revision: row.revision, entry: entities.tableEntry(row)}));
    } catch (problem) { error = problem.message; }
    this.book = new Bestiary(monsters, views, copies);
    this.entityStamp = stamp;
    this.entityError = error;
    this.entityCount = copies.length;
    this.signature = null;
  }

  showBook(book) {
    if (this.visibleBook === book) return;
    this.visibleBook = book;
    this.signature = null;
    this.revision++;
    for (const [key, choices] of Object.entries(book?.options || {})) {
      setOptions(this.selects[key], [['', 'Any'], ...choices]);
    }
  }

  activate(connected = this.connected) {
    if (this.catalog && this.current(this.revision)) this.refreshEntities();
    return this.render(connected);
  }

  localEntity(source) {
    const library = this.catalog?.entities;
    const row = library?.list().find(row => row.id === source.id);
    if (!row || row.revision !== source.entityRevision) {
      throw new Error('This entity changed or was removed. Reopen the compendium to choose a current copy.');
    }
    return row;
  }

  entityEntry(source) {
    const row = source.kind === 'campaign' ? this.campaign.lookup(source).draft : this.localEntity(source);
    return this.catalog.entities.tableEntry(row);
  }

  render(connected = this.connected) {
    this.connected = connected;
    const scope = this.scope();
    if (this.session !== scope) {
      this.resetSession();
      this.session = scope;
    }
    if (!scope) return;
    const view = this.getView();
    const dm = view.self.role === 'dm';
    this.kind.hidden = this.builder.hidden = !dm;
    // Abandon an interrupted read or write. Reconnect may fetch the list,
    // but must never resubmit a change with an uncertain result.
    if (!connected && this.campaign.pending) this.campaign.reset();
    this.search.placeholder = dm ? 'Name or keyword' : 'Character or summon';
    if (dm && !this.book) {
      this.loading ??= this.load(this.revision);
      return this.loading;
    }

    const campaign = dm && this.kind.value === 'campaign';
    const book = campaign ? this.campaign.book : this.book;
    this.showBook(book);
    const includeMonsters = dm && this.kind.value !== 'character' && !!book;
    this.filters.hidden = !includeMonsters;
    const filters = {};
    if (includeMonsters) {
      for (const [key, select] of Object.entries(this.selects)) {
        if (select.value) filters[key] = select.value;
      }
    }
    const secondary = ['family', 'size', 'cr', 'sort'].filter(key => filters[key]).length;
    this.moreLabel.textContent = secondary ? 'More filters (' + secondary + ')' : 'More filters';
    const onlyMonsters = isCreature(this.kind.value) || Object.keys(filters).some(key => key !== 'sort');
    const local = dm ? (onlyMonsters ? [] : this.sources.characters())
      : view.scene.tokens.filter(token => token.ownerId === view.self.id);
    const query = this.search.value;
    const signature = JSON.stringify([connected, query, this.kind.value, filters, this.limit, local]);
    if (signature === this.signature) return;

    const rows = includeMonsters ? book.find(filters, query, this.kind.value) : [];
    if (local.length) {
      rows.push(...searchNames(local, dm ? 'character' : 'token', query));
      if (!filters.sort) rows.sort(byName);
    }
    this.signature = signature;
    this.hint.textContent = dm ? 'Drag to the map or choose Place.' : 'Drag to move or select to inspect.';
    if (dm && this.kind.value === 'entity') this.hint.textContent = 'Drag to the map or choose Place. Each copy keeps its own stats.';
    if (campaign) this.hint.textContent = 'Available on every map in this campaign. Placed copies keep their own stats.';
    this.count.textContent = String(rows.length);
    this.count.setAttribute('aria-label', rows.length + (rows.length === 1 ? ' entry' : ' entries'));
    const revision = this.revision;
    const current = () => this.current(revision) && signature === this.signature;
    this.campaign.buttons = [];
    this.list.replaceChildren(...rows.slice(0, this.limit).map(row => this.card(row, current)));
    this.campaign.sync();
    if (campaign && !this.campaign.attempted && this.campaign.available()) return this.campaign.run('load');
    if (campaign && !book) {
      if (!this.catalog.entities) this.hint.textContent = 'Reload the page to use the entity library.';
      return;
    }
    if (!rows.length) {
      const emptyLibrary = dm && this.kind.value === 'entity' && !this.entityCount;
      const message = campaign && !book.rows.length ? 'In Saved entities, choose Save to campaign to add a creature here.'
        : emptyLibrary ? this.entityError || 'Save a creature in Entity Builder on this site in the same browser to see it here.'
        : !dm && !local.length ? 'Ask the GM to assign a character or summon.'
        : 'No matches. Try another search or clear the filters.';
      this.list.append(element('p', 'slate-note', message));
    }
    if (this.limit < rows.length) {
      this.list.append(button('Show more', () => {
        if (!current()) return;
        this.limit += pageSize;
        this.render();
      }));
    }
  }

  card(row, current) {
    const card = element('article', 'compendium-card');
    const token = row.kind === 'token';
    card.draggable = this.connected;
    card.dataset.sourceKind = row.kind;
    card.dataset.sourceId = row.id;
    card.addEventListener('dragstart', event => {
      if (!this.connected || !current()) return event.preventDefault();
      const data = {kind: row.kind, id: row.id, revision: this.revision};
      if (isEntity(row.kind)) data.entityRevision = row.entityRevision;
      event.dataTransfer.setData('application/x-vara-source', JSON.stringify(data));
      event.dataTransfer.effectAllowed = token ? 'move' : 'copy';
    });

    const details = element('details');
    const summary = element('summary');
    const title = element('span', 'compendium-title');
    let description = token ? row.entry.sizeCategory + ' · ' + row.entry.kind : 'Saved character';
    if (isCreature(row.kind)) {
      description = [row.kind === 'campaign' ? 'Campaign entity' : row.kind === 'entity' && 'Saved entity', row.size, row.type].filter(Boolean).join(' · ');
      const rating = element('span', 'compendium-cr');
      rating.append(element('small', '', 'CR'), element('span', '', row.challenge === null ? '—' : row.cr));
      summary.append(rating);
    }
    title.append(element('strong', '', row.name), element('span', 'compendium-meta', description));
    summary.append(title);
    const body = element('div', 'compendium-reference');
    details.append(summary, body);
    details.addEventListener('toggle', () => {
      if (details.open && !body.childElementCount && current()) this.describe(row, body);
    });
    const action = button(token ? 'Select' : 'Place', () => {
      if (!this.connected || !current()) return;
      if (token) this.selectToken(row.id);
      else this.place(row);
    });
    action.disabled = !this.connected;
    card.append(details, action);
    if (isEntity(row.kind)) card.append(this.campaign.actions(row, current));
    return card;
  }

  describe(row, body) {
    try {
      let stats = row.entry;
      if (isCreature(row.kind)) {
        body.append(element('p', '', [row.family, ...row.themes].join(' · ')));
        if (row.kind === 'entity') body.append(builderLink('Edit entity', 'entity', row.id));
        if (row.kind === 'monster') body.append(builderLink('Build a copy', 'base', row.id));
        stats = monsterStats(row.entry);
      } else if (row.kind === 'character') {
        const {rules, catalog} = this.references;
        const character = rules.reconcile(row.entry);
        stats = characterStats(character, rules.derive(character), catalog, rules.metadata);
      }
      const ac = stats.resources?.armorClass?.current ?? 10;
      body.append(element('p', '', stats.sizeCategory + ' · HP ' + stats.hp + ' / ' + stats.maxHp + ' · AC ' + ac));
      for (const attack of stats.statblock?.attacks || []) {
        const bonus = (attack.bonus >= 0 ? '+' : '') + attack.bonus;
        body.append(element('p', '', [attack.name, bonus, attack.damage].join(' · ')));
      }
      const text = stats.statblock?.rules || stats.statblock?.notes;
      if (text) body.append(element('p', '', text));
      else if (!isEntity(row.kind)) body.append(element('p', '', 'Open the linked sheet for full details.'));
    } catch (error) {
      const hp = row.entry.details?.hp;
      const message = isCreature(row.kind) && !monsterHP(hp)
        ? 'HP: ' + (hp || 'unknown') + '\nSet maximum HP when placing this creature.' : error.message;
      body.append(element('p', '', message));
    }
  }
}
