# Structured spell YAML implementation

Design: [source contract](../specs/2026-12-02-structured-spell-yaml-design.md).

1. Freeze inventory and pre-change compiled metadata. Preserve V's sample under docs. Scope: 473 spells, four unchanged reference articles, 16 owned creatures and two untouched pending reviews.
2. In parallel, implement the source normalizer/metadata and focused Python tests; implement named client presentation and ordered choice rules with focused JavaScript tests; migrate the 32 active spell collections using the audited manifest. Keep file ownership separate.
3. Independently compare all source rules, comments, tags, summons, references and 73 profiles/213 choices. Review each task and resolve integration defects, without adding unrelated cleanup.
4. Update authoring guidance, patch notes and the append-only data report. Obtain an independent whole-branch review.
5. After review clears, run the complete suites/build and real Chrome checks. Commit, integrate and push under the user's standing authorization. Verify remote HEAD and leave the three pre-existing personal untracked paths untouched.

Private progress and verification evidence: `.task-tools/structured-spells-progress.md`.

Completed: all 473 active spells converted; four magic articles and pending reviews retained. Independent source and full 1,930-entry/resolved-character comparisons pass. Task reviews and final review fixes are clear. The build, all 445 Python tests and 867 JavaScript tests pass. Chrome verifies named rules, repeated picks, Ward's scaled bonus, save/reopen, Call order upcasting and spending, owned summons and mobile width with zero page errors. Historical geomancy records reconstruct exactly to the original checksum. Existing unrelated personal files are excluded from the commit.
