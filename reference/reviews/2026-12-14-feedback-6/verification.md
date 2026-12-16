# Pre-push verification

The actual site build and source/artifact validation passed: 13 sections, 2,570 entries and 28 local pages, including 595 spells, 586 monsters and 207 Pending reviews. The local build took 301.657 seconds and validation 72.844 seconds on this PC. These were sequential, with no full local suite or simultaneous build.

All 48 focused Python tests and 37 focused Node tests passed. The Python cases cover proposed-card validation, review overlay behavior and the publication validator. Node cases cover existing material configurations, exclusive selection/load/clear/export, native pending upgrade rendering and existing review presentations. The browser cases load edited JavaScript directly and reuse prebuilt frozen data; live publication is separate. No fixed live inventory totals were added to regression tests.

The new pending-card tests first reproduced rejection of an explicit unspecified level/native upgrade list and the incorrect object display. They then passed with the bounded validator and renderer changes. The creature option tests reproduced conflicting forms, replacement at a choice limit and stale-selection reactivation before the fix, then passed. The live configuration probe confirms all eight Fatigue levels calculate their supplied penalties and share the maximum used by the UI.

The application audit verifies all 48 effective dispositions and notes, all 386 unrelated prior records, source spell IDs and the new approved spell, pending cards, canonical summon choices and the shared configuration. Independent review additionally checks all 586 canonical creature source records and the exact scope of all 508 dice-preserving substitutions. No Critical, Important or Minor findings remain; a README explanation was corrected to describe direct form replacement.

Browser inspection verifies the Enrich and rune cards, Critter-to-Dire replacement and clearing, visible Compulsion DC 20 wording and the current green presentation, with no console errors. The temporary browser tab was closed. Full regressions run separately from publishing; hosted verification follows the push.
