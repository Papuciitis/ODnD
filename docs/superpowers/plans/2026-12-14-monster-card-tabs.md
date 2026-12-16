# Monster Card Tabs

**Goal:** Implement the user's approved core header and populated content tabs consistently wherever a monster card appears.

**Approved design:** Keep identity, HP/AC/Block/Speed, proficiency bonus and six ability scores above the tabs. Scores display `STR 10` when unproficient and `STR 10 / +2` when proficient in that save. Preserve authored save bonuses; do not infer missing scores or bonuses. Tabs in order: Traits (properties/supporting stats), Actions (all action categories and regional effects), Magic (spellcasting), Items (carried equipment), Lore (description/notes/references). Omit empty tabs and open the first available tab. Keep upgrades/material infusions below the tabs in a separate collapsible section.

**Architecture:** Reuse the single shared MonsterViews.statblock renderer for pages, expandable lists, summons, builders and editor previews. Move existing rendered sections into categorized panels rather than rewriting content. Give every card independent, keyboard-accessible ARIA tabs and unique panel IDs. Apply scoped green styles to the new structure, with full content available in print.

**Constraints:** No game-data edits, rule/value changes, save migrations or dependencies. Preserve spell links, literal source text, material selection/calculation, unknown rules, optional score formats, warning semantics and standalone/portable copies. The core stays above the tabs without adding sticky scrolling behavior.

- [x] Audit authored save/equipment formats and shared renderer consumers.
- [x] Add failing tab/core/save/grouping tests; implement the shared DOM and keyboard interaction.
- [x] Apply responsive tab/core styling and print all panels.
- [x] Run monster/material/reader/build regressions and site validation.
- [x] Inspect sparse, caster, huge-action, equipped and configurable cards on desktop/mobile, plus previews/summons; independent review.
- [ ] Commit and publish to main under the standing project instruction; verify deployment.

**Save presentation:** Authored save lists often include ordinary ability modifiers; those are omitted from score cells. Display recorded non-default numeric saves after the slash, without recalculating them. Keep formulas, automatic failures and other unresolved text in Traits. Objects without score grids retain their authored saves in Traits. Imported parenthesized score annotations are preserved in Lore while core shows the numeric score. Missing scores remain unknown and known modifier-only values remain visible.

**Verification:** Observed RED tests for the core/tab contract, formula-prefix saves and unscored-object save retention before implementing each. Final combined monster/material/reader/builder/editor/ability suites passed 289/289. Build and site validation passed (13 sections, 2,565 entries, 10 generated pages). No game-data edits.

**Rendered checks:** Bursting Claw Globe on desktop/phone; all five Elven Hexblade Initiate tabs at 320/390/768px (one visible panel, no page overflow, 44px targets); Hellborn Battle Mage with score/save notation and Magic; Ancient Steel Dragon with actions/legendary/lair/regional rules together; independent tabs across two expanded list cards; Create Skeleton summon; editor preview with unique tab IDs; Lesser Eidolon upgrades closed below tabs, selection changes retained; browser print emulation shows every tab and closed upgrade content. Builder score changes and spent slots retained active Magic tab, with no overflow at 320/390/768px. Final builder tabs measure 44px; portable equipped-monster card fits all five tabs in one row at 390px.

**Review:** Independent review found a builder upgrade-wrapper regression and an unscored-object save-loss edge; both fixed. The object case has a RED-to-GREEN regression test. Source data, material calculations, saved builder state and original spell/rule content remain preserved.
