# Clean feat sources and direct character creation

The user explicitly requests feat data cleanup first, followed by fresh character-creation integration. They explicitly reject legacy sheet support, migrations, aliases and parallel fallback paths. This is a separate authorized cleanup under FOR_AI.md; no broader sheet redesign is included.

## Canonical source

Consolidate all 156 unique feats into one alphabetical `data/feats.yaml`. Remove the import-origin group repeated on 53 entries and retire `data/draft-reference/feats.yaml`. Keep its source attribution in documentation. Normalize the one `requires` spelling to `requirements`, preserving its content. Preserve every printed rule and number; use literal prose and compact ordinary mappings/lists.

Place supported mechanics directly with their feat: `bonuses`, `choices`, `effects`, `repeat`, `repeat_requirements`, `ability_increase`, `training`, `context_rules`, `spell_modifiers`, `casting_class`, `grants`, `resources`, `actions`, `hex_grants` and `notes`. Simple fixed bonuses use a mapping. Advanced supported conditions/grants remain explicit; do not build a universal rules engine or hide meaningful relationships.

Choice keys and option IDs remain where dependencies need them. Derive omitted option IDs from their exact names; omit redundant `count: 1`, empty arrays and all-six ability lists. Two 0–20 selection menus use `value_range: [0, 20]`; Battle scars declares `bonuses_per_value: {hpFlat: 1}` instead of 21 repeated effects. Missing ordinary ability lists mean configured abilities in configured order; dynamic casting/combat ability pickers default to no extra abilities, preserving their restriction.

Keep an upgrade's complete printed `rules` and simple `bonuses` beside its option where the match and condition are exact. Do not copy multi-condition, repeated or state-dependent effects into unconditional options. Printed descriptions stay complete in the built compendium. Text-only and table-managed rules remain readable and authoritative.

## Compiler and creation

The source compiler produces one validated shared runtime `entry.automation` for every current feat. Default acquisition limit is one; `repeat: unlimited` compiles to the existing client ceiling 100, finite printed limits remain finite. Derive ability-increase classification from actual declared effects, with explicit overrides where needed (including Wildspeech). There is no authored feat `automation` or `automation_rules` compatibility form. Existing shared class/race runtime mechanics remain the engine; source normalization is compilation, not a save adapter.

Only after the source format is complete, make feat selection/classification/repeat handling use these definitions directly. Remove feat prose fallbacks, the duplicate declared-versus-legacy feat prerequisite merge, and stale unused `featBenefits` saved state. Requirements retain one current human-readable/finite-annotation route; do not port a new English-language rules engine. Old character saves and old source shapes need no migration or alias registry.

Creation verification must cover fresh characters, prerequisites before a feat's own benefits, ability choices, repeat tiers, chronological training/rebasing, multiclass ownership, selected spells/upgrades, resources and removal. Preserve real target confirmations and historical sacrifice facts. During integration, correct only verified straightforward declaration omissions matching printed rules, with tests and an explicit log; current empty/broken metadata is not a game rule to preserve. Candidate bounded fixes are Power source (+2 rest dice), Small infiltrator (+3 Stealth), Child of Og (+2 Intimidation and Block checks) and Wildspeech's existing printed acquisition tiers. No new active tracking pools or class-pool engine are added.

## Verification and delivery

Freeze raw rules, catalog, metadata and effective feat behavior before editing. Compare all 156 printed rules, requirements and actual effects; distinguish deliberate organization/default changes and explicitly logged corrections. Every unrelated rule/configuration remains unchanged. First prove source compilation, then fresh creation through the actual sheet modules. Run build, complete Python and bounded-concurrency JavaScript suites, obtain independent review, log all data edits, integrate and push under the user's existing instruction. No cleanup of other catalogs follows automatically.
