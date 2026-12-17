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
