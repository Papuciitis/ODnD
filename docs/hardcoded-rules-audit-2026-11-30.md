> Historical audit. Current work follows [human-readable content authoring](content-authoring.md); preserving pre-version-1 saves and exhaustively modelling exceptional rules are not current goals.

# Review: rules that could update from shared data

Date: 30 November 2026. Review only; no application, game-rule, or deployment changes.

The main risk is that the compendium and the character calculations sometimes have different sources for the same rule. Editing YAML updates the readable rule, but older handlers can continue using a number or decision stored in JavaScript or Python. The existing declarative automation engine already provides a route for replacing many of these handlers.

Scope: the compendium and character builder/sheet on `main` at `cf87035`, plus the installed tabletop prototype checkout at `8e4074f`. Findings combine source inspection with isolated, in-memory behavior checks. The tabletop findings refer to that separate checkout, not to files deployed from main. Existing character saves were not edited. No full browser interaction audit or complete test-suite run was needed for this review.

## Priorities

| Priority | Area | What can get out of sync | Proposed result |
| --- | --- | --- | --- |
| High | Passive race, class, archetype, and feat effects | Rule wording changes while the sheet retains the previous bonus | Structured effects supply both calculations and displayed mechanical summaries |
| High | Existing magic items in inventory | A source enchantment changes while an owned copy retains its copied bonus | Owned items inherit the current source unless the player explicitly overrides it |
| High | Saved references and renaming | Renaming or regrouping content changes identifiers and can break saved links | Persistent author IDs with compatibility mappings for existing saves |
| High | Older feat choices and repeated picks | New or renamed feats lose follow-up controls or use old limits | Choices, restrictions, repeat limits, and grants live in declarations |
| Medium | Class casting and resource profiles | A new class has readable spellcasting rules but no automatic casting profile | Classes declare their casting model, progression, formulas, and recovery |
| Medium | Progression and multiclass training | Named special cases need code edits when a class or its rules change | Class metadata supplies recurring grants, training, and starting feat grants |
| Medium | Conditions and equipment mechanics | Changing a condition/property definition does not change its implementation | Shared structured definitions drive their consumers |
| Medium | Skills, level limits, and magic traditions | Several copies of the same configuration must be maintained | One compiled rules configuration shared by the compiler, reader, sheet, and tabletop |
| Medium | Updates in already-open tabs | Old indexes and cached definitions survive a deployment or an editor change | Version-aware refresh and deliberate invalidation of affected calculations |
| Medium | Tabletop resources and sizes | New resource pools or size rules do not appear everywhere automatically | Shared resource and size definitions |

## 1. Passive effects are still registered by content name

Evidence: `web/character-effects.js:8`, `:162`, `:260`, `:408`; `web/character-feats.js:358`; `web/character-rules.js:84`, `:273`.

Examples include Dwarven fortitude's HP per level, Guardian Enduring's HP, Champion Inner strength, fixed feat HP bonuses, and equipment-dependent armor bonuses. The registry identifies an effect by the parent name, feature name, and option name, then returns fixed effects. It does not generally derive those effects from the current rule body.

**Confirmed behavior:** in an in-memory copy, Dwarven fortitude was changed from +1 to +3 HP per level and its character metadata was recompiled. A level-4 character still gained **4 HP**, although the new displayed rule said +3 per level. Its expected bonus under that hypothetical edited rule would be 12 HP. No real rule was changed.

A separate lookup showed that changing the option name from Dwarven fortitude to Dwarven resilience returned no registered effects. Repeated racial wording also exists in the registry's notes, creating another possible stale description.

**Proposal:** migrate uncomplicated effects into the existing declarations first: HP, ability bonuses, AC, speed, resistances, rest dice, and skill bonuses. Declare conditional effects explicitly. Equipment conditions such as wearing armor need additional interpreter support; the present general condition schema does not already cover every equipment predicate. Keep the full descriptive text, while generating supported mechanical summaries from the same structured values used for calculations.

## 2. Magic bonuses are copied when an item is added

Evidence: `web/magic-items.js:139`; `web/character.js:856`; `web/character-builder.js:518`; `web/character-equipment.js:164`.

`inventoryFields()` copies `magic_bonus` into the saved inventory row's `magicBonus`. The attack calculator subsequently reads the saved value. The current source value and an intentional player override are not represented separately.

**Confirmed behavior:** a test magic sword was added with source bonus +1. Changing its source to +3 left its saved bonus at +1 and its attack bonus at +3 total, including proficiency. It did not adopt the new enchantment value.

**Proposal:** give inventory fields an explicit inherit/override distinction. When no override exists, derive the bonus from the linked source; when an override exists, show it as a local adjustment. Historical copies need a migration policy because their stored +1 might be an old default or an intentional override. Do not silently reset those edits.

Base weapon and armor inheritance already works when the magic item does not override the relevant field. A separate probe changed a base weapon from `1d6s` to `2d6s`, and its linked magic item immediately inherited `2d6s`. That behavior should be preserved.

## 3. Many persistent IDs depend on names and groups

Evidence: `odnd/character/character_rules.py:22`; `web/character-casting.js:235`; `web/character.js:44`; `web/magic-items.js:12`. Tabletop: `tabletop/web/resources.mjs`, `monsterId`.

Older IDs encode section, group, name, and sometimes nested names or occurrence positions. A display rename, move to a different group, or reordering of duplicate options can therefore change a saved reference. Some magic items and monsters already support explicit IDs, but that is not a universal contract.

**Proposal:** introduce stable author IDs for entries and nested options, and keep labels separate. Preserve existing identifiers through aliases or a versioned migration. Treat ID compatibility as a prerequisite for migrations that rename or restructure existing choices. Changing all IDs at once without a migration would itself break saves.

## 4. Older feat controls and limits remain name-specific

Evidence: `web/character-feats.js:48`, `:66`, `:72`, `:182`, `:209`, `:270`; `web/character-casting.js:315`.

The older path contains fixed ability-choice maps, repeat limits, prerequisite thresholds, selected skill counts, named feature allowlists, and lists of feats permitted to spend rest dice on spells. Examples include Skilled's two skill choices, Bowmanship's repeat limit, and the specific casting options for Forbidden magic and Invoke dark powers.

Adding a feat whose text resembles an existing feat does not generally give it that feat's controls. Some prose recognition exists, but it only understands particular patterns. Rewording can also change which controls are detected.

**Proposal:** continue migrating these sources to declared choices, prerequisite expressions, repeat limits, and spell/resource grants. The framework already supports much of this. Do not replace name comparisons with increasingly broad prose guessing.

The current generated coverage inventory contains **38 declarations**, **147 legacy feat entries**, and **116 legacy background entries**. These are migration categories, not a count of broken rules or a percentage of all supported mechanics. The inventory does not classify every ancestry/class passive or every manual active power.

## 5. Class casting is only partly generic

Evidence: `odnd/character/character_rules.py:404`, `:453`, `:485`, `:523`; `web/character-casting.js:36`, `:319`.

The runtime can interpret several casting models, and ordinary slot tables are read from data. However, the compiler assigns those models through an allowlist of six class names: Wizard, Sorcerer, Druid, Cleric, Occultist, and Bard. Learning/casting formulas, some preparation rules, recovery headings, and selected capacity modifiers also have named branches.

**Confirmed behavior:** a complete copy of Druid added in memory as Audit Druid compiled as a class but received `casting: null`. Its existing spellcasting text and tables were insufficient to register it as a caster.

**Proposal:** attach a casting profile to the class: model, tradition, casting ability, learning/casting level formulas, progression source, resources, and recovery. Reuse the current runtime models. A completely new resource mechanic still needs interpreter work; a new class using an existing model should not need its name added to code.

Keep unresolved rulings explicit. For example, this migration should not invent Cleric's missing maximum full-slot level or a general spell-recovery rule absent from the source.

## 6. Recurring progression, starting feats, and multiclass training

Evidence: `odnd/character/character_rules.py:567`, `:714`; `web/character-rules.js:61`.

Fighter Fighting skills, Alchemist Alchemy methods, and Bard Inspiration dice upgrade have compiler special cases. Human Extra Feat and the two named ancestry options have explicit feat-grant branches. Secondary-class training is a JavaScript map keyed by class names.

Ordinary feature unlocks, many class tables, and the recently migrated later-feature grants already come from data. This finding concerns the remaining exceptions.

**Proposal:** declare recurring counts, starting feat grants, and reduced multiclass training on their owning sources. Preserve first-class training, per-class level calculations, mixed rest-dice pools, and the established saved choice identities. Existing count and grant declarations can cover part of this migration.

## 7. Conditions and equipment have separate semantic implementations

Evidence: `web/character-rules.js:495`, `:499`, `:517`; `web/character-equipment.js:108`, `:159`. Tabletop: `web/character-conditions.js:6`, `:79`.

Main's Diseased healing reduction, fatigue penalties, and rest recovery are implemented directly. The tabletop checkout has a shared condition runtime, but its condition names, movement stops, penalties, and explanatory notes are still maintained in code separately from the YAML descriptions. Editing Chilled's speed reduction in the rules would not automatically change the fixed reduction in the runtime.

Armor and weapon statistics are generally read from their entries. However, the meaning of Bulk, Slow, Agile, Balanced, Reach, and related properties lives in code. Changing a glossary definition does not update those formulas. Simple passive magic-item effects beyond the supported base equipment fields also remain manual.

**Proposal:** declare condition effects and supported property parameters once, with shared consumers for the reader, sheet, and tabletop. Extend equipped/attuned item handling to supported passive declarations. Express new mechanics through validated operations rather than executing arbitrary code or attempting to interpret unrestricted prose.

Periodic effects, context-dependent triggers, summoned creatures, and GM decisions should remain explicit until their mechanics and timing are defined. An existing manual rule is not automatically a defect.

## 8. Shared configuration is repeated

Evidence: `odnd/character/character_rules.py:15`; `web/character-rules.js:6`; `web/character.js:30`; `web/entry-order.js:7`; `web/character-state.js:292`; `web/character-casting.js:36`.

The skill list and ability mappings appear in more than one place. The four magic traditions appear in the reader, casting, review UI, and validation. The supported level range is encoded in several compiler/runtime paths, including 12-level caps, while saved character levels can be higher. Proficiency's progression formula is another centrally meaningful rule embedded in runtime code.

**Proposal:** emit one rules configuration with skills, ability mappings, magic traditions, supported progression limits, and progression parameters. Every consumer should use it. Above-range behavior should be deliberate and consistent; this is not a request to invent levels beyond the current rules.

UI constants such as pagination, colors, and layout breakpoints do not need to become editable game rules. Transport limits and input validation bounds also have a separate technical purpose.

## 9. Open tabs do not automatically adopt new definitions

Evidence: `web/catalog-loader.js:22`, `:28`; `web/app.js:1151`; `web/character.js:25`, `:100`. Tabletop: `tabletop/web/sources.mjs:14`, `:34`.

The spell-review failure earlier in this session demonstrated this: the open page held an older index and requested an obsolete hashed JSON file, which returned 404. Try again reused that URL. Reloading obtained the current index and opened the remaining reviews.

Loaded sections, builder metadata, editor overrides, and calculated sheet values also have their own caches. Main's magic-item/monster editor state does not provide a general cross-tab invalidation mechanism. The tabletop does listen for relevant storage changes, which is a useful existing pattern, but its published reference catalog is cached independently.

**Proposal:** recognize obsolete asset requests and refresh the manifest with bounded recovery. Distinguish that case from a temporary connection failure. For open sheets or builder drafts, offer an update deliberately while preserving unsaved work. Local editor changes should invalidate the affected catalog and derived values. Avoid silently discarding a draft or repeatedly reloading an actually broken deployment.

## 10. Tabletop resource fields and sizes are fixed schemas

Evidence in the tabletop checkout: `tabletop/shared/state.mjs:52`; `tabletop/web/resources.mjs:3`, `:64`, `updateCharacterResources`; `tabletop/web/sources.mjs`, `doPull`.

The token model recognizes a fixed set of resources and two custom resource slots. Updating a character with an additional Ki/EMP/other pool does not automatically make every such pool a token resource. Size categories and grid footprints are another fixed map.

**Proposal:** share resource definitions with the character metadata and allow token bars to reference those declared pools. Put size footprints in shared rules configuration. Keep current token HP, spending, permissions, and encounter overrides separate from source defaults.

Linked character and monster recalculation already exists. It intentionally preserves encounter resources and local overrides. That behavior should be extended, not replaced with indiscriminate copying from source data on every update.

## What already updates correctly

- Compendium entries, search content, and section counts are built from the catalog.
- Ordinary class tables, feature unlocks, ancestry base values, and supported declared choices/grants feed the builder.
- Supported selections recompute derived statistics; removing their source deactivates their benefits.
- Equipping supported armor/shields recomputes AC, Block, and speed from their current values and the character's attributes.
- Magic items inherit supported base equipment fields when they do not provide an override.
- Monster themes are maintained in data, and available theme/CR filters are derived from the catalog.
- The tabletop already links characters and monsters and has mechanisms for updating linked statistics while preserving encounter state.

## Suggested implementation sequence

1. Agree the identifier and inherit/override conventions, including migration of existing saves. These decisions affect the later work.
2. Migrate simple legacy passive effects and feat controls into the existing automation system. Add mutation-style checks showing that a changed data value changes the resulting statistic.
3. Fix source inheritance for owned magic-item bonuses and distinguish intentional player overrides.
4. Move casting profiles, recurring class grants, and multiclass training into declarations.
5. Unify configuration, conditions, equipment predicates, and tabletop resource definitions where their consumers overlap.

The stale-index recovery can be a small independent fix. No implementation is included in this review.


## Implementation progress - 1 December 2026

The findings above remain the original review. These are the resulting changes and remaining boundaries; see the individual authoring guides for the current supported schema.

| Audit item | Current result | Remaining work |
| --- | --- | --- |
| 1. Passive effects | 137 passive sources and eleven existing equipment-dependent sources use declarations. | New operation types and manual active powers still need explicit support. |
| 2. Owned magic bonuses | Source inheritance and explicit local overrides are implemented, including conservative handling of older saves. | No further change in this batch. |
| 3. Persistent IDs | Main-site entry and generated feature/choice IDs are pinned; aliases, registration, retirement and editor compatibility are implemented. | Source authors retain IDs and update their locators during renames/reordering. Separate tabletop integration remains pending. |
| 4. Older feat controls | Shared core-list borrowing, restricted blessing facets and armor/shield progression now cover Expanded alchemy, Mixed elemental descendant, Oathbound and proficiency feats, alongside casting/resources and earlier migrations. Superseded named controls and all feat ability maps are removed. | Bolt-stacking, five live class models and remaining ancestry follow-ups still need migration. Shared hex acquisition history and event/timing rules remain unresolved. |
| 5. Casting profiles | All six existing casting systems use validated class profiles and current source tables. | New operation types need interpreter support. |
| 6. Progression and training | Recurring class counts, multiclass training, starting/restricted feats and sequential proficiency tiers are declared. Earlier slots/native grants qualify later training; borrowed choices retain actual acquisition dates and independent ownership. | Five live class follow-ups need shared skill-category, tradition-count and selected-spell operations. |
| 7. Conditions and equipment | Contextual checks/damage include source-owned resources, paid benefits, bonus dice and explicit short/long recovery. Actual golem statblocks expose structured choices and declared configuration bonuses. | Additional resource adapters, movement/duration/immunity, reroll/events, more creature option effects and tabletop consumers remain. |
| 8. Shared configuration | Main's compiler, reader and sheet use shared skills, abilities, traditions, formulas and default bounds. | The separate tabletop branch still needs integration. |
| 9. Open-tab updates | Published deployments have bounded stale-link recovery, update notices and deliberate reloads that preserve drafts. | Local editor changes still need cross-tab invalidation. |
| 10. Tabletop pools and sizes | Existing encounter behavior is untouched. | Shared pool and size definitions remain pending on the separate branch. |

The latest batches are described in [Shared rule definitions](shared-rule-definitions.md) and [Stable rule identities](stable-rule-identities.md). Changing arbitrary prose alone does not change calculations: supported mechanics must be declared, and unspecified rules remain explicit.

The dependency order and source stragglers are maintained in [Remaining automation work](automation-remaining-work.md).
