# Shared Selections and Training Implementation Plan

> **For agentic workers:** Use parallel implementation for isolated modules, observed failing regressions, and fresh whole-change reviews before the authorized commit/push.

**Goal:** Replace related named controls with shared core-list selection, partial projection and sequential training operations, and expose declared golem choices in the monster statblock.

**Architecture:** Compile normal group selectors to persistent references. A focused browser module resolves core candidates and exact grants/facets. A separate pure training module handles ordered tiers; the existing planner supplies chronology. Existing renderer consumes structured creature options.

**Tech Stack:** Python, YAML and browser JavaScript; existing dependencies only.

**Spec:** [Design](../specs/2026-12-01-shared-selections-training-design.md).

## Global constraints

- Baseline main b48b972. The user authorized implementation choices and pushes; no new approval gate.
- Preserve IDs, historical keys, raw inactive answers, repeated source ownership, backups and spending.
- No content-name branches or copied option catalogs; no game-rule prose/numeric edits.
- New behavior lives in focused shared modules. Root owns central schema/data/bundles; workers own disjoint runtime/test files.

## Review focus

- A borrowed option cannot grant an entire feature or create a self-authorizing feat cycle.
- An ordinary selection cannot fill two owners' slots, and removing one bonus source cannot erase another source's pick.
- Partial borrowing never grants the source's unrelated Sign/abilities; broken-oath state gates its blessing.
- Training sees earlier declared grants and acquisition-time ability scores, but never its own bonus or future class training as a prerequisite.
- Catalog choices remain tied to current source definitions after rename, source removal/restoration, level loss and backup import.

## Tasks

### 1. Shared core-option schema and projection

Files: character_selections.py, character_automation.py, web/character-selections.js, web/character-automation.js, tests/test_shared_selections.py, tests/character-shared-selections.test.cjs.

Interface: `core-option` uses query selectors compiled to `groups` rows with groupId/featureId/featureName/parent/ownerId/ownerKind/level/options/details. Availability is owned or catalog; excludeOwned and allowFeatGrants are explicit flags. A `select:true` grant selects exactly the saved option. `project` and `projectWhen` borrow restricted source facets. Scalar `amountFrom:{ability,basis:modifier}` reads current supported scores.

- [x] Write and observe failing validation/runtime tests for exact grants, inactive groups, option changes, partial facets and cycles.
- [x] Implement focused schema/runtime and integrate the shared planner and normal group resolver.
- [x] Pass focused tests, including rename/removal/backup and overlapping source cases.

### 2. Shared training progression

Files: character_training.py, web/character-training.js, web/character-feats.js, web/character-rules.js, tests/test_character_training.py, tests/character-training-progression.test.cjs.

Interface: `trainingProgressions` declares proficiency, ordered tiers with matches/proficiencies/requires and terminal effects; optional choice preserves legacy tokens, optional current-class rebase applies only where declared. `CharacterTraining.resolve(progression,{proficiencies,abilities})` is pure.

- [x] Observe failing tests for declared earlier training, chronological thresholds, repeated tiers, terminal effects, shields and class rebasing.
- [x] Implement modules and chronology integration; remove superseded Armor/Shield/Experience handlers.
- [x] Pass focused regressions with inactive historical tokens and source restoration intact.

### 3. Migrate the larger source batch

Files: data/character-automation/feats/shared-selections.yaml, data/character-automation/feats/training-progression.yaml, class/ancestry domain declarations, documentation and source tests.

- [x] Observe published-source regressions failing before declarations.
- [x] Declare Expanded alchemy's base/archetype lists, Mixed lineage, Oathbound blessing facets, progression sources and ordinary class follow-ups.
- [x] Remove migrated named adapters and confirm supported effects continue after source renames.
- [x] Update authoring guide, coverage, data report, ambiguity notes and remaining-work roadmap.

### 4. Creature choice visibility

Files: locate existing creature option source/resolver/renderer/tests before editing.

- [x] Reproduce missing golem options in the actual statblock with a failing renderer test.
- [x] Render current structured option definitions through a generic view, preserving configuration/preview/export behavior.
- [x] Verify the actual golem source and generic unnamed fixture; record later variant-composition work.

### 5. Integrate and verify

- [x] Bundle modules before their consumers and update browser/test script loaders.
- [x] Obtain independent source/ownership/chronology/render reviews and resolve findings with regressions.
- [x] Build modular/portable output and run complete Python and JavaScript suites; read final counts.
- [x] Stage only scoped files and prepare the verified batch for the authorized commit/push.

## Progress ledger

- Read FOR_AI.md and inspected the current architecture and source rules. Fetched origin; baseline is current. Existing unrelated untracked files are excluded.
- Delegated isolated selection, progression and ordinary follow-up work. Shared interfaces and file ownership are explicit; root owns schema, source integration and final checks.
- User added golem choice visibility during this batch. Included it as a bounded renderer deliverable, keeping the later general monster composer on the roadmap.
- Initial module/domain checks passed, including 40 published selection/follow-up/training/armor checks and 46 monster/editor checks. Review fixes add regressions for metadata-only Vigilance compatibility, compiled feat-grant snapshots, same-level/slot chronology, borrowed acquisition timing, independent repeated borrowed answers and declared-grant cycles.
- User added large-file organization: `data/rule-identities.yaml` is 28,328 lines. A parallel worker is implementing backwards-compatible discovery/writing and synthetic parity tests before the actual split. Preserve all records, IDs, aliases and saved links exactly.
- Registry split complete: 54 domain files, six-line strict root, maximum 1,799 lines. All 4,818 records and 579 public aliases exactly match the pre-split snapshot; root independently compared records, generated IDs, editor ownership and retirements. Production registration is byte-idempotent. Independent review findings for missing roots, Windows path casing and partial-write rollback have failing/passing regressions.
- Final complete Python suite passes all 352 tests. The first complete JavaScript run passed 766/769: two golem review assertions expected its previous creature-specific label; their updated checks verify the empty active state. The remaining test caught legacy unsourced bonus answers being assigned new owners by chronological source sorting. Grant allocation now preserves historical source order independently of chronological evaluation; the original unchanged ownership regression and 56 related checks pass. The complete JavaScript suite is rerunning after the fresh build.
- Final fresh build and complete JavaScript rerun pass: 769 tests, zero failures. Together with the complete 352-test Python run and exact registry comparison, this completes combined verification. Only documentation/result recording changed afterward.

### Added task: modular identity registry

Files: rule_identities.py, focused identity-file module, compiler.py source discovery, scripts/manage_rule_ids.py, data/rule-identities.yaml and domain shards, registry tests and authoring guide.

- [x] Observe failing tests for shard discovery, aggregate validation, modular register-new and idempotent writing.
- [x] Implement the shared loader/writer while retaining monolithic fixtures and existing public mapping behavior.
- [x] Capture all existing records; split the actual registry by domain and prove canonical record/public mapping parity. Registration must not recreate the monolith.
- [x] Include this task in fresh final build/full-suite checks and record file counts/sizes.
