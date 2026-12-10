# Creature source additions

Seventeen incremental source batches add **173 profiles**: nine urban creatures, 13 wild beasts, 14 wild hybrids, 16 plants/oozes/spiders, eleven ogres/trolls, twelve ratfolk, eight mawbeasts/vermin, seven constructs, eight undead, six marsh/sea/grotto predators, six behemoths/winged hunters, six mutant/dungeon horrors, three Mistfolk, three arcane predators/mutation horrors, twelve wild folk/fey/forest guardians, fifteen creatures from legend and forgotten lore, and 24 ocular creatures from forgotten editions. All use reusable species or role names. Each batch has its own heading in Newest additions, while profiles remain in their normal creature families.

The current manual has **570 creatures**, up from 397 before these source additions. Existing creature definitions and provenance records were preserved. The complete [source inventory](creature-source-inventory.md) records the remaining 154 ideas and their readiness.

## Urban hunters and strange menageries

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

The remaining 154 mechanically supported profiles are queued by source and family. The 24 Book of Many Eyes contents candidates still need their full creature pages, and 15 lore-only ideas need source mechanics or an authored completion. None is presented as an added playable creature yet. Future batches keep the same generic naming policy and receive their own addition heading.

## Evidence and verification

Source: [More Monsters of Ravnica](https://www.scribd.com/document/727374680/More-Monsters-of-Ravnica), cross-checked against the [original public Homebrewery version](https://homebrewery.naturalcrit.com/share/B18hoAlHE). No artwork or setting lore is imported. The [batch manifest](../reference/monsters/source/urban-creature-batch-2026-12-03.json) maps every profile to its family, source page and conversion notes.

Verification covers canonical membership, source-number retention, the two drone blocks, neutral combat text, Block DCs, evidence joins and the resolved parent/offspring link. After that first batch, the final run passed 517 Python tests; all 917 JavaScript tests passed, with 142 monster reader/editor/catalog checks rerun after review corrections. That build contained 406 creatures. Every one of the prior 397 compiled profiles and their links matched its pre-batch catalog.

## Wild beasts and venomous predators

This second incremental batch adds 13 printed beast profiles, all editable in [beasts.yaml](../data/monsters/beasts.yaml). It appears first in Newest additions as batch order 4.

| Creature | Original source identity | CR | Source |
| --- | --- | ---: | --- |
| Black-Eyed Hound | Black-Eyed Hound | 1 | text heading |
| Sawtooth Crow | Bloodcrow | 1 | text heading |
| Ghost Beetle | Ghost Beetle | 1/8 | text heading |
| Moor Hound | Moor Hound | 1 | text heading |
| Polar Ape | Polar Ape | 3 | text heading |
| Water-Running Steed | Velocimare | 3 | text heading |
| Giant Anaconda | Giant Snake, Anaconda | 3 | p. 16 |
| Giant Pit Viper | Giant Snake, Pit Viper | 2 | p. 17 |
| Giant Python | Giant Snake, Python | 4 | p. 18 |
| Giant Rattlesnake | Giant Snake, Rattlesnake | 2 | p. 19 |
| Giant Spitting Cobra | Giant Snake, Spitting Cobra | 1 | p. 20 |
| Striped Musk Bear | Skunkbear | 2 | p. 45 |
| Swarm of Famine Rats | Swarm of Famine Rats | 1 | p. 46 |

Sources: [Forgotten Bestiary I](https://www.scribd.com/document/963637010/Forgotten-Bestiary) supplies the six hound, bird, beetle, ape and steed profiles; [Volume V](https://www.scribd.com/document/978541541/Forgotten-Bestiary-5) supplies the five snakes (pp. 16–20); [Volume IV](https://www.scribd.com/document/998809930/Forgotten-Bestiary-4) supplies the musk bear and rat swarm (pp. 45–46). The accessible Volume I text did not retain page numbers, so its headings and extraction line ranges are recorded without invented pages.

The [numerical and ability snapshot](../reference/monsters/source/wild-beast-source-2026-12-03.json) retains fixed values, dice, printed modifiers and XP. The [batch manifest](../reference/monsters/source/wild-beast-batch-2026-12-03.json) records per-creature conversions. Printed core statistics stay fixed even where their arithmetic disagrees. Natural armor adds no Block training; attacks use bonus + 8 for Block DC. Automatic constriction and save-only displays or sprays cannot be Blocked.

Conversion rulings complete these missing procedures:

- Sawtooth Crow keeps its individual turn and HP in a tight three-to-six-crow formation; its source count-based damage bonus is capped at +6. Each crow benefits from one flock, and must leave a shared target space using normal movement before attacking after formation breaks. No merged swarm profile or extra attacks are created.
- Ghost Beetle glows with dim light for 10 ft.; new light exposure replaces its stored duration. Radius, brightness and nonaccumulating storage are completions.
- Moor Hound holds one target. Its missing escape DC becomes 14, and Pounce uses a +4 body check, no damage, the printed DC 14 knockdown save and normal movement.
- Water-Running Steed activates Full Gallop as a bonus action, once per 24 hours. Continued running supports it over quiet water; stopping, inability to move or expiry removes that support.
- Giant Anaconda and Giant Python resolve the start-of-turn escape save before crushing damage. They hold one target each, with Grappled and Snared, and have no Swallow.
- Cobra Spit’s successful-save next-attack penalty expires at the end of the target’s next turn. Striped Musk Bear uses an action for its otherwise unspecified spray activation.

Black-Eyed Hound’s two fear effects retain separate success immunities and use current Afraid rules, including repeated fear. Polar Ape’s display and Cobra Threat Display remain narrow attack penalties rather than global fear conditions. Current Poisoned affects recovery saves. Swarm of Famine Rats retains the source’s unrestricted fire and physical resistances; it has one HP pool and normal turn, reduced bites at half HP, and no disease-on-hit or controller.

Verification for the second batch passed 61 targeted Python tests and 80 JavaScript catalog/editor/view checks. After review corrections, the 15 Python batch/content checks and all 80 JavaScript checks passed again. The rebuilt catalog contains 419 creatures. All 406 prior canonical profiles, compiled profiles and links, and archive records match the saved baseline. The independent review confirmed all 13 printed cores, attack bonuses and damage choices; its two important and three minor findings were corrected.

## Wild hybrids and ambush predators

This third incremental batch adds 14 profiles, shown first in Newest additions as batch order 5. Their original names and all numerical evidence remain traceable in the [source snapshot](../reference/monsters/source/wild-hybrid-source-2026-12-03.json) and [batch manifest](../reference/monsters/source/wild-hybrid-batch-2026-12-03.json).

| Creature | Original source identity | CR | Editable family |
| --- | --- | ---: | --- |
| Alligator-Jawed Frog | Croagator | 6 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Tentacled Crab | Octocrab | 3 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Terrorhowl Ravager | Ravager | 3 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Sand Swimmer | Sand Swimmer | 1 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Swamp Octopus | Swamptopus | 1 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Hawk-Winged Tiger | Tigerhawk | 6 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Ice-Burrowing Worm | Vyrmix | 4 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Wolf-Rabbit Pouncer | Wabbit | 2 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Crab Shark | Crab Shark | 4 | [sharks](../data/monsters/sharks.yaml) |
| Killer Frog | Killer Frog | 4 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Boulder Ambusher | Krag-Jaw | 6 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Thornback Canopy Ape | Thornback | 3 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Tendril Whip Ambusher | Whipsnare | 1 | [monstrosities](../data/monsters/monstrosities.yaml) |
| Winged Dragon Hound | Wyrmhound | 2 | [monstrosities](../data/monsters/monstrosities.yaml) |

Sources: eight profiles come from [Forgotten Bestiary I](https://www.scribd.com/document/963637010/Forgotten-Bestiary), where extraction headings and numbered line ranges replace unavailable page numbers. Six come from [Volume V](https://www.scribd.com/document/978541541/Forgotten-Bestiary-5): Crab Shark p. 10, Killer Frog p. 27, Boulder Ambusher p. 28, Thornback Canopy Ape p. 39, Tendril Whip Ambusher p. 41 and Winged Dragon Hound p. 42.

Source AC, fixed HP, six scores, movement, skills, saves, attack bonuses, damage choices and CR stay fixed. Alligator-Jawed Frog keeps printed proficiency +2 at CR 6; Boulder Ambusher keeps +4 at CR 6. Sand Swimmer keeps its printed +8 Bite and 1d4 + 2 damage: one target completes its literal # target placeholder, and no fabricated fixed damage average is shown. Hawk-Winged Tiger’s undefined bonus Bite uses its actual Beak profile.

Grapples have explicit capacities, occupied-limb rules, escape costs and paired-condition release. Swamp Octopus holds three Medium-or-smaller captives; blood drain is once per captive per round and receives piercing as its missing damage type. Tentacled Crab’s escape disadvantage applies only to its tentacle hold. Hawk-Winged Tiger retains delayed carrying, target-specific attack disadvantage and the printed damage-triggered drop save.

Swallowers have one stomach captive each, internal attack and cover rules, regurgitation timing and a corpse exit. Each can also use an action to regurgitate living prey or remains, clearing stomach capacity and its swallow effects without changing HP or life state. Crab Shark only swallows a creature its bite reduces to 0 HP. Its printed end-of-next-turn death deadline remains an explicit creature ability; rescue or shark death cancels that deadline and preserves the victim’s actual HP/life state. Boulder Ambusher’s standalone Swallow uses a Strength save within 10 ft.; the efficient Multiattack version requires its qualifying unblocked Bite.

Ice-Burrowing Worm’s Frost Spit has one target measured from the worm, distinct near/far branches, and a 36-HP encasement. AC 10, one-minute duration and nonstacking coatings are completions. Its local breathing procedure adapts Sea Elf Sentinel’s existing Gills completion, with twice-Constitution rounds of grace followed by escalating saves; it grants no new global suffocation rule. The aura’s stray source name refers to this worm, and the conversion excludes the worm itself.

Killer Frog’s skin and Thornback Canopy Ape’s thorns are contact-triggered retaliation and can apply even when they Block the incoming hit, as allowed by current Block’s hit-trigger distinction. Their automatic damage cannot be Blocked. Attached riders on the hybrids’ own attacks require unblocked strikes. Normal fear escalation applies. Lunge/wing-buffet movement is bounded within its paid action; leaps use the ordinary movement budget. Separate dragon-hound recharge actions do not share a pool or join Multiattack.

Verification for the third batch passed 65 targeted Python tests and 80 JavaScript catalog/editor/view checks. Following the independent review’s voluntary-regurgitation completion, 11 affected Python batch/content checks and all 80 JavaScript checks passed again. The final build contains 433 creatures. All 419 previous canonical profiles, compiled profiles and links, and archive records match the saved baseline. The review confirmed all fourteen source cores, bonuses, attacks, damage choices and defenses.

## Webs, spores and living slime

This fourth step adds 16 profiles under batch order 6. Their [source snapshot](../reference/monsters/source/web-spore-slime-source-2026-12-03.json) retains all printed numbers/modifiers and mechanical source facts; the [batch manifest](../reference/monsters/source/web-spore-slime-batch-2026-12-03.json) records placement and explicit conversions.

| Creature | Original source identity | CR | Editable family |
| --- | --- | ---: | --- |
| Dragon-Mawed Thorn Plant | Dragontrap | 9 | [plants](../data/monsters/plants.yaml) |
| Dread Willow | Dread Willow | 4 | [plants](../data/monsters/plants.yaml) |
| Fungal Creeper | Fungal Creeper | 1/2 | [plants](../data/monsters/plants.yaml) |
| Fleshdrinker Tree | Fleshdrinker Tree | 6 | [plants](../data/monsters/plants.yaml) |
| Forest Trapper | Forest Trapper | 1/2 | [plants](../data/monsters/plants.yaml) |
| Adaptive Ooze | Adaptive Ooze | 6 | [oozes](../data/monsters/oozes.yaml) |
| Bloodfed Ooze | Bloodspawn Ooze | 4 | [oozes](../data/monsters/oozes.yaml) |
| Water Pudding | Water Pudding | 3 | [oozes](../data/monsters/oozes.yaml) |
| Jelly Walker | Jelly Walker | 2 | [oozes](../data/monsters/oozes.yaml) |
| Static Ooze | Static Ooze | 2 | [oozes](../data/monsters/oozes.yaml) |
| Skull-Headed Crawler | Death Crawler | 2 | [spiders](../data/monsters/spiders.yaml) |
| Giant Black Widow Spider | Giant Spider, Black Widow | 2 | [spiders](../data/monsters/spiders.yaml) |
| Giant Brown Recluse Spider | Giant Spider, Brown Recluse | 2 | [spiders](../data/monsters/spiders.yaml) |
| Giant Goliath Spider | Giant Spider, Goliath | 3 | [spiders](../data/monsters/spiders.yaml) |
| Giant Huntsman Spider | Giant Spider, Huntsman | 3 | [spiders](../data/monsters/spiders.yaml) |
| Giant Trapdoor Spider | Giant Spider, Trapdoor | 2 | [spiders](../data/monsters/spiders.yaml) |

Sources: [Forgotten Bestiary I](https://www.scribd.com/document/963637010/Forgotten-Bestiary) supplies six profiles using extraction headings/line ranges because page numbers were not retained. [Volume V](https://www.scribd.com/document/978541541/Forgotten-Bestiary-5) supplies Fungal Creeper p. 15, Jelly Walker p. 26 and Static Ooze p. 37. [Volume IV](https://www.scribd.com/document/998809930/Forgotten-Bestiary-4) supplies the two hunting plants pp. 24–25 and five spider variants pp. 26–30.

Printed cores, attacks and source contradictions remain. Dragon-Mawed Thorn Plant keeps PB +2 at CR 9; Fleshdrinker Tree keeps PB +2 at CR 6. Adaptive and Bloodfed Ooze retain STR 15 while preserving the printed +3 as evidence. Water Pudding receives bludgeoning as its missing Pseudopod damage type. Dread Willow’s undefined branches attack becomes its printed Entangling Roots in Multiattack, with no invented branch damage.

Bloodfed Ooze uses the general split rule instead of the contradictory source example. A lineage has at most two living bodies and shares one action, bonus action and reaction, with at most four Pseudopods attacks per round. Split current HP divides after feeding, maximum HP stays fixed, size shrinks with a Medium floor and returns to Large at full HP, and splitting never refreshes resources. Adaptive Ooze’s copied AC, intrinsic damage defenses and one natural attack have explicit exclusions; it gains no copied items, turns, spellcasting or special features.

Engulf/hold effects have capacities, transportation, escape timing and release procedures. Existing Sea Elf Sentinel Gills supplies the local airless-enclosure completion where a source says the captive cannot breathe. Bloodfed Ooze and Forest Trapper gain no unprinted suffocation. Poison damage immunity does not automatically grant Poisoned condition immunity; Bloodfed Ooze receives no generic ooze condition immunities.

Spider variants remain distinct. Black Widow’s recovering paralysis becomes Stunned so its printed Constitution retry works. Goliath’s indefinite venom gains a one-minute limit and end-turn recovery. Brown Recluse keeps its infected wound, dawn loss, daily Constitution checks and magical-healing cure; maximum HP returns after a post-cure long rest, and current Lesser restoration gives its permitted retry rather than the source’s instant cure. Huntsman and Trapdoor retain direct on-hit poison damage before the condition save. No spider receives an unprinted Web attack.

Skull-Headed Crawler keeps fixed conditional Paralyzed without impossible recovery saves, plus explicit gaze facing/exposure/release. Jelly Walker’s trail remains active for its full minute with one test per creature per turn. Static Ooze’s lightning replacement/healing order and next-attack charge have a defined cap and duration. Owner exclusions for the centered willow scream, fungal burst and static surge are explicit conversion choices. Contact effects can follow blocked incoming hits; these monsters’ own attached attack riders require an unblocked strike.

Verification for the fourth batch passed 69 targeted Python tests and 80 JavaScript catalog/editor/view checks. The build contains 449 creatures. The independent review found no Critical, Important or Minor issues and confirmed all 16 source/evidence joins and exact preservation of the 433 previous canonical profiles, compiled profiles/links and archive records. Printed CRs remain source encounter estimates.

## Storm ogres, armed brutes and trolls

The fifth source step adds eleven profiles under batch order 7. Nine join [Ogres](../data/monsters/ogres.yaml), and two complete variants activate the ordinary [Trolls](../data/monsters/trolls.yaml) family. The [source snapshot](../reference/monsters/source/ogre-troll-source-2026-12-03.json) distinguishes original printed values, inherited chassis and exact variant overrides; the [batch manifest](../reference/monsters/source/ogre-troll-batch-2026-12-03.json) records the conversions.

| Creature | Original source identity | CR | Source page |
| --- | --- | ---: | --- |
| Storm Ogre | Dragon Ogre | 12 | 17 |
| Elder Storm Ogre | Dragon Ogre Shaggoth | 20 | 16, 18 |
| Ratborn Ogre | Rat Ogre | 8 | 50 |
| Ratborn Ogre with Crushing Gauntlets | Stormfiend with Doomflayer Gauntlets | 11 | 50, 52 |
| Ratborn Ogre with Lightning Gauntlets | Stormfiend with Shock Gauntlets | 10 | 50, 52 |
| Ratborn Ogre with Drill Fists | Stormfiend with Grinder Fists | 10 | 50, 52 |
| Ratborn Ogre with Rotary Cannons | Stormfiend with Ratling Cannons | 11 | 50, 52 |
| Ratborn Ogre with Poison Launchers | Stormfiend with Globe Launchers | 11 | 50, 52 |
| Ratborn Ogre with Flame Projectors | Stormfiend with Warpfire Projectors | 11 | 50, 52 |
| Stonehide Troll | Stone Troll | 6 | 72 |
| Bilefen Troll | River Troll | 6 | 72 |

Source: the supplied Ionus’ Compendium of Strange Creatures 2021 PDF. Pages 16–18, 50–52 and 72 were rendered and visually checked. The base Ratborn Ogre’s six scores are 24/14/22/5/11/3; OCR had omitted or misplaced some mental scores. Every armed loadout inherits HP 162, movement, saves and senses, but uses INT 8 and its own explicit overrides. Gauntlet/drill routines replace the natural attacks; three ranged loadouts add their volleys and retain the natural routine with bludgeoning Claw damage. Duplicate Charge does not stack.

Both storm weapons produce a separate knockdown shockwave whether their attack hits, misses or is Blocked. That save-only effect retains the printed target-centered radius and size limit. Frightful Presence remains a separate action. Only Elder Storm Ogre receives legendary actions and the lair/regional rules from page 16. Missing legendary costs, wind/deafness endpoints and regional strike procedure are documented completions. Its external control-weather reference uses the current Djinn Enchanter’s Shape Weather procedure, retaining the source’s lair-centered range, weather choices and indoor permission.

Actual plate armor supplies the three armored loadouts’ Block assumptions: the two AC-18 gauntlet profiles use 2 armor Block and trained Strength checks; the AC-16 drill profile uses 1 armor Block. Matching initiative floors are explicit. Fixed AC/speed stay printed, and no unprinted reduction is imported. Ranged loadouts retain natural AC 13 and DEX-only Block. Their lines, clouds and cones are save-only with no Block, not new player weapon profiles.

The two troll variants use the [official SRD 5.1 Troll](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf#page=351) as their declared donor, because Ionus reprints only variant changes. WotC’s SRD 5.1 is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); existing attribution is in [the monster guide](monsters.md#attribution). Both keep HP 84, donor scores and the explicit regeneration-at-zero exception. Stonehide’s CON +8 is a save bonus, not a score change; magical-damage resistance is not save advantage. Bilefen’s undefined Poisoned condition resistance becomes advantage on avoidance/recovery saves, while Stench keeps its all-troll exemption and one-hour success immunity. Its spray remains 1/24 hours.

Optional clubs use an alternative two-attack routine with explicit equipment handling, not extra attacks on top of the three natural attacks. The existing River Troll in Giants is unchanged; Bilefen’s original source identity is evidence-only rather than an alias that could rewrite that creature. Lore-only Primeval Storm Ogre remains awaiting mechanics.

Verification for the fifth batch passed 74 targeted Python tests and 80 JavaScript catalog/editor/view checks. The build contains 460 creatures. Exact comparisons preserve all 449 previous canonical profiles, compiled profiles/links and provenance entries. Printed CRs remain source encounter estimates.

The independent review found no Critical, Important or Minor issues after visually checking the source pages and confirming inheritance, source joins, inventory totals and prior-record preservation. Encounter balance and printed arithmetic were not reassessed.

## Ratfolk warbands and weapon crews

The sixth source step adds twelve full statblocks under batch order 8 in the ordinary [Ratfolk](../data/monsters/ratfolk.yaml) family. The [source snapshot](../reference/monsters/source/ratfolk-source-2026-12-05.json) retains visually verified cores, modifiers, functional source facts and omissions. The [batch manifest](../reference/monsters/source/ratfolk-batch-2026-12-05.json) records the current conversions.

| Creature | Original source identity | CR | Source page |
| --- | --- | ---: | ---: |
| Ratfolk Assassin | Skaven Assassin | 11 | 46 |
| Ratfolk Night Scout | Night Runner | 1 | 47 |
| Ratfolk Infiltrator | Gutter Runner | 2 | 47 |
| Ratfolk Longrifle Sharpshooter | Jezzail Sharpshooter | 1 | 48 |
| Ratfolk Poison Grenadier | Poison Wind Globadier | 2 | 49 |
| Ratfolk Heavy Infantry | Stormvermin | 2 | 53 |
| Ratfolk Warlord | Skaven Warlord | 13 | 59 |
| Ratfolk Foot Soldier | Clanrat | 1/2 | 60 |
| Enslaved Ratfolk Laborer | Skavenslave | 1/4 | 60 |
| Ratfolk Hellfire Crew | Warpfire Thrower Team | 4 | 61 |
| Ratfolk Rotary Gun Crew | Ratling Gun Team | 4 | 62 |
| Ratfolk Poison Mortar Crew | Poison Wind Mortar Team | 4 | 62 |

Source: the supplied Ionus compendium PDF, pages 46–49, 53, and 59–62, rendered and visually checked. All twelve six-score arrays are verified; OCR omitted several mental scores. Printed fixed AC, HP/dice, speed, saves, skills, attack bonuses and damage types remain. The Warlord keeps HP 161 (17d10 + 68), passive Perception 14, skill +8 and printed attacks/saves even though CR 13 derives current PB +5. Mortar Dagger +5 / 1d4 + 3 and Rotary Gun 23 (5d8) likewise remain. Original names and language are evidence; reusable visible roles use Ratfolk cant where a language was actually printed. Printed language dashes remain.

Sneak Attack retains its source once-per-turn cap and requires actual advantage; a class version does not silently replace it. Bonus-action attacks share that cap. Deep Venom upgrades only a failed blade save, replaces the normal failure, and keeps fixed Paralyzed until the victim’s next turn ends, with no recovery save. Smoke has a documented 1-minute fixed cloud and strong-wind dispersal completion, while its opportunity-attack exemption ends with the activation turn. No sling attack is inferred from scout lore.

The Infiltrator’s missing net attack bonus uses DEX + PB. Legacy Restrained becomes current Snared; the existing Mire Elf Netguard supplies Large-or-smaller capacity, 1-minute duration and AC 10 / 5 HP slashing destruction. Escape DC 14 remains, with explicit STR/DEX escape, one-net capacity and retrieval. A non-damaging net delivers no Sneak Attack. Shield Stand retains half cover, speed 0 and ranged +3; its local +2 AC/DEX-save cover values, facing and relocation procedure are explicit completions. It adds no equipment Block.

Actual worn armor supplies disclosed current Block/training donors while fixed source AC/speed remain. Chain shirt and Splint armor suit give 1 armor Block; the source’s unspecified shields use Kite shield for +2 AC and 1 Block. Bonuses are included once, initiative floors are explicit, and no unprinted reduction is imported. The Warlord’s compact shortglaive/pistol exchange is a creature-specific loadout completion that retains its shield.

The Warlord’s source aura aids all ratfolk humanoids in range, including enemies, against all three current fear stages. Legendary costs default to 1 point each; Command uses the recipient’s reaction for one attack-roll attack, with no Multiattack, spellcasting, area-save blast or command chain. Pistol’s printed once-per-round legendary limit is anchored between the starts of its turns; ordinary Pistol remains a separate action. Riposte requires a miss, not a blocked hit.

Each two-person crew is one Small entity with its printed 5×10-foot footprint and one shared HP pool, Block, turn, reaction and condition state. An overlapping area causes one save and one damage application. Crews gain no extra loader turn, second dagger attack, automatic half-HP member loss or free split into two statblocks. The Rotary Gun’s missing width is 5 feet, using the existing ratborn rotary weapon donor. Save-only cones, lines and gas bursts cannot be Blocked; Gas Mask remains limited to gas. No lingering poison condition/cloud or special indirect-fire benefit is inferred from prose.

The queue now contains 252 ideas: 213 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas.

Verification for the sixth batch passed 78 targeted Python tests and 81 JavaScript catalog/editor/view checks. The build contains 472 creatures. Exact comparisons preserve all 460 previous native profiles, compiled profiles/IDs/links, build source records and provenance entries. Independent review found no Critical or Important issues; its stale inventory-summary count finding was corrected. Printed CRs remain source encounter estimates.

## Fungal mawbeasts and strange vermin

The seventh source step adds eight full statblocks under batch order 9: four in [Monstrosities](../data/monsters/monstrosities.yaml), one in [Spiders](../data/monsters/spiders.yaml), and three in the new ordinary [Fungal Mawbeasts](../data/monsters/fungal-mawbeasts.yaml) family. The [source snapshot](../reference/monsters/source/mawbeast-vermin-source-2026-12-06.json) retains visually verified cores, modifiers, functional source facts and omissions. The [batch manifest](../reference/monsters/source/mawbeast-vermin-batch-2026-12-06.json) records the current conversions.

| Creature | Original source identity | CR | Source page |
| --- | --- | ---: | ---: |
| Mutant War Rat | Brood Horror | 12 | 7 |
| Cave Mawbeast | Cave Squig | 1/4 | 63 |
| Greater Cave Mawbeast | Great Cave Squig | 1 | 64 |
| Colossal Cave Mawbeast | Colossal Squig | 9 | 64 |
| Acid Spore Beetle | Acid Brumer | 1/8 | 8 |
| Poison Spore Beetle | Poison Brumer | 1/8 | 8 |
| Fire-Spitting Crab Spider | Cragspider | 1/4 | 12 |
| Barb-Spitting Lizard | Razordon | 2 | 42 |

Source: the supplied Ionus compendium PDF, pages 7, 8, 12, 42, 63 and 64, rendered and visually checked through independent transcriptions. All printed six-score arrays, AC, fixed HP/dice, movement, saves, skills, attack bonuses and CR remain. Mutant War Rat has INT 3/WIS 12/CHA 2. Small spore beetles retain HP 7 (1d12 + 1), and Small Cave Mawbeast retains HP 13 (3d8). Colossal Cave Mawbeast keeps attacks +9 despite CR 9 deriving current PB +4. Its 45 (6d12 + 6) Bite is correct arithmetic. Barb-Spitting Lizard keeps printed 4 (1d6), 32 (9d6), Perception +2 and passive Perception 10. Natural defenses grant no equipment Block/training; negative checks remain negative even with a zero rested pool.

All three mawbeasts gain the exact 3d6 feet rolled at their turn’s start, without rounding to grid increments. Every triple unlocks a replacement one-action routine, not another action or free attack. The Colossal’s Bite plus Swallow is two attack rolls because Swallow already includes a Bite. A blocked strike does not create a new hold or swallow, and does not end an existing hold.

Colossal Jaw Hold retains the source’s creature-size scope, with one held creature; Medium-or-smaller prey can be carried, while larger prey anchor movement. Its one-creature stomach, internal AC using the body, legal placement, teleport escape and Regurgitate action use the completed Killer Frog donor. Source grapple escape DC 17, 28 (8d6) start-turn acid, 30-damage threshold, DC 15 regurgitation save and 15-foot corpse exit remain. No suffocation timer or extra internal escape check is inferred. Knockdown is bounded to once per target per turn on voluntary movement, excluding forced movement, teleportation and inside/carried captives. The automatic death burst includes its swallowed captive and resolves before corpse escape.

Acid Spore Beetle’s cloud deals no HP damage. It preserves random permanent equipment corrosion, -1 weapon damage or armor AC per failed DC 13 Dexterity save, and destruction at -5. Exposed carried weapons and worn/wielded armor or shields form the random pool; packed items, bodies and ammunition are excluded. No metal-only or nonmagical-only restriction is invented. Marks change no attack bonus, Block DC or armor Block before destruction, and resting/cleaning does not cure permanent damage. Owner exclusion, shield eligibility, primary damage component and an empty-item-pool outcome are explicit completions.

Poison Spore Beetle uses one end-turn roll per cloud to resolve exposure/recovery, avoiding an immediate duplicate retry. Success ends that beetle’s poison; a failed new exposure refreshes one minute, but an outside failed retry does not. Current Poisoned disadvantage applies to recovery saves. Both beetles’ own clouds exclude the host as a declared symbiosis completion, without granting general poison/corrosion immunity. No reproduction death burst or suffocation is added from lore.

Mutant War Rat’s poison belongs only to Bite/Claw. Its death burst affects grounded targets with zero damage on a successful save. Fire-Spitting Crab Spider retains walk 20/fly 10 and poison damage resistance only; its 15-foot stream uses a disclosed 5-foot line width and zero successful-save damage. Barb-Spitting Lizard’s defensive damage triggers on each qualifying melee weapon miss, while a blocked hit remains a hit. Barb Hail targets one creature, with no imported area, Bleeding, ammo limit or recharge. All saving-throw-only and automatic damage is outside Block.

The queue now contains 244 ideas: 205 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas. Colossal Siege Spider remains queued until its summon dependencies receive a complete conversion.

Verification for the seventh batch passed 50 targeted Python tests and 81 JavaScript catalog/editor/view checks. The build contains 480 creatures. Exact comparisons preserve all 472 prior native profiles, compiled profiles/IDs/links, build source records and provenance entries. Independent review visually checked all six source pages and found no Critical, Important or Minor issues. Printed CRs remain source encounter estimates.

## Tomb sentinels and living constructs

The eighth source step adds seven complete profiles under batch order 10 in [Constructs](../data/monsters/constructs.yaml). The [source snapshot](../reference/monsters/source/construct-sentinel-source-2026-12-06.json) retains six full printed blocks and Crystal Golem’s inherited donor/variant facts; the [batch manifest](../reference/monsters/source/construct-sentinel-batch-2026-12-06.json) records the current conversions.

| Creature | Original source identity | CR | Source page |
| --- | --- | ---: | ---: |
| Crystal Golem | Crystal Golem | 10 | 13 |
| Drowned-Soul Mud Construct | Fenbeast | 8 | 20 |
| Funerary Titan | Hierotitan | 25 | 27 |
| Scythewing Sphinx | Necrosphinx | 26 | 36 |
| Serpentine Tomb Sentinel | Sepulchral Stalker | 7 | 44 |
| Burrowing Tomb Scorpion | Tomb Scorpion | 15 | 70 |
| Soulbound War Statue | Ushabti | 8 | 73 |

Source: the supplied Ionus compendium PDF, pages 13, 20, 27, 36, 44, 70 and 73, rendered and visually checked. Every printed core, six-score array, movement value, save, attack and CR remains. Crystal Golem’s complete chassis is the [official SRD 5.1 Stone Golem](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf#page=317), printed p.317/PDF index316, verified directly. Its source force resistance and Crystal Wave replace Slow while retaining the donor’s adamantine exception, Magic Resistance and Magic Weapons. This SRD material is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode); attribution is in [the monster guide](monsters.md#attribution) and donor metadata. No extra Stone Golem entry is added.

Current Block uses Dexterity only for these natural-armored constructs; a negative check stays negative with a zero rested pool. Source Frightened becomes the current fear stages, Exhaustion becomes Fatigue/Exhausted, and petrification immunity has an explicit form/material defense. Immunities are not copied between creatures: the mud construct receives no Paralyzed immunity; the war statue receives no invented condition-immunity list; the sentinel receives its narrow Petrification Ward without unprinted Immutable Form, Magic Resistance, Magic Weapons or tremorsense.

The mud construct heals 3d6 once per resolved spell casting that explicitly targets it. Force damage is independently replaced with healing before force immunity, capped at maximum HP; other effects still resolve. Targeting/area distinctions, multi-bolt limits and timing are declared completions. Its source Multiattack is two Slams plus Absorb. Absorb expends a uniformly selected individual unused slot, without casting a spell; daily uses/charges are not substituted. The printed temporary-HP amount is retained, with an explicit one-hour, higher-pool-only completion.

Titan and sphinx legendary options have explicit 3-point budgets, one option at another turn’s end, start-turn recovery and completed 1-point costs. Their Pound effects retain all grounded creatures, including the owner and allies. Crystal Wave likewise retains its printed all-creature scope, including the golem; its attack-only physical immunity does not prevent this save-only damage. Wave, Absorb, Soul Drain and Sandstone Gaze are completed as magical abilities for current magical-effect defenses, without becoming cast spells. Weapon attacks gain magical status only where the source prints Magic Weapons.

The titan has no invented Multiattack. Its ranged Solar Ray keeps the printed 20-foot distance and +12 attack; the next-attack rider becomes current Exposed after damage with an end-next-titan-turn cap. Its missing Stomp save ability uses Strength from the same block’s Pound. The sphinx retains Frightful Presence plus two Scytheclaws and one Stomp in Multiattack; Stinger remains separate. Only a Scytheclaw critical on 19/20 that reduces a creature to 0 HP causes its printed immediate death.

Scythewing gliding retains the source’s 10:1 ratio and 30-foot standing leap. The external Feather Fall reference was verified in the official SRD, p.142, for 60-foot descent and safe feet-first landing. Explicit fall segments, legal paths, ordinary opportunity attacks and landing reset make the timing usable. Its wings grant no powered flight/hover or player spell. Stomp’s missing save ability uses Strength; no unprinted Magic Weapons is added.

The sentinel’s active bonus-action gaze has mutual-sight/eye exposure and a start-turn full-Blinded aversion option. The printed Dexterity save leads to one delayed Constitution save; the temporary Snared stage ends after either outcome, while a failed save retains damage, random limb loss and death on damage reducing to 0 HP. One non-postponable pending stage, eligible limbs, Maimed/Hobbled/function loss and physical restoration are declared completions. Necrotic immunity changes damage only; petrification/form immunity prevents the transformation. Existing Bloomheal supplies regrowth under its own requirements.

The scorpion has two one-target claws and an action choosing one Claw or Sting, with no added Multiattack or spell absorption. Holds, escape, carrying and loose-ground burrowing are explicit. The war statue’s Multiattack remains melee-only; its bow makes one attack per action. Unerring Aim removes ranged disadvantage and partial cover, while hard targeting limits/full cover remain. Two-handed loadouts use a declared move-action exchange.

The queue now contains 237 ideas: 198 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas.

Verification for the eighth batch passed 50 targeted Python tests and 81 JavaScript catalog/editor/view checks. The build contains 487 creatures. Exact comparisons preserve all 480 prior native profiles, compiled profiles/IDs/links, build source records and provenance entries. Printed CRs remain source encounter estimates.

Independent review visually checked all source/donor pages, confirmed inheritance, completion consistency and prior-record preservation, and found no Critical, Important or Minor issues.

## Barrow spirits and vampiric horrors

The ninth source step adds eight complete profiles under batch order 11 in [Undead](../data/monsters/undead.yaml). The [source snapshot](../reference/monsters/source/barrow-vampire-source-2026-12-06.json) retains printed cores, actions and anomalies; the [batch manifest](../reference/monsters/source/barrow-vampire-batch-2026-12-06.json) records current conversions.

| Creature | Original source identity | CR | Source page |
| --- | --- | ---: | ---: |
| Wheelbound Skeleton | Bonewheel Skeleton | 1/2 | 6 |
| Barrow Wraith | Cairn Wraith | 3 | 9 |
| Spectral Reaper Rider | Hexwraith | 5 | 26 |
| Ghostborne Reliquary | Mortis Engine | 13 | 33 |
| Frostbound Famine Specter | Mourngul | 14 | 34 |
| Deathshriek Bat | Terrorgheist | 13 | 67 |
| Winged Feral Vampire | Vargheist | 2 | 74 |
| Vampire Ravager | Varghulf | 8 | 75 |

Source: the supplied Ionus compendium PDF, pages 6, 9, 26, 33, 34, 67, 74 and 75, rendered and visually checked. Preserve every printed core and irregular total: the rider's AC 11/DEX 15 and Large d8 Hit Dice, the reliquary's save/skill/passive mismatch, the winged vampire's HP 52 (5d10+25)/CON 16, and the vampires' passive Perception discrepancies. The reliquary's malformed Sunlight Sensitivity sentence is explicitly interpreted as sunlight from its heading and adjacent source context. No source prints PB; derive current PB from CR without changing printed bonuses.

Current Block uses Dexterity only; source natural armor and unclassified armor scraps supply no invented equipment Block or training. Preserve each creature's actual defenses. The bat and both vampires have no generic undead immunity list; the wheel has Poisoned immunity without poison-damage immunity; the rider has poison-damage immunity without Poisoned/Fatigue immunity. Source petrification immunity becomes a narrow Petrification Ward. Source exhaustion maps to Fatigue/Exhausted and fear to current Afraid/fear-stage immunity.

Wheelbound Skeleton spends one action and its remaining straight-line movement on Rolling Pinwheel. The victim chooses Dexterity 15 or Strength 18 once, repeats that save after failures, and takes the printed initial bludgeoning/follow-up slashing damage. Dexterity success or 0 HP permits continuation; Strength success stops it. The action/movement boundary, choice owner and irresolvable-loop stop are declared completions, without an invented damage/repeat cap.

The two reapers' Etherealness uses the current Ethereal condition, rather than legacy blanket cross-plane isolation: physical immunity, visible image, inability to attack/interact materially, and current forced-exit damage apply. This is a declared rules conversion; other effects retain their normal targeting. Their separate Incorporeal Movement stays difficult terrain outside that state. Barrow retains its 1d10 end-object damage, with a completed immediate shunt; the rider may remain inside objects without damage. Ethereal Sight retains 60-foot cross-plane vision without granting cross-plane attacks. Both Visages share 24-hour immunity across their species; the rider's short scythe fear ends after the target's next turn and does not share Visage immunity. Rider/steed are one creature.

The reliquary is one Huge creature, not a summon engine. At its turn start, one 2d6 total sets both the aura's 5-times-total radius and healing/damage; all undead, even hostile ones, heal once. It does not pulse on entry or resurrect the dead. Its death burst retains all other creatures, without an undead exemption. Frightful Presence plus eight Spirit Hosts and one Whip remains its nine-attack routine. Wail is separate, once per 24 hours, outside sunlight, and requires hearing; undead and constructs are exempt. Failure loses current HP equal to half maximum, rounded down, without damage typing or maximum-HP reduction. Success takes the printed psychic damage. Aura timing, one-target strikes, death-owner exclusion and HP-loss handling are declared completions.

The famine specter keeps its optional recursive claw chain: one extra attack per unblocked strike rolling any damage die as 6, including cold, and further attacks may chain. Misses, Blocks and fixed/maximized values without a die roll generate none. Carnophage heals half actual post-defense melee-weapon damage, rounded down, including temporary-HP absorption, capped at maximum. Ghastly Apparition checks each entered 5-foot space within 30 feet, including movement between spaces inside the radius; a stationary enemy is not entering a space when the specter moves. Only successful saves grant its 24-hour immunity. Haunter of the Dark is explicitly completed to penalize enemy ranged attacks against the specter, rather than all unrelated ranged attacks. Killing Cold maps turn-long action denial to full current Dazed/Shocked rules (including Shocked's low-CON special rule); its separate end-turn damage has no save. Cold-effect immunity covers cold damage/Frostbite/freezing control, not unrelated components of mixed effects. No incorporeal movement or sunlight weakness is inferred.

The bat's Multiattack includes Bite, Claws and an available rechargeable Shriek. Its Claws hold one target as current Grappled/Snared; escape/action, carrying and release procedures are explicit. Shriek targets non-undead, including constructs, without a hearing requirement. Retain both damage components and fixed 1d3-round Stunned, completed with per-target duration rolls and an end-of-target-turn endpoint, without new retry saves. This differs deliberately from the reliquary's hearing-dependent wail.

Both vampires' bites reduce maximum HP by actual piercing damage taken after defenses, including temporary-HP absorption; Block prevents both. The reduction lasts until the target's current long rest (one week), clamps current HP, and kills a creature at maximum 0. Neither bite heals its user or requires a living/humanoid/grappled target. Running-water damage occurs at turn end; sunlight damage at turn start, with sunlight disadvantage applying to ability checks including Block. Only the ravager has regeneration:20 HP at turn start, at least 1 HP required, no sunlight/running water, and radiant/holy-water damage suppresses the next start. It never revives from 0 HP. Ravager Claws choose damage or Grappled, without Snared; two-claw capacity/carrying and turn-start ordering are declared completions. No flight/gliding is inferred for it, and no regeneration is added to the winged vampire.

Etherealness and completed supernatural fear, aura, death-burst, wail/shriek, cold-apparition and vampiric powers are magical creature effects, not cast spells. Each affected profile lists them in its playable Magical Powers trait for current magical-effect defenses. This adds no Magic Weapons trait. Automatic/save-only effects remain outside Block. Daily uses recover after 24 hours; source CRs remain encounter estimates.

The queue now contains 229 ideas: 190 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas.

Verification for the ninth batch passed 50 targeted Python tests and 81 JavaScript catalog/editor/view checks. The build contains 495 creatures. Exact comparisons preserve all 487 prior native profiles, compiled profiles/IDs/links, build source records and provenance entries (plus the separate conversion-rule helper). Fresh independent review visually checked all eight pages and confirmed source, playability and preservation. Its one Important finding—magical-effect classifications appearing only in source notes—was resolved by adding a compact Magical Powers trait to each affected playable profile. No Critical or Minor findings were reported. The four batch checks, build, JavaScript checks and exact preservation comparison were repeated after that correction.

## Marsh, sea and grotto predators

The tenth source step adds six complete profiles under batch order 12 in [Monstrosities](../data/monsters/monstrosities.yaml). The [source snapshot](../reference/monsters/source/marsh-sea-source-2026-12-06.json) retains printed cores, actions and ambiguities; the [batch manifest](../reference/monsters/source/marsh-sea-batch-2026-12-06.json) records current conversions.

| Creature | Original source identity | CR | Source page |
| --- | --- | ---: | ---: |
| Tar-Pool Ambusher | Darksucker | 1/2 | 15 |
| Five-Headed Sea Horror | Kharibdyss | 10 | 29 |
| Razor-Shell Clam | Man-Eater Shell | 2 | 31 |
| Sea Wyrm | Merwyrm | 6 | 32 |
| Caustic Toad Behemoth | Toad Dragon | 19 | 69 |
| Venomspitting Grotto Lizard | Troglodon | 7 | 71 |

Source: the supplied Ionus compendium PDF, pages 15, 29, 31, 32, 69 and 71, rendered and visually checked. Preserve every printed numeric core, including the behemoth's Tail +17 / 2d8+10 and the lizard's Perception +5/passive 12. The lizard's source type is blank: current type is explicitly completed as monstrosity, with null retained in the source snapshot. Derive PB from CR without recalculating printed attacks/saves. Both DEX 8 creatures retain Block 0/check −1 despite natural armor. No new damage/condition immunity list is inferred.

Tar-Pool Ambusher breathes mud/water and has submerged Stealth advantage. It receives no lore-only tremorsense. Mouthgrab retains damage and current Grappled/Snared on an unblocked strike; one captive, DC 14 Strength/Dexterity action escape, release/separation, and carrying are explicit. Its printed prohibition against attacking another target remains.

Five-Headed Sea Horror starts with five heads, loses one after cumulative actual damage reaches 30 during a single turn, and can lose at most one head per turn by this trait. Each living head supplies one Bite in Multiattack. Head count, mid-routine loss and a spent-reaction counter are explicit; extra reactions permit opportunity attacks only and do not multiply a single provoking event. Dead heads do not regrow from healing/rest. At zero heads it cannot Bite and has no extra head reactions, while normal HP/dying rules remain; no unprinted Hydra instant-death or regeneration rule is imported. Its many-head save advantage covers current fear stages, without overriding automatic failures. Submerged Dexterity advantage includes Block.

The horror's Poison Coated bonus checks whether a victim was already Poisoned by this individual before the strike; first-time poisoning adds no retroactive damage. Positive unblocked melee damage then prompts the printed DC 14 save. Poisoned from other sources does not qualify. Current Poisoned disadvantage applies to recovery saves and skill checks, without creating attack disadvantage. For both this horror and the grotto lizard, only a new hit’s failed save refreshes the one-minute poison clock; failed recovery saves never extend it, and a successful new-hit save does not cure an existing application.

Razor-Shell Clam retains the initial DC 13 Dexterity clamp and the delayed restriction: a current-turn Multiattack may finish. The victim is Snared immediately; on later turns both participants are Snared and cannot use actions/bonus actions, with reactions/Block/Dexterity saves still available. Exactly one failed retry at the end of the clam's next turn causes 17 (2d12 + 4) crushing damage. Subsequent end-clam-turn retries cause no additional damage: they complete recovery without inventing repeat DPR. Voluntary release, external DC 13 Strength prying, death/Incapacitation/separation exits and a no-reset rule are declared completions. No Grappled, Paralyzed, impossible-save state or extra damage rider is added.

Sea Wyrm retains Bite/two Claws/Tail and its separate Recharge 6 Cold Breath: 25-foot cone, DC 15 Constitution, 27 (6d8) cold, half on success. Bite alone heals half actual post-defense damage, rounded down, including temporary-HP absorption and capped at maximum; there is no general regeneration or breath healing. Claw's missing target count is one. Stench retains a start-next-target-turn Poisoned duration and species-wide 1-hour immunity only on a successful save. Expiry happens before a new start-turn exposure. Bite healing is explicitly magical; breath and stench are nonmagical. No venomous sub-breed or special sense is inferred from lore.

Caustic Toad Behemoth retains its exact attacks, saves, speed 40 and acid/poison resistance. Claw's missing damage type is completed as slashing from the verified Sea Wyrm Claw. Acid Breath uses its heading and explicit acid damage despite the stray word fire; the missing half-damage result is completed as success. Tongue's hit-triggered attack disadvantage becomes Weakened even through Block; damage still requires an unblocked strike. It grants no tongue grapple/pull, swim/burrow speed or Amphibious trait. Frightful Presence plus Bite/two Claws remains its Multiattack; Tail/Tongue/Breath remain separate. The source three-point legendary budget has explicit one-point costs and current incapacitation limits. Frightful Presence is magical; acid breath and physical tongue effects are nonmagical, visible in its Power Nature trait.

Venomspitting Grotto Lizard keeps blind-beyond-180-foot blindsight, acid Venomspit and nonmagical Bite poisoning. The missing successful-repeat-save result ends poison. Sizzling Venom is hit-triggered tracking: a blocked or acid-prevented hit still marks, while a miss does not. The one-minute individual mark grants melee advantage only, without new sight, range or shared marks. Multiattack allows its three attacks in any order, and Bite/Tail must target different creatures; if no legal second target exists, one is omitted. No poison/acid immunity is added.

All ordinary strike Block DCs use printed attack bonus +8. Automatic/save-only effects remain outside Block. Explicit on-hit tracking/weakening survives Block separately from strike damage; all other listed strike riders require unblocked strikes. Source CRs remain encounter estimates.

The queue now contains 223 ideas: 184 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas.

Verification for the tenth batch passed 50 targeted Python tests, the four batch checks repeated after corrections, and 81 JavaScript catalog/editor/view checks. The build contains 501 creatures. Exact comparisons preserve all 495 prior native profiles, compiled profiles/IDs/links, build source records and provenance entries (plus the separate conversion-rule helper). Fresh independent review visually checked all six pages and found one Important poison-duration ambiguity and three Minor action-order/evidence-format issues; all were resolved in one correction pass. Initial editor validation caught movement objects, which were normalized to readable text while preserving source movement dictionaries. The final build, JavaScript checks and full preservation comparison passed after the corrections.

## Primeval behemoths and winged hunters

The eleventh source step adds six complete profiles under batch order 13 in [Monstrosities](../data/monsters/monstrosities.yaml). The [source snapshot](../reference/monsters/source/primeval-behemoth-source-2026-12-06.json) retains printed cores, actions and ambiguities; the [batch manifest](../reference/monsters/source/primeval-behemoth-batch-2026-12-06.json) records current conversions.

| Creature | Original source identity | CR | Source page |
| --- | --- | ---: | ---: |
| Temple Saurian Titan | Dread Saurian | 24 | 19 |
| Four-Armed Bull Devourer | Ghorgon | 10 | 23 |
| Winged Furnace Bull | Great Taurus | 8 | 24 |
| Serrated-Antler Chimera | Preyton | 5 | 40 |
| Stone-Skulled Behemoth | Stonehorn | 14 | 66 |
| Frost Mammoth | Thundertusk | 10 | 68 |

Source: the supplied Ionus PDF, pages 19, 23, 24, 40, 66 and 68, rendered and visually checked. Preserve every printed numeric core: the titan is CR 24 with Intimidation +17 and Perception +8/passive 11; the devourer has +9 Claw/Grab but +10 Bite; the Large furnace bull has d12 Hit Dice, CON save +7, and printed fire averages 7 (1d12) / 6 (1d10). No source prints PB. Current PB follows CR without changing source attack/save totals. Natural armor supplies no invented equipment Block/training; DEX 7 and DEX 9 retain zero pools and negative checks. No generic immunity list is added.

Temple Saurian Titan retains its two Bites/Trample plus optional Frightful Presence. Its source innate Etherealness reference uses the verified [official SRD 5.1 Etherealness](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf#page=140), printed p.140: one action, self, V/S, up to 8 hours, action dismissal, no concentration. The current Ethereal condition supplies physical immunity, visible ghost image, inability to affect Material creatures, perfect darkvision, solid traversal at its swim 30 speed and current forced-exit damage. Legacy plane isolation/movement is deliberately replaced. This remains a once-per 24-hour creature-only innate spell, with no new player spell or slot. SRD attribution remains in the monster guide and donor metadata.

The titan's renamed relics keep a 3-point legendary budget: Flame Mantle, Golden Shroud and Stoneheart Ward each use a completed 1-point cost; Tail Sweep keeps the printed 2-point cost. The source supplies no Tail attack statistics, so the complete sweep uses its printed Trample profile unchanged. Flame Mantle holds one pending 28 (8d6) fire grant through end-next-titan-turn, consumed by the next creature hit even if Blocked/immune, with ordinary strike Block still applying to damage. Golden Shroud retains every creature, including owner/allies, with DC 17 Wisdom, current Maimed/Shocked and printed half-speed/one-attack limits; full current Shocked rules apply. Ward replaces printed AC 23 with 25 and halves speed through end-next-turn without Block gains. One instance of each of Flame Mantle and Stoneheart Ward may coexist, with each refreshing only itself. A fresh Shroud failure refreshes its clock, a fresh success leaves an earlier application in place, and successful end-turn recovery ends it; failed recovery never extends it. Same-effect repeats do not stack; distinct Ward/Shroud halves can combine. Timing, stacking and fallback attack are explicit completions.

Four-Armed Bull Devourer retains two Claws/two Grabs, with Bite separate as an ordinary action or bonus action against any Grappled target. Free Grab attempts and the initial 10 HP Bite heal are hit-triggered and survive Block. Damage and the death/additional 20 HP feeding require an unblocked Bite actually reducing a creature from positive HP to 0. No living-target restriction is invented for the initial healing; a pre-existing 0-HP body cannot provide the extra death benefit. Complete opposed grapple checks with printed Athletics +10 versus target Athletics/Acrobatics, two holding arms, action escape, release/carrying and normal Grappled movement. Reckless Rage refreshes one 1-hour timer from each below-half turn start; healing above half does not clear it. No special scent or live-stomach mechanic is added.

Winged Furnace Bull retains two Hooves in Multiattack, separate Gore/Breath and a normal bonus-action Hooves opportunity after a qualifying charge hit against a Prone target. Flat 5 damage reduction applies once to nonmagical-weapon physical damage, before resistance/vulnerability, not to elemental components or nonweapon physical damage. Fire healing replaces the post-save/Block fire amount before its printed immunity, once per event and capped at maximum; nonfire damage/riders still resolve. Own-aura exclusion is a declared completion so Blazing Body harms other creatures without generating self-healing. Other fire sources can still heal it. Hooves' missing target count is one, its source actor typo is corrected to this bull, and its understood Ignan language is retained. Magical fire powers are classified in playable text without a Magic Weapons grant.

Serrated-Antler Chimera retains two Claws and a Bite/Gore choice, plus normal bonus Bite after a qualifying charge/prone target. Its retained natural 1 redirects the same attack into itself without another roll; current Block can prevent the redirected damage and it gains no self-charge reward. Endless Malice spends its action to kill a not-already-dead 0-HP creature within 5 feet. Actual death creates the DC 15 fear pulse within 60 feet of the chimera for creatures that can see the victim. Short Afraid includes forced maximum retreat and Dash instead of the usual movement forfeit, ending after the target's next turn. No retry/immunity is invented. Radius origin, retained-die handling, safe routes and nonstacking fear are declared completions. No new source attack or corpse-farming pulse is added.

Stone-Skulled Behemoth retains flat 20 reduction against all B/P/S damage, including magical or save-only physical damage. Event pooling and defense order prevent subtracting 20 per die/type. Its narrow Petrification Ward adds no general shape or Paralyzed immunity. One continuous charge per turn may pass through Medium/smaller spaces with one free Gore per passed creature, before overlap, using ordinary movement and a required free exit. Dash can be spent before the charge; ordinary/bonus actions wait until traversal ends, with granted Gores, Block and reactions handled explicitly. Interruption returns to traversed free space. Dash-Gore and prone-target Stomp share one bonus action. No Multiattack is added.

Frost Mammoth retains cold immunity only and no Multiattack. Interpret the undefined bonus reactions phrase as bonus actions, applying current Dazed/Shocked from Numbing Chill until start-next-target-turn, with current low-CON checks and expiry before renewed exposure. Frozen Orb retains its separate impact and hit-or-miss explosion: declare the original target space as the burst origin, including on a miss/Block; the original target always saves, and every creature within 20 feet also saves once. Owner/allies remain eligible, with the mammoth's cold immunity effective. The blast cannot be Blocked. Normal long-range disadvantage affects the attack, not the DC 18 area save. Dash-Gore and charge-Stomp share a single bonus action. Magical cold effects versus nonmagical direct impact are explicit.

All ordinary strike Block DCs use the printed attack bonus +8. Automatic/save-only effects remain outside Block. Express hit-triggered feeding, grapple attempts and consumption of the pending fire grant survive Block; other strike damage/knockdown/death riders require unblocked strikes. Legendary powers and the innate spell are classified in playable text. Source CRs remain encounter estimates.

The queue now contains 217 ideas: 178 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas.

Verification for the eleventh batch passed 50 targeted Python tests, the four batch checks repeated after corrections, and 81 JavaScript catalog/editor/view checks. The build contains 507 creatures. Exact comparisons preserve all 501 prior native profiles, compiled profiles/IDs/links, build source records and provenance entries (plus the separate conversion-rule helper). Fresh independent review visually checked all six pages and found one Important relic-coexistence ambiguity and three Minor shroud/language/header issues; all were resolved in one correction pass. Independent printed-header assertions were observed failing before the inventory correction and passing afterward. The final build, JavaScript checks and full preservation comparison passed after the corrections.

## Mutants and deep-dungeon horrors

The twelfth source step adds six complete profiles under batch order 14 across five existing families. The [source snapshot](../reference/monsters/source/mutant-horror-source-2026-12-06.json) retains printed cores, actions and ambiguities; the [batch manifest](../reference/monsters/source/mutant-horror-batch-2026-12-06.json) records current conversions.

| Creature | Original source identity | CR | Editable family | Source page |
| --- | --- | ---: | --- | ---: |
| Many-Eyed Maw Demon | Chaos Eater | 2 | [fiends](../data/monsters/fiends.yaml) | 10 |
| Unstable Flesh Mutant | Chaos Spawn | 2 | [aberrations](../data/monsters/aberrations.yaml) | 11 |
| Madness Chimera | Jabberslythe | 7 | [monstrosities](../data/monsters/monstrosities.yaml) | 28 |
| Pike Slime | Phalanx | 1 | [monstrosities](../data/monsters/monstrosities.yaml) | 38 |
| Tentacled Guardian | Pisaca | 1/4 | [humanoid-horrors](../data/monsters/humanoid-horrors.yaml) | 39 |
| Shardscale Dragon | Shard Dragon | 20 | [dragons](../data/monsters/dragons.yaml) | 45 |

Source: the supplied Ionus PDF, pages 10, 11, 28, 38, 39 and 45, rendered and visually checked. Preserve every printed numeric core, including Huge Madness Chimera's d10 Hit Dice, Medium Pike Slime's d10 Hit Dice, Gargantuan Shardscale Dragon's d12 Hit Dice, and the dragon's Perception +9/passive 13. Native movement is readable text while archived movement remains structured. No source prints PB. Current PB follows CR without changing source attack/save totals. Source creature type stays separate from family: Tentacled Guardian remains a monstrosity in Humanoid Horrors. No generic fiend/ooze/dragon immunities are added.

Many-Eyed Maw Demon retains two tentaclaws, its separate corrosion action and one-victim swallowing action. Permanent corrosion selects one worn armor/wielded weapon uniformly; shields are outside the pool unless wielded as weapons. Five marks destroy an item, with no material/magic exception, direct HP damage or pre-destruction hit/Block penalty. Weapon penalties apply once to primary weapon damage. Toss requires its existing grapple and an empty gullet, adds no attack/save and frees every tentaclaw holding that victim, while leaving any different captive held. The swallowed victim is current Blinded/Snared with total external cover and end-owner-turn acid. Inside 20 damage per turn forces one end-turn Constitution save; inability to save fails. Normal internal defenses, voluntary regurgitation, corpse capacity/extraction and legal exits are explicit completions. No unprinted suffocation is added.

Unstable Flesh Mutant keeps base 20 plus exactly 4d6 feet for each owner turn, without a hidden multiplier or retained speed. Multiattack rolls 1d4 attacks, each with a fresh uniform B/P/S type before rolling to hit. Its fear aura applies without sight/hearing, expires before a fresh start-turn save, and grants 1-hour individual immunity only on success. Its own printed fear immunity applies; no other aberration defenses are inferred.

Madness Chimera retains its d10 behavior table and automatic acid blood. Owner-only aura exclusion and whole-turn control of otherwise unspecified spare actions/movement are declared completions; no generic charm/confusion immunity is created. Current Shocked applies fully. Random movement uses eight safe compass directions, and attack branches make one legal available melee attack including an unarmed strike, with defensive Block retained and no extra Multiattack. The 8–9 branch must choose an attack with a legal target if one exists. Bile Blood needs actual positive piercing/slashing damage within 5 feet, once per event without a reaction. Tongue DC 15, one-victim hold, action escape, legal pull endpoints and carrying are completed explicitly; already-adjacent targets stay in their current legal space. Its short claw poison has no invented one-minute duration or recovery save.

Pike Slime's printed shield becomes a trained current Kite shield, with source AC 16 including +2 shield, 1 rested Block and STR 3 + PB 2 check +5. Natural armor adds no training/Block; without the shield it has AC 14/Block 0/check −3. Its body supports pike/shield together without a player equipment grant. Shieldwall counts other allied Pike Slimes, caps +5 AC/Dexterity saves, and does not alter Block. Bulwark spends a reaction only after a successful qualifying Dex-half-damage save with two allies nearby. Regenerating Weapon creates one needed pike at turn start, with no mid-turn replacement or HP regeneration. Multiattack remains two melee attacks, not two throws.

Tentacled Guardian retains blind-beyond-30-foot blindsight and its exact previous-life creature-understanding language, without an invented speech ban, swim speed, Soaked rider or Multiattack. Its one hold forbids attacking any other target, including with Water Jet, which retains a 15-foot range only. Current Grappled, action escape/carrying and release are explicit.

Shardscale Dragon retains no printed damage/condition defenses. Razor Scales applies per nearby melee weapon miss, not blocked hits or spell attacks. Complete its breath 5–6 label as recharge and half damage as the successful-save result. The original archives explicitly retain the printed three-action budget, end-other-turn one-option timing and start-turn recovery. Three legendary points use 1/2/1 costs; Harden gives one nonstacking +2 AC through start-next-turn. Rock Burn affects every creature, including owner/allies, with 0 damage on success, followed by optional full-current-burrow-speed movement even through rock. It has no acid immunity. Ordinary burrowing and body-sized underground endpoints are physical movement, without Ethereal traits or a guaranteed usable tunnel. Magical fear/breath versus nonmagical rock/weapon effects are explicit.

The queue now contains 211 ideas: 172 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas. Rat-Flesh Amalgam remains queued until its ordinary rat-swarm death-spawn dependency is available.

Verification for the twelfth batch passed 50 targeted Python tests, the four batch checks repeated after corrections, and 81 JavaScript catalog/editor/view checks. The build contains 513 creatures. Exact comparisons preserve all 507 prior native profiles, compiled profiles/IDs/links, build source records and provenance entries (plus the separate conversion-rule helper). Fresh independent review visually checked all six pages and found two Important control/source-archive issues and two Minor grapple/pull ambiguities; all were resolved in one correction pass. The independent printed legendary-budget assertion was observed failing before archive completion and passing afterward. The final build, JavaScript checks and full preservation comparison passed after the corrections.

## Mistfolk marsh clans

**Historical import note:** The spell mapping below records the initial conversion. It is superseded by the user-requested [existing-compendium loadout and separate Pending drafts](cursecaster-spells-and-review.md). The eight custom creature powers described here are retired.

The thirteenth incremental batch activates [Mistfolk](../data/monsters/mistfolk.yaml), with three profiles from Ionus pages 21–22. It appears first in Newest additions as batch order 15.

| Creature | Source identity | CR | Source page |
| --- | --- | ---: | ---: |
| Mistfolk Warrior | Fimir Warrior | 2 | 21 |
| Mistfolk Cursecaster | Fimir Balefiend | 4 | 22 |
| Mistfolk Noble | Fimir Noble | 4 | 22 |

Printed AC, fixed HP, all six scores, skills, passive Perception, senses, movement, weapon dice and CR/XP remain. All three are Medium humanoids despite their printed d10 hit dice and fiend-related lore. The public subtype and language become Mistfolk; original names and language remain in [source evidence](../reference/monsters/source/mistfolk-source-2026-12-06.json). Printed passive Perception is 12/14/14 despite skills +4/+6/+6. PB is unprinted and derives to current +2. Tail's missing target count is completed as one target.

Warrior and Noble use Ring coat and Plated armor suit as declared heavy-armor Block/training equivalents only: rested Block 4/check +6 and 5/check +7, with armor floor 2. Cursecaster has natural-armor Block 3/check +3. No shield, additional protection/reduction or armor movement penalty is added. Ordinary attacks state Block DC = bonus +8. Cold Blooded grants advantage against all current fear stages and Charmed; it is not immunity. Fenlurkers keeps swamp/fen/moor Stealth advantage and half cover only against ranged attacks while in fog/mist, completed as nonstacking +2 AC. It neither creates fog nor bypasses sight restrictions.

The Cursecaster retains printed caster level 12, Intelligence DC 14, spell attack +6, Arcana +6, all 17 source preparations and the unusual shared slot pools **4/4/4/3/2/1**. The archive retains original preparation tiers. Playable replacements instead cost at least their current level below, following existing creature spellcasting conventions. Long-rest recovery is one week. All entries include complete timing, range, components, outcomes and concentration, with no imported independent daily reserve or unselected class upgrades.

| Source preparation | Playable spell | Minimum current slot |
| --- | --- | ---: |
| chill touch | Ghostly Grasp | at will |
| minor illusion | minor illusion | at will |
| thunderclap | Thunder Pulse | at will |
| bane | Crippling Hex | 1 |
| hellish rebuke | Searing Retort | 1 |
| witch bolt | Arc lightning | 1 |
| crown of madness | Enchant: Rage | 5 |
| heat metal | Heat Clamp | 2 |
| phantasmal force | Private Phantasm | 2 |
| bestow curse | Lesser curse | 2 |
| counterspell | Dispel magic | 3 |
| lightning bolt | Lightning Line | 3 |
| blight | Wither | 2 |
| phantasmal killer | Enchant: Fear | 5 |
| contagion | Bestow affliction | 3 |
| destructive wave | Earthshatter | 5 |
| eyebite | Withering Gaze | 6 |

These replacements change procedures openly: action Dispel magic replaces reactive Counterspell; Heat Clamp is one-shot; Enchant: Rage retains the current ten-minute control at current slot 5; Lesser curse uses its current week-long duration; Wither and Bestow affliction use current Fatigue/affliction procedures; Earthshatter is a full-round cone affecting allies, with a stated sixth-level option. It consumes action, bonus action and move action for this creature. No source damaging nightmare, sustained heat or selective wave is implied.

Creature-only Ghostly Grasp, Crippling Hex, Searing Retort baseline, Lightning Line and Withering Gaze use SRD 5.1 donors. Private Phantasm explicitly uses the later SRD 5.2.1 2d8 damaging private illusion. [Required attribution and adaptation notices](mistfolk-spell-attribution.md) identify these donors; no player spell entries are added. Minor illusion uses base equivalent level 1; Thunder Pulse keeps the current 2d6. Higher-slot benefits apply only where stated.

Declared completions cover ordinary concentration damage checks, component handling, Dispel's missing-level/rounding procedure, ordinary affliction's one-minute cap for living and undead victims, contact transmission only during active concentration, permanent corpse/raised-undead affliction behavior/removal, Earthshatter's full-round cost/collision damage/area radius, and self-contained sleep because the current conditions contain no Unconscious entry. The current player spell entries remain unchanged. The [batch manifest](../reference/monsters/source/mistfolk-batch-2026-12-06.json) records every mapping and completion separately from printed source facts.

The manual now contains **516 creatures**, including **119 source-added profiles**. The queue contains **208 ideas**: 169 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas.

The eight local spell powers are seven actual actions plus the Searing Retort reaction; only the nine genuine current player spells use spell-reference links. Shared costs, recovery and concentration appear in the visible casting description. Withering Gaze names the Cursecaster as chooser, sleep imposes Incapacitated and ends concentration, and Retching affects all ability checks. Minor illusion requires an action on each subsequent turn or ends at that turn end. Dispel uses object level 0 for an ordinary enchanted host and a GM-assigned comparable item level for intrinsic magic. All ordinary afflictions end with concentration; permanent corpses/specially raised undead cannot transmit after that casting ends.

Verification for the thirteenth batch passed **50 targeted Python tests**, **82 JavaScript checks** and the build. The new renderer regression was observed failing on hidden casting rules and passing after correction. Exact comparisons preserve all **513 prior creatures**, compiled IDs/links, build source records and provenance entries, plus the separate conversion-rule helper. All 516 built source records equal their native definitions. One fresh review verified both PDF pages and all 17 preparations; four Important and two Minor findings were resolved in one correction pass, followed by the final suite/build/preservation runs.

## Arcane predators and mutation horrors

The fourteenth incremental batch adds three profiles from visually checked Ionus pages 14, 35 and 41. It appears first in Newest additions as batch order 16.

| Creature | Source identity | CR | Editable family | Source page |
| --- | --- | ---: | --- | ---: |
| Cyclopean Mage-Hunter | Cygor | 9 | [Minotaurs](../data/monsters/minotaurs.yaml) | 14 |
| Mutation Vortex Beast | Mutalith Vortex Beast | 12 | [Aberrations](../data/monsters/aberrations.yaml) | 35 |
| Prismatic Ooze | Prismatic Ooze | 15 | [Oozes](../data/monsters/oozes.yaml) | 41 |

All printed cores, scores, modifiers, movement, saves/senses/passive, attacks and CR/XP remain in [the source snapshot](../reference/monsters/source/arcane-horror-source-2026-12-06.json). None prints PB; current CR gives +4/+4/+5 without recalculating attack bonuses. Every printed attack is +9 with Block DC 17. Natural armor gives no equipment training: rested pools/checks are 0/+0, 1/+1 and 0/-3. Mage-Hunter remains formally a monstrosity in the editorial Minotaurs family. The Huge ooze retains 379 HP with its unusual 23d20 + 138 hit dice and all three printed saves.

Mage-Hunter retains the two-sided Magesight advantage/disadvantage rule. Rune rocks leave markers even on misses or Blocks; normal advantage/disadvantage cancellation applies, and the marker follows its physical rock without a timed expiry. Its hide resists spell damage only, while its save advantage covers other magical effects too. Mage Terror uses current Afraid, separate concentration loss and the printed 24-hour success/end immunity. The literal new-space trigger, fear immunity interaction and nonescalating refresh are explicit completions; no long-range magical sense or soul-devouring mechanic is added from lore.

Vortex Beast retains its 2-use legendary budget and six randomly selected options. Missing costs become one use each, chosen by a uniform d6 after expenditure, without rerolling an unusable result. Tide visits each reached creature only once, may chain beyond the initial range and stops when no eligible target remains. Repeated permanent mutations of the same name do not stack. Current Prayer of restoration supplies a concrete DC 16 Wisdom removal procedure at its normal casting cost; each successful per-mutation save permanently ends that mutation as a creature-specific completion despite the spell's “until rest” header. No player spell changes. Regeneration remains 20 HP while alive, with no new resurrection or special zero-HP survival.

Spawnchange uses the single existing **Unstable Flesh Mutant** profile at full HP, replacing a victim killed by this action even on a successful damage save. Placement, dropped gear, retained victim initiative and independent GM control are explicit completions. It grants no compelled allegiance, instant extra turn, concentration or timed expiry. The creature's canonical link opens that existing profile; its definition is unchanged.

Prismatic Ooze tracks the 13 current types, with sonic replacing thunder and acid already immune. Positive damage advances each affected type once per event after all components resolve against prior defenses. Separate hits/ticks adapt separately; zero damage, untyped input and Fatigue do not. Self-granted adaptations last for its life; external defenses keep their own durations. The 13-immunity death check precedes all other start-turn effects and Engulf acid. Only that death produces the printed 5-ft., 100,000-gp opal cube.

Two shared captive places cover pseudopod holds, engulfed creatures and remains. Engulf transfers all current holds without another roll or immediate damage, frees the limbs, and keeps those places occupied. Current Grappled/Snared, action escapes, carrying, internal attacks, release and physical-fit procedures are explicit. Source Engulf adds no Blinded, Pinned or speech ban. Adaptive Ooze supplies the current twice-CON-score breathing grace and escalating end-turn saves; no external donor or new global suffocation rule is introduced.

The [batch manifest](../reference/monsters/source/arcane-horror-batch-2026-12-06.json) records each completion separately from printed facts. The manual now contains **519 creatures**, including **122 source-added profiles**. The queue contains **205 ideas**: 166 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas.

Review clarified that Mage Terror’s end-turn retry is optional and any successful save against this hunter clears its existing fear before immunity begins. Interior acid, airlessness and the plain Strength escape apply only to engulfed creatures. An outside hold halves the ooze’s current movement once; every held or engulfed occupant travels at that actual speed. The replacement section is labeled Spawnchange replacement and its link displays Unstable Flesh Mutant. Prayer of restoration keeps separate saves against each mutation.

Verification for the fourteenth batch passed **50 targeted Python tests**, **82 JavaScript checks** and the build. Exact comparisons preserve all **516 prior creatures**, compiled IDs/links, build source records and provenance entries, plus the separate conversion-rule helper. All 519 built source records equal their native definitions. One fresh review independently checked all three PDF pages; two Important and two Minor findings were resolved in one correction pass, followed by the final suite/build/preservation runs. The replacement identity regression was observed failing before the label correction and passing afterward.

## Wild folk, fey and forest guardians

The fifteenth incremental batch adds **twelve creatures**, as requested for larger batches, with addition order 17. Bogfolk, Crocodilefolk and Grovefolk become active families.

| Creature | Source identity | Editable family |
| --- | --- | --- |
| Bog Giant | Bog Giant | [giants](../data/monsters/giants.yaml) |
| Bogfolk Ambusher | Bogglyn | [bogfolk](../data/monsters/bogfolk.yaml) |
| Alligatorfolk Drowner | Boqquan | [crocodilefolk](../data/monsters/crocodilefolk.yaml) |
| Squidfolk Trident Warden | Cephalan | [folk-of-the-reef](../data/monsters/folk-of-the-reef.yaml) |
| Faerie Wisp | Faerie Wisp | [fey](../data/monsters/fey.yaml) |
| Dragonfly Sprite | Flitter | [fey](../data/monsters/fey.yaml) |
| Shimmerdust Feybird | Glitterwing | [fey](../data/monsters/fey.yaml) |
| Fey-Blooded Grove Healer | Inuti | [grovefolk](../data/monsters/grovefolk.yaml) |
| Woodbound Axe Revenant | Jack | [undead](../data/monsters/undead.yaml) |
| Barkskin Grove Guardian | Kaeorn | [fey](../data/monsters/fey.yaml) |
| Voice-Mimicking Catfolk | Laeo | [humanoid-horrors](../data/monsters/humanoid-horrors.yaml) |
| Chitinous Mind Stalker | Mogg | [aberrations](../data/monsters/aberrations.yaml) |

All twelve full statblocks were checked against the complete public Forgotten Bestiary transcript preserved during the original source review. The live exact-URL preview currently exposes contents only. Physical pages were not retained, so the [source snapshot](../reference/monsters/source/wild-folk-fey-source-2026-12-06.json) records exact transcript ranges instead of invented pages. The [manifest](../reference/monsters/source/wild-folk-fey-batch-2026-12-06.json) separates printed facts from current completions. No art or source lore is copied into playable profiles.

Printed cores, attack bonuses/dice, passives and proficiencies remain even when inconsistent: Bog Giant keeps WIS 9 with printed +5, 85 HP and 10d10 + 20; the squidfolk keeps CR 1/PB +3 and Tentacle 7 (3d8 + 3); catfolk keeps CR 5/PB +2 and Claw +7. The revenant source says Unique instead of a standard size; native Medium is a stated human-body completion. Its medium hide-armor Block donor gives pool 2/check +7, floor 1, fixed AC/speed and no extra damage reduction. Natural armor on the other eleven grants no training.

Current grapple/escape/carrying and no-air procedures complete Death Roll and the squidfolk hold. Death Roll retains normal Bite plus its separately printed additional damage. Ink keeps same-turn bonus Hide, with no special sight through it. The catfolk Step restricts destination light only, while its audible mimicry remains distinct from ordinary telepathic speech. The mind stalker retains direct attack/all-ability-check penalties rather than a different condition.

Feybird venom has a finite one-minute sleep and damage/adjacent-action waking; its initial strike precedes sleep. Healing Touch has two daily uses from the source Wisdom clause. Defensive reactions are completed at post-hit/pre-Block/damage timing with normal disadvantage cancellation. Guardian invisibility has two stated 24-hour recovery uses because its source omitted a reset. Revenant roots, tracker, Fortitude, regeneration and one-use legendary budget retain their separate source conditions; narrative resurrection is not an extra power. Details and alternative source ambiguities remain in evidence.

### Existing-compendium spell correction

Per the user’s correction, Mistfolk Cursecaster now uses **17 existing compendium spells** at their current levels, timings, costs, components and outcomes. Its source core, original preparations, DC/attack and 4/4/4/3/2/1 pool remain. The retired custom powers are no longer active creature spells. The new Faerie Wisp and Dragonfly Sprite also use existing Faefire/Charm entries, keeping source use limits and explicit creature targeting/component exceptions without importing old multi-target charm scaling. See the [current spell mapping](cursecaster-spells-and-review.md).

### New spell drafts for V.

Ten ODnD proposals are in **Pending review**, under their requested invented names. Each has a proposed magic class/tradition, level, spell type, complete casting/components/range/duration/effects, source references and review questions. They are outside the active spell catalog and character grants; no review, wording or approval is attributed to V. The [draft guide](cursecaster-spells-and-review.md) links the owning YAML.

The manual now contains **531 creatures** and **134 source-added profiles**. The queue contains **193 ideas**: 154 mechanically backed candidates, 24 contents-only names and 15 lore-only ideas. All 518 prior creatures other than the explicitly updated Cursecaster remain unchanged; all 519 prior source originals are preserved.

## Creatures from legend and forgotten lore

All fifteen historical lore-only candidates have been adapted after online origin/rule research. The user expressly authorized authoring missing rules. These are new current profiles rather than claims of recovered six-score source blocks. See the [complete online-origin guide](lore-creatures.md) for all fifteen names, original settings, publications, accessible rules and source limits. They appear in Newest additions as order 18.

The manual now contains **546 creatures** and **149 source-inspired additions**. The remaining **178 ideas** comprise 154 mechanically backed candidates and 24 contents-only candidates; no lore-only idea remains awaiting mechanics. The original fifteen Lore only labels remain historical evidence. All 531 prior creatures, all 531 prior archive records, all 486 active spells and all 250 pending reviews are preserved. No new player spell, equipment or class grant accompanies these creature powers.

## Ocular creatures from forgotten editions

Added all 24 contents-only candidates after online origin and rule research. The current profiles distinguish recovered legacy mechanics from authored cores/completions, with names and undead placements refined from actual descriptions. The [complete origin and adaptation guide](contents-creatures.md) lists all 24 profiles and their sources, original-book access limits, overlapping ghost terminology and unverified spawn tiers. They appear in Newest additions as order 19.

The manual now contains **570 creatures** and **173 source-inspired additions**. The remaining **154 ideas** are mechanically backed (152 full blocks and two defined variants); no contents-only or lore-only idea remains awaiting adaptation. Historical source labels remain unchanged. All 546 prior creatures and archive records, all 486 active spells and all 245 pending reviews from the updated main are preserved. No new player spell, equipment, ancestry or class grant accompanies these profiles.

## Creatures of tundra, jungle and grassland

The next batch adds **15 profiles** selected after counting the least-populated live encounter themes. Three cold-region creatures lead the selection; source-supported jungle and open-country creatures follow. Forest/coastal/ruin profiles keep their actual context. The [complete source and coverage guide](sparse-theme-creatures.md) records before/after counts, every original identity, legacy-system conversions, published inconsistencies, existing-spell mappings and authored completions. They appear in Newest additions as order **20**. Apefolk and Lizardfolk become ordinary editable families.

The manual now contains **585 creatures**, with **188 source-inspired additions** and **139 queued ideas**. All **570 prior profiles and archives**, **603 active spells** and **509 pending reviews** are preserved. Printed 5e cores remain fixed; legacy d20/Castles & Crusades numerical conversions and omitted procedures are explicit. No new player spell, ancestry or class feature is added.
