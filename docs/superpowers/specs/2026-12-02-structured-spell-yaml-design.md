# Self-contained spell YAML

Implement V's example from commit bed11b3 for all 473 active spells. The user has authorized implementation and pushing. Human-readable owning source takes priority; do not add save migrations or external registries.

## Source contract

- Keep the generic `section: spells` / `entries:` envelope. Each spell is flat, with its own short `id` on a separate line, bare tradition `group`, explicit `lvl`, and ordered `types` array. The four Magic rules reference articles stay unchanged.
- Ordinary groups are configured tradition IDs. Hexes use `group: hex`, `hex_tier: minor|major|greater` and existing `lvl: 0`. Derive the existing public display categories before identity/reference attachment, so current rule references still resolve.
- Preserve every original rule, omission, numeric value, source note, comment and inline creature. Spell-specific statblocks remain in their owner's `summons`; `summon_links` names or current IDs may reference shared creatures without copying them.
- Move the illustrative, intentionally incomplete example byte-for-byte to `docs/examples/spell_yaml_examples.yaml`. Examples are documentation, not published rules; no special loader skip.
- `upgrades` contains `meta: {name, id?, type?, desc}` and `items`. Use `id: upgrades` locally for migrated lists, with concise item IDs and names. Keep the entire original pre-bullet text in `meta.desc`, and each entire original option in `desc`. Empty items are valid for automatic or upcast prose. Preserve existing optional fixed `effects` beside their item.
- Item `type` defaults to `solo`; `multi` is repeatable up to available picks; `multi-N` has a positive cap. `prerequisite_set` and `exclusivity_set` reference current IDs within the same list (unique names accepted for items without explicit IDs). Reject duplicate IDs, ambiguous/dangling/self references and invalid types. Skip an item missing its description with a precise source warning. Builds do not rewrite author question files.
- Generate simple current IDs when omitted. Scope runtime child IDs through spell/list identities, with no identity history or author-maintained index.

## Compilation and client

Publish normalized presentation and progression data while retaining the current public `details` text, spell groups and summon shapes. Picker labels use short item names; full original descriptions remain visible in readers, chooser and selected rules. Preserve all 73 native profiles, 213 option descriptions, schedules, automatic text, grant ownership and Ward effects. Call order remains upcast prose, not a native character-level picker. Do not broaden other spells' upcast display behavior.

Exclusivity is directional acquisition gating: 5 followed by 6 may be legal, while 6 followed by 5 is barred if only 5 excludes 6. Evaluate prerequisites, candidate outgoing exclusions and repeat caps against previously accepted active acquisitions, across native and granted slots. Keep a small sequence of current owner keys beside the existing choices/source arrays; no event log or save infrastructure. Explicit replacement goes to the tail; reconciliation preserves order. Temporarily inactive owners retain their parked values/order. Removing a prerequisite deactivates dependent picks; repurchasing it later requires reselecting dependent acquisitions. Both builder mutation paths and derivation enforce the same checks. Generic non-spell choice behavior stays unchanged.

Eldritch blast's printed introduction explicitly permits repeats except where an option says otherwise. Encode its first four options as multi and final two as solo, fixing the old parser's six-solo result. Preserve the printed text and document this concrete automation correction. Do not reinterpret ambiguous Claws repetition or any other rules.

## Acceptance

Compare all pre/post rule bodies, source comments, tags, creatures, 135 literal references and progression semantics. Allowed differences are source representation, short identities/headings, five formerly implicit cantrip zeros, omission of an empty trailing tag, and the documented Eldritch blast cap correction. Exercise V's directed examples and prerequisites, grants/refunds/restoration, repeats, Ward at levels 5/9, Call order upcasting, hex learning, named reader text and summon links. Review the whole change, then run full Python/JavaScript suites, build and Chrome smoke checks. Commit only task files, push and verify the remote.
