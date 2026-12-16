# Fast Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish valid author edits without waiting for the full Python and browser regression suites.

**Architecture:** Pages compiles current authored data once, then validates the resulting files before uploading. A separate workflow runs the existing full regression commands for implementation, test, dependency and workflow changes; publishing has no dependency on that workflow.

**Tech Stack:** Python 3.12, standard library, existing PyYAML dependency, existing GitHub Actions versions, Node 24 for regressions only.

**Spec:** The authorized deployment design in this chat: fast build and current-content validation gate publication; full engine/client regressions remain visible and independent. This plan records that design because it has no separate spec file.

## Global Constraints

- Human-readable rules and authoring take priority over exhaustive simulation.
- Compile actual data once in the Pages workflow; never import `tests.fixture_data` into the fast gate.
- Do not assert fixed live names, counts or game numerics.
- Do not run full local suites or fixture compilation on this 8 GB machine; the parent task coordinates the real-site check and hosted full CI.
- Preserve existing action versions, repository settings, secrets and deployment permissions.
- The parent task owns integration, commits and pushing; this task changes only its assigned pipeline, validator, tests and documentation files.

## Review Focus

- An author rename must update workbook comparison targets or fail publication with a useful message.
- Normal page assets must work under a repository URL prefix, including binary PNGs.
- Portable pages must not depend on external scripts, stylesheets or images.
- Generated metadata must refer to current catalog owners and automation sources.
- Source additions, removals, overrides and resolved reviews must change the expected inventory without maintaining historical totals.

---

### Task 1: Validate built output without another compilation

**Files:** Create `odnd/check_site.py`, `tests/test_site_validation.py`.

**Interfaces:** `check_site(output_dir: Path, project_root: Path = ROOT) -> dict` reads the built manifest, sections, character metadata, configuration and HTML. It raises `ValueError` for a broken publication and returns section, entry and page counts on success. `python -m odnd.check_site [--output-dir site]` reports failures with a nonzero exit status.

- [x] Write small temporary-output tests for valid changing content, missing normal assets, external portable assets, count mismatches, invalid metadata owners, invalid automation owners, stale aliases and dropped source entries.
- [x] Run `.venv/Scripts/python.exe -m unittest tests.test_site_validation -v`; observe the missing validator failure before implementing it.
- [x] Implement manifest/file checks, bounded metadata ownership checks, a source inventory comparison and current workbook target validation. Read generated files and current YAML only; do not invoke the compiler.
- [x] Run the same focused command and confirm all synthetic cases pass.

### Task 2: Separate publishing from regressions

**Files:** Modify `.github/workflows/pages.yml`; create `.github/workflows/tests.yml`, `docs/deployment.md`.

**Interfaces:** Pages runs the build and checker from Task 1. The independent regression workflow retains `python -m tests.build_browser_fixture`, `python -m unittest discover -s tests`, the live site build required by browser live checks, and `node --test tests/*.test.cjs`.

- [x] Remove Node setup, frozen fixture compilation and full suites from Pages. Keep Python/pip caching, existing artifact uploads and deployment permissions.
- [x] Add a fast checker test step, then one real build and `python -m odnd.check_site` before uploads.
- [x] Add path-filtered push/PR and manual regression triggers for implementation, browser, test, dependency, workflow and shared configuration changes; ordinary `data/` and `reference/` edits do not trigger this workflow.
- [x] Cancel stale build and regression jobs per ref. Keep active Pages deployments serialized without canceling them mid-deployment.
- [x] Parse both workflows using `yaml.BaseLoader`; inspect commands, dependencies, trigger patterns and permissions. Run `git diff --check`.
- [x] Document local fast commands, independent regression behavior, timing comparison procedure and the tradeoff that a code regression can be reported after a fast deployment.

## Execution record

- Design and execution are already authorized by the parent task; continue without another approval round.
- GitHub documentation checked on 2026-12-10: path filters combine with branch filters, and concurrency replaces an older pending run; `cancel-in-progress` controls cancellation of the running job.
- Full real-site validation and hosted regression timing remain the parent task's integration checks.
- Task 1 RED: the focused suite first failed on the missing module, then an explicit missing-validator assertion failed in all 11 test methods (19 cases/subtests). GREEN: the same command passed 11 tests in 6.938 seconds on Windows.
- Task 2 checks: both workflow files parse with `yaml.BaseLoader`; push/PR regression path lists match; Pages commands contain one build and no Node, fixture preparation or full discovery; deploy needs only its build job. `git diff --check` passed.
- GitHub also documents support for the YAML anchor used to share regression path filters: [YAML anchors and aliases](https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations#yaml-anchors-and-aliases).
- Ruling: retain the ordinary live source-inventory semantics in the new production checker without importing `tests.test_live_catalog`, whose top-level imports initialize the frozen fixture. Both inventories account for embedded summons, monster overrides, generated review cards and saved author decisions. Future source-format changes must update both checks together.
- Ruling: full suites, fixture preparation, commits, pushes and final branch review belong to the coordinating parent task, as explicitly assigned; no heavy local commands or nested reviewers were started here.
- Independent review caught a real writer/checker mismatch: the writer used a single-quoted version literal while the checker decodes JSON. Added a four-entry real-writer integration case that reproduced the failure, then made the writer emit that one value with `json_text`, like its other embedded values.
- Review-driven RED: 17 methods produced 15 failing cases/subtests plus the actual-writer version error. Added dynamic owner completeness, automation reference resolution, required readable pages, normal bootstrap/configuration/template checks, and portable per-page data checks. GREEN: all 17 methods passed in 14.271 seconds on Windows, including the tiny actual build. No live catalog or frozen fixture build was run.
- Added `scripts/**` to the shared push/PR regression paths; the workflow parser confirms both filters match. The real hosted build/check and full-suite run remain with the parent.
- Reused the existing portable fingerprint contract against the tiny output without its full-live class setup. It reproduced a single-quote-only test assumption, so its extractor now accepts either matching quote style while retaining fingerprint/manifest equality assertions. Latest 17-test suite: 11.088 seconds; final tiny writer plus existing contract rerun: 2.057 seconds, passing.
- Actual-output integration added slot-only spell-scaling and incidental nested-page regressions; the final focused suite has 19 passing tests. Parent build/check and source/UI probes passed. Hosted `746a4bf` published successfully in 107.736 seconds from push-command start; the publishing build took 30.061 seconds versus the former 994.867-second build job. All 56 checked live files match. The full regression workflow started independently and was still running when Pages completed. The dated reference archive contains the exact logs-derived timing receipt and live hashes.
- The parent's actual build exposed a checker-only mismatch for a spell with slot-scaling upgrade metadata but no permanent choices or character-level upgrades. A synthetic spell-vs-character-level regression reproduced it; expected spell-profile owners now use the existing bounded `_spell_progressions` model on built JSON, without recompiling sources or altering any spell.
- A local historical nested preview exposed basename-only entrypoint assumptions. A nested-example regression reproduced it; canonical bootstrap/data requirements now target only root/offline main pages, while all HTML resources and links remain checked.
- Final focused verification: 19 tests passed in 11.600 seconds. The existing real build then passed `python -m odnd.check_site`: 13 sections, 2,619 entries, 28 HTML files (including local historical previews). No full live rebuild, frozen-fixture refresh or full suite was run in this follow-up. Hosted CI and publishing remain with the parent.
