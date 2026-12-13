# Green Races, Feats and Backgrounds Implementation Plan

**Goal:** Match the approved sleek green style on browsing, expandable lists and detail pages for all races, feats and backgrounds.

**Architecture:** Add shared reference-index/page contexts and section-specific hooks. Reuse the approved paper, fonts, green bands, fact strips and controls. Add only scoped hierarchy styles for comparison headings, nested traits and choice groups. Preserve native disclosures and page/list navigation; leave renderers and game data unchanged.

**Constraints:** Preserve every authored rule and number, prerequisite text/confirmation clauses, choice prompts before their options, nested trait hierarchy, links and review controls. Backgrounds retain authored feature titles. Keep other collections unchanged and preserve responsive and print behavior.

- [x] Extend the route-context regression to all three collections and both browsing modes; verify RED, implement and verify GREEN.
- [x] Apply minimal scoped CSS and inspect simple/dense/nested entries and expandable/page views on desktop and phone.
- [x] Run reader/browse/order regressions, compare all live entries against the baseline, build/site validation and independent review.
- [ ] Commit and push to main; verify deployment.

Validation: 135 reader/browse/order tests, build, site validation, diff whitespace and independent review passed. All 285 standalone pages and 285 expandable-list cards preserve exact rule body text/order, heading inventories and disclosure states against f22caa2. Source JSON unchanged; all 121 nested race choices and 155 prerequisite profiles (including 18 confirmation cases) preserved. Desktop browser checks cover all 14 races, Arcane Ritual Circle and Arcane Experiment. Phone checks cover Shadowling, Dwarf, Elf, Gnome, Ginasi, Relic, Arcane Ritual Circle, Mutant Kobold, Rite Magic, Fortune Teller, Prospector Alchemist and Arcane Experiment, plus filtered feat/background lists and switching display modes. No page overflow observed at 1280px/390px.
