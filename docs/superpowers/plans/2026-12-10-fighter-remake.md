# Rebuild Fighter from V’s remake

Use the concept in upstream commit `6137b0c` as the new active Fighting Skills tree. The user authorized replacing the old tree, retaining the existing name-first editable source format, tree views and supported character calculations, keeping backups outside the site, and publishing main.

## Source and scope

- Raw previous source and V’s concept are backed up under `reference/classes/fighter-remake-2026-12-10/`, with hashes and revisions.
- Convert V’s four branches and all their rules into the single active `Fighting Skills` section with `view: skill-tree`, `skills`, `name`, literal `rules` and nested `children`.
- Remove the duplicate remake preview and the retired old skill tree. Preserve other Fighter sections and unrelated classes.
- Normalize only presentational HTML and clear spelling errors. Keep rule numbers and costs. Record unclear or contradictory rules rather than choosing an unprovided ruling.
- The author confirmed the existing initial and later skill allowances, and that Weight shifting and Custom fitting reduce Bulk. Apply both clarifications while preserving the other remake rules.
- Keep straightforward effects adjacent to their skill. Reuse generic engine capabilities; add bounded generic support only where needed for the new rule. Item crafting, event-triggered reactions and table-adjudicated maneuvers remain printed rules unless already supported.
- Keep frozen engine fixtures unchanged. Local checks run sequentially on this 8 GB PC; full suites run on GitHub.

## Work

1. Convert and audit the new source hierarchy and rule text against V’s concept.
2. Audit supported mechanics and replace outdated bonuses with the actual new benefits. Apply clarifications if supplied.
3. If engine changes are necessary, write and observe failing synthetic regressions, implement minimal generic effects, and verify them.
4. Verify the reader and builder use the same nodes/prerequisites, actual numeric effects and correct skill allowance. Compare other Fighter sections and compendiums with the baseline.
5. Append patch/data notes, update the Fighter authoring guide and record unresolved questions. Review source, run focused checks and build.
6. Push main, monitor full CI and deployment, verify live files, and leave the checkout clean.

## Verification before publishing

Steps 1–5 are complete: 85 skills and 81 prerequisites match V's concept; the original rule numbers and non-tree Fighter content are preserved. Three source backups match Git and their recorded SHA-256 hashes. The reader and builder agree on every node, rule and parent. Actual compiled characters pass allowance, weapon-choice, equipment, physical-save/attribute, rest-dice and contextual-roll checks. All 68 focused Python and 194 focused Node tests pass; the site builds with 620 spells and 341 pending reviews. Independent review found no outstanding correctness issue. Full suites and deployment are checked after pushing main.
