# Catalog update recovery

**Goal:** Recover missing old section URLs after deployment and offer a deliberate rules update when a page cannot safely adopt the new catalog.

**Scope:** Audit item 9 and the original spell-review loading failure. Shared rule configuration, condition/property declarations and tabletop resource schemas remain later batches.

**Constraints:** Do not change game data or live saves. Preserve loaded section/entry-array identity and local editor overrides. Never replace loaded definitions or a pinned character's rules silently. Require a reload for changed browser code, loaded sections, loaded builder metadata or section inventories. Recovery is limited to one fresh manifest and one current-URL retry per failed operation; ordinary connection/server errors retain normal retry behavior.

- [x] Add failing loader tests for stale review URLs, updated counts, concurrent requests, stale in-flight responses, reload boundaries, invalid manifests, failed retries and deliberate update checks.
- [x] Add a browser-client version to the build manifest and catalog version; implement bounded, deduplicated recovery with validated manifests.
- [x] Pin active character sessions and add visible update/reload controls. Save ordinary sheet edits before reloading; retain open builder/editor drafts and handle storage failures.
- [x] Add reader/sheet DOM checks for update messages and draft preservation.
- [x] Build, run affected and complete test suites, update documentation/release notes and inspect the final diff.

Completed 1 December 2026 on top of `d1cc030`. The main modular/portable build passed, along with all 234 Python checks and all 495 JavaScript checks. The loader's 18 cases include real 404/410 recovery, concurrent requests, stale in-flight section/builder responses, changed counts, empty cached sections, malformed summaries, failed deployments, pinned rules and visibility-triggered checks. DOM interactions cover reader reload/draft controls, ordinary filter inputs, pending sheet saves, unfinished builder drafts and failed device storage. Browser-only fingerprint changes preserve the section/builder JSON payloads while changing the catalog version.

JavaScript syntax and scoped whitespace checks passed. No source game data or live browser saves were edited; the existing monster-test, launcher and import work remains separate. Older tabs need one reload to obtain this updater. Shared game configuration, conditions/equipment declarations, tabletop resource definitions, stable-ID migration and cross-tab local editor invalidation remain outside this batch.
