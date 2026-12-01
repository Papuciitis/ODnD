# Shared rule definitions

**Goal:** Replace duplicated rule configuration with validated YAML, then declare existing condition and equipment parameters without changing current values or saved identities.

**Scope:** Audit items 7 and 8 for the main compendium and character sheet. Publish reusable definitions for other consumers. The separate tabletop branch, stable-ID migration, remaining bespoke feat controls and cross-tab local editor invalidation remain separate work.

**Architecture:** Compile `data/rules-config.yaml` into an early shared browser configuration asset. Python compilation carries the validated configuration alongside its catalog in a list-compatible result and scopes parsers/validators to it. One test VM helper loads the same built asset as the pages. Configuration changes participate in the browser compatibility fingerprint, requiring a deliberate reload. Conditions/properties use validated supported parameters; descriptions and unresolved/manual rules remain intact.

**Constraints:** Preserve current numbers, spell ordering, source/choice IDs, mixed-class behavior, spent resources and save format. Do not equate the default supported progression range with the separate saved-input bounds. Record every data change in `data_tweaks_report.md`. No live saves or unrelated local work may be altered.

- [x] Add failing configuration/schema/runtime mutation cases and capture the current metadata/catalog.
- [x] Implement configuration validation, compilation, shared browser API and compatible VM fixtures.
- [x] Replace duplicated skill/ability/tradition/proficiency/default-level definitions across compiler and main browser consumers.
- [x] Declare and migrate existing supported condition effects/recovery and equipment parameters; add mutation and removal checks.
- [x] Compare default behavior, build modular/portable pages, run affected and complete suites, document authoring boundaries and review the diff.

Validation: the modular/portable build passed. Complete suites passed 239 Python checks and 505 JavaScript checks. The final startup compatibility guard and review-registry follow-up then passed all 18 affected Python and 87 JavaScript checks, including the new startup mismatch regression. Default compiled metadata matches the pushed snapshot; 165 equipment scenarios match across all eleven migrated sources. Own-change whitespace checks pass. No character saves or unrelated local work were edited.
