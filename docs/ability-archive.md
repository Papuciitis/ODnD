# Ability archive

Open [Ability archive](https://papuciitis.github.io/ODnD/index.html#section=ability-archive) in the compendium or follow the link from Pending reviews. Search the text, choose a group, and optionally narrow the results by type. The list opens in place for comparison. Choose Pages to open entries in the ordinary reader.

The archive holds ideas that have no active draft. A creature keeps its printed ability when the idea is archived. An archive entry never grants a character option, adds a spell, or starts a hex review.

## Adding an idea

Edit `data/ability-archive/creature-abilities.yaml` or add a YAML file beside it. Use this shape for a new file.

```yaml
section: ability-archive
entries:
- name: Trail markers
  group: During rest
  types: [Items, Terrain]
  description: During a rest, carve route markers from scraps of wood.
```

- Give each entry a name and a description. Keep the original conditions, costs, uses and recovery in the description.
- Choose one group from **Per rest**, **Per long rest**, **During rest**, **At will**, **At cost**, **At situation** and **Other**. A daily recharge can stay in Other. A day and a long rest need not coincide.
- Choose one or more distinct types from **Offense**, **Defense**, **Mobility**, **Terrain**, **Items** and **Magic**.
- When known, list the original creature names in `source_creatures`. Give the original ability name in `source_ability` if it differs. Use `idea` for an optional design note.

Move a loose concept out of the review queue when archiving it. Keep any active conversion with open questions in review. Preserve the old decision and source evidence in the review records and commit history. Run `python -m odnd.build` and check the new entry under its group and each type.
