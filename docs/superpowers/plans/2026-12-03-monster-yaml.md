# Readable Creature YAML Implementation Plan

> **For agentic workers:** Use executing-plans for compiler/data work, with separately scoped browser implementation and independent preservation/summon audits. Steps use checkbox syntax for tracking.

**Goal:** Reduce creature authoring clutter without changing creature rules, spell summons or Geochemical Golem behavior.

**Architecture:** Compact source references join a typed evidence archive during compilation; identity is derived from the fixed reference. Browser exports use compact native source records, while runtime details retain evidence for existing views.

**Tech Stack:** Python, PyYAML, JavaScript, unittest and node:test.

**Spec:** `docs/superpowers/specs/2026-12-03-monster-yaml-design.md`

## Global constraints

- Preserve every current rule and numeric value, source evidence, native type, family and theme.
- Keep `source_naming`, active spell profiles, and nested material IDs in live rules.
- Resolve spell and review summons to the same canonical creatures; retain spell-owned modifications.
- No alias registry, pre-v1 save migration, duplicate statblocks or new game mechanics.
- Log every data change in data_tweaks_report.md and preserve earlier entries.

## Review focus

- Two creatures sharing a printed page must have distinct fixed evidence references.
- Renaming a compact creature must retain identity and evidence through browser backup/import/export.
- Untouched native values and complete family peers must survive all exports.
- Archive loading must reject missing, duplicate or active-rule fields with owner-local errors.
- Geochemical Golem configuration, selected material IDs and the pending builder must remain coherent.

### Task 1: Compact compiler and typed evidence

- [x] Snapshot current catalog, native sources and metadata outside the repository.
- [x] Add failing focused tests for reference expansion, stable derived identity, optional explicit IDs, strict archive errors, typed compact sourceRecords and linked summons.
- [x] Implement `monster_provenance.py` and its pre-resolution hook in compiler.py; retain sourceRecord behavior.
- [x] Run focused compiler/source/summon tests and inspect output.

### Task 2: Canonical source migration and spell links

- [x] Archive root-only evidence with unique references; remove authored bookkeeping IDs and format readable prose.
- [x] Replace the 14 spell/review ID links with unique current creature names; add real-catalog summon and golem regressions.
- [x] Update existing assertions tied to historical source layout/IDs while keeping behavioral checks.
- [x] Compare all current rules and native evidence to the frozen baseline.

### Task 3: Browser family exports

- [x] Add failing compact reference/rename/import/backup/native-peer tests.
- [x] Preserve source metadata and compact exports, with safe reference-based import matching.
- [x] Emit readable literal prose and round-trip the exported YAML subset exactly.
- [x] Check every real family export/recompile and Geochemical Golem material previews.

### Task 4: Documentation, validation and delivery

- [x] Update author guides, patch notes and data change report.
- [x] Run build, complete Python suite and bounded-concurrency JavaScript suite.
- [x] Obtain independent whole-change review and resolve meaningful findings.
- [x] Verify upstream state and prepare the validated change for integration and push under the existing user instruction.
