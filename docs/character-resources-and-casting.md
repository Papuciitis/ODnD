# Declared resources, paid rolls and casting

These operations extend [character automation](character-automation.md) and [contextual rules](character-context-rules.md). A new source using them needs only its YAML declaration; the sheet does not check the content's name.

## Uses and paid rolls

This authoring example combines a source-owned use, a rest-die payment and a bonus die:

```yaml
automation:
  resources:
    - key: focus
      label: Focus uses
      maximum: 2
      restoreOn: [long]
  actions:
    - key: focused-check
      label: Focused check
      costs:
        - resource: {kind: declared, key: focus}
          amount: 1
        - resource: {kind: restDice}
          amount: 1
      roll:
        match:
          all:
            - {field: roll.kind, equals: skill}
            - {field: roll.ability, in: [int, wis, cha]}
        effects:
          rollDice: [{count: 1, sides: 6}]
```

Resource and action `key`s are permanent identifiers within the owning source. Their runtime IDs include the actual granting occurrence, so repeated feat copies and independent grants do not share counters. Renaming a label does not refill a pool. Keep source IDs and keys stable.

Resources support a nonnegative integer `maximum`, a label, `restoreOn` containing explicit `short` and/or `long` events, and optional ordinary `when`. Printed “per rest” declarations list both events; “per long rest” lists only `long`. Recovery resets active matching pools. Removing a source preserves its spent history, including spending above a temporarily reduced maximum; re-adding it cannot refill it. Inactive pools are not restored by resting.

Actions support a label, costs, a `roll` match/effect record, optional `when` and optional notes. The current cost adapters are the source's declared pool and the existing rest-die pool; neither creates another copy of a balance. Duplicate debits are combined before affordability is checked. Costs are positive integers. The roll benefit can use advantage/disadvantage, flat bonuses and literal bonus dice. Bonus dice have integer count/sides and optional sign; results retain the rolled faces and source breakdown.

On the sheet, select Use for the desired benefit, then choose a qualifying roll. No resources are spent by selection or by opening the context dialog. Unknown context, a conflicting roll mode without a ruling, cancellation, stale state, insufficient resources or a roll-generation error leaves the character untouched. Valid resolution returns one roll and one payment commit; an unsuccessful game check still spends its costs. A spell attack and selected paid benefit pay their combined costs atomically.

Declared pool cards show current/maximum uses and manual Spend/Recover controls. A new tracker with no spending history starts full; adjust it if uses were previously tracked outside the app. Short/long rest buttons also apply declared recovery. Ordinary HP, spell slots, manual resources, fatigue, overrides, backups and conflict copies retain their existing models.

## Casting choices and explicit alternatives

`grantSpell.resourceByChoice` maps a saved fixed single choice to `restDice`, `free`, `manual` or `classSlots`. A missing/unmapped choice cannot cast. `classSlots` also declares permitted pool kinds; `[occult]` uses real owned Occult slots, regardless of which casting class is currently selected.

`manualAlternative: true` explicitly permits a printed alternative cost to a resource cast. Without it, an exhausted rest-die path offers no paid manual bypass. Infernal magic, Forbidden magic, Waeld-soul and Arcane insight declare their printed alternatives. These manual alternatives require resolving all of their printed costs; the label is not a free cast.

`skillChoice` reads one selected canonical skill as the casting modifier, using ability modifier + skill rank × proficiency + current skill bonuses. It is mutually exclusive with ability selectors. Spell cards and actual attack rolls read the live grant, so changing a skill or method updates old saved spell rows without replacing their IDs.

`levelByChoice: {choice: song-mode, levels: {cantrip: 0, spell: 1}}` gives one spell field conditional exact levels. Its historical key and inactive answer stay intact across modes. `excludeSchools` filters structured school tokens. A semantic restriction such as “does not deal damage directly” or “is not a healing spell” needs an explicit confirmation until the catalog has audited structured facts for it. Firbolg and Latent power bind that confirmation to the selected spell's ID; changing the spell cannot reuse it for another spell.

Class-specific capacity effects can declare a `castingClass` entry reference. The three Occult capacity feats target the owned Occultist caster, including when a Wizard or another class supplied the feat picker. This affects casting capacity/learning budgets without moving other passive bonuses between class resource pools.

## Older saves and source coverage

`storage: featBenefits` is a narrow compatibility backend for one fixed select field. Occult gnosis and Madness magick retain `build.featBenefits[entryId]`, including blank positions and excess inactive answers. Editing that control writes back to the same array; it does not copy values into ordinary per-source choices. New content should normally use the default storage.

Tiefling retains `learn-cantrip`, `casting-ability` and `racial-upgrades`. Infernal magic extends that owned trait list through a resolved grant, so its obsolete arbitrary `cantrip` answer stays saved but cannot upgrade an unrelated cantrip. Latent power, Firbolg spiritsong, Occult gnosis, Occultist knowledge and Extra occult casting retain their original keys and spell identities.

The paid-roll migration includes Human Striving Nature, Firbolg Know other, Will to power, Authoritarian, Gambler, Merchant, Laborer, Eladrii descendant, Half-elf Talented and Diplomat. Talented has three separate d3/d4/d6 counters. Only the declared check benefit executes; other clauses still follow their full source text.

Battle scars records the historical count rather than inferring battles. Madness magick records the actual learning sacrifice rather than deleting an arbitrary spell. Combat experience uses active class/archetype counts. Oaths of might uses the owned oath group and the recorded broken-oath condition. Remaining rerolls, durations, automatic refunds, unrelated resource adapters and unclassified damage/healing eligibility are listed in the [remaining work](automation-remaining-work.md).
