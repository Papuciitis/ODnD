# Readable monster ability lists

> For agentic workers: execute inline using the existing linked worktree; obtain one final whole-change review.

**Goal:** Make Eye Rays and similar monster abilities easy to scan, with named bullet options and clearly separated shared rules.

**Architecture:** Keep ordinary editable description strings. Explicit bullet lines in literal YAML prose render as semantic lists, with a bold option label and existing spell links. Audit every canonical family for other multi-option passages; preserve every word, number, condition and source record apart from whitespace and bullet markers.

**Tech stack:** Canonical YAML, existing JavaScript statblock renderer/editor, Python build and Node tests.

**Spec:** The user supplied Frost Eye’s complete Eye Rays text and requested bullet lists across other comparable monster abilities. This is a specified presentation change; the existing authoring model and user’s requested list layout settle the approach without another approval step. Continued delivery to main is authorized in this chat.

## Constraints

- No changes to game rules, names, values, active spells, review drafts or historical evidence.
- Lists remain editable in the normal description textarea and survive full-family YAML export/import.
- Render literal markup safely and retain current spell links inside options and shared text.
- Preserve concurrent work in other checkouts and integrate incoming main commits without overwriting them.

## Tasks

- [x] Audit all monster families and capture a native-data baseline; select genuinely distinct options/procedure steps for lists.
- [x] Add failing renderer checks for real lists, shared prose, continuations, literal markup and spell links; run them RED.
- [x] Implement explicit-list rendering and compact screen/print styling, keeping plain prose inline.
- [x] Format reviewed multi-option passages, append the mandatory data report and document the simple authoring convention.
- [x] Verify all native data differs only by approved presentation markers; build and run renderer/editor/reader checks, inspect desktop/mobile output, obtain one fresh review.

Publication: commit, fast-forward main, push the explicit commit to origin/main and verify the remote hash.

## Verification

Integrated the incoming test-fixture separation commit ab4b174 without changing its fixed historical corpus. Fresh live and fixture builds pass. The final integrated run passes 230 JavaScript tests and 32 Python tests. Native comparison checks all 571 entries and confirms exactly 30 description changes on 28 creatures across nine families, differing only by whitespace and bullet markers. All other fields and historical evidence remain unchanged.

Actual renderer/data inspection at desktop width 960 and mobile width 390 confirms semantic lists, readable wrapping and no horizontal overflow. One fresh review independently verified preservation and coverage. Its wrapped multiword-spell-link finding was reproduced by a failing test, corrected by joining each complete option before linking, and verified by the passing renderer/editor/reader suite. No rule or balance changes are part of this presentation work.

## Review focus

- Shared action budgets and final restrictions must remain outside lists when they apply to all options.
- Literal HTML must remain text; a list label must never become executable markup.
- Spell links must work in bullets, continuations and ordinary paragraphs.
- Long options must wrap without overflow at narrow widths and split sensibly when printing.
- Browser editing and YAML exports must preserve explicit list boundaries and every rule word.
