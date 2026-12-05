# Fighter's readable skill tree

The user requests a visual progression tree on the Fighter class page only. Each skill has its own native disclosure for reading its complete rules. Connections show prerequisites and columns separate successive steps. The character builder remains unchanged.

Use the existing YAML hierarchy, with one optional `view: skill-tree` annotation beside Fighting skills. Reuse the character compiler's existing tree parser so Make do's recipe bullets remain part of that skill, and identically named Hex training nodes remain distinct. Generate a small reader projection during compilation; do not duplicate author rules, store coordinates, infer new prerequisites or introduce character-level gates.

Render semantic nested lists and native details/summary controls. Lay out nodes in columns, draw connecting lines from the browser's actual layout and redraw when rules open or the viewport changes. Keep horizontal scrolling inside the tree and provide a stacked, connected layout on small screens and a complete readable print view. All five root branches remain discoverable; branch focus is a reading control, not a character choice.

Preserve all authored text, values and resolved character mechanics exactly. Implement this in an isolated managed worktree because the original checkout contains unrelated edits. Build/test online and offline pages, mouse/keyboard disclosures, resize, duplicate node names and the Make do recipes. The latest author changes remain included.
