# Editing creatures

Open the file for the kind of creature you want: `orcs.yaml`, `gnolls.yaml`, `goblins.yaml`, `dragons.yaml`, `undead.yaml`, and the other named families. Each creature has one complete editable entry. Variants belong with their family.

Files use ordinary collections:

```yaml
section: monsters
entries:
  - name: Example creature
    group: Example creatures
    meta: Medium beast
    cr: '1'
    ac: '12'
    hp: '15 (2d8 + 6)'
    actions:
      - name: Strike
        description: Write the complete tabletop attack rule here.
```

This is a format example, not an added game creature. Copy a suitable existing block for all the fields your creature needs, and keep its printed rules and supported optional configuration together. A new family only needs another `.yaml` file with this collection shape. The manual derives its family label from the filename; do not add a separate family registry. `encounter_theme` is an optional encounter suggestion, independent of the family.

Use a broad encounter theme rather than another species label. Write `encounter_theme: Wilderness` for one context, or use a short list when both contexts fit its rules:

```yaml
encounter_theme: [Wilderness, Waters & shores]
```

The browser discovers labels from creature YAML. Prefer the existing eight broad themes listed in [source organization](../../docs/monster-organization.md); new content does not need a registration file. Themes suggest useful encounters, without declaring habitats or alliances. In the editor, put each theme on its own line.

Spell-specific creatures and pending-review creatures also belong in these family files. Spells and reviews use `summon_links` by current name or ID. Keep each spell's duration, commands, costs and modifications in the spell; put base creature statistics here. A clearly labelled spell profile can accompany a differing converted reference profile on the same monster.

Browser **Source file** selection and family export use these same source files. A complete family export retains its untouched peers. Replace that family file and rebuild. A browser backup is for restoring browser work, not an additional published rule source.

Old import collections and source snapshots are under `reference/monsters/`. Importer output is review staging; it does not overwrite these hand-edited family files. See [source organization](../../docs/monster-organization.md) and [the editor guide](../../docs/monsters.md).
