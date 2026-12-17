"use strict";

// Reading only. Prerequisites and complete rules come from the existing compiler.
(() => {
  const collate = new Intl.Collator("en", {numeric:true, sensitivity:"base"});
  function render(tree, {el, prose, title = "Skill tree"}) {
    const root = el("section", "class-skill-tree");
    if (tree.intro) root.append(prose(tree.intro));
    root.append(el("p", "skill-tree-hint", "Open any skill to read its rules. Columns show prerequisite steps, not character levels."));
    const children = new Map(), depths = [], roots = [];
    tree.nodes.forEach((node, index) => {
      depths[index] = node.parent === null ? 0 : depths[node.parent] + 1;
      if (node.parent === null) roots.push(index);
      else { if (!children.has(node.parent)) children.set(node.parent, []); children.get(node.parent).push(index); }
    });
    const compare = (a, b) => collate.compare(tree.nodes[a].name, tree.nodes[b].name);
    roots.sort(compare);
    for (const siblings of children.values()) siblings.sort(compare);
    const controls = el("nav", "skill-tree-branches");
    controls.setAttribute("aria-label", title + " branches");
    const viewport = el("div", "skill-tree-viewport");
    viewport.tabIndex = 0;
    viewport.setAttribute("role", "region");
    viewport.setAttribute("aria-label", title + "; scroll to explore the connected skills");
    const columns = el("div", "skill-tree-columns"), canvas = el("div", "skill-tree-canvas");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "skill-tree-connectors");svg.setAttribute("aria-hidden", "true");
    const list = el("ul", "skill-tree-roots"), cards = new Map(), families = new Map();
    function branch(index) {
      const node = tree.nodes[index], row = el("li", "skill-tree-node"), rule = el("details", "skill-tree-rule");
      const summary = el("summary", "", node.name);
      rule.append(summary);
      // The title is already the summary; retain the complete description below it.
      const separator = node.rules.match(/^(.+?)\s+[-\u2013\u2014]\s+/);
      const body = separator && separator[1] === node.name ? node.rules.slice(separator[0].length) : node.rules;
      const description = el("div", "skill-tree-description");description.append(prose(body));rule.append(description);
      row.append(rule);cards.set(index, rule);
      if (children.has(index)) {
        const next = el("ul", "skill-tree-children");
        for (const child of children.get(index)) next.append(branch(child));
        row.append(next);
      }
      return row;
    }
    for (const index of roots) { const row = branch(index); families.set(index, row); list.append(row); }
    canvas.append(svg, list);viewport.append(columns, canvas);root.append(controls, viewport);
    let pending = false, observer;
    function draw() {
      if (!root.isConnected) { observer?.disconnect(); return; }
      const box = canvas.getBoundingClientRect();
      if (!box.width) return;
      const width = canvas.clientWidth, height = canvas.clientHeight;
      const rectangles = new Map([...cards].map(([index, card]) => [index, card.getBoundingClientRect()])), paths = [];
      tree.nodes.forEach((node, index) => {
        if (node.parent === null) return;
        const target = rectangles.get(index), source = rectangles.get(node.parent);
        if (!target.width || !source.width) return;
        const x1 = source.right - box.left, y1 = source.top + source.height / 2 - box.top;
        const x2 = target.left - box.left, y2 = target.top + target.height / 2 - box.top, mid = (x1 + x2) / 2;
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", `M ${x1} ${y1} H ${mid} V ${y2} H ${x2}`);paths.push(path);
      });
      svg.setAttribute("width", width);svg.setAttribute("height", height);svg.replaceChildren(...paths);
    }
    function schedule() {
      if (pending) return;pending = true;
      (globalThis.requestAnimationFrame || setTimeout)(() => { pending = false;draw(); });
    }
    const buttons = new Map();
    function focusBranch(index) {
      for (const [key, row] of families) row.hidden = index !== null && key !== index;
      for (const [key, button] of buttons) button.setAttribute("aria-pressed", String(key === index));
      columns.replaceChildren();
      const visible = tree.nodes.map((_, key) => key).filter(key => {
        let parent = key;while (tree.nodes[parent].parent !== null) parent = tree.nodes[parent].parent;
        return index === null || parent === index;
      });
      const count = Math.max(...visible.map(key => depths[key])) + 1;
      root.setAttribute("style", "--tree-depth:" + count);
      for (let step = 0;step < count;step++) columns.append(el("span", "", step === 0 ? "Starting skills" : "Step " + (step + 1)));
      viewport.scrollLeft = 0;schedule();
    }
    for (const index of [null, ...roots]) {
      const button = el("button", "skill-tree-branch", index === null ? "All branches" : tree.nodes[index].name);
      button.type = "button";button.addEventListener("click", () => focusBranch(index));buttons.set(index, button);controls.append(button);
    }
    root.addEventListener("toggle", schedule, true);
    if (globalThis.ResizeObserver) { observer = new ResizeObserver(schedule);observer.observe(canvas); }
    focusBranch(null);
    return root;
  }
  globalThis.ClassSkillTree = Object.freeze({render});
})();
