# Creature families and editing locations

Current creature files describe what is inside, rather than where an import came from. For example:

```text
data/monsters/
  orcs.yaml
  gnolls.yaml
  goblins.yaml
  dragons.yaml
  undead.yaml
  ...
```

Each standalone creature has one complete definition in its family file. Its stats, actions, optional configurations and source notes are together. Orcs, gnolls and goblins are separate families. Do not edit an imported original and then maintain a second replacement in `custom.yaml`.

The 18 spell/review-owned creature blocks stay in their owner's `summons` list. Their appearance in the manual is a generated index, not another YAML definition. There are 284 standalone definitions and 302 total published profiles.

## Browse and edit

The Monster manual opens with creature-family cards. Their labels and counts follow the current family files automatically. Choose a family or use **Browse all**; family, creature type, CR and text filters work together. Monster-page breadcrumbs and previous/next navigation stay within the family. Embedded creatures appear on the **Spell summons** shelf.

**Theme / setting** remains an optional filter under **More filters**. Its `encounter_theme` stays beside the creature's rules. A theme is a suggestion for an encounter, without changing type, habitat, allegiance or stats. A family may span several themes, and a theme may include several families.

To edit YAML, open the relevant family file and change that creature. To add a creature, append a normal named entry to the appropriate family, or create another ordinary monster collection with a useful family filename. The build discovers it without a registry. See [the creature authoring guide](../data/monsters/README.md).

Browser edits save locally. Export or save one complete family YAML to update the repository; this includes untouched creatures in that family. Other families need their own exports. New browser creatures choose a source family. For an embedded creature, export its statblock fragment and replace the existing mapping in its owner's `summons` list; keep the rest of that spell/review file.

## Import evidence

`reference/monsters/` holds old converted collections and original source snapshots. They are historical evidence, outside published `data/`, and do not compete with the current editable definitions. Routine editing requires no knowledge of Chronica, Tarta, recovered-source or legacy import filenames. Importer commands stage proposals for review rather than overwriting the authored family files.
