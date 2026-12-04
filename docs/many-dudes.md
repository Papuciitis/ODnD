# Many Dudes: dwarf builder

Open **Monster manual → Many Dudes — Dwarf builder** to make an ordinary dwarf NPC from a training tier, job, equipment, two ancestry choices, and a small set of optional features. The adjacent statblock is a live draft. Tier changes keep legal selections and explain replacements when a selection becomes unavailable.

The editable definition is [data/creature-builders/dwarves.yaml](../data/creature-builders/dwarves.yaml). Its jobs contain a cited starting statblock for each tier, with printed scores, hit dice, proficiency, skill training and attack count beside the source. Tier customization budgets remain prototype choices; they do not amend the ancestry rules.

## Rules and examples

The current rules govern equipment and selected traits: [Dwarf ancestry](../data/races.yml), [weapons](../data/weapons.yaml), [armor and shields](../data/draft-reference/armor-and-shields.yaml), [combat](../data/draft-reference/combat.yaml), and the current spell catalog. The builder uses those names and equipment values. It does not automatically grant the source dwarf's darkvision or poison resistance; the selected traits provide them with their current conditions.

Generic SRD starting blocks receive the current dwarf +2 CON and the job's named +2 STR/INT allocation. **Already-dwarf starting blocks keep their printed ability totals**: no second ancestry score bonus is added, and unspecified subrace contributions are not reverse-engineered. Boost slots then customize either kind of baseline. There is no automatic +0/+2/+4 tier score increase.

Source proficiency is retained independently of player-level progression. For rest dice and Fortitude, use the source's printed caster level, or its hit-dice count for a martial NPC. This is an explicit trait-scaling adaptation; hit dice are not a published martial NPC level. These decisions are shown under **Starting statblock & adaptations** and **How this sheet was calculated** beside the live sheet.

Choose **Recruit**, **Trained**, or **Veteran**, then **Tunnel guard**, **Bolt keeper**, or **Rune worker**. These jobs supply explicit training for the allowed loadout. Six current ancestry choices are supported; Dwarven Drunkard, Dwarven craftsmanship, and Dwarven weapon training need additional choices and remain outside this prototype.

Start from **Dwarf Siegebreaker build**, **Dwarf tunnel recruit**, **Dwarf crossbow sentry**, **Dwarf novice rune worker**, or **Dwarf veteran rune medic**. These job examples contain recipes rather than duplicate source statblocks. Applying one starts a draft. The Siegebreaker recipe uses the regular controls: Veteran, Battle axe, Metal breastplate, Round shield, Iron Stance, and boosts to Strength, Constitution and Dexterity. It reaches STR 20 and remains fully editable. Its HP and other statistics follow the selected builder tier; it is a buildable variant, not a copy of the imported statblock.

**Ability boosts** give Recruit one slot, Trained two, and Veteran four. This customization budget is a prototype rule, not a published donor statistic. Each adds +2 after the baseline and any applicable ancestry bonuses, up to 20. Slots can remain unspent or stack on one score up to that cap. Changes update HP, AC, Block, skills, attacks, spell DCs and the CR comparison through their normal ability modifiers. Lowering a tier removes excess slots; scores cannot exceed the cap through boosts. Older recipes open with their boosts unspent.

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

The first prototype used invented base arrays. This correction replaces them with the following actual statblocks, checked on 2026-12-04. Scores below are printed totals in STR / DEX / CON / INT / WIS / CHA order, before this builder's adaptations.

| Job / tier | Starting block | Printed scores | Printed HP | Source CR |
| --- | --- | --- | --- | --- |
| Tunnel guard / Recruit | SRD Guard | 13 / 12 / 12 / 10 / 11 / 10 | 11 (2d8+2) | 1/8 |
| Tunnel guard / Trained | Dwarf Pike Guard | 14 / 9 / 16 / 10 / 13 / 9 | 30 (4d8+12) | 1/2 |
| Tunnel guard / Veteran | SRD Veteran | 16 / 13 / 14 / 10 / 11 / 10 | 58 (9d8+18) | 3 |
| Bolt keeper / Recruit | SRD Bandit | 11 / 12 / 12 / 10 / 10 / 10 | 11 (2d8+2) | 1/8 |
| Bolt keeper / Trained | SRD Scout | 11 / 14 / 12 / 11 / 13 / 11 | 16 (3d8+3) | 1/2 |
| Bolt keeper / Veteran | SRD Bandit Captain | 15 / 16 / 14 / 14 / 11 / 14 | 65 (10d8+20) | 2 |
| Rune worker / Recruit | Dwarf rune apprentice | 14 / 8 / 16 / 15 / 13 / 10 | 15 (2d8+6) | 1/2 |
| Rune worker / Trained | Dwarf ring adept | 14 / 8 / 16 / 17 / 13 / 10 | 45 (6d8+18) | 2 |
| Rune worker / Veteran | Dwarf rune warden | 14 / 8 / 16 / 19 / 13 / 10 | 120 (16d8+48) | 6 |

The generic blocks and ancestry-customization guidance are in [SRD 5.1, pp. 396–403](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf#page=396). The SRD's racial, armor and weapon swaps support using occupations for dwarf NPCs. This builder recalculates the result under the current rules rather than retaining source AC, damage or CR.

The [Dwarf Pike Guard reprint](https://www.5esrd.com/database/creature/dwarf-pike-guard) identifies Open Design's *Tome of Beasts 3* as its source; the [publisher's index](https://koboldpress.com/tools/kobold-press-monsters/) independently identifies the creature and CR. Its one pike attack informs the Trained melee baseline. Formation cover and Brace Pike are reviewed ability candidates, not silently granted to every guard.

The three magic baselines come directly from [Kelly Pawlik's Kobold Press article](https://koboldpress.com/rogues-gallery-hjalmar-dakassen/), specifically the Northlands Wizard, Ring Mage and Ring Warden versions of Hjalmar Dåkassen. The output uses generic occupation names and omits the character's identity, story and alignment. Printed caster levels 1/4/9, first-level slot counts 2/4/4 and source proficiency 2/2/3 are retained. The article also has an intermediate Ring Wizard; this prototype selects three stages rather than inventing intermediate numbers.

**These are starting blocks, not complete source conversions.** Selected current weapons and spells replace source routines. The Veteran melee baseline keeps two main-weapon attacks and omits the source's conditional off-hand third attack. The ranged Captain baseline uses its two ranged attacks, subject to current reload costs. Source skill training and proficient saves are recalculated from final scores. The magic route retains only its stated first-level supply and current basic spells; it does not gain the source's higher-level spells, bonded staff or magic ring. Consequently the original CR 6 is not assigned to a built rune warden. Tiers restrict choices and do not imply equal threat across jobs. Source CR is displayed separately from the fresh estimate.

Shield/medic runes use current catalog spells. Work-gang rally, the slot budgets and equipment restrictions remain explicitly authored prototype options. Iron Stance uses the existing Siegebreaker trait. No imported source creature is changed.

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

Saved encounter groups and encounter difficulty are future work. The prototype builds and saves individual creatures; it does not introduce another encounter database.
