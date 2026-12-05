# Class profiles implementation plan

**Goal:** Declare base casting profiles, recurring choices and reduced multiclass training in YAML while preserving existing class, choice and resource identifiers.

**Scope:** Audit items 5 and the class portion of 6. Starting ancestry feat identifiers and the wider stable-ID migration remain separate.

**Architecture:** Add validated `class_mechanics` declarations inline or in `data/character-classes.yaml`. Casting quantities reference the original source tables or explicit arithmetic schedules; the compiler emits the existing runtime pool models. Profile flags replace class-name checks for spell preparation, spellbook learning and recovery. Existing feature/option selectors resolve capacity modifiers without registering content names in code.

**Constraints:** Preserve current rules and saved spending; do not invent Cleric's missing full-slot level or slot-recovery rules. Record data changes in `data_tweaks_report.md`. Keep the prior passive migration and golem-review changes intact.

- [x] Add failing compiler and runtime tests for an unregistered caster, table edits, extended levels, invalid declarations, generic resource recovery/costs, recurring counts and secondary-class training.
- [x] Implement profile validation, source-table resolution and attachment; migrate all twelve base classes' profiles and current casting modifiers.
- [x] Replace named recurring-grant and multiclass-training maps with declared metadata, preserving existing group IDs.
- [x] Make preparation, spellbook limits, formula bounds and point-resource recovery follow profile fields in the engine and UI.
- [x] Compare all current class profiles/progressions with the pre-migration snapshot, including slot modifiers and recurring group identities.
- [x] Build, run the complete Python and JavaScript suites, update the authoring guide and release notes, and review the final diff.

Review focus: explicit zero capacities; malformed/missing table references; preserved spending when a capacity changes; class-level rather than total-level progression; unresolved full-slot maxima; saved selections after a level is removed and restored.

Completed 1 December 2026. All pre-existing compiled metadata fields match the snapshot from `a6a7004`, including all current class features, choice groups and seven casting modifiers. A separate comparison with the pushed casting engine covers 288 scenarios across six casting classes, levels 1–12, capacity grants on/off, and fresh/spent/exhausted ledgers; capacities, pool IDs, costs and recovery match.

Validation: `python build.py`, all 232 Python checks (`python -m unittest discover -s tests`), all 475 JavaScript checks (`node --test --test-concurrency=2 tests/*.test.cjs`), JavaScript syntax checks, and whitespace review passed. Python tests used a workspace temporary directory because the default host temporary location is restricted. No live browser saves were edited. Unrelated monster-test, import and launcher work remains separate.
