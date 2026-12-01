# Stable rule identities

The identity registry separates a rule's permanent identity from its current source label. The compiler publishes those IDs to the reader and character sheet. Existing IDs were pinned byte for byte: their old names are now opaque tokens, not instructions to regenerate them.

`data/rule-identities.yaml` is the small policy root:

```yaml
version: 1
strict: true
entries: []
nodes: []
```

Its records live under `data/rule-identities/`. Every nested `.yaml` and `.yml` file is discovered automatically; there is no manifest. Each shard has `version: 1`, `entries` and `nodes`. Omit `strict` in shards: the root controls coverage, and a conflicting shard flag is rejected. All files share one namespace, so duplicate IDs, locators, aliases and editor keys are validated together, with filenames included in errors. Shards without the policy root are rejected. A single-file registry remains supported for older fixtures and other data directories.

Class files group base classes with their archetype owners and nested choices, race files group each ancestry with its traits, and spell files follow tradition groups. Other domains have section files. Large groups continue in numbered files such as `classes/fighter-02.yaml` or `monsters-02.yaml`; new files target at most about 1,800 lines. This organization changes file locations only: permanent IDs, source locators, aliases, editor history and retirement flags retain their values.

## Editing existing content

For an entry rename or move between groups within the same section:

1. Change its name/group in the original source YAML.
2. Find its record under `entries` in the relevant `data/rule-identities/` shard and update `at: [section, group, name]` to the new location.
3. Keep `id`, existing `aliases`, `editorId` and `editorAliases` unchanged. Add an intermediate historical JSON reference to `aliases` if it has been used outside stable reader links.
4. Run `python scripts/manage_rule_ids.py --register-new` to record the current aliases/history, then rebuild with `python build.py`.

For example, this retains an existing feat reference while changing its label and collection:

```yaml
version: 1
entries:
  - at: [feats, Resilience, New hardy]
    id: '["feats","","Hardy"]'
    aliases:
      - '["feats","","Intermediate hardy"]'
nodes: []
```

This is an explanatory fragment, not a replacement for the complete registry. A published entry ID always retains its section in a three-part JSON reference. Cross-section conversions require an explicit migration rather than a display rename.

Update named source references, such as a class profile's table heading or a monster override's original target, when those underlying source records change. Identity bindings preserve saved links; they do not rewrite authored prose, progression tables or reference selectors for you. Use the existing monster editor/targeted-override workflow when changing a monster's public statblock. Existing override targets remain immutable source references.

## Features, groups and options

The `nodes` records pin compiler-generated feature, ancestry-trait, ability-allocation, choice-group, option and spell-upgrade IDs. Their `at` field is either the components supplied by the compiler's ID generator or an existing generated suffix ID. The `id` is the permanent result. Compiler coordinates and saved references have separate resolvers: positional reordering can change which source coordinate supplies an ID without changing what that saved ID means.

When renaming a feature or option, update the corresponding label in `at` and retain `id`. Parent components use the parent's **permanent ID**, so renaming a parent does not require changing all its children. The compiler retains compatibility names for older mechanics internally and supplies `displayName`/`displayLabel` to user controls. Current and compatibility names are accepted by supported feature/option selectors.

Unique named options keep their IDs when reordered. Duplicate labels include an occurrence number: when rearranging those duplicates, update the occurrence locators to identify the intended option. Positional spell upgrades similarly need their current index locators updated after reordering. The system cannot infer which of two indistinguishable prose options an author intended to move.

Explicit choice keys and option IDs authored inline or under `data/character-automation/` remain permanent local identifiers. Change their labels/descriptions while keeping those keys/IDs. They do not need a second registry entry merely to repeat an existing explicit identifier.

## Adding new content

Add the source content, then run:

```bash
python scripts/manage_rule_ids.py --register-new
python build.py
```

Registration creates UUID-based entry references for new entries and pins new generated feature/choice IDs. Existing native magic-item inventory references are retained as aliases. Monster editor keys and source-qualified editor history are recorded too. Existing records, aliases and retired IDs are preserved. The command compiles and validates the complete candidate before atomically replacing each changed file. If a file operation fails, it restores the prior registry files and removes shards created by that save. Existing records keep their shard filenames; new records enter the appropriate domain shard or numbered continuation. Repeating registration without source changes leaves every registry file unchanged. The command retains the policy root and shards instead of recreating a monolithic file. It refuses to guess that a missing old label was renamed: update that record's `at` yourself. Run registration before building new source content when strict coverage reports an unregistered identity.

The initial registry intentionally uses historical IDs for compatibility. Newly registered entry references use `[section,"id",uuid]`; both formats are opaque. Do not copy identity fields when creating a different rule from an existing template. A cloned rule needs its own registration.

## Removing and restoring rules

Keep its identity record and add `retired: true` when removing a source entry or feature. Descendants of a retired parent are reserved automatically. Restore the source and clear the parent's retirement flag to reactivate the same IDs and saved decisions. To retire an individual option, mark its own record.

A retired ID cannot remain active or be assigned to different content. Historical references and aliases also cannot be claimed by another entry's current label in the same section/group. Choose a distinct locator for different content. Duplicate IDs, duplicate editor keys, ambiguous aliases, cycles and missing active bindings fail the build.

## Existing characters and editor backups

Character backup version 1 stays supported. Existing canonical references need no bulk migration. Explicit aliases are normalized only in rule-reference fields: class/ancestry/background selections, class history, choice ownership, dependent feat decisions, spell links and generated grants, inventory links and casting/rest-dice ledgers. Unknown references remain intact. Unknown/inactive answer fields and locks stay literal; known control specifications identify reference-valued answers before aliases are applied. Character names, notes, text-choice answers, owned-copy IDs and names, explicit item bonuses, current resource values and timestamps are preserved.

If both an alias and a canonical answer exist with different values, both records remain recoverable. The sheet reports a conflict. Spent/exhausted resource conflicts use conservative values so normalization cannot restore uses; the original conflicting values are retained in `build.identityConflicts` and included in backups. Resolved resource aliases are removed from the active ledger, so subsequent rests and recovery work normally.

The reader includes permanent IDs in new entry URLs and accepts old bookmarked labels where they resolve uniquely. Local item/monster backups inherit immutable published identity metadata. Monsters without a native editor ID have their historical editor key pinned too; duplicating a monster clears the original rule/editor identities.

This is the main-site identity migration. The separate tabletop checkout and the remaining bespoke mechanic declarations still have their own pending audit work.
