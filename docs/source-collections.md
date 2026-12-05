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

Current feats live together in `data/feats.yaml` with root bonuses, choices and repeat rules. Their source fields compile to the shared current character mechanics; no authored `automation` compatibility form is retained. See [feat authoring](feat-yaml.md).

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

Magic-item collections can additionally declare `rarity` and an optional default `attunement`. Their entries inherit those values and use individual overrides only when needed. The build supplies their compendium group, internal identity and linked source history. See [readable magic-item sources](magic-items.md).

`name` and `group` outside `details` identify the compendium entry. The optional `details` holds the rule's own mapping or text, including its own `name`/`group` fields when necessary. Use either flat rule fields or nested `details` in an entry; mixing them is rejected. This keeps weapon catalog families distinct from their training groups without renaming either one.

Creature statblocks require a mapping of their fields. Embedded summon statblocks and complete monster replacement entries use the same name/group/details separation as ordinary entries.

Classes live in `data/classes/<class>/base.yaml`; subclasses live in that same folder in their own YAMLs. Their existing class-specific archetype groups connect them to the base class. See [the class guide](../data/classes/README.md). Files use the ordinary collection shape above and need no registration or include directives.

Current standalone creatures live once in `data/monsters/<family>.yaml`. Spell-specific creatures also belong in these family files; spells and pending reviews reference them only through `summon_links`. Edit that canonical definition directly; original import collections and source snapshots are reference evidence under `reference/monsters/`. The lower-level `monster_overrides` format remains available for isolated tooling, but the published creature sources do not use a custom replacement layer.

An imported creature's `reference` links typed historical evidence in `reference/monsters/provenance.json`. The build attaches it and derives creature identity before resolving summon links. Keep current spell/copying profiles and material configurations in the creature file, including their meaningful nested IDs. Complete family exports retain compact references and native current rule values. See [creature authoring](../data/monsters/README.md).

Keep `encounter_theme` on the canonical creature itself, as one broad label or a short list of relevant labels. It is an optional browsing suggestion, not a habitat restriction or stat effect. The manual's main family groups follow the canonical source files; encounter themes are an independent filter and a creature can match more than one. Importers retain these current source-owned values when staging proposals; archived theme fields remain historical evidence rather than a second current registry.

The global `rules-config.yaml` is typed game configuration, rather than a collection of compendium entries. Current geomancy decisions and proposed conversions are inline in their source entries. There is no separate snapshot-directory loader or encounter assignment registry to update.

See [content authoring](content-authoring.md), [feat requirements](character-prerequisites.md), and [class-list layouts](character-choice-layouts.md). Build after editing, and inspect any source-local validation error before publishing.
