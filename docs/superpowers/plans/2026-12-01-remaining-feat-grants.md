# Remaining Feat Grants Implementation Plan

> **For agentic workers:** Continue the authorized audit in the existing workspace. Execute independent tasks with regression tests and one final whole-change review.

**Goal:** Repair integration of Varis's newest rules and move another complete set of feat grants into declarations.

**Architecture:** Keep existing picker and spell record identities. Compile starting-feat declarations into the existing metadata contract; extend the shared spell-choice interpreter for bounded levels and declared casting abilities and costs.

**Tech Stack:** Python, YAML, browser JavaScript, unittest, node:test.

**Spec:** docs/hardcoded-rules-audit-2026-11-30.md, remaining items 4 and 6; continuation of the prior authorized batches.

## Global constraints

- Continue in the existing main checkout; commit and push only when explicitly authorized by the user.
- Preserve authored rules, existing saved IDs/choices, spending and unrelated local files.
- Append data changes to data_tweaks_report.md; generated site output stays ignored.
- Manual HP, fatigue and conditional casting costs remain explicit.

## Design and decisions

Reuse declarations instead of adding more content-name handlers. Starting grants compile to grantsFeat/featRestriction to retain the historical picker IDs; routing them through new runtime featGrants would orphan those selections. Spell grants retain their existing field keys and feat-spell IDs. Migrate Innate magic, Invoke dark powers, Veil-magic, Waeld-soul and Forbidden magic completely. Keep larger combined upgrade/target/sacrifice mechanics for later batches.

Veil-magic's highest mental casting ability and Forbidden magic's printed casting-ability options replace erroneous legacy Wisdom defaults. These are corrections to match existing source text, with no prose or rule-value edits. Explicit manual cantrip costs take precedence over a free cast.

## Review focus

- Old feat pickers, repeated decisions and spell record IDs survive import and removal/restoration.
- Unknown display names still work; changing declared counts, traditions or costs changes behavior.
- Missing/invalid ability choices cannot create a usable granted spell.
- Spell-level bounds use active class casting capacity and deactivate stale selections.
- Strict identities include Earth-claw without changing Soul strike or Prone's authored rules.

## Task 1: New-rule integration

- [x] Reproduce the fresh-build failure and add a focused regression.
- [x] Register Earth-claw's permanent identity and preserve existing spell details.
- [x] Review Prone/Soul strike; document manual boundaries or source questions without inventing rules.

The two latest Varis commits are 7714c41 (Earth-claw) and 3415f09 (Prone/Soul strike). Their YAML is valid. Strict identity registration was the concrete integration failure. Prone/forced movement and Soul strike's optional four-rest-dice replacement remain manual source mechanics.

The first full JavaScript run also exposed an older UI test that decoded spell IDs as source names. Updated it to use RuleIdentity and explicitly check Earth-claw in the level-two picker; that regression now passes with the new permanent ID.

## Task 2: Starting-feat declarations

- [x] Test generic counts, restriction validation and exact historical save identities.
- [x] Declare Human, Ginasi, Shadowling and Occultist grants; remove named compiler branches.
- [x] Verify removal/restoration and nested saved answers.

## Task 3: Spell-feat declarations

- [x] Write failing tests for ability selection, highest ability, casting-bounded spell levels and manual cantrip costs.
- [x] Validate generic fields and interpret them; migrate five complete feats while retaining spell IDs.
- [x] Test source/count/cost mutations, inactive selections, backups and resource spending.

## Task 4: Integration

- [x] Build modular/portable output and run complete Python and JavaScript suites.
- [x] Review the final change independently, address actionable findings and rerun affected checks.
- [x] Update authoring/audit/release notes and record final evidence.

## Completion evidence

- Modular and portable builds succeed with all 477 spells, including Earth-claw.
- Complete Python suite: 268 tests pass.
- Complete JavaScript suite: 541 tests pass after replacing the obsolete name-decoding picker assertion with an identity-aware check.
- Targeted regressions were observed failing before the corresponding fixes. The independent review found no remaining actionable issues after fixing ambiguous ability selectors and order-dependent grant exclusions.
- Historical picker/spell IDs, nested inactive answers, backups and resource spending are covered. Authored spell/condition text is unchanged.
- Validation and review completed locally. The user subsequently authorized committing and pushing this batch to origin/main. Unrelated local files were preserved.
