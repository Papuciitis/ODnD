# Audit repairs — 16 December 2026

This delivery implements the eleven functional findings and the keyboard-focus finding from the [system audit](2026-12-16-full-system-audit.md). Four agents divided implementation and review, starting with crashes and lost edits. All **2,113 automated tests passed**, alongside the live checks and both builds. The [validation receipt](../../reference/audits/2026-12-16/repair-validation.json) records the commands, counts and limitations.

## Repairs

| Finding | Implemented behavior | Regression coverage |
| --- | --- | --- |
| F01 — Manual spell sheets | Manual sheets have empty local choice storage during derivation and stay manual when using upgraded spells | Add through sheet UI, render, backup export/import and reload with nonempty metadata |
| F02 — Magic-item stale saves | Save, reset and import reject a changed device-storage snapshot before overwriting edits; storage failures retain an exportable draft | Two-tab edits, same/different items, reset/import, read/write failure and editor error display |
| F03 — Starting-class clearing | Removing a starting owner removes its levels atomically; a remaining class becomes the starting owner with its saved choices | Single/multiclass removal and replacement, valid Review/save and cancellation isolation |
| F04 — Hosted spell grants | Required reference sections load before first reconciliation; builder saves also load spells when projected rows have not yet been saved | Ancestry/feat grants with and without saved rows, delayed loading, failed load with exact storage preservation and successful retry |
| F05 — Independent spell routes | Reconciliation keeps class and feature grants by independent row identity | Both acquisition orders, two classes, two features, casting abilities/preparation, resource/manual routes and selective removal |
| F06 — Throw prerequisites | Eligibility recognizes the actual numbered Throw property and checks real equipment training | Named-weapon/group training and untrained/nonthrowable controls, including actual thrown attack generation |
| F07 — Complete casting Review | Review shows every class's capacity, selected counts and warnings using class-scoped selections; feature spells have their own source list | Secondary caster omissions, selected-caster-independent Review, per-class labels and incomplete save support |
| F08 — Relic training | One explicit skill/tool/weapon-group choice activates only its selected field/effect; the former compulsory extra skill is removed | All three alternatives through builder controls, Review, save and backup; old ancestry YAML values verified unchanged |
| F09 — Creature action deduplication | Only equivalent complete records within the same action category deduplicate | Same prose across all six categories; different costs/DCs/nested fields; equivalent object-key order |
| F10 — Source review inventory | Publication reuses the compiler's existing rejection/reopening and identity-matching policy | Absent/empty/blank/resolved feedback, explicit reopening, explicit-details YAML and ambiguous/case-variant identities |
| F11 — Restorable tabletop backups | Browser files, exports and both HTTP adapters share a 32 MB compact UTF-8 payload limit; saves reserve normalized restore capacity before persistence | Large tokens/maps, browser-file parsing, HTTP restore, UTF-8 bytes, near-cap private defaults and failed map/import persistence |
| U01 — Keyboard focus | Builder changes restore the actually focused control and full text selection; explicit stage/task navigation focuses the appropriate heading | Select/text replacement, selection direction, stage/task focus, search selection and persistent header focus retention |

The new Relic declaration sits beside its existing proficiency lines. Those lines and all prior ancestry game-rule values are unchanged. Its separate named-tool proficiency retains the existing manual treatment. No author rulings, save migrations, dependencies, broad cleanup or deployment were added.

Publication initially exposed an existing checker gap for the compiler's owner-level ancestry `:automation` trait. A bounded correction now requires a current ancestry, its actual declaration, and an exact matching metadata trait/automation binding. Positive and negative regressions ensure arbitrary suffixes or other owners remain rejected.

## Independent tabletop change

The installed prototype is a separate Git checkout under `.task-tools/tabletop-prototype`. The backup repair was prepared on `codex/fix-tabletop-backup-2026-12-16` and committed to the existing prototype branch, `codex/tabletop-prototype`, as [703d07b](https://github.com/Papuciitis/ODnD/commit/703d07bfdf50621ebbeb5089cebf5f1c2a18bc97). Its code and generated local site were updated there. A [portable repair patch](../../reference/audits/2026-12-16/tabletop-backup-fix.patch) is preserved with the main audit evidence because that checkout is ignored by the main repository. Its reverse application check passed against the repaired checkout before committing.

The payload cap is checked in UTF-8 bytes, including map data. Compact downloads fit the request limit; file loading also accepts indented/BOM backups. A mutation that would create an unrestorable campaign is rejected before the saved room changes. Independent review caught private-token default expansion near capacity; the guard now checks a detached restored DM projection as well, without altering the exported private view or template/event identities. Failed map saves/imports remove their staged asset and keep the original saved room/map.

All 107 tabletop tests pass, including the real local WebSocket round trip and simulated Cloudflare adapter checks. An initial parallel run had one 20-second transport timeout under contention; the final run used sequential file scheduling and passed without changing test timeouts. Its build also passed, and the published app/helper bytes match their sources.

## Verification

| Check | Result |
| --- | --- |
| Controlled regressions for the original defects | Expected failures observed before implementation; focused repair checks passed |
| Stable browser fixture preparation | Passed |
| Main build | Passed; 13 sections / 2,565 entries |
| Publication validation | Passed after the synthetic-ancestry owner correction; 28 HTML files in this existing local output |
| Original engine audit scenarios | All three now pass; zero original engine failures reproduced |
| Live class/level smoke matrix | 144 passed; fresh full-HP checks passed |
| Ancestry source integrity | All previous YAML values compare equal after removing only the newly added local declaration |
| Independent UI/compendium review | Approved |
| Independent tabletop review | Approved after the capacity-edge regression and repair |
| Full Python regressions | Final run passed: 790 tests |
| Full Node regressions | Final rerun passed: 1,216 tests, zero failed/cancelled/skipped |
| Tabletop regressions | 107 passed, zero failed/cancelled/skipped |
| Main and tabletop whitespace checks | Passed |

Earlier Python runs were stopped when the publication correction and its stale live-test policy became apparent; the final run starts from the corrected code and aligned integration tests. The initial Node run caught nine exact-heading-markup assertions; the affected label checks and complete rerun passed after switching to semantic heading identity. Test timings are affected by concurrent local work and are not performance benchmarks.

## Content updates and deployment

The repairs do not add special cases keyed to live character, class, feat or item names, and the new automated tests do not fix the live catalog's names or counts. Relic's training mechanics are declared beside its own rule in YAML and use existing generic choice controls. Fixed example numbers and names belong to controlled engine fixtures or synthetic tests; they are independent of normal live-content additions, removals and renames.

The nine JavaScript failures were exact `<h2>…</h2>` markup assertions, not incorrect rendered labels. The tests now identify the semantic task heading used by production focus handling, accept attribute changes and additional stage headings, and still check the complete decoded title plus the existing navigation/effect/save behavior.

The existing fast publication and full regression workflows remain separate. Ordinary content changes run the build and current-source publication validator; they do not wait for the full Python/Node engine suites. Implementation changes also run the separate regression workflow. No full-suite publication gate, extra dependency, live fixed-count assertion or deployment delay was introduced.

The README now gives ordinary content edits the short build/validate path and separates the full implementation checks. Its stale description of Pages running the full suites was corrected to match the actual workflows.

GitHub evidence for the audited base commit confirms the separation: [publication run 49641555816](https://github.com/Papuciitis/ODnD/actions/runs/49641555816) started at 20:36:53 UTC on December 15 and completed with its final update at 20:37:40, about **47 seconds**. The [independent regression run 49641556262](https://github.com/Papuciitis/ODnD/actions/runs/49641556262) started at the same time and completed at 20:53:20, about **16 minutes 27 seconds**. Both succeeded. These are prior-run observations, not a deployment of this repair or a future timing guarantee.

The live integration test also had an outdated copy of the old source-owner/review-inventory policy. It now uses the shared publication validator for real compiled data. Independent synthetic positive/negative policy tests still check exact acceptance/rejection behavior, and compiled-versus-raw inventory comparison remains. Correct new declarations no longer need matching edits to a second copy of that policy.

Supported structured rule fields drive calculations. Changing an unsupported mechanic or only changing its prose still needs the corresponding implementation/declaration work; a test suite cannot infer a new game mechanic from unrestricted text.

At the original repair-validation stage, native browser attachment timed out. Focus was checked through DOM interaction tests and code review, and no deployment had been performed. The deployment follow-up below supersedes that browser limitation; screen-reader testing remains outside the completed checks.

## Deployment follow-up

The main repair commit `d469a4f` was pushed to `main`. [Pages run 49834177777](https://github.com/Papuciitis/ODnD/actions/runs/49834177777) succeeded from 15:33:22 to 15:34:12 UTC, about 50 seconds, independently of the full regression workflow. The hosted release passed eight functional smoke scenarios and all 55 fetched assets matched the expected build byte-for-byte.

Native Chrome then exposed an additional focus edge case: replacing a focused starting-class dropdown can synchronously commit a pending change while its old DOM node is being removed. Reentering the dialog render during that replacement raised `NotFoundError`. Builder rendering now guards the entire replacement and focus-restoration operation with `try/finally`; input and change events from outgoing controls are consumed before they can alter the draft or render again.

An opt-in DOM simulation reproduces that browser event ordering through the real delegated change handler. The regression failed before the guard, passes with the repair, and checks that an intentionally stale outgoing value cannot restore the cleared class. A mutation retaining only the render guard still fails that draft-state assertion. All 117 builder, character-event, audit-core and readable-label tests passed after this follow-up. The earlier 2,113-test result above predates this small follow-up and is reported separately.

The clean follow-up build passed publication validation with 13 sections, 2,565 entries and 10 pages, and its eight functional smoke scenarios passed. In native Chrome, typing retained focus, stage navigation focused its heading, keyboard class selection and clearing retained the dropdown focus, Review reflected the cleared class, and cancellation completed without console errors. Existing hosted character records were left unchanged; browser tests used unsaved drafts. Live global search and spell previews, including upgrade rules, also passed without console errors. The final deployed release is checked again after pushing this follow-up.

Both workflows subsequently passed for `1482205`: [Pages 49836630794](https://github.com/Papuciitis/ODnD/actions/runs/49836630794) and [full regressions 49836630890](https://github.com/Papuciitis/ODnD/actions/runs/49836630890). The full regression logs report 790 Python tests with nine Windows-only launcher tests skipped on Ubuntu, followed by 1,217 JavaScript tests with zero failures, cancellations or skips. The full local Windows suite reported above includes those launcher tests. Native Chrome and all eight hosted smoke scenarios also passed for the deployed `catalog-5d6da7c931e3` / `client-2f8b58d4370c` release. No CI repair was required.

## Review checklist follow-up

After CI was green, the user authorized proceeding to the next audit improvement and pushing the finished work. A controlled reproduction confirmed that a parent feature could show all picks selected while its required details remained empty; Next unfinished choice then skipped those details, and Review offered no route back to them.

The builder now uses its existing source specifications and exact task/source/option identities to expose required details beside parent picks, include them in Next unfinished choice, and offer actionable Review entries. Navigation selects the owning option and focuses the task heading. Optional and conditional alternatives follow the engine's existing missing-choice result. Repeated sources remain distinct; linked details route to controls that are actually displayed. Features granting feats retain access to their own required details. Next unfinished choice is disabled when the stage is complete.

Fourteen new controlled and delegated-event regressions cover these behaviors, including completing a detail, cancellation, incomplete saving, spell/feat stage routing and repeated-source labels. The final focused run passed 131 tests with zero failures, cancellations or skips. Twenty-one publication tests and a clean build/publication check passed (13 sections, 2,565 entries, 10 pages). All eight built-release functional smoke scenarios and all 55 asset-integrity comparisons passed. The nine Windows-only launcher checks also passed locally after the original Ubuntu CI run skipped them as designed.

Native Chrome verified a current Elf/Fighter feature: Review opened Arcane Intuition's required cantrip control and focused Elven Traits; selecting the cantrip removed its pending action. An unfinished character saved and reloaded successfully. Final controls were checked at a 390px viewport: Review buttons are 44px high, no page overflow occurred, skill-task navigation focused its heading, cancellation worked and no console errors were captured. The temporary viewport override was reset. These are desktop browser checks at a narrow viewport, not physical-phone or screen-reader tests. Authored rules, save formats and the independent fast publication workflow remain unchanged.
