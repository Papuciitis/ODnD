# Human-Readable Authoring Implementation Plan

> **For agentic workers:** Use subagent-driven-development or executing-plans. Track the authorized batch here.

**Goal:** Make existing rule data easier for N to edit, with generated bookkeeping and readable builder labels.

**Architecture:** Normalize small source declarations into existing metadata; preserve browser mechanics and printed rules. Run independent implementations for hex grants, local option annotations and label presentation, then integrate author documentation and verify the whole batch.

**Tech Stack:** Python, YAML, browser JavaScript, unittest and Node tests.

**Spec:** `docs/superpowers/specs/2026-12-02-human-readable-authoring-design.md`.

## Constraints and review focus

- Baseline `e8d4151`: build, 375 Python tests, 820 JavaScript tests and a fresh browser create/save/reopen/cancel check passed. Do not repeat unchanged baseline suites.
- Preserve source rule text, quantities, ownership, manual costs and complete derived behavior. No entry-name handlers, registry or save migration.
- Preserve `.task-tools/`, `Open-Vara-Tabletop.cmd` and `monster-import/`; only stage intended task files.
- Reject malformed source declarations with useful local context. No silent duplicate or ambiguous feature/option attachment.
- Keep recurring `allLevels`, literal routes, copied pairs and owner-specific casting modifiers correct.
- Bind ordinary local bonuses and default layouts to their explicit owning level; a later prose rider must not repeat the base bonus. Recurring literal automation follows the explicit `allLevels` layout.
- Hex gates exclude their own grants; generated controls retain the actual seven bundles and manual costs. Authors should not coordinate repeated IDs/maps.
- Readable single-list labels must work for unfamiliar owners; meaningful multi-list labels and explicit overrides must survive.

## Tasks

- [x] Hex authoring: add a focused helper and mechanics hook, meaningful failing/negative tests, migrate the seven bundles, compare expanded mechanics and run focused hex checks.
- [x] Local annotations: add one source normalizer/compiler hook, test renamed scalar/list/mapping/class/race/literal cases and errors, migrate all 28 layouts and unambiguous option mechanics, verify parity.
- [x] Human labels: reuse shared label handling in builder and warnings, test real Dwarf and unfamiliar lists, preserve multiple-list/override behavior.
- [x] Author guidance: add short recipes and inline examples; separate technical explanations, update project priorities, active guides, remaining inventory, patch notes and append-only data report.
- [x] Integration: freeze code, compare all catalog rules and full builder metadata with explicit presentation exceptions, build, review, fix meaningful findings, run complete suites and browser verification.
- [x] Delivery: commit on task branch, include any newer author changes, fast-forward main, push and verify remote hash plus clean tracked tree.

Final validation: the build succeeds; all 407 Python tests and 833 JavaScript tests pass. Independent review replayed all ownership, recurrence, shared-alias, validation and label findings successfully. The complete comparison retains all 1,930 published entries and all resolved character mechanics, allowing only generated relative annotation differences and the order of the diagnostic coverage inventory. A real Chrome check verified readable Dwarf navigation and Review warnings, HP withdrawal/restoration, unchanged AC, and save/reload with no console errors. Nine guide examples parse and all five mechanics recipes pass the shared validator. Origin remained at baseline `e8d4151` on the final fetch.
