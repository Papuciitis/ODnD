# Monster addition batches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a visible Newest additions toggle with descriptive batch headings and separators.

**Architecture:** Keep stable addition membership in optional `source_addition_batch` evidence (`id`, `label`, numeric `order`). Group already-filtered and sorted reader rows without changing creature records or exports. Preserve mode in the URL with `newest=1`.

**Tech Stack:** Vanilla JavaScript/CSS, JSON provenance, Node test runner, Python catalog build.

**Spec:** `docs/superpowers/specs/2026-12-03-monster-addition-batches-design.md`

## Global Constraints

- No visible dates/timestamps in batch headings.
- Preserve existing filters, sorting within batches, canonical opening/editing/export, and ordinary browsing when off.
- The newest batch is **Elven creatures & other monsters**, 67 creatures.
- Only explicit recorded batches receive labels; unmarked entries are **Earlier additions**.
- No creature rules changes, inferred source dates, or new family registry.

## Review Focus

- Empty filtered groups disappear and counts reflect visible rows.
- Malformed/missing metadata falls back safely; labels render as text.
- Refresh and filter navigation preserve the toggle; off restores the prior display.
- Renaming/editing/moving does not change membership; source exports stay intact.
- Long labels, narrow screens and keyboard focus remain usable.

### Task 1: Grouping, metadata and reader integration

**Files:** `web/monster-views.js`, `web/app.js`, `web/styles.css`, `reference/monsters/provenance.json`, `tests/monster-views.test.cjs`, `tests/compendium-reader.test.cjs`, `docs/monster-organization.md`.

**Interfaces:** `additionGroups(rows)` returns newest-first `{id,title,order,rows,count}` groups, preserving input order inside each group. `additionList(rows, helpers)` renders headings/counts and existing expandable lists.

- [x] Write grouping and reader tests for order, fallback, filtered counts, text labels, URL state, mode restoration and canonical links.
- [x] Run new tests and confirm missing grouping/toggle failures.
- [x] Implement helpers, native checkbox, URL mode and separators; assign metadata to the 67 and 87 explicitly recorded batches; document future assignment.
- [x] Run focused suites and build; verify 67/87/243 membership and unchanged creature/export data.
- [x] Inspect desktop/mobile and keyboard operation; request fresh branch review and address important issues.
- [x] Record verification, commit, and integrate/push to main using the user's existing delivery preference.

## Verification

- Full JavaScript suite: 916 passed; full Python suite: 513 passed.
- Focused reader/views/catalog suite: 106 passed, including exact family exports. Build succeeds with 397 creatures.
- Desktop and 390px mobile inspected; checkbox verified by keyboard. Source evidence stays identical apart from addition metadata.
- Fresh review found an equal-order collator error; regression reproduced and fixed before final verification.
- After incorporating main's spell-creature source cleanup, the fresh build, 107 affected JavaScript tests and 20 affected Python checks pass. The upstream evidence is unchanged apart from addition metadata.
