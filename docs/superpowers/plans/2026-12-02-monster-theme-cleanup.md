# Monster Theme Cleanup Implementation Plan

> **For agentic workers:** Root owns compiler, source assignments and documentation. Delegate independent client/editor/importer work and a read-only editorial audit; obtain one fresh whole-branch review.

**Goal:** Replace fifteen confusing exclusive themes with eight broad, useful encounter suggestions and sensible overlap.

**Architecture:** Keep `encounter_theme` beside each creature as a name or short list. Generic compiler/editor validation preserves the shape; browser grouping and matching handle individual labels. Families and creature rules stay unchanged.

**Spec:** [Design](../specs/2026-12-02-monster-theme-cleanup-design.md).

## Constraints and review focus

- No taxonomy registry, additional hierarchy, source duplication, compatibility layer or monster-family rearrangement.
- Preserve every game value, creature identity, source note and resolved character mechanic.
- Audit all current creatures; overlap must have actual rule/source support rather than inferred allegiance or habitat.
- Count each creature once per theme, match secondary labels and retain family/type/CR/search intersections.
- Editor cancellation, unchanged scalar/list shapes, YAML imports/exports and all three importer retain paths must work.
- Historical indexes cannot override current editorial tags; retain strict historical/game-field assertions.

## Tasks

- [x] Freeze the current catalog/mechanics/typed sources and complete the editorial and consumer audits.
- [x] Add failing validator/consumer tests; implement shared name/list validation and corresponding browser/editor/importer support.
- [x] Apply the complete reviewed eight-theme source migration in one batch; update authoring guidance and the append-only report.
- [x] Run affected source/client/importer tests, exact game-field comparisons and actual browser checks; review and resolve concrete issues.
- [x] Inspect incoming commits and prepare the reviewed task files for publication.

**Validation:** 317 creatures, eight themes, 239 single assignments and 78 two-theme assignments. Affected-module runs passed 64 Python and 122 JavaScript tests; the review corrections passed seven Python and 41 JavaScript tests, and all ten importer tests were rechecked. The build and actual Chrome checks pass, including combined filters, editing/cancel/clear, exact typed family export, mobile and offline use. Every non-theme game/source field and complete character metadata compare unchanged. Independent review is clear.

**Delivery:** Publish under the session's existing push authorization, verify the remote hash and record it in the private progress ledger. Preserve unrelated work and keep the platform-managed primary checkout.
