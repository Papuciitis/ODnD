# Green Spell Pages Implementation Plan

**Goal:** Match the approved green style on spell overview/detail pages, with clear divisions between Effects, named Upgrades and Higher Levels.

**Architecture:** Reuse the shared `reference-index` and `reference-page` CSS with `spell-index`/`spell-page` scope. Spell detail rendering keeps all authored rule blocks open in one flow, regardless of length. Give every named upgrade option a wrapper for subtle row dividers, including options whose repeated heading is suppressed. Preserve custom titles, summon pickers, visible draft notes, closed provenance, search and complete rules.

**Constraints:** No game-data edits, new dependencies, inferred effects or empty Effects sections. Keep Higher Levels distinct from named Upgrades. Classes, items, monsters and pending reviews retain their existing reading behavior.

- [x] Extend route-scope coverage to spells and add short/long spell-flow and upgrade-wrapper regressions; verify RED, implement and verify GREEN.
- [x] Apply minimal shared green spell CSS and inspect desktop/phone cases for simple spells, long effects, named upgrades, prefix-suppressed options, Higher Levels, references, draft notes and summons.
- [x] Run relevant reader/presentation/order checks, complete live spell content comparison, build/site validation and independent review.
- [ ] Commit and push to main; verify deployment.

Validation: 139 reader/presentation/order tests passed. Build, site validation, diff whitespace and independent review passed. Baseline/current rendered comparison preserves exact rule text/order and heading inventories for all 594 live entries; only the old jump-control text is removed. All 57 upgrade lists/186 options, 26 summon pickers and 117 closed source disclosures are preserved, with source JSON unchanged. Browser checks at 1280px/390px cover Counteract, Arcane Inscription, Minor Geomancy, Burst Shards, Fireball, Subdomain, Traditions of Magic, both missing-effect draft notes, Conjure Minor Wisp and Animate Arcane Golem. No page overflow observed; tradition/level filters work.
