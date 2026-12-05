# Adding character bonuses and choices

Start with the rule you want someone to read. Add a short client declaration when the sheet can help with a bonus or choice. The examples below demonstrate the format; they do not add rules to the game.

For a new feat file, use an ordinary collection under `data/`:

```yaml
section: feats
entries:
  - name: Example feat
    requirements: []
    description: Gain 2 maximum HP.
    bonuses: {hpFlat: 2}
```

The description is the printed rule. `hpFlat: 2` tells the sheet to add the same two HP. Current feats use root fields, as described in [feat YAML](feat-yaml.md). Armor and shields already have straightforward fields such as `bulk`, `block` and `Base AC`; keep using those ordinary fields.

## Offer an ordinary choice

Add this entry to an existing feat collection for an ability bonus with two alternatives:

```yaml
- name: Example choice
  requirements: []
  description: Gain +1 Strength or +1 Dexterity.
  choices:
    - key: ability
      label: Choose an ability
      type: ability
      abilities: [str, dex]
  effects:
    - target: abilities
      choice: ability
      amount: 1
```

`label` is the question the player sees. The two `ability` values connect that answer to its bonus. Copy this pattern and change the permitted abilities or amount. A choice has one answer unless it declares another `count`.

The ability abbreviations are `str`, `dex`, `con`, `int`, `wis` and `cha`. [The field reference](character-automation-reference.md) lists other supported bonuses and choice types when you need them.

## Ask the player about a requirement

Some requirements need knowledge of the character's story or a table ruling:

```yaml
requirements:
  - 13 Intelligence
  - confirm: Has a suitable summoning ability.
```

The player sees a checkbox with that sentence. Intelligence 13 still applies independently. Use the actual game's wording in the source. This does not require classifying every spell or writing code for each new question. [Requirements](character-prerequisites.md) also explains ordinary casting checks and alternative requirements.

## Keep an option's bonus with that option

An ordinary class or ancestry option can keep its original rules and its supported bonus together:

```yaml
- Dwarven fortitude:
    rules: >-
      Resistance to poison and advantage on all saves against being poisoned.
      You gain +1 health per level, including at lvl 1.
    bonuses:
      hpPerLevel: 1
      resistances: [poison]
```

Place this inside the existing option list. The surrounding feature supplies its owner and location. The sheet calculates the declared HP bonus; the complete printed poison rule remains visible. You do not need a second record repeating the feature and option names elsewhere in the entry.

Race traits and background abilities use these same local bonus fields. Their advanced actions and contextual checks stay beside the owning rule in `automation`. See [editing races, backgrounds and feats](character-option-authoring.md) for source locations and backups.

Class lists can likewise keep `choice_layout` beside the feature it describes. See [class-list examples](character-choice-layouts.md). A copied list can reuse the existing options and their mechanics.

For a class option in a printed bullet list, keep its full text and bonus in one entry:

```yaml
sections:
  - heading: Training options
    level: 1
    intro: |
      Choose one option:
    options:
      - rules: |-
          * Endurance - Gain 2 maximum HP.
        bonuses:
          hpFlat: 2
```

The build reads the option name from its first printed line and obtains its feature, level and group from this location. Existing named option mappings can use `bonuses` beside `rules` too. Keep advanced controls in the option's `automation` field. See [editing class abilities](class-ability-authoring.md) for conditional bonuses, trees and restoration. The older `option_automation` map is still accepted for source backups.

## Describe hex grants by their quantities

Hex casting's choices can state what each bundle gives. This excerpt shows two of its seven alternatives:

```yaml
hex_grants:
  casting_ability:
    choices: [dex, wis]
    default: wis
  tiers:
    minor:
      options:
        - name: Two minor hexes
          hexes: {minor: 2}
    major:
      requires: {more: minor, than: major, by: 2}
      options:
        - name: One major hex and +1 ability
          hexes: {major: 1}
          ability_bonus: 1
```

Put `hex_grants` directly on a feat. For other entry kinds, use the existing owning `automation` declaration. The major-tier requirement says to know at least two more minor hexes than major hexes. Each option gives its actual quantities. The build supplies the matching pickers and answer connections; you do not write repeated condition lists or bundle IDs. Hex costs and the complete printed rules still apply.

## Leave an open-ended decision usable

For an exceptional choice, record the player's answer:

```yaml
choices:
  - key: decision
    label: Record your chosen upgrade and its source
    type: text
    optional: true
```

More upgrades and Meta-break use this kind of player record. Apply straightforward accompanying bonuses automatically and resolve the exceptional part with the printed rule, notes or a table adjustment.

## Check the result

Build after editing, then refresh the page. Open the rule to check its wording and use the builder to check the choice or calculated value. Build errors identify invalid fields or missing references so they can be corrected before publishing.

Renaming or reorganizing content before version 1 may reset old selections. There is no separate identity registration or migration file to update.

Start with [content authoring](content-authoring.md) and [source collections](source-collections.md) for file structure. The [technical field reference](character-automation-reference.md) and its linked operation guides describe the less common controls for V and other implementation work.
