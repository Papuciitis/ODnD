# Field Dossier Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the approved green field dossier to all monster presentations.
**Architecture:** Keep the existing shared statblock renderer and authoring data. Reorganize its existing nodes into a top metrics strip, reference rail, wide casting/combat column and lower encounter sections; restyle the existing selectors.
**Tech Stack:** Vanilla JavaScript, CSS, Python static build, Node tests.
**Spec:** docs/superpowers/specs/2026-12-13-field-dossier-design.md

## Global Constraints

- Preserve authored game text, complete values, source evidence, links, configurations and browser saves.
- No data changes or new runtime dependency.
- Support hosted pages, portable pages, narrow summons/editor previews and print.
- Keep green identity and core gameplay exposed. Broader pages receive a review only.

## Review Focus

- Annotated/non-numeric metrics, missing/variable/reconstructed ability scores.
- Spellcasting object rules and nested innate lists, plus linked spell details.
- Long legendary/lair/regional rules and arbitrary authored extra fields.
- Editor configurations, summon cards and widths down to 320px.
- Print and portable builds without font network access.

### Task 1: Shared rendering

**Files:** web/monster-views.js; tests/monster-views.test.cjs
**Interfaces:** preserve public statblock(entry, helpers), existing action and tools handlers. Metric strip keeps monster-stat-lead and adds monster-stat-metric rows; overview contains scores/secondary/traits; combat contains spellcasting and ordinary actions; lower monster-encounter-grid contains legendary/mythic/lair/regional sections.

- [x] Add meaningful structure/content preservation tests, verify RED.
- [x] Reorganize nodes without changing the source entry; render casting rules, level, slot values and innate lists without dropping extra authored casting fields.
- [x] Run monster views/material/editor tests, verify GREEN.

### Task 2: Styling and integration

**Files:** web/styles.css; web/app.js only if header utility layout requires it; odnd/build.py only for offline font handling if needed.
**Interfaces:** consume Task 1 classes; retain existing public selectors and behavior.

- [x] Restyle monster selectors with green/warm neutral palette, full metrics, readable headings and asymmetric columns.
- [x] Make long encounter sections and narrow/print layouts readable; compact standalone page utilities.
- [x] Build site and fixtures; run Node/Python suites and publication validation. Inspect local desktop and narrow pages through the supported browser.

### Task 3: Review and handoff

- [x] Obtain an independent review of final changes; address material findings and reverify.
- [x] Document changes in patch notes and monster guide; review classes/items/spells for the next design pass.
- [x] Commit the checked implementation on codex/field-dossier; report integration/publication state accurately.
