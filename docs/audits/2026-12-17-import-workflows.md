# Import and export workflow continuation

This continuation starts from main `6ae3e3d` and prototype/installed `8dba2dc`. The earlier [audit status](2026-12-17-audit-status.md) remains dated evidence of delivered findings. A fresh, bounded review found four supported workflow defects; it did not reopen accepted game-rule decisions or the completed authoring cleanup.

## Confirmed defects and repair contracts

| Component | Reproduction | Required behavior |
| --- | --- | --- |
| Character backup import | Hold a backup read, open an inventory editor on the original sheet, then complete the import. The old editor remains connected and subsequent typing changes the imported sheet's item. | A newer sheet/dialog intent owns the UI. Ignore abandoned import continuations, preserve accepted outgoing edits and prevent detached controls from writing to a replacement sheet. Successful shared rule loads must remain usable after partial failure or cancellation. Old queued close events must not cancel newer requests. |
| Monster editor | Hold a source import, open that creature's editor and change HP, finish the import, then save the older draft. The draft overwrites the newly imported entry and its other fields. | Compare the effective same-entry value with the editor's opening baseline. Keep a conflicting draft open and preserve the completed import; unrelated changes and new/duplicate drafts remain usable. |
| Feedback notebook | Start a Dev JSON import, confirm Reset, then finish the older file read. The cleared decisions and notes return. | Invalidate older UI imports on confirmed reset, including synchronized reset changes at the final mutation boundary. Preserve canceled resets, fresh post-reset imports and the explicit raw merge API. |
| Tabletop export | Start Export in table A, leave or switch session, then complete or reject the old backup request. A download or old-server notice appears in the newer workflow. | Check the captured table/server/key/generation/actor session before creating export artifacts or showing success/error feedback. Ordinary updates within the current session remain valid. |

No authored rules, game values or save schema change. Development-save migration and compatibility work is outside this batch.

## Verification

The character commits `9722e4d` and `81d99ef` passed 250 affected CJS cases and independent review. Added regressions include both partial-load orderings, an earlier queued ordinary close before an import-owned close, canceled native close and detached outgoing controls. A real file-picker/deferred-read check preserved the newer original-sheet editor and allowed a fresh same-file retry. Final Chromium checks observed native close delivery after `close()` returned, then verified Escape, a vetoed Escape and subsequent ordinary closes without leaked ownership records. The full import/close interleavings remain controlled regressions rather than claims of every native event ordering.

Reader commit `1f99ad3` passed 267 cases across reader, monster-editor, feedback and popup suites. The conflict tests preserve the newer entry and readable old draft while allowing unrelated, semantically unchanged and new/duplicate edits. Feedback tests include reset synchronization at the final mutation boundary, canceled/failed resets and fresh imports. Isolated Chromium DOM/form checks preserved an imported creature after an older draft's Save, kept the feedback notebook empty after an abandoned import, and accepted a fresh same-name post-reset import without console errors.

The coordinator merged only tested commits and verified all three production modules against their reviewed SHA-256 values. The combined source passed fresh fixture and live builds (13 sections/2,470 entries/10 pages and 13 sections/2,565 entries/10 pages), publication validation and all 1,463 CJS cases with zero failures, cancellations or skips. Python implementation and authored data are unchanged; full Python regressions remain part of the exact-commit CI gate.

The [test map](../testing.md) identifies the relevant regression files and distinguishes controlled ordering checks from native browser evidence.

## Main release acceptance

The combined runtime is pushed as `af8038acfd8d7aa022953e01cc54aebb37e4b0e4`. [Exact CI 50066833496](https://github.com/Papuciitis/ODnD/actions/runs/50066833496), attempt 1, completed 845 Python tests with 12 skips and passed all 1,463 CJS cases with zero failures, cancellations or skips. Its current-site build passed. [Pages 50066833505](https://github.com/Papuciitis/ODnD/actions/runs/50066833505) succeeded. The coordinator independently checked the exact commit's runs and completed job, and retained the actual test log.

The actual HTTPS character controller matches the full reviewed source hash. A real file chooser with a deferred read preserved the newer original-sheet editor; subsequent typing changed only the original. Reselecting the same file imported a separate identity with the intended item and retained the original edit. Escape and Done returned usable focus. Disposable sheet/draft state and the file-read hook were restored, with zero page errors.

Five reader HTTPS resources match the fresh integration build byte for byte. Real form controls reproduced the monster conflict and feedback reset/retry behavior without console errors. This hosted reader check used per-tab in-memory Storage and temporary module instrumentation to avoid existing notes; actual browser Storage persistence was checked in the earlier isolated local browser run. It is not a claim that the hosted smoke exercised persistent user storage.

The primary checkout fast-forwarded cleanly and rebuilt successfully on its first attempt. Independent verification matched all 68 fresh current output files and all three reviewed production sources. The existing 365 historical output files were retained under publication policy. Main serves `catalog-5f566f07bbb7` / `client-ea7611d83b00`.

## Prototype release checks

Prototype `9c60d30e2157e489ee1bd50e91d0ce7315e3dc49` contains the exact main release and export checkpoint `1c271d4`. The export continuation uses the existing session identity; no permission, server deadline or game-rule behavior changes. Review confirmed the merged controller retains both import/close ownership and the prototype's Fatigue, condition and linking hooks.

Twelve stale-export cases failed before the repair. All 29 related cases then passed, including active-session success/error, bytes, filename and URL cleanup. Final local verification passed all 215 tabletop cases without failures, cancellations or skips, 381 affected CJS cases, the Python build contract, generated-rule checks and the first traced actual publication with three unchanged snapshots. The post-build Cloudflare dry run and all five built browser scripts passed. The new browser family held a real backup response until Back/opening another table, then settled success or failure; neither created an abandoned download or notice, and the newer table remained active. No page errors or QA issues were reported.

[Exact prototype CI 50068454151](https://github.com/Papuciitis/ODnD/actions/runs/50068454151), attempt 1, completed 852 Python tests with 18 Windows-only skips, and passed all 1,475 CJS cases and all 215 tabletop cases, with zero CJS/tabletop failures, cancellations or skips. The build, Cloudflare dry run, five browser scripts and artifact upload succeeded. The coordinator independently checked the exact commit's run and job and retained the actual logs; artifact `17124092354` contains the tested prototype output.

## Installed acceptance and closure

The installed prototype fast-forwarded cleanly from `8dba2dc` to `9c60d30`. The first traced build passed with three unchanged snapshots, and the normal Windows NoBrowser launcher passed. The coordinator independently verified the clean installed revision, both remote refs and exact main ancestor, all 96 fresh current files, 87 served resources and 63 canonical Git assets. The check explicitly includes `tabletop/app.mjs`, so the repaired export handler is present in the served installation. All 22 compact helpers retain their intended order and builder/draft UI exclusion.

The running server fingerprint matches all 11 launcher sources (`51ccbde896763d134644eb891f7c9c423665215d7caedbb6572f6854aa9b0059`). Unchanged backend sources allowed reuse of the verified server. Installed versions are `catalog-76d2917a4964` / `client-7655f4c8d7d2`.

Fresh public desktop/390-viewport checks passed loaded Lexend, layout and zero overflow or page errors, without room, catalog or WebSocket access. The helper HTTP check passed the expected main ancestor, current manifest, exports and ordering without room/WebSocket access, storage writes or errors. No campaign, save-migration or development-save compatibility pass was added.

All four confirmed workflow defects in this continuation are repaired. No additional confirmed issue remains from this bounded pass. Accepted author/table decisions and coverage limits remain separate from this closure.

This final receipt is documentation only. Tested runtime revisions remain main `af8038a` and prototype/installed `9c60d30`; no further tabletop merge or installation is required for the report update.

Physical-device, real assistive-technology and deployed Cloudflare coverage remain separate limits. Passing these checks establishes the tested inputs and workflows, not every possible interaction.
