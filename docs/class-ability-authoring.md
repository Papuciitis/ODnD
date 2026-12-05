# Editing class and subclass abilities

Edit the class's `data/classes/<class>/base.yaml`, or its subclass file in the same folder. Rules and their supported sheet effects now live together. All class sources were checked; the separate option-effect maps have been moved into their matching options. Existing named option mappings and advanced controls remain beside the rules they describe.

## An option and its bonus

For example, Barbarian's Stamina is now one entry under **Barbarian traits → options**:

```yaml
- rules: |
    * Stamina - Increase your rest dice maximum by 1. Ignore the first instance of fatigue damage every rest.
  bonuses:
    restDice: 1
```

To make the automatic rest-die increase 2, change both the sentence and `restDice: 1` to `restDice: 2` here. No programming or AI is needed for supported bonus fields. The build reads the option name from its first printed line. It does not interpret arbitrary sentences as executable rules; the fatigue exception remains a rule for the table.

`rules` contains the complete printed option, including paragraphs and any nested lists. The section's `intro` contains its opening text. Keep the existing `*` bullets and indentation inside these literal blocks: they determine the printed grouping. `|` keeps the final newline, `|-` removes it, and `|+` retains extra blank lines. New options always begin on a new line. A plain sentence option or a circle heading such as `* The Toad` retains its existing name and grouping.

Give each separate option its own entry. The build rejects extra option bullets inside an entry when they could shift an option's attached bonus. Duplicate names in separate entries keep their own controls; no occurrence number needs to be maintained by hand.

Fighter's prerequisite tree uses nested `skills` and `children` instead of flat `options`. Follow [the Fighter guide](fighter-skill-authoring.md) for that form. Existing tree views and character prerequisites consume the same generated tree as before. Moving a flat option does not give it a prerequisite.

## Whole features and existing named options

A feature granted directly uses `bonuses` beside its `body`:

```yaml
- heading: Extra rest dice
  body: |-
    At 6th level, your maximum number of Rest Dice is increased by 2.
  bonuses:
    restDice: 2
```

Some sources already use named mappings under `lvl 1`, or named options inside a group. Keep that structure: put `bonuses` beside the existing `rules` value. Occultist's Mark & reward provides examples. The level container continues to determine when that feature is granted.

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

Run `Open-Vara-DnD.cmd` or `python build.py`, then refresh the page. Check the affected character and its choices. Generated `site/` files are build output.

The complete 90-file snapshot is under [reference/classes/before-local-abilities-2026-12-05](../reference/classes/before-local-abilities-2026-12-05/README.md), with the original commit and each file's SHA-256 in `manifest.json`. These files are outside `data/`, are never loaded by the compiler and never appear on the site. The earlier, pre-pilot Fighter backup also remains available.

To restore a source file, copy its relative path from that snapshot over the matching file under `data/classes/`, then rebuild. Preserve newer edits before restoring. The compiler continues to accept the old source layout.
