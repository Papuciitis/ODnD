# Exchanges, Weapons and Maneuvers Implementation Plan

> **For agentic workers:** Implement the independent control and weapon domains with test-first checks, integrate their declarations, then obtain a fresh review and run complete verification before the authorized commit/push.

**Goal:** Replace seven remaining proficiency exchange and weapon/maneuver feat adapters with validated declarations and preserve existing saves.

**Architecture:** Extend the shared choice interpreter with active-answer inclusion and one literal-valued field whose type follows another choice. Extend weapon selectors and group-specific attack/damage maps through the existing equipment training/profile logic. Keep persisted keys and group/maneuver identities intact.

**Tech Stack:** Python, YAML, browser JavaScript, unittest, node:test.

**Spec:** docs/hardcoded-rules-audit-2026-11-30.md, remaining item 4; continuation of the authorized implementation and push workflow.

## Constraints and decisions

- Start from main at 6f2a244. Preserve unrelated local files, rule prose, saved answers, backups and resource spending.
- Door-buster was an explanatory example only and must not be added.
- Record every data change in data_tweaks_report.md; generated site output stays ignored.
- Migrate Retrain, Symbiosis, Warpath, Dwarven veteran, Weapon prowess, Mastered maneuver and Weapon technique.
- Retrain keeps from/to/bonus/training-kind/training. Transfer and bonus require valid from/to; bonus excludes only to and may equal from. Do not invent donor-bonus provenance or score-floor rules.
- Symbiosis keeps adaptations/active. Empty active can represent its printed hidden/no-bonus state; disguise/action effects remain manual.
- Warpath keeps its two training strings and strength/training modes. Correct ignored training benefits using explicit weapon/shield slot labels and slot-specific effects. Preserve unrecognized strings without inferring their meaning; temporary HP/rest timing remains manual.
- Dwarven veteran retains catalog group strings and its existing literal term filter; Weapon prowess retains canonical profile group strings. Do not silently split mixed groups or broaden proficiency interpretation.
- Maneuver IDs remain lowercase names with first-source descriptions. Costs, critical ranges, action replacement and counters remain manual.
- Fix confirmed inherited magic-weapon group bonus routing through resolved equipment profiles; preserve overrides, thrown/offhand variants and manual attacks.
- Commit/push the verified batch using the user's authorized workflow.

## Interfaces

- includeChoices filters against the union of referenced active answers; empty answers yield no options.
- A base text choice may declare typeByChoice:{choice,types}; allowed materialized types are text, skill and weapon-group. Keep one raw answer key across mode changes.
- Fixed fields may supply slotLabels. Selected effects may specify a slot index, reading positional slots rather than compacted values.
- weapon-group adds groupSource:catalog|profile, trainedOnly, weaponTypes, excludeGroupTerms and allowGroupTerms.
- maneuver choices use the shared source-scoped equipment training predicate.
- Selected/fixed weaponGroupAttack and weaponGroupDamage maps drive resolved group-specific generated attacks.
- Dynamic proficiency, weapon-group and maneuver answers remain literal during identity normalization, including after field materialization.

## Review focus

- Mode changes, source removal/restoration, backups and cancelled builder drafts preserve exact raw answers and historical keys.
- Incomplete/invalid ability exchanges do not leak partial bonuses; empty hidden adaptations grant no ability bonus.
- A blank first Warpath slot cannot turn the second shield answer into a weapon answer.
- Later class/feat training cannot authorize earlier weapon or maneuver selections.
- Catalog/profile group aliases, inherited magic items and attunement/group overrides use the proper canonical match without altering manual attacks.
- Invalid dependencies, type maps, filter values, slot indexes and label/count combinations fail compilation.

## Tasks

- [x] Observe failing schema, generic control and source migration regressions before implementation.
- [x] Implement dependent literal controls and identity handling.
- [x] Declare three exchange feats and correct Warpath training projection.
- [x] Declare four weapon/maneuver feats and generic group attack/damage effects.
- [x] Merge declarations, build modular/portable output and verify actual-source compatibility.
- [x] Obtain an independent review, resolve actionable findings and run complete Python/JavaScript suites.
- [x] Update authoring/audit/release notes and completion evidence; commit/push the verified batch.

## Verification evidence

- Schema regressions were observed failing before the new fields were supported; all six now pass, including malformed nested type maps and group sources.
- Generic dependent-control, exchange and weapon fixtures were observed failing before implementation. Published-source checks were observed failing before declarations reached the generated catalog.
- Independent review confirmed positional training, chronology, literal identity handling, source boundaries and attunement/group-override routing. It identified a cross-realm expected-array issue in the new weapon test fixture; normalizing that fixture gives nine passing weapon checks. No unresolved production finding remains.
- The final modular/portable build succeeds. Complete suites pass: 290 Python tests in 313.274 seconds; 619 JavaScript tests with zero failures. Syntax and own-change whitespace checks pass.
- Authoring, support, audit, release, data-change and unresolved-rule notes are updated. The verified batch follows the user's existing authorization to commit and push to main.
