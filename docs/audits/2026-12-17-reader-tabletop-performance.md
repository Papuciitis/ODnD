# Compendium and tabletop responsiveness

This pass starts from main `cd0b1b0` and tabletop `ab59dba`, following the character performance release. It profiles the compendium and tabletop separately with current data, disposable browser contexts and controlled fixtures. It also replaces the homepage Characters pawn with a human silhouette. Authored rules and game values are unchanged.

## Compendium measurements

Engine probes count repeated work independently of browser layout and network. Native browser measurements distinguish loaded actions from downloading optional rule sections. Timings depend on the machine and other running work; operation counts and unchanged results are the regression contract.

| Case | Baseline | Repair and checks |
| --- | --- | --- |
| Collapsed monster lists | Type choices, CR choices, filtering and summaries recalculated the same metadata. The current 586-entry collection performed 2,344 metadata preparations in list view and 1,758 in paged view. | A map keyed by entry object shares facts within one directory render, reducing both to 586. A new draw reads changed details and catalog replacements; expanded statblocks retain their existing live rendering. |
| Spell sorting | A 595-spell scoped list classified tradition 5,468 times during comparisons. | A comparator scoped to one sort reads each candidate once: 595 preparations. The shared ordering function still defines every rank, unknown-level, hex, natural-name and group tie. The next sort observes edits. |
| Monster editor initialization | A 22-row creature rebuilt 23 complete previews while opening; a controlled 64-row creature rebuilt 65, revisiting 2,144 action rows. | Populate the form first, then render one complete preview. Input, Add, Remove and material configuration still update the preview; Save retains the draft and authored CR. The controlled 64-row case creates 1,498 nodes instead of 31,162. |
| Class skill-tree connectors | SVG dimensions/paths were mutated between card geometry reads; shared parents were measured for every edge. Native profiles identified forced layout in this loop. | Measure canvas dimensions and each card once before changing SVG; publish all computed connectors together. Controlled coordinates, hidden branches, resize, frame coalescing and detached cleanup remain covered. |

The editor engine probe fell from about 58 to 11 ms for one large live creature and from 55 to 4 ms for the controlled 64-row case. These measurements use a simulated DOM and exclude paint and downloads. They establish the avoidable repeated work, not a universal browser response-time guarantee.

Sequential instrumented samples measured scoped spell sorting at about 14.5 to 3.6 ms and a collapsed monster list at 43.7 to 27.9 ms. Paired checks found identical full DOM hashes on 17 current-catalog routes and identical ordered identities in five result sets. These measurements describe the profiled catalog, not fixed authoring inventories.

## Verification boundaries

New regressions use synthetic entries for known results and operation counts. Live probes accept the current catalog rather than pinning authored creature names or inventory counts. Browser checks cover native gestures, current generated assets and narrow layouts; they do not represent every device or browser.

The Characters icon keeps the existing decorative mask, color and menu dimensions. A browser render at the actual 27 px menu size confirms the head, arms and separate legs are visible.

Warm ordinary search typing did not show a repeated-work defect in the baseline native checks. Explicitly selecting **All** still asks the browser to lay out thousands of results: a broad-query case changed from 2,565 to 2,361 rows and used roughly 300 ms to reach the next frame, with layout/style dominating. This batch preserves the All option's complete result set and the normal paginated default; it does not claim that rendering thousands of rows costs the same as one page.

## Combined local acceptance

The combined runtime candidate `b8e037a` includes the tested [builder follow-up](2026-12-17-builder-followup.md) at `79c2856`. Fresh fixture and live builds passed 13 sections/2,470 entries/10 pages and 13 sections/2,565 entries/10 pages respectively. All **1,397 JavaScript tests** passed with zero failures, cancellations or skips.

The complete generated snapshot (`catalog-611a839295cd`) passed 41 native workflow cases and 13 additional class/editor cases with no page errors, missing routed assets or case failures. Checks covered global/scoped search and clearing/back, spell sort/group/level, five entry popup routes, monster filters, actual review comparison/questions/origin, monster editor input/Add/Remove/Cancel and magic-item editing/Discard. The homepage at 390px had no horizontal overflow; the human silhouette was checked on desktop and narrow layouts.

Three serial class-popup samples reduced style work from 120–170 ms to 10–18 ms; first frames were 30–65 ms. Three large-creature editor openings produced exactly one preview each, reached the first frame in 25–37 ms instead of the baseline case's 93 ms, and had no long tasks. Connector geometry stayed valid when filtering a class tree from all branches to one family, opening rules and resizing to 390px. Interactive editor changes each refreshed the preview, and Cancel left no saved override. These are Chrome measurements on this machine, not CI timing thresholds.

Some earlier exploratory harness runs used incorrect section keys, hidden-control locators or an unpositioned caret. Corrected runs assert actual target routes and text; those harness failures are excluded from product-defect claims. Timing spikes during simultaneous suites are also excluded. Counter and complete-result comparisons remain the main performance regression evidence.

## Main release acceptance

Main runtime is pushed as `c7c6510c2ab01079ff7050cdef3b9f52d474bd50`. [Full CI 50034387209](https://github.com/Papuciitis/ODnD/actions/runs/50034387209), attempt 1, passed: 840 Python cases completed with 12 platform skips; all 1,397 JavaScript cases passed with zero failures, cancellations or skips. [Pages 50034387037](https://github.com/Papuciitis/ODnD/actions/runs/50034387037) passed. The coordinator independently fetched the commit runs and job logs.

Fresh hosted Chrome checks passed 17 reader workflows with no page, request or HTTP errors. Index, manifest and all six changed reader assets matched the frozen snapshot byte for byte. Modular and publicly hosted portable character pages passed proposal/Apply/Review, keyboard focus, Choose/Remove and Cancel; seven character assets/pages also matched exactly. Hosted versions are `catalog-611a839295cd` / `client-68c5bd1ea3d3`.

The primary checkout fast-forwarded cleanly and its rebuilt 68 current files match the isolated reference. Its first build stopped safely at the output-change guard; a serial traced retry passed with no differences across three canonical-output snapshots. The original guard rejection's cause remains unconfirmed. No publication code changed, and historical generated extras were retained under the existing policy.

## Tabletop measurements

The prototype pass independently profiles disposable rooms and saved-character fixtures. Closed result cards defer character calculations until opened; each opening reads fresh data. Synchronous link-map snapshots and render-local rule sections avoid persistent caches for mutable characters.

| Case | Baseline | Repair |
| --- | --- | --- |
| Open 40 closed saved-character cards | 80 reconciliations, 40 derivations | Zero full character calculations until opening a card; one reconciliation and derivation for that card. |
| Type 16 search characters over those cards | 1,060 reconciliations, 530 derivations | Zero full character calculations for collapsed results. |
| Refresh utilities 20 times in a 100-token scene | 2,060 link-map reads/parses | 80 reads; one fresh snapshot per synchronous scan. |
| Update HP without changing rule text | Four rule-list rebuilds in five refreshes | Stats update without rebuilding rule lists; content and permission changes still invalidate the affected section. |
| Send 120 map input events in one browser task | 120 synchronous paints | Coalesce to the next animation frame; gesture completion and explicit state updates still flush. An unchanged fog stroke does not repaint. |
| Update a 96-token scene | 4,656 prior-token ID reads | A per-update lookup needs 96 reads. |

Controlled delayed-response checks cover duplicate Place submissions, stale Create/Join/map/backup work, old save indicators, replacement image failures, socket lifecycle, reconnecting chat/notes and distinct keyboard moves awaiting acknowledgement, including blur/refocus. These check actual session ownership and completed actions as well as avoiding repeated work.

## Tabletop local acceptance

The prototype candidate is pushed as `f643c8dc7eba3d50174268bfd7126479250f5aef`, with runtime merge `7c235b3` including exact main `c7c6510`. Independent integration review found identical shared reader modules/styles and only the intended builder import/request changes added to the existing tabletop character controller; prior Fatigue, condition and linked-sheet behavior remained.

All 201 tabletop tests, 217 affected CJS cases, the Python build contract, two generated current-rules cases and all five built browser scripts passed. The first traced publication passed with three unchanged output snapshots; the completed build passed 13 sections/2,565 entries/11 pages. Cloudflare validation was repeated after the final build so it read the actual final assets; its earlier parallel pass is not used as final asset evidence. Full prototype measurements and controlled cases are recorded in the [tabletop report at this revision](https://github.com/Papuciitis/ODnD/blob/f643c8dc7eba3d50174268bfd7126479250f5aef/docs/audits/2026-12-17-tabletop-performance.md).

[Exact tabletop CI 50036427758](https://github.com/Papuciitis/ODnD/actions/runs/50036427758), attempt 1, passed: 847 Python cases completed with 18 platform skips, all 1,409 CJS and 201 tabletop cases passed with zero failures, cancellations or skips, and the build, Cloudflare dry run and all five chained browser scripts passed. Artifact upload also succeeded. The coordinator independently fetched the commit run and job logs before accepting the installed runtime.

## Installed acceptance

The installed checkout fast-forwarded cleanly from `ab59dba` to exact `f643c8d`. Its first traced build passed with three unchanged snapshots, and the normal launcher succeeded. All 96 current files match the fresh absent-output reference. Independent read-only verification matched 87 served public resources and 63 canonical Git assets, confirmed the main ancestor and both remote refs, and checked compact helper order and builder/draft exclusion. Historical generated extras were permitted under the existing publication policy.

The running server fingerprint matches all 11 actual launcher sources (`51ccbde896763d134644eb891f7c9c423665215d7caedbb6572f6854aa9b0059`). Server sources are unchanged, so the launcher reused the verified backend. Installed versions are `catalog-d8afdff7d2b0` / `client-8a9c9da97513`; served app, board, client, slates, quick sheet, sources, fonts, full character page and shared helpers match the current build.

Fresh public desktop/390-viewport probes passed branding, loaded Lexend and layout with no overflow or browser errors and no room/catalog/WebSocket access. The helper probe passed current exports/order without storage writes. The independent coordinator verifier made no room, WebSocket, storage or campaign accesses and performed no installed mutations. No save-compatibility, migration or development-save preservation pass was introduced.

Both runtime releases are complete and source/installed checkouts were clean at acceptance. This final receipt and test-map update are documentation only: tested runtime revisions remain main `c7c6510` and tabletop `f643c8d`, with no additional tabletop merge or installation required.
