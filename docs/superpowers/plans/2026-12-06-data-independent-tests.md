# Data-independent test inputs and deployment

The author intentionally removed Fighter's arcane/hex training and Vital strike branches. Deployment failed because tests required old live names, upgrade owners and review inventory. The user requested a suite-wide rework so valid human data edits do not require test edits, without restoring abilities or weakening real engine checks.

## Implementation

- Capture reviewed source examples at `c88ea41` as a compressed test-only corpus outside `data/` and published output. This corpus already includes V's removals.
- Compile fixed mechanics examples with today's real compiler and browser implementation, preserving literal expected calculations. Scope defaults to controlled fixture configuration.
- Use one coherent fixture/live browser asset loader. Fixed scenarios read fixture catalog, metadata and configuration together; live integration opts in explicitly.
- Keep current authoring checks independent of historical names/counts: complete authored inventory, source exports, valid current ownership and references, review source/link preservation, actual deployable build.
- Exercise real temporary-YAML edits: branch removal, renames, bonus changes and collection additions/deletions pass; malformed YAML and unsupported declarations fail.
- Rework the removed Fighter browser scenarios as small invented branch/slot fixtures, retaining independent grant/prerequisite/withdrawal coverage.
- Update CI and contributor instructions, run complete Python and Node suites, obtain independent review, push directly to main, then verify GitHub Pages deployment.

Production rules and runtime code are not modified. The frozen input archive is never auto-refreshed to follow human edits; developers extend fixed examples only for intentional engine-contract changes or new mechanical scenarios.

## Validation

- Complete local runs passed: 678 Python tests and 1,052 browser tests.
- Final live/catalog build checks passed 18 tests; the additional spell-owner reference check passed.
- Review found older override/inline source assumptions. Real temporary-YAML regressions reproduced those failures, then passed after source-identity, theme and export checks were corrected. The two Python files passed all 15 tests, timestamp cases passed, and the complete seven-case browser monster-catalog file passed.
- The independent raw YAML reader retains timestamp spelling while preserving native numeric and boolean types.
- Independent review confirmed all 480 archived data/reference files match `c88ea41` exactly and the archive hash matches its manifest.
- Production `data/`, runtime `odnd/`, browser `web/` and patch history remain unchanged. V's removed skills are absent from both live Fighter YAML and the fixed input corpus.
- CI prepares fixed test inputs explicitly; generated fixture caches are ignored. Real site builds continue to use current authored data.

Concurrent integration: upstream `c07f960` introduced 24 new ocular regression examples and the initial five-test Fighter fix while this suite rework ran. Preserved all upstream data and intent, retained the stronger fixture-based branch scenarios and removal assertions, and extended the initial fixed source corpus to include those newly introduced regression examples. Their Python and browser tests now use the same test-only corpus. The corpus is still never refreshed for ordinary rule edits.

Post-integration verification passed 79 Python tests and 259 affected browser tests. Complete character-engine metadata remained identical when extending the fixture with the 24 new source examples. Qualified internal Python helper imports so both discovery and module-targeted commands work. All captured source files were checked against upstream Git blob hashes.
