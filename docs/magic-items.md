# Converted magic items

The Magic items section contains 303 items: 300 converted workbook items and three alchemical drugs from the supplied Shimmering Hollows document. There are 44 Common, 68 Uncommon, 76 Rare, 63 Very Rare, 48 Legendary, and 4 Artifact items. The displayed description is the playable Varis version. Original source text and conversion notes are collapsed reference material.

## Browse by category

All 303 descriptions have one reviewed primary category:

| Category | Items |
| --- | ---: |
| Weapons & ammunition | 110 |
| Armor & shields | 15 |
| Wearables & jewelry | 77 |
| Staves, wands & rods | 6 |
| Scrolls | 7 |
| Potions & consumables | 36 |
| Miscellaneous | 52 |

The opening page shows these categories with counts and example items. Category, rarity, item type, and text search work together; their selections remain in the page address. Rarity links and old rarity bookmarks still work. Results and entry breadcrumbs show the category, and Previous/Next stays within both the category and rarity collection.

Categories describe an item's primary use. Weapon attachments such as Protective Basket Hilt join weapons; finite doses and expendable powers such as Alchemical Reagent Set and Necklace of fireballs join consumables. Worn clothing, jewelry and implants join wearables. Reusable bags, tools and generators stay miscellaneous. Staff-type items join spellcasting implements even when they can also use Quarterstaff attacks. Origami Armor remains with armor despite its initial scroll form. These choices do not change an item's rules, equipment statistics, printed type, rarity, stable ID, or original workbook fields.

Each source entry stores its reviewed `category` key. **Edit this item** offers a Category dropdown; category edits are included in backups and source exports. Older browser edits and backups that lack this field inherit the current reviewed category while retaining their edited name and rules. The character sheet's equipment picker also offers **Magic category**, including **All magic items**, and searches category labels and common variants such as armor/armour and jewelry/jewellery.

All item sources live in `data/magic-items/`, separately from ordinary equipment and class or spell definitions. The six rarity YAML files are editable, tracked source files. Each item has a stable ID based on its workbook tab and row, so changing its displayed name does not break a magic-item inventory reference. Keep those IDs when editing.

The original workbook is preserved in `data/magic-items/source/Magic-item-generator.xlsx`. `source/workbook.json` is an exact cell snapshot of its six item tabs. The unrelated `covidsuds` tab is retained only in the original workbook and is excluded from the item snapshot and compendium. Run `python scripts/extract-magic-workbook.py` to reproduce the snapshot; this does not overwrite any converted rules.

## Conversion decisions

Dreamdust, Levitation Powder and Phasing Elixir retain their document prices of 30, 50 and 100 GP. Dreamdust is Uncommon, Levitation Powder is Common, and Phasing Elixir is Rare; these are assigned conversion values recorded on each item. Their dose, activation, durations and drawbacks are complete printed rules; effects and spending remain manual under the existing item conventions.

Each workbook item has a complete converted description, its source price and attunement requirement, original text, exact cell range, and a note explaining its conversion. The seven source rows without descriptions have newly authored playable effects identified in their notes. Initial prices and rarity assignments retain the workbook values rather than recalculating them from a different game's economy. You can edit the current name, price, rarity, and rules; the separate `source_*` fields preserve the original workbook values and remain unchanged in the page editor.

The separate Rules entries under **Magic items** state this collection's common attunement, activation, recharge, enhancement, Block, and item-casting conventions. They are newly adopted conversion rules for this collection. Specific item text takes precedence over these conventions.

Conversions use current Varis base equipment and maneuvers, Block and unblocked-strike triggers, Fatigue, rest dice, current conditions, and the campaign's casting system. Named current spells use their Varis definitions. Powers without an appropriate spell use a self-contained converted effect. Dawn and dusk recharge remain distinct from a one-day short rest and one-week long rest.

## Editing in the page

Open **Magic items**, choose an item, and expand **Edit this item** below its rules to change the converted text. Long descriptions use smaller paragraphs and emphasized mechanics while preserving the original wording and numerical values. Page edits are saved in this browser, so the item can be adjusted during play. Original workbook text remains available for comparison. Editing the page cannot directly commit a file to Git.

Open **Item tools** for backup export and import to move browser edits between devices. In an item's editor, open **Source tools** and export the complete source collection when an edit should become the shared rule, replace the corresponding file under `data/magic-items/`, rebuild, then commit that source file. Source export first validates and saves the current form, then includes all entries from that source file with their current edits. It uses JSON syntax that is also valid YAML. Keep the file's existing `.yaml` name.

Character equipment uses a converted item's `base_item`, explicit damage and property overrides, and `magic_bonus` for supported attacks, AC, and weapon Block DC. Mark required attunement before its magical statistics apply. Custom weapon type and group preserve the correct training requirements. Shield enhancements improve AC; any special Bash bonuses remain manual.

Newly added magic items use **Follow source** for their bonus. Source bonus edits then affect owned copies after the updated rules are loaded, including weapon attacks and armor/shield AC. Both the builder and saved sheet's equipment editor offer **Use my bonus** for an explicit local override; zero and negative overrides are retained. Switching from source to an override starts with the currently effective source value.

Older inventory records cannot distinguish a copied default from an intentional adjustment. They keep their saved value under **Keep saved bonus**. When that value differs from the current source, the equipment breakdown identifies both values; choose Follow source or Use my bonus explicitly. Backups preserve the choice as `magicBonusMode: source` or `override`, with no mode for untouched historical records. Attunement continues to gate magical bonuses in every mode.

Conditional bonuses, extra damage, charges, summons, curses, and timed powers remain explicit rules to resolve and track manually. Volantes Vitaelum and Pay to Win explicitly use manual attacks because their separate or variable bonuses do not fit the ordinary attack calculation. Read the description before activating a power.

## Validation

`tests/test_magic_items.py` reconciles all 300 source IDs, original names and prices, original descriptions, cell references, and source rarity counts against the snapshot, verifies current base-item references, and reproduces the snapshot from the preserved workbook. Converted names, prices, rarity and rules remain editable. Browser and equipment checks cover editing, import/export, stable item identity, and supported equipment calculations.
