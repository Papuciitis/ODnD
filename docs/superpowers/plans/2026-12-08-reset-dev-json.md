# Reset Dev JSON Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this small change inline. Steps use checkbox syntax for tracking.

**Goal:** Let authors clear their browser feedback notebook deliberately.

**Architecture:** Extend `web/review-feedback.js` with one confirmed reset action used by both toolbars. Store an empty notebook with a browser-only reset marker atomically; retain the existing export/import format.

**Tech Stack:** Browser JavaScript, CSS, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-08-reset-dev-json-design.md`

## Global constraints

- Work on main; preserve rules, character saves and frozen engine fixtures.
- Run focused checks locally with Node concurrency 1; full suites run on GitHub before deployment.

## Review focus

- Cancellation must preserve stored and in-memory feedback.
- Confirmation must empty requests and decisions across reloads while retaining unrelated storage.
- A stale tab must not resurrect reset rows; a remote reset must close a request draft.
- Storage failure must retain recoverable feedback; unreadable storage must be resettable.
- Existing downloads must remain importable after reset.

## One task: confirmed notebook reset

- [x] Add failing behavior tests to `tests/review-feedback.test.cjs` for the five conditions above, exercising both toolbar controls through the real module.
- [x] Run `node --test --test-concurrency=1 tests/review-feedback.test.cjs`; confirm failures are caused by missing reset behavior.
- [x] Implement the shared confirmed action and synchronization in `web/review-feedback.js`; style the compact control in `web/styles.css`.
- [x] Run the focused feedback and reader tests; build the site and check the native desktop/mobile interface.
- [x] Update `docs/review-feedback.md` and `PATCH_NOTES.md`, review the diff.
- [ ] Commit and push main.
- [ ] Verify the complete GitHub workflow, matching live assets and clean synchronized Git state.

## Review correction

The independent review reproduced reset/new-edit and stale-form races. Replace removal with an atomic empty-notebook write plus an internal reset marker. Downloads retain the public v2 format. Five additional regressions were watched fail before the correction, including an initially empty notebook and stale input arriving before its storage event. This marker is an implementation choice needed to make the specified cross-tab reset reliable.

## Verification before publication

- 149 focused reader and feedback tests passed with Node concurrency 1; the site build passed.
- Native browser checks verified Cancel, confirmed reset, cross-tab clearing, reload persistence, the Pending reviews control and a mobile header without horizontal overflow.
- The minimized Chrome preview could not finish its dialog flow through the automation connection. The complete confirmation flow was verified in the in-app browser instead.
