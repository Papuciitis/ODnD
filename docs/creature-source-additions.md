# Urban creature additions

The first incremental source batch adds **nine profiles**: eight printed creatures and one completed offspring variant. All use reusable species or role names. They appear under **Urban hunters and strange menageries** in Newest additions and remain in their normal creature families.

The current manual has **406 creatures**, up from 397. Existing creature definitions and provenance records were preserved. The complete [source inventory](creature-source-inventory.md) records the remaining 318 ideas and their readiness.

## Added profiles

| Creature | Original source identity | CR | Editable family |
| --- | --- | ---: | --- |
| Rooftop Blooddrinker | Haunt of Hightower | 6 | [undead](../data/monsters/undead.yaml) |
| Illusionweaver Tentacle Lurker | Mesmerizing Benthid | 2 | [aberrations](../data/monsters/aberrations.yaml) |
| Broodforming Ooze | Biogenic Ooze | 4 | [oozes](../data/monsters/oozes.yaml) |
| Civic Patrol Drone | Azorius Patrol Drone | 1/4 | [constructs](../data/monsters/constructs.yaml) |
| Spybeetle Drone | Dimir Spybug | 1/2 | [constructs](../data/monsters/constructs.yaml) |
| Emberhoof Warsteed | Hellsteed | 1 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Cinderhide Lion | Inferno Lion | 2 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Firebreathing Siege Mammoth | Rakdos Mammoth | 7 | [fiends](../data/monsters/fiends.yaml) |
| Broodforming Ooze Bud | Biogenic Ooze (replicated offspring) | 2 | [oozes](../data/monsters/oozes.yaml) |

## Conversion choices

Printed AC, fixed HP, six ability scores, movement, attack bonuses, skills and source challenge ratings remain. The bud’s CR 2 is an authored estimate and its 48 HP is the full-health-parent example. At creation its maximum and current HP use half the parent’s current HP, rounded down, minimum 1.

The source contains several inconsistent score modifiers, damage averages and hit-dice expressions. Printed modifiers and challenge XP also remain in [the numerical snapshot](../reference/monsters/source/urban-creature-source-2026-12-03.json) and each creature’s source panel. The playable profiles use the supplied scores and fixed HP; no source arithmetic was silently corrected. The lurker’s printed CHA 5 (-2) is retained as evidence while the playable modifier derives to -3. The two drone columns were checked separately, including the spy drone’s 40-foot flight speed in the [original public text](https://homebrewery.naturalcrit.com/share/B18hoAlHE).

Rooftop Blooddrinker’s recovering paralysis becomes Stunned so Constitution recovery saves work under the current conditions. Civic Patrol Drone retains fixed one-turn Paralyzed with an automatic end. Fear uses the current fear stages, and Restrained becomes Snared. Attacks list Block DCs and require an unblocked strike for damage and attached riders; save-only areas remain unblockable.

The blooddrinker’s undefined innate spell references become bounded, self-contained dread, shadow-step and essence-drain abilities using current spell concepts. The tentacle lurker’s images have explicit action costs, concentration, size, range, duration and interaction rules. These are conversions; no spells are added to player lists.

Broodforming Ooze has at most two buds, each lasting 1 minute. The brood shares one action, one bonus action and one reaction per round; each body can move on the parent’s initiative. Buds cannot reproduce. The parent’s profile links directly to the single canonical bud profile. Its cold immunity is preserved, while an explicit conversion lets cold contact suppress regeneration before that immunity.

Spybeetle Drone has an explicit retrieval and playback procedure for its one-hour memory bead. Cinderhide Lion and Firebreathing Siege Mammoth retain their source single-attack actions; neither receives the neighboring horse’s Multiattack. Mammoth Stomp receives bludgeoning as an explicitly completed missing damage type.

## Naming and next batches

The complete naming pass retitles **283 of the 329 source records**; ordinary generic titles stay. This includes the two noncreature cross-references. The [tracked naming map](../reference/monsters/source/creature-source-names-2026-12-03.json) preserves original identities and reasons. Names and aliases were checked against the prior creature catalog and all proposals. Ambiguous source labels such as X stay in historical evidence instead of becoming broad text-replacement aliases.

The remaining 279 mechanically supported profiles are queued by source and family. The 24 Book of Many Eyes contents candidates still need their full creature pages, and 15 lore-only ideas need source mechanics or an authored completion. None is presented as an added playable creature yet. Future batches keep the same generic naming policy and receive their own addition heading.

## Evidence and verification

Source: [More Monsters of Ravnica](https://www.scribd.com/document/727374680/More-Monsters-of-Ravnica), cross-checked against the [original public Homebrewery version](https://homebrewery.naturalcrit.com/share/B18hoAlHE). No artwork or setting lore is imported. The [batch manifest](../reference/monsters/source/urban-creature-batch-2026-12-03.json) maps every profile to its family, source page and conversion notes.

Verification covers canonical membership, source-number retention, the two drone blocks, neutral combat text, Block DCs, evidence joins and the resolved parent/offspring link. The final run passed 517 Python tests; all 917 JavaScript tests passed, with 142 monster reader/editor/catalog checks rerun after the review corrections. The rebuilt catalog contains 406 creatures. Every one of the prior 397 compiled profiles and their links matches the pre-batch catalog.
