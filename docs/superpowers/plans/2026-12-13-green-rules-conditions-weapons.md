# Green Rules, Conditions and Weapon Rules Plan

**Goal:** Match the approved green style on all browsing and detail pages for rules, conditions and weapon rules.

**Architecture:** Add shared reference-index/page contexts and section-specific hooks. Reuse existing typography, frames, filters, group cards, stats and major bands. Add only scoped prose/nested-rule refinements and a Many Dudes frame/theme override that preserves its existing wide layout and controls. Leave rule renderers, data, disclosure behavior and navigation unchanged.

**Constraints:** Preserve every rule/number, literal author markup, nested bullets, source disclosures, special/spec condition fields, weapon availability, duplicate-name group routes, related links and all creature references. Many Dudes retains tabs, panel heights, scrolling, score controls and semantic magic colours. Preserve phone and print behavior.

- [x] Extend route-scope coverage to all three collections, plain weapon rules, special condition fields and a structured rule table; verify RED, implement and verify GREEN.
- [x] Apply minimal scoped CSS and inspect grouped/index/detail pages, dense rules, summons and Many Dudes on desktop and phone.
- [x] Run reader/browse/order regressions, compare all live entries against the baseline, build/site validation and independent review.
- [ ] Commit and push to main; verify deployment.

Validation: 172 reader/browse/order/Many Dudes tests, build, site validation, diff whitespace and independent review passed. All 196 entries preserve exact rule body text/order and heading inventories against 96e3516; source JSON, chapter/source states and grouped links unchanged. Includes 86 plain weapon rules, 14 Availability fields, 19 Special/spec fields and 35 summon profiles. Desktop/phone checks cover grouped homes and filters, Block, rest rules, Neodrakite, Geochemical Golem Infusion Options, Afraid, Fatigue, Compulsion, Madness, All-In, Conditionals, Capacity, DMG, both Stun groups and Tarta Creature Options. Many Dudes retains its 1506px frame at a 1600px viewport, tabbed scroll panels, primary button and semantic magic colours; phone layout also fits. Small-phone group cards use full-width rows to preserve whole group names. No page overflow observed at 1280px/1600px/390px.
