# Remaining authoring and client work

Current priority: human-readable, self-contained tabletop content. Optional client assistance should reduce work at the table without requiring a complete simulator or compatibility with pre-version-1 saves.

The audited class-list name handlers, count tables and reader supplement map have been replaced by [local source annotations](character-choice-layouts.md). This covers the earlier prerequisites, corresponding automatic upgrades, nested lists, repeat limits, class alternatives, optional pairs and six earlier-list routes. Adding equivalent content uses its own YAML rather than another class-name branch.

Class-list layouts and unambiguous ancestry/class-option mechanics can now sit directly beside their printed rule. Hex bundles declare quantities and shared gates; the build derives repeated control wiring. Begin with the short [author recipes](character-automation.md); the [field reference](character-automation-reference.md) holds implementation details. Native and borrowed list titles use human labels in the builder and its review warnings.

| Area | Remaining boundary | Useful next step |
| --- | --- | --- |
| Further local annotations | 225 relative declarations across 67 other class/archetype owners remain outside this migration, including mechanics for options embedded in plain bullet text and contextual casting modifiers. | Reuse the local format for another clear source position. Keep full rule text intact; avoid rewriting game prose merely to move metadata. |
| Shared requirement wording | Common ability, level, class, ancestry, background, feature and proficiency strings still use their shared finite checks. | Actual casting uses typed source fields; uncertain spell/ability qualities use confirmations. An unrecognized capability phrase stays unresolved. See [requirements](character-prerequisites.md). |
| Target-picker curation | Some owned-target candidate filters still use narrow compatibility text tests alongside structured fields. | These curate a player's target options and do not authorize a feat prerequisite. Prefer explicit supported data or a player record when a new interpretation would require an exhaustive classifier. |
| Exceptional transformations | Adversary's Darkened path correspondence, special talents and open-ended spell alterations remain printed/player-managed. | Use player records and table adjustments unless a small existing operation clearly represents the rule. |
| Source questions | Improved warmage method's later pick, incomplete Scholar/Shadow entries, Wildshaper passages and embedded Oath of power require editorial decisions. | Preserve the rules pending clarification; Warmage's separate ordinary method cadence is explicit and now supported. |

Generic arithmetic, dice types, standard UI controls and casting pool models are common client operations. They do not need a content-specific handler when a new rule uses an already supported field.

All eight legacy catalog loaders now use [standard collections](source-collections.md) at arbitrary paths. Creature themes are local fields rather than a separate name registry, and the unused snapshot-directory bypass is gone. Global `rules-config.yaml` remains a typed configuration service for shared game settings; it is not an entry-name dispatch table.

Further spell-capability prerequisites can use the existing source-owned `confirm` item where inferring eligibility from prose is too uncertain. Do not introduce an exhaustive spell taxonomy or history tracker for one prerequisite.

Keep spell-specific creatures in spell YAML; independently authored shared creatures can be referenced by name. Creature configuration can use explicit options, full effect text and straightforward numerical fields.

Current editor usability and validation remain useful work, including plain source-local errors and more short examples for ordinary editing. Historical manual-pool/import-spending compatibility in the casting client is not a pre-version-1 requirement and should not be expanded when adding content.

Open rule questions remain in [the author notes](../ai_data_design_points_of_interest.md) and [rules review](rules-review.md), including Oath of power's embedded passage and Bounty armor's “and/or” wording. Preserve the printed rules until clarified. Integrate the separate tabletop prototype only when requested.

The earlier December automation plans and audit are historical. They do not require completing a videogame-style model of every reroll, event, duration, target type or history rule.
