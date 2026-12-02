# Remaining authoring and client work

Current priority: human-readable, self-contained tabletop content. Optional client assistance should reduce work at the table without requiring a complete simulator or compatibility with pre-version-1 saves.

The audited class-list name handlers, count tables and reader supplement map have been replaced by [local source annotations](character-choice-layouts.md). This covers the earlier prerequisites, corresponding automatic upgrades, nested lists, repeat limits, class alternatives, optional pairs and six earlier-list routes. Adding equivalent content uses its own YAML rather than another class-name branch.

| Area | Remaining boundary | Useful next step |
| --- | --- | --- |
| Legacy class file wrappers | `compiler.py` still recognizes the original unwrapped `class_occultist.yaml` and `arch_spellblade.yaml` filenames. | These could become ordinary `section`/`entries` collections in an editorial cleanup. New classes and archetypes already use the standard collection format without a new loader branch. |
| Prerequisite wording | Some capability requirements still recognize specific spell/damage/cost phrases. | Keep useful existing checks; use source-owned `confirm` for uncertain eligibility instead of adding feat-name handlers or an exhaustive taxonomy. |
| Exceptional transformations | Adversary's Darkened path correspondence, special talents and open-ended spell alterations remain printed/player-managed. | Use player records and table adjustments unless a small existing operation clearly represents the rule. |
| Source questions | Improved warmage method's later pick, incomplete Scholar/Shadow entries, Wildshaper passages and embedded Oath of power require editorial decisions. | Preserve the rules pending clarification; Warmage's separate ordinary method cadence is explicit and now supported. |

Generic arithmetic, dice types, standard UI controls and casting pool models are common client operations. They do not need a content-specific handler when a new rule uses an already supported field.

Further spell-capability prerequisites can use the existing source-owned `confirm` item where inferring eligibility from prose is too uncertain. Do not introduce an exhaustive spell taxonomy or history tracker for one prerequisite.

Keep spell-specific creatures in spell YAML; independently authored shared creatures can be referenced by name. Creature configuration can use explicit options, full effect text and straightforward numerical fields.

Current editor usability and validation remain useful work. Historical manual-pool/import-spending compatibility in the casting client is not a pre-version-1 requirement and should not be expanded when adding content.

Open rule questions remain in [the author notes](../ai_data_design_points_of_interest.md) and [rules review](rules-review.md), including Oath of power's embedded passage and Bounty armor's “and/or” wording. Preserve the printed rules until clarified. Integrate the separate tabletop prototype only when requested.

The earlier December automation plans and audit are historical. They do not require completing a videogame-style model of every reroll, event, duration, target type or history rule.
