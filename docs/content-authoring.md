# Authoring tabletop content

The YAML is the editable rules source. Keep a spell, feat, item or class together with the information an author needs to understand it. The build can generate browser indexes and character metadata from those entries.

This project is before version 1. Renames and structural changes can reset old character references. There is no separate identity registry or registration command to maintain.

## Start with the readable rule

Use the existing entry's `description`, `effect`, or `sections` for the actual game rule. Costs, exceptions, GM decisions and examples belong there. A rule is useful even when the character client does not execute it.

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

## Put summons with their spell

A spell's `summons` list can hold one or several named creature blocks:

```yaml
summons:
  - monster:
      name: Example servant
      group: Spell summons
      ac: '12'
      hp: '2d6 + casting bonus'
      actions:
        - name: Strike
          description: Resolve the attack using the spell's printed rule.
```

This is a format example, not an added game rule. Formulas can remain text. The compiler extracts the creatures into the browser's monster index and links the spell to them. Authors edit the spell file rather than a second link table or a duplicated creature definition. A reference to an independently authored shared monster may remain a name.

For a complete existing example, Geochemical Golem's pending spell, creature, twelve materials and review notes are together in `data/geomancy-review/source-61-67.yaml`. Bloomguard is in `source-55-60.yaml`. Their current review status is unchanged.

## Keep useful client fields beside their rule

An entry can include `automation:` for supported fixed bonuses or ordinary choices. A class can include `class_mechanics:` beside its sections for simple casting and progression data. `automation_rules:` attaches supported mechanics to a named feature or option within that same entry, without repeating the owning entry in another file.

These are optional client aids. The readable rule remains authoritative. See [the field reference](character-automation.md) and [class fields](character-class-profiles.md) when a straightforward calculation is useful.

## Record open-ended choices

More upgrades, Deep past, New tricks and Meta-break targets use optional text records. A player can name the chosen source and upgrade, write the decision elsewhere, and resolve it using the printed rule. The client does not need to understand every list or transformation before the choice can be used.

Simple accompanying bonuses, such as Meta-break's ability increase, can still be applied automatically. Use normal notes or table adjustments for other resulting changes.

## Rebuild

```powershell
.\.venv\Scripts\python.exe build.py
```

Refresh the open page afterward. Edit `data/` and `web/`, not generated `site/` files. Keep unrelated imports and archived source evidence separate from the current authored rules.

The workbook importer stages `monsters.yaml` and an editorial `summon-references.json` report in `monster-import/workbook/`. Review those exports and copy a spell-specific full block into its spell entry; the importer does not publish separate summon-link files.
