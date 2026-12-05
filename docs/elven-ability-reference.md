# Elven ability rules for V

Open the shared [Pending reviews](index.html#section=geomancy-review) page for the selected shortlist, full descriptions, V.'s destination notes, proposals and existing-rule findings, alongside hex and geomancy reviews. Rejected ideas remain marked for traceability. This full reference retains the original extraction, including abilities outside the shortlist, in the repository outside the published site. Its former public URL redirects to Pending reviews.

Current abilities from **47 elf-family profiles and 7 related profiles**, arranged as **232 review entries**. Different versions remain identified by their source creature. The [quick list](elven-ability-review.md) contains the same names without the rule descriptions.

Special weapons, equipment, passive traits, movement and senses, actions, bonus actions, reactions and variants are included. Existing ancestry, spell and shared equipment/class rules are grouped separately. Routine statblock numbers, ordinary attacks and mundane gear are omitted. No creature or rule is changed by this extraction.

Daily uses return after 24 hours. Short rests normally take one day and long rests one week. “Recharge 5–6” means rolling a d6 at the start of the creature’s turn while the ability is spent, recovering it on 5 or 6. Other recharge numbers use the same timing. Rest-die costs use the source creature’s finite reserve; repeated Tracing/rest-reserve bookkeeping is not a separate power.

## Contents

- [Special weapons and equipment](#special-weapons-and-equipment)
- [Distinctive traits and adaptations](#distinctive-traits-and-adaptations)
- [Actions and creature-specific magic](#actions-and-creature-specific-magic)
- [Bonus actions](#bonus-actions)
- [Reactions](#reactions)
- [Optional role and traveler packages](#optional-role-and-traveler-packages)
- [Transformed elves and related profiles](#transformed-elves-and-related-profiles)
- [Existing ancestry traits](#existing-ancestry-traits)
- [Existing spell uses and selected upgrades](#existing-spell-uses-and-selected-upgrades)
- [Existing weapon class and shared rules](#existing-weapon-class-and-shared-rules)

## Special weapons and equipment

- **Bramble Fists and living wraps** (weapon) — *[Woodland Elf Nurturer](../data/monsters/elves.yaml#L2999)*. Personal bramble training uses Dexterity: +5 melee attack, reach 5 ft., Block DC 13; an unblocked strike deals 1d6 +3 bludgeoning plus 1d8 piercing. On a natural 18–20 unblocked strike, DC 13 Strength save or Prone; the target may spend a bonus action to stand. Creature-specific living wraps grant this attack, without armor or equipment Block.

- **Branchgold Quarterstaff** (weapon) — *[Sun Elf Loremaster](../data/monsters/elves.yaml#L3439)*. A two-handed melee spell attack at +7, reach 5 ft., Block DC 16 deals 1d3 +4 bludgeoning plus 2d8 radiant on an unblocked strike, using Intelligence through personal enchantment. Then DC 16 Wisdom save or teleport up to 10 ft. to a visible, unoccupied supporting surface with clear line of effect. Cannot pass through solids or place the target in intrinsically damaging space. A Block prevents damage, save and teleport; no shield.

- **Brute Short Sword** (weapon) — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2352)*. The master’s personal Brute technique adds one weapon die to Short sword strikes, already included as 2d6 + 3 piercing, or 2d8 + 3 with both hands. The attack is +7, reach 5 ft., Block DC 15. Blade Song adds +5 damage once per strike, while using a two-handed attack ends the song.

- **Charmwright’s Chime (3/day)** (equipment) — *[Swamp Elf Charmwright](../data/monsters/elves.yaml#L3615)*. Action: touch the Reed Chime and choose one willing creature within 30 ft. For 1 minute it holds one 1d4 warning die, added after rolling a Dexterity save or Perception check but before the outcome; spending it ends the charm. Only one active charm and one die per creature; replacement ends the previous charm. No attack or general magic-save bonus. Losing the chime prevents use; rebuilding takes 1 hour with mundane reeds and tinker’s tools, restoring neither uses nor additional active charms. Uses recover after 24 hours.

- **Great-bow and high-ground training** (weapon) — *[Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3202)*. The thornfletcher’s two-handed Great-bow attacks at +7, range 200/400 ft., Block DC 15; an unblocked strike deals 2d6 +5 piercing. Its personal training grants advantage against lower-elevation targets. The current weapon has arc and very inaccurate: disadvantage if the wielder moved since its previous turn started. Reload III costs a separate full action after each shot, never a Multiattack replacement; reaction shots require an already-loaded bow. No shield while firing.

- **Living Lacquer and lacquered blade** (weapon) — *[Woodland Elf Owlbound](../data/monsters/elves.yaml#L3276)*. Living lacquer adds 2d6 slashing to each unblocked Longsword strike: +7 to hit, Block DC 15, with 1d8 +4 base damage or 1d10 +4 two-handed. A natural 1 against metal armor breaks the lacquer, removing the bonus from later strikes. Restoration requires 1 hour outside combat, woodcarver’s supplies and fresh sap. Two hands prevent shield benefits; lacquer supplies no weapon regeneration or free magic items.

- **Mastercraft Tack** (equipment) — *[Sun Elf Outrider](../data/monsters/elves.yaml#L3366)*. With a separately supplied willing trained mount, the mount acts immediately after the outrider on the same initiative and retains its own HP and actions. Once on its own turn, it may use its own bonus action to Disengage. Tack grants no extra rider bonus action, attack, mount or personal flight; spectral Outrider echoes appear on foot.

- **Net** (weapon) — *[Mire Elf Netguard](../data/monsters/elves.yaml#L544)*. The netguard’s two nets target Large or smaller creatures at 15/30 ft. An unblocked hit deals no damage and forces DC 12 Dexterity: failure causes Snared for 1 minute. The target or an adjacent ally can spend an action on DC 12 Strength to remove it, or destroy it with slashing damage (AC 10, 5 HP). Each net holds one creature; saving, escape, destruction or expiry frees it.

- **Occult Edge and Hex Dagger** (weapon) — *[Elven Hexblade Initiate](../data/monsters/elves.yaml#L32)*. The initiate’s Hex Dagger strikes count as magical and add 1 necrotic damage to an unblocked piercing strike; that rider is already included in its printed attack. A successful Block prevents the strike and its rider. This is the dagger’s occult enhancement, separate from ordinary Dagger properties.

## Distinctive traits and adaptations

- **Ancestral Counsel** (trait) — *[Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1672)*. Once per long rest, perform a ten-minute rite and ask one question about a recorded event involving the caller’s household or tradition. The GM offers a brief historical perspective that may be incomplete or mistaken. Before the next long rest, the caller or one listener may add 1d4 to one History or Insight check concerning that event.

- **Animal Cant** (trait) — *[Wild Elf Hunter](../data/monsters/elves.yaml#L403)*. Once per long rest, for 10 minutes the hunter can convey and understand simple ideas through sounds and gestures with beasts within 30 ft. that it can both see and hear. The communication grants no friendship, obedience, special knowledge or ability for other creatures to speak with those beasts.

- **Arctic Camouflage** (trait) — *[Snow Elf Scout](../data/monsters/elves.yaml#L763)*. The scout has advantage on Stealth checks made to hide in snowy terrain, provided some cover or obscurement permits hiding. The snowy environment supplies the specific advantage, while the ordinary requirement that hiding be possible still applies. The trait does not remove that requirement.

- **Brave** (trait) — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2336)*. Gain advantage on saving throws against Afraid. This is a veteran training benefit of the individual Spellblade Master, rather than an ancestry immunity. It improves the chance of resisting or ending qualifying fear effects while leaving their normal saving-throw requirements in place.

- **Canine Speech** (trait) — *[Moonwolf Elf Scout](../data/monsters/elves.yaml#L1977)*. Exchange simple thoughts and emotions with canines in either humanoid or wolf form. The communication does not provide complex reasoning, compel obedience, or create a shared humanoid language. It remains available across the scout’s transformation, subject to those simple-content limits.

- **Canopy and Ruin Training** (trait) — *[Jungle Elf Ruinkeeper](../data/monsters/elves.yaml#L2797)*. Climbs 25 ft. while its hands are free, and nonmagical roots, vines and branches do not slow its walking movement. This bypasses neither traps, magical terrain, unstable masonry nor solid obstructions. History expertise is already included in its +6 skill total. Its ordinary walking speed is 35 ft.

- **Claws and Wild Leap** (trait) — *[Wild Elf Hunter](../data/monsters/elves.yaml#L394)*. Regional physiology grants nonmagical piercing claws and adds 5 ft. to a running jump, within available movement and with the usual running start. The hunter can make two Claw attacks, or one Spear attack, through its listed attack routine. An unblocked Claw strike deals 1d4 + 2 piercing damage.

- **Clay-Touched Adaptation** (trait) — *[Alluvium Elf Slinker](../data/monsters/elves.yaml#L471)*. The slinker resists acid damage and can squeeze without the usual penalty through a passage usable by a Small creature. Its softened bones allow only such spaces, with equipment also needing to fit. It cannot pass through cracks, sealed barriers, occupied spaces or solid material; the printed acid resistance repeats this same defense.

- **Cloudvision** (trait) — *[Snow Elf Scout](../data/monsters/elves.yaml#L766)*. Within 60 ft., the scout’s sight ignores fog, mist, falling snow and similar airborne water, including magical fog. It does not see through solid ice, opaque objects, smoke or non-water magical obscurement. Darkness is handled by its separate Moon-blooded sight rather than by this water-specific vision.

- **Contract Brand** (trait) — *[Horned Elf Pact Envoy](../data/monsters/elves.yaml#L1766)*. Twice per long rest, after an unblocked Eldritch blast strike, add 2d6 psychic damage to that same target. This learned personal pact technique relies on the blast actually landing unblocked: a blocked strike cannot receive the extra damage. Both uses return after a long rest.

- **Court Access** (trait) — *[Elven Chamberlain](../data/monsters/elves.yaml#L2507)*. Knows its employer’s current audience procedures, official seals and household personnel. This supplies factual familiarity for navigating that institution. It provides no magical command, automatic persuasion or authority beyond that particular household or council; the benefit depends on which institution employs the chamberlain.

- **Cultivated Trees** (trait) — *[Woodshaper Elf Militia](../data/monsters/elves.yaml#L2275)*. With woodcarver’s tools and eight hours of work, train a living sapling or flexible branch into a simple handhold or shelter frame. This slow shaping cannot create mature trees, instant cover, weapons, healing, or animated plants; it works with existing living growth.

- **Cunning Artisan** (trait) — *[Bone Elf Carver](../data/monsters/elves.yaml#L1197)*. During one short rest, normally a day, use a blade or suitable artisan’s tools and sufficient bone or hide from a Small or larger dead beast, dragon, or monstrosity to craft one club, javelin, Barrel shield, or 1d4 darts. One batch per rest; mundane items, with ordinary shield-training requirements. The source expressly excludes free saleable treasure.

- **Destined Warrior** (trait) — *[Bladesworn Elf Duelist](../data/monsters/elves.yaml#L99)*. Once per rest, after an unblocked Rapier strike, the duelist may spend 1 rest die, add its roll as piercing damage and force a DC 13 Strength save. Failure knocks the target Prone; it may stand using a bonus action. The die is spent even if the save succeeds. This is a learned maneuver rather than another ancestry trait.

- **Diving Thrust** (trait) — *[Wyrmscale Elf Skirmisher](../data/monsters/elves.yaml#L1849)*. Once on each of the skirmisher’s turns, an unblocked melee Spear strike gains +1d6 piercing damage if the skirmisher flew at least 20 ft. directly toward the target immediately before attacking and ended that movement in a legal space. It supplies neither an additional attack nor free movement.

- **Dryland Navigation** (trait) — *[Silt Elf Wayfarer](../data/monsters/elves.yaml#L698)*. The wayfarer is proficient with navigator’s tools and carries a route map, tally cord and water markers. It has advantage on Survival checks to find an existing water source or follow a route in desert or dry badlands. This cannot create water or ensure that a mapped well is usable.

- **Ember Adaptation and heated blade** (trait) — *[Ember Elf Warden](../data/monsters/elves.yaml#L2650)*. Resists fire damage and is vulnerable to cold. Its heated melee weapon adds 1 fire damage on an unblocked strike: the Short sword deals 1d6 +3 piercing plus 1 fire, or 1d8 +3 plus 1 fire two-handed. Swift requires two hands and its single bonus action, preventing shield benefits or shield bash during that grip. Grants no Burning, Poisoned or sleep immunity.

- **Feathered Flight and Bird Speech** (trait) — *[Winged Elf Skirmisher](../data/monsters/elves.yaml#L2122)*. Fly 30 ft. using spread, functioning wings, without medium/heavy armor, encumbrance, or a load beyond normal carrying capacity. Cannot hover. Exchange simple thoughts with birds, without granting them complex reasoning or control. These are local flight and communication benefits with their printed load restrictions.

- **Fey Leisure** (trait) — *[Beach Elf Mariner](../data/monsters/elves.yaml#L1596)*. Once per long rest, recover an additional six missing HP at the end of a short rest. This fixed NPC benefit cannot exceed maximum HP and cannot be used for combat healing. It supplements ordinary recovery without implying a character-level formula.

- **Flurry** (trait) — *[Elven Hexblade Initiate](../data/monsters/elves.yaml#L29)*. Once per turn, before or after its Attack action, the initiate can spend 1 rest die as a free action for one extra Hex Dagger attack. An attack that does not miss refunds the die. Its reserve is three d6, restored after a long rest.

- **Forest Runner** (trait) — *[Wild Elf Hunter](../data/monsters/elves.yaml#L397)*. During each of its move actions, the hunter ignores the extra movement cost of the first 5 ft. of difficult terrain it enters. The benefit renews for each move action and applies only to that first segment. Other terrain costs and hazards continue to apply.

- **Frenzied Spirit** (trait) — *[Corrupted Elf Avenger](../data/monsters/elves.yaml#L182)*. Once per short or long rest, seeing an ally within 30 ft. fall to 0 HP lets the avenger enter a frenzy as a free action. Until the end of its next turn, its unblocked weapon strikes deal +2 damage. Its own fall cannot trigger the ability.

- **Gaze of the Stars** (trait) — *[Star Elf Mindseer](../data/monsters/elves.yaml#L1363)*. Gain advantage on saving throws against curses and against becoming Blinded. If the triggering magical effect also belongs to one of Heavy Soul’s specified schools, that separate +1d6 save bonus applies as well. This provides neither a curse immunity nor automatic success.

- **Giant-Owl Bond** (trait) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3093)*. May begin an encounter with one separately provided willing Giant Riding Owl using its own profile: HP 38, walk 10 ft., fly 60 ft. It acts immediately after the sage; the sage must spend a bonus action to command Talons, otherwise it Dodges. Bonding neither conjures or replaces an owl nor restores its HP, and grants the sage no personal flight or extra initiative turn.

- **Gills** (trait) — *[Sea Elf Sentinel](../data/monsters/elves.yaml#L2586)*. Breathes water rather than air. After leaving water it has 28 rounds of grace, then makes Constitution saves at each turn’s end: DC 10, rising by 1 for every previous check. Failure reduces it to 0 HP and dying; it cannot regain HP until breathing water. Immersion resets grace and checks; air bubbles do not help. This suffocation procedure belongs to this NPC.

- **Grave Resilience** (trait) — *[Grave Elf Watcher](../data/monsters/elves.yaml#L912)*. Local funerary rites grant the watcher necrotic damage resistance. The separately printed necrotic resistance is this same defense. Heavy Soul supplies the watcher’s school-specific saving-throw bonus; Grave Resilience adds neither a second necromancy saving-throw advantage nor any additional darkvision.

- **Grove Focus Dependency** (trait) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3138)*. The sage requires its focus for the named nature powers that list it as a component. Losing the focus explicitly prevents Living Bark, Verdant Staff, Root Circle and Grove Mending until replacement. Nature Pulse and Grove Counsel also list focus requirements. The equipment supplies access to those bounded powers, rather than a separate free spell or resource.

- **Grove-initiation truesight** (trait) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3078)*. Personal grove initiation grants truesight to 30 ft., in addition to the sage’s Moon-blooded perfect vision in darkness. The stated range belongs to truesight; the source supplies no extended truesight range or permission to see through solid objects. Its ordinary passive Perception remains a separate statistic.

- **Growthbond** (trait) — *[Woodland Elf Nurturer](../data/monsters/elves.yaml#L2991)*. While within 5 ft. of a conscious allied plant creature of Medium size or larger, attack rolls against the nurturer have disadvantage. The protection ends immediately if that adjacency or the ally’s consciousness ends. It does not stack with other disadvantage and does not itself summon, heal or control a plant.

- **Heat Aura** (trait) — *[Ember Elf Warden](../data/monsters/elves.yaml#L2653)*. While the warden is conscious, other creatures within 5 ft. take 1 fire damage at the end of its turn. A bonus action suppresses or resumes the aura. The automatic damage cannot be Blocked and inflicts no Fatigue or other condition; the aura does not distinguish friend from foe.

- **Heat Endurance** (trait) — *[Desert Elf Rider](../data/monsters/elves.yaml#L2728)*. Add 4 to Constitution saves made specifically against mundane environmental heat. A DC 12 Survival check estimates a day’s safe route and water requirement. The trait grants no fire damage resistance and does not reduce the need for water, so its benefits concern heat survival and planning rather than protection from fire attacks.

- **High-ground Longbow training** (trait) — *[Woodland Elf Nurturer](../data/monsters/elves.yaml#L3003), [Woodland Elf Owlbound](../data/monsters/elves.yaml#L3288)*. When firing its Longbow at a target at a lower elevation, the nurturer or owlbound has advantage. This personal training applies to those attacks, rather than granting automatic elevation or free shots. Ordinary Longbow limits remain: two hands, no shield benefit, range 180/340 ft., long-range disadvantage, and paid Reload I before firing again. Reload I must be paid separately between shots with one action, bonus action or move action. Overdraw uses Dexterity for accuracy and Strength for damage.

- **High-Pass Hardiness** (trait) — *[Mountain Elf Axeguard](../data/monsters/elves.yaml#L246)*. Acquired acclimatization grants advantage on saving throws against disease and becoming Afraid. Climbing natural rock costs no extra movement, while still requiring free hands and any checks appropriate to a hazardous surface. This grants an efficient natural-rock climb rather than removing the listed climbing requirements.

- **Hunter’s Eye** (trait) — *[Bowsworn Elf Hunter](../data/monsters/elves.yaml#L835)*. On an unblocked critical hit with a ranged weapon, add one additional weapon damage die to the critical damage: +1d10 for Longbow or +1d4 for a thrown Dagger. Add this die only once and do not multiply it. The trigger requires an unblocked ranged weapon critical.

- **Land’s Stride** (trait) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3089)*. Ignore nonmagical difficult terrain, movement penalties from nonmagical plants, and their thorn or spine damage. Gain advantage on saves against magically manipulated plants that impede movement. This bypasses neither solid trees, cliffs and traps nor harmful magical terrain; magical plant control is resisted through its saving-throw benefit rather than automatically ignored.

- **Load-Bearing Stance and Hauling Harness** (trait) — *[Titanblood Elf Hauler](../data/monsters/elves.yaml#L323)*. On firm ground, the hauler has advantage on checks and saves to resist being pushed, pulled or knocked Prone. Its fitted harness can anchor a rope, with no automatic restraint of creatures. The kit includes a horn-safe cap, harness, 50 ft. of rope, and block and tackle; no extra mechanical benefit beyond the described load handling is granted.

- **Luminous Transformation and Ward** (trait) — *[Bright Elf Lightbearer](../data/monsters/elves.yaml#L2208)*. This individual celestial transformation grants radiant resistance, advantage on saves against Blinded caused by radiant damage or light, and +2 AC, included in AC 14. It supplies the celestial type without other celestial or elven immunities. The AC bonus grants neither armor training nor equipment Block.

- **Marsh Resilience** (trait) — *[Swamp Elf Charmwright](../data/monsters/elves.yaml#L3605)*. Has advantage on saving throws against disease. It grants no immunity to disease or Poisoned and no resistance to poison damage. Attuned Form’s separate +1 applies to checks interacting with magical items, rather than ordinary crafting checks; it does not broaden this disease-specific saving-throw benefit.

- **Measured March** (trait) — *[Silt Elf Wayfarer](../data/monsters/elves.yaml#L694)*. Twice per long rest, when a forced march would give the wayfarer Fatigue, it can prevent one level of that Fatigue as a free action. Both uses return after a long rest. Other Fatigue sources and normal marching limits still apply to it.

- **Mindspeak** (trait) — *[Star Elf Mindseer](../data/monsters/elves.yaml#L1359)*. Maintain telepathic communication with one creature at a time within 30 ft., provided both share a language. The recipient may voluntarily reply while linked. The link does not translate, read minds, control the recipient, supply special sight, or communicate through an opaque total barrier.

- **Mire Acclimatization** (trait) — *[Mire Elf Netguard](../data/monsters/elves.yaml#L536)*. Local physiology grants poison damage resistance and advantage on saving throws against poison, including becoming Poisoned, without immunity to either. Mud and shallow marsh water cost no extra walking movement, while deep water still requires swimming. The profile’s separate poison resistance field is the same defense.

- **Mobile** (trait) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2880)*. After making a melee attack against a creature on its turn, the dancer’s movement provokes no opportunity attacks from that creature until the turn ends. This works whether the attack misses, is Blocked or strikes. Other creatures may still make opportunity attacks normally, and the protection ends with the dancer’s turn.

- **Mounted Training** (trait) — *[Desert Elf Rider](../data/monsters/elves.yaml#L2732)*. If separately supplied with a willing trained mount using its own profile, the rider may guide it with Animal Handling +4. Rider and mount retain their own HP, actions and resource limits. This training neither supplies a mount nor grants the rider a free attack or independent extra turn.

- **Natural Armor (Bone or Scales)** (trait) — *[Bone Elf Carver](../data/monsters/elves.yaml#L1194), [Wyrmscale Elf Skirmisher](../data/monsters/elves.yaml#L1841)*. Localized bone growth or a magical scale transformation supplies natural AC 13 + Dexterity, already reflected in each profile. It grants no armor proficiency, Protection, or equipment Block. Scales provide no damage resistance, breath weapon, or dragon type; the carver’s shield has separate wielding requirements.

- **Omen Study** (trait) — *[Star Elf Mindseer](../data/monsters/elves.yaml#L1366)*. After ten minutes studying its charts, reserve +1d4 for one Investigation or Insight check about a documented celestial omen before the next long rest. This preparation is available once per long rest. The study supports interpretation of records and does not guarantee future events.

- **Owl Rider** (trait) — *[Woodland Elf Owlbound](../data/monsters/elves.yaml#L3270)*. May begin with one separately supplied willing Giant Riding Owl: HP 38, walk 10 ft., fly 60 ft. It acts immediately after the rider; a rider bonus action commands Talons, otherwise it Dodges. Once on each rider turn while mounted, one weapon attack against a creature smaller than the owl has advantage. The bond grants no summoning, replacement, healing, extra reaction or personal flight; separation restores ordinary movement and falling.

- **Patient Opening** (trait) — *[Shadow-Line Elf Infiltrator](../data/monsters/elves.yaml#L1125)*. Once on each of its turns, an unblocked Rapier or Dagger strike deals +2d6 piercing damage if the infiltrator had advantage on the attack or another conscious enemy of the target stands within 5 ft. of it. Disadvantage prevents this extra damage even if the adjacent-enemy condition otherwise applies.

- **Personal Pact** (trait) — *[Horned Elf Pact Envoy](../data/monsters/elves.yaml#L1762)*. The envoy owes its named patron a specific service agreed with the GM. It can identify that patron’s seal and customary contract terms with an Insight check. The pact supplies no general resurrection-price change, automatic return from death, or authority over another creature’s soul.

- **Personal Starveil** (trait) — *[Veiled Star Elf Warden](../data/monsters/elves.yaml#L2048)*. A personal magical ward adds +1 AC, already included in the warden’s AC 14 calculation of 10 + Dexterity 3 + 1. It is an individual defensive enchantment, without worn armor, Protection, or equipment Block benefits, and supplies no armor-training bonus.

- **Powerful Hauling** (trait) — *[Titanblood Elf Hauler](../data/monsters/elves.yaml#L320)*. The hauler counts as Large solely when determining carrying, pushing, dragging and lifting limits. It remains Medium for reach, occupied space, grappling, weapons and targeting, so the load advantage does not confer those larger-creature benefits. Its Athletics expertise is already included in its printed +8.

- **Prepared Living Arrows** (trait) — *[Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3187)*. Six preparation uses per 24 hours. An action, or one attack replaced in Multiattack, charges a carried arrow with exactly one Grow Arrow rider for 1 minute. Maximum three prepared arrows, one rider each. Firing expends the charge on a hit, miss or Block; riders require an unblocked strike. Preparation cannot stack riders or restore ammunition. Healing and short rests restore neither stock nor charges. Great-bow Reload III remains a separate full action.

- **Radiant Adaptation** (trait) — *[Radiant Elf Healer](../data/monsters/elves.yaml#L1516)*. Resist radiant damage. As an action, make one held object shed light in a 20-ft. radius for one hour, or end that light; only one object can shine at a time. This illumination does not blind, reveal hidden creatures, or count as sunlight.

- **Read the Disturbance** (trait) — *[Grave Elf Watcher](../data/monsters/elves.yaml#L915)*. The watcher has advantage on Investigation checks to identify recent tampering with a grave, funerary vessel or corpse it can examine at close range. It reads physical signs of interference; this does not automatically identify the culprit or detect invisible undead in the area.

- **Scorned by the Courts** (trait) — *[Corrupted Elf Avenger](../data/monsters/elves.yaml#L179)*. The avenger has advantage on Intimidation checks against elves and fae who can understand it. Its practiced accusations support this narrow social benefit: the target must belong to one of those groups and understand the avenger, and the trait does not establish a universal elven feud.

- **Sea Swimming** (trait) — *[Sea Elf Sentinel](../data/monsters/elves.yaml#L2566)*. Has a 40-ft. swimming speed as a personal aquatic adaptation. Breathing remains governed by Gills, including its separate grace period and suffocation procedure on land.

- **Stretched Supplies** (trait) — *[Silt Elf Wayfarer](../data/monsters/elves.yaml#L691)*. The wayfarer’s local adaptation halves its normal daily food and water requirement. Traveling at a fast pace does not penalize its Perception. Both benefits apply to the wayfarer itself: they do not reduce companions’ needs, remove their travel penalties or defeat concealment.

- **Study of the Bow** (trait) — *[Bowsworn Elf Hunter](../data/monsters/elves.yaml#L839)*. The Bowsworn hunter is trained with heavy bows, light bows and crossbows. Its carried weapons remain the listed Longbow and Dagger; the broader training records what weapon groups it can use without adding further weapons, ammunition or spellcasting to its current loadout.

- **Study of the Shadow** (trait) — *[Shadow-Line Elf Infiltrator](../data/monsters/elves.yaml#L1122)*. The infiltrator is trained with light armor and has Stealth expertise, already included in its +7. It may attempt to hide when only darkness obscures it from the observer. It cannot hide from a creature that sees it clearly through that darkness, so the observer’s sight still matters.

- **Sure-Footed** (trait) — *[Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3184)*. Has advantage on Strength and Dexterity saves against being knocked Prone. This protection grants no immunity to Prone and applies only when such a saving throw is made. If knocked Prone anyway, the thornfletcher can spend a bonus action to stand under the ordinary rule.

- **Theologian** (trait) — *[Silver Elf Exorcist](../data/monsters/elves.yaml#L1046)*. The exorcist has advantage on saving throws against becoming Afraid. Its Religion expertise is already included in its printed +5. These are the two listed benefits of its theological training; the fear protection applies when saving against becoming Afraid rather than granting general condition immunity.

- **Travel by Sea** (trait) — *[Beach Elf Mariner](../data/monsters/elves.yaml#L1600)*. Water-vehicle proficiency supplies +5 for Dexterity-based pilot checks or +2 for Intelligence-based route checks. Use the ability appropriate to the task rather than substituting a generic vehicle modifier. The mariner carries a tide chart and boat kit, but the profile supplies no boat.

- **Tropical Adaptation** (trait) — *[Beach Elf Mariner](../data/monsters/elves.yaml#L1592)*. Swim at 30 ft. and tolerate ordinary extreme-heat weather without a heat-related save when adequately watered and shaded. The swim speed comes from local adaptation and training. This benefit supplies neither water breathing nor fire resistance and does not prevent dehydration.

- **Vigilant Tracker** (trait) — *[Wild Elf Hunter](../data/monsters/elves.yaml#L400)*. Practiced vigilance adds +2 to the hunter’s passive Perception, already included in its printed passive Perception 16. The increase is specific to passive observation and does not increase active Perception checks. This is a distinct passive benefit alongside its other tracking and woodland abilities.

- **Weapon Master and Practiced Finesse** (trait) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2876)*. During its turn, draw or stow up to three weapons. Personal Longsword training uses Dexterity for attack and damage: +6 to hit, 1d8 +4 slashing or 1d10 +4 two-handed. This does not change catalog Longswords or grant extra attacks, reloads, equipment actions or hands; two-handed use prevents shield benefits.

- **Weave Severance** (trait) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2872)*. Cannot cast spells or attune to magic items, and has advantage on saves against spells and magical abilities. This is the dancer’s personal severance rather than an ancestry immunity. Other innate abilities and equipment cannot circumvent the casting or attunement prohibition; its magical defenses do not grant immunity to spell effects.

- **Winged Adaptation** (trait) — *[Wyrmscale Elf Skirmisher](../data/monsters/elves.yaml#L1844)*. Fly 30 ft. while wearing no medium/heavy armor and carrying no more than normal capacity. Wings need 10-ft.-wide clearance and cannot hover. Incapacitation or speed 0 causes a fall unless another effect supports the skirmisher. This local transformation is separate from Attuned Form.

- **Winter Adaptation** (trait) — *[Snow Elf Scout](../data/monsters/elves.yaml#L760)*. The scout has cold damage resistance and suffers no harm from ordinary extreme cold weather while adequately clothed. Magical cold damage still applies under its resistance, and the scout still needs shelter, food and rest. Its separately printed cold resistance is the same defensive benefit.

## Actions and creature-specific magic

- **Ancestral Echoes (1/day)** (action) — *[Sun Elf Loremaster](../data/monsters/elves.yaml#L3451)*. Action, verbal/somatic; concentration up to 1 minute. Summon up to five spectral Sun Elf Outriders in visible unoccupied spaces within 30 ft., maximum five active. Each uses the full profile with 23 HP, has no mount, and acts immediately after the loremaster. One bonus action commands all each round; otherwise they only Dodge/defend and avoid immediate hazards. They vanish at 0 HP, concentration loss, expiry or loremaster death; no further summons, usable dropped equipment or resource restoration. Recovers after 24 hours; other concentration ends it.

- **Arcane Sweep** (action) — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2360)*. Three times per day, use an action with verbal and somatic components to sweep a 15-ft. cone. Each creature in the cone makes a DC 17 Dexterity save, taking 8d6 fire damage on failure or half on success. This area effect cannot be Blocked; recover uses after 24 hours.

- **Biting Charm (Recharge 5–6)** (action) — *[Swamp Elf Charmwright](../data/monsters/elves.yaml#L3622)*. A somatic action using the Reed Chime makes a ranged spell attack at +5 to hit, range 30 ft., Block DC 13. An unblocked strike deals 3d6 +3 psychic damage. This is one NPC charm rather than an ancestry cantrip or player hex. While spent, roll d6 at the start of its turn; 5–6 restores it.

- **Bramble Rebuke** (action) — *[Green Elf Speaker](../data/monsters/elves.yaml#L993)*. Twice per long rest, a creature standing on earth within 30 ft. makes a DC 13 Dexterity save. Failure deals 2d6 piercing and causes Snared, preventing movement, until its next turn ends; success halves damage without Snared. An action and DC 13 Strength check ends Snared early. This save-only effect cannot be Blocked.

- **Call the Spirit Weapon** (action) — *[Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1686)*. Once per long rest, conjure one spectral weapon in a visible unoccupied space within 60 ft. Concentration lasts up to one minute, ending on incapacitation. A bonus action moves it up to 20 ft. along a clear path within 60 ft. and attacks within 5 ft.: +6, Block DC 14, 2d8 + 4 force unblocked. It is an effect, without creature, scouting, item-holding, or opportunity-attack functions; Swift Rapier competes for that bonus action.

- **Canopy’s Shroud (Recharge 5–6)** (action) — *[Woodland Elf Owlbound](../data/monsters/elves.yaml#L3294)*. As an action, or replacing one of Multiattack’s three Longsword attacks, up to four visible willing allies within 30 ft. may each spend their own reaction to move half speed and attempt Hide. Each must end with ordinary concealment; no Invisibility or automatic success. Opportunity attacks provoked by this movement have disadvantage. While spent, roll d6 at the start of the owlbound’s turn; 5–6 restores it.

- **Caustic Palm** (action) — *[Alluvium Elf Slinker](../data/monsters/elves.yaml#L481)*. Twice per long rest, the slinker targets a creature within 5 ft. with a DC 12 Dexterity save. The target takes 3d6 acid damage on failure or half on success. This is a saving-throw effect and cannot be Blocked; both uses return after a long rest.

- **Corpse Seed** (action) — *[Woodland Elf Nurturer](../data/monsters/elves.yaml#L3016)*. Touch an actual unused humanoid corpse within 5 ft. as an action, consuming it once. Maximum two active Thornbound Saplings, including seeds; at capacity the action fails without consuming a corpse. Fire damage to the planted remains before the nurturer’s next turn destroys the seed. Otherwise a sapling emerges then in that space or the nearest unoccupied space within 5 ft., using its complete profile. It acts immediately after the nurturer, lasts at most one day, and disappears at 0 HP, expiry or nurturer death. One bonus action commands all saplings each round; otherwise they only Dodge/defend and avoid immediate hazards. No living targets, reused corpses, seed reproduction, resurrection or permanent equipment.

- **Dawn Flare** (action) — *[Bright Elf Lightbearer](../data/monsters/elves.yaml#L2219)*. Twice per day, use an action to choose creatures within 10 ft. Each makes a DC 14 Constitution save, taking 4d6 radiant and becoming Blinded until its next turn ends on failure, or half damage without Blinded on success. A Blinded target may spend an action to shield or clear its eyes and end blindness early. Cannot be Blocked; recover after 24 hours.

- **Distant Audience (1/day)** (action) — *[Elven Chamberlain](../data/monsters/elves.yaml#L2527)*. Spend 10 minutes with a named willing creature’s token to request a two-way spoken conversation lasting 1 minute. The creature must be within 1 mile on the same plane and choose to accept. No response comes from an unavailable or unwilling recipient. It transmits neither images nor senses and cannot reveal a hidden location. Recovers after 24 hours.

- **Ember Burst** — *[Elven Evoker](../data/monsters/elves.yaml#L1921), [Emberhorn Satyr](../data/monsters/fiends.yaml#L682)*.
  - **Action** — *[Elven Evoker](../data/monsters/elves.yaml#L1921)*. Three times per day, use an action with verbal/somatic components to choose a visible point within 90 ft. Creatures in a 15-ft.-radius sphere make DC 13 Dexterity saves for 6d6 fire damage, half on success. Exclude up to two creatures the evoker sees. This area effect cannot be Blocked; uses recover after 24 hours.
  - **Action** — *[Emberhorn Satyr](../data/monsters/fiends.yaml#L682)*. Once per day, choose a visible point within 100 ft. Creatures within 20 ft. make DC 12 Dexterity saves against 6d6 fire damage, halved on success. Requires a spoken invocation and free hand; cannot be Blocked. Ignites unattended flammable objects, without automatically igniting creatures or worn equipment.

- **Entreat Nature** (action) — *[Woodland Elf Nurturer](../data/monsters/elves.yaml#L3009)*. Choose a willing, visible beast or plant ally within 30 ft. that hears the request or understands a simple gesture. It may spend its own reaction to move half speed and make one listed melee attack, provoking normally. No extra reaction, Multiattack, spell, summon or command is granted. A companion requiring controller commands—including saplings, grove trees and trained riding owls—is eligible only after its controller paid that round’s command requirement. May replace one Bramble Fists attack in Multiattack.

- **Fire Breath (2/day)** (action) — *[Ember Elf Warden](../data/monsters/elves.yaml#L2667)*. An action exhales a 30-ft. cone. Each creature in the cone makes a DC 11 Dexterity save, taking 6d8 fire damage on failure or half on success. This area effect cannot be Blocked. It neither ignites equipment nor creates an ongoing Burning condition. Uses recover after 24 hours.

- **Force Lance** (action) — *[Elven Evoker](../data/monsters/elves.yaml#L1918)*. As an action with verbal and somatic components, make one ranged spell attack at +5 to hit against a target within 90 ft.; Block DC 13. An unblocked strike deals 4d6 + 3 force damage. This trained NPC evocation is separate from the evoker’s ancestry cantrip.

- **Force Thread** (action) — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2357)*. Use a somatic action to make one ranged spell attack at +9 to hit against a target within 60 ft.; Block DC 17. An unblocked strike deals 3d6 + 5 force damage. This individual NPC combat spell can also replace one attack in Spellblade Multiattack.

- **Green Tongue** (action) — *[Green Elf Speaker](../data/monsters/elves.yaml#L988)*. Once per long rest, an action begins a 10-minute conversation with plants within 30 ft. The speaker exchanges simple ideas and receives impressions of sunlight, rain, injury, passage or disturbance from the last day. Plants lack ordinary language and may know little; this grants no control, movement, attack, friendship or communication beyond the range.

- **Grove battlecasting** (action) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3099)*. One action uses Root Circle, Grove Mending or Nature Pulse, then makes one Quarterstaff attack. The sage must pay the selected power’s normal use and component costs. This combination cannot include Grove Counsel or summon another ally and does not grant another full action or bypass the staff’s ordinary handling requirements.

- **Grove Counsel (1/day)** (action) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3123)*. Spend 10 minutes communing with a natural site using the focus. Learn up to three broad facts concerning terrain, bodies of water, major plant concentrations or obvious unnatural blight within 1 mile. The communion provides no remote senses, hidden-creature names, mind reading or future events. It cannot join Grove battlecasting. Recovers after 24 hours.

- **Grove Mending (3/day)** (action) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3120)*. Action, touch, somatic and focus: restore 2d8 +3 missing HP to one living nonconstruct creature, up to its maximum. It cannot revive a dead creature or restore rest dice. The sage may use it as the nature power in Grove battlecasting, followed by that routine’s Quarterstaff attack. Uses recover after 24 hours.

- **Grow Arrow: three riders** (action) — *[Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3207)*. Choose one rider when preparing an arrow; none activates on a successful Block. Moonglove Resin adds 2d6 poison on an unblocked strike. Bramble Trail requires DC 15 Strength or Snares for 1 minute, dealing 1d8 piercing at each Snared turn’s end; target or adjacent helper can spend an action on DC 15 Athletics/Acrobatics, or deal 5 slashing/fire to the AC 10 brambles, to end it. Alarm Pheromone lasts 1 minute: willing allied beasts/plants within 30 ft. of the struck target know its direction and have advantage on trail-following checks, gaining no attack, control or involuntary hostility. Prepared Living Arrows supplies the shared preparation costs and charge limits.

- **Guiding Ray** (action) — *[Radiant Elf Healer](../data/monsters/elves.yaml#L1524)*. Make a ranged spell attack at +6 to hit against one target within 60 ft.; Block DC 14. An unblocked strike deals 2d8 + 4 radiant damage. The listed ray supplies damage only, without an extra accuracy benefit for later attacks.

- **Hands of the Heavens** (action) — *[Radiant Elf Healer](../data/monsters/elves.yaml#L1527)*. Three times per long rest, use an action to touch a willing living creature other than a construct and restore 2d8 + 4 missing HP. Each use is separate. Healing is capped at maximum HP and cannot revive the dead; all uses return after a long rest.

- **Horns** (action) — *[Horned Elf Pact Envoy](../data/monsters/elves.yaml#L1774)*. The envoy can make a local anatomical horn attack at +3 to hit, reach 5 ft., against one target; Block DC 11. An unblocked strike deals 1d4 + 1 piercing damage. This action grants no free bonus attack.

- **Lift a Lesser Curse** (action) — *[Radiant Elf Healer](../data/monsters/elves.yaml#L1535)*. Once per long rest, touch a willing creature for one minute to end one curse with originating save DC 14 or lower. A curse without a DC qualifies only if explicitly removable by curse-removing magic. Cannot remove artifact curses, willingly maintained oaths, curses requiring stronger removal, or damage already done.

- **Living Bark (3/day)** (action) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3110)*. Action, somatic and focus; concentrate for up to 1 hour to set the sage’s AC to 16 if it was lower. The effect grants no equipment Block, Protection or armor proficiency. It ends on incapacitation or concentration loss, so another concentration effect displaces it normally. Uses recover after 24 hours.

- **Memory Torrent** (action) — *[Sun Elf Loremaster](../data/monsters/elves.yaml#L3445)*. Verbal/somatic memory magic makes a ranged spell attack at +7, range 60 ft., Block DC 16. An unblocked strike deals 3d10 psychic, then requires DC 16 Intelligence save. Failure causes Blinded and Deafened until the loremaster’s next turn ends. The target may spend an action grounding itself in the present to end both early; successful Block prevents damage and both conditions.

- **Nature Pulse** (action) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3107)*. A personal druidic evocation uses an action with somatic components and focus to make one ranged spell attack: +6 to hit at 60 ft., Block DC 14. An unblocked strike deals 3d8 +3 poison damage. It can be the nature power used in Grove battlecasting, followed by that routine’s staff attack.

- **New Sun’s Glory** (action) — *[Sun Elf Outrider](../data/monsters/elves.yaml#L3376)*. An action with verbal and somatic components makes a ranged spell attack at +4 to hit, range 30 ft., Block DC 13 including Sun-blooded. An unblocked strike deals 1d6 +2 radiant damage. This is trained personal magic, with no group-attack bonus or additional effect against fae or non-elves.

- **Ominous Gaze** (action) — *[Omen Elf Hexer](../data/monsters/elves.yaml#L1288)*. Once per short or long rest, one creature within 30 ft. that can see the hexer makes a DC 12 Wisdom save. Failure makes it Afraid of the hexer for up to one minute; it repeats the save at each turn’s end, ending the effect on success. The save-only gaze cannot be Blocked.

- **Overlapping Thoughts** (action) — *[Star Elf Mindseer](../data/monsters/elves.yaml#L1377)*. Twice per long rest, target up to two visible creatures within 30 ft. Each makes a DC 14 Intelligence save, taking 2d6 psychic damage and becoming Dazed on failure, or half damage without Dazed on success. Dazed prevents bonus actions until the end of that creature’s next turn. The save-only effect cannot be Blocked.

- **Overwhelming Pattern (2/day)** (action) — *[Blue Elf Spellcatcher](../data/monsters/elves.yaml#L3537)*. Action, verbal/somatic; choose a visible point within 60 ft. Creatures in a 15-ft.-radius sphere make DC 18 Wisdom saves. Failure causes Dazed and Weakened for 1 minute; repeat the save at each turn’s end to end both, and any damage also ends both immediately. Success has no effect. Save/area-only and unblockable; imposes no Charmed, paralysis or ability drain. Uses recover after 24 hours.

- **Paired Shots** (action) — *[Bowsworn Elf Hunter](../data/monsters/elves.yaml#L842)*. The Bowsworn hunter makes two Longbow attacks only if it can pay Reload I between them using its bonus or move action. Each shot consumes an arrow. If it cannot reload it makes only one attack, and any bonus action spent reloading competes with Swift Dagger.

- **Piercing Arrow (1/short rest)** (action) — *[Elven Arcane Archer](../data/monsters/elves.yaml#L2440)*. Fire one loaded Longbow arrow through a clear 30-by-5-ft. line, attacking each creature separately at +5, Block DC 13. Each unblocked strike deals 1d10 +2 piercing plus 2d6 force. Total cover stops it. May replace one Longbow attack; firing consumes the load and another shot requires paid Reload I. Recovers after a one-day short rest or one-week long rest.

- **Prayer of Recovery** (action) — *[Radiant Elf Healer](../data/monsters/elves.yaml#L1531)*. Once per long rest, spend ten uninterrupted minutes of care to restore 2d8 + 4 missing HP to each of up to three willing living nonconstruct creatures within 10 ft. The healer may include itself. Interrupted care consumes the use and restores no HP.

- **Pressure Ray** (action) — *[Blue Elf Spellcatcher](../data/monsters/elves.yaml#L3527)*. An action with somatic components makes a ranged spell attack at +10 to hit, range 90 ft., Block DC 18. An unblocked strike deals 4d8 +5 psychic damage. This is the spellcatcher’s trained force-of-thought attack, with no further condition, copied spell or additional reflection reaction supplied by the attack.

- **Psychic Needle Attacks** — *[Omen Elf Hexer](../data/monsters/elves.yaml#L1285), [Star Elf Mindseer](../data/monsters/elves.yaml#L1374)*.
  - **Thought Needle** — *[Omen Elf Hexer](../data/monsters/elves.yaml#L1285)*. Make a ranged spell attack against one target within 60 ft. at +5 to hit, Block DC 13. An unblocked strike deals 3d6 + 3 psychic damage. This is a learned NPC omen technique, with no ancestry cantrip upgrades or additional effects supplied by the profile.
  - **Astral Needle** — *[Star Elf Mindseer](../data/monsters/elves.yaml#L1374)*. Make a ranged spell attack at +6 to hit against one target within 60 ft.; Block DC 14. An unblocked strike deals 3d6 + 4 psychic damage. The attack is a mindseer technique; the profile supplies no further rider, area effect, or selected ancestry cantrip.

- **Purifying Salts** (action) — *[Silver Elf Exorcist](../data/monsters/elves.yaml#L1060)*. Once per long rest, touch a willing creature as an action to end one Poisoned condition caused by poison, then grant resistance to poison damage for 1 hour. The rite does not cure disease, remove unrelated curses or restore HP. Its use returns after a long rest.

- **Quiet the Restless** (action) — *[Grave Elf Watcher](../data/monsters/elves.yaml#L925)*. Twice per long rest, target one visible undead within 30 ft. with a DC 13 Wisdom save. Failure deals 3d6 radiant damage and prevents reactions until the end of the undead’s next turn; success halves the damage and prevents no reactions. This saving-throw effect cannot be Blocked; both uses recharge after a long rest.

- **Radiant Ray** (action) — *[Bright Elf Lightbearer](../data/monsters/elves.yaml#L2216)*. As an action with verbal and somatic components, make one ranged spell attack at +5 to hit against a target within 60 ft.; Block DC 14 includes Sun-blooded. An unblocked strike deals 3d8 + 3 radiant damage, with no additional listed rider.

- **Read Intent (3/day)** (action) — *[Elven Chamberlain](../data/monsters/elves.yaml#L2521)*. Action; concentrate up to 1 minute on one visible creature within 30 ft. A failed DC 13 Wisdom save reveals its current surface emotional intent, such as fear or hostility. It reveals no memories or truth and compels no speech or attitude change. Repeat the save each turn’s end and on damage; any success ends the effect and grants 24-hour immunity to this chamberlain. Save-only, unblockable; uses recover after 24 hours.

- **Read the Bargain** (action) — *[Horned Elf Pact Envoy](../data/monsters/elves.yaml#L1782)*. Once per long rest, spend one minute listening to or reading a proposed agreement in a known language. Gain advantage on one Insight or Investigation check to notice a hidden obligation or misleading clause. The check cannot establish good faith or reveal magical facts absent from the agreement’s text.

- **Rescue Line** (action) — *[Mire Elf Netguard](../data/monsters/elves.yaml#L550)*. With firm footing and a free hand, the netguard can pull an unsecured willing creature within 15 ft. that holds its rope up to 10 ft. toward itself. Movement must end in legal unoccupied spaces and cannot cross walls or move the target through another creature.

- **Restoring Light** (action) — *[Bright Elf Lightbearer](../data/monsters/elves.yaml#L2224)*. Three times per day, use an action to touch one creature and restore 2d8 + 4 missing HP. The printed amount already includes Sun-blooded’s +1 for healing given; self-healing still receives its separate +1 received-healing bonus. It restores neither the dead nor other resources. Recover uses after 24 hours.

- **Root Circle (3/day)** (action) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3114)*. Action, somatic and focus. Choose creatures in a 10-ft.-radius circle on visible ground within 60 ft.; DC 14 Strength save. Failure deals 3d6 bludgeoning and Snares until their next turn ends; success halves damage and prevents Snared. An affected creature may spend an action on DC 14 Athletics or Acrobatics to end Snared early. Area/save-only and unblockable; roots then wither. Uses recover after 24 hours.

- **Seeking Arrow (1/short rest)** (action) — *[Elven Arcane Archer](../data/monsters/elves.yaml#L2445)*. Fire a loaded Longbow at a creature seen within the last minute: +5, Block DC 13, 1d10 +2 piercing plus 2d6 force on an unblocked strike. Its described route may turn corners and ignore lesser cover, but every segment must be unobstructed and at least 5 ft. wide; total route length is at most 340 ft. No long-range disadvantage. May replace one bow attack; pays Reload I afterward. Recovers after one-day short or one-week long rest.

- **Silver Rebuke** (action) — *[Silver Elf Exorcist](../data/monsters/elves.yaml#L1052)*. The exorcist uses an authored radiant technique as a ranged spell attack at +5 to hit, range 60 ft., against one target, with Block DC 13. An unblocked strike deals 2d8 + 3 radiant damage. The technique does not automatically identify or expel a possessing creature.

- **Spellblade Multiattack** (action) — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2349)*. As one action, make three Short sword attacks and optionally replace one attack with Force Thread or minor illusion. The spell substitution distinguishes this routine from an ordinary attack count. The action does not become three separate actions and supplies no additional bonus action.

- **Spellcatcher’s Aegis (1/day)** (action) — *[Blue Elf Spellcatcher](../data/monsters/elves.yaml#L3533)*. Action, verbal/somatic; concentration up to 1 hour. A personal ward sets AC to 16 if lower. It grants no armor training, Protection, extra Block or damage resistance, and ends on concentration loss or incapacitation. It remains a concentration effect rather than worn armor. The use recovers after 24 hours.

- **Spirit Ward** (action) — *[Silver Elf Exorcist](../data/monsters/elves.yaml#L1055)*. Once per long rest, touch a willing creature as an action. For 1 minute while the exorcist concentrates, aberrations, fae, fiends and undead have disadvantage on attacks against that creature, and it has advantage on saves against being Charmed, Afraid or possessed by them. This ward does not end existing effects.

- **Splinter Guard** (action) — *[Bone Elf Carver](../data/monsters/elves.yaml#L1212)*. Twice per long rest, sharpen a 5-ft. patch of loose bone within 15 ft. until the start of the carver’s next turn. The first other creature entering it on a turn makes a DC 13 Dexterity save: 2d6 piercing on failure, half on success. Stationary creatures are unharmed; this save-only effect cannot be Blocked.

- **Star Needle** (action) — *[Veiled Star Elf Warden](../data/monsters/elves.yaml#L2060)*. As a somatic action, make a ranged spell attack at +5 to hit against one target within 60 ft.; Block DC 13. An unblocked strike deals 3d6 + 3 psychic damage. This is the warden’s creature-specific attack and does not grant a spell to other elves.

- **Sunder Senses** (action) — *[Omen Elf Hexer](../data/monsters/elves.yaml#L1293)*. Once per long rest, choose a visible creature within 30 ft. It makes a DC 13 Constitution save; failure inflicts either Blinded or Deafened, chosen by the hexer, for up to one minute. Repeat the save at each affected turn’s end to end it early. This save-only effect cannot be Blocked.

- **Teep Kick** (action) — *[Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3198)*. A melee attack at +7 to hit, reach 5 ft., Block DC 15. An unblocked strike deals no damage and instead pushes the target 5 ft. directly away into a legal unoccupied space, stopping at obstacles. A target more than one size larger than the thornfletcher cannot be pushed.

- **Three-weapon attack routine** (action) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2884)*. One action makes two Longsword attacks and one Short sword attack, or one Longsword and up to two Short bow attacks. A second bow shot requires a separate bonus or move action for Reload I between shots. Without that reload, replace it with a legally wielded, in-reach Short sword attack or forgo it. No three-shot option; draw/stow limits, bow’s two hands and no shield while firing still apply.

- **Threshold Chime** (action) — *[Veiled Star Elf Warden](../data/monsters/elves.yaml#L2070)*. Once per day, spend one minute touching a doorway or 10-ft. square. For eight hours, the warden hears a mental chime when a Small or larger creature crosses it, provided the warden is within 300 ft. Only one ward; dismiss at will. It neither identifies nor harms intruders. Recover after 24 hours.

- **Threshold Circle** (action) — *[Silver Elf Exorcist](../data/monsters/elves.yaml#L1064)*. Once per long rest, spend 1 minute marking a 10-ft.-radius salt circle on solid ground. For 1 hour while concentrating, an undead or fiend first trying to enter each turn needs DC 13 Charisma or stops outside, retrying on later turns. Occupants leave freely; attacks, spells, forced movement and teleportation pass. It cannot be Blocked. The kit supplies a silvered handbell, journal and daily salt; replenishing materials restores no expended rite uses.

- **Threshold Climb** (action) — *[Planewalker Elf Envoy](../data/monsters/elves.yaml#L624)*. Once per long rest, an action grants climb speed 35 ft. for 10 minutes while concentrating, allowing hands-free travel along walls and ceilings. The envoy cannot stand in empty air or pass through barriers. When the effect ends it falls if unsupported; the use returns after a long rest.

- **Throw a Line** (action) — *[Beach Elf Mariner](../data/monsters/elves.yaml#L1610)*. Use an action to throw the end of carried rope to a willing creature within 20 ft. that can grasp it. While braced on solid footing, spend a later action to pull that creature up to 10 ft. toward the mariner through unobstructed legal spaces. No unwilling movement or automatic grapple is granted.

- **Unweave and Extensive Charge** (action) — *[Wandsworn Elf Mage](../data/monsters/elves.yaml#L1432)*. Target one visible ongoing effect within 60 ft. created by a spell of level 3 or lower. Arcana +6 against its save DC, or DC 14 if none, ends that effect on success. One use per long rest; Extensive Charge conserves that use once, allowing at most two attempts. Excludes artifacts, permanent items, anatomy, resolved instantaneous effects, and higher-level spells; cannot remove part of an effect or restore its costs.

- **Veil Sanctuary** (action) — *[Veiled Star Elf Warden](../data/monsters/elves.yaml#L2063)*. Twice per day, use an action and concentrate up to ten minutes to ward up to four willing creatures within 30 ft. While within 30 ft., remote divination sensors cannot view them and divination spells cannot locate them. Attacking or forcing a save removes that creature’s protection. Ordinary senses, tracks, directly examined auras, direct truesight, and unwarded surroundings remain observable. Incapacitation ends the effect; uses recover after 24 hours.

- **Wand Vent** (action) — *[Wandsworn Elf Mage](../data/monsters/elves.yaml#L1455)*. Twice per long rest, emit a focused 15-ft. cone. Creatures in the cone make a DC 14 Dexterity save, taking 4d6 force damage on failure or half on success. This is an area effect and cannot be Blocked; both uses return after a long rest.

- **Wolf Bite and Pack Tactics** (action) — *[Moonwolf Elf Scout](../data/monsters/elves.yaml#L1994)*. In wolf form, Bite attacks at +4 to hit, reach 5 ft., Block DC 12, dealing 2d4 + 2 piercing on an unblocked strike. The target then makes a DC 12 Strength save or becomes Prone until spending a bonus action to stand. Gain attack advantage if a conscious ally is within 5 ft. of the target; no disease transmission.

- **Wolf Shape** (action) — *[Moonwolf Elf Scout](../data/monsters/elves.yaml#L1985)*. Use an action to become one Medium wolf or revert, with no hybrid form. Wolf statistics: speed 40 ft., AC 15, Bite, hearing/smell Perception advantage, Block maximum 3/check +3. Both forms share the same 45 maximum/current HP, conditions, resources, six scores, and saves; transformation replenishes nothing. Equipment drops or merges without benefits. Wolf form cannot speak humanoid languages, wield weapons, use hand tools, or cast with unavailable components. It reverts at death; a Medium rider gives both rider and wolf disadvantage on d20 rolls.

## Bonus actions

- **Blade Song** (bonus action) — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2384)*. Once per short rest, begin a one-minute song: AC 20, walking speed 45 ft., advantage on Acrobatics checks, +5 concentration saves, and +5 melee damage once per strike. It ends on incapacitation, a two-handed attack, donning medium/heavy armor or a shield, or dismissal without an action. Recover after a one-day short rest or one-week long rest.

- **Elemental Edge** (bonus action) — *[Planewalker Elf Envoy](../data/monsters/elves.yaml#L614)*. Once per long rest, use a bonus action to touch its Rapier and choose acid, cold, fire, lightning or sonic. For 1 minute while concentrating, its unblocked Rapier strikes deal an extra 1d4 of that type. Releasing the weapon ends the effect; the extra damage is not included in its ordinary attack.

- **Keeper’s Guidance (3/day)** (bonus action) — *[Sun Elf Loremaster](../data/monsters/elves.yaml#L3431)*. Choose one hearing ally within 30 ft. as a bonus action. Add 1d4 to its next ability check made before the end of its next turn. Only one guidance can be active on a creature; the effect grants no improved critical range or ancestry-based extra bonus. Uses recover after 24 hours.

- **Manifest Light** (bonus action) — *[Bright Elf Lightbearer](../data/monsters/elves.yaml#L2239)*. As a bonus action, emit bright light in a 20-ft. radius and dim light for 20 ft. farther, or suppress the glow. It lasts until death or dismissal. The manifestation provides illumination and does not blind creatures or deal damage.

- **Predator’s Bound** (bonus action) — *[Wild Elf Hunter](../data/monsters/elves.yaml#L431)*. Twice per long rest, the hunter may use a bonus action to jump up to 15 ft. to an unoccupied space it can see. It spends the distance from its available movement, but needs no running start. The jump is not flight and still provokes normally; both uses return after a long rest.

- **Quiet Reposition** (bonus action) — *[Shadow-Line Elf Infiltrator](../data/monsters/elves.yaml#L1152)*. Using its bonus action, the infiltrator either moves up to 15 ft. using available movement or attempts to hide if eligible. The movement still provokes normally. This consumes the same single bonus action that Swift Blade would use, so it cannot use both that turn.

- **Reef Cover (2/day)** (bonus action) — *[Sea Elf Sentinel](../data/monsters/elves.yaml#L2611)*. While swimming adjacent to substantial underwater cover, move up to 15 ft. without provoking opportunity attacks. The destination must be unoccupied and still adjacent to that cover; the movement cannot pass through solids. This grants neither an attack nor concealment by itself. Uses recover after 24 hours.

- **Short Translation** (bonus action) — *[Elven Evoker](../data/monsters/elves.yaml#L1940)*. Once per day, teleport up to 30 ft. to a visible unoccupied space with a clear line of effect. A solid barrier prevents passage. This is a bonus action from personal NPC spell training, and the use recovers after 24 hours.

- **Slip the Grip** (bonus action) — *[Alluvium Elf Slinker](../data/monsters/elves.yaml#L495)*. Twice per long rest, make an Acrobatics check +6 against a grappler’s Athletics or a printed escape DC. Success ends one Grappled, Pinned or Snared effect physically holding the slinker, provided that effect permits escape by a check. Magic lacking an escape rule is ineligible; this consumes its bonus action and both uses recharge after a long rest.

- **Verdant Staff (3/day)** (bonus action) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3143)*. With focus, touch its Quarterstaff as a bonus action. For 1 minute, Wisdom replaces Dexterity: +6 to hit, Block DC 14, 1d3 +3 bludgeoning plus 1d6 poison on each unblocked strike. The weapon counts as magical for resistance. It ends if released for a full turn or on death. Still two-handed with no shield; uses recover after 24 hours.

- **Wild Step** (bonus action) — *[Woodshaper Elf Militia](../data/monsters/elves.yaml#L2297)*. Move up to 5 ft. through nonmagical vegetation, ignoring only that vegetation’s difficult terrain for this movement. It consumes 5 ft. of remaining movement, provokes opportunity attacks normally, and cannot pass through an occupied space or a solid obstacle. Other difficult terrain remains effective.

- **Wingbeat Withdrawal** (bonus action) — *[Winged Elf Skirmisher](../data/monsters/elves.yaml#L2165)*. Twice per day, move up to 15 ft. using available walking or flying movement without provoking opportunity attacks. End in a legal space, obey the normal flight load restrictions, and use the movement already available. Both uses recover after 24 hours.

## Reactions

- **Brace the Pass** (reaction) — *[Mountain Elf Axeguard](../data/monsters/elves.yaml#L278)*. Twice per long rest, when a creature the axeguard can see within 5 ft. is pushed or pulled, it can reduce that forced movement by up to 10 ft. The axeguard must stand on a solid surface. This reaction does not prevent teleportation; both uses return after a long rest.

- **Catch and Redirect (5/day)** (reaction) — *[Blue Elf Spellcatcher](../data/monsters/elves.yaml#L3556)*. Before a seen caster within 60 ft. resolves a hostile spell targeting the spellcatcher or one visible creature within 15 ft., spend the normal reaction and a use; roll Arcana +12 against the spell’s current effect save DC. Caster and threatened target require clear line of effect; no determinable DC means no attempt. Only a non-area spell targeting exactly one creature qualifies: no self-only, beneficial, willing-only, multi-target, resolved or previously reflected/redirected spell. Failure resolves normally. Success selects one visible legal hostile target, including the caster, along a clear legal route within original spell range measured from the spellcatcher; without one, the original target remains. Resolve the original effect once at its originally paid level/components, with CHA +5, spell attack +10, save DC 18 and attack Block DC 18 unless explicitly modified or unblockable. Preserve original damage, duration and original caster’s concentration responsibility; illegal concentration ends normally. No copied targets, upgrades, slots or extra spell; mark redirected to prevent every further reflection. Save-only effects stay unblockable. Uses are spent on failure and recover after 24 hours. Practiced Attraction’s expertise is included in Arcana +12; its descriptive aura grants no automatic targeting or resistance.

- **Enrich the Soil (3/day)** (reaction) — *[Woodland Elf Nurturer](../data/monsters/elves.yaml#L3045)*. When a visible creature within 30 ft. becomes Prone, force a DC 13 Constitution save; failure deals 2d4 necrotic damage, success does nothing. If it actually loses HP, each conscious allied plant within 30 ft. gains advantage on its first attack before its next turn ends. Temporary HP loss alone cannot trigger that benefit. No healing, new plants or resources; save-only and unblockable. Uses recover after 24 hours.

- **Intercessor’s Word (2/day)** (reaction) — *[Elven Chamberlain](../data/monsters/elves.yaml#L2549)*. When a visible creature within 30 ft. attacks someone other than the chamberlain, impose disadvantage on that single attack if the attacker can hear and understand the chamberlain. This reaction must occur before the attack resolves. It distracts briefly without imposing Charmed or any continuing effect. Uses recover after 24 hours.

- **Nullify** (reaction) — *[Elven Hexblade Initiate](../data/monsters/elves.yaml#L54)*. When it sees a caster cast a spell targeting the initiate or a point within 20 ft. of it, spend 2 rest dice and make an Arcana check +3 against the spell save DC, or the scroll’s printed DC. Success negates the spell; failure does not. It must see the casting and cannot affect a resolved spell; its reserve is three d6.

- **Parry** — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2927), [Elven Spellblade Master](../data/monsters/elves.yaml#L2390)*.
  - **Measured Parry** — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2390)*. Three times per day, when hit by a visible melee attack while wielding a melee weapon, add +4 AC against that attack, potentially turning it into a miss. If it still hits, ordinary Block remains available; this reaction neither supplies nor refunds Block. Recover uses after 24 hours.
  - **Reaction** — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2927)*. When a visible melee attack hits while the dancer wields a melee weapon, add 2 AC against that attack, potentially turning it into a miss. If it still hits, the dancer may spend ordinary Block normally. Parry consumes its reaction, grants no free Block and does not refund any Block already spent.

- **Protective Myth (2/day)** (reaction) — *[Sun Elf Loremaster](../data/monsters/elves.yaml#L3475)*. When a visible willing living ally within 60 ft. falls to 0 HP without outright death, stabilize it in a harmless refuge for up to 1 minute. No HP/resources return; it cannot affect or be affected by outside creatures. It may return at each turn’s end; expiry or loremaster death returns it automatically, even if unable to act, to the nearest unoccupied safe supporting space. Only one protected ally; another use waits for its return. It keeps actual HP and can resume dying if harmed afterward. No unwilling imprisonment or reversal of prior death; recovers after 24 hours.

- **Raging Essence** (reaction) — *[Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1717)*. Three times per long rest, after taking damage other than poison, necrotic, or psychic from a source other than this feature, ignite spilled blood. Every other creature within 5 ft. takes two fire damage automatically, without Block. Damage reflected or caused by another Raging Essence cannot trigger it, preventing retaliation loops.

- **Read the Ruin (2/day)** (reaction) — *[Jungle Elf Ruinkeeper](../data/monsters/elves.yaml#L2835)*. When a visible creature within 30 ft. triggers a nonmagical structural trap or collapsing surface, warn one hearing creature affected by that event. Before its Dexterity save, grant advantage on that one save. The warning neither disarms the trap nor protects every affected creature. Uses recover after 24 hours.

- **Sky-Drop Strike** (reaction) — *[Woodland Elf Owlbound](../data/monsters/elves.yaml#L3320)*. When its owl carries it over a visible creature, dismount and fall up to 30 ft. into an unoccupied space adjacent to that creature, then make one Lacquered Longsword attack with advantage. Only an unblocked strike transfers up to 3d6 of actual fall damage it would take to the target, reducing its own equally. A miss or Block leaves normal fall damage. Requires the owl, a legal landing, and cannot remove damage beyond the 30-ft. drop. It remains dismounted, without free remount or flight.

- **Slipshot** (reaction) — *[Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3232)*. When a creature ends movement within 5 ft., move up to 10 ft. and make one already-loaded Great-bow attack against it. This movement provokes opportunity attacks normally, and the bow’s very-inaccurate movement disadvantage still applies. All range and loading rules remain; the reaction neither reloads nor bypasses the normal one-reaction limit.

## Optional role and traveler packages

- **Far Traveler: Adaptive Resistance — Draconic** (variant) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2953)*. Adds Draconic and one available use. React after taking acid, cold, fire, lightning or poison damage to resist that single type for 1 minute; triggering damage is unchanged. Only one type can apply. Once the duration ends, roll d6 at each turn’s start; 6 restores the use. A long rest also restores it and ends active resistance. No retained simultaneous types or indefinite resistance; package-selection limits apply.

- **Far Traveler: Aggressive — Orcish** (variant) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2939)*. Adds Orcish. A bonus action moves the dancer up to 40 ft. toward a visible hostile creature. Terrain restrictions and opportunity attacks apply normally, except that Mobile protects against a creature already attacked in melee this turn. This option competes for the dancer’s single bonus action and is subject to Far Traveler’s one-package limit.

- **Far Traveler: Determined — Common** (variant) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2935)*. Adds Common and one available use that grants advantage when chosen before an attack, ability check or save. While spent, roll a d6 at the start of its turn; 4–6 restores it. The first time per encounter HP falls below 36, restore a spent use once. Healing and crossing the threshold again cannot repeat this restoration; package-selection limits apply.

- **Far Traveler: Lightfoot — Halfling** (variant) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2945)*. Adds Halfling. The dancer may spend its bonus action to attempt Hide, following ordinary concealment and Stealth requirements. It gains no automatic success or Invisibility. The attempt uses the same single bonus action needed by its other bonus-action options, and Far Traveler’s one-package selection limit applies.

- **Far Traveler package selection** (variant) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2932)*. Before play, choose zero or one Far Traveler package; each selected package also adds its listed language. Packages do not stack and are not determined by a combat roll. Giving the dancer more than one package requires a new encounter estimate. Every individual package’s mechanics and limitations are listed separately.

- **Far Traveler: Stone’s Resilience — Dwarvish** (variant) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2942)*. Adds Dwarvish and advantage on saves against Prone, Poisoned and Snared. It grants no immunity to those conditions and no resistance to poison damage. The protection applies to eligible saving throws, leaving effects without a save unchanged. This package is subject to Far Traveler’s selection and nonstacking limits.

- **Far Traveler: Strength Training — Giant** (variant) — *[Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2948)*. Adds Giant and replaces Strength 12 with 16. Athletics gains expertise and becomes +7; untrained Strength checks become +3 and proficient Strength saves +5. Only Athletics doubles proficiency. Attacks retain personal Dexterity accuracy and damage, with no second proficiency bonus added. This package remains subject to Far Traveler’s one-package selection limit.

- **Peaceful Artisan** (variant) — *[Winged Elf Skirmisher](../data/monsters/elves.yaml#L2169)*. Before play, replace Acrobatics proficiency with History +3 and add painter’s tools proficiency. This is a role package for the same Winged Elf Skirmisher. It leaves the combat statistics and selected Noble-line ancestry trait unchanged and does not create another creature.

## Transformed elves and related profiles

These cases include the half-elf, artificial elves and individual transformations. The satyrs are included as optional elf-origin cases; these features do not establish ordinary elven ancestry benefits.

- **Aether Blindsight** (trait) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L759)*. Perceives with blindsight out to 60 ft., an unusual sense of this transformed elf.

- **Aether Collapse** (action) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L787)*. Twice per day, choose a visible point within 90 ft. Creatures in a 20-ft.-radius sphere make DC 23 Constitution saves against 8d8 force damage, halved on success. Failure also pushes them up to 10 ft. directly away, stopping before obstacles or occupied spaces. This area effect cannot be Blocked.

- **Aether Telepathy** (trait) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L760)*. Communicates telepathically out to 120 ft. with creatures that share a language with it.

- **Alien Mind** (trait) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L765)*. Resists psychic damage and has advantage on saves against enchantment magic. These are properties of the transformed body; they do not grant general sleep, charm or poison immunity.

- **Altered Regeneration** (trait) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L762)*. Restores 10 missing HP at the start of its turn while above 0 HP. It cannot revive a slain body, operate at 0 HP, restore other resources or exceed its maximum HP.

- **Arm Blades** (weapon) — *[Scrapwork Elf](../data/monsters/constructs.yaml#L1275)*. Folding mechanical arm blades are built-in piercing weapons, dealing 1d6 + 4 on an unblocked strike. They are natural attacks rather than worn or carried equipment.

- **Bloodfeeder Transformation** (trait) — *[Pale Elf Bloodfeeder](../data/monsters/humanoid-horrors.yaml#L368)*. Its claws and bite count as magical. The transformed body resists cold and necrotic damage, and bludgeoning, piercing and slashing damage from nonmagical attacks. It is immune to Afraid and Terrified. These are individual transformation powers, not ordinary elven ancestry benefits.

- **Bronze Shell** (trait) — *[Bronze Elf Artisan](../data/monsters/constructs.yaml#L1216)*. Its natural bronze shell supplies AC 14 + Dexterity. This is an innate defense and grants no armor training, Protection or equipment Block.

- **Deathless Fortitude** (trait) — *[Pale Elf Bloodfeeder](../data/monsters/humanoid-horrors.yaml#L363)*. Once per turn when damage would reduce it from at least 1 HP to 0 HP, may make a Constitution save against DC 5 + that damage; success leaves it at 1 HP. It cannot use this against radiant damage, a critical hit or while unable to make saves.

- **Ego Whip** (action) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L782)*. Recharge 5–6. A visible creature within 60 ft. makes a DC 23 Wisdom save against 6d8 psychic damage, halved on success. Failure also causes Dazed, preventing bonus actions until the end of its next turn; spending an action grounding itself ends Dazed early. This mental assault cannot be Blocked.

- **Elven Construct** (trait) — *[Bronze Elf Artisan](../data/monsters/constructs.yaml#L1210)*. A crafted person that needs no food, drink or air and is immune to disease. It gains no ordinary elf ancestry trait or Tracing; its workings do not imply general poison or sleep immunity.

- **Fiendish Fire Bolt** (action) — *[Emberhorn Satyr](../data/monsters/fiends.yaml#L679)*. An individual ranged fire attack out to 100 ft., dealing 2d12 fire damage on an unblocked strike. It may be used within the satyr’s two-attack routine; it is written as an attack rather than a separate spellcasting package.

- **Fiery Claws** (weapon) — *[Emberhorn Satyr](../data/monsters/fiends.yaml#L670)*. Its claws add 1d6 fire damage to an unblocked slashing strike. Its two-attack routine can mix claws and Fire Bolts, resolving each attack and Block separately.

- **Fire Vulnerability** (trait) — *[Scrapwork Elf](../data/monsters/constructs.yaml#L1286)*. Takes increased fire damage under its printed fire vulnerability. This weakness belongs to the fragile scrapwork construct, alongside its separate lightning immunity.

- **Gloam Blade** (weapon) — *[Gloamknife Satyr](../data/monsters/fiends.yaml#L722)*. An enchanted Short sword whose unblocked strikes add 1d4 necrotic damage and count as magical. Two-handed use changes its physical damage die from d6 to d8. Its two-attack routine may use physical strikes or Gloam Projections; each attack is Blocked separately.

- **Gloam Projection** (action) — *[Gloamknife Satyr](../data/monsters/fiends.yaml#L733)*. While wielding its Short sword, projects a magical attack out to 30 ft. using Dexterity: 1d6 + 3 piercing plus 1d4 necrotic damage on an unblocked strike. This is a creature-specific projection, not a thrown weapon.

- **Grasping Tentacles** (weapon) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L773)*. Its 15-ft.-reach tentacles can grapple up to two Large or smaller creatures on unblocked hits; each captive occupies a tentacle. Grappled prevents move actions and imposes disadvantage on Block checks, but allows other actions. Escape takes an action and DC 22 Athletics or Acrobatics. Release without an action, incapacitation or leaving reach ends it. Its three-attack routine can replace one Tentacle with an available Ego Whip.

- **Horrifying Visage** (action) — *[Pale Elf Bloodfeeder](../data/monsters/humanoid-horrors.yaml#L381)*. Chosen creatures within 60 ft. that can see it make DC 18 Wisdom saves or become Afraid of this bloodfeeder for 1 minute. Each affected creature repeats the save at the end of its own turns, ending the effect on success. Any successful save or expiration grants immunity to this bloodfeeder’s Visage for 24 hours. Cannot be Blocked.

- **Life-Draining Bite** (weapon) — *[Pale Elf Bloodfeeder](../data/monsters/humanoid-horrors.yaml#L372)*. Recharge 5–6. Its bite deals 5d4 + 3 piercing damage on an unblocked strike. If the victim is living and hostile, it heals by up to the actual HP that creature lost, capped by its own missing HP. Damage to temporary HP does not count. Its two-attack routine can replace one Claw with an available Bite.

- **Lightning Immunity** (trait) — *[Scrapwork Elf](../data/monsters/constructs.yaml#L1287)*. Immune to lightning damage as an individual construct adaptation.

- **Magnum Opus** (trait) — *[Bronze Elf Artisan](../data/monsters/constructs.yaml#L1213)*. Doubles proficiency with smith’s tools; the printed Intelligence-based check is +7. Crafting still needs the ordinary time, materials and appropriate facilities.

- **Massive Tentacled Body** (trait) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L768)*. Its transformed body occupies a 20-ft. square, walks 10 ft. and has 15-ft. tentacle reach. Its natural defenses grant no armor training, equipment Block or ordinary elf ancestry pool.

- **Necrotic Blood** (reaction) — *[Pale Elf Bloodfeeder](../data/monsters/humanoid-horrors.yaml#L396)*. After an unblocked melee strike damages it, deals 2d10 necrotic damage to the attacker within 5 ft. This automatic damage cannot be Blocked. Neither reflected, retaliatory nor self-inflicted damage can trigger it, and its own damage cannot trigger reflection or retaliation.

- **Pack Tactics** (trait) — *[Pale Elf Bloodfeeder](../data/monsters/humanoid-horrors.yaml#L360)*. Has advantage on an attack while a non-Incapacitated ally is within 5 ft. of the target.

- **Patient Guard** (bonus action) — *[Half-Elf Vigilant Monk](../data/monsters/half-elves.yaml#L64)*. Spends 1 discipline point to impose disadvantage on attacks against it until the start of its next turn. It shares a 3-point, long-rest discipline pool with Stunning Palm.

- **Pressure Vent** (action) — *[Bronze Elf Artisan](../data/monsters/constructs.yaml#L1229)*. Recharge 5–6. Releases hot vapor in a 10-ft. cone: DC 13 Dexterity save against 2d6 fire damage, halved on success; cannot be Blocked. Requires a boiler filled with mundane water since its last long rest. One filling is sufficient for the encounter.

- **Scrapwork Construct Body** (trait) — *[Scrapwork Elf](../data/monsters/constructs.yaml#L1271)*. Needs no food, drink, air or sleep. Its scrap shell is an innate defense and provides no equipment Block. Its mechanical resemblance to an elf grants no ancestry powers.

- **Shadow Stealth** (bonus action) — *[Gloamknife Satyr](../data/monsters/fiends.yaml#L747)*. Attempts Hide in dim light or darkness using the normal cover/concealment rules. Darkvision and other senses may still defeat that concealment. It shares the creature’s one bonus action with Swift Short Sword.

- **Stunning Palm** (action) — *[Half-Elf Vigilant Monk](../data/monsters/half-elves.yaml#L41)*. Once per turn, after an unblocked Unarmed Strike, may spend 1 discipline point to force a DC 13 Constitution save. Failure causes Stunned until the end of the monk’s next turn; that duration expires without a recovery save. Its 3-point discipline pool is shared with Patient Guard and returns after a long rest.

- **Thought Bulwark** (reaction) — *[Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L805)*. Three times per day, after failing a mental save it is able to make, add 1d8 to the result, possibly turning failure into success. This cannot create a save against an effect that allows none, or while Paralyzed.

- **Vigilance** (trait) — *[Half-Elf Vigilant Monk](../data/monsters/half-elves.yaml#L38)*. Has advantage on initiative and cannot be surprised while conscious and able to perceive the threat. It grants no extra turn or reaction.

- **Workshop Repair** (action) — *[Bronze Elf Artisan](../data/monsters/constructs.yaml#L1225)*. Once per long rest, spend an uninterrupted minute with smith’s tools, spare metal and oil to restore 2d8 + 3 HP to itself or an adjacent willing construct. Interruption still consumes the use. It cannot restore a destroyed creature, repair a magic item or exceed maximum HP.

## Existing ancestry traits

- **Arcane Intuition** (ancestry trait) — *[Elven Evoker](../data/monsters/elves.yaml#L1905), [Elven Spellblade Master](../data/monsters/elves.yaml#L2331), [Planewalker Elf Envoy](../data/monsters/elves.yaml#L609), [Veiled Star Elf Warden](../data/monsters/elves.yaml#L2044), [Wandsworn Elf Mage](../data/monsters/elves.yaml#L1427)*. Learn a selected cantrip using the creature’s highest mental ability, with only its specifically chosen ancestry and cantrip upgrades. Planewalker Elf Envoy selects prestidigitation; Wandsworn Elf Mage selects arcane dart; Elven Evoker, Veiled Star Elf Warden and Elven Spellblade Master select minor illusion. Their differing upgrade packages are listed under existing spell uses.

- **Attuned Form** (ancestry trait) — *[Alluvium Elf Slinker](../data/monsters/elves.yaml#L467), [Bone Elf Carver](../data/monsters/elves.yaml#L1190), [Swamp Elf Charmwright](../data/monsters/elves.yaml#L3602), [Wyrmscale Elf Skirmisher](../data/monsters/elves.yaml#L1837)*. May wear one additional ring and one additional medallion beyond the normal limits, and gains +1 to checks made to interact with magical items. The bonus is not an attack bonus, and selecting the trait does not supply magic items.

- **Eladrii Descendant** (ancestry trait) — *[Titanblood Elf Hauler](../data/monsters/elves.yaml#L315), [Woodland Elf Owlbound](../data/monsters/elves.yaml#L3266)*. Gain +1 Strength and horns that require a specially fitted helmet. As a free action when making a Strength or Dexterity ability/skill check, spend one rest die to add 1d6. Attacks and saves cannot benefit.

- **Elven Marksmanship** (ancestry trait) — *[Bowsworn Elf Hunter](../data/monsters/elves.yaml#L832), [Desert Elf Rider](../data/monsters/elves.yaml#L2725), [Elven Arcane Archer](../data/monsters/elves.yaml#L2424), [Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2869), [Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3181)*. Add Intelligence modifier once to every ranged attack’s damage, including enchanted arrows and thrown weapons. It grants no accuracy bonus, extra attack, spell or loading exception. Printed bonuses are +1 for Desert Elf Rider and Woodland Elf Thornfletcher, +2 for Bowsworn Elf Hunter and Elven Arcane Archer, and +4 for Elven Severed Blade Dancer.

- **Fae-Blooded** (ancestry trait) — *[Green Elf Speaker](../data/monsters/elves.yaml#L981), [Radiant Elf Healer](../data/monsters/elves.yaml#L1513), [Sea Elf Sentinel](../data/monsters/elves.yaml#L2583), [Wild Elf Hunter](../data/monsters/elves.yaml#L391), [Woodland Elf Nurturer](../data/monsters/elves.yaml#L2988)*. Gain +2 Charisma and use Charisma instead of Intelligence for Nature checks. The printed scores and Nature modifiers already include these benefits; the trait alone does not grant the source creatures’ separate healing or nature powers.

- **Fae Luck** (ancestry trait) — *[Beach Elf Mariner](../data/monsters/elves.yaml#L1589), [Mountain Elf Axeguard](../data/monsters/elves.yaml#L243), [Woodshaper Elf Militia](../data/monsters/elves.yaml#L2272)*. Twice per short or long rest, reroll an ability check or chance die that the creature rolls and use the new result. It cannot reroll an attack roll or saving throw.

- **Heavy Soul** (ancestry trait) — *[Blue Elf Spellcatcher](../data/monsters/elves.yaml#L3517), [Corrupted Elf Avenger](../data/monsters/elves.yaml#L176), [Grave Elf Watcher](../data/monsters/elves.yaml#L909), [Jungle Elf Ruinkeeper](../data/monsters/elves.yaml#L2794), [Mire Elf Netguard](../data/monsters/elves.yaml#L533), [Silver Elf Exorcist](../data/monsters/elves.yaml#L1043), [Star Elf Mindseer](../data/monsters/elves.yaml#L1356)*. Add 1d6 to saves against magical spells or abilities of the necromancy, transmutation, enchantment or illusion schools. This is a numerical save bonus; it is not advantage or resistance.

- **Moon-Blooded** (ancestry trait) — *[Elven Grove Sage](../data/monsters/elves.yaml#L3086), [Moonwolf Elf Scout](../data/monsters/elves.yaml#L1974), [Silt Elf Wayfarer](../data/monsters/elves.yaml#L688), [Snow Elf Scout](../data/monsters/elves.yaml#L757)*. See perfectly in darkness and increase the rest-die maximum by one additional die, already included in the source reserves. This does not grant sight through opaque objects or other separate obscurement.

- **Noble-Line Packages** — *[Bladesworn Elf Duelist](../data/monsters/elves.yaml#L95), [Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1667), [Elven Chamberlain](../data/monsters/elves.yaml#L2503), [Winged Elf Skirmisher](../data/monsters/elves.yaml#L2118)*.
  - **Noble-line** — *[Bladesworn Elf Duelist](../data/monsters/elves.yaml#L95)*. This selected ancestry trait grants proficiency with light blades and daggers & knives, an extra Dwarvish language, and training with calligrapher’s tools, a chess set and flute. It adds +1 Persuasion, already included in the duelist’s +5, and teaches minor illusion using Charisma, DC 12; the carried court practice kit supplies those trained tools.
  - **Noble-Line (Ancestorcaller)** — *[Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1667)*. Gain proficiency with light blades, simple polearms, calligrapher’s tools, a chess set, and the harp; speak extra Celestial and gain +1 Persuasion, included in the profile. This selected Noble-line package also teaches Charisma-based arcane inscription with no further cantrip upgrades selected.
  - **Noble-Line (Winged Skirmisher)** — *[Winged Elf Skirmisher](../data/monsters/elves.yaml#L2118)*. Gain proficiency with simple polearms, simple bows, woodcarver’s tools, a chess set, and the flute; speak extra Sylvan and gain +1 Persuasion, already included. This selected Noble-line package also teaches Charisma-based minor illusion at DC 12, equivalent cantrip level 1, with no optional upgrades.
  - **Noble-line household training** — *[Elven Chamberlain](../data/monsters/elves.yaml#L2503)*. Grants heavy-blade and simple-polearm proficiency, Gnomish, proficiency with calligrapher’s tools, chess and lute, and +1 Persuasion already reflected in the profile. Also grants minor illusion using Charisma, DC 11, at equivalent cantrip level 1 with no optional upgrades; its actual casting options are described separately.

- **Outcast House Descendant** (ancestry trait) — *[Omen Elf Hexer](../data/monsters/elves.yaml#L1273)*. Training grants Insight, Religion, the daggers & knives weapon group, and a diviner’s card set. This selected ancestry also teaches Hex of distraction, cast with Wisdom at DC 13. Its sole upgrade is Double range, extending the hex from 15 to 30 ft.; cards grant no guaranteed prediction or extra hex.

- **Shadow-Lineage** (ancestry trait) — *[Shadow-Line Elf Infiltrator](../data/monsters/elves.yaml#L1118)*. The infiltrator is proficient with all Agile weapons and can use Dexterity instead of Charisma or Intelligence as its casting modifier for cantrips, spells, scrolls and wands. It has darkvision 160 ft., repeated in its senses. This selected ancestry trait supplies no spells, scrolls or wands.

- **Sun-Blooded** (ancestry trait) — *[Bright Elf Lightbearer](../data/monsters/elves.yaml#L2203), [Ember Elf Warden](../data/monsters/elves.yaml#L2645), [Sun Elf Loremaster](../data/monsters/elves.yaml#L3426), [Sun Elf Outrider](../data/monsters/elves.yaml#L3361)*. Gain +4 maximum HP and +1 to spell save DCs and every attack Block DC. Increase each healing effect given or received by 1, capped by missing HP. Printed healing already includes the given-healing increase; self-healing may also apply the separate received-healing increase once.

- **Talented** (ancestry trait) — *[Half-Elf Vigilant Monk](../data/monsters/half-elves.yaml#L29)*. Has one d3, one d4 and one d6 talent die. As a free action, spends one to add its roll to a roll the monk makes, at most one talent die per roll. All return after a short or long rest. Talent dice are distinct from rest dice.

## Existing spell uses and selected upgrades

- **Arcane Dart (Upgraded Arcane Intuition)** (existing spell use) — *[Wandsworn Elf Mage](../data/monsters/elves.yaml#L1427)*. Intelligence-based ancestry cantrip with More damage, Bonus action dart, and Longer range selected. Spend an action with verbal/somatic components and a service-wand focus with no item charges to conjure one spark lasting three rounds; another replaces it. Launch as action or bonus action: +6 ranged spell attack, 80/160 ft., Block DC 14, 2d10 + 4 force unblocked. Launch consumes the spark; long range gives disadvantage, critical Block failure makes the attack critical. Swift Dagger competes for the same bonus action.

- **Arcane Inscription** (existing spell use) — *[Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1681)*. Use an action with somatic components and ink or chalk to touch an object and inscribe a rune up to one square foot containing up to 25 symbols. It persists until replaced, visible only to the caster and creatures using arcane or true sight; magical detection can find it. One rune at a time; Charisma casting, no upgrades.

- **Devitalize** (existing spell use) — *[Elven Hexblade Initiate](../data/monsters/elves.yaml#L42)*. Cast the existing Devitalize cantrip with verbal and somatic components at 30 ft., affecting up to a 10-ft. sphere for 1d4 + 1 cold damage. A DC 14 Constitution save halves damage on success; failure also causes Weakened for one turn. No optional upgrades apply, and this saving-throw effect cannot be Blocked.

- **Hex of Distraction (Double Range)** (existing spell use) — *[Omen Elf Hexer](../data/monsters/elves.yaml#L1314)*. As a bonus action, one creature within 30 ft. makes a DC 13 Wisdom save; failure imposes a 1d3 penalty on attacks and skill checks for one hour. Only one creature can be hexed; a new successful hex replaces the old, without stacking. After every attempt, recover only when a start-of-turn 1d3 roll exceeds 2; outside combat roll each six seconds. Cannot be Blocked.

- **Minor Illusion** — *[Bladesworn Elf Duelist](../data/monsters/elves.yaml#L113), [Elven Chamberlain](../data/monsters/elves.yaml#L2511), [Elven Evoker](../data/monsters/elves.yaml#L1905), [Elven Spellblade Master](../data/monsters/elves.yaml#L2331), [Veiled Star Elf Warden](../data/monsters/elves.yaml#L2044), [Winged Elf Skirmisher](../data/monsters/elves.yaml#L2127)*.
  - **Existing spell use** — *[Bladesworn Elf Duelist](../data/monsters/elves.yaml#L113)*. Using an action and a somatic component, the duelist creates within 30 ft. either a stationary image in a 5-ft. cube with no sound or smell and at most dim light, a sound from near silence to a scream, or light from a Small or smaller object reaching 15 ft. with chosen color, brightness and pattern. It concentrates up to 10 minutes and may use an action to maintain it. Examining an image allows a DC 12 Intelligence save; no upgrades apply.
  - **Minor Illusion (Moving Image)** — *[Elven Evoker](../data/monsters/elves.yaml#L1905), [Veiled Star Elf Warden](../data/monsters/elves.yaml#L2044)*. Intelligence-based, action/somatic cantrip at DC 15 and 60-ft. range; concentrate up to ten minutes on one effect: a 5-ft.-cube image with at most dim light and no smell, sound from whisper to scream, or light on a Small or smaller object to 30 ft. The image may move 30 ft. per turn with quiet sounds; examination permits an Intelligence save. Selected: ancestry DC +2 and Moving image with sound. No damage, conditions, physical cover, or Block; lost concentration or replacement ends it.
  - **Minor Illusion (Unupgraded)** — *[Winged Elf Skirmisher](../data/monsters/elves.yaml#L2127)*. As an action with somatic components, cast using Charisma at DC 12, range 30 ft., concentration up to ten minutes. Maintain one effect: a stationary 5-ft.-cube image with at most dim light and no smell, sound from whisper to scream, or light on a Small or smaller object to 15 ft. Examination allows an Intelligence save to recognize the illusion. No damage, conditions, physical cover, or Block; lost concentration or replacement ends it.
  - **Minor Illusion (Spellblade Upgrades)** — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2331)*. Intelligence-based action/somatic cantrip, DC 20 with selected ancestry DC +3, range 90 ft., concentration up to ten minutes. Maintain one 5-ft.-cube image, whisper-to-scream sound, or light on a Small or smaller object to 45 ft. The image has at most dim light/no smell and may move 30 ft. per turn with quiet sounds; examination permits an Intelligence save. Alternatively deal automatic 1d4 nonlethal sonic to one hearing creature, without Block. No physical cover or conditions; replacement or lost concentration ends the effect.
  - **Existing spell use** — *[Elven Chamberlain](../data/monsters/elves.yaml#L2511)*. Action, somatic, Charisma DC 11; range 30 ft., concentration up to 10 minutes. Maintain one stationary image up to a 5-ft. cube with at most dim light and no smell, one sound from whisper to scream, or chosen light on a Small or smaller object illuminating up to 15 ft. Examining an image permits an Intelligence save. No damage, conditions, physical cover or Block; concentration loss or replacement ends it.

- **Prestidigitation** (existing spell use) — *[Planewalker Elf Envoy](../data/monsters/elves.yaml#L628)*. With verbal/somatic components, use an action or bonus action within 10 ft. to manifest a worthless hand-sized object; light/snuff a small flame; clean/soil 1 cubic foot; make pen, ink and scroll write; create a harmless instantaneous sensation; make a hand-sized nonmagical trinket/illusion until its next turn ends; alter clothing’s appearance without changing its material; organize light objects in a 5-ft. cube; or lightly levitate a small object. Up to five lasting effects persist; dismiss one as an action. No damage, conditions, creature lifting or useful wealth.

- **Subjugate** (existing spell use) — *[Elven Hexblade Initiate](../data/monsters/elves.yaml#L39)*. The initiate has one innate use per day of the current Subjugate spell, using Charisma, DC 14 and casting bonus +4. It requires the current healing-potion material and an eligible dying or recently dead creature. Preserve the spell’s casting time, components, duration, concentration and HP/Fatigue costs; the use replaces slot expenditure and includes no optional upgrades or healthy-target domination.

- **Tiefling Ancestry and Eldritch Blast** (existing spell use) — *[Horned Elf Pact Envoy](../data/monsters/elves.yaml#L1758)*. Small horns require a specially made helmet. The selected ancestry teaches Charisma-based Eldritch blast with two +1d4 damage upgrades: an action with verbal/somatic components makes one +6 ranged spell attack at 60/120 ft., Block DC 14, dealing 1d8 + 4 plus 2d4 force on an unblocked strike. Long range gives disadvantage. No extra rays, reduced action cost, or range-doubling upgrade is selected.

## Existing weapon class and shared rules

- **Darkvision** (shared rule) — *[Elven Hexblade Initiate](../data/monsters/elves.yaml#L24), [Emberhorn Satyr](../data/monsters/fiends.yaml#L662), [Gloamknife Satyr](../data/monsters/fiends.yaml#L719), [Scrapwork Elf](../data/monsters/constructs.yaml#L1268)*. Elven Hexblade Initiate, Emberhorn Satyr and Gloamknife Satyr have darkvision 60 ft.; Scrapwork Elf has darkvision 90 ft. These individual sight capabilities do not make darkvision a universal elf benefit. Other selected ancestry sight is retained under Moon-Blooded and Shadow-Lineage.

- **Flow and Unarmored Training** (trait) — *[Half-Elf Vigilant Monk](../data/monsters/half-elves.yaml#L33)*. Current monk Flow adds Wisdom to Block checks and grants 2 additional Block at combat start while unarmored. Wisdom is not added to AC. This profile also has authored 40-ft. walking speed through martial conditioning.

- **Intercepting Palm** (reaction) — *[Half-Elf Vigilant Monk](../data/monsters/half-elves.yaml#L68)*. Makes an Unarmed Strike as an ordinary opportunity attack when a visible adjacent creature leaves its reach without Disengaging. Stunning Palm may accompany it only when the once-per-turn limit and discipline points permit. This creates no additional reaction.

- **Kite Shield** (equipment) — *[Bone Elf Carver](../data/monsters/elves.yaml#L1225)*. While wielded, this trained heavy shield supplies +2 AC, Block 1, Bolster 1, Brace 2, and Bash 1d8. Its printed benefits cease when set aside, including for two-handed attacks. These are the shield’s equipment properties, separate from the carver’s natural armor.

- **Longbow: Overdraw and Reload I** (weapon) — *[Bowsworn Elf Hunter](../data/monsters/elves.yaml#L863), [Snow Elf Scout](../data/monsters/elves.yaml#L786)*. This two-handed Longbow has range 180/340 ft., a 1d10 piercing weapon die and Overdraw: accuracy uses Dexterity, but damage uses Strength. Reload I costs one regular, bonus or move action between shots. Ammunition is finite: the Snow scout carries 20 arrows, the Bowsworn hunter 30; recovered arrows follow normal recovery rules.

- **Short Bow: Reload and Expanded Critical Range** (weapon) — *[Winged Elf Skirmisher](../data/monsters/elves.yaml#L2137)*. The trained, two-handed Short bow deals 1d4 piercing before modifiers at 60/180 ft., with disadvantage at long range, and scores critical hits on natural 19–20. After each shot, Reload I costs a separate action, bonus action, or move action before firing again. Attacks inside Multiattack do not pay reload costs. Two-handed use prevents shield benefits.

- **Smith’s Hammer — Unwieldy** (weapon) — *[Bronze Elf Artisan](../data/monsters/constructs.yaml#L1222)*. Uses a smith’s hammer as a weapon; a natural 2 is also a critical failure because it is Unwieldy. This is an existing tool/weapon property, rather than a new elven power.

- **Swift Weapon Attacks** — *[Alluvium Elf Slinker](../data/monsters/elves.yaml#L489), [Beach Elf Mariner](../data/monsters/elves.yaml#L1625), [Bladesworn Elf Duelist](../data/monsters/elves.yaml#L128), [Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1705), [Bone Elf Carver](../data/monsters/elves.yaml#L1230), [Bowsworn Elf Hunter](../data/monsters/elves.yaml#L866), [Elven Hexblade Initiate](../data/monsters/elves.yaml#L50), [Elven Spellblade Master](../data/monsters/elves.yaml#L2374), [Gloamknife Satyr](../data/monsters/fiends.yaml#L750), [Horned Elf Pact Envoy](../data/monsters/elves.yaml#L1794), [Moonwolf Elf Scout](../data/monsters/elves.yaml#L2006), [Omen Elf Hexer](../data/monsters/elves.yaml#L1306), [Planewalker Elf Envoy](../data/monsters/elves.yaml#L644), [Shadow-Line Elf Infiltrator](../data/monsters/elves.yaml#L1144), [Snow Elf Scout](../data/monsters/elves.yaml#L789), [Star Elf Mindseer](../data/monsters/elves.yaml#L1390), [Wandsworn Elf Mage](../data/monsters/elves.yaml#L1466)*.
  - **Swift Weapons** — *[Alluvium Elf Slinker](../data/monsters/elves.yaml#L489), [Bladesworn Elf Duelist](../data/monsters/elves.yaml#L128), [Bowsworn Elf Hunter](../data/monsters/elves.yaml#L866), [Elven Hexblade Initiate](../data/monsters/elves.yaml#L50), [Planewalker Elf Envoy](../data/monsters/elves.yaml#L644), [Shadow-Line Elf Infiltrator](../data/monsters/elves.yaml#L1144), [Snow Elf Scout](../data/monsters/elves.yaml#L789)*. Swift permits one Rapier or Dagger attack as a bonus action. The Rapier is Agile, with 1d6 piercing; the Dagger is Agile and Light, with 1d4 piercing and Throw 20/40. Only one bonus action is available per turn, so Swift competes with repositioning, escape, Elemental Edge, bonus-action prestidigitation and bonus-action Reload I as applicable to the source elf.
  - **Swift Dagger** — *[Beach Elf Mariner](../data/monsters/elves.yaml#L1625), [Bone Elf Carver](../data/monsters/elves.yaml#L1230), [Horned Elf Pact Envoy](../data/monsters/elves.yaml#L1794), [Omen Elf Hexer](../data/monsters/elves.yaml#L1306), [Star Elf Mindseer](../data/monsters/elves.yaml#L1390), [Wandsworn Elf Mage](../data/monsters/elves.yaml#L1466)*. The carried Dagger’s Swift property permits one Dagger attack as a bonus action, sharing the normal single bonus action with every other option. The weapon is also Agile and Light, deals 1d4 piercing before the wielder’s modifier, and can be thrown at 20/40 ft.
  - **Swift Rapier** — *[Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1705)*. The carried Rapier’s Swift property permits one Rapier attack as a bonus action, sharing the normal single bonus action with options such as Spirit Weapon. It is an Agile weapon dealing 1d6 piercing before the wielder’s modifier. The weapon itself supplies no extra spectral attacks.
  - **Two-Handed Swift Short Sword** — *[Elven Spellblade Master](../data/monsters/elves.yaml#L2374), [Moonwolf Elf Scout](../data/monsters/elves.yaml#L2006)*. The current Short sword is balanced, light, and versatile: 1d6 piercing or 1d8 in two hands before modifiers. Its Swift property grants one bonus-action attack only while wielded with two hands, sharing the single bonus action with all other options. For the Spellblade Master, that two-handed attack ends Blade Song.
  - **Swift Short Sword** — *[Gloamknife Satyr](../data/monsters/fiends.yaml#L750)*. While wielding its Short sword in two hands, makes one additional physical Gloam Blade attack. This uses the existing Swift weapon property and competes with Shadow Stealth for its bonus action.

- **Woodland climbing movement** (shared rule) — *[Sun Elf Loremaster](../data/monsters/elves.yaml#L3409), [Sun Elf Outrider](../data/monsters/elves.yaml#L3344), [Woodland Elf Nurturer](../data/monsters/elves.yaml#L2971), [Woodland Elf Owlbound](../data/monsters/elves.yaml#L3249), [Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3164)*. The nurturer, thornfletcher, owlbound, sun outrider and loremaster each have a 30-ft. climb speed alongside their 35-ft. walking speed. This is their personal movement option. It does not provide flight or a mount, and it does not by itself bypass solid obstacles or grant additional movement actions.

## Source profiles

- [Aether-Warped Elf Elder](../data/monsters/aberrations.yaml#L736) — related profile: aberration (transformed elf).
- [Alluvium Elf Slinker](../data/monsters/elves.yaml#L434) — elf-family profile.
- [Beach Elf Mariner](../data/monsters/elves.yaml#L1556) — elf-family profile.
- [Bladesworn Elf Duelist](../data/monsters/elves.yaml#L62) — elf-family profile.
- [Blood Elf Ancestorcaller](../data/monsters/elves.yaml#L1634) — elf-family profile.
- [Blue Elf Spellcatcher](../data/monsters/elves.yaml#L3487) — elf-family profile.
- [Bone Elf Carver](../data/monsters/elves.yaml#L1157) — elf-family profile.
- [Bowsworn Elf Hunter](../data/monsters/elves.yaml#L799) — elf-family profile.
- [Bright Elf Lightbearer](../data/monsters/elves.yaml#L2173) — elf-family profile.
- [Bronze Elf Artisan](../data/monsters/constructs.yaml#L1182) — related profile: construct.
- [Corrupted Elf Avenger](../data/monsters/elves.yaml#L143) — elf-family profile.
- [Desert Elf Rider](../data/monsters/elves.yaml#L2695) — elf-family profile.
- [Elven Arcane Archer](../data/monsters/elves.yaml#L2394) — elf-family profile.
- [Elven Chamberlain](../data/monsters/elves.yaml#L2473) — elf-family profile.
- [Elven Evoker](../data/monsters/elves.yaml#L1875) — elf-family profile.
- [Elven Grove Sage](../data/monsters/elves.yaml#L3055) — elf-family profile.
- [Elven Hexblade Initiate](../data/monsters/elves.yaml#L3) — elf-family profile.
- [Elven Severed Blade Dancer](../data/monsters/elves.yaml#L2839) — elf-family profile.
- [Elven Spellblade Master](../data/monsters/elves.yaml#L2301) — elf-family profile.
- [Ember Elf Warden](../data/monsters/elves.yaml#L2615) — elf-family profile.
- [Emberhorn Satyr](../data/monsters/fiends.yaml#L637) — related profile: fiend.
- [Gloamknife Satyr](../data/monsters/fiends.yaml#L694) — related profile: fiend.
- [Grave Elf Watcher](../data/monsters/elves.yaml#L876) — elf-family profile.
- [Green Elf Speaker](../data/monsters/elves.yaml#L948) — elf-family profile.
- [Half-Elf Vigilant Monk](../data/monsters/half-elves.yaml#L3) — related profile: humanoid (half-elf).
- [Horned Elf Pact Envoy](../data/monsters/elves.yaml#L1725) — elf-family profile.
- [Jungle Elf Ruinkeeper](../data/monsters/elves.yaml#L2764) — elf-family profile.
- [Mire Elf Netguard](../data/monsters/elves.yaml#L501) — elf-family profile.
- [Moonwolf Elf Scout](../data/monsters/elves.yaml#L1943) — elf-family profile.
- [Mountain Elf Axeguard](../data/monsters/elves.yaml#L210) — elf-family profile.
- [Omen Elf Hexer](../data/monsters/elves.yaml#L1240) — elf-family profile.
- [Pale Elf Bloodfeeder](../data/monsters/humanoid-horrors.yaml#L329) — related profile: humanoid monstrosity.
- [Planewalker Elf Envoy](../data/monsters/elves.yaml#L576) — elf-family profile.
- [Radiant Elf Healer](../data/monsters/elves.yaml#L1480) — elf-family profile.
- [Scrapwork Elf](../data/monsters/constructs.yaml#L1245) — related profile: construct.
- [Sea Elf Sentinel](../data/monsters/elves.yaml#L2553) — elf-family profile.
- [Shadow-Line Elf Infiltrator](../data/monsters/elves.yaml#L1085) — elf-family profile.
- [Silt Elf Wayfarer](../data/monsters/elves.yaml#L655) — elf-family profile.
- [Silver Elf Exorcist](../data/monsters/elves.yaml#L1010) — elf-family profile.
- [Snow Elf Scout](../data/monsters/elves.yaml#L724) — elf-family profile.
- [Star Elf Mindseer](../data/monsters/elves.yaml#L1323) — elf-family profile.
- [Sun Elf Loremaster](../data/monsters/elves.yaml#L3396) — elf-family profile.
- [Sun Elf Outrider](../data/monsters/elves.yaml#L3331) — elf-family profile.
- [Swamp Elf Charmwright](../data/monsters/elves.yaml#L3572) — elf-family profile.
- [Titanblood Elf Hauler](../data/monsters/elves.yaml#L282) — elf-family profile.
- [Veiled Star Elf Warden](../data/monsters/elves.yaml#L2014) — elf-family profile.
- [Wandsworn Elf Mage](../data/monsters/elves.yaml#L1394) — elf-family profile.
- [Wild Elf Hunter](../data/monsters/elves.yaml#L358) — elf-family profile.
- [Winged Elf Skirmisher](../data/monsters/elves.yaml#L2088) — elf-family profile.
- [Woodland Elf Nurturer](../data/monsters/elves.yaml#L2958) — elf-family profile.
- [Woodland Elf Owlbound](../data/monsters/elves.yaml#L3236) — elf-family profile.
- [Woodland Elf Thornfletcher](../data/monsters/elves.yaml#L3151) — elf-family profile.
- [Woodshaper Elf Militia](../data/monsters/elves.yaml#L2242) — elf-family profile.
- [Wyrmscale Elf Skirmisher](../data/monsters/elves.yaml#L1804) — elf-family profile.
