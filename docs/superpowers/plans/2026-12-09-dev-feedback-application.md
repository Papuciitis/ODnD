# Apply 9 December Dev JSON feedback

**Goal:** Apply the supplied 55-record export under the author's established feedback workflow, preserve original files outside the site, and publish verified changes on main.

**Evidence:** `.task-tools/feedback-2026-12-09/` contains the exact baseline data, catalog, character metadata, previous applied decisions and all 55 matched cards. Incoming SHA-256: `b90c0ef7629185070a0f0a842f2899cfa5e61843a1e979561b2a0f1742342848`.

## Constraints

- Six approvals apply; seven rejections leave Pending reviews; eighteen More review cards stay pending and twenty-four decisions remain unselected. Cards whose underlying hex references are removed can naturally disappear without an approval or rejection.
- Explicit correction notes also apply to current rules when the decision is blank or More review. Pending conversion drafts remain pending unless approved.
- The export has no entry requests. Keep the public v2 export untouched as evidence; merge only records into the existing v1 applied-decision file.
- Do not infer missing numerical rules. Newly requested draft upgrades must be labelled proposals in Pending reviews.
- Back up every changed source file from the baseline outside published data, preserving exact bytes.
- Keep unrelated rules and automation unchanged. Never refresh the frozen engine fixture for authored edits.
- Work on main. Avoid concurrent full builds/tests on this 8 GB PC; focused local checks and full GitHub CI before deployment.

## Work

1. Apply canonical spell corrections and promote the approved Sanguine Blade draft in spell YAML only.
2. Apply class corrections and remove only the explicitly identified hex features/references, preserving remaining choices and effects.
3. Apply creature corrections in canonical family YAML, preserving peers and source evidence.
4. Revise the pending spell/ability proposals from the author notes, including The Great Infernal Rune and Wind-slice Slash with explicitly proposed upgrade menus.
5. Update questions to reflect applied clarifications while preserving pending statuses. Format reviewed monster context as the existing creature statblock card instead of generic fields.
6. Merge author decisions by exact identity, archive the submitted file and reports, and save changed-source backups. Append patch notes and data/AI findings without replacing prior entries.
7. Verify all 55 dispositions, notes, catalog references, backup hashes and scoped automation changes. For client behavior, write and observe a failing regression before implementation.
8. Run focused local tests and build, obtain an independent final review, push main, monitor full CI/deployment, verify live assets, and leave Git clean.

## Ownership

- Spell worker: normal `data/spells/` and `data/draft-spells/` entries except `data/draft-spells/hex-magic.yaml`.
- Class worker: `data/classes/` only.
- Creature worker: `data/monsters/` only.
- Parent: pending draft reviews, question files, client changes, feedback merge, reports, backups and integration.
