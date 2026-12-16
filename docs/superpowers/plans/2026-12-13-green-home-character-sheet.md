# Green Home and Character Sheet Plan

**Goal:** Match the approved sleek green style on the compendium home page and playable character sheet.

**Architecture:** Add a scoped shared reference/home context to home() and style existing family shelves and compact rows. Keep all manifest counts, links and lazy loading intact. Character changes stay in character.css: reuse the exact existing embedded Literata/Source Sans 3 font declarations and complete licences, then align palette, neutral surfaces, major heading bands and ordinary control accents. Keep the one-stylesheet portable build unchanged and avoid importing compendium selectors into the sheet.

**Constraints:** No game-data, character rendering, calculations, state/storage, action, dialog or backup changes. Preserve every existing control, ID, label, editing flow, keyboard focus, 44px touch targets, desktop grids, phone bottom tabs, scroll containers and print visibility. Keep danger, damage and death-save failure cues red while ordinary controls and positive resources use green. Use a separate local origin for browser test-character edits.

- [x] Extend the home route-context test and preserve manifest-only counts/lazy loading; verify RED, implement and verify GREEN.
- [x] Apply scoped home CSS and character-sheet theme; verify embedded font prefix equality and unchanged character JS/HTML.
- [x] Run reader and relevant character event/state/builder tests, build/site validation and independent review.
- [x] Inspect home plus all sheet tabs, resources, dialogs/builder, editing and reload/autosave on desktop/phone; verify print rules remain intact.
- [ ] Commit and push to main; verify deployment.

**Validation:** 250 reader/character event, state, builder and readable-label tests passed. Build and site check passed (13 sections, 2,588 entries, 10 pages). Independent review found no blocking issues. Embedded fonts/licences match the compendium exactly; existing character CSS, HTML, JavaScript and data remain intact beneath the theme additions.

**Browser checks:** Desktop home shelves and all sheet tabs; phone 390px tabs without page overflow; damage and targeted healing; spell slot spend/restore; spell and equipment catalog dialogs; learned Counteract and owned Dagger; mobile ancestry/spell builder; notes and character setup persisted after reload. Red damage/death-failure cues retained. Rule-dialog metadata headings kept compact to avoid excessive heading bands.

**Final refinement:** Rebuilt and validated the site after quieting nested rule labels. Rechecked phone home (three shelves, 13 links, no overflow), navigation to Classes and back, and the final Counteract rule dialog. Review found no blockers.
