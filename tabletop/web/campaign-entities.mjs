import {Bestiary} from './bestiary.mjs';

const nameKey = name => name.trim().normalize('NFKC').toLowerCase();

// A separate, GM-only snapshot. Entity files never join the live room view,
// and ordinary scene, HP and presence updates do not fetch or parse them.
export class CampaignEntities {
  constructor(guide, request) {
    this.guide = guide;
    this.request = request;
    this.refresh = document.createElement('button');
    this.refresh.type = 'button';
    this.refresh.className = 'text-button';
    this.refresh.id = 'compendium-refresh';
    this.refresh.textContent = 'Refresh';
    this.refresh.onclick = () => this.run('load', null, this.refresh);
    this.status = document.createElement('p');
    this.status.className = 'slate-note';
    this.status.id = 'compendium-entity-status';
    this.status.setAttribute('role', 'status');
    this.reset();
  }

  reset() {
    this.rows = this.book = this.pending = null;
    this.attempted = false;
    this.buttons = [];
    this.refresh.hidden = true;
    this.message('');
  }

  available() {
    const guide = this.guide;
    return this.request && guide.connected && guide.catalog?.entities &&
      guide.current(guide.revision) && guide.getView().self.role === 'dm';
  }

  message(text) {
    this.status.textContent = text;
    this.status.hidden = !text;
  }

  sync() {
    this.refresh.hidden = this.guide.kind.value !== 'campaign' || this.guide.getView()?.self.role !== 'dm';
    const disabled = !!this.pending || !this.available();
    this.refresh.disabled = disabled;
    for (const button of this.buttons) button.disabled = disabled;
  }

  actions(row, current) {
    const controls = document.createElement('div');
    controls.className = 'campaign-entity-actions';
    const append = (label, action) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button secondary';
      button.textContent = label;
      button.onclick = () => current() && this.run(action, row, button);
      controls.append(button);
      this.buttons.push(button);
    };
    if (row.kind === 'entity') append('Save to campaign', 'save');
    else {
      append('Copy to browser', 'copy');
      append('Remove from campaign', 'remove');
    }
    return controls;
  }

  accept(result) {
    const {entities, views} = this.guide.catalog;
    const rows = new Map(), cards = [];
    if (!Array.isArray(result?.rows)) throw new Error('Invalid campaign entity list.');
    for (const {id, revision, file} of result.rows) {
      if (!id || typeof id !== 'string' || rows.has(id) || !revision || typeof revision !== 'string')
        throw new Error('Invalid campaign entity record.');
      const draft = entities.parse(JSON.stringify(file));
      rows.set(id, {id, revision, draft});
      cards.push({kind:'campaign', id, revision, entry: entities.tableEntry(draft)});
    }
    // Validate the entire response before replacing a usable list.
    this.book = new Bestiary([], views, cards);
    this.rows = rows;
  }

  lookup(source) {
    const match = this.rows?.get(source.id);
    if (!match || match.revision !== source.entityRevision)
      throw new Error('Campaign entity changed. Refresh the list and choose a current copy.');
    return match;
  }

  async run(action, source, trigger) {
    if (this.pending || !this.available()) return;
    const guide = this.guide, {entities} = guide.catalog;
    const returnFocus = trigger && document.activeElement === trigger;
    const ticket = this.pending = {};
    const current = () => this.pending === ticket && this.available();
    this.sync();
    this.message(action === 'load' ? 'Loading campaign entities…' : '');
    try {
      if (action === 'load' || (action === 'save' && !this.rows)) {
        this.attempted = true;
        const result = await this.request();
        if (!current()) return;
        this.accept(result);
        this.message('');
      }
      if (action === 'load') return;
      if (action === 'copy') {
        // parse() stripped server identity. Always make a new browser row.
        const local = entities.save(this.lookup(source).draft);
        guide.refreshEntities();
        this.message('Copied ' + local.name + ' to Saved entities. Choose Edit entity there to make changes.');
        return;
      }
      let body;
      if (action === 'save') {
        const local = guide.localEntity(source);
        const matches = [...this.rows.values()].filter(row => nameKey(row.draft.entry.name) === nameKey(local.name));
        if (matches.length > 1) throw new Error('Multiple campaign entities have that name. Rename your copy first.');
        const prior = matches[0];
        if (prior && !confirm('Replace “' + prior.draft.entry.name + '” in this campaign? Placed tokens keep their current stats.')) return;
        if (!current()) return;
        body = {action, file: JSON.parse(entities.serialize(guide.localEntity(source)))};
        if (prior) Object.assign(body, {id: prior.id, revision: prior.revision});
      } else {
        const {id, revision} = this.lookup(source);
        if (!confirm('Remove “' + source.name + '” from this campaign? Browser copies and placed tokens will stay.')) return;
        if (!current()) return;
        body = {action, id, revision};
      }
      const result = await this.request(body);
      if (!current()) return;
      this.accept(result);
      this.message(action === 'save' ? 'Saved ' + source.name + ' to Campaign entities.' : 'Removed ' + source.name + ' from the campaign.');
    } catch (error) {
      if (!current()) return;
      if (error.status === 409) {
        this.rows = this.book = null;
        this.message('Campaign entities changed on another device. Choose Campaign entities and select Refresh.');
      } else this.message(error.message);
    } finally {
      if (this.pending === ticket) {
        this.pending = null;
        if (this.available()) {
          this.sync();
          guide.render();
          if (returnFocus && document.activeElement === document.body) {
            if (trigger.isConnected) trigger.focus();
            else if (!this.refresh.hidden) this.refresh.focus();
          }
        }
      }
    }
  }
}
