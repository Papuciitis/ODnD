# Fighter skills in one place

**Goal:** Trial human-editable Fighter skill entries with each rule, automatic bonus and child skill together. Keep the previous source as a file outside the site.

**Approved direction:** The user accepted ability-local YAML authoring and requested an old-file copy. Start with Fighter as a reviewable example; preserve the latest author edits from main. Do not migrate other classes or add game mechanics in this trial.

**Architecture:** A Fighting skills section uses `intro` and nested `skills`. Each node has its full named `rules`, optional `bonuses`, optional existing advanced `automation`, and `children`. A focused source adapter renders the same current text tree and binds mechanics to those nodes through the existing local-annotation pipeline. Reader and character-builder trees continue consuming their existing generated representations.

**Authoring decision:** Keep the printed name in the first rules line (`Armor training - ...`) rather than repeating the name in another field. Straightforward unconditional bonuses use the existing bonus keys. Conditional equipment bonuses state `when` and their numeric fields together. Text and numeric declarations are editable beside one another; prose is not interpreted as arbitrary executable mechanics.

**Backup:** Preserve the complete pre-change Fighter file byte-for-byte under `reference/classes/fighter-before-local-skills-2026-12-05.yaml`, with its commit and SHA-256 recorded beside it. The compiler scans data/, so this backup never becomes a second published class.

**Constraints:** Preserve all skill names, parent relationships, manual rules, player choices, conditions, costs and numeric effects. Keep crafting/item bullets as prose and Grenadier as its existing skill node; do not reinterpret either. Bind duplicate Hex training III nodes by their own occurrence. Reject ambiguous source shapes with actionable errors.

## Tasks

- [x] Preserve the source backup and capture current compiled catalog/character metadata for comparison.
- [x] Add failing tests for nested skills, ordinary and equipment bonuses, duplicate names, manual sublists, invalid input and backup isolation.
- [x] Add `class_skill_source.py` and integrate it with `source_local_annotations.py`, generating existing tree text and node-local declarations.
- [x] Convert Fighter's Fighting skills, move its existing effects/hex controls beside the matching skill, and remove their separated declarations.
- [x] Document direct edits, numeric/prose consistency, prerequisites, rebuild steps and restoration; append the data report.
- [x] Verify rule/tree/effect parity, a real editable bonus change, focused Python/reader tests and a build. Request independent review and resolve findings.

## Review focus

Duplicate names, odd-indented non-skill bullets, conditional equipment bonuses, unsupported or malformed fields, and backup exclusion from published rules.

## Verification

- 98 focused Python checks and 142 JavaScript reader/equipment/hex checks passed; build succeeds.
- Before/after comparison preserves all current rules, 102 skill identities/parents, supported automatic effects and player controls. Declaration/coverage order, equivalent resolved selectors and empty upgrade defaults are normalized for that comparison.
- Changing a local bonus in the source changes the generated numeric effect in the tests.
- Independent review found no important issues and confirmed the backup is byte-identical to the original source commit and outside the published build.
- Delivery target is main, following the user's existing preference.
