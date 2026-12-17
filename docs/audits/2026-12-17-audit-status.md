# Audit status and continuation

This status starts from main `c3aaa25` and tabletop `f643c8d`. The original December 16 audit is preserved as dated evidence; its findings are not a list of defects still present in the current release.

## Delivered findings

| Original finding or follow-up | Current status and evidence |
| --- | --- |
| F01–F10: manual spells, lost item edits, class clearing, grants, eligibility, Review, training alternatives, creature actions and review inventory | Repaired, with controlled regressions and subsequent native checks. See the [repair matrix](2026-12-16-audit-fixes.md). |
| U01: builder focus and keyboard navigation | Repaired, including native blur/change ordering, pointer/Tab transfer and removal/disabled-control fallbacks. See [ability methods](2026-12-16-ability-score-methods.md) and [builder follow-up](2026-12-17-builder-followup.md). |
| Interrupted drafts and dependable Review | Recovery and follow-up navigation delivered; proposals, multiclass choices and required details are reflected in Review. See [functional continuation](2026-12-16-functional-continuation.md) and [builder follow-up](2026-12-17-builder-followup.md). |
| Review laziness, print preparation, source-question navigation and coverage keyboard access | Delivered and verified separately from monster printing. See the [functional continuation](2026-12-16-functional-continuation.md). |
| Staged publication, conservative cleanup and measurement tools | Delivered. Cleanup remains explicit; the completed authoring cleanup is closed. See the [functional continuation](2026-12-16-functional-continuation.md). |
| Current-data integration and measured responsiveness | Live smoke coverage, character and reader performance repairs and installed-tabletop integration delivered. See [character performance](2026-12-17-character-performance.md) and [reader/tabletop release acceptance](2026-12-17-reader-tabletop-performance.md). |
| F11 and unauthenticated tabletop connections | Delivered on the prototype: export/restore capacity guards, four pending and 32 authenticated sockets, a fixed ten-second hello deadline and adapter lifecycle guards. See the [accepted prototype revision](https://github.com/Papuciitis/ODnD/blob/f643c8dc7eba3d50174268bfd7126479250f5aef/docs/audits/2026-12-17-tabletop-performance.md) and its linked checks. |

## Confirmed continuation findings

| Case | Current reproduction | Repair contract |
| --- | --- | --- |
| Cold monster printing | Chromium's actual PDF print pipeline produced one page without a statblock for an unopened filtered creature; opening it first produced six pages with the full statblock. The newest list also omitted unopened bodies. | Prepare bodies synchronously before collecting nested print disclosures; retain lazy normal rendering and restore earlier open states after printing. Review-card printing remains unchanged. |
| Invalid recorded HP rolls | A native level-two d10 field displayed an invalid `0`, while the preview used normalized `1`, removed the missing-roll warning and Save persisted `1`. | Validate the existing class-die bounds before mutation. Keep the displayed input, accepted draft, preview and save truthful; blank rolls retain the existing average/incomplete-build policy. |
| Repeated failed Save feedback | A controlled replay latched storage unavailable, let the first toast expire, then explicitly saved again. The dialog closed with no renewed failure announcement, although the backup header and recovery protection remained. | Reannounce the failed explicit Save through the existing status/backup route while retaining the current recovery and close policy. No data loss is claimed by this reproduction. |

The intermittent Windows publication guard was investigated separately in 30 isolated synthetic probes. Preservation did not unexpectedly change source metadata. A deliberate mtime-only change reproduced the guard and kept the old bytes. One access-denied handoff error is separate evidence and does not explain the guard. Its cause remains unconfirmed; the bounded improvement reports changed relative paths and metadata fields without weakening detection or exposing file contents.

## Accepted boundaries

- Cleric/Wizard omissions, ambiguous prerequisites and unsupported prose mechanics remain author/table decisions. Historical names are not silently aliased.
- Manual mechanics, physical-device and real assistive-technology coverage, and a real deployed Cloudflare service are distinct from the completed controlled/browser checks.
- Print verification uses Chromium's PDF pipeline. Interactive Ctrl+P and physical printing remain unverified; no conflicting shared-browser keyboard input is used to extend that coverage.
- Showing thousands of search results with the explicit All option has a documented layout cost; ordinary paginated search remains the default.
- Pre-version-1 save migrations and a new cleanup or universal-rules programme are not an automatic follow-up queue.

## Component verification

- Publication diagnostics (`b283813`): 31 publication cases completed with one Windows symlink-privilege skip; junction, read-only and hardlink cases passed. Metadata-only mutation, added/removed paths, bounded output and rollback are covered. Independent review found no weakened guard or extra successful-path filesystem work.
- Reader printing (`75964b0`): all 159 reader and 54 monster-view tests passed. Regressions cover cold filtered/newest lists, nested disclosures, manual open/tab state, repeated-print identity, lazy redraw and a real editor save/reopen. Actual Chromium PDF output now contains the cold filtered statblock in six pages and both bounded newest-family cards in 17 pages, restoring closed states; the portable HTTP page and existing review printing also passed. Page counts describe these examples, not fixed authoring expectations.
- Builder validation and feedback (`4ddf677`): all 232 affected CJS cases and the independent validation review passed. Browser checks cover valid/invalid rolls, each level's class die, partial-number `badInput`, an explicit Clear action, incomplete Save, pointer/Tab focus and Cancel. Invalid input preserves the last accepted draft/recovery and returns Save to the affected field. Clearing records `null` and retains the existing average preview; a successful correction stores the accepted value.
- Browser storage-failure replay: a sheet-key quota fault left saved bytes unchanged and recovery keys intact. After the first notice actually expired, another explicit failed Save showed a fresh live-status backup reminder. The fault hook was removed afterward. This is a controlled failure in a real browser, not a claim about every storage environment.

The [test map](../testing.md) identifies checks and their limits. Final combined validation and release acceptance are recorded separately from these component checks.
