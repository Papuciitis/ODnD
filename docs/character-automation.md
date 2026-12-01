# Authoring character choices and upgrades

New feats, backgrounds, ancestry traits, classes and archetypes can declare supported character mechanics in YAML. The compiler validates them and the character sheet uses one shared interpreter. No JavaScript registration by the new content's name is needed.

The declaration is separate from the readable rule. Keep the rule's costs, triggers, exceptions and examples in its description. A declaration automates only the supported operations it explicitly lists; it does not infer mechanics from new prose.

Hex bundles, historical sacrifices, owned targets and per-target modifiers are described in [Selected targets and sacrifices](character-selected-targets.md). Advantage, disadvantage, contextual check bonuses and outgoing damage modifiers use [shared context rules](character-context-rules.md). Source-owned uses, paid rolls and shared casting choices use [resources and casting](character-resources-and-casting.md).

References to existing option lists, restricted source facets and sequential proficiency tiers use [shared selections and training](character-shared-selections.md). Their data lives with the source; supported new content needs no name-based registration.

## Where declarations go

For a new feat or background, add `automation:` beside `description:` in its existing entry. For a class, archetype or race, a root declaration creates an automatic feature at the owner's starting level; `label` names that feature. Use conditions and level counts for later changes.

To attach mechanics to an existing feature or selected option without changing its readable source, add a record under `data/character-automation/`. Files are grouped by feats, ancestries, classes and archetypes; nested `.yaml` and `.yml` files are discovered automatically. A new file needs no manifest or Python/JavaScript registration. The six-line top-level `data/character-automation.yaml` remains an optional compatibility input for older catalogs.

```yaml
version: 1
rules:
  - entry: [classes, Base class, Bard]
    feature: Bardic traits
    level: 2
    group: Choose features
    option: Deep past
    mechanics:
      choices:
        - key: targets
          label: Owned list to extend
          type: upgrade-target
          targetMode: ancestry-or-feat
      grants:
        - from: targets
          count: 1
          ownerKey: source
```

The selector must resolve to exactly one source. `entry` is `[section, group, name]`; `feature`, its `level`, the choice `group` label and an `option` name narrow it down. Do not declare the same source both inline and in the sidecar.

## Example: a new upgrade list

This is an authoring example, not an added game rule:

```yaml
automation:
  prerequisites:
    all:
      - ability: wis
        minimum: 13
      - level: 3
  repeatLimit: 1
  choices:
    - key: upgrades
      label: Choose an upgrade
      type: select
      count: 1
      upgradeable: true
      options:
        - id: training
          name: Training
          effects:
            restDice: 1
        - id: practiced
          name: Practiced training
          requires: [training]
          repeatLimit: 2
          effects:
            skillBonuses:
              Insight: 1
```

`upgradeable: true` lets extra-upgrade grants target this field. `requires` names earlier option IDs in the same list. Each occurrence applies its option's effects, up to `repeatLimit`. Without a repeat permission, an option can be taken once.

## Choices and scaling

| Field | Meaning |
| --- | --- |
| `key` | Permanent storage key within the granting source. |
| `label` | Player-facing prompt. |
| `type` | `select`, `text`, `ability`, `skill`, `spell`, `hex`, `owned-target`, `upgrade-target`, `weapon-group`, `maneuver`, or `derived-count`. |
| `count` | Base picks; defaults to 1. Zero allows a list unlocked by another grant. |
| `countByLevel` | Ascending `{level, count}` steps that replace the base count. |
| `countFrom` | Uses a `derived-count` key or a recorded numeric selection expression instead of a separate count; see the selected-target guide. |
| `countByChoice` | Reads a fixed single selection through `{choice, counts, default}`; see the selected-target guide. |
| `excludeChoices` | Excludes active answers from the named fields; dependencies are sorted before selection. |
| `includeChoices` | Allows only the union of active answers from the named fields. An empty union permits no answers. |
| `typeByChoice` | On a `text` field, chooses `text`, `skill` or `weapon-group` from a fixed single select; see below. |
| `levelByChoice` | On a spell field, `{choice, levels}` selects an exact level from one fixed single select. Unmapped/inactive controllers hide the field. |
| `storage` | `featBenefits` binds one fixed select to its historical benefit array; new content normally uses default per-source storage. |
| `slotLabels` | One label per position in a fixed-count field. Cannot be combined with changing counts or extra picks. |
| `satisfiedBy` | A fully answered named alternative can satisfy this field's completion requirement. |
| `levelBasis` | `source` (default: owning class level for class/archetype features) or `character`. |
| `when` | Condition controlling whether the field is active. |
| `perChoice` | `{choice: parent-key, includes: option-id}` grants the base count for each active occurrence of that parent option. |
| `upgradeable` | Permits additional picks from the shared upgrade-grant system. |
| `optional` | Does not block completion when empty. |
| `repeat` | Allows repeated field answers; option-specific `repeatLimit` overrides it. |

`select` options have `id`, `name`, optional `details`, `requires`, `repeatLimit`, and `effects`. Details are shown with the selected answer. `ability` can restrict `abilities` to `str/dex/con/int/wis/cha`. `skill` can use `rankBelow` or `rankAtLeast` to limit training choices. `rankAtLeast` also applies to historical answers, so removing the training source deactivates an expertise answer without erasing it. `text` records a free-form answer. `weapon-group` uses the catalog's existing weapon group strings as saved answers.

A field can keep one historical answer while its input follows another choice. For example, Retrain's `training` field declares `type: text` and `typeByChoice: {choice: training-kind, types: {skill: skill, weapon: weapon-group, tool: text, language: text, instrument: text}}`. The controller must be a fixed single `select`. An inactive or unmapped controller hides the dependent field; changing mode preserves the raw answer at the same key. These answers remain literal values, rather than being treated as rule references.

Weapon selectors can use `groupSource: catalog` (the default, preserving the catalog group string) or `groupSource: profile` (the weapon's canonical `details.group`, with catalog group fallback). `weaponTypes: [martial]` filters the base weapons considered. `trainedOnly: true` limits candidates to weapons the character can use at this source's progression point; later training cannot authorize an earlier answer. `excludeGroupTerms` and `allowGroupTerms` contain case-insensitive literal substrings. An allowed term overrides an exclusion, as in Dwarven veteran's crossbow exception. These controls preserve existing mixed groups rather than splitting them.

A `maneuver` field offers named maneuvers from base-catalog weapons. It also supports `trainedOnly: true`. Saved IDs are lowercase maneuver names; duplicate names share the first eligible catalog description. Selecting a maneuver records it; action replacement, fatigue and rest-die waivers still follow the source's full manual rules.

For a count derived from proficiency, declare a `derived-count` field with `basis: proficiency`, a positive integer `divisor`, and `rounding: choice`. Reference its key through `countFrom` on the following choice. A whole result supplies the count without showing a ruling control; a fraction asks for its numeric floor or ceiling. Saved numbers remain literal numbers across proficiency changes, and an answer outside the current permitted numbers becomes inactive. Counts stay within the existing supported 0-100 choice bounds. Do not combine `countFrom` with a separate count, level count, per-choice expansion or upgradeable field, or use a dynamic ability choice as a spell's single casting attribute.

Use `perChoice` when taking the same upgrade twice should produce two follow-ups, rather than one shared answer. Follow-ups inherit their parent pick's ownership, so removing the first extra pick keeps the second extra pick's answer attached to its own source.

```yaml
- key: learn
  label: Granted spell
  type: spell
  level: 1
  traditions: [arcane]
  perChoice: {choice: upgrades, includes: spell}
  grantSpell:
    ability: int
    resource: manual
```

The parent list must actually contain the `spell` option. `spell` choices filter by exact spell level (`0` for cantrips) and `arcane/mystic/oath/occult` tradition. Add `maximumLevel: 3` for an inclusive range starting at `level`, or `maximumLevel: casting` for the current maximum casting level across active classes (retaining the existing level-one fallback when capacity is unspecified). Lowering capacity deactivates an out-of-range answer without deleting it.

Use `maximumLevel: {castingTradition: oath, fallback: 1}` when the cap belongs to one tradition. Only that tradition's casting profiles, and profiles allowing any tradition, contribute to the maximum. This does not let a higher-level unrelated caster unlock more powerful spells of that tradition.

`grantSpell` adds the chosen spell separately from the class learning budget. Its resource can be `manual`, `free`, `restDice` (one die per spell level), or `classSlots` with an explicit `poolKinds` list such as `[occult]`. Real class pools retain their owning class, including secondary classes. A rest-die grant offers a manual alternative only when it explicitly declares `manualAlternative: true`; this represents printed alternative costs. Explicit `manual` costs also apply to cantrips. Use `resourceByChoice: {choice: method, resources: {rest: restDice, other: manual}}` when a saved fixed single selection chooses the resource. Unmapped answers cannot authorize casting.

Casting abilities can use a fixed `ability: int`, `abilityMaximum: [int, wis, cha]` to select the highest effective score (ties follow the declared order), or `abilityChoice: casting-ability` to read a declared single ability choice. The referenced choice cannot expand through level counts, per-choice follow-ups or extra upgrades. Without a valid answer the spell is inactive, unless `ability` explicitly supplies a permitted default. An ability choice can set `includeCastingAbilities: true` to add active classes' declared casting abilities and separately granted spells' casting abilities to its base `abilities` list. A source's own granted spells cannot authorize its casting choices.

A fixed single skill control can instead supply `grantSpell.skillChoice`. This uses the selected skill's complete current bonus as the casting modifier; it cannot be combined with ability selectors. Firbolg spiritsong follows its printed DC of 8 + proficiency + the selected skill bonus. A `select` may also use `includeCastingAbilities: true` to append casting abilities to fixed alternatives, as with Occultist knowledge's slot option.

Spell choices can declare `excludeSchools: [necromancy]`, checked against structured type tokens. General direct-damage/healing eligibility is not guessed from prose. A `grantSpell.when` condition can require an exact-spell confirmation field using `includeChoices`; changing the chosen spell makes the old confirmation inactive. Grant conditions run after field selection, so a confirmation can depend on its spell without a circular control dependency.

## Conditions and prerequisites

Conditions support `all`, `any`, `not`, `{choice, includes}`, `{choice, minimumSelected}`, `{level, basis}`, `{ability, minimum}`, `{skill, rank}`, and `{class, level}`. Owned-target predicates and known-hex count differences are described in the selected-target guide. Select options can have their own `when`. A choice condition only reads active selections. Unknown parent keys and explicit option IDs fail validation. Field dependencies are ordered automatically; circular dependencies are rejected.

`selectedGroup` takes a normal `entry/feature/level/group` selector, compiled to one permanent group ID, and requires an active selection in that owned group. `conditionTerms: [broken, oath]` checks whether one recorded condition contains every normalized term. These facts do not infer oath adherence or add a condition automatically.

`prerequisites` uses the same condition format, except it cannot depend on the source's own answers. Feat prerequisites are checked at the level the feat was granted, using the existing chronological ability and training checks. Existing prose `requirements` also apply. Other automated sources with unmet prerequisites do not apply their declared effects or grants. For repeatable feat tiers, `repeatRequirements` retains the existing supported textual prerequisite syntax.

## Effects and proficiencies

`effects` can add a fixed supported effect, optionally gated by a condition, or map selected answers to a supported statistic:

```yaml
effects:
  - add: {hpFlat: 2}
    when: {level: 5}
  - target: abilities
    choice: ability
    amount: 1
  - target: proficiencies.tools
    choice: tool
proficiencies:
  armor: [light armor]
  tools: [a named tool]
```

Supported fixed scalar effects are `ac`, `block`, `combatBlock`, `blockCheck`, `dexBlock`, `hpFlat`, `hpPerLevel`, `restDice`, `speed`, `initiative`, `weaponAttack`, `weaponDamage`, `damage`, `spellAttack`, `spellSave`, `deathSaveSlots`, `deathSaveBonus`, `knownSpells`, `occultSlots`, `fullSlots`, `eachSlotLevel`, `metamagicMaximum`, `armorBulkReduction`, and `armorSlowReduction`.

Supported maps are `abilities`, `skills` (rank), `skillBonuses`, `saveBonuses`, `abilitySkillBonuses`, `slots`, `reductions`, `weaponGroupAttack`, and `weaponGroupDamage`. The weapon maps match canonical resolved equipment groups and modify generated inventory attacks, including inherited magic weapons, thrown attacks and off-hand attacks. Supported lists are `resistances`, `immunities`, and `languages`. `offHandAbilityDamage` is boolean; `castingTradition` is a tradition name or `any`. Selected-answer effects support those maps and `proficiencies.armor/weapons/tools/languages`. Static `proficiencies` supports the same four training categories.

A selected effect can specify a zero-based `slot`. It reads that position, including gaps, rather than the compacted list of answered values. Warpath uses a two-answer text field with `slotLabels: [Weapon group, Shield group]`, then maps `slot: 0` to `weaponGroups` and `slot: 1` to `proficiencies.armor`. A shield answer cannot move into the weapon position when the first slot is blank. Enter complete group names; arbitrary historical shorthand is preserved without inferring a group.

A scalar effect can instead declare `countFrom: {basis: classes}` or `{basis: archetypes}` alongside `target` and `amount`. It multiplies the amount by the active owned count; it cannot also select a choice. Combat experience now counts every active class as its printed rule requires.

For class-specific casting capacity, a mechanics declaration can set `castingClass: [classes, Base class, Occultist]`. The compiler resolves a permanent caster ID. Capacity and learning-budget effects then reach that caster even if another class granted the feat; other passive effects and rest-die ownership keep their ordinary behavior.

Selected `weaponGroups` and `removedSkills` targets grant weapon-group proficiency or remove selected skill training. They also feed the chronological training ledger used by later feat prerequisites. Selected proficiency effects can append a literal `suffix`, such as ` (expertise)` for a tool; suffixes cannot modify numerical effects. Tool checks and language availability remain manual. Expertise's alternative tool answer satisfies completion without changing historical skill/tool answer storage or existing positive-rank eligibility.

Class/archetype rest-dice effects follow their owning class's die pool. Other sources use the normal default pool. Declared effects replace the old name/prose adapter for that source, preventing double application. An unconditional `baseGrants`-only migration retains its existing passive adapter.

## Grants, including grants on grants

An `upgrade-target` choice offers owned lists. `targetMode: upgrades` includes declared upgradeable fields, existing supported class upgrade lists and known cantrip upgrade lists. The compatibility modes `ancestry-or-feat` and `earlier-archetype` implement Deep past and New tricks; the latter can name its base-class training feature with `baseFeature`.

```yaml
choices:
  - key: targets
    label: Lists to extend
    type: upgrade-target
    targetMode: upgrades
    count: 2
grants:
  - from: targets
    count: 1
```

For a fixed target, replace `from` with a `target` selector. A core group target uses `entry/feature/level/group`. A declared field target uses a source selector plus `choice: field-key`, for example:

```yaml
grants:
  - target:
      entry: [feats, '', A feat name]
      choice: upgrades
    count: 1
```

Grants can use `when`, `perChoice`, and `countByLevel`. They do not manufacture ownership of the target feature. If the target disappears, its choices and benefits stop applying.

`baseGrants` adds an unconditional later feature's allowance to an existing core group. It supports fixed counts and level counts, keeps the earlier group's saved IDs, and cannot have `when`, `perChoice`, or source prerequisites. Use `grants` for conditional mechanics.

To deliberately grant feats, use `featGrants` rather than treating a feat picker as an upgrade list:

```yaml
featGrants:
  - key: bonus-feat
    label: Bonus feat
    count: 1
    noAbilityIncrease: true
    when: {choice: upgrades, includes: training}
```

Feat grants use ordinary prerequisite-filtered feat selection. A granted feat may itself have choices or further grants. `perChoice` is also supported. Removing an ancestor removes the benefits of its whole dependent chain; stored inactive decisions survive restoration. Cyclic upgrade grants are rejected at compilation where references are fixed and ignored with an explanation when they arise from runtime target selections.

Multiple copies of a repeatable feat within one grant retain separate answer records. Each copy checks its tier's requirements. The no-ability-increase restriction also recognizes ability bonuses on declared upgrade options; an explicit `abilityIncrease` flag can classify a more complex rule.

Older duplicate feat copies within one picker shared a single answer record. The first normal slot keeps that ID; additional copies now request their own answers, since separate historical answers were never stored. Ordinary feat grants and the migrated upgrade fields retain their existing IDs.

For an existing core feature or option whose historical feat picker must retain its identity, declare `grantsFeat: 1` in its mechanics. This positive integer supports counts through 100. An option can also declare `featRestriction: no-ability-increase`. These fields compile directly into the existing picker metadata; they do not create an extra runtime feature or suppress legacy passive effects. They cannot have source `prerequisites`; use runtime `featGrants` for conditional grants. Do not mix declarations targeting the same source, even through different selectors.

Human Extra Feat, Ginasi Distant descendant, Shadowling descendant and all four Occultist feat rewards use these declarations. Innate magic, Invoke dark powers, Veil-magic, Waeld-soul and Forbidden magic now use complete spell declarations, preserving their historical choice keys and spell record IDs. Veil-magic follows its printed highest mental ability, and Forbidden magic defaults to Intelligence with its source-permitted casting alternatives.

Expertise, Extreme training, weapon proficiency and Worldly also use declarations. More oath/occult/mystic spells known declare their half-proficiency count, table ruling, tradition cap and casting ability. Their `rounding`, `learn-more` and `casting-ability` keys retain existing answers and spell identities. Mystic's unusual printed Occult-casting prerequisite remains literal; no rounding rule or automatic slot-spending path was invented.

Retrain, Symbiosis, Warpath, Dwarven veteran, Weapon prowess, Mastered maneuver and Weapon technique now declare their controls and supported effects. Retrain's ability exchange requires valid donor and recipient answers; its additional bonus excludes the recipient but may return to the donor. Symbiosis permits an empty active adaptation for its printed hidden state. Warpath applies its selected weapon/shield training. Temporary-health timing, disguise penalties, critical ranges and maneuver spending remain manual.

## Save compatibility and validation

Choice `key`s, option `id`s, feat-grant `key`s and compiled source IDs are persistent identifiers. Keep them stable when editing labels or descriptions. Historical name-based source IDs are now pinned as permanent tokens in `data/rule-identities.yaml`. Update the source label and its identity locator together; retain the permanent ID. See [Stable rule identities](stable-rule-identities.md) for aliases, retirement, reordering and registration. Do not use choice keys ending in `-sources`; those store the ownership ledger. Each independent grant retains its own answer positions. `ownerKey: source` is a compatibility setting used for migrated More upgrades/Deep past saves; new declarations should use the default grant ownership.

Run `python build.py` before checking the sheet or running JavaScript tests. It rejects unsupported operations, malformed values, duplicate IDs, missing references, cyclic choice prerequisites and fixed upgrade-grant cycles. The generated character metadata contains `automation.coverage` with `declared`, `manual` and `legacy` records for auditing. The coverage list is an implementation inventory, not a promise that every printed active power is simulated.

The initial migration covers eight explicit feat upgrade lists (Dual wielding, Mutant kobold, Rite magic, Herbology, Power source, Sworn, Grimness and Arcane insight), More upgrades, Deep past, New tricks and 27 later-feature list extensions. Existing saves keep their choice and spell IDs.

The December 2026 pass adds declarations for 137 passive race/class/archetype sources and 34 simple feats. It preserves saved selectors and follow-up keys, including `ability` and Skilled's `skills`. Elder blood explicitly declares its additional rest die at source class level 7. Fixed bonuses and supported ability/skill selections now use these declarations; changing a declared amount or count changes the calculation and its displayed mechanical summary without editing a name adapter.

For example, find Dwarf / Dwarven traits / Dwarven fortitude in `data/character-automation/races/dwarf.yaml` and change `effects[].add.hpPerLevel` to change the HP contribution. A value of 3 grants 12 HP at character level 4, and the feature summary displays `+3 HP per level`. Maintain narrative wording alongside its mechanical declaration; arbitrary prose is not executable. Published changes reach open sheets after rebuilding and reloading their rules.

The older effect adapters remain compatibility fallbacks for undeclared sources and older metadata. They are skipped for declared effects, preventing double application. Eleven existing conditional equipment sources now declare their predicates, numeric bonuses and level upgrades through `equipmentRules`; see [Shared rule definitions](shared-rule-definitions.md). Bespoke decisions and identity migrations remain separate work. Class casting profiles, recurring class counts and reduced multiclass training have their own [class mechanics declarations](character-class-profiles.md). An effect-only declaration must not replace a source that still needs a bespoke follow-up picker unless that picker is migrated too.

Older bespoke mechanics still have compatibility adapters. New kinds of action costs, temporary states, resource pools, transformations or combat triggers need interpreter support before they can be declared. Unknown operations fail the build. If a rule must remain manual, declare `automation: {manual: 'Explain what the player must resolve'}` and keep its full readable rules. This is explicit and cannot be mixed with automatic effects for the same source.

Validation for this migration: 182 Python checks, 441 JavaScript checks and the standard modular/portable site build passed. The new engine fixtures use unregistered content names and include twelve-level grant chains, repeated picks, source removal and saved-character round-trips.

Validation for the December migration: the modular/portable build, 222 Python checks and 467 JavaScript checks passed. Regression checks change declared amounts and counts, preserve old decision keys and backup modes, and exercise level removal, multiclassing and source removal.
