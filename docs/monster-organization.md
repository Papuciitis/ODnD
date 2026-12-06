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

Each standalone creature has one complete definition in its family file. Its current stats, actions, variants and optional configurations stay together. One readable `reference` links archived source notes. Orcs, gnolls and goblins are separate families. Do not edit an imported original and then maintain a second replacement in `custom.yaml`.

All current creature definitions, including spell summons and pending-review creatures, live in canonical family files. Spells use `summon_links`; they retain commands, costs, duration and creature modifications.

## Browse and edit

The Monster manual opens with creature-family cards. Their labels and counts follow the current family files automatically. Choose a family or use **Browse all**; family, creature type, CR and text filters work together. Monster-page breadcrumbs and previous/next navigation stay within the family. Spell creatures appear with their ordinary creature family.

Turn on **Newest additions** to browse the latest batches first, with descriptive headings, creature counts and dividers. The ordinary filters still work, and the selected sort applies within each batch. The URL keeps this choice when refreshed or shared. Turn it off to return to the ordinary display; choosing a Display option also leaves batch view. Entries without recorded batch membership appear under **Earlier additions**. Editing an existing creature does not make it a new addition.

**Theme / setting** remains an optional filter under **More filters**. Its `encounter_theme` stays beside the creature's rules. A theme is a suggestion for an encounter, without changing type, habitat, allegiance or stats. A family may span several themes, and a theme may include several families.

Outdoor habitats are **Forests**, **Jungles**, **Deserts**, **Grasslands & savannas**, **Mountains & highlands**, **Swamps & marshes**, and **Tundra & taiga**. These replace the broad Wilderness label. **Waters & shores**, **Dungeons & lairs**, **Settlements & roads**, **Magic & artifice**, **Elemental forces**, **Horror & hauntings**, and **Fiends & cults** remain available. These help plan encounters; creature families and types remain their own filters.

Use `encounter_theme: Forests` for one context or a short list such as `encounter_theme: [Forests, Swamps & marshes, Waters & shores]` when the creature fits all three. Creatures match either listed theme and count once in each, so theme counts can overlap. Keep most assignments simple and base overlaps on the creature's actual rules or source context. Habitats are encounter suggestions rather than exclusive ecological limits. Being an orc does not declare a gnoll alliance, a river creature need not be marine, and being a mage does not imply a dark bargain. Archived import indexes retain their historical labels; the canonical creature YAML determines its current themes.

To edit YAML, open the relevant family file and change that creature. To add a creature, append a normal named entry to the appropriate family, or create another ordinary monster collection with a useful family filename. The build discovers it without a registry. See [the creature authoring guide](../data/monsters/README.md).

Browser edits save locally. Export or save one complete family YAML to update the repository; this includes untouched creatures in that family. Other families need their own exports. New browser creatures choose a source family. Spell creatures use the same complete family export. Keep the spell itself as a link and its spell-specific rules.

## Import evidence

`reference/monsters/` holds old converted collections and original source snapshots. They are historical evidence, outside published `data/`, and do not compete with the current editable definitions. Routine editing requires no knowledge of Chronica, Tarta, recovered-source or legacy import filenames. Importer commands stage proposals for review rather than overwriting the authored family files.

`reference/monsters/provenance.json` holds the evidence linked by current creatures' `reference` fields. The compiler joins it for source panels and derives creature IDs without adding them to authoring YAML. Keep references fixed through renames and moves. `source_naming` and `source_template` remain live with their creatures, as do spell-specific profiles and all material configuration rules. Family exports preserve references and exact native current values; archived evidence remains in its linked file.

For a new addition batch, give each member's provenance record the same `source_addition_batch` object, for example `{"id":"grove-creatures","label":"Creatures of the old grove","order":17}`. Use a short descriptive label and a nonnegative integer order higher than previous batches (currently 16). The ID groups members; only the label and count appear in browsing. Keep the same label and order for all members, and retain membership through renames, moves and later edits. For an authored creature without an archived reference, this optional field may live beside its YAML stats. Do not derive batches from source publication dates or file modification times; leave uncertain history unmarked. Batch metadata does not change creature families, stats or rules.
