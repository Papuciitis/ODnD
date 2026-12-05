# Stable Rule Identities Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Keep saved rule links and choices intact when source labels or groups change.

**Architecture:** Pin the existing ID strings in a validated identity registry and resolve IDs at compilation. Publish aliases for explicit historical references and share their interpretation between character consumers. Preserve compatibility adapter names separately from displayed labels.

**Tech Stack:** Python, YAML, browser JavaScript, unittest and node:test.

**Spec:** docs/stable-rule-identities-design.md

## Global Constraints

- Work in the user's existing Vara-DnD workspace on main, as in the authorized preceding batches; no commits/pushes from this sandbox.
- Keep old ID strings and character backup version 1. Do not edit character saves.
- Preserve existing rules, choices, spending, item overrides and unrelated local files.
- Append every data change to data_tweaks_report.md; do not remove history.
- Use supported identity operations only; reject ambiguous mappings.

## Review Focus

- Repeated feat copies and nested upgrade grants keep separate answers after a rename.
- A renamed entry still resolves from old inventory/spell references and editor overrides.
- Alias cycles, duplicate IDs and alias/canonical collisions fail before publication.
- Conflicting saved answer maps retain both records instead of discarding one.
- Unknown references and free text remain unchanged through export/import.

### Task 1: Validated bindings and compiler identity generation

**Files:** create rule_identities.py, tests/test_rule_identities.py; modify compiler.py, character_rules.py, character_automation.py, class_mechanics.py.
**Interfaces:** Registry(document) validates entry/node bindings; scoped using_registry(registry), resolve_id(text), entry_id(section, entry), canonical_label(id, fallback) feed compilers. CompiledCatalog.identities carries the registry.

- [x] Write rename/regroup and nested-choice tests using real compiler fixtures, plus collision/retirement cases.
- [x] Run .venv/Scripts/python -m unittest tests.test_rule_identities; expect missing identity behavior to fail.
- [x] Implement ID generation, stable selector resolution, canonical/display labels and strict validation.
- [x] Run the same tests and existing compiler/class/automation tests; expect all pass.

### Task 2: Browser resolution and character compatibility

**Files:** create web/rule-identities.js and tests/rule-identities.test.cjs; modify page/build loading, test VM helper and main character consumers.
**Interfaces:** RuleIdentity.entryId(section, entry), label(record), create(metadata, catalog).normalize(character) resolve published references. Compiler metadata identities.aliases contains only validated exact mappings.

- [x] Write failing entry lookup, character alias/conflict and saved grant/resource preservation cases.
- [x] Run node --test tests/rule-identities.test.cjs; expect new behavior to fail.
- [x] Add shared runtime resolution and integrate derive/reconcile, pickers, prerequisites and equipment/spell references.
- [x] Run identity and affected character/UI tests; expect all pass.

### Task 3: Registration and catalog migration

**Files:** create scripts/manage_rule_ids.py and data/rule-identities.yaml; add tests for registration and current compiled identity inventory.
**Interfaces:** registry registration consumes real compiled source/metadata and writes a validated registry atomically. Existing active/retired records and aliases survive.

- [x] Write failing registration/ID preservation and duplicate-label/reorder fixtures.
- [x] Implement registration and pin the current catalog/metadata IDs without changing any prior ID.
- [x] Compare all prior metadata fields and rule text with .task-tools/stable-identities-before.json.
- [x] Build modular/portable pages and run the complete Python and JavaScript suites; expect all pass.

### Task 4: Authoring documentation and final review

**Files:** docs/stable-rule-identities.md, README.md, PATCH_NOTES.md, data_tweaks_report.md, audit progress and this plan.

- [x] Document rename, regroup, option reorder, aliases, retirement and new-content registration.
- [x] Review whitespace and exact scope, then request the required fresh whole-change review.
- [x] Address important findings with regression tests and rerun appropriate/full checks.
- [x] Record final evidence and leave the changes ready for the user's scoped push command.

## Completion evidence

- Modular and portable builds succeed.
- Complete suites: 257 Python tests and 528 JavaScript tests pass.
- Original character metadata and readable rules match the pre-migration snapshot after excluding added identity fields.
- Repeated registration leaves the registry byte-for-byte unchanged.
- Fresh whole-change review completed; all actionable findings were fixed and covered by regressions in one pass. No minor findings remain deferred.
- Changes remain local and ready for the established user push workflow. Tabletop integration and remaining bespoke mechanics stay on the audit list.
