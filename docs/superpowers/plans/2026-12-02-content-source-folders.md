# Content Source Folders Implementation Plan

> **For agentic workers:** Execute the authorized source reorganization in the current task branch. Independent class, monster-source and editor tasks may run in parallel with explicit ownership. Do not stage or commit from workers; root owns the final build, comparison, review, full suites and delivery.

**Goal:** Give every class/subclass and creature one obvious, human-readable source location.

**Architecture:** Ordinary recursive YAML collections, class-owned folders, canonical creature-family files and source-owned exports. Existing group/reference links remain; imported reference evidence moves outside published data.

**Tech Stack:** Python, YAML, browser JavaScript, unittest and Node tests.

**Spec:** `docs/superpowers/specs/2026-12-02-content-source-folders-design.md`.

## Global constraints and review focus

- Baseline `4d7558f` is freshly verified: build, 417 Python, 843 JavaScript, strict 1,930-entry comparison and browser checks. Original three untracked personal paths stay excluded.
- Preserve readable rules, comments, source evidence, numeric values and within-feature ordering. No new game ruling, registry, save migration or named runtime exception.
- Preserve all 92 class entries, 284 standalone creature definitions and 18 inline summons. Exact source coordinates/order can change; mechanics and identity must remain equal.
- Full family export must retain unedited peers and other-source edits; selected-source file handles cannot leak into a different family export.
- Embedded spell creatures must never become standalone source duplicates or overwrite an entire owning spell with a fragment.

## Task 1: Class source folders

**Own:** old class YAMLs, `data/classes/**`, class-specific regression tests. Consume `.task-tools/class-folders-audit.json`; produce the 90 exact destinations and a raw-source/comment preservation proof. Add a renamed/unregistered class and subclass in nested folders regression using the existing loader and local mechanics; watch it fail if the required source organization is absent, then migrate. Keep the two Occultist supplements beside their owners as separate entries. Do not change runtime class parsing. Provide `data/classes/README.md` describing base/subclass group links and authoring new classes.

- [x] Implement, verify class content/mechanics/comment parity and freeze.

## Task 2: Canonical monster families and importer staging

**Own:** standalone monster YAMLs, reference archive, monster source tooling/tests and source-specific metadata validators. Consume frozen published catalog and family audit. Produce a complete old/current-to-new source coordinate mapping and canonical 284 family entries. Preserve 18 embedded sources and original import bytes. Add meaningful ownership/family/staging regressions before source/tool changes. Update active source references and test expectations through the actual mapping; preserve historical notes. Importers default outside `data/`. Do not edit browser code or global author docs.

- [x] Implement, verify all 302 current statblocks/provenance and links, archive hashes and importer tests; freeze.

## Task 3: Source-owned monster editor exports

**Own:** `web/monster-editor.js`, directly associated editor/catalog JavaScript tests and narrow app wiring if essential. Consume `entry.source` canonical family paths and existing catalog; produce `sourceCollection(section, source)` as one complete owning collection. Stop using publishable `custom.yaml` overlays. Add regressions before changes for two families, untouched peers, source-specific import, new creatures, file handle isolation, inline summon fragment and backup distinction. Preserve browser edits, reset/duplicate operations, statblock provenance and ordinary numeric configuration. Do not add a universal YAML file editor.

- [x] Implement and verify the source-owned workflow, report exact public controls/API and freeze.

Review corrections add build-only `sourceRecord` metadata in `monster_source_data.py` through `build.py`. It reads each owning file once and retains typed standalone/inline source values without changing compiled rule details or character metadata. Regressions cover all 302 seeds, all 40 family exports, inline types, rename/reference preservation, no-ID fresh imports, cross-source ambiguity and lexical timestamps. No author registry is added.

## Task 4: Integration, author guidance and delivery

**Own:** root docs, complete comparison/build, integration fixes, review and delivery. Explain the chosen tree, how subclass links work, where to add creatures and how reference imports differ from editable rules. Update README and active source instructions, append data report, and keep historical reports intact. Run only focused checks during edits; freeze all sources before the final build and complete suites.

Root also owns the explicitly requested family browser in `web/app.js`, `web/monster-views.js` and their reader/view tests. Family cards and navigation follow filenames; encounter themes remain an independent optional filter. Meaningful RED: the old theme homepage, theme-based navigation and missing family API fail the three new tests. GREEN requires distinct orc/gnoll/goblin cards, complete counts, family/theme/type/CR/search intersection, and family navigation across different encounter themes without displaying import-origin groups.

- [x] Verify all 1,930 entries, character metadata, 302 creatures and inline summons using the frozen baseline; allow only source-coordinate/order and obsolete override-wrapper changes.
- [x] Review independently, run full Python/JavaScript suites and representative builder/monster browser checks.
- [x] Commit, fast-forward main, push and verify remote and tracked cleanliness. Finish this requested reorganization without a new cleanup queue.

Final verification: build succeeds, all 430 Python tests and 853 JavaScript tests pass, and the complete 1,930-entry/unaffected-character metadata comparison passes. All 30 staged archive Git objects match their originals. Chrome verified 41 family/summon shelves, separate orc/gnoll/goblin browsing, optional themes, HP edit/save/reload, complete family downloads, six Occultist subclass links, mobile width and zero page errors. Parsed Chrome exports preserve all untouched typed fields exactly.
