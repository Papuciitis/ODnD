# Elf ability proposals implementation plan

**Goal:** Publish all 109 annotated ability selections and the unresolved Net in the existing pending-review section, with full descriptions, V.'s notes, proposals and existing-rule findings. Nothing becomes a playable rule or changes a creature.

**Approach:** Reuse the current review collection and status system. A readable `data/ability-review/elves.yaml` owns the editorial entries, marked `kind: ability-proposal`. Existing inline review metadata supplies pending/rejected/merge status, author comments, proposals and questions. Source descriptions remain complete. Simple current-rule references provide working reader links; no automation, class grants, spell statistics or invented balance values are added. The existing detailed elf reference remains available.

**Interfaces:** Ability reviews have `kind`, `category`, `source_creatures`, `description`, `proposed_destination`, `findings`, optional `current_rules` (`section`, `name`, optional `group`, `feature`, `notes`), and the existing inline `review` mapping (`status`, `decision`, `author_response`, `questions`). Source creatures and current-rule references resolve to the current catalog in tests. Ability descriptions render openly within each review entry, without a source-spell level or spell conversion controls. The review section becomes “Pending reviews”; its existing route remains.

- [x] Add the complete, human-readable editorial collection and validate coverage, sources, explicit rejections, duplicate findings and separation from character rules.
- [x] Extend the existing reader for ability proposals, retain spell review behavior, and test full descriptions, safe text, source/current-rule links and filters.
- [x] Update navigation and the existing elf review documents to point to this shortlist; record the data addition and patch notes.
- [x] Build, run focused regression checks, review the complete change and inspect the published experience where browser access permits.

Release: commit, push main and verify the deployed catalog and assets.

Validation so far: 104 reader tests, 39 editorial/renderer/review tests and 32 remaining spell-review/build checks passed. Independent review verified all 110 source descriptions and creature sets, original first-batch author notes and unique current-rule links. A missing visible use-count suffix was fixed by rendering the full source ability title, with a regression test. The browser preview could not attach to its webview; no visual verification is claimed. Release checks follow integration with current main.

Integration: retained the newly published hex drafts and dependency reviews; added a regression for coexistence and scoped group choices. All 72 relevant Python checks and 108 reader tests passed; the five promotion checks passed after scoping their spell-only fixture. The full Windows Node run encountered seven unavailable-python3 environment errors and a subsequently fixed old navigation assertion; Linux CI runs the complete suite for the pushed commit. V.'s subsequent Fighter High-ground addition is now an existing-rule comparison, not another proposed grant.
