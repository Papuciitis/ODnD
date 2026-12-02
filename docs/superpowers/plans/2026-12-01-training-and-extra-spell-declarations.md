# Training and Extra Spell Declarations Implementation Plan

> **For agentic workers:** Execute the independent runtime tasks with test-first checks, then build, verify the combined change and request a fresh review.

**Goal:** Replace four training feat adapters and three extra-spell feat adapters with validated declarations while preserving saved answers.

**Architecture:** Extend the existing interpreter with scoped training choices and count references. Keep historical choice keys and record IDs. Spell caps can reference a declared casting tradition; fractional counts keep a numeric table-ruling control.

**Tech Stack:** Python, YAML, browser JavaScript, unittest and node:test.

**Spec:** docs/hardcoded-rules-audit-2026-11-30.md, remaining item 4; continuation of the authorized implementation and push workflow.

## Constraints and decisions

- Start from main at 303751f; preserve unrelated local files and existing character saves.
- Preserve source rule text, positive-rank expertise eligibility, free-text tool/language answers and existing numeric rounding answers.
- Record all data changes in data_tweaks_report.md. Keep generated site output ignored.
- Expertise, Extreme training, weapon proficiency and Worldly retain all their saved field keys. Tool rolls and situational language access remain manual.
- Chronological training must carry declared weapon groups and removed skills, so later feats cannot grant earlier eligibility.
- More oath/occult/mystic spells known retain rounding, learn-more and casting-ability where present. Never invent a half-proficiency rounding rule.
- Their printed tradition-specific casting caps replace the legacy maximum across unrelated classes. Mystic's unusual printed Occult prerequisite stays unchanged.
- Missing/invalid casting answers deactivate grants without deleting answers; casting costs retain the existing manual boundary.
- Commit/push the verified batch using the user's authorized workflow.

## Interfaces

- Choices add rankAtLeast (skill), excludeChoices and satisfiedBy references, and weapon-group (catalog group strings).
- Selected effects add weaponGroups/removedSkills projections and proficiency-only suffix text; the training ledger consumes these arrays.
- derived-count choices use basis: proficiency, a positive divisor and rounding: choice. Whole results hide the ruling control; fractional results expose numeric floor/ceiling answers.
- countFrom references one derived-count field and cannot also declare a separate count/progression/per-choice expansion.
- maximumLevel may declare {castingTradition: oath, fallback: 1}; any-tradition classes qualify. Existing numeric and global casting bounds remain supported.

## Review focus

- Historical inactive answers and derived records survive removal/restoration, exports and label changes.
- Self-granted or later training cannot satisfy an earlier training choice or feat prerequisite.
- Losing a skill invalidates an expertise selection of that same skill without erasing either answer.
- A numeric rounding answer is checked against current allowed numbers, not interpreted as a rounding direction.
- Unrelated high-level casting does not unlock higher-level spells of another tradition.
- Malformed references, cycles, count conflicts and unsupported suffix targets fail during compilation.

## Tasks

- [x] Add failing schema and generic behavior tests for the declared operations and edge cases.
- [x] Implement scoped training projection and migrate the four training feats; remove their named adapters.
- [x] Implement derived counts and tradition caps and migrate the three extra-spell feats; remove their named adapters.
- [x] Build modular/portable output and run focused source migration checks.
- [x] Obtain an independent review, resolve actionable findings with regressions, and run both complete suites.
- [x] Update authoring/audit/release notes and record evidence.

## Review findings and decisions

- The fresh review reproduced an existing chronology flaw: early expertise could use a skill gained through later multiclass training. Fixed source planning with level-specific baseline snapshots, using the existing training-at-level helpers for both skills and proficiencies. Current/manual base training and saved answers are preserved. The reviewer independently reran the original repro and confirmed the correction; no actionable issues remain.
- Added red/green schema checks for dynamic ability cardinality and string false flags alongside count references. Completion alternatives remain completion-only; they do not create selection dependencies or replace historical answers.

## Completion evidence

- Modular and portable builds succeed with all source sections intact.
- Complete Python suite: 275 tests pass.
- Complete JavaScript suite: 560 tests pass.
- Independent review found no remaining actionable issues after checking the corrected chronology fixture.
- Coverage includes actual published sources, generic unfamiliar names, declaration mutation, training chronology, source removal/restoration, backups, numeric rounding answers, tradition caps and manual casting costs.
- Changes are prepared for the authorized commit/push to origin/main. Unrelated local files were preserved.
