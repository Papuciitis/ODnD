# Current content references

Write each rule and its supported mechanics in the owning source YAML. New entries, features and choices receive deterministic references during the build. There is no identity registry or registration command.

An entry normally uses its current section, group and name. An optional short `id` beside its `name` gives it an explicit reference:

```yaml
section: feats
entries:
  - name: Local training
    id: local-training
    description: Choose the training that suits your character.
```

The client receives three-part JSON entry tokens so links, inventory, spell picks and section loading use the same reference. A normal entry has `["feats","","Local training"]`; the example has `["feats","id","local-training"]`. Compact magic-item sources receive internal IDs during the build, derived from their source reference or current rarity/name. Their authoring YAML needs no generated ID. Browser edits keep the compiled identity, and source export retains the evidence reference that regenerates it. See [magic-item authoring](magic-items.md).

Nested references append readable path components to the entry token, such as `/feature/Local training/0/1/choice/Choose features/First/0`. Repeated headings and levels have distinct components. Percent signs and slashes inside a component are escaped once; parent references are never recursively JSON-encoded.

Imported creatures likewise receive generated IDs from their fixed evidence `reference`. Keep that reference through renames, regrouping and family moves; its text identifies an archive record rather than a second current definition. Spell and pending-review sources use current creature names in `summon_links`. Nested Geochemical Golem material IDs remain authored selection keys. See [creature authoring](../data/monsters/README.md).

Selectors in mechanical declarations use current source names. The build rejects duplicate entry IDs and selectors that do not identify their current target. Renaming, regrouping or removing content requires no alias, retirement or migration record. Pre-version-1 save compatibility is outside the authoring requirements.
