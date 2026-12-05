# Many Dudes: dwarf builder prototype

Archetype correction (2026-12-05): shared signature runes are superseded by the Ring mage, Brew priest and Firecracker magic cards, shared slot pools, source powers and role/equipment constraints in docs/many-dudes.md and the 2026-12-05-dwarf-archetype-powers plan.

Correction: the original request required building upon published dwarf/NPC statistics. Invented base arrays and automatic tier score increases below are superseded by the source-specific baselines and adaptation policy in docs/many-dudes.md and the 2026-12-04-dwarf-sourced-baselines plan. Tiers retain option budgets, while jobs supply actual cited starting blocks.

## Intent and authority

Build the user's requested working prototype and push it when verified. The user has delegated the research and implementation choices; the decisions below are prototype defaults, not new ancestry rules approved by V. Keep existing creatures, especially Dwarf Axe Siegebreaker, unchanged. Save personal creations separately.

The interface belongs in the existing compendium, reached from Monster manual → Many Dudes — Dwarf builder. Reuse its parchment statblock, browser monster saves, human-readable family YAML exports, hosted loading and portable/offline build. No new framework or dependencies.

## Approach

An ancestry/occupation/rank builder fits the request better than cloning many full dwarf statblocks. Use three training tiers and melee, ranged and magical jobs; their exact labels and NPC numbers are author choices recorded in editable YAML. Equipment and optional features are constrained by tier and role. Recruits have a deliberately small list, including a novice caster route. Choosing a stronger tier preserves legal selections and visibly replaces selections that become unavailable.

The definition is a normal rules entry in data/creature-builders/dwarves.yaml. Numeric NPC baselines and option limits remain readable mappings and lists. Reference current race, equipment and spell catalog entries by name; do not copy alternate 5e dwarf ancestry or armor calculations over Vara's rules. The two ancestry choices, their conditions, dwarf speed and trained gear govern the resolved sheet. NPC tiers supply an explicit effective level/rest-dice assumption for relevant ancestry traits.

The existing Dwarf Axe Siegebreaker is the first linked premade example, with its original authored stats. Also provide a few named-by-job builder recipes demonstrating the new system. Applying a recipe starts a draft, not a catalog write.

## Live result and persistence

Show controls alongside one live, ordinary creature statblock. Changes update AC, HP, Block pool/check, speed, attacks, DCs, equipment, action costs, limited abilities and CR estimate. Display two ancestry picks, feature limits, a rested/spent-rest-dice assumption, and concise calculation notes. Never silently grant a martial weapon, shield while using a two-handed weapon, unlimited healing, or multiple mutually exclusive attack routines at once.

Save only after explicit Save creature / Update saved creature. Saved results are ordinary browser monster entries through MonsterEditor, containing resolved stats and a small builder_recipe for reopening the draft. Draft storage is separate from saved monsters. Support saving multiple distinct creatures, reopening them, exporting creature YAML, and finding their saved statblocks in the manual. A file export provides the explicit handoff to the separately versioned tabletop prototype. Do not promise live tabletop synchronization or alter the ignored tabletop checkout.

## Approximate CR

Provide a reusable pure estimator for declared numeric combat facts. It considers one legal three-round routine, finite Block/recovery, AC, attack/DC, and warns about control/support/area damage and unmodelled weapon effects. Expose offense and defense estimates, assumptions, a range, and confidence. The bands are openly labelled provisional comparison bands, not an official 5e calculator or a promise of encounter safety. Avoid inferring numeric mechanics from ability prose. Defaults are intended for low-tier dwarves and require Vara playtesting.

Encounter difficulty and saved encounter groups remain future work, as the user suggested. Record that direction; do not build a parallel encounter database now.

## Research basis

- Wizards 2014 Basic Rules, NPCs: ordinary nonhuman NPCs can use generic job blocks. https://www.dndbeyond.com/sources/dnd/basic-rules-2014/monsters#NonplayerCharacters
- Kobold Press monster index: guards, captains, brewers and ringmages show occupation-based dwarf variety. https://koboldpress.com/tools/kobold-press-monsters/
- Kobold Press Beer Domain: inspiration for a finite support draught. https://koboldpress.com/welcome-to-midgard-beer-domain/
- Giffyglyph Monster Maker: tier/role/rank separation. https://giffyglyph.com/monstermaker/app
- Forge of Foes: choose benchmark stats and a small number of signature powers. https://slyflourish.com/build_a_quick_monster_with_forge_of_foes.html
- Vara's data/races.yml, data/weapons.yaml, armor-and-shields.yaml and combat.yaml remain the mechanical authority.

## Verification

Test changing restricted selections, ancestry conditions, equipment calculations, ranged reload routines, casting resources, CR response/limits, source immutability, save/reload/update/export, hostile names as plain text, mobile layout and offline output. Build the site; run the project Python and JavaScript suites. Review the complete change independently before pushing main.
