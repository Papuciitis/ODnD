# Spell summon links implementation plan

**Goal:** Keep creature definitions in monster families and make every current spell creature reference a `summon_links` entry.

**Architecture:** Canonical monster collections own printed profiles and converted reference variants. The compiler resolves readable source links to the existing public summon cards, so the reader and tabletop keep one monster identity.

**Spec:** [Spell creatures through summon links](../specs/2026-12-02-spell-summon-links-design.md).

- [x] Freeze the latest 46944ec catalog and typed inline records; audit prose creatures and consumers independently. Preserve Palm of force and V's other updates.
- [x] Add failing tests for readable scalar/mapping links in spells/reviews and rejection of spell-owned definitions. Implement the minimal compiler changes while preserving non-spell links and exact IDs/notes.
- [x] Move all 18 existing inline records into canonical family files. Migrate each audited prose creature profile, retain exact printed stats with its monster and leave modifications/control/upcasting in spells. Move current review creature evidence to monster source evidence; preserve the Golem builder.
- [x] Update authoring guidance and the append-only data report. Adapt affected source/ownership fixtures without relaxing game-content assertions. Compare all unaffected rules, old monster values, typed exports and progression metadata.
- [x] Inspect incoming commits again, review the complete change, resolve concrete findings and run the complete verification and browser checks. Preserve the three pre-existing personal untracked paths.

**Validation:** 455 Python tests and 867 JavaScript tests pass; the build succeeds. Independent reviews, exact source/value comparisons, typed family export and Chrome checks are clear. Character automation metadata is unchanged. The latest inspected remote commit is 46944ec.

**Delivery:** Use the session's existing authorization to commit, fast-forward `main`, push and verify the remote commit. Record the resulting hash in the private progress ledger.

Private evidence and progress: `.task-tools/spell-summon-links-progress.md`.
