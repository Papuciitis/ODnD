# Editing class and subclass abilities

Edit the class's `data/classes/<class>/base.yaml`, or its subclass file in the same folder. Rules and their supported sheet effects now live together. All class sources were checked; the separate option-effect maps have been moved into their matching options. Existing named option mappings and advanced controls remain beside the rules they describe.

## An option and its bonus

For example, Barbarian's Stamina is now one entry under **Barbarian traits → options**:

```yaml
- name: Stamina
  rules: |
    Increase your rest dice maximum by 1. Ignore the first instance of fatigue damage every rest.
  bonuses:
    restDice: 1
```

To make the automatic rest-die increase 2, change both the sentence and `restDice: 1` to `restDice: 2` here. No programming or AI is needed for supported bonus fields. The separate `name` identifies the option and makes collapsed editor entries readable. The build does not interpret arbitrary sentences as executable rules; the fatigue exception remains a rule for the table.

`rules` contains the complete rule text without repeating its named heading. The section's `intro` contains its opening text. Use section-level `outro` for general instructions that follow the whole option list, such as when to choose another upgrade. Keep embedded lists and their indentation inside the rule. `|` keeps the final newline, `|-` removes it, and `|+` retains extra blank lines. New options always begin on a new line.

Keep named options and sibling skills in alphabetical order, moving each complete entry together with its rules, bonuses, automation and children. When entries have explicit levels, sort by level first and A–Z within each level. Sort children within their existing parent; moving a child to another parent changes its prerequisites. Keep level sections, numbered steps and other progression in their intended sequence.

Most options need only `name` and `rules`. Existing `format: heading` entries retain unbulleted headings; `format: group` entries retain circle headings above their benefits. `format: text` preserves a sentence-only choice without adding a separate printed heading. Such choices retain their existing sentence as the name/identity and their complete printed text in `rules`. Keep those existing format annotations when editing.

Give each separate option its own entry. The build rejects extra option bullets inside an entry when they could shift an option's attached bonus. Duplicate names in separate entries keep their own controls; no occurrence number needs to be maintained by hand.

Prerequisite trees use nested `skills` and `children` instead of flat `options`. Fighter, Ki channeler, Shadow mage and Huntsman provide examples. Follow [the Fighter guide](fighter-skill-authoring.md) for that form. Existing tree views and character prerequisites consume the same generated tree as before. `view: skill-tree` opts into the compendium tree; a skill list without that field keeps its prior reading view. Moving a flat option does not give it a prerequisite.

Huntsman's `root_format: heading` preserves its unbulleted root headings. Its feature-wide level and improvement instructions live in `outro`, after the skill list. Keep those fields when editing that tree so its progression reminders remain visible.

## Whole features and existing named options

A feature granted directly uses `bonuses` beside its `rules`:

```yaml
- name: Extra rest dice
  rules: |-
    At 6th level, your maximum number of Rest Dice is increased by 2.
  bonuses:
    restDice: 2
```

Level containers such as `lvl 1` hold lists of named features. Grouped choices likewise start with `name` and keep `bonuses` beside `rules`. Occultist's Mark & reward provides examples. An `entries` wrapper preserves an existing grouped mapping's reading shape. The level container continues to determine when that feature is granted.

Ordinary bonus fields include `hpFlat`, `hpPerLevel`, `restDice`, `speed`, `initiative`, `ac`, `skillBonuses` and `saveBonuses`. The [effect reference](character-automation-reference.md) describes the supported fields. Unknown fields or invalid values fail the build with the source and ability name.

## Conditional bonuses and advanced controls

Equipment-dependent bonuses use a list. Barbarian king preserves its later increases beside the initial bonus:

```yaml
bonuses:
- when: light-or-no-armor
  ac: 1
  upgrades:
  - level: 5
    effects:
      ac: 1
  - level: 9
    effects:
      ac: 1
```

Each upgrade adds to the initial amount at its stated level. Keep existing conditions and amounts when changing formatting.

Choices, training progressions, spell grants and other supported controls retain `automation` beside their own rule. Some conditional effects also keep that form. [Automation recipes](character-automation.md) and [list layouts](character-choice-layouts.md) explain those controls. Rules with no automatic declaration remain printed table rules. A new kind of automatic mechanic can still require engine support.

## Build and restore an old source

Run `Open-ODnD.cmd` or `python -m odnd.build`, then refresh the page. Check the affected character and its choices. Generated `site/` files are build output.

The complete 90-file snapshot from immediately before the name-first conversion is under [reference/classes/before-name-first-2026-12-05](../reference/classes/before-name-first-2026-12-05/README.md), with the original commit and each file's SHA-256 in `manifest.json`. These files are outside `data/`, are never loaded by the compiler and never appear on the site. Earlier class and Fighter backups remain available.

To restore a source file, copy its relative path from that snapshot over the matching file under `data/classes/`, then rebuild. Preserve newer edits before restoring. The compiler continues to accept the old source layout.
