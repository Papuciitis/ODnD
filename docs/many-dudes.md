# Many Dudes: dwarf builder

Open **Monster manual → Many Dudes — Dwarf builder** to make an ordinary dwarf NPC from a training tier, archetype, equipment, two ancestry choices, optional signatures, and selected magical effects. The adjacent statblock is a live draft. Tier changes keep legal selections and explain replacements when a selection becomes unavailable.

On a desktop or laptop, the builder uses a wider page with the live sheet pinned on the left while choices scroll on the right. The sheet keeps its name, main statistics, resources and ability controls visible above **Traits / Actions / Spells / Items** tabs; the selected panel scrolls. Long panels use two columns when the sheet has enough width. On smaller screens the controls and sheet flow down the page. Printing includes every panel.

The editable definition is [data/creature-builders/dwarves.yaml](../data/creature-builders/dwarves.yaml). Its archetypes contain a cited starting statblock for each supported tier (or one shared source body), with printed scores, hit dice, proficiency, skill training and attack count beside the source. Tier customization budgets remain prototype choices; they do not amend the ancestry rules.

## Rules and examples

The current rules govern equipment and selected traits: [Dwarf ancestry](../data/races.yml), [weapons](../data/weapons.yaml), [armor and shields](../data/draft-reference/armor-and-shields.yaml), [combat](../data/draft-reference/combat.yaml), and the current spell catalog. The builder uses those names and equipment values. It does not automatically grant the source dwarf's darkvision or poison resistance; the selected traits provide them with their current conditions.

Generic SRD starting blocks receive the current dwarf +2 CON and the archetype's named +2 STR/INT/WIS allocation. **Already-dwarf starting blocks keep their printed ability totals**: no second ancestry score bonus is added, and unspecified subrace contributions are not reverse-engineered. Ability points then customize either kind of baseline. There is no automatic +0/+2/+4 tier score increase.

Source proficiency is retained independently of player-level progression. For rest dice and Fortitude, use the source's printed caster level, or its hit-dice count for a martial NPC. This is an explicit trait-scaling adaptation; hit dice are not a published martial NPC level. These decisions are shown under **Starting statblock & adaptations** and **How this sheet was calculated** beside the live sheet.

Choose **Recruit**, **Trained**, or **Veteran**, then **Tunnel guard**, **Bolt keeper**, **Ring mage**, **Brew priest**, or **Firecracker**. Firecracker begins at Trained and keeps one published body at both supported tiers. Tiers restrict customization; they do not imply equal threat across archetypes. Loadout training covers only the equipped items. Six current ancestry choices are supported; Dwarven Drunkard, Dwarven craftsmanship, and Dwarven weapon training need additional choices and remain outside this prototype.

Examples include the **Dwarf Siegebreaker build**, tunnel recruit, crossbow sentry, pike guard, ring apprentice, ring mage, Brew novice, Brew priest and Firecracker. They are editable recipes. The Siegebreaker uses the ordinary controls: Veteran, Battle axe, Metal breastplate, Round shield, Iron Stance, and score adjustments of +2 STR, +4 CON and +2 DEX. It reaches STR 20. Its HP and other statistics follow the selected builder choices; the imported creature remains a separate reference.

Magical archetypes choose effects individually. Ring mages and Brew priests have 3/5/7 choices by tier; Firecracker has its two source powers. Casters share the baseline's actual spell-slot pools. Selecting Shield, healing and damage spells never creates separate free uses of the same pool. Each spell card grants only its described current effect, without automatic upcasting or every mode of a broad spell. An empty selection stays empty.

- **Ring mage:** cold spikes, force strikes, Flash freeze, Cone of fire, Crushing Field, Fireball, Shield and binding rings. Higher-level options require the appropriate tier and slots. A selected Bonded Staff adds source proficiency damage to one target per cast, including area spells.
- **Brew priest:** current Bless, Cleanse, Heal, Harm, Forgefathers Blessing, Battle prayer, Ritual of healing and Greater heal. Veteran source powers add Divine Brew, Boot and Rally, Intoxicating Burp and optional Divine Strike. The source powers retain their recipient limits and conditions.
- **Firecracker:** a two-shot Fire Blast and a rechargeable, self-inclusive Combustion Wave. Explosive Maul and Fire Hardened are optional signatures. Its own fire resistance reduces only the fire portion of the wave, not thunder.
- **Martial archetypes:** Iron Stance, pike bracing and formation cover, or the scout's keen senses. Pike signatures require a pike. They gain no spell choices or universal shield/healing runes.

**Ability points** give Recruit 2 points, Trained 4, and Veteran 8. This customization budget is a prototype rule, not a published donor statistic. Use the down/up arrows beside each score: each +1 costs one point, and each −1 below its starting value funds +1 elsewhere. The starting value includes any applicable ancestry bonuses. Scores can be adjusted between 8 and 20, and points can remain unspent. The budget is recalculated from the current scores rather than accumulating a separate bank. **Reset scores** restores the starting values. Changes update HP, AC, Block, skills, attacks, spell DCs and the CR comparison through their normal ability modifiers. Lowering a tier trims adjustments that exceed the new budget.

Spell cards and their sheet entries show the catalog's native category with a readable colored label: Arcane is purple, Mystic teal, Oath gold and Occult rose. The header's **Spell slots** checkboxes track spent slots; checked means spent, with remaining/maximum counts for each level. Mixed categories still use one shared source slot pool. Cantrips have category labels but do not add slot pools. **Reset slot tracker** clears the checks. These are manual encounter notes: marking slots does not change maximum resources, resolved statistics or the estimate of a fresh creature. Rest dice show their assumed remaining/maximum count separately.

**Iron Stance** is a Trained/Veteran signature, separate from dwarf ancestry. It reuses the current trait on **Dwarf Axe Siegebreaker**: while conscious on solid ground, advantage against being pushed, pulled or knocked Prone; it does not stop teleportation. The original creature remains available as a reference. The estimate flags this situational defense for judgment rather than assigning an invented HP bonus.

## Save, export, and reopen

Changing a control updates the draft, its calculations, and its provisional CR estimate. It does not save a creature. Use **Save creature** to create a personal monster, or **Update saved creature** when editing one already saved. Personal monsters use the existing browser monster store and appear in the manual. Save separate creatures for variants you want to keep.

The saved monster contains ordinary resolved statistics plus a small `builder_recipe` used to reopen its builder choices, including signed ability adjustments and the slot tracker's checked boxes. Draft storage is separate from saved monsters. Slot checks are remembered in the local draft immediately; saving or updating explicitly stores them with a creature. Loading an example or changing archetype/training tier starts a fresh slot tracker. Reopening the builder does not silently overwrite the saved statblock; save or update explicitly after changes. Browser storage belongs to that browser and site address, so keep an exported file for a portable copy.

If the regular statblock editor changed a saved dwarf, the builder protects that edited sheet and offers a separate draft to rename and save as a new creature. Saving from a stale browser tab is also rejected until you reload, preserving the other tab's changes. Your draft can still be exported.

Creature YAML export is the explicit handoff to the separately versioned tabletop prototype. Follow the [monster export workflow](monsters.md) when saving an owning family file: an export must retain its untouched peers. The tabletop checkout is a separate application; this builder provides no live synchronization with it.

## Reading the estimate

The CR display reports offense, defense, a comparison range, confidence, and its assumptions. It evaluates one legal three-round routine, finite Block, and bounded recovery; it does not add mutually exclusive attack routines together. Rest dice, reloads, shared spell slots, recharge limits, and action costs matter to that routine. Choose an offense plan or, when healing is selected, spend the first action on recovery. One reserved Shield reaction consumes its shared level-one slot. Area damage has an explicit enemy-target count (default two); the caster is counted separately for self-inclusive damage. Recharge powers get at most one fresh comparison use. Expected self-damage reduces equivalent HP. Healing assumes enough wounds to receive it; temporary HP uses its normal stacking limit.

Above the final authored comparison center (currently CR10), offense and defense continue the slope between the last two centers. These results retain a numeric CR, carry an explicit **extrapolated** label and low confidence, and use a wider comparison range. They are not capped at CR10 or CR30, and they are not an official high-level calibration. Invalid or numerically unrepresentable combat facts still produce an unavailable result.

The estimate panel shows comparison damage per round and equivalent HP. For selected numeric signatures, it recalculates the same build with that single signature removed and reports the modeled difference. Small changes can stay in the same rounded CR band. Bonuses unused by the chosen three-round routine, and situational signatures such as Iron Stance, are identified explicitly. Resistance against the party's attacks remains matchup-dependent; Fire Hardened's reduction to the creature's own wave is included when that wave is modeled.

These are provisional comparison bands for low-tier NPCs, not an official 5e CR calculator or a guarantee of encounter difficulty. Control, support, ongoing burning, conditional formations, critical riders and other unmodeled effects require judgment and are flagged for review. Optional support actions appear on the sheet but do not grant free damage or durability in the offense routine. Half damage on a successful save is included when declared. Unknown mechanics remain visible rules rather than numbers inferred from prose. Playtest the creature and consider the party, terrain, and allies before using the estimate to plan a fight.

## Research and adaptation

The first prototype used invented base arrays. This correction replaces them with the following actual statblocks, checked on 2026-12-04–05. Scores below are printed totals in STR / DEX / CON / INT / WIS / CHA order, before this builder's adaptations.

| Archetype / tier | Starting block | Printed scores | Printed HP | Source CR |
| --- | --- | --- | --- | --- |
| Tunnel guard / Recruit | SRD Guard | 13 / 12 / 12 / 10 / 11 / 10 | 11 (2d8+2) | 1/8 |
| Tunnel guard / Trained | Dwarf Pike Guard | 14 / 9 / 16 / 10 / 13 / 9 | 30 (4d8+12) | 1/2 |
| Tunnel guard / Veteran | SRD Veteran | 16 / 13 / 14 / 10 / 11 / 10 | 58 (9d8+18) | 3 |
| Bolt keeper / Recruit | SRD Bandit | 11 / 12 / 12 / 10 / 10 / 10 | 11 (2d8+2) | 1/8 |
| Bolt keeper / Trained | SRD Scout | 11 / 14 / 12 / 11 / 13 / 11 | 16 (3d8+3) | 1/2 |
| Bolt keeper / Veteran | SRD Bandit Captain | 15 / 16 / 14 / 14 / 11 / 14 | 65 (10d8+20) | 2 |
| Ring mage / Recruit | Dwarf rune apprentice | 14 / 8 / 16 / 15 / 13 / 10 | 15 (2d8+6) | 1/2 |
| Ring mage / Trained | Dwarf ring adept | 14 / 8 / 16 / 17 / 13 / 10 | 45 (6d8+18) | 2 |
| Ring mage / Veteran | Dwarf rune warden | 14 / 8 / 16 / 19 / 13 / 10 | 120 (16d8+48) | 6 |
| Brew priest / Recruit | SRD Acolyte, adapted | 10 / 10 / 10 / 10 / 14 / 11 | 9 (2d8) | 1/4 |
| Brew priest / Trained | SRD Priest, adapted | 10 / 10 / 12 / 13 / 16 / 13 | 27 (5d8+5) | 2 |
| Brew priest / Veteran | Dwarf Cleric of the Brew | 16 / 10 / 15 / 11 / 18 / 13 | 104 (16d8+32) | 5 |
| Firecracker / Trained and Veteran | Dwarven Firecracker | 17 / 10 / 18 / 15 / 9 / 10 | 68 (8d8+32) | 3 |

The generic blocks and ancestry-customization guidance are in [SRD 5.1, pp. 396–403](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf#page=396). The SRD's racial, armor and weapon swaps support using occupations for dwarf NPCs. This builder recalculates the result under the current rules rather than retaining source AC, damage or CR.

The [Dwarf Pike Guard reprint](https://www.5esrd.com/database/creature/dwarf-pike-guard) identifies Open Design's *Tome of Beasts 3* as its source; the [publisher's index](https://koboldpress.com/tools/kobold-press-monsters/) independently identifies the creature and CR. Its one pike attack informs the Trained melee baseline. Formation cover and Brace Pike are selectable pike-only signatures. Cover requires an actual nearby ally and is excluded from the individual numerical routine.

The three magic baselines come directly from [Kelly Pawlik's Kobold Press article](https://koboldpress.com/rogues-gallery-hjalmar-dakassen/), specifically the Northlands Wizard, Ring Mage and Ring Warden versions of Hjalmar Dåkassen. The output uses generic occupation names and omits the character's identity, story and alignment. Printed caster levels 1/4/9, first-level slot counts 2/4/4 and source proficiency 2/2/3 are retained. The article also has an intermediate Ring Wizard; this prototype selects three stages rather than inventing intermediate numbers.

The [Dwarf Cleric of the Brew reprint](https://www.5esrd.com/gamemastering/monsters-foes/npc/spellcasters/dwarf-cleric-of-the-brew/) supplies the Veteran priest's body and brew powers. Recruit and Trained are explicit SRD Acolyte/Priest adaptations, not invented published dwarf stages. Divine Brew is limited per recipient between rests, rather than once for the priest. Boot and Rally helps only conditions whose original effect already permits repeated saves; Burp has no invented repeated save.

The [Dwarven Firecracker reprint](https://5esrd.old.opengamingnetwork.com/database/creature/dwarven-firecracker/) supplies its shared body, fire attacks, maul rider and resistance option. The source leaves its sorcery/alchemy distinction unresolved. Native equipment supplies physical weapon damage. Its wave retains split fire/thunder damage, its Strength-based DC and the fact that it hits itself.

**These are starting blocks, not complete source conversions.** Selected current weapons and spells replace source routines. The Veteran melee baseline keeps two main-weapon attacks and omits the source's conditional off-hand third attack. The ranged Captain baseline uses two ranged attacks, subject to current reload costs. Source skill training and proficient saves are recalculated from final scores. Ring mage slot pools support selected native spells through levels 1/2/3 by tier; higher source spell levels are intentionally excluded. Brew priest slots support selected spells through level four. Source CR is displayed separately from the fresh estimate. No imported source creature is changed.

The YAML keeps one local record for each supported effect, beside its prose, action cost, roles, tiers, required equipment and numeric facts. The shared `CreatureAbilities` module renders those selections and evaluates their bounded resource routine. It does not interpret arbitrary rules prose or grant player classes. Combination tests enumerate every legal magic subset and the offered gear combinations. Future elf archetypes should extend these reusable cards and constraints rather than duplicate complete sheets.

Cleanse's header names a Constitution save but its effect supplies no save resolution. The card preserves that ambiguity and does not invent a successful-save effect. This is also recorded in `ai_data_design_points_of_interest.md`.

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

Saved encounter groups and encounter difficulty are future work. The prototype builds and saves individual creatures; it does not introduce another encounter database.
