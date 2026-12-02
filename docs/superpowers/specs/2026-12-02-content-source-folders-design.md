# Class folders and canonical creature families

## Intent and chosen structure

N wants to find and edit a rule without tracing imported files, duplicate statblocks or a replacement layer. The user explicitly chose one folder per class with `base.yaml` and separate subclass YAMLs. This is a new, finite source-organization request after the completed automation cleanup, not a reopening of that programme.

Class example:

```text
data/classes/occultist/
  base.yaml
  spellblade.yaml
  incanter.yaml
  schemer.yaml
  devotee.yaml
  shadow-mage.yaml
  soulsealer.yaml
```

The existing collection loader discovers these recursively. `group: Base class` and the existing class-specific archetype groups already establish the relationships. Keep reusable class lists, layouts, local mechanics and printed rules with their owners; do not add includes, IDs, manifests or a registration step. Occultist ritual supplements belong in its base file, and Spellblade supplements in its subclass file, as ordinary additional entries preserving their current identities.

For monsters, the coordinator's proposed default is one readable family YAML, such as `data/monsters/orcs.yaml`, `gnolls.yaml` and `goblins.yaml`. Variants stay with their family. Classifying source files is editorial organization; existing encounter themes remain independent browsing labels. Do not mix orcs, gnolls and goblins into a single source file. Do not create a combat taxonomy or infer mechanical properties from the family filename.

The user also explicitly chose creature-family browsing in the manual, retaining encounter themes as optional filters. Family cards, selection, breadcrumbs and previous/next navigation derive from the current source filename. The 18 embedded creatures use a clearly named summon shelf without being copied out of their owning source. The user's screenshot clarified the central concern: active Git filenames must describe useful creature groupings, not origin labels such as Chronica, Tarta, recovered or legacy.

## Approaches

- One large YAML per class: puts related content together but makes large classes harder to navigate. The user selected separate subclass files instead.
- One folder per class: selected. The existing links work across files, and a new subclass needs only an ordinary collection in that class folder.
- Retain imported monster files plus custom replacements: rejected for this request, because the current creature still has two apparent edit locations.
- One canonical family file: proposed and adopted as the implementation default. Materialize the published replacement into its creature's family. Keep original import evidence outside published `data/` and use staging for future importer output.

## Fixed scope and preservation

- All 92 current class entries: 12 base classes, 77 subclasses, two supplements and one overview; 15 old files become 12 class folders and 90 YAMLs.
- All 302 published creature profiles: 284 standalone definitions become canonical family entries. The 18 embedded spell/review-owned statblocks stay in their owning YAML. They must not be copied into standalone family files.
- Resolve all 69 current full replacements into their single active creature definition. Remove the active custom replacement layer. Preserve the old converted collections and original source snapshots outside published data, clearly labeled as reference/import evidence.
- Keep every printed rule, number, name, identity, option sequence, creature configuration, conversion note and source evidence. Preserve class source comments and original imported snapshot bytes. Intentional changes are source coordinates, global source-file traversal ordering, and removal of the obsolete compiled monster replacement target wrapper. Historic evidence strings may retain old paths; current edit instructions and operational targets must point to the active source.
- No changes to rules, damage, spell costs, class progression or game rulings. No save migrations or compatibility framework.

## Editing and imports

The browser must stop exporting a shared `custom.yaml` overlay as the repository workflow. A standalone creature export is its full owning family collection, including unchanged peers and their provenance. Changes across families remain distinct exports. New browser creatures choose an existing family file or a clearly named new-creature destination. Browser backup may remain separate from publishable source, with clear labels.

Family exports need the original typed values, because the reader's existing catalog treats rule notation as text. The build therefore generates typed source records from the actual owning YAML for the editor; authors maintain only that owning YAML. Unchanged peer values and nested evidence retain their native types. Ordinary unquoted provenance timestamps retain their lexical spelling at the JSON boundary. Source exports of renamed creatures reuse the existing local name-alias field so current named summon references still resolve, including creatures without authored IDs. Standalone file recognition agrees across the compiler, manual and editor, including ordinary `.yml` and underscore names.

An embedded creature belongs to its spell/review file. If the browser cannot safely reconstruct that complete owner file, export only the edited statblock for manual replacement in the owner's `summons` list, showing the owning source path. Do not invent a standalone duplicate or claim that a statblock fragment replaces an entire spell file.

Importer commands read preserved reference evidence and default to nonpublished staging, never silently overwriting hand-edited family files. Update source-specific validators and tests to distinguish historic import identity from the current canonical edit path. Generic override-format support is not itself a new cleanup task; no production collection should depend on it after this move.

## Completion

Provide short class/subclass and creature authoring instructions with actual examples. Verify all 1,930 entries and unaffected resolved character mechanics, allowing only the stated source-coordinate/order changes. Test nested new-class discovery and subclass linking, unique canonical creature ownership, separation of the three named families, safe complete-family export/import, embedded-statblock handling and staging defaults. Build, run the complete suites, review independently, check the browser, then commit and push. Stop at this scope.
