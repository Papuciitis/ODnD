# Editing feats

All 156 current feats live alphabetically in `data/feats.yaml`. Each feat keeps its complete rules, requirements, choices and supported bonuses together. The former draft-reference feat collection is consolidated here; its reviewed source was <https://sites.google.com/view/dnd5plus/home/feats>. Git history retains the original source entries.

A complete pre-conversion copy is preserved outside published data under `reference/character-options/before-name-first-2026-12-05/data/feats.yaml`; see [character option backups and restoration](character-option-authoring.md).

Start with ordinary readable fields:

```yaml
- name: Example endurance
  rules: |-
    Gain 2 maximum HP.
  requirements: [13 Constitution]
  bonuses: {hpFlat: 2}
```

`name` identifies the entry when collapsed in an editor. `rules` contains the printed text without repeating that name. `bonuses` supplies straightforward fixed numbers. Use `requirements`, including the existing [confirmation and casting forms](character-prerequisites.md), for eligibility. Missing mechanics mean the printed rule is table-managed; the compiler still supplies an ordinary current feat definition. Do not copy `automation` or `automation_rules` into a feat. The old `description` field remains accepted for restoring backups; use one printed-text field, not both.

## Choices and upgrades

Keep an option's full rule and bonus on the option:

```yaml
choices:
  - name: Choose an upgrade
    key: upgrade
    options:
      - name: Endurance
        rules: Gain 2 maximum HP.
        bonuses: {hpFlat: 2}
      - name: Quickness
        rules: Gain 5 feet of speed.
        bonuses: {speed: 5}
```

The build appends these option rules to the public description, so write each rule once. Existing options whose full wording is already in the feat's main rule can retain their name and bonus without adding duplicate printed text. Omitted option IDs use their exact names. Keep an explicit `id` when another choice, condition or grant refers to a distinct key. `key` connects an actual player answer to its effect; it is not a historical identifier. Choice `name` supplies its visible prompt, replacing the former `label` field in source.

For an ability choice, write `type: ability`. Omit `abilities` to offer all configured abilities in their configured order, or give a short list such as `[str, dex]`. A dynamic casting/combat ability picker uses only its declared sources and fallback abilities, rather than automatically adding all six scores.

Selected or conditional effects retain their supported `effects` declarations. Simple fixed `bonuses` do not require an `add` wrapper. Conditions, ownership and confirmations still matter; do not replace them with unconditional bonuses. Shared operations are documented in the [field reference](character-automation-reference.md).

## Repeats and numeric records

A feat defaults to one acquisition. Use `repeat: 3` for three acquisitions or `repeat: unlimited` for the printed repeat permission. The current client supports up to 100 copies. `repeat_requirements: [Dexterity 13, Dexterity 15, Dexterity 17]` supplies successive acquisition requirements when printed. The initial `requirements` still apply.

Battle scars' record is concise:

```yaml
choices:
  - name: Qualifying battles already recorded
    key: scars
    value_range: [0, 20]
    bonuses_per_value: {hpFlat: 1}
```

The bounds and per-value bonus generate the menu; zero is a valid recorded answer. Mana-refusal uses the same range form without a per-value bonus. Do not maintain 21 identical option rows manually.

## Less common supported fields

`effects`, `choices`, `grants`, `resources`, `actions`, `hex_grants` and `notes` live directly on the feat. `training`, `context_rules`, `spell_modifiers` and `casting_class` describe their respective supported operations. Their values use the existing shared mechanics fields. There is one compiler path, not a second feat implementation or registry.

Ability-increase classification is generated from declared bonuses and options. `ability_increase` supplies an explicit override when the printed rule requires it, such as Wildspeech's conditional Wisdom bonus. This classification also governs rewards that exclude ability-increasing feats.

Keep open-ended choices as optional records with their full printed restrictions. Keep sacrifices and target confirmations tied to the selected source. Ambiguous authored rules belong in `ai_data_design_points_of_interest.md`; this cleanup does not invent new rulings.

Build after editing and check fresh character creation. Pre-version-1 source changes do not need old-sheet migrations, aliases or compatibility fallbacks.
