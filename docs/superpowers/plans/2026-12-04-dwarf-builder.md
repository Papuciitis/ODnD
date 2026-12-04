# Dwarf Builder Implementation Plan

> **For agentic workers:** Use executing-plans with independent implementation tasks delegated where useful. Steps use checkbox syntax.

**Goal:** Deliver a working Many Dudes dwarf prototype with readable YAML, resolved personal creatures and an approximate CR estimate.

**Architecture:** A catalog rules entry owns the builder definition. Pure browser derivation produces ordinary monster entries; a small UI mounts in the reader and reuses MonsterViews/MonsterEditor. Hosted and portable builds use the same scripts.

**Tech Stack:** Existing Python/PyYAML build, vanilla JavaScript, CSS, Node test runner.

**Spec:** docs/superpowers/specs/2026-12-04-dwarf-builder-design.md

## Global constraints

- Keep current creatures and ancestry rules unchanged.
- No dependencies or separate creature save store.
- Readable YAML with named catalog references; explicit provisional NPC defaults.
- Save resolved fields and bounded actions, with no claimed live tabletop bridge.

## Review focus

- Downgrading a tier cannot retain forbidden gear/features.
- A two-handed weapon cannot retain a shield's benefits.
- Conditional dwarf traits respect armor/rest dice, and Fortitude uses the explicit NPC level.
- Different loadouts must change legal three-round offense; mutually exclusive attacks cannot be added together.
- Saved recipes reopen without mutating their originals or losing other personal monsters.

## Task 1: Rules and derivation

- [x] Add targeted failing tests in tests/many-dudes.test.cjs for legal selections, catalog equipment, ancestry and routine facts.
- [x] Add data/creature-builders/dwarves.yaml and web/many-dudes.js implementing defaults(definition), options(definition, selection), resolve(definition, selection, catalog).
- [x] Returned result contains selection, entry, facts, notes, breakdown; definition is entry.details.builder; catalog is a mapping of sections to entry arrays.
- [x] Verify with node --test tests/many-dudes.test.cjs.

## Task 2: Estimate

- [x] Add failing tests in tests/creature-cr.test.cjs.
- [x] Implement web/creature-cr.js; CreatureCR.estimate(facts, bands) returns rating, range, offense, defense, confidence, assumptions and warnings.
- [x] Numeric facts are hp, ac, attackBonus, saveDC, usesSaves, rounds (three damage totals), block {pool,check}, healing, flags. Unknown data produces an explicit incomplete estimate.
- [x] Verify finite Block, legal-round totals, zero/invalid inputs and monotonic response to damage/durability.

## Task 3: Reader UI and build

- [x] Add tests for route mounting, safe DOM, constrained controls, saved creature flow and source metadata hiding.
- [x] Implement web/many-dudes-ui.js and focused styles. Load dependencies through existing section loader; reuse editor saves and file export.
- [x] Wire app.js, index.html and build.py for hosted/portable assets and manual links.
- [x] Add docs/many-dudes.md, patch notes and future encounter note.

## Task 4: Verify and push

- [x] Build site and run targeted then full Python/JavaScript suites, logging long output to ignored task scratch.
- [x] Browser-check representative melee/ranged/magic/recruit/saved flows and mobile layout.
- [x] Fresh reviewer checks complete change; fix material findings and rerun affected checks.
- [ ] Commit only task files, fast-forward main, push origin/main and verify deployment status.

## Verification record

- Core: 20 focused tests, including per-round accuracy and structured shield Bolster.
- Estimator: 21 focused tests, including invalid data and mixed attack/save normalization.
- Full JavaScript suite: 964 passed after review fixes.
- Full Python suite: 543 passed; final build/definition checks: 16 passed.
- Independent whole-change and mechanics reviews: all five material findings fixed with regression tests.
- A stale source-import test used a no-op localStorage mock; updated it to a real Map-backed fixture.
- Browser: desktop single-column sheet, 390px mobile with no horizontal overflow, recruit/caster/ranged presets, two-handed shield exclusion, browser save and portable embedded output.
- Prototype decision: freeform statblock edits are protected; reopening offers a separate draft rather than replacing those edits.
- CR remains provisional. Saved encounter groups and live tabletop synchronization remain future work.
