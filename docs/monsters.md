# Monsters and the statblock editor

The manual keeps its creature profiles in canonical family files, including spell summons and pending-review creatures. Open `data/monsters/orcs.yaml`, `gnolls.yaml`, `goblins.yaml`, `dragons.yaml`, `undead.yaml` or the appropriate other family to edit a creature. You do not need to know which campaign or import supplied it.

Each creature has one complete current definition. Original imports are reference evidence under `reference/monsters/`, outside published rules. The old shared `custom.yaml` replacement layer is retired. See [source organization](monster-organization.md) and [adding creatures](../data/monsters/README.md).

Write ordinary attack damage as dice when the source supplies them, without a redundant fixed average: use `3d4 + 6 necrotic damage`. Keep effects that explicitly deal a fixed amount, flat modifiers, healing, damage reduction and original source evidence as written. Do not invent a damage die for an incomplete rule.

## Field dossier display

The shared reader puts complete HP, AC, Block and Speed values in a strip above the statblock. Abilities and defences form a reference column beside wider spellcasting and actions. Traits use the wider column when their text exceeds the other ordinary combat content; otherwise they remain in the reference column. Casting and additional rules count toward this comparison, so already-balanced profiles keep their arrangement. Legendary, mythic, lair and regional rules follow below. The same presentation serves standalone creatures, expandable lists, summons and editor previews, stacking to fit each available width and retaining print support.

Casting instructions, slot expressions, innate spell lists and other authored casting fields remain with the spellcasting profile. Current spell links and their complete reference rules remain available. No game statistics or descriptions are abbreviated to fit the layout. Optional lore, evidence and Block explanations retain their existing disclosures. The embedded fonts also work in portable HTML without network access.

## Ability lists

For abilities with several rays, breath types, riders or roll outcomes, keep the shared action/targeting rules first, then put each option on its own bullet line in a literal description. Use `*`, `-` or `•` followed by a space. An option's label before a colon appears in bold; indent wrapped lines by two spaces to keep them in the same option. A blank line ends the list, so shared restrictions can follow as their own paragraph. The normal monster editor and complete-family YAML export retain this formatting. Ordinary descriptions remain ordinary prose.

```yaml
  - name: Eye Rays
    description: |-
      Action; choose two different rays against different visible creatures within 60 ft.

      * Freeze: Resolve the printed save and cold damage.
      * Ice: Resolve the printed save and Snared procedure.
        Keep the escape checks with this option.

      These save-only rays cannot be Blocked.
```

## Conversion conventions

For compatible 5e imports, printed creature AC, HP, speed, attacks and six abilities remain fixed monster statistics. Other systems require explicit conversions: see [Mixed-system conversions](cross-system-monsters.md) for eight-attribute ratings, legacy d20 level/BAB bonuses, equipment and legacy conditions. Block follows the current combat rules; natural armor alone does not grant armor training or additional Block. Ordinary proficient attacks show Block DC equal to their attack bonus plus 8, subject to explicit weapon or feature exceptions. Damage and attached on-strike effects require an unblocked strike; effects resolved solely by saving throws cannot be Blocked.

The current compendium's conditions, class features and spells take priority over incompatible 5e wording. Existing fitting abilities and statblocks supply missing mechanics. Each substituted rule is identified in the entry's conversion notes and replacement sources. Daily uses stay daily; short and long rests follow the current one-day and one-week defaults. Printed recharge dice retain their own timing.

Chronica records ability modifiers rather than exact scores. The playable blocks use published scores where a matching profile is available, compatible existing donor scores where identified, and reconstructed scores for the remaining campaign profiles. Reconstruction chooses a score that preserves the recorded modifier and is marked **Reconstructed scores**. Source panels retain the original modifiers and explain the method; a reconstructed score is not claimed as an original source value. Nine otherwise blank NPC records use documented existing NPC baselines. Source challenge values are encounter estimates rather than a balance certification; missing campaign CRs, including Memory Devourer, have explicit provisional estimates documented in conversion notes.

Original text, source locations, repairs and donor references remain available in collapsed source panels. The extracted documents and sanitized monster-only Chronica export are tracked under `reference/monsters/source/`. Original unrelated campaign secrets are excluded.

Current family YAML keeps rules separate from historical evidence through one fixed `reference` per imported creature. `reference/monsters/provenance.json` retains the exact original values and conversion notes; the build restores them for source panels and generates creature identity. Renames and family moves keep the same reference. Current copying profiles, spell profiles, variants and material configurations remain in the creature YAML. Spell and review `summon_links` use current creature names.

The 55 recovered profiles use historical chat-search extracts rather than complete transcripts. With the user's explicit authorization, missing scores and mechanics are completed from current rules and compatible monster templates. Personal names become reusable enemy archetypes; the original aliases, recovered numbers, reconstructed values and provisional CRs remain in source notes. The [recovered inventory](recovered-monsters.md) maps every new profile to its source. No new player spells or class grants accompany these entries.

The 69 reviewed generic creature titles now live directly in their canonical family definitions. Original aliases and all combat mechanics remain in the same statblock's source notes; the [name mapping](generic-monster-names.md) remains reference material. New titles should identify species, role, distinctive anatomy or equipment.

The December 3 elven source batch adds 67 profiles, including supporting mounts and growth creatures and the other supplied monsters. Ordinary elves use the setting's existing ancestry traits; named individuals become reusable creature roles. The [coverage and conversion guide](elven-creatures.md) lists the profiles, editable families and source mapping.

## Add and edit on the webpage

For a guided NPC draft, open **Many Dudes — Dwarf builder** from the Monster manual. The [dwarf builder guide](many-dudes.md) covers training, jobs, current ancestry/equipment rules, approximate CR, personal saves and creature YAML export. Saved builds remain ordinary monster entries; the existing freeform editor remains available.

The manual opens with **creature families**. Choose a family to open expandable statblocks, or **Browse all** for the complete list. Family, CR, type and text filters can be combined. Encounter **Theme / setting** is optional under **More filters**. Breadcrumbs and previous/next navigation follow the creature family, independently of themes.

Themes are eight broad encounter suggestions, independent of species and creature types. A creature can match more than one relevant theme. In the editor, enter one name per line; an untouched name or list retains its source shape in family exports. See [the theme guidance](monster-organization.md).

Open **Create monster** and choose its source family, then enter its rules and stats. New work can use `monsters/new-creatures.yaml` until assigned to an established family. Existing creature tools allow editing or duplicating a statblock. Configurations, numerical previews, cancel and local saving retain their normal behavior. Changes save in this browser; they do not automatically update Git or another device.

For repository changes, select a source file in the collection tools and export or save its complete family YAML. Replace that file under `data/monsters/`, rebuild, and commit. Unchanged peers in the selected family are included; other family edits remain separate. File handles are tied to the selected source. Browser backup/export is a distinct recovery operation and is not another published creature collection.

Spell and pending-review creatures use the same complete family export. Keep the spell's `summon_links` reference and its spell-specific rules. Generic nonspell tooling may still export an inline fragment for a genuinely embedded nonspell record; current spell source does not use that form.

Imports of family files exported by this editor merge into browser edits after validation. Hand-authored YAML is edited in the code editor; the browser importer accepts its own exported format and a limited ordinary YAML subset. Compact exports preserve known evidence references, omit generated creature IDs and expanded history, and use readable literal prose. A file cannot silently move an existing creature from another source or replace its evidence reference. Unknown evidence references must be authored with their archive record in the repository. Invalid imports leave the prior changes intact. Source notes and original numerical evidence remain preserved when editing a creature.

Importer commands stage proposed historical conversions for review; they never overwrite the authored family files by default. Import snapshots under `reference/monsters/` document provenance and repeatable conversion, rather than supplying a second routine editing location.

## Attribution

Existing alternatives identify their official rule or current repository source in the relevant entry. SRD 5.1 material is used under the Creative Commons Attribution 4.0 International license: this work includes material taken from the System Reference Document 5.1 (SRD 5.1) by Wizards of the Coast LLC and available at <https://dnd.wizards.com/resources/systems-reference-document>. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

For the Chronica source inventory and replacement details, see `docs/chronica-monsters.md` and the per-entry source panels. Public references do not imply that the campaign's original creatures are official D&D content.

## Tarta wiki scrape (24 November 2026)

Source: <https://tarta.fandom.com/wiki/Tarta_Wiki> and its [Stats category](https://tarta.fandom.com/wiki/Category:Stats).
The rendered AllPages index contained 69 links (the wiki header reports 68 pages); every linked article was checked for numerical statblocks. Thirteen pages contain numerical dragon blocks: twelve adult Mythos dragon species plus Aurumathar. The size/CR tables for other ages are summaries, not complete monsters, and do not create invented age variants.

The original numerical fields, combat abilities and source URLs are preserved in `reference/monsters/source/tarta-wiki.json`. Stage an import proposal with `python scripts/import_tarta_monsters.py`; use `--check` to compare with the historical import snapshot. This importer uses the checked-in snapshot and does not depend on Fandom access during CI.

The 13 dragon profiles now include complete documented homebrew attack routines, breath recharge, legendary-action budgets and material-themed special abilities. Printed core stats remain fixed; original dice and omitted rules stay traceable in the source snapshot. Added rules are explicitly conversions, not claims about unrecorded source text. Aurumathar's teleport has an action cost and range; Neodrakite's breath has distance and successful-save outcomes; Ytriun's molten area has a duration. Regenerate a staged import proposal with `python scripts/import_tarta_monsters.py`; `--check` compares with the historical import snapshot.

Yudith Zephia's uncategorized wiki article contains only partial NPC statistics and prose about Loki, Willow and Hands; it does not provide complete companion statblocks. The later chat recovery supplies additional companion statistics, completed in the separate recovered collections as Tentacle Clockwork Panther, Spellguard Clockwork Panther and Six-Handed Surgical Automaton. These completions do not claim that the wiki had full blocks. Aramil, the other deity/avatar wiki pages, places and lore-only wiki pages do not create entries in the wiki import.

Tarta wiki material is attributed to its contributors and its source URLs. The source pages state CC-BY-SA unless otherwise noted; adaptations retain that attribution and license notice in their conversion notes. Images were not copied.

## Tarta Homebrewery conversion add-on

All 32 printed source statblocks are converted, along with three completed partial summon templates: **Thorn Spitter**, **Stoneform Duplicate**, and **Stone illusion duplicate**. The two duplicates include complete default bodies with CR 1 and CR 0. The GM may configure another model, including an NPC, and must record that variant's statistics and challenge. Using a model's statistics does not itself grant control. The detailed source inventory is in `docs/tarta-homebrewery-summon-audit.md`; reviewed conversion choices are in `docs/tarta-conversion-decisions.md`.

These additions are standalone monster options. **Tarta creature options**, in `data/draft-reference/tarta-creature-options.yaml`, groups the 35 Homebrewery creatures and templates for browsing and comparison. They also remain searchable and editable in the Monster manual. The separate **Geomancy spell review** section contains the PDF's complete original Geomorphy spell inventory for V. to evaluate, with source levels 0-11 preserved and no automatic conversion. Its 156 review entries are separate from the 439 current spells and character-builder choices. See [Geomancy spell review](geomancy-spell-review.md) for source coverage and gaps. Source class features remain provenance rather than new character grants.

The Geochemical Golem has twelve optional material configurations, with accessible checkboxes, a four-material limit, material-cost preview and active-effect summary. The base profile remains visible; only selected materials contribute to the preview. Material names link to full rules. Per-material golem, weapon and Bastion effects remain separate contexts in `data/draft-reference/tarta-materials.yaml`, alongside the configuration rule and Moissanite. Configuring a preview does not rewrite the source creature or silently alter a saved character. Normal monster editing and YAML export remain available for permanent variants.

All source and completion notes are collapsed outside the combat text. Choosing a creature option does not create or summon it automatically. Standalone NPCs use normal turns; companion control applies only when the GM or an existing effect makes the creature a controlled companion. Magnetite Guardian, Resilient Plant and the utility Stone Servant retain their noncombat roles. Saving-throw-only effects and automatic damage cannot be Blocked; attacks use the printed attack bonus and ordinary Block DC of bonus plus 8 unless a specific rule says otherwise.


## Urban hunters and strange menageries

The first reviewed creature-source addition step adds nine profiles with reusable creature titles, including a separate bounded ooze offspring. Their original identities, preserved numbers and conversions are recorded in the [addition guide](creature-source-additions.md). The [complete inventory and naming map](creature-source-inventory.md) tracks later batches, with contents-only and lore-only candidates kept separate from playable additions.

## Wild beasts and venomous predators

The next reviewed source step adds 13 beasts: two hounds, a crow, a beetle, an ape, a water-running steed, five giant snakes, a musk bear and a rat swarm. All live in Beasts and have their own Newest additions heading. The [addition guide](creature-source-additions.md#wild-beasts-and-venomous-predators) records the source identities, preserved numbers and explicit conversion rulings.

## Wild hybrids and ambush predators

The third source step adds 14 reviewed hybrids and ambushers, including a coastal Crab Shark and 13 monstrosities. Their source numbers, current Block/condition handling, explicit swallow/hold limits and original names are recorded in the [addition guide](creature-source-additions.md#wild-hybrids-and-ambush-predators).

## Webs, spores and living slime

The fourth source step adds five plants, five oozes and six spiders. Their source numbers and explicit copying, splitting, engulf, root, gaze, poison and maximum-HP completions are recorded in the [addition guide](creature-source-additions.md#webs-spores-and-living-slime).

## Storm ogres, armed brutes and trolls

The fifth source step adds nine ogre-family profiles and two completed troll variants in a new Trolls family. The [addition guide](creature-source-additions.md#storm-ogres-armed-brutes-and-trolls) records PDF verification, inherited chassis/overrides, the SRD Troll donor and current Block/condition/lair conversions. The existing River Troll in Giants remains separate.

## Ratfolk warbands and weapon crews

The sixth reviewed source step activates the Ratfolk family with twelve complete specialists, infantry, commander and weapon-crew profiles. The [addition guide](creature-source-additions.md#ratfolk-warbands-and-weapon-crews) records source checks, fixed-stat anomalies, shared crew handling and the current Block/condition/command conversions.

## Fungal mawbeasts and strange vermin

The seventh reviewed source step adds eight creatures, including three profiles in the new Fungal Mawbeasts family. The [addition guide](creature-source-additions.md#fungal-mawbeasts-and-strange-vermin) records verified source cores, exact random movement, bounded jaw/stomach procedures, permanent equipment corrosion, cloud timing and current Block/condition conversions.

## Tomb sentinels and living constructs

The eighth reviewed source step adds seven construct profiles. The [addition guide](creature-source-additions.md#tomb-sentinels-and-living-constructs) records the verified Stone Golem donor, retained source cores and creature-specific immunities, healing/slot drain, gaze injury, gliding, legendary budgets and current Block/condition conversions.

## Barrow spirits and vampiric horrors

The ninth reviewed source step adds eight complete undead profiles. The [addition guide](creature-source-additions.md#barrow-spirits-and-vampiric-horrors) records printed discrepancies, current Ethereal/Block/conditions, wheel and claw repeats, aura/wail/shriek differences, vampire drain/regeneration and explicit procedural completions.

## Marsh, sea and grotto predators

The tenth reviewed source step adds six complete monstrosity profiles. The [addition guide](creature-source-additions.md#marsh-sea-and-grotto-predators) records verified source cores, head/reaction accounting, clamp recovery, bite healing, stench, legendary actions, hit-triggered marks/weakening, and declared source completions.

## Primeval behemoths and winged hunters

The eleventh reviewed source step adds six complete monstrosity profiles. The [addition guide](creature-source-additions.md#primeval-behemoths-and-winged-hunters) records the verified Etherealness timing reference, retained numerical exceptions, relic/charge/feeding procedures, self-hit/fear handling, physical damage reduction and frozen-orb targeting.

## Mutants and deep-dungeon horrors

The twelfth reviewed source step adds six profiles across Fiends, Aberrations, Monstrosities, Humanoid Horrors and Dragons. The [addition guide](creature-source-additions.md#mutants-and-deep-dungeon-horrors) records exact source cores, corrosion/swallowing, random movement/control, shield formation/weapon regeneration, hold restrictions and dragon defenses/burrowing.

The [Mistfolk marsh-clan batch](creature-source-additions.md#mistfolk-marsh-clans) activates the Mistfolk family with Warrior, Cursecaster and Noble; its 17 spell mappings and source evidence remain with those profiles.

The [arcane predator and mutation-horror batch](creature-source-additions.md#arcane-predators-and-mutation-horrors) adds Cyclopean Mage-Hunter, Mutation Vortex Beast and Prismatic Ooze to their canonical families, including a link to the existing Unstable Flesh Mutant replacement.

The [twelve-creature wild-folk/fey batch](creature-source-additions.md#wild-folk-fey-and-forest-guardians) activates Bogfolk, Crocodilefolk and Grovefolk. [Cursecaster spells and pending drafts](cursecaster-spells-and-review.md) records its existing-compendium loadout and the ten ODnD proposals awaiting V.

The [fifteen lore adaptations](lore-creatures.md) document online origins, recovered rules and explicitly authored completions in their canonical families.

The [24 ocular adaptations](contents-creatures.md) document independently researched legacy rules, refined current names/placements and explicit authored completions for the former contents-only queue.

The [15 sparse-theme additions](sparse-theme-creatures.md) start with the least-populated encounter themes, with exact coverage counts, mixed-source conversions and the new Apefolk/Lizardfolk families.
