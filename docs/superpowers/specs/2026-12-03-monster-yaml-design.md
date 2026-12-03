# Readable creature sources

Approved scope: the user accepted the monster cleanup recommended after the magic-item cleanup, specifically requiring working spell summons and care with the Geochemical Golem. This is a separate authorized cleanup under FOR_AI.md.

Keep one complete current creature in each existing family file. Preserve every current rule, number, theme, typed value, spell-specific profile, material option and selection. Do not rebalance creatures or promote pending spells.

Move entry-level import evidence to `reference/monsters/provenance.json`. Each current creature retains one readable `reference` to its evidence. Duplicate printed source locations receive a one-time name suffix to distinguish their evidence records. The reference stays fixed on rename or regrouping. Retain `source_naming` for name/reference resolution and `source_template` for current copying profiles. Archive only root-level `source_*` except those two active fields, `original_*`, `conversion_*`, `replacement_sources`, `fallback_reference` and `ability_score_sources`; never recursively strip nested fields.

The compiler restores evidence before creature name normalization and summon resolution, and generates an internal ID from the reference when no explicit ID is supplied. Optional authored IDs remain supported. Remove the existing hand-maintained top-level IDs and change the 14 ID-based spell/review summon links to their unique current creature names. No compatibility registry or save migration is needed before version 1.

Browser source exports retain compact references and native source types, and omit regenerated IDs and expanded archive fields. Browser backups keep their full runtime information. Renames, backups and reimports must retain the owning reference and complete family peers. Literal prose blocks should make rules readable in both repository files and browser exports.

Spell/review links reuse the existing creature naming metadata after browser renames. Review builders accept those names within their declared source/group, with ambiguity rejected. Manual renames retain the prior title in `source_naming.previous_names` or update named dependents. Importers match compact references against their generated source coordinates to preserve current themes, retaining normal explicit-ID staging support.

The Geochemical Golem's twelve nested material IDs are active selection keys and remain intact. Its current profile, material rules, four-choice limit, component minimum/surcharges, AC and attack adjustments, and pending-review builder target remain unchanged. Spell control, costs, duration and modifications remain with their spells.

Approaches considered: formatting alone leaves most import bookkeeping; removing evidence loses useful attribution and source comparisons. A linked archive follows the already approved magic-item pattern and reduces editable clutter while preserving source panels and evidence. The specific hash scheme and duplicate-reference suffix are implementation choices.

Verification: compare every compiled creature and all noncreature rules against a frozen baseline, allowing only deliberate generated identity substitutions; compare archived native values exactly; check all actual spell/review summon links; export and recompile every family; exercise golem material previews, native peers, rename and backup/import/export flows. Run build and complete Python/JavaScript suites, review, then push under the user's existing instruction.
