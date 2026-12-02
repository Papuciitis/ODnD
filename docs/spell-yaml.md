# Editing spells

Find the spell in `data/spells/` or `data/draft-spells/`. Edit that entry, including its upgrades and spell-specific creatures, then rebuild. A new spell needs an entry in an existing collection or a new file with the same `section` and `entries` wrapper. No code change or registration step is needed for these supported fields.

This is an illustrative entry, not an added game rule:

```yaml
section: spells
entries:
  - name: Example spell
    id: arcane_example_spell
    group: arcane
    lvl: 0
    types: [Evocation, Cantrip]
    casting: Action
    components: Verbal, somatic
    duration: Instantaneous
    range: 30 feet
    effect: Put the full printed spell rule here.
    upgrades:
      meta:
        name: Upgrades
        id: upgrades
        desc: At 2nd, 5th, 8th, and 11th level, choose one upgrade.
      items:
        - name: First improvement
          id: improvement
          desc: Put this improvement's complete rule here.
          type: multi-2
```

`group` is `arcane`, `mystic`, `oath` or `occult`; `lvl` is the printed spell level, with zero for cantrips. The browser derives its cantrip/spell shelves from these fields. Hexes use `group: hex`, `hex_tier: minor`, `major` or `greater`, and their existing printed `lvl: 0`. Keep the actual `types` tags separately, even if an old tag disagrees with the shelf. Do not silently correct a game rule while rearranging fields.

Leave fields absent when the rule does not supply them. Optional `area`, `higher_levels`, costs, notes and other existing spell fields stay beside `effect`. Spell-slot improvements belong in `higher_levels`; existing Call order retains its equivalent prose-only upgrades section. Keep the actual timing and range wording.

## Upgrades

`meta.name` is the heading, and `meta.desc` is the introduction. Keep level instructions and automatic improvements there. Current cantrip pick schedules are derived from that introduction, so retain its complete wording when editing. An automatic improvement section can have `items: []`.

Each item has a short `name` and its complete `desc`. The picker and sheet show the rule text as well as the title. Choose the item's repeat permission explicitly:

| Type | Meaning |
| --- | --- |
| `solo`, or omitted | Take once. |
| `multi` | Take again whenever another pick is available. |
| `multi-3` | Take at most three times. Replace 3 with the printed cap. |

An optional `prerequisite_set` lists other item IDs that must already be held in this list. All listed prerequisites are required. An optional `exclusivity_set` lists items that prevent taking this particular option. These two items can be added after `improvement` in the example above:

```yaml
        - name: Advanced improvement
          id: advanced
          desc: Full rule, including the requirement and restriction.
          prerequisite_set: [improvement]
          exclusivity_set: [alternative]
        - name: Alternative improvement
          id: alternative
          desc: Full alternative rule, which prevents choosing Advanced improvement afterward.
```

Restrictions apply in the direction written. If A excludes B but B does not exclude A, a player may take A then B; B prevents any further A. To prohibit both acquisition orders, each item must list the other. The client remembers the order of current picks, including extra picks from other features. Removing an earlier prerequisite deactivates dependent picks; after buying it again, reselect those dependent picks.

Keep IDs short and on their own lines. Spell IDs identify entries; list IDs are local to the spell, and item IDs are local to the list. IDs can be omitted and generated during the build. When an item has an explicit ID, use that ID in its local references. A unique item name also works when that target has no explicit ID. There is no separate registry or requirement to preserve old saves.

Supported fixed `effects` can accompany an item, as Ward's death-save bonus does. Complex attacks, transformations and table judgments can remain readable descriptions; writing an upgrade does not require automating all of its consequences. An item without a description is skipped with a source warning. Repair the source rather than relying on an empty option.

## Creatures

Keep a spell-specific full statblock in its `summons` list:

```yaml
    summons:
      - monster:
          name: Example servant
          ac: '12'
          hp: '2d6 + casting bonus'
          actions:
            - name: Strike
              description: Full attack rule.
        notes: Spell-specific instructions for using this creature.
```

The build exposes the creature to the reader without creating a second editable definition. When the creature already exists independently in the manual, use its unique name in `summon_links` instead:

```yaml
    summon_links:
      - Name of an existing creature
```

A current creature ID is also accepted. Do not repeat an owned inline creature in `summon_links`; its link is generated from the block. The build reports unknown, ambiguous or duplicate targets.

V's original annotated [spell example](examples/spell_yaml_examples.yaml) is preserved as a reference. It includes placeholders and an intentionally broken option, so it lives outside published `data/`.
