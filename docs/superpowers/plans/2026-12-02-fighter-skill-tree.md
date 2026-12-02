# Fighter Skill Tree Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans for inline implementation and one fresh whole-branch review.

**Goal:** Display Fighter's existing skill hierarchy as readable connected columns with a disclosure per skill.

**Architecture:** A `view: skill-tree` section annotation opts into a build-generated reader projection using the existing character tree parser. A focused browser renderer presents that projection; the character builder is unchanged.

**Tech Stack:** Python compiler, vanilla JavaScript, native HTML disclosures, CSS Grid, SVG connectors.

**Spec:** [Design](../specs/2026-12-02-fighter-skill-tree-design.md).

## Constraints and review focus

- Preserve source rules and all character metadata. No coordinates or duplicate author-maintained tree.
- Recipe bullets remain rules, duplicate names remain distinct, and progression columns do not invent level requirements.
- All node rules are reachable with mouse, keyboard and touch; connectors redraw after disclosure/resize.
- Narrow screens and printing remain readable; online and offline builds include the renderer.
- Preserve the unrelated dirty original checkout. Existing push authorization applies.

## Tasks

- [x] Add failing compiler and reader tests for tree projection, own rules, prerequisites, source opt-in and ordinary sections.
- [x] Implement `class_reading.attach(sections)` and the minimal compiler/YAML annotation; verify unchanged character metadata.
- [x] Implement `ClassSkillTree.render(tree, helpers)` and reader/build integration with connected columns and per-node disclosures.
- [x] Verify browser interaction, mobile, printing and offline inclusion; update author guidance and reports.
- [x] Obtain one fresh review, fix concrete findings and run complete regression and final integration checks.

**Validation:** 458 Python tests pass. The complete JavaScript sweep passed 866 cases and encountered three unavailable-interpreter errors in the isolated worktree; all three pass with `VARA_TEST_PYTHON` pointing to the existing project environment. After integrating incoming content commit 0a70208, 70 Python and 134 JavaScript checks pass. Chrome verifies all 106 skills, 101 connections, branch resizing, separate recipe/Hex rules, keyboard, 390-pixel mobile layout, printing and offline use. The build succeeds and complete resolved character metadata is unchanged.

**Delivery:** Publish the tested feature commit to `main` under existing session authorization, verify its remote hash and preserve any unrelated work in the original checkout. Record delivery in the private progress ledger.
