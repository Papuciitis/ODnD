# Character automation field reference

This reference describes the supported fields and implementation boundaries. For ordinary content edits, start with the short [bonuses and choices recipes](character-automation.md). Storage and execution details here are for maintaining the client.

Feats use the current [root source fields](feat-yaml.md), which compile directly to this shared mechanics model. Class and ancestry features still use their local `automation` annotations. Do not put that wrapper or a relative `automation_rules` block into a current feat.

New feats, backgrounds, ancestry traits, classes and archetypes can declare supported character mechanics in YAML. The compiler validates them and the character sheet uses one shared interpreter. No JavaScript registration by the new content's name is needed.

The optional client declaration lives beside the readable rule. Keep the rule's costs, triggers, exceptions and examples in its description. A declaration automates only the supported operations it explicitly lists; it does not infer mechanics from new prose.

Hex bundles, historical sacrifices, owned targets and per-target modifiers are described in [Selected targets and sacrifices](character-selected-targets.md). Advantage, disadvantage, contextual check bonuses and outgoing damage modifiers use [shared context rules](character-context-rules.md). Source-owned uses, paid rolls and shared casting choices use [resources and casting](character-resources-and-casting.md).

References to existing option lists, restricted source facets and sequential proficiency tiers use [shared selections and training](character-shared-selections.md). Their data lives with the source; supported new content needs no name-based registration.

## Where client fields go

Local source annotations are processed in two build-time steps. The normalizer restores the original printed bodies and collects temporary source positions and owning levels. The resolver then uses the same `character_rules.compile_owners` factory as the character compiler, applies layouts, and binds mechanics only to their actual feature/option occurrences. Shared YAML aliases are expanded per occurrence. Temporary positions are removed before `compile_data` returns, so ordinary JSON roundtrips and repeated character compilation use the existing public metadata.

An ordinary annotation follows its explicit owning container level; later improvements mentioned in prose do not duplicate that grant. A layout's explicit `allLevels` literal options follow its actual recurring rows. No separate level inference model or author-maintained identity registry is involved.

Start with [Authoring tabletop content](content-authoring.md). Use direct feat fields for feats; add `automation:` beside other rules in their owning YAML entries when a supported calculation or choice is useful.

For an ordinary class/race feature or option, put `automation:` beside its local `rules`, description or section body. [The author recipes](character-automation.md) show that form. The compiler extracts the source selectors from the surrounding structure.

For options printed as bullets inside a feature's scalar body, put an `option_automation:` mapping beside that body. Each key is the unchanged printed option name and its value is the ordinary mechanics declaration. The compiler finds that option within the owning feature after applying its layout, including nested groups. Missing or ambiguous names fail locally. There are no separate option IDs or copied group paths to maintain. See the [local option example](character-automation.md).

Relative `automation_rules:` records remain a supported lower-level form for declarations whose original source position is ambiguous. The owning entry is implicit:

```yaml
name: Example class
group: Base class
sections:
  # The readable features and tables live here.
automation_rules:
  - feature: A feature heading
    level: 2
    group: Choose features
    option: An option name
    mechanics:
      effects:
        - add: {hpFlat: 2}
```

This is a format example, not a game rule. Simple values can also be ordinary source fields, such as an armor's `bulk: 2`. No separate automation directory, identity registry or registration command is required.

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
| `key` | Answer key within the granting source; also connects a choice to its effects. |
| `label` | Player-facing prompt. |
| `type` | `select`, `text`, `ability`, `skill`, `spell`, `hex`, `owned-target`, `core-option`, `weapon-group`, `weapon`, `tool`, `maneuver`, or `derived-count`. |
| `count` | Base picks; defaults to 1. Zero allows a list unlocked by another grant. |
| `countByLevel` | Ascending `{level, count}` steps that replace the base count. |
| `countFrom` | Uses a `derived-count` key or a recorded numeric selection expression instead of a separate count; see the selected-target guide. |
| `countByChoice` | Reads a fixed single selection through `{choice, counts, default}`; see the selected-target guide. |
| `excludeChoices` | Excludes active answers from the named fields; dependencies are sorted before selection. |
| `includeChoices` | Allows only the union of active answers from the named fields. An empty union permits no answers. |
| `typeByChoice` | On a `text` field, chooses `text`, `skill`, `weapon-group`, `weapon` or `tool` from a fixed single select; see below. |
| `levelByChoice` | On a spell field, `{choice, levels}` selects an exact level from one fixed single select. Unmapped/inactive controllers hide the field. |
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

Weapon-group selectors can use `groupSource: catalog` (the default, preserving the catalog group string) or `groupSource: profile` (the weapon's canonical `details.group`, with catalog group fallback). `weaponTypes: [martial]` filters the base weapons considered. `trainedOnly: true` limits candidates to weapons the character can use at this source's progression point; later training cannot authorize an earlier answer. `excludeGroupTerms` and `allowGroupTerms` contain case-insensitive literal substrings. An allowed term overrides an exclusion, as in Dwarven veteran's crossbow exception. These controls preserve existing mixed groups rather than splitting them.

A `weapon` field selects individual weapons from the current item catalog. A `tool` field selects individual entries in its `Tools` group. Both render ordinary selects and save the canonical item **name**, which can be projected through `proficiencies.weapons` or `proficiencies.tools`. They save neither an entry ID nor a whole weapon group. Duplicate names share one option. Removing a source or changing a filter deactivates an ineligible answer without deleting its stored value.

Individual weapons support these exact, case-insensitive filters:

| Field | Permitted values / membership |
| --- | --- |
| `weaponTypes` | `simple`, `martial`; matches the item's declared type. |
| `weaponScopes` | `melee`, `ranged`, `thrown`; uses the existing weapon tree and thrown-training matcher. |
| `weaponGroups` | Exact catalog `group` or weapon `details.group` names. |
| `weaponProperties` | `agile`, `balanced`; matches the declared property token. |

Values within one list are alternatives; separate filter lists must all match. For example, `weaponScopes: [melee, thrown]` allows either scope, while adding `weaponTypes: [simple]` also requires a simple weapon. For a union across different filter dimensions, declare an explicit parent alternative and separate `when`- or `perChoice`-gated weapon fields. A dynamic `typeByChoice` field cannot carry weapon filter keys.

Use source-owned `text` choices for named languages, instruments, games or vehicles when no corresponding canonical catalog exists. Only entered active names are granted; the client does not invent a catalog or infer answers from a choice count. Fixed training can retain an exact printed name whose equipment entry is missing, with a source note explaining the unresolved catalog match. Qualified fixed family grants such as `Simple bows` or `Martial axes` require both the declared weapon type and the exact existing family; they do not train the other type's members.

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

`selectedGroup` takes a normal `entry/feature/level/group` selector, compiled to one current group reference, and requires an active selection in that owned group. `conditionTerms: [broken, oath]` checks whether one recorded condition contains every normalized term. These facts do not infer oath adherence or add a condition automatically.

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

Supported fixed scalar effects are `ac`, `block`, `combatBlock`, `combatTempBlock`, `blockCheck`, `dexBlock`, `hpFlat`, `hpPerLevel`, `restDice`, `restDiceMinimum`, `speed`, `initiative`, `weaponAttack`, `weaponDamage`, `damage`, `spellAttack`, `spellSave`, `deathSaveSlots`, `deathSaveBonus`, `knownSpells`, `occultSlots`, `fullSlots`, `eachSlotLevel`, `metamagicMaximum`, `untrainedSkillBonus`, `armorBulkReduction`, `armorSlowReduction`, `armorBulkStrength`, and `rangedBlockDC`.

Supported numerical maps are `abilities`, `skills` (rank), `skillBonuses`, `saveBonuses`, `abilitySkillBonuses`, `slots`, `reductions`, `weaponGroupAttack`, `weaponGroupDamage`, `weaponGroupProficiency`, and `weaponGroupBlockDC`. `saves` is an ability-code map of booleans for save proficiency. The weapon maps match canonical resolved equipment groups and modify generated inventory attacks, including inherited magic weapons, thrown attacks and off-hand attacks. Supported lists are `resistances`, `immunities`, `removeResistances`, `removeImmunities`, and `languages`. `offHandAbilityDamage` is boolean; `castingTradition` is a tradition name or `any`. Selected-answer effects support their documented maps and `proficiencies.armor/weapons/tools/languages`. Static `proficiencies` supports those four training categories.

A conditional fixed training bundle uses a separate effect row containing only `when` and a `proficiencies` map. This lets one alternative grant several fixed categories without asking the player to choose them again:

```yaml
effects:
  - when: {choice: training, includes: shields}
    proficiencies:
      armor: [Light shields, Heavy shields]
```

The condition uses the ordinary validated, active choice values. An invalid, unselected or dormant branch grants nothing. Do not mix this row with `add`, `target`, `choice` or another operation; unconditional fixed training belongs in the declaration's top-level `proficiencies` map.

Backgrounds can attach these declarations directly to their named proficiency field using `proficiencies: {rules: <printed text>, automation: <declaration>}`. The existing named-field normalizer restores the printed text and combines its mechanics with the background's separately annotated abilities. Preserve that text when adding bindings, unless an author has approved a rule clarification.

`weaponGroupProficiency` adjusts the proficiency used by trained group attacks, changing hit and Block DC without granting proficiency or damage. `weaponGroupBlockDC` changes only Block DC, including for untrained group attacks. `rangedBlockDC` applies to generated ranged and thrown attacks. `armorBulkStrength` adjusts the Strength score only when calculating armor's Strength-versus-Bulk AC penalty; it does not change ability scores, Slow or equipment Bulk. Equipment rules may use `armor-at-zero-bulk` or `shield-at-zero-bulk` to require the corresponding equipped item and zero equipment Bulk after flat Bulk reductions.

`combatTempBlock` grants temporary Block when combat starts; it does not raise permanent maximum Block. `untrainedSkillBonus` applies only to currently untrained skills. `restDiceMinimum` is a lower bound on the total; multiple minima use the largest value rather than adding together.

A selected effect can specify a zero-based `slot`. It reads that position, including gaps, rather than the compacted list of answered values. Warpath uses a two-answer text field with `slotLabels: [Weapon group, Shield group]`, then maps `slot: 0` to `weaponGroups` and `slot: 1` to `proficiencies.armor`. A shield answer cannot move into the weapon position when the first slot is blank. Enter complete group names; arbitrary historical shorthand is preserved without inferring a group.

A scalar effect can instead declare `countFrom: {basis: classes}` or `{basis: archetypes}` alongside `target` and `amount`. It multiplies the amount by the active owned count; it cannot also select a choice. Combat experience now counts every active class as its printed rule requires.

For class-specific casting capacity, a mechanics declaration can set `castingClass: [classes, Base class, Occultist]`. The compiler resolves the current caster reference. Capacity and learning-budget effects then reach that caster even if another class granted the feat; other passive effects and rest-die ownership keep their ordinary behavior.

Selected `weaponGroups` and `removedSkills` targets grant weapon-group proficiency or remove selected skill training. They also feed the chronological training ledger used by later feat prerequisites. Selected proficiency effects can append a literal `suffix`, such as ` (expertise)` for a tool; suffixes cannot modify numerical effects. Tool checks and language availability remain manual. Expertise's alternative tool answer satisfies completion without changing historical skill/tool answer storage or existing positive-rank eligibility.

Class/archetype rest-dice effects follow their owning class's die pool. Other sources use the normal default pool. Rest-die and Metamagic changes come from explicit effects; quoting a numerical phrase in rule prose does not create another resource bonus. `baseGrants` supplies only its stated list allowance; put accompanying passive values beside the rule too.

## Fixed grants

Use a fixed grant for a straightforward, named source list whose count the client already supports:

```yaml
grants:
  - target:
      entry: [classes, Base class, Fighter]
      feature: Fighting skills
      level: 1
      group: Choose features
    count: 2
```

This example illustrates a fixed list reference. `when`, `perChoice`, and `countByLevel` support ordinary conditional counts. `baseGrants` adds an ordinary feature's or option's allowance to an existing group. An option's fixed follow-up also travels with an explicitly borrowed selection. Feature-wide level increases belong on the feature, not on the final option in its printed list. Class-owned schedules use class levels; use an explicit character-level condition when that is what the source says. See [shared selections](character-shared-selections.md) for explicitly selecting an option from a known source list.

For **open-ended exceptions**, use optional `text` choices. More upgrades, Deep past, New tricks and Meta-break targets are player records. The player or GM applies their printed restrictions and benefits; the client does not infer a complete target model.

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

Each occurrence of a repeatable feat uses its own answer record. Generated source and slot references distinguish those occurrences; authors do not maintain a separate identity registry.

For a core feature or option that grants feats, declare `grantsFeat: 1` in its mechanics. This positive integer supports counts through 100. An option can also declare `featRestriction: no-ability-increase`. These fields compile directly into the picker metadata. They cannot have source `prerequisites`; use runtime `featGrants` for conditional grants. Do not mix declarations targeting the same source, even through different selectors.

Human Extra Feat, Ginasi Distant descendant, Shadowling descendant and all four Occultist feat rewards use these declarations. Innate magic, Invoke dark powers, Veil-magic, Waeld-soul and Forbidden magic now use complete spell declarations, preserving their historical choice keys and spell record IDs. Veil-magic follows its printed highest mental ability, and Forbidden magic defaults to Intelligence with its source-permitted casting alternatives.

Expertise, Extreme training, weapon proficiency and Worldly also use declarations. More oath/occult/mystic spells known declare their half-proficiency count, table ruling, tradition cap and casting ability. Their `rounding`, `learn-more` and `casting-ability` keys retain existing answers and spell identities. Mystic's unusual printed Occult-casting prerequisite remains literal; no rounding rule or automatic slot-spending path was invented.

Retrain, Symbiosis, Warpath, Dwarven veteran, Weapon prowess, Mastered maneuver and Weapon technique now declare their controls and supported effects. Retrain's ability exchange requires valid donor and recipient answers; its additional bonus excludes the recipient but may return to the donor. Symbiosis permits an empty active adaptation for its printed hidden state. Warpath applies its selected weapon/shield training. Temporary-health timing, disguise penalties, critical ranges and maneuver spending remain manual.

## Validation and editing

Run `python -m odnd.build` after editing and refresh the sheet. The build catches malformed supported fields, duplicate current entries, missing explicit references and invalid fixed choice relationships.

Choice keys distinguish controls within the current rule. Before version 1 they are not a save-compatibility contract. Renaming or reorganizing content may reset prior selections; no alias, retirement or migration files are required.

For example, Dwarven fortitude's client effect lives beside that option's printed rules in the Dwarf entry in `data/races.yml`. Editing its declared `hpPerLevel` changes that supported calculation. Keep its readable rule wording consistent. Full costs, timing, exceptions and interpretations remain part of the tabletop rule, even when the client does not calculate them.
