> Historical design, superseded by the pre-version-1 authoring priorities in FOR_AI.md and [current content references](stable-rule-identities.md). The registry and save-migration system described below were removed.

# Stable rule identity contract

The approved next audit batch gives entries, features, choice groups and options permanent IDs while keeping existing saved references valid. Renaming or regrouping content must preserve character ownership, repeated and dependent choices, spell grants, equipment links and resource spending.

## Design

- Store explicit identity bindings in data/rule-identities.yaml. Entries bind a current [section, group, name] selector to an opaque permanent ID. Nested bindings map current compiler ID components to permanent IDs. Existing ID strings become permanent tokens byte for byte; their historical names no longer determine their identity. A rename updates the source label and binding locator, never its permanent id.
- Compilers resolve identity bindings when generating IDs, so nested references use the permanent parent. Publish entryId and entryAliases on catalog records and an alias map in builder metadata. Validate collisions, unsupported fields, alias chains and missing active targets. Deleted identities remain reserved through explicit retirement.
- Preserve canonical names internally for existing name-based compatibility adapters; publish changed display names separately. Render current names in builder/sheet controls. Current source prose stays unchanged. New mechanics remain outside this batch.
- Character alias normalization touches only rule-reference fields. Keep unknown references and inactive decisions, arbitrary notes, character IDs, item copies, explicit item overrides, resource amounts and timestamps. Conflicting alias/canonical answers must stay recoverable and produce a warning.
- Main-site readers, builder, saved sheet, prerequisite checks and equipment/spell lookup share the compiled entry ID contract. Preserve existing item/monster editor identity schemes and overrides.
- A registration command adds IDs for new entries/options without guessing which deleted label was renamed. It must preserve existing bindings and validate the resulting registry before replacing it.

## Limits

This work does not change game numbers, introduce new feat/condition mechanics, migrate the separate tabletop checkout, or change character backup version 1. Authors must retain explicit identity bindings during edits; arbitrary prose alone cannot identify two indistinguishable options after reordering.
