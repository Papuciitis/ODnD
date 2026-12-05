# Data-driven character rules implementation plan

> **For agentic workers:** Execute these tasks in order using the existing character automation interpreter and regression suite. The user has authorized implementation in this session.

**Goal:** Move supported passive mechanics and simple feat controls into data, and let owned magic items inherit source bonuses while preserving deliberate player edits.

**Architecture:** Keep existing entry, feature, option, and saved decision identifiers. Extend existing YAML declarations rather than adding content-name handlers. Inventory records distinguish source inheritance from explicit overrides; historical records keep their saved values until the player chooses a mode.

**Tech stack:** Python, YAML, browser JavaScript, Node's test runner.

**Spec:** `docs/hardcoded-rules-audit-2026-11-30.md`, first implementation batch.

## Global constraints

- Preserve readable game rules, existing saves, unrelated work, and the recently restored golem review.
- Record all data changes in `data_tweaks_report.md`.
- Do not infer new game mechanics from prose or silently overwrite historical item bonuses.
- Keep generated `site/` output out of source changes.

## Review focus

- Existing explicit zero and negative magic bonuses must survive import and source edits.
- Unattuned magic items must retain their mundane baseline.
- Removing a choice must remove its declared effects without erasing its saved decisions.
- Sources with bespoke follow-ups or equipment predicates must not lose those behaviors in a partial migration.
- Data-only changes must alter both the calculated result and the supported mechanical summary; names must not register the effect.

## Task 1: Source inheritance for owned magic items

**Files:** `web/magic-items.js`, `web/character-equipment.js`, `web/character-state.js`, `web/character-builder.js`, `web/character.js`; existing magic equipment, character state, and builder/event tests.

**Interface:** `MagicItems.inventoryBonus(entry, row)` returns the effective bonus, source bonus, and mode. New rows use `magicBonusMode: source`; explicit edits use `override`. Absent modes retain historical values.

- [x] Add failing behavior tests for source edits, explicit overrides including zero, legacy preservation, defenses, and attunement.
- [x] Implement bonus resolution and validated save/import support.
- [x] Add source/override controls to both equipment editors and check their behavior.
- [x] Run affected tests, including backup round trips.

## Task 2: Migrate supported passive effects and simple feat controls

**Files:** `data/character-automation.yaml`, `web/character-effects.js`, `web/character-feats.js`, `web/character-automation.js`, authoring documentation, and source-driven migration tests.

**Interface:** Existing resolved automation source IDs, saved choice keys, and `CharacterAutomation.specification/plan` remain compatible. Declarative effects supply supported mechanical summaries.

- [x] Capture pre-migration results and add failing tests that edit declared values, exercise unregistered names, and preserve old decision keys.
- [x] Declare all safely representable unconditional registry effects; retain bespoke follow-up and unsupported conditional behavior.
- [x] Declare simple feats' fixed effects, ability/skill choices, repeat limits, and existing prerequisites without changing their rules.
- [x] Retain the compatibility adapters for undeclared sources; current migrated entries bypass them through declarations, avoiding double application.
- [x] Add mechanical summaries driven by declarations and document the authoritative authoring fields and remaining scope.
- [x] Compare migrated sources with pre-migration fixtures and check source removal and restored choices.

## Task 3: Integration and release notes

**Files:** `PATCH_NOTES.md`, `data_tweaks_report.md`, `docs/character-automation.md`, inventory documentation.

- [x] Build the main site, run the complete Python and JavaScript suites, and verify both equipment editors through DOM interaction tests. A visual local-file preview is blocked by browser policy.
- [x] Review the final diff for unrelated edits and game-rule changes.
- [x] Record completed coverage and explain historical inventory handling.

This batch does not change all persistent identifiers, introduce new casting models, or migrate tabletop conditions and resources.

Validation: main modular/portable build passed; 222 Python tests and 467 JavaScript tests passed. The final declaration/metadata checks passed separately (18 schema checks and 31 compiler checks). Additional comparisons covered Relic drawbacks and class-level/conditional rest dice. The browser refused a local-file preview; both editors were verified with DOM interaction tests. No commit or push was performed.
