# Elven Creatures Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans for integration; the independent content drafts use superpowers:dispatching-parallel-agents. Track completed work below.

**Goal:** Add the approved 67 creature profiles to the existing Monster manual.

**Architecture:** Author three independent sets of creature/evidence records in scratch files, then merge them into the existing canonical family YAML and provenance archive. The existing compiler and reader require no code changes.

**Tech Stack:** YAML source collections, JSON evidence, existing Python compiler/build and monster tests.

**Spec:** `docs/superpowers/specs/2026-12-03-elven-creatures-design.md`, approved by the user on 2026-12-03.

## Global Constraints

- Exactly 64 primary profiles and three supporting profiles; preserve every existing creature.
- Ordinary elves select one existing trait, have humanoid and fae types, and include Tracing in a finite rest-die pool.
- Preserve source facts separately from authored/repaired mechanics; named NPCs use reusable descriptive names.
- Use current weapons, Block, conditions, rests and verified spell names; bounded summons resolve to actual profiles.
- No changes to player ancestries, classes, spells, equipment or global rules; no publication is included.

## Review Focus

- A successful Block prevents damage and attached strike riders.
- An ancestry trait's ability, damage, HP, DC, healing and sight benefits appear exactly once.
- Summons, reflections and threshold-triggered resources cannot produce unbounded loops.
- Source-only concepts have explicitly authored statistics, while printed numerical facts remain traceable.
- The blade dancer cannot cast spells or attune, and its bow routine respects Reload.

## Task 1: Source and authoring contract

- [x] Record all roster rows, source images/webpages, intended family and selected trait in a source manifest.
- [x] Prepare independent draft locations and common authoring requirements.
- [x] Capture the existing canonical creature/player-file state for preservation checks.

## Task 2: Independent creature drafts

- [x] Draft the 25 ancestry concepts, including the bronze construct.
- [x] Draft the 23 additional elven concepts, including the altered aether elder.
- [x] Draft the 16 other supplied creatures and three supporting profiles.

Each draft produces a JSON list of `{name, family, entry, evidence}` records. Only the integrator writes canonical family files and the shared provenance archive. Each record has a complete six-score statblock, table-ready actions, readable lore, source reference and honest evidence.

## Task 3: Integration and checks

- [x] Add meaningful content checks for the approved roster, ancestry separation, supporting references and selected trait invariants; observe missing-content failures before integration.
- [x] Append the records to family YAML and provenance; create `half-elves.yaml`.
- [x] Publish an author-facing source/coverage guide and complete the source manifest.
- [x] Verify preservation of existing entries and player-rule files, load/compile the full catalog, and run relevant existing monster tests.

## Task 4: Review and final verification

- [x] Review the integrated batch for source coverage and playability; fix material findings.
- [x] Build the site and inspect representative compiled profiles and their source panels.
- [x] Run appropriate Python and browser-catalog checks and `git diff --check`.
- [x] Report the added profiles, validation and provisional encounter-rating limitation.

## Execution record

- User approved the complete design and explicitly requested all 67 creatures.
- Work stays in the existing canonical checkout, on a dedicated `codex/` branch, preserving the project's documented one-working-copy arrangement.
- Content drafting is separated into independent scratch outputs to avoid shared-file edits.
- Independent rules review found and resolved magical-fire regeneration timing, creator-death sapling behavior, mount/summon command interaction, and a Woven armor label. The blade dancer's source Athletics expertise is explicit.
- All batch Overdraw profiles explicitly choose Strength damage, matching the builder default; the table's global Overdraw ambiguity remains open.
- Preserved all 330 existing creature/evidence records and 153 other player/rule files. The rebuilt manual contains 397 creatures.
- Seven new batch integrity/source checks pass; all 67 compiled statblocks rendered with six scores and collapsed source notes, and all five supporting-profile links resolve.
- Full Python suite: 509 tests passed. Full JavaScript run initially passed 907/909; its two failures were resolved and their complete affected files rerun successfully (55 character-event tests and five monster-catalog tests).
- Corrected source evidence to use readable string `source_ref` values and neutral `source_system` categories, preserving the original structured references and system labels in separate archived fields.
- The spell-picker failure also reproduced against unchanged HEAD data. A local pagination-aware test fix passed; fetching before delivery revealed an upstream fix for the same assumption, so delivery keeps the upstream test instead of the duplicate local edit.
- Site build and `git diff --check` pass. The user subsequently requested a push of `codex/elven-monster-batch`; delivery preserves the latest upstream spell option and test fix. No deployment is part of the branch push.
