# Authoring tabletop content

The YAML is the editable rules source. Keep a spell, feat, item or class together with the information an author needs to understand it. The build can generate browser indexes and character metadata from those entries.

All published files use ordinary [source collections](source-collections.md). A filename does not select a special rule loader; related collections can share one file, and nested `details` preserves rule fields that would otherwise collide with an entry's name or catalog group.

This project is before version 1. Renames and structural changes can reset old character references. There is no separate identity registry or registration command to maintain.

## Find the owning file

Feats live alphabetically in `data/feats.yaml`. Their current fields keep bonuses, choices and repeat rules directly beside their descriptions. See [feat YAML](feat-yaml.md); there is no separate draft feat collection or authored feat automation wrapper.

Classes use `data/classes/<class>/base.yaml`, with each subclass in the same folder in its own YAML. Keep subclass-specific options in that subclass file. Existing archetype groups link them to the base class; see [adding classes and subclasses](../data/classes/README.md).

Creatures use named family files under `data/monsters/`, such as `orcs.yaml`, `gnolls.yaml`, `goblins.yaml` and `dragons.yaml`. Each creature has one active definition, including spell summons and pending-review creatures. Spells use `summon_links` to those definitions. Original import collections and snapshots live under `reference/monsters/`, outside published rules. See [adding creatures](../data/monsters/README.md).

Spells use the existing tradition and level collections under `data/spells/` and `data/draft-spells/`. Each entry keeps its rules, named upgrades and summon links together. See [spell YAML](spell-yaml.md) for a complete copyable entry and the upgrade fields.

## Start with the readable rule

Use the existing entry's `description`, `effect`, or `sections` for the actual game rule. Costs, exceptions, GM decisions and examples belong there. A rule is useful even when the character client does not execute it.

Keep each prose paragraph on one physical line inside literal (`|-`) blocks. The compendium renders newlines as paragraph breaks, so wrapping a sentence across source lines splits it on the page. Keep deliberate list entries, option headings and statblock fields on their own lines.

Do not rewrite a tabletop rule merely to fit an automatic calculation. Open-ended exceptions can use notes and player decisions.

## Put simple numbers with the item

For example, the existing Tower shield is authored together:

```yaml
- name: Tower shield
  group: Heavy shields
  AC bonus: '+3'
  block: 1
  bolster: 2
  properties: bash 1d4.
```

Armor likewise has `Base AC`, `bulk`, `block`, `slow` and `protection` fields where applicable. These are ordinary numbers the client can use. Other properties and special rules stay readable. Changing a supported number in this entry changes the calculation after rebuilding.

## Link creatures from their spell

A spell's `summon_links` list references one or several canonical creature definitions:

```yaml
summon_links:
  - Example servant
  - monster: Another creature
    notes: Spell-specific instructions for this alternative.
```

This is a format example, not an added game rule. Put each creature's full or partial statblock in its family file under `data/monsters/`. Formulas can remain text. Keep the spell's commands, duration, costs, selection, material modifications and higher-level changes in the spell. Base monster statistics belong with the creature; there is no second definition or link registry to maintain.

For a complete existing example, Geochemical Golem's pending spell and material review are in `data/geomancy-review/source-61-67.yaml`; its canonical creature, source statblock and twelve configurable materials are in `data/monsters/earth-elementals.yaml`. Bloomguard links to Resilient Plant in `data/monsters/plants.yaml`. Their review status is unchanged.

## Keep useful client fields beside their rule

Feats use direct fields such as `bonuses`, `choices` and `repeat`; their compiler generates the shared character mechanics. Other entry kinds can include `automation:` for supported fixed bonuses or ordinary choices. A class can include `class_mechanics:` beside its sections for simple casting and progression data. Put a class or ancestry feature/option's `automation:` beside its own `rules`, description or section body. Its source location supplies the owner and feature; there is no second record repeating its own name. Relative `automation_rules:` remains available for those source structures when they cannot be attached locally without changing their printed text.

These are optional client aids. The readable rule remains authoritative. Start with the short [bonuses and choices examples](character-automation.md). The [field reference](character-automation-reference.md) and [class fields](character-class-profiles.md) cover less common declarations.

## Record open-ended choices

More upgrades, Deep past, New tricks and Meta-break targets use optional text records. A player can name the chosen source and upgrade, write the decision elsewhere, and resolve it using the printed rule. The client does not need to understand every list or transformation before the choice can be used.

Simple accompanying bonuses, such as Meta-break's ability increase, can still be applied automatically. Use normal notes or table adjustments for other resulting changes.

## Let players confirm story requirements

Put a requirement that needs a player or GM decision in the feat itself. For example, Veil-magic's requirement can be authored as:

```yaml
requirements:
  - confirm: has died
```

The builder shows that text as a checkbox, and the feat remains unavailable until it is checked. Scores, level, class and proficiency requirements remain separate ordinary list items and still apply. Adding another confirmation needs only the new feat's YAML; there is no separate list of question keys to maintain.

Use a small typed `casting` or `nativeUpgrade` requirement for those known facts, and `all`/`any` when the printed requirement combines alternatives. Keep its exact printed `text`. See [requirement examples](character-prerequisites.md); damage, summoning, HP-cost and similar judgments can use confirmations without an exhaustive spell classifier.

## Put upgrade values with the option

Spell upgrades use a named list with its introduction and options together:

```yaml
upgrades:
  meta:
    name: Upgrades
    id: upgrades
    desc: Printed upgrade levels and instructions.
  items:
    - name: Short option title
      id: upgrade_1
      desc: Full printed option text.
      type: multi-2
```

This is a format excerpt, not a new game rule. `solo` means once, `multi` permits repeats, and `multi-2` permits twice. Options can also carry supported `effects` using the same fixed bonuses and level conditions as other source declarations. Keep caveats in `desc`. Wotan, Shielding rune and Ward provide existing examples; special targeting, dice transformations, components and action changes can remain printed player decisions. See [spell YAML](spell-yaml.md) for local prerequisites, directional restrictions and summon links.

## Describe a class list locally

Use optional `choice_layout:` beside the owning class or subclass feature for printed lists that need explicit counts, earlier-choice gates, nested picks or a small repeat limit. It reuses the existing option text. Put ordinary grants and effects beside the same feature or option in `automation:`; prose options can use a short local `option_automation` map. See [class-list examples and fields](character-choice-layouts.md); exceptional transformations can remain player records.

## Rebuild

```powershell
.\.venv\Scripts\python.exe -m odnd.build
```

Refresh the open page afterward. Edit `data/` and `web/`, not generated `site/` files. Keep unrelated imports and archived source evidence separate from the current authored rules.

The workbook importer stages `monsters.yaml` and an editorial `summon-references.json` report in `monster-import/workbook/`. Review those exports, place each creature in its canonical family and add `summon_links` to the spell; the importer does not publish separate summon-link files.
