# Completed spell-creature encounter references

These eleven creatures have explicit size/type, reconstructed abilities, named powers and provisional encounter CRs. Their original spell-facing fields remain intact. HP, AC, Block and damage formulas still use the real creator's values when a spell creates the creature. Each creature shows one current statblock. Its exact original printed statistics remain available in the closed **Sources and conversion notes** section.

Standalone reference inputs are casting bonus +3, casting attribute total 16, save DC 15, creator AC 18 and Arcana bonus +7. They describe reference encounters rather than a required character build. Use actual caster inputs and the creating spell's modifications for summons.

| Creature | Provisional CR | Reference HP | Reference AC |
| --- | ---: | ---: | ---: |
| Animated item | 1/4 | 10 | 18 |
| Bound wraith | 5 | 48 | 19 |
| Dark spirit | 2 | 22 | 18 |
| Greater elemental | 6 | 49 | 18 |
| Lesser skeleton | 1/4 | 7 | 15 |
| Minor wisp | 1/8 | 4 | 20 |
| Necrofungus undead | 3 | 42 | 15 |
| Poisoned spiderling | 0 | 1 | 13 |
| Servant wisp | 0 | 2 | 10 |
| Shadow apparition | 6 | 36 | 20 |
| Siege golem | 8 | 200 | 13 |

Dice means round down. Main HP fields retain their formulas. Siege golem retains `casters AC - 5` and its Arcana-based Block formula; the reference AC uses creator AC 18 and the reference Block check is +8. Necrofungus uses a Small reference corpse; larger corpses still apply the spell's Multi-form changes.

Creation, commands, costs, durations, higher slots and upgrade choices remain in the creating spells. A summoned siege frame receives no automatic reference ram, Golem Hands or turret. An animated item receives no universal tool attack or wand activation. Spiderling explosions still use the caster's bonus action or reaction through Spawn spiderlings; neither wisp gains an invented damage attack.

Standalone-only defaults for omitted reach, range, save DC or timing are labeled beside the relevant power. Reference caster inputs and average HP are in the closed **Notes** section. The original profiles retain their source omissions for the GM.

When a spell's printed creature genuinely differs from a converted reference creature, keep only the differing values in a short, clearly named trait on that same creature. Shared statistics and powers appear once. Keep creation, control, costs, durations, selections and upgrades in the creating spell. Historical whole-profile text belongs in `reference/monsters/provenance.json`, joined to the same creature reference; it does not belong in another active combat trait.

Open source questions are recorded in `ai_data_design_points_of_interest.md`: animated-item capabilities, siege casting/Arcana/immunities, wisp Protect duration, elemental regeneration/healing, Necrofungus's hourly die, Shadow wording and omitted spirit/wraith parameters.

Validation compares existing mechanical scalars/types, complete spell definitions and links, original profiles, character metadata, untouched creatures and golem configuration. Browser checks cover the visible CR/type rows, full statblocks, material controls and family exports.
