# Green Classes and Items Implementation Plan

**Goal:** Bring every class, equipment and magic-item overview/detail page into the approved sleek green style.

**Architecture:** Keep the existing renderers, authored ordering, category navigation, class trees, native disclosures and source notes. Add scoped `reference-index` and `reference-page` classes with `class-index`/`class-page` or `item-index`/`item-page` hooks, then share the monster palette and embedded typefaces through CSS. No game-data edits, new dependencies or inferred mechanics.

**Design:** Neutral paper, quiet green frames, Literata titles and Source Sans 3 copy. Major feature/rule sections use pale green bands and solid green edges. Compact stats use the same reference treatment; nested rules remain subordinate. Class rows retain separate archetype disclosure targets, with green emblems and a clear expanded area. Item shelves, lists and weapon branches use consistent green surfaces. Preserve semantic rarity colours, readable prose, responsive tables and print.

- [x] Add route-context regression coverage for all target collections and for navigating to unrelated collections; verify RED, implement scoped context, verify GREEN.
- [x] Implement shared overview/detail CSS, including short items, long class chapters, archetypes, skill trees and source disclosures.
- [x] Run relevant reader/browse/item/rule regression tests, build and site validation; obtain independent review.
- [x] Inspect desktop and phone examples spanning all classes, simple/complex equipment and magic items, category/filter/list views, expanded chapters and class skill trees.
- [ ] Commit and publish to main under the existing authorization; verify deployment.

Review focus: no omitted rule text or altered data; no style leakage onto spells/monsters; no clipped tables or item badges; hierarchy stays clear for legacy Occultist fields and short archetypes; class trees and item editor/filter controls remain usable.

Validation: 124 reader tests and 36 item/browse/rule tests passed. Build, site validation and independent review passed. Browser checks cover every base class, Duelist, Class Overview, Fighter's expanded skill tree, Wizard's horizontally scrollable phone tables, ordinary item shelves and weapon branches, magic-item results/rarity badges, Leather Armor, Longsword, Ironwood, Vial of Mosa, Abyssal Harpoon, Dress of Many Pockets and Gloom. No page overflow observed at 1280px or 390px. Source comparisons remain closed. Sparse fact strips use auto-fit columns to avoid reserving blank columns.
