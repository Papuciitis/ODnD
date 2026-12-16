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

Use a habitat or encounter theme rather than another species label. Write `encounter_theme: Forests` for one context, or use a short list when both contexts fit its rules:

```yaml
encounter_theme: [Forests, Waters & shores]
```

The browser discovers labels from creature YAML. Prefer the existing habitat and encounter themes listed in [source organization](../../docs/monster-organization.md); new content does not need a registration file. Use specific outdoor habitats instead of Wilderness. Themes suggest useful encounters without declaring exclusive habitats or alliances. In the editor, put each theme on its own line.

Spell-specific creatures and pending-review creatures also belong in these family files. Spells and reviews use `summon_links` by current name or ID. Keep each spell's duration, commands, costs and modifications in the spell; put base creature statistics here. When a spell's printed creature differs from a converted reference, list only those differences in a clearly named trait on the same monster. Shared statistics and powers appear once. Keep standalone reference inputs in Notes and omitted-parameter defaults beside the relevant power. Full historical profiles belong in the source archive, shown in closed source notes.

Imported creatures have one `reference` linking their source history in `reference/monsters/provenance.json`. Edit current stats and rules here; use the archive for original text, attribution and conversion evidence. The build restores those collapsed source panels and derives an internal identity from the reference. Keep the reference fixed when renaming, regrouping or moving a creature. Two creatures printed on the same source page have separate references with their original creature names appended.

New creatures need no reference or ID unless they have archived evidence or an explicit authored identity. Prefer the creature's current unique name in a spell's `summon_links`. Do not copy a generated ID from the website into YAML. Keep `source_naming` and `source_template` with the creature: they support name resolution and copying profiles. Active spell profiles, variants, Block rules and configurations remain beside the current stats.

Browser renames retain the prior title in `source_naming.previous_names`; spell links and same-family review builders resolve that title to the renamed creature. For a hand-authored rename, retain the previous title there or update its named links. Ambiguous names and repeated links still fail validation. A review builder's explicit source-file/group target must be updated if its creature moves to a different file or group.

The Geochemical Golem's nested material IDs identify selectable materials. Keep those IDs, full option effects, `material_configuration`, `material_rules` and any saved `material_selection` together. They have a different role from generated creature IDs.

Lesser Eidolon reuses those local option fields with `material_configuration.kind: upgrades`. Its options are upgrade checkboxes, with no material prices or four-material limit. Keep the fourteen named options beside its base profile and the granting rules in Behold, the Eidolon. The card labels its base form and statistics separately from the adjusted statistics and selected rules. Selecting upgrades changes this preview; permanent variants still use the normal editor and YAML export. Conditional effects and unspecified values remain printed rules.

Options with the same `exclusive_group` cannot be active together. Critter and Dire Eidolon both use `exclusive_group: eidolon:size`. Selecting one form replaces the other. Loading conflicting saved selections keeps one active and lists the other as inactive; clearing a form does not silently activate a saved conflict.

Browser **Source file** selection and family export use these same source files. A complete family export retains its untouched peers. Replace that family file and rebuild. A browser backup is for restoring browser work, not an additional published rule source.

Old import collections and source snapshots are under `reference/monsters/`. Importer output is review staging; it does not overwrite these hand-edited family files. See [source organization](../../docs/monster-organization.md) and [the editor guide](../../docs/monsters.md).
