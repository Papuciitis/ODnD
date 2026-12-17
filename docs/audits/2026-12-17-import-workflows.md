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

Final combined revision, CI, hosted behavior and installed acceptance will be recorded here after integration. The [test map](../testing.md) identifies the relevant regression files and distinguishes controlled ordering checks from native browser evidence.

Physical-device, real assistive-technology and deployed Cloudflare coverage remain separate limits. Passing these checks establishes the tested inputs and workflows, not every possible interaction.
