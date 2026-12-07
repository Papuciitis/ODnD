# Creature inventory and compendium placement

Updated 7 December 2026 after the sparse-theme batch. **188 profiles are added** across eighteen incremental batches, most recently **Creatures of tundra, jungle and grassland**. The other **139 creature and variant ideas** remain queued or need further source mechanics. See the [addition and conversion notes](creature-source-additions.md) and [theme counts/source guide](sparse-theme-creatures.md).

The source inventory still accounts for **327 creature and variant ideas**: **276 full statblocks**, **12 defined variants or companion profiles**, **24 contents-only candidates**, and **15 lore-only ideas**. Two further records are cross-references. These source counts do not claim that every candidate is ready to play.

## Naming and placement

Proposed names identify species, anatomy, role or equipment. Named characters, guilds, setting names and distinctive coined source identities have been replaced with reusable titles. Ordinary generic terms can stay. Original names remain in the source identity column and provenance so each proposal can be traced.

Examples include Jack → **Woodbound Axe Revenant**, Abyssa → **Tidal Merfolk Lich**, Daiel → **Butterfly Fey Sovereign**, X → **Unseen Claw Horror**, and River Troll → **Bilefen Troll**. The complete [naming map](../reference/monsters/source/creature-source-names-2026-12-03.json) covers all 329 records, including the two cross-references. Titles are checked for collisions against the 397 creatures that preceded these batches and against one another.

A family is the proposed compendium section; subgroup identifies the kind or role within it. Historical inventory themes retain the original broad labels; new profiles use the current encounter/habitat guidance in [source organization](monster-organization.md) and can overlap. Proposals are independent of formal source type. Mistfolk replaces the Fimir family proposal, Fungal Mawbeasts replaces Squigs, Bogfolk replaces Bogglyns, and Grovefolk replaces Inuti. Fungal Mawbeasts, Mistfolk, Bogfolk, Crocodilefolk and Grovefolk are active families.

**Full statblock** means the source supplies a self-contained encounter block. **Defined variant** supplies modifications or a companion profile. All 24 historical **Contents only** and fifteen **Lore only** ideas now have current adaptations after online research. These labels still describe what the supplied sources exposed. **Added** marks the 188 currently integrated profiles. See [ocular origins and rules](contents-creatures.md) and [lore origins and rules](lore-creatures.md).

## Source coverage

| Source | Full statblocks | Defined variants | Contents only | Lore only | Added now |
| --- | ---: | ---: | ---: | ---: | ---: |
| [S1](#s1-ionus-compendium) Ionus compendium | 71 | 9 | 0 | 8 | 80 |
| [S2](#s2-five-weird-monsters-article) Five weird monsters article | 0 | 0 | 0 | 6 | 6 |
| [S3](#s3-forgotten-bestiary) Forgotten Bestiary | 51 | 0 | 0 | 0 | 35 |
| [S4](#s4-forgotten-bestiary-volume-v) Forgotten Bestiary Volume V | 39 | 0 | 0 | 0 | 16 |
| [S5](#s5-forgotten-bestiary-volume-iv) Forgotten Bestiary Volume IV | 43 | 0 | 0 | 1 | 13 |
| [S6](#s6-missing-monsters) Missing Monsters | 16 | 0 | 0 | 0 | 1 |
| [S7](#s7-more-monsters-of-ravnica) More Monsters of Ravnica | 8 | 1 | 0 | 0 | 9 |
| [S8](#s8-horrors-of-drakkenheim) Horrors of Drakkenheim | 42 | 0 | 0 | 0 | 0 |
| [S9](#s9-book-of-many-eyes) Book of Many Eyes | 0 | 0 | 24 | 0 | 24 |
| [S10](#s10-monsters-unleashed) Monsters Unleashed | 6 | 2 | 0 | 0 | 4 |

All nine supplied links and the local PDF were reviewed. The Book of Many Eyes remains a partial contents preview, with no verified individual book statblocks. Its 24 candidates now have researched current names, placements and ODnD adaptations from independently retrieved references. See [the source guide](contents-creatures.md). The other web documents were reviewed through accessible public text; Ionus was checked with rendered pages, OCR and indexes.

## Family overview

| Family | Creature or variant ideas | Added now | Location |
| --- | ---: | ---: | --- |
| [Aberrations](#aberrations) | 52 | 26 | [data/monsters/aberrations.yaml](../data/monsters/aberrations.yaml) |
| [Apefolk](#apefolk) | 2 | 2 | [data/monsters/apefolk.yaml](../data/monsters/apefolk.yaml) |
| [Beasts](#beasts) | 17 | 15 | [data/monsters/beasts.yaml](../data/monsters/beasts.yaml) |
| [Bogfolk](#bogfolk) | 1 | 1 | [data/monsters/bogfolk.yaml](../data/monsters/bogfolk.yaml) |
| [Celestials](#celestials) (proposed) | 1 | 0 | `data/monsters/celestials.yaml` |
| [Constructs](#constructs) | 14 | 10 | [data/monsters/constructs.yaml](../data/monsters/constructs.yaml) |
| [Crocodilefolk](#crocodilefolk) | 1 | 1 | [data/monsters/crocodilefolk.yaml](../data/monsters/crocodilefolk.yaml) |
| [Dragons](#dragons) | 6 | 3 | [data/monsters/dragons.yaml](../data/monsters/dragons.yaml) |
| [Earth Elementals](#earth-elementals) | 2 | 0 | [data/monsters/earth-elementals.yaml](../data/monsters/earth-elementals.yaml) |
| [Elementals](#elementals) | 5 | 0 | [data/monsters/elementals.yaml](../data/monsters/elementals.yaml) |
| [Fey](#fey) | 11 | 4 | [data/monsters/fey.yaml](../data/monsters/fey.yaml) |
| [Fiends](#fiends) | 34 | 4 | [data/monsters/fiends.yaml](../data/monsters/fiends.yaml) |
| [Folk Of The Reef](#folk-of-the-reef) | 1 | 1 | [data/monsters/folk-of-the-reef.yaml](../data/monsters/folk-of-the-reef.yaml) |
| [Fungal Mawbeasts](#fungal-mawbeasts) | 3 | 3 | [data/monsters/fungal-mawbeasts.yaml](../data/monsters/fungal-mawbeasts.yaml) |
| [Giants](#giants) | 2 | 1 | [data/monsters/giants.yaml](../data/monsters/giants.yaml) |
| [Grovefolk](#grovefolk) | 1 | 1 | [data/monsters/grovefolk.yaml](../data/monsters/grovefolk.yaml) |
| [Guards And Knights](#guards-and-knights) | 1 | 0 | [data/monsters/guards-and-knights.yaml](../data/monsters/guards-and-knights.yaml) |
| [Humanoid Horrors](#humanoid-horrors) | 6 | 4 | [data/monsters/humanoid-horrors.yaml](../data/monsters/humanoid-horrors.yaml) |
| [Lizardfolk](#lizardfolk) | 1 | 1 | [data/monsters/lizardfolk.yaml](../data/monsters/lizardfolk.yaml) |
| [Minotaurs](#minotaurs) | 1 | 1 | [data/monsters/minotaurs.yaml](../data/monsters/minotaurs.yaml) |
| [Mistfolk](#mistfolk) | 3 | 3 | [data/monsters/mistfolk.yaml](../data/monsters/mistfolk.yaml) |
| [Monstrosities](#monstrosities) | 73 | 45 | [data/monsters/monstrosities.yaml](../data/monsters/monstrosities.yaml) |
| [Ogres](#ogres) | 10 | 10 | [data/monsters/ogres.yaml](../data/monsters/ogres.yaml) |
| [Oozes](#oozes) | 8 | 8 | [data/monsters/oozes.yaml](../data/monsters/oozes.yaml) |
| [Orcs](#orcs) | 1 | 0 | [data/monsters/orcs.yaml](../data/monsters/orcs.yaml) |
| [Plants](#plants) | 11 | 6 | [data/monsters/plants.yaml](../data/monsters/plants.yaml) |
| [Raccoonfolk](#raccoonfolk) (proposed) | 1 | 0 | `data/monsters/raccoonfolk.yaml` |
| [Ratfolk](#ratfolk) | 12 | 12 | [data/monsters/ratfolk.yaml](../data/monsters/ratfolk.yaml) |
| [Sharks](#sharks) | 1 | 1 | 0 |
| [Spiders](#spiders) | 9 | 8 | 0 |
| [Trolls](#trolls) | 2 | 2 | [data/monsters/trolls.yaml](../data/monsters/trolls.yaml) |
| [Undead](#undead) | 34 | 15 | [data/monsters/undead.yaml](../data/monsters/undead.yaml) |

The existing River Troll remains in Giants. Bilefen Troll is now a distinct addition in the Trolls family. No new dwarf statblocks were found in these sources.

## Creature list by proposed family

### Aberrations

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Eyestalk Raycaster | Beholder | Aberrations | Dungeons & lairs; Wilderness | [S6](#s6-missing-monsters) PDF 3 (printed 2) | Full statblock |
| Psionic Brain Eater | Mind Flayer | Aberrations | Dungeons & lairs; Horror & hauntings | [S6](#s6-missing-monsters) PDF 6 (printed 5) | Full statblock |
| Illusionweaver Tentacle Lurker | Mesmerizing Benthid | Aquatic illusion hunters | Waters & shores; Magic & artifice | [S7](#s7-more-monsters-of-ravnica) PDF 3 | **Added** — Full statblock |
| Spell-Eating Brain | Spelldrinker | Arcane predators | Magic & artifice; Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 36 | Full statblock |
| Mutation Vortex Beast | Mutalith Vortex Beast | Chaos mutations | Horror & hauntings; Magic & artifice; Fiends & cults | [S1](#s1-ionus-compendium) p. 35 | **Added** — Full statblock |
| Unstable Flesh Mutant | Chaos Spawn | Unstable flesh mutants | Horror & hauntings; Fiends & cults | [S1](#s1-ionus-compendium) p. 11 | **Added** — Full statblock |
| Undead-Quelling Crystal Breather | Susuruss | Crystalline dungeon dwellers | Dungeons & lairs; Horror & hauntings | [S2](#s2-five-weird-monsters-article) article heading: Susuruss | **Added** — Lore only; authored rules |
| Corrosive Eye Horror | Beholder-kin, Ravener | Eye tyrants-kin | Dungeons & lairs; Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 6 | Full statblock |
| Umbral Eye Horror | Beholder-kin, Umbral Orb | Eye tyrants-kin | Dungeons & lairs; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Web-Weaving Eye Horror | Beholder-kin, Orachunid | Eye tyrants-kin | Dungeons & lairs; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Babbling Many-Handed Horror | Pyknic Maunder | Eldritch aberrations | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 25 | Full statblock |
| Infested Cockroach Mutant | Kafka | Eldritch aberrations | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 21 | Full statblock |
| Mindbending Air Jellyfish | Effulgent Cnidarian | Eldritch aberrations | Horror & hauntings; Magic & artifice | [S8](#s8-horrors-of-drakkenheim) PDF 13 | Full statblock |
| Reality-Warping Cyst | Reality Cyst | Eldritch aberrations | Horror & hauntings; Magic & artifice; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 26 | Full statblock |
| Storm-Shrouded Colossus | World Ender | Eldritch aberrations | Horror & hauntings; Elemental forces | [S8](#s8-horrors-of-drakkenheim) PDF 34–35 (lore 34; statblock 35) | Full statblock |
| Undulating Polyp | Undulating Polyp | Eldritch aberrations | Horror & hauntings; Magic & artifice | [S8](#s8-horrors-of-drakkenheim) PDF 31 | Full statblock |
| Shrieking Tentacle Horror | Horror of Horrors | Eldritch horrors | Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Reptilian Woodland Sage | Zoat | Forest sages | Wilderness; Magic & artifice | [S1](#s1-ionus-compendium) p. 76 | Full statblock |
| Adult Blight Moth | Hazewing Moth Adult | Hazewing moths | Horror & hauntings; Magic & artifice | [S8](#s8-horrors-of-drakkenheim) PDF 19 | Full statblock |
| Blight Moth Chrysalis | Hazewing Moth Chrysalis | Hazewing moths | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 20 | Full statblock |
| Blight Moth Larva | Hazewing Moth Caterpillar | Hazewing moths | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 19 | Full statblock |
| Crystalline Horror | Crystalline Horror | Living crystal horrors | Dungeons & lairs; Magic & artifice | [S10](#s10-monsters-unleashed) 2 | Full statblock |
| Chattering Crevice Horror | Chatterling | Madness horrors | Horror & hauntings; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 9 | Full statblock |
| Jeering Mouther | Mofo | Mouther kin | Horror & hauntings; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv); entry name (page uncertain) | Full statblock |
| Adaptive Aberration | Enigmorph | Mutable horrors | Horror & hauntings; Magic & artifice | [S4](#s4-forgotten-bestiary-volume-v) p. 14 | Full statblock |
| Miasma Stalker Colossus | Bigger Linda | Mutated predators | Horror & hauntings; Settlements & roads | [S8](#s8-horrors-of-drakkenheim) PDF 5 | Full statblock |
| Faceless Thought Feeder | Phobrix | Psychic horrors | Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 32 | Full statblock |
| Thought Render | Thought Render | Psychic horrors | Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 38 | Full statblock |
| Chitinous Mind Stalker | Mogg | Psychic stalkers | Dungeons & lairs; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Umbral Fog | Umbral Fog | Shadow horrors | Horror & hauntings; Dungeons & lairs | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Unseen Claw Horror | X | Unseen horrors | Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 43 | Full statblock |
| Deep Eye | Eye of the Deep | Deep-sea eye kin | Waters & shores; Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 22 (inferred sequence) | **Added** — Contents only; researched rules |
| Eye Globe | Eyeball | Lesser eye kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 23 (contents) | **Added** — Contents only; researched rules |
| Blind Helm Orb | Orbus | Eye tyrants and eye-kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 33 (contents) | **Added** — Contents only; researched rules |
| Bursting Claw Globe | Gorbel | Balloon eye kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 26 (contents) | **Added** — Contents only; researched rules |
| Elder Eye Orb | Elder Orb | Eye tyrants and eye kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 16 (contents) | **Added** — Contents only; researched rules |
| Elite Ocular Brood | Elite Beholder Spawn | Eye tyrants and eye kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 14 (contents) | **Added** — Contents only; researched rules |
| Flame Eye | Eye of Flame | Elemental eye kin | Dungeons & lairs; Elemental forces | [S9](#s9-book-of-many-eyes) p. 19 (contents) | **Added** — Contents only; researched rules |
| Frost Eye | Eye of Frost | Elemental eye kin | Dungeons & lairs; Elemental forces | [S9](#s9-book-of-many-eyes) p. 20 (contents) | **Added** — Contents only; researched rules |
| Gouging Eye | Gouger | Eye tyrants and eye-kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 27 (inferred sequence) | **Added** — Contents only; researched rules |
| Lens-Eyed Drone | Lensman | Eye tyrants and eye-kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 31 (contents) | **Added** — Contents only; researched rules |
| Lesser Ocular Brood | Minor Beholder Spawn | Eye tyrants and eye kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 13 (contents) | **Added** — Contents only; researched rules |
| Triple-Mouthed Observer | Observer | Eye tyrants and eye-kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 32 (contents) | **Added** — Contents only; researched rules |
| Ocular Coordinator | Director | Eye tyrants and eye kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 15 (contents) | **Added** — Contents only; researched rules |
| Ocular Hive Sovereign | Hive Mother | Eye tyrants and eye-kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 28 (contents) | **Added** — Contents only; researched rules |
| Ocular Mage | Beholder Mage | Eye tyrants and eye kin | Dungeons & lairs; Magic & artifice | [S9](#s9-book-of-many-eyes) p. 11 (contents) | **Added** — Contents only; researched rules |
| Rooted Ocular Overseer | Overseer | Eye tyrants and eye-kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 34 (contents) | **Added** — Contents only; researched rules |
| Scrutinizing Eye | Examiner | Eye tyrants and eye kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 18 (contents) | **Added** — Contents only; researched rules |
| Shadow Eye | Eye of Shadow | Shadow eye kin | Dungeons & lairs; Horror & hauntings | [S9](#s9-book-of-many-eyes) p. 21 (contents) | **Added** — Contents only; researched rules |
| Asteroid Maw | Astereater | Eye tyrants and eye kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 10 (contents) | **Added** — Contents only; researched rules |
| Veteran Ocular Mage | Beholder Mage Veteran | Eye tyrants and eye kin | Dungeons & lairs; Magic & artifice | [S9](#s9-book-of-many-eyes) p. 12 (contents) | **Added** — Contents only; researched rules |
| Vigilant Eye Scout | Watcher | Eye tyrants and eye-kin | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 36 (contents) | **Added** — Contents only; researched rules |

### Apefolk

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Apefolk Spear Hunter | Chimoko | Apefolk | Wilderness | [S5](#s5-forgotten-bestiary-volume-iv) p. 10 | **Added** — Full statblock |
| Leaf-Skinned Apefolk | Kech | Kech forest hunters | Wilderness; Horror & hauntings | [S10](#s10-monsters-unleashed) 5–6 (statblock and lore begin on 5; racial-trait continuation on 6) | **Added** — Full statblock |

### Beasts

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Polar Ape | Polar Ape | Arctic apes | Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Ghost Beetle | Ghost Beetle | Beetles | Dungeons & lairs; Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Sawtooth Crow | Bloodcrow | Birds | Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Swarm of Blighted Insects | Swarm of Contaminated Insects | Contaminated swarms | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 6 | Full statblock |
| Swarm of Famine Rats | Swarm of Famine Rats | Rat swarms | Settlements & roads; Fiends & cults; Horror & hauntings | [S5](#s5-forgotten-bestiary-volume-iv) p. 46 | **Added** — Full statblock |
| Crestwing Pterosaur Companion | Dragonnel Companion | Flying dinosaur companions | Wilderness; Waters & shores | [S10](#s10-monsters-unleashed) 5 | Defined variant |
| Crestwing Pterosaur | Dinosaur, Dragonnel | Flying dinosaurs | Wilderness; Waters & shores | [S10](#s10-monsters-unleashed) 5 | **Added** — Full statblock |
| Striped Musk Bear | Skunkbear | Forest mammals | Wilderness | [S5](#s5-forgotten-bestiary-volume-iv) p. 45 | **Added** — Full statblock |
| Giant Anaconda | Giant Snake, Anaconda | Giant snakes | Wilderness; Waters & shores | [S4](#s4-forgotten-bestiary-volume-v) p. 16 | **Added** — Full statblock |
| Giant Pit Viper | Giant Snake, Pit Viper | Giant snakes | Wilderness | [S4](#s4-forgotten-bestiary-volume-v) p. 17 | **Added** — Full statblock |
| Giant Python | Giant Snake, Python | Giant snakes | Wilderness; Waters & shores | [S4](#s4-forgotten-bestiary-volume-v) p. 18 | **Added** — Full statblock |
| Giant Rattlesnake | Giant Snake, Rattlesnake | Giant snakes | Wilderness | [S4](#s4-forgotten-bestiary-volume-v) p. 19 | **Added** — Full statblock |
| Giant Spitting Cobra | Giant Snake, Spitting Cobra | Giant snakes | Wilderness; Dungeons & lairs | [S4](#s4-forgotten-bestiary-volume-v) p. 20 | **Added** — Full statblock |
| Black-Eyed Hound | Black-Eyed Hound | Hounds | Wilderness; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Foul-Gas Barking Toad | Blot Toad | Jungle amphibians | Wilderness | [S1](#s1-ionus-compendium) p. 43 | **Added** — Lore only; authored rules |
| Moor Hound | Moor Hound | Swamp hounds | Wilderness; Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Water-Running Steed | Velocimare | Swift mounts | Wilderness; Settlements & roads | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |

### Bogfolk

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Bogfolk Ambusher | Bogglyn | Bogfolk | Wilderness; Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |

### Celestials

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Astral Hare | Astral Hare | Astral creatures | Wilderness; Magic & artifice | [S4](#s4-forgotten-bestiary-volume-v) p. 5 | Full statblock |

### Constructs

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Funerary Titan | Hierotitan | Ancient tomb statues | Deserts; Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 27 | **Added** — Full statblock |
| Scythewing Sphinx | Necrosphinx | Ancient tomb statues | Deserts; Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 36 | **Added** — Full statblock |
| Bone Sentry | Bone Sentry | Bone constructs | Magic & artifice; Dungeons & lairs; Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 7 | Full statblock |
| Crystal Golem | Crystal Golem | Crystal golems | Magic & artifice; Settlements & roads | [S1](#s1-ionus-compendium) p. 13 | **Added** — Defined variant |
| Mosaic Guardian | Mosaic Guardian | Glass guardians | Magic & artifice; Settlements & roads | [S4](#s4-forgotten-bestiary-volume-v) p. 30 | Full statblock |
| Arcane Golem | Golem, Arcane | Golems | Magic & artifice; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 31 | Full statblock |
| Salt Golem | Golem, Salt | Golems | Magic & artifice; Elemental forces; Waters & shores | [S4](#s4-forgotten-bestiary-volume-v) p. 22 | Full statblock |
| Sentient Toll Bridge | Spanner | Living bridges | Settlements & roads; Magic & artifice | [S2](#s2-five-weird-monsters-article) article heading: Spanner | **Added** — Lore only; authored rules |
| Civic Patrol Drone | Azorius Patrol Drone | Observation drones | Magic & artifice; Settlements & roads | [S7](#s7-more-monsters-of-ravnica) PDF 5 | **Added** — Full statblock |
| Spybeetle Drone | Dimir Spybug | Observation drones | Magic & artifice; Settlements & roads | [S7](#s7-more-monsters-of-ravnica) PDF 5 | **Added** — Full statblock |
| Drowned-Soul Mud Construct | Fenbeast | Swamp constructs | Swamps & marshes; Magic & artifice; Horror & hauntings | [S1](#s1-ionus-compendium) p. 20 | **Added** — Full statblock |
| Burrowing Tomb Scorpion | Tomb Scorpion | Tomb guardians | Deserts; Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 70 | **Added** — Full statblock |
| Serpentine Tomb Sentinel | Sepulchral Stalker | Tomb guardians | Deserts; Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 44 | **Added** — Full statblock |
| Soulbound War Statue | Ushabti | Tomb guardians | Deserts; Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 73 | **Added** — Full statblock |

### Crocodilefolk

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Alligatorfolk Drowner | Boqquan | Alligatorfolk | Wilderness; Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |

### Dragons

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Cave Bat Dragon | Dragonbat | Batlike dragons | Dungeons & lairs; Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Volcanic Glass Drake | Lithodrake | Cavern drakes | Dungeons & lairs; Elemental forces | [S4](#s4-forgotten-bestiary-volume-v) p. 29 | Full statblock |
| Anaconda Dragon | Draconda | Hybrid dragons | Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Rattlesnake Wyrm | Rattlewyrm | Serpentine dragons | Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Shardscale Dragon | Shard Dragon | Subterranean dragons | Dungeons & lairs; Mountains & highlands; Horror & hauntings | [S1](#s1-ionus-compendium) p. 45 | **Added** — Full statblock |
| Adult Verdigris Dragon | Dragon, Verdigris (Adult) | Verdigris dragons | Dungeons & lairs; Magic & artifice; Settlements & roads | [S4](#s4-forgotten-bestiary-volume-v) p. 12 | Full statblock |

### Earth Elementals

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Walking Crystal Geode | Walking Delerium Geode | Contaminated elementals | Elemental forces; Horror & hauntings | [S8](#s8-horrors-of-drakkenheim) PDF 16 | Full statblock |
| Stone Hawk | Petrihawk | Stone birds | Wilderness; Elemental forces | [S5](#s5-forgotten-bestiary-volume-iv) p. 42 | Full statblock |

### Elementals

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Blighted Sludge Elemental | Animated Delerium Sludge | Contaminated elementals | Elemental forces; Horror & hauntings | [S8](#s8-horrors-of-drakkenheim) PDF 14 | Full statblock |
| Eldritch Storm Elemental | Eldritch Cataclysm | Contaminated elementals | Elemental forces; Horror & hauntings | [S8](#s8-horrors-of-drakkenheim) PDF 17 | Full statblock |
| Entropic Flame Elemental | Entropic Flame | Contaminated elementals | Elemental forces; Horror & hauntings | [S8](#s8-horrors-of-drakkenheim) PDF 15 | Full statblock |
| Living Blight Fog | Living Deep Haze | Contaminated elementals | Elemental forces; Horror & hauntings | [S8](#s8-horrors-of-drakkenheim) PDF 15 | Full statblock |
| Lightning Raptor | Iskryll | Storm predators | Wilderness; Elemental forces | [S4](#s4-forgotten-bestiary-volume-v) p. 25 | Full statblock |

### Fey

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Butterfly Fey | Lepidari | Butterfly fey | Wilderness; Magic & artifice | [S5](#s5-forgotten-bestiary-volume-iv) p. 34 | Full statblock |
| Barkskin Grove Guardian | Kaeorn | Forest guardians | Wilderness; Magic & artifice | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Elder Coven Hag | Hag, Grandmother | Hags | Wilderness; Horror & hauntings; Magic & artifice | [S5](#s5-forgotten-bestiary-volume-iv) p. 32 | Full statblock |
| Butterfly Fey Sovereign | Daiel, the Butterfly Queen | Fey rulers | Wilderness; Magic & artifice | [S4](#s4-forgotten-bestiary-volume-v) p. 11 | Full statblock |
| Shadow-Riding Fey | Glimmershade | Shadow tricksters | Wilderness; Magic & artifice | [S4](#s4-forgotten-bestiary-volume-v) p. 21 | Full statblock |
| Coastal Sentinel | Coastal Sentinel | Shore guardians | Waters & shores; Horror & hauntings | [S5](#s5-forgotten-bestiary-volume-iv) p. 11 | Full statblock |
| Marsh Fey Caretaker | Mireborn | Wetland guardians | Wilderness; Waters & shores | [S5](#s5-forgotten-bestiary-volume-iv) p. 37 | Full statblock |
| Shimmerdust Feybird | Glitterwing | Winged fey | Wilderness; Magic & artifice | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Horned Fey Guide | Devling | Winged tricksters | Wilderness; Magic & artifice | [S5](#s5-forgotten-bestiary-volume-iv) p. 20 | Full statblock |
| Faerie Wisp | Faerie Wisp | Wisps | Wilderness; Magic & artifice | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Dragonfly Sprite | Flitter | Woodland fey | Wilderness; Magic & artifice | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |

### Fiends

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Demon Shock Trooper | Abyssal Warrior | Demons | Fiends & cults | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Four-Armed Pincer Demon | Glabrezu (Type III) | Demons | Fiends & cults | [S6](#s6-missing-monsters) PDF 4 (printed 3) | Full statblock |
| Horned Whip Demon | Balor (Type VI) | Demons | Fiends & cults | [S6](#s6-missing-monsters) PDF 3 (printed 2) | Full statblock |
| Jester Demon | Jestyr | Demons | Fiends & cults; Horror & hauntings | [S5](#s5-forgotten-bestiary-volume-iv) p. 33 | Full statblock |
| Life-Draining Tempter | Succubi | Demons | Fiends & cults | [S6](#s6-missing-monsters) PDF 3–4 (printed 2–3) | Full statblock |
| Reptilian Ambush Demon | Hezrou (Type II) | Demons | Fiends & cults | [S6](#s6-missing-monsters) PDF 4 (printed 3) | Full statblock |
| Six-Armed Serpent Demon | Marilith (Type V) | Demons | Fiends & cults | [S6](#s6-missing-monsters) PDF 4 (printed 3) | Full statblock |
| Vulture Demon | Vrock (Type I) | Demons | Fiends & cults | [S6](#s6-missing-monsters) PDF 4–5 (printed 3–4) | Full statblock |
| Winged Boar-Ape Demon | Nalfeshnee (Type IV) | Demons | Fiends & cults | [S6](#s6-missing-monsters) PDF 4 (printed 3) | Full statblock |
| Demon of Envy | Demon, Nalazhra (Demoness of Envy) | Demons of vice | Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 15 | Full statblock |
| Demon of Gluttony | Demon, Ghur’zhal (Demon of Gluttony) | Demons of vice | Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 13 | Full statblock |
| Demon of Greed | Demon, Xel’ Nok (Demon of Greed) | Demons of vice | Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 18 | Full statblock |
| Demon of Lust | Demon, Vylisstra (Demoness of Lust) | Demons of vice | Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 17 | Full statblock |
| Demon of Pride | Demon, Ismodea (Demoness of Pride) | Demons of vice | Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 14 | Full statblock |
| Demon of Sloth | Demon, Belphagor (Demon of Sloth) | Demons of vice | Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 12 | Full statblock |
| Demon of Wrath | Demon, Thrassiclus (Demon of Wrath) | Demons of vice | Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 16 | Full statblock |
| Barbhide Devil | Hamatula (Barbed Devil) | Devils | Fiends & cults | [S6](#s6-missing-monsters) PDF 5–6 (printed 4–5) | Full statblock |
| Condemned Flesh Blob | Lemure | Devils | Fiends & cults | [S6](#s6-missing-monsters) PDF 5 (printed 4) | Full statblock |
| Ice Mantis Devil | Gelugon (Ice Devil) | Devils | Fiends & cults | [S6](#s6-missing-monsters) PDF 5 (printed 4) | **Added** — Full statblock |
| Living-Flame Devil Guard | Pit Fiend | Devils | Fiends & cults | [S6](#s6-missing-monsters) PDF 6 (printed 5) | Full statblock |
| Many-Horned Devil | Malebranche (Horned Devil) | Devils | Fiends & cults | [S6](#s6-missing-monsters) PDF 5 (printed 4) | Full statblock |
| Ravenwing Snare Devil | Erinyes | Devils | Fiends & cults | [S6](#s6-missing-monsters) PDF 5 (printed 4) | Full statblock |
| Skeletal Stingtail Devil | Osyluth (Bone Devil) | Devils | Fiends & cults | [S6](#s6-missing-monsters) PDF 6 (printed 5) | Full statblock |
| Famine Spirit | Hollow Maw / Grain-Thief | Famine-spirit folklore | Horror & hauntings; Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 46 | **Added** — Lore only; authored rules |
| Nightmare Lurker | Boogeyman | Nightmare predators | Fiends & cults; Horror & hauntings; Settlements & roads | [S4](#s4-forgotten-bestiary-volume-v) p. 8 | Full statblock |
| Many-Eyed Maw Demon | Chaos Eater | Many-eyed maw demons | Dungeons & lairs; Fiends & cults | [S1](#s1-ionus-compendium) p. 10 | **Added** — Full statblock |
| Ethereal Shadow Fiend | Netherfiend | Shadow fiends | Fiends & cults; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Firebreathing Siege Mammoth | Rakdos Mammoth | Siege beasts | Fiends & cults; Settlements & roads | [S7](#s7-more-monsters-of-ravnica) PDF 7 | **Added** — Full statblock |
| Soul Collector | Soul Collector | Soul devourers | Fiends & cults; Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 35 | Full statblock |
| Summoner-Bound Fiend | Harrowfiend | Summoned pursuers | Fiends & cults; Horror & hauntings; Settlements & roads | [S4](#s4-forgotten-bestiary-volume-v) p. 24 | Full statblock |
| Rat Devil Oracle | Verminlord Warpseer | Vermin archfiends | Fiends & cults | [S1](#s1-ionus-compendium) p. 58 | Full statblock |
| Rat Devil Plaguebringer | Verminlord Corruptor | Vermin archfiends | Fiends & cults | [S1](#s1-ionus-compendium) p. 57 | Full statblock |
| Rat Devil Shadow Stalker | Verminlord Deceiver | Vermin archfiends | Fiends & cults | [S1](#s1-ionus-compendium) p. 56 | Full statblock |
| Rat Devil Warmaster | Verminlord Warbringer | Vermin archfiends | Fiends & cults | [S1](#s1-ionus-compendium) p. 55 | Full statblock |

### Folk Of The Reef

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Squidfolk Trident Warden | Cephalan | Cephalans | Waters & shores; Magic & artifice | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |

### Fungal Mawbeasts

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Cave Mawbeast | Cave Squig | Fungal mawbeasts | Dungeons & lairs; Mountains & highlands | [S1](#s1-ionus-compendium) p. 63 | **Added** — Full statblock |
| Colossal Cave Mawbeast | Colossal Squig | Fungal mawbeasts | Dungeons & lairs; Mountains & highlands | [S1](#s1-ionus-compendium) p. 64 | **Added** — Full statblock |
| Greater Cave Mawbeast | Great Cave Squig | Fungal mawbeasts | Dungeons & lairs; Mountains & highlands | [S1](#s1-ionus-compendium) p. 64 | **Added** — Full statblock |

### Giants

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Bog Giant | Bog Giant | Bog giants | Wilderness; Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Three-Eyed Giant | Triclops | Three-eyed giants | Wilderness; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 47 | Full statblock |

### Grovefolk

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Fey-Blooded Grove Healer | Inuti | Grovefolk | Wilderness; Magic & artifice | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |

### Guards And Knights

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Petrified Horse-Headed Knight | Stone Horse Knight | Petrified sentinels | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 65 | Full statblock |

### Humanoid Horrors

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Plague Walker | Walking Dead (Walker) | Infected humanoids | Horror & hauntings; Settlements & roads | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Hellfire Werewolf | Devilwolf | Infernal lycanthropes | Fiends & cults; Horror & hauntings | [S5](#s5-forgotten-bestiary-volume-iv) p. 19 | Full statblock |
| Frost-Breath Werewolf | Werewolf, Frostfang | Lycanthropes | Wilderness; Horror & hauntings; Elemental forces | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Werefalcon | Werefalcon | Lycanthropes | Wilderness | [S4](#s4-forgotten-bestiary-volume-v) p. 40 | **Added** — Full statblock |
| Voice-Mimicking Catfolk | Laeo | Shadow humanoids | Wilderness; Horror & hauntings; Dungeons & lairs | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Tentacled Guardian | Pisaca | Transformed captives | Dungeons & lairs; Horror & hauntings | [S1](#s1-ionus-compendium) p. 39 | **Added** — Full statblock |

### Lizardfolk

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Komodofolk Venom-Spear Hunter | Odomok | Marsh lizardfolk | Wilderness | [S4](#s4-forgotten-bestiary-volume-v) p. 31 | **Added** — Full statblock |

### Minotaurs

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Cyclopean Mage-Hunter | Cygor | Warped minotaur kin | Wilderness; Magic & artifice; Horror & hauntings | [S1](#s1-ionus-compendium) p. 14 | **Added** — Full statblock |

### Mistfolk

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Mistfolk Cursecaster | Fimir Balefiend | Mistfolk | Waters & shores; Magic & artifice; Fiends & cults | [S1](#s1-ionus-compendium) p. 22 | **Added** — Full statblock |
| Mistfolk Noble | Fimir Noble | Mistfolk | Waters & shores; Dungeons & lairs; Fiends & cults | [S1](#s1-ionus-compendium) p. 22 | **Added** — Full statblock |
| Mistfolk Warrior | Fimir Warrior | Mistfolk | Waters & shores; Dungeons & lairs; Fiends & cults | [S1](#s1-ionus-compendium) p. 21 | **Added** — Full statblock |

### Monstrosities

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Razor-Shell Clam | Man-Eater Shell | Predatory shells | Waters & shores | [S1](#s1-ionus-compendium) p. 31 | **Added** — Full statblock |
| Alligator-Jawed Frog | Croagator | Amphibious predators | Wilderness; Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Killer Frog | Killer Frog | Amphibious predators | Wilderness; Waters & shores | [S4](#s4-forgotten-bestiary-volume-v) p. 27 | **Added** — Full statblock |
| Tentacled Crab | Octocrab | Aquatic hybrids | Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Ice-Burrowing Worm | Vyrmix | Arctic burrowers | Wilderness; Elemental forces | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Frost Mammoth | Thundertusk | Frost mammoths | Tundra & taiga; Mountains & highlands; Elemental forces | [S1](#s1-ionus-compendium) p. 68 | **Added** — Full statblock |
| Stone-Skulled Behemoth | Stonehorn | Stone-skulled behemoths | Mountains & highlands | [S1](#s1-ionus-compendium) p. 66 | **Added** — Full statblock |
| Armor-Eating Tree Bear | Zorbo | Armor-eating forest predators | Wilderness; Magic & artifice | [S2](#s2-five-weird-monsters-article) article heading: Zorbo | **Added** — Lore only; authored rules |
| Necrotic Vine Predator | Carcinflora Predator | Blighted hybrids | Wilderness; Horror & hauntings; Magic & artifice | [S4](#s4-forgotten-bestiary-volume-v) p. 9 | Full statblock |
| Elder Furnace Bull | Bale Taurus | Burning winged bulls | Wilderness; Elemental forces | [S1](#s1-ionus-compendium) p. 24 | **Added** — Lore only; authored rules |
| Winged Furnace Bull | Great Taurus | Winged furnace beasts | Mountains & highlands; Elemental forces | [S1](#s1-ionus-compendium) p. 24 | **Added** — Full statblock |
| Gorehound | Gorehound | Demonic hounds | Wilderness; Fiends & cults; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Sand Swimmer | Sand Swimmer | Desert predators | Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Winged Dragon Hound | Wyrmhound | Draconic hounds | Wilderness; Magic & artifice | [S4](#s4-forgotten-bestiary-volume-v) p. 42 | **Added** — Full statblock |
| Cinderhide Lion | Inferno Lion | Fire beasts | Fiends & cults; Settlements & roads | [S7](#s7-more-monsters-of-ravnica) PDF 6 | **Added** — Full statblock |
| Emberhoof Warsteed | Hellsteed | Fire beasts | Fiends & cults; Settlements & roads | [S7](#s7-more-monsters-of-ravnica) PDF 6 | **Added** — Full statblock |
| Tendril Whip Ambusher | Whipsnare | Forest ambushers | Wilderness | [S4](#s4-forgotten-bestiary-volume-v) p. 41 | **Added** — Full statblock |
| Acid Spore Beetle | Acid Brumer | Fungus-bearing beetles | Dungeons & lairs | [S1](#s1-ionus-compendium) p. 8 | **Added** — Full statblock |
| Poison Spore Beetle | Poison Brumer | Fungus-bearing beetles | Dungeons & lairs | [S1](#s1-ionus-compendium) p. 8 | **Added** — Full statblock |
| Ram-Horned Lion | Liramion | Hybrid predators | Wilderness | [S5](#s5-forgotten-bestiary-volume-iv) p. 35 | **Added** — Full statblock |
| Chittering Alley Stalker | Duskling | Humanoid-shaped horrors | Horror & hauntings; Settlements & roads; Dungeons & lairs | [S4](#s4-forgotten-bestiary-volume-v) p. 13 | Full statblock |
| Beetle Knight | Beetle Knight | Insect horrors | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 3 | Full statblock |
| Finger-Legged Centipede | Digipede | Insect horrors | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 11 | Full statblock |
| Insect Hive Carrier | Bloated Hive | Insect horrors | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 6 | Full statblock |
| Screaming Giant Fly | Revolting Gag Fly | Insect horrors | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 27 | Full statblock |
| Thornback Canopy Ape | Thornback | Jungle horrors | Wilderness; Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 39 | **Added** — Full statblock |
| Venomclaw Jungle Stalker | Naktu | Jungle horrors | Wilderness; Horror & hauntings | [S5](#s5-forgotten-bestiary-volume-iv) p. 38 | **Added** — Full statblock |
| Cragwing Sky Hunter | Dragonnel | Lesser draconic beasts | Wilderness; Dungeons & lairs | [S10](#s10-monsters-unleashed) 4 | **Added** — Full statblock |
| Structure Mimic | Living City | Living structures | Horror & hauntings; Dungeons & lairs; Settlements & roads | [S8](#s8-horrors-of-drakkenheim) PDF 22 | Full statblock |
| Madness Chimera | Jabberslythe | Madness-spreading chimeras | Forests; Horror & hauntings | [S1](#s1-ionus-compendium) p. 28 | **Added** — Full statblock |
| Five-Headed Sea Horror | Kharibdyss | Many-headed sea beasts | Waters & shores | [S1](#s1-ionus-compendium) p. 29 | **Added** — Full statblock |
| Black Trench Sea Wyrm | Sciowyrm | Marine wyrms | Waters & shores | [S1](#s1-ionus-compendium) p. 32 | **Added** — Lore only; authored rules |
| Pale Polar Sea Wyrm | Pagowyrm | Marine wyrms | Waters & shores; Elemental forces | [S1](#s1-ionus-compendium) p. 32 | **Added** — Lore only; authored rules |
| Sea Wyrm | Merwyrm | Sea wyrms | Waters & shores | [S1](#s1-ionus-compendium) p. 32 | **Added** — Full statblock |
| Caustic Toad Behemoth | Toad Dragon | Marsh behemoths | Swamps & marshes | [S1](#s1-ionus-compendium) p. 69 | **Added** — Full statblock |
| War-Bound Toad Behemoth | Bubebolos | Marsh behemoths | Wilderness; Waters & shores; Horror & hauntings | [S1](#s1-ionus-compendium) p. 69 | **Added** — Lore only; authored rules |
| Camp Mimic | Camp Mimic | Mimics | Wilderness; Settlements & roads; Horror & hauntings | [S5](#s5-forgotten-bestiary-volume-iv) p. 7 | Full statblock |
| Cacophonous Chimera | Cacophonous Chimera | Mutated predators | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 8 | Full statblock |
| Crater Worm | Crater Wurm | Mutated predators | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 9 | Full statblock |
| Crystal-Quilled Manticore | Shardmaul Manticore | Mutated predators | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 29 | Full statblock |
| Egg-Hurling Frog | Lob Frog | Mutated predators | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 23 | Full statblock |
| Horse-Carcass Ambusher | Bojack | Mutated predators | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 7 | Full statblock |
| Maddening Wall Squirrel | Chitter | Mutated predators | Horror & hauntings; Settlements & roads | [S8](#s8-horrors-of-drakkenheim) PDF 30 | Full statblock |
| Miasma Stalker | Big Linda | Mutated predators | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 4 | Full statblock |
| Mirror-Shell Snail | Anomollusk | Mutated predators | Horror & hauntings; Magic & artifice; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 2 | Full statblock |
| Sonic Ambush Bat | Belfray | Mutated predators | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 4 | Full statblock |
| Two-Headed Acid Bird | Skretch | Mutated predators | Horror & hauntings; Settlements & roads | [S8](#s8-horrors-of-drakkenheim) PDF 29 | Full statblock |
| Shadow Hydra | Netherhydra | Netherhydras | Dungeons & lairs; Horror & hauntings; Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Arctic Dread Hound | Devil Dog | Northern hunting beasts | Wilderness; Elemental forces; Horror & hauntings | [S10](#s10-monsters-unleashed) 3 | **Added** — Full statblock |
| Wolf-Rabbit Pouncer | Wabbit | Predatory hybrids | Wilderness; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Barb-Spitting Lizard | Razordon | Reptilian predators | Swamps & marshes; Waters & shores | [S1](#s1-ionus-compendium) p. 42 | **Added** — Full statblock |
| Jungle Swooping Reptile | Ripperdactyl | Reptilian predators | Wilderness | [S1](#s1-ionus-compendium) p. 43 | **Added** — Full statblock |
| Venomspitting Grotto Lizard | Troglodon | Grotto predators | Jungles; Dungeons & lairs | [S1](#s1-ionus-compendium) p. 71 | **Added** — Full statblock |
| Clawed Ruin Stalker | Skrill | Ruin stalkers | Horror & hauntings; Dungeons & lairs | [S4](#s4-forgotten-bestiary-volume-v) p. 34 | Full statblock |
| Temple Saurian Titan | Dread Saurian | Primeval saurian titans | Jungles; Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 19 | **Added** — Full statblock |
| Terrorhowl Ravager | Ravager | Savage predators | Wilderness; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Crystal-Crusted Sewer Alligator | Drakkenheim Sewer Gator | Sewer horrors | Waters & shores; Dungeons & lairs; Horror & hauntings | [S8](#s8-horrors-of-drakkenheim) PDF 12 | Full statblock |
| Many-Eyed Shadow Horror | Eldritch Nihilator | Shadow horrors | Horror & hauntings; Dungeons & lairs | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Shade Wolf | Shade Wolf | Shadow hounds | Wilderness; Horror & hauntings; Dungeons & lairs | [S4](#s4-forgotten-bestiary-volume-v) p. 33 | Full statblock |
| Pike Slime | Phalanx | Slime guardians | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 38 | **Added** — Full statblock |
| Spellshroud Lammasu | Lammasu | Sorcerous winged beasts | Wilderness; Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 30 | **Added** — Full statblock |
| Boulder Ambusher | Krag-Jaw | Stone mimics | Dungeons & lairs | [S4](#s4-forgotten-bestiary-volume-v) p. 28 | **Added** — Full statblock |
| Nightworm | Nightworm | Subterranean worms | Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 40 | Full statblock |
| Swamp Octopus | Swamptopus | Swamp predators | Wilderness; Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Tar-Pool Ambusher | Darksucker | Tar-pool ambushers | Dungeons & lairs; Waters & shores | [S1](#s1-ionus-compendium) p. 15 | **Added** — Full statblock |
| Four-Armed Bull Devourer | Ghorgon | Four-armed devourers | Forests; Horror & hauntings | [S1](#s1-ionus-compendium) p. 23 | **Added** — Full statblock |
| Great Pox Rat | Great Pox Rat | Warped rat beasts | Horror & hauntings; Magic & artifice | [S1](#s1-ionus-compendium) p. 7 | **Added** — Lore only; authored rules |
| Mutant War Rat | Brood Horror | Warped rat beasts | Dungeons & lairs; Horror & hauntings | [S1](#s1-ionus-compendium) p. 7 | **Added** — Full statblock |
| Rat-Flesh Amalgam | Hell Pit Abomination | Warped rat beasts | Dungeons & lairs; Horror & hauntings; Magic & artifice | [S1](#s1-ionus-compendium) p. 25 | Full statblock |
| Filth Worm | Filth Worm | Waste-dwelling worms | Dungeons & lairs; Settlements & roads | [S5](#s5-forgotten-bestiary-volume-iv) p. 23 | Full statblock |
| Serrated-Antler Chimera | Preyton | Antlered chimeras | Forests; Horror & hauntings | [S1](#s1-ionus-compendium) p. 40 | **Added** — Full statblock |
| Hawk-Winged Tiger | Tigerhawk | Winged hybrids | Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Hag Hound | Hag Hound | Witchbound hounds | Wilderness; Horror & hauntings | [S4](#s4-forgotten-bestiary-volume-v) p. 23 | Full statblock |

### Ogres

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Elder Storm Ogre | Dragon Ogre Shaggoth | Storm ogres | Wilderness; Elemental forces; Fiends & cults | [S1](#s1-ionus-compendium) p. 18 | **Added** — Full statblock |
| Primeval Storm Ogre | Krakanrok the Black | Dragon ogres | Wilderness; Elemental forces; Fiends & cults | [S1](#s1-ionus-compendium) p. 16 | **Added** — Lore only; authored rules |
| Storm Ogre | Dragon Ogre | Storm ogres | Wilderness; Elemental forces; Fiends & cults | [S1](#s1-ionus-compendium) p. 17 | **Added** — Full statblock |
| Ratborn Ogre | Rat Ogre | Ratborn ogres | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 50 | **Added** — Full statblock |
| Ratborn Ogre with Crushing Gauntlets | Stormfiend with Doomflayer Gauntlets | Ratborn ogres | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 52 | **Added** — Defined variant |
| Ratborn Ogre with Drill Fists | Stormfiend with Grinder Fists | Ratborn ogres | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 52 | **Added** — Defined variant |
| Ratborn Ogre with Flame Projectors | Stormfiend with Warpfire Projectors | Ratborn ogres | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 52 | **Added** — Defined variant |
| Ratborn Ogre with Lightning Gauntlets | Stormfiend with Shock Gauntlets | Ratborn ogres | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 52 | **Added** — Defined variant |
| Ratborn Ogre with Poison Launchers | Stormfiend with Globe Launchers | Ratborn ogres | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 52 | **Added** — Defined variant |
| Ratborn Ogre with Rotary Cannons | Stormfiend with Ratling Cannons | Ratborn ogres | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 52 | **Added** — Defined variant |

### Oozes

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Adaptive Ooze | Adaptive Ooze | Adaptive oozes | Dungeons & lairs; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Water Pudding | Water Pudding | Aquatic oozes | Waters & shores | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Bloodfed Ooze | Bloodspawn Ooze | Blood oozes | Dungeons & lairs; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Broodforming Ooze | Biogenic Ooze | Broodforming oozes | Magic & artifice; Settlements & roads; Dungeons & lairs | [S7](#s7-more-monsters-of-ravnica) PDF 4 | **Added** — Full statblock |
| Broodforming Ooze Bud | Biogenic Ooze (replicated offspring) | Broodforming oozes | Magic & artifice; Settlements & roads; Dungeons & lairs | [S7](#s7-more-monsters-of-ravnica) PDF 4 | **Added** — Defined variant |
| Static Ooze | Static Ooze | Energized oozes | Magic & artifice; Elemental forces | [S4](#s4-forgotten-bestiary-volume-v) p. 37 | **Added** — Full statblock |
| Prismatic Ooze | Prismatic Ooze | Prismatic oozes | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 41 | **Added** — Full statblock |
| Jelly Walker | Jelly Walker | Walking oozes | Dungeons & lairs | [S4](#s4-forgotten-bestiary-volume-v) p. 26 | **Added** — Full statblock |

### Orcs

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Orc Battleaxe Soldier | Orukh | Orukh soldiers | Settlements & roads | [S5](#s5-forgotten-bestiary-volume-iv) p. 41 | Full statblock |

### Plants

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Dragon-Mawed Thorn Plant | Dragontrap | Carnivorous plants | Wilderness | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Dread Willow | Dread Willow | Carnivorous trees | Wilderness; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Fleshdrinker Tree | Fleshdrinker Tree | Carnivorous trees | Wilderness; Horror & hauntings | [S5](#s5-forgotten-bestiary-volume-iv) p. 24 | **Added** — Full statblock |
| Corpse Bramble | Dark Growth | Contaminated plants | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 10 | Full statblock |
| Corpse Bramble Shambler | Dark Growth Shambler | Contaminated plants | Horror & hauntings; Dungeons & lairs | [S8](#s8-horrors-of-drakkenheim) PDF 11 | Full statblock |
| Crystal-Veined Hunting Tree | Octarine Tree | Contaminated plants | Horror & hauntings; Wilderness | [S8](#s8-horrors-of-drakkenheim) PDF 24 | Full statblock |
| Spell-Reflecting Blossom | Hypnotic Eldritch Blossom | Contaminated plants | Horror & hauntings; Magic & artifice | [S8](#s8-horrors-of-drakkenheim) PDF 20 | Full statblock |
| Forest Trapper | Forest Trapper | Forest ambushers | Wilderness | [S5](#s5-forgotten-bestiary-volume-iv) p. 25 | **Added** — Full statblock |
| Fungal Creeper | Fungal Creeper | Fungal predators | Wilderness; Dungeons & lairs | [S4](#s4-forgotten-bestiary-volume-v) p. 15 | **Added** — Full statblock |
| Lure-Stump Ambusher | Wolf-in-Sheep’s-Clothing | Luring ambush plants | Wilderness | [S2](#s2-five-weird-monsters-article) article heading: Wolf-in-Sheep’s-Clothing | **Added** — Lore only; authored rules |
| Sewer Weed Ambusher | Sewer Thing | Sewer horrors | Waters & shores; Dungeons & lairs; Horror & hauntings | [S8](#s8-horrors-of-drakkenheim) PDF 28 | Full statblock |

### Raccoonfolk

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Raccoonfolk Scavenger | Rakkun | Raccoonfolk | Settlements & roads; Wilderness; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 43 | Full statblock |

### Ratfolk

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Ratfolk Warlord | Skaven Warlord | Ratfolk commanders | Dungeons & lairs; Settlements & roads | [S1](#s1-ionus-compendium) p. 59 | **Added** — Full statblock |
| Enslaved Ratfolk Laborer | Skavenslave | Ratfolk infantry | Dungeons & lairs; Settlements & roads | [S1](#s1-ionus-compendium) p. 60 | **Added** — Full statblock |
| Ratfolk Foot Soldier | Clanrat | Ratfolk infantry | Dungeons & lairs; Settlements & roads | [S1](#s1-ionus-compendium) p. 60 | **Added** — Full statblock |
| Ratfolk Heavy Infantry | Stormvermin | Ratfolk infantry | Dungeons & lairs; Settlements & roads | [S1](#s1-ionus-compendium) p. 53 | **Added** — Full statblock |
| Ratfolk Assassin | Skaven Assassin | Ratfolk specialists | Dungeons & lairs; Settlements & roads | [S1](#s1-ionus-compendium) p. 46 | **Added** — Full statblock |
| Ratfolk Infiltrator | Gutter Runner | Ratfolk specialists | Dungeons & lairs; Settlements & roads | [S1](#s1-ionus-compendium) p. 47 | **Added** — Full statblock |
| Ratfolk Longrifle Sharpshooter | Jezzail Sharpshooter | Ratfolk specialists | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 48 | **Added** — Full statblock |
| Ratfolk Night Scout | Night Runner | Ratfolk specialists | Dungeons & lairs; Settlements & roads | [S1](#s1-ionus-compendium) p. 47 | **Added** — Full statblock |
| Ratfolk Poison Grenadier | Poison Wind Globadier | Ratfolk specialists | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 49 | **Added** — Full statblock |
| Ratfolk Hellfire Crew | Warpfire Thrower Team | Ratfolk weapon teams | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 61 | **Added** — Full statblock |
| Ratfolk Poison Mortar Crew | Poison Wind Mortar Team | Ratfolk weapon teams | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 62 | **Added** — Full statblock |
| Ratfolk Rotary Gun Crew | Ratling Gun Team | Ratfolk weapon teams | Dungeons & lairs; Magic & artifice | [S1](#s1-ionus-compendium) p. 62 | **Added** — Full statblock |

### Sharks

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Crab Shark | Crab Shark | Amphibious hybrids | Waters & shores | [S4](#s4-forgotten-bestiary-volume-v) p. 10 | **Added** — Full statblock |

### Spiders

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Colossal Siege Spider | Arachnarok | Colossal forest spiders | Wilderness; Dungeons & lairs | [S1](#s1-ionus-compendium) p. 5 | Full statblock |
| Fire-Spitting Crab Spider | Cragspider | Fire-spitting swamp mutants | Swamps & marshes; Elemental forces | [S1](#s1-ionus-compendium) p. 12 | **Added** — Full statblock |
| Giant Black Widow Spider | Giant Spider, Black Widow | Giant spiders | Wilderness; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 26 | **Added** — Full statblock |
| Giant Brown Recluse Spider | Giant Spider, Brown Recluse | Giant spiders | Wilderness; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 27 | **Added** — Full statblock |
| Giant Goliath Spider | Giant Spider, Goliath | Giant spiders | Wilderness | [S5](#s5-forgotten-bestiary-volume-iv) p. 28 | **Added** — Full statblock |
| Giant Huntsman Spider | Giant Spider, Huntsman | Giant spiders | Wilderness | [S5](#s5-forgotten-bestiary-volume-iv) p. 29 | **Added** — Full statblock |
| Giant Trapdoor Spider | Giant Spider, Trapdoor | Giant spiders | Wilderness; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 30 | **Added** — Full statblock |
| Skull-Headed Crawler | Death Crawler | Horror arachnids | Dungeons & lairs; Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Purple Skullback Spider | Purple Skullback Spider | Ritual spiders | Wilderness; Fiends & cults | [S1](#s1-ionus-compendium) p. 4 | **Added** — Lore only; authored rules |

### Trolls

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Bilefen Troll | River Troll | Wetland trolls | Waters & shores; Wilderness | [S1](#s1-ionus-compendium) p. 72 | **Added** — Defined variant |
| Stonehide Troll | Stone Troll | Stonehide trolls | Wilderness; Dungeons & lairs | [S1](#s1-ionus-compendium) p. 72 | **Added** — Defined variant |

### Undead

| Proposed creature | Original source identity | Subgroup | Encounter themes | Source | Status |
| --- | --- | --- | --- | --- | --- |
| Barrow Wight | Barrow Wight | Barrow wights | Dungeons & lairs; Horror & hauntings | [S10](#s10-monsters-unleashed) 1 | Full statblock |
| Barrow Wight Spawn | Barrow Wight Spawn | Barrow wights | Dungeons & lairs; Horror & hauntings | [S10](#s10-monsters-unleashed) 1 | Defined variant |
| Wheelbound Skeleton | Bonewheel Skeleton | Wheelbound skeletons | Dungeons & lairs; Horror & hauntings | [S1](#s1-ionus-compendium) p. 6 | **Added** — Full statblock |
| Chained Spirit | Chained One | Bound spirits | Horror & hauntings; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 8 | Full statblock |
| Frostbound Famine Specter | Mourngul | Famine revenants | Tundra & taiga; Elemental forces; Horror & hauntings | [S1](#s1-ionus-compendium) p. 34 | **Added** — Full statblock |
| Vampire Ravager | Varghulf | Feral vampires | Forests; Horror & hauntings | [S1](#s1-ionus-compendium) p. 75 | **Added** — Full statblock |
| Winged Feral Vampire | Vargheist | Feral vampires | Dungeons & lairs; Horror & hauntings | [S1](#s1-ionus-compendium) p. 74 | **Added** — Full statblock |
| Screaming Skull | Screaming Skull | Floating skulls | Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Bedsheet Ghoul | Sheet Ghoul | Haunted linens | Settlements & roads; Horror & hauntings | [S2](#s2-five-weird-monsters-article) Sheet Phantoms paragraph | **Added** — Lore only; authored rules |
| Bedsheet Phantom | Sheet Phantom | Haunted linens | Settlements & roads; Horror & hauntings | [S2](#s2-five-weird-monsters-article) article heading: Sheet Phantoms | **Added** — Lore only; authored rules |
| Arcane Wraith | Arcane Wraith | Haze undead | Horror & hauntings; Magic & artifice | [S8](#s8-horrors-of-drakkenheim) PDF 3 | Full statblock |
| Ashen Silhouette Haunt | Last Memory | Haze undead | Horror & hauntings; Settlements & roads | [S8](#s8-horrors-of-drakkenheim) PDF 21 | Full statblock |
| Blighted Husk | Haze Husk | Haze undead | Horror & hauntings; Settlements & roads | [S8](#s8-horrors-of-drakkenheim) PDF 18 | Full statblock |
| Blighted Wight | Haze Wight | Haze undead | Horror & hauntings; Settlements & roads | [S8](#s8-horrors-of-drakkenheim) PDF 18 | Full statblock |
| Wailing Lantern Haunt | Warp Witch | Haze undead | Horror & hauntings; Magic & artifice | [S8](#s8-horrors-of-drakkenheim) PDF 32 | Full statblock |
| Tidal Merfolk Lich | Abyssa | Liches | Waters & shores; Horror & hauntings; Magic & artifice | [S5](#s5-forgotten-bestiary-volume-iv) p. 5 | Full statblock |
| Woodbound Axe Revenant | Jack | Revenants | Horror & hauntings; Wilderness; Settlements & roads | [S3](#s3-forgotten-bestiary); entry name (page not retained) | **Added** — Full statblock |
| Barrow Wraith | Cairn Wraith | Restless death shrouds | Dungeons & lairs; Horror & hauntings | [S1](#s1-ionus-compendium) p. 9 | **Added** — Full statblock |
| Ashbone Skeleton | Skeleton, Ashbone | Skeletons | Horror & hauntings; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 44 | Full statblock |
| Dry Bones Skeleton | Skeleton, Dry Bones | Skeletons | Horror & hauntings; Dungeons & lairs | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Flaming Centaur Skeleton | Skeleton, Knightmare | Skeletons | Horror & hauntings; Dungeons & lairs | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Slime Bones Skeleton | Skeleton, Slime Bones | Skeletons | Horror & hauntings; Dungeons & lairs | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Spectral Reaper Rider | Hexwraith | Spectral reaper riders | Horror & hauntings | [S1](#s1-ionus-compendium) p. 26 | **Added** — Full statblock |
| Ghostborne Reliquary | Mortis Engine | Spirit-borne reliquaries | Horror & hauntings; Magic & artifice | [S1](#s1-ionus-compendium) p. 33 | **Added** — Full statblock |
| Swarmcalling Undead Mantis | Necromantis | Undead arthropods | Wilderness; Horror & hauntings; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 39 | Full statblock |
| Deathshriek Bat | Terrorgheist | Undead beasts | Dungeons & lairs; Horror & hauntings | [S1](#s1-ionus-compendium) p. 67 | **Added** — Full statblock |
| Dread Bat | Dread Bat | Undead beasts | Horror & hauntings; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 22 | Full statblock |
| Wraith Dragon | Dragon, Wraith | Undead dragons | Horror & hauntings; Dungeons & lairs | [S5](#s5-forgotten-bestiary-volume-iv) p. 21 | Full statblock |
| Corpse Hag | Corpse Hag | Undead hags | Horror & hauntings | [S3](#s3-forgotten-bestiary); entry name (page not retained) | Full statblock |
| Rooftop Blooddrinker | Haunt of Hightower | Urban blooddrinkers | Settlements & roads; Horror & hauntings | [S7](#s7-more-monsters-of-ravnica) PDF 2 | **Added** — Full statblock |
| Bile Zombie | Zombie, Bile | Zombies | Horror & hauntings; Fiends & cults | [S5](#s5-forgotten-bestiary-volume-iv) p. 48 | Full statblock |
| Plague-Rotted Eye | Kasharin | Undead eye tyrants | Dungeons & lairs | [S9](#s9-book-of-many-eyes) p. 30 (contents) | **Added** — Contents only; researched rules |
| Ominous Sphere | Doomsphere | Ocular spirits | Dungeons & lairs; Horror & hauntings | [S9](#s9-book-of-many-eyes) p. 25 (contents) | **Added** — Contents only; researched rules |
| Spectral Eye | Ghost Beholder | Ocular spirits | Dungeons & lairs; Horror & hauntings | [S9](#s9-book-of-many-eyes) p. 24 (contents) | **Added** — Contents only; researched rules |

## Cross references

These records are not extra creatures.

| Proposed label | Original source label | Source | Meaning |
| --- | --- | --- | --- |
| Life-Draining Tempter (Male Guise) | Incubi | [S6](#s6-missing-monsters) PDF 4 (printed 3) | Alias of the same desire-demon profile; no separate source statblock. |
| Ocular Brood | Beholder Spawn | [S9](#s9-book-of-many-eyes) p. 13 (contents) | Umbrella heading for the two eye-spawn subtypes; no extra confirmed statblock. |

## Source references and conversion notes

### S1 Ionus compendium

[Ionus' Compendium of Strange Creatures 2021](<C:/Users/NaurisKrišjānis/Downloads/Ionus' Compendium of Strange Creatures 2021.pdf>)

5e homebrew. Crystal Golem uses Stone Golem as a base; the two trolls use Troll; six Stormfiend loadouts use Rat Ogre. The optional troll greatclub attacks are loadouts within those two entries. Troglodon’s printed type line is incomplete. Warbringer, Poison Wind Globadier and Man-Eater Shell follow body headings where contents use different spellings.

### S2 Five weird monsters article

[D&D: Five Of The Weirdest Monsters In Any Manual](https://www.belloflostsouls.net/2026/04/dd-five-of-the-weirdest-monsters-in-any-manual.html)

The article supplies descriptions, not statblocks. Susuruss preserves the article’s heading spelling. Spanner, Susuruss and Zorbo placements are editorial inferences; Wolf-in-Sheep’s-Clothing is expressly described as a plant.

### S3 Forgotten Bestiary

[Forgotten Bestiary](https://www.scribd.com/document/963637010/Forgotten-Bestiary)

51 Challenge-bearing body blocks were reconciled. Bogglyn is absent from the contents; Vyrmix is spelled Vermix there. Reliable page numerals were not retained, so entries use names rather than invented page references.

### S4 Forgotten Bestiary Volume V

[Forgotten Bestiary Volume V](https://www.scribd.com/document/978541541/Forgotten-Bestiary-5)

39 Challenge-bearing body blocks. The Verdigris Dragon block is Adult. Giant snake species are separately printed blocks.

### S5 Forgotten Bestiary Volume IV

[Forgotten Bestiary Volume IV](https://www.scribd.com/document/998809930/Forgotten-Bestiary-4)

43 Challenge-bearing body blocks. Contents give both Liramion and Mofo page 35; Mofo’s page remains unresolved. Hollow Maw and Grain-Thief are two names for one alleged famine spirit, with no block.

### S6 Missing Monsters

[Missing Monsters 1.0](https://www.scribd.com/document/426828642/45203003-Missing-Monsters-1-0-pdf)

Castles & Crusades material, requiring a system conversion before use in Vara. Preserve the printed demon/devil distinctions as evidence; Lemure’s taxonomy is internally inconsistent. Succubi/Incubi describe one profile.

### S7 More Monsters of Ravnica

[More Monsters of Ravnica](https://www.scribd.com/document/727374680/More-Monsters-of-Ravnica)

Eight distinct printed statblocks. Biogenic Ooze additionally defines reduced replicated offspring, listed as one variant. Guild names are source context, while the proposed families follow creature identity.

### S8 Horrors of Drakkenheim

[Horrors of Drakkenheim — Alpha Playtest 2](https://www.scribd.com/document/751650463/Hordrakkenror)

The user link titled Hordrakkenror contains Horrors of Drakkenheim Alpha Playtest 2 by the Dungeon Dudes. These are playtest profiles, with source contamination/Haze rules to review during a later conversion.

### S9 Book of Many Eyes

[The Book of Many Eyes](https://www.scribd.com/document/524727600/The-Book-of-Many-Eyes)

37 pages reported. Public contents expose 24 candidate creature names and a Beholder Spawn umbrella. All family and theme assignments remain provisional; individual statblocks and types were not visible. The inspected contents thumbnail resolves Elite Beholder Spawn. Eye of the Deep p22 and Gouger p27 are sequence inferences.

### S10 Monsters Unleashed

[Monsters Unleashed v.1](https://www.scribd.com/document/691119979/Monsters-Unleashed-Vol-1)

Six complete encounter blocks use Pathfinder-style mechanics. The dinosaur interpretation, companion progression and weakened spawned wight are explicitly separate in the source. These require system conversion; companion advancement is not another species.

## Review data

The [structured inventory](../reference/monsters/source/creature-source-inventory-2026-12-03.json) retains original identities, generic name proposals, printed types, notes, family/theme assignments and addition status. The [tracked naming map](../reference/monsters/source/creature-source-names-2026-12-03.json) records the durable title decisions. Short, ambiguous source labels such as X remain evidence rather than becoming broad active text aliases.
