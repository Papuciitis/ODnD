# Dev Feedback Implementation Plan

> **For agentic workers:** Use executing-plans for inline implementation and a final independent review. Steps use checkbox syntax for tracking.

**Goal:** Request review of any entry with a dialog note and export all browser feedback from one global button.

**Architecture:** Extend `web/review-feedback.js` with separate request records and version-2 backups, reading existing version-1 notebooks. Mount its request control in `showEntry` and its export control in the masthead. Preserve authored rules and the existing review editor.

**Tech Stack:** Existing plain JavaScript, native dialog, localStorage, CSS, Node test runner and Python site builder.

**Spec:** `docs/superpowers/specs/2026-12-07-dev-feedback-design.md`

## Global Constraints

- Main only; preserve existing saved feedback, game rules, trees and calculations.
- Requests include section, entry ID, source, group, name, requested boolean and literal notes.
- Empty notes are valid; Cancel/Escape do not save; unchecking clears a request.
- No changes to the frozen engine fixture archive or published data.

## Review Focus

- Cancel, Escape and editing an existing dialog preserve the previous saved request.
- Identical names in different sections remain independent.
- Existing version-1 imports and stored notes remain exportable alongside new requests.
- Malformed imports change neither notebook; unavailable storage keeps an exportable in-memory copy.
- Global export includes off-page records and the latest saved feedback from another tab.

## Task 1: Versioned notebook and request dialog

Files: `web/review-feedback.js`, `tests/review-feedback.test.cjs`.

- [ ] Add failing synthetic tests for request dialog saving/cancelling/editing/clearing, empty and literal notes, collection identity, reloading, combined export/import, version-1 imports, invalid requests, storage failure and cross-tab exports.
- [ ] Run `node --test tests/review-feedback.test.cjs` and inspect the expected failures.
- [ ] Add `renderRequest(section, entry, {el})`, `devToolbar({el})`, request state and version-2 parsing/export to the existing feedback module. Both download buttons use the same export. Retain the original review editor API.
- [ ] Run the notebook tests to green.

## Task 2: Compendium integration and delivery

Files: `web/app.js`, `web/index.html`, `web/styles.css`, `tests/compendium-reader.test.cjs`, `docs/review-feedback.md`, `PATCH_NOTES.md`.

- [ ] Add failing reader tests for controls on ordinary and review entries, dialog notes across navigation, the global button outside the review section, and identical names in separate sections.
- [ ] Mount the global control in the masthead and request controls in individual entry headings; add responsive dialog/control styling and print exclusions.
- [ ] Document version-2 exports and the exact-identity handoff for future review applications; update patch notes.
- [ ] Run focused tests, the full Python and Node suites, and a fresh site build. Inspect the dialog and download in a browser at desktop and mobile widths.
- [ ] Obtain an independent final review, resolve material findings, commit and push to main, verify CI and live assets, and leave Git clean.

## Verification record

The implemented notebook has 19 passing synthetic tests, including the reproduced cross-tab fixes. All 118 reader tests also pass, and native desktop/mobile checks verified the dialog, optional blank note, cancellation, persistence, download and header position. Rule collections, character calculations and definitions match the previous release. The PC crashed during the concurrent full local suites, so those interrupted runs are not counted as passing. After recovery, all 137 focused tests passed with `--test-concurrency=1`; the full Python/Node suites and fresh build run in GitHub before deployment.
