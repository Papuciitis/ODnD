# Elven creatures and companion source batch

## Request and status

The user supplied 35 images and two webpages to expand the existing Monster manual. Ordinary elves must follow the setting's existing elf ancestry. Named NPCs become reusable creatures. Distinctive borrowed names become descriptive creature names, with original names retained only in source evidence. A subsequent readable image replaces the tiny Bladedancer thumbnail.

The user approved this design on December 3, 2026. All **64 primary profiles and three supporting profiles** are now implemented; see the [coverage guide](../../elven-creatures.md) and [implementation record](../plans/2026-12-03-elven-creatures.md). Challenge ratings below are the original planning estimates; final values and documented adjustments are in the creature entries and coverage guide.

## Goals and boundaries

- Cover every distinct concept in the two webpages and 35 images, including the non-elven creatures.
- Produce usable, self-contained monster entries, including their costs, timing, saves, escape rules and resource limits.
- Keep one canonical creature definition in its appropriate `data/monsters/` family file.
- Preserve source numerical facts, attribution, aliases and significant conversion decisions in the existing provenance archive.
- Give each ancestry-only idea a complete authored NPC profile. Label the statistics as authored, rather than suggesting the webpage supplied a monster statblock.
- Add monster options without changing the player elf race, feats, class progression, spells, equipment catalog or global combat rules.
- Preserve existing creature entries and unrelated work. In particular, retain the existing Forest Guardian, which is a different CR 4 elemental.
- Do not embed the supplied artwork in the website or copy entire webpage articles into the repository.

## Approach

Use the existing family YAML and provenance pipeline. This fits the user's existing Monster manual and its editor/export workflow. The compiler already discovers family collections, derives identities and joins source panels.

A separate campaign-import collection would make routine editing depend on source history. A player-subrace expansion would change character creation and would not fulfill the request for creatures. Neither is needed for this batch. The implementation therefore requires content files, source evidence and validation, without new application behavior.

The builder settles exact numbers and concise wording within these rules. Any mechanical departure from a supplied complete statblock is recorded in its conversion evidence. The baseline ancestry, source coverage, naming policy, summon limits and separation of ordinary elves from transformed creatures are binding.

## Setting rules

### Ordinary elves

`data/races.yml:218` is authoritative. Elves are long-lived and adaptable, of forgotten origin, with ancient instincts and diverse bloodlines. A lineage, house or regional culture does not establish a universal elven origin, religion, alignment or national history. Source-world locations, gods, wars and named factions become optional local lore or generic institutions.

Each ordinary elf profile has both **humanoid and fae** types, Medium size, and a **35-foot base walking speed** before explicitly described role, equipment or form adjustments. Fixed source scores are already final scores and do not receive racial bonuses twice. Newly authored scores reflect the ancestry's +2 Dexterity and non-Dexterity allocation.

Each ordinary elf selects **one** of the existing 13 elven traits. Name that trait in the statblock and implement its actual effects. A house's profession is not another free ancestral trait. Exceptional wings, aquatic breathing, light manifestations or other source concepts are explicitly local adaptations or creature-specific magical changes, not additional universal player traits.

**Tracing** increases the profile's rest-die maximum by one. Declare a finite pool and die size, identifying the ancestry's contribution. Moon-blooded contributes one additional die. Authored NPC resource pools are chosen for the creature; CR, Hit Dice and source character levels must not silently become interchangeable measures of character level. If an ancestry feature needs character-level upgrades, declare the profile's equivalent level for that feature, within the setting's level-12 progression.

Do not grant all elves the standard D&D Fey Ancestry, sleep immunity, Trance, Keen Senses, weapon training or darkvision. Give special sight and magical defenses only through the selected existing trait or an explicitly identified creature-specific adaptation. For example, Shadow-lineage has **160-foot darkvision**, Moon-blooded sees perfectly in darkness, and Heavy soul adds **1d6** to saves against necromancy, transmutation, enchantment and illusion magic.

Keep the details of the selected trait. Examples: Elven marksmanship adds Intelligence to ranged damage; Sun-blooded adds four maximum HP, one to spell save DCs and attack Block DCs, and one to healing given/received; Noble-line has its actual training and cantrip; horns carry helmet restrictions where applicable. Include bonuses once in printed totals and identify them as included.

### Related and altered creatures

- Half-elves are **humanoid**, as their own ancestry says. Their Talented feature uses separate d3, d4 and d6 talent dice; they do not automatically inherit Tracing or a full elven trait.
- The storm druid uses the setting's **Ginasi** ancestry. Its air affinity and class/creature powers are distinct from elf traits.
- Scrapwork and bronze imitations are **constructs**, not ordinary elves with mechanical art. They do not inherit elven racial resources or defenses.
- The aether elder and pale bloodfeeder are transformed beings. Their exceptional anatomy and powers do not describe the natural fate of all elderly elves.
- The two corrupted satyrs are **fiends** with an optional history of transformed horned elves. They do not define all satyrs, all Eladrii descendants or all tiefling elves as evil. Remove Warcraft cosmology and named factions.
- Celestial lightbearers may have an explicit celestial transformation/type in addition to their elven heritage; do not make every radiant bloodline celestial by implication.

## Combat conversion contract

- Use current Varis weapon profiles, reach, Reload, Swift, Inaccurate, Overdraw and weapon-specific Block DC adjustments. Identify trained equipment and actual benefits.
- Ordinary proficient attack Block DC is attack bonus + 8, modified by explicit weapon or creature rules. Sun-blooded adds its +1. State both the attack bonus and Block DC.
- Damage and on-strike riders require an **unblocked strike**. A successful Block prevents the attached rider. Save-only, automatic and area effects cannot be Blocked.
- Natural armor grants neither armor training nor extra equipment Block. Describe Block maximum and check separately, including armor/shield and role bonuses. Specify shield losses for two-handed attacks.
- Use current conditions. Translate frightened to **Afraid**, restrained to the appropriate current **Snared/Pinned/Grappled** effect, thunder to **sonic**, exhaustion to a bounded **Fatigue** effect, and ability damage to explicit damage/conditions with recovery. Do not retain incompatible ability-score drain or a save loop a Paralyzed creature cannot perform.
- Every imposed condition has a duration and a recovery/escape rule where needed. Forced movement ends in legal spaces and cannot silently move a creature through solid obstacles.
- Keep daily uses daily. A rest-based use follows the setting's one-day short rest and one-week long rest. Specify that recharge dice are rolled at the start of the creature's turn.
- No unlimited source spell list, unclear casting attribute, missing material cost or implied optional upgrade. Use existing spells by verified name with current rules when a fitting spell exists. Otherwise write a named, self-contained creature ability and record that it is an authored adaptation, not a new player spell.
- Bounded healing restores only actual missing HP. Reflected or retaliatory damage cannot create a reflection loop. A reaction is still limited to one reaction until its normal recovery unless a specific finite legendary budget supplies another action.
- Each legendary creature states its action budget, recovery timing and costs. Its legendary options do not grant another full turn or independent reaction pool.
- Summons have a duration, command timing, concentration if applicable, active population limit and an actual linked monster profile. Summons cannot make more copies of themselves.
- Source CRs remain in evidence. Final CRs are provisional encounter estimates, especially the CR 30 sky titan, which is an exceptional encounter beyond ordinary level-12 play.

## Primary roster: 25 ancestry concepts

Source T is [25 Elf Subraces](https://proficiency-in-brewers-supplies.tumblr.com/post/631561089504739328/25-elf-subraces). Each row accounts for one named concept from that page. Its short descriptions are design summaries, not copied rules text. All ordinary rows go to `elves.yaml`; the bronze construct goes to `constructs.yaml`.

| Source concept | Reusable creature | Proposed CR | Existing elven trait | Distinctive adaptation |
| --- | --- | ---: | --- | --- |
| Bladesworn | Bladesworn Elf Duelist | 2 | Noble-line | Martial schooling and a finite rest-die maneuver; use an existing maneuver or fully define its strike rider. |
| Corrupted | Corrupted Elf Avenger | 3 | Heavy soul | Finite burst of vengeful damage after seeing an ally fall; corruption is this creature's history. |
| Mountain | Mountain Elf Axeguard | 1 | Fae luck | Trained axes, cliff travel and acquired hardiness. |
| Titanborne | Titanblood Elf Hauler | 2 | Eladrii descendant | Horned strong lineage, powerful hauling and Athletics training; retain helmet restriction. |
| Wild | Wild Elf Hunter | 1 | Fae-blooded | Claws, leaping and wilderness skills; consolidate T, Nerdarchy wild elves and image 2 wild traits. |
| Alluvium | Alluvium Elf Slinker | 2 | Attuned form | Acid-resistant, unusually flexible body; explicitly magical local adaptation, not incorporeality. |
| Mire | Mire Elf Netguard | 1 | Heavy soul | Marsh training, nets and spear, plus local poison resilience. |
| Planewalker | Planewalker Elf Envoy | 3 | Arcane intuition | Trained planar travel, bounded wall-climbing and elemental weapon enhancement. No unlimited planar transport. |
| Silt | Silt Elf Wayfarer | 1/2 | Moon-blooded | Low food/water needs and arid travel expertise; forced marches have finite mitigation rather than unlimited fatigue immunity. |
| Snow | Snow Elf Scout | 1 | Moon-blooded | Cold resistance, snow concealment, sight through weather within a stated range. |
| Bowsworn | Bowsworn Elf Hunter | 2 | Elven marksmanship | Trained bows and a critical-shot rider; include Intelligence damage once. Distinct from the arcane archer. |
| Grave | Grave Elf Watcher | 2 | Heavy soul | Necrotic resistance and grave-watch training. Selected trait supplies its school-specific saves; no invented universal sight. |
| Green | Green Elf Speaker | 1 | Fae-blooded | Communicates simple ideas with plants through a bounded named ability; no control granted by conversation. |
| Silver | Silver Elf Exorcist | 3 | Heavy soul | Religion training and finite wards against spirits/corruption. |
| Shadowsworn | Shadow-Line Elf Infiltrator | 2 | Shadow-lineage | 160-foot darkvision, agile weapons and stealth training. Also covers image 1's Wood Elf Shadow role. |
| Bone | Bone Elf Carver | 2 | Attuned form | Bone-grown protection and practical bone crafting with time and materials. Armor does not create free Block. |
| Bronze | Bronze Elf Artisan | 1 | Not applicable: construct | Crafted elven likeness, tool expertise and a complete noncombat/combat baseline. No ancestry powers. |
| Omen | Omen Elf Hexer | 3 | Outcast house descendant | A specified minor hex and finite ominous gaze; explicit casting attribute, save DC and recovery. |
| Star | Star Elf Mindseer | 3 | Heavy soul | Short-range, language-limited telepathy and omen study. Distinct from the veiled star warden. |
| Wandsworn | Wandsworn Elf Mage | 4 | Arcane intuition | Specified cantrip/upgrades and one bounded spell-conservation use; no infinite charge or slot restoration loop. |
| Aether | Radiant Elf Healer | 3 | Fae-blooded | Radiant resilience and limited healing/curse relief. Distinct from the aberrant aether elder. |
| Beach | Beach Elf Mariner | 1/2 | Fae luck | Swimming, sailing and extra rest recovery with a finite use. No automatic water breathing. |
| Blood | Blood Elf Ancestorcaller | 4 | Noble-line | Ancestral counsel, a bounded spirit weapon and fiery blood retaliation. No automatic hostility to other lineages. |
| Hell | Horned Elf Pact Envoy | 3 | Tiefling | Horns and specified occult cantrip/upgrades; social training and an explicit personal pact rather than universal resurrection-price changes. |
| Wyrmscale | Wyrmscale Elf Skirmisher | 3 | Attuned form | A transformed scaly, winged lineage; flight restrictions and natural armor fully described. |

## Primary roster: additional elven concepts

N is [Creating Winged, Wild and Fierce Elves](https://nerdarchy.com/dd-subraces-for-elves-winged-wild-and-fierce/). Image numbers refer to the user's original order; image 15 is superseded by the readable follow-up.

| Sources | Reusable creature | Proposed CR | Existing trait / category | Distinctive adaptation |
| --- | --- | ---: | --- | --- |
| Image 1, high elf evoker | Elven Evoker | 4 | Arcane intuition | Artillery caster using current arcane magic; no imported level-one build package or unlimited Misty Step. |
| N Lythari; image 2 Lythari | Moonwolf Elf Scout | 2 | Moon-blooded | Consensual moon-bond tradition, wolf-only transformation, canine communication and scouting. No disease transmission or hybrid form. |
| Image 2 star elf | Veiled Star Elf Warden | 3 | Arcane intuition | Concealment and counter-divination ward with a finite range/use and clear exceptions. Local sanctuary, without importing Sildëyuir or its invasion. |
| N winged elves; image 2 avariel | Winged Elf Skirmisher | 2 | Noble-line | Feathered flight with armor/load restrictions and bird communication. Peaceful artisan training is an optional role package, not an extra NPC. |
| Image 3 bright elf | Bright Elf Lightbearer | 3 | Sun-blooded | Light manifestation, radiant resistance and light-blindness protection. An explicit transformation may add celestial type; no compulsory supremacist culture. |
| Image 4 | Woodshaper Elf Militia | 1/4 | Fae luck | Village defense, cultivated tree dwellings and short woodland repositioning. Convert the 4e minion into a normal finite-HP profile. |
| Image 6 | Elven Spellblade Master | 9 | Arcane intuition | Finite blade-song stance, weapon/cantrip mixing and a bounded defensive reaction. Existing arcane spell rules replace the imported 14th-level wizard list. |
| Image 7 | Elven Arcane Archer | 3 | Elven marksmanship | Two distinct enchanted shots: piercing line and a seeking arrow with an actual clear route. Recompute the source's inconsistent +8 accuracy from its fixed scores/proficiency. |
| Image 8 | Elven Chamberlain | 2 | Noble-line | Court access, insight and limited divination/social magic. The source CR 1/2 and 10th-level cleric list are inconsistent; keep court utility without importing that whole class. |
| Image 9 | Aether-Warped Elf Elder | 16 | Aberration; transformed elf | Huge, slow, tentacled elder with bounded mental assault and regeneration. Replace Charisma drain and unlimited high-level sorcerer magic with specific abilities. |
| Images 10 and 12 | Sea Elf Sentinel | 1 | Fae-blooded | One profile covers both aquatic-elf references; swim 40 feet and water breathing. Use the more restrictive reference's land-breathing limitation with a clear grace period rather than claiming the two sources agree. |
| Image 11 | Ember Elf Warden | 3 | Sun-blooded | Fire-adapted lineage, heated weapon, bounded heat aura and fire breath. Fire resistance and cold weakness belong to this adaptation. |
| Image 13 | Desert Elf Rider | 1 | Elven marksmanship | Nomadic trader and mounted archer, heat endurance and animal handling. Distinct from the silt wayfarer's extreme survival role. Mount sold separately. |
| Image 14 | Jungle Elf Ruinkeeper | 2 | Heavy soul | Keeper of overgrown ancestral ruins, history expertise and canopy movement; no compulsory anti-rapier taboo. |
| Image 15; readable follow-up | Elven Severed Blade Dancer | 4 | Elven marksmanship | Martial mobility, three weapon draws/stows, Weave Severance and an optional travel package. See concrete conversion below. |
| Image 16 | Woodland Elf Nurturer | 3 | Fae-blooded | Plant-ally support, bramble strikes, corpse-seed growth and finite life-draining reaction. Summon population is capped. |
| Image 20, Delphirus Sagewood | Elven Grove Sage | 6 | Moon-blooded | Generic senior woodland druid, land-stride, nature counsel and a giant-owl bond. No named forest, named owl or personal backstory required. |
| Image 21, thornfletcher | Woodland Elf Thornfletcher | 5 | Elven marksmanship | Greatbow, finite prepared arrow riders and evasive shot. Clarify preparation, stack limits and the action to escape brambles. |
| Image 21, owlbound | Woodland Elf Owlbound | 6 | Eladrii descendant | Strong horned mounted warrior, trained climbing, aerial dismount strike and finite ally concealment. Flight comes from its actual owl mount. |
| Image 22, outrider | Sun Elf Outrider | 1/4 | Sun-blooded | Normal finite-HP mounted soldier; remove the M6 group-minion subsystem and clarify individual actions. |
| Image 22, loremaster | Sun Elf Loremaster | 8 | Sun-blooded | Memory assault, a short displacement strike, bounded ancestral echoes and temporary protective refuge. No Corellon or blanket bonus against all non-elves. |
| Image 27 | Blue Elf Spellcatcher | 13 | Heavy soul | Rare magical attraction and trained redirection. Reaction targets one eligible spell and has finite uses, range, line-of-effect and reflection-loop limits. No compulsory royal academy or named king. |
| Image 32 | Swamp Elf Charmwright | 2 | Attuned form | Marsh craft, disease resilience and one specified minor enchanted trinket. No random permanent item grant or new item catalog entries. |

## Primary roster: other supplied creatures

| Source | Reusable creature | Family | Proposed CR | Conversion priorities |
| --- | --- | --- | ---: | --- |
| Image 5, Machine Elf | Scrapwork Elf | constructs | 1/4 | Fragile, conspicuously mechanical imitation; arm blades, fire vulnerability, lightning immunity. No racial elf defenses. |
| Image 17, Zyz, Scourge of the Skies | Stormcrowned Sky Titan | monstrosities | 30 | Colossal bird becomes the system's supported Gargantuan size with explicit space/reach. Preserve the epic role, wind/shriek identity and finite legendary action/resistance budgets. |
| Image 18, Sekdraka | Pale Elf Bloodfeeder | humanoid-horrors | 5 | Transformed pack predator, restorative bite, Afraid gaze, necrotic blood reaction and a current-rule death-survival check. No Fradrik or personal creator required. |
| Image 19, Onak | Thornback Land Titan | monstrosities | 13 | Huge forested giant mount; use Gargantuan size, plant speech, trampling and a single bounded delay of disabling conditions. Regeneration is suppressed by the documented fire condition. |
| Image 23 | Orc Butcher | orcs | 8 | Cleaver, grapple, bite and a finite legendary budget. Healing/temporary HP derives from actual damage; no self-triggering bite loops. |
| Image 24 | Goblin Tyrant | goblins | 5 | Generic ruler and cruel bodyguard tactics; redirection needs a valid nearby ally, its reaction and legal positioning. Clarify action/reaction budgets. |
| Image 25 | Graveyard Golem | constructs | 8 | Concealed grave-stone guardian, deliberate burial setup, revealing shock and shove. Correct mismatched HP dice without claiming the repaired expression was printed. |
| Image 26 | Storm Ginasi Druid | spellcasters | 7 | Current Ginasi air lineage, hovering storm magic, wind shield and lightning retaliation. Preserve source numbers unless the setting changes a field explicitly. |
| Image 28 | Storm Elemental | elementals | 12 | Tempest body, chain lightning, sonic pulse and vortex. Limit contact damage frequency per target and distinguish metal contact from a successfully Blocked strike. |
| Image 29, felsworn | Emberhorn Satyr | fiends | 4 | Corrupted horned fiend with claws, fire bolts and one daily explosion. Generic pact/corruption history; no Warcraft names, languages or factions. |
| Image 29, shadowstalker | Gloamknife Satyr | fiends | 2 | Dim-light ambusher with a necrotic blade and bonus-action hiding. Same general corruption context, distinct combat role. |
| Image 30 | Celestial Storm Dragon | dragons | 16 | Celestial dragon, storm passage and mixed-energy breath; sonic replaces thunder, and concentration has a defined current-rule outcome. |
| Image 31, Half-Elf Monk card | Half-Elf Vigilant Monk | half-elves (new family) | 3 | Authored complete NPC from visual/role inspiration. Current Talented dice and a finite monk discipline translate vigilance and stunning; card mana, tap and 1/4 are not D&D statistics. |
| Image 33 | Elder Grove Shepherd | plants | 17 | Ancient tree leader, nature magic, finite tree animation and legendary healing. Supporting animated trees have their own bounded, nonsummoning profile. |
| Image 34, Forest Guardian | Spellward Grove Sentinel | plants | 8 | Distinct from the existing elemental Forest Guardian. Plant sentinel with long reach, razor leaves and spell-specific fire/acid/radiant responses; prevent reflection loops. |
| Image 35 | Horror Hare | monstrosities | 3 | Fast pack predator, long leap, knockdown and sonic shriek. Define disorientation using current conditions with a duration and active recovery option. |

## Supporting roster

| Creature | Family | Proposed CR | Why it is needed |
| --- | --- | ---: | --- |
| Giant Riding Owl | beasts | 1 | A complete mount for the grove sage and owlbound; its own movement, HP, actions and initiative instructions. Bonding is not automatic summoning. |
| Thornbound Sapling | plants | 1/2 | A complete bounded growth creature for the nurturer's corpse-seed ability. It cannot grow more creatures. |
| Awakened Grove Tree | plants | 5 | A complete temporary animated-tree profile for the elder shepherd, with no casting or tree-animation abilities. |

The desert rider may use an existing appropriate mount if one is available. If no appropriate mount exists in the catalog, describe it as an unmounted baseline rather than inventing an unstated horse statblock or granting free mounted benefits.

## Concrete design: Elven Severed Blade Dancer

Preserve the readable image's final six scores: STR 12, DEX 18, CON 12, INT 18, WIS 16, CHA 11; source AC 16, HP 71 (13d8 + 13, rounded down) and speed 40 feet. These are sourced fixed NPC numbers, not a level-13 player build. The printed HP expression is consistent with the total after rounding. A trained current armor equivalent supplies its equipment Block/Protection; the source AC remains a fixed monster statistic with the conversion noted.

Choose **Elven marksmanship**. Its ranged attacks therefore include Intelligence +4 as well as Dexterity +4 in their damage. This makes its archery distinctive without giving it spellcasting that Weave Severance prohibits. State that the +4 racial ranged damage is included. Declare a finite rest-die pool with Tracing's one extra die included, useful for normal rest recovery even though the creature does not cast spells.

- **Weave Severance:** cannot cast spells or attune to magic items; advantage on saves against spells and magical abilities. This is a creature-specific severance, not a general elf trait. Other innate abilities and equipment cannot circumvent it.
- **Weapon Master:** draw/stow up to three weapons during its turn. This does not grant another attack, reload, equipment action or extra hands.
- **Mobile:** after making a melee attack against a creature on its turn, movement does not provoke opportunity attacks from that creature until the turn ends, whether the attack misses or lands.
- **Multiattack:** one action makes its specified three-attack routine. Current weapon properties and reload costs still apply; the bow option cannot fire three times without paying the necessary reload actions. Define the legal melee/mixed routine in the final statblock rather than retaining an impossible source routine.
- **Longsword/shortsword/shortbow:** use actual current weapons and training. Each lists attack bonus, Block DC, unblocked damage and grip/shield caveats. Source +6 accuracy is compatible with DEX +4 and PB +2.
- **Parry:** one reaction against a visible melee attack while wielding a melee weapon. Convert it to a precisely stated defensive response consistent with current Block, without silently receiving both a free Block and a refunded resource.

**Optional Far Traveler:** choose zero or one package before play. The source rolls one package per traveled century; limit this default monster to one to keep CR 4 usable, with broader combinations explicitly requiring a new encounter estimate. Each package adds one relevant language. Do not roll during combat or imply that age grants unlimited stacking benefits.

1. **Determined:** a finite advantage use recharges on 4–6 at the start of its turn; dropping below half maximum HP can restore that spent use once per encounter. No repeated threshold-healing loop.
2. **Aggressive:** bonus action moves toward a visible hostile creature, up to its walking speed, observing terrain and opportunity attacks.
3. **Stone's Resilience:** advantage on saves against Prone, Poisoned and the current condition corresponding to snaring; the printed conditions do not become blanket immunity.
4. **Lightfoot:** bonus action attempts Hide with the normal concealment requirements.
5. **Strength Training:** replace STR 12 with 16 and state the recalculated Athletics/other affected totals. Does not add a second proficiency bonus to attacks.
6. **Adaptive Resistance:** reaction after eligible elemental damage grants resistance to that damage type for a stated duration. One type at a time; it does not retroactively reduce the triggering damage. Recharge on 6 after the ability expires; no infinite retention across resting.

The final source panel records which travel rules were bounded and why.

## Concrete design: summons, reflection and control

- **Nurturer corpse seed:** requires an actual humanoid corpse within reach and an action; the corpse is consumed once. Fire before the next-turn emergence destroys the seed. The resulting Thornbound Sapling lasts at most one day, acts after the nurturer on the same initiative, and requires a bonus action to command anything other than defending itself. Maximum two active saplings; planting another at the limit fails without consuming a corpse. No resurrection or corpse duplication exploit.
- **Sun loremaster echoes:** action, once per day, concentration up to one minute; at most five spectral Sun Elf Outriders. They act immediately after the loremaster, share one bonus-action command, disappear at zero HP or on duration/concentration end, cannot produce more echoes, and do not supply permanent equipment. Their source minion/group subsystem becomes ordinary individual attacks, reflected in the final CR estimate.
- **Elder tree animation:** action, at most two eligible ordinary trees at once, one minute of concentration; use Awakened Grove Tree profiles. These trees cannot animate trees. They act after the shepherd and require its bonus action to attack; otherwise Dodge/defend. Ending the effect returns an ordinary surviving tree, without healing the shepherd or producing sellable creatures.
- **Moonwolf form:** one HP/resource pool in either form, no replenishment on transformation, one declared action cost each way, no hybrid. Cannot speak humanoid languages, wield weapons or use spells needing unavailable components in wolf form. Its two profiles do not become two independent combatants.
- **Blue spellcatcher:** bounded reaction and finite use pool. One eligible non-area spell targeting itself or a creature in its stated range; Arcana check against the current effect DC. On success redirect once along a valid route to a legal target and resolve using declared current statistics. No copying extra targets, reflected-spell loops, free casting of arbitrary source spells or retargeting already-resolved effects. Specify handling of beneficial and self-targeted spells rather than assuming every spell qualifies.
- **Spellward sentinel:** fire reflection targets only an identifiable attacker/source within the written range. Environmental fire and already-reflected damage are not reflected. Acid healing and temporary HP have explicit caps and do not restore spent uses. Radiant vulnerability/blindness triggers have clear timing and duration.
- **Thornback time delay:** an eligible condition is delayed once for one turn, with the original duration still running. Continuing sources and repeated applications do not restart the delay. State whether an end-turn recovery save occurs before delayed effects begin, and do not allow an unending condition-immunity loop.

## Source coverage and evidence

The final implementation maintains a compact source-batch manifest with every T concept, N concept and original image number mapped to its resulting creature(s). Mark image 15 as superseded by the readable follow-up; images 10/12 are one aquatic profile; Wild Elf Hunter covers all three overlapping wild references; Shadow-Line Elf Infiltrator also covers the Wood Elf Shadow concept. Every other distinct image concept has a row above.

For source images, preserve attachment filename, source title, creator credit when visible, numerical values, and concise source-mechanic summaries. The replacement blade-dancer filename is `codex-clipboard-19f272b2-fd06-4f94-ac8c-313a29296606.png`. Retain original names as evidence/aliases. Attribution and a descriptive display name are distinct concerns; a rename is not represented as a rights clearance.

Use `reference/monsters/provenance.json` with one fixed readable `reference` per imported creature. Keep raw source facts separate from current converted numbers. No authored creature claims that ancestry-only pages or the half-elf card supplied complete numerical statblocks.

## Files and validation

Existing families receive their matching profiles: `elves.yaml`, `constructs.yaml`, `aberrations.yaml`, `humanoid-horrors.yaml`, `monstrosities.yaml`, `orcs.yaml`, `goblins.yaml`, `spellcasters.yaml`, `elementals.yaml`, `fiends.yaml`, `dragons.yaml`, `plants.yaml`, `beasts.yaml`. Create `half-elves.yaml` for the half-elf monk. Do not create a family named after the import batch.

Add the source manifest and a concise author-facing coverage/conversion guide. Update provenance using its existing schema. New tests are justified only for content integrity that existing checks do not cover: source coverage, named supporting-profile resolution, ancestry/construct separation and resource/counterplay requirements. Do not add a brittle hardcoded whole-catalog count contract.

Verify YAML/provenance and source-link loading, build the site, run the existing relevant monster/compilation checks, and inspect representative compiled entries for the ordinary elf, blade dancer, construct, half-elf, summoner and legendary creature. Confirm no player ancestry/spell files changed and the existing Forest Guardian remains intact. No push, merge or deployment is included in this request.
