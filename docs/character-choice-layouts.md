# Optional class-list layouts

For a printed skill tree, add `view: skill-tree` beside its section's `name` and `rules`, or its `intro` and nested `skills`. Existing named, indented skill bullets and full rules in `body` remain supported. Fighter's Fighting skills uses an `intro` and nested `skills` list, with each rule, bonus and child skill together; see [editing Fighter skills](fighter-skill-authoring.md). Both forms generate the same connected columns and disclosures from the hierarchy used by the builder. No coordinates or second list are needed. Columns show prerequisite steps, not class levels; the view does not change builder choices or allowances. Flat printed lists use `intro` and `options`, preserving their original grouping; see [editing class abilities](class-ability-authoring.md).

Keep the complete rule in its class or archetype YAML. Put `choice_layout:` beside the feature it describes when its printed list needs a small annotation for the character client. The build obtains the owner, feature and level from that location. You do not need a second record repeating its heading elsewhere in the entry.

## Describe a printed list

```yaml
sections:
  - name: Printed feature heading
    intro: |
      Choose two upgrades from this list.
    options:
      - name: First option
        rules: Its full printed rule.
      - name: Second option
        rules: Its full printed rule.
    choice_layout:
      groups:
        - label: Choose features
          count: 2
          bullets: true
```

This is a format example, not a game rule. `bullets: true` accepts named bullets and plain sentence options. Without it, a group keeps the ordinary parsed options with the same label. The listed groups are the feature's complete native menu; ordinary ability-score improvement controls remain separate. A missing or ambiguous feature, group or option fails the build.

Put an option's `bonuses` or advanced `automation` beside its own `rules`, as described in [editing class abilities](class-ability-authoring.md). The build resolves it after applying the layout, including nested and automatic lists. The older feature-local `option_automation` map remains accepted when restoring a backup; current class options keep those declarations with their printed text.

The layout normally applies to the feature where it is written. `allLevels: true` applies it to that heading's recurring grants. A source section may have `level: 6` beside `name` and `rules` when its feature level cannot be read from the printed wording. Mycologist uses that field without rewriting its malformed sentence.

Inside an existing `lvl 1` block, the local layout and ordinary bonuses belong to that level. Mentioning a later improvement in the printed text does not grant the original bonus again. Use `allLevels` when the layout should intentionally apply across the heading's recurring grants.

For a feature written as a single text value inside a level's named features, wrap that value with `rules:` and put `choice_layout:` beside it. Both forms keep the original printed rule intact. Existing relative declarations remain available for cases whose source location is ambiguous; ordinary edits can use the local form.

`countByLevel: [{level: 9, count: 2}, {level: 10, count: 3}]` supplies a native class-level schedule. Levels must be unique and increasing. `repeatLimit` sets a whole group's repeat limit; `repeatLimitByOption` maps an exact option name to its level/count schedule. Bard and Shadow mage provide examples. Put normal passive benefits in existing automation declarations.

## Reuse local text and prerequisites

- `section: Another heading` with `bullets: true` reads the list from another section of the same entry. Wildshaper uses this for its separate printed list.
- `nestedUnder: {group: Choose features, option: Parent option}` reads that option's child bullets and gates the child list on its parent. `onlyChoice: true` requires that parent to be the sole main choice. Fool and Cantrip mastery provide examples.
- `branchesFrom: {feature: Earlier list, group: Choose features}` reads one layer of prerequisite headings and their child options. Each heading must identify its earlier option. Stormblade and Scholar use this form.
- `automaticFrom: {feature: Earlier list, group: Choose features}` with `bullets: true` and an explicit `matches` map connects each current upgrade name to an earlier option name. It uses the existing automatic group operation; the character must own the later feature. Cross-owner references include `entry: [classes, Base class, Sorcerer]`. Warmage, Ascendant and Ascended sorcerer provide examples.

These are ordinary current-choice relationships. They do not model arbitrary transformations, casting events or past gameplay. Keep exceptional spell alterations and unclear correspondences as printed rules and player records.

## Add a route to an earlier list

A group's `options` appends short literal options to its existing menu, or creates the menu when there is no printed list. Each has `name` and optional `details`; details default to the name. Put its supported mechanics in that option's `automation:` field:

```yaml
options:
  - name: One extra earlier upgrade
    automation:
      baseGrants:
        - target: {feature: Earlier feature heading, group: Choose features}
          count: 1
```

The source and destination names express the actual rule relationship. The option's own owner, feature and group come from where it is written. The route and the local options share the same group count. Spellblade, Soulgem secrets II and Wildmage traits III provide existing examples.

Literal options can carry `cappedAbility: {ability: str, amount: 1, maximum: 24}` for a supported capped increase. Barbarian's three physical ability options keep those values beside their source rule. The cap applies to that increase; it does not reduce a score raised by another source.

`asiAlternative: 2` offers the group's two-pick alternative to a normal improvement. `bonusAlternative: parentClass` offers an alternative to the parent class's separate bonus pick. Ki channeler and Wildshaper provide the existing examples. The native allowance, alternative grant and other class benefits remain distinct.

## Keep optional pairs together

`paired: true` on each of a layout's two groups makes them a pair. Each side needs a positive allowance at every authored level and an actual completed choice before either side applies. A layout-level `optionalPair: {label: ..., option: ..., details: ...}` supplies the visible opt-in wording. `copyFrom: {feature: Mark & reward, group: Reward}` reuses the original options and their mechanics with independent current answers. Occultist uses these fields for its original and later optional mark/reward pairs; it does not repeat all their automation declarations.

Borrowing a native option retains only the reachable choice and its supported follow-ups, without granting an archetype's whole package. Automatic lists are not ordinary borrowable menus. See [shared source selections](character-shared-selections.md).

## Link a reader supplement

```yaml
related_entries:
  - [classes, Additional class features, Occultist ritual options]
```

A single source declaration links both directions after building. References use current section, group and name; missing targets fail validation. No reader name map or separate link registry is needed.
