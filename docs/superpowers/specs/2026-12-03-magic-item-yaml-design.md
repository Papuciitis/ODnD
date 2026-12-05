# Readable magic-item YAML

The user approved trying the proposed source cleanup after confirming that the character sheet would keep working, and explicitly authorized multiple agents. Keep the six rarity files, all 332 items and every game rule. This is a separate requested authoring change after the earlier cleanup stop condition.

## Authoring format

Each collection has `section: magic-items`, `rarity: Common` (or its existing rarity), and optional `attunement: 'No'` as a default. Entries use `name`, one human-readable `reference` to original evidence, reviewed `category`, price, current rules in a literal `desc` block, and meaningful mechanical overrides. Rarity and attunement appear per item only when different from the collection default. Base equipment supplies its normal profile; retain genuine overrides, including custom weapon training.

Internal IDs and repeated `group` fields disappear from published authoring YAML. The build supplies runtime IDs from the source reference (or current rarity/name for an original item without a reference). An optional explicit short `id` remains available for an unusual author-defined identity. No compatibility or migration registry is required.

## Evidence

Move `source_*`, `original_*` and `conversion_notes` into `reference/magic-items/provenance.json`, outside published data. Its `entries` list contains the complete preserved mappings, uniquely addressed by their existing `source_ref`. Live `reference` values reuse those readable source coordinates; do not create an additional identity ledger. The build restores this material to the existing collapsed source comparisons. Unknown references fail with the owning item/file in the error.

## Compiler and browser contract

The compact format is selected by a magic-item collection's `rarity` header; ordinary generic collections keep their existing format. `source_records` applies collection rarity/attunement and resolves each entry's group from its effective rarity. A dedicated magic-item source helper attaches provenance, generates runtime `details.id`, and infers Weapon/Armor/Shield type from a canonical `base_item` when omitted. Equipment profiles remain inherited through the existing MagicItems.equipment implementation; do not build a new effect engine.

Compiled compact entries carry generated `magicSource` metadata: `defaults` (rarity/attunement), `reference` when present, `authoredId` only for an explicitly authored ID, and `inferredType` when type was derived. This metadata is outside `details` and is preserved from the compiled original during browser edits/imports. The browser continues to use complete runtime identities for inventory and editing.

Source export emits the same compact collection, removes generated IDs and attached evidence when it has a reference, omits default rarity/attunement and inferred types, and removes generated summon entryId fields. Explicit authored IDs remain authored. Generic in-memory records without compact metadata retain explicit IDs; inline evidence without a source reference is retained rather than silently discarded. Exported descriptions use literal YAML blocks, with exact text preserved. Rarity has one editor control, updating group and details.rarity together. Archived conversion notes become read-only provenance.

Keep current rules, numbers, prices, attunement requirements, categories, conditional/manual effects and existing supported sheet calculations. Existing presentation that selects one harpoon by its old ID must use its immutable source reference instead.

## Validation

Snapshot the current complete catalog and character metadata before edits. Test compact compilation, defaults/overrides, deterministic IDs, rename/rarity changes with retained references, missing/duplicate evidence, and meaningful source-local errors. Test browser edits/backups, clean YAML export/readback, rarity edits and preserved source comparisons. Compare all original provenance and active rule fields, and derived equipment profiles before/after, accounting only for generated identity and redundant inherited fields. Build hosted and portable outputs; run scoped checks before the final complete suites. An independent reviewer checks the final branch. User's earlier instruction to push completed work remains in force.
