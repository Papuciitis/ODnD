# Repository layout implementation plan

**Goal:** Make the GitHub front page easier to browse by grouping implementation code by responsibility while preserving all rules, generated data, launchers and review history.

**Architecture:** Keep `data/`, `web/`, `scripts/`, `tests/`, `reference/` and `docs/` in place. Move the Python implementation into a regular `odnd` package, runnable from the repository without installation. Its `catalog`, `character`, `sources`, `monsters` and `reviews` packages retain the existing module names. `odnd/build.py` orchestrates the static build; the public command becomes `python -m odnd.build`.

**Constraints:** Work directly on main. Keep README, PATCH_NOTES, FOR_AI, AI findings, AI minor changes, the data-tweaks report, requirements, Git configuration and CMD launchers at the root. Preserve every rule and numeric value. Do not edit historical archives or generate compatibility shims for old Python imports.

## Task 1: Move code and update all active entry points

- [x] Snapshot the complete compiled catalog and character metadata, plus current generated payload hashes.
- [x] Exercise the new build command before the move and confirm it is unavailable.
- [x] Move Python modules into the responsibility packages, updating static imports, lazy imports, dynamic imports, patch targets and test/script consumers.
- [x] Anchor default data and build paths to the repository independently of the current working directory.
- [x] Update Windows launcher, GitHub workflow and authoring build commands. Preserve invocation from a path containing spaces and from another working directory.
- [x] Move `COVERAGE.md` to `docs/coverage.md` and the existing Excel script `testest` to `scripts/excel/material-traceability.ts`, without changing the script's bytes. Update active links and document the folder map.
- [x] Build through the new command and compare all catalog/metadata payloads with the snapshot. Run complete Python and JavaScript suites and the real Windows launcher with `-NoBrowser` from outside the repository.

## Review focus

- Lazy or string-based imports must resolve only the new packages, without root-level aliases.
- The default rules configuration and source references must keep their original values after moving files.
- The Windows launcher must find the package when started outside the checkout, including spaces in its path.
- CI and auxiliary monster importers must use the same package layout as local builds.
- Markdown links in active documentation must resolve; immutable archives remain historical evidence.

## Task 2: Review and publish

- [x] Obtain an independent, read-only review of the complete change and address concrete regressions.
- Delivery: commit and push directly to main, with no pending edits left.
- Publishing check: confirm remote main contains the reorganized tree and its normal validation workflow starts. This reorganization preserves generated site output; it requires no separate website-content publication.

This changes file organization and import paths only. It adds no new gameplay, character mechanics or browser features.

## Validation notes

The fresh pre-move snapshot contained 2,395 records. All records and character metadata matched after the move; all 62 generated site files initially matched byte-for-byte, and all 32 module bodies matched after excluding import and repository-path changes. The Excel script retained its exact bytes. Static, lazy and dynamic import calls, including module-discovery guards, now use the package paths.

The new Windows launcher regression reproduced the old-layout failure and passes from a spaced checkout with an external working directory. The real launcher also built successfully from outside the repository. Independent review imported all modules in fresh processes and exercised the importer CLIs and default configuration from outside the checkout.

During validation, independent commit `d488292` added eight undead profiles. Those additions are preserved: the manual now has 495 profiles, all previous profiles and other rules are unchanged, and character calculations still match. The full browser run passed 1,042 of 1,044 tests; two source-versus-build checks encountered the older build after the concurrent additions, then both passed after rebuilding. All four new creature tests pass. The first Python run identified two old `find_spec` test guards, which were corrected before rerunning the complete suite.

Final local verification: the complete Python rerun passed all 629 tests, including the corrected discovery guards and Windows launcher regression. All browser tests are covered by the 1,044-test run and the two successful source/build comparison reruns after refreshing the catalog. No failing local checks remain.

Final concurrent integration: commit `8b0bb44` added six more creatures immediately before publication. Qualified its new test import too; all four batch tests pass. The current build contains 501 creatures. Every original profile, all other rules and complete character metadata still match the original snapshot.
