# Readable feat requirements

Requirements stay in the feat's owning YAML. Common ability scores, levels, class/ancestry/background names and proficiencies retain their ordinary shared checks. `requirements: []` means no requirements. Unrecognized plain capability wording stays unavailable; it does not silently become unrestricted casting.

For supported casting eligibility, retain the exact printed clause in `text` and give its small mechanical description:

```yaml
requirements:
  - text: ability to cast arcane or occult spells
    casting:
      kind: spell
      traditions: [arcane, occult]
```

`kind` is `spell`, `cantrip` or `either`. An empty tradition list means any configured tradition; otherwise use the configured IDs. These checks use active casting profiles and valid owned/granted spells. Each class uses its own limits at the feat's acquisition level. A spell from a later class, a later option or the feat's own pending grant cannot qualify that earlier feat. Unsourced manual spell rows can describe current capability but cannot establish it at a past level.

For a capability that requires a player or GM judgment, use the existing confirmation form. Keep independent scores and levels outside that confirmation:

```yaml
requirements:
  - text: 14 Intelligence, ability to summon or bind a creature or object.
    all:
      - 14 Intelligence
      - confirm: ability to summon or bind a creature or object.
```

This preserves Greater summoning's printed sentence. Checking its capability still requires Intelligence 14. The client does not infer a summoning ability, damaging spell, HP payment or duration merely because some unrelated description mentions those words.

Use nonempty `all` or `any` lists for the source's actual conjunctions and alternatives. Nested nodes can omit display text when their parent keeps the complete original clause. Confirmations are collected recursively; checking one authorizes only that leaf. Elemental sigils and Invoke dark powers provide existing OR examples, including independent stat requirements.

Extra cantrip upgrade uses `nativeUpgrade: cantrip` with its original `text`. It checks actual owned native cantrip options rather than a star in arbitrary upgrade prose. Hexes, automatic-only progressions, unowned and sacrificed records do not satisfy that check.

Each structured root needs its original `text` and exactly one of `all`, `any`, `casting` or `nativeUpgrade`. Existing single-field `confirm` records keep their own text. Unknown fields, unsupported casting kinds/traditions, empty logical groups and malformed confirmations fail source validation. The reader shows the original requirement text rather than implementation fields.

No feat-name handler, spell taxonomy or gameplay-history model is needed for another feat using these same conditions. Open-ended requirements can remain explicit player decisions.
