# Authoring magic items

Edit the six rarity collections in `data/magic-items/`. The build generates the internal identities, resolves defaults and attaches historical source material. The character sheet keeps the same supported equipment calculations and printed special abilities.

## A readable entry

```yaml
section: magic-items
rarity: Common
attunement: 'No'
entries:
- name: The Hornbreaker Mace
  reference: DnD_Notes_Organized.xlsx / Items & Magic!L4:P4
  category: weapons
  base_item: mace
  price: 80 gp
  desc: |-
    On an unblocked critical strike, the target must succeed
    on a DC 12 Strength save or become Prone.
```

This abbreviated example demonstrates the format; the published item retains its complete wording. Put full rules in `desc`, using a literal block so paragraphs and punctuation are easy to edit. `|-` preserves text without adding a trailing newline; `|` retains one.

Set `rarity` once on the collection. An individual item can override it with its own `rarity`. `attunement` defaults to `No` and can likewise be overridden, including requirements such as `Yes, by a spellcaster`. The compendium's group follows the effective rarity; do not repeat `group` on each item.

Each entry keeps its name, price, reviewed category, any base equipment, full rules and meaningful mechanical overrides. Current category keys are `weapons`, `armor-shields`, `wearables`, `spellcasting`, `scrolls`, `consumables` and `misc`. Browse filters, counts and equipment pickers derive from these current entries.

## Equipment and special effects

Use `base_item` to name one ordinary weapon, armor or shield. It supplies its normal damage, properties, maneuvers, armor numbers and training. A normal Weapon/Armor/Shield type can also be inferred from that base. Keep an explicit `type` for an unusual role such as Staff.

Write only the fields that differ: for example `damage`, `properties`, `Base AC`, `block` or `protection`. `magic_bonus` retains its existing attack/armor behavior. `weapon_type` and `weapon_group` are explicit training overrides and remain beside the item's rules. Base references must identify one current item unambiguously.

The sheet calculates supported attacks, damage, AC, Block and attunement effects. Owned items can follow the source bonus or use a player override. Shield enhancements improve AC; special Bash bonuses remain manual. Conditional damage, charges, summons, curses and timed effects remain printed rules to resolve at the table. `manual_attack` still marks items whose unusual attack cannot use the ordinary calculation.

Named current spells, conditions, rest dice, Fatigue, Block and weapon rules retain their current definitions. Dawn and dusk recharge remain distinct from the one-day short rest and one-week long rest. Specific item text takes precedence over the shared conversion conventions in `data/magic-items/conversion-rules.yaml`.

## Original sources and IDs

Imported items keep one `reference`: their readable original source coordinate. The full original descriptions, original names/prices/rarities/attunement and conversion notes live in `reference/magic-items/provenance.json`. The build joins them to that reference for the collapsed source comparisons. Renaming or changing an item's current price or rarity does not change its historical evidence.

Keep the reference when renaming an imported item. An unknown reference is a source error, not permission to discard its history. A newly authored item without external evidence can omit `reference`.

Internal item IDs are generated during the build. Imported identities derive from their reference and remain the same when the displayed name, rarity or file location changes. An original item without a reference derives its identity from its current rarity and name. An optional short explicit `id` is available for a deliberate author-defined identity; ordinary imported entries need none. No identity registry or registration command is required. Pre-version-1 save migrations are outside this authoring change.

This first conversion regenerates the former handwritten IDs. Older saved magic-item links may need reselecting once; subsequent imported-item renames retain the reference-based identity.

The original 300-row workbook and its reproducible cell snapshot remain under `data/magic-items/source/`. `scripts/extract-magic-workbook.py` reproduces the snapshot without overwriting current rules. Other document and spreadsheet evidence is retained in the provenance archive.

## Browser edits and source export

Open an item and expand **Edit this item**. Change its name, the single Rarity control, category, price or printed rules. Source references, historical evidence and conversion history are read-only comparisons. Changes save in the current browser; the page does not commit Git files.

**Item tools** exports/imports browser backups as JSON. These backups contain runtime identities and complete edited records for the browser.

For shared source changes, use **Source tools → Export source file** inside an item's editor. It first saves the current form, then downloads every item from that owning source in readable YAML. The export keeps collection defaults, original evidence references, explicit exceptions and literal rule blocks. Generated IDs, attached archival text and generated summon-link IDs stay out of authoring files. Replace the matching rarity file, rebuild and commit. The referenced archive remains with the project.

Browser renames and per-item rarity edits retain the owning file's defaults; exported exceptions preserve the edited result on rebuild. Explicit author IDs remain explicit. Ordinary generic collections without compact defaults remain supported by the general source loader.

## Validation

Compiler tests cover defaults, overrides, evidence references, generated identities, inferred equipment types and source errors. Workbook tests independently reconcile all 300 original rows and exact original text against the preserved snapshot. The current authored inventory is checked without a fixed catalog total.

Browser tests cover editing, backups, exact YAML readback, preserved source comparisons, source exports, equipment training and supported calculations. Migration checks compare every active rule and original evidence mapping, all item counts and the character-sheet metadata; removing copied base values must leave derived equipment behavior unchanged.
