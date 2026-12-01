# Shared roll and damage rules

New content using these operations needs its rule text and `automation:` in the same YAML entry. The compiler and sheet do not register or recognize the entry's name. Existing-source migrations live in automatically discovered files under `data/character-automation/`; they use the same schema.

The engine applies declared facts and operations. It does not interpret prose. The existing stable-ID registration command still records a new entry's save identity; this is generated data maintenance, not a content-specific implementation.

## A composable example

This is an authoring example and a test fixture, not a game feat:

```yaml
automation:
  contextRules:
    - label: Object-breaking benefit
      match:
        all:
          - {field: roll.kind, equals: attack}
          - {field: target.kind, in: [object, structure]}
          - any:
              - {field: target.magical, equals: false}
              - {field: actor.level, minimum: 6}
      effects:
        advantage: true
        damageMultiplier: {factor: 2, scope: total}
```

Before level 6, a known nonmagical object qualifies. At level 6, magical status no longer limits the benefit. A creature does not qualify, including a construct creature. An unknown target kind is unresolved. Before level 6, unknown magical status is also unresolved; negating an unknown fact cannot turn it into a nonmagical fact.

Changing the label or adding another entry with this declaration requires no interpreter change. Other entries can combine the same predicates with different bonuses or effects.

## Rules, facts and effects

Each `contextRules` record has `match` and `effects`, plus optional `label`, `when` and `scope`. `when` uses the ordinary character conditions, including active choices and character/source level. This permits an effect to follow a selected element or another stored decision. Unmet prerequisites or inactive source choices remove the rule from resolution without deleting saved answers.

A match combines `all`, `any` and `not`. A leaf names a `field` and uses `equals`, `in`, or numeric `minimum`/`maximum`. On a list field, `equals` checks membership and `in` checks any overlap. Empty context lists explicitly mean none apply. Missing or invalid facts remain unresolved. Unknown field paths and unsupported operations fail compilation.

| Facts | Supported fields |
| --- | --- |
| Roll | `roll.kind`, `roll.ability`, `roll.skill`, `roll.tags` |
| Attack | `attack.mode`, `attack.inventoryId`, `attack.entryId` |
| Target | `target.kind`, `target.magical`, `target.attended`, `target.size`, `target.creatureTypes`, `target.distance`, `target.tags` |
| Actor | `actor.level`, `actor.abilities.str/dex/con/int/wis/cha` |

Roll kinds are `ability`, `skill`, `save`, `attack`, `initiative`, `block` and `death-save`. Attack modes are `melee`, `ranged`, `thrown`, `unarmed` and `spell`. Target kinds are `creature`, `object` and `structure`. Booleans must be true or false. Tags are explicit circumstances supplied by the player, such as fear, smell or disease; the engine does not guess them from a spell's wording. The sheet offers the relevant declaration's values as suggestions, so new tags need no UI code.

| Effect | Declaration |
| --- | --- |
| Advantage | `advantage: true` |
| Disadvantage | `disadvantage: true` |
| Flat roll modifier | `rollBonus: 2` |
| Bonus dice | `rollDice: [{count: 1, sides: 6}]`; optional `sign: -1` subtracts the rolled bonus |
| Flat outgoing damage | `damageBonus: {amount: 1, type: fire}`; type is optional |
| Multiply total outgoing damage | `damageMultiplier: {factor: 2, scope: total}` |

Matching roll bonuses add once. Advantage rolls two d20s and takes the higher face; disadvantage takes the lower. The inspected game sources supply no general cancellation/stacking rule, so simultaneous advantage and disadvantage require an explicit table ruling. Multiple damage multipliers likewise require a ruling rather than silently multiplying or discarding them.

Damage resolution starts with the normal damage total entered by the player, adds the contextual bonuses, then applies the declared total multiplier. Its result is before target reductions and resistances. It does not subtract anyone's HP. Enter normal damage without bonuses that this resolver is about to add. The typed additions and multiplier appear in the result breakdown; dice-only multiplication and separate damage-instance rules need their own supported operation.

## Active sources and sheet use

Declared active feats, ancestry/class/archetype features and backgrounds supply their rules through the shared character plan. Conditions use exact current entry IDs or canonical/display names. Unrecognized free text remains manual. Equipment rules require an equipped, nonzero-quantity inventory row; required attunement must be active.

For a weapon-specific item benefit, declare `scope: item` on the context rule. It binds to that inventory instance's attacks. An actor-wide equipped-item benefit can retain the default `scope: actor`. Demolisher's doubled-object damage uses item scope, so another equipped weapon cannot borrow it.

Ordinary rolls stay one click when all relevant facts are known. A relevant unresolved condition opens a context dialog; the player can supply facts or roll using only known facts, with unresolved sources identified in the result. The sheet's Roll options control can open that dialog deliberately. Generated attacks also offer Resolve damage. Fatigue, spell/attack overrides, existing casting costs and spending are preserved.

## Current coverage and boundaries

The first contextual migration includes Farsight, Shielded mind, Righteousness, Elemental sigils, Dwarven fortitude, Snout, two Shadowling origins, Barrier-breaker, five backgrounds, eleven conditions and Demolisher. Only the explicitly declared portions execute. Printed actions, resource costs, durations, immunities, movement restrictions, critical effects and other clauses still follow their full source rules.

The 13 accompanying basic-feat migrations cover recorded decisions, fixed class-list grants, ability bonuses, conditional AC and repeat metadata. Bard Martial skill now declares its existing weapon-group picker as well as its combat Block benefit, fixing an earlier incomplete declaration.

This resolver is a shared layer for rolls and outgoing damage. [Declared resources and casting](character-resources-and-casting.md) now add paid and limited-use roll benefits, bonus dice and combined spell choices. Event-driven refunds, timed effects and reroll history still need their own shared operations.
