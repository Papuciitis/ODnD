# Hex, Sacrifice and Targeted Feat Declarations Implementation Plan

> **For agentic workers:** Implement the three independent runtime domains with test-first checks, integrate their declarations, then obtain a fresh review and verify the whole change before the authorized commit/push.

**Goal:** Replace the remaining Hex casting, Mana-refusal and nine targeted feat handlers with validated declarations and preserve existing saves.

**Architecture:** Extend the shared choice/condition/projection interpreter. Preserve historical field, target, option and spell IDs. Declaration-driven target modifiers affect only active selected targets; manual powers remain explicit.

**Tech Stack:** Python, YAML, browser JavaScript, unittest, node:test.

**Spec:** docs/hardcoded-rules-audit-2026-11-30.md, remaining item 4; continuation of the authorized implementation and push workflow.

## Constraints and decisions

- Start from main at 5c5e6c9. Preserve unrelated local files, source prose, saved choices, spending and character backup format.
- Append every data change to data_tweaks_report.md. Keep generated site output ignored.
- Hex casting keeps its seven bundle IDs, tier keys and repeated-source ownership. Count unique independently known entries after excluding the current source's rows. Offer the printed Dexterity/Wisdom casting choice with Wisdom fallback for old saves; per-hex costs remain manual.
- Hex tier gates retain the current non-chronological known-spell view. Every-feat hex upgrades remain explicit/manual: old saves lack learning history and same-feat learning/upgrade timing is unspecified. Do not invent retroactive entitlements.
- Mana-refusal reads the recorded historical sacrifice count, including zero, rather than current progression. All benefits require active valid sacrifice answers. Removing/restoring the source retains the existing dormant-answer behavior; no irreversible ledger is introduced.
- Preserve existing targeted field IDs and narrow capability tests for candidate curation. These tests do not infer duration, damage, resource or chance mechanics.
- Correct Great warrior's broken selected-spell note and include explicitly rest-die-cost damaging abilities. Preserve existing Offensive spell/cantrip scope and Toxomancy's narrower damage selector pending author clarification.
- Commit and push the verified batch using the user's authorized workflow.

## Interfaces

- Presence conditions use {choice, minimumSelected}; select options can have when conditions.
- Spell choices support knownOnly. Hex choices declare tier and use ordinary grantSpell metadata.
- Known-count comparisons use {knownCountDifference: {left: {hexTier}, right: {hexTier}, minimum, excludeSource}}.
- countByChoice declares bundle-specific counts; countFrom also accepts {choice, offset, minimum, maximum} for a recorded numeric selection.
- Selected sacrificedSpells effects feed the existing sacrifice/casting/upgrade consumers.
- owned-target choices declare sources/spells scope and finite capability filters. targetMatches conditions gate dependent options. targetable:false controls candidate eligibility without suppressing legacy effects.
- spellModifiers rows declare targetChoice, optional when, attack/save amounts and manual note strings. Ability choices support fallbackAbilities and explicit includeCombatAbility.

## Review focus

- Independent copies of repeated feats keep their own answers and never count their own newly granted hexes toward tier eligibility.
- A sacrificed spell remains selectable for its own provenance, preventing fixed-point oscillation; it stays uncastable and has no active upgrade choices.
- Incomplete/stale sacrifice selections cannot grant HP/rest/save-slot benefits; zero is a valid historical count.
- Removed/changed targets deactivate dependent modes and numerical modifiers while retaining saved answers.
- Selected option IDs and custom target IDs remain unchanged; custom source text remains literal.
- Invalid conditions, numeric expressions, unsupported capabilities, bad references and dependency cycles fail compilation.

## Tasks

- [x] Observe failing schema and generic behavior regressions before implementation.
- [x] Migrate Hex casting and its supported tier controls/casting metadata.
- [x] Migrate Mana-refusal, including legacy passive/checkbox/sheet adapters.
- [x] Migrate nine targeted feats and generic spell modifier consumption.
- [x] Merge declarations, build modular/portable output and verify actual-source compatibility.
- [x] Obtain an independent review, resolve actionable findings and run complete Python/JavaScript suites.
- [x] Update authoring/audit/release notes and completion evidence.

## Review findings and decisions

- Added red/green regressions to reject known-count modifier conditions that lack a full catalog context, retain metadata-only class/option modifier rows through public sheet rendering, and keep eligibility-only metadata from replacing legacy effects or controls.
- Added inactive hex/target alias normalization while preserving custom IDs and literal answers. All 53 focused hex/sacrifice/target/identity tests pass; the independent reviewer reran the original probes and found no remaining actionable issues.
- Inherited non-chronological hex tier behavior and the unresolved feat-event upgrade entitlement are documented explicitly rather than assigning unsupported learning history.

## Completion evidence

- Modular and portable builds succeed with all source sections intact.
- Complete Python suite: 284 tests pass.
- Complete JavaScript suite: 594 tests pass.
- The independent reviewer reran the original three failing probes after their fixes and found no remaining actionable issues.
- Published-source and generic checks cover repeated hex sources, historical sacrifices, target/mode deactivation, metadata-only rules, aliases, backups, source removal/restoration and spent resources.
- Authored prose and character save format are unchanged. Shared hex feat-event upgrades and the documented source ambiguities remain explicit/manual.
- Verified changes are prepared for the authorized commit/push to origin/main. Unrelated local files were preserved.
