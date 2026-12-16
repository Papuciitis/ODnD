# December 7 spell feedback review

The spell data matches all 17 approvals and all 9 direct changes requested on rejected spreadsheet comparisons. I found no unintended canonical spell-rule changes. The remaining review notes include similarity checks documented below.

This promotion review preceded the final comparison-note updates. The byte-for-byte Hex check below describes that stage; the later changes affect only `spell_review` metadata and are verified in `integration-review.md`.

## Approved Hex conversions

I compared all 10 actual entries in `data/spells/review-approved-hexes.yaml` directly with the corresponding `spell_review.conversion` objects and the author’s notes. All names follow the published Title Case convention. Each name and spell ID is unique across the spell sources. The legacy Hex YAML matches the baseline byte-for-byte, and the published entries omit the design notes and review questions.

| Approved conversion | Rules compared |
| --- | --- |
| Runic Blink | Bonus-action teleport to a visible, unoccupied space within 30 feet, with 20 feet per higher slot. |
| Force-Marked Shot | The ranged weapon mark, +1 Block and Perception checks, single empowered attack, duration and slot scaling match. |
| Njorn's Frost Rune | The marked surface, entry and start-of-turn damage, Dexterity disadvantage, detonation save, damage and upcast match. The existing reaction timing and interaction with the rune’s own Dexterity save remain as written. |
| Runelight | Touch light, one marked object, one projectile hit and the two upgrades match. The structured upgrades preserve the level 3, 7 and 11 choices and the repeatable die-and-duration option. |
| Yjs's Returning Rune | Revival at 0 HP, area healing, one save retry and level-6 scaling match. The separate Rune of Yjs remains under review. |
| Distracting Curse | The 1d3 penalty, concentration, one target, nonstacking and increased range match. The note about stronger higher-level conditions describes a possible later revision. |
| Noth's Malediction | The failed Charisma save reduces the target’s listed DCs, as confirmed in the note. The roll-once rule and level 3 and 4 thresholds match. |
| Paralyzing Sigil | The action plus bonus action, target’s save choice, concentration and start-of-turn retry match. |
| Savat's Desperate Rune | The note lowers the spell level from 5 to 4. The death-save cost remains in force. The revised wording identifies the death save slot explicitly, and the spell still starts with five dice or six with a level-6 slot. |
| Shadow Decoy | The penalties apply to the decoy, as implied by the draft. Shared action and movement allowances, HP, defenses, resource restrictions, and higher-slot benefits match. |

## Approved spreadsheet rules

| Worksheet row | Published result |
| --- | --- |
| 313 Darkness | The approved area, component, light reduction, passive darkvision and attack/DC bonus, and 7th-level scaling are present. The worksheet header says 100 feet and the effect specifies a point within 60 feet. The implementation preserves both and records the conflict for the author. |
| 22 Shocking Grasp | The author requested only the higher-level clause. A field-level comparison confirms that it is the sole change. |
| 35 Sleep | Changes the reaction to an action and removes the reaction-trigger draft note. The Constitution save, highest-health-first order, target cap, caster save and upcast remain in place. |
| 52 Slow | The new 15-foot, somatic spell reduces movement and jump speed, penalizes attacks, permits a start-of-turn save and halves fall damage. It uses three paragraphs and removes the unrelated lightning clauses. |
| 72 Override Undead | The replacement includes an Intelligence save, concentration, a free-action command, the alternative for bound or controlled undead, immunity for fully sentient undead, and additional targets when upcast. |
| 76 Animate Item | The 10-foot casting range, one-hour duration, 500-foot operating boundary and actions match. The linked Animated Item profile has 18 AC, 10 HP, no Block, +1 saves and the +2 item bonus. The approved row leaves creature movement, attacks and wand charges to the existing open rule question. |
| 233 Major Blessing | The revised schools, save retry, +1d6 attribute bonus, 1d10-minute duration and optional rest die for a one-hour duration match. |

## Changes requested on rejected comparisons

| Spell | Result |
| --- | --- |
| Corrode | Removed the unfinished creature fragment and kept the existing item and construct rules. The incomplete Fire Damage to Wielder upgrade remains an author question. |
| Purifying Fire | The 7th-level save applies On-Fire/Burning only when the target lacks it. The base spell and other upgrades are unchanged. |
| Guidance and Saving Grace | Moved the existing passive text into dedicated Passive fields without changing the bonuses or triggers. |
| Animate Skull | Removed the unused MOD definition. Kept the spell's casting-bonus servant cap and the original Animated Skull statblock. The summon link explicitly restores the chosen skill using the caster’s Arcana check bonus, as printed in the prior spell source at line 159. |
| Question Evil | Removed only the repeated eligibility sentence. |
| Sangrila and Cloak of Mist | Moved the existing scaling into Higher Levels. The live base and damage rules remain intact. |
| Assassin's Arrow | Adopted the requested name while keeping the Cursed Bolt ID and entire existing rule. |

Heightened Vigor already has its Mystic focus upgrade for the 10-foot cone in `data/spells/workbook-mystic.yaml:21`. Bestow Might is a separate Oath spell with its own workbook row. The author’s upgrade request is satisfied on Heightened Vigor.

## Similarity checks requested in notes

- **Hex of Death / Death Omen.** Mystic 4 Primordial Roar already forces a death save on a critical failure (`data/draft-spells/lvl-4-mystic-spells.yaml:50`). Occult 5 Power Word: Contract has a conditional forced death save (`data/draft-spells/lvl-5-occult-spells.yaml:68`). Occult 2 Necrotic Curse overlaps on single-target necrotic damage and a critical-failure payoff (`data/spells/workbook-occult.yaml:471`). The Death Omen proposal combines the save with poison and Fatigue damage.
- **Rune of the Snare / Snaring Rune.** Among the closest area spells, Oath 1 Earthen Bonds and Mystic 2 Grasping Green both require concentration (`data/spells/geomancy-approved.yaml:223`, `:341`). The nearest single-target options without concentration are Oath 2 Binding Smite, Mystic 1 Command Nature’s Entangle and Mystic 2 Druidic Staff’s Snare (`data/spells/geomancy-approved.yaml:257`, `data/draft-spells/lvl-1-mystic-spells.yaml:69`, `data/draft-spells/lvl-2-mystic-spells.yaml:127`). The pending Arcane proposal marks a single 5-foot tile at base level.
- **Vanish.** Arcane 1 Minor Invisibility and Arcane 3 Illusory Decoy cover short self-invisibility (`data/draft-spells/lvl-1-arcane-spells.yaml:299`, `data/draft-spells/lvl-3-arcane-spells.yaml:230`). Arcane 4 Concealment Rune and Mystic 6 Go Unseen cover invisibility plus magical nondetection (`data/draft-spells/lvl-4-arcane-spells.yaml:122`, `data/draft-spells/lvl-6-mystic-spells.yaml:38`).
- **Revealing Glow.** Arcane 2 Prismatic Shards illuminates concealed or invisible creatures (`data/draft-spells/lvl-2-arcane-spells.yaml:296`). Mystic’s Third Eye reveals invisible creatures and illusions to its caster, and Faefire attaches an area-applied mark that improves critical range (`data/draft-spells/mystic-cantrips.yaml:186`, `data/draft-spells/lvl-1-mystic-spells.yaml:100`). Soulfire supplies illumination and damage (`data/draft-spells/mystic-cantrips.yaml:148`). The pending proposal combines revelation with attack advantage for any attacker who sees the outline.
- **Private Phantasm.** The donor name Phantasmal Force exists in Occult 2 as multi-shape force damage and knockdown (`data/spells/workbook-occult.yaml:344`). Arcane Minor Illusion supplies sensory effects and upgrades (`data/spells/arcane_cantrips.yaml:140`). Private Phantasm would deliver a multisensory illusion to one observer and has no physical body.
- **Lightning Line.** Arcane 3 Energy Beam is a direct same-level comparison (`data/draft-spells/lvl-3-arcane-spells.yaml:171`). It projects a 60-foot ray, with a Dexterity save against 3d6 fire and 3d6 lightning damage. On success, the target takes only lightning damage. The pending proposal uses a 100-foot line and lightning damage only.

## Evidence and scope

I compared all existing canon spell entries against the baseline. The 16 changes match the seven approved worksheet entries and nine scoped fixes, with ten new conversion entries. No original spell IDs were removed. Both linked summon profiles were checked against the baseline. All 51 nonempty comments match the review report verbatim, including notes on decisions left pending. This review checked source rules, the author’s notes, and the disposition report. The main integration pass owns the rendered queue, source previews and monster rule snapshots.
