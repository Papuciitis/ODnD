# Shared source selections and training

New content can select options from an existing rule list without copying it or registering a content name in code. These operations extend [character automation](character-automation.md).

## Select an existing option

```yaml
automation:
  choices:
    - key: additional-method
      label: Additional method
      type: core-option
      availability: catalog
      excludeOwned: true
      query:
        - entry: [classes, Base class, Alchemist]
          feature: Alchemy methods
          group: Choose features
  grants:
    - from: additional-method
      select: true
```

This example references an existing group. The compiler resolves its current group and option references during the build. Adding another supported feat needs its own YAML entry, not another handler. Renames can change current references before version 1; no identity registration or migration is required.

`availability: owned` is the default and requires the actual group to be owned. `catalog` explicitly permits borrowing an option before its original feature is available. The grant creates only its constrained bonus allowance, not the original feature's ordinary picks or other class benefits. Native follow-up grants remain subject to normal selection and ownership rules.

`excludeOwned: true` excludes exhausted ordinary picks while preserving a saved constrained pick when it moves between ordinary and bonus slots. Native repeat limits and prerequisite chains still apply. Removing one source deactivates only its grant; inactive saved answers remain available for restoration and backups.

An optional `excludeOptions: [Option name]` removes named options from this additional selection only. Each exact name must resolve to one option across the queried groups; unknown, duplicate or ambiguous names fail the build. The original owner’s list and every option’s native rules stay intact. Excluded saved answers become inactive. For example, Adversary’s extra Pursuant selection excludes Hex Discipline while ordinary Monk choices keep their own list.

Options that grant feats, directly or through follow-ups, are excluded by default. `allowFeatGrants: true` explicitly permits them, as required by Mixed elemental descendant's source list. Circular grants cannot authorize their own source. A `select: true` grant has one exact option per selected slot; it cannot multiply its count.

Expanded alchemy references the base tool/method lists and the explicit archetype upgrade lists. The generic parser also exposes the previously missing Alchemical discoveries, Specialized mycologists kit and Soulgem secrets II options. An explicitly available menu with no printed pick count has zero ordinary picks; borrowing a declared option does not invent an ordinary allowance or automate crafting costs.

## Borrow one part of an option

A source may expose restricted `facets` containing supported `effects`, `contextRules` and `notes`. Facets are metadata: exposing one does not replace the ordinary source's mechanics.

```yaml
mechanics:
  facets:
    blessing:
      effects:
        - add: {abilities: {str: 2}}
```

A `core-option` field can declare `project: blessing`. It borrows that facet without selecting the whole source option or granting its other parts. `projectWhen` controls the borrowed benefit while keeping its saved selection visible. Oathbound uses the existing recorded broken-oath condition to suspend its blessing and never grants the Sign.

Facets cannot hide choices, feat grants, resources or recursive facets. Clauses whose costs, timing or events are not yet represented remain explicit notes. Truth's illusion detection uses the declared `detect-illusions` roll circumstance. Justice reads the current Wisdom modifier through a generic scalar effect:

```yaml
effects:
  - target: weaponDamage
    amountFrom: {ability: wis, basis: modifier}
```

## Advance training

```yaml
automation:
  trainingProgressions:
    - key: armor
      proficiency: armor
      tiers:
        - id: light
          label: Light armor
          matches: [light armor]
          proficiencies: [light armor]
          requires: {ability: str, minimum: 12}
        - id: medium
          label: Medium armor
          matches: [medium armor, all armor]
          proficiencies: [medium armor]
          requires: {ability: str, minimum: 13}
      terminal:
        id: practiced
        label: Further training
        effects: {blockCheck: 1}
```

This is a schema example, not a new game rule. A progression identifies the highest existing matching tier and supplies the next declared proficiency or terminal effect. The shared resolver accepts ordered tiers, literal proficiency phrases, ability thresholds and validated effects. Armor/armour spelling and case are normalized; it does not interpret new rule prose.

Earlier declared training participates in later progression. Acquisition eligibility uses ability scores and training available at the granting level; a later class or the feat's own bonus cannot qualify an earlier pick. Repeated grants apply in stable chronological order.

Only sources explicitly declaring `rebase: current-class` recalculate their current benefit from later class training. Armor proficiency uses this printed exception while retaining its acquisition requirements. The rebased benefit checks current ability scores. Shield's terminal bonus is conditional on wielding a shield.

An optional `choice: {key: armor, label: Next armor training benefit}` retains Bounty hunter's historical `medium`/`heavy`/`block` selection. An answer that no longer matches the computed next tier becomes inactive without being deleted. Its existing combined heavy armor/shield outcome is preserved pending clarification of the printed “and/or” wording.

## Creature options

Monster `material_options` remain structured option definitions, shown directly in the statblock. Keep each option's `id` permanent; `aliases` accept older saved labels. A configured copy records IDs in `material_selection` and the editor preserves them through Save, export and preview, including inactive unavailable options. Supported numeric `effects` are explicit metadata, so renaming a material does not change its bonuses. Unrepresented effects remain fully visible text.

`material_configuration` declares `maxChoices`, `minimumCostGp` and `surcharges: [{count, gp}]`. The golem supplies its printed four-material cap and component estimate in data; other creatures do not inherit those rules. Missing prices remain unknown, while an explicit zero is a known free option.

This provides reusable option and configured-copy operations for a later general base-monster composer. It does not yet create a general monster-construction interface.
