# Readable Class Lists Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Replace the remaining named class-list layouts with readable annotations in the owning YAML, using existing client operations and player decisions.

**Architecture:** A dedicated Python module validates and compiles optional local list annotations before automation references resolve. Existing native group metadata and declared mechanics remain the runtime interface. Source migrations preserve printed text; the client consumes generic pair/alternative flags and related-entry references.

**Tech Stack:** Python, YAML, browser JavaScript, unittest and Node's test runner.

**Spec:** `docs/superpowers/specs/2026-12-02-readable-class-lists-design.md`.

## Global constraints

- Preserve readable rules, names, source evidence and original numeric values.
- Keep annotations and ordinary mechanics in the owning source YAML; no duplicate authoring registry.
- Reuse ordinary native groups, grants, conditions and effects; exceptional transformations can be player records.
- No pre-version-1 identity/save migration or gameplay-history model.
- Append data changes to `data_tweaks_report.md`; ambiguities go in `ai_data_design_points_of_interest.md` without changing the rule.
- The baseline is `ef2766c`: build, 333 Python tests and 794 JavaScript tests passed. Existing personal untracked files stay outside staging.

## Review focus

- A borrowed earlier-list option must not grant an unrelated archetype or its whole automatic-upgrade package.
- Occultist partial pairs apply neither their penalty nor reward and cannot open a restricted feat picker prematurely.
- Class-level schedules and alternative availability must respect the actual owning class in multiclass characters.
- Removing one gate or grant must deactivate its own picks without reassigning another source's answers/effects.
- The source, reader and native picker retain all printed options, including intentionally incomplete wording.

## Task 1: Validated local class-list descriptions

**Files:** new focused layout module and Python tests; `compiler.py`, `character_rules.py`, relevant declaration plumbing.

**Interfaces:** Extract optional source annotations into derived entry metadata. Resolve them against current class/archetype features before `character_automation.apply`. Return copied original/derived option pairs through its existing `inherited_options` argument. Keep ordinary native group fields as the browser interface.

- [x] Pin renamed synthetic layouts and invalid references/fields with failing Python tests.
- [x] Compile ordinary text lists, nested lists, earlier-option prerequisites, matching automatic upgrades, explicit counts/schedules/repeat limits, literal route options and source-group copies.
- [x] Compile explicit feature-level overrides and existing alternative/pair flags without content-name conditions.
- [x] Remove `_upgrade_choice_links`, `_extra_choice_grants`, the plain-list whitelist and Oath sibling name grouping after the owning sources are migrated.
- [x] Run focused Python checks; report the bounded source contract and validation results.

## Task 2: Complete source migration

**Files:** owning class YAML, including Occultist and Spellblade legacy shapes; source parity helper artifacts.

**Interfaces:** Consume Task 1's local annotation contract and existing `automation_rules`/`baseGrants`. Keep full printed text in its original field; source references reuse that text instead of copying it.

- [x] Declare Stormblade/Scholar gates and the three corresponding automatic-upgrade lists.
- [x] Declare Fool/Cantrip mastery nested groups, Bard repeat limits, Shadow/Wildshaper schedules and Ki/Barbarian alternatives.
- [x] Declare Occultist original pairs and optional copied pairs at its recurring improvements; reuse original option mechanics.
- [x] Declare the six mixed/earlier-list route menus, keeping one overall pick per feature and existing target counts.
- [x] Declare explicit Mycologist level 6 and the actual plain-option/Oath layouts; retain the embedded Oath wording and source questions.
- [x] Add the two owning reader supplement references, without a separate name map.
- [x] Compare parsed rule bodies and source evidence against the baseline; report intentional client metadata only.

## Task 3: Generic client flags and reader links

**Files:** `web/character-rules.js`, `web/app.js`, focused JavaScript tests and related-content extraction if needed.

**Interfaces:** Consume compiled pair/gate/alternative metadata and ordinary resolved related-entry references. Existing builder controls and grants remain the UI.

- [x] Pin renamed complete/partial pairs and restricted feat rewards, Ki class scope, Barbarian cap 24 and Wildshaper's replacement bonus with meaningful regressions.
- [x] Remove the Occultist name/label matching and source-specific optional gate labels; use declarations for pair ownership and labels.
- [x] Replace the reader supplement name map with validated source-owned references.
- [x] Run focused runtime, borrowed-choice, progression and reader checks after a coordinated fresh build.

## Task 4: Review, documentation and delivery

- [x] Update the authoring guide, remaining-work inventory, patch notes and append-only data/ambiguity reports.
- [x] Compare all 1,930 readable entries with the captured baseline.
- [x] Obtain independent source and implementation review and fix meaningful findings.
- [x] Freeze product code; build and run the complete Python and JavaScript suites, inspecting exit codes and summaries.
- [x] Commit, fast-forward main, push under existing authorization and verify the remote hash and clean tracked tree.

## Final verification

The modular/portable build, 346 Python tests and 806 JavaScript tests pass. Comparison preserves all 1,930 entries' readable rules, source evidence, names and original values. Independent review verified all 185 class/archetype groups, 1,609 option names/order, 81 prerequisite links and 28 option grants. Review findings for independent static grant ownership and incomplete borrowed pairs are resolved, including builder replacement, source withdrawal/restoration and constrained borrowed allocation. Remaining source wrappers, phrasing checks and table-managed boundaries are inventoried in `docs/automation-remaining-work.md`.
