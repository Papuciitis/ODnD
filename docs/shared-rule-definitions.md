# Shared rule definitions

`data/rules-config.yaml` supplies validated defaults to the compiler, compendium and character sheet. Change the data and rebuild with `python -m odnd.build`; an open page offers a reload when the published configuration changes. Configuration changes use the same compatibility boundary as browser code, so an open character does not silently switch formulas. Initial hosted manifests must also match the loaded browser client; cached page code cannot silently adopt a newer configuration.

## Settings and their consumers

| Field | What follows the declaration |
| --- | --- |
| `abilities` | Ability labels, parsing and ordinary ability controls. The six persisted keys `str`, `dex`, `con`, `int`, `wis`, `cha` remain the supported schema. |
| `skills` | Skill names, ability mapping, class skill-choice parsing and sheet controls. Names cannot contain periods or reserved object keys. Saved training currently uses skill names; renaming a skill still requires a save migration. |
| `magicTraditions` | Generic spell recognition, review filters/validation and unrestricted tradition pickers. A particular feat's restricted tradition list remains part of that feat. |
| `magicSortOrder` | The existing Arcane/Oath/Occult/Mystic display order. Declaration order separately preserves spell grouping behavior. |
| `levels.defaultMaximum` | Fallback progression/casting bounds where no source table or explicit class maximum supplies one. Extending an actual source table remains the way to extend its printed progression. |
| `proficiency` | `base + floor((level - 1) / levelsPerIncrease)` in the sheet, casting and dependent calculations. |
| `abilityModifiers` | `floor((score - base) / pointsPerModifier)` in the sheet, equipment, casting and monster display. |
| `abilityScoreGeneration` | Optional point-buy costs/budget, standard array and dice procedure for six base ability scores before bonuses. Manual entry remains available. |
| `deathSaves` | Optional outcomes for in-app death-save rolls, using the retained d20 face and final modified total. Manual dots remain available. |
| `conditions` | The already supported healing factors, fatigue penalties and rest recovery. |
| `equipment` | Attunement warning threshold, armor parameters, supported weapon-property abilities and reach distances. |

The saved-input level bound is separate from the default supported progression. Unsupported fields, duplicate YAML keys, invalid references, invalid numeric ranges and unsafe property patterns fail compilation. These are declarations of supported operations, not executable scripts or automatic interpretations of arbitrary prose.

## Ability score generation

The optional `abilityScoreGeneration` block supplies the three generated methods. It is absent from the frozen engine corpus, which continues to support Manual entry without importing current game defaults. When present, all three method declarations are required; their values are authored here rather than supplied by browser defaults:

```yaml
abilityScoreGeneration:
  pointBuy:
    budget: 27
    costs: {8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9}
  standardArray: [15, 14, 13, 12, 10, 8]
  roll: {dice: 4, sides: 6, dropLowest: 1}
```

These are base scores, before ancestry and feature bonuses. Point buy declares a nonnegative integer budget and a nonempty mapping from allowed integer scores to nonnegative integer costs. Numeric YAML keys and canonical numeric text keys are accepted and published as text keys; duplicate normalized keys are rejected. There are no implied prices, required score intervals or ordering constraints on the costs. The standard array contains exactly six integer scores; repeated values are allowed.

Roll declares how many dice to roll for each of the six scores, each die's sides, and how many lowest dice to discard. The procedure must keep at least one die. Technical validation permits 1–100 dice, at least two sides, and a maximum kept total within the existing saved-score bound of 1,000,000. Scores, costs and budgets are nonnegative integers within that same bound; these storage bounds are not additional game rules. Unknown method fields, booleans used as numbers, fractional values and duplicate YAML keys fail validation.

## Death saves

The optional `deathSaves` block declares the approved in-app roll outcomes:

```yaml
deathSaves:
  successThreshold: 10
  successesOnSuccess: 1
  failuresOnFailure: 1
  naturalOneFailures: 2
  naturalTwentyHealing: 1
```

An ordinary final total of at least `successThreshold` adds `successesOnSuccess`; a lower total adds `failuresOnFailure`. The retained natural 1 overrides that total and adds `naturalOneFailures`. A retained natural 20 overrides the total, clears both tracks and restores `naturalTwentyHealing` HP, capped at the derived maximum without reducing existing HP. Advantage or disadvantage selects the retained face before these outcomes. Other modifiers, bonus dice and Fatigue contribute to the final total.

Each track is capped at the character's active death-save slots. Death saves can be required above 0 HP, including as spell costs. These outcomes do not set a dead/stable state or reset counters on ordinary healing or rests. Physical dice can still be recorded with the manual dots. A frozen rules snapshot without this optional block keeps manual tracking and does not receive implicit death-save defaults.

The block requires exactly the five named integer fields. Counter increments must be positive; the threshold and healing may be zero. All values use the existing technical bound of 1,000,000. These validation bounds do not add game rules.

## Existing conditions

Each healing rule declares a condition `name`, integer `numerator` and positive `divisor`, and `rounding: up` or `down`. Matching conditions apply each factor once. Current Diseased healing remains one half, rounded down, with a minimum of zero.

Fatigue declares its name, maximum, per-level penalties, short-rest recovery ability/minimum, and whether a long rest clears it. Each penalty is either `{flat: 1}` or `{die: 6}`. The current source supplies no penalties for levels 6 and 7: those remain unresolved and request a GM ruling. No intermediate values were invented. Storage retains recorded levels up to its technical bound even if an author later lowers the ordinary maximum.

The reader shows the declared calculations beside the relevant condition/property entry. Keep readable source wording consistent with the declaration; the build does not rewrite it. Other condition effects, such as Chilled's physical-check modifier, timed effects and automatic combat triggers, still need interpreter support before they can be automated.

## Equipment parameters

Armor settings declare Bulk's Dexterity/Strength penalty coefficients, the minimum armor AC, unarmored base AC and Slow's feet-per-point penalty. Weapon settings declare the default melee/ranged/shield abilities, Agile/Balanced/Effort/Overdraw abilities, base reach, Roman-numeral reach tiers and the Block DC base. Property names bind the current printed properties to those operations.

The attunement limit remains a warning, allowing an item-specific exception. Explicit inventory overrides and manual item powers retain their current behavior. Overdraw's unresolved interaction with ordinary ability damage remains a table ruling.

## Conditional feature bonuses

Optional declarations beside their owning source rules can use the existing equipment predicates under an effect's `equipmentRules`:

```yaml
effects:
  - add:
      equipmentRules:
        - source: Armor training
          when: armor
          effects: {ac: 1}
          upgrades:
            - level: 5
              effects: {ac: 1}
```

The enclosing automation declaration selects the feature or option as usual. Upgrade amounts are cumulative, and class-owned sources use their owning class's level. Removing ownership or unequipping the required equipment removes its contribution; inactive saved answers remain available for restoration.

| `when` | Required state |
| --- | --- |
| `armor` | Armor equipped |
| `no-armor` | No armor equipped |
| `light-or-no-armor` | Light armor or no armor |
| `medium-or-heavy-armor` | Medium or heavy armor |
| `heavy-armor` | Heavy armor |
| `shield` | Shield equipped |
| `no-weapons-or-shield` | Neither a weapon nor a shield equipped |
| `weapons-or-shield` | Weapon or shield equipped |
| `armor-and-rest-dice` | Armor equipped and rest dice available |

Supported numeric contributions are `ac`, `armorBlock`, `combatBlock`, `blockCheck`, `speed`, `strSave` and `dexSave`. `source` is an optional displayed label. Existing ordinary effects include armor reductions and `ignoreArmorSlow`; boolean effects combine with OR.

Eleven existing sources now use these declarations: Barbarian king, Martial skill, Armor training, Heavy armor training, Defensive training, Self defense training, Shifting step discipline, Bulwark, Dwarven sturdiness, Heavy hauling and Ironbeard. Their original selectors, option IDs and choice keys are unchanged. Existing adapters remain fallbacks for undeclared sources; a declaration bypasses its adapter to prevent double application.

## Selected sight and light sources

Source-local `automation.vision` records declare spatial facts without interpreting rule prose. Current feats use their root `vision` field, including ordinary `when` predicates for their validated choices; separate background abilities can each own local records. Attach a permanent benefit to its actual selected trait, feature or upgrade; a declaration on a parent does not select its children. Structured spell-upgrade items accept a narrow `vision` field beside their existing fixed effects. Repeated level-owned options can use existing level-qualified `automation_rules` selectors, reusing local YAML anchors for the same printed benefit.

```yaml
vision:
- key: darkvision
  kind: darkvision
  range: {mode: feet, feet: 30}
  operation: grant
  activation: automatic
```

Every record requires a unique local `key`, a named `kind`, an explicit `range`, an `operation` and `activation`. Ranges are finite nonnegative feet, `unknown` or `unbounded`; missing and perfect ranges never imply infinity. Ordinary grants combine by maximum. `extend` adds only to an existing base; `gain-or-extend` supplies its printed fallback if no base exists, or extends an existing base. Distinct selected occurrences contribute once each; repeated traversal of one occurrence does not duplicate its benefit.

An optional nonnegative `repeatFeet` belongs only to a finite automatic `grant`. It increases that declaration's effective grant for each additional legally selected occurrence, rather than extending a stronger unrelated source. Blind Oracle declares aura40 with `repeatFeet: 5` and echo120 with `repeatFeet: 20`; two selected upgrades give45/140, while character levels alone add nothing. The existing choice layout permits repeating only that upgrade within the printed choice allowance. Applied source terms retain their occurrence identities and effective ranges without carrying `repeatFeet` into consumers.

`manual` makes a capability available for explicit activation. Knowing a temporary spell, owning a transformation, or carrying a light does not activate it. Equipment sources require equipped positive quantity and retain the existing magical attunement gate. Costs, fuel, duration, transformation timing and opaque coverings remain manual. Torch, Lantern and Searing Lantern declare their printed total radii without an invented intensity split; a weapon property named `light` is not light emission.

Optional light `bands` are strictly increasing **outer radii**, contained by the total radius. Votive Gem's printed bright20 plus a further dim20 is total40, with bright20/dim40 boundaries; its level5 and level9 boundaries are30/60 and40/80. Its mutually exclusive tier records use ordinary character-level `when` predicates and one explicit manual `activationKey`. The emitted `activationId` then remains stable while the current tier's range changes. Other sources, selected occurrences and inventory copies retain separate activation identities.

`CharacterVision.derive(character, derived, catalog, metadata)` returns `automaticSenses`, `activatableSenses`, `lightSources` and `unresolved`. It adds optional `normalVision: false` while the currently eligible automatic `blind-oracle-echo` declaration owns the printed loss of ordinary sight; removing that source removes the flag. Current eligibility and selected answers govern projection; dormant answers grant nothing. Selected Permanent Darkvision upgrades grant60 feet by maximum, while base Lifesight casts remain manual. Explicit unknown/perfect and unbounded ranges remain unresolved for table entry.

The supported sense kinds are `darkvision`, `truesight`, `blindsight`, `echosight`, `tremorsense`, `lifesight`, `aurasight`, `heatvision`, `lowlight`, `scent`, `bloodsense`, `movement`, `woodsense`, `websense`, `etherealsight`, `mistsight`, `darksight` and `see-invisible`. Only darkvision, darksight, truesight, blindsight and echosight set `revealsTerrain`; other kinds describe their particular detection channel. Lowlight enhances dim-light perception rather than providing a darkness radius. Mistsight allows ordinary sight to see targets the GM marks as obscured by mist within range; it does not bypass square fog. Explicit `hearing`/`grounded` constraints retain their own channels. No automatic weather interpretation, wall penetration or manual-fog bypass follows from the kind name.

Capability provenance identifies the owning source, declaration and local key, plus the inventory binding where applicable. Compiled metadata is the current inventory; there is no separate authored source registry. This channel does not activate sources, spend resources or simulate time.

## Publication and limits

Python's list-compatible `CompiledCatalog` carries its validated `.configuration`, with scoped parsing/validation so one build's settings cannot leak into another. In the browser, `RulesConfig` exposes frozen values and the shared supported calculations. Both normal pages load it before their consumers; portable pages embed the same values and interpreter.

`data/catalog-manifest.json` publishes `configuration` (the hashed JavaScript asset) and `definitions` (the hashed JSON data). Another consumer can read `definitions` without evaluating JavaScript. The separate tabletop branch has not yet been migrated to these definitions.

Stable IDs for rename-safe content, remaining bespoke feat controls/grants, new condition operations, tabletop resource/size integration and local-editor invalidation between tabs remain separate work.
