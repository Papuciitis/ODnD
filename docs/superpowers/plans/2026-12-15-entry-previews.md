# Shared entry previews

**Goal:** Extend the approved monster spell popup to spell references everywhere, and to other individual compendium entries where reading in place makes sense, as requested in the follow-up.

**Design:** Reuse each collection's current green reading layout in one responsive native dialog. Directory results, search results and related-entry links preview full rules without changing the route, current page or editor draft. Nested references reuse the dialog with Back, retaining earlier DOM, scroll position, tabs and component observers. Close/Escape returns focus to the original link. Full-page links, modified clicks, entry Previous/Next, collection navigation and dedicated builders keep normal navigation. Every preview has an explicit new-tab escape; unsupported dialogs retain a new-tab fallback.

- [x] Inventory compendium and character reference links; the sheet already provides in-place rule readers and the builder already preserves inline drafts.
- [x] Verify new collection/search, nested history and same-document routing regressions fail before implementation.
- [x] Generalize the existing lazy popup, exact identity resolution, loading guards, dependencies, full content and navigation escapes.
- [x] Keep earlier views connected and hidden so feedback subscriptions and class-tree observers remain active; restore native focus after mounting.
- [x] Validate mobile scrolling, fixed controls, background scroll lock, nested Back and close/focus behavior.
- [x] Run relevant tests, build/site validation and independent review.

**Evidence:** Combined reader, monster, sheet, builder and rule-presentation suites passed 368/368; final reader rerun passed 135/135 and publication tests passed 19/19. Built publication validated 13 sections, 2,565 entries and 10 pages. Browser checks covered Alchemist → Brewer → Back, search → Animate Skull → Animated Skull → Back → Escape, complete class/spell/monster rules, initial focus, original route/focus restoration and no horizontal overflow at 320/390px. Desktop class preview was visually reviewed. No source rule data changed.
