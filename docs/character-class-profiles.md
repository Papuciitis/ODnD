# Authoring class mechanics

Base classes declare casting, recurring choices and reduced multiclass training in YAML. The compiler resolves their source tables and feature selectors; the sheet uses the existing casting models without registering a class name in Python or JavaScript.

Use `class_mechanics:` at the root of a base-class entry, or add its profile to `data/character-classes.yaml`:

```yaml
version: 1
classes:
  - entry: [classes, Base class, Example caster]
    mechanics:
      casting:
        mode: leveled
        tradition: mystic
        abilities: [wis]
        slotsTable: Spell slots and spells known
        knownSpells:
          table: Spell slots and spells known
          column: Spells known
        cantrips:
          table: Spell slots and spells known
          column: Cantrips
        maxLearnLevelRule:
          basis: classLevel
          divisor: 2
          rounding: up
        preparationRequired: true
        restoreOn: manual
      multiclassTraining:
        armor: light armor
        skills: 1
        skillOptions: class
```

This example describes a hypothetical class; it does not add one. Table headings and columns must match that class's readable source exactly. An entry cannot declare a profile both inline and in the sidecar. Mechanics declarations are omitted from the readable details.

## Casting tables and quantities

`slotsTable` selects the source table containing `Level 1`, `Level 2`, etc. or `Level 1 slots`, `Level 2 slots`, etc. Its first column holds class levels; the header can be `Level` or a qualified name such as `Wizard level`. Dashes mean zero slots. Duplicate class levels, duplicate slot levels and invalid quantities fail the build.

`knownSpells`, `cantrips` and `slotCount` each accept one of these forms:

```yaml
# Read the current source value; editing this cell updates the sheet after a build.
knownSpells: {table: Class progression, column: Talent spells}

# An explicit arithmetic schedule, for a source without a numeric table.
slotCount:
  base: 2
  perLevel: 0
  increases:
    - {level: 3, amount: 1}
    - {level: 5, amount: 1}

# Add one for every unlocked occurrence of a named feature.
cantrips:
  base: 2
  feature: Ability score improvement
  amount: 1
```

Arithmetic is `base + perLevel × (class level − 1)`, plus unlocked increases and feature occurrences. Explicit zero is valid. Table references cannot be mixed with arithmetic fields.

`progressionTable` optionally supplies the supported class levels even if no quantity uses its columns. Referenced tables must cover the same levels. Extending those tables extends the casting profile automatically; an explicit `maxLevel` caps that range. With no referenced table, levels come from Class progression, or from `1..maxLevel` (default 12) if there is no progression table.

Learning and casting formulas use `basis: classLevel` or `characterLevel`, a positive `divisor`, `rounding: up` or `down`, and an optional `minimum`. They stop at the profile's supported maximum. They do not extrapolate unsupported levels.

| Model | Capacity and cost |
| --- | --- |
| `leveled` | One pool per positive slot-table column; one slot per cast. |
| `occult` | `slotCount` shared slots, each at `slotLevelRule`. |
| `full` | `slotCount` separate pools of spell levels. Set `maxCastLevelRule` when the source supplies one; otherwise the existing manual maximum remains required. |
| `rest-dice` | Existing rest dice, costing spell level × `restDicePerLevel` (default 1), bounded by `maxCastLevelRule`. |

`tradition` is `arcane`, `occult`, `mystic`, `oath` or `any`. `abilities` lists supported casting ability codes. `maxLearnLevelRule` is independent of casting/upcasting; the current Bard uses its declared rounding and class-level learning rule unchanged.

`preparationRequired` gates class spell casting; cantrips and separately granted feat spells are exempt. `saveAbilityMinimum` optionally floors the ability modifier used in class spell save DCs. `startingSpellbook` supplies `base`, `ability`, `spellLevel` and `perAdditionalClassLevel`; starting choices use that spell level, while later class levels grant the declared additional choices.

`restoreOn` is `manual` (default), `short` or `long`. It controls automatic slot recovery for that rest action. `recovery: [Heading]` retains the source text explaining manual or rolled recovery. Do not invent a reset from conventional D&D rules: the current leveled classes retain their manual recovery, and Cleric still requires its unspecified full-slot maximum.

## Point resources and slot modifiers

Point pools have persistent keys and explicit capacity/recovery rules:

```yaml
pointResources:
  - id: focus
    name: Focus points
    minLevel: 4
    capacity:
      base: 0
      ability: cha
      proficiency: true
      effect: metamagicMaximum
    restoreOn: long
    recovery: [Focus recovery]
```

Capacity adds the declared base, ability modifier, proficiency bonus and optional supported numeric automation effect, then floors at zero. `effect` references an existing effect channel; it is not inferred from the pool ID. The current Metamagic pool keeps its existing `metamagic` key and long-rest reset. Rolled short-rest recovery stays manual.

Casting modifiers select an existing feature or option, optionally in another class/archetype/ancestry:

```yaml
modifiers:
  - source:
      entry: [classes, Wizard archetypes, Court mage]
      feature: Extra spell slots
      level: 3
    resource: eachSlotLevel
    amount: 1
```

Without `entry`, the selector targets the owning base class. Add `group` and `option` for a selected option. Selectors must resolve once. Supported resources are `occultSlots`, `fullSlots`, `eachSlotLevel`, and `slot`; only `slot` also takes the spell `level`. These refer to the existing shared effect channels and do not execute arbitrary code.

## Recurring choices and multiclass training

```yaml
recurringChoices:
  - feature: Fighting skills
    perLevel: 1
    improvementFeature: Ability score improvement
    improvementAmount: 1
```

This makes the original group's count equal its starting count, plus `perLevel` for each later class level, plus `improvementAmount` for every unlocked improvement feature. `level` can select a particular occurrence of the granting feature, and `group` can select one choice group. The compiler retains the existing group and option IDs, so increasing or reducing a count preserves saved answers.

`multiclassTraining` applies only when this is a later class. `armor`, `weapons` and `tools` are proficiency text. `skills` is the number of skill choices; `skillOptions` is `class` (the default class skill list), `all`, or an explicit list. `instrument: true` retains the existing instrument choice. `{}` explicitly grants no secondary training. Omitted training stays unspecified. Saving throws and the full starting skill/proficiency package still come only from the first class.

## Updating published rules and existing saves

Rebuild with `python build.py`, then reload the page to use new definitions. Editing a referenced table cell, a declared amount or a recurrence changes the corresponding derived value. Readable prose must still be maintained alongside explicit arithmetic declarations; new prose does not create executable mechanics automatically. New resource models, combat triggers and equipment predicates require interpreter support before authoring them here.

The December migration retains all existing class, feature, option and casting pool IDs. Saved spending remains spent when a capacity changes, and inactive choices/spending are retained for reactivation. Renaming source identities is a separate migration; this change does not make old name-derived IDs rename-safe.

Validation: the modular/portable build, all 232 Python checks and all 475 JavaScript checks passed. Compatibility comparisons preserve every original metadata field and match existing casting capacities, pool IDs, costs, recovery and spent ledgers in 288 scenarios. Regression cases cover unregistered class names, source-table edits/extensions, zero counts, invalid references, recurring choices, preparation, spellbook allowances, point recovery, rest-dice costs and reduced secondary-class training.
