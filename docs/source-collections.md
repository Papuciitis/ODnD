# Readable source collections

Published YAML uses the same collection shape at any filename:

```yaml
section: feats
entries:
  - name: Example feat
    requirements: []
    description: Full printed rules go here.
```

This is a format example. Adding another file needs its `section` and `entries`, without a filename handler or registration step. Existing source paths remain useful for navigation and evidence, but do not determine the rule's type.

A file can hold a list of these same collections when related material belongs together. `weapons.yaml` contains its item records and its property/maneuver glossary this way:

```yaml
- section: items
  entries:
    - name: Example weapon
      group: Catalog weapon family
      details:
        group: Rule-level training group
        damage: Printed damage expression
- section: weapon-rules
  entries:
    - name: Example property
      group: Properties
      details: Full printed property rules.
```

`name` and `group` outside `details` identify the compendium entry. The optional `details` holds the rule's own mapping or text, including its own `name`/`group` fields when necessary. Use either flat rule fields or nested `details` in an entry; mixing them is rejected. This keeps weapon catalog families distinct from their training groups without renaming either one.

Creature statblocks require a mapping of their fields. Embedded summon statblocks and complete monster replacement entries use the same name/group/details separation as ordinary entries.

Monster collections can carry the existing targeted `monster_overrides` beside `entries`, including inside a list of collections. Spell-specific summons still belong inside their owning spell entry. Ordinary independently authored shared creatures can remain references.

Keep `encounter_theme` on the creature or embedded summon itself. It is an editorial browsing suggestion, not a habitat restriction or stat effect. Imported statblocks retain their existing editable theme when regenerated. A targeted replacement supplies its own complete fields, including its chosen theme.

The global `rules-config.yaml` is typed game configuration, rather than a collection of compendium entries. Current geomancy decisions and proposed conversions are inline in their source entries. There is no separate snapshot-directory loader or encounter assignment registry to update.

See [content authoring](content-authoring.md), [feat requirements](character-prerequisites.md), and [class-list layouts](character-choice-layouts.md). Build after editing, and inspect any source-local validation error before publishing.
