# Many Dudes: dwarf builder

Open **Monster manual → Many Dudes — Dwarf builder** to make an ordinary dwarf NPC from a training tier, job, equipment, two ancestry choices, and a small set of optional features. The adjacent statblock is a live draft. Tier changes keep legal selections and explain replacements when a selection becomes unavailable.

The editable definition is [data/creature-builders/dwarves.yaml](../data/creature-builders/dwarves.yaml). Its named tiers, jobs, limits, numeric NPC baselines, catalog references, and example recipes belong together in that file. These prototype choices are authoring defaults for testing; they do not amend the ancestry rules.

## Rules and examples

The current rules govern the result: [Dwarf ancestry](../data/races.yml), [weapons](../data/weapons.yaml), [armor and shields](../data/draft-reference/armor-and-shields.yaml), [combat](../data/draft-reference/combat.yaml), and the current spell catalog. The builder uses those names and equipment values. It does not import the 2014 dwarf's automatic darkvision or poison resistance: the ancestry grants the selected traits, including their armor and rest-die conditions. Each tier declares an effective NPC level and rest-dice assumption for traits that need them.

Choose **Recruit**, **Trained**, or **Veteran**, then **Tunnel guard**, **Bolt keeper**, or **Rune worker**. These jobs supply explicit training for the allowed loadout. Six current ancestry choices are supported; Dwarven Drunkard, Dwarven craftsmanship, and Dwarven weapon training need additional choices and remain outside this prototype.

Start from **Dwarf Siegebreaker build**, **Dwarf tunnel recruit**, **Dwarf crossbow sentry**, **Dwarf novice rune worker**, or **Dwarf veteran rune medic**. These job examples contain recipes rather than duplicate source statblocks. Applying one starts a draft. The Siegebreaker recipe uses the regular controls: Veteran, Battle axe, Metal breastplate, Round shield, Iron Stance, and boosts to Strength, Constitution and Dexterity. It reaches STR 20 and remains fully editable. Its HP and other statistics follow the selected builder tier; it is a buildable variant, not a copy of the imported statblock.

**Ability boosts** give Recruit one slot, Trained two, and Veteran four. Each adds +2 to one ability score after ancestry and training, up to 20. Slots can remain unspent or stack on one score up to that cap. Changes update HP, AC, Block, skills, attacks, spell DCs and the CR comparison through their normal ability modifiers. Lowering a tier removes excess slots; scores cannot exceed the cap through boosts. Older recipes open with their boosts unspent.

**Iron Stance** is a Trained/Veteran signature, separate from dwarf ancestry. It reuses the current trait on **Dwarf Axe Siegebreaker**: while conscious on solid ground, advantage against being pushed, pulled or knocked Prone; it does not stop teleportation. The original creature remains available as a reference. The estimate flags this situational defense for judgment rather than assigning an invented HP bonus.

## Save, export, and reopen

Changing a control updates the draft, its calculations, and its provisional CR estimate. It does not save a creature. Use **Save creature** to create a personal monster, or **Update saved creature** when editing one already saved. Personal monsters use the existing browser monster store and appear in the manual. Save separate creatures for variants you want to keep.

The saved monster contains ordinary resolved statistics plus a small `builder_recipe` used to reopen its builder choices. Draft storage is separate from saved monsters. Reopening the builder does not silently overwrite the saved statblock; save or update explicitly after changes. Browser storage belongs to that browser and site address, so keep an exported file for a portable copy.

If the regular statblock editor changed a saved dwarf, the builder protects that edited sheet and offers a separate draft to rename and save as a new creature. Saving from a stale browser tab is also rejected until you reload, preserving the other tab's changes. Your draft can still be exported.

Creature YAML export is the explicit handoff to the separately versioned tabletop prototype. Follow the [monster export workflow](monsters.md) when saving an owning family file: an export must retain its untouched peers. The tabletop checkout is a separate application; this builder provides no live synchronization with it.

## Reading the estimate

The CR display reports offense, defense, a comparison range, confidence, and its assumptions. It evaluates one legal three-round routine, finite Block, and bounded recovery; it does not add mutually exclusive attack routines together. Rest dice, reloads, spell uses, and action costs matter to that routine.

These are provisional comparison bands for low-tier NPCs, not an official 5e CR calculator or a guarantee of encounter difficulty. Control, support, area damage, and weapon effects that have no declared numeric model require judgment and are flagged for review. Unknown mechanics remain visible rules rather than numbers inferred from prose. Playtest the creature and consider the party, terrain, and allies before using the estimate to plan a fight.

## Research and adaptation

External material informs roles and bounded abilities. The current catalog remains the mechanical authority; no named source NPC is copied into the builder.

| Source | What it contributed |
| --- | --- |
| [Wizards, 2014 Basic Rules: NPCs](https://www.dndbeyond.com/sources/dnd/basic-rules-2014/monsters#NonplayerCharacters) | Generic guard, scout, veteran, priest, and mage jobs can represent nonhuman NPCs. This supports a role-first builder. Its ancestry and equipment math do not govern the builder. |
| [Kobold Press monster index](https://koboldpress.com/tools/kobold-press-monsters/) | Published pike guards, captains, brewers, and ringmages demonstrate dwarf variety through occupations. The index establishes provenance and role/CR labels, not a balance guarantee. |
| [Kobold Press: Beer Domain](https://koboldpress.com/welcome-to-midgard-beer-domain/) | Finite support draughts and a condition rally were considered as bounded support examples. The prototype uses current catalog spells and its explicitly described Work-gang rally instead of copying a domain. |
| [sireacquired: The Enduring Guardian](https://homebrewery.naturalcrit.com/share/Ubls2ofxZJqz) | Defensive duty and a protected location can define a dwarf encounter. Its CR 14 defenses and repeated control are not ordinary dwarf defaults. |
| [Dwarven Defender homebrew](https://marquesarthur.github.io/cronicas-rpg/fighter/defender) | A limited defensive stance and expended equipment runes suggest one clear defensive choice. This player subclass is inspiration, not a ready NPC block. |
| [Giffyglyph's Monster Maker](https://giffyglyph.com/monstermaker/app) and [Forge of Foes](https://slyflourish.com/build_a_quick_monster_with_forge_of_foes.html) | Tier/role separation and a small number of signature powers inform the prototype's structure. Their benchmarks do not replace playtesting with the current rules. |

Saved encounter groups and encounter difficulty are future work. The prototype builds and saves individual creatures; it does not introduce another encounter database.
