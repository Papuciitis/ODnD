# December 7 spell feedback integration review

The final source data passed review. Replaying all 14 reported scalar changes and the Ice Mantis Devil’s Darkness snapshot on the four complete baseline monster documents produced exact matches with the live YAML.

## Monster references

- The four Darkness scalar snapshots, three Question Evil snapshots, and one Corrode snapshot exactly match the importer’s current-spell formatter. The Darkness snapshots include the passive once. The Ice Mantis Devil’s native snapshot also matches the spell’s current fields, including its separate passive and the 7th-level upgrade description.
- Infernal Commando uses the verbal 40-foot-radius Darkness centered within 60 feet and keeps its daily casting limit and intrinsic 120-foot darkvision. Ice Mantis Devil uses the same spell geometry and component, keeps its three shared Infernal Magic uses, one-minute creature-specific concentration cap and CON +7 checks, and gains the approved 100-foot darkvision. Its ability to see invisible creatures still reaches 60 feet.
- Dream Vestige retains its reaction trigger, no-slot casting, DC and target cap, sleep duration and waking procedures, and backlash. Half-Orc Spellbinder keeps its Corrode item and construct effects, along with its creature-specific casting and Block rules. The incomplete creature clause is gone.

## Pending questions and similarity findings

- Slow and Override Undead are the two removed spell questions. Corrode still asks for the missing Fire Damage to Wielder operand. Darkness now asks whether the approved 100-foot range header or the effect’s 60-foot targeting distance is intended, with both distances preserved in the rule.
- All six similarity findings extend pending review metadata. The legacy Hex mechanics and creature proposal mechanics are identical to the baseline. Phantasmal Force, Energy Beam, Prismatic Shards and Soulfire each match the canonical spell name and group used by the added links.

## Archive

All 18 archived originals match the manifest’s SHA-256 hashes. The archived YAML also matches the pre-edit snapshot for every file available in both locations. This review covered source data and the importer formatter.
