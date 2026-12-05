# Name-first races, backgrounds, feats and ODnD launchers

The user requests the established class name/rules format for races, backgrounds and feats, preserved backups outside the site, unchanged calculations and a push directly to main. They also request renaming both old .cmd launchers. Continue the approved implementation method without another confirmation gate.

Race/trait descriptions become rules in source and restore their current printed shape during compilation. Ancestry options use the existing named grouped-list and entries adapters. Background abilities become a name/rules list, expanded into their original named fields before existing mechanics aggregation. Feats use root rules and name-first choice prompts/options, restoring their current descriptions/labels and preserving keys, repeats, grants and conditions. No effects are inferred from prose.

- [x] Preserve the five original source files and both launchers byte-for-byte, with hashes and restore instructions; capture catalog/character metadata.
- [x] Add failing tests for the new race, background and feat forms, edits, mixed-field errors and duplicate names.
- [x] Extend source adapters and migrate the data while preserving comments and exact printed text; update editing guides and data report.
- [x] Rename launchers to Open-ODnD.cmd and Open-ODnD-Tabletop.cmd; preserve argument/error behavior and prototype discovery, update current references and verify without starting services.
- [x] Compare the complete compiled catalog and character metadata exactly, run focused Python/JavaScript checks and rebuild.
- [x] Obtain independent review and resolve findings. Deliver directly to main, verifying remote matches and the worktree is clean.

Review focus: race option shapes and IDs, background action/resource ownership, feat choice keys/conditions and appended rules, missing/duplicate names, and launcher discovery from renamed or relocated folders.

## Verification

- 197 focused Python checks passed, including 8 Windows launcher behavior tests; 165 browser reader/stat/feat/action/context/Hex checks passed.
- Full build succeeds. The complete compiled catalog and character metadata match the captured originals with no excluded fields, whitespace normalization or value changes. All 420 automatic sources, choice IDs, costs, conditions, grants, repeats and calculations are preserved. All 27 race-trait field orders are retained, and the real Dwarf reader prompt precedes its choices.
- All seven backup hashes match their original source bytes and staged Git objects. Source comments are retained. The renamed Tabletop launcher resolves the same installed prototype without launching it; DnD argument/error behavior is unchanged.
- Independent review found prompt-order and reserved-id edge cases. Both are fixed with regressions; final review reports no remaining important issues.
