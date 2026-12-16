'use strict';

// Small render-tree harness for views that receive their element factory.
// Keep browser/application DOM behavior in the richer integration harnesses.
module.exports = function createRenderDom() {
  let focused;
  class Node {
    constructor(tag, className = '', text = '') {
      this.tag = tag;
      this.className = className || '';
      this.text = String(text ?? '');
      this.children = [];
      this.attributes = Object.create(null);
      this.events = {};
      this.open = false;
    }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.text = ''; this.children = []; this.append(...nodes); }
    setAttribute(name, value) { this.attributes[name] = String(value); }
    getAttribute(name) { return this.attributes[name] ?? null; }
    addEventListener(name, callback) { this.events[name] = callback; }
    focus() { focused = this; }
    toggle(open) { this.open = open; this.events.toggle?.(); }
    set textContent(value) { this.text = String(value ?? ''); this.children = []; }
    get textContent() { return this.text + this.children.map(node => node.textContent).join(''); }
    all(tag) { return Array.from(this.children).flatMap(node => [...(node.tag === tag ? [node] : []), ...node.all(tag)]); }
    byClass(name) { return Array.from(this.children).flatMap(node => [...(node.className.split(/\s+/).includes(name) ? [node] : []), ...node.byClass(name)]); }
  }
  return {Node, focused: () => focused};
};
