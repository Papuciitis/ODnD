# Pre-push verification

The actual site build and source/artifact validation passed: 13 sections, 2,588 entries and 28 pages. The output contains 594 spells, 586 monsters and 227 pending reviews. The local build took 36.640 seconds and the validator 16.125 seconds, run sequentially.

All 19 publication-validator tests and 29 focused browser implementation tests passed. The focused Node checks cover material configurations, upgrade selection/reload, source-rule presentation, the character rules dialog and literal personal-note markup. Test inputs remain frozen or synthetic; no fixed live catalogue totals were added to regression tests. One refreshed frozen browser fixture was built separately from the live publication.

The application audit checked all twenty effective feedback statuses, thirty skipped overlaps, all 388 unrelated prior records, unchanged source spell identities, the renamed spell and creature links, all fourteen Eidolon choices and the metadata corrections. The exact raw export hash matches the supplied download. Independent review cleared source and emitted bundles after two rendering findings were fixed and tested.

Browser inspection confirmed four simultaneous Eidolon upgrades with Strength 20, Dexterity 20, walking speed 70 feet, +2 attacks, an extra attack and the additional HP dice; the card retains labelled base values and shows the unresolved size combination as instructions. The spell renders fourteen bold labels and the correct linked creature. Animal Companion displays its corrected higher-level GM parenthesis and no longer appears as its own pending spell question. No browser console errors were recorded. The temporary tab and HTTP server were closed.

Publication is the following release step: push main, verify successful Pages deployment and compare the hosted manifest and referenced files with this checked build. Full regression workflows run independently and do not gate publication.
