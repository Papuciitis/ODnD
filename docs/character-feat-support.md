# Character feat and progression support

The full tabletop rules remain authoritative. All current feats live in one alphabetical `data/feats.yaml`, with bonuses, choices and repeat rules directly beside their descriptions; see [feat authoring](feat-yaml.md). Classes and ancestries keep their own local declarations.

Straightforward bonuses and ordinary known-list choices can use the sheet's existing calculations. More upgrades, Deep past, New tricks and Meta-break targets use optional player records. Players apply their printed restrictions and resolve the selected benefit during play, or record it outside the client. A simple accompanying ability bonus still applies automatically.

Ordinary fixed grants such as Extra fighting skills and class milestone picks still extend their specified lists. Occult gnosis and Madness magick use normal source choices. Fresh feat creation uses the compiled current definitions; it has no separate old-sheet benefit backend.

Power source supplies its printed +2 maximum rest dice; Small infiltrator adds its printed +3 Stealth alongside Dexterity +1; Child of Og adds +2 Intimidation and Block checks. Wildspeech applies its proficiency/expertise/Wisdom tier using training acquired before that feat, so it cannot promote its own tier. The documented remnant/Relic prerequisite question remains for the author; these bonuses do not create an ancestry alias.

During pre-version-1 development, old saved references and choice layouts are not compatibility requirements. This table describes available controls, not a promise that every active power, duration, conditional benefit or interpretation is simulated.

## Feat audit

| Feat | Initial follow-up controls |
| --- | --- |
| Bolt-stacking | Maintained personal crossbow; Crossbow benefit |
| Deeper focus | No permanent follow-up choice |
| Doctor | No permanent follow-up choice |
| Enhanced spell recovery | No permanent follow-up choice |
| Eviscerate | No permanent follow-up choice |
| Exert + | No permanent follow-up choice |
| Expanded metamagic | Additional metamagic effects (use the base Sorcerer list) |
| Expanded alchemy | Additional alchemical tool or archetype upgrade; Additional alchemical method |
| Extra battle dice | No permanent follow-up choice |
| Extra combat art | Ability score +1 |
| Extra fighting skills | Ability score +1 |
| Extra insight | Ability score +1 |
| Extra occult casting | Ability score +1 |
| Extra Ranger training | Ability score +1 |
| Extra talent spell | No permanent follow-up choice |
| Extra tricks of the trade | Ability score +1 |
| Extreme training | Ability score +1; Lose a skill proficiency; Skill to improve to expertise; Tool expertise (optional) |
| Flurry of blows | No permanent follow-up choice |
| Fool's luck | No permanent follow-up choice |
| Great warrior | Affected ability or spell; confirm its damage and rest cost or limited uses |
| Greater summoning | No permanent follow-up choice |
| Hermeticism | No permanent follow-up choice |
| Hex casting | Hex grant |
| Honed Strength | No permanent follow-up choice |
| Ice magic | No permanent follow-up choice |
| Inspirational | No permanent follow-up choice |
| Invoke dark powers | Granted cantrip |
| Lunge | Ability score +1 |
| Meta-break: Longer | Ability score +1; optional affected source/duration record |
| Meta-break: More uses | Ability score +1; optional affected source/use record |
| Meta-break: Greater chance | Ability score +1; optional affected source record; Chance improvement |
| More oath spells known | Table ruling: number of extra spells |
| More occult spells known | Table ruling: number of extra spells; Casting ability |
| More mystic spells known | Table ruling: number of extra spells; Casting ability |
| Oathbound | Ability score +1; Cleric oath (blessing only) |
| Oaths of might | No permanent follow-up choice |
| Occult gnosis | Choose two benefits |
| Occultist knowledge | Additional benefit |
| Offering | No permanent follow-up choice |
| Offensive magic | Ability score +1; Spell or cantrip; Improve; confirm the selected spell's attack, save or both |
| Quick throw | No permanent follow-up choice |
| Scavenger | No permanent follow-up choice |
| Second wind + | Ability score +1 |
| Seize the day | Ability score +1 |
| Slap sense into people | No permanent follow-up choice |
| Stable magic | Spell or cantrip; confirm its duration/concentration condition |
| Templar's might | No permanent follow-up choice |
| Trigger happy | No permanent follow-up choice |
| Toxomancy | Spell or cantrip |
| Violent magic | Spell or cantrip; confirm it deals damage; Remove component |
| Wand training | Ability score +1 |
| Weapon technique | Named maneuvers |
| Witching hour | No permanent follow-up choice |
| Arcane ritual circle | No permanent follow-up choice |
| Armor proficiency | No permanent follow-up choice |
| Blood-memories | No permanent follow-up choice |
| Bowmanship | No permanent follow-up choice |
| Child of Og | No permanent follow-up choice |
| Combat experience | No permanent follow-up choice |
| Craftsmanship | No permanent follow-up choice |
| Critical healing | No permanent follow-up choice |
| Dark enlightenment | No permanent follow-up choice |
| Deadeye shot | No permanent follow-up choice |
| Dragons breath mastery | No permanent follow-up choice |
| Dwarven artifice | No permanent follow-up choice |
| Dwarven veteran | Weapon group |
| Improved sneak attack | No permanent follow-up choice |
| Dual wielding | Choose an upgrade; Ability score +1 |
| Elven power | Ability score +1 |
| Expertise | Skill to improve to expertise; Tool expertise (optional) |
| Extra cantrip upgrade | Ability score +1; Cantrip to upgrade |
| Extreme critical | No permanent follow-up choice |
| Fae luck | No permanent follow-up choice |
| Firbolg spiritsong | Spiritsong grant; Casting skill |
| Flight feathers | No permanent follow-up choice |
| Infernal magic | Occult spell, level 1; Occult spell, level 2; Occult spell, level 3; extra upgrade belongs to Tiefling |
| Forbidden magic | Occult spell |
| Great determination | Ability score +1 |
| Grit | No permanent follow-up choice |
| Grudgebearer | Current grudge (optional) |
| Guts of steel | No permanent follow-up choice |
| Hand to hand combat | Ability score +1 |
| Rite magic | Choose an upgrade |
| Herbology | Choose an upgrade |
| Rune circle | No permanent follow-up choice |
| Necromantic circle | No permanent follow-up choice |
| Hardened scales | No permanent follow-up choice |
| Heavy wielding | Ability score +1 |
| Innate magic | Ability score +1; Granted cantrip; Cantrip casting ability |
| Improved cleave | No permanent follow-up choice |
| Iron will | No permanent follow-up choice |
| Lifeforce | No permanent follow-up choice |
| Madness magick | Recorded learning sacrifice (optional) |
| Farsight | No permanent follow-up choice |
| Cave explorer | No permanent follow-up choice |
| Mana-refusal | Permanently sacrificed cantrip; Upgrades the cantrip had when sacrificed; Mana-refusal upgrades |
| Mastered maneuver | Named maneuver |
| Moon-blood | No permanent follow-up choice |
| More upgrades | Two optional source/upgrade records |
| Mind palace | No permanent follow-up choice |
| Mixed elemental descendant | Ability score +1; Additional Ginasi lineage; Proficiency type |
| Mutant kobold | Choose an upgrade |
| Overpower | No permanent follow-up choice |
| primordial-soul | No permanent follow-up choice |
| Dirty kick | No permanent follow-up choice |
| Pilgrims cantrip | No permanent follow-up choice |
| High metabolism | Ability score +1 |
| Veil-magic | Cantrip; 1st-level spells; 3rd-level spell |
| Thick skull | No permanent follow-up choice |
| Volition | No permanent follow-up choice |
| Adrenaline rush | No permanent follow-up choice |
| Bloody talons | No permanent follow-up choice |
| Rapid reload | No permanent follow-up choice |
| Resolve | No permanent follow-up choice |
| Retrain | Move +1 from; Move +1 to; Additional +1 to a different score; Proficiency type |
| Shield proficiency | No permanent follow-up choice |
| Elemental sigils | Element |
| Skilled | Ability score +1; Two skill proficiencies |
| Swift | No permanent follow-up choice |
| Symbiosis | Three ability scores; Active adaptation |
| Tough | No permanent follow-up choice |
| Twitch reflexes | No permanent follow-up choice |
| Sprint | No permanent follow-up choice |
| Warcry | No permanent follow-up choice |
| weapon proficiency | Ability score +1; Two weapon groups |
| Wildspeech | No permanent follow-up choice |
| Waeld-soul | 2nd-level mystic or oath spells |
| Tiny frenzy | No permanent follow-up choice |
| Goblin mode | No permanent follow-up choice |
| Zeal | No permanent follow-up choice |
| Shield-brother | No permanent follow-up choice |
| Combat dice | No permanent follow-up choice |
| Rhetoric | No permanent follow-up choice |
| Battle scars | Qualifying battles already recorded |
| Odd bloodtype | No permanent follow-up choice |
| Righteousness | No permanent follow-up choice |
| Weapon prowess | Weapon group |
| Power attack | No permanent follow-up choice |
| Self-modification | No permanent follow-up choice |
| Living metal | No permanent follow-up choice |
| Power source | Choose an upgrade |
| Small infiltrator | No permanent follow-up choice |
| Warpath | Benefit |
| Will to power | No permanent follow-up choice |
| Latent power | Mystic cantrip; Granted spell; Casting method |
| Worldly | Three languages; Two skills for +1 |
| Mastery | No permanent follow-up choice |
| Sworn | Choose an upgrade; 1st-level oath spell; 2nd-level oath spell |
| Grimness | Choose an upgrade |
| Calculated angle | No permanent follow-up choice |
| Brute force | No permanent follow-up choice |
| Arcane insight | Choose an upgrade; Arcane cantrip; 1st-level arcane spell |
| Summoner specialization | No permanent follow-up choice |
| Extra attack | No permanent follow-up choice |
| Shielded mind | No permanent follow-up choice |
| Moment of glory | No permanent follow-up choice |

- Cryptic cyphers uses player records for insights, its occult cantrip and chosen upgrades. Its printed rule teaches the cantrip at three insights and permits one upgrade per three further insights, up to five. The client does not create or level a spell row for this record; the player applies that exceptional progression.


## Occultist Mark & Reward

Both the level-one pair and optional later pairs must be complete before their mechanical effects activate. The resistance reward asks for two types; expertise offers already proficient skills; and the feat reward opens the eligible feat picker with ability-increasing feats excluded. Spell-attack penalties are reflected in casting. The damage reward records its permanent type, with the printed extra 1d4 applied at the table. Subject-to-GM skill marks record the affected checks and their printed penalty is applied manually. The healing mark keeps its source text pending clarification of who receives or performs the reduced healing.


## Multiclass ownership

Features and archetypes use their owning class's level, including recurring upgrade counts, repeat limits, Sorcerer Arcane intuition, rest-dice bonuses and equipment-dependent level improvements. Feat prerequisites use the class levels and training already acquired at that character level. Ancestry and ordinary cantrip milestones use total character level. [Multiclass build details](character-multiclass.md) describe spell sources, reduced training and rest-dice pools.
