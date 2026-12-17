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

Final combined revision, CI, hosted behavior and installed acceptance will be recorded below. The [test map](../testing.md) identifies the relevant regression files and distinguishes controlled ordering checks from native browser evidence.

Physical-device, real assistive-technology and deployed Cloudflare coverage remain separate limits. Passing these checks establishes the tested inputs and workflows, not every possible interaction.
