# Resources, Activated Benefits and Casting Implementation Plan

> **For agentic workers:** Implement the independent shared action engine, casting paths and UI tasks with failing regressions first. Root integrates declarations and schema. Obtain a fresh whole-change review, build and run both complete suites before the authorized commit/push.

**Goal:** Replace the next common automation gaps with reusable resource, paid-roll, casting and saved-choice operations instead of content-name handlers.

**Architecture:** Source-owned declared resource pools store spent amounts under stable occurrence IDs. Actions use a pure preview/atomic execution API and the existing contextual resolver. Casting grants declare selected skills/resources and owning class pool restrictions. Existing historical choice arrays remain their storage backend through a narrow compatibility binding.

**Tech Stack:** Existing Python, YAML and browser JavaScript; no dependencies.

**Spec:** The user's continuing instruction to prioritize shared dependencies, automate existing mechanics and remove hardcoded content behavior, then work through the remaining stragglers.

## Constraints

- Start from main 2dd7adc. Preserve source prose, permanent IDs, choice keys, spell IDs, backups and existing spending.
- Continue in the established main checkout; commit/push is already authorized. Exclude unrelated task tooling, launchers and monster-import files.
- New supported content is authored inline or in automatically discovered domain YAML; never add a content-name registry.
- No Door-basher game entry. Costs, temporary states, timers, damage eligibility and history not specified by a source must not be invented.
- The user delegated ordering and implementation choices; proceed through this plan without another approval gate.

## Shared contracts

- `resources: [{key,label,maximum,restoreOn:[short,long],when?}]`; maximum is initially a bounded nonnegative integer. Runtime IDs are `<source.id>:resource:<key>`.
- `actions: [{key,label,costs:[{resource:{kind:declared,key}|{kind:restDice},amount}],roll:{match,effects},when?,notes?}]`; costs are positive bounded integers. Runtime IDs are `<source.id>:action:<key>`. Use the existing typed context predicate/effect vocabulary and add literal bonus dice.
- The ledger is `build.actions.spent`, keyed by resource occurrence ID. Preserve inactive records and spending above a temporarily reduced maximum. Active resource recovery follows only its explicit short/long list.
- `CharacterActions.derive(character,derived)` produces source-owned pools/actions and a freshness signature. `preview`, `execute`, `reconcile`, `change`, and `rest` validate current ownership/resources; execute returns one new character and receipt. Aggregate all debits before paying; reject unresolved context, insufficient resources or stale plans without mutation.
- Keep paid-roll selection ephemeral in the current request. Cancel/invalid/conflicting rolls spend nothing. Commit resource changes and announce the successful roll once.
- Add `rollDice:[{count,sides,sign?}]` to shared check effects; use unbiased arbitrary-sided dice and retain per-source breakdowns.
- Choice `storage: featBenefits` binds one fixed select field to the existing `build.featBenefits[source.entryId]`; raw order and excess inactive answers survive. Normal fields retain per-source featChoices. This is a legacy bridge, not an authoring requirement for new content.
- Spell choice `levelByChoice:{choice,levels}` and grant fields `skillChoice`, `resourceByChoice:{choice,resources}`, `resource:classSlots,poolKinds:[occult]` preserve historical controls. Validate controller cardinality, references and literal types.
- `CharacterCasting.spellModifier` resolves an ordinary ability modifier or selected skill's complete check bonus. Read live grant metadata by spell row ID. Class-slot options carry their class owner and spend only compatible active pools.
- Scalar effect `countFrom:{basis:classes|archetypes}` multiplies its amount by the active owned count. Existing selected-answer map effects retain their behavior.
- Source conditions can reference a compiled selected choice group and recorded condition terms. Use these for Oaths of might without a named oath handler.

## Scope and ownership

1. Action engine worker owns `character_actions.py`, `web/character-actions.js`, shared check bonus-dice support and their focused tests. Root integrates schema/projection/state/rest hooks.
2. Casting worker owns `web/character-casting.js`, the spell projection block in `web/character-automation.js`, a declaration fragment and focused casting tests. Root owns Python schema integration and CharacterFeats legacy removals.
3. UI worker owns `web/character.js`, `web/character-builder.js`, script lists/templates and focused UI/build tests. Root does not edit these files concurrently.
4. Root owns shared choice/condition/count schema, CharacterFeats collection/removals, CharacterState ledger validation, CharacterRules reconciliation/rest hooks, data integration and documentation.

## Review focus

- Duplicate costs, exhausted counters, stale dialogs, cancellation and repeated clicks cannot silently underpay or double-spend.
- Repeated feat copies and independent grants keep separate pools; rename, source loss, level loss and backups retain spent history.
- Inactive sources cannot authorize effects, costs or casting. Resource capacity changes do not erase spending.
- Occult casting uses the right secondary-class pool; skill casting follows current ranks/bonuses; spell IDs and inactive selections survive mode changes.
- Declaring actions or choices must retain the source's existing passive effects and all still-required follow-ups.

## Tasks

- [x] Implement declared resource/action validation and pure transactional runtime with observed red/green tests.
- [x] Integrate ledger normalization, source projection/collection, reconciliation and explicit rest recovery.
- [x] Add real paid-roll/usage controls, bonus dice and compatibility-backed builder choices; cover cancellation/stale state/double activation.
- [x] Implement generic casting metadata and migrate Tiefling plus six combined spell/capacity feats.
- [x] Migrate the clear paid-roll/limited-use source group and numeric/history feats; delete superseded handlers.
- [x] Record unresolved source questions and update the remaining-work roadmap and authoring guides.
- [x] Obtain independent reviews, resolve findings, run final build and complete suites, and prepare the reviewed batch for the authorized commit/push.

## Next dependencies after this pass

1. General selected-core-option projection for Expanded alchemy, Mixed elemental descendant and Oathbound; finish ordinary Bard/Bounty hunter/Sorcerer follow-ups using it.
2. Shared sequential armor/shield training, including earlier declared training and chronological thresholds.
3. Reroll records, source-owned activation history and the remaining event/timing/condition operations.
4. Conflict-aware local editor storage merge and cross-tab invalidation that preserves open drafts.
5. Integrate settled shared contracts into the separate clean tabletop clone at `.task-tools/tabletop-prototype` (branch codex/tabletop-prototype, baseline 8e4074f).
6. Resolve individual source stragglers, including the structurally embedded Oath of power, without runtime name workarounds.

## Review and verification ledger

- Schema, action/check runtime, source projections, paid UI, published declarations and full class-routing regressions were observed failing before their respective implementations/fixes.
- The first merged build exposed numeric strings from RulesLoader in maxima/costs/bonus dice; focused regressions now normalize canonical integer strings and reject malformed values.
- Three independent reviewers checked transactions, casting and source compatibility. All removed passive feat branches have complete declarations. Published prose, existing keys/IDs and passive effects remain intact.
- Casting review found two production gaps missed by projection-only tests: capacity effects followed the feat-granting Wizard rather than a secondary Occultist, and rest-only casts inherited an unpaid manual fallback. Added a generic compiled castingClass capacity target and explicit manualAlternative opt-in, then passed all three untouched production-class scenarios and zero-resource casting probes.
- Paid action/spell costs are validated together before one commit. Cancellation, RNG error, unknown context, stale state, conflicts, no resources, duplicate debits and repeated resolution have regression coverage. Unsuccessful game checks still spend their selected costs.
- Documentation review corrected the current-controls table and distinguished unsuccessful checks from roll-generation errors.
- Final modular/portable build succeeds. Complete suites pass: 322 Python tests and 702 JavaScript tests. The metadata-only compatibility fixture now uses remaining legacy mechanics; a separate negative regression proves migrated names alone cannot trigger removed bonuses. Independent review confirmed the fixture and identified additional assertions, which were added; the final focused file passes all 20 tests.
