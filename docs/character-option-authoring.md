# Editing races, backgrounds and feats

Keep the complete printed rule and its supported sheet numbers together. To change a bonus, update both its sentence and the number beside it. The compiler does not infer arbitrary effects from prose. A wholly new kind of automatic mechanic can still require engine support; ordinary supported bonus edits need no programming or AI.

## Races

The 14 current races live in `data/races.yml` and `data/draft-reference/shadowling.yaml`. Each race and trait starts with `name` followed by its separate `rules`. Keep whole-race fields such as `attribute_bonuses`, `size`, `speed` and `proficiencies` in their existing locations. For a trait or an option inside `minitrait_list`, put `bonuses` beside `rules`:

```yaml
- name: Dragon heart
  rules: |-
    Your rest dice maximum is increased by 1.
  bonuses:
    restDice: 1
```

Keep each existing option name and its surrounding list or `entries` wrapper. The wrapper preserves an existing grouped mapping's reading shape. Equipment-dependent traits use the same `bonuses: [{when: armor, ac: 1}]` form as class abilities. Spell/Hex grants, selected proficiencies, actions and contextual rules keep their existing `automation` beside that trait. The current options and their answer ownership stay the same.

## Backgrounds

The 116 backgrounds live in `data/draft-reference/background-options.yaml`. Each has an `abilities` list. Every ability begins with its name and keeps its rule and supported effects together:

```yaml
abilities:
- name: Tough life
  rules: |-
    Your rest dice maximum is increased by 1.
  bonuses:
    restDice: 1
```

Change both occurrences of 1 when changing that bonus. Keep unrelated background abilities and `proficiencies` as they are. Existing supported effects have been moved; other printed benefits keep their previous table-managed behavior.

For advanced controls, place `automation` beside that ability's `rules`. Laborer's Strong contains its Strength bonus; Hardy contains its rest resource and action. Sewer rat's No place to live contains its HP/Constitution penalties; But it's home contains its poison resistance and disease-save control. Existing costs, limits and conditions are preserved.

The compiler combines a background's abilities into its existing character source, so action/resource keys and saved answers retain their ownership. A resource declared by one ability can be used by another ability in that background. Keep those existing keys when changing text or numbers. Duplicate ability names, collisions with top-level fields, duplicate control keys and unsupported fields fail the build. Do not mix local declarations with an old background-wide `automation` block; move that block's controls to their owning rules together. Old layouts remain accepted when restoring a backup.

## Feats

All 156 feats in `data/feats.yaml` start with `name` and separate `rules`, followed by requirements, bonuses, choices and supported advanced fields. Choice prompts and options also start with `name`. Keep the existing choice `key` and explicit option `id` where conditions or grants reference them. Conditional and selected effects retain their existing form. See [editing feats](feat-yaml.md) for choices, upgrades, repeats and numeric records.

## Bonus fields, build and backups

Ordinary bonus fields include `hpFlat`, `hpPerLevel`, `restDice`, `speed`, `ac`, `abilities`, `saveBonuses`, `skillBonuses`, `resistances` and `immunities`. Copy an existing matching rule and consult the [field reference](character-automation-reference.md). Preserve any existing conditions and minimums.

Run `Open-ODnD.cmd` or `python -m odnd.build`, then refresh the page and check an affected character. `Open-ODnD-Tabletop.cmd` opens the separately installed prototype. Generated files under `site/` are output; edit the YAML source.

The five source files and both original launchers from immediately before this conversion are preserved byte-for-byte at [reference/character-options/before-name-first-2026-12-05](../reference/character-options/before-name-first-2026-12-05/README.md). Its manifest records the original commit and SHA-256 of every file. This folder is outside `data/`, never loaded and never published on the site. To restore a file, copy its recorded relative path over the matching repository path, then rebuild. Preserve newer edits before restoring. Earlier backups remain available.

Fighter's new `name`/`rules` entries and its earlier backups are described in [editing Fighter skills](fighter-skill-authoring.md).
