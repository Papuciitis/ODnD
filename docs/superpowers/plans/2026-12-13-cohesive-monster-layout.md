# Cohesive Monster Layout

**Goal:** Replace adaptive dossier layouts with one predictable structure across the complete monster catalog.
**User requirement:** Every monster must feel cohesive. Keep the approved green identity, complete rules and a sleek reading experience.

**Shared structure:** identity and combat metrics; compact full-width ability/defence reference band; full-width rule sections in the fixed order Traits, Spellcasting, Actions, Bonus Actions, Reactions, Legendary Actions, Mythic Actions, Lair Actions, Regional Effects, other authored rules; configurations and existing source disclosures. Omit absent sections without changing the order. Desktop named rules use a consistent label/prose row; narrow containers stack label and prose. No character-count decisions, per-creature exceptions or sidebar rules.

**Compatibility:** Retain existing reference, section, rule and action-data selectors used by editors, summons and Many Dudes. Wrap each rule's complete prose and extra fields together. Preserve nested option lists, safe text rendering, spell links, configuration events, print and portable pages.

- [x] Replace adaptive-placement coverage with fixed-order and prose-wrapper tests; verify RED.
- [x] Implement the uniform renderer and CSS, preserving source content.
- [x] Check structural invariants across every compiled live monster, run relevant regression/build checks and obtain independent review.
- [x] Inspect a varied cohort at desktop/phone/container widths, plus list, summon, editor and Many Dudes contexts.
- [ ] Publish to main under the existing authorization and verify the live result.

Validation: all 586 live monsters satisfy the shared reference/rule-flow invariants. Independent comparison against a2062ed found identical text in every rule section. All 264 targeted Node tests and 19 Python site-validation tests pass; build, built-site check and diff whitespace check pass. Browser checks at 1280px and 390px cover Bursting Claw Globe, Goblin, Hellborn Battle Mage, Ancient Steel Dragon, Rooted Ocular Overseer, Spellshroud Lammasu and Arcane Weaver, plus list, summon, editor and Many Dudes Ring Mage views. No horizontal overflow observed. Many Dudes tabs, controls and scrolling remain intact.
