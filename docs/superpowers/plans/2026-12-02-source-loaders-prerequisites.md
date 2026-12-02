# Source Loaders and Prerequisites Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Track steps with checkboxes and continue through the authorized batch.

**Goal:** Remove filename-dependent content ingestion and capability-prose prerequisite inference while preserving readable source rules and ordinary client assistance.

**Architecture:** Reuse the standard collection schema for all published sources, with a list of collections and optional explicit entry details for reserved-key collisions. Inline creature themes replace the assignment registry. A small validated prerequisite tree carries source labels, actual casting/native facts and existing player confirmations; common requirements stay shared operations.

**Tech Stack:** Python, YAML, browser JavaScript, unittest and Node's test runner.

**Spec:** `docs/superpowers/specs/2026-12-02-source-loaders-prerequisites-design.md`.

## Global constraints

- Baseline `1f50c1f` passed build, 346 Python tests and 806 JavaScript tests. Preserve the three existing personal untracked paths.
- Include V's `f5e1d54` focus-component wording through `29e4ee0`; the integrated parity check permits exactly that one additional authored field change.
- Preserve source paths, entry names/groups, readable rules, original values and evidence; no authoring registry or save/history compatibility layer.
- Keep useful score, level, training and identity checks. Uncertain capabilities use player confirmations alongside their independent requirements.
- Append data changes to `data_tweaks_report.md`; record ambiguous rules without inventing rulings.
- Only the loader implementer edits `compiler.py`. Hand off converted `data/feats.yaml` and arcane cantrip source before other source edits.

## Review focus

- Weapon catalog family and rule-level training group are distinct; preserve both, as well as glossary scalar details and introduction titles.
- Arbitrary filenames and multiple ordinary collections must work without content-name dispatch, while malformed source shapes fail clearly.
- Regenerated monsters keep source-owned themes and overrides; all existing 302 classifications and creature rules remain unchanged.
- OR eligibility must not bypass an independent score/level requirement, and confirmation authorizes only its actual clause.
- Future classes/options, incomplete pairs, unowned/sacrificed spells and pending self-grants must not qualify earlier feats; each active caster uses its own limits.

## Task 1: Standard catalog ingestion

**Files:** `compiler.py`, eight legacy source files, spell importer readers, `web/item-views.js`, related ingestion/importer tests.

**Interfaces:** One collection or a list of collections uses `section` and `entries`. Entry metadata is separate from optional scalar/mapping `details`; flat and nested rule fields cannot be mixed. Source records expose the same compiled section/group/name/details model at any file path.

- [x] Pin arbitrary-name/path collections, mixed sections, reserved name/group fields and invalid shapes with failing tests.
- [x] Convert all eight legacy source shapes, retaining paths, entry order and exact compiled rule fields. Keep the two weapon sections in one file.
- [x] Remove filename dispatch and unused legacy helper functions; update importer readers and path-based weapon presentation.
- [x] Remove the dormant snapshot-directory bypass while keeping inline review/evidence behavior.
- [x] Coordinate inline-theme and prerequisite validator hooks without concurrent compiler edits. Freeze converted shared files before handoff.
- [x] Run focused loader/importer checks and compare parsed/compiled source parity.

## Task 2: Inline creature classifications

**Files:** monster and embedded summon YAML, `monster_themes.py` or equivalent small local validator, theme/importer tests; remove the assignment YAML.

**Interfaces:** The existing `encounter_theme` field is source owned. The loader calls generic validation after targeted monster overrides; importer writers retain existing local values.

- [x] Pin an arbitrary new source creature with its own theme, bad local values and an explicit override.
- [x] Move all 302 current assignments into their exact owning definitions, preserving all 15 labels and full creature profiles.
- [x] Remove the registry filename hook and assignment module logic. Keep only useful local validation.
- [x] Verify deterministic import regeneration preserves editable theme fields and current content.

## Task 3: Declared casting and player-confirmed capabilities

**Files:** prerequisite validator, `web/character-prerequisites.js`, necessary reader/builder/caller adjustments, two feat sources after loader handoff, focused Python/JavaScript tests.

**Interfaces:** Original source text stays on root typed nodes. Exactly one predicate is `casting`, `nativeUpgrade`, `all` or `any`; existing `{confirm: ...}` and common strings remain. Casting kind is spell/cantrip/either with configured traditions, and nativeUpgrade supports selectable cantrips. Confirmation extraction is recursive; readers display original text once.

- [x] Pin unknown-qualifier acceptance, unrelated-prose capability guesses, future-class/option leakage and the secondary-caster limit bug with failing regressions.
- [x] Add strict source validation and typed evaluation; remove capability prose scanners and unsupported casting fallthrough.
- [x] Migrate ten uncertain clauses to confirmations, one native cantrip check, thirteen actual casting owners and explicit Cave explorer alternatives. Preserve original wording, AND/OR structure and numeric companions.
- [x] Scope actual spell and option ownership to the grant level without adding history. Preserve projected source controls and independent class limits.
- [x] Test real alternatives, renamed feats, malformed nodes, unchecked confirmations and separate numeric/training/identity failures.

## Task 4: Integration, review and delivery

- [x] Update active authoring guides, remaining-work inventory, patch notes and append-only reports.
- [x] Compare all 1,930 catalog entries, rule evidence, builder data and 302 creature themes with the frozen baseline; record intentional eligibility corrections.
- [x] Build and run focused integration checks, obtain independent review and resolve meaningful findings.
- [x] Freeze product code, build and run the complete Python and JavaScript suites; read actual results.
- [x] Commit, fast-forward main, push using existing authorization and verify the remote hash and clean tracked tree.

Final validation: the integrated build succeeds, all 375 Python tests and 820 JavaScript tests pass, and independent review has no remaining P1/P2 findings. Full comparison preserves all 1,930 readable entries, all 302 creature profiles / 15 theme labels and complete generated character metadata, permitting only V's separately authored Earth-claw components change. The original workbook rule hashes remain unchanged; four positive progression fixtures now record actual early class ownership, while the future-source exclusion fixtures remain intact.
