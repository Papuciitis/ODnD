# Remaining authoring and client work

Current priority: human-readable, self-contained tabletop content. Optional client assistance should reduce work at the table without requiring a complete simulator or compatibility with pre-version-1 saves.

The remaining content-name adapters are concentrated in irregular class-list layouts and their counts. They create ordinary player choices from older prose structures; some still contain count schedules or ability-bonus values. They are separate from the large passive/choice fallback tables and resource prose scanners removed in this pass.

| Area | Remaining source-specific layouts | Next useful boundary |
| --- | --- | --- |
| Earlier-list prerequisites | Stormblade aspects/invocations and Scholar schools/secrets | Keep prerequisite wording visible; use a small explicit local choice structure or player record when changing these sources. |
| Automatic later upgrades | Warmage, Ascendant and Ascended sorcerer corresponding upgrade lists | Keep useful fixed benefits; avoid building a general upgrade-tree interpreter merely to replace these layouts. |
| Nested choices and counts | Fool's minor traits, Cantrip mastery's native list, Bard inspiration repeat limits, Shadow mage progression and Wildshaper's split list | Put their remaining count/limit values alongside readable local structure; record exceptional alterations at the table. |
| Special alternatives | Occultist ASI pairs, Barbarian's +1 physical ability bonus capped at 24, Ki channeler's two-pick alternative and six earlier-list route constructors | Occultist option mechanics are already source owned. Other layout flags and some bonus/count values remain in these constructors; move them only through a small, understandable source form. |
| Malformed source heading | Mycologist's “At 6th alchemist method” | Preserve its existing level-six behavior until an explicit source-level field or author wording correction replaces the repair. |
| Reader supplements | Occultist ritual options and Spellblade art/exploit options links | A source-owned related-content reference can replace the small reader name map. |

Generic arithmetic, dice types, standard UI controls and casting pool models are common client operations. They do not need a content-specific handler when a new rule uses an already supported field.

Further spell-capability prerequisites can use the existing source-owned `confirm` item where inferring eligibility from prose is too uncertain. Do not introduce an exhaustive spell taxonomy or history tracker for one prerequisite.

Keep spell-specific creatures in spell YAML; independently authored shared creatures can be referenced by name. Creature configuration can use explicit options, full effect text and straightforward numerical fields.

Current editor usability and validation remain useful work. Historical manual-pool/import-spending compatibility in the casting client is not a pre-version-1 requirement and should not be expanded when adding content.

Open rule questions remain in [the author notes](../ai_data_design_points_of_interest.md), including Oath of power's embedded heading and Bounty armor's “and/or” wording. Preserve the printed rules until clarified. Integrate the separate tabletop prototype only when requested.

The earlier December automation plans and audit are historical. They do not require completing a videogame-style model of every reroll, event, duration, target type or history rule.
