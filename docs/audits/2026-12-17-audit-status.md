# Audit status and continuation

The latest [training and sight-source integration](2026-12-17-training-and-vision-sources.md) records the subsequent proficiency calculation repair, chooser/languages changes and shared source metadata. The separate tabletop spatial feature has its own release gates.

The latest [daily actions and death-save continuation](2026-12-17-daily-actions.md) records the subsequent workflow review and requested character improvements.

The subsequent [import/export workflow continuation](2026-12-17-import-workflows.md) records the next bounded review and its release acceptance. The revisions below describe this earlier completed release.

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
| F11 and unauthenticated tabletop connections | Delivered on the prototype: export/restore capacity guards, four pending and 32 authenticated sockets, a fixed ten-second hello deadline and adapter lifecycle guards. See the [prototype guide](https://github.com/Papuciitis/ODnD/blob/f643c8dc7eba3d50174268bfd7126479250f5aef/docs/tabletop-prototype.md) and [socket limits](https://github.com/Papuciitis/ODnD/blob/f643c8dc7eba3d50174268bfd7126479250f5aef/tabletop/server/socket-limits.mjs). |

## Confirmed continuation findings

These baseline defects are repaired in main `b7d9186`; release checks are recorded below.

| Case | Baseline reproduction | Repair contract |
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

## Main release acceptance

The combined runtime is pushed as `b7d9186b192c66ee54541e99442c6f612a5357eb`. Fresh fixture/live builds passed 13 sections/2,470 entries/10 pages and 13 sections/2,565 entries/10 pages. All 1,420 local CJS cases passed, with no failures, cancellations or skips.

[Exact CI 50047416616](https://github.com/Papuciitis/ODnD/actions/runs/50047416616), attempt 1, passed 845 Python cases with 12 platform skips and all 1,420 CJS cases with zero failures, cancellations or skips. [Pages 50047416625](https://github.com/Papuciitis/ODnD/actions/runs/50047416625) passed. The coordinator independently fetched the commit runs and actual job logs.

Actual HTTPS builder checks passed invalid/Clear/blank incomplete Save, focus, accepted saved values and repeated quota-failure status after a real toast expiry. Test hooks and disposable sheet/draft state were restored. Reader checks matched five actual HTTPS response bodies to the integration build and passed cold filtered, bounded newest and portable PDF output plus disclosure/tab restoration, without page errors. One print-protocol tool timeout passed after a fresh reload and an explicit response timeout; it prompted no source change and is not reported as a page defect.

At an emulated 390px viewport, the invalid-roll error wrapped without page/dialog overflow. Clear measured 44px high, remained keyboard reachable and returned focus to the roll after activation. Viewport and disposable state were restored; this does not establish physical-device or screen-reader behavior.

Main serves `catalog-04484c0c007b` / `client-8b849d0cb93d`. The primary checkout fast-forwarded cleanly, rebuilt successfully on its first attempt and matched all 68 fresh current output files byte for byte. Historical generated extras were retained under the existing policy.

The [test map](../testing.md) identifies checks and their limits. Prototype integration and installed acceptance are recorded separately from the main release.

## Prototype integration

The single prototype sync is pushed as `8dba2dccd7c0e0cb114d56f4648a8e6aee167e43`, including exact main `b7d9186`. Independent review confirmed identical reader, builder and publication modules and only the intended Save-feedback line added to the existing table character controller. Fatigue, condition and linked-sheet behavior remained intact. The guide now accurately names the explicit supported turn-based/event subset and retains manual treatment for ambiguous and unrepresented rules.

Local checks passed 280 affected CJS cases, 33 Python cases with one platform skip, two generated current-rules cases, the first traced actual publication, post-build Cloudflare validation and all five built browser scripts. The first whole tabletop run had 200 passing cases and one cancellation: `local async hellos enforce the authenticated cap and reject duplicate validation` exceeded its existing 25-second test timeout while other local jobs were active. The isolated socket-auth file then passed all 11 cases with zero cancellations. No auth source or deadlines changed; the cancellation's cause is not established by that successful replay. Final exact CI, including the whole tabletop suite, is the release gate.

[Exact prototype CI 50049336151](https://github.com/Papuciitis/ODnD/actions/runs/50049336151), attempt 1, passed 852 Python cases with 18 platform skips, all 1,432 CJS cases and all 201 tabletop cases with zero failures, cancellations or skips, plus the build, Cloudflare dry run and five browser scripts. The previously canceled async-hello case passed in the whole CI run. Artifact upload succeeded. The coordinator independently fetched the commit run and actual logs before accepting the installed runtime.

## Installed acceptance and closure

The installed prototype fast-forwarded cleanly from `f643c8d` to exact `8dba2dc`. The first traced build passed with three unchanged snapshots, and the normal NoBrowser launcher passed. All 96 current files match a fresh absent-output reference. The coordinator independently verified 87 served public resources, 63 canonical Git assets, the exact main ancestor and both origin refs. Compact helper order and builder/draft exclusion also passed.

The actual health fingerprint matches all 11 launcher sources (`51ccbde896763d134644eb891f7c9c423665215d7caedbb6572f6854aa9b0059`). Backend sources are unchanged, so the verified server was reused. Installed versions are `catalog-5da9b0ba4654` / `client-e4f80d3b0ca1`.

Fresh public desktop/390-viewport probes passed loaded fonts and layout with no overflow or browser errors and no room/catalog/WebSocket access. The helper HTTP probe passed current exports/order without storage writes. The independent coordinator verifier performed no room, WebSocket, storage or campaign accesses and no installed mutations. No save-compatibility, migration or development-save preservation pass was introduced.

All confirmed runtime findings in this audit and continuation are repaired. The author/manual and coverage boundaries above remain explicit; they are not another automatic implementation queue. The clarified [prototype guide](https://github.com/Papuciitis/ODnD/blob/8dba2dccd7c0e0cb114d56f4648a8e6aee167e43/docs/tabletop-prototype.md) describes the supported event subset.

This final receipt is documentation only. Tested runtime revisions remain main `b7d9186` and prototype/installed `8dba2dc`; no additional tabletop merge or installation is required for this report update.
