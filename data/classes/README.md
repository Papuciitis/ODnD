# Class sources

Each class folder has a `base.yaml` for the base class and a YAML file for each subclass. The shared [class overview](overview.yaml) sits above the class folders.

Class sections, features and choices start with `name`, with their rule text in `rules` and supported bonuses beside it. See [editing class abilities](../../docs/class-ability-authoring.md) for flat/grouped options, whole features and advanced controls, and [editing Fighter skills](../../docs/fighter-skill-authoring.md) for prerequisite trees. All 90 pre-conversion YAML files are backed up under `reference/classes/before-name-first-2026-12-05/`, outside published rules; earlier class and Fighter backups remain available too.

For a new class, create a folder using a lowercase name with hyphens between words. Start `base.yaml` with `section: classes` and an `entries` list. Give the base entry the class name and `group: Base class`, then add its printed rules and progression. [Fighter base](fighter/base.yaml)

For a new subclass, create a file named for the subclass in its parent class folder. Use the same collection shape and set the entry's `group` to the base class name followed by ` archetypes`. The loader finds these files recursively, and the group links the subclass to its parent. Keep the existing group text when editing a subclass. Spellblade uses the accepted singular `Occultist archetype`. [Marksman](fighter/marksman.yaml) · [Spellblade](occultist/spellblade.yaml)

Keep printed options, their choice layouts, and supported mechanics in the YAML that owns the feature. When published rules have a linked supplement, keep it as a separate entry in the same file. Occultist ritual options follow the base class entry, and Spellblade art and exploit options follow the Spellblade entry. [Class-list layouts and supplement links](../../docs/character-choice-layouts.md) · [Occultist base](occultist/base.yaml) · [Spellblade](occultist/spellblade.yaml)
